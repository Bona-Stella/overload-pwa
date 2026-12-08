import type { CardioResult, PerformedSet, StandardExercise } from '../workout-online/types.ts'
import type { CardioFocusData, SetResult, WeightFocusData } from '../workout-flow/types.ts'
import type { EditorState } from './controller.ts'
import type { CardioTimer, LocalWorkout, SetDraft } from './types.ts'
import { slotKey } from './types.ts'
import { elapsed, emptyTimer } from './model.ts'
import { suggestedReps } from '../workout/reps.ts'
import type { CardioLookup, RecentPerformance, Suggestions, WeightLookup } from '../workout-online/recent-performance.ts'
import { suggestedWeight } from '../workout-online/recent-performance.ts'

export function workoutExerciseName(id: string, snapshot: LocalWorkout['snapshot'], initialPlan: LocalWorkout['initialPlan'],
  definitions: StandardExercise[], names?: LocalWorkout['exerciseNames']) {
  const standardId = snapshot.sessionExercises.find(e => e.id === id)?.standardExerciseId
  return names?.[id] ?? initialPlan.weightExercises.find(e => e.sessionExerciseId === id)?.exerciseName
    ?? definitions.find(e => e.id === standardId)?.name ?? '추가된 운동'
}

export function resultView(set: PerformedSet): SetResult {
  return { kg: set.weightKg, reps: set.reps, additionalKg: set.bodyweightLoad?.additionalWeightKg ?? null,
    manufacturerId: set.manufacturerId, loadType: set.loadType, at: Date.parse(set.completedAt),
    mode: set.weightContext.kind === 'INITIAL_APPROVED' ? 'approved' : set.weightContext.kind === 'APPROVAL_REQUEST' ? 'progression' : 'today' }
}
export function weightLookup(workout: LocalWorkout, id: string): WeightLookup | null {
  if (workout.initialPlan.routineId === null) return null
  const plan = workout.snapshot.appliedPlan.weightExercises.find(p => p.sessionExerciseId === id)
  const standardExerciseId = workout.snapshot.sessionExercises.find(e => e.id === id)?.standardExerciseId
  if (!plan || !standardExerciseId) return null
  const { manufacturerId, loadType } = plan
  const sourcePlacementId = workout.initialPlan.weightExercises.find(p => p.sessionExerciseId === id)?.sourcePlacementId ?? null
  const key = JSON.stringify([id, standardExerciseId, manufacturerId, loadType, sourcePlacementId])
  return { key, standardExerciseId, manufacturerId, loadType, sourcePlacementId }
}
export function cardioLookup({ sessionActivityId: key, plan }: LocalWorkout['snapshot']['appliedPlan']['cardioActivities'][number]): CardioLookup | null {
  const { standardExerciseId, activityId, kind } = plan
  return standardExerciseId && activityId ? { key, standardExerciseId, activityId, kind } : null
}
function recentPerformance(workout: LocalWorkout, id: string, suggestions?: Suggestions<RecentPerformance>) {
  const lookup = weightLookup(workout, id)
  return lookup ? suggestions?.get(lookup.key) : undefined
}
function weightInputs(workout: LocalWorkout, plan: LocalWorkout['snapshot']['appliedPlan']['weightExercises'][number], suggestions?: Suggestions<RecentPerformance>) {
  const id = plan.sessionExerciseId
  const working = workout.weights[id]
  const suggestion = recentPerformance(workout, id, suggestions)
  const previous = new Map(suggestion?.value?.previousRepetitions?.sets.map(set => [set.ordinal, { reps: String(set.reps) }]))
  const workingKg = working?.initial && workout.initialPlan.routineId !== null
    ? suggestedWeight(suggestion, workout.loadSemanticsByExercise?.[id]) : working?.value ?? ''
  const draftFor = (ordinal: number, pending?: Partial<SetDraft>): SetDraft => ({
    weight: workingKg,
    reps: previous.get(ordinal)?.reps ?? suggestedReps(plan.minReps, plan.maxReps),
    ...workout.drafts[slotKey(id, ordinal)],
    ...pending,
  })
  return { workingKg, previous, suggestion, draftFor }
}
export function inputDraft(workout: LocalWorkout, id: string, ordinal: number, suggestions?: Suggestions<RecentPerformance>, pending?: Partial<SetDraft>): SetDraft {
  const plan = workout.snapshot.appliedPlan.weightExercises.find(p => p.sessionExerciseId === id)!
  return weightInputs(workout, plan, suggestions).draftFor(ordinal, pending)
}
/** Keep the server's full count, but bound pending controls as in the existing real editor. */
export function plannedOrdinals(workout: LocalWorkout, id: string) {
  const count = workout.snapshot.appliedPlan.weightExercises.find(p => p.sessionExerciseId === id)!.setCount
  const completed = workout.snapshot.performedSets.filter(s => s.sessionExerciseId === id).map(s => s.ordinal)
  const ordinals = new Set(completed), excluded = new Set(workout.excludedSetOrdinals?.[id] ?? [])
  const visible = Math.min(count, completed.length + 20)
  for (let ordinal = 1; ordinals.size < visible; ordinal++) if (!excluded.has(ordinal)) ordinals.add(ordinal)
  return [...ordinals].sort((a, b) => a - b)
}
export function flowWeights(state: EditorState, suggestions?: Suggestions<RecentPerformance>, definitions: StandardExercise[] = []): WeightFocusData[] {
  const w = state.workout!
  return w.snapshot.appliedPlan.weightExercises.map(plan => {
    const id = plan.sessionExerciseId, initial = w.initialPlan.weightExercises.find(p => p.sessionExerciseId === id)
    const working = w.weights[id]
    const { workingKg, previous, suggestion, draftFor } = weightInputs(w, plan, suggestions)
    const requests = w.snapshot.approvalRequests.filter(r => r.sessionExerciseId === id)
    const applied = requests.filter(r => w.approvalResults.some(a => a.id === r.id && a.status === 'APPLIED')).at(-1)
    const performed = w.snapshot.performedSets.filter(s => s.sessionExerciseId === id)
    return { id, standardId: w.snapshot.sessionExercises.find(e => e.id === id)?.standardExerciseId ?? '',
      plannedCount: plan.setCount,
      name: workoutExerciseName(id, w.snapshot, w.initialPlan, definitions, w.exerciseNames), min: plan.minReps, max: plan.maxReps,
      manufacturerId: plan.manufacturerId, loadType: plan.loadType, loadSemantics: w.loadSemanticsByExercise?.[id], working: workingKg, workingInitial: working?.initial || !workingKg,
      workingUnavailable: working?.initial && !workingKg ? suggestion?.status === 'pending' ? 'pending' : 'unavailable' : undefined,
      approved: applied?.nextApprovedWeightKg ?? initial?.approvedWeightKg ?? null,
      mode: working?.context.kind === 'INITIAL_APPROVED' ? 'approved' : working?.context.kind === 'APPROVAL_REQUEST' ? 'progression' : 'today',
      sets: plannedOrdinals(w, id).map(ordinal => {
        const key = slotKey(id, ordinal)
        const { weight: kg, reps } = draftFor(ordinal, state.drafts[key])
        const repsInitial = state.drafts[key]?.reps === undefined && w.drafts[key]?.reps === undefined
        const result = performed.find(s => s.ordinal === ordinal)
        return { id: ordinal, draft: { kg, reps }, repsInitial, previous: previous.get(ordinal),
          repsPending: suggestion?.status === 'pending' && !suggestion.value && repsInitial, ...(result ? { result: resultView(result) } : {}) }
      }) }
  })
}
export function flowCardio(state: EditorState, now: number): (CardioFocusData & { activeMs: number })[] {
  const w = state.workout!
  return w.snapshot.appliedPlan.cardioActivities.map(activity => {
    const id = activity.sessionActivityId, timer = { ...(w.timers[id] ?? emptyTimer()), ...state.cardioDrafts[id] }
    const result = w.snapshot.cardioResults.find(r => r.sessionActivityId === id)
    return { id, plan: activity.plan, phase: cardioPhase(result, timer),
      draft: { distance: timer.distance, speed: timer.speed ?? '', bpm: timer.bpm, bpmConfirmed: timer.bpmConfirmed, correctedSeconds: timer.correctedSeconds,
        distanceSource: timer.distanceSource, speedSource: timer.speedSource, incline: timer.incline },
      // A committed START may be newer than this render's 250ms display tick.
      // Clamp display only; timer mutations still reject an actual clock reversal.
      initialPlan: w.initialPlan.cardioActivities.find(activity => activity.sessionActivityId === id)?.plan,
      result: result?.result ?? undefined, activeMs: result?.result?.activeMs ?? elapsed(timer, Math.max(now, timer.runningSince ? Date.parse(timer.runningSince) : now)) }
  })
}
export function cardioPhase(result: CardioResult | undefined, timer: CardioTimer | undefined): CardioFocusData['phase'] {
  return result ? result.status === 'SKIPPED' ? 'skipped' : 'completed'
    : timer?.reviewing ? 'review' : timer?.runningSince ? 'running' : timer?.startedAt ? 'paused' : 'ready'
}
export const isWeightDone = (weight: WeightFocusData) => weight.sets.filter(s => !!s.result).length >= (weight.plannedCount ?? weight.sets.length)
