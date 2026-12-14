import { useEffect, useRef } from 'react'
import type { SyntheticEvent } from 'react'
import { supabase } from './lib/supabase'

export default function TrackedVideo({ postId, userId, src, className }: { postId: string; userId: string; src: string; className?: string }) {
  const pending = useRef(0)
  const lastPosition = useRef<number | null>(null)
  const lastFlush = useRef(0)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  async function flush() {
    if (!supabase || pending.current < 1) return
    const seconds = Math.min(15, Math.floor(pending.current))
    pending.current -= seconds
    const { error } = await supabase.rpc('record_creator_video_watch', { p_post_id: postId, p_seconds: seconds })
    if (error) console.warn('Watch-time event was not recorded:', error.message)
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.6)
      if (visible && document.visibilityState === 'visible') {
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
      if (rect.height > 0 && visibleHeight / rect.height >= 0.6) void video.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      void flush()
      video.pause()
    }
  }, [postId, src])

  function handlePlay(event: SyntheticEvent<HTMLVideoElement>) {
    lastPosition.current = event.currentTarget.currentTime
    lastFlush.current = Date.now()
  }

  function handleTimeUpdate(event: React.SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget
    const current = video.currentTime
    const previous = lastPosition.current
    lastPosition.current = current
    if (video.paused || document.visibilityState !== 'visible' || previous === null) return
    const delta = current - previous
    if (delta > 0 && delta <= 2.5 && video.playbackRate <= 2) pending.current += delta
    if (pending.current >= 15 || Date.now() - lastFlush.current >= 15000) {
      lastFlush.current = Date.now()
      void flush()
    }
  }

  async function handlePause() {
    lastPosition.current = null
    await flush()
  }

  async function handleEnded() {
    await flush()
    const current = videoRef.current
    if (!current || !(className?.includes('post-video-media') || className?.includes('shared-original-video'))) return
    const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video.post-video-media, video.shared-original-video'))
    const index = videos.indexOf(current)
    const next = index >= 0 ? videos.slice(index + 1).find(item => item.getBoundingClientRect().top > current.getBoundingClientRect().top) : null
    if (next) next.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return <video ref={videoRef} data-julm-autoplay="true" className={className} src={src} controls autoPlay muted playsInline preload="metadata"
    onPlay={handlePlay} onTimeUpdate={handleTimeUpdate} onPause={handlePause}
    onEnded={handleEnded} />
}
