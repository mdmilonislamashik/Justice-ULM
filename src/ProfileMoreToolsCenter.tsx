import { useMemo, useState } from 'react'
import { ArrowLeft, Search, UserRound, ShieldCheck, Eye, Bell, Image, Video, MessageCircle, Users, Link2, Share2, Copy, RefreshCw, Pencil, Settings, Globe, Database, Sparkles, Save, X, Lock, Bookmark, Activity, SlidersHorizontal } from 'lucide-react'
import { supabase } from './lib/supabase'

type Props = {
  userId: string
  initialMetadata: Record<string, unknown>
  onClose: () => void
  onEditProfile: () => void
  onOpenProfileSettings: () => void
  onOpenAbout: () => void
  onShare: () => void
  onCopy: () => void
  onRefresh: () => void
  onNotice: (message: string) => void
}
const GROUPS = [
  ['Profile management', UserRound, ['Profile visibility preference','Profile discovery preference','Profile introduction preference','Profile completeness reminders','Profile preview preference','Profile link visibility','Profile badge display preference','Profile information review']],
  ['Privacy & audience', ShieldCheck, ['Default profile audience','Friend list visibility preference','Follower list visibility preference','Following list visibility preference','Profile search visibility','External search visibility','Tag review preference','Mention permission preference']],
  ['Posts & media', Image, ['Default post audience','Photo album visibility','Video visibility preference','Reels visibility preference','Tagged media review','Media download preference','Post sharing preference','Profile timeline review']],
  ['Connections & messages', Users, ['Friend request preference','Follower notification preference','Message request preference','Active status preference','Read receipt preference','Group invitation preference','Connection suggestions preference','Blocked account review reminder']],
  ['Notifications & activity', Bell, ['Profile change notifications','New follower alerts','Friend activity alerts','Profile mention alerts','Tagged post alerts','Login activity alerts','Weekly profile summary','Activity history review']],
  ['Data & account tools', Database, ['Profile data export reminder','Profile data correction reminder','Connected app review','Account archive reminder','Profile link management','Account recovery reminder','Profile security checkup','Data access history review']],
  ['Display & accessibility', SlidersHorizontal, ['Profile layout preference','Compact profile display','Reduced motion preference','Text size preference','High contrast preference','Screen reader labels preference','Video captions preference','Language display preference']],
] as const
const ACTIONS = [
  { label: 'Edit profile', Icon: Pencil, action: 'edit' },
  { label: 'Profile settings', Icon: Settings, action: 'settings' },
  { label: 'About section', Icon: UserRound, action: 'about' },
  { label: 'Share profile', Icon: Share2, action: 'share' },
  { label: 'Copy profile link', Icon: Copy, action: 'copy' },
  { label: 'Refresh profile', Icon: RefreshCw, action: 'refresh' },
] as const
export default function ProfileMoreToolsCenter({userId,initialMetadata,onClose,onEditProfile,onOpenProfileSettings,onOpenAbout,onShare,onCopy,onRefresh,onNotice}:Props) {
  const [active,setActive]=useState<string|null>(null)
  const [selected,setSelected]=useState<string|null>(null)
  const [query,setQuery]=useState('')
  const [prefs,setPrefs]=useState<Record<string,boolean>>((initialMetadata.justice_ulm_more_tools as Record<string,boolean>)||{})
  const [dirty,setDirty]=useState(false)
  const [saving,setSaving]=useState(false)
  const all=useMemo(()=>GROUPS.flatMap(([group,Icon,items])=>items.map(label=>({group,Icon,label}))),[])
  const filtered=all.filter(x=>!query||(x.label+' '+x.group).toLowerCase().includes(query.toLowerCase()))
  const item=all.find(x=>x.label===selected)
  const runAction=(action:string)=>{
    if(action==='edit')onEditProfile()
    else if(action==='settings')onOpenProfileSettings()
    else if(action==='about')onOpenAbout()
    else if(action==='share')onShare()
    else if(action==='copy')onCopy()
    else if(action==='refresh')onRefresh()
  }
  const save=async()=>{
    if(!supabase){onNotice('Account connection is unavailable.');return}
    setSaving(true)
    const {error}=await supabase.auth.updateUser({data:{...initialMetadata,justice_ulm_more_tools:prefs}})
    setSaving(false)
    if(error){onNotice('Could not save More Tools preferences: '+error.message);return}
    setDirty(false);onNotice('More Tools preferences saved.')
  }
  const toggle=(label:string)=>{setPrefs(old=>({...old,[label]:!(old[label]??true)}));setDirty(true)}
  return <div className="profile-more-tools-page" role="dialog" aria-modal="true" aria-label="Profile More Tools">
    <style>{`
      .profile-more-tools-page{position:fixed;inset:0;z-index:1500;background:#f4f7fb;color:#172033;display:flex;flex-direction:column;overflow:hidden;font-family:inherit}
      .pmt-header{display:flex;align-items:center;gap:12px;padding:14px max(16px,calc((100vw - 1180px)/2));background:linear-gradient(120deg,#142944,#315b82);color:#fff;box-shadow:0 4px 18px #10243b33}
      .pmt-header button{border:1px solid #ffffff45;border-radius:12px;background:#ffffff16;color:#fff;padding:9px 12px;display:flex;align-items:center;gap:7px;font-weight:800}
      .pmt-header h1{font-size:19px;margin:0}.pmt-header small{font-size:9px;letter-spacing:.15em;color:#cbdcf0;font-weight:900}
      .pmt-body{width:min(1180px,100%);margin:0 auto;padding:18px 16px 28px;overflow:auto;box-sizing:border-box;flex:1}
      .pmt-hero{padding:18px;border-radius:18px;background:linear-gradient(120deg,#172b4d,#315b82 70%,#53789b);color:#fff;display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:16px}
      .pmt-hero h2{font-size:20px;margin:4px 0}.pmt-hero p{font-size:12px;line-height:1.5;margin:0;color:#d9e7f5}.pmt-count{font-size:27px;font-weight:900;text-align:center;white-space:nowrap}
      .pmt-search{position:relative;margin:12px 0 16px}.pmt-search svg{position:absolute;left:12px;top:12px;color:#64748b}.pmt-search input{width:100%;box-sizing:border-box;padding:11px 12px 11px 38px;border:1px solid #d5deea;border-radius:12px;background:#fff;color:#172033;outline:none}
      .pmt-actions,.pmt-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
      .pmt-action,.pmt-sector,.pmt-option{border:1px solid #dce4ee;background:#fff;border-radius:14px;padding:13px;color:#25364b;display:flex;align-items:center;gap:10px;text-align:left;cursor:pointer;box-shadow:0 2px 6px #1b365015;min-width:0}
      .pmt-action{min-height:62px;font-weight:850;font-size:12px}.pmt-action svg{color:#25618a;flex:0 0 auto}
      .pmt-sector{min-height:82px;justify-content:space-between}.pmt-sector strong{display:block;font-size:12px}.pmt-sector small{color:#64748b;font-size:10px}.pmt-sector-icon{width:38px;height:38px;display:grid;place-items:center;border-radius:12px;background:#edf4fb;color:#2e638b;flex:0 0 auto}
      .pmt-section-title{font-size:13px;font-weight:900;color:#334155;margin:20px 0 10px}.pmt-back-link{border:0;background:transparent;color:#25618a;font-weight:850;padding:0;margin-right:8px;cursor:pointer}
      .pmt-detail{background:#fff;border:1px solid #dce4ee;border-radius:16px;padding:16px;box-shadow:0 4px 14px #1b365012}
      .pmt-option{width:100%;justify-content:space-between;margin:8px 0;font-size:12px;font-weight:800}
      .pmt-switch{width:38px;height:22px;border-radius:20px;padding:3px;display:flex;align-items:center;box-sizing:border-box}.pmt-switch i{width:16px;height:16px;background:#fff;border-radius:50%;box-shadow:0 1px 4px #47556966}
      .pmt-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid #dce4ee;background:#fff}
      .pmt-footer button{border:0;border-radius:11px;padding:10px 16px;background:linear-gradient(120deg,#1d4ed8,#315b82);color:#fff;font-weight:850}
      @media(max-width:720px){.pmt-actions,.pmt-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.pmt-body{padding:12px 12px 22px}.pmt-hero{padding:14px}.pmt-hero h2{font-size:17px}.pmt-action{min-height:58px;padding:10px;font-size:11px}}
      @media(max-width:390px){.pmt-actions,.pmt-grid{grid-template-columns:1fr 1fr}.pmt-sector{padding:10px}.pmt-sector-icon{width:32px;height:32px}}
      @media(prefers-reduced-motion:no-preference){.pmt-body{animation:pmtIn .2s ease-out}@keyframes pmtIn{from{opacity:.5;transform:translateY(7px)}to{opacity:1;transform:none}}}
    /* Profile center V2 */
.profile-more-tools-page{background:#f3f6fb!important;color:#172a42!important}
.pmt-header{position:relative;min-height:70px;padding:14px max(16px,calc((100vw - 1180px)/2))!important;background:linear-gradient(112deg,#101d32 0%,#173a5d 58%,#176078 100%)!important;box-shadow:0 8px 24px rgba(15,35,60,.16)!important}
.pmt-header:after{content:"";position:absolute;right:8%;top:-78px;width:190px;height:190px;border:1px solid rgba(255,255,255,.12);border-radius:50%;box-shadow:0 0 0 20px rgba(255,255,255,.035),0 0 0 42px rgba(255,255,255,.025);pointer-events:none}
.pmt-header button{border-radius:13px!important;background:rgba(255,255,255,.1)!important;backdrop-filter:blur(8px);padding:10px 13px!important}
.pmt-header h1{font-size:20px!important;font-weight:850;letter-spacing:-.45px}
.pmt-body{padding:22px 18px 34px!important}
.pmt-hero{position:relative;overflow:hidden;min-height:140px;padding:24px!important;border-radius:23px!important;background:radial-gradient(ellipse at 88% 5%,rgba(94,194,221,.28),transparent 38%),linear-gradient(118deg,#14253e,#1d4a70 65%,#147080)!important;box-shadow:0 16px 34px rgba(17,48,77,.16)!important}
.pmt-hero:after{content:"";position:absolute;right:-55px;bottom:-115px;width:220px;height:220px;border:1px solid rgba(255,255,255,.14);border-radius:50%;box-shadow:0 0 0 20px rgba(255,255,255,.035),0 0 0 44px rgba(255,255,255,.025)}
.pmt-hero h2{font-size:clamp(20px,4vw,27px)!important;font-weight:850;letter-spacing:-.7px}
.pmt-hero p{max-width:520px;font-size:12px!important;line-height:1.7!important}
.pmt-count{position:relative;z-index:1;min-width:74px;padding:12px;border:1px solid rgba(255,255,255,.2);border-radius:17px;background:rgba(255,255,255,.09);font-size:29px!important;backdrop-filter:blur(8px)}
.pmt-section-title{font-size:13px!important;font-weight:900!important;letter-spacing:-.15px;color:#20364f!important;margin:23px 0 12px!important}
.pmt-actions,.pmt-grid{gap:13px!important}
.pmt-action,.pmt-sector,.pmt-option{border:1px solid #e0e8f1!important;border-radius:19px!important;background:linear-gradient(145deg,#fff,#f8fbff)!important;box-shadow:0 4px 12px rgba(21,47,77,.045),0 10px 22px rgba(21,47,77,.035)!important;color:#233a54!important;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease!important}
.pmt-action:hover,.pmt-sector:hover,.pmt-option:hover{transform:translateY(-3px)!important;border-color:#b8cde3!important;box-shadow:0 10px 22px rgba(21,47,77,.09)!important}
.pmt-action{min-height:76px!important;padding:15px!important;font-size:12px!important;line-height:1.4}
.pmt-action svg{width:20px;height:20px;padding:9px;box-sizing:content-box;border-radius:13px;background:#eaf3ff;color:#245b8b!important}
.pmt-sector{position:relative;min-height:105px!important;padding:15px!important;justify-content:flex-start!important;gap:12px!important;overflow:hidden}
.pmt-sector:before{content:"";position:absolute;left:0;top:16px;bottom:16px;width:3px;border-radius:0 4px 4px 0;background:linear-gradient(180deg,#3b82f6,#14b8a6)}
.pmt-sector strong{font-size:12px!important;line-height:1.45!important;font-weight:850!important;color:#1d334c!important}
.pmt-sector small{display:block;margin-top:5px;color:#8292a6!important;font-size:9px!important;font-weight:800;letter-spacing:.55px}
.pmt-sector-icon{width:46px!important;height:46px!important;border-radius:15px!important;background:linear-gradient(145deg,#edf5ff,#dfedfb)!important;color:#245b8b!important;box-shadow:inset 0 1px 0 #fff,0 4px 10px rgba(35,78,125,.08)}
.pmt-back-link{color:#24628e!important}
.pmt-detail{border-radius:20px!important;border-color:#e0e8f1!important;padding:18px!important;box-shadow:0 8px 22px rgba(21,47,77,.055)!important}
.pmt-option{min-height:58px!important;padding:13px 15px!important;margin:9px 0!important;font-size:12px!important}
.pmt-search input{min-height:48px;border-radius:15px!important;border-color:#dbe5ef!important;box-shadow:0 4px 14px rgba(21,47,77,.045)}
.pmt-footer{padding:14px 18px calc(14px + env(safe-area-inset-bottom))!important;box-shadow:0 -5px 20px rgba(21,47,77,.04)}
.pmt-footer button{border-radius:12px!important;padding:11px 17px!important;background:linear-gradient(120deg,#1e5d91,#117c86)!important;box-shadow:0 5px 12px rgba(25,91,137,.18)}
@media(max-width:720px){.pmt-body{padding:14px 13px 24px!important}.pmt-hero{min-height:125px;padding:17px!important}.pmt-actions,.pmt-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important}.pmt-action{min-height:68px!important;padding:11px!important}.pmt-sector{min-height:100px!important;padding:12px!important}.pmt-sector-icon{width:40px!important;height:40px!important;flex-basis:40px}.pmt-count{min-width:62px;padding:9px;font-size:24px!important}}
@media(max-width:370px){.pmt-actions,.pmt-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}.pmt-sector{gap:8px!important;padding:10px!important}.pmt-sector strong{font-size:10px!important}.pmt-sector-icon{width:34px!important;height:34px!important;flex-basis:34px}}
@media(prefers-reduced-motion:reduce){.profile-more-tools-page button{transition:none!important}}

`}
 */
.profile-more-tools-page{background:#f3f6fb!important;color:#172a42!important}
.pmt-header{position:relative;min-height:70px;padding:14px max(16px,calc((100vw - 1180px)/2))!important;background:linear-gradient(112deg,#101d32 0%,#173a5d 58%,#176078 100%)!important;box-shadow:0 8px 24px rgba(15,35,60,.16)!important}
.pmt-header:after{content:"";position:absolute;right:8%;top:-78px;width:190px;height:190px;border:1px solid rgba(255,255,255,.12);border-radius:50%;box-shadow:0 0 0 20px rgba(255,255,255,.035),0 0 0 42px rgba(255,255,255,.025);pointer-events:none}
.pmt-header button{border-radius:13px!important;background:rgba(255,255,255,.1)!important;backdrop-filter:blur(8px);padding:10px 13px!important}
.pmt-header h1{font-size:20px!important;font-weight:850;letter-spacing:-.45px}
.pmt-body{padding:22px 18px 34px!important}
.pmt-hero{position:relative;overflow:hidden;min-height:140px;padding:24px!important;border-radius:23px!important;background:radial-gradient(ellipse at 88% 5%,rgba(94,194,221,.28),transparent 38%),linear-gradient(118deg,#14253e,#1d4a70 65%,#147080)!important;box-shadow:0 16px 34px rgba(17,48,77,.16)!important}
.pmt-hero:after{content:"";position:absolute;right:-55px;bottom:-115px;width:220px;height:220px;border:1px solid rgba(255,255,255,.14);border-radius:50%;box-shadow:0 0 0 20px rgba(255,255,255,.035),0 0 0 44px rgba(255,255,255,.025)}
.pmt-hero h2{font-size:clamp(20px,4vw,27px)!important;font-weight:850;letter-spacing:-.7px}
.pmt-hero p{max-width:520px;font-size:12px!important;line-height:1.7!important}
.pmt-count{position:relative;z-index:1;min-width:74px;padding:12px;border:1px solid rgba(255,255,255,.2);border-radius:17px;background:rgba(255,255,255,.09);font-size:29px!important;backdrop-filter:blur(8px)}
.pmt-section-title{font-size:13px!important;font-weight:900!important;letter-spacing:-.15px;color:#20364f!important;margin:23px 0 12px!important}
.pmt-actions,.pmt-grid{gap:13px!important}
.pmt-action,.pmt-sector,.pmt-option{border:1px solid #e0e8f1!important;border-radius:19px!important;background:linear-gradient(145deg,#fff,#f8fbff)!important;box-shadow:0 4px 12px rgba(21,47,77,.045),0 10px 22px rgba(21,47,77,.035)!important;color:#233a54!important;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease!important}
.pmt-action:hover,.pmt-sector:hover,.pmt-option:hover{transform:translateY(-3px)!important;border-color:#b8cde3!important;box-shadow:0 10px 22px rgba(21,47,77,.09)!important}
.pmt-action{min-height:76px!important;padding:15px!important;font-size:12px!important;line-height:1.4}
.pmt-action svg{width:20px;height:20px;padding:9px;box-sizing:content-box;border-radius:13px;background:#eaf3ff;color:#245b8b!important}
.pmt-sector{position:relative;min-height:105px!important;padding:15px!important;justify-content:flex-start!important;gap:12px!important;overflow:hidden}
.pmt-sector:before{content:"";position:absolute;left:0;top:16px;bottom:16px;width:3px;border-radius:0 4px 4px 0;background:linear-gradient(180deg,#3b82f6,#14b8a6)}
.pmt-sector strong{font-size:12px!important;line-height:1.45!important;font-weight:850!important;color:#1d334c!important}
.pmt-sector small{display:block;margin-top:5px;color:#8292a6!important;font-size:9px!important;font-weight:800;letter-spacing:.55px}
.pmt-sector-icon{width:46px!important;height:46px!important;border-radius:15px!important;background:linear-gradient(145deg,#edf5ff,#dfedfb)!important;color:#245b8b!important;box-shadow:inset 0 1px 0 #fff,0 4px 10px rgba(35,78,125,.08)}
.pmt-back-link{color:#24628e!important}
.pmt-detail{border-radius:20px!important;border-color:#e0e8f1!important;padding:18px!important;box-shadow:0 8px 22px rgba(21,47,77,.055)!important}
.pmt-option{min-height:58px!important;padding:13px 15px!important;margin:9px 0!important;font-size:12px!important}
.pmt-search input{min-height:48px;border-radius:15px!important;border-color:#dbe5ef!important;box-shadow:0 4px 14px rgba(21,47,77,.045)}
.pmt-footer{padding:14px 18px calc(14px + env(safe-area-inset-bottom))!important;box-shadow:0 -5px 20px rgba(21,47,77,.04)}
.pmt-footer button{border-radius:12px!important;padding:11px 17px!important;background:linear-gradient(120deg,#1e5d91,#117c86)!important;box-shadow:0 5px 12px rgba(25,91,137,.18)}
@media(max-width:720px){.pmt-body{padding:14px 13px 24px!important}.pmt-hero{min-height:125px;padding:17px!important}.pmt-actions,.pmt-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important}.pmt-action{min-height:68px!important;padding:11px!important}.pmt-sector{min-height:100px!important;padding:12px!important}.pmt-sector-icon{width:40px!important;height:40px!important;flex-basis:40px}.pmt-count{min-width:62px;padding:9px;font-size:24px!important}}
@media(max-width:370px){.pmt-actions,.pmt-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}.pmt-sector{gap:8px!important;padding:10px!important}.pmt-sector strong{font-size:10px!important}.pmt-sector-icon{width:34px!important;height:34px!important;flex-basis:34px}}
@media(prefers-reduced-motion:reduce){.profile-more-tools-page button{transition:none!important}}

</style>
    <header className="pmt-header"><button type="button" onClick={()=>selected?setSelected(null):active?setActive(null):onClose()}><ArrowLeft size={17}/> Back</button><div><small>JUSTICE ULM · PROFILE CENTER</small><h1>More Tools</h1></div><span style={{marginLeft:'auto'}}><button type="button" aria-label="Close" onClick={onClose}><X size={18}/></button></span></header>
    <main className="pmt-body">
      {!active&&!selected&&<>
        <section className="pmt-hero"><div><small style={{fontSize:9,letterSpacing:'.15em',fontWeight:900,color:'#d7e6f7'}}>PROFILE CONTROL CENTER</small><h2>Manage your profile tools</h2><p>Quick actions, profile controls, privacy preferences and account activity in one place.</p></div><div className="pmt-count">{all.length}<div style={{fontSize:9,letterSpacing:'.1em'}}>CONTROLS</div></div></section>
        <div className="pmt-section-title">Quick actions</div><div className="pmt-actions">{ACTIONS.map(a=><button key={a.action} type="button" className="pmt-action" onClick={()=>runAction(a.action)}><a.Icon size={18}/>{a.label}</button>)}</div>
        <div className="pmt-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search profile tools and controls…"/></div>
        <div className="pmt-section-title">{query?'Search results':'Browse by sector'}</div>
        <div className="pmt-grid">{query?filtered.map(x=><button key={x.label} type="button" className="pmt-sector" onClick={()=>{setActive(x.group);setSelected(x.label)}}><span className="pmt-sector-icon"><x.Icon size={18}/></span><span style={{minWidth:0,flex:1}}><strong>{x.label}</strong><small>{x.group}</small></span><span>›</span></button>):GROUPS.map(([name,Icon,items])=><button key={name} type="button" className="pmt-sector" onClick={()=>setActive(name)}><span className="pmt-sector-icon"><Icon size={19}/></span><span style={{minWidth:0,flex:1}}><strong>{name}</strong><small>{items.length} controls</small></span><span>›</span></button>)}</div>
      </>}
      {active&&!selected&&<><div className="pmt-section-title"><button type="button" className="pmt-back-link" onClick={()=>setActive(null)}>‹ All sectors</button>{active}</div><div className="pmt-detail">{GROUPS.filter(group=>group[0]===active).flatMap(group=>group[2]).map(label=><button key={label} type="button" className="pmt-option" onClick={()=>setSelected(label)}><span>{label}</span><span>Open ›</span></button>)}</div></>}
      {selected&&item&&<><div className="pmt-section-title"><button type="button" className="pmt-back-link" onClick={()=>setSelected(null)}>‹ {active||item.group}</button></div><section className="pmt-detail"><span className="pmt-sector-icon"><item.Icon size={20}/></span><h2 style={{fontSize:18,margin:'12px 0 6px'}}>{selected}</h2><p style={{fontSize:12,color:'#64748b',lineHeight:1.6}}>Save this preference to your Justice ULM profile. It changes a live platform behavior only where that feature is connected to this preference.</p><button type="button" className="pmt-option" onClick={()=>toggle(selected)} aria-pressed={prefs[selected]??true}><span>{(prefs[selected]??true)?'Enabled':'Disabled'}</span><span className="pmt-switch" style={{background:(prefs[selected]??true)?'#0f9b72':'#94a3b8',justifyContent:(prefs[selected]??true)?'flex-end':'flex-start'}}><i/></span></button><button type="button" onClick={()=>void save()} disabled={!dirty||saving} style={{marginTop:12,border:0,borderRadius:11,padding:'10px 15px',background:'#1d4ed8',color:'#fff',fontWeight:850,opacity:(!dirty||saving)?0.55:1,display:'inline-flex',alignItems:'center',gap:8}}><Save size={16}/>{saving?'Saving…':'Save preference'}</button></section></>}
      <p style={{fontSize:10,color:'#718096',marginTop:18,lineHeight:1.5}}>Preferences are stored in your signed-in account metadata. Some controls are preference records and may require separate platform integration before they affect other users or platform behavior. Account ID: {userId.slice(0,8)}.</p>
    </main>
    {!selected&&<footer className="pmt-footer"><span style={{fontSize:11,color:'#64748b'}}>{dirty?'Unsaved preference changes':'Profile tools ready'}</span><button type="button" onClick={()=>void save()} disabled={!dirty||saving} style={{opacity:(!dirty||saving)?0.55:1}}><Save size={15} style={{verticalAlign:'middle',marginRight:6}}/>{saving?'Saving…':'Save changes'}</button></footer>}
  </div>
}
