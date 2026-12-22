import { useCallback, useContext, useSyncExternalStore } from 'react'
import { AuthContext } from '../auth/context.ts'
import type { AuthState } from '../auth/controller.ts'
import type { Scope } from '../workout-online/types.ts'

const changed = 'overload:rest-test-mode'
const serverSnapshot = () => false

function restTestKey(scope: Scope | null | undefined, auth: AuthState | undefined) {
  if (!scope || auth?.status !== 'authenticated' || auth.userId !== scope.userId
    || auth.tier !== 'TEST') return null
  return `overload.rest-test-mode.v2:${scope.userId}:${scope.dataGeneration}`
}

function readSetting(key: string | null) {
  if (!key) return false
  try { return localStorage.getItem(key) === 'true' } catch { return false }
}

export function readRestTestMode(scope: Scope, auth: AuthState | undefined) {
  return readSetting(restTestKey(scope, auth))
}

export function useRestTestMode(scope: Scope | null | undefined) {
  const auth = useContext(AuthContext)
  const key = restTestKey(scope, auth?.state)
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
  const snapshot = useCallback(() => readSetting(key), [key])
  const value = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const save = useCallback((next: boolean) => {
    if (!key || key !== restTestKey(scope, auth?.controller.getSnapshot())) return false
    try { localStorage.setItem(key, String(next)) } catch { return false }
    window.dispatchEvent(new Event(changed))
    return true
  }, [auth?.controller, key, scope])
  return [value, save, key !== null] as const
}
