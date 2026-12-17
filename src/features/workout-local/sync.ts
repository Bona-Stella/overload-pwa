import type { Scope } from '../workout-online/types.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { ActiveResolution, FinishRequest, Session, SnapshotRequest } from '../workout-online/types.ts'
import type { LocalWorkout } from './types.ts'
import { LocalStoreError } from '../workout-online/storage.ts'
import * as state from './sync-state.ts'
import { hasPendingWorkoutSave } from './save-status.ts'
import { recordDiagnostic } from '../../diagnostics/client.ts'
import { errorDetails, retryAt } from '../../app/request-issue.ts'
import type { ErrorDetailsData } from '../../app/request-issue.ts'

export type SyncStatus = 'LOCAL' | 'SENDING' | 'SAVED' | 'WAITING' | 'APPROVAL' | 'CHECK' | 'OTHER' | 'READ'
class SessionReadError extends Error {
  readonly afterAck: boolean
  constructor(cause: unknown, afterAck = false) {
    super('세션을 확인하지 못했습니다.', { cause })
    this.afterAck = afterAck
  }
}
class StaleSessionRead extends Error {}
function traceSync(event: 'workout.sync.failed' | 'workout.sync.recovered', stage: string, error?: unknown) {
  const related = error as { status?: number; requestId?: string; proxyRequestId?: string } | null
  return recordDiagnostic(event, 'workout', stage, related && { component: 'workout', status: related.status || undefined,
    requestId: related.requestId, proxyRequestId: related.proxyRequestId } || undefined)
}
function transientFailure(error: unknown) {
  if (error instanceof state.SyncStateConflict || error instanceof LocalStoreError) return false
  const { status, code, stage } = (error ?? {}) as { status?: number; code?: string; stage?: string }
  return error instanceof StaleSessionRead || code === 'NETWORK' || code === 'TIMEOUT' || status === undefined || status >= 500 || status === 408 || status === 429
    || code === 'RESPONSE_INVALID' && (status === 200 || stage === 'body')
}
function rejectedWrite(error: unknown) {
  const { status = 0, stage, code } = (error ?? {}) as { status?: number; stage?: string; code?: string }
  return status >= 400 && status < 500 && !['body', 'timeout', 'cancelled'].includes(stage ?? '') && code !== 'REQUEST_FAILED'
}
function invalidWriter(error: unknown) {
  return ['SESSION_NOT_ACTIVE', 'SESSION_AUTO_CLOSED', 'SESSION_DELETED', 'EDITOR_OWNERSHIP_LOST'].includes((error as { code?: string } | null)?.code ?? '')
}
export type SyncApi = Pick<WorkoutApi, 'detail' | 'snapshot' | 'resolve' | 'routine'> & Partial<Pick<WorkoutApi, 'finish'>>
export type SyncOptions = { api: SyncApi; online: () => boolean; onServer?: (server: Session, finish?: boolean) => void; onSaved?: (scope: Scope) => void; onInvalid?: (error: unknown) => void }
type Access = { read: () => LocalWorkout | null; allowed: () => boolean; mutate: (fn: (w: LocalWorkout) => void) => Promise<boolean>;
  saveServer: (server: Session) => Promise<unknown>; discardLocal?: (workout: LocalWorkout) => Promise<unknown> | undefined;
  status: (value: SyncStatus, issue?: string, details?: ErrorDetailsData, retryNotBefore?: number) => void; block: () => void | Promise<unknown> }
/** One session/epoch sender. The durable frozen document is authoritative; there is no command queue. */
export class WorkoutSynchronizer {
  private readonly options: SyncOptions
  private readonly access: Access
  private running: Promise<void> | null = null
  private suspended: 'retryable' | 'blocked' | null = null
  private writeRequested = false
  private stopped = false
  private resolving = false
  private confirmingLogout = false
  private unconfirmed?: ErrorDetailsData
  private retryNotBefore?: number
  private abort = new AbortController()
  constructor(options: SyncOptions, access: Access) { this.options = options; this.access = access }
  private current() { return !this.stopped && this.access.allowed() && this.options.online() && !this.abort.signal.aborted }
  private document() { const w = this.access.read(); if (!w || !this.current()) throw new state.SyncStateConflict(); return w }
  private async mutate(fn: (w: LocalWorkout) => void) {
    if (!this.current() || !await this.access.mutate(fn)) throw new LocalStoreError()
    if (!this.current()) throw new state.SyncStateConflict()
  }
  private async readSession(w: LocalWorkout) {
    const read = () => this.options.api.detail(w, w.sessionId, this.abort.signal)
    try { return await read() }
    catch (error) {
      if (!this.access.read()?.finish || !this.current() || !transientFailure(error) || retryAt(error)) throw new SessionReadError(error)
      try { return await read() }
      catch (retryError) { throw new SessionReadError(retryError) }
    }
  }
  private async detailAfterAck() {
    try { return await this.detail() }
    catch (error) {
      if (error instanceof SessionReadError) throw new SessionReadError(error.cause, true)
      throw error
    }
  }
  private async detail() {
    const w = this.document(), server = await this.readSession(w)
    if (!this.current()) throw new state.SyncStateConflict()
    if (server.userId !== w.userId || server.dataGeneration !== w.dataGeneration || server.id !== w.sessionId
      || !state.matchesSealedSource(w, server)) throw new SessionReadError(new state.SyncStateConflict())
    if (BigInt(server.version) < BigInt(this.document().serverVersion)) throw new SessionReadError(new StaleSessionRead())
    if (this.confirmingLogout) {
      if (state.matchesFinish(w, server)) return server
      state.assertWriter(w, server)
    }
    if (await this.access.saveServer(server) === false) throw new state.SyncStateConflict()
    if (!this.current()) throw new state.SyncStateConflict()
    try { state.assertWriter(w, server) } catch (error) {
      await this.access.block()
      const finishedHere = state.matchesFinish(w, server)
      if (finishedHere) {
        this.unconfirmed = undefined
        traceSync('workout.sync.recovered', 'READBACK')
      }
      else if (server.status === 'AUTO_CLOSED') traceSync('workout.sync.failed', 'AUTO_CLOSED')
      if (!this.stopped && !this.options.online()) this.access.status('WAITING')
      if (!this.stopped && this.options.online()) {
        if (finishedHere) this.access.status('SAVED')
        this.options.onServer?.(server, finishedHere)
      }
      if (finishedHere) return server
      throw error
    }
    this.options.onServer?.(server)
    if (w.finish && w.pendingSnapshot?.rejected && (server.localRevision !== w.serverRevision || BigInt(server.version) < BigInt(w.serverVersion))) {
      throw new state.SyncStateConflict('서버 기록이 달라 이 기기의 운동을 종료할 수 없습니다. 이 기기의 기록은 보존했습니다.')
    }
    return server
  }
  private display() {
    const w = this.access.read()
    this.access.status(w?.approvalResults.some(r => r.status === 'PENDING') ? 'APPROVAL' : w?.syncState === 'CLEAN' ? 'SAVED' : 'LOCAL')
  }
  private unknown(error: unknown) {
    const diagnostic = traceSync('workout.sync.failed', 'ACK_UNKNOWN', error)
    this.unconfirmed ??= { ...errorDetails('저장 결과를 확인하지 못했어요.', error, 'workout'), ...(diagnostic ? { diagnostic } : {}) }
  }
  private async checkAfterRejection(error: unknown) {
    try { return await this.detail() }
    catch (readError) {
      if (readError instanceof SessionReadError && invalidWriter(error)) throw error
      throw readError
    }
  }
  request = () => {
    if (!this.current()) { if (!this.stopped) this.access.status('WAITING'); return }
    if (this.running) { this.writeRequested = true; return }
    if (this.suspended === 'blocked' || this.coolingDown()) return
    const check = this.suspended === 'retryable'
    this.suspended = null
    void this.launch(check)
  }
  private coolingDown() { return this.retryNotBefore !== undefined && Date.now() < this.retryNotBefore }
  retry = () => {
    if (this.running) return this.running
    if (this.coolingDown()) return Promise.resolve()
    if (!this.current()) { if (!this.stopped) this.access.status('WAITING'); return }
    this.suspended = null
    return this.launch(true)
  }
  private launch(check: boolean): Promise<void> {
    if (this.running) return this.running
    const work = this.pump(check).catch(error => this.failure(error)).finally(() => {
      if (this.running !== work) return
      this.running = null
      const requested = this.writeRequested
      this.writeRequested = false
      if (requested && this.current() && hasPendingWorkoutSave(this.access.read())) this.request()
    })
    this.running = work; return work
  }
  private async failure(failure: unknown) {
    if (this.stopped) return
    const readFailed = failure instanceof SessionReadError
    const error = readFailed ? failure.cause : failure
    const code = (error as { code?: string } | null)?.code
    this.suspended = transientFailure(error) ? 'retryable' : 'blocked'
    const workout = this.access.read()
    this.retryNotBefore = retryAt(error)
    if (!this.confirmingLogout && workout && invalidWriter(error)) {
      traceSync('workout.sync.failed', code === 'SESSION_AUTO_CLOSED' ? 'AUTO_CLOSED' : 'EDITOR_CHANGED', error)
      await this.access.block()
      try { await this.access.discardLocal?.(workout) }
      catch { this.access.status('CHECK', '이 기기의 운동을 정리하지 못했습니다. 저장소 설정을 확인해 주세요.'); return }
      this.access.status('CHECK', '현재 운동 상태를 다시 확인해 주세요.')
      return
    }
    if (['DATA_GENERATION_MISMATCH', 'OWNER_MISMATCH', 'SESSION_CHANGED'].includes(code ?? '')) {
      traceSync('workout.sync.failed', 'GENERATION_CHANGED', error)
      if (!this.confirmingLogout) this.access.block()
      this.options.onInvalid?.(error)
    }
    else if (readFailed && (failure.afterAck || !hasPendingWorkoutSave(this.access.read()))) {
      const diagnostic = traceSync('workout.sync.failed', 'READBACK', error)
      const message = '운동 정보를 다시 확인하지 못했어요. 저장된 기록은 유지돼요.'
      this.access.status('READ', message, { ...errorDetails(message, error, 'workout'), ...(diagnostic ? { diagnostic } : {}) }, this.retryNotBefore)
      return
    }
    const conflict = error instanceof state.SyncStateConflict
    const http = (error as { status?: number } | null)?.status ?? 0
    const rejected = rejectedWrite(error) && !transientFailure(error) && http !== 401 && http !== 403 && !this.unconfirmed
    let diagnostic
    if (!rejected && !(error instanceof state.SyncStateConflict)) {
      diagnostic = traceSync('workout.sync.failed', readFailed ? 'READBACK' : error instanceof LocalStoreError ? 'LOCAL' : 'SEND', error)
    }
    const message = conflict ? error.message : error instanceof LocalStoreError ? error.message : rejected ? code === 'CLOCK_CONTEXT_INVALID' ? '운동 시각에 모순이 있습니다. 기기 날짜·시간과 입력을 확인해 주세요. 원본은 보존했습니다.' : '서버가 요청을 적용하지 못했습니다. 입력과 현재 서버 상태를 확인해 주세요. 원본은 보존했습니다.'
      : this.unconfirmed ? '서버에 저장됐는지 아직 확인하지 못했어요.' : '서버 저장 상태를 확인하지 못했어요.'
    const details = this.unconfirmed ?? { ...errorDetails(message, error, 'workout'), ...(diagnostic ? { diagnostic } : {}) }
    this.access.status(conflict ? error.otherEditor ? 'OTHER' : 'CHECK' : error instanceof LocalStoreError || rejected ? 'CHECK' : 'WAITING', message, details, this.retryNotBefore)
  }
  private async sendSnapshot() {
    const w = this.document(), pending = w.pendingSnapshot
    if (!pending || pending.rejected) return
    const request = JSON.parse(pending.requestJson) as SnapshotRequest
    const send = () => this.options.api.snapshot(w, w.sessionId, request, this.abort.signal)
    try {
      let ack
      let replayed = false
      try { ack = await send() }
      catch (error) {
        if (!this.current() || rejectedWrite(error)) throw error
        this.unknown(error)
        if (retryAt(error)) throw error
        // Exactly one reconciliation + identical replay per trigger; no timer/backoff loop.
        const server = await this.detail(); state.assertWriter(this.document(), server)
        if (BigInt(server.localRevision) > BigInt(request.localRevision)) throw new state.SyncStateConflict()
        ack = await send()
        replayed = true
      }
      await this.mutate(next => state.acceptSnapshot(next, ack))
      this.unconfirmed = undefined
      if (replayed || ack.duplicate) traceSync('workout.sync.recovered', 'REPLAY')
      this.options.onSaved?.(ack)
    } catch (error) {
      const code = (error as { status?: number }).status
      if (!this.unconfirmed && rejectedWrite(error) && (code === 400 || code === 404 || code === 422)) {
        await this.mutate(state.rejectSnapshot)
        if (this.document().finish) return
      }
      if (code === 409) { const server = await this.checkAfterRejection(error); state.assertWriter(this.document(), server) }
      throw error
    }
  }
  private async sendResolution(server?: Session) {
    const w = this.document(), pending = w.pendingResolution
    if (!pending || pending.rejected) return
    const request = JSON.parse(pending.requestJson) as ActiveResolution
    const initial = server ?? await this.detail()
    if (state.resolutionFact(request, initial)) { await this.mutate(next => state.acceptResolution(next, initial)); return }
    let error: unknown
    try { await this.options.api.resolve(w, w.sessionId, request, this.abort.signal) } catch (failure) { error = failure }
    const confirmed = await this.checkAfterRejection(error)
    if (state.resolutionFact(request, confirmed)) { await this.mutate(next => state.acceptResolution(next, confirmed)); return }
    const status = (error as { status?: number })?.status
    if (status && status >= 400 && status < 500 && status !== 401 && status !== 403) {
      await this.mutate(next => { if (next.pendingResolution) next.pendingResolution.rejected = true })
      throw new state.SyncStateConflict('루틴 또는 승인 상태가 바뀌어 적용하지 않았습니다. 현재 값을 확인하고 다시 명시적으로 선택해 주세요.')
    }
    throw error ?? new state.SyncStateConflict()
  }
  private async pump(check: boolean) {
    let server: Session | undefined
    let refreshAfterSave = false
    if (hasPendingWorkoutSave(this.access.read())) this.access.status('SENDING')
    if (this.access.read()?.finish?.ack) { await this.detailAfterAck(); return }
    if (check) {
      server = await this.detail()
      if (server.status !== 'ACTIVE') return
      const w = this.document()
      if (w.finish && (BigInt(server.localRevision) < BigInt(w.serverRevision) || BigInt(server.version) < BigInt(w.serverVersion))) throw new state.SyncStateConflict()
      if (w.finish && BigInt(server.localRevision) > BigInt(w.serverRevision) && server.localRevision !== w.pendingSnapshot?.request.localRevision) {
        throw new state.SyncStateConflict()
      }
      await this.mutate(w => state.observeServer(w, server!))
    }
    while (this.current()) {
      let w = this.document()
      if (w.pendingResolution && !w.pendingResolution.rejected) {
        this.access.status('SENDING'); await this.sendResolution(server); server = undefined; continue
      }
      if (w.finish && (!w.pendingSnapshot || w.pendingSnapshot.rejected)) {
        // A rejected PUT can only be followed by FINISH from the last confirmed server revision.
        if (w.pendingSnapshot?.rejected && !server) await this.detail()
        if (!w.finish.request) await this.mutate(state.sealFinish)
        await this.sendFinish(); return
      }
      if (w.pendingSnapshot?.rejected && w.localRevision === w.pendingSnapshot.request.localRevision) throw new state.SyncStateConflict('서버가 입력을 거절했습니다. 입력을 수정한 뒤 다시 확인해 주세요.')
      if (!w.pendingSnapshot || w.pendingSnapshot.rejected) {
        if (w.localRevision === w.serverRevision) {
          if (!refreshAfterSave) { this.display(); return }
          refreshAfterSave = false
          this.display()
          try {
            server = await this.detailAfterAck()
            await this.mutate(next => state.observeServer(next, server!))
          } catch (error) {
            if (!(error instanceof SessionReadError) || !transientFailure(error.cause)) throw error
            traceSync('workout.sync.failed', 'READBACK', error.cause)
            // The snapshot ACK is already durable. A failed read cannot suspend later writes.
          }
          continue
        }
        await this.mutate(state.sealSnapshot); w = this.document()
      }
      if (!w.pendingSnapshot) { this.display(); return }
      this.access.status('SENDING'); await this.sendSnapshot()
      server = undefined
      refreshAfterSave = true
    }
  }
  private async sendFinish() {
    const w = this.document(), fixed = w.finish
    const api = this.options.api
    if (!fixed?.requestJson || !api.finish) throw new state.SyncStateConflict()
    this.access.status('SENDING')
    const request = JSON.parse(fixed.requestJson) as FinishRequest
    for (let attempt = 0; attempt < 2; attempt++) {
      let ack
      try { ack = await api.finish(w, w.sessionId, request, this.abort.signal) }
      catch (error) {
        const conflict = (error as { status?: number }).status === 409
        if (!this.current() || !conflict && !transientFailure(error)) throw error
        if (!conflict) this.unknown(error)
        if (retryAt(error)) throw error
        const server = await this.checkAfterRejection(error)
        if (server.status !== 'ACTIVE') return
        if (conflict || attempt !== 0) throw error
        if (server.localRevision !== w.serverRevision || BigInt(server.version) < BigInt(w.serverVersion)) throw new state.SyncStateConflict()
        continue
      }
      await this.mutate(next => state.acceptFinish(next, ack))
      this.unconfirmed = undefined
      if (attempt > 0) traceSync('workout.sync.recovered', 'REPLAY')
      this.options.onSaved?.(ack)
      await this.detailAfterAck()
      return
    }
  }
  resolve = async (exerciseId: string, pendingIds: string[], decision: 'KEEP_CURRENT' | 'REAPPROVE', nextWeight: string) => {
    if (this.resolving) return false
    this.resolving = true
    try { return await this.resolveChoice(exerciseId, pendingIds, decision, nextWeight) } finally { this.resolving = false }
  }
  private async resolveChoice(exerciseId: string, pendingIds: string[], decision: 'KEEP_CURRENT' | 'REAPPROVE', nextWeight: string) {
    const initial = this.access.read()
    if (initial?.finish || initial?.initialPlan.routineId === null) return false
    await this.retry()
    if (!this.current() || this.suspended) return false
    const work = async () => {
      const w = this.document(), server = await this.detail()
      const routineId = w.initialPlan.routineId
      if (routineId === null) throw new state.SyncStateConflict()
      let routine: { version: string; approvedWeight: string } | null = null
      if (decision === 'REAPPROVE') {
        const original = w.initialPlan.weightExercises.find(x => x.sessionExerciseId === exerciseId)
        try {
          const r = await this.options.api.routine(w, routineId, this.abort.signal)
          const placement = r.weightPlacements.find(x => x.id === original?.sourcePlacementId && !x.deletedAt)
          if (placement) routine = { version: r.version, approvedWeight: placement.approvedWeightKg }
        } catch (error) { if ((error as { status?: number }).status !== 404) throw error }
      }
      await this.mutate(next => {
        // Validate against the document in the serialized transaction, including edits queued during GET.
        const request = state.makeResolution(next, server, exerciseId, pendingIds, decision, nextWeight, routine, Date.now())
        next.pendingResolution = { request, requestJson: JSON.stringify(request), workingBefore: structuredClone(next.weights[exerciseId]) }
      })
      this.access.status('SENDING'); await this.sendResolution(server)
    }
    // Reserve the same network slot used by snapshots while the user's choice is prepared.
    if (this.running) return false
    const action = work().catch(error => this.failure(error))
    this.running = action; await action; if (this.running === action) this.running = null
    if (!this.suspended) this.request()
    return !this.suspended
  }
  async confirmForLogout(expected: string) {
    await this.running
    if (!this.current()) return false
    this.confirmingLogout = true
    try {
      await this.retry()
      if (!this.current() || this.suspended) return false
      const w = this.document()
      if (w.localRevision !== expected) return false
      if (w.finish?.ack?.acceptedLocalRevision === expected) return true
      const server = await this.detail()
      if (w.finish) return w.finish.request?.localRevision === expected && state.matchesFinish(w, server)
      return !hasPendingWorkoutSave(w) && server.localRevision === expected && w.serverRevision === expected
    } catch (error) {
      await this.failure(error)
      return false
    } finally { this.confirmingLogout = false }
  }

  stop() { this.stopped = true; this.abort.abort() }
  async settled() { await this.running }
}
