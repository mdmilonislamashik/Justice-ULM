import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";

type ConfigStatus = { configured:boolean; credentials:{access_key:boolean;access_secret:boolean;host:boolean;host_uses_default:boolean}; file_scanning?:{configured:boolean;api_token:boolean;container_id:boolean;region:string}; sample_limit_bytes:number; file_scan_max_bytes?:number; supported_formats:string[] };
type Scan = {
  id:string; post_id:string; provider?:string|null; status:string; result_type:string; recording_title?:string|null;
  artists?:string[]|null; album?:string|null; label?:string|null; release_date?:string|null;
  confidence_score?:number|null; provider_message?:string|null; error_message?:string|null;
  created_at:string; completed_at?:string|null;
};
const panel:CSSProperties={border:"1px solid rgba(59,130,246,.25)",borderRadius:17,padding:15,background:"linear-gradient(145deg,var(--surface,#fff),color-mix(in srgb,var(--surface,#fff) 91%,#93c5fd 9%))",boxShadow:"0 9px 24px rgba(30,41,59,.08)",marginBottom:12};
const button:CSSProperties={border:"1px solid rgba(59,130,246,.35)",borderRadius:10,padding:"10px 14px",fontWeight:750,cursor:"pointer",background:"linear-gradient(145deg,#eff6ff,#dbeafe)",color:"#1e40af"};
export default function CopyrightScannerPanel(){
 const [postId,setPostId]=useState("");
 const [scans,setScans]=useState<Scan[]>([]);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [latest,setLatest]=useState<Scan|null>(null);
 const [config,setConfig]=useState<ConfigStatus|null>(null);
 const load=useCallback(async()=>{
  if(!supabase)return;
  const {data:configData,error:configError}=await supabase.functions.invoke("acrcloud-scan",{body:{action:"configuration_status"}});
  if(!configError&&configData?.success)setConfig(configData as ConfigStatus);
  else setConfig(null);
  const {data,error}=await supabase.functions.invoke("acrcloud-scan",{body:{action:"list_scans"}});
  if(error||!data?.success){setMessage(data?.error||error?.message||"Scan history could not be loaded.");return;}
  setScans(data.scans||[]);
 },[]);
 useEffect(()=>{void load()},[load]);
 async function scan(){
  const id=postId.trim();
  if(!/^[0-9a-f-]{36}$/i.test(id)){setMessage("Enter a valid Post ID.");return;}
  if(!supabase||busy)return;
  setBusy(true);setMessage("");setLatest(null);
  const {data,error}=await supabase.functions.invoke("acrcloud-scan",{body:{action:"scan_post",post_id:id}});
  setBusy(false);
  if(error||!data?.success){setMessage(data?.error||error?.message||"Audio scan failed.");return;}
  setLatest(data.scan||null);setMessage(data.notice||"Scan completed.");await load();
 }
 const statusLabel=(s:string)=>s==="identified"?"Audio identified":s==="no_match"?"No match found":s==="error"?"Error":"Pending";
 return <section style={panel}>
  <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",flexWrap:"wrap"}}>
   <div><b style={{fontSize:16}}>🎧 ACRCloud Audio Fingerprinting</b><div style={{fontSize:12,color:"var(--muted,#667085)",marginTop:3}}>Test audio identification using a Post/Reel ID.</div></div>
   <span style={{fontSize:11,fontWeight:800,padding:"5px 9px",borderRadius:99,background:config?.configured?"#dcfce7":"#fff1f0",color:config?.configured?"#166534":"#b42318"}}>{config===null?"Config status unavailable":config.configured?"ACRCloud credentials set":"ACRCloud credentials missing"}</span>
  </div>
  <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}>
   <input value={postId} onChange={e=>setPostId(e.target.value)} placeholder="Post ID (UUID)" style={{flex:"1 1 250px",minWidth:0,padding:11,borderRadius:10,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit"}}/>
   <button type="button" onClick={()=>void scan()} disabled={busy} style={{...button,opacity:busy ? .65 : 1}}>{busy?"Scanning…":"Scan Audio"}</button>
   <button type="button" onClick={()=>void load()} disabled={busy} style={{...button,background:"var(--surface,#fff)",color:"inherit"}}>Refresh</button>
  </div>
  <div style={{fontSize:12,lineHeight:1.6,color:"var(--muted,#667085)",marginTop:9}}>Note: Sample files sent to the ACRCloud Identify API must be smaller than 5,000,000 bytes. Supported media formats, including MP4, can be scanned. An integrated File Scanning queue is available for larger files; files under 500 MB can be queued after configuring the API token and container ID. This system scans media uploaded to Justice ULM; it does not crawl the entire internet. An audio match alone is not proof of copyright infringement; Admin Review is required.</div>
  {config?.file_scanning&&<div style={{marginTop:10,padding:12,borderRadius:12,border:"1px solid var(--border,#d0d5dd)",background:"var(--panel,#fff)"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap",alignItems:"center"}}><b>Large media File Scanning</b><span style={{fontSize:12,fontWeight:800,color:config.file_scanning.configured?"#067647":"#b54708"}}>{config.file_scanning.configured?"Ready":"Not configured"}</span></div>
    <p style={{margin:"6px 0 0",fontSize:12,color:"var(--muted,#667085)"}}>API Token: {config.file_scanning.api_token?"Set":"Missing"} · Container ID: {config.file_scanning.container_id?"Set":"Missing"} · Region: {config.file_scanning.region}.</p>
    <p style={{margin:"6px 0 0",fontSize:12,color:"var(--muted,#667085)"}}>Create an Audio Fingerprinting File Scanning container in ACRCloud Console, then add ACRCLOUD_API_TOKEN, ACRCLOUD_FS_CONTAINER_ID and ACRCLOUD_FS_REGION in Supabase Edge Function Secrets. Never paste API tokens into chat.</p>
  </div>}
  {config&&<div style={{fontSize:12,marginTop:7,color:"var(--muted,#667085)"}}>Access Key: {config.credentials.access_key?"Set":"Missing"} · Access Secret: {config.credentials.access_secret?"Set":"Missing"} · Host: {config.credentials.host?"Custom":"Default region"} · Limit: {config.sample_limit_bytes.toLocaleString()} bytes</div>}
  {message&&<div role="status" style={{marginTop:10,padding:10,borderRadius:10,background:"rgba(59,130,246,.08)",fontSize:13,overflowWrap:"anywhere"}}>{message}</div>}
  {latest&&<div style={{marginTop:10,padding:11,borderRadius:11,background:"rgba(34,197,94,.08)",fontSize:13}}>
   <b>{statusLabel(latest.result_type)}</b>
   {latest.recording_title&&<div style={{marginTop:4}}>Title: {latest.recording_title}</div>}
   {!!latest.artists?.length&&<div>Artist: {latest.artists.join(", ")}</div>}
   {latest.confidence_score!=null&&<div>Confidence: {latest.confidence_score}%</div>}
  </div>}
  <div style={{marginTop:14,fontWeight:800,fontSize:13}}>Recent Audio Scan History ({scans.length})</div>
  <div style={{display:"grid",gap:7,marginTop:8}}>
   {scans.slice(0,10).map(s=><article key={s.id} style={{padding:10,borderRadius:10,border:"1px solid var(--border,#e5e7eb)",background:"var(--surface,#fff)",fontSize:12}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><b>{s.recording_title||statusLabel(s.result_type)}</b><span>{s.provider==="acrcloud_fs"?"File Scanning":"Identify"} · {s.status}</span></div>
    <div style={{color:"var(--muted,#667085)",marginTop:3,overflowWrap:"anywhere"}}>Post: {s.post_id} · {new Date(s.created_at).toLocaleString()}</div>
    {s.artists?.length? <div>Artist: {s.artists.join(", ")}</div>:null}
    {s.error_message&&<div style={{color:"#b42318",marginTop:3}}>{s.error_message}</div>}
   </article>)}
   {!scans.length&&<div style={{fontSize:12,color:"var(--muted,#667085)"}}>No ACRCloud scan records yet.</div>}
  </div>
 </section>;
}
