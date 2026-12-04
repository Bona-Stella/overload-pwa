import type { Scope } from './types.ts'
import { counter } from './validation.ts'

const prefix = 'overload.workout-generation.v1:'
const observed = new Map<string, string>()

export function confirmedWorkoutGeneration(userId: string) {
  const local = observed.get(userId) ?? '0'
  try {
    const stored = localStorage.getItem(prefix + userId)
    if (counter(stored) && BigInt(stored) > BigInt(local)) return stored
  } catch { /* The current document also remembers the last confirmed boundary. */ }
  return local
}

export function retiredWorkoutScope(scope: Scope) {
  return BigInt(scope.dataGeneration) < BigInt(confirmedWorkoutGeneration(scope.userId))
}

export function rememberWorkoutGeneration(scope: Scope) {
  if (retiredWorkoutScope(scope)) return
  observed.set(scope.userId, scope.dataGeneration)
  if (scope.dataGeneration !== '0' && localStorage.getItem(prefix + scope.userId) !== scope.dataGeneration) {
    localStorage.setItem(prefix + scope.userId, scope.dataGeneration)
  }
}

export function workoutGenerationEvent(event: StorageEvent, userId: string): Scope | null {
  return event.key === prefix + userId && counter(event.newValue)
    ? { userId, dataGeneration: event.newValue } : null
}
