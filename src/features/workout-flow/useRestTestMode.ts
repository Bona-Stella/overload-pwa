import { useCallback, useSyncExternalStore } from 'react'
import type { Scope } from '../workout-online/types.ts'

const changed = 'overload:rest-test-mode'
const serverSnapshot = () => false

export function useRestTestMode(scope: Scope | null | undefined) {
  const key = scope ? `overload.rest-test-mode.v1:${scope.userId}:${scope.dataGeneration}` : null
  const subscribe = useCallback((notify: () => void) => {
    if (!key) return () => {}
    const storage = (event: StorageEvent) => { if (event.key === key || event.key === null) notify() }
    window.addEventListener('storage', storage)
    window.addEventListener(changed, notify)
    return () => {
      window.removeEventListener('storage', storage)
      window.removeEventListener(changed, notify)
    }
  }, [key])
  const snapshot = useCallback(() => {
    if (!key) return false
    try { return localStorage.getItem(key) === 'true' } catch { return false }
  }, [key])
  const value = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const save = useCallback((next: boolean) => {
    if (!key) return false
    try { localStorage.setItem(key, String(next)) } catch { return false }
    window.dispatchEvent(new Event(changed))
    return true
  }, [key])
  return [value, save] as const
}
