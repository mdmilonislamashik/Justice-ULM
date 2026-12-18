import { useEffect, useMemo, useState } from 'react'
import { Code2, Eye, Save, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type CoverCode = { html_code: string; css_code: string; js_code: string }
const DEFAULT_PROFILE_COVER: CoverCode = {
  html_code: '<main class="hero"><span class="eyebrow">JUSTICE ULM</span><h1>Your voice. Your story. Your community.</h1></main>',
  css_code: 'html,body{margin:0;width:100%;height:100%;font-family:system-ui,sans-serif;color:#fff;background:#07152d}body{display:grid;place-items:center;overflow:hidden}.hero{text-align:center;padding:24px;background:radial-gradient(circle at 50% 0%,#3457a4,transparent 65%),linear-gradient(130deg,#07152d,#182d59);width:100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center}.eyebrow{letter-spacing:3px;color:#a5c8ff;font-size:11px;font-weight:800}h1{font-size:clamp(24px,5vw,42px);margin:14px 0}',
  js_code: ''
}
const EMPTY: CoverCode = {
  html_code: '<main class="hero"><span class="eyebrow">JUSTICE ULM · ADMIN</span><h1>ন্যায়ের পথে, প্রযুক্তির শক্তিতে</h1><p>আমার নিজস্ব কোডে তৈরি কভার অভিজ্ঞতা।</p><a href="https://justice-ulm.vercel.app" target="_blank" rel="noopener">Explore Justice ULM</a></main>',
  css_code: 'html,body{margin:0;width:100%;height:100%;font-family:system-ui,sans-serif;color:#fff;background:#07152d}body{display:grid;place-items:center;overflow:hidden}.hero{text-align:center;padding:24px;background:radial-gradient(circle at 50% 0%,#3457a4,transparent 65%),linear-gradient(130deg,#07152d,#182d59);width:100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center}.eyebrow{letter-spacing:3px;color:#a5c8ff;font-size:11px;font-weight:800}h1{font-size:clamp(24px,5vw,42px);margin:14px 0}p{color:#d6e4ff}a{color:#fff;background:#3158b8;padding:10px 16px;border-radius:999px;text-decoration:none}',
  js_code: 'document.querySelector(".hero")?.animate([{opacity:0,transform:"translateY(12px)"},{opacity:1,transform:"translateY(0)"}],{duration:800,easing:"ease-out"});'
}
function makeDocument(code: CoverCode) {
  const safeCss = code.css_code.split('</style').join('<' + String.fromCharCode(92) + '3C/style')
  const safeJs = code.js_code.split('</script').join('<' + String.fromCharCode(92) + '/script')
  return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
    safeCss +
    '</style></head><body>' + code.html_code.replace(/<script/gi, '&lt;script') +
    '<script>' + safeJs + '</script></body></html>'
}
export default function AdminProfileCodeCover({ isAdmin, profileId }: { isAdmin: boolean; profileId: string }) {
  const [code,setCode]=useState<CoverCode>(EMPTY)
  const [editing,setEditing]=useState(false)
  const [tab,setTab]=useState<'html_code'|'css_code'|'js_code'>('html_code')
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [saved,setSaved]=useState(false)
  useEffect(()=>{let active=true;supabase?.rpc('get_admin_profile_cover_code',{p_profile_id:profileId}).then(({data,error})=>{if(!active)return;if(!error&&data){setCode({html_code:data.html_code||EMPTY.html_code,css_code:data.css_code||EMPTY.css_code,js_code:data.js_code||EMPTY.js_code})}else{setCode(DEFAULT_PROFILE_COVER);if(error)setError('কভার কোড লোড করা যায়নি।')}setLoading(false)});return()=>{active=false}},[profileId])
  const preview=useMemo(()=>makeDocument(code),[code])
  async function save(){if(!supabase||!isAdmin)return;setSaving(true);setError('');setSaved(false);const {data,error}=await supabase.rpc('admin_save_profile_cover_code',{p_html_code:code.html_code,p_css_code:code.css_code,p_js_code:code.js_code});setSaving(false);if(error||!data?.success){setError(data?.error||error?.message||'সংরক্ষণ করা যায়নি।');return}setSaved(true);setEditing(false)}
  return <div className="profile-cover-art" style={{position:'relative',overflow:'hidden'}}>
    <iframe title="Profile cover" sandbox="allow-scripts" srcDoc={preview} style={{position:'absolute',inset:0,width:'100%',height:'100%',border:0,zIndex:1}} />
    {isAdmin&&<button type="button" onClick={()=>setEditing(true)} style={{position:'absolute',zIndex:3,right:12,bottom:12,display:'inline-flex',alignItems:'center',gap:7,border:'1px solid #ffffff55',borderRadius:12,padding:'9px 12px',background:'#0b1738e8',color:'#fff',fontWeight:750,cursor:'pointer'}}><Code2 size={16}/> Edit cover code</button>}
    {isAdmin&&editing&&<div role="dialog" aria-modal="true" aria-label="Admin cover code editor" style={{position:'fixed',zIndex:10000,inset:0,background:'#020617d9',display:'grid',placeItems:'center',padding:12}}>
      <section style={{width:'min(1100px,100%)',height:'min(90vh,850px)',background:'#0f172a',color:'#e5edff',border:'1px solid #334155',borderRadius:18,display:'flex',flexDirection:'column',overflow:'hidden',boxShadow:'0 24px 80px #0009'}}>
        <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:14,borderBottom:'1px solid #334155'}}><div><b style={{display:'flex',alignItems:'center',gap:8}}><Code2 size={18}/> Admin Cover Code Studio</b><small style={{color:'#94a3b8'}}>শুধু অ্যাডমিন সম্পাদনা করতে পারবেন · HTML / CSS / JavaScript</small></div><button onClick={()=>setEditing(false)} aria-label="Close" style={{background:'transparent',border:0,color:'white'}}><X/></button></header>
        <div style={{display:'flex',gap:7,padding:10}}>{(['html_code','css_code','js_code'] as const).map((key)=><button key={key} onClick={()=>setTab(key)} style={{padding:'8px 13px',borderRadius:9,border:'1px solid #475569',background:tab===key?'#3158b8':'#1e293b',color:'#fff'}}>{key==='html_code'?'HTML':key==='css_code'?'CSS':'JavaScript'}</button>)}</div>
        <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',gap:10,padding:'0 10px 10px',flex:1,minHeight:0}}>
          <textarea spellCheck={false} aria-label={tab} value={code[tab]} onChange={e=>setCode(old=>({...old,[tab]:e.target.value}))} style={{width:'100%',height:'100%',resize:'none',boxSizing:'border-box',background:'#020617',color:'#dbeafe',border:'1px solid #334155',borderRadius:10,padding:12,font:'13px/1.6 ui-monospace,monospace'}}/>
          <div style={{minWidth:0,minHeight:0,display:'flex',flexDirection:'column',gap:6}}><div style={{fontSize:12,color:'#94a3b8',display:'flex',alignItems:'center',gap:6}}><Eye size={14}/> Live preview (sandboxed)</div><iframe title="Cover code preview" sandbox="allow-scripts" srcDoc={preview} style={{width:'100%',height:'100%',border:'1px solid #334155',borderRadius:10,background:'#fff'}}/></div>
        </div>
        {error&&<p role="alert" style={{color:'#fca5a5',padding:'0 14px'}}>{error}</p>}{saved&&<p role="status" style={{color:'#86efac',padding:'0 14px'}}>কভার কোড সংরক্ষিত হয়েছে।</p>}
        <footer style={{display:'flex',justifyContent:'space-between',gap:8,padding:12,borderTop:'1px solid #334155'}}><small style={{color:'#94a3b8'}}>স্ক্রিপ্ট আলাদা sandbox-এ চলে, মূল সাইটের ডেটা বা লগইন অ্যাক্সেস পায় না।</small><button type="button" disabled={saving||loading} onClick={()=>void save()} style={{display:'inline-flex',alignItems:'center',gap:7,padding:'10px 15px',border:0,borderRadius:10,background:'#2563eb',color:'#fff',fontWeight:800}}><Save size={15}/>{saving?'Saving…':'Save cover code'}</button></footer>
      </section>
    </div>}
  </div>
}
