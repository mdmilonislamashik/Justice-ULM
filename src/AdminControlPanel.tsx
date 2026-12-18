import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";
import CreatorFinanceAdmin from "./CreatorFinanceAdmin";
import CentralRevenueSystem from "./CentralRevenueSystem";
import PremiumMembershipAdmin from "./PremiumMembershipAdmin";
import ExpensePaymentCenter from "./ExpensePaymentCenter";
import FeatureManagementPanel from "./FeatureManagementPanel";
import CopyrightScannerPanel from "./CopyrightScannerPanel";
import StorageManagerPanel from "./StorageManagerPanel";
import ConfirmActionDialog from "./ConfirmActionDialog";

// Static Admin Control interface copy is English-only; member-generated content remains unchanged.

type Row = Record<string, any>;
type Snapshot = { users:Row[]; posts:Row[]; comments:Row[]; verifications:Row[]; audit:Row[]; moderation:Row[]; reports:Row[] };
const empty:Snapshot={users:[],posts:[],comments:[],verifications:[],audit:[],moderation:[],reports:[]};
const card:CSSProperties={background:"linear-gradient(145deg,var(--surface,#fff),color-mix(in srgb,var(--surface,#fff) 88%,#6478ff 12%))",border:"1px solid color-mix(in srgb,var(--border,#e5e7eb) 65%,#818cf8 35%)",borderRadius:18,padding:16,minWidth:0,boxShadow:"0 10px 26px rgba(30,41,59,.09),inset 0 1px 0 rgba(255,255,255,.7)"};
const btn:CSSProperties={border:"1px solid rgba(99,102,241,.25)",borderRadius:11,padding:"9px 13px",background:"linear-gradient(145deg,var(--surface,#fff),color-mix(in srgb,var(--surface,#fff) 86%,#a5b4fc 14%))",color:"inherit",cursor:"pointer",fontSize:13,fontWeight:750,boxShadow:"0 5px 12px rgba(30,41,59,.09),inset 0 1px 0 rgba(255,255,255,.8)",transition:"transform .18s,box-shadow .18s"};
const danger:CSSProperties={...btn,color:"#b42318",borderColor:"#f2b8b5",background:"linear-gradient(145deg,#fff7f6,#fee4e2)"};

export default function AdminControlPanel({userId,onClose,onNotice}:{userId:string;onClose:()=>void;onNotice:(s:string)=>void}) {
  const [data,setData]=useState<Snapshot>(empty);
  const [tab,setTab]=useState("users");
  const [query,setQuery]=useState("");
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [message,setMessage]=useState("");
  const [denied,setDenied]=useState(false);
  const [selectedKyc,setSelectedKyc]=useState<string[]>([]);
  const [evidenceUrls,setEvidenceUrls]=useState<Record<string,string>>({});
  const [confirmDialog,setConfirmDialog]=useState<{title:string;description:string;requireText?:string;onConfirm:()=>void}|null>(null);

  const load=useCallback(async()=>{
    if(!supabase){setMessage("Supabase connection is unavailable.");setLoading(false);return;}
    setLoading(true);setDenied(false);
    const {data:result,error}=await supabase.functions.invoke("admin-control",{body:{action:"list"}});
    if(error||!result?.success){const m=result?.error||error?.message||"Unable to load admin data.";setMessage(m);setDenied(m.includes("Admin permission")||m.includes("403"));setLoading(false);return;}
    setData({users:result.users||[],posts:result.posts||[],comments:result.comments||[],verifications:result.verifications||[],audit:result.audit||[],moderation:result.moderation||[],reports:result.reports||[]});
    setMessage("");setLoading(false);
  },[]);
  useEffect(()=>{void load()},[load]);

  const userMap=useMemo(()=>new Map(data.users.map(u=>[u.id,u])),[data.users]);
  const q=query.trim().toLowerCase();
  const matches=(...values:any[])=>!q||values.some(v=>String(v??"").toLowerCase().includes(q));
  const filteredUsers=data.users.filter(u=>matches(u.id,u.email,u.display_name,u.username));
  const filteredPosts=data.posts.filter(p=>matches(p.id,p.user_id,p.content,p.profiles?.display_name,p.profiles?.username));
  const filteredComments=data.comments.filter(c=>matches(c.id,c.user_id,c.body,c.profiles?.display_name,c.profiles?.username));
  const filteredKyc=data.verifications.filter(v=>["pending_review","pending"].includes(String(v.status))&&matches(v.id,v.user_id,userMap.get(v.user_id)?.email,userMap.get(v.user_id)?.display_name));
  const filteredModeration=data.moderation.filter(v=>matches(v.id,v.post_id,v.owner_id,v.media_type,v.match_type,v.status,v.declared_source,userMap.get(v.owner_id)?.display_name,userMap.get(v.owner_id)?.username));
  const filteredReports=data.reports.filter(v=>matches(v.id,v.post_id,v.reporter_id,v.reported_user_id,v.reason,v.details,v.status,userMap.get(v.reporter_id)?.display_name,userMap.get(v.reported_user_id)?.display_name));

  const visibleKycIds=filteredKyc.map(v=>v.id);
  const allVisibleKycSelected=visibleKycIds.length>0&&visibleKycIds.every(id=>selectedKyc.includes(id));
  function toggleKyc(id:string){setSelectedKyc(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
  function toggleAllVisibleKyc(){setSelectedKyc(old=>allVisibleKycSelected?old.filter(id=>!visibleKycIds.includes(id)):[...new Set([...old,...visibleKycIds])]);}
  async function bulkKyc(action:"approved"|"rejected"|"delete",confirmed=false){
    const ids=selectedKyc.filter(id=>data.verifications.some(v=>v.id===id));
    if(!ids.length||!supabase||busy)return;
    if(action==="delete"&&!confirmed){permanentConfirm(ids.length+" face verification request(s)",()=>{setConfirmDialog(null);void bulkKyc("delete",true)});return;}
    if(action!=="delete"&&!window.confirm(ids.length+" application(s) "+(action==="approved"?"Approve":"Reject")+"?"))return;
    setBusy(true);setMessage("");
    let succeeded=0;let failed=0;
    for(const id of ids){
      const payload=action==="delete"?{action:"kyc_delete",submissionId:id}:{action:"kyc_review",submissionId:id,decision:action,note:notes[id]??data.verifications.find(v=>v.id===id)?.review_note??""};
      const {data:result,error}=await supabase.functions.invoke("admin-control",{body:payload});
      if(error||!result?.success)failed++;else succeeded++;
    }
    setBusy(false);setSelectedKyc([]);
    const summary=succeeded+" completed"+(failed?", "+failed+" failed":"")+". ";
    setMessage(summary);onNotice(summary);await load();
  }
  async function openAdminMedia(postId:string,mediaUrl?:string|null){
    if(!supabase)return;
    if(mediaUrl&&/^https?:\/\//i.test(mediaUrl)&&!mediaUrl.includes("/storage/v1/object/")){window.open(mediaUrl,"_blank","noopener,noreferrer");return;}
    const popup=window.open("about:blank","_blank");if(popup)popup.opener=null;
    try{
      const {data,error}=await supabase.functions.invoke("drive-storage",{body:{action:"media_ticket",post_id:postId}});
      if(error||!data?.success||!data?.mediaUrl)throw new Error(data?.error||error?.message||"Unable to create the media link.");
      if(popup)popup.location.href=data.mediaUrl;else onNotice("The pop-up was blocked. Open the media again.");
    }catch(error:any){popup?.close();const message=error?.message||"Unable to open the media.";setMessage(message);onNotice(message);}
  }
  async function act(payload:Row){
    if(!supabase||busy)return;
    setBusy(true);setMessage("");
    const {data:result,error}=await supabase.functions.invoke("admin-control",{body:payload});
    setBusy(false);
    if(error||!result?.success){const m=result?.error||error?.message||"The action could not be completed.";setMessage(m);onNotice(m);return;}
    const m=result.message||"The action was completed.";setMessage(m);onNotice(m);await load();
  }
  function permanentConfirm(what:string,onConfirm:()=>void){
    setConfirmDialog({title:"Permanently delete?",description:what+" will be permanently deleted. This action cannot be undone. Type DELETE to confirm.",requireText:"DELETE",onConfirm});
  }
  const tabs=[["users","User",data.users.length],["posts","Post",data.posts.length],["moderation","Content Review",data.moderation.filter(v=>["pending_review","screened"].includes(String(v.status))).length],["reports","User Reports",data.reports.filter(v=>["pending","reviewing"].includes(String(v.status))).length],["comments","Comment",data.comments.length],["verification","Face Verification",data.verifications.filter(v=>["pending_review","pending"].includes(String(v.status))).length],["finance","Earnings & Withdrawals",0],["revenue","Central Revenue",0],["membership","Premium Membership",0],["expenses","Expenses & Payments",0],["audit","Activity Log",data.audit.length],["features","Feature Management",24],["storage","Storage Manager",0]];

  return <main className="julm-admin-ops" style={{maxWidth:1240,margin:"20px auto",padding:16,color:"var(--text,#172033)"}}>
    <style>{`
      .julm-admin-ops{isolation:isolate}
      .julm-admin-ops button{transition:transform .18s ease,box-shadow .18s ease,filter .18s ease}
      .julm-admin-ops button:not(:disabled):hover{transform:translateY(-2px);filter:brightness(1.025);box-shadow:0 9px 20px rgba(30,41,59,.14)}
      .julm-admin-ops button:not(:disabled):active{transform:translateY(1px) scale(.985)}
      .julm-admin-hero{position:relative;overflow:hidden;border-radius:23px;padding:22px;margin-bottom:14px;color:#f8fafc;background:radial-gradient(circle at 92% 5%,rgba(129,140,248,.42),transparent 34%),linear-gradient(125deg,#0f172a,#1e3a8a 55%,#312e81);box-shadow:0 18px 40px rgba(30,41,59,.22),inset 0 1px 0 rgba(255,255,255,.2)}
      .julm-admin-hero h1{color:#fff!important;font-size:clamp(23px,4vw,31px)!important;letter-spacing:-.7px}
      .julm-admin-hero p,.julm-admin-hero small{color:#dbeafe!important}
      .julm-admin-hero .julm-admin-mark{display:inline-flex;align-items:center;gap:7px;padding:6px 10px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:rgba(255,255,255,.1);font-size:11px;font-weight:800;letter-spacing:.8px}
      .julm-admin-ops nav{scrollbar-width:thin}
      .julm-admin-ops nav button{border-radius:12px!important}
      .julm-admin-ops article{transition:transform .18s ease,border-color .18s ease}
      .julm-admin-ops article:hover{border-color:rgba(99,102,241,.42)!important}
      .julm-admin-security-note{display:flex;gap:11px;align-items:flex-start;padding:13px 15px;margin:0 0 14px;border-radius:15px;border:1px solid rgba(59,130,246,.2);background:linear-gradient(120deg,rgba(59,130,246,.08),rgba(124,58,237,.06));font-size:12px;line-height:1.6}
      .julm-admin-security-note b{display:block;margin-bottom:3px}
      @media(max-width:600px){.julm-admin-hero{padding:17px;border-radius:18px}.julm-admin-ops{padding:10px!important}.julm-admin-ops nav button{font-size:12px!important;padding:8px 10px!important}}
    `}</style>
    <section className="julm-admin-hero"><span className="julm-admin-mark">✦ JUSTICE ULM · TRUST & SAFETY</span><div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}><div><h1 style={{margin:"10px 0 5px"}}>Admin Operations Center</h1><p style={{margin:0,fontSize:13}}>Member care · Content moderation · Policy enforcement · Platform integrity</p></div><div style={{display:"flex",gap:7}}><button style={{...btn,background:"rgba(255,255,255,.13)",color:"#fff",borderColor:"rgba(255,255,255,.24)"}} onClick={()=>void load()} disabled={loading}>↻ Refresh</button><button style={{...btn,background:"rgba(255,255,255,.13)",color:"#fff",borderColor:"rgba(255,255,255,.24)"}} onClick={onClose}>Back to Feed</button></div></div></section>
    <div className="julm-admin-security-note"><span style={{fontSize:20}}>🛡️</span><div><b>Fair enforcement & copyright review</b>Automated signals may flag suspicious content for review. Copyright strikes or permanent penalties should only be issued after evidence review, notice, an appeal opportunity, and an authorized Admin decision. The ACRCloud Audio Fingerprinting backend is connected. Audio identification can be tested after API credentials are configured.</div></div>
    
    <section style={{...card,display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:10,marginBottom:13}}>
      {[[ "Total Users",data.users.length ],["Trashed Accounts",data.users.filter(u=>u.admin_deleted_at).length],["Banned Users",data.users.filter(u=>u.admin_banned_until&&new Date(u.admin_banned_until)>new Date()).length],["Post",data.posts.length],["Pending Face Verification",data.verifications.filter(v=>v.status==="pending_review").length]].map(([label,value])=><div key={String(label)}><small style={{color:"var(--muted,#667085)"}}>{label}</small><div style={{fontSize:23,fontWeight:800,marginTop:3}}>{value}</div></div>)}
    </section>
    <nav style={{display:"flex",gap:7,overflowX:"auto",paddingBottom:10,marginBottom:9}}>
      {tabs.map(([key,label,count])=><button key={String(key)} style={{...btn,whiteSpace:"nowrap",background:tab===key?"var(--accent,#1d4ed8)":"var(--surface,#fff)",color:tab===key?"white":"inherit"}} onClick={()=>{setTab(String(key));setQuery("")}}>{label} ({count})</button>)}
    </nav>
    {tab!=="audit"&&tab!=="finance"&&tab!=="revenue"&&tab!=="expenses"&&tab!=="features"&&tab!=="storage"&&<input value={query} onChange={e=>setQuery(e.target.value)} placeholder={tab==="users"?"Search name, email, username, or User ID":tab==="posts"?"Search post or User ID":tab==="moderation"?"Search Case ID, User ID, media, or status":tab==="reports"?"Search Report ID, Post ID, user, or reason":tab==="comments"?"Search comment or User ID":"Search application or User ID"} style={{width:"100%",boxSizing:"border-box",padding:12,borderRadius:10,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit",marginBottom:12}}/>}
    {message&&<div role="status" style={{...card,marginBottom:12,color:denied?"#b42318":"inherit"}}>{message}</div>}
    {loading?<div style={card}>Loading admin data…</div>:denied?<div style={card}><b>Access denied</b><p>{message}</p></div>:<>
      {tab==="users"&&<div style={{display:"grid",gap:9}}>
        {filteredUsers.map(u=>{const deleted=!!u.admin_deleted_at;const banned=!!u.admin_banned_until&&new Date(u.admin_banned_until)>new Date();const self=u.id===userId;return <article key={u.id} style={card}>
          <div style={{display:"flex",gap:11,alignItems:"flex-start"}}>
            <div style={{width:42,height:42,borderRadius:50,overflow:"hidden",background:"#e5e7eb",display:"grid",placeItems:"center",flexShrink:0,fontWeight:800}}>{u.avatar_url?<img src={u.avatar_url} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:(u.display_name||u.username||"U").slice(0,1).toUpperCase()}</div>
            <div style={{flex:1,minWidth:0}}><b>{u.display_name||u.username||"Name unavailable"} {self&&"(You)"}</b><div style={{fontSize:13,color:"var(--muted,#667085)",overflowWrap:"anywhere"}}>{u.email||"Email unavailable"} · @{u.username||"username unavailable"}</div><small style={{display:"block",color:"var(--muted,#667085)",overflowWrap:"anywhere"}}>User ID: {u.id}</small><small style={{display:"block",color:"var(--muted,#667085)"}}>Created: {new Date(u.created_at).toLocaleString("en-US")}{u.last_sign_in_at?" · Last sign-in: "+new Date(u.last_sign_in_at).toLocaleString("en-US"):""}</small>
              <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:7}}>{deleted&&<small style={{color:"#b42318"}}>Trash</small>}{banned&&<small style={{color:"#b54708"}}>Banned until {new Date(u.admin_banned_until).toLocaleString("en-US")}</small>}{!u.is_active&&<small>Inactive</small>}{u.admin_ban_reason&&<small>Reason: {u.admin_ban_reason}</small>}</div>
            </div>
          </div>
          <div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:11}}>
            {deleted?<button style={btn} disabled={busy||self} onClick={()=>void act({action:"restore_user",userId:u.id})}>↶ Restore</button>:<button style={btn} disabled={busy||self} onClick={()=>setConfirmDialog({title:"Move account to Trash?",description:"The account will be temporarily deactivated. It can be restored later.",onConfirm:()=>{setConfirmDialog(null);void act({action:"soft_delete_user",userId:u.id})}})}>Trash account</button>}
            {banned?<button style={btn} disabled={busy||self} onClick={()=>void act({action:"unban_user",userId:u.id})}>Unban</button>:<button style={btn} disabled={busy||self} onClick={()=>{const h=Number(window.prompt("How many hours should the user be banned?","24"));if(Number.isFinite(h)&&h>=1)void act({action:"ban_user",userId:u.id,durationHours:h,reason:window.prompt("Enter the ban reason:","Policy violation")||""})}}>Ban</button>}
            <button style={danger} disabled={busy||self} onClick={()=>{permanentConfirm("this user and all associated data",()=>{setConfirmDialog(null);void act({action:"permanent_delete_user",userId:u.id})})}}>Permanent delete</button>
          </div>
        </article>})}
        {!filteredUsers.length&&<div style={card}>No users found.</div>}
      </div>}
      {tab==="posts"&&<div style={{display:"grid",gap:9}}>{filteredPosts.map(p=><article key={p.id} style={card}><b>{p.profiles?.display_name||p.profiles?.username||"User"}</b><small style={{display:"block",color:"var(--muted,#667085)"}}>{new Date(p.created_at).toLocaleString("en-US")}</small><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{p.content||"Media post"}</p>{p.media_url&&<button type="button" style={btn} onClick={()=>void openAdminMedia(p.id,p.media_url)}>Open media ↗</button>}<small style={{display:"block",overflowWrap:"anywhere"}}>Post ID: {p.id} · User ID: {p.user_id} {p.trashed_at&&"· Trash"}</small><div style={{display:"flex",gap:7,marginTop:9}}>{p.trashed_at?<button style={btn} disabled={busy} onClick={()=>void act({action:"post_restore",postId:p.id})}>Restore</button>:<button style={btn} disabled={busy} onClick={()=>void act({action:"post_soft_delete",postId:p.id})}>Trash</button>}<button style={danger} disabled={busy} onClick={()=>{permanentConfirm("this post",()=>{setConfirmDialog(null);void act({action:"post_permanent_delete",postId:p.id})})}}>Permanent delete</button></div></article>)}{!filteredPosts.length&&<div style={card}>No posts found.</div>}</div>}
      {tab==="moderation"&&<div style={{display:"grid",gap:10}}>
        <section style={{...card,borderColor:"rgba(14,165,233,.35)",background:"linear-gradient(135deg,rgba(14,165,233,.08),rgba(99,102,241,.06))"}}>
          <b>Content Detection & Copyright Review</b>
          <p style={{margin:"6px 0 0",fontSize:13,lineHeight:1.65,color:"var(--muted,#667085)"}}>Technical scan records for each media post appear here. An exact internal hash match means the same file exists on Justice ULM; this alone does not prove copyright infringement. ACRCloud Audio Fingerprinting is connected. An audio match is a review signal only, not conclusive proof of infringement.</p>
        </section>
        <CopyrightScannerPanel />
        {filteredModeration.map(c=>{const owner=userMap.get(c.owner_id);const pending=["pending_review","screened"].includes(String(c.status));return <article key={c.id} style={card}>
          <div style={{display:"flex",gap:8,alignItems:"center",justifyContent:"space-between",flexWrap:"wrap"}}>
            <b>{owner?.display_name||owner?.username||"User"} · {c.media_type||"Media"}</b>
            <span style={{fontSize:12,fontWeight:800,padding:"5px 9px",borderRadius:99,background:c.status==="pending_review"?"#fff1d6":c.status==="screened"?"#e0f2fe":"#dcfce7",color:c.status==="pending_review"?"#92400e":c.status==="screened"?"#075985":"#166534"}}>{c.status}</span>
          </div>
          <small style={{display:"block",color:"var(--muted,#667085)",overflowWrap:"anywhere",marginTop:5}}>Case: {c.id} · Post: {c.post_id||"—"} · User: {c.owner_id||"—"}</small>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",fontSize:12,marginTop:8}}>
            <span>Scan: {c.match_type==="external_reference_match"?"Verified external reference hash match":c.match_type==="exact_internal_hash"?"Exact duplicate inside Justice ULM":"Technical scan only"}</span>
            <span>· Confidence: {Number(c.match_confidence||0)}%</span>
            <span>· Source declared: {c.declared_source||"Not specified"}</span>
          </div>
          {c.content_excerpt&&<p style={{fontSize:13,lineHeight:1.6,whiteSpace:"pre-wrap",overflowWrap:"anywhere",margin:"8px 0"}}>{c.content_excerpt}</p>}
          {c.media_url&&<button type="button" style={{...btn,display:"inline-block",marginTop:8}} onClick={()=>void openAdminMedia(c.post_id,c.media_url)}>Open media ↗</button>}
          {c.matched_platform&&<div style={{fontSize:12,marginTop:6}}>Reference platform: <b>{c.matched_platform}</b></div>}
          {c.matched_post_id&&<div style={{fontSize:12,marginTop:6,overflowWrap:"anywhere"}}>Matched post: {c.matched_post_id}</div>}
          {c.evidence_url&&<a href={c.evidence_url} target="_blank" rel="noreferrer" style={{display:"inline-block",marginTop:6}}>Reference rights evidence ↗</a>}
          {c.file_scan&&<small style={{display:"block",marginTop:6,color:"var(--muted,#667085)"}}>File scan: {c.file_scan.detected_format||c.file_scan.mime_type||"Unknown"} · {Number(c.file_scan.size_bytes||0)>0?(Number(c.file_scan.size_bytes)/1048576).toFixed(2)+" MB":"Size unavailable"} · Signature: {c.file_scan.signature_match===true?"Match":c.file_scan.signature_match===false?"Mismatch":"Unverified"}</small>}
          {c.content_hash&&<small style={{display:"block",marginTop:5,overflowWrap:"anywhere",color:"var(--muted,#667085)"}}>SHA-256: {c.content_hash}</small>}
          {c.decision&&<p style={{fontSize:13,margin:"8px 0 0"}}>Decision: <b>{c.decision}</b> · {c.decision_note||""}</p>}
          {pending&&<>
            <textarea rows={2} value={notes[c.id]??""} onChange={e=>setNotes(old=>({...old,[c.id]:e.target.value}))} placeholder="Enter review reason / notes" style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:10,padding:10,borderRadius:9,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit"}}/>
            <input value={evidenceUrls[c.id]??""} onChange={e=>setEvidenceUrls(old=>({...old,[c.id]:e.target.value}))} placeholder="Copyright evidence URL (a strike requires a verified reference match)" style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:7,padding:10,borderRadius:9,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit"}}/>
            <div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:9}}>
              <button style={btn} disabled={busy} onClick={()=>void act({action:"moderation_decision",caseId:c.id,decision:"clear",note:"No policy violation found after review."})}>Clear / No violation</button>
              <button style={btn} disabled={busy||!(notes[c.id]||"").trim()} onClick={()=>void act({action:"moderation_decision",caseId:c.id,decision:"warning",note:notes[c.id]||""})}>Issue warning</button>
              <button style={btn} disabled={busy||!(notes[c.id]||"").trim()} onClick={()=>void act({action:"moderation_decision",caseId:c.id,decision:"remove",note:notes[c.id]||""})}>Remove content</button>
              <button style={danger} disabled={busy||c.match_type!=="external_reference_match"||!(notes[c.id]||"").trim()||!(evidenceUrls[c.id]||"").startsWith("https://")} onClick={()=>{if(window.confirm("Have you verified the evidence and confirmed that this content infringes someone else's copyright? A Copyright Strike will then be recorded."))void act({action:"moderation_decision",caseId:c.id,decision:"copyright_strike",note:notes[c.id]||"",evidenceUrl:evidenceUrls[c.id]||""})}}>Copyright Strike (Evidence required)</button>
            </div>
          </>}
        </article>})}
        {!filteredModeration.length&&<div style={card}>No media scan records yet. New records will appear here when media posts are uploaded.</div>}
      </div>}
      {tab==="reports"&&<div style={{display:"grid",gap:10}}>
        <section style={{...card,borderColor:"rgba(245,158,11,.3)"}}><b>User Reports · Policy Review</b><p style={{fontSize:13,color:"var(--muted,#667085)"}}>Review user reports before making a decision. A submitted report alone does not prove a policy violation.</p></section>
        {filteredReports.map(r=>{const reporter=userMap.get(r.reporter_id);const owner=userMap.get(r.reported_user_id);const post=data.posts.find(p=>p.id===r.post_id);const pending=["pending","reviewing"].includes(String(r.status));return <article key={r.id} style={card}>
          <div style={{display:"flex",gap:8,justifyContent:"space-between",flexWrap:"wrap"}}><b>{r.reason} · {r.status}</b><small>{new Date(r.created_at).toLocaleString()}</small></div>
          <small style={{display:"block",marginTop:5,overflowWrap:"anywhere"}}>Report: {r.id} · Post: {r.post_id||"—"}</small>
          <div style={{fontSize:13,marginTop:7}}>Reporter: {reporter?.display_name||reporter?.username||r.reporter_id}<br/>Reported account: {owner?.display_name||owner?.username||r.reported_user_id}</div>
          {post&&<p style={{fontSize:13,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{post.content||"Media post"} {post.media_url&&<button type="button" style={btn} onClick={()=>void openAdminMedia(post.id,post.media_url)}>Open media ↗</button>}</p>}
          {r.details&&<p style={{fontSize:13,whiteSpace:"pre-wrap"}}>Report details: {r.details}</p>}
          {r.admin_note&&<p style={{fontSize:13}}>Admin note: {r.admin_note}</p>}
          {pending&&<><textarea rows={2} value={notes[r.id]??""} onChange={e=>setNotes(old=>({...old,[r.id]:e.target.value}))} placeholder="Enter the review reason" style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:9,padding:10,borderRadius:9,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit"}}/><div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:8}}>{r.status==="pending"&&<button style={btn} disabled={busy} onClick={()=>void act({action:"report_decision",reportId:r.id,decision:"reviewing",note:(notes[r.id]||"Review started")})}>Start review</button>}<button style={btn} disabled={busy} onClick={()=>void act({action:"report_decision",reportId:r.id,decision:"dismiss"})}>Dismiss report</button><button style={btn} disabled={busy||!(notes[r.id]||"").trim()} onClick={()=>void act({action:"report_decision",reportId:r.id,decision:"warning",note:notes[r.id]||""})}>Issue warning</button>{r.post_id&&<button style={danger} disabled={busy||!(notes[r.id]||"").trim()} onClick={()=>setConfirmDialog({title:"Remove reported post?",description:"The post will be removed through a moderation action. This decision will be saved in the Admin audit log.",onConfirm:()=>{setConfirmDialog(null);void act({action:"report_decision",reportId:r.id,decision:"remove",note:notes[r.id]||""})}})}>Remove reported post</button>}</div>{!r.post_id&&<small style={{display:"block",marginTop:8,color:"var(--muted,#667085)"}}>This is a Profile Report. No post is attached, so the Remove Post option is unavailable.</small>}</>}
        </article>})}
        {!filteredReports.length&&<div style={card}>No user reports yet.</div>}
      </div>}
      {tab==="comments"&&<div style={{display:"grid",gap:9}}>{filteredComments.map(c=><article key={c.id} style={card}><b>{c.profiles?.display_name||c.profiles?.username||"User"}</b><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{c.body}</p><small style={{overflowWrap:"anywhere"}}>Comment ID: {c.id} · User ID: {c.user_id} · Post: {c.post_id} {c.trashed_at&&"· Trash"}</small><div style={{display:"flex",gap:7,marginTop:9}}>{c.trashed_at?<button style={btn} disabled={busy} onClick={()=>void act({action:"comment_restore",commentId:c.id})}>Restore</button>:<button style={btn} disabled={busy} onClick={()=>void act({action:"comment_soft_delete",commentId:c.id})}>Trash</button>}<button style={danger} disabled={busy} onClick={()=>{permanentConfirm("this comment",()=>{setConfirmDialog(null);void act({action:"comment_permanent_delete",commentId:c.id})})}}>Permanent delete</button></div></article>)}{!filteredComments.length&&<div style={card}>No comments found.</div>}</div>}
      {tab==="verification"&&<div style={{display:"grid",gap:9}}><section style={{...card,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}><label style={{display:"flex",gap:7,alignItems:"center",fontWeight:700}}><input type="checkbox" checked={allVisibleKycSelected} onChange={toggleAllVisibleKyc}/> Select all ({filteredKyc.length})</label><span style={{fontSize:13,color:"var(--muted,#667085)"}}>Selected: {selectedKyc.length}</span><button style={btn} disabled={busy||!selectedKyc.length} onClick={()=>void bulkKyc("approved")}>Selected Approve</button><button style={btn} disabled={busy||!selectedKyc.length} onClick={()=>void bulkKyc("rejected")}>Selected Reject</button><button style={danger} disabled={busy||!selectedKyc.length} onClick={()=>void bulkKyc("delete")}>Selected Delete</button><button style={btn} disabled={!selectedKyc.length} onClick={()=>setSelectedKyc([])}>Clear selection</button></section>{filteredKyc.map(v=>{const u=userMap.get(v.user_id);return <article key={v.id} style={card}><div style={{display:"flex",gap:9,alignItems:"center",flexWrap:"wrap"}}><input type="checkbox" aria-label="Select application" checked={selectedKyc.includes(v.id)} onChange={()=>toggleKyc(v.id)}/><b>{u?.display_name||u?.username||"Name unavailable"} · {u?.email||"Email unavailable"}</b></div><div style={{fontSize:12,color:"var(--muted,#667085)",overflowWrap:"anywhere",margin:"5px 0"}}>User ID: {v.user_id} · Application ID: {v.id} · {new Date(v.submitted_at).toLocaleString("en-US")}</div><b style={{fontSize:12}}>{v.status}</b>{v.selfie_url?<a href={v.selfie_url} target="_blank" rel="noreferrer"><img src={v.selfie_url} alt="Face verification selfie" style={{display:"block",width:"min(240px,100%)",maxHeight:260,objectFit:"cover",borderRadius:12,marginTop:9}}/></a>:<p>No selfie image available.</p>}<textarea rows={2} value={notes[v.id]??v.review_note??""} onChange={e=>setNotes(old=>({...old,[v.id]:e.target.value}))} placeholder="Review note (optional)" style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:9,padding:10,borderRadius:9,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit"}}/><div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:8}}><button style={btn} disabled={busy||v.status==="approved"} onClick={()=>void act({action:"kyc_review",submissionId:v.id,decision:"approved",note:notes[v.id]??v.review_note??""})}>Approve</button><button style={btn} disabled={busy||v.status==="rejected"} onClick={()=>void act({action:"kyc_review",submissionId:v.id,decision:"rejected",note:notes[v.id]??v.review_note??""})}>Reject</button><button style={danger} disabled={busy} onClick={()=>{permanentConfirm("this verification application",()=>{setConfirmDialog(null);void act({action:"kyc_delete",submissionId:v.id})})}}>Delete application</button></div></article>})}{!filteredKyc.length&&<div style={card}>No applications found.</div>}</div>}
      {tab==="finance"&&<CreatorFinanceAdmin onNotice={onNotice}/>}
      {tab==="revenue"&&<CentralRevenueSystem onNotice={onNotice}/>}
      {tab==="membership"&&<PremiumMembershipAdmin users={data.users} onNotice={onNotice}/>}
      {tab==="expenses"&&<ExpensePaymentCenter userId={userId} onNotice={onNotice}/>}
      {tab==="storage"&&<StorageManagerPanel onNotice={onNotice}/>}
      {tab==="features"&&<FeatureManagementPanel onNotice={onNotice}/>}
      {tab==="audit"&&<div style={{display:"grid",gap:8}}>{data.audit.map(a=><article key={a.id} style={card}><b>{a.action}</b><div style={{fontSize:13,color:"var(--muted,#667085)",marginTop:4}}>{a.entity_type} · {a.entity_id||"—"} · {new Date(a.created_at).toLocaleString("en-US")}</div><small style={{display:"block",overflowWrap:"anywhere"}}>Admin ID: {a.actor_id} · Target User ID: {a.target_user_id||"—"}</small>{a.entity_type==="verification"&&<small style={{display:"block",overflowWrap:"anywhere"}}>Application ID: {a.entity_id||"—"} · User ID: {a.target_user_id||"—"}</small>}{Object.keys(a.details||{}).length>0&&<pre style={{whiteSpace:"pre-wrap",fontSize:12,overflowWrap:"anywhere"}}>{JSON.stringify(a.details,null,2)}</pre>}<button style={{...danger,marginTop:8}} disabled={busy} onClick={()=>{permanentConfirm("this Activity Log record",()=>{setConfirmDialog(null);void act({action:"audit_delete",auditId:a.id})})}}>Delete log</button></article>)}{!data.audit.length&&<div style={card}>No Admin activity logs yet.</div>}</div>}
    </>}
    <ConfirmActionDialog open={!!confirmDialog} title={confirmDialog?.title||""} description={confirmDialog?.description||""} requireText={confirmDialog?.requireText} confirmLabel={confirmDialog?.requireText ? "Delete permanently" : "Confirm"} busy={busy} onCancel={()=>setConfirmDialog(null)} onConfirm={()=>confirmDialog?.onConfirm()}/>
  </main>;
}
