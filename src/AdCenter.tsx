import { useEffect, useState } from 'react'
import { X, Megaphone, Plus, Trash2, ExternalLink, BarChart3, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'
import AdPaymentSubmission from './AdPaymentSubmission'

type Campaign = {
  id: string
  title: string
  description: string
  creative_url: string | null
  destination_url: string
  placement: 'feed' | 'sidebar' | 'stories' | 'reels' | 'video'
  audience_location: string
  daily_budget: number
  total_budget: number
  total_spent: number
  start_date: string
  end_date: string
  status: string
  payment_status: 'unpaid' | 'pending_review' | 'paid' | 'rejected'
  paid_amount?: number | null
  impressions: number
  clicks: number
  created_at: string
}

const today = new Date().toISOString().slice(0, 10)
const statusLabels: Record<string, string> = {
  pending_review: 'পর্যালোচনার অপেক্ষায়',
  approved: 'অনুমোদিত',
  rejected: 'প্রত্যাখ্যাত',
  paused: 'বিরতি',
  active: 'চলমান',
  completed: 'সম্পন্ন'
}
const paymentStatusLabels: Record<string,string> = { unpaid: 'পেমেন্ট বাকি', pending_review: 'পেমেন্ট যাচাই চলছে', paid: 'পেমেন্ট যাচাই হয়েছে', rejected: 'পেমেন্ট প্রত্যাখ্যাত' }

export default function AdCenter({ userId, onClose, onNotice }: { userId: string; onClose: () => void; onNotice: (s: string) => void }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [creativeUrl, setCreativeUrl] = useState('')
  const [destinationUrl, setDestinationUrl] = useState('')
  const [placement, setPlacement] = useState<'feed' | 'sidebar' | 'stories' | 'reels' | 'video'>('feed')
  const [audienceLocation, setAudienceLocation] = useState('Bangladesh')
  const [dailyBudget, setDailyBudget] = useState('200')
  const [totalBudget, setTotalBudget] = useState('1000')
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)

  async function loadCampaigns() {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    const { data, error } = await supabase.from('ad_campaigns').select('*').eq('advertiser_id', userId).order('created_at', { ascending: false })
    if (error) onNotice('বিজ্ঞাপনের তথ্য লোড করা যায়নি: ' + error.message)
    else setCampaigns((data || []) as Campaign[])
    setLoading(false)
  }

  useEffect(() => {
    loadCampaigns()
    const raw = sessionStorage.getItem('justice-ulm-ad-prefill')
    if (raw) {
      try {
        const draft = JSON.parse(raw) as { title?: string; description?: string; creative_url?: string }
        setTitle(draft.title || '')
        setDescription(draft.description || '')
        setCreativeUrl(draft.creative_url || '')
        setShowForm(true)
      } catch { /* ignore invalid one-time draft */ }
      sessionStorage.removeItem('justice-ulm-ad-prefill')
    }
  }, [userId])

  async function submitCampaign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase) return
    const total = Number(totalBudget)
    const daily = Number(dailyBudget)
    try {
      const destination = new URL(destinationUrl)
      if (!['http:', 'https:'].includes(destination.protocol)) throw new Error('invalid')
      if (creativeUrl.trim()) {
        const creative = new URL(creativeUrl)
        if (!['http:', 'https:'].includes(creative.protocol)) throw new Error('invalid')
      }
    } catch {
      onNotice('বিজ্ঞাপনের গন্তব্য ও ছবির লিংক সঠিক http/https URL হতে হবে।')
      return
    }
    if (total < 50) { onNotice('ক্যাম্পেইনের মোট নির্ধারিত বাজেট কমপক্ষে ৳৫০ হতে হবে।'); return }
    if (!Number.isFinite(daily) || daily < 50 || daily > total) { onNotice('দৈনিক বাজেট কমপক্ষে ৳৫০ এবং মোট বাজেটের সমান বা কম হতে হবে।'); return }
    if (endDate < startDate) { onNotice('শেষের তারিখ শুরুর তারিখের আগে হতে পারবে না।'); return }
    setSaving(true)
    const { error } = await supabase.from('ad_campaigns').insert({
      advertiser_id: userId,
      title: title.trim(),
      description: description.trim(),
      creative_url: creativeUrl.trim() || null,
      destination_url: destinationUrl.trim(),
      placement,
      audience_location: audienceLocation,
      daily_budget: daily,
      total_budget: total,
      start_date: startDate,
      end_date: endDate,
      status: 'pending_review'
    })
    setSaving(false)
    if (error) { onNotice('বিজ্ঞাপন জমা দেওয়া যায়নি: ' + error.message); return }
    setTitle(''); setDescription(''); setCreativeUrl(''); setDestinationUrl('')
    setDailyBudget('200'); setTotalBudget('1000'); setStartDate(today); setEndDate(today)
    setShowForm(false)
    onNotice('বিজ্ঞাপন পর্যালোচনার জন্য জমা হয়েছে।')
    await loadCampaigns()
  }

  async function removeCampaign(campaign: Campaign) {
    if (!supabase || !window.confirm('এই বিজ্ঞাপনটি মুছে ফেলবেন?')) return
    const { error } = await supabase.from('ad_campaigns').delete().eq('id', campaign.id).eq('advertiser_id', userId)
    if (error) onNotice('বিজ্ঞাপন মুছতে সমস্যা হয়েছে: ' + error.message)
    else { onNotice('বিজ্ঞাপনটি মুছে ফেলা হয়েছে।'); setCampaigns(items => items.filter(item => item.id !== campaign.id)) }
  }

  return <div className="adcenter-backdrop"><section className="adcenter" role="dialog" aria-modal="true" aria-labelledby="adcenter-title">
    <header className="adcenter-head"><div><span>JUSTICE ULM BUSINESS TOOLS</span><h2 id="adcenter-title"><Megaphone size={23}/> Ad Center</h2><p>আপনার বিজ্ঞাপন তৈরি ও পরিচালনা করুন</p></div><button type="button" onClick={onClose} aria-label="বন্ধ করুন"><X/></button></header>
    <div className="adcenter-content">
      <div className="adcenter-notice"><ShieldCheck size={19}/><p><b>বিজ্ঞাপন নীতিমালা:</b> ক্যাম্পেইন Admin অনুমোদনের পর পেমেন্ট রেফারেন্স জমা দিন। Admin পেমেন্ট যাচাই করে দিলে বিজ্ঞাপন চালু করা যাবে। Feed, Stories ও Sidebar-এ প্রকৃত impression ও click ট্র্যাক হবে। এটি নির্দিষ্ট সময়ের জন্য অগ্রিম নির্ধারিত বাজেটের স্পনসরড বিজ্ঞাপন। এই ধাপে অনলাইন পেমেন্ট গেটওয়ে নয়, ম্যানুয়াল Transaction ID যাচাই ব্যবহৃত হচ্ছে।</p></div>
      <div className="adcenter-summary"><div><small>মোট ক্যাম্পেইন</small><strong>{campaigns.length}</strong></div><div><small>মোট ভিউ</small><strong>{campaigns.reduce((n, c) => n + Number(c.impressions || 0), 0)}</strong></div><div><small>মোট ক্লিক</small><strong>{campaigns.reduce((n, c) => n + Number(c.clicks || 0), 0)}</strong></div></div>
      <div className="adcenter-toolbar"><div><h3>আপনার বিজ্ঞাপন</h3><p>প্রতিটি ক্যাম্পেইনের অবস্থা ও পরিসংখ্যান দেখুন।</p></div><button type="button" onClick={() => setShowForm(x => !x)}><Plus size={17}/>{showForm ? 'ফর্ম বন্ধ করুন' : 'বিজ্ঞাপন তৈরি করুন'}</button></div>
      {showForm && <form className="adcenter-form" onSubmit={submitCampaign}>
        <h3>নতুন বিজ্ঞাপন ক্যাম্পেইন</h3>
        <label>বিজ্ঞাপনের শিরোনাম<input required minLength={3} maxLength={100} value={title} onChange={e => setTitle(e.target.value)} placeholder="আপনার পণ্য বা সেবার নাম"/></label>
        <label>বিজ্ঞাপনের বিবরণ<textarea required minLength={10} maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} placeholder="বিজ্ঞাপন সম্পর্কে সংক্ষেপে লিখুন"/></label>
        <label>ছবির URL (ঐচ্ছিক)<input type="url" value={creativeUrl} onChange={e => setCreativeUrl(e.target.value)} placeholder="https://example.com/ad-image.jpg"/></label>
        <label>গন্তব্য লিংক<input type="url" required value={destinationUrl} onChange={e => setDestinationUrl(e.target.value)} placeholder="https://example.com"/></label>
        <div className="adcenter-form-grid"><label>বিজ্ঞাপনের স্থান<select value={placement} onChange={e => setPlacement(e.target.value as typeof placement)}><option value="feed">News Feed</option><option value="stories">Stories</option><option value="reels">Reels (শুধু Monetized Creator)</option><option value="video">Video (শুধু Monetized Creator)</option><option value="sidebar">Sidebar</option></select></label><label>টার্গেট লোকেশন<select value={audienceLocation} onChange={e => setAudienceLocation(e.target.value)}><option>Bangladesh</option><option>Dhaka</option><option>Chattogram</option><option>Khulna</option><option>Rajshahi</option><option>Sylhet</option><option>Global</option></select></label></div>
        <div className="adcenter-form-grid"><label>প্রতিদিনের নির্ধারিত বাজেট (BDT)<input type="number" min="50" step="0.01" required value={dailyBudget} onChange={e => setDailyBudget(e.target.value)}/></label><label>ক্যাম্পেইনের মোট অগ্রিম বাজেট (BDT)<input type="number" min="50" step="0.01" required value={totalBudget} onChange={e => setTotalBudget(e.target.value)}/></label></div>
        <p className="adcenter-budget-note">Fixed Daily Charge: প্রতিদিন একবার দৈনিক বাজেট সংরক্ষিত হবে। শেষ দিনে অবশিষ্ট মোট বাজেট কম থাকলে শুধু অবশিষ্ট অংশ চার্জ হবে।</p>
        <div className="adcenter-form-grid"><label>শুরুর তারিখ<input type="date" min={today} required value={startDate} onChange={e => setStartDate(e.target.value)}/></label><label>শেষের তারিখ<input type="date" min={startDate} required value={endDate} onChange={e => setEndDate(e.target.value)}/></label></div>
        <div className="adcenter-form-actions"><button type="button" className="adcenter-cancel" onClick={() => setShowForm(false)}>বাতিল</button><button type="submit" disabled={saving}>{saving ? 'জমা হচ্ছে…' : 'পর্যালোচনার জন্য জমা দিন'}</button></div>
      </form>}
      {loading ? <p className="adcenter-empty">বিজ্ঞাপনের তথ্য লোড হচ্ছে…</p> : campaigns.length === 0 ? <div className="adcenter-empty"><Megaphone size={30}/><b>এখনো কোনো বিজ্ঞাপন নেই</b><span>প্রথম বিজ্ঞাপন ক্যাম্পেইন তৈরি করতে উপরের বাটনে চাপ দিন।</span></div> : <div className="adcenter-campaigns">{campaigns.map(c => <article className="adcenter-campaign" key={c.id}>
        {c.creative_url && <img src={c.creative_url} alt={c.title} onError={e => { e.currentTarget.style.display = 'none' }}/>}
        <div className="adcenter-campaign-main"><div className="adcenter-campaign-title"><h4>{c.title}</h4><span className={'adcenter-status '+c.status}>{statusLabels[c.status] || c.status}</span></div><p>{c.description}</p><a href={c.destination_url} target="_blank" rel="noreferrer"><ExternalLink size={13}/> গন্তব্য লিংক</a><div className="adcenter-campaign-meta"><span>মোট বাজেট: ৳{Number(c.total_budget).toLocaleString('en-BD')}</span><span>দৈনিক: ৳{Number(c.daily_budget).toLocaleString('en-BD')}</span><span>খরচ: ৳{Number(c.total_spent || 0).toLocaleString('en-BD')}</span><span>অবশিষ্ট: ৳{Math.max(0, Number(c.total_budget) - Number(c.total_spent || 0)).toLocaleString('en-BD')}</span><span>{c.audience_location}</span><span>{c.start_date} থেকে {c.end_date}</span></div><div className="adcenter-metrics"><span><BarChart3 size={14}/> ভিউ {Number(c.impressions).toLocaleString('en-BD')}</span><span>ক্লিক {Number(c.clicks).toLocaleString('en-BD')}</span></div><div className="adcenter-campaign-meta"><span>পেমেন্ট: {paymentStatusLabels[c.payment_status] || c.payment_status}</span>{c.paid_amount ? <span>পরিশোধিত: ৳{Number(c.paid_amount).toLocaleString('en-BD')}</span> : null}</div>{c.status === 'approved' && ['unpaid','rejected'].includes(c.payment_status) && <AdPaymentSubmission campaignId={c.id} amount={Number(c.total_budget)} onSubmitted={()=>void loadCampaigns()} onNotice={onNotice}/>}</div>
        {['pending_review','rejected'].includes(c.status) && <button className="adcenter-delete" type="button" onClick={() => removeCampaign(c)} aria-label="বিজ্ঞাপন মুছুন"><Trash2 size={16}/></button>}
      </article>)}</div>}
    </div>
  </section></div>
}
