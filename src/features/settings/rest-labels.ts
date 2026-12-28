import type { RestInterval } from '../workout-online/types.ts'

export function intervalLabel({ minReps, maxReps }: RestInterval) {
  return maxReps === null ? `${minReps}회 이상` : `${minReps}~${maxReps}회`
}

export function restClock(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
