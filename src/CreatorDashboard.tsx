import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BarChart3, Users, FileText, Heart, MessageCircle, Eye, Download, Trash2, ExternalLink, Wallet, RefreshCw, Share2 } from 'lucide-react'
import { supabase } from './lib/supabase'
import CreatorWallet from './CreatorWallet'

type CreatorPost = { id:string; content:string; media_url:string|null; media_type:string|null; visibility:'public'|'followers'|'private'; created_at:string }
type Tab = 'overview'|'content'|'analytics'|'audience'|'monetization'

export default function CreatorDashboard({userId,onClose,onNotice}:{userId:string;onClose:()=>void;onNotice:(s:string)=>void}) {
 const [tab,setTab]=useState<Tab>('overview')
 const [posts,setPosts]=useState<CreatorPost[]>([])
 const [likes,setLikes]=useState<Record<string,number>>({})
 const [comments,setComments]=useState<Record<string,number>>({})
 const [shares,setShares]=useState<Record<string,number>>({})
 const [views,setViews]=useState<Record<string,number>>({})
 const [followerGrowth,setFollowerGrowth]=useState({days7:0,days30:0})
 const [followers,setFollowers]=useState(0),[following,setFollowing]=useState(0)
 const [monetization,setMonetization]=useState<{followers:number;watch_hours_30d:number;eligible:boolean;application:any}|null>(null)
 const [applying,setApplying]=useState(false)
 const [followerNames,setFollowerNames]=useState<{id:string;display_name:string|null;username:string|null;avatar_url:string|null}[]>([])
 const [loading,setLoading]=useState(true),[filter,setFilter]=useState<'all'|'public'|'followers'|'private'>('all')
 const [search,setSearch]=useState('')
 const [range,setRange]=useState<7|30>(7)

 async function openCreatorMedia(postId:string,mediaUrl?:string|null){
  if(!supabase)return
  if(mediaUrl&&/^https?:\/\//i.test(mediaUrl)&&!mediaUrl.includes('/storage/v1/object/')){window.open(mediaUrl,'_blank','noopener,noreferrer');return}
  const popup=window.open('about:blank','_blank');if(popup)popup.opener=null
  try{
   const {data,error}=await supabase.functions.invoke('drive-storage',{body:{action:'media_ticket',post_id:postId}})
   if(error||!data?.success||!data?.mediaUrl)throw new Error(data?.error||error?.message||'মিডিয়া লিংক তৈরি করা যায়নি।')
   if(popup)popup.location.href=data.mediaUrl
   else onNotice('পপ-আপ বন্ধ আছে। আবার Media খুলুন।')
  }catch(error:any){popup?.close();onNotice(error?.message||'মিডিয়া খোলা যায়নি।')}
 }
 async function load(){
  if(!supabase)return
  setLoading(true)
  const [p,fr,fg,ms]=await Promise.all([
   supabase.from('posts').select('id,content,media_url,media_type,visibility,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(200),
   supabase.from('follows').select('follower_id,created_at').eq('following_id',userId),
   supabase.from('follows').select('following_id').eq('follower_id',userId),
   supabase.rpc('get_creator_monetization_status')
  ])
  if(p.error)onNotice(p.error.message)
  const rows=(p.data||[]) as CreatorPost[];setPosts(rows)
  if(rows.length){const {data:viewRows,error:viewError}=await supabase.rpc('get_post_view_counts',{p_post_ids:rows.map(x=>x.id)});if(viewError)onNotice(viewError.message);const vm:Record<string,number>={};(viewRows||[]).forEach((x:any)=>vm[x.post_id]=Number(x.view_count||0));setViews(vm)}else setViews({})
  setFollowers(fr.data?.length||0);setFollowing(fg.data?.length||0)
  const now=Date.now();setFollowerGrowth({days7:(fr.data||[]).filter((x:any)=>now-new Date(x.created_at).getTime()<=7*86400000).length,days30:(fr.data||[]).filter((x:any)=>now-new Date(x.created_at).getTime()<=30*86400000).length})
  if(ms.data)setMonetization(ms.data as any)
  if(fr.data?.length){
   const ids=fr.data.map(x=>x.follower_id)
   const {data}=await supabase.from('profiles').select('id,display_name,username,avatar_url').in('id',ids).limit(100)
   setFollowerNames(data||[])
  } else setFollowerNames([])
  if(rows.length){
   const ids=rows.map(x=>x.id)
   const [l,c,sh]=await Promise.all([
    supabase.from('likes').select('post_id').in('post_id',ids),
    supabase.from('comments').select('post_id').in('post_id',ids),
    supabase.from('posts').select('shared_post_id').in('shared_post_id',ids).eq('visibility','public').is('archived_at',null).is('trashed_at',null)
   ])
   const lc:Record<string,number>={},cc:Record<string,number>={},sc:Record<string,number>={}
   ;(l.data||[]).forEach(x=>lc[x.post_id]=(lc[x.post_id]||0)+1)
   ;(c.data||[]).forEach(x=>cc[x.post_id]=(cc[x.post_id]||0)+1)
   ;(sh.data||[]).forEach(x=>{if(x.shared_post_id)sc[x.shared_post_id]=(sc[x.shared_post_id]||0)+1})
   setLikes(lc);setComments(cc);setShares(sc)
  }else{setLikes({});setComments({});setShares({})}
  setLoading(false)
 }
 useEffect(()=>{load()},[userId])
 useEffect(()=>{if(!posts.length)return;const refreshDashboard=async()=>{if(!supabase)return;const [viewResult,monetizationResult]=await Promise.all([supabase.rpc('get_post_view_counts',{p_post_ids:posts.map(p=>p.id)}),supabase.rpc('get_creator_monetization_status')]);if(viewResult.error)onNotice(viewResult.error.message);else{const next:Record<string,number>={};(viewResult.data||[]).forEach((x:any)=>next[x.post_id]=Number(x.view_count||0));setViews(next)}if(monetizationResult.error)onNotice(monetizationResult.error.message);else if(monetizationResult.data)setMonetization(monetizationResult.data as any)};const timer=window.setInterval(()=>{void refreshDashboard()},3*60*60*1000);return()=>window.clearInterval(timer)},[posts,userId])
 const totals=useMemo(()=>{const likesTotal=Object.values(likes).reduce((a,b)=>a+b,0),commentsTotal=Object.values(comments).reduce((a,b)=>a+b,0),sharesTotal=Object.values(shares).reduce((a,b)=>a+b,0),viewsTotal=Object.values(views).reduce((a,b)=>a+b,0);return {likes:likesTotal,comments:commentsTotal,shares:sharesTotal,views:viewsTotal,engagementRate:viewsTotal?((likesTotal+commentsTotal+sharesTotal)/viewsTotal)*100:0}},[likes,comments,shares,views])
 const filtered=posts.filter(p=>(filter==='all'||p.visibility===filter)&&p.content.toLowerCase().includes(search.toLowerCase()))
 const trend=useMemo(()=>Array.from({length:range},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(range-1-i));return {label:d.toLocaleDateString(undefined,{day:'numeric',month:'short'}),count:posts.filter(p=>{const x=new Date(p.created_at);return x.toDateString()===d.toDateString()}).length}}),[posts,range])
 const maxTrend=Math.max(1,...trend.map(x=>x.count))
 const topPosts=[...posts].sort((a,b)=>(likes[b.id]||0)+(comments[b.id]||0)+(shares[b.id]||0)-(likes[a.id]||0)-(comments[a.id]||0)-(shares[a.id]||0)).slice(0,5)
 async function changeVisibility(id:string,value:'public'|'followers'|'private'){
  if(!supabase)return
  const {error}=await supabase.from('posts').update({visibility:value}).eq('id',id).eq('user_id',userId)
  if(error)onNotice(error.message);else{setPosts(old=>old.map(p=>p.id===id?{...p,visibility:value}:p));onNotice('পোস্টের গোপনীয়তা আপডেট হয়েছে।')}
 }
 async function removePost(id:string){
  if(!supabase||!window.confirm('এই পোস্টটি স্থায়ীভাবে মুছে ফেলবেন?'))return
  const {error}=await supabase.from('posts').delete().eq('id',id).eq('user_id',userId)
  if(error)onNotice(error.message);else{setPosts(old=>old.filter(p=>p.id!==id));onNotice('পোস্ট মুছে ফেলা হয়েছে।')}
 }
 function exportCsv(){
  const header=['Post ID','Content','Visibility','Created at','Views','Reactions','Comments','Shares']
  const lines=posts.map(p=>[p.id,p.content,p.visibility,p.created_at,views[p.id]||0,likes[p.id]||0,comments[p.id]||0,shares[p.id]||0].map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(','))
  const blob=new Blob(['\ufeff'+[header.join(','),...lines].join('\n')],{type:'text/csv;charset=utf-8'})
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='justice-ulm-creator-report.csv';a.click();URL.revokeObjectURL(url)
 }
 const tabs:[Tab,string,any][]=[['overview','ওভারভিউ',BarChart3],['content','কনটেন্ট',FileText],['analytics','অ্যানালিটিক্স',Eye],['audience','অডিয়েন্স',Users],['monetization','আয় ও মনিটাইজেশন',Wallet]]
 return <div className="creator-backdrop"><section className="creator-dashboard" role="dialog" aria-modal="true" aria-labelledby="creator-title">
  <header className="creator-head"><button className="creator-back" onClick={onClose}><ArrowLeft size={18}/> ফিরে যান</button><div><small>JUSTICE ULM STUDIO</small><h2 id="creator-title">Creator Dashboard</h2></div><button className="creator-refresh" onClick={load} disabled={loading}><RefreshCw size={17}/></button></header>
  <nav className="creator-tabs">{tabs.map(([key,label,Icon])=><button key={key} className={tab===key?'active':''} onClick={()=>setTab(key)}><Icon size={16}/>{label}</button>)}</nav>
  <div className="creator-body">
   {loading?<div className="creator-loading">আপনার ডেটা লোড হচ্ছে…</div>:<>
   {tab==='overview'&&<><div className="creator-welcome"><div><h3>আপনার ক্রিয়েটর পারফরম্যান্স</h3><p>আপনার পোস্ট, এনগেজমেন্ট ও অডিয়েন্সের সারসংক্ষেপ।</p></div><button onClick={exportCsv}><Download size={16}/> রিপোর্ট ডাউনলোড</button></div><div className="creator-stat-grid">
    <article><FileText/><span>মোট পোস্ট</span><strong>{posts.length}</strong></article><article><Heart/><span>মোট রিঅ্যাকশন</span><strong>{totals.likes}</strong></article><article><MessageCircle/><span>মোট মন্তব্য</span><strong>{totals.comments}</strong></article><article><Eye/><span>মোট ভিউ</span><strong>{totals.views}</strong></article><article><Users/><span>ফলোয়ার</span><strong>{followers}</strong></article><article><Share2/><span>মোট শেয়ার</span><strong>{totals.shares}</strong></article><article><BarChart3/><span>এনগেজমেন্ট রেট</span><strong>{totals.engagementRate.toFixed(1)}%</strong></article><article><Users/><span>নতুন ফলোয়ার (৩০ দিন)</span><strong>{followerGrowth.days30}</strong></article><article><Eye/><span>ভিডিও ওয়াচ টাইম (৩০ দিন)</span><strong>{monetization?.watch_hours_30d ?? 0} ঘণ্টা</strong></article>
   </div><div className="creator-two-col"><section className="creator-panel"><h3>সাম্প্রতিক পোস্ট কার্যক্রম</h3><div className="creator-bars">{trend.map(x=><div className="creator-bar-col" key={x.label}><b>{x.count}</b><div className="creator-bar-track"><i style={{height:(x.count/maxTrend*100)+'%'}}/></div><small>{x.label}</small></div>)}</div><p className="creator-note">প্রতিদিন প্রকাশিত পোস্টের সংখ্যা।</p></section><section className="creator-panel"><h3>সেরা পারফর্ম করা পোস্ট</h3>{topPosts.length?topPosts.map(p=><div className="creator-top-post" key={p.id}><span>{p.content||'মিডিয়া পোস্ট'}</span><b><Heart size={13}/>{likes[p.id]||0} · <MessageCircle size={13}/>{comments[p.id]||0} · <Share2 size={13}/>{shares[p.id]||0}</b></div>):<p className="creator-note">এখনো কোনো পোস্ট নেই।</p>}</section></div></>}
   {tab==='content'&&<><div className="creator-welcome"><div><h3>কনটেন্ট ম্যানেজার</h3><p>নিজের পোস্ট খুঁজুন, গোপনীয়তা পরিবর্তন করুন অথবা মুছুন।</p></div><button onClick={exportCsv}><Download size={16}/> CSV</button></div><div className="creator-filters"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="পোস্ট খুঁজুন…"/><select value={filter} onChange={e=>setFilter(e.target.value as any)}><option value="all">সব পোস্ট</option><option value="public">পাবলিক</option><option value="followers">ফলোয়ার</option><option value="private">শুধু আমি</option></select></div>{filtered.map(p=><article className="creator-post-row" key={p.id}><div className="creator-post-main"><p>{p.content||'মিডিয়া পোস্ট'}</p><small>{new Date(p.created_at).toLocaleString()}</small><div className="creator-post-metrics"><span><Eye size={14}/>{views[p.id]||0}</span><span><Heart size={14}/>{likes[p.id]||0}</span><span><MessageCircle size={14}/>{comments[p.id]||0}</span><span><Share2 size={14}/>{shares[p.id]||0}</span></div></div><div className="creator-post-actions"><select aria-label="পোস্টের গোপনীয়তা" value={p.visibility} onChange={e=>changeVisibility(p.id,e.target.value as any)}><option value="public">পাবলিক</option><option value="followers">ফলোয়ার</option><option value="private">শুধু আমি</option></select>{p.media_url&&<button type="button" className="creator-media-open" onClick={()=>void openCreatorMedia(p.id,p.media_url)} aria-label="মিডিয়া খুলুন"><ExternalLink size={16}/></button>}<button className="creator-delete" onClick={()=>removePost(p.id)} aria-label="পোস্ট মুছুন"><Trash2 size={16}/></button></div></article>)}{!filtered.length&&<p className="creator-note">কোনো পোস্ট পাওয়া যায়নি।</p>}</>}
   {tab==='analytics'&&<><div className="creator-welcome"><div><h3>অ্যানালিটিক্স</h3><p>পোস্ট ও এনগেজমেন্টের পরিমাপযোগ্য তথ্য।</p></div><select value={range} onChange={e=>setRange(Number(e.target.value) as 7|30)}><option value={7}>শেষ ৭ দিন</option><option value={30}>শেষ ৩০ দিন</option></select></div><div className="creator-stat-grid"><article><Eye/><span>মোট ভিউ</span><strong>{totals.views}</strong></article><article><Heart/><span>মোট রিঅ্যাকশন</span><strong>{totals.likes}</strong></article><article><MessageCircle/><span>মোট মন্তব্য</span><strong>{totals.comments}</strong></article><article><Users/><span>ফলোয়ার</span><strong>{followers}</strong></article><article><Users/><span>আপনি যাদের ফলো করেন</span><strong>{following}</strong></article><article><Share2/><span>মোট শেয়ার</span><strong>{totals.shares}</strong></article><article><BarChart3/><span>এনগেজমেন্ট রেট</span><strong>{totals.engagementRate.toFixed(1)}%</strong></article><article><Eye/><span>৩০ দিনের ওয়াচ টাইম</span><strong>{monetization?.watch_hours_30d ?? 0} ঘণ্টা</strong></article><article><Users/><span>নতুন ফলোয়ার (৭ দিন)</span><strong>{followerGrowth.days7}</strong></article><article><Users/><span>নতুন ফলোয়ার (৩০ দিন)</span><strong>{followerGrowth.days30}</strong></article></div><section className="creator-panel"><h3>পোস্ট প্রকাশের প্রবণতা</h3><div className="creator-bars analytics-bars">{trend.map(x=><div className="creator-bar-col" key={x.label}><b>{x.count}</b><div className="creator-bar-track"><i style={{height:(x.count/maxTrend*100)+'%'}}/></div><small>{x.label}</small></div>)}</div></section><p className="creator-note">ভিউ, রিঅ্যাকশন, কমেন্ট, পাবলিক শেয়ার এবং ফলোয়ার বৃদ্ধির অ্যানালিটিক্স দেখানো হচ্ছে। এনগেজমেন্ট রেট = (রিঅ্যাকশন + কমেন্ট + পাবলিক শেয়ার) ÷ ভিউ × ১০০। এটি নিজে থেকে নগদ আয় নয়; মনিটাইজেশন যোগ্যতা সার্ভারের নির্ধারিত শর্ত অনুযায়ী যাচাই হয়।</p></>}
   {tab==='audience'&&<><div className="creator-stat-grid"><article><Users/><span>মোট ফলোয়ার</span><strong>{followers}</strong></article><article><Users/><span>ফলো করছেন</span><strong>{following}</strong></article></div><section className="creator-panel"><h3>সাম্প্রতিক ফলোয়ার</h3>{followerNames.length?followerNames.map(p=><div className="creator-audience-row" key={p.id}>{p.avatar_url?<img src={p.avatar_url} alt=""/>:<span className="creator-avatar">{(p.display_name||p.username||'U').slice(0,1)}</span>}<div><b>{p.display_name||p.username||'Justice ULM Member'}</b><small>@{p.username||'member'}</small></div></div>):<p className="creator-note">এখনো কোনো ফলোয়ার পাওয়া যায়নি।</p>}</section></>}
   {tab==='monetization'&&<><style>{`
.creator-monetization{position:relative;overflow:hidden!important;border:1px solid rgba(99,102,241,.28)!important;border-radius:22px!important;padding:22px!important;background:radial-gradient(ellipse at 100% 0%,rgba(124,58,237,.18),transparent 42%),linear-gradient(145deg,#10172d 0%,#172554 48%,#111827 100%)!important;color:#f8fafc!important;box-shadow:0 18px 42px rgba(15,23,42,.24),inset 0 1px 0 rgba(255,255,255,.12)!important}
.creator-monetization h3,.creator-monetization p,.creator-monetization small,.creator-monetization span{color:inherit}
.creator-monetization h3{font-size:23px;letter-spacing:-.4px;margin:10px 0}
.creator-monetization>p{color:#cbd5e1!important;line-height:1.65}
.creator-monetization .creator-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:11px;margin:18px 0}
.creator-monetization .creator-stat-grid article{background:linear-gradient(145deg,rgba(255,255,255,.14),rgba(255,255,255,.055));border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:15px;box-shadow:0 8px 18px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.12);min-width:0}
.creator-monetization .creator-stat-grid article span{display:block;color:#cbd5e1;font-size:12px}
.creator-monetization .creator-stat-grid article strong{display:block;color:#fff;font-size:19px;margin-top:7px;overflow-wrap:anywhere}
.creator-monetization .creator-stat-grid article svg{color:#a5b4fc}
.creator-monetization .creator-progress{display:grid;gap:9px;padding:16px;background:rgba(2,6,23,.3);border:1px solid rgba(255,255,255,.12);border-radius:16px}
.creator-monetization .creator-progress>div{display:flex;justify-content:space-between;gap:8px;color:#e2e8f0;font-size:13px}
.creator-monetization progress{width:100%;height:11px;accent-color:#a78bfa}
.creator-monetization button{border:1px solid rgba(255,255,255,.25)!important;border-radius:13px!important;padding:13px 18px!important;background:linear-gradient(135deg,#8b5cf6,#2563eb)!important;color:white!important;font-weight:800!important;box-shadow:0 8px 20px rgba(79,70,229,.32),inset 0 1px 0 rgba(255,255,255,.25)!important;transition:transform .18s,filter .18s}
.creator-monetization button:hover{transform:translateY(-2px);filter:brightness(1.1)}
.creator-monetization button:active{transform:translateY(1px) scale(.985)}
.creator-monetization>small{display:block;margin-top:15px;padding:13px;border-radius:13px;background:rgba(2,6,23,.28);color:#cbd5e1!important;line-height:1.65}
.creator-monetization .monetization-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin:18px 0}
.creator-monetization .monetization-step{padding:13px;border-radius:15px;background:linear-gradient(145deg,rgba(255,255,255,.13),rgba(255,255,255,.045));border:1px solid rgba(255,255,255,.12);box-shadow:0 7px 16px rgba(0,0,0,.14)}
.creator-monetization .monetization-step b{display:block;color:#fff;font-size:13px;margin:7px 0 4px}
.creator-monetization .monetization-step span{display:block;color:#cbd5e1;font-size:11px;line-height:1.5}
.creator-monetization .monetization-step i{display:inline-grid;place-items:center;width:27px;height:27px;border-radius:9px;background:linear-gradient(135deg,#7c3aed,#2563eb);font-style:normal;font-weight:800}
@media(max-width:560px){.creator-monetization{padding:15px!important;border-radius:17px!important}.creator-monetization h3{font-size:20px}}
`}</style><section className="creator-panel creator-monetization"><Wallet size={32}/><h3>JUSTICE ULM · Earning & Monetization</h3><p>ক্রিয়েটর যোগ্যতা, আয়ের হিসাব, পেমেন্ট যাচাই এবং উত্তোলন একই জায়গা থেকে পরিচালনা করুন।</p><div className="monetization-steps"><div className="monetization-step"><i>01</i><b>যোগ্যতা পূরণ</b><span>ফলোয়ার ও বৈধ পাবলিক ভিডিও ওয়াচ-টাইমের শর্ত পূরণ করুন।</span></div><div className="monetization-step"><i>02</i><b>আবেদন ও পর্যালোচনা</b><span>আবেদন জমা দিন। অনুমোদিত Admin সিদ্ধান্ত জানাবেন।</span></div><div className="monetization-step"><i>03</i><b>আয় সংগ্রহ</b><span>যাচাইকৃত বিজ্ঞাপন আয়ের অংশ ওয়ালেটে যোগ হবে।</span></div><div className="monetization-step"><i>04</i><b>পেমেন্ট ও উত্তোলন</b><span>KYC ও পেমেন্ট তথ্য যাচাইয়ের পর উত্তোলনের আবেদন করুন।</span></div></div><p>যোগ্যতার হিসাব প্রতিদিনের চলমান শেষ ৩০ দিনের বৈধ পাবলিক ভিডিও ওয়াচ টাইম দিয়ে করা হয়। নিজের ভিডিও দেখা গণনা হয় না।</p><div className="creator-stat-grid"><article><Users/><span>ফলোয়ার</span><strong>{monetization?.followers ?? followers} / ১,০০০</strong></article><article><Eye/><span>শেষ ৩০ দিনের ওয়াচ টাইম</span><strong>{monetization?.watch_hours_30d ?? 0} / ১০০ ঘণ্টা</strong></article><article><Heart/><span>মোট রিঅ্যাকশন</span><strong>{totals.likes}</strong></article><article><MessageCircle/><span>মোট মন্তব্য</span><strong>{totals.comments}</strong></article></div><div className="creator-progress"><div><span>ফলোয়ার অগ্রগতি</span><b>{Math.min(100,Math.round(((monetization?.followers ?? followers)/1000)*100))}%</b></div><progress max="100" value={Math.min(100,((monetization?.followers ?? followers)/1000)*100)}/><div><span>ওয়াচ টাইম অগ্রগতি</span><b>{Math.min(100,Math.round(((monetization?.watch_hours_30d ?? 0)/100)*100))}%</b></div><progress max="100" value={Math.min(100,((monetization?.watch_hours_30d ?? 0)/100)*100)}/></div>{monetization?.application?.status==='pending_review'?<p className="creator-note">আপনার মনিটাইজেশন আবেদন পর্যালোচনার অপেক্ষায় আছে।</p>:monetization?.application?.status==='approved'?<p className="creator-note">আপনার আবেদন অনুমোদিত হয়েছে। পেমেন্ট/আয়ের উৎস সক্রিয়করণ এখনো আলাদাভাবে সম্পন্ন করতে হবে।</p>:monetization?.application?.status==='rejected'?<p className="creator-note">আগের আবেদনটি অনুমোদিত হয়নি। যোগ্যতার শর্ত পূরণ থাকলে আবার আবেদন করতে পারবেন.</p>:<button disabled={!monetization?.eligible||applying} onClick={async()=>{if(!supabase)return;setApplying(true);const {data,error}=await supabase.rpc('apply_for_creator_monetization');setApplying(false);if(error){onNotice(error.message);return}setMonetization(old=>old?{...old,application:data}:old);onNotice('মনিটাইজেশন আবেদন জমা হয়েছে।')}}>{applying?'আবেদন জমা হচ্ছে…':'মনিটাইজেশনের জন্য আবেদন করুন'}</button>}<small>রিঅ্যাকশন ও মন্তব্য আপনার এনগেজমেন্ট রিপোর্টে যুক্ত হবে, তবে এগুলো নিজে থেকে নগদ আয় নয় এবং যোগ্যতার শর্তের বিকল্পও নয়। অর্থপ্রদান শুরু হবে কেবল আবেদন অনুমোদন, আয়ের উৎস ও পেমেন্ট ব্যবস্থা চালু হলে। ভিডিও ওয়াচ টাইম সার্ভার-টাইমযুক্ত সেশন দিয়ে যাচাই হয়; একই দর্শক-ভিডিও জুটির জন্য দিনে সর্বোচ্চ ১ ঘণ্টা গণনা করা হয়।</small></section><CreatorWallet userId={userId} onNotice={onNotice}/></>}
   </>}
  </div>
 </section></div>
}
