import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";

type Method = { id: string; provider: string; label: string; account_name?: string | null; account_number: string; instructions?: string | null; is_active?: boolean };
type Submission = { id: string; user_id?: string; plan_code: string; amount_bdt: number; sender_account: string; transaction_reference: string; receipt_url?: string | null; status: string; admin_note?: string | null; created_at: string; reviewed_at?: string | null; profile?: { display_name?: string; username?: string } | null; premium_manual_payment_methods?: { provider: string; label: string; account_number: string } | null };
const panel: CSSProperties = { background: "var(--surface,#fff)", border: "1px solid var(--border,#e5e7eb)", borderRadius: 14, padding: 14, minWidth: 0 };
const field: CSSProperties = { width: "100%", boxSizing: "border-box", padding: 10, border: "1px solid var(--border,#d0d5dd)", borderRadius: 9, background: "var(--surface,#fff)", color: "inherit" };
const button: CSSProperties = { padding: "9px 12px", border: "1px solid var(--border,#d0d5dd)", borderRadius: 9, background: "var(--surface,#fff)", color: "inherit", fontWeight: 750, cursor: "pointer" };
const providerNames: Record<string,string> = { bkash: "bKash", nagad: "Nagad", rocket: "Rocket", bank: "Bank Transfer", upay: "Upay", other: "Other" };

export function PremiumManualPaymentUser({ onNotice }: { onNotice: (message: string) => void }) {
  const [methods,setMethods]=useState<Method[]>([]);
  const [plan,setPlan]=useState("premium_monthly");
  const [methodId,setMethodId]=useState("");
  const [sender,setSender]=useState("");
  const [txn,setTxn]=useState("");
  const [receipt,setReceipt]=useState("");
  const [busy,setBusy]=useState(false);
  const [history,setHistory]=useState<Submission[]>([]);
  const load=useCallback(async()=>{
    if(!supabase)return;
    const [methodResult,historyResult]=await Promise.all([
      supabase.functions.invoke("premium-manual-payments",{body:{action:"methods"}}),
      supabase.functions.invoke("premium-manual-payments",{body:{action:"my_submissions"}})
    ]);
    if(methodResult.error||!methodResult.data?.success){onNotice(methodResult.data?.error||methodResult.error?.message||"Payment methods load করা যায়নি।");return;}
    setMethods(methodResult.data.methods||[]);
    setHistory(historyResult.data?.success?(historyResult.data.submissions||[]):[]);
    if(methodResult.data.methods?.length)setMethodId((old:string)=>old||methodResult.data.methods[0].id);
  },[onNotice]);
  useEffect(()=>{void load()},[load]);
  async function submit(e:React.FormEvent){
    e.preventDefault();if(!supabase||busy)return;
    if(!methodId||!sender.trim()||txn.trim().length<5){onNotice("Payment method, sender number এবং Transaction ID দিন।");return;}
    setBusy(true);
    const {data,error}=await supabase.functions.invoke("premium-manual-payments",{body:{action:"submit",planCode:plan,methodId,senderAccount:sender.trim(),transactionReference:txn.trim(),receiptUrl:receipt.trim()}});
    setBusy(false);
    if(error||!data?.success){onNotice(data?.error||error?.message||"Payment submission failed.");return;}
    onNotice(data.message||"Payment submission sent.");
    setSender("");setTxn("");setReceipt("");
    await load();
  }
  const price=plan==="premium_yearly"?999:99;
  return <section style={{...panel,display:"grid",gap:11}}>
    <div><h3 style={{margin:"0 0 5px"}}>Manual Payment · পেমেন্ট জমা দিন</h3><p style={{margin:0,fontSize:13,color:"var(--muted,#667085)",lineHeight:1.55}}>নিচের নম্বরে Send Money/Bank Transfer করুন। তারপর Transaction ID জমা দিন। অ্যাডমিন টাকা যাচাই করে অনুমোদন দিলে Premium চালু হবে।</p></div>
    {!methods.length?<div style={{padding:12,borderRadius:10,background:"var(--page-bg,#f8fafc)",fontSize:13}}>এখনো কোনো পেমেন্ট নম্বর যোগ করা হয়নি। অ্যাডমিন পেমেন্ট সেটিংসে নম্বর যোগ করলে এখানে দেখা যাবে।</div>:<>
      <label style={{display:"grid",gap:5,fontSize:13,fontWeight:700}}>Package<select style={field} value={plan} onChange={e=>setPlan(e.target.value)}><option value="premium_monthly">Monthly · ৳99 · 30 দিন</option><option value="premium_yearly">Yearly · ৳999 · 365 দিন</option></select></label>
      <div style={{display:"grid",gap:9}}>{methods.map(m=><label key={m.id} style={{display:"flex",gap:9,alignItems:"flex-start",padding:11,border:"1px solid var(--border,#e5e7eb)",borderRadius:11,cursor:"pointer"}}><input type="radio" checked={methodId===m.id} onChange={()=>setMethodId(m.id)}/><span style={{minWidth:0,display:"grid",gap:3}}><b>{providerNames[m.provider]||m.provider} · {m.label}</b><span style={{fontSize:14,fontWeight:800,overflowWrap:"anywhere"}}>{m.account_number}</span>{m.account_name&&<small>Account name: {m.account_name}</small>}{m.instructions&&<small style={{whiteSpace:"pre-wrap",color:"var(--muted,#667085)"}}>{m.instructions}</small>}</span></label>)}</div>
      <div style={{fontWeight:850,fontSize:20}}>পরিশোধযোগ্য: ৳{price.toLocaleString("en-BD")}</div>
      <form onSubmit={submit} style={{display:"grid",gap:9}}>
        <label style={{display:"grid",gap:5,fontSize:13,fontWeight:700}}>যে নম্বর/অ্যাকাউন্ট থেকে পাঠিয়েছেন<input style={field} value={sender} onChange={e=>setSender(e.target.value)} placeholder="01XXXXXXXXX" required/></label>
        <label style={{display:"grid",gap:5,fontSize:13,fontWeight:700}}>Transaction ID<input style={field} value={txn} onChange={e=>setTxn(e.target.value)} placeholder="পেমেন্টের TxnID" minLength={5} required/></label>
        <label style={{display:"grid",gap:5,fontSize:13,fontWeight:700}}>Receipt link (ঐচ্ছিক)<input style={field} type="url" value={receipt} onChange={e=>setReceipt(e.target.value)} placeholder="https://..."/></label>
        <button style={{...button,background:"#312e81",color:"#fff",borderColor:"#312e81"}} disabled={busy}>{busy?"জমা হচ্ছে…":"পেমেন্ট যাচাইয়ের জন্য জমা দিন"}</button>
      </form>
    </>}
    <small style={{color:"var(--muted,#667085)",lineHeight:1.5}}>সতর্কতা: টাকা পাঠানোর আগে নম্বর ও পরিমাণ যাচাই করুন। PIN, OTP বা পাসওয়ার্ড কখনো দেবেন না। জমা দিলেই Premium চালু হবে না।</small>
    <div style={{display:"grid",gap:8,marginTop:4}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><b>আমার পেমেন্টের অবস্থা</b><button type="button" style={button} onClick={()=>void load()}>Refresh</button></div>
      {!history.length?<small style={{color:"var(--muted,#667085)"}}>এখনো কোনো পেমেন্ট আবেদন নেই।</small>:history.map(item=><article key={item.id} style={{border:"1px solid var(--border,#e5e7eb)",borderRadius:10,padding:10,display:"grid",gap:4,fontSize:13}}>
        <b>{item.plan_code==="premium_yearly"?"Yearly":"Monthly"} · ৳{item.amount_bdt}</b>
        <span>TxnID: {item.transaction_reference}</span>
        <span>জমা: {new Date(item.created_at).toLocaleString()} · <b>{item.status==="approved"?"অনুমোদিত":item.status==="rejected"?"বাতিল":"যাচাইাধীন"}</b></span>
        {item.admin_note&&<small>Admin note: {item.admin_note}</small>}
      </article>)}
    </div>
  </section>;
}

export function PremiumManualPaymentAdmin({ onNotice }: { onNotice: (message: string) => void }) {
  const [methods,setMethods]=useState<Method[]>([]);
  const [submissions,setSubmissions]=useState<Submission[]>([]);
  const [provider,setProvider]=useState("bkash");
  const [label,setLabel]=useState("Personal bKash");
  const [number,setNumber]=useState("");
  const [holder,setHolder]=useState("");
  const [instructions,setInstructions]=useState("");
  const [busy,setBusy]=useState(false);
  const load=useCallback(async()=>{
    if(!supabase)return;
    const [m,s]=await Promise.all([
      supabase.functions.invoke("premium-manual-payments",{body:{action:"admin_methods"}}),
      supabase.functions.invoke("premium-manual-payments",{body:{action:"admin_submissions"}})
    ]);
    if(m.error||!m.data?.success||s.error||!s.data?.success){onNotice(m.data?.error||s.data?.error||m.error?.message||s.error?.message||"Payment admin data load failed.");return;}
    setMethods(m.data.methods||[]);setSubmissions(s.data.submissions||[]);
  },[onNotice]);
  useEffect(()=>{void load()},[load]);
  async function save(e:React.FormEvent){
    e.preventDefault();if(!supabase||busy)return;setBusy(true);
    const {data,error}=await supabase.functions.invoke("premium-manual-payments",{body:{action:"admin_save_method",provider,label,accountNumber:number,accountName:holder,instructions}});
    setBusy(false);if(error||!data?.success){onNotice(data?.error||error?.message||"Could not save method.");return;}
    setNumber("");setHolder("");setInstructions("");onNotice("Manual payment method added.");await load();
  }
  async function toggle(id:string){if(!supabase||busy)return;setBusy(true);const {data,error}=await supabase.functions.invoke("premium-manual-payments",{body:{action:"admin_toggle_method",id}});setBusy(false);if(error||!data?.success)onNotice(data?.error||error?.message||"Could not update method.");else await load();}
  async function review(id:string,decision:"approve"|"reject"){
    if(!supabase||busy)return;
    if(!window.confirm(decision==="approve"?"টাকা সত্যিই গ্রহণ হয়েছে এবং Transaction ID যাচাই করেছেন? অনুমোদন দিলে Premium চালু হবে।":"এই পেমেন্ট আবেদন বাতিল করবেন?"))return;
    setBusy(true);const {data,error}=await supabase.functions.invoke("premium-manual-payments",{body:{action:"admin_review",id,decision}});
    setBusy(false);if(error||!data?.success){onNotice(data?.error||error?.message||"Review failed.");return;}onNotice(data.message||"Payment reviewed.");await load();
  }
  return <section style={{display:"grid",gap:12}}>
    <div style={panel}><h3 style={{margin:"0 0 5px"}}>Manual Payment Settings</h3><p style={{fontSize:12,color:"var(--muted,#667085)"}}>আপনার নিজের receiving account details যোগ করুন। গ্রাহক এই নম্বরেই টাকা পাঠাবে।</p>
      <form onSubmit={save} style={{display:"grid",gap:8}}>
        <select style={field} value={provider} onChange={e=>setProvider(e.target.value)}>{Object.entries(providerNames).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
        <input style={field} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Display name" required/>
        <input style={field} value={number} onChange={e=>setNumber(e.target.value)} placeholder="Receiving number / account" required/>
        <input style={field} value={holder} onChange={e=>setHolder(e.target.value)} placeholder="Account holder name"/>
        <textarea style={field} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Payment instructions" rows={2}/>
        <button style={{...button,background:"#312e81",color:"#fff"}} disabled={busy}>Add Payment Method</button>
      </form>
      <div style={{display:"grid",gap:7,marginTop:12}}>{methods.map(m=><div key={m.id} style={{display:"flex",gap:8,alignItems:"center",justifyContent:"space-between",borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:8}}><span style={{fontSize:13,minWidth:0}}><b>{providerNames[m.provider]||m.provider} · {m.label}</b><br/>{m.account_number} · {m.is_active?"Active":"Inactive"}</span><button style={button} disabled={busy} onClick={()=>void toggle(m.id)}>{m.is_active?"Deactivate":"Activate"}</button></div>)}</div>
    </div>
    <div style={panel}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><h3 style={{margin:0}}>Payment Submissions</h3><button style={button} onClick={()=>void load()}>Refresh</button></div>
      {!submissions.length?<p style={{fontSize:13,color:"var(--muted,#667085)"}}>কোনো পেমেন্ট জমা হয়নি।</p>:<div style={{display:"grid",gap:9,marginTop:10}}>{submissions.map(s=><article key={s.id} style={{border:"1px solid var(--border,#e5e7eb)",borderRadius:11,padding:11,display:"grid",gap:5}}>
        <b>{s.profile?.display_name||s.profile?.username||s.user_id} · ৳{s.amount_bdt}</b>
        <small>{s.plan_code==="premium_yearly"?"Yearly":"Monthly"} · {s.premium_manual_payment_methods?.provider} · {s.premium_manual_payment_methods?.account_number}</small>
        <small>Sender: {s.sender_account} · TxnID: <b>{s.transaction_reference}</b></small>
        <small>Submitted: {new Date(s.created_at).toLocaleString()} · Status: <b>{s.status.toUpperCase()}</b></small>
        {s.receipt_url&&<a href={s.receipt_url} target="_blank" rel="noreferrer">Open receipt</a>}
        {s.status==="pending"&&<div style={{display:"flex",gap:7,flexWrap:"wrap"}}><button style={{...button,background:"#166534",color:"#fff"}} disabled={busy} onClick={()=>void review(s.id,"approve")}>Verify & Approve</button><button style={{...button,color:"#b42318"}} disabled={busy} onClick={()=>void review(s.id,"reject")}>Reject</button></div>}
      </article>)}</div>}
    </div>
  </section>;
}
