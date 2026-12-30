import { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../auth/context.ts'

const NOTICE_MS = 300_000

export const demoTimePassed = '데모 이용 시간이 지나 확인하고 있어요.'

/** Where this demo login stands against its time limit. After the limit only the server can say that it ended. */
export function useDemoTimeLimit(): 'near' | 'passed' | null {
  const auth = useContext(AuthContext)?.state
  const deadline = auth?.publicDemoDeviceId ? auth.demoDeadline : undefined
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!deadline) return
    const update = () => setNow(Date.now())
    // A timer can fire a moment before the clock reaches the time it was set for.
    const timers = [deadline - NOTICE_MS, deadline].map(at => setTimeout(() => setNow(Math.max(Date.now(), at)), Math.max(0, at - Date.now())))
    document.addEventListener('visibilitychange', update)
    return () => { timers.forEach(clearTimeout); document.removeEventListener('visibilitychange', update) }
  }, [deadline])
  if (!deadline || now < deadline - NOTICE_MS) return null
  return now < deadline ? 'near' : 'passed'
}
