import { useEffect, useState } from 'react'

export function useRetryDelay(retryAt?: number) {
  const [elapsed, setElapsed] = useState<number>()
  useEffect(() => {
    if (!retryAt) return
    const timer = setTimeout(() => setElapsed(retryAt), Math.max(0, retryAt - Date.now()))
    return () => clearTimeout(timer)
  }, [retryAt])
  return !!retryAt && elapsed !== retryAt
}
