import { useContext, useSyncExternalStore } from 'react'
import { AuthContext } from '../auth/context.ts'
import { deviceValues } from './device-values.ts'

/** An account's choice that stays on this device. */
function useDeviceValue(name: string, userId: string | null) {
  const demoDeviceId = useContext(AuthContext)?.state.publicDemoDeviceId
  const changed = 'overload:' + name
  const key = userId ? `overload.${name}.v1:${userId}` : null
  const value = useSyncExternalStore(notify => {
    window.addEventListener('storage', notify)
    window.addEventListener(changed, notify)
    return () => {
      window.removeEventListener('storage', notify)
      window.removeEventListener(changed, notify)
    }
  }, () => {
    try { return key && deviceValues(demoDeviceId).getItem(key) } catch { return null }
  }, () => null)
  function save(next: string) {
    if (!key) return false
    try { deviceValues(demoDeviceId).setItem(key, next) } catch { return false }
    window.dispatchEvent(new Event(changed))
    return true
  }
  return [value, save] as const
}

function useDeviceSwitch(name: string, fallback: boolean, userId: string | null) {
  const [value, save] = useDeviceValue(name, userId)
  return [value ? value === 'on' : fallback, (next: boolean) => save(next ? 'on' : 'off')] as const
}

export const useCardioEstimate = (userId: string | null) => useDeviceSwitch('cardio-estimate', false, userId)
/** Weight advice during an active workout. Finished workouts and records always show their review. */
export const useWeightGuide = (userId: string | null) => useDeviceSwitch('weight-guide', true, userId)

export const AUTO_START_MINUTES = [2, 3, 4] as const
type AutoStart = { on: boolean; minutes: typeof AUTO_START_MINUTES[number] }
/** Starts a prepared weight exercise after the chosen wait. The wait is kept while the switch is off. */
export function useAutoStart(userId: string | null) {
  const [value, save] = useDeviceValue('auto-start', userId)
  const [state, saved] = value?.split(':') ?? []
  const setting: AutoStart = { on: state === 'on', minutes: AUTO_START_MINUTES.find(minutes => String(minutes) === saved) ?? 2 }
  return [setting, (next: AutoStart) => save(`${next.on ? 'on' : 'off'}:${next.minutes}`)] as const
}
