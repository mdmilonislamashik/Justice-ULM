import { useMemo, useState } from 'react'
import { Search, UserRound, ShieldCheck, Bell, Palette, LockKeyhole, ChevronRight } from 'lucide-react'

type SettingsTab = 'Profile' | 'Privacy' | 'Notifications' | 'Appearance' | 'Security'
type Action = { label: string; description: string; icon: typeof UserRound; kind: 'tab'; target: string }
type Props = {
  userId: string
  onOpenProfileSettings: (tab?: SettingsTab) => void
}
const groups: { title: string; description: string; actions: Action[] }[] = [
  { title: 'Account & profile', description: 'আপনার পরিচয়, প্রোফাইল তথ্য ও অ্যাকাউন্টের মৌলিক নিয়ন্ত্রণ।', actions: [
    { label: 'Profile information', description: 'নাম, ইউজারনেম, ছবি, পরিচিতি ও অবস্থান', icon: UserRound, kind: 'tab', target: 'Profile' }
  ]},
  { title: 'Privacy & audience', description: 'কে আপনার প্রোফাইল ও প্রকাশিত কনটেন্ট দেখতে পারবে তা নিয়ন্ত্রণ করুন।', actions: [
    { label: 'Privacy controls', description: 'Profile lock ও পোস্টের audience নিয়ন্ত্রণ', icon: ShieldCheck, kind: 'tab', target: 'Privacy' }
  ]},
  { title: 'Notifications', description: 'Justice ULM থেকে কোন ধরনের অ্যাকাউন্ট নোটিফিকেশন পাবেন।', actions: [
    { label: 'Notification preferences', description: 'In-app ও email notification নিয়ন্ত্রণ', icon: Bell, kind: 'tab', target: 'Notifications' }
  ]},
  { title: 'Appearance & accessibility', description: 'অ্যাপটি আপনার ডিভাইসে কীভাবে দেখাবে তা ঠিক করুন।', actions: [
    { label: 'Display preferences', description: 'Light, dark অথবা device theme', icon: Palette, kind: 'tab', target: 'Appearance' }
  ]},
  { title: 'Security & account access', description: 'লগইন, পাসওয়ার্ড ও অ্যাকাউন্ট সুরক্ষা।', actions: [
    { label: 'Security settings', description: 'Password, recovery ও account status', icon: LockKeyhole, kind: 'tab', target: 'Security' }
  ]}
]
export default function AccountSettingsCenter({ onOpenProfileSettings }: Props) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => groups.map(group => ({ ...group, actions: group.actions.filter(action => !query || (action.label + ' ' + action.description + ' ' + group.title).toLowerCase().includes(query.toLowerCase())) })).filter(group => group.actions.length), [query])
  const open = (action: Action) => onOpenProfileSettings(action.target as SettingsTab)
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
.account-settings-hub .hub-group:first-of-type .hub-grid{grid-template-columns:minmax(0,1fr)}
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
    <header className="hub-heading"><div><h2>Settings & privacy</h2><p>Menu-তে থাকা ফিচারগুলোর অ্যাকাউন্ট, প্রাইভেসি ও ব্যবহারের নিয়ন্ত্রণ এখান থেকে পরিচালনা করুন।</p></div><span style={{display:'grid',placeItems:'center',width:38,height:38,flex:'0 0 38px',borderRadius:12,background:'#eef1ff',color:'#5d6bbd'}}><Database size={19}/></span></header>
    <label className="hub-search"><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="সেটিংস বা ফিচার খুঁজুন..." aria-label="Search settings and features"/></label>
    {filtered.length ? filtered.map(group=><section className="hub-group" key={group.title}><div className="hub-group-head"><div><h3>{group.title}</h3><p>{group.description}</p></div></div><div className="hub-grid">{group.actions.map(action=><button className="hub-card" type="button" key={action.label} onClick={()=>open(action)}><span className="hub-icon"><action.icon size={17}/></span><span className="hub-copy"><b>{action.label}</b><small>{action.description}</small></span><ChevronRight className="hub-arrow" size={16}/></button>)}</div></section>) : <div className="hub-empty">কোনো মিল পাওয়া যায়নি। অন্য শব্দ দিয়ে খুঁজুন।</div>}
  </div>
}
