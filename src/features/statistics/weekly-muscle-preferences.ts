import { useContext, useSyncExternalStore } from 'react'
import { AuthContext } from '../auth/context.ts'
import { deviceValues } from '../settings/device-values.ts'

const changeEvent = 'overload:weekly-muscle-preferences'
const defaultGrowthGuide = 'off:baseline'

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify)
  window.addEventListener(changeEvent, notify)
  return () => {
    window.removeEventListener('storage', notify)
    window.removeEventListener(changeEvent, notify)
  }
}

function usePreference(key: string | null, fallback: string) {
  const demoDeviceId = useContext(AuthContext)?.state.publicDemoDeviceId
  const value = useSyncExternalStore(subscribe, () => {
    try { return key ? deviceValues(demoDeviceId).getItem(key) ?? fallback : fallback }
    catch { return fallback }
  }, () => fallback)

  const save = (next: string) => {
    if (!key) return
    try {
      deviceValues(demoDeviceId).setItem(key, next)
      window.dispatchEvent(new Event(changeEvent))
    } catch { return }
  }
  return [value, save] as const
}

export function useGrowthGuide(userId?: string) {
  const [selection, saveSelection] = usePreference(userId ? 'overload.weekly-muscle-growth-guide.v1:' + userId : null, defaultGrowthGuide)
  const enabled = selection.startsWith('on:')
  const mode = selection.endsWith(':focus') ? 'focus' : 'baseline'
  const save = (nextEnabled: boolean, nextMode: typeof mode) => saveSelection((nextEnabled ? 'on:' : 'off:') + nextMode)
  return { enabled, mode, save } as const
}

export function useIncludeZeroSets(userId?: string) {
  const [value, save] = usePreference(userId ? 'overload.weekly-muscle-include-zero.v1:' + userId : null, 'off')
  return [value === 'on', (include: boolean) => save(include ? 'on' : 'off')] as const
}
