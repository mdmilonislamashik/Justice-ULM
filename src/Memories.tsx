import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CalendarDays, Clock3, Image as ImageIcon, RefreshCw } from 'lucide-react'
import { supabase } from './lib/supabase'

type MemoryPost = {
  id: string
  content: string
  media_url: string | null
  media_type: string | null
  visibility: 'public' | 'followers' | 'private'
  created_at: string
}

function localDateParts(value: string) {
  const date = new Date(value)
  return { month: date.getMonth(), day: date.getDate(), year: date.getFullYear() }
}

export default function Memories({ userId, onClose, onNotice }: { userId: string; onClose: () => void; onNotice: (message: string) => void }) {
  const [posts, setPosts] = useState<MemoryPost[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const today = new Date()
  const memories = useMemo(() => posts.filter(post => {
    const parts = localDateParts(post.created_at)
    return parts.month === today.getMonth() && parts.day === today.getDate() && parts.year < today.getFullYear()
  }), [posts, today.getDate(), today.getMonth(), today.getFullYear()])

  async function load() {
    if (!supabase) { setError('Supabase সংযোগ পাওয়া যায়নি।'); setLoading(false); return }
    setLoading(true); setError('')
    const { data, error: queryError } = await supabase
      .from('posts')
      .select('id,content,media_url,media_type,visibility,created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(500)
    if (queryError) { setError(queryError.message); onNotice('Memories লোড করা যায়নি।') }
    else setPosts((data || []) as MemoryPost[])
    setLoading(false)
  }

  useEffect(() => { load() }, [userId])

  function yearsAgo(post: MemoryPost) {
    const years = today.getFullYear() - new Date(post.created_at).getFullYear()
    return years === 1 ? '১ বছর আগে' : `${years} বছর আগে`
  }

  function dateLabel(value: string) {
    return new Intl.DateTimeFormat('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value))
  }

  return <div className="socialhub-backdrop">
    <section className="socialhub" role="dialog" aria-modal="true" aria-label="Memories">
      <header className="socialhub-head">
        <div><small>JUSTICE ULM • YOUR PERSONAL ARCHIVE</small><h2>Memories</h2><p>এই দিনে আপনার শেয়ার করা পুরোনো পোস্টগুলো</p></div>
        <button type="button" onClick={onClose} aria-label="বন্ধ করুন"><ArrowLeft size={20}/></button>
      </header>
      <div style={{padding:'18px',overflowY:'auto',maxHeight:'70vh'}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:18}}>
          <div><strong style={{fontSize:18}}>এই দিনে</strong><div style={{color:'var(--muted,#667085)',fontSize:13}}><CalendarDays size={14} style={{display:'inline',verticalAlign:'-2px',marginRight:5}}/>{new Intl.DateTimeFormat('bn-BD',{day:'numeric',month:'long'}).format(today)}</div></div>
          <button type="button" onClick={load} disabled={loading} style={{display:'inline-flex',alignItems:'center',gap:6}}><RefreshCw size={15}/>{loading?'লোড হচ্ছে':'রিফ্রেশ'}</button>
        </div>
        {loading && <p>আপনার স্মৃতিগুলো খোঁজা হচ্ছে…</p>}
        {!loading && error && <p role="alert">{error}</p>}
        {!loading && !error && memories.length === 0 && <div style={{textAlign:'center',padding:'34px 14px',border:'1px solid var(--border,#e5e7eb)',borderRadius:14}}>
          <Clock3 size={34} style={{margin:'0 auto 12px',opacity:.65}}/><h3>আজকের দিনে কোনো স্মৃতি পাওয়া যায়নি</h3><p style={{color:'var(--muted,#667085)'}}>আগের কোনো বছরে এই দিনে আপনার পোস্ট থাকলে এখানে দেখা যাবে।</p>
        </div>}
        {!loading && memories.map(post => <article key={post.id} style={{border:'1px solid var(--border,#e5e7eb)',borderRadius:14,padding:14,marginBottom:14}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',marginBottom:10}}><span style={{fontSize:13,color:'var(--muted,#667085)'}}><Clock3 size={13} style={{display:'inline',verticalAlign:'-2px',marginRight:5}}/>{yearsAgo(post)} · {dateLabel(post.created_at)}</span><span style={{fontSize:12,border:'1px solid var(--border,#e5e7eb)',borderRadius:20,padding:'3px 8px'}}>{post.visibility==='private'?'শুধু আমি':post.visibility==='followers'?'শুধু অনুসারী':'পাবলিক'}</span></div>
          {post.content && <p style={{whiteSpace:'pre-wrap',lineHeight:1.65,margin:'0 0 10px'}}>{post.content}</p>}
          {post.media_url && (post.media_type?.startsWith('image/') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(post.media_url)) ? <img src={post.media_url} alt="পুরোনো পোস্টের ছবি" style={{display:'block',width:'100%',maxHeight:420,objectFit:'contain',borderRadius:10,background:'#f3f4f6'}}/> : post.media_url ? <a href={post.media_url} target="_blank" rel="noreferrer"><ImageIcon size={15} style={{display:'inline',verticalAlign:'-2px'}}/> সংযুক্ত মিডিয়া খুলুন</a> : null}
        </article>)}
        {!loading && <p style={{fontSize:12,color:'var(--muted,#667085)',marginTop:18}}>এখানে শুধু আপনার নিজের পোস্ট দেখানো হয়। পোস্টের মূল গোপনীয়তা অপরিবর্তিত থাকে। সর্বোচ্চ সাম্প্রতিক ৫০০টি পোস্ট পরীক্ষা করা হয়।</p>}
      </div>
    </section>
  </div>
}
