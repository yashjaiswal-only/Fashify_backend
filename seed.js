// Fills the shop with the products in products.json. Safe to run again: it updates by title and deletes nothing.
// Usage: node seed.js   (reads MONGO_URL from .env)
const mongoose=require("mongoose");
require("dotenv").config();
const Product=require("./models/Product");
const products=require("./products.json");

const IMAGES=process.env.IMAGE_URL || "https://fashify-client.netlify.app/products/";

(async()=>{
    mongoose.set("strictQuery",true);
    await mongoose.connect(process.env.MONGO_URL);
    for(const product of products){
        await Product.updateOne({title:product.title},{$set:{...product,img:IMAGES+product.img}},{upsert:true});
    }
    console.log("products in the shop: "+await Product.countDocuments());
    await mongoose.disconnect();
})().catch(err=>{
    console.error("seeding failed: "+err.message);
    process.exit(1);
});
