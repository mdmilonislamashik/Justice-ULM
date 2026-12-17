import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
function b64(bytes:Uint8Array){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);}
async function sign(secret:string,msg:string){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-1"},false,["sign"]);return b64(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(msg))));}
function storageLocation(post:Record<string,unknown>,base:string){
 const reel=String(post.reel_media_path||"");if(reel)return{bucket:"reels-private",path:reel};
 const media=String(post.media_url||"");if(!media)return null;
 try{const u=new URL(media);if(u.host!==new URL(base).host)return null;const marker="/storage/v1/object/";const i=u.pathname.indexOf(marker);if(i<0)return null;const rest=u.pathname.slice(i+marker.length).replace(/^(public|sign|authenticated)\//,"");const j=rest.indexOf("/");if(j<1)return null;const bucket=rest.slice(0,j),path=decodeURIComponent(rest.slice(j+1));if(!["post-media","reels-private"].includes(bucket)||!path||path.includes(".."))return null;return{bucket,path};}catch{return null;}
}
async function failScan(admin:any,rowId:string,code:string,message:string){
 await admin.from("copyright_audio_scans").update({status:"failed",result_type:"error",error_code:code,error_message:message.slice(0,500),completed_at:new Date().toISOString()}).eq("id",rowId);
}
function unb64(value:string){return Uint8Array.from(atob(value),c=>c.charCodeAt(0));}
async function decryptDriveToken(value:string){
 const raw=Deno.env.get("STORAGE_TOKEN_ENCRYPTION_KEY")||"";
 const keyBytes=unb64(raw);if(keyBytes.length!==32)throw new Error("STORAGE_TOKEN_ENCRYPTION_KEY is missing or invalid");
 const key=await crypto.subtle.importKey("raw",keyBytes,"AES-GCM",false,["decrypt"]);
 const bytes=unb64(value);const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12)},key,bytes.slice(12));
 return new TextDecoder().decode(plain);
}
async function downloadDriveMedia(admin:any,fileObjectId:string,post:Record<string,any>){
 const {data:object,error:objectError}=await admin.from("storage_file_objects")
  .select("id,owner_user_id,drive_account_id,provider,external_file_id,object_path,mime_type,size_bytes,upload_status,related_entity_id")
  .eq("id",fileObjectId).maybeSingle();
 if(objectError)throw objectError;
 if(!object||object.owner_user_id!==post.user_id||object.provider!=="google_drive"||object.upload_status!=="complete"||(object.related_entity_id&&object.related_entity_id!==post.id))throw new Error("Drive media ownership or linkage could not be verified.");
 const size=Number(object.size_bytes||0);
 if(size<1)throw new Error("Stored media file is empty.");
 if(size>5_000_000)throw new Error("ACRCLOUD_SAMPLE_TOO_LARGE:"+size);
 const {data:account,error:accountError}=await admin.from("storage_drive_accounts")
  .select("id,encrypted_access_token,encrypted_refresh_token,token_expires_at").eq("id",object.drive_account_id).maybeSingle();
 if(accountError)throw accountError;if(!account)throw new Error("Google Drive account is unavailable.");
 let accessToken=await decryptDriveToken(account.encrypted_access_token);
 if(!account.token_expires_at||new Date(account.token_expires_at).getTime()<Date.now()+60000){
  const refreshToken=await decryptDriveToken(account.encrypted_refresh_token);
  const refresh=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({
   client_id:Deno.env.get("GOOGLE_CLIENT_ID")||"",client_secret:Deno.env.get("GOOGLE_CLIENT_SECRET")||"",refresh_token:refreshToken,grant_type:"refresh_token"
  })});
  const tokens=await refresh.json();if(!refresh.ok||!tokens.access_token)throw new Error("Google Drive token refresh failed.");
  accessToken=tokens.access_token;
  await admin.from("storage_drive_accounts").update({encrypted_access_token:await (async()=>{const iv=crypto.getRandomValues(new Uint8Array(12));const encKey=await crypto.subtle.importKey("raw",unb64(Deno.env.get("STORAGE_TOKEN_ENCRYPTION_KEY")||""),"AES-GCM",false,["encrypt"]);const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},encKey,new TextEncoder().encode(accessToken));return btoa(String.fromCharCode(...new Uint8Array([...iv,...new Uint8Array(cipher)])));})(),token_expires_at:new Date(Date.now()+Number(tokens.expires_in||3600)*1000).toISOString()}).eq("id",account.id);
 }
 const response=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(object.external_file_id)+"?alt=media",{headers:{Authorization:"Bearer "+accessToken}});
 if(!response.ok)throw new Error("Google Drive media download failed ("+response.status+").");
 const blob=await response.blob();if(blob.size>5_000_000)throw new Error("ACRCLOUD_SAMPLE_TOO_LARGE:"+blob.size);
 return {file:blob,filename:String(object.object_path||"justice-ulm-media.bin"),mimeType:String(object.mime_type||blob.type||"application/octet-stream")};
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({success:false,error:"POST required"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),auth=req.headers.get("Authorization")||"";
 if(!url||!anon||!service)return reply({success:false,error:"Supabase server configuration missing"},503);
 if(!auth.startsWith("Bearer "))return reply({success:false,error:"Login required"},401);
 const caller=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:session,error:sessionError}=await caller.auth.getUser();if(sessionError||!session.user)return reply({success:false,error:"Session could not be verified"},401);
 const actor=session.user.id;let body:Record<string,unknown>;try{body=await req.json();}catch{return reply({success:false,error:"Invalid JSON"},400);}
 const {data:adminFlag}=await caller.rpc("is_ad_center_admin");const isAdmin=adminFlag===true;
 try{
 if(body.action==="configuration_status"){
  if(!isAdmin)return reply({success:false,error:"Admin permission required"},403);
  const credentials={
   access_key:Boolean(Deno.env.get("ACRCLOUD_ACCESS_KEY")),
   access_secret:Boolean(Deno.env.get("ACRCLOUD_ACCESS_SECRET")),
   host:Boolean(Deno.env.get("ACRCLOUD_HOST")),
   host_uses_default:!Deno.env.get("ACRCLOUD_HOST")
  };
  return reply({success:true,configured:credentials.access_key&&credentials.access_secret,credentials,
   sample_limit_bytes:5000000,supported_formats:["mp3","wav","wma","amr","ogg","ape","aac","spx","m4a","mp4","flac"]});
 }
  if(body.action==="list_scans"){
   if(!isAdmin)return reply({success:false,error:"Admin permission required"},403);
   const {data,error}=await admin.from("copyright_audio_scans").select("id,post_id,user_id,status,result_type,recording_title,artists,album,label,release_date,confidence_score,provider_status_code,provider_message,error_code,error_message,created_at,completed_at").order("created_at",{ascending:false}).limit(30);
   if(error)throw error;return reply({success:true,scans:data||[]});
  }
  if(body.action!=="scan_post")return reply({success:false,error:"Unsupported action"},400);
  const postId=String(body.post_id||"");if(!/^[0-9a-f-]{36}$/i.test(postId))return reply({success:false,error:"Valid post_id required"},400);
  const {data:post,error:postError}=await admin.from("posts").select("id,user_id,media_url,media_type,reel_media_path,is_reel").eq("id",postId).maybeSingle();
  if(postError)throw postError;if(!post)return reply({success:false,error:"Post not found"},404);
  if(!isAdmin&&post.user_id!==actor)return reply({success:false,error:"You can scan only your own post"},403);
  if(!post.media_url&&!post.reel_media_path)return reply({success:false,error:"This post has no stored media file"},400);
  const key=Deno.env.get("ACRCLOUD_ACCESS_KEY"),secret=Deno.env.get("ACRCLOUD_ACCESS_SECRET"),host=(Deno.env.get("ACRCLOUD_HOST")||"identify-ap-southeast-1.acrcloud.com").replace(/^https?:\/\//,"").replace(/\/$/,"");
  if(!key||!secret)return reply({success:false,code:"ACRCLOUD_NOT_CONFIGURED",error:"ACRCloud access key and access secret are not configured in Supabase Edge Function Secrets.",required_secrets:["ACRCLOUD_ACCESS_KEY","ACRCLOUD_ACCESS_SECRET"]},503);
  const {data:activeScan,error:activeScanError}=await admin.from("copyright_audio_scans").select("id,status,created_at")
   .eq("post_id",postId).in("status",["queued","scanning"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(activeScanError)throw activeScanError;
  if(activeScan?.status==="scanning"&&Date.now()-new Date(activeScan.created_at).getTime()<5*60*1000)
   return reply({success:true,status:"scanning",scan_id:activeScan.id,notice:"Copyright scan is already running."},202);
  let row:any;
  if(activeScan){
   const {data:updatedScan,error:updateScanError}=await admin.from("copyright_audio_scans").update({
    status:"scanning",result_type:"pending",requested_by:actor,error_code:null,error_message:null,completed_at:null
   }).eq("id",activeScan.id).select("*").single();
   if(updateScanError)throw updateScanError;row=updatedScan;
  }else{
   const {data:newScan,error:insertScanError}=await admin.from("copyright_audio_scans").insert({
    post_id:postId,user_id:post.user_id,requested_by:actor,status:"scanning",result_type:"pending"
   }).select("*").single();
   if(insertScanError)throw insertScanError;row=newScan;
  }
  let file:Blob|null=null,filename="justice-ulm-media.bin",mediaMime="application/octet-stream";
  const mediaUrl=String(post.media_url||""),reelPath=String(post.reel_media_path||"");
  let driveFileId=(mediaUrl.match(/^drive-file:([0-9a-f-]{36})$/i)?.[1]||reelPath.match(/\/drive\/([0-9a-f-]{36})$/i)?.[1]||"");
  if(!driveFileId){
   const {data:linkedDrive,error:linkedError}=await admin.from("storage_file_objects").select("id")
    .eq("related_entity_id",postId).eq("owner_user_id",post.user_id).eq("provider","google_drive").eq("upload_status","complete").order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(linkedError)throw linkedError;if(linkedDrive?.id)driveFileId=String(linkedDrive.id);
  }
  if(driveFileId){
   try{const driveMedia=await downloadDriveMedia(admin,driveFileId,post as Record<string,any>);file=driveMedia.file;filename=driveMedia.filename;mediaMime=driveMedia.mimeType;}
   catch(error){const message=error instanceof Error?error.message:"Drive media could not be read.";const sizeMatch=message.match(/^ACRCLOUD_SAMPLE_TOO_LARGE:(\d+)$/);await failScan(admin,row.id,sizeMatch?"ACRCLOUD_SAMPLE_TOO_LARGE":"DRIVE_MEDIA_READ_FAILED",message);if(sizeMatch)return reply({success:false,code:"ACRCLOUD_SAMPLE_TOO_LARGE",error:"ACRCloud Identify API accepts samples below 5 MB. Large video requires an audio-extraction/short-clip stage.",file_size_bytes:Number(sizeMatch[1])},413);return reply({success:false,error:message},422);}
  }else{
   const loc=storageLocation(post as Record<string,unknown>,url);if(!loc){await failScan(admin,row.id,"MEDIA_LOCATION_UNSUPPORTED","Media must be stored in Justice ULM post-media, reels-private, or a linked Google Drive object");return reply({success:false,error:"Media must be stored in Justice ULM post-media, reels-private, or a linked Google Drive object"},422);}
   const {data:storedFile,error:downloadError}=await admin.storage.from(loc.bucket).download(loc.path);if(downloadError||!storedFile){await failScan(admin,row.id,"STORAGE_MEDIA_READ_FAILED","Stored media could not be downloaded for scanning");return reply({success:false,error:"Stored media could not be downloaded for scanning"},422);}
   file=storedFile;filename=loc.path.split("/").pop()||"justice-ulm-media.bin";mediaMime=storedFile.type||"application/octet-stream";
  }
  if(!file||file.size<1){await failScan(admin,row.id,"EMPTY_MEDIA","Media file is empty");return reply({success:false,error:"Media file is empty"},422);}
  if(file.size>5_000_000){await failScan(admin,row.id,"ACRCLOUD_SAMPLE_TOO_LARGE","Media sample exceeds ACRCloud's 5,000,000-byte Identify API limit.");return reply({success:false,code:"ACRCLOUD_SAMPLE_TOO_LARGE",error:"ACRCloud Identify API accepts samples below 5 MB. Large video requires an audio-extraction/short-clip stage.",file_size_bytes:file.size},413);}
  const timestamp=String(Math.floor(Date.now()/1000)),dataType="audio",version="1";
  const signature=await sign(secret,["POST","/v1/identify",key,dataType,version,timestamp].join("\n"));
  const form=new FormData();form.set("sample",new File([file],filename,{type:mediaMime||file.type||"application/octet-stream"}));form.set("sample_bytes",String(file.size));form.set("access_key",key);form.set("data_type",dataType);form.set("signature_version",version);form.set("timestamp",timestamp);form.set("signature",signature);
  let provider:Record<string,any>;
  try{const res=await fetch("https://"+host+"/v1/identify",{method:"POST",body:form,signal:AbortSignal.timeout(25000)});const raw=await res.text();try{provider=JSON.parse(raw);}catch{provider={raw_text:raw.slice(0,2000)};}if(!res.ok)throw new Error("ACRCloud HTTP "+res.status);}
  catch(e){const msg=e instanceof Error?e.message:"ACRCloud request failed";await admin.from("copyright_audio_scans").update({status:"failed",result_type:"error",error_code:"PROVIDER_REQUEST_FAILED",error_message:msg.slice(0,500),completed_at:new Date().toISOString()}).eq("id",row.id);return reply({success:false,scan_id:row.id,error:"ACRCloud request failed",detail:msg},502);}
  const code=Number(provider?.status?.code??-1),music=provider?.metadata?.music?.[0]||null,identified=code===0&&!!music,noMatch=code===1001||(!music&&code!==-1);
  const update={status:code===0||noMatch?"completed":"failed",result_type:identified?"identified":noMatch?"no_match":"error",recording_title:music?.title?String(music.title).slice(0,500):null,artists:Array.isArray(music?.artists)?music.artists.map((a:any)=>String(a.name||"").slice(0,180)).filter(Boolean):[],album:music?.album?.name?String(music.album.name).slice(0,300):null,label:music?.label?String(music.label).slice(0,300):null,release_date:music?.release_date?String(music.release_date).slice(0,80):null,acrcloud_music_id:music?.acrid?String(music.acrid).slice(0,200):null,confidence_score:music?.score!=null?Number(music.score):null,external_ids:music?.external_ids||{},provider_status_code:code,provider_message:String(provider?.status?.msg||"").slice(0,500),raw_result:provider,completed_at:new Date().toISOString()};
  const {data:saved,error:saveError}=await admin.from("copyright_audio_scans").update(update).eq("id",row.id).select("id,post_id,status,result_type,recording_title,artists,album,label,release_date,confidence_score,provider_status_code,provider_message,created_at,completed_at").single();if(saveError)throw saveError;
  return reply({success:true,scan:saved,notice:identified?"Audio identified. Review signal only, not proof of infringement.":noMatch?"No matching recording returned by ACRCloud.":"Provider result needs review."});
 }catch(e){console.error("acrcloud-scan error",e);return reply({success:false,error:"Copyright audio scan could not be completed"},500);}
});
