import { newId } from '../../id.ts'
import { activeCardio, activeWeights } from '../home/model.ts'
import { LocalWorkoutController } from '../workout-local/controller.ts'
import { createLocalWorkout } from '../workout-local/model.ts'
import { sessionTimers } from '../workout-local/session-clock.ts'
import type { LocalWorkout } from '../workout-local/types.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { CombinationMemoSession } from '../workout-online/combination-memo-session.ts'
import { startBody } from '../workout-online/controller.ts'
import { summaryData, weightGoal } from '../workout-online/summary-data.ts'
import type { Routine, Session, StandardExercise } from '../workout-online/types.ts'
import { trialMemos } from './demo-memos.ts'

export type Trial = { server: Session; controller: LocalWorkoutController; memos: CombinationMemoSession }

/** What START returns for a member, made in this page from the sample routine. */
export function trialSession(routine: Routine, deviceId: string, now = new Date(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone): Session {
  const start = startBody(routine, routine.id, deviceId, newId(), now, zone)
  const weights = activeWeights(routine).map(({ id, standardExerciseId, exerciseName, manufacturerId, loadType, setCount, minReps, maxReps, initialWeightKg, approvedWeightKg, loadSemantics }) => ({
    semantics: loadSemantics ?? 'RESISTANCE' as const,
    plan: { sessionExerciseId: newId(), sourcePlacementId: id, standardExerciseId, exerciseName, manufacturerId, loadType, setCount, minReps, maxReps, initialWeightKg, approvedWeightKg },
  }))
  const cardio = activeCardio(routine).map(({ id, plan }) => ({ sessionActivityId: newId(), sourcePlacementId: id, plan }))
  return {
    userId: routine.userId, dataGeneration: routine.dataGeneration, id: start.id, status: 'ACTIVE', version: '0',
    startedAt: start.startedAt, workoutDate: start.workoutDate, startedTimeZone: zone, timingEditorStartedAt: null,
    timing: { officialWorkoutMs: '0', knownWorkoutMs: null, timingStatus: 'UNAVAILABLE', observedWeightMs: null, cardioActiveMs: '0', nonPerformingMs: null },
    editorDeviceId: deviceId, writerEpoch: '0', localRevision: '0', lastWorkoutSyncedAt: start.startedAt, lastSnapshotSavedAt: null,
    initialPlan: { schemaVersion: 2, routineId: routine.id, routineName: routine.name, routineVersion: routine.version,
      weightExercises: weights.map(({ plan }) => plan), cardioActivities: cardio },
    loadSemanticsByExercise: Object.fromEntries(weights.map(({ plan, semantics }) => [plan.sessionExerciseId, semantics])),
    snapshot: { approvalResults: [], recordedContexts: [], state: {
      sessionExercises: [
        ...weights.map(({ plan }) => ({ id: plan.sessionExerciseId, kind: 'WEIGHT' as const, standardExerciseId: plan.standardExerciseId })),
        ...cardio.map(item => ({ id: item.sessionActivityId, kind: 'CARDIO' as const, standardExerciseId: item.plan.standardExerciseId ?? null })),
      ],
      appliedPlan: { schemaVersion: 2,
        weightExercises: weights.map(({ plan: { sessionExerciseId, manufacturerId, loadType, setCount, minReps, maxReps } }) =>
          ({ sessionExerciseId, manufacturerId, loadType, setCount, minReps, maxReps })),
        cardioActivities: cardio.map(({ sessionActivityId, plan }) => ({ sessionActivityId, plan })) },
      performedSets: [], cardioResults: [], deletedPerformedSetIds: [], deletedCardioResultIds: [], approvalRequests: [],
    } },
    endedAt: null, closedAt: null, completionAssessment: null, achievement: null, achievementDetails: [], deletedAt: null,
  }
}

/**
 * The same workout engine as a member's workout. The memory of this page stands in for the device database and the
 * editor lock, and there is no sender, so nothing reaches the server and a reload ends the trial.
 */
export function startTrial(routine: Routine, deviceId: string, api: Pick<WorkoutApi, 'combinationMemo'>, onCancel: () => void, allowed = () => true): Trial {
  const server = trialSession(routine, deviceId)
  let stored: LocalWorkout = createLocalWorkout(server)
  const store = {
    openLocal: async () => structuredClone(stored),
    readLocal: async () => structuredClone(stored),
    saveLocal: async (next: LocalWorkout) => { stored = structuredClone(next) },
  }
  const controller = new LocalWorkoutController(store, allowed, async () => {
    let held = true
    return { held: () => held, release: () => { held = false } }
  })
  controller.cancelWorkout = async () => { onCancel(); return 'cancelled' }
  return { server, controller, memos: trialMemos(server, api) }
}

/** The result screen reads the shape of a stored record. This one exists only until the screen closes. */
export function trialResult(server: Session, workout: LocalWorkout): Session {
  const { endedAt, snapshot } = workout.finish!
  // The wait after the last exercise is not workout time, as in a member's record.
  const { workoutMs, accumulatedWeightMs } = sessionTimers(workout, Date.parse(endedAt))
  const total = String(workoutMs), complete = snapshot.timeline?.complete === true
  const cardio = snapshot.cardioResults.reduce((ms, item) => ms + (item.result?.activeMs ?? 0), 0)
  return { ...server, status: 'FINISHED', endedAt, closedAt: endedAt, loadSemanticsByExercise: workout.loadSemanticsByExercise,
    timing: { officialWorkoutMs: complete ? total : '0', knownWorkoutMs: total, timingStatus: complete ? 'COMPLETE' : 'PARTIAL',
      observedWeightMs: String(accumulatedWeightMs), cardioActiveMs: String(cardio), nonPerformingMs: null },
    snapshot: { ...server.snapshot, state: snapshot } }
}

/** The result follows the plan as it stood at the finish. A swapped exercise keeps one place and an excluded one is gone. */
export function trialSummary(result: Session, definitions: StandardExercise[]) {
  const data = summaryData(result, definitions)
  const plan = result.snapshot.state.appliedPlan
  const plannedSets = plan.weightExercises.reduce((count, { setCount }) => count + setCount, 0)
  return { ...data, plannedSets, recordFacts: { ...data.recordFacts, plannedSets },
    weights: data.weights.flatMap(weight => {
      const target = plan.weightExercises.find(({ sessionExerciseId }) => sessionExerciseId === weight.id)
      return target ? [{ ...weight, planned: target.setCount, goal: weightGoal(target) }] : []
    }),
    cardio: data.cardio.filter(item => !item.excluded) }
}

/** Exercises that were added during the trial are not part of the sample routine. */
export function trialExercises(workout: LocalWorkout): StandardExercise[] {
  return workout.snapshot.sessionExercises.flatMap(({ id, standardExerciseId }) =>
    standardExerciseId ? [{ id: standardExerciseId, name: workout.exerciseNames[id], aliases: [] }] : [])
}
