import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Heart, MessageCircle, ImagePlus, LogIn, LogOut, ShieldCheck, Scale, Search, Globe2, Settings, X, UserRound, LockKeyhole } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type Profile = { id: string; display_name: string | null; username: string | null; avatar_url: string | null }
type Post = { id: string; user_id: string; content: string; media_url: string | null; created_at: string; profiles?: Profile; likes?: { user_id: string }[]; comments?: { id: string }[] }

export default function App() {
  const [session, setSession] = useState<any>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [content, setContent] = useState('')
  const [busy, setBusy] = useState(false)
  const [authMode, setAuthMode] = useState<'login'|'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [bio, setBio] = useState('')
  const [defaultVisibility, setDefaultVisibility] = useState<'public'|'followers'|'private'>(() => (localStorage.getItem('justice-ulm-visibility') as 'public'|'followers'|'private') || 'public')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => listener.subscription.unsubscribe()
  }, [])

  async function loadPosts() {
    if (!supabase) return
    const { data, error } = await supabase.from('posts')
      .select('id,user_id,content,media_url,created_at,profiles!posts_user_id_fkey(id,display_name,username,avatar_url),likes(user_id),comments(id)')
      .eq('visibility', 'public').order('created_at', { ascending: false }).limit(50)
    if (error) setNotice(error.message)
    else setPosts((data || []) as unknown as Post[])
  }
  useEffect(() => {
    if (!session || !supabase) return
    loadPosts()
    supabase.from('profiles').select('display_name,username,bio').eq('id', session.user.id).maybeSingle().then(({ data, error }) => {
      if (error) setNotice(error.message)
      if (data) { setDisplayName(data.display_name || ''); setUsername(data.username || ''); setBio(data.bio || '') }
    })
  }, [session])

  async function saveSettings(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !session) return
    setBusy(true); setNotice('')
    const { error } = await supabase.from('profiles').upsert({ id: session.user.id, display_name: displayName.trim() || null, username: username.trim().replace(/^@/, '') || null, bio: bio.trim() || null, updated_at: new Date().toISOString() })
    setBusy(false)
    if (error) setNotice(error.message)
    else { localStorage.setItem('justice-ulm-visibility', defaultVisibility); setNotice('আপনার সেটিংস সংরক্ষণ হয়েছে।'); setShowSettings(false) }
  }

  async function authenticate(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true); setNotice('')
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (result.error) setNotice(result.error.message)
    else if (authMode === 'signup') setNotice('অ্যাকাউন্ট তৈরির অনুরোধ সফল। ইমেইল যাচাই করতে হতে পারে।')
  }

  async function createPost(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !session || !content.trim()) return
    setBusy(true)
    const { error } = await supabase.from('posts').insert({ user_id: session.user.id, content: content.trim(), visibility: defaultVisibility })
    setBusy(false)
    if (error) setNotice(error.message)
    else { setContent(''); setNotice('পোস্ট প্রকাশিত হয়েছে।'); loadPosts() }
  }

  async function toggleLike(post: Post) {
    if (!supabase || !session) return
    const liked = (post.likes || []).some(x => x.user_id === session.user.id)
    const result = liked
      ? await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', session.user.id)
      : await supabase.from('likes').insert({ post_id: post.id, user_id: session.user.id })
    if (result.error) setNotice(result.error.message); else loadPosts()
  }

  async function uploadImage(file?: File) {
    if (!supabase || !session || !file) return
    if (!file.type.startsWith('image/')) { setNotice('শুধু ছবি আপলোড করা যাবে।'); return }
    if (file.size > 8 * 1024 * 1024) { setNotice('ছবির আকার ৮ MB-এর কম হতে হবে।'); return }
    setBusy(true)
    const path = `${session.user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const { error: uploadError } = await supabase.storage.from('post-media').upload(path, file)
    if (uploadError) { setBusy(false); setNotice(uploadError.message); return }
    const { data } = supabase.storage.from('post-media').getPublicUrl(path)
    const { error } = await supabase.from('posts').insert({ user_id: session.user.id, content: content.trim(), media_url: data.publicUrl, visibility: defaultVisibility })
    setBusy(false)
    if (error) setNotice(error.message); else { setContent(''); setNotice('ছবিসহ পোস্ট প্রকাশিত হয়েছে।'); loadPosts() }
  }

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark"><Scale size={23}/></span><span>Justice <b>ULM</b><small>Your Voice. Your Rights. Your Justice.</small></span></a>
      <div className="top-actions"><button className="icon-btn" aria-label="Search"><Search size={19}/></button><button className="lang"><Globe2 size={16}/> বাংলা / EN</button>
        {session && <button className="outline-btn settings-trigger" onClick={() => setShowSettings(true)}><Settings size={16}/> সেটিংস</button>}
        {session ? <button className="outline-btn" onClick={() => supabase?.auth.signOut()}><LogOut size={16}/> লগআউট</button> : <a className="outline-btn" href="#account"><LogIn size={16}/> লগইন</a>}
      </div>
    </header>
    <main className="layout">
      <aside className="left-panel">
        <div className="welcome"><div className="avatar big">J</div><h2>ন্যায়ের পক্ষে আপনার কণ্ঠ</h2><p>Share responsibly. Speak freely. Respect everyone.</p></div>
        <nav><a className="active" href="#feed">◉ <span>নিউজ ফিড</span></a><a href="#communities">◎ <span>কমিউনিটি</span></a><a href="#messages">✉ <span>মেসেজ</span></a><a href="#guidelines">⚖ <span>কমিউনিটি নীতিমালা</span></a></nav>
        <div className="safety"><ShieldCheck size={18}/><div><b>নিরাপদ প্ল্যাটফর্ম</b><p>অভিযোগ মানেই প্রমাণিত অপরাধ নয়। ব্যক্তিগত তথ্য প্রকাশ করবেন না।</p></div></div>
      </aside>
      <section className="feed" id="feed">
        <div className="hero"><div><span className="eyebrow">JUSTICE ULM SOCIAL NETWORK</span><h1>আপনার কথা বলুন।<br/><em>ন্যায়ের পাশে থাকুন।</em></h1><p>মতামত, অভিজ্ঞতা, ছবি ও তথ্য দায়িত্বশীলভাবে শেয়ার করুন।</p></div><div className="hero-icon"><Scale size={66}/></div></div>
        {!isSupabaseConfigured && <div className="notice warning">Supabase সংযোগের তথ্য সেট করা হয়নি। `.env.example` কপি করে `.env.local` তৈরি করুন এবং আপনার Publishable Key বসান।</div>}
        {notice && <div className="notice">{notice}</div>}
        {!session && <section className="auth-card" id="account"><div className="section-title"><h2>Justice-এ যোগ দিন</h2><span>নিরাপদ অ্যাকাউন্ট</span></div>
          <form onSubmit={authenticate}><input type="email" required placeholder="ইমেইল" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" required minLength={6} placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" value={password} onChange={e=>setPassword(e.target.value)}/><button className="primary" disabled={!isSupabaseConfigured || busy}>{busy?'অপেক্ষা করুন…':authMode==='login'?'লগইন':'অ্যাকাউন্ট তৈরি'}</button></form>
          <button className="text-btn" onClick={()=>setAuthMode(authMode==='login'?'signup':'login')}>{authMode==='login'?'নতুন অ্যাকাউন্ট খুলুন':'আগে অ্যাকাউন্ট আছে? লগইন করুন'}</button>
        </section>}
        {session && <form className="composer" onSubmit={createPost}><div className="avatar">{(session.user.email || 'J')[0].toUpperCase()}</div><div className="composer-body"><textarea placeholder="আপনার মতামত বা অভিজ্ঞতা লিখুন…" value={content} onChange={e=>setContent(e.target.value)} /><div className="composer-bottom"><label className="attach"><ImagePlus size={18}/> ছবি যোগ করুন<input type="file" accept="image/*" hidden onChange={e=>uploadImage(e.target.files?.[0])}/></label><label className="visibility-select"><LockKeyhole size={14}/><select value={defaultVisibility} onChange={e=>setDefaultVisibility(e.target.value as 'public'|'followers'|'private')} aria-label="পোস্টের গোপনীয়তা"><option value="public">পাবলিক</option><option value="followers">শুধু অনুসারী</option><option value="private">শুধু আমি</option></select></label><button className="primary" disabled={busy || !content.trim()}>পোস্ট করুন</button></div></div></form>}
        <div className="section-title feed-title"><h2>সর্বশেষ পোস্ট</h2><span>{session?'সাম্প্রতিক ৫০টি পোস্ট':'সাইন ইন করলে ফিড দেখতে পারবেন'}</span></div>
        {session && posts.map(post=><article className="post" key={post.id}><div className="post-head"><div className="avatar">{(post.profiles?.display_name || post.profiles?.username || 'J')[0].toUpperCase()}</div><div><b>{post.profiles?.display_name || post.profiles?.username || 'Justice Member'}</b><small>{new Date(post.created_at).toLocaleString('bn-BD')}</small></div><span className="public-tag">পাবলিক</span></div><p className="post-content">{post.content}</p>{post.media_url && <img className="post-image" src={post.media_url} alt="Post attachment"/>}<div className="post-actions"><button onClick={()=>toggleLike(post)}><Heart size={17}/> {post.likes?.length || 0} লাইক</button><button><MessageCircle size={17}/> {post.comments?.length || 0} মন্তব্য</button></div></article>)}
        {session && posts.length===0 && <div className="empty">এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি আপনিই করুন।</div>}
        <div className="guidelines" id="guidelines"><ShieldCheck size={20}/><div><b>দায়িত্বশীলভাবে শেয়ার করুন</b><p>অপ্রমাণিত অভিযোগকে সত্য হিসেবে উপস্থাপন করবেন না। কারও ঠিকানা, ফোন নম্বর বা ব্যক্তিগত নথি অনুমতি ছাড়া প্রকাশ করবেন না। হুমকি, হয়রানি ও ঘৃণামূলক বক্তব্য গ্রহণযোগ্য নয়।</p></div></div>
      </section>
      <aside className="right-panel"><div className="side-card"><h3>Justice ULM</h3><p>একটি কমিউনিটি-ভিত্তিক সামাজিক যোগাযোগমাধ্যম।</p><div className="stat"><b>01</b><span>নিরাপত্তা আগে</span></div><div className="stat"><b>02</b><span>সবার মত প্রকাশের অধিকার</span></div><div className="stat"><b>03</b><span>তথ্য যাচাই ও দায়িত্বশীলতা</span></div></div><div className="side-card"><h3>কমিউনিটি</h3><p>কমিউনিটি ফিচার পরবর্তী সংস্করণে যুক্ত হবে।</p></div><div className="side-card"><h3>সার্ভিস অবস্থা</h3><p className="status-line"><i/> ওয়েব অ্যাপ প্রোটোটাইপ</p><p className="muted">মেসেজিং, ভিডিও, লাইভ ও রিপোর্টিং এখনো চালু নয়।</p></div></aside>
    </main>
    {showSettings && session && <div className="modal-backdrop" onClick={() => setShowSettings(false)}><section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e => e.stopPropagation()}><div className="settings-heading"><div><span className="eyebrow-dark">JUSTICE ULM ACCOUNT</span><h2 id="settings-title"><Settings size={20}/> অ্যাকাউন্ট সেটিংস</h2></div><button className="close-btn" onClick={() => setShowSettings(false)} aria-label="বন্ধ করুন"><X size={20}/></button></div><form onSubmit={saveSettings}><label>আপনার নাম<input value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={80} placeholder="যে নামে পরিচিত হতে চান"/></label><label>ইউজারনেম<input value={username} onChange={e=>setUsername(e.target.value.replace(/[^a-zA-Z0-9_.]/g, ''))} maxLength={30} placeholder="যেমন: milon_islam"/><small>ইংরেজি অক্ষর, সংখ্যা, আন্ডারস্কোর ও ডট ব্যবহার করুন।</small></label><label>নিজের পরিচিতি<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={250} placeholder="আপনার সম্পর্কে সংক্ষেপে লিখুন"/></label><div className="settings-note"><LockKeyhole size={17}/><div><b>পোস্টের ডিফল্ট গোপনীয়তা</b><p>নতুন পোস্টের জন্য কারা দেখতে পারবেন তা বেছে নিন।</p></div></div><select className="settings-visibility" value={defaultVisibility} onChange={e=>setDefaultVisibility(e.target.value as 'public'|'followers'|'private')}><option value="public">পাবলিক: সবাই দেখতে পারবেন</option><option value="followers">শুধু অনুসারী</option><option value="private">শুধু আমি</option></select><div className="settings-actions"><button type="button" className="cancel-btn" onClick={() => setShowSettings(false)}>বাতিল</button><button className="primary" disabled={busy}>{busy?'সংরক্ষণ হচ্ছে…':'পরিবর্তন সংরক্ষণ করুন'}</button></div></form></section></div>}
    <footer>© {new Date().getFullYear()} Justice ULM · Your Voice. Your Rights. Your Justice.</footer>
  </div>
}
