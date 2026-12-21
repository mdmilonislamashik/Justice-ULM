import { useMemo, useState } from 'react'
import { Search, UserRound, ShieldCheck, Bell, Palette, LockKeyhole, Video, MessageCircle, Users, CalendarDays, Bookmark, Sparkles, CalendarClock, Radio, Store, Megaphone, FileText, Database, ChevronRight, Globe2 } from 'lucide-react'
import StorageManagerPanel from './StorageManagerPanel'

type SettingsTab = 'Profile' | 'Privacy' | 'Notifications' | 'Appearance' | 'Security'
type Action = { label: string; description: string; icon: typeof UserRound; kind: 'tab' | 'section' | 'storage'; target: string }
type Props = {
  userId: string
  isAdmin: boolean
  initialSettings: Record<string, boolean>
  initialMetadata: Record<string, unknown>
  onOpenProfileSettings: (tab?: SettingsTab) => void
  onOpenSection: (section: string) => void
  onNotice: (message: string) => void
}
const groups: { title: string; description: string; actions: Action[] }[] = [
  { title: 'Account & security', description: 'আপনার পরিচয়, গোপনীয়তা ও অ্যাকাউন্ট সুরক্ষা নিয়ন্ত্রণ করুন।', actions: [
    { label: 'Profile information', description: 'নাম, ইউজারনেম, ছবি ও পরিচিতি সম্পাদনা', icon: UserRound, kind: 'tab', target: 'Profile' },
    { label: 'Privacy & audience', description: 'পোস্টের দর্শক ও প্রোফাইলের গোপনীয়তা', icon: ShieldCheck, kind: 'tab', target: 'Privacy' },
    { label: 'Notifications', description: 'ইন-অ্যাপ ও ইমেইল নোটিফিকেশন পছন্দ', icon: Bell, kind: 'tab', target: 'Notifications' },
    { label: 'Appearance', description: 'Light, Dark ও System theme', icon: Palette, kind: 'tab', target: 'Appearance' },
    { label: 'Password & account', description: 'পাসওয়ার্ড পরিবর্তন ও অ্যাকাউন্ট নিয়ন্ত্রণ', icon: LockKeyhole, kind: 'tab', target: 'Security' }
  ]},
  { title: 'Your activity', description: 'আপনার কনটেন্ট ও ব্যক্তিগত কার্যক্রম পরিচালনা করুন।', actions: [
    { label: 'Reels & videos', description: 'ভিডিও দেখা ও Reels পরিচালনা', icon: Video, kind: 'section', target: 'Reels' },
    { label: 'Saved items', description: 'সংরক্ষিত পোস্ট ও কনটেন্ট', icon: Bookmark, kind: 'section', target: 'Saved' },
    { label: 'Memories', description: 'পুরোনো পোস্ট ও স্মৃতি দেখুন', icon: Sparkles, kind: 'section', target: 'Memories' },
    { label: 'Post scheduler', description: 'পোস্টের সময় নির্ধারণ ও পরিচালনা', icon: CalendarClock, kind: 'section', target: 'Post Scheduler' }
  ]},
  { title: 'Community & communication', description: 'মানুষ, গ্রুপ ও ইভেন্টের সঙ্গে যুক্ত থাকুন।', actions: [
    { label: 'Messages', description: 'ব্যক্তিগত বার্তা ও কথোপকথন', icon: MessageCircle, kind: 'section', target: 'Messages' },
    { label: 'Friends', description: 'বন্ধু ও সংযোগ পরিচালনা', icon: Users, kind: 'section', target: 'Friends' },
    { label: 'Groups', description: 'কমিউনিটি ও গ্রুপে অংশ নিন', icon: Users, kind: 'section', target: 'Groups' },
    { label: 'Events', description: 'ইভেন্ট ও অংশগ্রহণ পরিচালনা', icon: CalendarDays, kind: 'section', target: 'Events' }
  ]},
  { title: 'Creator & business tools', description: 'কনটেন্ট তৈরি, প্রচারণা ও ব্যবসায়িক ফিচার।', actions: [
    { label: 'Creator dashboard', description: 'কনটেন্ট পারফরম্যান্স ও অ্যানালিটিক্স', icon: Sparkles, kind: 'section', target: 'Creator Dashboard' },
    { label: 'Live streaming', description: 'লাইভ সম্প্রচার ও সেশন', icon: Radio, kind: 'section', target: 'Live Streaming' },
    { label: 'Marketplace', description: 'পণ্য ও বিক্রেতা কার্যক্রম', icon: Store, kind: 'section', target: 'Marketplace' },
    { label: 'Ad center', description: 'বিজ্ঞাপন ও প্রচারণা পরিচালনা', icon: Megaphone, kind: 'section', target: 'Ad Center' }
  ]},
  { title: 'Help & transparency', description: 'নীতিমালা ও প্রয়োজনীয় তথ্য পড়ুন।', actions: [
    { label: 'Privacy policy', description: 'তথ্য ও গোপনীয়তা নীতিমালা', icon: FileText, kind: 'section', target: 'Privacy Policy' },
    { label: 'Terms of service', description: 'ব্যবহারের শর্তাবলি', icon: FileText, kind: 'section', target: 'Terms of Service' },
    { label: 'Community guidelines', description: 'কমিউনিটি নীতিমালা', icon: Globe2, kind: 'section', target: 'Community Guidelines' }
  ]}
]
export default function AccountSettingsCenter({ userId, isAdmin, onOpenProfileSettings, onOpenSection, onNotice }: Props) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => groups.map(group => ({ ...group, actions: group.actions.filter(action => !query || (action.label + ' ' + action.description + ' ' + group.title).toLowerCase().includes(query.toLowerCase())) })).filter(group => group.actions.length), [query])
  const open = (action: Action) => {
    if (action.kind === 'tab') onOpenProfileSettings(action.target as SettingsTab)
    else onOpenSection(action.target)
  }
  return <div className="account-settings-hub">
    <style>{`
.account-settings-hub{width:100%;max-width:1160px;margin:0 auto;display:grid;gap:18px;color:#20324d}
.account-settings-hub *{box-sizing:border-box}
.account-settings-hub .hub-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:17px 18px;border:1px solid #e5eaf3;border-radius:18px;background:linear-gradient(120deg,#fff,#f3f6ff);box-shadow:0 5px 18px rgba(25,45,80,.05)}
.account-settings-hub h2{margin:0;font-size:18px;font-weight:850;letter-spacing:-.35px;color:#1f3150}
.account-settings-hub .hub-heading p{margin:5px 0 0;font-size:12px;line-height:1.55;color:#75839b}
.account-settings-hub .hub-search{position:relative}
.account-settings-hub .hub-search svg{position:absolute;left:13px;top:14px;color:#8794ab}
.account-settings-hub .hub-search input{width:100%;min-height:44px;padding:10px 13px 10px 39px;border:1px solid #dfe6f0;border-radius:13px;background:#fff;color:#263b58;font-size:13px;outline:none;box-shadow:0 3px 10px rgba(27,45,76,.03)}
.account-settings-hub .hub-search input:focus{border-color:#aab7ed;box-shadow:0 0 0 3px rgba(111,126,210,.12)}
.account-settings-hub .hub-group{display:grid;gap:10px}
.account-settings-hub .hub-group-head{display:flex;align-items:flex-end;justify-content:space-between;gap:10px}
.account-settings-hub .hub-group-head h3{margin:0;font-size:13px;font-weight:850;color:#304361}
.account-settings-hub .hub-group-head p{margin:3px 0 0;font-size:10px;color:#8592a7}
.account-settings-hub .hub-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.account-settings-hub .hub-card{display:flex;align-items:center;gap:10px;min-width:0;min-height:76px;padding:11px;border:1px solid #e5eaf2;border-radius:15px;background:linear-gradient(145deg,#fff,#fcfdff);color:#2a3e5b;text-align:left;box-shadow:0 3px 11px rgba(27,45,76,.035);cursor:pointer;transition:transform .16s,border-color .16s,box-shadow .16s}
.account-settings-hub .hub-card:hover{transform:translateY(-2px);border-color:#cbd4f4;box-shadow:0 8px 18px rgba(50,65,125,.08)}
.account-settings-hub .hub-icon{display:grid;place-items:center;flex:0 0 36px;width:36px;height:36px;border:1px solid #e7ebff;border-radius:12px;background:linear-gradient(145deg,#f2f4ff,#e9edff);color:#5b69bb}
.account-settings-hub .hub-copy{flex:1;min-width:0}
.account-settings-hub .hub-copy b{display:block;font-size:11px;font-weight:800;line-height:1.35;color:#273b59}
.account-settings-hub .hub-copy small{display:block;margin-top:4px;font-size:9px;line-height:1.4;color:#8290a6}
.account-settings-hub .hub-arrow{flex:none;color:#94a0b5}
.account-settings-hub .hub-empty{padding:20px;border:1px dashed #d9e0ec;border-radius:14px;background:#fff;text-align:center;color:#7a879d;font-size:12px}
@media(min-width:680px){.account-settings-hub .hub-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(min-width:1120px){.account-settings-hub .hub-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:380px){.account-settings-hub{gap:13px}.account-settings-hub .hub-grid{gap:7px}.account-settings-hub .hub-card{min-height:70px;padding:8px;gap:7px}.account-settings-hub .hub-icon{width:30px;height:30px;flex-basis:30px}.account-settings-hub .hub-copy b{font-size:10px}.account-settings-hub .hub-copy small{font-size:8px}}
@media(prefers-reduced-motion:reduce){.account-settings-hub .hub-card{transition:none}}
`}</style>
    <header className="hub-heading"><div><h2>Settings & privacy</h2><p>আপনার অ্যাকাউন্ট ও Justice ULM-এর ফিচারগুলো এক জায়গা থেকে পরিচালনা করুন।</p></div><span style={{display:'grid',placeItems:'center',width:38,height:38,flex:'0 0 38px',borderRadius:12,background:'#eef1ff',color:'#5d6bbd'}}><Database size={19}/></span></header>
    <label className="hub-search"><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="সেটিংস বা ফিচার খুঁজুন..." aria-label="Search settings and features"/></label>
    {filtered.length ? filtered.map(group=><section className="hub-group" key={group.title}><div className="hub-group-head"><div><h3>{group.title}</h3><p>{group.description}</p></div></div><div className="hub-grid">{group.actions.map(action=><button className="hub-card" type="button" key={action.label} onClick={()=>open(action)}><span className="hub-icon"><action.icon size={17}/></span><span className="hub-copy"><b>{action.label}</b><small>{action.description}</small></span><ChevronRight className="hub-arrow" size={16}/></button>)}</div></section>) : <div className="hub-empty">কোনো মিল পাওয়া যায়নি। অন্য শব্দ দিয়ে খুঁজুন।</div>}
    {isAdmin && <section className="hub-group"><div className="hub-group-head"><div><h3>Storage administration</h3><p>অনুমোদিত Admin-এর জন্য স্টোরেজ ব্যবস্থাপনা।</p></div></div><StorageManagerPanel onNotice={onNotice}/></section>}
  </div>
}
