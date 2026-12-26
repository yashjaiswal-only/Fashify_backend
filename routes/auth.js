const router=require("express").Router();
const User =require("../models/User");
const bcrypt=require("bcryptjs");
const jwt=require("jsonwebtoken");

//user nave available
router.post("/find",async (req,res)=>{
    
    try{
        //only say whether the name is taken , never send the user itself
        const taken=await User.exists({username:String(req.body.username)});
        return res.status(200).json(Boolean(taken));

    } catch(err){
        res.status(500).json("error occur"+err); 
        return ;
    }

});

//REGISTER
router.post("/register",async (req,res)=>{
    if(!req.body.username || !req.body.password){
        return res.status(400).json("Username and password are required");
    }
    const newUser = new User({
        username:req.body.username,
        email:req.body.email,
        avatar:req.body.avatar,
        name:req.body.name?req.body.name:'User',
        ph:req.body.ph?req.body.ph:null,
        address:req.body.address?req.body.address:'INDIA',
        password:await bcrypt.hash(String(req.body.password),10),   //one way hash , nobody can turn it back into the password
    });
    //created a user obj of given schema
    // console.log('in the register');
    try{
        const user=await newUser.save();   //saved it        
        //we can't generate auth token here
        const {password,...others}=user._doc;
        return res.status(200).json(others);

    } catch(err){
        res.status(500).json("error occur"+err); 
        return ;
    }

});

//LOGIN
router.post("/login",async (req,res)=>{

    try{
        const user=await User.findOne({username:String(req.body.username)});//String() blocks query objects like {"$ne":null}
        if(!user){
            res.status(401).json("Wrong credentials")
            return ;
        }
        if(!await bcrypt.compare(String(req.body.password),user.password)){//if password is incorrect
            res.status(401).json("Wrong password")
            return ;
        }
        
        const accessToken =jwt.sign(
            {
            id:user._id,
            isAdmin:user.isAdmin,
            },
            process.env.JWT_SEC,
            {expiresIn:"100d"}
        );//this is auth token provided when succesfully login contains information about user_id and isAdmin
        const {password,...others}=user._doc;
        //way to exclude password from user to output
        
        return res.status(200).json({...others,accessToken});
         
    }
    catch(err){
        return res.status(500).json(err);
    }

});

module.exports=router;
