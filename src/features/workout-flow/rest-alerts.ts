import type { AccountRestAlerts } from '../workout-online/types.ts'

export const REST_MIDDLE_OPTIONS = [20, 30, 60] as const
export type RestMiddleSeconds = typeof REST_MIDDLE_OPTIONS[number]
export const REST_TEST_MIDDLE_SECONDS = 10

export type RestAlerts = {
  visual: 'off' | 'dim' | 'flash'
  top: boolean
  bottom: boolean
  threshold: 3 | 5 | 10
  sound: boolean
  volume: number
  middle: boolean
  middleAt: RestMiddleSeconds
  testMode: boolean
}

export const REST_TEST_SECONDS = 12
export const REST_PREVIEW_SECONDS = 12

export const defaultRestAlerts: RestAlerts = {
  visual: 'flash', top: true, bottom: true, threshold: 5, sound: true, volume: 70, middle: false, middleAt: 30, testMode: false,
}

export function isRestMiddleSeconds(value: unknown): value is RestMiddleSeconds {
  return REST_MIDDLE_OPTIONS.some(seconds => seconds === value)
}

export function isRestVolume(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100
}

const visuals = { OFF: 'off', DIM: 'dim', FLASH: 'flash' } as const
const accountVisuals = { off: 'OFF', dim: 'DIM', flash: 'FLASH' } as const

export function restAlertPreferences(account: AccountRestAlerts | undefined, testMode: boolean): RestAlerts {
  return account ? {
    visual: visuals[account.visual], top: account.top, bottom: account.bottom, threshold: account.thresholdSeconds,
    sound: account.endSound, middle: account.middleSound, middleAt: account.middleAtSeconds, volume: account.volume, testMode,
  } : { ...defaultRestAlerts, testMode }
}

export function accountAlertPreferences(alerts: RestAlerts): AccountRestAlerts {
  return {
    visual: accountVisuals[alerts.visual], top: alerts.top, bottom: alerts.bottom, thresholdSeconds: alerts.threshold,
    endSound: alerts.sound, middleSound: alerts.middle, middleAtSeconds: alerts.middleAt, volume: alerts.volume,
  }
}

export function restAlertVisual(alerts: RestAlerts, seconds: number) {
  const flashing = alerts.visual === 'flash' && seconds > 0 && seconds <= alerts.threshold
  return { dim: alerts.visual === 'dim' && seconds > 0 && seconds <= 12, top: flashing && alerts.top, bottom: flashing && alerts.bottom }
}
