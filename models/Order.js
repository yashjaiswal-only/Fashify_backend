const mongoose=require("mongoose");

const OrderSchema=new mongoose.Schema(
    {
        userId:{type:String,required:true},
        products:[
            {
                // stamp:{type:String,unique:true},
                productId:{ type:String },
                title:{type:String},
                img:{type:String},
                size:{type:String},
                color:{type:String},
                price:{type:Number},
                quantity:{
                    type:Number,
                    default:1,
                }
            },
        ],
        amount:{type:Number,required:true},
        address:{type:Object },
        placed_at:{type:String},
        paymentId:{type:String},
        paymentMethod:{type:String,enum:["cash","paypal"]},
        paymentStatus:{type:String,enum:["due","awaiting","processing","paid"]},  //awaiting = PayPal opened but not paid yet
        paypalOrderId:{type:String},
        status:{type:String,default:"pending"},
        
    },
    {timestamps:true}
);

module.exports=mongoose.model("Order",OrderSchema);

//this is how we can create an model 