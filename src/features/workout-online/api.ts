import { withoutAverageBpm, withoutDisabledHeartRates, withoutTargetHeartRate } from "./average-bpm.ts"
import { recordHttpError, clearDiagnostics } from '../../diagnostics/client.ts'
import type { DiagnosticReference, HttpEvidence } from '../../diagnostics/client.ts'
import type { ManufacturerPreferences } from './manufacturer-preferences.ts'
import { workoutResetPath } from '../auth/api.ts'
import { retiredWorkoutScope } from './workout-generation.ts'
import { routineExportPath, routineFileAttachment, routineImportPath, routineImportResult } from './routine-file.ts'
import type { RoutineFileExport, RoutineFileImport } from './routine-file.ts'
import { combinationMemoRoot, normalizeMemoText, validMemoText } from './combination-memo-contract.ts'
import type { MemoCombination, MemoEdit, MemoResult, MemoView } from './combination-memo-contract.ts'
import {savedReview} from './saved-weight-review.ts'
import type {SavedReview,ReviewApproval} from './saved-weight-review.ts'
import type { AuthController } from '../auth/controller.ts'
import type { RoutineDeleteTarget } from './types.ts'
import type { ProgressAssessment, CardioActivity, CatalogExercise, WeeklyMusclePlanData, StandardExerciseDetail, WorkoutSettingsResponse, WorkoutSettingsPatch, StandardExercise, Manufacturer, Scope, Start, RoutineList, Routine, CreateRoutine, UpdateRoutine, Session, SnapshotRequest, SnapshotAck, FinishRequest, FinishAck,
  ActiveResolution, ClosedResolution, ResolutionAck, ClosedResolutionAck, RecordEdit, RecordAck, SessionBenchmarks, ChangeEvents, ClosedPage, ClosedQuery, ClosedRoutineCandidates, DeloadStart, WorkoutCancel } from './types.ts'
import * as v from './validation.ts'
import { matchesWorkoutSettings, workoutSettings } from './workout-settings.ts'
import type { CardioLookup, RecentCardio, RecentPerformance, WeightLookup } from './recent-performance.ts'
import { recentCardioResponse, recentPerformanceResponse } from './recent-performance.ts'

export class WorkoutApiError extends Error {
  readonly code: string
  readonly status: number
  readonly requestId?: string
  readonly proxyRequestId?: string
  readonly occurredAt = new Date().toISOString()
  readonly component?: HttpEvidence['component']
  readonly diagnostic?: DiagnosticReference
  constructor(code: string, status = 0, evidence?: HttpEvidence) {
    super('운동 요청을 완료하지 못했습니다.'); this.code = code; this.status = status
    this.requestId = evidence?.requestId; this.proxyRequestId = evidence?.proxyRequestId
    this.component = evidence?.component
    if (code === 'RESPONSE_INVALID' && evidence) this.diagnostic = recordHttpError('dto', evidence)
  }
}
export type WorkoutTransport = Pick<AuthController, 'workoutRequest'>
export type ExerciseDemo = { videoUrl: string; demoExerciseName: string; fallback: boolean }
export type ExerciseDemoLoader = (id: string, signal: AbortSignal) => Promise<ExerciseDemo | null>
const root = '/api/v1/workout-sessions'
const idPath = (root: string, id: string) => { if (!v.uuid(id)) throw new WorkoutApiError('INVALID_REQUEST', 400); return root + '/' + id }
const envelope = (value: unknown, scope: Scope, evidence?: HttpEvidence): value is Record<string, unknown> & Scope => {
  if (!v.object(value) || !v.uuid(value.userId) || !v.counter(value.dataGeneration)) throw new WorkoutApiError('RESPONSE_INVALID', evidence?.status, evidence)
  if (value.userId !== scope.userId) throw new WorkoutApiError('OWNER_MISMATCH')
  if (value.dataGeneration !== scope.dataGeneration) throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409)
  return true
}
function manufacturerPreferences(value: unknown) {
  if (!v.object(value) || !v.counter(value.version) || typeof value.useAll !== 'boolean') return false
  const { selectedIds, lockedIds, routineCounts } = value
  if (!v.array(selectedIds, v.uuid) || !v.array(lockedIds, v.uuid) || !v.object(routineCounts)) return false
  const selected = new Set(selectedIds)
  const locked = new Set(lockedIds)
  const counts = Object.entries(routineCounts)
  return selected.size === selectedIds.length && locked.size === lockedIds.length
    && counts.length === locked.size
    && counts.every(([id, count]) => locked.has(id) && typeof count === 'number' && Number.isSafeInteger(count) && count > 0)
    && (value.useAll ? !selected.size : lockedIds.every(id => selected.has(id)))
}
const ack = (x: unknown) => v.object(x) && v.uuid(x.sessionId) && v.counter(x.writerEpoch) && v.counter(x.acceptedLocalRevision) && v.counter(x.version)
  && v.instant(x.snapshotSavedAt) && v.instant(x.lastWorkoutSyncedAt) && typeof x.duplicate === 'boolean' && v.approvalResults(x.approvalResults)
const recordAck = (x: unknown) => v.object(x) && v.uuid(x.sessionId) && v.status(x.status) && v.counter(x.version) && typeof x.changed === 'boolean'
  && v.array(x.changeEventIds, v.uuid) && v.nullable(x.deletedAt, v.instant) && v.nullable(x.achievement, v.achievement)

function combinationMemoPath(combination: MemoCombination) {
  const path = idPath(combinationMemoRoot.slice(0, -1), combination.exerciseId)
  const query = new URLSearchParams()
  if (combination.manufacturerId !== null) query.set('manufacturerId', combination.manufacturerId)
  if (combination.loadType !== null) query.set('loadType', combination.loadType)
  const encoded = query.toString()
  return encoded ? path + '?' + encoded : path
}
const memoView = (value: unknown): value is MemoView =>
  v.object(value) && v.uuid(value.userId) && v.counter(value.dataGeneration) && v.counter(value.version)
  && (value.text === null || typeof value.text === 'string' && validMemoText(value.text) && normalizeMemoText(value.text) !== null)
  && (value.version === '0' ? value.text === null && value.updatedAt === null : v.instant(value.updatedAt))

const exerciseKind = (value: Record<string, unknown>) =>
  ['WEIGHT', 'CARDIO', 'STATIC_HOLD', 'STRETCH', 'OTHER'].includes(String(value.exerciseType))
    && ['SETS_REPS', 'CARDIO', 'HOLD_DURATION', 'UNSPECIFIED'].includes(String(value.recordMethod))
function exerciseMetadata(value: unknown) {
  if (!v.object(value) || !v.uuid(value.id) || !v.name(value.name) || !v.array(value.aliases, v.name)
    || !v.classification(value) || !v.array(value.muscles, v.catalogMuscle)
    || value.loadSemantics != null && !v.loadSemantics(value.loadSemantics)) return false
  const first = value.muscles.find(m => v.object(m) && m.role === 'PRIMARY')
  return value.firstPrimaryMuscleId === (v.object(first) ? first.id : null)
}

/** Explicit endpoint calls only. No request replay, queue, merge, or evaluation logic. */
export class WorkoutApi {
  private readonly transport: WorkoutTransport
  constructor(transport: WorkoutTransport) { this.transport = transport }
  private async call<T>(scope: Scope, path: string, method: string, body: unknown, signal: AbortSignal, guard: (value: unknown) => boolean, id?: string, statuses = [200]): Promise<T> {
    if (v.object(body) && body.dataGeneration !== scope.dataGeneration) throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409)
    return this.scopedRequest(scope, path, method, body, signal, guard, id, statuses)
  }
  private async sealedCall<T>(scope: Scope, path: string, method: string, body: unknown, signal: AbortSignal, guard: (value: unknown) => boolean, id: string, statuses = [200]): Promise<T> {
    // A request from an earlier format stays in its original app and storage.
    if (withoutDisabledHeartRates(body) !== body) throw new WorkoutApiError('REQUEST_SUPERSEDED')
    return this.call<T>(scope, path, method, body, signal, guard, id, statuses)
  }
  private async scopedRequest<T>(scope: Scope, path: string, method: string, body: unknown, signal: AbortSignal, guard: (value: unknown) => boolean, id?: string, statuses = [200]): Promise<T> {
    if (!v.uuid(scope.userId) || !v.counter(scope.dataGeneration)) throw new WorkoutApiError('INVALID_SCOPE')
    if (retiredWorkoutScope(scope)) throw new WorkoutApiError('REQUEST_SUPERSEDED')
    const result = await this.transport.workoutRequest(scope.userId, path, method, withoutTargetHeartRate(body), signal)
    if (retiredWorkoutScope(scope)) throw new WorkoutApiError('REQUEST_SUPERSEDED')
    if (!statuses.includes(result.status)) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
    if (!envelope(result.data, scope, result.evidence) || !guard(result.data)) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
    if (id && result.data.id !== id && result.data.sessionId !== id) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
    return withoutDisabledHeartRates(result.data) as T
  }
  combinationMemo(scope: Scope, combination: MemoCombination, signal: AbortSignal) {
    return this.call<MemoView>(scope, combinationMemoPath(combination), 'GET', undefined, signal, memoView)
  }
  saveCombinationMemo(scope: Scope, combination: MemoCombination, edit: MemoEdit, signal: AbortSignal) {
    return this.call<MemoResult>(scope, combinationMemoPath(combination), 'PUT', edit, signal, data =>
      memoView(data) && data.version !== '0' && 'outcome' in data
      && (data.outcome === 'APPLIED' || data.outcome === 'CONFIRMED' || data.outcome === 'SUPERSEDED'))
  }
  recentPerformance(scope: Scope, items: WeightLookup[], signal: AbortSignal) {
    return this.scopedRequest<Scope & { items: RecentPerformance[] }>(scope, root + '/recent-performance/lookup', 'POST', { items }, signal,
      data => recentPerformanceResponse(data, items))
  }
  recentCardio(scope: Scope, items: CardioLookup[], signal: AbortSignal) {
    return this.scopedRequest<Scope & { items: RecentCardio[] }>(scope, root + '/recent-cardio/lookup', 'POST', { items }, signal,
      data => recentCardioResponse(data, items))
  }
  weightReview(scope:Scope,id:string,signal:AbortSignal){return this.call<SavedReview>(scope,'/api/v1/workout-sessions/'+id+'/weight-review','GET',undefined,signal,savedReview,id)}
  approveReview(scope:Scope,id:string,body:ReviewApproval,signal:AbortSignal){return this.call<SavedReview>(scope,'/api/v1/workout-sessions/'+id+'/weight-review-approvals','POST',body,signal,savedReview,id)}
  async readBootstrapScope(userId: string, signal: AbortSignal) {
    const result = await this.transport.workoutRequest(userId, '/api/v1/routines', 'GET', undefined, signal)
    if (!v.routineList(result.data)) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
    const { dataGeneration, resetGeneration } = result.data
    const scope: Scope = { userId, dataGeneration, ...(resetGeneration === undefined ? {} : { resetGeneration }) }
    envelope(result.data, scope, result.evidence)
    return { scope, routines: result.data.routines }
  }
  async bootstrap(userId: string, signal: AbortSignal): Promise<{ active: Session | null; data: { scope: Scope; exercises: StandardExercise[]; manufacturers: Manufacturer[]; settings: WorkoutSettingsResponse; manufacturerPreferences: ManufacturerPreferences; routines: RoutineList['routines'] } }> {
    const scoped = this.readBootstrapScope(userId, signal).then(async ({ scope, routines }) => {
      if (retiredWorkoutScope(scope)) throw new WorkoutApiError('WORKOUT_GENERATION_UNVERIFIED')
      const [settings, manufacturerPreferences, { session: active }] = await Promise.all([
        this.getWorkoutSettings(scope, signal),
        this.manufacturerPreferences(scope, signal),
        this.active(scope, signal),
      ])
      return { active, data: { scope, routines, settings, manufacturerPreferences } }
    })
    const [{ active, data }, exercises, manufacturers] = await Promise.all([
      scoped,
      this.catalog(userId, signal),
      this.manufacturers(userId, signal),
    ])
    return { active, data: { ...data, exercises, manufacturers } }
  }
  async catalog(userId: string, signal: AbortSignal): Promise<StandardExercise[]> {
    const { status, data, evidence } = await this.transport.workoutRequest(userId, '/api/v1/standard-exercises/search-data', 'GET', undefined, signal)
    if (status !== 200 || !v.object(data) || data.schemaVersion !== 1 || !v.array(data.exercises, exerciseMetadata)) {
      throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    }
    return data.exercises as StandardExercise[]
  }
  async publicCatalog(userId: string, signal: AbortSignal): Promise<CatalogExercise[]> {
    const { status, data, evidence } = await this.transport.workoutRequest(userId, '/api/v1/standard-exercises/catalog', 'GET', undefined, signal)
    if (status !== 200 || !v.object(data) || !v.array(data.exercises, e => exerciseMetadata(e) && v.object(e)
      && exerciseKind(e) && (e.cardioKind == null || (e.recordMethod === 'CARDIO' && v.cardioKind(e.cardioKind)))
      && v.nullable(e.instructionsKo, v.name) && v.nullable(e.equipmentDescription, v.name))) throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    return data.exercises as CatalogExercise[]
  }
  async exerciseDetail(userId: string, exerciseId: string, signal: AbortSignal): Promise<StandardExerciseDetail> {
    const { status, data, evidence } = await this.transport.workoutRequest(userId, idPath('/api/v1/standard-exercises', exerciseId), 'GET', undefined, signal)
    if (status !== 200 || !v.object(data) || data.id !== exerciseId || !v.name(data.name) || !v.array(data.aliases, v.name)
      || !exerciseKind(data) || !v.nullable(data.equipmentDescription, v.name)
      || !v.nullable(data.jointType, x => x === 'COMPOUND' || x === 'ISOLATION' || x === 'OTHER')
      || !v.array(data.primaryMuscles, m => v.muscleDefinition(m) && v.object(m) && v.count(m.primaryOrder))
      || !v.array(data.secondaryMuscles, v.muscleDefinition) || !v.classification(data)
      || data.loadSemantics != null && !v.loadSemantics(data.loadSemantics)
      || !v.array(data.instructionSteps, v.name) || typeof data.selectableForRoutine !== 'boolean') throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    const detail = data as StandardExerciseDetail
    if (!v.unique([...detail.primaryMuscles, ...detail.secondaryMuscles])
      || new Set(detail.primaryMuscles.map(m => m.primaryOrder)).size !== detail.primaryMuscles.length
      || detail.firstPrimaryMuscleId !== (detail.primaryMuscles.toSorted((a, b) => a.primaryOrder - b.primaryOrder)[0]?.id ?? null)) {
      throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    }
    return detail
  }
  async exerciseDemoVideo(userId: string, id: string, signal: AbortSignal): Promise<ExerciseDemo | null> {
    const path = idPath('/api/v1/standard-exercises', id) + '/demo-video'
    const { status, data, evidence } = await this.transport.workoutRequest(userId, path, 'GET', undefined, signal)
    if (status === 204) return null
    if (status !== 200 || !v.object(data) || typeof data.videoUrl !== 'string' || !v.uuid(data.userId)
      || data.standardExerciseId !== id || !v.name(data.demoExerciseName) || typeof data.fallback !== 'boolean') {
      throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    }
    if (data.userId !== userId) throw new WorkoutApiError('OWNER_MISMATCH')
    if (!URL.canParse(data.videoUrl)) throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    const url = new URL(data.videoUrl)
    if (url.origin !== 'https://cdn.exercisedb.dev' || url.username || url.password || url.hash || !url.pathname.endsWith('.mp4')) {
      throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    }
    return { videoUrl: data.videoUrl, demoExerciseName: data.demoExerciseName, fallback: data.fallback }
  }
  async weeklyMusclePlan(scope: Scope, presetId: string, signal: AbortSignal): Promise<WeeklyMusclePlanData> {
    if (!v.uuid(presetId)) throw new WorkoutApiError('INVALID_REQUEST', 400)
    const plan = await this.call<WeeklyMusclePlanData>(scope, '/api/v1/statistics/weekly-muscle-plan?' + new URLSearchParams({ presetId }),
      'GET', undefined, signal, v.weeklyMusclePlan)
    if (plan.presetId !== presetId) throw new WorkoutApiError('RESPONSE_INVALID')
    return plan
  }
  async cardioChoices(userId: string, signal: AbortSignal): Promise<CardioActivity[]> {
    const { status, data, evidence } = await this.transport.workoutRequest(userId, '/api/v1/standard-exercises/cardio-choices', 'GET', undefined, signal)
    if (status !== 200 || !v.object(data) || !v.array(data.activities, a => v.object(a) && v.uuid(a.id) && v.uuid(a.activityId)
      && v.array(a.aliases, v.name) && ['RUNNING', 'WALKING', 'CYCLING', 'OTHER'].includes(String(a.category)) && v.name(a.name)
      && v.cardioKind(a.kind))) throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    return data.activities as CardioActivity[]
  }
  async manufacturers(userId: string, signal: AbortSignal): Promise<Manufacturer[]> {
    const result = await this.transport.workoutRequest(userId, '/api/v1/manufacturers', 'GET', undefined, signal)
    const data = result.data
    if (result.status !== 200 || !v.object(data) || !v.array(data.manufacturers, e => v.object(e) && v.uuid(e.id) && v.name(e.name)
      && (e.originRegion == null || e.originRegion === 'DOMESTIC' || e.originRegion === 'FOREIGN')
      && (e.englishName == null || v.name(e.englishName))) || !v.unique(data.manufacturers as Manufacturer[])) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
    return data.manufacturers as Manufacturer[]
  }
  manufacturerPreferences(scope: Scope, signal: AbortSignal) {
    return this.call<ManufacturerPreferences>(scope, '/api/v1/workout-settings/manufacturers', 'GET', undefined, signal, manufacturerPreferences)
  }
  saveManufacturerPreferences(scope: Scope, version: string, useAll: boolean, selectedIds: string[], signal: AbortSignal) {
    return this.call<ManufacturerPreferences>(scope, '/api/v1/workout-settings/manufacturers', 'PUT',
      { dataGeneration: scope.dataGeneration, expectedVersion: version, useAll, selectedIds }, signal, manufacturerPreferences)
  }
  routines(scope: Scope, signal: AbortSignal) { return this.call<RoutineList>(scope, '/api/v1/routines', 'GET', undefined, signal, v.routineList) }
  async exportRoutines(scope: Scope, routineIds: string[], includeEquipmentMemos: boolean, signal: AbortSignal): Promise<RoutineFileExport> {
    const result = await this.transport.workoutRequest(scope.userId, routineExportPath, 'POST',
      { dataGeneration: scope.dataGeneration, routineIds, includeEquipmentMemos }, signal)
    const filename = routineFileAttachment(result.attachment)
    if (result.status !== 200 || !filename || !(result.data instanceof Blob) || !result.data.size) {
      throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
    }
    return { filename, blob: result.data }
  }
  async importRoutines(scope: Scope, body: string, routineCount: number, signal: AbortSignal): Promise<RoutineFileImport> {
    const result = await this.transport.workoutRequest(scope.userId, routineImportPath, 'POST', body, signal)
    if (result.status !== 201 || !routineImportResult(result.data, routineCount)) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
    return result.data
  }
  routine(scope: Scope, id: string, signal: AbortSignal) { return this.call<Routine>(scope, idPath('/api/v1/routines', id), 'GET', undefined, signal, v.routine, id) }
  createRoutine(scope: Scope, body: CreateRoutine, signal: AbortSignal) { return this.call<Routine>(scope, '/api/v1/routines', 'POST', body, signal, v.routine, body.id, [201]) }
  updateRoutine(scope: Scope, id: string, body: UpdateRoutine, signal: AbortSignal) { return this.call<Routine>(scope, idPath('/api/v1/routines', id), 'PUT', body, signal, v.routine, id) }
  removedPlacements(scope: Scope, id: string, signal: AbortSignal) { return this.call<Routine>(scope, idPath('/api/v1/routines', id) + '/removed-placements', 'GET', undefined, signal, v.routine, id) }
  async deleteRoutine(scope: Scope, id: string, expectedVersion: string, signal: AbortSignal) {
    const result = await this.transport.workoutRequest(scope.userId, idPath('/api/v1/routines', id), 'DELETE', { dataGeneration: scope.dataGeneration, expectedVersion }, signal)
    if (result.status !== 204) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
  }
  async deleteRoutines(scope: Scope, routines: RoutineDeleteTarget[], signal: AbortSignal) {
    const result = await this.transport.workoutRequest(scope.userId, '/api/v1/routines', 'DELETE', { dataGeneration: scope.dataGeneration, routines }, signal)
    if (result.status !== 204) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
  }
  async readCurrentWorkoutSettings(userId: string, signal: AbortSignal) {
    const { status, data, evidence } = await this.transport.workoutRequest(userId, '/api/v1/workout-settings', 'GET', undefined, signal, true)
    if (status !== 200 || !workoutSettings(data)) throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    if (data.userId !== userId) throw new WorkoutApiError('OWNER_MISMATCH')
    if (retiredWorkoutScope(data)) throw new WorkoutApiError('REQUEST_SUPERSEDED')
    return data
  }
  async resetWorkout(scope: Scope, signal: AbortSignal) {
    const { status, data, evidence } = await this.transport.workoutRequest(scope.userId, workoutResetPath, 'POST',
      { expectedDataGeneration: scope.dataGeneration }, signal, true)
    if (status !== 200 || !v.object(data) || !v.counter(data.dataGeneration)
      || BigInt(data.dataGeneration) !== BigInt(scope.dataGeneration) + 1n) throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    clearDiagnostics()
    return { userId: scope.userId, dataGeneration: data.dataGeneration }
  }
  patchWorkoutSettings(scope: Scope, body: WorkoutSettingsPatch, signal: AbortSignal) {
    return this.call<WorkoutSettingsResponse>(scope, '/api/v1/workout-settings', 'PATCH', body, signal,
      data => workoutSettings(data) && matchesWorkoutSettings(data, body))
  }
  getWorkoutSettings(scope: Scope, signal: AbortSignal) {
    return this.call<WorkoutSettingsResponse>(scope, '/api/v1/workout-settings', 'GET', undefined, signal, workoutSettings)
  }
  start(scope: Scope, request: Start, signal: AbortSignal) { return this.sealedCall<Session>(scope, root, 'POST', request, signal,
    value => v.session(value) && value.initialPlan.routineId === request.routineId, request.id, [200, 201]) }
  startDeload(scope: Scope, request: DeloadStart, periodId: string, signal: AbortSignal) {
    return this.sealedCall<Session>(scope, root + '/deload', 'POST', request, signal, value => v.session(value)
      && value.initialPlan.routineId === null && value.deloadPeriodId === periodId && value.deloadPlanId === request.planId
      && value.initialPlan.routineVersion === request.expectedPlanVersion && value.editorDeviceId === request.editorDeviceId
      && value.workoutDate === request.workoutDate && value.startedTimeZone === request.startedTimeZone
      && Date.parse(value.startedAt) === Date.parse(request.startedAt), request.id, [200, 201])
  }
  /** Discards a workout in progress. The server erases a general workout and closes an unperformed deload one. */
  cancelWorkout(scope: Scope, session: Session, body: WorkoutCancel, signal: AbortSignal) {
    return this.call<Session>(scope, idPath(root, session.id) + '/abandon', 'POST', body, signal, value => v.session(value)
      && value.status !== 'ACTIVE' && !!value.deletedAt && !v.sessionSourceChanged(session, value)
      && value.editorDeviceId === body.editorDeviceId && value.writerEpoch === body.writerEpoch
      && value.localRevision === body.localRevision && BigInt(value.version) === BigInt(body.expectedVersion) + 1n, session.id)
  }
  active(scope: Scope, signal: AbortSignal) { return this.call<Scope & { session: Session | null }>(scope, root + '/active', 'GET', undefined, signal,
    x => v.object(x) && (x.session === null || v.session(x.session) && envelope(x.session, scope))) }
  detail(scope: Scope, id: string, signal: AbortSignal) { return this.call<Session>(scope, idPath(root, id), 'GET', undefined, signal, v.session, id) }
  closed(scope: Scope, request: ClosedQuery, signal: AbortSignal) {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(request)) if (value !== undefined) query.set(key, String(value))
    const date = (value: unknown) => v.text(value) && /^(?:\d{4}|\+\d{5,})-\d{2}-\d{2}$/.test(value)
    return this.call<ClosedPage>(scope, root + '/closed?' + query, 'GET', undefined, signal, x => v.object(x)
      && v.object(x.range) && v.nullable(x.range.fromDate, date) && v.nullable(x.range.toDateExclusive, date)
      && v.nullable(x.range.timeZone, v.text) && (x.range.dateBasis === null || ['WORKOUT_DATE', 'RECORD_END_DATE'].includes(String(x.range.dateBasis)))
      && v.array(x.sessions, s => v.object(s) && v.uuid(s.id) && v.nullable(s.routineId, v.uuid) && v.text(s.routineName)
        && ['FINISHED', 'AUTO_CLOSED'].includes(String(s.status)) && v.counter(s.version) && date(s.workoutDate) && date(s.recordDate)
        && v.text(s.displayTimeZone) && v.instant(s.startedAt) && (s.status === 'FINISHED' ? v.instant(s.endedAt) : s.endedAt === null)
        && v.instant(s.closedAt) && v.workoutTiming(s.timing) && typeof s.recordCorrected === 'boolean' && v.achievement(s.achievement))
      && v.nullable(x.nextCursor, n => v.text(n) && /^[A-Za-z0-9_-]{1,240}$/.test(n) && n !== request.cursor))
  }
  closedRoutineCandidates(scope: Scope, request: { q: string; cursor?: string; sessionScope?: import('../statistics/api.ts').RecordSessionScope }, signal: AbortSignal) {
    const query = new URLSearchParams({ q: request.q })
    if (request.sessionScope) query.set('sessionScope', request.sessionScope)
    if (request.cursor) query.set('cursor', request.cursor)
    return this.call<ClosedRoutineCandidates>(scope, root + '/closed/routine-candidates?' + query, 'GET', undefined, signal,
      x => v.object(x) && v.array(x.items, item => v.object(item) && v.text(item.key)
        && v.uuid(item.key.startsWith('deload:') ? item.key.slice(7) : item.key)
        && v.text(item.name) && v.instant(item.lastClosedAt)) && x.items.length <= 20
        && new Set(x.items.map(item => (item as { key: string }).key)).size === x.items.length
        && v.nullable(x.nextCursor, n => v.text(n) && /^[A-Za-z0-9_-]{1,240}$/.test(n) && n !== request.cursor))
  }
  // Later phases may call these typed contracts; 5A mounts no corresponding write controls.
  takeover(scope: Scope, id: string, body: { dataGeneration: string; editorDeviceId: string; expectedWriterEpoch: string }, signal: AbortSignal) { return this.call<Session>(scope, idPath(root, id) + '/takeover', 'POST', body, signal, v.session, id) }
  snapshot(scope: Scope, id: string, body: SnapshotRequest, signal: AbortSignal) { return this.sealedCall<SnapshotAck>(scope, idPath(root, id) + '/snapshot', 'PUT', body, signal, ack, id) }
  finish(scope: Scope, id: string, body: FinishRequest, signal: AbortSignal) { return this.sealedCall<FinishAck>(scope, idPath(root, id) + '/finish', 'POST', body, signal,
    x => ack(x) && v.object(x) && x.status === 'FINISHED' && v.counter(x.currentVersion) && v.nullable(x.deletedAt, v.instant) && v.instant(x.endedAt) && v.instant(x.closedAt) && v.assessment(x.completionAssessment) && v.nullable(x.achievement, v.achievement), id) }
  resolve(scope: Scope, id: string, body: ActiveResolution, signal: AbortSignal) { return this.call<ResolutionAck>(scope, idPath(root, id) + '/approval-resolutions', 'POST', body, signal,
    x => v.object(x) && v.uuid(x.sessionId) && v.counter(x.version) && v.counter(x.writerEpoch) && v.counter(x.localRevision) && v.instant(x.lastWorkoutSyncedAt) && v.approvalResults(x.approvalResults), id) }
  resolveClosed(scope: Scope, id: string, body: ClosedResolution, signal: AbortSignal) { return this.call<ClosedResolutionAck>(scope, idPath(root, id) + '/closed-approval-resolutions', 'POST', body, signal,
    x => v.object(x) && v.uuid(x.sessionId) && v.status(x.status) && v.counter(x.version) && typeof x.changed === 'boolean' && v.approvalResults(x.approvalResults), id) }
  records(scope: Scope, id: string, body: RecordEdit, signal: AbortSignal) { return this.call<RecordAck>(scope, idPath(root, id) + '/records', 'PATCH', withoutAverageBpm(body), signal, recordAck, id) }
  deleteSession(scope: Scope, id: string, expectedVersion: string, signal: AbortSignal) { return this.call<RecordAck>(scope, idPath(root, id), 'DELETE', { dataGeneration: scope.dataGeneration, expectedVersion }, signal, recordAck, id) }
  progressAssessment(scope: Scope, id: string, signal: AbortSignal) {
    return this.call<ProgressAssessment>(scope, idPath(root, id) + '/progress-assessment', 'GET', undefined, signal,
      x => v.object(x) && v.uuid(x.sessionId) && x.status === 'ACTIVE' && x.kind === 'PROVISIONAL'
        && v.counter(x.version) && v.counter(x.writerEpoch) && v.counter(x.localRevision) && v.array(x.reasonCodes, v.text)
        && (x.evaluation === null || v.assessment(x.evaluation) && x.evaluation.sessionVersion === x.version), id)
  }
  benchmarks(scope: Scope, id: string, signal: AbortSignal) {
    return this.call<SessionBenchmarks>(scope, idPath(root, id) + '/benchmarks', 'GET', undefined, signal, v.sessionBenchmarks, id)
  }
  changes(scope: Scope, id: string, signal: AbortSignal) { return this.call<ChangeEvents>(scope, idPath(root, id) + '/record-change-events', 'GET', undefined, signal,
    x => v.object(x) && v.uuid(x.sessionId) && v.counter(x.version) && v.array(x.events, e => v.object(e) && v.uuid(e.id) && v.uuid(e.recordId)
      && ['SET', 'CARDIO', 'SESSION'].includes(String(e.recordKind)) && ['CORRECTED', 'DELETED', 'RECOVERED'].includes(String(e.changeKind))
      && v.nullable(e.before, v.object) && v.nullable(e.after, v.object) && v.nullable(e.changeContext, v.object) && v.instant(e.recordedAt)), id) }
}
