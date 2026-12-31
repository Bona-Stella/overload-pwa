import { offlineAccess, offlineStore } from '../workout-local/offline.ts'
import { CombinationMemoStore } from './combination-memo-storage.ts'
import { markAccountCleanupComplete, pendingAccountCleanups } from './workout-generation.ts'

export const accountCleanupChanged = 'overload:account-cleanup'
export const accountWithdrawalConfirmed = 'overload:account-withdrawal'
export const accountProofReturnKey = 'overload.account-risk-proof-return.v1'

const memos = new CombinationMemoStore()
const running = new Map<string, Promise<boolean>>()

function discardAccountPreferences(userId: string) {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(`overload.guide-pending.v1:${userId}:`) || key.startsWith(`overload.workout-settings.v1:${userId}:`) || key.startsWith(`overload.rest-test-mode.v1:${userId}:`)
      || key.startsWith(`overload.rest-test-mode.v2:${userId}:`)) localStorage.removeItem(key)
  }
  for (const prefix of ['overload.rest-alert-submissions.v1:', 'overload.cardio-estimate.v1:', 'overload.weight-guide.v1:', 'overload.auto-start.v1:',
    'overload.weekly-muscle-growth-guide.v1:', 'overload.weekly-muscle-include-zero.v1:']) {
    localStorage.removeItem(prefix + userId)
  }
  const proof = sessionStorage.getItem(accountProofReturnKey)
  let proofOwner: unknown
  try { proofOwner = proof ? JSON.parse(proof)?.userId : null } catch { /* Unknown ownership. */ }
  if (proofOwner === userId) sessionStorage.removeItem(accountProofReturnKey)
  if (sessionStorage.getItem('overload.workout-reset-proof-return.v1') === userId) {
    sessionStorage.removeItem('overload.workout-reset-proof-return.v1')
  }
}

function cleanup(userId: string) {
  const current = running.get(userId)
  if (current) return current
  const result = Promise.allSettled([
    offlineAccess.denyOwner(userId),
    offlineStore.discardWithdrawnAccount(userId),
    memos.discardWithdrawnAccount(userId),
    Promise.resolve().then(() => discardAccountPreferences(userId)),
  ]).then(outcomes => {
    if (outcomes.some(outcome => outcome.status === 'rejected')) return false
    try { markAccountCleanupComplete(userId); return true } catch { return false }
  }).finally(() => {
    running.delete(userId)
    globalThis.dispatchEvent?.(new Event(accountCleanupChanged))
  })
  running.set(userId, result)
  return result
}

export function retryAccountWorkoutCleanup() {
  return Promise.all([...pendingAccountCleanups()].map(cleanup))
}
