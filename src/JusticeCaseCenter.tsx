import { useEffect, useState, type FormEvent } from 'react'
import { ShieldCheck, FileText, Search, LockKeyhole, CheckCircle2, AlertTriangle } from 'lucide-react'
import './JusticeCaseCenter.css'

type Props = { supabase: any }

const CATEGORIES = [
  ['corruption','দুর্নীতি ও সরকারি অর্থ আত্মসাৎ'],['bribery','ঘুষ ও অনিয়ম'],['public_service','সরকারি সেবায় হয়রানি'],['police_misconduct','পুলিশি হয়রানি বা অসদাচরণ'],
  ['land_fraud','জমি দখল ও ভূমি জালিয়াতি'],['financial_fraud','আর্থিক প্রতারণা'],['violence','সহিংসতা ও নির্যাতন'],['harassment','হয়রানি ও হুমকি'],
  ['cybercrime','সাইবার অপরাধ'],['labour_rights','শ্রমিক অধিকার'],['consumer_rights','ভোক্তা অধিকার'],['environment','পরিবেশ ও জনস্বাস্থ্য'],
  ['human_rights','মানবাধিকার লঙ্ঘন'],['other','অন্যান্য অভিযোগ']
]

export default function JusticeCaseCenter({ supabase }: Props) {
  const [tab,setTab] = useState<'submit'|'track'>('submit')
  const [anonymous,setAnonymous] = useState(true)
  const [category,setCategory] = useState('corruption')
  const [title,setTitle] = useState('')
  const [description,setDescription] = useState('')
  const [district,setDistrict] = useState('')
  const [upazila,setUpazila] = useState('')
  const [incidentDate,setIncidentDate] = useState('')
  const [entity,setEntity] = useState('')
  const [urgency,setUrgency] = useState('normal')
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState('')
  const [receipt,setReceipt] = useState<{case_number:string;access_token:string}|null>(null)
  const [caseNumber,setCaseNumber] = useState('')
  const [accessToken,setAccessToken] = useState('')
  const [caseResult,setCaseResult] = useState<any>(null)
  const [evidenceFiles,setEvidenceFiles] = useState<File[]>([])
  const [uploadNotice,setUploadNotice] = useState('')
  const [isAdmin,setIsAdmin] = useState(false)
  const [adminCases,setAdminCases] = useState<any[]>([])
  const [adminNotice,setAdminNotice] = useState('')
  const [adminDrafts,setAdminDrafts] = useState<Record<string,{status:string;notes:string;summary:string}>>({})
  const [adminEvidenceUrls,setAdminEvidenceUrls] = useState<Record<string,string>>({})

  async function loadAdminCases() {
    const {data,error}=await supabase.functions.invoke('justice-case-intake',{body:{action:'admin-list'}})
    if(error||!data?.ok){setIsAdmin(false);return}
    setIsAdmin(true);setAdminCases(data.cases||[])
    setAdminDrafts(Object.fromEntries((data.cases||[]).map((item:any)=>[item.id,{status:item.status,notes:item.admin_notes||'',summary:item.public_summary||''}])))
  }
  useEffect(()=>{loadAdminCases()},[])
  async function saveAdminCase(id:string){
    const draft=adminDrafts[id];if(!draft)return
    setAdminNotice('আপডেট হচ্ছে…')
    const {data,error}=await supabase.functions.invoke('justice-case-intake',{body:{action:'admin-update',case_id:id,status:draft.status,admin_notes:draft.notes,public_summary:draft.summary}})
    if(error||!data?.ok){setAdminNotice(data?.message||'কেস আপডেট হয়নি।');return}
    setAdminNotice(data.message);await loadAdminCases()
  }
  async function revealAdminEvidence(caseId:string,path:string){
    const {data,error}=await supabase.functions.invoke('justice-case-intake',{body:{action:'admin-evidence',case_id:caseId,path}})
    if(error||!data?.ok){setAdminNotice(data?.message||'ফাইল খোলা যায়নি।');return}
    setAdminEvidenceUrls(current=>({...current,[path]:data.url}))
  }

  async function submit(e:FormEvent) {
    e.preventDefault()
    setBusy(true); setNotice(''); setReceipt(null)
    const {data,error} = await supabase.functions.invoke('justice-case-intake',{body:{
      action:'submit',is_anonymous:anonymous,category,title,description,district,upazila,
      incident_date:incidentDate||null,alleged_entity:entity,urgency
    }})
    setBusy(false)
    if(error || !data?.ok){setNotice(data?.message || 'অভিযোগ জমা দেওয়া যায়নি। পরে আবার চেষ্টা করুন।');return}
    setReceipt({case_number:data.case_number,access_token:data.access_token})
    setNotice(data.message)
    if(evidenceFiles.length){
      let uploaded=0
      for(const file of evidenceFiles){
        const {data:ticket,error:ticketError}=await supabase.functions.invoke('justice-case-intake',{body:{action:'create-upload',case_number:data.case_number,access_token:data.access_token,file_name:file.name,mime_type:file.type,size_bytes:file.size}})
        if(ticketError||!ticket?.ok){setUploadNotice(ticket?.message||'একটি প্রমাণ ফাইলের আপলোড লিংক তৈরি হয়নি।');continue}
        const {error:uploadError}=await supabase.storage.from('justice-evidence').uploadToSignedUrl(ticket.path,ticket.token,file,{contentType:file.type,upsert:false})
        if(uploadError){setUploadNotice('একটি প্রমাণ ফাইল আপলোড হয়নি: '+file.name);continue}
        const {data:complete,error:completeError}=await supabase.functions.invoke('justice-case-intake',{body:{action:'complete-upload',case_number:data.case_number,access_token:data.access_token,path:ticket.path}})
        if(completeError||!complete?.ok){setUploadNotice('ফাইল আপলোড হয়েছে, কিন্তু কেসে যুক্ত করার বিষয়টি যাচাই করা যায়নি।');continue}
        uploaded++
      }
      if(uploaded===evidenceFiles.length)setUploadNotice(uploaded+'টি প্রমাণ ফাইল নিরাপদে যুক্ত হয়েছে।')
      else if(uploaded>0)setUploadNotice(uploaded+'টি ফাইল যুক্ত হয়েছে; বাকি ফাইলগুলো পরে আবার চেষ্টা করুন।')
    }
    setEvidenceFiles([])
    setTitle('');setDescription('');setEntity('');setIncidentDate('')
  }

  async function track(e:FormEvent) {
    e.preventDefault();setBusy(true);setNotice('');setCaseResult(null)
    const {data,error}=await supabase.functions.invoke('justice-case-intake',{body:{action:'status',case_number:caseNumber,access_token:accessToken}})
    setBusy(false)
    if(error || !data?.ok){setNotice(data?.message || 'কেসের তথ্য পাওয়া যায়নি।');return}
    setCaseResult(data.case)
  }

  return <section className="justice-case-center" id="justice-case-center">
    <div className="jcc-heading"><span className="jcc-kicker">JUSTICE ULM · CITIZEN HELP DESK</span><h3><ShieldCheck size={22}/> নাগরিক অভিযোগ ও ন্যায়বিচার সহায়তা কেন্দ্র</h3><p>নিরাপদে অভিযোগ জমা দিন, গোপন কেস নম্বর দিয়ে অগ্রগতি দেখুন।</p></div>
    {isAdmin && <section className="jcc-admin"><div className="jcc-admin-head"><b>অ্যাডমিন অভিযোগ ব্যবস্থাপনা</b><button type="button" onClick={loadAdminCases}>রিফ্রেশ</button></div><p>শুধু অনুমোদিত Justice ULM অ্যাডমিন এই তালিকা দেখতে ও কেস আপডেট করতে পারবেন। ব্যক্তিগত অভিযোগের তথ্য পাবলিক নয়।</p>{adminCases.length===0?<small>এখনো কোনো অভিযোগ নেই।</small>:adminCases.map((item:any)=><article className="jcc-admin-case" key={item.id}><div className="jcc-admin-case-top"><b>{item.case_number}</b><small>{new Date(item.created_at).toLocaleString('bn-BD')}</small></div><h4>{item.title}</h4><p>{item.description}</p><small>{item.category} · {item.district||'জেলা উল্লেখ নেই'} · {item.upazila||'থানা উল্লেখ নেই'} · {item.is_anonymous?'অজ্ঞাতনামা':'অ্যাকাউন্ট-সংযুক্ত'} · জরুরিতা: {item.urgency}</small>{item.alleged_entity&&<p>সংশ্লিষ্ট ব্যক্তি/প্রতিষ্ঠান: {item.alleged_entity}</p>}<label>কেসের অবস্থা<select value={adminDrafts[item.id]?.status||item.status} onChange={e=>setAdminDrafts(current=>({...current,[item.id]:{...(current[item.id]||{notes:'',summary:''}),status:e.target.value}}))}><option value="submitted">জমা হয়েছে</option><option value="under_review">পর্যালোচনাধীন</option><option value="need_information">অতিরিক্ত তথ্য প্রয়োজন</option><option value="referred">রেফার করার জন্য চিহ্নিত</option><option value="resolved">নিষ্পত্তি হয়েছে</option><option value="closed">বন্ধ</option><option value="rejected">গ্রহণ করা হয়নি</option></select></label><label>অভ্যন্তরীণ নোট<textarea rows={2} value={adminDrafts[item.id]?.notes||''} onChange={e=>setAdminDrafts(current=>({...current,[item.id]:{...(current[item.id]||{status:item.status,summary:''}),notes:e.target.value}}))}/></label><label>অভিযোগকারীকে দেখানো সারাংশ<textarea rows={2} value={adminDrafts[item.id]?.summary||''} onChange={e=>setAdminDrafts(current=>({...current,[item.id]:{...(current[item.id]||{status:item.status,notes:''}),summary:e.target.value}}))}/></label>{(item.evidence_paths||[]).map((path:string)=><div className="jcc-admin-evidence" key={path}>{adminEvidenceUrls[path]?<a href={adminEvidenceUrls[path]} target="_blank" rel="noreferrer">প্রমাণ ফাইল খুলুন (২ মিনিটের নিরাপদ লিংক)</a>:<button type="button" onClick={()=>revealAdminEvidence(item.id,path)}>প্রমাণ ফাইলের নিরাপদ লিংক তৈরি করুন</button>}</div>)}<button className="jcc-submit" type="button" onClick={()=>saveAdminCase(item.id)}>কেস আপডেট সংরক্ষণ করুন</button></article>)}</section>}{adminNotice&&<p className="jcc-notice" role="status">{adminNotice}</p>}
    <div className="jcc-tabs"><button type="button" className={tab==='submit'?'active':''} onClick={()=>{setTab('submit');setNotice('')}}><FileText size={16}/> অভিযোগ জমা দিন</button><button type="button" className={tab==='track'?'active':''} onClick={()=>{setTab('track');setNotice('')}}><Search size={16}/> অভিযোগের অবস্থা</button></div>
    {tab==='submit' ? <form className="jcc-form" onSubmit={submit}>
      <label className="jcc-anonymous"><input type="checkbox" checked={anonymous} onChange={e=>setAnonymous(e.target.checked)}/><span><b><LockKeyhole size={16}/> পরিচয় গোপন রাখুন (Anonymous)</b><small>এটি চালু থাকলে আপনার Justice ULM অ্যাকাউন্টের পরিচয় অভিযোগের সঙ্গে যুক্ত হবে না।</small></span></label>
      <label>অভিযোগের ধরন<select value={category} onChange={e=>setCategory(e.target.value)}>{CATEGORIES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
      <label>অভিযোগের শিরোনাম<input required minLength={5} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="সংক্ষেপে সমস্যার শিরোনাম লিখুন"/></label>
      <label>ঘটনার বিস্তারিত বিবরণ<textarea required minLength={30} maxLength={12000} rows={5} value={description} onChange={e=>setDescription(e.target.value)} placeholder="কী ঘটেছে, কখন ঘটেছে এবং কীভাবে প্রতিকার চান তা লিখুন। অপ্রয়োজনীয় ব্যক্তিগত তথ্য লিখবেন না।"/></label>
      <div className="jcc-grid"><label>জেলা (ঐচ্ছিক)<input maxLength={100} value={district} onChange={e=>setDistrict(e.target.value)} placeholder="জেলার নাম"/></label><label>উপজেলা/থানা (ঐচ্ছিক)<input maxLength={100} value={upazila} onChange={e=>setUpazila(e.target.value)} placeholder="উপজেলা বা থানার নাম"/></label></div>
      <div className="jcc-grid"><label>ঘটনার তারিখ (ঐচ্ছিক)<input type="date" value={incidentDate} onChange={e=>setIncidentDate(e.target.value)}/></label><label>সংশ্লিষ্ট ব্যক্তি/প্রতিষ্ঠান (ঐচ্ছিক)<input maxLength={180} value={entity} onChange={e=>setEntity(e.target.value)} placeholder="যাচাইযোগ্য তথ্য দিন"/></label></div>
      <label>জরুরিতার মাত্রা<select value={urgency} onChange={e=>setUrgency(e.target.value)}><option value="normal">সাধারণ</option><option value="high">উচ্চ</option><option value="urgent">জরুরি</option></select></label>
      <label>প্রমাণ ফাইল (সর্বোচ্চ ৫টি, প্রতিটি ১০ MB)<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.mp3,.m4a,.mp4,application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/mp4,video/mp4" onChange={e=>setEvidenceFiles(Array.from(e.target.files||[]).slice(0,5))}/><small>PDF, JPG, PNG, WebP, MP3, M4A বা MP4। ফাইলগুলো private storage-এ রাখা হবে।</small>{evidenceFiles.length>0&&<small>{evidenceFiles.map(file=>file.name).join(' · ')}</small>}</label>
      <p className="jcc-warning"><AlertTriangle size={16}/> এটি Justice ULM-এর ব্যক্তিগত অভিযোগ গ্রহণ ব্যবস্থা, সরকারি জিডি/মামলা নয়। তাৎক্ষণিক বিপদে বাংলাদেশে ৯৯৯-এ যোগাযোগ করুন। অভিযোগ জমা দেওয়ার আগে সত্যতা যাচাই করুন; প্রমাণ ছাড়া কাউকে অপরাধী হিসেবে ঘোষণা করবেন না।</p>
      <button className="jcc-submit" type="submit" disabled={busy}>{busy?'জমা হচ্ছে…':'নিরাপদে অভিযোগ জমা দিন'}</button>
    </form> : <form className="jcc-form" onSubmit={track}>
      <label>কেস নম্বর<input required value={caseNumber} onChange={e=>setCaseNumber(e.target.value)} placeholder="JULM-2026-XXXXXXXX"/></label>
      <label>গোপন অ্যাক্সেস কোড<input required value={accessToken} onChange={e=>setAccessToken(e.target.value)} placeholder="জমার সময় পাওয়া গোপন কোড"/></label>
      <button className="jcc-submit" type="submit" disabled={busy}>{busy?'খোঁজা হচ্ছে…':'অবস্থা দেখুন'}</button>
      {caseResult && <div className="jcc-result"><CheckCircle2 size={18}/><div><b>{caseResult.status_label}</b><p>{caseResult.title}</p><small>{caseResult.case_number} · {new Date(caseResult.updated_at).toLocaleString('bn-BD')}</small>{caseResult.public_summary && <p>{caseResult.public_summary}</p>}<small>সংযুক্ত প্রমাণ: {caseResult.evidence_count||0}টি</small></div></div>}
    </form>}
    {notice && <p className="jcc-notice" role="status">{notice}</p>}
    {uploadNotice && <p className="jcc-notice" role="status">{uploadNotice}</p>}
    {receipt && <div className="jcc-receipt"><b><CheckCircle2 size={18}/> আপনার অভিযোগ জমা হয়েছে</b><p>এই কেস নম্বর ও অ্যাক্সেস কোড নিরাপদে সংরক্ষণ করুন। পরে অবস্থা দেখতে দুটিই লাগবে।</p><label>কেস নম্বর</label><code>{receipt.case_number}</code><label>গোপন অ্যাক্সেস কোড</label><code>{receipt.access_token}</code><button type="button" onClick={()=>navigator.clipboard?.writeText(receipt.case_number+'\n'+receipt.access_token)}>কেসের তথ্য কপি করুন</button></div>}
    <p className="jcc-privacy-note"><LockKeyhole size={14}/> অভিযোগের তথ্য পাবলিক ফিডে প্রকাশ হয় না। পরিচয় গোপন রাখলে আপনার অ্যাকাউন্টের সঙ্গে কেস যুক্ত করা হয় না।</p>
  </section>
}
