const Order = require("../models/Order");
const Product = require("../models/Product");
const Cart = require("../models/Cart");
const User = require("../models/User");
const paypal = require("../paypal");
const { verifyTokenAndAuthorization, verifyTokenAndAdmin, verifyToken } = require("./verifyToken");

const router=require("express").Router();

const MAX_QUANTITY=10;
const PLACED={paymentStatus:{$ne:"awaiting"}};    //PayPal orders that were never paid stay hidden

//an error whose message is meant for the shopper
const problem=(status,message)=>Object.assign(new Error(message),{status});
const sendProblem=(res,err)=>{
    if(!err.status) console.log(err);
    res.status(err.status || 500).json({message:err.status?err.message:"Something went wrong. Please try again."});
}

//build the order from our own products , only the choice of items comes from the browser
const buildOrder=async(userId,body)=>{
    const items=body.products;
    if(!Array.isArray(items) || !items.length || items.length>50) throw problem(400,"Your cart is empty.");
    const ids=items.map(item=>String(item && item.productId));
    if(!ids.every(id=>/^[a-f0-9]{24}$/i.test(id))) throw problem(400,"Your cart has an item we don't know.");
    const found=new Map((await Product.find({_id:{$in:ids}})).map(p=>[p._id.toString(),p]));

    let cents=0;
    const products=items.map((item,i)=>{
        const product=found.get(ids[i].toLowerCase());
        if(!product || !product.inStock) throw problem(409,`${product?product.title:"An item in your cart"} is no longer available. Please remove it.`);
        const quantity=item.quantity;
        if(!Number.isInteger(quantity) || quantity<1 || quantity>MAX_QUANTITY) throw problem(400,`You can order 1 to ${MAX_QUANTITY} of ${product.title}.`);
        const choice=(options,value)=>options.find(option=>String(option)===String(value));
        const size=choice(product.size,item.size),color=choice(product.color,item.color);
        if(size===undefined || color===undefined) throw problem(409,`${product.title} no longer comes in that size or colour.`);
        cents+=Math.round(product.price*100)*quantity;
        return {productId:product._id.toString(),title:product.title,img:product.img,size,color,price:product.price,quantity};
    });
    //the shopper must never be charged something other than what the page showed
    if(Math.round(Number(body.amount)*100)!==cents) throw problem(409,"A price has changed. Please remove that item and add it again.");
    return new Order({userId,products,amount:cents/100,status:"pending"});
}

//the order is safe by now , so a problem here must not turn it into a failure
const emptyCart=async(userId)=>{
    try{ await Cart.updateOne({userId},{$set:{products:[],total:0}}); }
    catch(err){ console.log(err); }
}

//CREATE - cash on delivery
router.post("/:userid",verifyTokenAndAuthorization,async(req,res)=>{
    try {
        const order=await buildOrder(req.params.userid,req.body);
        const user=await User.findById(req.params.userid);
        order.set({paymentMethod:"cash",paymentStatus:"due",placed_at:new Date().toISOString(),address:{full:user && user.address || ""}});
        const savedorder = await order.save();
        await emptyCart(req.params.userid);
        res.status(200).json(savedorder);
    } catch (err) {
        sendProblem(res,err);
    }
})

//PAYPAL step 1 - open a payment for the amount we calculated
router.post("/:userid/paypal",verifyTokenAndAuthorization,async(req,res)=>{
    try{
        if(!paypal.isReady()) throw problem(503,"PayPal is not available right now. Please choose payment on delivery.");
        const order=await buildOrder(req.params.userid,req.body);
        const payment=await paypal.createPayment(order.amount,order._id.toString());
        order.set({paymentMethod:"paypal",paymentStatus:"awaiting",paypalOrderId:payment.id});
        await order.save();     //saved before any money moves , so a paid order can't get lost
        res.status(200).json({id:payment.id});
    }
    catch(err){
        sendProblem(res,err);
    }
})

//PAYPAL step 2 - take the payment and check it with PayPal . Safe to repeat
router.post("/:userid/paypal/:paypalId/capture",verifyTokenAndAuthorization,async(req,res)=>{
    try{
        const order=await Order.findOne({userId:req.params.userid,paypalOrderId:req.params.paypalId});
        if(!order) throw problem(404,"We could not find this payment.");
        if(order.paymentStatus!=="awaiting") return res.status(200).json(order);

        let result;
        try{ result=await paypal.capturePayment(order.paypalOrderId); }
        catch(err){
            if(err.issue==="INSTRUMENT_DECLINED") throw problem(402,"PayPal declined this payment. Please try another way to pay.");
            if(err.issue==="ORDER_NOT_APPROVED") throw problem(402,"This payment was not approved in PayPal.");
            throw err;
        }
        const unit=result.purchase_units && result.purchase_units[0] || {};
        const capture=unit.payments && unit.payments.captures && unit.payments.captures[0];
        if(!capture || !["COMPLETED","PENDING"].includes(capture.status)) throw problem(402,"PayPal declined this payment. Please try another way to pay.");
        if(capture.amount.currency_code!=="USD" || Number(capture.amount.value)!==order.amount) throw new Error("PayPal amount does not match order "+order._id);

        order.set({
            paymentStatus:capture.status==="COMPLETED"?"paid":"processing",
            paymentId:capture.id,
            placed_at:new Date().toISOString(),
            address:unit.shipping && unit.shipping.address || {},
        });
        await order.save();
        await emptyCart(req.params.userid);
        res.status(200).json(order);
    }
    catch(err){
        sendProblem(res,err);
    }
})

//UPDATE
router.put("/:id",verifyTokenAndAdmin,async(req,res)=>{
    
    try{
        const updatedorder = await Order.findByIdAndUpdate(
            req.params.id,  //vo id wala order find karo
            {
                $set:req.body,  //jo body  me ho use update kardo
            },
            {new:true}
        );
        res.status(200).json(updatedorder);
    }
    catch(err){
        res.status(500).json(err+"error");
    }
})
 
//DELETE
router.delete("/:id",verifyTokenAndAdmin,async(req,res)=>{
    try{
        await Order.findByIdAndDelete(req.params.id);
        res.status(200).json("order has been deleted...")
    }
    catch(err){
        res.status(500).json(err);
    }
})
 
//GET user orders
router.get("/find/:userid",verifyTokenAndAuthorization,async(req,res)=>{
    try{
        const orders=await Order.find({userId:req.params.userid,...PLACED});
        //find order whose userId is equal to param one 
        res.status(200).json(orders);
    }
    catch(err){
        res.status(500).json(err); 
    }
})

//fetch all order
router.get("/",verifyTokenAndAdmin,async(req,res)=>{
    try{
        const orders=await Order.find(PLACED);  
        res.status(200).json(orders);
        //get all orders for admin only
    }
    catch(err){
        res.status(500).json(err); 
    }
});

//GET MONTHLY INCOME 
router.get("/income", verifyTokenAndAdmin, async (req, res) => {
    const productId = req.query.pid;
    const date = new Date();
    const lastMonth = new Date(date.setMonth(date.getMonth() - 1));
    const previousMonth = new Date(new Date().setMonth(lastMonth.getMonth() - 1));
    // console.log(lastMonth);
    // console.log(previousMonth);
    try {
      const income = await Order.aggregate([
        {
          $match: {
            createdAt: { $gte: previousMonth },
            ...PLACED,
            ...(productId && {
              products: { $elemMatch: { productId } },
            }),
          },
        },
        {
          $project: {
            month: { $month: "$createdAt" },
            sales: "$amount",
          },
        },
        {
          $group: {
            _id: "$month",
            total: { $sum: "$sales" },
          },
        },
      ]);
     
      res.status(200).json(income);
    } catch (err) {
        // console.log(err);
      res.status(500).json(err);
    }
  });

module.exports=router;
