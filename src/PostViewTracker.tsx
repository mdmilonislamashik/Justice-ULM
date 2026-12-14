import { useEffect, useRef } from 'react'
import { supabase } from './lib/supabase'

export default function PostViewTracker({ postId, viewerId, ownerId, onRecorded }: { postId: string; viewerId: string; ownerId: string; onRecorded: () => void }) {
  const targetRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    if (!supabase || !viewerId || viewerId === ownerId || !targetRef.current) return
    let recorded = false
    let timer: number | undefined
    const observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5)
      if (!visible || recorded) return
      timer = window.setTimeout(async () => {
        if (recorded) return
        recorded = true
        const { data, error } = await supabase!.rpc('record_post_view', { p_post_id: postId })
        if (error) console.warn('Post view was not recorded:', error.message)
        else if (data === true) onRecorded()
        observer.disconnect()
      }, 900)
    }, { threshold: [0.5] })
    observer.observe(targetRef.current)
    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [postId, viewerId, ownerId, onRecorded])

  return <span ref={targetRef} className="post-view-tracker" aria-hidden="true" />
}
