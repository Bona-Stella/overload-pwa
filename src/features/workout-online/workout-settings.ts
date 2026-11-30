import type { Scope, WorkoutSettingsResponse, WorkoutSettingsChanges, RestPolicy } from './types.ts'
import * as v from './validation.ts'
import { isRestMiddleSeconds, isRestVolume } from '../workout-flow/rest-alerts.ts'

export const defaultRestPolicy: RestPolicy = {
  reps1To5Seconds: 180, reps6To10Seconds: 150, reps11To12Seconds: 120, reps13PlusSeconds: 90,
}

export const restPolicy = (value: unknown): value is RestPolicy => v.object(value)
  && v.restDuration(value.reps1To5Seconds) && v.restDuration(value.reps6To10Seconds)
  && v.restDuration(value.reps11To12Seconds) && v.restDuration(value.reps13PlusSeconds)

export function workoutSettings(value: unknown): value is WorkoutSettingsResponse {
  if (!v.object(value) || !v.uuid(value.userId) || !v.counter(value.dataGeneration) || !v.counter(value.version)
    || !restPolicy(value.rest) || !v.object(value.alerts)) return false
  const a = value.alerts
  return (a.visual === 'OFF' || a.visual === 'DIM' || a.visual === 'FLASH')
    && [a.top, a.bottom, a.endSound, a.middleSound].every(field => typeof field === 'boolean')
    && (a.thresholdSeconds === 3 || a.thresholdSeconds === 5 || a.thresholdSeconds === 10)
    && isRestMiddleSeconds(a.middleAtSeconds) && isRestVolume(a.volume)
}

const cacheKey = (scope: Scope) => `overload.workout-settings.v1:${scope.userId}:${scope.dataGeneration}`

export function cachedWorkoutSettings(scope: Scope): WorkoutSettingsResponse | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(cacheKey(scope)) ?? 'null')
    return workoutSettings(data) && data.userId === scope.userId && data.dataGeneration === scope.dataGeneration ? data : null
  } catch { return null }
}

export function cacheWorkoutSettings(value: WorkoutSettingsResponse) {
  try {
    const previous = cachedWorkoutSettings(value)
    if (!previous || BigInt(previous.version) <= BigInt(value.version)) {
      localStorage.setItem(cacheKey(value), JSON.stringify(value))
    }
  } catch { /* The validated settings stay usable in memory. */ }
}

function unchanged<T extends object>(current: T, patch?: Partial<T>) {
  return !patch || (Object.keys(patch) as (keyof T)[]).every(key => current[key] === patch[key])
}

export function matchesWorkoutSettings(value: WorkoutSettingsResponse, changes: WorkoutSettingsChanges) {
  return unchanged(value.rest, changes.rest) && unchanged(value.alerts, changes.alerts)
}
