import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Clapperboard, Heart, MessageCircle, Plus, UploadCloud, X, Volume2, VolumeX, RefreshCw, Share2 } from 'lucide-react'
import { supabase, supabaseUrl, supabaseAnonKey } from './lib/supabase'
import SponsoredAdSlot from './SponsoredAdSlot'

type Reel = {
  id: string; user_id: string; content: string; media_url: string; media_type: string
  created_at: string; reel_duration_seconds: number; reel_media_path?: string | null; reel_cover_url?: string | null; reel_audio_title?: string | null
  profiles?: { display_name?: string | null; username?: string | null; avatar_url?: string | null } | null
  reel_stats?: { view_count?: number } | { view_count?: number }[] | null
  likes?: { user_id: string }[]
  comments?: { id: string }[]
}

type Props = { userId: string; onClose: () => void; onNotice: (message: string) => void }

export default function Reels({ userId, onClose, onNotice }: Props) {
  const [reels, setReels] = useState<Reel[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showComposer, setShowComposer] = useState(false)
  const [caption, setCaption] = useState('')
  const [audioTitle, setAudioTitle] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>('public')
  const [video, setVideo] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [pendingUploadPath, setPendingUploadPath] = useState<string | null>(null)
  const [pendingUploadVisibility, setPendingUploadVisibility] = useState<'public' | 'followers' | 'private' | null>(null)
  const [duration, setDuration] = useState(0)
  const [busy, setBusy] = useState(false)
  const [uploadProgress, setUploadProgress] = useState({ loaded: 0, total: 0 })
  const [uploadStage, setUploadStage] = useState<'uploading' | 'publishing' | ''>('')
  const [muted, setMuted] = useState(() => localStorage.getItem('justice-ulm-video-muted') === 'true')
  const [liked, setLiked] = useState<Record<string, boolean>>({})
  const [active, setActive] = useState(0)
  const [commentingReel, setCommentingReel] = useState<Reel | null>(null)
  const [comments, setComments] = useState<any[]>([])
  const [commentText, setCommentText] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const recorded = useRef<Set<string>>(new Set())
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({})
  const watchSessionId = useRef<string | null>(null)
  const watchSessionPostId = useRef<string | null>(null)
  const watchStartedAt = useRef(0)
  const watchStarting = useRef(false)
  const watchCompleting = useRef(false)

  const load = useCallback(async () => {
    if (!supabase) { setError('সার্ভার সংযোগ পাওয়া যায়নি।'); setLoading(false); return }
    const client = supabase
    setLoading(true); setError('')
    const { data, error: invokeError } = await client.functions.invoke('reels-api', { body: { action: 'list' } })
    if (invokeError || !data?.success) {
      setError(data?.error || invokeError?.message || 'Reels লোড করা যায়নি।')
      setReels([])
    } else {
      const resolvedReels = await Promise.all(((data.reels || []) as Reel[]).map(async reel => {
        if (!reel.media_url?.startsWith('drive-file:')) return reel
        const fileObjectId = reel.media_url.slice('drive-file:'.length)
        const { data: ticket, error: ticketError } = await client.functions.invoke('drive-storage', { body: { action: 'media_ticket', file_object_id: fileObjectId, post_id: reel.id } })
        return { ...reel, media_url: !ticketError && ticket?.success ? ticket.mediaUrl : '' }
      }))
      setReels(resolvedReels)
      setLiked(Object.fromEntries(resolvedReels.map((reel: Reel) => [reel.id, (reel.likes || []).some(item => item.user_id === userId)])))
      const targetId = new URLSearchParams(window.location.hash.split('?')[1] || '').get('reel');
      const targetIndex = targetId ? resolvedReels.findIndex((item: Reel) => item.id === targetId) : -1;
      setActive(targetIndex >= 0 ? targetIndex : 0);
      if (targetIndex >= 0) requestAnimationFrame(() => document.getElementById('reel-' + targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }
    setLoading(false)
  }, [userId])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    if (!video) { setPreviewUrl(''); return }
    const objectUrl = URL.createObjectURL(video)
    setPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [video])

  useEffect(() => {
    localStorage.setItem('justice-ulm-video-muted', String(muted))
    Object.values(videoRefs.current).forEach(video => { if (video) video.muted = muted })
    window.dispatchEvent(new CustomEvent('justice-ulm-audio-preference', { detail: muted }))
  }, [muted, reels])

  useEffect(() => {
    const syncPreference = (event: Event) => {
      const nextMuted = (event as CustomEvent<boolean>).detail
      if (typeof nextMuted === 'boolean') setMuted(nextMuted)
    }
    window.addEventListener('justice-ulm-audio-preference', syncPreference)
    return () => window.removeEventListener('justice-ulm-audio-preference', syncPreference)
  }, [])

  useEffect(() => {
    if (!reels.length || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      const best = entries.filter(entry => entry.isIntersecting).sort((a,b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!best) return;
      const id = (best.target as HTMLElement).dataset.reelId;
      const index = reels.findIndex(reel => reel.id === id);
      if (index >= 0) setActive(index);
    }, { threshold: [0.35, 0.6, 0.8] });
    Object.values(videoRefs.current).forEach(el => { if (el) observer.observe(el.closest('[data-reel-id]') || el); });
    return () => observer.disconnect();
  }, [reels]);

  useEffect(() => {
    const current = reels[active]
    if (!current) return
    Object.entries(videoRefs.current).forEach(([id, el]) => {
      if (!el) return
      if (id === current.id) { void el.play().catch(() => undefined) }
      else { el.pause(); el.currentTime = 0 }
    })
  }, [active, reels])

  async function chooseVideo(file?: File) {
    if (!file) return
    if (!['video/mp4','video/webm'].includes(file.type)) { onNotice('শুধু MP4 অথবা WebM ভিডিও আপলোড করা যাবে।'); return }
    if (file.size > 1024 * 1024 * 1024) { onNotice('Reels ভিডিও সর্বোচ্চ ১ GB হতে পারবে।'); return }
    const url = URL.createObjectURL(file)
    const seconds = await new Promise<number>((resolve, reject) => {
      const el = document.createElement('video'); el.preload = 'metadata'
      el.onloadedmetadata = () => { const value = el.duration; URL.revokeObjectURL(url); resolve(value) }
      el.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ভিডিও পড়া যায়নি।')) }
      el.src = url
    }).catch(() => 0)
    if (!seconds || seconds < 1 || seconds > 180) { onNotice('Reels ভিডিও ১ থেকে ১৮০ সেকেন্ডের মধ্যে হতে হবে।'); return }
    setVideo(file); setPendingUploadPath(null); setPendingUploadVisibility(null); setDuration(Math.ceil(seconds)); setUploadError('')
  }

  async function uploadWithProgress(file: File): Promise<{ fileObjectId: string; visibility: 'public' | 'followers' | 'private' }> {
    if (!supabase || !supabaseUrl) throw new Error('সার্ভার সংযোগ পাওয়া যায়নি।')
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    const token = sessionData.session?.access_token
    if (sessionError || !token) throw new Error('লগইন সেশন পাওয়া যায়নি। আবার লগইন করুন।')
    const headers = {
      apikey: supabaseAnonKey ?? '',
      Authorization: 'Bearer ' + token,
      'Content-Type': file.type,
      'x-file-name': file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120),
      'x-file-size': String(file.size),
      'x-visibility': visibility,
    }
    const resumeKey = 'justice-drive-reel-upload:' + userId + ':' + file.name + ':' + file.size + ':' + file.lastModified
    let uploadId = localStorage.getItem(resumeKey) || ''
    let offset = 0
    let fileObjectId = ''
    let uploadVisibility: 'public' | 'followers' | 'private' = visibility
    if (uploadId) {
      const statusResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_status', {
        method: 'POST', headers: { apikey: headers.apikey, Authorization: headers.Authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ upload_id: uploadId }),
      })
      const status = await statusResponse.json()
      if (statusResponse.ok && status?.success) {
        uploadVisibility = status.visibility || visibility
        if (status.complete && status.fileObjectId) fileObjectId = String(status.fileObjectId)
        else offset = Number(status.nextOffset) || 0
      } else { localStorage.removeItem(resumeKey); uploadId = '' }
    }
    if (!uploadId) {
      const initResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_init', { method: 'POST', headers })
      const init = await initResponse.json()
      if (!initResponse.ok || !init?.success || !init.uploadId) throw new Error(init?.error || 'Google Drive upload session তৈরি করা যায়নি।')
      uploadId = String(init.uploadId)
      localStorage.setItem(resumeKey, uploadId)
    }
    const chunkSize = 4 * 1024 * 1024
    let attempts = 0
    setUploadProgress({ loaded: offset, total: file.size })
    while (!fileObjectId && offset < file.size) {
      const chunk = file.slice(offset, Math.min(offset + chunkSize, file.size))
      const end = offset + chunk.size - 1
      const response = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_chunk', {
        method: 'POST',
        headers: {
          apikey: headers.apikey, Authorization: headers.Authorization, 'Content-Type': 'application/octet-stream',
          'x-upload-id': uploadId, 'Content-Range': 'bytes ' + offset + '-' + end + '/' + file.size,
        },
        body: chunk,
      })
      const result = await response.json()
      if (!response.ok || !result?.success) {
        const statusResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_status', {
          method: 'POST', headers: { apikey: headers.apikey, Authorization: headers.Authorization, 'Content-Type': 'application/json' },
          body: JSON.stringify({ upload_id: uploadId }),
        })
        const status = await statusResponse.json()
        if (statusResponse.ok && status?.success) {
          if (status.complete && status.fileObjectId) { fileObjectId = String(status.fileObjectId); break }
          const confirmedOffset = Number(status.nextOffset) || 0
          if (confirmedOffset > offset) { offset = confirmedOffset; attempts = 0; setUploadProgress({ loaded: offset, total: file.size }); continue }
        }
        if (attempts++ < 3) {
          await new Promise(resolve => setTimeout(resolve, Math.min(700 * (2 ** attempts), 4000)))
          continue
        }
        throw new Error(result?.error || 'Google Drive upload chunk ব্যর্থ হয়েছে।')
      }
      attempts = 0
      if (result.complete) fileObjectId = String(result.fileObjectId || '')
      else offset = Number(result.nextOffset) || (end + 1)
      setUploadProgress({ loaded: fileObjectId ? file.size : offset, total: file.size })
    }
    if (!fileObjectId) {
      const statusResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_status', {
        method: 'POST', headers: { apikey: headers.apikey, Authorization: headers.Authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ upload_id: uploadId }),
      })
      const status = await statusResponse.json()
      if (statusResponse.ok && status?.complete) fileObjectId = String(status.fileObjectId || '')
    }
    if (!fileObjectId) throw new Error('Google Drive সম্পূর্ণ ভিডিও সংরক্ষণ নিশ্চিত করেনি।')
    // Keep the completed upload session until publish succeeds. If the page reloads
    // after upload but before publish, the same file can recover its file object ID.
    return { fileObjectId, visibility: uploadVisibility }
  }

  const formatMB = (bytes: number) => (bytes / (1024 * 1024)).toFixed(2)

  async function publish(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !video) return
    setBusy(true)
    setUploadProgress({ loaded: pendingUploadPath ? video.size : 0, total: video.size })
    setUploadStage(pendingUploadPath ? 'publishing' : 'uploading')
    try {
      let driveFileObjectId = pendingUploadPath
      let uploadVisibility = pendingUploadPath ? (pendingUploadVisibility || visibility) : visibility
      if (!driveFileObjectId) {
        const uploaded = await uploadWithProgress(video)
        driveFileObjectId = uploaded.fileObjectId
        uploadVisibility = uploaded.visibility
        setPendingUploadPath(driveFileObjectId)
        setPendingUploadVisibility(uploadVisibility)
      }
      setUploadStage('publishing')
      const { data, error: publishError } = await supabase.functions.invoke('reels-api', {
        body: { action: 'publish', drive_file_object_id: driveFileObjectId, caption, audio_title: audioTitle, duration_seconds: duration, visibility: uploadVisibility }
      })
      if (publishError || !data?.success) {
        throw new Error(data?.error || publishError?.message || 'ভিডিও আপলোড হয়েছে, কিন্তু Reel প্রকাশ করা যায়নি।')
      }
      const completedResumeKey = 'justice-drive-reel-upload:' + userId + ':' + video.name + ':' + video.size + ':' + video.lastModified
      localStorage.removeItem(completedResumeKey)
      setUploadError('')
      setShowComposer(false); setCaption(''); setAudioTitle(''); setVideo(null); setPendingUploadPath(null); setPendingUploadVisibility(null); setDuration(0)
      if (data.reel?.id) {
        void supabase.functions.invoke('acrcloud-scan', { body: { action: 'scan_post', post_id: data.reel.id } })
          .then(({ error: scanError }) => { if (scanError) console.warn('Copyright scan remains queued:', scanError.message) })
      }
      onNotice(data.message || 'Reel প্রকাশিত হয়েছে।')
      await load()
    } catch (err: any) {
      const message = err?.message || 'ভিডিও আপলোড করা যায়নি।'
      setUploadError(message)
      onNotice(message)
    } finally {
      setBusy(false)
      setUploadStage('')
    }
  }

  async function startCreatorWatchSession(reel: Reel, el: HTMLVideoElement) {
    if (!supabase || el.paused || document.visibilityState !== 'visible' || watchSessionId.current || watchStarting.current || watchCompleting.current) return
    watchStarting.current = true
    const { data, error } = await supabase.rpc('start_creator_video_watch', { p_post_id: reel.id, p_current_time: Number(el.currentTime.toFixed(3)) })
    watchStarting.current = false
    if (error) { console.warn('Could not start verified Reel watch session:', error.message); return }
    if (data && !el.paused && document.visibilityState === 'visible') { watchSessionId.current = String(data); watchSessionPostId.current = reel.id; watchStartedAt.current = Date.now() }
  }

  async function completeCreatorWatchSession(reel: Reel, el: HTMLVideoElement, restart: boolean) {
    if (!supabase || !watchSessionId.current || watchSessionPostId.current !== reel.id || watchCompleting.current) return
    const sessionId = watchSessionId.current
    watchSessionId.current = null
    watchSessionPostId.current = null
    watchCompleting.current = true
    const { error } = await supabase.rpc('complete_creator_video_watch', { p_session_id: sessionId, p_current_time: Number(el.currentTime.toFixed(3)) })
    watchCompleting.current = false
    if (error) console.warn('Verified Reel watch segment was not recorded:', error.message)
    if (restart && !el.paused && document.visibilityState === 'visible') await startCreatorWatchSession(reel, el)
  }

  async function trackCreatorWatchProgress(reel: Reel, el: HTMLVideoElement) {
    if (watchSessionPostId.current === reel.id && watchSessionId.current && Date.now() - watchStartedAt.current >= 15000) await completeCreatorWatchSession(reel, el, true)
    else if (!watchSessionId.current && !watchStarting.current && !watchCompleting.current && !el.paused) await startCreatorWatchSession(reel, el)
  }

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        const postId = watchSessionPostId.current
        const reel = postId ? reels.find(item => item.id === postId) : undefined
        const videoEl = postId ? videoRefs.current[postId] : null
        if (reel && videoEl) void completeCreatorWatchSession(reel, videoEl, false)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [reels])

  useEffect(() => () => {
    const postId = watchSessionPostId.current
    const sessionId = watchSessionId.current
    const videoEl = postId ? videoRefs.current[postId] : null
    if (supabase && postId && sessionId && videoEl) void supabase.rpc('complete_creator_video_watch', { p_session_id: sessionId, p_current_time: Number(videoEl.currentTime.toFixed(3)) })
  }, [])
  async function recordView(reel: Reel, el: HTMLVideoElement) {
    if (!supabase || (!el.ended && recorded.current.has(reel.id)) || el.currentTime < 2) return
    recorded.current.add(reel.id)
    const watched = Math.min(180000, Math.floor(el.currentTime * 1000))
    const { data, error: viewError } = await supabase.functions.invoke('reels-api', {
      body: { action: 'record_view', post_id: reel.id, watched_ms: watched, completed: el.ended }
    })
    if (viewError || !data?.success) recorded.current.delete(reel.id)
    else if (data.counted) setReels(current => current.map(item => {
      if (item.id !== reel.id) return item
      const stat = Array.isArray(item.reel_stats) ? item.reel_stats[0] : item.reel_stats
      const next = { view_count: Number(stat?.view_count || 0) + 1 }
      return { ...item, reel_stats: Array.isArray(item.reel_stats) ? [next] : next }
    }))
  }

  async function openComments(reel: Reel) {
    if (!supabase) return
    setCommentingReel(reel); setComments([])
    const { data, error: commentError } = await supabase.functions.invoke('reels-api', { body: { action: 'list_comments', post_id: reel.id } })
    if (commentError || !data?.success) { onNotice(data?.error || commentError?.message || 'কমেন্ট লোড করা যায়নি।'); return }
    setComments(data.comments || [])
    setReels(current => current.map(item => item.id === reel.id ? { ...item, comments: (data.comments || []).map((comment: any) => ({ id: comment.id })) } : item))
  }

  async function submitComment(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !commentingReel || !commentText.trim()) return
    setCommentBusy(true)
    const { data, error: commentError } = await supabase.functions.invoke('reels-api', {
      body: { action: 'add_comment', post_id: commentingReel.id, body: commentText }
    })
    if (commentError || !data?.success) onNotice(data?.error || commentError?.message || 'কমেন্ট পাঠানো যায়নি।')
    else { setCommentText(''); await openComments(commentingReel); onNotice('কমেন্ট প্রকাশিত হয়েছে।') }
    setCommentBusy(false)
  }

  async function toggleLike(reel: Reel) {
    if (!supabase) return
    const wasLiked = !!liked[reel.id]
    setLiked(current => ({ ...current, [reel.id]: !wasLiked }))
    setReels(current => current.map(item => item.id === reel.id
      ? { ...item, likes: wasLiked ? (item.likes || []).filter(like => like.user_id !== userId) : [...(item.likes || []), { user_id: userId }] }
      : item))
    const result = wasLiked
      ? await supabase.from('likes').delete().eq('post_id', reel.id).eq('user_id', userId)
      : await supabase.from('likes').upsert({ post_id: reel.id, user_id: userId, reaction_type: 'like' }, { onConflict: 'post_id,user_id' })
    if (result.error) {
      setLiked(current => ({ ...current, [reel.id]: wasLiked }))
      setReels(current => current.map(item => item.id === reel.id
        ? { ...item, likes: wasLiked ? [...(item.likes || []), { user_id: userId }] : (item.likes || []).filter(like => like.user_id !== userId) }
        : item))
      onNotice('Reaction সংরক্ষণ করা যায়নি।')
    }
  }

  const count = (value: Reel['reel_stats']) => Array.isArray(value) ? Number(value[0]?.view_count || 0) : Number(value?.view_count || 0)
  const name = (reel: Reel) => reel.profiles?.display_name || reel.profiles?.username || 'Justice ULM Member'

  return <main className="reels-page">
    <style>{`
      .reels-page{min-height:100vh;color:#f7f9fc;padding:24px clamp(14px,3vw,42px) 48px;background:radial-gradient(ellipse at 50% -20%,#1e4560 0%,#101b2b 42%,#080d15 100%)}
      .reels-top{max-width:1320px;margin:0 auto 26px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 0 18px;border-bottom:1px solid #ffffff16}
      .reels-brand{display:flex;align-items:center;gap:14px;min-width:0}.reels-brand-icon{width:48px;height:48px;flex:0 0 48px;border-radius:16px;display:grid;place-items:center;background:linear-gradient(145deg,#20c9b5,#3978d8);box-shadow:0 10px 28px #0caaa344;color:#fff}
      .reels-brand h1{font-size:clamp(19px,2vw,25px);letter-spacing:-.04em;margin:0;font-weight:800}.reels-brand p{margin:4px 0 0;color:#a9bacb;font-size:12px;letter-spacing:.02em}
      .reels-action{border:1px solid #ffffff24;background:linear-gradient(135deg,#1dbaa9,#2679cb);color:#fff;border-radius:13px;padding:11px 16px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:750;cursor:pointer;box-shadow:0 8px 22px #06111e66;transition:transform .18s ease,filter .18s ease,border-color .18s ease}
      .reels-action:hover{transform:translateY(-2px);filter:brightness(1.1);border-color:#7de8dc}.reels-action:focus-visible,.reel-side-actions button:focus-visible{outline:3px solid #5eead4;outline-offset:3px}.reels-action:disabled{opacity:.5;cursor:not-allowed;transform:none}
      .reels-layout{max-width:1320px;margin:auto;display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:30px;align-items:start}
      .reels-stream{display:grid;justify-items:center;gap:24px;max-height:calc(100vh - 125px);overflow:auto;scroll-snap-type:y proximity;overscroll-behavior:contain;padding:4px 10px 22px;scrollbar-width:thin;scrollbar-color:#47647a transparent}.reel-sequence{width:min(100%,560px);display:grid;gap:15px}
      .reel-card{width:100%;min-height:min(78vh,780px);scroll-snap-align:center;position:relative;border:1px solid #ffffff25;border-radius:26px;overflow:hidden;background:linear-gradient(145deg,#142337,#050a11);box-shadow:0 24px 60px #02081199;display:flex;align-items:center;justify-content:center}
      .reel-video{width:100%;height:min(78vh,780px);object-fit:contain;background:#05080e}
      .reel-overlay{position:absolute;inset:auto 0 0;padding:92px 25px 25px;background:linear-gradient(transparent,#030912ed);pointer-events:none}
      .reel-user{display:flex;align-items:center;gap:11px;font-weight:800;text-shadow:0 2px 12px #000}.reel-avatar{width:42px;height:42px;border:2px solid #ffffffa6;border-radius:50%;background:linear-gradient(145deg,#20c9b5,#3978d8);display:grid;place-items:center;overflow:hidden}
      .reel-avatar img{width:100%;height:100%;object-fit:cover}.reel-caption{max-width:min(76%,620px);font-size:14px;line-height:1.6;margin:11px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;text-shadow:0 2px 10px #000}
      .reel-side-actions{position:absolute;right:16px;bottom:24px;display:grid;justify-items:center;gap:7px}.reel-side-actions button{width:48px;height:48px;border:1px solid #ffffff55;border-radius:17px;background:#101d2bdc;color:white;display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(14px);transition:transform .16s ease,background .16s ease}.reel-side-actions button:hover{transform:translateY(-2px) scale(1.04);background:#1c6d78}.reel-side-actions small{font-size:10px;text-align:center;color:#e5edf5;margin-bottom:5px}
      .reel-rail{border:1px solid #ffffff20;background:linear-gradient(155deg,#ffffff12,#ffffff06);border-radius:24px;padding:22px;position:sticky;top:18px;box-shadow:0 18px 48px #02081155;backdrop-filter:blur(16px)}.reel-rail h3{margin:0 0 9px;font-size:18px;letter-spacing:-.03em}.reel-rail p{font-size:13px;line-height:1.7;color:#b8c7d7}.reel-rail ul{padding-left:19px;margin:16px 0 20px}.reel-rail li{font-size:12px;line-height:1.55;color:#d7e2ed;margin:11px 0}
      .reels-empty{width:min(100%,760px);border:1px dashed #668397;border-radius:25px;padding:46px 26px;text-align:center;color:#cbd8e5;background:#ffffff08}.reels-empty h2{color:#fff;letter-spacing:-.03em}.reels-error{max-width:760px;margin:32px auto;border:1px solid #fb718580;background:#7f1d1d44;padding:20px;border-radius:18px;color:#fecaca}
      .reels-modal-backdrop{position:fixed;inset:0;background:#020811d9;z-index:1000;display:grid;place-items:center;padding:18px;backdrop-filter:blur(10px)}.reels-modal{width:min(600px,100%);max-height:min(92vh,900px);overflow:auto;border:1px solid #8aa5b64a;border-radius:25px;padding:25px;background:linear-gradient(150deg,#1b3042,#101b29 72%);box-shadow:0 32px 110px #000d}
      .reels-modal h2{margin:0;letter-spacing:-.035em}.reels-field{display:grid;gap:8px;margin-top:17px}.reels-field>span{font-size:13px;font-weight:750;color:#e8f0f7}.reels-field input,.reels-field textarea,.reels-field select{width:100%;box-sizing:border-box;border-radius:13px;padding:13px 14px;border:1px solid #71899a80;background:#0b1622;color:white;font:inherit;outline:none}.reels-field input:focus,.reels-field textarea:focus,.reels-field select:focus{border-color:#5eead4;box-shadow:0 0 0 3px #2dd4bf20}.reels-file{border:1px dashed #86a4b7;border-radius:17px;padding:23px;text-align:center;cursor:pointer;background:#ffffff08;transition:border-color .18s ease,background .18s ease}.reels-file:hover{border-color:#5eead4;background:#ffffff10}.reels-file p{overflow-wrap:anywhere}.reels-modal-footer{display:flex;justify-content:flex-end;gap:10px;margin-top:23px}.reels-muted{background:#334155}.reels-empty-icon{width:66px;height:66px;margin:auto;border-radius:21px;display:grid;place-items:center;background:linear-gradient(145deg,#20c9b5,#3978d8);font-size:26px}
      @media(max-width:900px){.reels-layout{grid-template-columns:1fr}.reel-rail{display:none}.reels-stream{max-height:none;overflow:visible}}
      @media(max-width:800px){.reels-page{padding:13px 9px 24px}.reels-top{margin-bottom:14px;padding-bottom:13px}.reels-layout{grid-template-columns:1fr}.reels-stream{padding:0 0 14px;gap:16px}.reel-sequence{width:min(100%,560px)}.reel-card{min-height:calc(100svh - 92px);border-radius:21px}.reel-video{height:calc(100svh - 92px);max-height:850px}.reel-overlay{padding:76px 16px 19px}.reel-side-actions{right:9px;bottom:17px;gap:5px}.reel-side-actions button{width:43px;height:43px;border-radius:14px}.reel-caption{max-width:calc(100% - 60px);font-size:13px}.reels-modal-backdrop{padding:9px}.reels-modal{padding:19px;border-radius:21px}}
      @media(max-width:420px){.reels-brand{gap:9px}.reels-brand p{font-size:10px}.reels-action{padding:10px 11px;font-size:12px}.reels-brand-icon{width:40px;height:40px;flex-basis:40px}.reels-brand h1{font-size:16px}.reel-card{border-radius:17px}}
      @media(prefers-reduced-motion:reduce){.reels-action,.reel-side-actions button{transition:none}}
    `}</style>
    <header className="reels-top">
      <div className="reels-brand"><span className="reels-brand-icon"><Clapperboard size={23}/></span><div><h1>JUSTICE ULM Reels</h1><p>Short videos · Community stories</p></div></div>
      <div style={{display:'flex',gap:8}}><button className="reels-action" onClick={() => setShowComposer(true)}><Plus size={17}/> Create Reel</button><button className="reels-action" onClick={onClose} aria-label="Back"><ArrowLeft size={17}/></button></div>
    </header>
    {loading ? <div className="reels-empty"><RefreshCw className="animate-spin" size={26}/><p>Reels লোড হচ্ছে…</p></div> :
      error ? <div className="reels-error"><b>Reels এখন খোলা যাচ্ছে না</b><p>{error}</p><button className="reels-action" onClick={() => void load()}>আবার চেষ্টা করুন</button></div> :
      <div className="reels-layout">
        <section className="reels-stream" aria-label="Reels feed">
          {reels.length ? reels.map((reel,index) => <div className="reel-sequence" key={reel.id}><article className="reel-card" id={'reel-' + reel.id} data-reel-id={reel.id} key={reel.id} onMouseEnter={() => setActive(index)}>
            <video ref={el => { videoRefs.current[reel.id] = el }} className="reel-video" src={reel.media_url || undefined} poster={reel.reel_cover_url || undefined} preload={index === active ? 'auto' : Math.abs(index - active) === 1 ? 'metadata' : 'none'} controls playsInline muted={muted} onVolumeChange={e => setMuted(e.currentTarget.muted)} onPlay={e => { setActive(index); void startCreatorWatchSession(reel,e.currentTarget) }} onTimeUpdate={e => { void recordView(reel,e.currentTarget); void trackCreatorWatchProgress(reel,e.currentTarget) }} onPause={e => { void completeCreatorWatchSession(reel,e.currentTarget,false) }} onEnded={e => { void recordView(reel,e.currentTarget); void completeCreatorWatchSession(reel,e.currentTarget,false); const next = reels[index + 1]; if (next) { setActive(index + 1); document.getElementById('reel-' + next.id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) } }} />
            <div className="reel-overlay"><div className="reel-user"><span className="reel-avatar">{reel.profiles?.avatar_url ? <img src={reel.profiles.avatar_url} alt=""/> : (name(reel)[0] || 'J')}</span><span>{name(reel)}</span></div>{reel.content && <p className="reel-caption">{reel.content}</p>}{reel.reel_audio_title && <small>♫ {reel.reel_audio_title}</small>}</div>
            <div className="reel-side-actions"><button onClick={() => void toggleLike(reel)} aria-label="Like"><Heart fill={liked[reel.id] ? '#fb7185' : 'none'} color={liked[reel.id] ? '#fb7185' : 'white'}/></button><small>{reel.likes?.length || 0}</small><button onClick={() => void openComments(reel)} aria-label="Comments"><MessageCircle/></button><small>{reel.comments?.length || 0}</small><button onClick={() => setMuted(v => !v)} aria-label={muted ? "Unmute videos" : "Mute videos"} title={muted ? "Turn sound on" : "Mute sound"}>{muted ? <VolumeX/> : <Volume2/>}</button><small>{count(reel.reel_stats).toLocaleString()}</small><button onClick={async () => { const url = window.location.origin + '/#/reels?reel=' + reel.id; try { if (navigator.share) await navigator.share({ title: 'JUSTICE ULM Reel', url }); else { await navigator.clipboard.writeText(url); onNotice('Reel লিংক কপি হয়েছে।'); } } catch (err) { if (!(err instanceof Error && err.name === 'AbortError')) onNotice('Reel শেয়ার করা যায়নি।'); } }} aria-label="Share"><Share2/></button><small>Share</small></div>
          </article>{(index === 0 || (index + 1) % 4 === 0) && <SponsoredAdSlot userId={userId} placement="reels" creatorId={reel.user_id}/>}</div>) : <div className="reels-empty"><div className="reels-empty-icon"><Clapperboard size={30}/></div><h2>এখনো কোনো Reel নেই</h2><p>প্রথম ছোট ভিডিওটি প্রকাশ করে কমিউনিটির সঙ্গে শেয়ার করুন।</p><button className="reels-action" style={{margin:'14px auto 0'}} onClick={() => setShowComposer(true)}><Plus size={17}/> প্রথম Reel তৈরি করুন</button></div>}
        </section>
        <aside className="reel-rail"><h3>Reels Studio</h3><p>আপনার ছোট ভিডিও কমিউনিটির সঙ্গে শেয়ার করুন।</p><ul><li>MP4 অথবা WebM</li><li>সর্বোচ্চ ১৮০ সেকেন্ড</li><li>সর্বোচ্চ ১ GB (Google Drive resumable upload)</li><li>Public, Followers ও Private privacy</li><li>প্রতি অ্যাকাউন্টে একটি view count</li></ul><button className="reels-action" style={{width:'100%',justifyContent:'center'}} onClick={() => setShowComposer(true)}><UploadCloud size={17}/> Upload a Reel</button></aside>
      </div>}
    {commentingReel && <div className="reels-modal-backdrop" onMouseDown={e => { if(e.target===e.currentTarget) setCommentingReel(null) }}><section className="reels-modal">
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}><h2>Reel Comments</h2><button type="button" className="reels-action reels-muted" onClick={() => setCommentingReel(null)}><X size={18}/></button></div>
      <div style={{display:'grid',gap:12,maxHeight:360,overflow:'auto',margin:'18px 0'}}>
        {comments.length ? comments.map(comment => <article key={comment.id} style={{borderBottom:'1px solid #ffffff22',paddingBottom:10}}><b>{comment.profiles?.display_name || comment.profiles?.username || 'Justice ULM Member'}</b><p style={{whiteSpace:'pre-wrap',margin:'6px 0'}}>{comment.body}</p><small style={{color:'#a8b6d2'}}>{new Date(comment.created_at).toLocaleString()}</small></article>) : <p style={{color:'#b7c4dc'}}>এখনো কোনো কমেন্ট নেই।</p>}
      </div>
      <form onSubmit={submitComment}><label className="reels-field"><span>Write a comment</span><textarea rows={3} maxLength={1000} value={commentText} onChange={e=>setCommentText(e.target.value)} placeholder="আপনার মন্তব্য লিখুন…"/></label><div className="reels-modal-footer"><button className="reels-action" disabled={!commentText.trim()||commentBusy}>{commentBusy?'Sending…':'Comment'}</button></div></form>
    </section></div>}
    {showComposer && <div className="reels-modal-backdrop" onMouseDown={e => { if(e.target===e.currentTarget && !busy) setShowComposer(false) }}>
      {busy ? <section className="reels-modal" aria-live="polite">
        <div style={{display:'flex',alignItems:'center',gap:12}}><span className="reels-brand-icon"><UploadCloud size={22}/></span><div><h2>{uploadStage === 'uploading' ? 'ভিডিও আপলোড হচ্ছে' : 'Reel প্রকাশ করা হচ্ছে'}</h2><small style={{color:'#b7c4dc'}}>এই পেজটি খোলা রাখুন</small></div></div>
        <div style={{marginTop:24,padding:18,borderRadius:16,background:'#0b1220',border:'1px solid #64748b66'}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:10,marginBottom:12}}><b>{video?.name}</b><b>{uploadStage === 'uploading' && uploadProgress.total ? Math.round(uploadProgress.loaded / uploadProgress.total * 100) + '%' : '✓'}</b></div>
          <div style={{height:13,borderRadius:20,background:'#334155',overflow:'hidden'}}><div style={{height:'100%',width:(uploadProgress.total ? Math.min(100,uploadProgress.loaded / uploadProgress.total * 100) : 0) + '%',background:'linear-gradient(90deg,#8b5cf6,#06b6d4)',transition:'width .15s ease'}}/></div>
          <div style={{display:'flex',justifyContent:'space-between',marginTop:12,color:'#cbd5e1',fontSize:13}}><span>{formatMB(uploadProgress.loaded)} MB আপলোড হয়েছে</span><span>মোট {formatMB(video?.size || uploadProgress.total)} MB</span></div>
          <p style={{color:'#a8b6d2',fontSize:13,marginBottom:0}}>{uploadStage === 'uploading' ? 'ভিডিও ফাইল সার্ভারে পাঠানো হচ্ছে…' : 'ভিডিও আপলোড শেষ। এখন পোস্ট প্রকাশ করা হচ্ছে…'}</p>
        </div>
      </section> : <form className="reels-modal" onSubmit={publish}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}><h2>Create a Reel</h2><button type="button" className="reels-action reels-muted" onClick={() => setShowComposer(false)}><X size={18}/></button></div>
        <label className="reels-field"><span>Video file (MP4 / WebM, up to 1 GB)</span><label className="reels-file"><UploadCloud size={24}/><p>{video ? video.name + ' · ' + duration + 's · ' + formatMB(video.size) + ' MB' : 'Choose a video up to 180 seconds and 1 GB'}</p><input hidden type="file" accept="video/mp4,video/webm" onChange={e => { const file = e.target.files?.[0]; e.currentTarget.value = ''; void chooseVideo(file) }}/></label></label>{previewUrl && <div className="reels-field"><span>Video Preview</span><video src={previewUrl} controls playsInline preload="metadata" style={{width:'100%',maxHeight:320,borderRadius:14,background:'#020617'}}/><small style={{color:'#b7c4dc'}}>ভিডিওটি দেখে নিন। Upload বন্ধ হলে একই ফাইল আবার নির্বাচন করলে আগের confirmed byte থেকে Resume হবে।</small></div>}{uploadError && <p role="alert" style={{color:'#fecaca',background:'#7f1d1d55',border:'1px solid #f8717180',borderRadius:12,padding:12}}>{uploadError} {pendingUploadPath ? 'আবার Publish চাপুন।' : 'একই ভিডিও আবার নির্বাচন করে Upload / Resume চাপুন।'}</p>}
        <label className="reels-field"><span>Caption</span><textarea rows={3} maxLength={3000} value={caption} onChange={e => setCaption(e.target.value)} placeholder="Write something about your Reel…"/></label>
        <label className="reels-field"><span>Audio title (optional)</span><input maxLength={120} value={audioTitle} onChange={e => setAudioTitle(e.target.value)} placeholder="Original audio"/></label>
        <label className="reels-field"><span>Visibility</span><select value={visibility} onChange={e => setVisibility(e.target.value as typeof visibility)}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Only me</option></select><small>Public, Followers ও Private Reel Google Drive-এ সংরক্ষণ হবে। Followers ও Private ভিডিও শুধু অনুমোদিত দর্শক দেখতে পারবেন।</small></label>
        <div className="reels-modal-footer"><button type="button" className="reels-action reels-muted" onClick={() => setShowComposer(false)}>Cancel</button><button className="reels-action" type="submit" disabled={!video}>{uploadError ? (pendingUploadPath ? 'Retry Publish' : 'Retry / Resume Upload') : 'Publish Reel'}</button></div>
      </form>}
    </div>}
  </main>
}
