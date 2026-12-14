import { useEffect, useRef } from 'react'
import { supabase } from './lib/supabase'

export default function PostViewTracker({ postId, viewerId, ownerId, onRecorded }: { postId: string; viewerId: string; ownerId: string; onRecorded: () => void }) {
  const targetRef = useRef<HTMLSpanElement | null>(null)
  const recordedRef = useRef(false)

  useEffect(() => {
    if (!supabase || !viewerId || viewerId === ownerId || !targetRef.current || recordedRef.current) return
    let timer: number | undefined
    let observer: IntersectionObserver
    const clearTimer = () => {
      if (timer !== undefined) window.clearTimeout(timer)
      timer = undefined
    }
    const record = async () => {
      if (recordedRef.current) return
      recordedRef.current = true
      const { data, error } = await supabase!.rpc('record_post_view', {
        p_post_id: postId,
        p_visible_seconds: 5
      })
      if (error) {
        recordedRef.current = false
        console.warn('Post view was not recorded:', error.message)
      } else if (data === true) {
        onRecorded()
      }
      observer.disconnect()
    }
    observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5)
      if (visible && document.visibilityState === 'visible') {
        if (timer === undefined) timer = window.setTimeout(() => void record(), 5000)
      } else {
        clearTimer()
      }
    }, { threshold: [0.5] })
    observer.observe(targetRef.current)
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') clearTimer()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      clearTimer()
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [postId, viewerId, ownerId, onRecorded])

  return <span ref={targetRef} className="post-view-tracker" aria-hidden="true" />
}
