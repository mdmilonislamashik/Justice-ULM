import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";

type Finance = { batches:any[]; applications:any[]; withdrawals:any[]; total_creator_earnings:number; total_paid:number; total_platform_revenue:number; available_ad_revenue:number };
const box:CSSProperties={border:"1px solid var(--border,#e5e7eb)",borderRadius:12,padding:13,background:"var(--surface,#fff)"};
const input:CSSProperties={width:"100%",padding:10,border:"1px solid var(--border,#d0d5dd)",borderRadius:8,background:"var(--surface,#fff)",color:"inherit",font:"inherit"};
const btn:CSSProperties={border:0,borderRadius:8,padding:"8px 11px",background:"var(--accent,#1d4ed8)",color:"#fff",fontWeight:700,cursor:"pointer"};
const money=(n:number)=>"BDT "+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const status=(s:string)=>({pending_review:"Under review",approved:"Approved",paid:"Paid",rejected:"Rejected"} as Record<string,string>)[s]||s;

export default function CreatorFinanceAdmin({onNotice}:{onNotice:(s:string)=>void}) {
 const [data,setData]=useState<Finance>({batches:[],applications:[],withdrawals:[],total_creator_earnings:0,total_paid:0,total_platform_revenue:0,available_ad_revenue:0});
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [gross,setGross]=useState(""),[start,setStart]=useState(""),[end,setEnd]=useState(""),[reference,setReference]=useState(""),[note,setNote]=useState("");
 const load=useCallback(async()=>{
  if(!supabase){setLoading(false);return}
  setLoading(true);
  const {data:result,error}=await supabase.functions.invoke("creator-wallet",{body:{action:"admin_finance_list"}});
  if(error||!result?.success){onNotice(result?.error||error?.message||"Finance data could not be loaded.");setLoading(false);return}
  setData(result as Finance);setLoading(false);
 },[]);
 useEffect(()=>{void load()},[load]);
 async function act(payload:Record<string,unknown>){
  if(!supabase||busy)return;
  setBusy(true);
  const {data:result,error}=await supabase.functions.invoke("creator-wallet",{body:payload});
  setBusy(false);
  if(error||!result?.success){onNotice(result?.error||error?.message||"Finance action failed.");return}
  onNotice("Finance action completed.");
  await load();
 }
 return <section style={{display:"grid",gap:12}}>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:9}}>
   <article style={box}><small>Total Creator Credits</small><h2 style={{margin:"5px 0"}}>{money(data.total_creator_earnings)}</h2></article>
   <article style={box}><small>Total Paid</small><h2 style={{margin:"5px 0"}}>{money(data.total_paid)}</h2></article><article style={box}><small>Justice ULM Ad Revenue</small><h2 style={{margin:"5px 0"}}>{money(data.total_platform_revenue)}</h2></article><article style={box}><small>Available Confirmed Ad Revenue</small><h2 style={{margin:"5px 0"}}>{money(data.available_ad_revenue)}</h2></article>
   <article style={box}><small>Pending Withdrawals</small><h2 style={{margin:"5px 0"}}>{data.withdrawals.filter(w=>w.status==="pending_review").length}</h2></article>
  </div>
  <section style={box}><h3 style={{marginTop:0}}>Creator Monetization Applications</h3>{data.applications.length?data.applications.map(a=><article key={a.id} style={{padding:"10px 0",borderBottom:"1px solid var(--border,#e5e7eb)"}}><b>{a.creator?.display_name||a.creator?.username||a.user_id}</b><div style={{fontSize:12,color:"var(--muted,#667085)"}}>Followers: {a.follower_count_at_apply} · Watch time: {a.watch_hours_30d_at_apply} hours · {status(a.status)}</div><small>{new Date(a.submitted_at).toLocaleString("en-US")}</small>{a.review_note&&<p>{a.review_note}</p>}{["pending_review","rejected"].includes(a.status)&&<div style={{display:"flex",gap:7,marginTop:8,flexWrap:"wrap"}}><button style={btn} disabled={busy} onClick={()=>void act({action:"admin_review_monetization",application_id:a.id,decision:"approved"})}>Approve</button><button style={{...btn,background:"#b42318"}} disabled={busy} onClick={()=>{const note=window.prompt("Enter the rejection reason:")||"";if(note)void act({action:"admin_review_monetization",application_id:a.id,decision:"rejected",note})}}>Rejected</button></div>}</article>):<p>No monetization applications yet.</p>}</section>
  <form style={{...box,display:"grid",gap:9}} onSubmit={e=>{e.preventDefault();void act({action:"admin_distribute_revenue",gross_amount:Number(gross),creator_share_pct:70,period_start:start,period_end:end,reference,note})}}>
   <h3 style={{margin:0}}>Confirmed Ad Revenue Distribution</h3>
   <p style={{fontSize:12,color:"var(--muted,#667085)",margin:0}}>Only advertising receipts recorded in the Revenue Ledger with a confirmed transaction and verification timestamp are eligible. The server checks the exact unallocated ledger total for the selected period and prevents duplicate allocation. Approved creators share 70% in proportion to eligible watch time; Justice ULM retains 30%.</p>
   <label style={{fontSize:12}}>Confirmed Ad Revenue in Selected Period (BDT)<input style={input} type="number" min="0.01" step="0.01" value={gross} onChange={e=>setGross(e.target.value)} required/></label>
   <label style={{fontSize:12}}>Creator Pool (%)<input style={input} type="number" value="70" readOnly aria-readonly="true"/></label>
   <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}><label style={{fontSize:12}}>Start Date<input style={input} type="date" value={start} onChange={e=>setStart(e.target.value)} required/></label><label style={{fontSize:12}}>End Date<input style={input} type="date" value={end} onChange={e=>setEnd(e.target.value)} required/></label></div>
   <label style={{fontSize:12}}>Unique Reference<input style={input} value={reference} onChange={e=>setReference(e.target.value)} placeholder="Verified bank receipt / ad payout reference" required/></label>
   <label style={{fontSize:12}}>Notes (optional)<input style={input} value={note} onChange={e=>setNote(e.target.value)}/></label>
   <button style={btn} disabled={busy}>Distribute Actual Revenue</button>
  </form>
  <section style={box}><h3 style={{marginTop:0}}>Ad Revenue Batches</h3>{data.batches.length?data.batches.map(b=><div key={b.id} style={{padding:"9px 0",borderBottom:"1px solid var(--border,#e5e7eb)",fontSize:13}}><b>{b.reference}</b><div>{money(b.gross_amount)} Total · {money(b.creator_pool_amount)} Creator · {money(b.platform_amount)} Platform</div><small>{b.period_start} to {b.period_end} · {b.creator_share_pct}% creator share</small></div>):<p>No revenue batches recorded yet.</p>}</section>
  <section style={box}><h3 style={{marginTop:0}}>Withdrawal Requests</h3>{data.withdrawals.length?data.withdrawals.map(w=><article key={w.id} style={{padding:"11px 0",borderBottom:"1px solid var(--border,#e5e7eb)"}}>
   <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><b>{w.creator?.display_name||w.creator?.username||w.user_id}</b><b>{money(w.amount)} · {status(w.status)}</b></div>
   <div style={{fontSize:12,color:"var(--muted,#667085)",marginTop:4}}>{w.payment_method?.method_type} · {w.payment_method?.account_holder} · {w.payment_method?.account_number} {w.payment_method?.bank_name?"· "+w.payment_method.bank_name:""}</div>
   <small>{new Date(w.requested_at).toLocaleString("en-US")}</small>
   {["pending_review","approved"].includes(w.status)&&<div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:8}}>
    {w.status==="pending_review"&&<button style={btn} disabled={busy} onClick={()=>void act({action:"admin_review_withdrawal",request_id:w.id,decision:"approved"})}>Approve</button>}
    <button style={{...btn,background:"#b42318"}} disabled={busy} onClick={()=>{const reason=window.prompt("Enter the rejection reason:")||"";if(reason)void act({action:"admin_review_withdrawal",request_id:w.id,decision:"rejected",note:reason})}}>Rejected</button>
    {w.status==="approved"&&<button style={{...btn,background:"#067647"}} disabled={busy} onClick={()=>{const ref=window.prompt("Enter the bank/mobile payment transaction ID:")||"";if(ref)void act({action:"admin_review_withdrawal",request_id:w.id,decision:"paid",payout_reference:ref})}}>Mark as Paid</button>}
   </div>}
   {w.payout_reference&&<small>Transaction: {w.payout_reference}</small>}
   {w.admin_note&&<p style={{fontSize:12}}>{w.admin_note}</p>}
  </article>):<p>No withdrawal requests yet.</p>}</section>
  <div style={{display:"flex",justifyContent:"flex-end"}}><button style={btn} disabled={loading} onClick={()=>void load()}>↻ Refresh</button></div>
 </section>
}