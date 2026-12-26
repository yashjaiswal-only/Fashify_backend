//talks to PayPal from the server , so the browser is never trusted about a payment
const BASE=process.env.PAYPAL_API || "https://api-m.sandbox.paypal.com";   //test mode unless told otherwise
const clientId=()=>process.env.REACT_APP_PAYPAL_CLIENT_ID;
const secret=()=>process.env.PAYPAL_CLIENT_SECRET;

//PayPal sends the buyer here itself when its window has lost touch with the shop
const SHOP=(process.env.SHOP_URL || "https://fashify-client.netlify.app").replace(/\/+$/,"");

const isReady=()=>Boolean(clientId() && secret());

const request=async(path,options={})=>{
    const res=await fetch(BASE+path,{...options,signal:AbortSignal.timeout(15000)});
    const data=await res.json().catch(()=>({}));
    if(!res.ok){
        const err=new Error(data.message || data.error_description || "PayPal request failed");
        err.issue=data.details && data.details[0] && data.details[0].issue;
        throw err;
    }
    return data;
}

const getToken=async()=>{
    const {access_token}=await request("/v1/oauth2/token",{
        method:"POST",
        headers:{
            Authorization:"Basic "+Buffer.from(clientId()+":"+secret()).toString("base64"),
            "Content-Type":"application/x-www-form-urlencoded",
        },
        body:"grant_type=client_credentials",
    });
    return access_token;
}

const call=async(method,path,body,requestId)=>request(path,{
    method,
    headers:{
        Authorization:"Bearer "+await getToken(),
        "Content-Type":"application/json",
        Prefer:"return=representation",
        ...(requestId && {"PayPal-Request-Id":requestId}),  //PayPal ignores a repeat of the same request
    },
    ...(body && {body:JSON.stringify(body)}),
});

const createPayment=(amount,orderId)=>call("POST","/v2/checkout/orders",{
    intent:"CAPTURE",
    purchase_units:[{
        custom_id:orderId,
        amount:{currency_code:"USD",value:amount.toFixed(2)},
    }],
    //set here and not under payment_source.paypal , because the card button uses the same payment
    application_context:{
        return_url:SHOP+"/paypal/return",
        cancel_url:SHOP+"/cart",
        user_action:"PAY_NOW",
    },
},"create-"+orderId);

const capturePayment=async(paypalOrderId)=>{
    try{
        return await call("POST",`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,{},"capture-"+paypalOrderId);
    }
    catch(err){
        //already taken by an earlier try , so just read the result
        if(err.issue==="ORDER_ALREADY_CAPTURED") return call("GET",`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`);
        throw err;
    }
}

module.exports={isReady,createPayment,capturePayment};
