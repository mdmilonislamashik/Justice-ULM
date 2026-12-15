import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Bookmark, CalendarDays, Check, Clock, MapPin, Plus, RefreshCw, Users, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type Section = 'Pages' | 'Saved' | 'Birthdays' | 'Events'
type Props = { section: Section; userId: string; onClose: () => void; onNotice: (message: string) => void }
type Page = { id:string; name:string; slug:string; category:string; description:string; follower_count:number; is_following:boolean; my_role:string|null }
type EventItem = { id:string; title:string; description:string; location:string; starts_at:string; ends_at:string|null; organizer_user_id:string; going_count:number; my_response:string|null }
type SavedItem = { id:string; collection_name:string; created_at:string; post:any }

export default function CommunityModules({ section, userId, onClose, onNotice }: Props) {
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [pages,setPages]=useState<Page[]>([])
  const [saved,setSaved]=useState<SavedItem[]>([])
  const [birthdays,setBirthdays]=useState<any[]>([])
  const [mine,setMine]=useState<any>(null)
  const [events,setEvents]=useState<EventItem[]>([])
  const [selectedPage,setSelectedPage]=useState<Page|null>(null)
  const [pagePosts,setPagePosts]=useState<any[]>([])
  const [pageName,setPageName]=useState('')
  const [pageCategory,setPageCategory]=useState('Community')
  const [pageDescription,setPageDescription]=useState('')
  const [birthdayDate,setBirthdayDate]=useState('')
  const [birthdayVisibility,setBirthdayVisibility]=useState('friends')
  const [eventTitle,setEventTitle]=useState('')
  const [eventDescription,setEventDescription]=useState('')
  const [eventLocation,setEventLocation]=useState('')
  const [eventStarts,setEventStarts]=useState('')
  const [eventEnds,setEventEnds]=useState('')

  const call = useCallback(async (action:string, extra:Record<string,unknown>={}) => {
    if (!supabase) throw new Error('সার্ভার সংযোগ পাওয়া যায়নি।')
    const {data,error:invokeError}=await supabase.functions.invoke('social-modules-api',{body:{action,...extra}})
    if(invokeError || !data?.success) throw new Error(data?.error || invokeError?.message || 'অনুরোধ সম্পন্ন হয়নি।')
    return data
  },[])

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      if(section==='Pages') { const d=await call('list_pages'); setPages(d.pages||[]) }
      if(section==='Saved') { const d=await call('list_saved_posts'); setSaved(d.saved||[]) }
      if(section==='Birthdays') { const d=await call('list_birthdays'); setBirthdays(d.birthdays||[]); setMine(d.mine||null); setBirthdayDate(d.mine?.birthday_date||''); setBirthdayVisibility(d.mine?.birthday_visibility||'friends') }
      if(section==='Events') { const d=await call('list_events'); setEvents(d.events||[]) }
    } catch(e:any) { setError(e?.message||'তথ্য লোড করা যায়নি।') }
    finally { setLoading(false) }
  },[section,call])
  useEffect(()=>{void load()},[load])

  async function run(action:string,extra:Record<string,unknown>={},success?:string) {
    setBusy(true)
    try { await call(action,extra); if(success) onNotice(success); await load() }
    catch(e:any) { onNotice(e?.message||'কাজটি সম্পন্ন হয়নি।') }
    finally { setBusy(false) }
  }

  async function createPage(e:FormEvent) {
    e.preventDefault()
    if(!pageName.trim()) return
    setBusy(true)
    try { await call('create_page',{name:pageName,category:pageCategory,description:pageDescription}); setPageName('');setPageDescription('');onNotice('আপনার Page তৈরি হয়েছে।');await load() }
    catch(e:any){onNotice(e?.message||'Page তৈরি করা যায়নি।')}
    finally{setBusy(false)}
  }
  async function openPage(page:Page) {
    setSelectedPage(page);setPagePosts([])
    try {const d=await call('list_page_posts',{page_id:page.id});setPagePosts(d.posts||[])}
    catch(e:any){onNotice(e?.message||'Page পোস্ট লোড করা যায়নি।')}
  }
  async function publishPagePost(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form=new FormData(e.currentTarget); const content=String(form.get('content')||'')
    if(!selectedPage || !content.trim())return
    await run('publish_page_post',{page_id:selectedPage.id,content},'Page-এ পোস্ট প্রকাশিত হয়েছে।')
    const d=await call('list_page_posts',{page_id:selectedPage.id});setPagePosts(d.posts||[])
  }
  async function createEvent(e:FormEvent) {
    e.preventDefault()
    if(!eventTitle.trim()||!eventStarts)return
    await run('create_event',{title:eventTitle,description:eventDescription,location:eventLocation,starts_at:new Date(eventStarts).toISOString(),ends_at:eventEnds?new Date(eventEnds).toISOString():null,visibility:'public'},'ইভেন্ট তৈরি হয়েছে।')
    setEventTitle('');setEventDescription('');setEventLocation('');setEventStarts('');setEventEnds('')
  }

  const titleMap:Record<Section,string>={Pages:'Pages',Saved:'Saved Posts',Birthdays:'Birthdays',Events:'Events'}
  const subMap:Record<Section,string>={Pages:'Create and manage community Pages',Saved:'Your privately saved posts',Birthdays:'Upcoming birthdays shared with you',Events:'Discover and organize community events'}
  const panelStyle:React.CSSProperties={maxWidth:1050,margin:'0 auto',padding:'22px 14px 40px',color:'#eaf1ff'}
  const cardStyle:React.CSSProperties={border:'1px solid #ffffff22',borderRadius:20,background:'linear-gradient(145deg,#1e2c48,#101a2c)',padding:18,boxShadow:'0 12px 28px #02061766'}
  const actionStyle:React.CSSProperties={border:'1px solid #8ba5ca66',borderRadius:12,padding:'10px 14px',background:'linear-gradient(145deg,#334b73,#1b2d4a)',color:'#fff',fontWeight:700,cursor:'pointer'}
  const fieldStyle:React.CSSProperties={width:'100%',boxSizing:'border-box',border:'1px solid #64748b',borderRadius:11,padding:11,background:'#0c1628',color:'#fff',font:'inherit'}
  const dateLabel=(value:string)=>new Date(value).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})
  return <main style={{minHeight:'100vh',background:'radial-gradient(ellipse at top,#263d67,#0b1220 68%)'}}><div style={panelStyle}>
    <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,marginBottom:22}}>
      <div style={{display:'flex',alignItems:'center',gap:12}}><div style={{width:46,height:46,borderRadius:15,display:'grid',placeItems:'center',background:'linear-gradient(145deg,#8b5cf6,#0891b2)',boxShadow:'0 8px 20px #0008'}}>{section==='Pages'?<Users/>:section==='Saved'?<Bookmark/>:section==='Birthdays'?<CalendarDays/>:<MapPin/>}</div><div><h1 style={{fontSize:23,margin:0}}>{titleMap[section]}</h1><p style={{fontSize:12,color:'#a9bad5',margin:'4px 0 0'}}>{subMap[section]}</p></div></div>
      <button style={actionStyle} onClick={onClose}><ArrowLeft size={16}/> Back</button>
    </header>
    {loading?<div style={{...cardStyle,textAlign:'center',padding:40}}><RefreshCw className="animate-spin"/><p>Loading…</p></div>:error?<div style={{...cardStyle,borderColor:'#f8717180',color:'#fecaca'}}><b>ফিচারটি এখন ব্যবহার করা যাচ্ছে না</b><p>{error}</p><button style={actionStyle} onClick={()=>void load()}>আবার চেষ্টা করুন</button></div>:null}

    {!loading&&!error&&section==='Pages'&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,320px),1fr))',gap:16,alignItems:'start'}}>
      <section style={{display:'grid',gap:12}}>{selectedPage?<div style={cardStyle}><button style={{...actionStyle,marginBottom:12}} onClick={()=>setSelectedPage(null)}><ArrowLeft size={14}/> All Pages</button><h2 style={{margin:'4px 0'}}>{selectedPage.name}</h2><p style={{color:'#a9bad5'}}>{selectedPage.category} · {selectedPage.follower_count} followers</p><p>{selectedPage.description}</p>{(selectedPage.my_role==='admin'||selectedPage.my_role==='editor')&&<form onSubmit={publishPagePost} style={{display:'grid',gap:9,margin:'18px 0'}}><textarea name="content" required maxLength={5000} placeholder="Write a post as this Page…" style={{...fieldStyle,minHeight:90}}/><button style={actionStyle} disabled={busy}>Publish as Page</button></form>}<h3>Page posts</h3>{pagePosts.length?pagePosts.map(p=><article key={p.id} style={{padding:'12px 0',borderTop:'1px solid #ffffff22'}}><b>{p.profiles?.display_name||p.profiles?.username||'Page editor'}</b><p style={{whiteSpace:'pre-wrap'}}>{p.content}</p><small style={{color:'#9fb1ce'}}>{dateLabel(p.created_at)}</small></article>):<p style={{color:'#a9bad5'}}>এখনো কোনো পোস্ট নেই।</p>}</div>:pages.length?pages.map(p=><article key={p.id} style={cardStyle}><div style={{display:'flex',justifyContent:'space-between',gap:12}}><div><h3 style={{margin:'0 0 5px'}}>{p.name}</h3><small style={{color:'#a9bad5'}}>{p.category} · {p.follower_count} followers</small></div><button style={actionStyle} onClick={()=>void openPage(p)}>Open</button></div><p style={{color:'#d3def0',lineHeight:1.5}}>{p.description||'No description'}</p><div style={{display:'flex',gap:8,alignItems:'center'}}>{p.my_role&&<span style={{fontSize:12,color:'#a5f3fc'}}>Page admin/editor</span>}<button style={actionStyle} disabled={busy||!!p.my_role} onClick={()=>void run(p.is_following?'unfollow_page':'follow_page',{page_id:p.id},p.is_following?'Page unfollowed':'Page followed')}>{p.is_following?'Following':'Follow Page'}</button></div></article>):<div style={cardStyle}>এখনো কোনো Page নেই। প্রথম Page তৈরি করুন।</div>}</section>
      <form onSubmit={createPage} style={{...cardStyle,display:'grid',gap:11}}><h3 style={{margin:0}}>Create a Page</h3><input required maxLength={80} value={pageName} onChange={e=>setPageName(e.target.value)} placeholder="Page name" style={fieldStyle}/><select value={pageCategory} onChange={e=>setPageCategory(e.target.value)} style={fieldStyle}><option>Community</option><option>Business</option><option>Public Figure</option><option>Education</option><option>News & Media</option><option>Non-profit</option></select><textarea maxLength={2000} value={pageDescription} onChange={e=>setPageDescription(e.target.value)} placeholder="Description" style={{...fieldStyle,minHeight:100}}/><button style={actionStyle} disabled={busy}><Plus size={16}/> Create Page</button></form>
    </div>}

    {!loading&&!error&&section==='Saved'&&<section style={{display:'grid',gap:12}}>{saved.length?saved.map(item=><article key={item.id} style={cardStyle}><div style={{display:'flex',justifyContent:'space-between',gap:12}}><b>{item.post?.profiles?.display_name||item.post?.profiles?.username||'Justice ULM Member'}</b><button style={actionStyle} disabled={busy} onClick={()=>void run('unsave_post',{post_id:item.post?.id},'Saved post removed')}>Remove</button></div><p style={{whiteSpace:'pre-wrap',lineHeight:1.6}}>{item.post?.content||'Media post'}</p>{item.post?.media_url&&(item.post.media_type==='video'?<video controls playsInline style={{maxWidth:'100%',maxHeight:460,borderRadius:14}} src={item.post.media_url}/>:<img alt="" src={item.post.media_url} style={{maxWidth:'100%',maxHeight:460,objectFit:'contain',borderRadius:14}}/>)}<small style={{color:'#a9bad5'}}>Saved {dateLabel(item.created_at)}</small></article>):<div style={{...cardStyle,textAlign:'center',padding:40}}><Bookmark size={32}/><h3>No saved posts yet</h3><p style={{color:'#a9bad5'}}>Feed-এর পোস্টের Save অপশন ব্যবহার করলে এখানে দেখা যাবে।</p></div>}</section>}

    {!loading&&!error&&section==='Birthdays'&&<div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(260px,340px)',gap:16,alignItems:'start'}}><section style={{display:'grid',gap:10}}>{birthdays.length?birthdays.map(p=><article key={p.id} style={{...cardStyle,display:'flex',alignItems:'center',gap:13}}><div style={{width:48,height:48,borderRadius:16,background:'linear-gradient(145deg,#ec4899,#8b5cf6)',display:'grid',placeItems:'center',fontSize:20,fontWeight:800}}>{(p.display_name||p.username||'U')[0]}</div><div><b>{p.display_name||p.username||'Member'}</b><p style={{margin:'4px 0',color:'#cbd5e1'}}>{new Date(Date.UTC(2020,p.month-1,p.day)).toLocaleDateString('en-GB',{day:'numeric',month:'long'})}</p></div></article>):<div style={cardStyle}>আগামী ৪৫ দিনে কোনো শেয়ার করা জন্মদিন নেই।</div>}</section><form onSubmit={e=>{e.preventDefault();void run('update_birthday',{birthday_date:birthdayDate||null,birthday_visibility:birthdayVisibility},'Birthday settings updated')}} style={{...cardStyle,display:'grid',gap:11}}><h3 style={{margin:0}}>My Birthday</h3><label style={{fontSize:13,color:'#cbd5e1'}}>Date of birth</label><input type="date" value={birthdayDate} onChange={e=>setBirthdayDate(e.target.value)} style={fieldStyle}/><label style={{fontSize:13,color:'#cbd5e1'}}>Who can see it?</label><select value={birthdayVisibility} onChange={e=>setBirthdayVisibility(e.target.value)} style={fieldStyle}><option value="private">Only me</option><option value="friends">Friends</option><option value="public">Public</option></select><button style={actionStyle} disabled={busy}><Check size={15}/> Save Birthday</button><small style={{color:'#9fb1ce'}}>অন্যদের কাছে শুধু জন্মদিনের মাস ও দিন দেখানো হবে, জন্মসাল নয়।</small></form></div>}

    {!loading&&!error&&section==='Events'&&<div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(260px,340px)',gap:16,alignItems:'start'}}><section style={{display:'grid',gap:12}}>{events.length?events.map(ev=><article key={ev.id} style={cardStyle}><h3 style={{margin:'0 0 8px'}}>{ev.title}</h3><p style={{whiteSpace:'pre-wrap',color:'#d3def0'}}>{ev.description}</p><p style={{display:'flex',alignItems:'center',gap:7,color:'#a9bad5'}}><Clock size={15}/>{dateLabel(ev.starts_at)}</p>{ev.location&&<p style={{display:'flex',alignItems:'center',gap:7,color:'#a9bad5'}}><MapPin size={15}/>{ev.location}</p>}<div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}><span style={{fontSize:12,color:'#a9bad5'}}><Users size={14}/> {ev.going_count} going</span><select value={ev.my_response||'none'} onChange={e=>{if(e.target.value!=='none')void run('rsvp_event',{event_id:ev.id,response:e.target.value},'RSVP saved')}} style={{...fieldStyle,width:160,padding:8}}><option value="none">RSVP</option><option value="going">Going</option><option value="interested">Interested</option><option value="not_going">Not going</option></select></div></article>):<div style={cardStyle}>এখনো কোনো ইভেন্ট নেই।</div>}</section><form onSubmit={createEvent} style={{...cardStyle,display:'grid',gap:10}}><h3 style={{margin:0}}>Create Event</h3><input required maxLength={120} value={eventTitle} onChange={e=>setEventTitle(e.target.value)} placeholder="Event title" style={fieldStyle}/><textarea value={eventDescription} onChange={e=>setEventDescription(e.target.value)} maxLength={5000} placeholder="Description" style={{...fieldStyle,minHeight:80}}/><input value={eventLocation} onChange={e=>setEventLocation(e.target.value)} placeholder="Location" style={fieldStyle}/><label style={{fontSize:12,color:'#cbd5e1'}}>Starts</label><input required type="datetime-local" value={eventStarts} onChange={e=>setEventStarts(e.target.value)} style={fieldStyle}/><label style={{fontSize:12,color:'#cbd5e1'}}>Ends (optional)</label><input type="datetime-local" value={eventEnds} onChange={e=>setEventEnds(e.target.value)} style={fieldStyle}/><button style={actionStyle} disabled={busy}><Plus size={16}/> Create Event</button></form></div>}
  </div></main>
}
