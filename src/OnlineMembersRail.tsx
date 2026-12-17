import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, UserPlus, UserCheck, Check, X } from 'lucide-react'

type Profile = { id:string; display_name:string|null; username:string|null; avatar_url:string|null; is_active?:boolean|null; admin_deleted_at?:string|null; admin_banned_until?:string|null }
type Request = { id:string; sender_id:string; recipient_id:string; status:'pending'|'accepted'|'declined'; created_at?:string }
type Member = Profile & { request:Request|null; direction:'incoming'|'outgoing'|'accepted'|null }

export default function OnlineMembersRail({supabase,currentUserId,onlineUserIds,onOpenProfile}:{supabase:any;currentUserId:string;onlineUserIds:string[];onOpenProfile:(id:string)=>void}) {
  const rail = useRef<HTMLDivElement|null>(null)
  const [members,setMembers] = useState<Member[]>([])
  const [busyId,setBusyId] = useState<string|null>(null)
  const [message,setMessage] = useState('')

  useEffect(() => {
    let active = true
    const ids = [...new Set(onlineUserIds.filter(id => id && id !== currentUserId))].slice(0,40)
    if (!supabase || !currentUserId || !ids.length) { setMembers([]); setMessage(''); return () => { active=false } }
    const load = async () => {
      const [profiles,requests] = await Promise.all([
        supabase.from('profiles').select('id,display_name,username,avatar_url,is_active,admin_deleted_at,admin_banned_until').in('id',ids).eq('is_active',true).is('admin_deleted_at',null),
        supabase.from('friend_requests').select('id,sender_id,recipient_id,status,created_at').or('sender_id.eq.'+currentUserId+',recipient_id.eq.'+currentUserId).order('created_at',{ascending:false}).limit(300)
      ])
      if (!active) return
      if (profiles.error || requests.error) { setMembers([]); setMessage('অনলাইন সদস্য বা বন্ধুত্বের তথ্য লোড করা যায়নি।'); return }
      const byUser = new Map<string,Request>()
      for (const request of (requests.data||[]) as Request[]) {
        const other = request.sender_id === currentUserId ? request.recipient_id : request.sender_id
        if (!byUser.has(other)) byUser.set(other,request)
      }
      const next = ((profiles.data||[]) as Profile[]).filter(p => p.id !== currentUserId && !p.admin_deleted_at && (!p.admin_banned_until || new Date(p.admin_banned_until).getTime() <= Date.now()))
        .map(p => {
          const request = byUser.get(p.id) || null
          const direction = request?.status === 'accepted' ? 'accepted' : request?.status === 'pending' ? (request.sender_id === currentUserId ? 'outgoing' : 'incoming') : null
          return {...p,request,direction} as Member
        })
      setMembers(next); setMessage('')
    }
    void load()
    return () => { active=false }
  },[supabase,currentUserId,onlineUserIds])

  async function sendRequest(member:Member) {
    if (!supabase || busyId) return
    setBusyId(member.id); setMessage('')
    try {
      if (member.request?.status === 'declined') {
        const {error} = await supabase.from('friend_requests').delete().eq('id',member.request.id)
        if (error) throw error
      }
      const {data,error} = await supabase.from('friend_requests').insert({sender_id:currentUserId,recipient_id:member.id,status:'pending'}).select('id,sender_id,recipient_id,status,created_at').single()
      if (error) throw error
      setMembers(current => current.map(item => item.id===member.id ? {...item,request:data,direction:'outgoing'} : item))
    } catch(error:any) { setMessage(error?.message || 'Friend request পাঠানো যায়নি।') }
    finally { setBusyId(null) }
  }

  async function respond(member:Member,status:'accepted'|'declined') {
    if (!supabase || !member.request || member.direction!=='incoming' || busyId) return
    setBusyId(member.id); setMessage('')
    try {
      const {data,error} = await supabase.from('friend_requests').update({status,updated_at:new Date().toISOString()}).eq('id',member.request.id).eq('recipient_id',currentUserId).eq('status','pending').select('id,sender_id,recipient_id,status,created_at').maybeSingle()
      if (error) throw error
      if (!data) throw new Error('অনুরোধটি আর অপেক্ষমাণ নেই।')
      setMembers(current => current.map(item => item.id===member.id ? {...item,request:data,direction:status==='accepted'?'accepted':null} : item))
    } catch(error:any) { setMessage(error?.message || 'Friend request আপডেট করা যায়নি।') }
    finally { setBusyId(null) }
  }

  return <section className="online-members-rail" aria-label="অনলাইনে সক্রিয় সদস্য">
    <style>{`
      .online-members-rail{grid-column:1/-1;min-width:0;margin:5px 0 14px;padding:15px;border:1px solid #dce9f5;border-radius:18px;background:linear-gradient(145deg,#fff,#f7fbff);box-shadow:0 8px 24px rgba(27,75,120,.07)}
      .online-members-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
      .online-members-title{display:flex;align-items:center;gap:8px;color:#173451;font-size:15px;font-weight:850}
      .online-members-count{padding:4px 8px;border:1px solid #c8efd8;border-radius:999px;background:#e8f8ef;color:#17804a;font-size:11px;white-space:nowrap}
      .online-members-count i{display:inline-block;width:7px;height:7px;margin-right:5px;border-radius:50%;background:#20b86a}
      .online-members-controls{display:flex;gap:6px}
      .online-members-controls button{display:grid;place-items:center;width:30px;height:30px;border:1px solid #d8e4ef;border-radius:9px;background:#fff;color:#42617d}
      .online-members-track{display:flex;gap:11px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:thin;scrollbar-color:#b8cfe2 transparent;padding:2px 1px 9px;touch-action:pan-x;cursor:grab}
      .online-members-track:active{cursor:grabbing}
      .online-member-card{flex:0 0 205px;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;gap:7px;min-width:0;padding:13px 11px;border:1px solid #e1eaf2;border-radius:15px;background:#fff;text-align:center}
      .online-member-avatar-wrap{position:relative;border:0;background:none;padding:0}
      .online-member-avatar{display:grid;place-items:center;width:52px;height:52px;overflow:hidden;border-radius:50%;background:#e7f0fa;color:#25557d;font-size:20px;font-weight:850}
      .online-member-avatar img{width:100%;height:100%;object-fit:cover}
      .online-member-dot{position:absolute;right:0;bottom:1px;width:12px;height:12px;border:2px solid #fff;border-radius:50%;background:#20b86a}
      .online-member-name{max-width:100%;overflow:hidden;border:0;background:none;color:#183550;font-size:13px;font-weight:850;text-overflow:ellipsis;white-space:nowrap}
      .online-member-username{max-width:100%;overflow:hidden;color:#718198;font-size:11px;text-overflow:ellipsis;white-space:nowrap}
      .online-member-id{color:#8492a4;font-size:10px;font-variant-numeric:tabular-nums}
      .online-member-request-id{color:#54718e;font-size:9px;font-variant-numeric:tabular-nums}
      .online-member-actions{display:flex;gap:6px;width:100%;margin-top:3px}
      .online-member-actions button{flex:1;min-height:31px;padding:6px 7px;border:1px solid #cbddec;border-radius:9px;background:#f2f8fd;color:#24557f;font-size:11px;font-weight:800}
      .online-member-actions button.primary{border-color:#245f91;background:#245f91;color:#fff}
      .online-member-actions button.reject{background:#fff7f7;border-color:#f1d5d5;color:#a54848}
      .online-member-actions button:disabled{opacity:.62}
      .online-members-empty{padding:15px 10px;color:#7b899a;font-size:12px;text-align:center}
      .online-members-message{margin:7px 0 0;color:#a64a4a;font-size:11px}
      @media(max-width:600px){.online-members-rail{padding:12px;border-radius:15px}.online-member-card{flex-basis:174px}.online-members-title{font-size:14px}}
    `}</style>
    <div className="online-members-head">
      <div className="online-members-title">● অনলাইনে সক্রিয় সদস্য <span className="online-members-count"><i/>{members.length} Online</span></div>
      <div className="online-members-controls">
        <button type="button" aria-label="আগের সদস্য" onClick={()=>rail.current?.scrollBy({left:-230,behavior:'smooth'})}><ChevronLeft size={17}/></button>
        <button type="button" aria-label="পরের সদস্য" onClick={()=>rail.current?.scrollBy({left:230,behavior:'smooth'})}><ChevronRight size={17}/></button>
      </div>
    </div>
    {members.length ? <div className="online-members-track" ref={rail}>
      {members.map(member=><article className="online-member-card" key={member.id}>
        <button type="button" className="online-member-avatar-wrap" onClick={()=>onOpenProfile(member.id)} aria-label="প্রোফাইল দেখুন">
          <span className="online-member-avatar">{member.avatar_url?<img src={member.avatar_url} alt=""/>:(member.display_name||member.username||'J').slice(0,1).toUpperCase()}</span><span className="online-member-dot"/>
        </button>
        <button type="button" className="online-member-name" onClick={()=>onOpenProfile(member.id)}>{member.display_name||member.username||'Justice ULM সদস্য'}</button>
        <span className="online-member-username">{member.username?'@'+member.username:'Justice ULM'}</span>
        <span className="online-member-id">ULM ID: {member.id.slice(0,8).toUpperCase()}</span>
        {member.request?.status==='pending'&&<span className="online-member-request-id">REQ ID: {member.request.id.slice(0,8).toUpperCase()}</span>}
        <div className="online-member-actions">
          {member.direction==='accepted'?<button type="button" disabled><UserCheck size={13}/> বন্ধু</button>
          :member.direction==='outgoing'?<button type="button" disabled>অনুরোধ পাঠানো হয়েছে</button>
          :member.direction==='incoming'?<>
            <button type="button" className="primary" disabled={busyId===member.id} onClick={()=>void respond(member,'accepted')}><Check size={13}/> গ্রহণ</button>
            <button type="button" className="reject" disabled={busyId===member.id} onClick={()=>void respond(member,'declined')}><X size={13}/> বাতিল</button>
          </>:<button type="button" className="primary" disabled={busyId===member.id} onClick={()=>void sendRequest(member)}><UserPlus size={13}/> বন্ধু যোগ</button>}
        </div>
      </article>)}
    </div>:<div className="online-members-empty">এই মুহূর্তে দেখানোর মতো অনলাইন সদস্য নেই। সদস্যরা সক্রিয় হলে এখানে দেখা যাবে।</div>}
    {message&&<p className="online-members-message" role="status">{message}</p>}
  </section>
}
