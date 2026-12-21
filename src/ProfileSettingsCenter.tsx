import { useEffect, useMemo, useState } from 'react'
import { Search, Settings2, ShieldCheck, UserRound, Bell, LockKeyhole, Eye, Globe2, Palette, Video, Image, MessageCircle, Users, Store, Megaphone, CreditCard, Database, Smartphone, X, Save, SlidersHorizontal, Sparkles, ArrowLeft, ChevronRight, CheckCircle2, CircleHelp, Shield, LoaderCircle } from 'lucide-react'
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
const TOTAL = GROUPS.reduce((n, group) => n + group[2].length, 0)
const LIVE_SETTINGS = new Set(['Profile lock'])
const getDescription = (label: string, group: string) => {
  if (label === 'Profile lock') return 'When enabled, your profile and eligible content are restricted according to Justice ULM profile privacy rules. This control is connected to the profiles table and enforced by database access policies.'
  if (group === 'Security & login') return 'This is a saved account preference or reminder. It does not independently change authentication, password policy, active sessions, or two-step verification.'
  if (group === 'Privacy & audience') return 'This preference is saved to your account. Unless marked as a live control, it does not yet change what other members can view.'
  if (group === 'Notifications') return 'This preference is saved for your account. Actual delivery filtering requires the corresponding notification channel to read and enforce it.'
  if (group === 'Data & permissions') return 'This records your preference. It does not grant device permissions or automatically export/delete personal data.'
  return 'This setting is saved in your Justice ULM account preferences. The related platform feature must be connected to this preference before it changes live behaviour.'
}
export default function ProfileSettingsCenter({userId,initialSettings,initialMetadata,onClose,onNotice}:Props) {
  const [settings,setSettings]=useState<Record<string,boolean>>(initialSettings || {})
  const [active,setActive]=useState<string>(GROUPS[0][0])
  const [query,setQuery]=useState('')
  const [selected,setSelected]=useState<{name:string;label:string;Icon:typeof UserRound}|null>(null)
  const [saving,setSaving]=useState(false)
  const [dirty,setDirty]=useState(false)
  const [profileLocked,setProfileLocked]=useState(false)
  const [profileLockLoaded,setProfileLockLoaded]=useState(false)
  const [profileLockError,setProfileLockError]=useState(false)
  const [assistantOpen,setAssistantOpen]=useState(false)
  const [assistantTask,setAssistantTask]=useState<'bio'|'profile_review'|'privacy_advice'|'recommendations'|'chat'>('bio')
  const [assistantInput,setAssistantInput]=useState('')
  const [assistantAnswer,setAssistantAnswer]=useState('')
  const [assistantBioSuggestion,setAssistantBioSuggestion]=useState('')
  const [assistantLoading,setAssistantLoading]=useState(false)
  const [profileBio,setProfileBio]=useState('')
  const [bioSaving,setBioSaving]=useState(false)
  const [mobileCategories,setMobileCategories]=useState(false)
  const all=useMemo(()=>GROUPS.flatMap(([name,Icon,items])=>items.map(label=>({name,label,Icon}))),[])
  const filtered=useMemo(()=>all.filter(item=>!query||(item.label+' '+item.name).toLowerCase().includes(query.toLowerCase())),[all,query])
  const activeGroup=GROUPS.find(group=>group[0]===active)||GROUPS[0]
  const enabledCount=all.filter(item=>item.label==='Profile lock'?profileLocked:(settings[item.label]??true)).length
  useEffect(()=>{
    let alive=true
    const load=async()=>{
      if(!supabase){if(alive)setProfileLockLoaded(true);return}
      const {data,error}=await supabase.from('profiles').select('display_name,username,bio,avatar_url,country,division,district,website_url,social_links,profile_locked').eq('id',userId).maybeSingle()
      if(alive){if(!error&&data){setProfileLocked(Boolean(data.profile_locked));setProfileBio(data.bio||'');setProfileLockLoaded(true);setProfileLockError(false)}else{setProfileLockError(true);onNotice('Profile details could not be loaded. Refresh before using profile tools.')}}
    }
    void load()
    return()=>{alive=false}
  },[userId])
  const toggle=(label:string)=>{
    if(label==='Profile lock')setProfileLocked(value=>!value)
    else setSettings(old=>({...old,[label]:!(old[label]??true)}))
    setDirty(true)
  }
  const save=async()=>{
    if(!supabase){onNotice('Account connection is unavailable.');return}
    setSaving(true)
    if(profileLockLoaded){
      const {data,error}=await supabase.from('profiles').update({profile_locked:profileLocked}).eq('id',userId).select('id').maybeSingle()
      if(error||!data){setSaving(false);onNotice('Profile privacy could not be updated. Please refresh and try again.');return}
    }
    const {error}=await supabase.auth.updateUser({data:{...initialMetadata,justice_ulm_settings:settings}})
    setSaving(false)
    if(error){onNotice(profileLockLoaded?'Profile privacy was updated, but other preferences could not be saved: '+error.message:'Could not save settings: '+error.message);return}
    setDirty(false);onNotice('Your profile privacy and account preferences have been saved.')
  }
  const runAssistant=async()=>{
    if(!supabase){onNotice('AI assistant requires an active Supabase connection.');return}
    setAssistantLoading(true);setAssistantAnswer('');setAssistantBioSuggestion('')
    try{
      const {data,error}=await supabase.functions.invoke('ai-profile-assistant',{body:{task:assistantTask,input:assistantInput}})
      if(error){setAssistantAnswer(error.message||'AI request failed.');return}
      if(!data?.success){setAssistantAnswer(data?.error||'AI assistant is not configured yet.');return}
      setAssistantAnswer(String(data.answer||''))
      setAssistantBioSuggestion(String(data.bio_suggestion||''))
    }catch(error:any){setAssistantAnswer(error?.message||'AI request failed.')}
    finally{setAssistantLoading(false)}
  }
  const applySuggestedBio=async()=>{
    if(!supabase||!assistantBioSuggestion.trim())return
    setBioSaving(true)
    const {data,error}=await supabase.from('profiles').update({bio:assistantBioSuggestion.trim(),updated_at:new Date().toISOString()}).eq('id',userId).select('id,bio').maybeSingle()
    setBioSaving(false)
    if(error||!data){onNotice('AI bio could not be saved. Please check your profile permissions and try again.');return}
    setProfileBio(data.bio||assistantBioSuggestion.trim())
    setAssistantBioSuggestion('')
    onNotice('AI-generated bio has been saved to your profile.')
  }
  const isEnabled=(label:string)=>label==='Profile lock'?profileLocked:(settings[label]??true)
  const openItem=(item:{name:string;label:string;Icon:typeof UserRound})=>setSelected(item)
  return <div className="jus-profile-settings" role="dialog" aria-modal="true" aria-labelledby="jus-profile-settings-title">
    <style>{`
      .jus-profile-settings{position:fixed;inset:0;z-index:1600;display:flex;flex-direction:column;overflow:hidden;background:#f3f6fb;color:#15263d;font-family:inherit}
      .jus-ps-header{display:flex;align-items:center;gap:12px;padding:13px max(16px,calc((100vw - 1240px)/2));background:linear-gradient(115deg,#fff,#f3f5ff 58%,#eef3ff);color:#1c2d4c;border-bottom:1px solid #e1e6f2;box-shadow:0 6px 18px #24365b0d;z-index:2}
      .jus-ps-brand{width:42px;height:42px;display:grid;place-items:center;border-radius:14px;background:linear-gradient(145deg,#e7edff,#f0eaff);border:1px solid #dce2fa;color:#5549ad}
      .jus-ps-header small{font-size:9px;letter-spacing:1.5px;color:#64739a;font-weight:900}.jus-ps-header h2{font-size:20px;margin:3px 0 0;font-weight:900;letter-spacing:-.5px}
      .jus-ps-close{margin-left:auto;width:40px;height:40px;border:1px solid #dce3f1;border-radius:12px;background:#fff;color:#52627e;display:grid;place-items:center}
      .jus-ps-layout{display:grid;grid-template-columns:270px minmax(0,1fr);gap:16px;width:min(1240px,100%);margin:0 auto;padding:16px;min-height:0;flex:1}
      .jus-ps-side,.jus-ps-main{min-height:0;overflow:auto;scrollbar-width:thin}
      .jus-ps-side{display:flex;flex-direction:column;gap:8px;padding-right:3px}
      .jus-ps-hero{padding:18px;border:1px solid #e0e6f5;border-radius:20px;background:radial-gradient(circle at 95% 5%,#8b7cf522,transparent 40%),linear-gradient(130deg,#fff,#f1f4ff);color:#1d2d4c;box-shadow:0 10px 24px #263b650d}
      .jus-ps-hero small{font-size:9px;letter-spacing:1.5px;color:#66739a;font-weight:900}.jus-ps-hero strong{display:block;font-size:31px;line-height:1.1;margin:8px 0 5px;color:#26365a}.jus-ps-hero span{font-size:10px;color:#697995}
      .jus-ps-search{position:relative}.jus-ps-search svg{position:absolute;left:13px;top:15px;color:#74879d}.jus-ps-search input{width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px 10px 39px;border:1px solid #d9e3ee;border-radius:14px;background:#fff;color:#172b43;outline:none}
      .jus-ps-category{display:flex;align-items:center;gap:10px;padding:11px 12px;border:1px solid #e0e8f0;border-radius:14px;background:#fff;color:#30465e;text-align:left;box-shadow:0 3px 10px #18324d08;cursor:pointer}
      .jus-ps-category[aria-current=true]{border-color:#9bc3d7;background:linear-gradient(115deg,#e9f6fa,#fff);box-shadow:inset 3px 0 #0f8791,0 5px 12px #18324d0b;color:#0b5864}
      .jus-ps-category svg{flex:none;color:#39748a}.jus-ps-category span{flex:1;font-size:11px;font-weight:850}.jus-ps-category small{font-size:10px;color:#8192a4}
      .jus-ps-main{display:flex;flex-direction:column;gap:13px}
      .jus-ps-profile{display:flex;align-items:center;gap:13px;padding:15px;border:1px solid #e0e8f0;border-radius:19px;background:linear-gradient(120deg,#fff,#f5f9fd);box-shadow:0 5px 16px #18324d08}
      .jus-ps-avatar{width:58px;height:58px;flex:none;border-radius:18px;object-fit:cover;background:linear-gradient(140deg,#173b5b,#398394);display:grid;place-items:center;color:#fff;font-size:22px;font-weight:900}
      .jus-ps-profile h3{margin:0 0 4px;font-size:16px;color:#19334d}.jus-ps-profile p{margin:0;color:#718398;font-size:11px}
      .jus-ps-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
      .jus-ps-metric{padding:11px 13px;border:1px solid #e2eaf1;border-radius:14px;background:#fff}.jus-ps-metric b{display:block;font-size:17px;color:#1b5367}.jus-ps-metric span{font-size:9px;letter-spacing:.5px;color:#7c8da0;font-weight:850}
      .jus-ps-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.jus-ps-section-head h3{margin:0;font-size:18px;color:#1b3048}.jus-ps-section-head p{margin:4px 0 0;font-size:11px;color:#7b8da0}
      .jus-ps-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
      .jus-ps-setting{display:flex;align-items:center;gap:10px;min-height:72px;padding:12px;border:1px solid #e0e8f0;border-radius:16px;background:linear-gradient(145deg,#fff,#f8fbfe);color:#253d56;text-align:left;box-shadow:0 4px 12px #17334b08;cursor:pointer;transition:transform .16s,border-color .16s,box-shadow .16s}
      .jus-ps-setting:hover{transform:translateY(-2px);border-color:#b8d1dc;box-shadow:0 9px 20px #17334b13}
      .jus-ps-setting-icon{width:34px;height:34px;flex:none;display:grid;place-items:center;border-radius:11px;background:#edf5f9;color:#27657b}
      .jus-ps-setting-copy{min-width:0;flex:1}.jus-ps-setting-copy b{display:block;font-size:11px;line-height:1.4}.jus-ps-setting-copy small{display:block;margin-top:4px;font-size:9px;color:#8293a6}
      .jus-ps-switch{width:35px;height:20px;flex:none;padding:2px;border-radius:20px;display:flex;align-items:center;box-sizing:border-box;transition:background .15s}.jus-ps-switch i{width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 4px #20344a55}
      .jus-ps-detail{padding:18px;border:1px solid #dbe6ef;border-radius:20px;background:#fff;box-shadow:0 10px 28px #17334b0d}
      .jus-ps-detail h3{margin:10px 0 5px;font-size:19px}.jus-ps-detail p{font-size:12px;line-height:1.65;color:#6d8094}
      .jus-ps-detail-toggle{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:15px;padding:14px;border:1px solid #e2eaf1;border-radius:15px;background:#f8fbfd}
      .jus-ps-assistant{padding:15px;border:1px solid #d9e6ef;border-radius:18px;background:linear-gradient(120deg,#f1f7ff,#fff 65%,#eefafa)}
      .jus-ps-assistant-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.jus-ps-assistant-title{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:900;color:#21546a}
      .jus-ps-assistant button,.jus-ps-footer button{cursor:pointer;font:inherit}
      .jus-ps-assistant input,.jus-ps-assistant textarea,.jus-ps-assistant select{width:100%;box-sizing:border-box;padding:10px;border:1px solid #d5e1eb;border-radius:11px;background:#fff;color:#20364d}
      .jus-ps-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px max(16px,calc((100vw - 1240px)/2));border-top:1px solid #dce5ee;background:#fff;box-shadow:0 -5px 20px #17334b08}
      .jus-ps-footer small{font-size:10px;color:#718398}.jus-ps-primary{display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border:0;border-radius:12px;background:linear-gradient(120deg,#155e75,#0f766e);color:#fff;font-size:12px;font-weight:900;box-shadow:0 5px 13px #0f766e30}
      .jus-ps-secondary{padding:9px 13px;border:1px solid #dbe5ed;border-radius:11px;background:#f7fafc;color:#3b5269;font-size:11px;font-weight:850}
      .jus-ps-live{display:inline-flex;align-items:center;gap:5px;padding:4px 7px;border-radius:8px;background:#e8f7ef;color:#13734b;font-size:9px;font-weight:900;letter-spacing:.3px}
      .jus-ps-preference{display:inline-flex;align-items:center;gap:5px;padding:4px 7px;border-radius:8px;background:#f1f5f9;color:#64748b;font-size:9px;font-weight:900;letter-spacing:.3px}
      @media(min-width:1100px){.jus-ps-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
      /* Compact, light settings layout */
      .jus-profile-settings{background:#f5f7fc!important}
      .jus-profile-settings section{background:#fff!important;color:#24364d}
      .jus-ps-header{min-height:54px;padding-top:7px;padding-bottom:7px;box-shadow:0 2px 8px rgba(31,48,82,.05)}
      .jus-ps-header h2{font-size:16px!important;margin:0!important}
      .jus-ps-header small{display:none!important}
      .jus-ps-layout{gap:10px;padding:10px}
      .jus-ps-side{gap:7px}
      .jus-ps-profile{padding:9px 11px;border-radius:13px;box-shadow:none}
      .jus-ps-avatar{width:38px;height:38px;border-radius:12px;font-size:16px}
      .jus-ps-profile h3{font-size:13px}
      .jus-ps-profile p{font-size:10px}
      .jus-ps-profile .jus-ps-live{font-size:8px}
      .jus-ps-assistant{padding:9px 11px;border-radius:13px;box-shadow:none}
      .jus-ps-grid{gap:8px}
      .jus-ps-setting{min-height:54px;padding:8px 9px;border-radius:12px;gap:7px;box-shadow:0 2px 7px rgba(30,55,90,.045)}
      .jus-ps-setting-icon{width:29px;height:29px;border-radius:9px}
      .jus-ps-setting-copy b{font-size:10px;line-height:1.3}
      .jus-ps-setting-copy small{display:none!important}
      .jus-ps-section-head{margin:0 0 2px}
      .jus-ps-section-head h3{font-size:14px}
      .jus-ps-footer{padding-top:7px;padding-bottom:7px}
      .jus-ps-footer small{font-size:9px}
      .jus-ps-secondary{padding:7px 10px}
      @media(max-width:760px){.jus-ps-layout{padding:8px;gap:8px}.jus-ps-main{gap:8px}.jus-ps-category-list.open{gap:6px}.jus-ps-category{padding:8px 9px;border-radius:11px}.jus-ps-category span{font-size:10px}.jus-ps-profile{gap:8px}.jus-ps-profile .jus-ps-live{display:none}.jus-ps-setting{min-height:50px;padding:7px}.jus-ps-setting-icon{width:26px;height:26px}.jus-ps-footer{padding:7px 9px}}
      @media(max-width:760px){.jus-ps-layout{display:flex;flex-direction:column;padding:11px;gap:11px}.jus-ps-side{overflow:visible}.jus-ps-category-list{display:none}.jus-ps-category-list.open{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.jus-ps-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.jus-ps-profile{padding:12px}.jus-ps-metrics{gap:6px}.jus-ps-metric{padding:9px}.jus-ps-footer{padding:10px 12px}.jus-ps-section-head h3{font-size:16px}}
      @media(prefers-reduced-motion:reduce){.jus-profile-settings *{transition:none!important;animation:none!important}}

      /* Final responsive, compact profile settings */
      .jus-profile-settings{background:#f5f7fc!important;color:#24364d!important}
      .jus-ps-header{min-height:50px!important;padding:8px 14px!important}
      .jus-ps-header h2{font-size:15px!important;font-weight:750!important;letter-spacing:-.2px!important}
      .jus-ps-layout{gap:10px!important;padding:10px!important}
      .jus-ps-main{gap:9px!important}
      .jus-ps-side{gap:7px!important}
      .jus-ps-search input{min-height:40px!important;border-radius:11px!important;font-size:12px!important}
      .jus-ps-secondary{padding:7px 10px!important;border-radius:10px!important;font-size:10px!important}
      .jus-ps-profile{padding:8px 10px!important;border-radius:12px!important}
      .jus-ps-avatar{width:34px!important;height:34px!important;border-radius:10px!important}
      .jus-ps-profile h3{font-size:12px!important}
      .jus-ps-profile p,.jus-ps-profile .jus-ps-live{display:none!important}
      .jus-ps-assistant{padding:8px 10px!important;border-radius:12px!important}
      .jus-ps-assistant-title{font-size:11px!important}
      .jus-ps-section-head h3{font-size:13px!important;font-weight:750!important}
      .jus-ps-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}
      .jus-ps-setting{min-height:52px!important;padding:8px!important;gap:7px!important;border-radius:12px!important;background:#fff!important;border:1px solid #e4e9f2!important;box-shadow:0 2px 7px rgba(33,55,94,.045)!important}
      .jus-ps-setting-icon{width:28px!important;height:28px!important;border-radius:9px!important}
      .jus-ps-setting-copy b{font-size:10px!important;line-height:1.3!important;font-weight:700!important}
      .jus-ps-setting-copy small{display:none!important}
      .jus-ps-footer{padding:7px 10px!important}
      .jus-ps-footer small{font-size:9px!important}
      @media(min-width:1100px){.jus-ps-grid{grid-template-columns:repeat(4,minmax(0,1fr))!important}}
      @media(max-width:760px){.jus-ps-layout{display:flex!important;flex-direction:column!important;padding:8px!important;gap:8px!important}.jus-ps-side{overflow:visible!important}.jus-ps-category-list{display:none!important}.jus-ps-category-list.open{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important}.jus-ps-category{padding:8px!important;border-radius:10px!important}.jus-ps-category span{font-size:10px!important}.jus-ps-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}.jus-ps-setting{min-height:48px!important;padding:7px!important}.jus-ps-setting-icon{width:26px!important;height:26px!important}.jus-ps-setting-copy b{font-size:10px!important}.jus-ps-footer{padding:7px 9px!important}}
      @media(max-width:360px){.jus-ps-grid{gap:5px!important}.jus-ps-setting{gap:5px!important;padding:6px!important}.jus-ps-setting-icon{width:23px!important;height:23px!important}.jus-ps-setting-copy b{font-size:9px!important}}

    `}</style>
    <header className="jus-ps-header"><span className="jus-ps-brand"><Settings2 size={19}/></span><h2 id="jus-profile-settings-title">Profile settings</h2><button className="jus-ps-close" type="button" onClick={onClose} aria-label="Close settings"><X size={18}/></button></header>
    <div className="jus-ps-layout">
      <aside className="jus-ps-side">
        
        <div className="jus-ps-search"><Search size={16}/><input value={query} onChange={e=>{setQuery(e.target.value);setSelected(null)}} placeholder="Search all 200 settings…" aria-label="Search settings"/></div>
        <button className="jus-ps-secondary" type="button" onClick={()=>setMobileCategories(v=>!v)}>{mobileCategories?'Hide categories':'Browse categories'} · {GROUPS.length}</button>
        <nav className={'jus-ps-category-list'+(mobileCategories?' open':'')} aria-label="Settings categories">
          {GROUPS.map(([name,Icon,items])=><button className="jus-ps-category" type="button" key={name} aria-current={!query&&active===name} onClick={()=>{setActive(name);setQuery('');setSelected(null);setMobileCategories(false)}}><Icon size={16}/><span>{name}</span><small>{items.length}</small></button>)}
        </nav>
      </aside>
      <main className="jus-ps-main">
        <section className="jus-ps-profile"><div className="jus-ps-avatar">{typeof initialMetadata.avatar_url==='string'&&initialMetadata.avatar_url?<img src={String(initialMetadata.avatar_url)} alt="Profile" style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:18}}/>:String(initialMetadata.display_name||initialMetadata.username||'J').slice(0,1).toUpperCase()}</div><div style={{minWidth:0,flex:1}}><h3>{String(initialMetadata.display_name||initialMetadata.full_name||initialMetadata.username||'Justice ULM Member')}</h3><p>{initialMetadata.username?'@'+String(initialMetadata.username):'Complete your username'} · Account preferences and privacy</p></div><span className="jus-ps-live"><ShieldCheck size={12}/> PRIVATE CENTER</span></section>
        
        <section className="jus-ps-assistant"><div className="jus-ps-assistant-top"><div className="jus-ps-assistant-title"><Sparkles size={17}/> AI Profile Assistant</div><button className="jus-ps-secondary" type="button" onClick={()=>setAssistantOpen(v=>!v)}>{assistantOpen?'Close assistant':'Open assistant'}</button></div>
          {assistantOpen&&<div style={{display:'grid',gap:9,marginTop:12}}><label style={{fontSize:11,fontWeight:850}}>What should AI help with?</label><small style={{fontSize:10,color:'#718398'}}>Current bio: {profileBio.trim()||'No bio saved yet'}</small><select value={assistantTask} onChange={e=>setAssistantTask(e.target.value as typeof assistantTask)}><option value="bio">Create or improve my Bio</option><option value="profile_review">Find incomplete profile details</option><option value="privacy_advice">Profile privacy and security advice</option><option value="recommendations">Profile and post recommendations</option><option value="chat">Ask the AI assistant a question</option></select><textarea rows={3} maxLength={6000} value={assistantInput} onChange={e=>setAssistantInput(e.target.value)} placeholder={assistantTask==='chat'?'Ask a question…':assistantTask==='bio'?'Describe yourself, your work, interests, or preferred tone…':'Add context or a question (optional)…'}/><div style={{display:'flex',justifyContent:'flex-end'}}><button className="jus-ps-primary" type="button" disabled={assistantLoading||(assistantTask==='chat'&&!assistantInput.trim())} onClick={()=>void runAssistant()}>{assistantLoading?<LoaderCircle size={15}/> : <Sparkles size={15}/>}Generate with AI</button></div>{assistantAnswer&&<div role="status" aria-live="polite" style={{padding:12,border:'1px solid #d6e4ef',borderRadius:12,background:'#fff',fontSize:12,lineHeight:1.6,whiteSpace:'pre-wrap'}}>{assistantAnswer}</div>}{assistantBioSuggestion&&assistantTask==='bio'&&<div style={{display:'grid',gap:8,padding:12,border:'1px solid #b9d9cc',borderRadius:12,background:'#f2fbf6'}}><b style={{fontSize:11}}>Recommended bio</b><p style={{margin:0,fontSize:12,lineHeight:1.6}}>{assistantBioSuggestion}</p><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="jus-ps-primary" type="button" disabled={bioSaving} onClick={()=>void applySuggestedBio()}>{bioSaving?<LoaderCircle size={14}/>:<Save size={14}/>}Apply to my profile</button><button className="jus-ps-secondary" type="button" onClick={()=>{void navigator.clipboard?.writeText(assistantBioSuggestion);onNotice('Suggested bio copied.')}}>Copy bio</button></div></div>}<small style={{fontSize:10,color:'#718398'}}>AI reads your own profile securely on the server. It never changes settings automatically. Apply a suggested bio only after reviewing it.</small></div>}
        </section>
        {selected?<section className="jus-ps-detail"><button className="jus-ps-secondary" type="button" onClick={()=>setSelected(null)}><ArrowLeft size={13} style={{verticalAlign:'middle'}}/> Back to settings</button><div style={{display:'flex',alignItems:'center',gap:10,marginTop:17}}><span className="jus-ps-setting-icon" style={{width:42,height:42}}><selected.Icon size={20}/></span><div style={{minWidth:0,flex:1}}><h3>{selected.label}</h3><small style={{color:'#8293a6',fontSize:10}}>{selected.name}</small></div>{LIVE_SETTINGS.has(selected.label)?<span className="jus-ps-live">LIVE CONTROL</span>:<span className="jus-ps-preference">PREFERENCE</span>}</div><p>{getDescription(selected.label,selected.name)}</p><div className="jus-ps-detail-toggle"><div><b style={{fontSize:12}}>{isEnabled(selected.label)?'Enabled':'Disabled'}</b><small style={{display:'block',marginTop:4,color:'#7c8da0',fontSize:10}}>{LIVE_SETTINGS.has(selected.label)?'This setting is applied to your profile privacy record.':'This value is stored as an account preference.'}</small></div><button type="button" aria-label={'Toggle '+selected.label} aria-pressed={isEnabled(selected.label)} onClick={()=>toggle(selected.label)} className="jus-ps-switch" style={{border:0,background:isEnabled(selected.label)?'linear-gradient(90deg,#0f766e,#14b8a6)':'#9aa9b8',justifyContent:isEnabled(selected.label)?'flex-end':'flex-start'}}><i/></button></div></section>
        :<><section className="jus-ps-section-head"><div><h3>{query?'Search results':activeGroup[0]}</h3></div></section><section className="jus-ps-grid">{(query?filtered:activeGroup[2].map(label=>({name:active,label,Icon:activeGroup[1]}))).map(item=><button className="jus-ps-setting" type="button" key={item.name+item.label} onClick={()=>openItem(item)}><span className="jus-ps-setting-icon"><item.Icon size={16}/></span><span className="jus-ps-setting-copy"><b>{item.label}</b></span><span className="jus-ps-setting-icon" style={{width:27,height:27,borderRadius:9,background:'#f1f5f9',color:'#6b8195'}}><ChevronRight size={15}/></span></button>)}</section></>}
      </main>
    </div>
    <footer className="jus-ps-footer"><small>{dirty?'Unsaved changes':'Changes saved'}</small><div style={{display:'flex',gap:8}}><button className="jus-ps-secondary" type="button" onClick={onClose}>Close</button><button className="jus-ps-primary" type="button" disabled={!dirty||saving||!profileLockLoaded} onClick={()=>void save()} style={{opacity:!dirty||saving||!profileLockLoaded ? .55 : 1}}>{saving?<LoaderCircle size={15}/>:<Save size={15}/>} {saving?'Saving…':'Save changes'}</button></div></footer>
  </div>
}

