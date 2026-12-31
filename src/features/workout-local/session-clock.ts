import { newId } from '../../id.ts'
import type { Session, WeightAttempt, WorkoutInterval } from '../workout-online/types.ts'
import { WorkoutActionError } from './action-error.ts'
import { exerciseRest, nextWeightOrdinal, weightDone, weightStarted } from './model.ts'
import type { LocalWorkout } from './types.ts'

type Phase = Pick<WorkoutInterval, 'phase' | 'sessionExerciseId'>
type ActivePhase = Phase & { until?: number; setOrdinal?: number }

export function allExercisesResolved({ snapshot }: LocalWorkout) {
  const { weightExercises, cardioActivities } = snapshot.appliedPlan
  return weightExercises.length + cardioActivities.length > 0
    && weightExercises.every(e => weightDone(snapshot, e.sessionExerciseId))
    && cardioActivities.every(a => snapshot.cardioResults.some(r => r.sessionActivityId === a.sessionActivityId))
}

function activePhase(workout: LocalWorkout, at: number): ActivePhase {
  if (allExercisesResolved(workout)) return { phase: 'COMPLETED_WAIT', sessionExerciseId: null }
  const id = workout.currentExerciseId
  if (workout.warmupCompleted === false) return { phase: 'PREPARE_OR_MOVE', sessionExerciseId: null }
  const setOrdinal = nextWeightOrdinal(workout, id)
  if (setOrdinal !== undefined && weightStarted(workout, id)) {
    const rest = exerciseRest(workout, id)
    const until = rest && Date.parse(rest.endsAt)
    if (until && at < until) return { phase: 'REST', sessionExerciseId: id, until }
    return { phase: 'WEIGHT', sessionExerciseId: id, setOrdinal }
  }
  const runningCardio = Object.keys(workout.timers).find(activity => workout.timers[activity].runningSince)
  if (runningCardio) return { phase: 'CARDIO', sessionExerciseId: runningCardio }
  return { phase: 'PREPARE_OR_MOVE', sessionExerciseId: id || null }
}

const iso = (ms: number) => new Date(ms).toISOString()
const samePhase = (a: Phase, b: Phase) => a.phase === b.phase && a.sessionExerciseId === b.sessionExerciseId
const elapsed = (row: Pick<WorkoutInterval, 'startedAt' | 'endedAt'>) => Date.parse(row.endedAt) - Date.parse(row.startedAt)
const sameAttempt = (attempt: WeightAttempt | undefined, phase: ActivePhase) => attempt && phase.phase === 'WEIGHT'
  && phase.sessionExerciseId === attempt.sessionExerciseId && phase.setOrdinal === attempt.setOrdinal

/** A server-only restore starts a new observation at this device, leaving unseen time uncovered. */
export function initializeSessionClock(workout: LocalWorkout, server: Session, now: number) {
  const previous = workout.snapshot.timeline
  const fresh = !previous && server.writerEpoch === '0' && server.localRevision === '0'
  const through = Date.parse(previous?.throughAt ?? server.startedAt)
  const editorAt = server.timingEditorStartedAt ? Date.parse(server.timingEditorStartedAt) : through
  // The new epoch starts at the server-confirmed ownership boundary, before its first editor action.
  const uneditedEpoch = server.localRevision === '0' && server.timingEditorStartedAt !== null
  const anchor = fresh ? through : Math.max(through, editorAt, uneditedEpoch ? editorAt : now)
  workout.snapshot.timeline = { schemaVersion: 1, throughAt: iso(anchor),
    complete: fresh || !!previous?.complete && anchor === through, phases: previous?.phases ?? [] }
  const weight = workout.snapshot.weightTiming ??= { schemaVersion: 1, complete: fresh, intervals: [] }
  if (!fresh && anchor > through) weight.complete = false
  workout.clock = { visible: false, boundary: !fresh }
}

function alignAttempt(workout: LocalWorkout, phase: ActivePhase) {
  const clock = workout.clock!
  if (sameAttempt(clock.attempt, phase)) return
  delete clock.attempt
  if (phase.phase === 'WEIGHT' && phase.sessionExerciseId && phase.setOrdinal !== undefined) {
    clock.attempt = { sessionExerciseId: phase.sessionExerciseId, setOrdinal: phase.setOrdinal, attemptId: newId() }
  }
}

/** The server accepts the same difference. A clock corrected by this much must not block the next action. */
const clockCorrectionMs = 120_000

/** A device clock that was set back slightly continues from the last measured moment. */
export function workoutNow(workout: LocalWorkout, clock: number) {
  const through = Date.parse(workout.clock && workout.snapshot.timeline?.throughAt || '')
  return through > clock && through - clock <= clockCorrectionMs ? through : clock
}

/** Advance the durable checkpoint before mutating exercise state. Only the open tail can grow. */
export function checkpointSessionClock(workout: LocalWorkout, now: number, observe = true) {
  const timeline = workout.snapshot.timeline, clock = workout.clock, weight = workout.snapshot.weightTiming
  if (!timeline || !clock || !weight) return
  let from = Date.parse(timeline.throughAt)
  if (!Number.isSafeInteger(now) || now < from) throw new WorkoutActionError('기기의 시간이 마지막 기록보다 이전이에요. 날짜·시간 설정을 확인해 주세요.')
  while (from < now) {
    const phase = activePhase(workout, from)
    const to = Math.min(now, phase.until ?? now)
    alignAttempt(workout, phase)
    const last = timeline.phases.at(-1)
    const startedAt = iso(from), endedAt = iso(to)
    if (!clock.boundary && last && samePhase(last, phase) && last.endedAt === startedAt) last.endedAt = endedAt
    else timeline.phases.push({ phase: phase.phase, sessionExerciseId: phase.sessionExerciseId, startedAt, endedAt })

    if (clock.attempt) {
      const prior = weight.intervals.at(-1)
      if (!observe || !clock.visible) weight.complete = false
      else if (!clock.boundary && prior?.attemptId === clock.attempt.attemptId && prior.endedAt === startedAt) prior.endedAt = endedAt
      else weight.intervals.push({ ...clock.attempt, startedAt, endedAt })
    }
    clock.boundary = false
    from = to
  }
  timeline.throughAt = iso(now)
  alignAttempt(workout, activePhase(workout, now))
}

export function transitionSessionClock(previous: LocalWorkout, next: LocalWorkout, at: number) {
  if (!next.clock || next.finish) return
  const phase = activePhase(next, at)
  if (!samePhase(activePhase(previous, at), phase)) {
    next.clock.boundary = true
    next.clock.transitionEdit = previous.editVersion
  }
  alignAttempt(next, phase)
}

export function sessionTimers(workout: LocalWorkout, now: number) {
  const timeline = workout.snapshot.timeline
  const through = Date.parse(timeline?.throughAt ?? workout.startedAt)
  const end = Math.max(through, workout.finish ? Date.parse(workout.finish.endedAt) : now)
  const phase = activePhase(workout, end)
  const rest = phase.phase === 'WEIGHT' ? exerciseRest(workout) : undefined
  const weightFrom = Math.max(through, rest ? Date.parse(rest.endsAt) : through)
  const openWeight = phase.phase === 'WEIGHT' && workout.clock?.visible ? Math.max(0, end - weightFrom) : 0
  const attempt = workout.clock?.attempt
  let allWeight = 0, currentWeight = 0
  for (const row of workout.snapshot.weightTiming?.intervals ?? []) {
    const ms = elapsed(row)
    allWeight += ms
    if (sameAttempt(attempt, phase) && row.attemptId === attempt?.attemptId) currentWeight += ms
  }
  const phases = timeline?.phases ?? []
  const last = phases.at(-1)
  const phaseFrom = last && !workout.clock?.boundary && samePhase(last, phase) && Date.parse(last.endedAt) === through
    ? Date.parse(last.startedAt) : through
  return {
    phase: phase.phase,
    phaseMs: end - phaseFrom,
    workoutMs: phases.reduce((ms, row) => ms + (row.phase === 'COMPLETED_WAIT' ? 0 : elapsed(row)), 0)
      + (phase.phase === 'COMPLETED_WAIT' ? 0 : end - through),
    accumulatedWeightMs: allWeight + openWeight,
    currentWeightMs: currentWeight + openWeight,
  }
}
