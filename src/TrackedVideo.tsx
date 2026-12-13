import { useRef } from 'react'
import type { SyntheticEvent } from 'react'
import { supabase } from './lib/supabase'

export default function TrackedVideo({ postId, userId, src, className }: { postId: string; userId: string; src: string; className?: string }) {
  const pending = useRef(0)
  const lastPosition = useRef<number | null>(null)
  const lastFlush = useRef(0)

  async function flush() {
    if (!supabase || pending.current < 1) return
    const seconds = Math.min(15, Math.floor(pending.current))
    pending.current -= seconds
    const { error } = await supabase.rpc('record_creator_video_watch', { p_post_id: postId, p_seconds: seconds })
    if (error) console.warn('Watch-time event was not recorded:', error.message)
  }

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

  return <video className={className} src={src} controls preload="metadata"
    onPlay={handlePlay} onTimeUpdate={handleTimeUpdate} onPause={handlePause}
    onEnded={handlePause} />
}
