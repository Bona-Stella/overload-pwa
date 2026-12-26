import { readWithDeadline } from '../../app/read-deadline.ts'
import { AuthError } from '../auth/api.ts'
import { WorkoutApi, WorkoutApiError } from './api.ts'
import { onlineIssue } from './controller.ts'
import { WorkoutStore, LocalStoreError } from './storage.ts'
import type { ChangeEvents, ClosedResolution, RecordEdit, Scope, Session } from './types.ts'
import { acquireEditor } from '../workout-local/lock.ts'
import type { EditorLease } from '../workout-local/lock.ts'
import { closedPendingApprovals, closedWriteFact } from './closed-model.ts'
import type { SavedReview } from './saved-weight-review.ts'
import type { ClosedWrite } from './closed-model.ts'
import { weightDraft } from './validation.ts'
import { increment } from '../workout-local/model.ts'
import { newId } from '../../id.ts'

type Store = Pick<WorkoutStore, 'closedWrite' | 'saveClosedWrite' | 'saveSession' | 'deviceId'>
type Api = Pick<WorkoutApi, 'detail' | 'changes' | 'records' | 'deleteSession' | 'resolveClosed' | 'weightReview'>
export type ClosedState = { minimumVersion?: string; server: Session | null; changes: ChangeEvents | null; pending: ClosedWrite | null; changesIssue?: string | null;
  busy: boolean; writable: boolean; issue: string | null; notice: string; noticeTone?: 'info' | 'success' }
export type ClosedDisplay = { server: Session; changes: ChangeEvents; review?: SavedReview }

export function matchesRecordCache(cached: ClosedDisplay | undefined, scope: Scope | null, id: string, version?: string, known?: Session | null) {
  if (!cached?.server || !cached.changes || !scope || !version) return false
  if (known?.id === id && known.userId === scope.userId && known.dataGeneration === scope.dataGeneration
    && (known.deletedAt || known.status === 'ACTIVE' || olderRecordVersion(version, known.version))) return false
  const { server, changes } = cached
  return server.id === id && changes.sessionId === id && server.version === version && changes.version === version
    && server.userId === scope.userId && changes.userId === scope.userId
    && server.dataGeneration === scope.dataGeneration && changes.dataGeneration === scope.dataGeneration
    && server.status !== 'ACTIVE' && !server.deletedAt
}

export function olderRecordVersion(version: string, minimum?: string) {
  return minimum !== undefined && BigInt(version) < BigInt(minimum)
}

function invalidClosedRead(error: unknown) {
  const { code, status } = (error ?? {}) as { code?: string; status?: number }
  return ['DATA_GENERATION_MISMATCH', 'OWNER_MISMATCH', 'SESSION_CHANGED', 'AUTHENTICATION_REQUIRED', 'RESPONSE_INVALID'].includes(code ?? '')
    || status === 401 || status === 403 || status === 404
}

const lockedIssue = '다른 탭에서 운동을 열고 있거나 이 환경에서 편집 잠금을 사용할 수 없습니다. 다른 탭을 닫은 뒤 다시 확인해 주세요.'
/** One online closed-session edit at a time, with one durable result-check slot. No automatic write replay. */
export class ClosedWorkoutController {
  private state: ClosedState = { server: null, changes: null, pending: null, busy: true, writable: false, issue: null, notice: '' }
  private listeners = new Set<() => void>()
  private lease: EditorLease | null = null
  private abort = new AbortController()
  private stopped = false
  private api: Api
  private store: Store
  private scope: Scope
  private id: string
  private authorized: () => boolean
  private observe?: (server: Session) => void
  private acquire: typeof acquireEditor
  private invalid?: (error: unknown) => void
  private readonly demoDeviceId?: string
  constructor(api: Api, store: Store, scope: Scope, id: string, authorized: () => boolean, observe?: (server: Session) => void, acquire = acquireEditor, invalid?: (error: unknown) => void, cached?: ClosedDisplay, listVersion?: string, demoDeviceId?: string) {
    this.api = api; this.store = store; this.scope = scope; this.id = id; this.authorized = authorized; this.observe = observe
    this.demoDeviceId = demoDeviceId
    this.acquire = acquire
    this.invalid = invalid
    this.state.minimumVersion = listVersion
    if (cached && matchesRecordCache(cached, scope, id, listVersion)) this.state = { ...this.state, server: cached.server, changes: cached.changes }
  }
  getSnapshot = () => this.state
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  private current = () => !this.stopped && this.authorized() && !this.abort.signal.aborted
  private canWrite = () => this.current() && !!this.lease?.held()
  private set(patch: Partial<ClosedState>) { if (!this.current()) return; this.state = { ...this.state, ...patch }; this.listeners.forEach(f => f()) }
  private failure(error: unknown) {
    if (!this.current()) return
    if (invalidClosedRead(error)) {
      this.lease?.release(); this.set({ busy: false, writable: false, server: null, changes: null, pending: null }); this.invalid?.(error)
    }
    this.set({ issue: error instanceof Error && (error instanceof LocalStoreError || error.name === 'ClosedConflict') ? error.message : onlineIssue(error) })
  }
  invalidateRead = (error: unknown) => {
    if (!this.current() || !invalidClosedRead(error)) return false
    this.failure(error)
    this.abort.abort()
    return true
  }
  private conflict(message: string): never { const error = new Error(message); error.name = 'ClosedConflict'; throw error }
  private async ensureLease() {
    if (this.canWrite()) return true
    if (!this.current()) return false
    const device = await this.store.deviceId()
    if (!this.current()) return false
    const lease = await this.acquire({ ...this.scope, sessionId: this.id, editorDeviceId: device, writerEpoch: '0' })
    if (!this.current()) { await lease?.release(); return false }
    this.lease = lease
    const writable = this.canWrite()
    this.set({ issue: writable ? null : lockedIssue })
    return writable
  }
  async open(initial?: Session) {
    try {
      await this.ensureLease()
      if (!this.current()) return
      await this.read(initial)
    } catch (error) { this.set({ writable: false }); this.failure(error) } finally { this.set({ busy: false }) }
  }
  private observeVersion(version: string) {
    const minimum = this.state.minimumVersion
    if (minimum === undefined || olderRecordVersion(minimum, version)) this.set({ minimumVersion: version })
  }
  private async read(initial?: Session) {
    const [{ server, changes, changesIssue }, stored] = await Promise.all([
      readWithDeadline(this.abort.signal, async signal => {
        const [candidate, history] = await Promise.all([
          (initial ? Promise.resolve(initial) : this.api.detail(this.scope, this.id, signal)).then(server => {
            if (!signal.aborted) this.observeVersion(server.version)
            return server
          }),
          this.api.changes(this.scope, this.id, signal).then(changes => {
            if (!signal.aborted) this.observeVersion(changes.version)
            return { changes, issue: null }
          }).catch(error => {
            if (invalidClosedRead(error)) throw error
            return { changes: null, issue: onlineIssue(error) }
          }),
        ])
        signal.throwIfAborted()
        const version = history.changes?.version
        const server = initial && (version === undefined || candidate.version !== version)
          ? await this.api.detail(this.scope, this.id, signal) : candidate
        const consistent = !history.changes || server.version === history.changes.version
        const changed = '조회 중 기록이 바뀌었습니다. 최신 기록을 다시 확인해 주세요.'
        if (server.status === 'ACTIVE'
          || olderRecordVersion(server.version, this.state.minimumVersion))
          throw new WorkoutApiError('RESPONSE_INVALID')
        return { server, changes: consistent ? history.changes : null, changesIssue: consistent ? history.issue : changed }
      }), this.store.closedWrite(this.scope, this.id),
    ])
    if (!this.current()) return
    let pending = stored
    if (this.demoDeviceId && pending && pending.demoDeviceId !== this.demoDeviceId) {
      // A previous DEMO login can only be reconciled from confirmed server facts.
      if (this.canWrite()) await this.store.saveClosedWrite({ ...pending, status: 'REVIEWED' }, pending, this.canWrite)
      pending = null
    }
    await this.store.saveSession(this.scope, server)
    if (!this.current()) return
    // A failed history read can retain the last verified events for this exact version.
    const displayedChanges = changes ?? (this.state.changes?.version === server.version ? this.state.changes : null)
    if (olderRecordVersion(server.version, this.state.minimumVersion)) throw new WorkoutApiError('RESPONSE_INVALID')
    this.set({ minimumVersion: server.version, server, changes: displayedChanges, changesIssue, pending, writable: this.canWrite() }); this.observe?.(server)
    if (changes && pending?.status === 'PENDING' && this.canWrite() && (pending.ack || closedWriteFact(pending, server, changes))) {
      const confirmed: ClosedWrite = { ...pending, status: 'CONFIRMED' }
      await this.store.saveClosedWrite(confirmed, pending, this.canWrite)
      this.set({ pending: confirmed, notice: '저장 결과를 확인했어요.', noticeTone: 'info' })
    }
  }
  refresh = async (observedVersion?: string) => {
    if (!this.current()) return
    if (observedVersion) this.observeVersion(observedVersion)
    if (this.state.busy) return
    this.set({ busy: true, issue: null })
    try { await this.ensureLease(); if (this.current()) await this.read() }
    catch (error) { this.set({ writable: false }); this.failure(error) } finally { this.set({ busy: false }) }
  }
  private async dispatch(write: ClosedWrite) {
    switch (write.kind) {
      case 'records': return this.api.records(this.scope, this.id, write.body, this.abort.signal)
      case 'delete': return this.api.deleteSession(this.scope, this.id, write.body.expectedVersion, this.abort.signal)
      case 'approval':
        if (this.state.server?.initialPlan.routineId === null) this.conflict('디로딩 기록에는 공식 중량을 승인할 수 없습니다.')
        return this.api.resolveClosed(this.scope, this.id, write.body, this.abort.signal)
    }
  }
  private async send(write: ClosedWrite) {
    let error: unknown
    try {
      await this.dispatch(write)
      if (!this.canWrite()) return false
      const saved: ClosedWrite = { ...write, ack: true }
      await this.store.saveClosedWrite(saved, write, this.canWrite); this.set({ pending: saved })
    } catch (failure) { error = failure }
    if (!this.current()) return false
    await this.read() // Verify current state/history after every response, including a missing response.
    if (this.state.pending?.status !== 'CONFIRMED' && this.canWrite() && write.kind === 'records'
      && error instanceof AuthError && [400, 409, 422].includes(error.status) && !invalidClosedRead(error)) {
      const rejected: ClosedWrite = { ...write, status: 'REVIEWED' }
      await this.store.saveClosedWrite(rejected, write, this.canWrite)
      this.set({ pending: rejected })
      throw error
    }
    if (this.state.pending?.status !== 'CONFIRMED') this.conflict((error as { status?: number })?.status === 409
      ? '기록이 변경됐어요. 최신 기록을 확인해 주세요.'
      : '변경 결과를 확인하지 못했어요.')
    this.set({ notice: write.kind === 'delete' ? '운동 기록을 삭제했어요.' : '운동 기록을 저장했어요.', noticeTone: 'success' }); return true
  }
  private async submit(input: { kind: 'records'; body: RecordEdit } | { kind: 'delete'; body: { dataGeneration: string; expectedVersion: string } } | { kind: 'approval'; body: ClosedResolution }) {
    if (!this.canWrite() || !this.state.writable || this.state.changesIssue || this.state.busy || this.state.server?.deletedAt || !this.state.server) return false
    if (this.state.pending?.status === 'PENDING') { this.set({ issue: '먼저 이전 변경의 저장 결과를 확인해 주세요.' }); return false }
    this.set({ busy: true, issue: null, notice: '' })
    try {
      if (input.body.expectedVersion !== this.state.server.version) this.conflict('화면의 기록이 바뀌었습니다. 다시 확인해 주세요.')
      const write: ClosedWrite = { ...this.scope, sessionId: this.id, ...(this.demoDeviceId && { demoDeviceId: this.demoDeviceId }), ...input, requestJson: JSON.stringify(input.body), status: 'PENDING' }
      await this.store.saveClosedWrite(write, this.state.pending, this.canWrite)
      if (!this.canWrite()) return false
      this.set({ pending: write }); return await this.send(write)
    } catch (error) { this.failure(error); return false } finally { this.set({ busy: false }) }
  }
  edit = (body: RecordEdit) => this.submit({ kind: 'records', body })
  delete = (expectedVersion = this.state.server!.version) => this.submit({ kind: 'delete', body: { dataGeneration: this.scope.dataGeneration, expectedVersion } })
  approvalContext = async (exerciseId: string, expectedVersion: string) => {
    if (!this.canWrite() || this.state.busy || this.state.server?.version !== expectedVersion || this.state.server.initialPlan.routineId === null) return null
    try {
      const review = await this.api.weightReview(this.scope, this.id, this.abort.signal)
      if (!this.canWrite()) return null
      const current = review.current.find(item => item.sessionExerciseId === exerciseId)
      if (review.version !== expectedVersion || this.state.server?.version !== expectedVersion || review.routineVersion === null || current?.approvedWeightKg == null)
        this.conflict('원래 루틴 배치를 확인할 수 없습니다. 현재 중량 유지를 선택해 주세요.')
      return { routineVersion: review.routineVersion, weight: current.approvedWeightKg, eventId: current.approvalEventId }
    } catch (error) { this.failure(error); return null }
  }
  resolve = async (exerciseId: string, expectedVersion: string, reapproval?: { routineVersion: string; weight: string; eventId: string | null; nextWeight: string }) => {
    if (this.state.busy || !this.canWrite() || !this.state.server || this.state.server.initialPlan.routineId === null) return false
    const server = this.state.server
    try {
      if (server.version !== expectedVersion) this.conflict('화면의 기록이 바뀌었습니다. 최신 기록을 확인하고 다시 선택해 주세요.')
      const basis = closedPendingApprovals(server).find(item => item.sessionExerciseId === exerciseId)
      if (!basis) return false
      const common = { dataGeneration: this.scope.dataGeneration, expectedVersion: server.version, sessionExerciseId: exerciseId,
        pendingRequestIds: basis.requestIds, occurredAt: new Date().toISOString() }
      if (!reapproval) return this.submit({ kind: 'approval', body: { ...common, decision: 'KEEP_CURRENT', newApprovalRequest: null, expectedApprovalEventId: null } })
      const sequence = server.snapshot.state.approvalRequests.filter(r => r.sessionExerciseId === exerciseId).reduce((n, r) => BigInt(n) > BigInt(r.sequence) ? n : r.sequence, '0')
      return this.submit({ kind: 'approval', body: { ...common, decision: 'REAPPROVE', expectedApprovalEventId: reapproval.eventId,
        newApprovalRequest: { id: newId(), sequence: increment(sequence), expectedRoutineVersion: reapproval.routineVersion,
          previousApprovedWeightKg: reapproval.weight, nextApprovedWeightKg: weightDraft(reapproval.nextWeight) } } })
    } catch (error) { this.failure(error); return false }
  }
  retry = async () => {
    if (this.state.pending?.status !== 'PENDING' || !this.canWrite() || this.state.busy) return
    this.set({ busy: true, issue: null })
    try {
      await this.read()
      const pending = this.state.pending
      if (!this.canWrite() || pending?.status !== 'PENDING' || pending.demoDeviceId !== this.demoDeviceId) return
      const server = this.state.server
      if (!this.state.changes || this.state.changesIssue) this.conflict('변경 이력을 먼저 다시 확인해 주세요.')
      if (!server || server.deletedAt || server.version !== pending.body.expectedVersion) {
        this.conflict('기록이 바뀌었습니다. 최신 기록과 변경 이력을 확인한 뒤 다시 선택해 주세요.')
      }
      await this.send(pending)
    } catch (error) { this.failure(error) } finally { this.set({ busy: false }) }
  }
  reviewed = async () => {
    const pending = this.state.pending
    if (!pending || pending.status !== 'PENDING' || !this.state.changes || this.state.changesIssue || !this.canWrite() || this.state.busy) return
    const next: ClosedWrite = { ...pending, status: 'REVIEWED' }
    this.set({ busy: true })
    try {
      await this.store.saveClosedWrite(next, pending, this.canWrite)
      this.set({ pending: next, issue: null, notice: '현재 기록을 확인했어요.', noticeTone: 'info' })
    } catch (error) { this.failure(error) }
    finally { this.set({ busy: false }) }
  }
  stop() { this.stopped = true; this.abort.abort(); this.lease?.release() }
}
