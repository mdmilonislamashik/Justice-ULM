import {useCallback,useEffect,useRef,useState} from 'react'
import type {CSSProperties,FormEvent} from 'react'
import {Room,RoomEvent,Track} from 'livekit-client'
import {supabase} from './lib/supabase'

type Person={id:string;username:string|null;display_name:string|null}
type Call={id:string;created_by:string;call_type:'voice'|'video';status:string;created_at:string}
type Session={id:string;host_user_id:string;title:string;description:string|null;status:string;scheduled_at:string|null}
type Api={success:boolean;error?:string;token?:string;server_url?:string;call?:Call;session?:Session;calls?:Call[];sessions?:Session[];messages?:any[]}
type ActiveConnection={id:string;kind:'call'|'session';callType:'voice'|'video';createdBy:string}
const shell:CSSProperties={position:'fixed',inset:0,zIndex:1000,overflowY:'auto',background:'radial-gradient(circle at 15% 0%,#253c72,#0b1222 58%)',color:'#f8fafc',padding:'max(16px,env(safe-area-inset-top)) 16px 28px',fontFamily:'Inter,system-ui,sans-serif'}
const panel:CSSProperties={background:'linear-gradient(145deg,#182945,#101a2d)',border:'1px solid #344767',borderRadius:18,padding:18}
const field:CSSProperties={width:'100%',boxSizing:'border-box',border:'1px solid #475569',borderRadius:10,padding:11,background:'#0b1425',color:'#fff',font:'inherit',marginTop:7}
const btn:CSSProperties={border:0,borderRadius:10,padding:'10px 13px',background:'linear-gradient(135deg,#6179ef,#895cf6)',color:'#fff',fontWeight:700,cursor:'pointer'}
export default function CommunicationsHub({userId,onClose,onNotice}:{userId:string;onClose:()=>void;onNotice:(s:string)=>void}){
 const [tab,setTab]=useState<'calls'|'chat'|'sessions'>('calls'),[query,setQuery]=useState(''),[people,setPeople]=useState<Person[]>([]),[calls,setCalls]=useState<Call[]>([]),[sessions,setSessions]=useState<Session[]>([]),[activeConnection,setActiveConnection]=useState<ActiveConnection|null>(null),[liveStreams,setLiveStreams]=useState<Session[]>([]),[selected,setSelected]=useState<Session|null>(null),[messages,setMessages]=useState<any[]>([]),[message,setMessage]=useState(''),[title,setTitle]=useState(''),[description,setDescription]=useState(''),[scheduledAt,setScheduledAt]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const [micEnabled,setMicEnabled]=useState(true),[cameraEnabled,setCameraEnabled]=useState(false),[mediaStatus,setMediaStatus]=useState(''),[audioNeedsGesture,setAudioNeedsGesture]=useState(false)
 const roomRef=useRef<Room|null>(null),mediaRef=useRef<HTMLDivElement|null>(null)
 const api=useCallback(async(payload:Record<string,unknown>):Promise<Api>=>{if(!supabase)throw Error('Supabase সংযোগ নেই');const {data,error}=await supabase.functions.invoke('communications-api',{body:payload});if(error)throw Error(error.message);if(!data?.success)throw Error(data?.error||'অনুরোধ সম্পন্ন হয়নি');return data as Api},[])
 const loadCalls=useCallback(async()=>{try{const d=await api({action:'call_list'});setCalls(d.calls||[])}catch(e){setError(e instanceof Error?e.message:'কল তালিকা লোড হয়নি')}},[api])
 const loadSessions=useCallback(async()=>{try{const d=await api({action:'schedule_list'});setSessions(d.sessions||[])}catch(e){setError(e instanceof Error?e.message:'সেশন লোড হয়নি')}},[api])
 const loadLiveStreams=useCallback(async()=>{if(!supabase)return;try{const {data,error}=await supabase.functions.invoke('live-video-api',{body:{action:'list'}});if(error)throw error;if(!data?.success)throw Error(data?.error||'লাইভ তালিকা পাওয়া যায়নি');setLiveStreams(data.sessions||[])}catch(e){setError(e instanceof Error?e.message:'লাইভ তালিকা লোড হয়নি')}},[])
 useEffect(()=>{void loadCalls();void loadSessions();void loadLiveStreams()},[loadCalls,loadSessions,loadLiveStreams])
 useEffect(()=>{const id=window.setInterval(()=>{void loadCalls();void loadSessions();void loadLiveStreams()},12000);return()=>window.clearInterval(id)},[loadCalls,loadSessions,loadLiveStreams])
 useEffect(()=>{
  if(tab!=='chat'||!selected)return
  let active=true
  const refreshChat=async()=>{
   try{
    const d=await api({action:'chat_list',session_id:selected.id})
    if(active)setMessages(d.messages||[])
   }catch(e){
    if(active)setError(e instanceof Error?e.message:'লাইভ চ্যাট আপডেট করা যায়নি')
   }
  }
  const timer=window.setInterval(()=>{void refreshChat()},2500)
  return()=>{active=false;window.clearInterval(timer)}
 },[tab,selected?.id,api])
  const closeRoom=useCallback(async()=>{await roomRef.current?.disconnect();roomRef.current=null;mediaRef.current?.replaceChildren();setActiveConnection(null);setMicEnabled(true);setCameraEnabled(false);setMediaStatus('');setAudioNeedsGesture(false)},[])
 useEffect(()=>()=>{void roomRef.current?.disconnect()},[])
  const connect=async(d:Api,kind:'voice'|'video',connectionKind:'call'|'session'='call')=>{
   if(!d.token||!d.server_url)throw Error('LiveKit token পাওয়া যায়নি');
   if(!window.isSecureContext)throw Error('ক্যামেরা ও মাইক্রোফোন ব্যবহারের জন্য HTTPS সংযোগ প্রয়োজন।');
   if(!navigator.mediaDevices?.getUserMedia)throw Error('এই ব্রাউজারে ক্যামেরা ও মাইক্রোফোন সুবিধা পাওয়া যাচ্ছে না।');
   const room=new Room({adaptiveStream:true,dynacast:true});
   roomRef.current=room;
   setActiveConnection({id:d.call?.id||d.session?.id||'',kind:connectionKind,callType:kind,createdBy:d.call?.created_by||d.session?.host_user_id||userId});
   setMediaStatus('LiveKit-এ সংযোগ হচ্ছে…');
   room.on(RoomEvent.TrackSubscribed,track=>{
    const el=track.attach();
    el.autoplay=true;
    if('playsInline' in el)(el as HTMLVideoElement).playsInline=true;
    if(track.kind===Track.Kind.Video){
     el.style.width='min(100%,420px)';el.style.maxHeight='380px';el.style.objectFit='cover';el.style.borderRadius='14px';el.style.background='#050914';
    }else{
     el.style.display='none';
     el.setAttribute('data-livekit-audio','remote');
    }
    mediaRef.current?.appendChild(el);
    void el.play().then(()=>setAudioNeedsGesture(false)).catch(()=>{setAudioNeedsGesture(true);setMediaStatus('অডিও চালু করতে নিচের অডিও চালু করুন বাটনে চাপ দিন।')});
   });
   room.on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(el=>el.remove()));
   room.on(RoomEvent.Disconnected,()=>setMediaStatus('কল সংযোগ বিচ্ছিন্ন হয়েছে।'));
   try{
    await room.connect(d.server_url,d.token);
    await room.localParticipant.setMicrophoneEnabled(true);
    setMicEnabled(true);
    if(kind==='video'){
     await room.localParticipant.setCameraEnabled(true);
     setCameraEnabled(true);
     for(const pub of room.localParticipant.videoTrackPublications.values()){
      if(pub.track){
       const el=pub.track.attach();
       el.autoplay=true;(el as HTMLVideoElement).playsInline=true;
       el.style.width='min(100%,420px)';el.style.maxHeight='380px';el.style.objectFit='cover';el.style.borderRadius='14px';el.style.background='#050914';
       el.setAttribute('data-local-preview','true');
       mediaRef.current?.appendChild(el);
       void el.play().catch(()=>setMediaStatus('নিজের ক্যামেরা প্রিভিউ চালু করা যায়নি।'));
      }
     }
    }else setCameraEnabled(false);
    setMediaStatus('অডিও সংযুক্ত। '+(kind==='video'?'ক্যামেরা সংযুক্ত।':'শুধু ভয়েস কল চলছে।'));
   }catch(e){
    await room.disconnect();roomRef.current=null;mediaRef.current?.replaceChildren();setActiveConnection(null);
    setMicEnabled(false);setCameraEnabled(false);
    throw e;
   }
  };
  const enableAudioPlayback=async()=>{const audio=mediaRef.current?.querySelectorAll<HTMLMediaElement>('[data-livekit-audio="remote"]');if(!audio?.length){setAudioNeedsGesture(false);return}try{await Promise.all(Array.from(audio).map(el=>el.play()));setAudioNeedsGesture(false);setMediaStatus('অপর পক্ষের অডিও চালু হয়েছে।')}catch{setAudioNeedsGesture(true);setMediaStatus('অডিও চালু হয়নি। ব্রাউজারের সাইট সেটিংসে সাউন্ড অনুমতি পরীক্ষা করুন।')}};
  const toggleMicrophone=async()=>{const room=roomRef.current;if(!room)return;try{const next=!micEnabled;await room.localParticipant.setMicrophoneEnabled(next);setMicEnabled(next);setMediaStatus(next?'মাইক্রোফোন চালু হয়েছে।':'মাইক্রোফোন বন্ধ আছে।')}catch(e){setError(e instanceof Error?e.message:'মাইক্রোফোন নিয়ন্ত্রণ করা যায়নি')}};
  const toggleCamera=async()=>{const room=roomRef.current;if(!room||activeConnection?.callType!=='video')return;try{const next=!cameraEnabled;await room.localParticipant.setCameraEnabled(next);setCameraEnabled(next);if(!next)mediaRef.current?.querySelectorAll('[data-local-preview]').forEach(el=>el.remove());else for(const pub of room.localParticipant.videoTrackPublications.values()){if(pub.track){const el=pub.track.attach();el.autoplay=true;(el as HTMLVideoElement).playsInline=true;el.style.width='min(100%,420px)';el.style.maxHeight='380px';el.style.objectFit='cover';el.style.borderRadius='14px';el.setAttribute('data-local-preview','true');mediaRef.current?.appendChild(el);void el.play().catch(()=>{})}}setMediaStatus(next?'ক্যামেরা চালু হয়েছে।':'ক্যামেরা বন্ধ আছে।')}catch(e){setError(e instanceof Error?e.message:'ক্যামেরা নিয়ন্ত্রণ করা যায়নি')}};
  const finishActiveConnection=async()=>{if(!activeConnection)return;setBusy(true);try{if(activeConnection.kind==='session'){const {data,error}=await supabase!.functions.invoke('live-video-api',{body:{action:'end',session_id:activeConnection.id}});if(error||!data?.success)throw error||Error(data?.error||'লাইভ শেষ করা যায়নি');await closeRoom();await loadSessions();onNotice('লাইভ সেশন শেষ হয়েছে')}else{await api({action:activeConnection.createdBy===userId?(activeConnection.callType==='voice'?'call_end':'video_call_end'):'call_leave',call_id:activeConnection.id});await closeRoom();await loadCalls();onNotice('কল শেষ হয়েছে')}}catch(e){setError(e instanceof Error?e.message:'কল শেষ করা যায়নি')}finally{setBusy(false)}}
 const findPeople=async(e:FormEvent)=>{e.preventDefault();if(!supabase)return;const term=query.trim().replace(/[,%()]/g,'');if(term.length<2)return;setBusy(true);setError('');try{const {data,error}=await supabase.from('profiles').select('id,username,display_name').ilike('username',`%${term}%`).neq('id',userId).limit(8);if(error)throw error;setPeople((data||[]) as Person[])}catch(e){setError(e instanceof Error?e.message:'ব্যবহারকারী খোঁজা যায়নি')}finally{setBusy(false)}}
 const startCall=async(person:Person,kind:'voice'|'video')=>{setBusy(true);setError('');try{const d=await api({action:kind==='voice'?'call_create':'video_call_create',target_user_id:person.id});await connect(d,kind);await loadCalls();onNotice('কল শুরু হয়েছে। প্রাপককে কলটি গ্রহণ করতে হবে।')}catch(e){setError(e instanceof Error?e.message:'কল শুরু করা যায়নি')}finally{setBusy(false)}}
 const joinCall=async(call:Call)=>{setBusy(true);setError('');try{const d=await api({action:call.call_type==='voice'?'call_join':'video_call_join',call_id:call.id});await connect(d,call.call_type);await loadCalls()}catch(e){setError(e instanceof Error?e.message:'কল যোগ দেওয়া যায়নি')}finally{setBusy(false)}}
 const endCall=async(call:Call)=>{setBusy(true);try{await api({action:call.created_by===userId?(call.call_type==='voice'?'call_end':'video_call_end'):'call_leave',call_id:call.id});await closeRoom();await loadCalls();onNotice(call.created_by===userId?'কল শেষ হয়েছে':'আপনি কল থেকে বের হয়েছেন')}catch(e){setError(e instanceof Error?e.message:'কল শেষ করা যায়নি')}finally{setBusy(false)}}
 const createSchedule=async(e:FormEvent)=>{e.preventDefault();setBusy(true);try{await api({action:'schedule_create',title,description,scheduled_at:new Date(scheduledAt).toISOString()});setTitle('');setDescription('');setScheduledAt('');await loadSessions();onNotice('লাইভ সেশন নির্ধারণ করা হয়েছে')}catch(e){setError(e instanceof Error?e.message:'সেশন নির্ধারণ করা যায়নি')}finally{setBusy(false)}}
 const register=async(s:Session)=>{setBusy(true);try{await api({action:'schedule_register',session_id:s.id});onNotice('সেশনে নিবন্ধন সম্পন্ন হয়েছে')}catch(e){setError(e instanceof Error?e.message:'নিবন্ধন করা যায়নি')}finally{setBusy(false)}}
 const startScheduled=async(s:Session)=>{setBusy(true);try{const d=await api({action:'schedule_start',session_id:s.id});await connect(d,'video','session');await loadSessions()}catch(e){setError(e instanceof Error?e.message:'লাইভ শুরু করা যায়নি')}finally{setBusy(false)}}
 const loadChat=async(s:Session)=>{setSelected(s);setError('');try{const d=await api({action:'chat_list',session_id:s.id});setMessages(d.messages||[])}catch(e){setError(e instanceof Error?e.message:'চ্যাট লোড হয়নি')}}
 const sendChat=async(e:FormEvent)=>{e.preventDefault();if(!selected||!message.trim())return;setBusy(true);try{await api({action:'chat_send',session_id:selected.id,body:message.trim()});setMessage('');const d=await api({action:'chat_list',session_id:selected.id});setMessages(d.messages||[])}catch(e){setError(e instanceof Error?e.message:'বার্তা পাঠানো যায়নি')}finally{setBusy(false)}}
 return <section style={shell}><div style={{maxWidth:1050,margin:'0 auto'}}><header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,marginBottom:18}}><div><small style={{letterSpacing:2,color:'#9fb5e8'}}>JUSTICE ULM · COMMUNICATIONS</small><h1 style={{margin:'5px 0'}}>Calls & Live Sessions</h1><p style={{margin:0,color:'#b8c4dc'}}>Voice, video, live chat এবং scheduled sessions</p></div><button style={btn} onClick={async()=>{await closeRoom();onClose()}}>Close ✕</button></header>
 {error&&<p role="alert" style={{background:'#7f1d1d',padding:12,borderRadius:10}}>{error}</p>}
 <nav style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:14}}>{(['calls','chat','sessions'] as const).map((t)=><button key={t} style={{...btn,background:tab===t?'linear-gradient(135deg,#6179ef,#895cf6)':'#24344e'}} onClick={()=>setTab(t)}>{t==='calls'?'Voice & Video Calls':t==='chat'?'Live Chat':'Live Sessions'}</button>)}</nav>
  {activeConnection&&<div style={{...panel,marginBottom:14}}>
   <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap'}}>
    <div><b style={{fontSize:18}}>{activeConnection.kind==='session'?'লাইভ সেশন':activeConnection.callType==='video'?'ভিডিও কল':'ভয়েস কল'}</b><p style={{margin:'5px 0',color:'#aab8d0',fontSize:13}}>{mediaStatus||'মিডিয়া সংযোগ প্রস্তুত হচ্ছে…'}</p></div>
    <span style={{fontSize:12,color:'#86efac'}}>● Connected</span>
   </div>
   <div ref={mediaRef} style={{minHeight:activeConnection.callType==='video'?220:40,display:'flex',alignItems:'center',justifyContent:'center',gap:10,flexWrap:'wrap',margin:'12px 0',padding:8,borderRadius:14,background:'#080f1d'}}/>
   <div style={{display:'flex',gap:9,flexWrap:'wrap',justifyContent:'center'}}>
    {audioNeedsGesture&&<button type="button" style={{...btn,background:'#0f766e'}} onClick={()=>void enableAudioPlayback()}>🔊 অডিও চালু করুন</button>}
    <button type="button" style={{...btn,background:micEnabled?'#2563eb':'#b91c1c'}} disabled={busy} onClick={()=>void toggleMicrophone()}>{micEnabled?'🎙 মাইক্রোফোন বন্ধ':'🔇 মাইক্রোফোন চালু'}</button>
    {activeConnection.callType==='video'&&<button type="button" style={{...btn,background:cameraEnabled?'#2563eb':'#b91c1c'}} disabled={busy} onClick={()=>void toggleCamera()}>{cameraEnabled?'📷 ক্যামেরা বন্ধ':'📷 ক্যামেরা চালু'}</button>}
    <button type="button" style={{...btn,background:'#b91c1c'}} disabled={busy} onClick={()=>void finishActiveConnection()}>কল শেষ করুন</button>
   </div>
  </div>}
 {tab==='calls'&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,300px),1fr))',gap:14}}><form onSubmit={findPeople} style={panel}><h2>ব্যবহারকারী খুঁজুন</h2><input style={field} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Username লিখুন"/><button style={{...btn,marginTop:10}} disabled={busy||query.trim().length<2}>Search</button>{people.map(p=><article key={p.id} style={{borderTop:'1px solid #344767',padding:'12px 0',marginTop:10}}><b>{p.display_name||p.username||'Member'}</b><p style={{margin:'4px 0',color:'#aab8d0'}}>@{p.username}</p><div style={{display:'flex',gap:8}}><button type="button" style={btn} disabled={busy} onClick={()=>void startCall(p,'voice')}>Voice Call</button><button type="button" style={btn} disabled={busy} onClick={()=>void startCall(p,'video')}>Video Call</button></div></article>)}</form><div style={panel}><h2>কল তালিকা</h2><button style={btn} onClick={()=>void loadCalls()}>Refresh</button>{calls.map(c=><article key={c.id} style={{borderTop:'1px solid #344767',padding:'12px 0',marginTop:10}}><b>{c.call_type==='voice'?'Voice':'Video'} · {c.status}</b><p style={{color:'#aab8d0',fontSize:12}}>{new Date(c.created_at).toLocaleString()}</p><div style={{display:'flex',gap:8}}>{c.status==='ringing'&&c.created_by!==userId&&<><button style={btn} disabled={busy} onClick={()=>void joinCall(c)}>Accept</button><button style={{...btn,background:'#b91c1c'}} disabled={busy} onClick={()=>void endCall(c)}>Decline</button></>}{['ringing','live'].includes(c.status)&&(c.created_by===userId||c.status==='live')&&<button style={{...btn,background:'#b91c1c'}} disabled={busy} onClick={()=>void endCall(c)}>{c.created_by===userId?'End':'Leave'}</button>}</div></article>)}</div></div>}
 {tab==='chat'&&<div style={{display:'grid',gridTemplateColumns:'minmax(220px,1fr) minmax(0,2fr)',gap:14}}><div style={panel}><h2>Live Streams</h2><button style={btn} onClick={()=>void loadLiveStreams()}>Refresh</button>{liveStreams.map(s=><article key={s.id} style={{borderTop:'1px solid #344767',padding:'12px 0',marginTop:10}}><b>{s.title}</b><p style={{color:'#aab8d0',fontSize:12}}>Live now</p><button style={btn} onClick={()=>void loadChat(s)}>Open Chat</button></article>)}{!liveStreams.length&&<p style={{color:'#aab8d0'}}>এখন কোনো পাবলিক লাইভ নেই অথবা Live Streaming চালু নেই।</p>}<button style={{...btn,marginTop:12}} onClick={()=>{onClose();window.location.hash='#live-streaming'}}>Open Live Streaming</button></div><div style={panel}><h2>Live Chat</h2>{selected?<><b>{selected.title}</b><button style={{...btn,marginLeft:8}} onClick={()=>void loadChat(selected)}>Refresh</button><div style={{maxHeight:330,overflowY:'auto',margin:'12px 0'}}>{messages.map(m=><p key={m.id}><b>{m.profile?.display_name||m.profile?.username||m.sender_id.slice(0,8)}: </b>{m.body}</p>)}</div><form onSubmit={sendChat} style={{display:'flex',gap:8}}><input style={field} value={message} onChange={e=>setMessage(e.target.value)} maxLength={1000} placeholder="বার্তা লিখুন"/><button style={btn} disabled={busy}>Send</button></form></>:<p>প্রথমে লাইভ সেশন নির্বাচন করুন।</p>}</div></div>}
 {tab==='sessions'&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,300px),1fr))',gap:14}}><form style={panel} onSubmit={createSchedule}><h2>Schedule Live Session</h2><label>Title<input style={field} required minLength={3} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Description<textarea style={field} rows={3} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label><label>Date & Time<input style={field} required type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)}/></label><button style={{...btn,marginTop:12}} disabled={busy||!scheduledAt}>Schedule Session</button></form><div style={panel}><h2>Upcoming Sessions</h2><button style={btn} onClick={()=>void loadSessions()}>Refresh</button>{sessions.map(s=><article key={s.id} style={{borderTop:'1px solid #344767',padding:'12px 0',marginTop:10}}><b>{s.title}</b><p style={{color:'#aab8d0',fontSize:12}}>{s.scheduled_at?new Date(s.scheduled_at).toLocaleString():''}</p>{s.host_user_id===userId?<button style={btn} disabled={busy} onClick={()=>void startScheduled(s)}>Start Live</button>:<button style={btn} disabled={busy} onClick={()=>void register(s)}>Register</button>}</article>)}</div></div>}
 </div></section>
}
