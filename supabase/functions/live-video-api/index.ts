import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
import { AccessToken } from "npm:livekit-server-sdk@2.13.3";

const headers = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods":"POST, OPTIONS", "Content-Type":"application/json" };
const reply=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers});
 if(req.method!=="POST") return reply({success:false,error:"অনুমোদিত পদ্ধতি নয়।"},405);
 const url=Deno.env.get("SUPABASE_URL");
 const anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
 const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const auth=req.headers.get("Authorization")||"";
 if(!url||!anon||!service) return reply({success:false,error:"সার্ভার কনফিগারেশন সম্পূর্ণ নয়।"},503);
 if(!auth.startsWith("Bearer ")) return reply({success:false,error:"লগইন প্রয়োজন।"},401);
 const caller=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await caller.auth.getUser();
 if(userError||!userData.user) return reply({success:false,error:"লগইন সেশন যাচাই করা যায়নি।"},401);
 const user=userData.user;
 let body:Record<string,unknown>;
 try{body=await req.json()}catch{return reply({success:false,error:"অনুরোধের তথ্য সঠিক নয়।"},400)}
 const action=String(body.action||"");
 try{
  const {data:feature,error:featureError}=await db.from("platform_features").select("enabled,status,rollout_percent,settings").eq("feature_key","live_video_streaming").maybeSingle();
  if(featureError) throw featureError;
  if(!feature?.enabled||feature.status!=="active"||Number(feature.rollout_percent)<1) return reply({success:false,error:"Live Video Streaming এখনো অ্যাডমিন কর্তৃক চালু করা হয়নি।"},403);
  const {data:permission,error:permissionError}=await db.from("platform_feature_permissions").select("can_view,can_use,can_manage_own").eq("feature_key","live_video_streaming").eq("role_key","member").maybeSingle();
  if(permissionError) throw permissionError;
  if(!permission?.can_view||!permission?.can_use) return reply({success:false,error:"এই ফিচার ব্যবহারের অনুমতি নেই।"},403);
  if(action==="list"){
   const {data,error}=await db.from("live_stream_sessions").select("id,host_user_id,title,description,status,visibility,viewer_count,started_at,created_at").eq("status","live").eq("visibility","public").order("started_at",{ascending:false}).limit(50);
   if(error) throw error;
   return reply({success:true,sessions:data||[]});
  }
  const liveUrl=Deno.env.get("LIVEKIT_URL");
  const liveKey=Deno.env.get("LIVEKIT_API_KEY");
  const liveSecret=Deno.env.get("LIVEKIT_API_SECRET");
  if(!liveUrl||!liveKey||!liveSecret) return reply({success:false,error:"LiveKit সংযোগ এখনো কনফিগার করা হয়নি। Admin-কে LIVEKIT_URL, LIVEKIT_API_KEY ও LIVEKIT_API_SECRET সেট করতে হবে।"},503);
  if(action==="create"){
   const title=String(body.title||"").trim();
   const description=String(body.description||"").trim();
   if(title.length<3||title.length>120||description.length>2000) return reply({success:false,error:"শিরোনাম ৩-১২০ অক্ষর এবং বিবরণ সর্বোচ্চ ২০০০ অক্ষর হতে হবে।"},400);
   const roomName="julm_"+crypto.randomUUID().replaceAll("-","");
   const {data:session,error}=await db.from("live_stream_sessions").insert({host_user_id:user.id,title,description,room_name:roomName,status:"live",visibility:"public",started_at:new Date().toISOString()}).select("id,title,description,room_name,status,started_at").single();
   if(error) throw error;
   const {error:hostParticipantError}=await db.from("live_stream_participants").upsert({session_id:session.id,user_id:user.id,participant_role:"host",left_at:null,last_seen_at:new Date().toISOString()},{onConflict:"session_id,user_id"});
   if(hostParticipantError) throw hostParticipantError;
   const token=new AccessToken(liveKey,liveSecret,{identity:user.id,name:String(user.user_metadata?.display_name||user.email||"Justice ULM Member"),ttl:"2h"});
   token.addGrant({roomJoin:true,room:roomName,canPublish:true,canSubscribe:true,canPublishData:true});
   const jwt=await token.toJwt();
   return reply({success:true,session,token:jwt,server_url:liveUrl});
  }
  if(action==="join"){
   const sessionId=String(body.session_id||"");
   const {data:session,error}=await db.from("live_stream_sessions").select("id,host_user_id,room_name,title,status,visibility").eq("id",sessionId).maybeSingle();
   if(error) throw error;
   if(!session||session.status!=="live"||(session.visibility!=="public"&&session.host_user_id!==user.id)) return reply({success:false,error:"লাইভ সেশন পাওয়া যায়নি অথবা প্রবেশের অনুমতি নেই।"},404);
   const host=session.host_user_id===user.id;
   const token=new AccessToken(liveKey,liveSecret,{identity:user.id,name:String(user.user_metadata?.display_name||user.email||"Justice ULM Member"),ttl:"2h"});
   token.addGrant({roomJoin:true,room:session.room_name,canPublish:host,canSubscribe:true,canPublishData:true});
   await db.from("live_stream_participants").upsert({session_id:session.id,user_id:user.id,participant_role:host?"host":"viewer",left_at:null},{onConflict:"session_id,user_id"});
   return reply({success:true,session,token:await token.toJwt(),server_url:liveUrl});
  }
  if(action==="chat_list" || action==="chat_send" || action==="react" || action==="reaction_list" || action==="presence" || action==="leave"){
   const sessionId=String(body.session_id||"");
   const {data:session,error:sessionError}=await db.from("live_stream_sessions").select("id,host_user_id,status,visibility").eq("id",sessionId).maybeSingle();
   if(sessionError) throw sessionError;
   if(!session || session.status!=="live" || (session.visibility!=="public" && session.host_user_id!==user.id)) return reply({success:false,error:"লাইভ সেশন পাওয়া যায়নি।"},404);
   if(action==="presence"){
    const {error}=await db.from("live_stream_participants").upsert({session_id:sessionId,user_id:user.id,participant_role:session.host_user_id===user.id?"host":"viewer",left_at:null,last_seen_at:new Date().toISOString()},{onConflict:"session_id,user_id"});
    if(error) throw error;
    const {count}=await db.from("live_stream_participants").select("id",{count:"exact",head:true}).eq("session_id",sessionId).is("left_at",null).gte("last_seen_at",new Date(Date.now()-20000).toISOString());
    const viewer_count=Math.max(0,(count||0)-(session.host_user_id?1:0));
    await db.from("live_stream_sessions").update({viewer_count}).eq("id",sessionId);
    return reply({success:true,viewer_count});
   }
   if(action==="leave"){
    await db.from("live_stream_participants").update({left_at:new Date().toISOString()}).eq("session_id",sessionId).eq("user_id",user.id);
    const {count}=await db.from("live_stream_participants").select("id",{count:"exact",head:true}).eq("session_id",sessionId).is("left_at",null).gte("last_seen_at",new Date(Date.now()-20000).toISOString());
    const viewer_count=Math.max(0,(count||0)-(session.host_user_id?1:0));
    await db.from("live_stream_sessions").update({viewer_count}).eq("id",sessionId);
    return reply({success:true,viewer_count});
   }
   const {data:membership}=await db.from("live_stream_participants").select("id").eq("session_id",sessionId).eq("user_id",user.id).is("left_at",null).maybeSingle();
   if(!membership && session.host_user_id!==user.id) return reply({success:false,error:"লাইভে যোগ দেওয়ার পর চ্যাট বা রিঅ্যাকশন দিতে পারবেন।"},403);
   if(action==="chat_list"){
    const {data,error}=await db.from("live_chat_messages").select("id,sender_id,body,created_at").eq("session_id",sessionId).is("deleted_at",null).order("created_at",{ascending:true}).limit(100);
    if(error) throw error;
    return reply({success:true,messages:data||[]});
   }
   if(action==="chat_send"){
    const message=String(body.message||"").trim();
    if(!message || message.length>400) return reply({success:false,error:"মন্তব্য ১-৪০০ অক্ষরের মধ্যে লিখুন।"},400);
    const {data,error}=await db.from("live_chat_messages").insert({session_id:sessionId,sender_id:user.id,body:message}).select("id,sender_id,body,created_at").single();
    if(error) throw error;
    return reply({success:true,message:data});
   }
   if(action==="reaction_list"){
    const {data,error}=await db.from("live_stream_reactions").select("id,user_id,reaction,created_at").eq("session_id",sessionId).order("created_at",{ascending:false}).limit(60);
    if(error) throw error;
    return reply({success:true,reactions:data||[]});
   }
   if(action==="react"){
    const reaction=String(body.reaction||"");
    if(!["❤️","👍","😂","👏","🔥"].includes(reaction)) return reply({success:false,error:"এই রিঅ্যাকশন সমর্থিত নয়।"},400);
    const {data,error}=await db.from("live_stream_reactions").insert({session_id:sessionId,user_id:user.id,reaction}).select("id,user_id,reaction,created_at").single();
    if(error) throw error;
    return reply({success:true,reaction:data});
   }
  }
  if(action==="end"){
   const sessionId=String(body.session_id||"");
   const {data:session,error}=await db.from("live_stream_sessions").select("id,host_user_id,status").eq("id",sessionId).maybeSingle();
   if(error) throw error;
   if(!session||session.host_user_id!==user.id) return reply({success:false,error:"শুধু সম্প্রচারের মালিক এটি বন্ধ করতে পারবেন।"},403);
   const {error:updateError}=await db.from("live_stream_sessions").update({status:"ended",ended_at:new Date().toISOString(),viewer_count:0}).eq("id",sessionId);
   if(updateError) throw updateError;
   await db.from("live_stream_participants").update({left_at:new Date().toISOString()}).eq("session_id",sessionId).is("left_at",null);
   return reply({success:true,message:"লাইভ সম্প্রচার বন্ধ করা হয়েছে।"});
  }
  return reply({success:false,error:"Action সমর্থিত নয়।"},400);
 }catch(error){console.error("live-video-api",error);return reply({success:false,error:"Live Video Streaming অনুরোধ সম্পন্ন করা যায়নি।"},500)}
});
