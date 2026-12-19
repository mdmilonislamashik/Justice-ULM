import { useEffect, useMemo, useState } from 'react'
import { X, ShieldCheck, Megaphone, CheckCircle2, XCircle, PauseCircle, PlayCircle, RefreshCw, ExternalLink, Clock3, BarChart3 } from 'lucide-react'
import { supabase } from './lib/supabase'
import { getCachedAdminStatus } from './lib/adminAccess'

type Campaign = {
  id: string; advertiser_id: string; title: string; description: string
  creative_url: string | null; destination_url: string; placement: string
  audience_location: string; daily_budget: number; total_budget: number; total_spent: number
  start_date: string; end_date: string; status: string; payment_status: string; paid_amount: number | null; payment_reference: string | null; impressions: number
  clicks: number; review_note: string | null; reviewed_by: string | null
  reviewed_at: string | null; created_at: string
}
const labels: Record<string,string> = {
  pending_review:'পর্যালোচনার অপেক্ষায়', approved:'অনুমোদিত', rejected:'প্রত্যাখ্যাত',
  active:'চলমান', paused:'বিরতিতে', completed:'সম্পন্ন'
}
const filters = [
  {value:'all',label:'সব বিজ্ঞাপন'},{value:'pending_review',label:'পর্যালোচনার অপেক্ষায়'},
  {value:'approved',label:'অনুমোদিত'},{value:'active',label:'চলমান'},
  {value:'paused',label:'বিরতিতে'},{value:'rejected',label:'প্রত্যাখ্যাত'},
  {value:'completed',label:'সম্পন্ন'}
]

export default function AdApprovalDashboard({userId,onClose,onNotice}:{userId:string;onClose:()=>void;onNotice:(s:string)=>void}) {
  const [authorized,setAuthorized] = useState<boolean|null>(null)
  const [campaigns,setCampaigns] = useState<Campaign[]>([])
  const [payments,setPayments] = useState<any[]>([])
  const [paymentInstructions,setPaymentInstructions] = useState('')
  const [savingInstructions,setSavingInstructions] = useState(false)
  const [loading,setLoading] = useState(true)
  const [working,setWorking] = useState<string|null>(null)
  const [filter,setFilter] = useState('pending_review')
  const [search,setSearch] = useState('')

  async function load() {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    const isAdmin = await getCachedAdminStatus(supabase, userId)
    if (!isAdmin) {
      setAuthorized(false); setCampaigns([]); setLoading(false); return
    }
    setAuthorized(true)
    const [{data,error},{data:paymentData,error:paymentError},{data:settingsData,error:settingsError}] = await Promise.all([
      supabase.from('ad_campaigns').select('*').order('created_at',{ascending:false}),
      supabase.functions.invoke('ads-api',{body:{action:'admin_payment_queue'}}),
      supabase.functions.invoke('ads-api',{body:{action:'admin_payment_settings'}})
    ])
    if (error) onNotice('বিজ্ঞাপনের তালিকা লোড হয়নি: '+error.message)
    else setCampaigns((data||[]) as Campaign[])
    if (paymentError || !paymentData?.success) {
      setPayments([])
      onNotice(paymentData?.error || paymentError?.message || 'পেমেন্ট যাচাইয়ের তালিকা লোড হয়নি।')
    } else setPayments(paymentData.payments || [])
    if (settingsError || !settingsData?.success) onNotice(settingsData?.error || settingsError?.message || 'পেমেন্ট নির্দেশনা লোড হয়নি।')
    else setPaymentInstructions(String(settingsData.instructions || ''))
    setLoading(false)
  }
  useEffect(()=>{load()},[userId])

  const visible = useMemo(()=>campaigns.filter(c=>(filter==='all'||c.status===filter) && [c.title,c.description,c.audience_location,c.advertiser_id].join(' ').toLowerCase().includes(search.toLowerCase())),[campaigns,filter,search])
  const pending = campaigns.filter(c=>c.status==='pending_review').length
  const active = campaigns.filter(c=>c.status==='active').length
  const budget = campaigns.reduce((sum,c)=>sum+Number(c.total_budget||0),0)

  async function savePaymentInstructions() {
    if (!supabase || savingInstructions) return
    setSavingInstructions(true)
    const {data,error} = await supabase.functions.invoke('ads-api',{body:{action:'admin_save_payment_instructions',instructions:paymentInstructions}})
    setSavingInstructions(false)
    if (error || !data?.success) { onNotice(data?.error || error?.message || 'পেমেন্ট নির্দেশনা সংরক্ষণ হয়নি।'); return }
    onNotice('বিজ্ঞাপনদাতার পেমেন্ট নির্দেশনা সংরক্ষণ হয়েছে।')
  }

  async function reviewPayment(payment:any,decision:'approved'|'rejected') {
    if (!supabase || working) return
    let note = ''
    if (decision === 'rejected') {
      const entered = window.prompt('পেমেন্ট প্রত্যাখ্যানের কারণ লিখুন:')
      if (entered === null) return
      note = entered.trim()
    } else if (!window.confirm('Transaction ID ও জমার পরিমাণ যাচাই করে পেমেন্ট Approved করবেন?')) return
    setWorking(payment.id)
    const {data,error} = await supabase.functions.invoke('ads-api',{body:{action:'admin_review_payment',submission_id:payment.id,decision,note}})
    setWorking(null)
    if (error || !data?.success) { onNotice(data?.error || error?.message || 'পেমেন্ট যাচাই করা যায়নি।'); return }
    onNotice(decision === 'approved' ? 'পেমেন্ট যাচাই হয়েছে। এখন বিজ্ঞাপনটি চালু করা যাবে।' : 'পেমেন্ট প্রত্যাখ্যান করা হয়েছে।')
    await load()
  }

  async function review(c:Campaign,status:'approved'|'rejected'|'active'|'paused') {
    if (!supabase) return
    if (status === 'active' && (c.payment_status !== 'paid' || Number(c.paid_amount || 0) < Number(c.total_budget))) { onNotice('সম্পূর্ণ পেমেন্ট যাচাই না হওয়া পর্যন্ত বিজ্ঞাপন চালু করা যাবে না।'); return }
    let note = c.review_note || ''
    if (status==='rejected') {
      const entered = window.prompt('প্রত্যাখ্যানের কারণ লিখুন (ঐচ্ছিক):',note)
      if (entered===null) return
      note=entered.trim()
    }
    const confirmText = status==='approved'?'এই বিজ্ঞাপন অনুমোদন করবেন?':status==='rejected'?'এই বিজ্ঞাপন প্রত্যাখ্যান করবেন?':status==='active'?'বিজ্ঞাপনটি চালু করবেন?':'বিজ্ঞাপনটি বিরতি দেবেন?'
    if (!window.confirm(confirmText)) return
    setWorking(c.id)
    const {data,error} = await supabase.functions.invoke('ads-api',{body:{action:'admin_review_campaign',campaign_id:c.id,decision:status,note}})
    setWorking(null)
    if (error || !data?.success) { onNotice(data?.error || error?.message || 'পরিবর্তন সংরক্ষণ হয়নি।'); return }
    onNotice('বিজ্ঞাপনের অবস্থা ও Admin Audit Log আপডেট হয়েছে।')
    await load()
  }

  return <div className="adapproval-backdrop"><section className="adapproval" role="dialog" aria-modal="true" aria-labelledby="adapproval-title">
    <header className="adapproval-head"><div><span>JUSTICE ULM • ADMIN CONTROL</span><h2 id="adapproval-title"><ShieldCheck size={23}/> Ad Approval Dashboard</h2><p>বিজ্ঞাপন যাচাই, অনুমোদন ও নিয়ন্ত্রণ</p></div><button type="button" onClick={onClose} aria-label="বন্ধ করুন"><X/></button></header>
    {authorized===false ? <div className="adapproval-denied"><ShieldCheck size={42}/><h3>অ্যাডমিন অনুমতি নেই</h3><p>এই অ্যাকাউন্টটি Ad Center Admin হিসেবে নিবন্ধিত নয়। নিরাপত্তার কারণে বিজ্ঞাপনের তালিকা দেখানো হয়নি।</p><button type="button" onClick={onClose}>বন্ধ করুন</button></div> :
    <div className="adapproval-body">
      <div className="adapproval-stats"><div><small>মোট ক্যাম্পেইন</small><b>{campaigns.length}</b></div><div><small>পর্যালোচনা বাকি</small><b>{pending}</b></div><div><small>চলমান বিজ্ঞাপন</small><b>{active}</b></div><div><small>মোট নির্ধারিত বাজেট</small><b>৳{budget.toLocaleString('en-BD')}</b></div></div>
      <div className="adapproval-toolbar"><div><h3>বিজ্ঞাপন ব্যবস্থাপনা</h3><p>প্রতিটি বিজ্ঞাপনের তথ্য যাচাই করে সিদ্ধান্ত নিন।</p></div><button type="button" onClick={load} disabled={loading}><RefreshCw size={15}/> রিফ্রেশ</button></div>
      <section className="adapproval-payment-settings" style={{display:'grid',gap:9,margin:'14px 0',padding:14,border:'1px solid var(--border,#d0d5dd)',borderRadius:14,background:'var(--surface,#fff)'}}>
        <div><h3 style={{margin:'0 0 4px'}}>Advertiser Payment Instructions</h3><p style={{margin:0,fontSize:12,color:'var(--muted,#64748b)'}}>আপনার অফিসিয়াল ব্যবসায়িক bKash/Nagad/Rocket বা ব্যাংক পেমেন্ট তথ্য এখানে লিখুন। বিজ্ঞাপনদাতারা Ad Center-এ এটি দেখতে পাবেন। ভুল নম্বর দেবেন না।</p></div>
        <textarea maxLength={1500} rows={4} value={paymentInstructions} onChange={e=>setPaymentInstructions(e.target.value)} placeholder={'উদাহরণ: বিকাশ Merchant/Payment: 01XXXXXXXXX\nঅ্যাকাউন্টের নাম: Justice ULM\nপেমেন্ট করার পর Transaction ID জমা দিন।'} style={{width:'100%',boxSizing:'border-box',padding:11,border:'1px solid var(--border,#cbd5e1)',borderRadius:10,background:'var(--surface,#fff)',color:'inherit',font:'inherit',resize:'vertical'}}/>
        <small>{paymentInstructions.length}/1500 অক্ষর</small>
        <div><button type="button" className="approve" disabled={savingInstructions} onClick={()=>void savePaymentInstructions()}>{savingInstructions?'সংরক্ষণ হচ্ছে…':'পেমেন্ট নির্দেশনা সংরক্ষণ'}</button></div>
      </section>
      <section className="adapproval-payment-queue" style={{display:'grid',gap:10,margin:'14px 0',padding:14,border:'1px solid var(--border,#d0d5dd)',borderRadius:14,background:'var(--surface,#fff)'}}>
        <div><h3 style={{margin:'0 0 4px'}}>Advertiser Payment Verification</h3><p style={{margin:0,fontSize:12,color:'var(--muted,#64748b)'}}>এটি নির্দিষ্ট সময়ের অগ্রিম বিজ্ঞাপন প্যাকেজ। ব্যাংক/MFS Transaction ID ও প্রকৃত জমার পরিমাণ যাচাই না করে কখনো Approved করবেন না।</p></div>
        {payments.length ? payments.map(payment=><article key={payment.id} style={{display:'grid',gap:7,padding:'11px 0',borderTop:'1px solid var(--border,#e5e7eb)'}}>
          <b>{payment.title} · ৳{Number(payment.amount).toLocaleString('en-BD')}</b>
          <small>Campaign: {payment.campaign_id} · Advertiser: {payment.advertiser_id}</small>
          <small>পদ্ধতি: {payment.method} · Transaction ID: {payment.reference}</small>
          {payment.proof_url && <a href={payment.proof_url} target="_blank" rel="noreferrer"><ExternalLink size={13}/> পেমেন্ট প্রমাণ দেখুন</a>}
          <small>জমা: {new Date(payment.created_at).toLocaleString('en-US')}</small>
          <div className="adapproval-actions"><button type="button" className="approve" disabled={working===payment.id} onClick={()=>void reviewPayment(payment,'approved')}><CheckCircle2 size={15}/> পেমেন্ট যাচাই ও অনুমোদন</button><button type="button" className="reject" disabled={working===payment.id} onClick={()=>void reviewPayment(payment,'rejected')}><XCircle size={15}/> প্রত্যাখ্যান</button></div>
        </article>) : <p style={{margin:0,fontSize:13,color:'var(--muted,#64748b)'}}>এখনো কোনো পেমেন্ট যাচাইয়ের আবেদন নেই।</p>}
      </section>
      <input className="adapproval-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="শিরোনাম, বিবরণ, লোকেশন বা Advertiser ID দিয়ে খুঁজুন"/>
      <div className="adapproval-filters">{filters.map(f=><button key={f.value} type="button" className={filter===f.value?'selected':''} onClick={()=>setFilter(f.value)}>{f.label}{f.value==='pending_review'&&pending>0?' ('+pending+')':''}</button>)}</div>
      {loading ? <div className="adapproval-empty">বিজ্ঞাপনের তালিকা লোড হচ্ছে…</div> : visible.length===0 ? <div className="adapproval-empty"><Megaphone size={32}/><b>এই ফিল্টারে কোনো বিজ্ঞাপন নেই</b></div> :
      <div className="adapproval-list">{visible.map(c=><article className="adapproval-card" key={c.id}>
        {c.creative_url&&<img src={c.creative_url} alt={c.title} onError={e=>{e.currentTarget.style.display='none'}}/>}
        <div className="adapproval-card-content"><div className="adapproval-card-title"><h4>{c.title}</h4><span className={'adapproval-status '+c.status}>{labels[c.status]||c.status}</span></div>
          <p>{c.description}</p><div className="adapproval-detail"><span>Advertiser: {c.advertiser_id}</span><span>Placement: {c.placement}</span><span>লোকেশন: {c.audience_location}</span><span>মোট বাজেট: ৳{Number(c.total_budget).toLocaleString('en-BD')}</span><span>দৈনিক বাজেট: ৳{Number(c.daily_budget).toLocaleString('en-BD')}</span><span>মোট খরচ: ৳{Number(c.total_spent||0).toLocaleString('en-BD')}</span><span>অবশিষ্ট: ৳{Math.max(0,Number(c.total_budget)-Number(c.total_spent||0)).toLocaleString('en-BD')}</span><span>পেমেন্ট: {c.payment_status==='paid'?'যাচাইকৃত':c.payment_status==='pending_review'?'যাচাই চলছে':c.payment_status==='rejected'?'প্রত্যাখ্যাত':'বাকি'}</span>{c.payment_reference&&<span>Transaction ID: {c.payment_reference}</span>}<span>সময়: {c.start_date} → {c.end_date}</span><span>জমা: {new Date(c.created_at).toLocaleString('en-US')}</span></div>
          <a href={c.destination_url} target="_blank" rel="noreferrer"><ExternalLink size={13}/> বিজ্ঞাপনের গন্তব্য দেখুন</a>
          <div className="adapproval-metrics"><span><BarChart3 size={14}/> ভিউ {Number(c.impressions).toLocaleString('en-BD')}</span><span>ক্লিক {Number(c.clicks).toLocaleString('en-BD')}</span></div>
          {c.review_note&&<div className="adapproval-note"><b>রিভিউ নোট:</b> {c.review_note}</div>}
          {c.reviewed_at&&<small className="adapproval-reviewed"><Clock3 size={12}/> সর্বশেষ পর্যালোচনা: {new Date(c.reviewed_at).toLocaleString('en-US')}</small>}
          <div className="adapproval-actions">
            {c.status==='pending_review'&&<><button type="button" className="approve" disabled={working===c.id} onClick={()=>review(c,'approved')}><CheckCircle2 size={15}/> অনুমোদন</button><button type="button" className="reject" disabled={working===c.id} onClick={()=>review(c,'rejected')}><XCircle size={15}/> প্রত্যাখ্যান</button></>}
            {c.status==='approved'&&c.payment_status==='paid'&&Number(c.paid_amount||0)>=Number(c.total_budget)&&<button type="button" className="approve" disabled={working===c.id} onClick={()=>review(c,'active')}><PlayCircle size={15}/> চালু করুন</button>}{c.status==='approved'&&c.payment_status!=='paid'&&<small style={{color:'#b45309'}}>পেমেন্ট যাচাই না হওয়া পর্যন্ত বিজ্ঞাপন চালু হবে না।</small>}
            {c.status==='active'&&<button type="button" className="pause" disabled={working===c.id} onClick={()=>review(c,'paused')}><PauseCircle size={15}/> বিরতি দিন</button>}
            {c.status==='paused'&&c.payment_status==='paid'&&<button type="button" className="approve" disabled={working===c.id} onClick={()=>review(c,'active')}><PlayCircle size={15}/> আবার চালু করুন</button>}
            {working===c.id&&<small>সংরক্ষণ হচ্ছে…</small>}
          </div>
        </div>
      </article>)}</div>}
      <div className="adapproval-footnote">Fixed Daily Charge: প্রতিটি ক্যাম্পেইনের প্রথম যোগ্য ad serve-এ Asia/Dhaka তারিখ অনুযায়ী একবার দৈনিক চার্জ সংরক্ষিত হয়। একই দিনে অতিরিক্ত serve-এ পুনরায় চার্জ হয় না। শেষ দিনের চার্জ অবশিষ্ট মোট বাজেটের বেশি হতে পারে না। পরবর্তী দিনে অবশিষ্ট বাজেট না থাকলে ক্যাম্পেইন স্বয়ংক্রিয়ভাবে সম্পন্ন হয়।<br/>নোট: বিজ্ঞাপন চালু করতে ক্যাম্পেইন অনুমোদন এবং সম্পূর্ণ পেমেন্ট যাচাই দুটোই প্রয়োজন। Feed, Stories ও Sidebar impression ও click server-side ট্র্যাক হয়।</div>
    </div>}
  </section></div>
}