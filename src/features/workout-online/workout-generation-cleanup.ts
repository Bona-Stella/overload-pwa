import type { WorkoutStore } from './storage.ts'
import type { Scope } from './types.ts'
import { CombinationMemoStore } from './combination-memo-storage.ts'
import { discardEarlierWorkoutSettings } from './workout-settings.ts'
import { rememberWorkoutGeneration, retiredWorkoutScope } from './workout-generation.ts'
import { offlineAccess } from '../workout-local/offline.ts'
import { discardEarlierRestAudio } from '../workout-flow/useRestAudio.ts'

export function workoutGenerationCleanup(workouts: WorkoutStore) {
  const memos = new CombinationMemoStore()
  let cleanup: { scope: Scope; result: Promise<boolean> } | undefined
  return (scope: Scope) => {
    if (scope.dataGeneration === '0' || retiredWorkoutScope(scope)) return Promise.resolve(true)
    if (cleanup?.scope.userId === scope.userId && cleanup.scope.dataGeneration === scope.dataGeneration) return cleanup.result
    const fence = async () => {
      rememberWorkoutGeneration(scope)
      offlineAccess.scope(scope)
      discardEarlierWorkoutSettings(scope)
      discardEarlierRestAudio(scope)
    }
    const result = Promise.allSettled([
      fence(), workouts.discardEarlierGenerations(scope), memos.discardEarlierGenerations(scope),
    ]).then(outcomes => {
      const cleaned = outcomes.every(outcome => outcome.status === 'fulfilled')
      if (!cleaned && cleanup?.result === result) cleanup = undefined
      return cleaned
    })
    cleanup = { scope, result }
    return result
  }
}
