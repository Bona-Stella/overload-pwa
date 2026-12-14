import * as v from '../workout-online/validation.ts'
import type { InitialPlan } from '../workout-online/types.ts'
import { slotKey, type LocalWorkout } from './types.ts'
import { isRestMiddleSeconds, isRestVolume, REST_TEST_MIDDLE_SECONDS } from '../workout-flow/rest-alerts.ts'
const dictionary = (value: unknown, guard: (x: unknown) => boolean) => v.object(value) && Object.values(value).every(guard)
const ms = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0
function frozen(value: unknown, kind: 'snapshot' | 'resolution', owner: Record<string, unknown>, deload: boolean) {
  if (value === undefined || value === null) return true
  if (deload && kind === 'resolution') return false
  if (!v.object(value) || !v.object(value.request) || typeof value.requestJson !== 'string' || value.requestJson !== JSON.stringify(value.request)
    || value.rejected !== undefined && typeof value.rejected !== 'boolean') return false
  const r = value.request
  if (r.dataGeneration !== owner.dataGeneration || r.editorDeviceId !== owner.editorDeviceId || r.writerEpoch !== owner.writerEpoch) return false
  return kind === 'snapshot' ? v.counter(r.localRevision) && v.snapshot(r.snapshot) && (!deload || v.deloadSnapshot(r.snapshot)) && v.array(value.localOnlyIds, v.uuid)
    : v.counter(r.expectedSessionVersion) && v.counter(r.expectedLocalRevision) && v.uuid(r.sessionExerciseId) && v.array(r.pendingRequestIds, v.uuid) && v.instant(r.occurredAt)
      && (r.decision === 'KEEP_CURRENT' ? r.newApprovalRequest === null : r.decision === 'REAPPROVE' && v.object(r.newApprovalRequest) && v.uuid(r.newApprovalRequest.id)
        && v.counter(r.newApprovalRequest.sequence) && v.counter(r.newApprovalRequest.expectedRoutineVersion) && v.weightKg(r.newApprovalRequest.previousApprovedWeightKg) && v.weightKg(r.newApprovalRequest.nextApprovedWeightKg))
}
function finish(value: unknown, owner: Record<string, unknown>, plan: InitialPlan) {
  if (value === undefined) return true
  const deload = plan.routineId === null
  if (!v.object(value) || !v.instant(value.endedAt) || !v.snapshot(value.snapshot) || deload && !v.deloadSnapshot(value.snapshot)) return false
  const r = value.request, a = value.ack
  if (r === undefined) return value.requestJson === undefined && a === undefined
  if (!v.object(r) || r.dataGeneration !== owner.dataGeneration || r.editorDeviceId !== owner.editorDeviceId || r.writerEpoch !== owner.writerEpoch
    || r.endedAt !== value.endedAt || !v.counter(r.localRevision) || !v.snapshot(r.snapshot) || deload && !v.deloadSnapshot(r.snapshot)
    || value.requestJson !== JSON.stringify(r)) return false
  return a === undefined || finishReceipt(a, owner, r.localRevision, value.endedAt)
    && v.approvalResults(a.approvalResults) && (!deload || !a.approvalResults.length)
    && v.assessment(a.completionAssessment) && v.assessmentMatchesPlan(plan, a.completionAssessment) && v.nullable(a.achievement, v.achievement)
}

function finishReceipt(ack: unknown, owner: Record<string, unknown>, revision: string, endedAt: string):
  ack is Record<string, unknown> & { currentVersion: string } {
  return v.object(ack) && ack.userId === owner.userId && ack.dataGeneration === owner.dataGeneration && ack.sessionId === owner.sessionId
    && ack.writerEpoch === owner.writerEpoch && ack.acceptedLocalRevision === revision && ack.status === 'FINISHED'
    && v.instant(ack.endedAt) && Date.parse(ack.endedAt) === Date.parse(endedAt)
    && v.instant(ack.closedAt) && v.instant(ack.snapshotSavedAt) && v.instant(ack.lastWorkoutSyncedAt)
    && v.counter(ack.version) && v.counter(ack.currentVersion) && BigInt(ack.currentVersion) >= BigInt(ack.version)
    && typeof ack.duplicate === 'boolean' && v.nullable(ack.deletedAt, v.instant)
}

function sealedInputsCoverDrafts(workout: Record<string, unknown>, snapshot: Record<string, unknown>) {
  const { performedSets, cardioResults } = snapshot
  if (!v.object(workout.drafts) || !v.object(workout.timers) || !Array.isArray(performedSets) || !Array.isArray(cardioResults)) return false
  for (const [key, draft] of Object.entries(workout.drafts)) {
    if (!v.object(draft) || Object.keys(draft).some(field => field !== 'weight' && field !== 'reps')) return false
    const { weight, reps } = draft
    if (weight !== undefined && !v.text(weight) || reps !== undefined && !v.text(reps)) return false
    if ((weight === undefined || weight === '') && (reps === undefined || reps === '')) continue
    const set = performedSets.find((item: unknown) => v.object(item) && v.uuid(item.sessionExerciseId)
      && v.count(item.ordinal) && slotKey(item.sessionExerciseId, item.ordinal) === key)
    if (!v.object(set)) return false
    const actualWeight = set.loadType === 'BODYWEIGHT'
      ? (v.object(set.bodyweightLoad) ? set.bodyweightLoad.additionalWeightKg : null) : set.weightKg
    if (weight) {
      if (!v.weightKg(actualWeight)) return false
      try { if (v.weightDraft(weight) !== actualWeight) return false } catch { return false }
    }
    if (reps) {
      try { if (v.countDraft(reps, v.MAX_REPS) !== set.reps) return false } catch { return false }
    }
  }
  return Object.entries(workout.timers).every(([id, timer]) => v.object(timer) && timer.runningSince === null
    && cardioResults.some((item: unknown) => v.object(item) && item.sessionActivityId === id
      && item.status === 'COMPLETED' && v.instant(timer.startedAt) && v.instant(item.startedAt)
      && Date.parse(timer.startedAt) === Date.parse(item.startedAt) && ms(timer.accumulatedMs)
      && v.object(item.result) && item.result.timerMs === timer.accumulatedMs))
}

/** Update checks only the sealed FINISH, server receipt and local input that could still need protection. */
export function confirmedWorkoutForUpdate(value: unknown) {
  if (!v.object(value) || value.schemaVersion !== 2 || !v.uuid(value.userId) || !v.uuid(value.sessionId)
    || !v.uuid(value.editorDeviceId) || !v.counter(value.dataGeneration) || !v.counter(value.writerEpoch)
    || value.syncState !== 'CLEAN' || value.pendingSnapshot != null || value.pendingResolution != null
    || !v.counter(value.localRevision) || value.serverRevision !== value.localRevision || !v.counter(value.serverVersion)) return false
  const { finish } = value
  if (!v.object(finish) || !v.instant(finish.endedAt) || !v.object(finish.request)) return false
  const { request, ack } = finish
  return request.editorDeviceId === value.editorDeviceId && request.writerEpoch === value.writerEpoch
    && request.dataGeneration === value.dataGeneration && request.localRevision === value.localRevision
    && request.endedAt === finish.endedAt && v.object(request.snapshot) && finish.requestJson === JSON.stringify(request)
    && finishReceipt(ack, value, value.localRevision, finish.endedAt) && ack.currentVersion === value.serverVersion
    && sealedInputsCoverDrafts(value, request.snapshot)
}
export function localWorkout(value: unknown): value is LocalWorkout {
  if (!v.object(value) || !v.initialPlan(value.initialPlan) || !v.snapshot(value.snapshot)) return false
  const deload = value.initialPlan.routineId === null
  if (deload && !v.deloadSnapshot(value.snapshot)) return false
  return value.schemaVersion === 2 && v.uuid(value.userId) && v.counter(value.dataGeneration) && v.uuid(value.sessionId)
    && v.uuid(value.editorDeviceId) && v.counter(value.writerEpoch) && v.instant(value.startedAt)
    && (value.clock === undefined || v.object(value.clock) && typeof value.clock.visible === 'boolean' && typeof value.clock.boundary === 'boolean'
      && (value.clock.transitionEdit === undefined || v.counter(value.clock.transitionEdit))
      && (value.clock.attempt === undefined || v.object(value.clock.attempt)
        && v.uuid(value.clock.attempt.sessionExerciseId) && v.uuid(value.clock.attempt.attemptId) && v.count(value.clock.attempt.setOrdinal)))
    && v.counter(value.editVersion) && v.counter(value.localRevision) && v.counter(value.serverRevision) && v.counter(value.serverVersion)
    && frozen(value.pendingSnapshot, 'snapshot', value, deload) && frozen(value.pendingResolution, 'resolution', value, deload)
    && finish(value.finish, value, value.initialPlan)
    && (value.confirmedDeletedSetIds === undefined || v.array(value.confirmedDeletedSetIds, v.uuid)) && (value.confirmedDeletedCardioIds === undefined || v.array(value.confirmedDeletedCardioIds, v.uuid))
    && ['CLEAN', 'UNSENT', 'UNKNOWN'].includes(String(value.syncState)) && dictionary(value.presence, x => ['LOCAL_ONLY', 'SERVER_CONFIRMED', 'UNKNOWN'].includes(String(x)))
    && dictionary(value.drafts, x => v.object(x) && [x.weight, x.reps].every(field => field === undefined || v.text(field)))
    && dictionary(value.weights, x => v.object(x) && v.text(x.value) && (x.initial === undefined || x.initial === true) && v.object(x.context)
      && (!deload || x.context.kind === 'TODAY_ONLY')
      && (x.context.kind === 'APPROVAL_REQUEST' ? v.uuid(x.context.requestId) : ['INITIAL_APPROVED', 'TODAY_ONLY'].includes(String(x.context.kind)) && x.context.requestId === null))
    && dictionary(value.timers, x => v.object(x) && v.nullable(x.startedAt, v.instant) && v.nullable(x.runningSince, v.instant) && ms(x.accumulatedMs)
      && v.array(x.segments, s => v.object(s) && v.instant(s.startedAt) && v.instant(s.stoppedAt)) && v.text(x.distance) && (x.speed === undefined || v.text(x.speed))
      && (x.incline === undefined || typeof x.incline === 'string')
      && (x.distanceSource === undefined || x.distanceSource === 'estimated' || x.distanceSource === 'derived' || x.distanceSource === 'manual')
      && (x.speedSource === undefined || x.speedSource === 'manual') && v.text(x.bpm) && (x.bpmConfirmed === undefined || x.bpmConfirmed === true)
      && v.nullable(x.correctedSeconds, v.text) && typeof x.reviewing === 'boolean')
    && v.object(value.cancelled) && v.array(value.cancelled.sets, x => {
      const state = { ...value.snapshot as object, performedSets: [x] }
      return v.snapshot(state) && (!deload || v.deloadSnapshot(state))
    })
    && v.array(value.cancelled.cardio, x => v.snapshot({ ...value.snapshot as object, cardioResults: [x] }))
    && v.text(value.currentExerciseId) && dictionary(value.exerciseNames, v.text)
    && (value.loadSemanticsByExercise === undefined || v.loadSemanticsByExercise(value.loadSemanticsByExercise)) && v.approvalResults(value.approvalResults)
    && (!deload || !value.approvalResults.length && (value.lastAck == null || v.object(value.lastAck)
      && v.approvalResults(value.lastAck.approvalResults) && !value.lastAck.approvalResults.length))
    && (value.warmupCompleted === undefined || typeof value.warmupCompleted === 'boolean')
    && (value.warmupCompletedAt === undefined || v.instant(value.warmupCompletedAt))
    && (value.startedWeights === undefined || dictionary(value.startedWeights, v.instant))
    && (value.preparationFrom === undefined || dictionary(value.preparationFrom, v.uuid))
    && (value.excludedSetOrdinals === undefined || dictionary(value.excludedSetOrdinals, x => v.array(x, v.count) && new Set(x as number[]).size === (x as number[]).length))
    && v.array(value.recordedContexts, x => v.object(x) && v.uuid(x.setId) && v.text(x.approvalStateAtRecording) && v.nullable(x.approvedWeightKgAtRecording, v.weightKg)
      && (!deload || x.approvalStateAtRecording === 'TODAY_ONLY' && x.approvedWeightKgAtRecording === null))
    && (value.restAudioSetId === undefined || v.uuid(value.restAudioSetId))
    && v.object(value.rests) && Object.entries(value.rests).every(([id, rest]) => exerciseRest(id, rest))
    && !Object.hasOwn(value, 'rest')
}
const exerciseRest = (id: string, x: unknown) => v.object(x) && x.sessionExerciseId === id && v.uuid(id) && v.instant(x.startedAt) && v.instant(x.endsAt) && v.count(x.seconds) && v.count(x.ordinal)
  && (x.audio === undefined || v.object(x.audio) && typeof x.audio.sound === 'boolean' && typeof x.audio.middle === 'boolean' && isRestVolume(x.audio.volume))
  && (x.middleAt === undefined || x.middleAt === REST_TEST_MIDDLE_SECONDS || isRestMiddleSeconds(x.middleAt))
