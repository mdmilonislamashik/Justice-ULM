import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const categories=new Set(["corruption","bribery","public_service","police_misconduct","land_fraud","financial_fraud","violence","harassment","cybercrime","labour_rights","consumer_rights","environment","human_rights","other"]);
const statuses:Record<string,string>={submitted:"অভিযোগ জমা হয়েছে",under_review:"পর্যালোচনাধীন",need_information:"অতিরিক্ত তথ্য প্রয়োজন",referred:"সংশ্লিষ্ট কর্তৃপক্ষের কাছে পাঠানোর জন্য চিহ্নিত",resolved:"নিষ্পত্তি হয়েছে",closed:"বন্ধ",rejected:"গ্রহণ করা হয়নি"};
const allowedMime=new Set(["application/pdf","image/jpeg","image/png","image/webp","audio/mpeg","audio/mp4","video/mp4"]);
async function sha256(value:string){const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");}
function validText(value:unknown,min:number,max:number){return typeof value==="string"&&value.trim().length>=min&&value.length<=max;}
async function getCase(admin:any,caseNumber:string,token:string){return await admin.from("justice_cases").select("id,case_number,access_token_hash,evidence_paths").eq("case_number",caseNumber.trim()).eq("access_token_hash",await sha256(token.trim())).maybeSingle();}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return respond({ok:false,message:"POST required"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!serviceKey)return respond({ok:false,message:"সার্ভিস সাময়িকভাবে অনুপলব্ধ।"},503);
  const admin=createClient(url,serviceKey,{auth:{persistSession:false}});
  const body=await req.json().catch(()=>null);
  if(!body||typeof body.action!=="string")return respond({ok:false,message:"অনুরোধটি সঠিক নয়।"},400);
  const authorization=req.headers.get("Authorization")??"";
  const anonKey=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"";
  let adminUserId:string|null=null;
  if(["admin-list","admin-update","admin-evidence"].includes(body.action)){
   if(!authorization.startsWith("Bearer ")||!anonKey)return respond({ok:false,message:"প্রশাসনিক লগইন প্রয়োজন।"},401);
   const userClient=createClient(url,anonKey,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
   const {data:userData}=await userClient.auth.getUser();
   adminUserId=userData.user?.id??null;
   if(!adminUserId)return respond({ok:false,message:"লগইন যাচাই করা যায়নি।"},401);
   const {data:role}=await admin.from("justice_admins").select("role").eq("user_id",adminUserId).maybeSingle();
   if(!role)return respond({ok:false,message:"এই অ্যাকাউন্টে অভিযোগ ব্যবস্থাপনার অনুমতি নেই।"},403);
  }
  if(body.action==="admin-list"){
   const {data,error}=await admin.from("justice_cases").select("id,case_number,category,district,upazila,incident_date,title,description,alleged_entity,status,urgency,is_anonymous,created_at,updated_at,evidence_paths,admin_notes,public_summary").order("created_at",{ascending:false}).limit(100);
   if(error)return respond({ok:false,message:"অভিযোগের তালিকা পাওয়া যায়নি।"},500);
   return respond({ok:true,cases:(data??[]).map((row:any)=>({...row,evidence_count:Array.isArray(row.evidence_paths)?row.evidence_paths.length:0,evidence_paths:undefined}))});
  }
  if(body.action==="admin-update"){
   if(!validText(body.case_id,20,50)||!["submitted","under_review","need_information","referred","resolved","closed","rejected"].includes(body.status))return respond({ok:false,message:"কেসের অবস্থা সঠিক নয়।"},400);
   const patch={status:body.status,admin_notes:typeof body.admin_notes==="string"?body.admin_notes.slice(0,8000):null,public_summary:typeof body.public_summary==="string"?body.public_summary.slice(0,3000):null};
   const {data,error}=await admin.from("justice_cases").update(patch).eq("id",body.case_id).select("id,case_number,status,updated_at").maybeSingle();
   if(error||!data)return respond({ok:false,message:"কেস আপডেট করা যায়নি।"},500);
   await admin.from("justice_case_audit").insert({case_id:data.id,actor_id:adminUserId,action:"status_changed",details:{status:body.status}});
   return respond({ok:true,case:data,message:"কেসের তথ্য আপডেট হয়েছে।"});
  }
  if(body.action==="admin-evidence"){
   if(!validText(body.case_id,20,50)||!validText(body.path,10,220))return respond({ok:false,message:"ফাইলের তথ্য সঠিক নয়।"},400);
   const {data:row,error}=await admin.from("justice_cases").select("case_number,evidence_paths").eq("id",body.case_id).maybeSingle();
   if(error||!row||!Array.isArray(row.evidence_paths)||!row.evidence_paths.includes(body.path)||!body.path.startsWith(row.case_number+"/"))return respond({ok:false,message:"ফাইল পাওয়া যায়নি।"},404);
   const {data,error:signError}=await admin.storage.from("justice-evidence").createSignedUrl(body.path,120);
   if(signError||!data)return respond({ok:false,message:"ফাইলের নিরাপদ লিংক তৈরি হয়নি।"},500);
   return respond({ok:true,url:data.signedUrl});
  }
  if(body.action==="submit"){
   if(!categories.has(body.category))return respond({ok:false,message:"অভিযোগের ধরন নির্বাচন করুন।"},400);
   if(!validText(body.title,5,180))return respond({ok:false,message:"শিরোনাম ৫ থেকে ১৮০ অক্ষরের মধ্যে দিন।"},400);
   if(!validText(body.description,30,12000))return respond({ok:false,message:"বিস্তারিত বিবরণ ৩০ থেকে ১২,০০০ অক্ষরের মধ্যে লিখুন।"},400);
   let reporterId:string|null=null;
   const authorization=req.headers.get("Authorization")??"";
   if(authorization.startsWith("Bearer ")){
    const anonKey=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"";
    if(anonKey){const userClient=createClient(url,anonKey,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});const {data}=await userClient.auth.getUser();reporterId=data.user?.id??null;}
   }
   const rawToken=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
   const caseNumber="JULM-"+new Date().getUTCFullYear()+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
   const {error}=await admin.from("justice_cases").insert({
    case_number:caseNumber,access_token_hash:await sha256(rawToken),is_anonymous:body.is_anonymous!==false,
    reporter_user_id:body.is_anonymous===false?reporterId:null,category:body.category,
    district:typeof body.district==="string"?body.district.slice(0,100):null,
    upazila:typeof body.upazila==="string"?body.upazila.slice(0,100):null,
    incident_date:typeof body.incident_date==="string"&&/^\\d{4}-\\d{2}-\\d{2}$/.test(body.incident_date)?body.incident_date:null,
    title:body.title.trim(),description:body.description.trim(),
    alleged_entity:typeof body.alleged_entity==="string"?body.alleged_entity.slice(0,180):null,
    evidence_paths:[],urgency:["normal","high","urgent"].includes(body.urgency)?body.urgency:"normal"
   });
   if(error)return respond({ok:false,message:"অভিযোগ জমা দেওয়া যায়নি। পরে আবার চেষ্টা করুন।"},500);
   return respond({ok:true,case_number:caseNumber,access_token:rawToken,message:"অভিযোগটি নিরাপদে জমা হয়েছে। কেস নম্বর ও গোপন অ্যাক্সেস কোড সংরক্ষণ করুন।"});
  }
  if(body.action==="create-upload"){
   if(!validText(body.case_number,8,40)||!validText(body.access_token,32,100))return respond({ok:false,message:"কেস নম্বর অথবা অ্যাক্সেস কোড সঠিক নয়।"},400);
   if(!validText(body.file_name,1,180)||typeof body.mime_type!=="string"||!allowedMime.has(body.mime_type)||!Number.isInteger(body.size_bytes)||body.size_bytes<1||body.size_bytes>10485760)return respond({ok:false,message:"ফাইলের ধরন সমর্থিত নয় অথবা ফাইল ১০ MB-এর বেশি।"},400);
   const {data:row,error}=await getCase(admin,body.case_number,body.access_token);
   if(error||!row)return respond({ok:false,message:"কেসের তথ্য যাচাই করা যায়নি।"},404);
   const existing=Array.isArray(row.evidence_paths)?row.evidence_paths:[];
   if(existing.length>=5)return respond({ok:false,message:"সর্বোচ্চ ৫টি প্রমাণ ফাইল যুক্ত করা যাবে।"},400);
   const ext=(body.file_name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,8);
   const path=row.case_number+"/"+crypto.randomUUID()+"."+ext;
   const {data,error:signError}=await admin.storage.from("justice-evidence").createSignedUploadUrl(path,{upsert:false});
   if(signError||!data)return respond({ok:false,message:"ফাইল আপলোডের লিংক তৈরি করা যায়নি।"},500);
   return respond({ok:true,path,token:data.token});
  }
  if(body.action==="complete-upload"){
   if(!validText(body.case_number,8,40)||!validText(body.access_token,32,100)||!validText(body.path,10,220))return respond({ok:false,message:"আপলোড তথ্য সঠিক নয়।"},400);
   const {data:row,error}=await getCase(admin,body.case_number,body.access_token);
   if(error||!row||!body.path.startsWith(row.case_number+"/"))return respond({ok:false,message:"কেস বা ফাইল যাচাই করা যায়নি।"},404);
   const existing=Array.isArray(row.evidence_paths)?row.evidence_paths:[];
   if(!existing.includes(body.path)&&existing.length>=5)return respond({ok:false,message:"সর্বোচ্চ ৫টি প্রমাণ ফাইল যুক্ত করা যাবে।"},400);
   const {data:obj}=await admin.storage.from("justice-evidence").list(row.case_number,{search:body.path.split("/").pop()});
   if(!obj?.length)return respond({ok:false,message:"ফাইলটি Storage-এ পাওয়া যায়নি।"},404);
   const paths=[...existing.filter((p:string)=>p!==body.path),body.path];
   const {error:updateError}=await admin.from("justice_cases").update({evidence_paths:paths}).eq("id",row.id);
   if(updateError)return respond({ok:false,message:"ফাইলের তথ্য সংরক্ষণ করা যায়নি।"},500);
   await admin.from("justice_case_audit").insert({case_id:row.id,action:"evidence_added",details:{file_count:paths.length}});
   return respond({ok:true,message:"প্রমাণ ফাইল নিরাপদে যুক্ত হয়েছে।"});
  }
  if(body.action==="status"){
   if(!validText(body.case_number,8,40)||!validText(body.access_token,32,100))return respond({ok:false,message:"কেস নম্বর অথবা গোপন অ্যাক্সেস কোড সঠিক নয়।"},400);
   const {data,error}=await admin.from("justice_cases").select("case_number,status,category,title,created_at,updated_at,public_summary,evidence_paths").eq("case_number",body.case_number.trim()).eq("access_token_hash",await sha256(body.access_token.trim())).maybeSingle();
   if(error||!data)return respond({ok:false,message:"কেস পাওয়া যায়নি। তথ্য আবার যাচাই করুন।"},404);
   return respond({ok:true,case:{...data,evidence_count:Array.isArray(data.evidence_paths)?data.evidence_paths.length:0,evidence_paths:undefined,status_label:statuses[data.status]??"অবস্থা হালনাগাদ হচ্ছে"}});
  }
  return respond({ok:false,message:"অজানা অনুরোধ।"},400);
 }catch{return respond({ok:false,message:"সার্ভারে সমস্যা হয়েছে। পরে আবার চেষ্টা করুন।"},500);}
});