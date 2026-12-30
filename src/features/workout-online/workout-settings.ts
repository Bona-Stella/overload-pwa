import type { Scope, WorkoutSettingsResponse, WorkoutSettingsChanges, RestPolicy } from './types.ts'
import { retiredWorkoutScope } from './workout-generation.ts'
import * as v from './validation.ts'
import { isRestMiddleSeconds, isRestVolume } from '../workout-flow/rest-alerts.ts'

export const defaultRestPolicy: RestPolicy = [
  { minReps: 1, maxReps: 10, seconds: 180 },
  { minReps: 11, maxReps: 12, seconds: 150 },
  { minReps: 13, maxReps: 15, seconds: 120 },
  { minReps: 16, maxReps: null, seconds: 90 },
]

export function restPolicy(value: unknown): value is RestPolicy {
  if (!Array.isArray(value) || !value.length) return false
  let start = 1
  for (const [index, interval] of value.entries()) {
    if (!v.object(interval) || Object.keys(interval).length !== 3 || !v.count(interval.minReps)
      || interval.minReps !== start || !v.restDuration(interval.seconds)) return false
    if (index === value.length - 1) return interval.maxReps === null
    if (!v.count(interval.maxReps) || interval.maxReps < start) return false
    start = interval.maxReps + 1
  }
  return false
}

export function sameRestPolicy(first: RestPolicy, second: RestPolicy) {
  return first.length === second.length && first.every(({ minReps, maxReps, seconds }, index) => {
    const other = second[index]
    return minReps === other.minReps && maxReps === other.maxReps && seconds === other.seconds
  })
}

/** The rest times in use, chosen by the account's rest mode. */
export function activeRestPolicy({ rest, restMode, uniformRestSeconds }: Pick<WorkoutSettingsResponse, 'rest' | 'restMode' | 'uniformRestSeconds'>): RestPolicy {
  return restMode === 'UNIFORM' ? [{ minReps: 1, maxReps: null, seconds: uniformRestSeconds }] : rest
}

export function workoutSettings(value: unknown): value is WorkoutSettingsResponse {
  if (!v.object(value) || !v.uuid(value.userId) || !v.counter(value.dataGeneration) || !v.counter(value.version)
    || !restPolicy(value.rest) || value.restMode !== 'UNIFORM' && value.restMode !== 'INTERVALS'
    || !v.restDuration(value.uniformRestSeconds) || !v.object(value.alerts)) return false
  const a = value.alerts
  return (a.visual === 'OFF' || a.visual === 'DIM' || a.visual === 'FLASH')
    && [a.top, a.bottom, a.endSound, a.middleSound].every(field => typeof field === 'boolean')
    && (a.thresholdSeconds === 3 || a.thresholdSeconds === 5 || a.thresholdSeconds === 10)
    && isRestMiddleSeconds(a.middleAtSeconds) && isRestVolume(a.volume)
}

const cacheKey = (scope: Scope) => `overload.workout-settings.v1:${scope.userId}:${scope.dataGeneration}`

export function discardEarlierWorkoutSettings(scope: Scope, all = false) {
  const prefix = cacheKey({ ...scope, dataGeneration: '' })
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue
    const generation = key.slice(prefix.length)
    if (v.counter(generation) && (all || BigInt(generation) < BigInt(scope.dataGeneration))) localStorage.removeItem(key)
  }
}

export function cachedWorkoutSettings(scope: Scope): WorkoutSettingsResponse | null {
  if (retiredWorkoutScope(scope)) return null
  try {
    const data: unknown = JSON.parse(localStorage.getItem(cacheKey(scope)) ?? 'null')
    return workoutSettings(data) && data.userId === scope.userId && data.dataGeneration === scope.dataGeneration ? data : null
  } catch { return null }
}

export function cacheWorkoutSettings(value: WorkoutSettingsResponse) {
  if (retiredWorkoutScope(value)) return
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
  const { rest, alerts, restMode = value.restMode, uniformRestSeconds = value.uniformRestSeconds } = changes
  return (!rest || sameRestPolicy(value.rest, rest)) && value.restMode === restMode
    && value.uniformRestSeconds === uniformRestSeconds && unchanged(value.alerts, alerts)
}
