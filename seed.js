// Fills the shop with the products in products.json. It updates by title and deletes nothing.
// The server calls loadIfEmpty() on start. To run it by hand: node seed.js (reads MONGO_URL from .env)
const crypto=require("crypto");
const mongoose=require("mongoose");
const Product=require("./models/Product");
const products=require("./products.json");

const IMAGES=process.env.IMAGE_URL || "https://fashify-client.netlify.app/products/";

//same title always gives the same id , so two servers starting together can't add a product twice
const idFor=title=>new mongoose.Types.ObjectId(crypto.createHash("md5").update(title).digest("hex").slice(0,24));

const loadProducts=()=>Promise.all(products.map(product=>
    Product.updateOne(
        {title:product.title},
        {$set:{...product,img:IMAGES+product.img},$setOnInsert:{_id:idFor(product.title)}},
        {upsert:true}
    ).catch(err=>{ if(err.code!==11000) throw err; })
));

const loadIfEmpty=async()=>{
    if(await Product.countDocuments()===0){
        await loadProducts();
        console.log("shop was empty , products loaded");
    }
};

module.exports={loadProducts,loadIfEmpty};

if(require.main===module){
    require("dotenv").config();
    (async()=>{
        mongoose.set("strictQuery",true);
        await mongoose.connect(process.env.MONGO_URL);
        await loadProducts();
        console.log("products in the shop: "+await Product.countDocuments());
        await mongoose.disconnect();
    })().catch(err=>{
        console.error("seeding failed: "+err.message);
        process.exit(1);
    });
}
