import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
import { AccessToken, RoomServiceClient } from "npm:livekit-server-sdk@2.13.3";

const cors={ "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods":"POST, OPTIONS", "Content-Type":"application/json" };
const reply=(data:Record<string,unknown>,status=200)=>new Response(JSON.stringify(data),{status,headers:cors});
const clean=(v:unknown,max:number)=>String(v??"").trim().slice(0,max);
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 if(req.method!=="POST") return reply({success:false,error:"POST প্রয়োজন।"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const auth=req.headers.get("Authorization")||"";
 if(!url||!anon||!service) return reply({success:false,error:"সার্ভার কনফিগারেশন নেই।"},503);
 if(!auth.startsWith("Bearer ")) return reply({success:false,error:"লগইন প্রয়োজন।"},401);
 const requestKey=req.headers.get("apikey")||anon;
 if(!requestKey) return reply({success:false,error:"API key পাওয়া যায়নি।"},503);
 const caller=createClient(url,requestKey,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:ud,error:ue}=await caller.auth.getUser();
 if(ue||!ud.user) return reply({success:false,error:"সেশন যাচাই করা যায়নি।"},401);
 const user=ud.user;
 let input:Record<string,unknown>;
 try{input=await req.json()}catch{return reply({success:false,error:"JSON অনুরোধ সঠিক নয়।"},400)}
 const action=clean(input.action,40);
 const flags:Record<string,string>={call_list:"voice_calling",call_create:"voice_calling",call_join:"voice_calling",call_end:"voice_calling",call_leave:"voice_calling",video_call_create:"video_calling",video_call_join:"video_calling",video_call_end:"video_calling",chat_send:"live_chat_streaming",chat_list:"live_chat_streaming",schedule_create:"live_session_platform",schedule_list:"live_session_platform",schedule_register:"live_session_platform",schedule_cancel:"live_session_platform",schedule_start:"live_session_platform",session_join:"live_session_platform",post_schedule_create:"automated_post_scheduling",post_schedule_list:"automated_post_scheduling",post_schedule_cancel:"automated_post_scheduling"};
 const featureKey=flags[action];
 if(!featureKey) return reply({success:false,error:"Action সমর্থিত নয়।"},400);
 try{
  const {data:feature,error:fe}=await db.from("platform_features").select("enabled,status,rollout_percent").eq("feature_key",featureKey).maybeSingle();
  if(fe) throw fe;
  if(!feature?.enabled||feature.status!=="active"||Number(feature.rollout_percent)<1) return reply({success:false,error:"এই ফিচারটি এখনো অ্যাডমিন প্যানেল থেকে চালু করা হয়নি।"},403);
  const {data:permission,error:pe}=await db.from("platform_feature_permissions").select("can_view,can_use").eq("feature_key",featureKey).eq("role_key","member").maybeSingle();
  if(pe) throw pe;
  if(!permission?.can_view||!permission?.can_use) return reply({success:false,error:"ব্যবহারের অনুমতি নেই।"},403);
  const lkUrlRaw=(Deno.env.get("LIVEKIT_URL")||"").trim(),lkKey=(Deno.env.get("LIVEKIT_API_KEY")||"").trim(),lkSecret=(Deno.env.get("LIVEKIT_API_SECRET")||"").trim();let lkUrl=lkUrlRaw;while(lkUrl.endsWith("/"))lkUrl=lkUrl.slice(0,-1);
  const tokenFor=async(room:string,canPublish:boolean)=>{if(!lkUrl||!lkKey||!lkSecret) throw new Error("LiveKit credentials are not configured");if(!(lkUrl.startsWith("wss://")||lkUrl.startsWith("ws://"))) throw new Error("LIVEKIT_URL অবশ্যই LiveKit WebSocket URL (wss://...) হতে হবে।");const roomService=new RoomServiceClient(lkUrl.replace("wss://","https://").replace("ws://","http://"),lkKey,lkSecret);try{await roomService.listRooms()}catch{throw new Error("LiveKit API Key/Secret এই LiveKit সার্ভারের সঙ্গে মিলছে না। একই LiveKit project-এর credentials ব্যবহার করুন।")}const token=new AccessToken(lkKey,lkSecret,{identity:user.id,name:clean(user.user_metadata?.display_name||user.email||"Member",80),ttl:"2h"});token.addGrant({roomJoin:true,room,canPublish,canSubscribe:true,canPublishData:true});const jwt=await token.toJwt();if(typeof jwt!=="string"||jwt.split(".").length!==3) throw new Error("LiveKit JWT তৈরি করা যায়নি।");return jwt};
  if(action==="call_list"){
   const {data:parts,error}=await db.from("call_participants").select("call_id,participant_role,joined_at").eq("user_id",user.id).order("joined_at",{ascending:false}).limit(30);
   if(error) throw error;
   const ids=(parts||[]).map((p:any)=>p.call_id);
   if(!ids.length) return reply({success:true,calls:[]});
   const {data:calls,error:ce}=await db.from("call_sessions").select("id,created_by,call_type,status,created_at,started_at,ended_at").in("id",ids).order("created_at",{ascending:false});
   if(ce) throw ce;
   return reply({success:true,calls:calls||[]});
  }
  if(action==="call_create"||action==="video_call_create"){
   const target=clean(input.target_user_id,64),type=action==="call_create"?"voice":"video";
   if(!target||target===user.id) return reply({success:false,error:"একজন বৈধ প্রাপক নির্বাচন করুন।"},400);
   const {data:profile,error}=await db.from("profiles").select("id,is_active,admin_deleted_at,admin_banned_until").eq("id",target).maybeSingle();
   if(error) throw error;
   if(!profile||profile.is_active===false||profile.admin_deleted_at|| (profile.admin_banned_until&&new Date(profile.admin_banned_until)>new Date())) return reply({success:false,error:"প্রাপক পাওয়া যায়নি বা যোগাযোগের জন্য উপলভ্য নন।"},404);
   const room="julm_call_"+crypto.randomUUID().replaceAll("-","");
   const {data:call,error:ce}=await db.from("call_sessions").insert({room_name:room,created_by:user.id,call_type:type,status:"ringing"}).select("id,room_name,call_type,status,created_at").single();
   if(ce) throw ce;
   const {error:partError}=await db.from("call_participants").insert([{call_id:call.id,user_id:user.id,participant_role:"host",joined_at:new Date().toISOString()},{call_id:call.id,user_id:target,participant_role:"callee"}]);
   if(partError) throw partError;
   return reply({success:true,call,server_url:lkUrl,token:await tokenFor(room,true)});
  }
  if(action==="call_join"||action==="video_call_join"){
   const id=clean(input.call_id,64);
   const {data:part,error}=await db.from("call_participants").select("participant_role,call_sessions(id,room_name,call_type,status,created_by)").eq("call_id",id).eq("user_id",user.id).maybeSingle();
   if(error) throw error;
   const call=(part as any)?.call_sessions;
   if(!part||!call||call.status==="ended"||call.status==="cancelled"||call.status==="missed") return reply({success:false,error:"কলটি আর উপলভ্য নেই অথবা আপনি অংশগ্রহণকারী নন।"},404);
   await db.from("call_participants").update({joined_at:new Date().toISOString(),left_at:null}).eq("call_id",id).eq("user_id",user.id);
   await db.from("call_sessions").update({status:"live",started_at:new Date().toISOString()}).eq("id",id).eq("status","ringing");
   return reply({success:true,call,server_url:lkUrl,token:await tokenFor(call.room_name,true)});
  }
  if(action==="call_end"||action==="video_call_end"){
   const id=clean(input.call_id,64);
   const {data:call,error}=await db.from("call_sessions").select("id,created_by").eq("id",id).maybeSingle();
   if(error) throw error;
   if(!call||call.created_by!==user.id) return reply({success:false,error:"শুধু কল শুরু করা ব্যবহারকারী কলটি শেষ করতে পারবেন।"},403);
   await db.from("call_sessions").update({status:"ended",ended_at:new Date().toISOString()}).eq("id",id);
   await db.from("call_participants").update({left_at:new Date().toISOString()}).eq("call_id",id).is("left_at",null);
   return reply({success:true});
  }
  if(action==="call_leave"){
   const id=clean(input.call_id,64);
   const {data:part,error}=await db.from("call_participants").select("participant_role").eq("call_id",id).eq("user_id",user.id).maybeSingle();
   if(error) throw error;
   if(!part) return reply({success:false,error:"আপনি এই কলের অংশগ্রহণকারী নন।"},403);
   const {data:call,error:ce}=await db.from("call_sessions").select("id,status").eq("id",id).maybeSingle();
   if(ce) throw ce;
   if(!call||["ended","cancelled","missed"].includes(call.status)) return reply({success:true});
   const now=new Date().toISOString();
   await db.from("call_participants").update({left_at:now}).eq("call_id",id).eq("user_id",user.id);
   if(call.status==="ringing"){
    await db.from("call_sessions").update({status:part.participant_role==="host"?"cancelled":"missed",ended_at:now}).eq("id",id).eq("status","ringing");
   }else{
    const {data:remaining,error:re}=await db.from("call_participants").select("user_id").eq("call_id",id).is("left_at",null);
    if(re) throw re;
    if(!remaining?.length) await db.from("call_sessions").update({status:"ended",ended_at:now}).eq("id",id).eq("status","live");
   }
   return reply({success:true});
  }
  if(action==="chat_list"||action==="chat_send"){
   const id=clean(input.session_id,64);
   const {data:session,error}=await db.from("live_stream_sessions").select("id,status,visibility,host_user_id").eq("id",id).maybeSingle();
   if(error) throw error;
   if(!session||session.status!=="live"||session.visibility!=="public") return reply({success:false,error:"পাবলিক লাইভ সেশন পাওয়া যায়নি।"},404);
   if(action==="chat_send"){
    const body=clean(input.body,1000);
    if(!body) return reply({success:false,error:"চ্যাট বার্তা খালি রাখা যাবে না।"},400);
    const {data:message,error:me}=await db.from("live_chat_messages").insert({session_id:id,sender_id:user.id,body}).select("id,session_id,sender_id,body,created_at").single();
    if(me) throw me;
    return reply({success:true,message});
   }
   const {data:messages,error:le}=await db.from("live_chat_messages").select("id,sender_id,body,created_at").eq("session_id",id).is("deleted_at",null).order("created_at",{ascending:false}).limit(100);
   if(le) throw le;
   const senderIds=[...new Set((messages||[]).map((m:any)=>m.sender_id))];
   const {data:profiles,error:pr}=senderIds.length?await db.from("profiles").select("id,display_name,username,avatar_url").in("id",senderIds):{data:[],error:null};
   if(pr) throw pr;
   const names=new Map((profiles||[]).map((p:any)=>[p.id,p]));
   return reply({success:true,messages:(messages||[]).reverse().map((m:any)=>({...m,profile:names.get(m.sender_id)||null}))});
  }
  if(action==="post_schedule_create"){
   const content=clean(input.content,10000),mediaUrl=clean(input.media_url,2000)||null,mediaType=clean(input.media_type,30)||null,visibility=clean(input.visibility,20)||"public",scheduledAt=clean(input.scheduled_at,50),date=new Date(scheduledAt);
   if(!content||!Number.isFinite(date.getTime())||date.getTime()<Date.now()+60000||date.getTime()>Date.now()+365*86400000||!["public","followers","private"].includes(visibility)) return reply({success:false,error:"পোস্টের লেখা, গোপনীয়তা ও আগামী ১ মিনিট থেকে ১ বছরের মধ্যে সময় দিন।"},400);
   const {data:scheduled,error}=await db.from("scheduled_posts").insert({user_id:user.id,content,media_url:mediaUrl,media_type:mediaType,visibility,scheduled_at:date.toISOString()}).select("id,content,media_url,media_type,visibility,scheduled_at,status,created_at").single();
   if(error) throw error;
   return reply({success:true,scheduled_post:scheduled});
  }
  if(action==="post_schedule_list"){
   const {data:scheduled,error}=await db.from("scheduled_posts").select("id,content,media_url,media_type,visibility,scheduled_at,status,published_post_id,last_error,created_at").eq("user_id",user.id).order("scheduled_at",{ascending:true}).limit(100);
   if(error) throw error;
   return reply({success:true,scheduled_posts:scheduled||[]});
  }
  if(action==="post_schedule_cancel"){
   const id=clean(input.scheduled_post_id,64);
   const {data:scheduled,error}=await db.from("scheduled_posts").select("id,status").eq("id",id).eq("user_id",user.id).maybeSingle();
   if(error) throw error;
   if(!scheduled||scheduled.status!=="pending") return reply({success:false,error:"শুধু Pending পোস্ট বাতিল করা যাবে।"},404);
   const {error:cancelError}=await db.from("scheduled_posts").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",id).eq("user_id",user.id);
   if(cancelError) throw cancelError;
   return reply({success:true});
  }
  if(action==="schedule_create"){
   const title=clean(input.title,120),description=clean(input.description,2000),scheduledAt=clean(input.scheduled_at,50),date=new Date(scheduledAt);
   if(title.length<3||!Number.isFinite(date.getTime())||date.getTime()<Date.now()+60000||date.getTime()>Date.now()+90*86400000) return reply({success:false,error:"শিরোনাম ৩-১২০ অক্ষর এবং সময় আগামী ১ মিনিট থেকে ৯০ দিনের মধ্যে হতে হবে।"},400);
   const room="julm_scheduled_"+crypto.randomUUID().replaceAll("-","");
   const {data:session,error}=await db.from("live_stream_sessions").insert({host_user_id:user.id,title,description,room_name:room,status:"scheduled",visibility:"public",session_type:"scheduled",scheduled_at:date.toISOString()}).select("id,title,description,status,scheduled_at,created_at").single();
   if(error) throw error;
   return reply({success:true,session});
  }
  if(action==="schedule_list"){
   const {data:sessions,error}=await db.from("live_stream_sessions").select("id,host_user_id,title,description,status,scheduled_at,viewer_count").eq("session_type","scheduled").eq("visibility","public").gte("scheduled_at",new Date().toISOString()).order("scheduled_at",{ascending:true}).limit(100);
   if(error) throw error;
   return reply({success:true,sessions:sessions||[]});
  }
  if(action==="schedule_register"){
   const id=clean(input.session_id,64);
   const {data:session,error}=await db.from("live_stream_sessions").select("id,status,scheduled_at").eq("id",id).eq("session_type","scheduled").maybeSingle();
   if(error) throw error;
   if(!session||session.status!=="scheduled"||new Date(session.scheduled_at||0)<=new Date()) return reply({success:false,error:"নিবন্ধনের জন্য সেশনটি উপলভ্য নয়।"},404);
   const {error:re}=await db.from("live_session_registrations").upsert({session_id:id,user_id:user.id},{onConflict:"session_id,user_id"});
   if(re) throw re;
   return reply({success:true,message:"সেশনে নিবন্ধন সম্পন্ন হয়েছে।"});
  }
  if(action==="schedule_cancel"){
   const id=clean(input.session_id,64);
   const {data:session,error}=await db.from("live_stream_sessions").select("id,host_user_id,status").eq("id",id).maybeSingle();
   if(error) throw error;
   if(!session||session.host_user_id!==user.id||session.status!=="scheduled") return reply({success:false,error:"শুধু নিজের নির্ধারিত সেশন বাতিল করা যাবে।"},403);
   await db.from("live_stream_sessions").update({status:"cancelled"}).eq("id",id);
   return reply({success:true});
  }
  if(action==="schedule_start"||action==="session_join"){
   const id=clean(input.session_id,64);
   const {data:session,error}=await db.from("live_stream_sessions").select("id,host_user_id,room_name,title,status,visibility,scheduled_at").eq("id",id).maybeSingle();
   if(error) throw error;
   if(!session) return reply({success:false,error:"সেশন পাওয়া যায়নি।"},404);
   const host=session.host_user_id===user.id;
   if(action==="schedule_start"){
    if(!host||session.status!=="scheduled") return reply({success:false,error:"শুধু সেশনের মালিক নির্ধারিত লাইভ শুরু করতে পারবেন।"},403);
    await db.from("live_stream_sessions").update({status:"live",started_at:new Date().toISOString()}).eq("id",id);
   }else if(session.status!=="live"||(!host&&session.visibility!=="public")) return reply({success:false,error:"সেশনটি এখন লাইভ নয় অথবা প্রবেশাধিকার নেই।"},403);
   if(!host){const {data:reg}=await db.from("live_session_registrations").select("session_id").eq("session_id",id).eq("user_id",user.id).maybeSingle();if(!reg&&session.visibility!=="public")return reply({success:false,error:"নিবন্ধন প্রয়োজন।"},403)}
   const {data:part}=await db.from("live_stream_participants").upsert({session_id:id,user_id:user.id,participant_role:host?"host":"viewer",left_at:null},{onConflict:"session_id,user_id"}).select("session_id").maybeSingle();
   return reply({success:true,session,server_url:lkUrl,token:await tokenFor(session.room_name,host)});
  }
  return reply({success:false,error:"Action সমর্থিত নয়।"},400);
 }catch(e){console.error("communications-api",e);const msg=e instanceof Error?e.message:"Internal error";return reply({success:false,error:msg.includes("credentials are not configured")?"LiveKit API credentials এখনো সেট করা হয়নি।":"সার্ভার অনুরোধটি সম্পন্ন করতে পারেনি।"},500)}
});
