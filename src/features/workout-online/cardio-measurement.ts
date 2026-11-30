import type { CardioCorrection, CardioMeasurement, CardioResult } from './types.ts'
import { cardioWheelValue } from './cardio-draft.ts'
import { decimalDraft, decimal as validDecimal } from './validation.ts'

const scaled = (value: string) => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0')) }
const decimal = (value: bigint) => { const whole = value / 1000000n, fraction = (value % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return whole.toString() + (fraction ? '.' + fraction : '') }
export type CardioMeasurementDraft = {
  distance: string; speed: string; incline?: string
  distanceSource?: 'estimated' | 'derived' | 'manual' | 'stored'
  speedSource?: 'manual'
}
type ActualCardio = Extract<CardioResult, { status: 'COMPLETED' }>['result']

const validTime = (activeMs: number) => Number.isSafeInteger(activeMs) && activeMs >= 1 && activeMs <= 86400000
export function estimatedCardioDistance(draft: CardioMeasurementDraft, goal: string | null, activeMs: number, enabled: boolean): Partial<CardioMeasurementDraft> {
  const canSeed = draft.distanceSource === undefined && !draft.distance.trim() && !draft.speed.trim()
  if (!enabled || !validTime(activeMs) || (!canSeed && draft.distanceSource !== 'estimated')) return {}
  if (validDecimal(goal) && Number(goal) >= .001 && Number(goal) <= 500) return { distance: goal, distanceSource: 'estimated' }
  if (draft.distanceSource === 'estimated') return { distance: '', distanceSource: undefined }
  return {}
}

export function calculatedSpeed(distance: string, activeMs: number): string {
  if (!distance.trim() || !validTime(activeMs)) return ''
  try {
    const time = BigInt(activeMs)
    const speed = (scaled(decimalDraft(distance)) * 3600000n + time / 2n) / time
    return speed < 100000000000000000000n ? decimal(speed) : ''
  } catch { return '' }
}

export function editCardioSpeed(draft: CardioMeasurementDraft, speed: string): Partial<CardioMeasurementDraft> {
  const distance = draft.distanceSource === 'estimated' || draft.distanceSource === 'derived' ? '' : draft.distance
  return { speed, speedSource: 'manual' as const, distance,
    distanceSource: draft.distanceSource === 'estimated' || draft.distanceSource === 'derived' ? undefined : draft.distanceSource }
}

export function cardioMeasurementDraft(result: ActualCardio): CardioMeasurementDraft {
  const source = result.measurement?.distanceSource
  return { distance: source === 'CALCULATED' ? '' : result.distanceKm ?? '', speed: result.measurement?.actualSpeedKmh ?? '',
    incline: result.measurement?.actualInclinePercent ?? '', distanceSource: source === 'CALCULATED' ? 'derived' : source === 'MANUAL' ? 'manual' : 'stored' }
}

export function actualCardioMeasurement(draft: CardioMeasurementDraft, activeMs: number, autoEstimate: boolean) {
  const actualSpeedKmh = cardioWheelValue(draft.speed, 'actualSpeed') || null
  const actualInclinePercent = cardioWheelValue(draft.incline ?? '', 'incline') || null
  const provisional = draft.distanceSource === 'estimated' || draft.distanceSource === 'derived'
  const distanceKm = provisional ? null : cardioWheelValue(draft.distance, 'distance') || null
  const calculate = autoEstimate && actualSpeedKmh !== null && distanceKm === null && draft.distanceSource !== 'manual'
  if (calculate) calculatedDistance(actualSpeedKmh, activeMs)
  const measurement: CardioMeasurement = { actualSpeedKmh, actualInclinePercent,
    distanceSource: distanceKm !== null ? 'MANUAL' : calculate ? 'CALCULATED' : null }
  return { distanceKm, measurement }
}

export function displayedCardioDistance(draft: CardioMeasurementDraft, activeMs: number, autoEstimate: boolean) {
  if (draft.distanceSource !== 'estimated' && draft.distanceSource !== 'derived' && draft.distance) return draft.distance
  if (!autoEstimate || draft.distanceSource === 'manual') return ''
  try { return calculatedDistance(draft.speed || null, activeMs) ?? '' }
  catch { return '' }
}

export function calculatedDistance(speed: string | null, activeMs: number): string | null {
  if (speed === null || !validTime(activeMs)) return null
  const numerator = scaled(decimalDraft(speed)) * BigInt(activeMs), distance = (numerator + 1800000n) / 3600000n
  if (distance > 500000000n) throw new Error('계산 거리가 500 km를 초과했습니다.')
  return decimal(distance)
}
// This projection serves local display and ACK verification. Requests carry measured inputs.
export function projectCardioResult(result: ActualCardio): ActualCardio {
  const measurement = result.measurement
  if (result.distanceKm !== null || measurement?.distanceSource !== 'CALCULATED') return result
  const distanceKm = calculatedDistance(measurement.actualSpeedKmh, result.activeMs)
  return distanceKm === null ? result : { ...result, distanceKm, measurement: { ...measurement, distanceSource: 'CALCULATED' } }
}

export function projectCardioCorrection(before: ActualCardio, patch: CardioCorrection): ActualCardio {
  const previous = before.measurement
  const changes = patch.measurement
  const actualSpeedKmh = changes === null ? null : changes?.actualSpeedKmh === undefined
    ? previous?.actualSpeedKmh ?? null : changes.actualSpeedKmh
  const actualInclinePercent = changes === null ? null : changes?.actualInclinePercent === undefined
    ? previous?.actualInclinePercent ?? null : changes.actualInclinePercent
  let distanceSource = previous?.distanceSource ?? null
  let distanceKm = before.distanceKm
  if (patch.distanceKm !== undefined) {
    distanceKm = patch.distanceKm
    distanceSource = changes?.distanceSource ?? (distanceKm === null ? null : 'MANUAL')
  } else if (distanceSource === 'CALCULATED' && ((patch.activeMs ?? before.activeMs) !== before.activeMs
    || actualSpeedKmh !== previous?.actualSpeedKmh)) {
    distanceKm = null
    distanceSource = null
  }
  return projectCardioResult({
    timerMs: before.timerMs, activeMs: patch.activeMs ?? before.activeMs, corrected: patch.corrected ?? before.corrected,
    distanceKm, averageBpm: patch.averageBpm === undefined ? before.averageBpm : patch.averageBpm,
    measurement: previous || actualSpeedKmh !== null || actualInclinePercent !== null || distanceSource !== null
      ? { actualSpeedKmh, actualInclinePercent, distanceSource } : undefined,
  })
}

export function cardioMotionValue(value: string) {
  if (!validDecimal(value)) return value
  const tenths = (scaled(value) + 50000n) / 100000n
  return `${tenths / 10n}.${tenths % 10n}`
}
export const cardioRecordedValue = (value: string) => value.includes('.') ? value : value + '.0'

export function distanceSourceLabel(source: CardioMeasurement['distanceSource'] | undefined) {
  return source === 'CALCULATED' ? '계산 거리' : source === 'MANUAL' ? '직접 입력 거리' : '거리 · 출처 미확인'
}
export const averageBpmBounds = { min: 20, max: 250 } as const
export const averageBpmMessage = '평균 심박수는 20~250 BPM을 입력해 주세요.'

export function actualAverageBpm(value: string) {
  if (!value.trim()) return null
  const bpm = Number(value)
  if (!/^\d+$/.test(value.trim()) || bpm < averageBpmBounds.min || bpm > averageBpmBounds.max) throw Error(averageBpmMessage)
  return bpm
}
