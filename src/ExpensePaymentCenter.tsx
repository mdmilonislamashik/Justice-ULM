import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase";

type Expense = { id:string; vendor:string; category:string; title:string; amount:number; currency:"BDT"|"USD"; due_date:string|null; billing_url:string|null; recurring:string; status:string; notes:string|null; created_at:string };
type Method = { id:string; provider:string; label:string; account_holder:string|null; account_hint:string|null; instructions:string|null; is_active:boolean };
type Payment = { id:string; expense_id:string; payment_method_id:string|null; amount:number; currency:string; transaction_reference:string|null; payment_date:string; receipt_url:string|null; notes:string|null };
const providers:[string,string][]=[["bkash","bKash"],["nagad","Nagad"],["rocket","Rocket"],["bank_transfer","Bank Transfer"],["visa_mastercard","Visa / Mastercard"],["paypal","PayPal"],["other","Other"]];
const categories:[string,string][]=[["hosting","Server / Hosting"],["database","Database"],["storage","Storage"],["domain","Domain"],["api","API / AI Services"],["security","Security"],["marketing","Marketing"],["software","Software"],["other","Other"]];
const money=(amount:number,currency:string)=>new Intl.NumberFormat("en-BD",{style:"currency",currency:currency==="USD"?"USD":"BDT",maximumFractionDigits:2}).format(Number(amount||0));
const panel:React.CSSProperties={background:"var(--surface,#fff)",border:"1px solid var(--border,#e5e7eb)",borderRadius:16,padding:16,boxShadow:"0 5px 18px rgba(15,23,42,.05)",minWidth:0};
const field:React.CSSProperties={width:"100%",boxSizing:"border-box",padding:"10px 11px",border:"1px solid var(--border,#d0d5dd)",borderRadius:9,background:"var(--surface,#fff)",color:"inherit",font:"inherit",fontSize:13};
const button:React.CSSProperties={border:"1px solid var(--border,#d0d5dd)",borderRadius:9,padding:"9px 12px",background:"var(--surface,#fff)",color:"inherit",fontWeight:700,cursor:"pointer",fontSize:13};
const primary:React.CSSProperties={...button,background:"#1d4ed8",borderColor:"#1d4ed8",color:"#fff"};
const label:React.CSSProperties={display:"grid",gap:5,fontSize:12,fontWeight:700,color:"var(--muted,#667085)"};

export default function ExpensePaymentCenter({userId,onNotice}:{userId:string;onNotice:(message:string)=>void}) {
  const [expenses,setExpenses]=useState<Expense[]>([]);
  const [methods,setMethods]=useState<Method[]>([]);
  const [payments,setPayments]=useState<Payment[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [showExpense,setShowExpense]=useState(false);
  const [showMethod,setShowMethod]=useState(false);
  const [paying,setPaying]=useState<Expense|null>(null);
  const [vendor,setVendor]=useState("Vercel");
  const [category,setCategory]=useState("hosting");
  const [title,setTitle]=useState("Monthly hosting bill");
  const [amount,setAmount]=useState("");
  const [currency,setCurrency]=useState<"BDT"|"USD">("USD");
  const [dueDate,setDueDate]=useState("");
  const [billingUrl,setBillingUrl]=useState("https://vercel.com/dashboard");
  const [recurring,setRecurring]=useState("monthly");
  const [notes,setNotes]=useState("");
  const [provider,setProvider]=useState("bkash");
  const [methodLabel,setMethodLabel]=useState("My bKash");
  const [accountHolder,setAccountHolder]=useState("");
  const [accountHint,setAccountHint]=useState("");
  const [instructions,setInstructions]=useState("");
  const [selectedMethod,setSelectedMethod]=useState("");
  const [payAmount,setPayAmount]=useState("");
  const [reference,setReference]=useState("");
  const [receiptUrl,setReceiptUrl]=useState("");
  const [filter,setFilter]=useState("all");
  const [gatewayPaying,setGatewayPaying]=useState<Expense|null>(null);
  const [gatewayProvider,setGatewayProvider]=useState<"sslcommerz"|"bkash">("sslcommerz");
  const [billingPhone,setBillingPhone]=useState("");
  const [gatewayBusy,setGatewayBusy]=useState(false);

  const load=useCallback(async()=>{
    if(!supabase){setLoading(false);return;}
    setLoading(true);
    const [e,m,p]=await Promise.all([
      supabase.from("platform_expenses").select("*").order("created_at",{ascending:false}),
      supabase.from("platform_payment_methods").select("*").order("created_at",{ascending:false}),
      supabase.from("platform_expense_payments").select("*").order("payment_date",{ascending:false})
    ]);
    const err=e.error||m.error||p.error;
    if(err) onNotice("Expense Center লোড করা যায়নি: "+err.message);
    setExpenses((e.data||[]) as Expense[]);setMethods((m.data||[]) as Method[]);setPayments((p.data||[]) as Payment[]);
    setLoading(false);
  },[onNotice]);
  useEffect(()=>{void load()},[load]);

  const paidByExpense=useMemo(()=>payments.reduce<Record<string,number>>((acc,p)=>{acc[p.expense_id]=(acc[p.expense_id]||0)+Number(p.amount||0);return acc;},{}),[payments]);
  const dueBDT=expenses.filter(e=>e.currency==="BDT"&&e.status!=="cancelled").reduce((s,e)=>s+Math.max(0,Number(e.amount)-Number(paidByExpense[e.id]||0)),0);
  const dueUSD=expenses.filter(e=>e.currency==="USD"&&e.status!=="cancelled").reduce((s,e)=>s+Math.max(0,Number(e.amount)-Number(paidByExpense[e.id]||0)),0);
  const shown=expenses.filter(e=>filter==="all"||(filter==="due"&&e.status!=="paid"&&e.status!=="cancelled")||(filter==="paid"&&e.status==="paid"));
  const activeMethods=methods.filter(m=>m.is_active);
  const monthlyBDT=expenses.filter(e=>e.currency==="BDT"&&e.status!=="cancelled").reduce((s,e)=>s+(e.recurring==="monthly"?Number(e.amount):e.recurring==="yearly"?Number(e.amount)/12:0),0);
  const monthlyUSD=expenses.filter(e=>e.currency==="USD"&&e.status!=="cancelled").reduce((s,e)=>s+(e.recurring==="monthly"?Number(e.amount):e.recurring==="yearly"?Number(e.amount)/12:0),0);
  const paidBDT=expenses.filter(e=>e.currency==="BDT").reduce((s,e)=>s+Number(paidByExpense[e.id]||0),0);
  const paidUSD=expenses.filter(e=>e.currency==="USD").reduce((s,e)=>s+Number(paidByExpense[e.id]||0),0);
  async function startGatewayCheckout(){
    if(!supabase||!gatewayPaying||gatewayBusy)return;
    if(!/^01[3-9]\\d{8}$/.test(billingPhone.trim())){onNotice("সঠিক বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।");return;}
    setGatewayBusy(true);
    const {data,error}=await supabase.functions.invoke("platform-billing",{body:{action:"create_checkout",expenseId:gatewayPaying.id,provider:gatewayProvider,phone:billingPhone.trim()}});
    setGatewayBusy(false);
    if(error||!data?.success||!data?.checkoutUrl){onNotice("পেমেন্ট শুরু করা যায়নি: "+(data?.error||error?.message||"Gateway error"));return;}
    window.location.assign(data.checkoutUrl);
  }

  async function addExpense(ev:React.FormEvent){
    ev.preventDefault();if(!supabase||busy)return;
    const n=Number(amount);if(!Number.isFinite(n)||n<=0){onNotice("সঠিক বিলের পরিমাণ দিন।");return;}
    if(billingUrl.trim()){try{const u=new URL(billingUrl);if(!["http:","https:"].includes(u.protocol))throw new Error();}catch{onNotice("Billing URL সঠিক নয়।");return;}}
    setBusy(true);
    const {error}=await supabase.from("platform_expenses").insert({vendor:vendor.trim(),category,title:title.trim(),amount:n,currency,due_date:dueDate||null,billing_url:billingUrl.trim()||null,recurring,notes:notes.trim()||null,created_by:userId,status:"due"});
    setBusy(false);if(error){onNotice("বিল সংরক্ষণ হয়নি: "+error.message);return;}
    setShowExpense(false);setAmount("");setDueDate("");setNotes("");onNotice("খরচের বিল Expense Center-এ যোগ হয়েছে।");await load();
  }
  async function addMethod(ev:React.FormEvent){
    ev.preventDefault();if(!supabase||busy)return;
    if(!methodLabel.trim()){onNotice("Payment Method-এর নাম দিন।");return;}
    setBusy(true);
    const {error}=await supabase.from("platform_payment_methods").insert({provider,label:methodLabel.trim(),account_holder:accountHolder.trim()||null,account_hint:accountHint.trim()||null,instructions:instructions.trim()||null,created_by:userId});
    setBusy(false);if(error){onNotice("Payment Method যোগ হয়নি: "+error.message);return;}
    setShowMethod(false);setMethodLabel("");setAccountHolder("");setAccountHint("");setInstructions("");onNotice("Payment Method যোগ হয়েছে।");await load();
  }
  function beginPayment(expense:Expense){
    setPaying(expense);setPayAmount(String(Math.max(0,Number(expense.amount)-Number(paidByExpense[expense.id]||0)).toFixed(2)));
    setSelectedMethod(activeMethods[0]?.id||"");setReference("");setReceiptUrl("");
  }
  async function recordPayment(ev:React.FormEvent){
    ev.preventDefault();if(!supabase||!paying||busy)return;
    const n=Number(payAmount);const outstanding=Math.max(0,Number(paying.amount)-Number(paidByExpense[paying.id]||0));
    if(!Number.isFinite(n)||n<=0||n>outstanding+0.001){onNotice("পেমেন্টের পরিমাণ বকেয়া বিলের বেশি হতে পারবে না।");return;}
    if(!selectedMethod){onNotice("একটি Payment Method নির্বাচন করুন।");return;}
    if(receiptUrl.trim()){try{const u=new URL(receiptUrl);if(!["http:","https:"].includes(u.protocol))throw new Error();}catch{onNotice("Receipt URL সঠিক নয়।");return;}}
    setBusy(true);
    const {error}=await supabase.from("platform_expense_payments").insert({expense_id:paying.id,payment_method_id:selectedMethod,amount:n,currency:paying.currency,transaction_reference:reference.trim()||null,receipt_url:receiptUrl.trim()||null,recorded_by:userId,notes:"Admin-entered payment record. Actual settlement is not verified by this app."});
    if(error){setBusy(false);onNotice("পেমেন্ট রেকর্ড সংরক্ষণ হয়নি: "+error.message);return;}
    const newPaid=Number(paidByExpense[paying.id]||0)+n;
    if(newPaid>=Number(paying.amount)-0.001){
      const upd=await supabase.from("platform_expenses").update({status:"paid",updated_at:new Date().toISOString()}).eq("id",paying.id);
      if(upd.error){setBusy(false);onNotice("পেমেন্ট রেকর্ড হয়েছে, কিন্তু বিলের স্ট্যাটাস আপডেট হয়নি: "+upd.error.message);await load();return;}
    }
    setBusy(false);setPaying(null);onNotice("পেমেন্ট রেকর্ড সংরক্ষিত হয়েছে। ব্যাংক/ওয়ালেট থেকে টাকা কাটা হয়েছে কি না আলাদাভাবে নিশ্চিত করুন।");await load();
  }
  async function toggleMethod(method:Method){
    if(!supabase||busy)return;setBusy(true);
    const {error}=await supabase.from("platform_payment_methods").update({is_active:!method.is_active,updated_at:new Date().toISOString()}).eq("id",method.id);
    setBusy(false);if(error)onNotice("Payment Method পরিবর্তন হয়নি: "+error.message);else await load();
  }
  async function cancelExpense(expense:Expense){
    if(!supabase||busy||!window.confirm("এই বিলটি Cancel করবেন?"))return;setBusy(true);
    const {error}=await supabase.from("platform_expenses").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",expense.id);
    setBusy(false);if(error)onNotice("বিল Cancel হয়নি: "+error.message);else await load();
  }

  return <section style={{display:"grid",gap:14,color:"var(--text,#172033)"}}>
    <header style={{...panel,background:"linear-gradient(125deg,#0f172a,#1e3a8a 60%,#312e81)",color:"#fff",border:0}}>
      <div style={{fontSize:11,fontWeight:800,letterSpacing:1.1,opacity:.85}}>JUSTICE ULM · FINANCE OPERATIONS</div>
      <h2 style={{fontSize:24,margin:"8px 0 5px",color:"#fff"}}>Expense & Payment Center</h2>
      <p style={{fontSize:13,lineHeight:1.6,margin:0,color:"#dbeafe"}}>সার্ভার, ডেটাবেস, স্টোরেজ, ডোমেইন, API ও অন্যান্য পরিচালন খরচ এক জায়গায় পরিচালনা করুন।</p>
    </header>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:10}}>
      <div style={panel}><small style={{color:"var(--muted,#667085)"}}>বকেয়া বিল · BDT</small><div style={{fontSize:22,fontWeight:850,marginTop:5}}>{money(dueBDT,"BDT")}</div></div>
      <div style={panel}><small style={{color:"var(--muted,#667085)"}}>বকেয়া বিল · USD</small><div style={{fontSize:22,fontWeight:850,marginTop:5}}>{money(dueUSD,"USD")}</div></div>
      <div style={panel}><small style={{color:"var(--muted,#667085)"}}>মাসিক আনুমানিক খরচ · BDT</small><div style={{fontSize:22,fontWeight:850,marginTop:5}}>{money(monthlyBDT,"BDT")}</div></div>
      <div style={panel}><small style={{color:"var(--muted,#667085)"}}>মাসিক আনুমানিক খরচ · USD</small><div style={{fontSize:22,fontWeight:850,marginTop:5}}>{money(monthlyUSD,"USD")}</div></div>
      <div style={panel}><small style={{color:"var(--muted,#667085)"}}>মোট পরিশোধিত · BDT</small><div style={{fontSize:22,fontWeight:850,marginTop:5}}>{money(paidBDT,"BDT")}</div></div>
      <div style={panel}><small style={{color:"var(--muted,#667085)"}}>মোট পরিশোধিত · USD</small><div style={{fontSize:22,fontWeight:850,marginTop:5}}>{money(paidUSD,"USD")}</div></div>
      <div style={panel}><small style={{color:"var(--muted,#667085)"}}>মোট বিল</small><div style={{fontSize:22,fontWeight:850,marginTop:5}}>{expenses.length}</div></div>
      <div style={panel}><small style={{color:"var(--muted,#667085)"}}>Manual Payment Methods</small><div style={{fontSize:22,fontWeight:850,marginTop:5}}>{activeMethods.length} active</div></div>
    </div>
    <div style={{...panel,display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",justifyContent:"space-between"}}>
      <div><b>Payment Methods · Bangladesh</b><p style={{fontSize:12,color:"var(--muted,#667085)",margin:"4px 0 0"}}>bKash, Nagad, Rocket, Bank, Visa/Mastercard, PayPal ও Custom method যোগ করুন। শুধু masked account info রাখুন। PIN, OTP, CVV বা password কখনো সংরক্ষণ করবেন না।</p></div>
      <button style={primary} onClick={()=>setShowMethod(v=>!v)}>＋ Add Payment Method</button>
    </div>
    {showMethod&&<form onSubmit={addMethod} style={{...panel,display:"grid",gap:10}}>
      <b>নতুন Payment Method</b>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:9}}>
        <label style={label}>Provider<select style={field} value={provider} onChange={e=>setProvider(e.target.value)}>{providers.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        <label style={label}>Display Name<input style={field} required value={methodLabel} onChange={e=>setMethodLabel(e.target.value)} placeholder="My bKash / Company card"/></label>
        <label style={label}>Account Holder<input style={field} value={accountHolder} onChange={e=>setAccountHolder(e.target.value)} placeholder="নাম"/></label>
        <label style={label}>Masked Account / Number<input style={field} value={accountHint} onChange={e=>setAccountHint(e.target.value)} placeholder="01******123 / **** 1234"/></label>
      </div>
      <label style={label}>নির্দেশনা / Notes<textarea style={field} rows={2} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="যেমন: Personal wallet / bank branch / payment notes"/></label>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button style={primary} disabled={busy}>Save Method</button><button type="button" style={button} onClick={()=>setShowMethod(false)}>Cancel</button></div>
    </form>}
    {activeMethods.length>0&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:9}}>{activeMethods.map(m=><article key={m.id} style={panel}><b>{providers.find(p=>p[0]===m.provider)?.[1]||m.provider}</b><div style={{fontSize:13,marginTop:5}}>{m.label}</div><small style={{color:"var(--muted,#667085)"}}>{m.account_holder||"—"} · {m.account_hint||"Account details not added"}</small>{m.instructions&&<p style={{fontSize:12,whiteSpace:"pre-wrap"}}>{m.instructions}</p>}<button style={button} disabled={busy} onClick={()=>void toggleMethod(m)}>{m.is_active?"Deactivate":"Activate"}</button></article>)}</div>}
    <div style={{...panel,display:"flex",justifyContent:"space-between",gap:9,alignItems:"center",flexWrap:"wrap"}}>
      <div><b>Platform Expenses</b><p style={{fontSize:12,color:"var(--muted,#667085)",margin:"4px 0 0"}}>Vendor invoice/billing page খুলুন, তারপর বাস্তবে পেমেন্ট করে এখানে Transaction Reference দিয়ে রেকর্ড করুন।</p></div>
      <button style={primary} onClick={()=>setShowExpense(v=>!v)}>＋ Add Expense / Bill</button>
    </div>
    {showExpense&&<form onSubmit={addExpense} style={{...panel,display:"grid",gap:10}}>
      <b>নতুন খরচ / বিল</b>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:9}}>
        <label style={label}>Vendor<input style={field} required value={vendor} onChange={e=>setVendor(e.target.value)} placeholder="Vercel / Supabase / Google"/></label>
        <label style={label}>Category<select style={field} value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        <label style={label}>Bill Title<input style={field} required value={title} onChange={e=>setTitle(e.target.value)} placeholder="Monthly server bill"/></label>
        <label style={label}>Amount<input style={field} required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <label style={label}>Currency<select style={field} value={currency} onChange={e=>setCurrency(e.target.value as "BDT"|"USD")}><option value="BDT">BDT · টাকা</option><option value="USD">USD · Dollar</option></select></label>
        <label style={label}>Due Date<input style={field} type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>
        <label style={label}>Recurring<select style={field} value={recurring} onChange={e=>setRecurring(e.target.value)}><option value="one_time">One-time</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
        <label style={label}>Vendor Billing URL<input style={field} type="url" value={billingUrl} onChange={e=>setBillingUrl(e.target.value)} placeholder="https://..."/></label>
      </div>
      <label style={label}>Notes<textarea style={field} rows={2} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button style={primary} disabled={busy}>Save Expense</button><button type="button" style={button} onClick={()=>setShowExpense(false)}>Cancel</button></div>
    </form>}
    <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{[["all","সব বিল"],["due","বকেয়া"],["paid","পরিশোধিত"]].map(([v,l])=><button key={v} style={{...button,background:filter===v?"#1d4ed8":"var(--surface,#fff)",color:filter===v?"#fff":"inherit"}} onClick={()=>setFilter(v)}>{l}</button>)}</div>
    {loading?<div style={panel}>খরচ ও পেমেন্ট লোড হচ্ছে…</div>:shown.length===0?<div style={panel}>এখনো কোনো খরচের বিল যোগ করা হয়নি। Add Expense / Bill থেকে শুরু করুন।</div>:<div style={{display:"grid",gap:10}}>{shown.map(e=>{
      const paid=Number(paidByExpense[e.id]||0);const outstanding=Math.max(0,Number(e.amount)-paid);const method=payments.filter(p=>p.expense_id===e.id);
      return <article key={e.id} style={panel}>
        <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><div><small style={{color:"var(--muted,#667085)"}}>{e.vendor} · {categories.find(c=>c[0]===e.category)?.[1]||e.category}</small><h3 style={{fontSize:17,margin:"4px 0"}}>{e.title}</h3><small style={{color:"var(--muted,#667085)"}}>Due: {e.due_date||"Not set"} · {e.recurring}</small></div><div style={{textAlign:"right"}}><b style={{fontSize:19}}>{money(Number(e.amount),e.currency)}</b><div style={{fontSize:12,color:outstanding>0?"#b45309":"#15803d",fontWeight:800}}>{outstanding>0?"বকেয়া "+money(outstanding,e.currency):"পরিশোধিত"}</div></div></div>
        {e.notes&&<p style={{fontSize:12,whiteSpace:"pre-wrap"}}>{e.notes}</p>}
        <div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:10}}>
          {e.billing_url&&<button style={button} onClick={()=>window.open(e.billing_url!,"_blank","noopener,noreferrer")}>Open Vendor Billing ↗</button>}
          {outstanding>0&&e.status!=="cancelled"&&e.currency==="BDT"&&<button style={primary} disabled={busy||gatewayBusy} onClick={()=>{setGatewayPaying(e);setBillingPhone("");setGatewayProvider("sslcommerz");}}>Pay Outstanding Bill</button>}
          {outstanding>0&&e.status!=="cancelled"&&<button style={button} disabled={busy} onClick={()=>beginPayment(e)}>Record Manual Payment</button>}
          {e.status!=="cancelled"&&outstanding>0&&<button style={button} disabled={busy} onClick={()=>void cancelExpense(e)}>Cancel Bill</button>}
        </div>
        {method.length>0&&<details style={{marginTop:10}}><summary style={{cursor:"pointer",fontSize:12,fontWeight:700}}>Payment history ({method.length})</summary>{method.map(p=><div key={p.id} style={{padding:"8px 0",borderTop:"1px solid var(--border,#e5e7eb)",fontSize:12}}>{money(Number(p.amount),p.currency)} · {new Date(p.payment_date).toLocaleString()} · Ref: {p.transaction_reference||"Not provided"}</div>)}</details>}
      </article>
    })}</div>}
    {gatewayPaying&&<div style={{position:"fixed",inset:0,zIndex:100000,background:"rgba(15,23,42,.72)",display:"grid",placeItems:"center",padding:16}}><section style={{...panel,width:"min(520px,100%)",display:"grid",gap:12,maxHeight:"90vh",overflow:"auto"}}><h3 style={{margin:0}}>নিরাপদ অনলাইন পেমেন্ট</h3><p style={{fontSize:13,margin:0}}>{gatewayPaying.vendor} · {gatewayPaying.title}<br/>সম্পূর্ণ বকেয়া: <b>{money(Math.max(0,Number(gatewayPaying.amount)-Number(paidByExpense[gatewayPaying.id]||0)),gatewayPaying.currency)}</b></p><label style={label}>পেমেন্ট মাধ্যম<select style={field} value={gatewayProvider} onChange={e=>setGatewayProvider(e.target.value as "sslcommerz"|"bkash")}><option value="sslcommerz">SSLCommerz · bKash / Nagad / Visa / Mastercard / Bank</option><option value="bkash">bKash Direct Checkout</option></select></label><label style={label}>বাংলাদেশি মোবাইল নম্বর<input style={field} type="tel" inputMode="numeric" placeholder="01XXXXXXXXX" value={billingPhone} onChange={e=>setBillingPhone(e.target.value)} maxLength={11}/></label><div style={{padding:10,borderRadius:9,background:"#eff6ff",color:"#1e40af",fontSize:12,lineHeight:1.5}}>আপনাকে গেটওয়ের নিরাপদ পেমেন্ট পেজে পাঠানো হবে। পেমেন্ট যাচাই না হওয়া পর্যন্ত বিল Paid দেখাবে না। Nagad পেমেন্ট SSLCommerz-এর মাধ্যমে সম্পন্ন হবে।</div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button style={primary} disabled={gatewayBusy} onClick={()=>void startGatewayCheckout()}>{gatewayBusy?"পেমেন্ট প্রস্তুত হচ্ছে…":"Continue to Secure Payment"}</button><button type="button" style={button} onClick={()=>setGatewayPaying(null)}>Cancel</button></div></section></div>}
    {paying&&<div style={{position:"fixed",inset:0,zIndex:99999,background:"rgba(15,23,42,.65)",display:"grid",placeItems:"center",padding:16}}><form onSubmit={recordPayment} style={{...panel,width:"min(520px,100%)",display:"grid",gap:11,maxHeight:"90vh",overflow:"auto"}}>
      <h3 style={{margin:0}}>পেমেন্ট রেকর্ড করুন</h3><p style={{fontSize:13,margin:0}}>{paying.vendor} · {paying.title}<br/>বকেয়া: <b>{money(Math.max(0,Number(paying.amount)-Number(paidByExpense[paying.id]||0)),paying.currency)}</b></p>
      <label style={label}>Payment Method<select style={field} required value={selectedMethod} onChange={e=>setSelectedMethod(e.target.value)}><option value="">নির্বাচন করুন</option>{activeMethods.map(m=><option key={m.id} value={m.id}>{providers.find(p=>p[0]===m.provider)?.[1]||m.provider} · {m.label}</option>)}</select></label>
      <label style={label}>Amount ({paying.currency})<input style={field} required type="number" min="0.01" max={Math.max(0,Number(paying.amount)-Number(paidByExpense[paying.id]||0))} step="0.01" value={payAmount} onChange={e=>setPayAmount(e.target.value)}/></label>
      <label style={label}>Transaction ID / Reference<input style={field} value={reference} onChange={e=>setReference(e.target.value)} placeholder="bKash TxnID / bank reference / receipt ID"/></label>
      <label style={label}>Receipt URL (optional)<input style={field} type="url" value={receiptUrl} onChange={e=>setReceiptUrl(e.target.value)} placeholder="https://..."/></label>
      <div style={{padding:10,borderRadius:9,background:"#fff7ed",color:"#9a3412",fontSize:12,lineHeight:1.5}}>এটি শুধু পেমেন্টের রেকর্ড। এই অ্যাপ থেকে সরাসরি টাকা পাঠানো বা Vendor-এর বিল পরিশোধ হয় না। Vendor-এর পেমেন্ট সফল হয়েছে নিশ্চিত হওয়ার পরই রেকর্ড করুন।</div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button style={primary} disabled={busy||!activeMethods.length}>Save Payment Record</button><button type="button" style={button} onClick={()=>setPaying(null)}>Close</button></div>
    </form></div>}
  </section>;
}
