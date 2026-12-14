import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";
import CreatorFinanceAdmin from "./CreatorFinanceAdmin";

type Row = Record<string, any>;
type Snapshot = { users:Row[]; posts:Row[]; comments:Row[]; verifications:Row[]; audit:Row[] };
const empty:Snapshot={users:[],posts:[],comments:[],verifications:[],audit:[]};
const card:CSSProperties={background:"var(--surface,#fff)",border:"1px solid var(--border,#e5e7eb)",borderRadius:15,padding:15,minWidth:0};
const btn:CSSProperties={border:"1px solid var(--border,#d0d5dd)",borderRadius:9,padding:"8px 11px",background:"var(--surface,#fff)",color:"inherit",cursor:"pointer",fontSize:13,fontWeight:650};
const danger:CSSProperties={...btn,color:"#b42318",borderColor:"#f2b8b5"};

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

  const load=useCallback(async()=>{
    if(!supabase){setMessage("Supabase সংযোগ পাওয়া যায়নি।");setLoading(false);return;}
    setLoading(true);setDenied(false);
    const {data:result,error}=await supabase.functions.invoke("admin-control",{body:{action:"list"}});
    if(error||!result?.success){const m=result?.error||error?.message||"Admin তথ্য লোড করা যায়নি।";setMessage(m);setDenied(m.includes("Admin অনুমতি")||m.includes("403"));setLoading(false);return;}
    setData({users:result.users||[],posts:result.posts||[],comments:result.comments||[],verifications:result.verifications||[],audit:result.audit||[]});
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
  const visibleKycIds=filteredKyc.map(v=>v.id);
  const allVisibleKycSelected=visibleKycIds.length>0&&visibleKycIds.every(id=>selectedKyc.includes(id));
  function toggleKyc(id:string){setSelectedKyc(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
  function toggleAllVisibleKyc(){setSelectedKyc(old=>allVisibleKycSelected?old.filter(id=>!visibleKycIds.includes(id)):[...new Set([...old,...visibleKycIds])]);}
  async function bulkKyc(action:"approved"|"rejected"|"delete"){
    const ids=selectedKyc.filter(id=>data.verifications.some(v=>v.id===id));
    if(!ids.length||!supabase||busy)return;
    if(action==="delete"&&!permanentConfirm(ids.length+"টি ফেস ভেরিফিকেশন আবেদন"))return;
    if(action!=="delete"&&!window.confirm(ids.length+"টি আবেদন "+(action==="approved"?"Approve":"Reject")+" করবেন?"))return;
    setBusy(true);setMessage("");
    let succeeded=0;let failed=0;
    for(const id of ids){
      const payload=action==="delete"?{action:"kyc_delete",submissionId:id}:{action:"kyc_review",submissionId:id,decision:action,note:notes[id]??data.verifications.find(v=>v.id===id)?.review_note??""};
      const {data:result,error}=await supabase.functions.invoke("admin-control",{body:payload});
      if(error||!result?.success)failed++;else succeeded++;
    }
    setBusy(false);setSelectedKyc([]);
    const summary=succeeded+"টি সম্পন্ন হয়েছে"+(failed?", "+failed+"টি ব্যর্থ হয়েছে":"")+". ";
    setMessage(summary);onNotice(summary);await load();
  }
  async function act(payload:Row){
    if(!supabase||busy)return;
    setBusy(true);setMessage("");
    const {data:result,error}=await supabase.functions.invoke("admin-control",{body:payload});
    setBusy(false);
    if(error||!result?.success){const m=result?.error||error?.message||"কাজটি সম্পন্ন করা যায়নি।";setMessage(m);onNotice(m);return;}
    const m=result.message||"কাজটি সম্পন্ন হয়েছে।";setMessage(m);onNotice(m);await load();
  }
  function permanentConfirm(what:string){
    if(!window.confirm(what+" স্থায়ীভাবে মুছে ফেলবেন? এই কাজ ফিরিয়ে আনা যাবে না।"))return false;
    return window.prompt('নিশ্চিত করতে DELETE লিখুন:')==="DELETE";
  }
  const tabs=[["users","ব্যবহারকারী",data.users.length],["posts","পোস্ট",data.posts.length],["comments","মন্তব্য",data.comments.length],["verification","ফেস যাচাই",data.verifications.filter(v=>["pending_review","pending"].includes(String(v.status))).length],["finance","আয় ও উত্তোলন",0],["audit","অ্যাক্টিভিটি লগ",data.audit.length]];

  return <main style={{maxWidth:1180,margin:"20px auto",padding:16,color:"var(--text,#172033)"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",marginBottom:15}}>
      <div><small style={{letterSpacing:1,color:"var(--muted,#667085)",fontWeight:700}}>JUSTICE ULM · ADMIN</small><h1 style={{fontSize:25,margin:"5px 0"}}>Admin Control Panel</h1><p style={{margin:0,color:"var(--muted,#667085)",fontSize:13}}>ব্যবহারকারী, পোস্ট, মন্তব্য ও ফেস ভেরিফিকেশন পরিচালনা করুন।</p></div>
      <div style={{display:"flex",gap:7}}><button style={btn} onClick={()=>void load()} disabled={loading}>↻ Refresh</button><button style={btn} onClick={onClose}>ফিডে ফিরে যান</button></div>
    </header>
    <section style={{...card,display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:10,marginBottom:13}}>
      {[[ "মোট ব্যবহারকারী",data.users.length ],["Trash অ্যাকাউন্ট",data.users.filter(u=>u.admin_deleted_at).length],["ব্যান করা",data.users.filter(u=>u.admin_banned_until&&new Date(u.admin_banned_until)>new Date()).length],["পোস্ট",data.posts.length],["অপেক্ষমাণ ফেস আবেদন",data.verifications.filter(v=>v.status==="pending_review").length]].map(([label,value])=><div key={String(label)}><small style={{color:"var(--muted,#667085)"}}>{label}</small><div style={{fontSize:23,fontWeight:800,marginTop:3}}>{value}</div></div>)}
    </section>
    <nav style={{display:"flex",gap:7,overflowX:"auto",paddingBottom:10,marginBottom:9}}>
      {tabs.map(([key,label,count])=><button key={String(key)} style={{...btn,whiteSpace:"nowrap",background:tab===key?"var(--accent,#1d4ed8)":"var(--surface,#fff)",color:tab===key?"white":"inherit"}} onClick={()=>{setTab(String(key));setQuery("")}}>{label} ({count})</button>)}
    </nav>
    {tab!=="audit"&&tab!=="finance"&&<input value={query} onChange={e=>setQuery(e.target.value)} placeholder={tab==="users"?"নাম, ইমেইল, ইউজারনেম বা User ID খুঁজুন":tab==="posts"?"পোস্ট বা User ID খুঁজুন":tab==="comments"?"মন্তব্য বা User ID খুঁজুন":"আবেদন বা User ID খুঁজুন"} style={{width:"100%",boxSizing:"border-box",padding:12,borderRadius:10,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit",marginBottom:12}}/>}
    {message&&<div role="status" style={{...card,marginBottom:12,color:denied?"#b42318":"inherit"}}>{message}</div>}
    {loading?<div style={card}>Admin তথ্য লোড হচ্ছে…</div>:denied?<div style={card}><b>প্রবেশাধিকার নেই</b><p>{message}</p></div>:<>
      {tab==="users"&&<div style={{display:"grid",gap:9}}>
        {filteredUsers.map(u=>{const deleted=!!u.admin_deleted_at;const banned=!!u.admin_banned_until&&new Date(u.admin_banned_until)>new Date();const self=u.id===userId;return <article key={u.id} style={card}>
          <div style={{display:"flex",gap:11,alignItems:"flex-start"}}>
            <div style={{width:42,height:42,borderRadius:50,overflow:"hidden",background:"#e5e7eb",display:"grid",placeItems:"center",flexShrink:0,fontWeight:800}}>{u.avatar_url?<img src={u.avatar_url} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:(u.display_name||u.username||"U").slice(0,1).toUpperCase()}</div>
            <div style={{flex:1,minWidth:0}}><b>{u.display_name||u.username||"নাম নেই"} {self&&"(আপনি)"}</b><div style={{fontSize:13,color:"var(--muted,#667085)",overflowWrap:"anywhere"}}>{u.email||"ইমেইল নেই"} · @{u.username||"username নেই"}</div><small style={{display:"block",color:"var(--muted,#667085)",overflowWrap:"anywhere"}}>User ID: {u.id}</small><small style={{display:"block",color:"var(--muted,#667085)"}}>তৈরি: {new Date(u.created_at).toLocaleString("en-US")}{u.last_sign_in_at?" · শেষ লগইন: "+new Date(u.last_sign_in_at).toLocaleString("en-US"):""}</small>
              <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:7}}>{deleted&&<small style={{color:"#b42318"}}>Trash</small>}{banned&&<small style={{color:"#b54708"}}>Banned until {new Date(u.admin_banned_until).toLocaleString("en-US")}</small>}{!u.is_active&&<small>Inactive</small>}{u.admin_ban_reason&&<small>কারণ: {u.admin_ban_reason}</small>}</div>
            </div>
          </div>
          <div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:11}}>
            {deleted?<button style={btn} disabled={busy||self} onClick={()=>void act({action:"restore_user",userId:u.id})}>↶ Restore</button>:<button style={btn} disabled={busy||self} onClick={()=>window.confirm("অ্যাকাউন্টটি Trash-এ পাঠাবেন? পরে Restore করা যাবে।")&&void act({action:"soft_delete_user",userId:u.id})}>Trash account</button>}
            {banned?<button style={btn} disabled={busy||self} onClick={()=>void act({action:"unban_user",userId:u.id})}>Unban</button>:<button style={btn} disabled={busy||self} onClick={()=>{const h=Number(window.prompt("কত ঘণ্টার জন্য ব্যান করবেন?","24"));if(Number.isFinite(h)&&h>=1)void act({action:"ban_user",userId:u.id,durationHours:h,reason:window.prompt("ব্যানের কারণ লিখুন:","নীতিমালা লঙ্ঘন")||""})}}>Ban</button>}
            <button style={danger} disabled={busy||self} onClick={()=>{if(permanentConfirm("এই ব্যবহারকারী ও তার সব সংশ্লিষ্ট তথ্য"))void act({action:"permanent_delete_user",userId:u.id})}}>Permanent delete</button>
          </div>
        </article>})}
        {!filteredUsers.length&&<div style={card}>কোনো ব্যবহারকারী পাওয়া যায়নি।</div>}
      </div>}
      {tab==="posts"&&<div style={{display:"grid",gap:9}}>{filteredPosts.map(p=><article key={p.id} style={card}><b>{p.profiles?.display_name||p.profiles?.username||"ব্যবহারকারী"}</b><small style={{display:"block",color:"var(--muted,#667085)"}}>{new Date(p.created_at).toLocaleString("en-US")}</small><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{p.content||"মিডিয়া পোস্ট"}</p>{p.media_url&&<a href={p.media_url} target="_blank" rel="noreferrer">মিডিয়া খুলুন ↗</a>}<small style={{display:"block",overflowWrap:"anywhere"}}>Post ID: {p.id} · User ID: {p.user_id} {p.trashed_at&&"· Trash"}</small><div style={{display:"flex",gap:7,marginTop:9}}>{p.trashed_at?<button style={btn} disabled={busy} onClick={()=>void act({action:"post_restore",postId:p.id})}>Restore</button>:<button style={btn} disabled={busy} onClick={()=>void act({action:"post_soft_delete",postId:p.id})}>Trash</button>}<button style={danger} disabled={busy} onClick={()=>{if(permanentConfirm("এই পোস্টটি"))void act({action:"post_permanent_delete",postId:p.id})}}>Permanent delete</button></div></article>)}{!filteredPosts.length&&<div style={card}>কোনো পোস্ট পাওয়া যায়নি।</div>}</div>}
      {tab==="comments"&&<div style={{display:"grid",gap:9}}>{filteredComments.map(c=><article key={c.id} style={card}><b>{c.profiles?.display_name||c.profiles?.username||"ব্যবহারকারী"}</b><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{c.body}</p><small style={{overflowWrap:"anywhere"}}>Comment ID: {c.id} · User ID: {c.user_id} · Post: {c.post_id} {c.trashed_at&&"· Trash"}</small><div style={{display:"flex",gap:7,marginTop:9}}>{c.trashed_at?<button style={btn} disabled={busy} onClick={()=>void act({action:"comment_restore",commentId:c.id})}>Restore</button>:<button style={btn} disabled={busy} onClick={()=>void act({action:"comment_soft_delete",commentId:c.id})}>Trash</button>}<button style={danger} disabled={busy} onClick={()=>{if(permanentConfirm("এই মন্তব্যটি"))void act({action:"comment_permanent_delete",commentId:c.id})}}>Permanent delete</button></div></article>)}{!filteredComments.length&&<div style={card}>কোনো মন্তব্য পাওয়া যায়নি।</div>}</div>}
      {tab==="verification"&&<div style={{display:"grid",gap:9}}><section style={{...card,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}><label style={{display:"flex",gap:7,alignItems:"center",fontWeight:700}}><input type="checkbox" checked={allVisibleKycSelected} onChange={toggleAllVisibleKyc}/> সবগুলো সিলেক্ট করুন ({filteredKyc.length})</label><span style={{fontSize:13,color:"var(--muted,#667085)"}}>নির্বাচিত: {selectedKyc.length}</span><button style={btn} disabled={busy||!selectedKyc.length} onClick={()=>void bulkKyc("approved")}>Selected Approve</button><button style={btn} disabled={busy||!selectedKyc.length} onClick={()=>void bulkKyc("rejected")}>Selected Reject</button><button style={danger} disabled={busy||!selectedKyc.length} onClick={()=>void bulkKyc("delete")}>Selected Delete</button><button style={btn} disabled={!selectedKyc.length} onClick={()=>setSelectedKyc([])}>Clear selection</button></section>{filteredKyc.map(v=>{const u=userMap.get(v.user_id);return <article key={v.id} style={card}><div style={{display:"flex",gap:9,alignItems:"center",flexWrap:"wrap"}}><input type="checkbox" aria-label="আবেদন নির্বাচন" checked={selectedKyc.includes(v.id)} onChange={()=>toggleKyc(v.id)}/><b>{u?.display_name||u?.username||"নাম নেই"} · {u?.email||"ইমেইল নেই"}</b></div><div style={{fontSize:12,color:"var(--muted,#667085)",overflowWrap:"anywhere",margin:"5px 0"}}>User ID: {v.user_id} · Application ID: {v.id} · {new Date(v.submitted_at).toLocaleString("en-US")}</div><b style={{fontSize:12}}>{v.status}</b>{v.selfie_url?<a href={v.selfie_url} target="_blank" rel="noreferrer"><img src={v.selfie_url} alt="Face verification selfie" style={{display:"block",width:"min(240px,100%)",maxHeight:260,objectFit:"cover",borderRadius:12,marginTop:9}}/></a>:<p>সেলফি ছবি পাওয়া যায়নি।</p>}<textarea rows={2} value={notes[v.id]??v.review_note??""} onChange={e=>setNotes(old=>({...old,[v.id]:e.target.value}))} placeholder="পর্যালোচনা নোট (ঐচ্ছিক)" style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:9,padding:10,borderRadius:9,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit"}}/><div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:8}}><button style={btn} disabled={busy||v.status==="approved"} onClick={()=>void act({action:"kyc_review",submissionId:v.id,decision:"approved",note:notes[v.id]??v.review_note??""})}>Approve</button><button style={btn} disabled={busy||v.status==="rejected"} onClick={()=>void act({action:"kyc_review",submissionId:v.id,decision:"rejected",note:notes[v.id]??v.review_note??""})}>Reject</button><button style={danger} disabled={busy} onClick={()=>{if(permanentConfirm("এই ভেরিফিকেশন আবেদনটি"))void act({action:"kyc_delete",submissionId:v.id})}}>Delete application</button></div></article>})}{!filteredKyc.length&&<div style={card}>কোনো আবেদন পাওয়া যায়নি।</div>}</div>}
      {tab==="finance"&&<CreatorFinanceAdmin onNotice={onNotice}/>}
      {tab==="audit"&&<div style={{display:"grid",gap:8}}>{data.audit.map(a=><article key={a.id} style={card}><b>{a.action}</b><div style={{fontSize:13,color:"var(--muted,#667085)",marginTop:4}}>{a.entity_type} · {a.entity_id||"—"} · {new Date(a.created_at).toLocaleString("en-US")}</div><small style={{display:"block",overflowWrap:"anywhere"}}>Admin ID: {a.actor_id} · Target User ID: {a.target_user_id||"—"}</small>{a.entity_type==="verification"&&<small style={{display:"block",overflowWrap:"anywhere"}}>Application ID: {a.entity_id||"—"} · User ID: {a.target_user_id||"—"}</small>}{Object.keys(a.details||{}).length>0&&<pre style={{whiteSpace:"pre-wrap",fontSize:12,overflowWrap:"anywhere"}}>{JSON.stringify(a.details,null,2)}</pre>}<button style={{...danger,marginTop:8}} disabled={busy} onClick={()=>{if(permanentConfirm("এই Activity Log রেকর্ডটি"))void act({action:"audit_delete",auditId:a.id})}}>Delete log</button></article>)}{!data.audit.length&&<div style={card}>এখনো কোনো Admin action log নেই।</div>}</div>}
    </>}
  </main>;
}
