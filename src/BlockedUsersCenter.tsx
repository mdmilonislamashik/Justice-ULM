import { useEffect, useState } from 'react'
import { LoaderCircle, Shield, UserRound, Unlock, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type BlockedProfile = { id:string; username:string|null; display_name:string|null; avatar_url:string|null; created_at:string }

export default function BlockedUsersCenter({userId,onClose,onNotice}:{userId:string;onClose:()=>void;onNotice:(message:string)=>void}) {
  const [rows,setRows]=useState<BlockedProfile[]>([])
  const [loading,setLoading]=useState(true)
  const [busyId,setBusyId]=useState<string|null>(null)
  const [error,setError]=useState('')

  const load=async()=>{
    if(!supabase){setError('Account connection is unavailable.');setLoading(false);return}
    setLoading(true);setError('')
    const {data:blocks,error:blockError}=await supabase.from('user_blocks').select('blocked_user_id,created_at').eq('blocker_id',userId).order('created_at',{ascending:false})
    if(blockError){setError(blockError.message);setLoading(false);return}
    const ids=(blocks||[]).map(row=>row.blocked_user_id)
    if(!ids.length){setRows([]);setLoading(false);return}
    const {data:profiles,error:profileError}=await supabase.from('profiles').select('id,username,display_name,avatar_url').in('id',ids)
    if(profileError){setError(profileError.message);setLoading(false);return}
    const byId=new Map((profiles||[]).map(profile=>[profile.id,profile]))
    setRows((blocks||[]).map(row=>({id:row.blocked_user_id,username:byId.get(row.blocked_user_id)?.username||null,display_name:byId.get(row.blocked_user_id)?.display_name||null,avatar_url:byId.get(row.blocked_user_id)?.avatar_url||null,created_at:row.created_at})))
    setLoading(false)
  }

  useEffect(()=>{void load()},[userId])

  const unblock=async(id:string)=>{
    if(!supabase||busyId)return
    if(!window.confirm('এই ব্যবহারকারীকে Unblock করবেন?'))return
    setBusyId(id)
    const {error}=await supabase.from('user_blocks').delete().eq('blocker_id',userId).eq('blocked_user_id',id)
    setBusyId(null)
    if(error){onNotice('Unblock করা যায়নি: '+error.message);return}
    setRows(current=>current.filter(row=>row.id!==id))
    onNotice('ব্যবহারকারীকে Unblock করা হয়েছে।')
  }

  return <div className="blocked-users-overlay" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}>
    <section className="blocked-users-dialog" role="dialog" aria-modal="true" aria-labelledby="blocked-users-title">
      <style>{`.blocked-users-overlay{position:fixed;inset:0;z-index:1200;background:rgba(5,12,24,.68);display:grid;place-items:center;padding:16px}.blocked-users-dialog{width:min(100%,620px);max-height:min(82vh,760px);overflow:auto;background:#fff;color:#172033;border:1px solid #dbe3ee;border-radius:20px;box-shadow:0 24px 80px rgba(0,0,0,.28);padding:20px}.blocked-users-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}.blocked-users-head h2{font-size:20px;margin:0}.blocked-users-close{border:0;background:#eef2f7;border-radius:10px;width:38px;height:38px;display:grid;place-items:center}.blocked-users-intro{color:#64748b;font-size:13px;margin:0 0 16px}.blocked-users-row{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #e8edf3}.blocked-users-avatar{width:42px;height:42px;flex:0 0 42px;border-radius:50%;background:#e9eff8;display:grid;place-items:center;overflow:hidden}.blocked-users-avatar img{width:100%;height:100%;object-fit:cover}.blocked-users-person{min-width:0;flex:1}.blocked-users-person strong,.blocked-users-person span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.blocked-users-person span{font-size:12px;color:#64748b}.blocked-users-unblock{border:1px solid #cbd5e1;background:#fff;border-radius:10px;padding:8px 11px;color:#1e3a5f;font-weight:650}.blocked-users-empty,.blocked-users-error{padding:24px 12px;text-align:center;color:#64748b;background:#f8fafc;border-radius:14px}`}</style>
      <div className="blocked-users-head"><h2 id="blocked-users-title"><Shield size={20} style={{verticalAlign:'-4px',marginRight:8}}/>Blocked users</h2><button type="button" className="blocked-users-close" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      <p className="blocked-users-intro">আপনি যাদের Block করেছেন, তারা এখানে দেখা যাবে। Unblock করলে তাদের সঙ্গে সংযোগ আবার চালু হতে পারে।</p>
      {loading?<div className="blocked-users-empty"><LoaderCircle size={22}/> Loading…</div>:error?<div className="blocked-users-error">{error}</div>:rows.length===0?<div className="blocked-users-empty">আপনার Block করা কোনো ব্যবহারকারী নেই।</div>:rows.map(row=><div className="blocked-users-row" key={row.id}>
        <div className="blocked-users-avatar">{row.avatar_url?<img src={row.avatar_url} alt=""/>:<UserRound size={20}/>}</div>
        <div className="blocked-users-person"><strong>{row.display_name||row.username||'Justice ULM user'}</strong><span>{row.username?'@'+row.username:'Account unavailable'}</span></div>
        <button type="button" className="blocked-users-unblock" onClick={()=>void unblock(row.id)} disabled={busyId===row.id}>{busyId===row.id?<LoaderCircle size={15}/>:<><Unlock size={14}/> Unblock</>}</button>
      </div>)}
      <div style={{display:'flex',justifyContent:'flex-end',marginTop:16}}><button type="button" className="blocked-users-unblock" onClick={onClose}>Close</button></div>
    </section>
  </div>
}
