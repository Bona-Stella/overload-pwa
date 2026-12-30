import type { RestInterval } from '../workout-online/types.ts'
import { MAX_COUNT } from '../workout-online/validation.ts'

export function intervalLabel({ minReps, maxReps }: RestInterval) {
  return maxReps === null ? `${minReps}회 이상` : `${minReps}~${maxReps}회`
}

export function restClock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

/** One target that starts in an earlier band, such as 8~12 when the second band ends at 12. A single band has no such case. */
export function restExample([, band]: readonly RestInterval[]) {
  if (!band) return null
  const { minReps, maxReps, seconds } = band
  const upper = Math.min(maxReps ?? MAX_COUNT, Math.ceil((minReps + 1) / 5) * 5)
  const minutes = Math.floor(seconds / 60), rest = seconds % 60
  const time = [minutes && `${minutes}분`, rest && `${rest}초`].filter(Boolean).join(' ')
  return { lower: Math.max(1, Math.min(minReps - 1, upper - 4)), upper, result: time ? `${time} 쉬어요.` : '자동 휴식이 없어요.' }
}
