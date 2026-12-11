import { pwaSnapshot, singleReleaseWindow } from '../../pwa/registration.ts'
import { discardEarlierRestAudio } from '../workout-flow/useRestAudio.ts'
import { offlineAccess } from '../workout-local/offline.ts'
import type { WorkoutApi } from './api.ts'
import { CombinationMemoStore } from './combination-memo-storage.ts'
import type { WorkoutStore } from './storage.ts'
import { confirmedWorkoutGeneration, replaceReviewGeneration } from './workout-generation.ts'
import { discardEarlierWorkoutSettings } from './workout-settings.ts'

declare const __OVERLOAD_REVIEW_RECOVERY_OWNER__: string | undefined
const reviewOwner = typeof __OVERLOAD_REVIEW_RECOVERY_OWNER__ === 'string' ? __OVERLOAD_REVIEW_RECOVERY_OWNER__ : undefined
const previous = '2'

export function canRecoverReviewGeneration(userId: string | null) {
  return !!userId && userId === reviewOwner && confirmedWorkoutGeneration(userId) === previous
}

export async function recoverReviewGeneration(userId: string, api: WorkoutApi, store: WorkoutStore, current: () => boolean) {
  const allowed = () => current() && canRecoverReviewGeneration(userId) && !pwaSnapshot().applying
  if (!allowed()) return 'unavailable'
  const read = async () => (await api.readBootstrapScope(userId, AbortSignal.timeout(7000))).scope
  const scope = await read()
  if (scope.dataGeneration !== '0') return 'unavailable'
  if (!await singleReleaseWindow() || !allowed()) return 'windows'
  // Keep the browser fence at 2 during both transactions. Only derived records
  // are discarded, so a partial attempt can run again without publishing scope 0.
  if (!await store.resetReviewGeneration(scope, previous, allowed)
    || !await new CombinationMemoStore().resetReviewGeneration(scope, previous, allowed)) return 'protected'
  if ((await read()).dataGeneration !== scope.dataGeneration) return 'unavailable'
  if (!await singleReleaseWindow() || !allowed()) return 'windows'
  await offlineAccess.denyOwner(userId)
  if (!allowed()) return 'unavailable'
  discardEarlierWorkoutSettings(scope, true)
  discardEarlierRestAudio(scope, true)
  return replaceReviewGeneration(scope, previous) ? 'recovered' : 'unavailable'
}
