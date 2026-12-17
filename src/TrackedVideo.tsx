import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import type { SyntheticEvent } from 'react'
import { supabase } from './lib/supabase'

export default function TrackedVideo({ postId, userId: _userId, src, className }: { postId: string; userId: string; src: string; className?: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const watchSessionId = useRef<string | null>(null)
  const watchStarting = useRef(false)
  const watchCompleting = useRef(false)
  const watchStartedAt = useRef(0)
  const visibleRef = useRef(false)
  const [muted, setMuted] = useState(() => localStorage.getItem('justice-ulm-video-muted') === 'true')

  useEffect(() => {
    localStorage.setItem('justice-ulm-video-muted', String(muted))
    if (videoRef.current) videoRef.current.muted = muted
    window.dispatchEvent(new CustomEvent('justice-ulm-audio-preference', { detail: muted }))
  }, [muted])

  useEffect(() => {
    const syncPreference = (event: Event) => {
      const nextMuted = (event as CustomEvent<boolean>).detail
      if (typeof nextMuted === 'boolean') setMuted(nextMuted)
    }
    window.addEventListener('justice-ulm-audio-preference', syncPreference)
    return () => window.removeEventListener('justice-ulm-audio-preference', syncPreference)
  }, [])

  async function startWatchSession(position: number) {
    const video = videoRef.current
    if (!supabase || !video || video.paused || !visibleRef.current ||
        document.visibilityState !== 'visible' || watchSessionId.current ||
        watchStarting.current || position < 0) return
    watchStarting.current = true
    const { data, error } = await supabase.rpc('start_creator_video_watch', {
      p_post_id: postId,
      p_current_time: Number(position.toFixed(3))
    })
    watchStarting.current = false
    if (error) {
      console.warn('Could not start verified video watch session:', error.message)
      return
    }
    if (data && !video.paused && visibleRef.current && document.visibilityState === 'visible') {
      watchSessionId.current = String(data)
      watchStartedAt.current = Date.now()
    }
  }

  async function completeWatchSession(position: number, restart: boolean) {
    if (!supabase || !watchSessionId.current || watchCompleting.current) return
    const sessionId = watchSessionId.current
    watchSessionId.current = null
    watchCompleting.current = true
    const { error } = await supabase.rpc('complete_creator_video_watch', {
      p_session_id: sessionId,
      p_current_time: Number(position.toFixed(3))
    })
    watchCompleting.current = false
    if (error) console.warn('Verified video watch segment was not recorded:', error.message)
    const video = videoRef.current
    if (restart && video && !video.paused && visibleRef.current && document.visibilityState === 'visible') {
      await startWatchSession(video.currentTime)
    }
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const observer = new IntersectionObserver(entries => {
      visibleRef.current = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.6)
      if (visibleRef.current && document.visibilityState === 'visible') {
        document.querySelectorAll<HTMLVideoElement>('video[data-julm-autoplay="true"]').forEach(other => {
          if (other !== video) other.pause()
        })
        void video.play().catch(() => {})
      } else {
        video.pause()
      }
    }, { threshold: [0, 0.25, 0.6, 1] })
    observer.observe(video)
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        video.pause()
        return
      }
      const rect = video.getBoundingClientRect()
      const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0))
      visibleRef.current = rect.height > 0 && visibleHeight / rect.height >= 0.6
      if (visibleRef.current) void video.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      visibleRef.current = false
      void completeWatchSession(video.currentTime, false)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      video.pause()
    }
  }, [postId, src])

  function handlePlay(event: SyntheticEvent<HTMLVideoElement>) {
    void startWatchSession(event.currentTarget.currentTime)
  }

  function handleTimeUpdate(event: SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget
    if (!video.paused && watchSessionId.current && !watchCompleting.current &&
        Date.now() - watchStartedAt.current >= 15000) {
      void completeWatchSession(video.currentTime, true)
    } else if (!video.paused && !watchSessionId.current && !watchStarting.current &&
        !watchCompleting.current && visibleRef.current) {
      void startWatchSession(video.currentTime)
    }
  }

  function handlePause(event: SyntheticEvent<HTMLVideoElement>) {
    void completeWatchSession(event.currentTarget.currentTime, false)
  }

  async function handleEnded(event: SyntheticEvent<HTMLVideoElement>) {
    await completeWatchSession(event.currentTarget.currentTime, false)
    const current = videoRef.current
    if (!current || !(className?.includes('post-video-media') || className?.includes('shared-original-video'))) return
    const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video.post-video-media, video.shared-original-video'))
    const index = videos.indexOf(current)
    const next = index >= 0 ? videos.slice(index + 1).find(item => item.getBoundingClientRect().top > current.getBoundingClientRect().top) : null
    if (next) next.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return <div className="tracked-video-wrap" style={{ position: 'relative', display: 'block', width: '100%' }}>
    <video ref={videoRef} data-julm-autoplay="true" className={className} src={src} controls autoPlay muted={muted} playsInline preload="metadata"
      onPlay={handlePlay} onTimeUpdate={handleTimeUpdate} onPause={handlePause}
      onEnded={handleEnded} onVolumeChange={event => setMuted(event.currentTarget.muted)} />
    <button type="button" onClick={() => setMuted(value => !value)} aria-label={muted ? 'Turn sound on' : 'Mute video'} title={muted ? 'Turn sound on' : 'Mute video'}
      style={{ position: 'absolute', right: 12, top: 12, zIndex: 2, width: 40, height: 40, display: 'grid', placeItems: 'center', border: '1px solid #ffffff66', borderRadius: 14, background: '#0f172acc', color: '#fff', cursor: 'pointer' }}>
      {muted ? <VolumeX size={19}/> : <Volume2 size={19}/>}
    </button>
  </div>
}
