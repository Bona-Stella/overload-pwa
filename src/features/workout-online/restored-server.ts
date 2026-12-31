import { discardEarlierRestAudio } from '../workout-flow/useRestAudio.ts'
import { offlineAccess } from '../workout-local/offline.ts'
import type { WorkoutApi } from './api.ts'
import { CombinationMemoStore } from './combination-memo-storage.ts'
import type { WorkoutStore } from './storage.ts'
import { adoptWorkoutGeneration, confirmedWorkoutGeneration } from './workout-generation.ts'
import { discardEarlierWorkoutSettings } from './workout-settings.ts'

/** The server went back to an older backup. Its records win, so everything this device kept for the account is discarded. */
export async function adoptRestoredServer(userId: string, api: Pick<WorkoutApi, 'readBootstrapScope'>, store: WorkoutStore, current: () => boolean) {
  const previous = confirmedWorkoutGeneration(userId)
  const { scope } = await api.readBootstrapScope(userId, AbortSignal.timeout(7000))
  if (!current()) return false
  // The server caught up in the meantime. The regular read can continue without discarding anything.
  if (BigInt(scope.dataGeneration) >= BigInt(previous)) return true
  // The remembered generation changes last, so an interrupted attempt can simply run again.
  await store.discardForRestoredServer(scope)
  await new CombinationMemoStore().discardForRestoredServer(scope)
  await offlineAccess.denyOwner(userId)
  discardEarlierWorkoutSettings(scope, true)
  discardEarlierRestAudio(scope, true)
  return adoptWorkoutGeneration(scope, previous)
}
