import { useCallback, useLayoutEffect, useRef } from 'react'

/** Opens a workout that just ended at the top. In the app, the workout workspace does this. */
export function useSummaryEntry(sessionId?: string) {
  const pending = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!sessionId || pending.current !== sessionId) return
    // The confirmation dialog's history entry can restore scroll during the transition.
    const frame = requestAnimationFrame(() => {
      pending.current = null
      document.scrollingElement?.scrollTo({ top: 0, behavior: 'instant' })
    })
    return () => cancelAnimationFrame(frame)
  }, [sessionId])
  return useCallback((id: string) => { pending.current = id }, [])
}
