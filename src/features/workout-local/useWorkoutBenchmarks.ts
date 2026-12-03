import { useEffect, useState } from 'react'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { SessionBenchmarks } from '../workout-online/types.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import type { LocalWorkout } from './types.ts'

export function useWorkoutBenchmarks(workout: LocalWorkout | null, api: Pick<WorkoutApi, 'benchmarks'> | undefined, recordsRevision: number) {
  const [result, setResult] = useState<{ key: string; value: SessionBenchmarks } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const { userId, dataGeneration, sessionId, writerEpoch, serverVersion } = workout ?? {}
  const key = api && workout && !workout.finish && workout.initialPlan.weightExercises.length
    ? [userId, dataGeneration, sessionId, writerEpoch].join(':') : null
  useEffect(() => {
    const retry = () => setAttempt(value => value + 1)
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [])
  useEffect(() => {
    if (!key || !api || !userId || !dataGeneration || !sessionId) return
    const abort = new AbortController()
    void api.benchmarks({ userId, dataGeneration }, sessionId, abort.signal).then(value => {
      if (!abort.signal.aborted && value.userId === userId && value.dataGeneration === dataGeneration
        && value.sessionId === sessionId && value.version === serverVersion && value.writerEpoch === writerEpoch) {
        setResult({ key, value })
      }
    }).catch(error => {
      if (abort.signal.aborted) return
      const status = (error as { status?: number } | null)?.status
      if (boundaryError(error) || readAccessDenied(error) || status === 404 || status === 409) setResult(null)
    })
    return () => abort.abort()
  }, [api, key, userId, dataGeneration, sessionId, writerEpoch, serverVersion, recordsRevision, attempt])
  return key && result?.key === key ? result.value : undefined
}
