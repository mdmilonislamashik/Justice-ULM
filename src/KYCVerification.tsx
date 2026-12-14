import { useEffect, useRef, useState } from 'react'
import { ShieldCheck, Upload, CheckCircle2, XCircle, LogOut, Eye, RefreshCw } from 'lucide-react'
import { supabase } from './lib/supabase'

type Submission = {
  id: string
  user_id: string
  nid_front_path: string|null
  nid_back_path: string|null
  selfie_path: string|null
  status: 'pending_review'|'approved'|'rejected'
  review_note: string|null
  submitted_at: string
}

const bucket = 'kyc-documents'
const validFile = (file: File) => ['image/jpeg','image/png','image/webp'].includes(file.type) && file.size <= 5*1024*1024

export default function KYCVerification({userId,onVerified,onLogout}:{userId:string;onVerified:()=>void;onLogout:()=>void}) {
  const [selfie,setSelfie]=useState<File|null>(null)
  const [status,setStatus]=useState<Submission|null>(null)
  const [isAdmin,setIsAdmin]=useState(false)
  const [adminView,setAdminView]=useState(true)
  const [rows,setRows]=useState<Submission[]>([])
  const [urls,setUrls]=useState<Record<string,string>>({})
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [note,setNote]=useState('')
  const [reviewNotes,setReviewNotes]=useState<Record<string,string>>({})
  const [busyId,setBusyId]=useState('')
  const [cameraOpen,setCameraOpen]=useState(false)
  const [cameraError,setCameraError]=useState('')
  const videoRef=useRef<HTMLVideoElement|null>(null)
  const streamRef=useRef<MediaStream|null>(null)

  async function load() {
    if(!supabase)return
    setLoading(true)
    const client = supabase
    const [own,admin]=await Promise.all([
      supabase.from('kyc_submissions').select('*').eq('user_id',userId).maybeSingle(),
      supabase.rpc('is_ad_center_admin')
    ])
    if(own.error)setNote('KYC তথ্য লোড করা যায়নি: '+own.error.message)
    else setStatus(own.data as Submission|null)
    const adminFlag=Boolean(admin.data) && !admin.error
    setIsAdmin(adminFlag)
    if(adminFlag){
      const {data,error}=await supabase.from('kyc_submissions').select('*').order('submitted_at',{ascending:true}).limit(100)
      if(error)setNote('অ্যাডমিন তালিকা লোড করা যায়নি: '+error.message)
      else {
        const items=(data||[]) as Submission[]
        setRows(items)
        const paths=items.map(x=>x.selfie_path).filter((path):path is string=>Boolean(path))
        const pairs=await Promise.all(paths.map(async path=>{
          const {data:signed}=await client.storage.from(bucket).createSignedUrl(path,300)
          return [path,signed?.signedUrl||''] as const
        }))
        setUrls(Object.fromEntries(pairs))
      }
    }
    setLoading(false)
  }
  useEffect(()=>{load()},[userId])
  useEffect(()=>{
    if(!cameraOpen)return
    let cancelled=false
    navigator.mediaDevices?.getUserMedia({video:{facingMode:'user'},audio:false})
      .then(stream=>{
        if(cancelled){stream.getTracks().forEach(track=>track.stop());return}
        streamRef.current=stream
        if(videoRef.current)videoRef.current.srcObject=stream
        setCameraError('')
      })
      .catch(()=>setCameraError('ক্যামেরা চালু করা যায়নি। ব্রাউজারের Camera permission দিন অথবা নিচের বিকল্পে সেলফি ছবি আপলোড করুন।'))
    return ()=>{
      cancelled=true
      streamRef.current?.getTracks().forEach(track=>track.stop())
      streamRef.current=null
    }
  },[cameraOpen])
  function captureSelfie(){
    const video=videoRef.current
    if(!video||!video.videoWidth||!video.videoHeight){setCameraError('ক্যামেরার ছবি প্রস্তুত হয়নি। আবার চেষ্টা করুন।');return}
    const canvas=document.createElement('canvas')
    canvas.width=video.videoWidth;canvas.height=video.videoHeight
    const context=canvas.getContext('2d')
    if(!context){setCameraError('ছবি তৈরি করা যায়নি।');return}
    context.drawImage(video,0,0,canvas.width,canvas.height)
    canvas.toBlob(blob=>{
      if(!blob){setCameraError('সেলফি সংরক্ষণ করা যায়নি।');return}
      setSelfie(new File([blob],'kyc-selfie.jpg',{type:'image/jpeg'}))
      setCameraOpen(false);setCameraError('')
    },'image/jpeg',0.9)
  }

  async function submit(e:React.FormEvent) {
    e.preventDefault()
    if(!supabase||!selfie)return
    if(!validFile(selfie)){setNote('ফেস ভেরিফিকেশন ছবি JPG, PNG বা WEBP হতে হবে এবং ৫ MB-এর মধ্যে রাখতে হবে।');return}
    setSaving(true);setNote('')
    const stamp=crypto.randomUUID()
    const files=[['selfie',selfie]] as const
    const paths:string[]=[]
    for(const [kind,file] of files){
      const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'
      const path=userId+'/'+stamp+'-'+kind+'.'+ext
      const {error}=await supabase.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false})
      if(error){setSaving(false);setNote('নিরাপদ আপলোড ব্যর্থ হয়েছে: '+error.message);return}
      paths.push(path)
    }
    const payload={user_id:userId,nid_front_path:null,nid_back_path:null,selfie_path:paths[0],status:'pending_review',review_note:null,submitted_at:new Date().toISOString(),reviewed_at:null,reviewed_by:null}
    const {error}=await supabase.from('kyc_submissions').upsert(payload,{onConflict:'user_id'})
    setSaving(false)
    if(error){setNote('আবেদন জমা হয়নি: '+error.message);return}
    setSelfie(null);setNote('আপনার ফেস ভেরিফিকেশন আবেদন জমা হয়েছে। অ্যাডমিন পর্যালোচনা করে সিদ্ধান্ত জানাবেন।')
    await load()
  }

  async function review(row:Submission,decision:'approved'|'rejected'){
    if(!supabase)return
    setBusyId(row.id)
    const {error}=await supabase.from('kyc_submissions').update({
      status:decision,
      review_note:(reviewNotes[row.id]||'').trim()||null,
      reviewed_at:new Date().toISOString(),
      reviewed_by:userId
    }).eq('id',row.id)
    setBusyId('')
    if(error)setNote('সিদ্ধান্ত সংরক্ষণ হয়নি: '+error.message)
    else {setNote(decision==='approved'?'পরিচয় যাচাই অনুমোদিত হয়েছে।':'আবেদন বাতিল করা হয়েছে।');await load()}
  }

  if(loading)return <section className="kyc-shell"><div className="kyc-card">KYC তথ্য লোড হচ্ছে…</div></section>
  if(isAdmin && adminView)return <section className="kyc-shell"><div className="kyc-card kyc-admin">
    <div className="kyc-brand"><ShieldCheck size={30}/><div><b>JUSTICE ULM</b><span>পরিচয় যাচাই অ্যাডমিন</span></div></div>
    <h1>ম্যানুয়াল KYC পর্যালোচনা</h1>
    <p>ব্যবহারকারীর জমা দেওয়া ফেস ভেরিফিকেশন ছবি পর্যালোচনা করে অনুমোদন বা বাতিল করুন।</p>
    <button className="kyc-primary" onClick={()=>setAdminView(false)}>নিজের KYC আবেদন / সেলফি ক্যাপচার খুলুন</button>
    <button className="kyc-logout" onClick={onVerified}>অ্যাডমিন হিসেবে প্ল্যাটফর্মে প্রবেশ করুন</button>
    <p className="kyc-pending-count">অপেক্ষমাণ ফেস যাচাই: {rows.filter(row=>row.status==="pending_review").length}</p>
    {rows.filter(row=>row.status==="pending_review").length===0?<p>এখন কোনো অপেক্ষমাণ আবেদন নেই।</p>:rows.filter(row=>row.status==="pending_review").map(row=><article className="kyc-review-row" key={row.id}>
      <div className="kyc-review-head"><b>{row.user_id}</b><span className={'kyc-status '+row.status}>{row.status==='pending_review'?'পর্যালোচনাধীন':row.status==='approved'?'অনুমোদিত':'বাতিল'}</span></div>
      <small>জমা: {new Date(row.submitted_at).toLocaleString('en-US')}</small>
      {row.selfie_path&&<div className="kyc-images"><a href={urls[row.selfie_path]} target="_blank" rel="noreferrer"><img src={urls[row.selfie_path]} alt="ফেস ভেরিফিকেশন ছবি"/><span><Eye size={14}/>ফেস ভেরিফিকেশন ছবি</span></a></div>}
      {row.review_note&&<p className="kyc-review-note">আগের নোট: {row.review_note}</p>}
      {row.status==='pending_review'&&<><textarea value={reviewNotes[row.id]||''} onChange={e=>setReviewNotes(v=>({...v,[row.id]:e.target.value}))} placeholder="ঐচ্ছিক পর্যালোচনা নোট / বাতিলের কারণ"/><div className="kyc-review-actions"><button disabled={busyId===row.id} onClick={()=>review(row,'rejected')} className="kyc-reject"><XCircle size={16}/> বাতিল</button><button disabled={busyId===row.id} onClick={()=>review(row,'approved')} className="kyc-approve"><CheckCircle2 size={16}/> অনুমোদন</button></div></>}
    </article>)}
    {note&&<p className="kyc-note">{note}</p>}
    <button className="kyc-logout" onClick={onLogout}><LogOut size={16}/> লগআউট</button>
  </div></section>


  return <section className="kyc-shell"><div className="kyc-card">
    <style>{`
      .kyc-selfie-capture{display:grid;gap:10px;padding:15px;border:1px solid rgba(100,116,139,.25);border-radius:14px;background:rgba(100,116,139,.05)}
      .kyc-selfie-capture>p{margin:0;font-size:13px;color:var(--muted,#64748b);line-height:1.6}
      .kyc-selfie-ready{display:flex;align-items:center;gap:8px;color:#15803d;font-size:13px;font-weight:700}
      .kyc-camera-box{display:grid;gap:10px}
      .kyc-camera-box video{width:100%;max-height:340px;object-fit:cover;transform:scaleX(-1);border-radius:12px;background:#0f172a}
      .kyc-selfie-fallback{font-size:12px}
      .kyc-selfie-fallback input{margin-top:8px}
    `}</style>
    <div className="kyc-brand"><ShieldCheck size={30}/><div><b>JUSTICE ULM</b><span>নিরাপদ অ্যাকাউন্ট যাচাই</span></div></div>
    <h1>ফেস ভেরিফিকেশন</h1>
    <p>Justice ULM-এর কিছু সংরক্ষিত সুবিধা ব্যবহারের আগে পরিচয় যাচাই প্রয়োজন হতে পারে। সাধারণ পোস্ট, ছবি ও ভিডিও প্রকাশের জন্য KYC অনুমোদন বাধ্যতামূলক নয়। শুধু নিজের মুখের পরিষ্কার ছবি দিয়ে আবেদন জমা দিন। NID কার্ড, NID নম্বর বা অন্য কোনো পরিচয়পত্র লাগবে না। আপনার ছবি ব্যক্তিগত স্টোরেজে রাখা হবে এবং শুধু অনুমোদিত যাচাইকারী দেখতে পারবেন।</p>
    {isAdmin&&<button type="button" className="kyc-logout" onClick={()=>setAdminView(true)}>অ্যাডমিন পর্যালোচনায় ফিরে যান</button>}
    {!isAdmin&&status?.status==='approved'?<div className="kyc-success"><CheckCircle2/> আপনার পরিচয় যাচাই সম্পন্ন হয়েছে। <button onClick={onVerified}>প্ল্যাটফর্মে প্রবেশ করুন</button></div>:!isAdmin&&status?.status==='pending_review'?<div className="kyc-pending"><RefreshCw/> আপনার আবেদন পর্যালোচনাধীন। অ্যাডমিন অনুমোদন না দেওয়া পর্যন্ত সামাজিক ফিচার বন্ধ থাকবে।</div>:<form onSubmit={submit} className="kyc-form">
      {status?.status==='rejected'&&<div className="kyc-rejected"><b>আগের আবেদনটি অনুমোদিত হয়নি।</b><span>{status.review_note||'পরিষ্কার মুখের ছবি দিয়ে আবার আবেদন করুন।'}</span></div>}
      <div className="kyc-selfie-capture"><b>আপনার মুখের ছবি দিয়ে ফেস ভেরিফিকেশন করুন</b><p>ক্যামেরার দিকে সরাসরি তাকান। মুখ পরিষ্কারভাবে দেখা যেতে হবে। মাস্ক বা সানগ্লাস খুলে ছবি তুলুন। NID বা অন্য কোনো নথি দেবেন না।</p>
        {selfie&&<div className="kyc-selfie-ready"><CheckCircle2 size={17}/> সেলফি ছবি প্রস্তুত: {selfie.name}</div>}
        {cameraOpen?<div className="kyc-camera-box"><video ref={videoRef} autoPlay playsInline muted/><button type="button" className="kyc-primary" onClick={captureSelfie}>ছবি তুলুন</button><button type="button" className="kyc-logout" onClick={()=>setCameraOpen(false)}>ক্যামেরা বন্ধ করুন</button></div>:<button type="button" className="kyc-primary" onClick={()=>{setCameraError('');setCameraOpen(true)}}>ক্যামেরা চালু করে সেলফি তুলুন</button>}
        {cameraError&&<p className="kyc-note">{cameraError}</p>}
        <label className="kyc-selfie-fallback">ক্যামেরা কাজ না করলে মুখের ছবি আপলোড করুন<input required={!selfie} type="file" accept="image/jpeg,image/png,image/webp" capture="user" onChange={e=>setSelfie(e.target.files?.[0]||null)}/></label>
      </div>
      <label className="kyc-consent"><input type="checkbox" required/> আমি নিশ্চিত করছি যে ছবিটি আমার নিজের মুখের ছবি এবং ফেস ভেরিফিকেশনের জন্য এটি ব্যবহারে সম্মতি দিচ্ছি।</label>
      <button className="kyc-primary" disabled={saving}>{saving?'নিরাপদে জমা হচ্ছে…':'ফেস ভেরিফিকেশন আবেদন জমা দিন'}</button>
    </form>}
    <div className="kyc-privacy"><b>গোপনীয়তা ও সীমাবদ্ধতা</b><p>এটি অ্যাডমিনের ম্যানুয়াল ফেস-ছবি পর্যালোচনা। এটি স্বয়ংক্রিয় Face ID, লাইভনেস ডিটেকশন বা সরকারি ডাটাবেস যাচাই নয়। কোনো NID বা ফিঙ্গারপ্রিন্ট তথ্য সংগ্রহ করা হয় না।</p></div>
    {note&&<p className="kyc-note">{note}</p>}
    <button className="kyc-logout" onClick={onLogout}><LogOut size={16}/> লগআউট</button>
  </div></section>
}
