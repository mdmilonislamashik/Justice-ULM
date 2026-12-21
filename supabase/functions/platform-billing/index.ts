import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, GET, OPTIONS","Content-Type":"application/json"};
const json=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const redirect=(result:string)=>Response.redirect((Deno.env.get("APP_BASE_URL")||"https://justice-ulm.vercel.app")+"/#/admin-control?billing_payment="+encodeURIComponent(result),303);
const text=(v:unknown)=>String(v??"").trim();
const env=(k:string)=>Deno.env.get(k)||"";
const validUuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
const fetch30=(u:string,i:RequestInit)=>fetch(u,{...i,signal:AbortSignal.timeout(30000)});
const readPayload=async(req:Request)=>{if((req.headers.get("content-type")||"").includes("application/json"))return await req.json() as Record<string,unknown>;const f=await req.formData();return Object.fromEntries(f.entries()) as Record<string,unknown>;};
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 const sbUrl=env("SUPABASE_URL"),anon=env("SUPABASE_ANON_KEY")||env("SUPABASE_PUBLISHABLE_KEY"),service=env("SUPABASE_SERVICE_ROLE_KEY");
 if(!sbUrl||!anon||!service)return json({success:false,error:"Supabase server configuration is incomplete."},503);
 const admin=createClient(sbUrl,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const url=new URL(req.url),action=url.searchParams.get("action")||"";
 const fail=async(id:string,status:"failed"|"cancelled",message:string,payload:Record<string,unknown>={})=>{await admin.from("platform_payment_transactions").update({status,error_message:message.slice(0,500),callback_payload:payload,updated_at:new Date().toISOString()}).eq("id",id).in("status",["pending","processing"]);};
 const finalize=async(tx:any,providerTxn:string,amount:number,currency:string,validation:Record<string,unknown>)=>{const r=await admin.rpc("finalize_platform_gateway_payment",{p_transaction_id:tx.id,p_provider_transaction_id:providerTxn,p_amount:amount,p_currency:currency,p_validation:validation});if(r.error)throw r.error;};
 const getBkashToken=async()=>{
  const sandbox=env("BKASH_SANDBOX")!=="false",base=(sandbox?"https://tokenized.sandbox.bka.sh":"https://tokenized.pay.bka.sh")+"/v1.2.0-beta/tokenized/checkout";
  const appKey=env("BKASH_APP_KEY"),appSecret=env("BKASH_APP_SECRET"),username=env("BKASH_USERNAME"),password=env("BKASH_PASSWORD");
  if(!appKey||!appSecret||!username||!password)throw new Error("bKash merchant credentials are not configured.");
  const cachedRes=await admin.from("platform_gateway_tokens").select("*").eq("provider","bkash").maybeSingle(),cached=cachedRes.data;
  if(cached?.id_token&&new Date(cached.expires_at).getTime()>Date.now()+60000)return {base,token:cached.id_token};
  const headers={"Content-Type":"application/json","Accept":"application/json",username,password,"X-App-Key":appKey};
  const refresh=!!cached?.refresh_token;
  const resp=await fetch30(base+"/token/"+(refresh?"refresh":"grant"),{method:"POST",headers,body:JSON.stringify(refresh?{app_key:appKey,app_secret:appSecret,refresh_token:cached.refresh_token}:{app_key:appKey,app_secret:appSecret})});
  const data=await resp.json();
  if(!resp.ok||!data.id_token)throw new Error("bKash authentication failed: "+text(data.statusMessage||data.errorMessage||resp.status));
  const expires=Math.max(300,Number(data.expires_in||3600));
  const save=await admin.from("platform_gateway_tokens").upsert({provider:"bkash",id_token:data.id_token,refresh_token:data.refresh_token||cached?.refresh_token,expires_at:new Date(Date.now()+expires*1000).toISOString(),updated_at:new Date().toISOString()});
  if(save.error)throw save.error;
  return {base,token:data.id_token};
 };
 try{
  if(action==="bkash_callback"){
   if(req.method!=="GET")return redirect("failed");
   const paymentID=url.searchParams.get("paymentID")||"",status=url.searchParams.get("status")||"";
   const found=await admin.from("platform_payment_transactions").select("*").eq("provider","bkash").eq("provider_session_id",paymentID).maybeSingle(),tx=found.data;
   if(!tx)return redirect("not_found");
   if(status!=="success"){await fail(tx.id,status==="cancel"?"cancelled":"failed","bKash checkout "+status,{paymentID,status});return redirect(status==="cancel"?"cancelled":"failed");}
   const auth=await getBkashToken(),resp=await fetch30(auth.base+"/execute",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json",Authorization:auth.token,"X-App-Key":env("BKASH_APP_KEY")},body:JSON.stringify({paymentID})});
   const data=await resp.json();
   if(!resp.ok||data.transactionStatus!=="Completed"||Number(data.amount)!==Number(tx.amount)||String(data.currency||"BDT").toUpperCase()!=="BDT"||!data.trxID){await fail(tx.id,"failed","bKash payment could not be verified.",data);return redirect("verification_failed");}
   await finalize(tx,String(data.trxID),Number(data.amount),"BDT",data);return redirect("success");
  }
  if(action==="ssl_callback"||action==="ssl_ipn"){
   if(req.method!=="POST")return json({success:false,error:"POST required"},405);
   const payload=await readPayload(req),tranId=text(payload.tran_id),status=text(payload.status).toUpperCase();
   const found=await admin.from("platform_payment_transactions").select("*").eq("provider","sslcommerz").eq("merchant_reference",tranId).maybeSingle(),tx=found.data;
   if(!tx)return action==="ssl_ipn"?json({success:false},404):redirect("not_found");
   if(!payload.val_id){await fail(tx.id,status==="CANCELLED"?"cancelled":"failed","SSLCommerz reported "+status,payload);return action==="ssl_ipn"?json({success:true}):redirect(status==="CANCELLED"?"cancelled":"failed");}
   const storeId=env("SSLCOMMERZ_STORE_ID"),storePass=env("SSLCOMMERZ_STORE_PASSWORD");
   if(!storeId||!storePass)return json({success:false,error:"SSLCommerz credentials are not configured."},503);
   const base=env("SSLCOMMERZ_SANDBOX")!=="false"?"https://sandbox.sslcommerz.com":"https://securepay.sslcommerz.com";
   const vurl=new URL(base+"/validator/api/validationserverAPI.php");
   vurl.searchParams.set("val_id",text(payload.val_id));vurl.searchParams.set("store_id",storeId);vurl.searchParams.set("store_passwd",storePass);vurl.searchParams.set("format","json");
   const vr=await fetch30(vurl.toString(),{method:"GET"}),validation=await vr.json();
   const valid=vr.ok&&["VALID","VALIDATED"].includes(String(validation.status||"").toUpperCase())&&String(validation.tran_id)===tx.merchant_reference&&Number(validation.amount)===Number(tx.amount)&&String(validation.currency||"").toUpperCase()===tx.currency&&String(validation.risk_level??"0")==="0";
   if(!valid){
    await admin.from("platform_payment_transactions").update({status:"processing",callback_payload:payload,validation_response:validation,error_message:"Payment requires manual review; risk or validation mismatch.",updated_at:new Date().toISOString()}).eq("id",tx.id).in("status",["pending","processing"]);
    return action==="ssl_ipn"?json({success:true,review_required:true}):redirect("review_required");
   }
   await finalize(tx,text(validation.bank_tran_id||validation.tran_id),Number(validation.amount),String(validation.currency),validation);
   return action==="ssl_ipn"?json({success:true}):redirect("success");
  }
  if(req.method!=="POST")return json({success:false,error:"POST required"},405);
  const authHeader=req.headers.get("Authorization")||"";
  if(!authHeader.startsWith("Bearer "))return json({success:false,error:"Login required."},401);
  const caller=createClient(sbUrl,anon,{global:{headers:{Authorization:authHeader}},auth:{persistSession:false,autoRefreshToken:false}});
  const userRes=await caller.auth.getUser();
  if(userRes.error||!userRes.data.user)return json({success:false,error:"Login session could not be verified."},401);
  const role=await caller.rpc("is_ad_center_admin");
  if(role.error||role.data!==true)return json({success:false,error:"Admin permission required."},403);
  const body=await req.json();
  if(body.action!=="create_checkout")return json({success:false,error:"Unknown action."},400);
  const expenseId=text(body.expenseId),provider=text(body.provider),phone=text(body.phone);
  if(!validUuid(expenseId)||!["sslcommerz","bkash"].includes(provider))return json({success:false,error:"Invalid bill or provider."},400);
  if(!/^01[3-9]\d{8}$/.test(phone))return json({success:false,error:"Enter a valid Bangladesh mobile number (01XXXXXXXXX)."},400);
  const eRes=await admin.from("platform_expenses").select("*").eq("id",expenseId).maybeSingle(),expense=eRes.data;
  if(eRes.error||!expense||expense.status==="cancelled")return json({success:false,error:"Bill not found or cancelled."},404);
  if(expense.currency!=="BDT")return json({success:false,error:"Bangladesh gateways accept BDT bills only. Pay USD bills through vendor billing."},400);
  const pRes=await admin.from("platform_expense_payments").select("amount").eq("expense_id",expenseId);
  if(pRes.error)throw pRes.error;
  const paid=(pRes.data||[]).reduce((s:number,p:any)=>s+Number(p.amount||0),0),amount=Math.round((Number(expense.amount)-paid)*100)/100;
  if(amount<=0||expense.status==="paid")return json({success:false,error:"This bill has no outstanding balance."},409);
  const expiry=new Date(Date.now()-20*60*1000).toISOString();
  await admin.from("platform_payment_transactions").update({status:"failed",error_message:"Checkout session expired.",updated_at:new Date().toISOString()}).eq("expense_id",expenseId).in("status",["pending","processing"]).lt("created_at",expiry);
  const active=await admin.from("platform_payment_transactions").select("id,provider,checkout_url").eq("expense_id",expenseId).in("status",["pending","processing"]).maybeSingle();
  if(active.error)throw active.error;
  if(active.data){
   if(active.data.checkout_url)return json({success:true,checkoutUrl:active.data.checkout_url,transactionId:active.data.id,reused:true});
   return json({success:false,error:"A payment session is already being created. Please wait a moment and retry."},409);
  }
  const merchantRef="JULM"+Date.now()+crypto.randomUUID().replaceAll("-","").slice(0,8);
  const ins=await admin.from("platform_payment_transactions").insert({expense_id:expenseId,provider,merchant_reference:merchantRef,amount,currency:"BDT",status:"pending",created_by:userRes.data.user.id}).select("*").single();
  if(ins.error)throw ins.error;
  const tx=ins.data,callbackBase=sbUrl+"/functions/v1/platform-billing";
  if(provider==="sslcommerz"){
   const storeId=env("SSLCOMMERZ_STORE_ID"),storePass=env("SSLCOMMERZ_STORE_PASSWORD");
   if(!storeId||!storePass){await fail(tx.id,"failed","SSLCommerz merchant credentials are not configured.");return json({success:false,error:"SSLCommerz merchant credentials are not configured yet."},503);}
   const sandbox=env("SSLCOMMERZ_SANDBOX")!=="false",gateway=sandbox?"https://sandbox.sslcommerz.com/gwprocess/v4/api.php":"https://securepay.sslcommerz.com/gwprocess/v4/api.php";
   const form=new URLSearchParams({store_id:storeId,store_passwd:storePass,total_amount:amount.toFixed(2),currency:"BDT",tran_id:merchantRef,success_url:callbackBase+"?action=ssl_callback",fail_url:callbackBase+"?action=ssl_callback",cancel_url:callbackBase+"?action=ssl_callback",ipn_url:callbackBase+"?action=ssl_ipn",cus_name:userRes.data.user.user_metadata?.full_name||"Justice ULM Admin",cus_email:userRes.data.user.email||"admin@justice-ulm.invalid",cus_add1:"Bangladesh",cus_city:"Dhaka",cus_country:"Bangladesh",cus_phone:phone,shipping_method:"NO",product_name:expense.title,product_category:"Platform bill",product_profile:"general"});
   const resp=await fetch30(gateway,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form}),data=await resp.json();
   if(!resp.ok||data.status!=="SUCCESS"||!data.GatewayPageURL){await fail(tx.id,"failed","SSLCommerz checkout session failed.",data);return json({success:false,error:"SSLCommerz could not start checkout. Check merchant setup."},502);}
   const upd=await admin.from("platform_payment_transactions").update({checkout_url:data.GatewayPageURL,provider_session_id:data.sessionkey,updated_at:new Date().toISOString()}).eq("id",tx.id);if(upd.error)throw upd.error;
   return json({success:true,checkoutUrl:data.GatewayPageURL,transactionId:tx.id});
  }
  const auth=await getBkashToken(),resp=await fetch30(auth.base+"/create",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json",Authorization:auth.token,"X-App-Key":env("BKASH_APP_KEY")},body:JSON.stringify({mode:"0011",payerReference:phone,callbackURL:callbackBase+"?action=bkash_callback",amount:amount.toFixed(2),currency:"BDT",intent:"sale",merchantInvoiceNumber:merchantRef})}),data=await resp.json();
  if(!resp.ok||!data.paymentID||!data.bkashURL){await fail(tx.id,"failed","bKash checkout session failed.",data);return json({success:false,error:"bKash could not start checkout. Check merchant setup."},502);}
  const upd=await admin.from("platform_payment_transactions").update({provider_session_id:data.paymentID,checkout_url:data.bkashURL,updated_at:new Date().toISOString()}).eq("id",tx.id);if(upd.error)throw upd.error;
  return json({success:true,checkoutUrl:data.bkashURL,transactionId:tx.id});
 }catch(err){console.error("platform-billing error",err);return json({success:false,error:err instanceof Error?err.message:"Payment operation failed."},500);}
});