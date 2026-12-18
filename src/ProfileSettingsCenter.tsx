import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Search, Settings2, ShieldCheck, UserRound, Bell, LockKeyhole, Eye, Globe2, Palette, Video, Image, MessageCircle, Users, Store, Megaphone, CreditCard, Database, Smartphone, X, Save, SlidersHorizontal, Sparkles } from 'lucide-react'
import { supabase } from './lib/supabase'

type Props = { userId: string; initialSettings: Record<string, boolean>; initialMetadata: Record<string, unknown>; onClose: () => void; onNotice: (message: string) => void }
const GROUPS = [
  ['Account & identity', UserRound, ['Name visibility','Username discovery','Profile photo visibility','Profile bio visibility','Contact details visibility','Birthday visibility','Gender visibility','Location visibility','Profile verification badge','Account status display']],
  ['Privacy & audience', ShieldCheck, ['Default post audience','Profile lock','Follower list visibility','Following list visibility','Friend list visibility','Search engine indexing','External profile links','Tag review','Mention permissions','Profile sharing permissions']],
  ['Security & login', LockKeyhole, ['Login alerts','New device alerts','Unrecognized login alerts','Password reset alerts','Two-step verification reminders','Session activity alerts','Trusted device preference','Remember this device','Security email notices','Account recovery reminders']],
  ['Notifications', Bell, ['In-app notifications','Email notifications','Push notifications','Comment notifications','Reply notifications','Reaction notifications','Share notifications','Friend request notifications','Group notifications','Live notifications']],
  ['Feed & content', Eye, ['Recommended posts','Recent posts first','Suggested accounts','Suggested groups','Sensitive content filter','Muted words filter','Hide read posts','Show post translations','Autoplay feed media','Show post engagement counts']],
  ['Posts & sharing', Image, ['Allow public sharing','Allow followers to share','Allow quote posts','Allow comments by followers','Allow comments by everyone','Review tagged posts','Save original media metadata','Show original creator attribution','Notify when reshared','Default media quality']],
  ['Messages & calls', MessageCircle, ['Message request filtering','Read receipts','Typing indicators','Active status','Call notifications','Group message invites','Unknown sender requests','Media auto-download','Message previews','Message sound']],
  ['Friends & followers', Users, ['Friend request permissions','Follower notifications','Follow suggestions','Contact sync preference','Friend activity notifications','Mutual friends display','People you may know','Follower count visibility','Connection list sorting','Block list reminders']],
  ['Video & Reels', Video, ['Video autoplay','Autoplay on Wi-Fi','Autoplay on mobile data','Muted autoplay','Video captions','Default video quality','Reels recommendations','Loop short videos','Save watch history','Show creator information']],
  ['Photos & media', Image, ['Photo tagging review','Album visibility default','Photo comments','Photo downloads','Original upload quality','Image alt text reminders','Media upload notifications','Hide tagged photos','Photo memories','Shared album alerts']],
  ['Groups & communities', Users, ['Group invitations','Group post notifications','Member approval alerts','Community recommendations','Show group activity','Allow group mentions','Group message requests','Event reminders','Community moderation alerts','Group discovery']],
  ['Marketplace & commerce', Store, ['Marketplace notifications','Saved item alerts','Seller message alerts','Buyer message alerts','Price drop alerts','Order status notifications','Public seller profile','Show active listings','Product recommendation alerts','Marketplace location']],
  ['Ads & promotions', Megaphone, ['Personalized ads preference','Ad topic controls','Advertiser activity notices','Hide sensitive ad topics','Ad transparency notices','Promoted post notifications','Ad account alerts','Campaign status alerts','Ad billing notices','Ad preference reminders']],
  ['Payments & monetization', CreditCard, ['Payout status alerts','Earnings summary notifications','Monetization eligibility alerts','Tax document reminders','Payment method reminders','Subscription renewal alerts','Purchase receipts','Refund status alerts','Creator program updates','Revenue dashboard reminders']],
  ['Data & permissions', Database, ['Download your information reminders','Data export notifications','Connected app alerts','Location permission preference','Camera permission reminders','Microphone permission reminders','Contacts permission reminders','Storage permission reminders','Clear search history reminders','Off-platform activity preference']],
  ['Appearance & accessibility', Palette, ['Dark mode preference','Reduce motion','High contrast','Larger text','Compact layout','Screen reader labels','Keyboard navigation hints','Captions by default','Language preference reminder','Time format preference']],
  ['Language & region', Globe2, ['Interface language preference','Content language preference','Translation prompts','Region-specific content','Local events recommendations','Date format preference','Number format preference','Time zone preference','Regional notifications','Currency display preference']],
  ['Mobile & devices', Smartphone, ['Mobile data saver','Low bandwidth mode','Background refresh preference','Battery saver mode','Device login alerts','App update reminders','Offline content reminders','Download over Wi-Fi','Storage usage alerts','Mobile push preference']],
  ['Help & wellbeing', Settings2, ['Break reminders','Screen time reminders','Quiet hours','Weekly activity summary','Community safety notices','Blocked interaction notices','Report status updates','Support reply notifications','Policy update notices','Account health reminders']],
  ['Advanced preferences', SlidersHorizontal, ['Personalization preference','Search history preference','Activity history preference','Recommendation history','Profile discoverability','Cross-device sync preference','Content ranking preference','Accessibility shortcuts','Experimental feature notices','Product update notifications']]
] as const
const TOTAL = GROUPS.reduce((n,g)=>n+g[2].length,0)
export default function ProfileSettingsCenter({userId,initialSettings,initialMetadata,onClose,onNotice}:Props) {
  const [settings,setSettings]=useState<Record<string,boolean>>(initialSettings || {})
  const [active,setActive]=useState<string>(GROUPS[0][0])
  const [query,setQuery]=useState('')
  const [saving,setSaving]=useState(false)
  const [dirty,setDirty]=useState(false)
  const [assistantOpen,setAssistantOpen]=useState(false)
  const [assistantTask,setAssistantTask]=useState<'bio'|'profile_review'|'privacy_advice'|'recommendations'|'chat'>('bio')
  const [assistantInput,setAssistantInput]=useState('')
  const [assistantAnswer,setAssistantAnswer]=useState('')
  const [assistantLoading,setAssistantLoading]=useState(false)
  const [showProfileMenu,setShowProfileMenu]=useState(false)
  const [profileTab,setProfileTab]=useState('Posts')
  const profileName=String(initialMetadata.display_name||initialMetadata.full_name||initialMetadata.username||'Justice ULM Member')
  const profileUsername=String(initialMetadata.username||'')
  const profileAvatar=typeof initialMetadata.avatar_url==='string'?initialMetadata.avatar_url:''
  const profileCover=typeof initialMetadata.cover_url==='string'?initialMetadata.cover_url:''
  const profileTabs=[['Posts','Feed & content'],['About','Account & identity'],['Friends','Friends & followers'],['Photos','Photos & media'],['Videos','Video & Reels'],['Privacy','Privacy & audience'],['Security','Security & login'],['More','Advanced preferences']] as const
  const profileMenuGroups=[['Profile & identity','Account & identity'],['Privacy & audience','Privacy & audience'],['Friends & followers','Friends & followers'],['Photos & albums','Photos & media'],['Videos & Reels','Video & Reels'],['Messages & calls','Messages & calls'],['Groups & communities','Groups & communities'],['Notifications','Notifications']]
  const runAssistant=async()=>{
    if(!supabase){onNotice('AI assistant requires an active Supabase connection.');return}
    setAssistantLoading(true);setAssistantAnswer('')
    const safeProfile={display_name:initialMetadata.display_name,username:initialMetadata.username,bio:initialMetadata.bio,country:initialMetadata.country,division:initialMetadata.division,district:initialMetadata.district,website:initialMetadata.website,interests:initialMetadata.interests}
    const {data,error}=await supabase.functions.invoke('ai-profile-assistant',{body:{task:assistantTask,input:assistantInput,profile:safeProfile}})
    setAssistantLoading(false)
    if(error){setAssistantAnswer(error.message||'AI request failed.');return}
    if(!data?.success){setAssistantAnswer(data?.error||'AI assistant is not configured yet.');return}
    setAssistantAnswer(String(data.answer||''))
  }
  const activeGroup=GROUPS.find(g=>g[0]===active) || GROUPS[0]
  const filtered=useMemo(()=>GROUPS.flatMap(([name,Icon,items])=>items.filter(label=>!query || (label+' '+name).toLowerCase().includes(query.toLowerCase())).map(label=>({name,label,Icon}))),[query])
  const toggle=(label:string)=>{setSettings(old=>({...old,[label]:!(old[label] ?? true)}));setDirty(true)}
  const save=async()=>{
    setSaving(true)
    const {error}=await supabase!.auth.updateUser({data:{...initialMetadata,justice_ulm_settings:settings}})
    setSaving(false)
    if(error){onNotice('Could not save settings: '+error.message);return}
    setDirty(false);onNotice('Profile settings saved to your account.')
  }
  const enabledCount=Object.values(settings).filter(v=>v!==false).length
  const panel:CSSProperties={background:'linear-gradient(145deg,#f8fbff,#e8eef8)',border:'1px solid rgba(148,163,184,.5)',borderRadius:24,boxShadow:'14px 16px 35px rgba(15,23,42,.16),-5px -5px 14px rgba(255,255,255,.95)',color:'#172033'}
  return <div className="modal-backdrop profile-settings-center-backdrop" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-labelledby="profile-center-title" onClick={e=>e.stopPropagation()} style={{...panel,width:'min(1180px,96vw)',height:'min(92vh,920px)',display:'flex',flexDirection:'column',overflow:'hidden'}}>
      <header style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,padding:'17px 20px',borderBottom:'1px solid #d7dfeb',background:'linear-gradient(120deg,#e8f1ff,#fff 55%,#e9e5ff)'}}>
        <div style={{display:'flex',alignItems:'center',gap:12,minWidth:0}}><span style={{width:44,height:44,display:'grid',placeItems:'center',borderRadius:15,background:'linear-gradient(145deg,#334155,#64748b)',color:'white',boxShadow:'5px 6px 12px #94a3b8'}}><Settings2 size={22}/></span><div><small style={{fontSize:10,fontWeight:900,letterSpacing:'.16em',color:'#64748b'}}>JUSTICE ULM · ACCOUNT CENTER</small><h2 id="profile-center-title" style={{margin:'3px 0 0',fontSize:22}}>Profile Settings</h2></div></div>
        <button type="button" onClick={onClose} aria-label="Close settings" style={{border:0,borderRadius:12,width:40,height:40,background:'linear-gradient(145deg,#fff,#dce4f0)',boxShadow:'4px 5px 10px #b7c2d2,-3px -3px 8px white',color:'#334155'}}><X size={19}/></button>
      </header>
      <div style={{padding:'14px 16px 0'}}>
        <section className="ulm-profile-hub" style={{borderRadius:20,overflow:'hidden',border:'1px solid #cbd5e1',background:'linear-gradient(145deg,#fff,#edf3fb)',boxShadow:'0 8px 20px rgba(15,23,42,.12)'}}>
          <div style={{height:118,position:'relative',background:profileCover?\x60linear-gradient(90deg,rgba(15,23,42,.18),rgba(15,23,42,.05)),url(\x22\x24{profileCover}\x22) center/cover\x60:'linear-gradient(120deg,#12233c,#315b82 58%,#8a9fc1)'}}>
            <span style={{position:'absolute',left:16,bottom:12,color:'#fff',fontSize:10,fontWeight:900,letterSpacing:'.16em',textShadow:'0 2px 5px #0f172a'}}>JUSTICE ULM · MEMBER PROFILE</span>
          </div>
          <div style={{padding:'0 16px 13px'}}>
            <div style={{display:'flex',alignItems:'end',gap:12,marginTop:-35,position:'relative',flexWrap:'wrap'}}>
              <div style={{width:82,height:82,borderRadius:'50%',padding:4,background:'linear-gradient(145deg,#fff,#cbd5e1)',boxShadow:'0 5px 14px #64748b66',flex:'0 0 82px'}}>
                {profileAvatar?<img src={profileAvatar} alt={profileName+' profile'} style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:'50%',border:'3px solid white'}}/>:<div style={{width:'100%',height:'100%',display:'grid',placeItems:'center',borderRadius:'50%',background:'linear-gradient(145deg,#243b5a,#647c9c)',color:'#fff',fontSize:27,fontWeight:900,border:'3px solid white'}}>{profileName.slice(0,1).toUpperCase()}</div>}
              </div>
              <div style={{flex:1,minWidth:160,paddingBottom:5,color:'#172033'}}>
                <div style={{fontSize:19,fontWeight:900,lineHeight:1.2}}>{profileName}</div>
                <small style={{color:'#64748b'}}>{profileUsername?'@'+profileUsername:'Complete your username'} · Justice ULM</small>
              </div>
              <div style={{display:'flex',gap:7,flexWrap:'wrap',paddingBottom:5}}>
                <button type="button" onClick={()=>{setActive('Account & identity');setProfileTab('About');setQuery('')}} style={{padding:'9px 12px',border:0,borderRadius:11,background:'linear-gradient(135deg,#1d4ed8,#4f46e5)',color:'#fff',fontWeight:850,boxShadow:'0 3px 0 #273c91,0 6px 12px #64748b55'}}>Edit profile</button>
                <button type="button" onClick={()=>setShowProfileMenu(v=>!v)} aria-expanded={showProfileMenu} style={{padding:'9px 12px',border:'1px solid #cbd5e1',borderRadius:11,background:'linear-gradient(145deg,#fff,#dce6f2)',color:'#243247',fontWeight:850,boxShadow:'0 3px 0 #a8b7c9,0 6px 12px #64748b33'}}>☰ Profile menu</button>
              </div>
            </div>
            <nav aria-label="Profile sections" style={{display:'flex',gap:5,overflowX:'auto',marginTop:13,paddingTop:9,borderTop:'1px solid #dbe3ed'}}>
              {profileTabs.map(([label,group])=><button key={label} type="button" onClick={()=>{setProfileTab(label);setActive(group);setQuery('')}} aria-current={profileTab===label?'page':undefined} style={{whiteSpace:'nowrap',padding:'8px 12px',border:0,borderRadius:10,background:profileTab===label?'linear-gradient(135deg,#dbeafe,#fff)':'transparent',color:profileTab===label?'#1d4ed8':'#53657d',fontWeight:850,fontSize:12,boxShadow:profileTab===label?'inset 0 -3px 0 #2563eb':'none'}}>{label}</button>)}
            </nav>
            {showProfileMenu&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(165px,1fr))',gap:7,paddingTop:11}}>
              {profileMenuGroups.map(([label,group])=><button key={label} type="button" onClick={()=>{setActive(group);setProfileTab(profileTabs.find(t=>t[1]===group)?.[0]||'More');setQuery('');setShowProfileMenu(false)}} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,padding:'10px 11px',border:'1px solid #d6e0ec',borderRadius:11,background:'linear-gradient(145deg,#fff,#e7eef7)',color:'#263c55',fontSize:11,fontWeight:850,boxShadow:'0 2px 0 #b8c7d8,0 4px 8px #64748b22',textAlign:'left'}}>{label}<span>›</span></button>)}
            </div>}
          </div>
        </section>
      </div>
      <div style={{display:'flex',gap:14,padding:16,minHeight:0,flex:1}}>
        <aside style={{width:260,flex:'0 0 260px',display:'flex',flexDirection:'column',gap:8,overflowY:'auto',paddingRight:4}}>
          <div style={{padding:14,borderRadius:17,background:'linear-gradient(135deg,#172554,#334155)',color:'white',boxShadow:'6px 7px 15px #b7c2d2'}}><small style={{opacity:.75}}>SETTINGS LIBRARY</small><div style={{fontSize:26,fontWeight:900,marginTop:4}}>{TOTAL} <small style={{fontSize:12}}>controls</small></div><small style={{opacity:.8}}>{GROUPS.length} categories · account synced</small></div>
          <div style={{position:'relative'}}><Search size={16} style={{position:'absolute',left:11,top:12,color:'#64748b'}}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search settings…" style={{width:'100%',boxSizing:'border-box',padding:'11px 12px 11px 34px',borderRadius:12,border:'1px solid #cbd5e1',background:'#f8fafc',color:'#172033',outline:'none'}}/></div>
          {GROUPS.map(([name,Icon,items])=><button key={name} type="button" onClick={()=>{setActive(name);setQuery('')}} style={{display:'flex',alignItems:'center',gap:9,padding:'10px 11px',borderRadius:12,border:active===name?'1px solid #64748b':'1px solid #dbe3ef',background:active===name?'linear-gradient(145deg,#dbeafe,#fff)':'linear-gradient(145deg,#fff,#e9eef6)',boxShadow:active===name?'inset 2px 2px 5px #cbd5e1, -2px -2px 5px white':'3px 4px 8px #cbd5e1',color:'#243247',textAlign:'left',fontWeight:750,fontSize:12}}><Icon size={16}/><span style={{flex:1}}>{name}</span><small>{items.length}</small></button>)}
        </aside>
        <main style={{minWidth:0,flex:1,overflowY:'auto',padding:'3px 5px 10px'}}>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,marginBottom:14}}><div><small style={{fontWeight:900,letterSpacing:'.12em',color:'#64748b'}}>SETTINGS CONTROL PANEL</small><h3 style={{margin:'4px 0',fontSize:20}}>{query?'Search results':activeGroup[0]}</h3><small style={{color:'#64748b'}}>{query?filtered.length+' matching settings':activeGroup[2].length+' settings in this category'}</small></div><span style={{padding:'7px 10px',borderRadius:12,background:'#e0f2fe',color:'#075985',fontSize:11,fontWeight:850}}>{enabledCount} enabled</span></div>
          <section style={{marginBottom:16,padding:14,borderRadius:16,border:'1px solid #c7d2fe',background:'linear-gradient(120deg,#eef2ff,#fff 70%,#f5f3ff)',boxShadow:'0 4px 12px rgba(79,70,229,.08)'}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><div style={{display:'flex',alignItems:'center',gap:9,color:'#312e81',fontWeight:900}}><Sparkles size={18}/> AI Profile Assistant</div><button type="button" onClick={()=>setAssistantOpen(v=>!v)} aria-expanded={assistantOpen} style={{padding:'8px 12px',border:0,borderRadius:10,background:'#4338ca',color:'#fff',fontWeight:800}}>{assistantOpen?'Close assistant':'Open assistant'}</button></div>
            {assistantOpen&&<div style={{marginTop:12,display:'grid',gap:9}}>
              <label style={{fontSize:12,fontWeight:800,color:'#334155'}}>What should AI help with?</label>
              <select value={assistantTask} onChange={e=>setAssistantTask(e.target.value as typeof assistantTask)} style={{width:'100%',padding:10,borderRadius:10,border:'1px solid #cbd5e1',background:'#fff',color:'#172033'}}>
                <option value="bio">Create or improve my Bio</option><option value="profile_review">Find incomplete profile details</option><option value="privacy_advice">Profile privacy and security advice</option><option value="recommendations">Profile and post recommendations</option><option value="chat">Ask the AI assistant a question</option>
              </select>
              <textarea value={assistantInput} onChange={e=>setAssistantInput(e.target.value)} rows={3} maxLength={6000} placeholder={assistantTask==='chat'?'Ask a question…':assistantTask==='bio'?'Describe yourself, your work, interests, or preferred tone…':'Add any context or question (optional)…'} style={{width:'100%',boxSizing:'border-box',padding:11,borderRadius:10,border:'1px solid #cbd5e1',background:'#fff',color:'#172033',resize:'vertical'}}/>
              <div style={{display:'flex',justifyContent:'flex-end'}}><button type="button" disabled={assistantLoading||(assistantTask==='chat'&&!assistantInput.trim())} onClick={()=>void runAssistant()} style={{padding:'10px 14px',border:0,borderRadius:10,background:'#4338ca',color:'#fff',fontWeight:850,opacity:assistantLoading?0.6:1}}>{assistantLoading?'Thinking…':'Generate with AI'}</button></div>
              {assistantAnswer&&<div role="status" aria-live="polite" style={{whiteSpace:'pre-wrap',padding:12,borderRadius:10,background:'#fff',border:'1px solid #c7d2fe',color:'#1e293b',fontSize:13,lineHeight:1.6}}>{assistantAnswer}</div>}
              <small style={{color:'#64748b'}}>AI suggestions do not change your profile or privacy settings automatically. Your API key stays on the server.</small>
            </div>}
          </section>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,250px),1fr))',gap:10}}>
            {(query?filtered.filter(x=>x.label.toLowerCase().includes(query.toLowerCase())||x.name.toLowerCase().includes(query.toLowerCase())):activeGroup[2].map(label=>({name:active,label,Icon:activeGroup[1]}))).map(item=><button key={item.name+item.label} type="button" onClick={()=>toggle(item.label)} aria-pressed={settings[item.label]??true} style={{display:'flex',alignItems:'center',gap:11,textAlign:'left',padding:'13px 14px',minHeight:68,borderRadius:15,border:'1px solid #cbd5e1',background:'linear-gradient(145deg,#fff,#e8eef7)',boxShadow:'5px 6px 12px rgba(100,116,139,.22),-3px -3px 8px rgba(255,255,255,.9)',color:'#1e293b',cursor:'pointer'}}>
              <span style={{width:34,height:34,flex:'0 0 34px',display:'grid',placeItems:'center',borderRadius:11,background:'linear-gradient(145deg,#334155,#64748b)',color:'#fff'}}><item.Icon size={16}/></span><span style={{flex:1,fontSize:12,fontWeight:800,lineHeight:1.35}}>{item.label}</span><span style={{width:36,height:21,borderRadius:20,padding:2,boxSizing:'border-box',background:(settings[item.label]??true)?'linear-gradient(90deg,#0f766e,#22c55e)':'#94a3b8',display:'flex',justifyContent:(settings[item.label]??true)?'flex-end':'flex-start',alignItems:'center'}}><i style={{width:17,height:17,borderRadius:'50%',background:'#fff',boxShadow:'0 1px 4px #475569'}}/></span>
            </button>)}
          </div>
          <p style={{fontSize:11,color:'#64748b',lineHeight:1.5,marginTop:15}}>These account preferences are saved to your signed-in Justice ULM account. A preference only changes a live platform feature where that feature is connected to this setting.</p>
        </main>
      </div>
      <footer style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,padding:'13px 18px',borderTop:'1px solid #d7dfeb',background:'linear-gradient(120deg,#edf2fa,#fff)'}}><span style={{fontSize:11,color:'#64748b'}}>{dirty?'Unsaved changes':'All changes saved'} · User {userId.slice(0,8)}</span><div style={{display:'flex',gap:9}}><button type="button" onClick={onClose} style={{padding:'10px 15px',borderRadius:12,border:'1px solid #cbd5e1',background:'linear-gradient(145deg,#fff,#e2e8f0)',color:'#334155',fontWeight:800}}>Close</button><button type="button" disabled={!dirty||saving} onClick={()=>void save()} style={{display:'flex',alignItems:'center',gap:8,padding:'10px 18px',border:0,borderRadius:12,background:'linear-gradient(135deg,#1d4ed8,#7c3aed)',color:'#fff',fontWeight:900,boxShadow:'5px 6px 13px rgba(49,46,129,.3)',opacity:!dirty||saving ? .55 : 1}}><Save size={16}/>{saving?'Saving…':'Save settings'}</button></div></footer>
    </section>
  </div>
}
