import { useCallback, useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

type Settings = { bank_name:string; account_name:string; account_number:string; branch_name:string; routing_number:string; payment_instructions:string; gateway_provider:string; automatic_gateway_enabled:boolean }
type Tx = { id:string; category:string; amount:number; payment_method:string; status:string; payer_name:string|null; payment_reference:string|null; description:string|null; created_at:string; verified_at:string|null }
type Dashboard = { bank_settings:Settings|null; total_collected:number; transaction_count:number; pending_count:number; pending_amount:number; recent_transactions:Tx[]; marketplace_commission_due:number; marketplace_commission_collected:number }
const emptySettings:Settings={bank_name:'',account_name:'',account_number:'',branch_name:'',routing_number:'',payment_instructions:'',gateway_provider:'',automatic_gateway_enabled:false}
const categories=[['advertising','বিজ্ঞাপন'],['marketplace_commission','Marketplace কমিশন'],['premium_membership','Premium সদস্যপদ'],['creator_ad_revenue','Creator বিজ্ঞাপন আয়'],['other','অন্যান্য']]
const money=(n:number)=>'৳'+Number(n||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})
const panel:React.CSSProperties={background:'var(--surface,#fff)',border:'1px solid var(--border,#e5e7eb)',borderRadius:16,padding:16,minWidth:0}
const field:React.CSSProperties={width:'100%',boxSizing:'border-box',padding:10,border:'1px solid var(--border,#d0d5dd)',borderRadius:9,background:'var(--surface,#fff)',color:'inherit'}
export default function CentralRevenueSystem({onNotice}:{onNotice:(s:string)=>void}) {
 const [data,setData]=useState<Dashboard|null>(null),[settings,setSettings]=useState<Settings>(emptySettings)
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [category,setCategory]=useState('advertising'),[amount,setAmount]=useState(''),[reference,setReference]=useState(''),[payer,setPayer]=useState(''),[description,setDescription]=useState(''),[proof,setProof]=useState('')
 const load=useCallback(async()=>{
  if(!supabase){setError('Supabase সংযোগ পাওয়া যায়নি।');setLoading(false);return}
  setLoading(true)
  const {data:result,error:rpcError}=await supabase.rpc('admin_revenue_dashboard')
  if(rpcError){setError(rpcError.message);setData(null);setLoading(false);return}
  setData(result as Dashboard);setSettings({...emptySettings,...(result?.bank_settings||{})});setError('');setLoading(false)
 },[])
 useEffect(()=>{void load()},[load])
 async function saveBank(e:React.FormEvent){e.preventDefault();if(!supabase||busy)return;setBusy(true)
  const {error:err}=await supabase.rpc('admin_revenue_save_bank_settings',{p_bank_name:settings.bank_name,p_account_name:settings.account_name,p_account_number:settings.account_number,p_branch_name:settings.branch_name,p_routing_number:settings.routing_number,p_payment_instructions:settings.payment_instructions,p_gateway_provider:settings.gateway_provider})
  setBusy(false);if(err){onNotice('ব্যাংক তথ্য সংরক্ষণ হয়নি: '+err.message);return}onNotice('ব্যাংক অ্যাকাউন্টের তথ্য সংরক্ষণ হয়েছে।');await load()
 }
 async function recordManual(e:React.FormEvent){e.preventDefault();if(!supabase||busy)return
  if(!window.confirm('ব্যাংক স্টেটমেন্টে এই টাকা সত্যিই জমা হয়েছে এবং রেফারেন্স যাচাই করেছেন?'))return
  setBusy(true)
  const {data:id,error:err}=await supabase.rpc('admin_revenue_record_manual',{p_category:category,p_amount:Number(amount),p_payment_reference:reference.trim(),p_payer_name:payer,p_description:description,p_proof_url:proof})
  setBusy(false);if(err){onNotice('আয় রেকর্ড হয়নি: '+err.message);return}
  setAmount('');setReference('');setPayer('');setDescription('');setProof('');onNotice('যাচাইকৃত ব্যাংক পেমেন্ট Revenue Ledger-এ রেকর্ড হয়েছে।');await load()
 }
 const update=(key:keyof Settings,value:string)=>setSettings(s=>({...s,[key]:value}))
 return <section style={{display:'grid',gap:14}}>
  <header style={{...panel,background:'linear-gradient(130deg,#111827,#1e3a8a 60%,#3730a3)',color:'#fff',border:0}}>
   <div style={{fontSize:11,letterSpacing:1.4,opacity:.8,fontWeight:800}}>JUSTICE ULM · FINANCE</div><h2 style={{margin:'8px 0',fontSize:25}}>Central Revenue System</h2>
   <p style={{margin:0,lineHeight:1.6,fontSize:13,opacity:.9}}>ব্যাংক অ্যাকাউন্ট ভিত্তিক আয়, ম্যানুয়াল যাচাই এবং Payment Gateway সংযোগের কেন্দ্রীয় ব্যবস্থা।</p>
  </header>
  {error&&<div role="alert" style={{...panel,color:'#b42318'}}>Revenue data load হয়নি: {error}</div>}
  {loading?<div style={panel}>Revenue হিসাব লোড হচ্ছে…</div>:data&&<>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:9}}>
    {[[ 'মোট নিশ্চিত আয়',money(data.total_collected) ],['লেনদেন',String(data.transaction_count)],['অপেক্ষমাণ',String(data.pending_count)],['অপেক্ষমাণ অর্থ',money(data.pending_amount)],['Marketplace কমিশন বকেয়া',money(data.marketplace_commission_due)],['Marketplace কমিশন আদায়',money(data.marketplace_commission_collected)]].map(([label,value])=><article key={label} style={panel}><small style={{color:'var(--muted,#667085)'}}>{label}</small><div style={{fontSize:20,fontWeight:850,marginTop:6,overflowWrap:'anywhere'}}>{value}</div></article>)}
   </div>
   <form onSubmit={saveBank} style={panel}>
    <h3 style={{margin:'0 0 5px'}}>প্রধান ব্যাংক অ্যাকাউন্ট</h3><p style={{fontSize:12,color:'var(--muted,#667085)',lineHeight:1.6,margin:'0 0 12px'}}>ব্যাংক অ্যাকাউন্টের তথ্য এখানে সংরক্ষণ করুন। এটি অ্যাডমিন-সুরক্ষিত সেটিংস।</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:9}}>
     {([['bank_name','ব্যাংকের নাম'],['account_name','অ্যাকাউন্টের নাম'],['account_number','অ্যাকাউন্ট নম্বর'],['branch_name','শাখা'],['routing_number','Routing Number']] as const).map(([key,label])=><label key={key} style={{display:'grid',gap:5,fontSize:12,fontWeight:700}}>{label}<input required={key==='bank_name'||key==='account_name'||key==='account_number'} value={settings[key]} onChange={e=>update(key,e.target.value)} style={field}/></label>)}
    </div>
    <label style={{display:'grid',gap:5,fontSize:12,fontWeight:700,marginTop:9}}>পেমেন্ট নির্দেশনা<textarea rows={3} value={settings.payment_instructions} onChange={e=>update('payment_instructions',e.target.value)} style={field}/></label>
    <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',marginTop:11}}><button disabled={busy} style={{border:0,borderRadius:9,padding:'10px 15px',background:'#1d4ed8',color:'#fff',fontWeight:800}}>{busy?'সংরক্ষণ হচ্ছে…':'ব্যাংক তথ্য সংরক্ষণ'}</button><small style={{color:'var(--muted,#667085)'}}>সেভ করলে ব্যাংক তথ্য প্রস্তুত হবে; ব্যাংক নিজে থেকে পেমেন্ট গ্রহণ/যাচাই করবে না।</small></div>
   </form>
   <section style={{...panel,borderColor:'#f59e0b'}}>
    <h3 style={{margin:'0 0 6px'}}>Automatic Payment Gateway</h3>
    <p style={{fontSize:13,lineHeight:1.6,margin:'0 0 9px'}}>Gateway provider: <b>{settings.gateway_provider||'এখনো নির্বাচন করা হয়নি'}</b> · Status: <b>{settings.automatic_gateway_enabled?'চালু':'নিষ্ক্রিয়'}</b></p>
    <label style={{display:'grid',gap:5,fontSize:12,fontWeight:700}}>Gateway Provider<input value={settings.gateway_provider} onChange={e=>update('gateway_provider',e.target.value)} placeholder="যেমন: SSLCommerz / aamarPay / shurjoPay" style={field}/></label>
    <p style={{fontSize:12,color:'#92400e',lineHeight:1.6,margin:'9px 0 0'}}>নিরাপত্তার জন্য এখনো Automatic Checkout চালু করা হয়নি। Provider-এর Merchant Account, Store ID/Secret, ব্যাংক settlement account এবং server-side webhook verification যুক্ত ও পরীক্ষা না করা পর্যন্ত Gateway বন্ধ থাকবে। API Secret কখনো এই ফর্মে লিখবেন না।</p>
   </section>
   <form onSubmit={recordManual} style={panel}>
    <h3 style={{margin:'0 0 5px'}}>Manual Bank Receipt রেকর্ড</h3><p style={{fontSize:12,color:'var(--muted,#667085)',lineHeight:1.6,margin:'0 0 12px'}}>শুধু ব্যাংক স্টেটমেন্টে টাকা জমা নিশ্চিত হওয়ার পর রেকর্ড করুন। একই Payment Reference দ্বিতীয়বার গ্রহণ হবে না।</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:9}}>
     <label style={{display:'grid',gap:5,fontSize:12,fontWeight:700}}>আয়ের ধরন<select value={category} onChange={e=>setCategory(e.target.value)} style={field}>{categories.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
     <label style={{display:'grid',gap:5,fontSize:12,fontWeight:700}}>পরিমাণ (BDT)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} style={field}/></label>
     <label style={{display:'grid',gap:5,fontSize:12,fontWeight:700}}>Bank Transaction Reference<input required minLength={3} value={reference} onChange={e=>setReference(e.target.value)} style={field}/></label>
     <label style={{display:'grid',gap:5,fontSize:12,fontWeight:700}}>প্রেরকের নাম<input value={payer} onChange={e=>setPayer(e.target.value)} style={field}/></label>
    </div>
    <label style={{display:'grid',gap:5,fontSize:12,fontWeight:700,marginTop:9}}>বিবরণ<textarea rows={2} value={description} onChange={e=>setDescription(e.target.value)} style={field}/></label>
    <label style={{display:'grid',gap:5,fontSize:12,fontWeight:700,marginTop:9}}>প্রমাণের URL (ঐচ্ছিক)<input type="url" value={proof} onChange={e=>setProof(e.target.value)} style={field}/></label>
    <button disabled={busy} style={{marginTop:11,border:0,borderRadius:9,padding:'10px 15px',background:'#047857',color:'#fff',fontWeight:800}}>{busy?'রেকর্ড হচ্ছে…':'যাচাইকৃত আয় রেকর্ড করুন'}</button>
   </form>
   <section style={panel}>
    <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',flexWrap:'wrap'}}><h3 style={{margin:0}}>সাম্প্রতিক লেনদেন</h3><button onClick={()=>void load()} style={{...field,width:'auto',fontWeight:700}}>↻ Refresh</button></div>
    <div style={{display:'grid',gap:8,marginTop:10}}>
     {(data.recent_transactions||[]).map(t=><article key={t.id} style={{border:'1px solid var(--border,#e5e7eb)',borderRadius:11,padding:11}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><b>{categories.find(([v])=>v===t.category)?.[1]||t.category}</b><b>{money(t.amount)}</b></div>
      <div style={{fontSize:12,color:'var(--muted,#667085)',marginTop:4}}>{t.payment_reference||'Reference নেই'} · {t.payer_name||'প্রেরকের নাম নেই'} · {new Date(t.created_at).toLocaleString('bn-BD')}</div>
      <small style={{fontWeight:800,color:t.status==='confirmed'?'#047857':t.status==='rejected'?'#b42318':'#b45309'}}>{t.status==='confirmed'?'নিশ্চিত':t.status==='rejected'?'প্রত্যাখ্যাত':'অপেক্ষমাণ'}</small>
     </article>)}
     {!data.recent_transactions?.length&&<p style={{fontSize:13,color:'var(--muted,#667085)'}}>এখনো কোনো Revenue Transaction রেকর্ড হয়নি।</p>}
    </div>
   </section>
  </>}
 </section>
}
