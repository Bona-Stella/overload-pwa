import type { Scope } from './types.ts'
import { counter, uuid } from './validation.ts'

const prefix = 'overload.workout-generation.v1:'
const observed = new Map<string, string>()
const withdrawals = new Map<string, 'withdrawal-pending' | 'withdrawn'>()

export function withdrawnWorkoutAccount(userId: string) {
  if (withdrawals.has(userId)) return true
  try {
    const stored = localStorage.getItem(prefix + userId)
    return stored === 'withdrawal-pending' || stored === 'withdrawn'
  } catch { return false }
}

export function rememberAccountWithdrawal(userId: string) {
  if (withdrawnWorkoutAccount(userId)) return
  observed.delete(userId)
  withdrawals.set(userId, 'withdrawal-pending')
  try { localStorage.setItem(prefix + userId, 'withdrawal-pending') } catch { /* Keep the current document fenced. */ }
}

export function markAccountCleanupComplete(userId: string) {
  localStorage.setItem(prefix + userId, 'withdrawn')
  withdrawals.set(userId, 'withdrawn')
}

export function pendingAccountCleanups() {
  const owners = new Set([...withdrawals].filter(([, state]) => state === 'withdrawal-pending').map(([owner]) => owner))
  try {
    for (const key of Object.keys(localStorage)) {
      const owner = key.slice(prefix.length)
      if (!key.startsWith(prefix) || !uuid(owner)) continue
      const state = localStorage.getItem(key)
      if (state === 'withdrawal-pending') owners.add(owner)
      else if (state === 'withdrawn') owners.delete(owner)
    }
  } catch { /* Use the in-memory pending set when storage is inaccessible. */ }
  return owners
}

export function workoutWithdrawalEvent(event: StorageEvent): string | null {
  const owner = event.key?.startsWith(prefix) ? event.key.slice(prefix.length) : null
  return uuid(owner) && (event.newValue === 'withdrawal-pending' || event.newValue === 'withdrawn') ? owner : null
}

export function confirmedWorkoutGeneration(userId: string) {
  const local = observed.get(userId) ?? '0'
  try {
    const stored = localStorage.getItem(prefix + userId)
    if (counter(stored) && BigInt(stored) > BigInt(local)) return stored
  } catch { /* The current document also remembers the last confirmed boundary. */ }
  return local
}

export function retiredWorkoutScope(scope: Scope) {
  return withdrawnWorkoutAccount(scope.userId) || BigInt(scope.dataGeneration) < BigInt(confirmedWorkoutGeneration(scope.userId))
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

/** Continues on a server that was restored to an older generation, after the device's records were discarded. */
export function adoptWorkoutGeneration(scope: Scope, previous: string) {
  if (withdrawnWorkoutAccount(scope.userId) || confirmedWorkoutGeneration(scope.userId) !== previous) return false
  localStorage.setItem(prefix + scope.userId, scope.dataGeneration)
  observed.set(scope.userId, scope.dataGeneration)
  return true
}
