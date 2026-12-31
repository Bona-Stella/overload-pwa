import { readWithDeadline } from '../../../src/app/read-deadline.ts'
import { useEffect, useRef, useState } from 'react'
import type { WorkoutTransport } from '../../../src/features/workout-online/api.ts'
import { framed } from './preview-mode.ts'

// Keep the real pending state visible long enough to observe two complete rotations. A check that only needs the lock asks for less.
const responseDelay = () => (window as { reviewResponseDelay?: number }).reviewResponseDelay ?? (framed ? 500 : 2700)
// A catalog situation keeps its loading state on screen instead of finishing on its own.
const slowDelay = framed ? 2 ** 31 - 1 : 3600

function waitForResponse(signal: AbortSignal, delayMs: number) {
  signal.throwIfAborted()
  return new Promise<void>((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, delayMs)
    signal.addEventListener('abort', cancel, { once: true })
  })
}

/** A preview answer in the shape the signed-in transport returns. */
export const reviewResponse = (data: unknown, status = 200): Awaited<ReturnType<WorkoutTransport['workoutRequest']>> =>
  ({ status, data, contentType: 'application/json', requestId: null, evidence: { component: 'app', status } })

export async function reviewRead<T>(signal: AbortSignal | undefined, response: () => T, options?: {
  slow?: boolean; timeout?: boolean
}) {
  const parent = signal ?? new AbortController().signal
  if (options?.timeout) {
    const limit = responseDelay()
    return readWithDeadline(parent, async request => {
      await waitForResponse(request, limit + 900)
      return response()
    }, limit)
  }
  await waitForResponse(parent, options?.slow ? slowDelay : responseDelay())
  parent.throwIfAborted()
  return response()
}

export function useReviewRecovery() {
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  useEffect(() => () => request.current?.abort(), [])
  const cancel = () => {
    request.current?.abort()
    request.current = null
    setPending(false)
  }
  const recover = (onSuccess: () => void) => {
    if (request.current) return
    const abort = new AbortController()
    request.current = abort
    setPending(true)
    void reviewRead(abort.signal, onSuccess).catch(error => {
      if (!abort.signal.aborted) throw error
    }).finally(() => {
      if (request.current !== abort || abort.signal.aborted) return
      request.current = null
      setPending(false)
    })
  }
  return { pending, cancel, recover }
}
