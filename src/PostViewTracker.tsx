import { useEffect, useRef } from 'react'
import { supabase } from './lib/supabase'

export default function PostViewTracker({ postId, viewerId, ownerId, onRecorded }: { postId: string; viewerId: string; ownerId: string; onRecorded: () => void }) {
  const targetRef = useRef<HTMLSpanElement | null>(null)
  const recordedRef = useRef(false)
  const onRecordedRef = useRef(onRecorded)

  useEffect(() => { onRecordedRef.current = onRecorded }, [onRecorded])

  useEffect(() => {
    if (!supabase || !viewerId || viewerId === ownerId || !targetRef.current || recordedRef.current) return
    let timer: number | undefined
    let observer: IntersectionObserver | null = null
    let intersecting = false
    let starting = false
    let activeSessionId: string | null = null

    const clearTimer = () => {
      if (timer !== undefined) window.clearTimeout(timer)
      timer = undefined
      activeSessionId = null
    }

    const beginVisibleSession = async () => {
      if (starting || activeSessionId || recordedRef.current || !intersecting || document.visibilityState !== 'visible') return
      starting = true
      const { data, error } = await supabase!.rpc('start_post_view', { p_post_id: postId })
      starting = false
      if (error) {
        console.warn('Could not start post view session:', error.message)
        return
      }
      if (!data || !intersecting || document.visibilityState !== 'visible') return
      activeSessionId = String(data)
      timer = window.setTimeout(async () => {
        const sessionId = activeSessionId
        activeSessionId = null
        timer = undefined
        if (!sessionId || !intersecting || document.visibilityState !== 'visible' || recordedRef.current) return
        recordedRef.current = true
        const { data: completed, error: completeError } = await supabase!.rpc('complete_post_view', { p_session_id: sessionId })
        if (completeError) {
          recordedRef.current = false
          console.warn('Post view was not recorded:', completeError.message)
        } else if (completed === true) {
          onRecordedRef.current()
        }
        observer?.disconnect()
      }, 5000)
    }

    observer = new IntersectionObserver(entries => {
      intersecting = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5)
      if (intersecting && document.visibilityState === 'visible') {
        void beginVisibleSession()
      } else {
        clearTimer()
      }
    }, { threshold: [0.5] })
    observer.observe(targetRef.current)

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        clearTimer()
      } else if (intersecting) {
        void beginVisibleSession()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      intersecting = false
      clearTimer()
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [postId, viewerId, ownerId])

  return <span ref={targetRef} className="post-view-tracker" aria-hidden="true" style={{ display: 'block', width: '100%', height: '1px', opacity: 0, pointerEvents: 'none' }} />
}
