import { useCallback, useEffect, useState } from 'react'
import { BadgeCheck, Crown, Sparkles, ShieldCheck, BarChart3, Palette, HardDrive, Headset, Radio, Users, Megaphone } from 'lucide-react'
import { supabase } from './lib/supabase'
import { PremiumManualPaymentUser } from './PremiumManualPayments'

type MembershipStatus = {
  is_premium: boolean
  membership: { id: string; tier: string; starts_at: string; expires_at: string; status: string } | null
  plan: { code: string; title: string; storage_quota_bytes: number; features: Record<string, boolean> } | null
}
const membershipStatusCache = new Map<string, { expiresAt: number; value: MembershipStatus }>()
const benefits = [
  { icon: BadgeCheck, title: 'Premium Member Badge', description: 'প্রোফাইল ও পোস্টে দৃশ্যমান Premium ব্যাজ।', state: 'Coming soon' },
  { icon: Megaphone, title: 'Ad-free Feed', description: 'নিউজ ফিডে Justice ULM-এর স্পন্সরড বিজ্ঞাপন দেখানো হবে না।', state: 'Active' },
  { icon: BarChart3, title: 'Creator Analytics', description: 'Creator Dashboard-এর বর্তমান পরিসংখ্যান এখনই ব্যবহার করা যায়।', state: 'Available' },
  { icon: Palette, title: 'Profile Customization', description: 'প্রোফাইলের অতিরিক্ত থিম ও ডিজাইন অপশন।', state: 'Coming soon' },
  { icon: HardDrive, title: '10 GB Cloud Storage', description: 'Premium অ্যাকাউন্টের জন্য বাড়তি স্টোরেজ কোটা।', state: 'Coming soon' },
  { icon: Headset, title: 'Priority Support', description: 'সাপোর্ট টিকিটে Premium অগ্রাধিকার।', state: 'Coming soon' },
  { icon: Radio, title: 'Advanced Live Features', description: 'লাইভ সম্প্রচারের অতিরিক্ত সুবিধা।', state: 'Coming soon' },
  { icon: Users, title: 'Premium Community', description: 'Premium সদস্যদের জন্য আলাদা কমিউনিটি।', state: 'Coming soon' },
]
const card: React.CSSProperties = { border: '1px solid var(--border,#dbe3ef)', borderRadius: 18, padding: 16, background: 'var(--surface,#fff)' }
const formatDate = (value: string) => new Date(value).toLocaleDateString('bn-BD', { year: 'numeric', month: 'long', day: 'numeric' })

export default function PremiumMembershipCenter({ userId, onClose, onNotice }: { userId: string; onClose: () => void; onNotice: (message: string) => void }) {
  const [status, setStatus] = useState<MembershipStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase সংযোগ পাওয়া যায়নি।'); setLoading(false); return }
    const cached = membershipStatusCache.get(userId)
    if (cached && cached.expiresAt > Date.now()) {
      setStatus(cached.value)
      setError('')
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error: rpcError } = await supabase.rpc('get_my_premium_membership')
    if (rpcError) { setError(rpcError.message); setStatus(null) }
    else {
      const value = data as MembershipStatus
      membershipStatusCache.set(userId, { expiresAt: Date.now() + 30_000, value })
      setStatus(value)
      setError('')
    }
    setLoading(false)
  }, [userId])
  useEffect(() => { void load() }, [load, userId])
  const active = Boolean(status?.is_premium && status.membership)
  return <main style={{ position: 'fixed', inset: 0, zIndex: 1000, overflowY: 'auto', background: 'var(--page-bg,#f4f6fb)', color: 'var(--text,#172033)', padding: 'max(14px,env(safe-area-inset-top)) 14px 30px' }}>
    <div style={{ maxWidth: 900, margin: '0 auto', display: 'grid', gap: 15 }}>
      <header style={{ ...card, color: '#fff', border: 0, background: 'linear-gradient(130deg,#111827,#3730a3 60%,#7c3aed)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
          <div><small style={{ letterSpacing: 1.5, opacity: .8 }}>JUSTICE ULM MEMBERSHIP</small><h1 style={{ margin: '8px 0', fontSize: 27 }}>Premium Membership</h1><p style={{ margin: 0, opacity: .9, lineHeight: 1.6 }}>আরও সমৃদ্ধ অভিজ্ঞতা, Creator tools এবং Premium পরিচিতি।</p></div>
          <Crown size={48} />
        </div>
        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginTop: 18 }}>
          <span style={{ borderRadius: 999, padding: '7px 12px', background: 'rgba(255,255,255,.16)', fontWeight: 800, fontSize: 13 }}>{loading ? 'Status checking…' : active ? '✓ Premium Active' : 'Free Member'}</span>
          <button onClick={onClose} style={{ border: '1px solid rgba(255,255,255,.5)', borderRadius: 10, padding: '8px 13px', background: 'transparent', color: '#fff', fontWeight: 700 }}>Back</button>
          <button onClick={() => void load()} style={{ border: '1px solid rgba(255,255,255,.5)', borderRadius: 10, padding: '8px 13px', background: 'transparent', color: '#fff', fontWeight: 700 }}>Refresh</button>
        </div>
        {active && status?.membership && <p style={{ margin: '13px 0 0', fontSize: 13 }}>সদস্যপদের মেয়াদ শেষ হবে: <b>{formatDate(status.membership.expires_at)}</b></p>}
        {error && <p role="alert" style={{ color: '#fecaca', fontSize: 13 }}>{error}</p>}
      </header>
      <section style={card}>
        <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>Premium Package</h2>
        <p style={{ margin: '0 0 14px', color: 'var(--muted,#64748b)', lineHeight: 1.6 }}>একটি Premium প্ল্যানে সব নির্ধারিত সুবিধা। অ্যাডমিন সদস্যপদ বরাদ্দ করতে পারবেন। অনলাইন পেমেন্ট চালু হওয়ার আগে কোনো অর্থ পরিশোধের অনুরোধ করা হবে না।</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 10 }}>
          <div style={{ border: '1px solid #c7d2fe', borderRadius: 14, padding: 14, background: 'linear-gradient(145deg,#eef2ff,#fff)' }}><b>Monthly</b><div style={{ fontSize: 28, fontWeight: 900, color: '#3730a3' }}>৳99</div><small>30 days</small></div>
          <div style={{ border: '1px solid #c7d2fe', borderRadius: 14, padding: 14, background: 'linear-gradient(145deg,#eef2ff,#fff)' }}><b>Yearly</b><div style={{ fontSize: 28, fontWeight: 900, color: '#3730a3' }}>৳999</div><small>365 days · save ৳189</small></div>
        </div>
        <p style={{ margin: '13px 0 0', fontSize: 13, color: 'var(--muted,#64748b)' }}>ম্যানুয়াল পেমেন্ট চালু আছে। টাকা পাঠিয়ে Transaction ID জমা দিন, অ্যাডমিন যাচাই করে অনুমোদন দিলে সদস্যপদ চালু হবে।</p>
      </section>
      <section style={card}>
        <h2 style={{ margin: '0 0 13px', fontSize: 20 }}>Premium সুবিধাসমূহ</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 10 }}>
          {benefits.map(item => { const Icon = item.icon; const live = ['Active','Available','Included'].includes(item.state); return <article key={item.title} style={{ border: '1px solid var(--border,#e5e7eb)', borderRadius: 13, padding: 13, display: 'flex', gap: 11, alignItems: 'flex-start' }}><Icon size={22} color={live ? '#4f46e5' : '#94a3b8'} /><div style={{ minWidth: 0 }}><div style={{ fontWeight: 800 }}>{item.title}</div><p style={{ margin: '4px 0 7px', fontSize: 13, lineHeight: 1.5, color: 'var(--muted,#64748b)' }}>{item.description}</p><small style={{ fontWeight: 800, color: live ? '#4f46e5' : '#64748b' }}>{item.state}</small></div></article> }) }
        </div>
      </section>
      <PremiumManualPaymentUser onNotice={onNotice} />
      <section style={{ ...card, display: 'flex', alignItems: 'center', gap: 10 }}><ShieldCheck size={22} color="#4f46e5" /><div style={{ flex: 1 }}><b>সদস্যপদ ব্যবস্থাপনা</b><p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted,#64748b)' }}>Premium অ্যাক্সেস অ্যাডমিন অনুমোদনের মাধ্যমে দেওয়া হবে।</p></div>{active ? <BadgeCheck color="#4f46e5" /> : <Sparkles color="#64748b" />}</section>
    </div>
  </main>
}
