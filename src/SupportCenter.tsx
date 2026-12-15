import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";
import { LifeBuoy, X } from "lucide-react";

export default function SupportCenter({userId,onClose}:{userId:string|null;onClose:()=>void}) {
 const [tickets,setTickets]=useState<any[]>([]);
 const [appeals,setAppeals]=useState<any[]>([]);
 const [events,setEvents]=useState<any[]>([]);const [refs,setRefs]=useState<any[]>([]);
 const [isAdmin,setIsAdmin]=useState(false);
 const [tab,setTab]=useState("tickets");
 const [subject,setSubject]=useState("");
 const [description,setDescription]=useState("");
 const [category,setCategory]=useState("technical");
 const [reply,setReply]=useState("");const [refTitle,setRefTitle]=useState("");const [refRights,setRefRights]=useState("");const [refPlatform,setRefPlatform]=useState("YouTube");const [refSource,setRefSource]=useState("");const [refEvidence,setRefEvidence]=useState("");const [refHash,setRefHash]=useState("");const [refType,setRefType]=useState("video");
 const [active,setActive]=useState<any>(null);
 const [messages,setMessages]=useState<any[]>([]);
 const [notice,setNotice]=useState("");
 async function api(action:string,extra:any={}) {
  const {data,error}=await supabase!.functions.invoke("help-support",{body:{action,...extra}});
  if(error||!data?.ok) throw new Error(data?.message||error?.message||"Request failed");
  return data;
 }
 async function load(){
  if(!userId)return;
  try {
   const [mine,ap]=await Promise.all([api("ticket-list"),api("appeal-list")]);
   setTickets(mine.tickets||[]);setAppeals(ap.appeals||[]);setEvents(ap.events||[]);
   try {const all=await api("ticket-admin-list");setIsAdmin(true);setTickets(all.tickets||[]);const aa=await api("appeal-list");setAppeals(aa.appeals||[]);const rr=await api("copyright-reference-list");setRefs(rr.references||[]);} catch {setIsAdmin(false);}
  } catch(e:any){setNotice(e.message);}
 }
 useEffect(()=>{void load();},[userId]);
 async function createTicket(e:any){e.preventDefault();try{const r=await api("ticket-create",{category,subject,description});setNotice(r.message);setSubject("");setDescription("");await load();}catch(e:any){setNotice(e.message);}}
 async function openTicket(t:any){setActive(t);try{const r=await api("ticket-thread",{ticketId:t.id});setMessages(r.messages||[]);}catch(e:any){setNotice(e.message);}}
 async function sendReply(e:any){e.preventDefault();if(!active)return;try{const r=await api("ticket-reply",{ticketId:active.id,message:reply});setNotice(r.message);setReply("");await openTicket(active);await load();}catch(e:any){setNotice(e.message);}}
 async function appeal(event:any){const reason=window.prompt("আপিলের কারণ লিখুন:");if(!reason)return;try{const r=await api("appeal-create",{eventId:event.id,reason});setNotice(r.message);await load();}catch(e:any){setNotice(e.message);}}
 async function addReference(e:any){e.preventDefault();try{const r=await api("copyright-reference-add",{title:refTitle,rightsHolder:refRights,platform:refPlatform,sourceUrl:refSource,evidenceUrl:refEvidence,contentHash:refHash,mediaType:refType});setNotice(r.message);setRefTitle("");setRefRights("");setRefSource("");setRefEvidence("");setRefHash("");const rr=await api("copyright-reference-list");setRefs(rr.references||[]);}catch(e:any){setNotice(e.message);}}
 async function revokeReference(id:string){if(!window.confirm("এই Copyright Reference নিষ্ক্রিয় করবেন?"))return;try{const r=await api("copyright-reference-revoke",{referenceId:id});setNotice(r.message);const rr=await api("copyright-reference-list");setRefs(rr.references||[]);}catch(e:any){setNotice(e.message);}}
 async function decide(a:any,decision:string){const note=window.prompt("সিদ্ধান্তের কারণ লিখুন:");if(!note)return;try{const r=await api("appeal-decide",{appealId:a.id,decision,note});setNotice(r.message);await load();}catch(e:any){setNotice(e.message);}}
 return <div className="modal-backdrop" onClick={onClose}><section className="settings-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
 <header className="settings-heading"><div><span className="eyebrow-dark">JUSTICE ULM · MEMBER CARE</span><h2 id="julm-support-title"><LifeBuoy size={20}/> Help &amp; Support Center</h2></div><button type="button" className="close-btn" onClick={onClose}><X size={20}/></button></header>
 <nav style={{display:"flex",gap:8,flexWrap:"wrap",margin:"12px 0"}}><button onClick={()=>setTab("tickets")}>My Tickets</button><button onClick={()=>setTab("appeals")}>Copyright Appeals</button>{isAdmin&&<button onClick={()=>setTab("admin")}>Admin Desk</button>}<button onClick={()=>void load()}>Refresh</button></nav>
 {notice&&<p role="status">{notice}</p>}
 {!userId?<p>সাপোর্ট টিকিট ব্যবহার করতে লগইন করুন।</p>:<>
 {tab==="tickets"&&<><form onSubmit={createTicket} style={{display:"grid",gap:8}}><b>নতুন সাপোর্ট টিকিট</b><select value={category} onChange={e=>setCategory(e.target.value)}><option value="technical">প্রযুক্তিগত সমস্যা</option><option value="account">অ্যাকাউন্ট</option><option value="security">নিরাপত্তা</option><option value="content">কনটেন্ট</option><option value="copyright">কপিরাইট</option><option value="payments">পেমেন্ট</option><option value="other">অন্যান্য</option></select><input value={subject} onChange={e=>setSubject(e.target.value)} minLength={5} required placeholder="সমস্যার শিরোনাম"/><textarea value={description} onChange={e=>setDescription(e.target.value)} minLength={10} required placeholder="সমস্যার বিস্তারিত"/><button>টিকিট জমা দিন</button></form><h3>আপনার টিকিট</h3>{tickets.filter(t=>t.user_id===userId).map(t=><button key={t.id} onClick={()=>void openTicket(t)}>#{t.ticket_number} · {t.subject} · {t.status}</button>)}</>}
 {tab==="tickets"&&active&&<section><h3>#{active.ticket_number} · {active.subject}</h3>{messages.map(m=><p key={m.id}>{m.sender_role}: {m.message}</p>)}<form onSubmit={sendReply}><input value={reply} onChange={e=>setReply(e.target.value)} required placeholder="উত্তর লিখুন"/><button>Send</button></form></section>}
 {tab==="appeals"&&<><h3>সক্রিয় নোটিশ</h3>{events.map(ev=><article key={ev.id}><b>{ev.event_type}</b><p>{ev.reason}</p><button onClick={()=>void appeal(ev)}>আপিল করুন</button></article>)}<h3>আপিলের অবস্থা</h3>{appeals.map(a=><article key={a.id}><b>{a.status}</b><p>{a.reason}</p></article>)}</>}
 {tab==="admin"&&isAdmin&&<><section style={{border:"1px solid var(--border,#ddd)",borderRadius:14,padding:13,marginBottom:12}}><h3>Copyright Reference Library</h3><p>শুধু যাচাইকৃত অধিকারীর প্রমাণসহ SHA-256 Reference যোগ করুন। এটি exact file hash match করবে, সব ওয়েবসাইটের ভিডিও স্বয়ংক্রিয়ভাবে খুঁজবে না।</p><form onSubmit={addReference} style={{display:"grid",gap:7}}><input value={refTitle} onChange={e=>setRefTitle(e.target.value)} required minLength={3} placeholder="কনটেন্টের নাম"/><input value={refRights} onChange={e=>setRefRights(e.target.value)} required minLength={2} placeholder="স্বত্বাধিকারী / Rights holder"/><select value={refPlatform} onChange={e=>setRefPlatform(e.target.value)}><option>YouTube</option><option>Facebook</option><option>Instagram</option><option>TikTok</option><option>Vimeo</option><option>Other</option></select><select value={refType} onChange={e=>setRefType(e.target.value)}><option value="video">Video</option><option value="audio">Audio</option><option value="image">Image</option><option value="file">File</option></select><input value={refSource} onChange={e=>setRefSource(e.target.value)} required placeholder="মূল কনটেন্টের HTTPS URL"/><input value={refEvidence} onChange={e=>setRefEvidence(e.target.value)} required placeholder="অধিকার/মালিকানার প্রমাণ HTTPS URL"/><input value={refHash} onChange={e=>setRefHash(e.target.value)} required minLength={64} maxLength={64} placeholder="64-character SHA-256 hash"/><button type="submit">Reference সংরক্ষণ</button></form><div style={{display:"grid",gap:7,marginTop:10}}>{refs.map((ref:any)=><article key={ref.id} style={{border:"1px solid var(--border,#ddd)",borderRadius:10,padding:9}}><b>{ref.title}</b><p>{ref.rights_holder} · {ref.source_platform} · {ref.status}</p><small>{ref.content_hash}</small>{ref.status==="active"&&<button type="button" onClick={()=>void revokeReference(ref.id)}>Deactivate</button>}</article>)}</div></section><h3>Support tickets</h3>{tickets.map(t=><article key={t.id}><b>#{t.ticket_number} {t.subject}</b><p>{t.description}</p><button onClick={()=>void openTicket(t)}>বার্তা দেখুন / উত্তর দিন</button></article>)}{active&&<section>{messages.map(m=><p key={m.id}>{m.sender_role}: {m.message}</p>)}<form onSubmit={sendReply}><input value={reply} onChange={e=>setReply(e.target.value)} placeholder="Admin উত্তর"/><button>Send</button></form></section>}<h3>Appeals</h3>{appeals.map(a=><article key={a.id}><p>{a.reason}</p><button onClick={()=>void decide(a,"overturned")}>আপিল মঞ্জুর</button><button onClick={()=>void decide(a,"upheld")}>সিদ্ধান্ত বহাল</button></article>)}</>}
 </>}
 <button type="button" onClick={onClose}>বন্ধ করুন</button></section></div>;
}