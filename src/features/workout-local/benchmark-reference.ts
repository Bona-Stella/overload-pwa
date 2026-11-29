import type { SessionBenchmarks } from '../workout-online/types.ts'
import { decimalDraft } from '../workout-online/validation.ts'
import type { LocalWorkout } from './types.ts'

export function benchmarkIncrease(workout: LocalWorkout, id: string, approved: string | null, reply?: SessionBenchmarks) {
  if (!reply || approved === null || reply.userId !== workout.userId || reply.dataGeneration !== workout.dataGeneration
    || reply.sessionId !== workout.sessionId || reply.version !== workout.serverVersion || reply.writerEpoch !== workout.writerEpoch) return null
  const initial = workout.initialPlan.weightExercises.find(p => p.sessionExerciseId === id)
  const applied = workout.snapshot.appliedPlan.weightExercises.find(p => p.sessionExerciseId === id)
  const row = reply.items.find(item => item.sessionExerciseId === id)
  const context = row?.context, evidence = row?.benchmark
  if (!initial || !applied || !context || !evidence || context.routineId !== workout.initialPlan.routineId
    || context.sourcePlacementId !== initial.sourcePlacementId || context.standardExerciseId !== initial.standardExerciseId
    || context.manufacturerId !== applied.manufacturerId || context.loadType !== applied.loadType
    || context.plannedSetCount !== applied.setCount || context.minReps !== applied.minReps || context.maxReps !== applied.maxReps
    || decimalDraft(context.approvedWeightKg) !== decimalDraft(approved)
    || !evidence.reps.every(reps => reps >= context.maxReps)) return null
  return { kg: context.approvedWeightKg }
}
