import { useEffect, useId, useRef, useState } from 'react'
import type { ToastMessage } from './Toast.tsx'

type ReadStatus = 'pending' | 'failed' | 'ready'
type Attempt = { scope: string; id: string; phase: 'requested' | 'pending' | 'complete' }

/** Keep the result with the read owner, even when its retry button disappears. */
export function useReadRecoveryToast(scope: string | null, status: ReadStatus, message = '다시 불러왔어요.') {
  const sequence = useRef(0)
  const owner = useId()
  const frame = useRef(0)
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  if (attempt) {
    if (attempt.scope !== scope) setAttempt(null)
    else if (attempt.phase === 'complete' && status === 'failed') setAttempt(null)
    else if (attempt.phase !== 'complete') {
      if (status === 'ready') setAttempt({ ...attempt, phase: 'complete' })
      else if (attempt.phase === 'requested' && status === 'pending') setAttempt({ ...attempt, phase: 'pending' })
      else if (attempt.phase === 'pending' && status === 'failed') setAttempt(null)
    }
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const toast: ToastMessage | null = attempt?.scope === scope && attempt.phase === 'complete'
    ? { id: attempt.id, tone: 'success', message }
    : null
  return {
    toast,
    dismiss: (id: ToastMessage['id']) => setAttempt(current => current?.id === id ? null : current),
    retry: (refresh: () => void) => {
      if (scope !== null && status === 'failed') {
        const id = owner + ':' + ++sequence.current
        setAttempt({ scope, id, phase: 'requested' })
        cancelAnimationFrame(frame.current)
        frame.current = requestAnimationFrame(() => {
          setAttempt(current => current?.id === id && current.phase === 'requested' ? null : current)
        })
      }
      refresh()
    },
  }
}
