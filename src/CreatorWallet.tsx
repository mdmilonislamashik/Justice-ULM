import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";

type Method = { id:string; method_type:string; account_holder:string; account_number_masked:string; bank_name?:string|null; is_default:boolean };
type Withdrawal = { id:string; amount:number; status:string; payout_reference?:string|null; admin_note?:string|null; requested_at:string };
type WalletData = { balance:number; reserved:number; available:number; application_status:string; entries:any[]; payment_methods:Method[]; withdrawals:Withdrawal[]; minimum_withdrawal:number; currency:string };
const panel:CSSProperties={border:"1px solid rgba(99,102,241,.24)",borderRadius:20,padding:18,marginTop:16,background:"radial-gradient(circle at 100% 0%,rgba(124,58,237,.14),transparent 38%),linear-gradient(145deg,#111827,#172554)",color:"#f8fafc",boxShadow:"0 16px 36px rgba(15,23,42,.2),inset 0 1px 0 rgba(255,255,255,.1)"};
const field:CSSProperties={width:"100%",padding:11,border:"1px solid rgba(148,163,184,.35)",borderRadius:11,background:"rgba(255,255,255,.08)",color:"inherit",font:"inherit",minWidth:0,outline:"none"};
const button:CSSProperties={border:"1px solid rgba(255,255,255,.22)",borderRadius:11,padding:"11px 15px",background:"linear-gradient(135deg,#8b5cf6,#2563eb)",color:"#fff",fontWeight:800,cursor:"pointer",boxShadow:"0 7px 18px rgba(79,70,229,.3),inset 0 1px 0 rgba(255,255,255,.24)"};
const money=(n:number)=>"৳"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const methodName=(m:string)=>({bank:"ব্যাংক",bkash:"বিকাশ",nagad:"নগদ",rocket:"রকেট"} as Record<string,string>)[m]||m;
const statusName=(s:string)=>({pending_review:"পর্যালোচনাধীন",approved:"অনুমোদিত, পেমেন্ট বাকি",paid:"পরিশোধিত",rejected:"বাতিল"} as Record<string,string>)[s]||s;

export default function CreatorWallet({userId,onNotice}:{userId:string;onNotice:(s:string)=>void}) {
  const [data,setData]=useState<WalletData|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [methodType,setMethodType]=useState("bkash");
  const [holder,setHolder]=useState("");
  const [account,setAccount]=useState("");
  const [bank,setBank]=useState("");
  const [branch,setBranch]=useState("");
  const [routing,setRouting]=useState("");
  const [selectedMethod,setSelectedMethod]=useState("");
  const [amount,setAmount]=useState("500");

  const load=useCallback(async()=>{
    if(!supabase){setLoading(false);return}
    setLoading(true);
    const {data:result,error}=await supabase.functions.invoke("creator-wallet",{body:{action:"wallet_summary"}});
    if(error||!result?.success){onNotice(result?.error||error?.message||"ওয়ালেট লোড করা যায়নি।");setLoading(false);return}
    setData(result as WalletData);
    const defaultMethod=(result.payment_methods||[]).find((m:Method)=>m.is_default)||(result.payment_methods||[])[0];
    setSelectedMethod(defaultMethod?.id||"");
    setLoading(false);
  },[userId]);
  useEffect(()=>{void load()},[load]);

  async function submit(action:string,payload:Record<string,unknown>){
    if(!supabase||busy)return;
    setBusy(true);
    const {data:result,error}=await supabase.functions.invoke("creator-wallet",{body:{action,...payload}});
    setBusy(false);
    if(error||!result?.success){onNotice(result?.error||error?.message||"অনুরোধ সম্পন্ন হয়নি।");return}
    onNotice(action==="save_payment_method"?"পেমেন্ট পদ্ধতি সংরক্ষণ হয়েছে।": "উত্তোলনের আবেদন জমা হয়েছে।");
    if(action==="save_payment_method"){setHolder("");setAccount("");setBank("");setBranch("");setRouting("")}
    await load();
  }

  return <section style={panel}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center",flexWrap:"wrap"}}>
      <div><h3 style={{margin:"0 0 4px"}}>Creator Wallet</h3><p style={{margin:0,fontSize:12,color:"var(--muted,#667085)"}}>আপনার যাচাইকৃত আয় ও উত্তোলনের হিসাব · BDT</p></div>
      <button style={{...button,padding:"7px 10px"}} disabled={loading} onClick={()=>void load()}>Refresh</button>
    </div>
    {loading?<p>ওয়ালেট লোড হচ্ছে…</p>:!data?<p>ওয়ালেট তথ্য পাওয়া যায়নি।</p>:<>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:8,marginTop:12}}>
        {[["মোট নেট ব্যালেন্স",data.balance],["উত্তোলনের জন্য সংরক্ষিত",data.reserved],["উত্তোলনযোগ্য",data.available]].map(([label,value])=><article key={String(label)} style={{padding:12,borderRadius:10,background:"var(--surface-secondary,#f3f5f8)"}}><small style={{display:"block",color:"var(--muted,#667085)"}}>{label}</small><b style={{fontSize:18}}>{money(Number(value))}</b></article>)}
      </div>
      {data.application_status!=="approved"&&<p style={{fontSize:12,color:"#9a6700",marginTop:10}}>মনিটাইজেশন অনুমোদিত না হওয়া পর্যন্ত আয় বণ্টন বা উত্তোলন চালু হবে না।</p>}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:12,marginTop:12}}>
        <div style={{border:"1px solid var(--border,#e5e7eb)",borderRadius:10,padding:12}}>
          <b>পেমেন্ট পদ্ধতি যোগ করুন</b>
          <form onSubmit={e=>{e.preventDefault();void submit("save_payment_method",{method_type:methodType,account_holder:holder,account_number:account,bank_name:bank,branch_name:branch,routing_number:routing})}} style={{display:"grid",gap:8,marginTop:9}}>
            <select style={field} value={methodType} onChange={e=>setMethodType(e.target.value)}><option value="bkash">বিকাশ</option><option value="nagad">নগদ</option><option value="rocket">রকেট</option><option value="bank">ব্যাংক</option></select>
            <input style={field} value={holder} onChange={e=>setHolder(e.target.value)} placeholder="অ্যাকাউন্টধারীর নাম" required/>
            <input style={field} value={account} onChange={e=>setAccount(e.target.value)} placeholder={methodType==="bank"?"ব্যাংক অ্যাকাউন্ট নম্বর":"মোবাইল অ্যাকাউন্ট নম্বর"} required/>
            {methodType==="bank"&&<><input style={field} value={bank} onChange={e=>setBank(e.target.value)} placeholder="ব্যাংকের নাম" required/><input style={field} value={branch} onChange={e=>setBranch(e.target.value)} placeholder="শাখার নাম" required/><input style={field} value={routing} onChange={e=>setRouting(e.target.value)} placeholder="Routing number (ঐচ্ছিক)"/></>}
            <button style={button} disabled={busy}>{busy?"সংরক্ষণ হচ্ছে…":"পেমেন্ট পদ্ধতি সংরক্ষণ"}</button>
          </form>
          <small style={{display:"block",fontSize:11,color:"var(--muted,#667085)",marginTop:8}}>পেমেন্ট তথ্য নিরাপদে সংরক্ষিত হবে। যোগ করার আগে KYC অনুমোদিত থাকতে হবে।</small>
        </div>
        <div style={{border:"1px solid var(--border,#e5e7eb)",borderRadius:10,padding:12}}>
          <b>টাকা উত্তোলনের আবেদন</b>
          <form onSubmit={e=>{e.preventDefault();void submit("request_withdrawal",{amount:Number(amount),payment_method_id:selectedMethod})}} style={{display:"grid",gap:8,marginTop:9}}>
            <label style={{fontSize:12}}>পেমেন্ট পদ্ধতি</label>
            <select style={field} value={selectedMethod} onChange={e=>setSelectedMethod(e.target.value)} required><option value="">পদ্ধতি নির্বাচন করুন</option>{data.payment_methods.map(m=><option key={m.id} value={m.id}>{methodName(m.method_type)} · {m.account_number_masked}</option>)}</select>
            <label style={{fontSize:12}}>পরিমাণ (সর্বনিম্ন ৳৫০০)</label>
            <input style={field} type="number" min="500" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required/>
            <button style={button} disabled={busy||data.application_status!=="approved"||!selectedMethod||Number(amount)>data.available}>উত্তোলনের আবেদন করুন</button>
          </form>
          <small style={{display:"block",fontSize:11,color:"var(--muted,#667085)",marginTop:8}}>আবেদন Admin যাচাই করবেন। অনুমোদন ও প্রকৃত টাকা পাঠানোর পরেই ব্যালেন্স থেকে কর্তন হবে।</small>
        </div>
      </div>
      <div style={{marginTop:14}}><b>সংরক্ষিত পেমেন্ট পদ্ধতি</b>{data.payment_methods.length?data.payment_methods.map(m=><div key={m.id} style={{display:"flex",justifyContent:"space-between",gap:8,padding:"9px 0",borderBottom:"1px solid var(--border,#e5e7eb)",fontSize:13}}><span>{methodName(m.method_type)} · {m.account_holder}</span><span>{m.account_number_masked}{m.is_default?" · Default":""}</span></div>):<p style={{fontSize:12,color:"var(--muted,#667085)"}}>এখনো কোনো পদ্ধতি যোগ করা হয়নি।</p>}</div>
      <div style={{marginTop:14}}><b>উত্তোলনের ইতিহাস</b>{data.withdrawals.length?data.withdrawals.map(w=><div key={w.id} style={{padding:"9px 0",borderBottom:"1px solid var(--border,#e5e7eb)",fontSize:13}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><b>{money(w.amount)}</b><span>{statusName(w.status)}</span></div><small style={{color:"var(--muted,#667085)"}}>{new Date(w.requested_at).toLocaleString("en-US")}{w.payout_reference?" · Ref: "+w.payout_reference:""}</small>{w.admin_note&&<div>{w.admin_note}</div>}</div>):<p style={{fontSize:12,color:"var(--muted,#667085)"}}>এখনো কোনো উত্তোলনের আবেদন নেই।</p>}</div>
      <div style={{marginTop:14}}><b>সাম্প্রতিক ওয়ালেট লেনদেন</b>{data.entries.length?data.entries.slice(0,10).map(e=><div key={e.id} style={{display:"flex",justifyContent:"space-between",gap:8,padding:"8px 0",borderBottom:"1px solid var(--border,#e5e7eb)",fontSize:12}}><span>{e.description||e.entry_type}<small style={{display:"block",color:"var(--muted,#667085)"}}>{new Date(e.created_at).toLocaleString("en-US")}</small></span><b style={{color:Number(e.amount)<0?"#b42318":"#067647"}}>{Number(e.amount)>0?"+":""}{money(Number(e.amount))}</b></div>):<p style={{fontSize:12,color:"var(--muted,#667085)"}}>যাচাইকৃত বিজ্ঞাপন আয় যোগ হলে এখানে দেখা যাবে।</p>}</div>
    </>}
  </section>
}