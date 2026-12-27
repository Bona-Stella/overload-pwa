import { withoutDisabledHeartRates } from "./average-bpm.ts"
import type { Scope, Session, StartRequest } from './types.ts'
import { newId } from '../../id.ts'
import { withAppWrite, workoutDatabaseName, workoutDatabaseVersion } from '../../pwa/update-write-lock.ts'
import { counter, object, sameSealedWorkout, session, sessionSourceChanged, uuid, instant } from './validation.ts'
import type { LocalKey, LocalWorkout } from '../workout-local/types.ts'
import { localKey } from '../workout-local/types.ts'
import { advancesLocalRevision, createLocalWorkout } from '../workout-local/model.ts'
import { confirmedWorkoutForUpdate, localWorkout } from '../workout-local/validation.ts'
import { matchesFinish } from '../workout-local/sync-state.ts'
import { hasPendingWorkoutSave } from '../workout-local/save-status.ts'
import { retiredWorkoutScope } from './workout-generation.ts'
import type { ClosedWrite } from './closed-model.ts'
import { offlinePermit } from '../workout-local/offline-access.ts'
import type { OfflinePermit } from '../workout-local/offline-access.ts'
import { recordDiagnostic } from '../../diagnostics/client.ts'
import type { DiagnosticReference } from '../../diagnostics/client.ts'

export type StartAttempt = Scope & { request: StartRequest; requestJson: string; deloadPeriodId?: string }
export type SessionCopy = Scope & { editorDeviceId: string; writerEpoch: string; sessionId: string; server: Session }
type SessionReference = Pick<Session, 'id' | 'userId' | 'dataGeneration' | 'status' | 'version' | 'editorDeviceId' | 'writerEpoch' | 'deletedAt'>
export type SessionCopyReference = Omit<SessionCopy, 'server'> & { server: SessionReference; writerInvalidated?: true; discardedEdit?: string }
export type UpdateRecoveryWork = { kind: 'workout' | 'start' | 'closed'; key: string[]; value: unknown }
export const localStoreErrorMessage = '이 기기에 저장하지 못했어요. 브라우저의 데이터 저장 설정과 남은 공간을 확인한 뒤 다시 시도해 주세요.'
export class LocalStoreError extends Error {
  readonly errorName?: string
  readonly occurredAt = new Date().toISOString()
  readonly diagnostic?: DiagnosticReference
  constructor(cause?: unknown, stage?: 'open' | 'upgrade' | 'transaction' | 'request' | 'cache' | 'blocked' | 'read' | 'write') {
    const errorName = object(cause) && typeof cause.name === 'string' ? cause.name : undefined
    const message = stage === 'blocked' ? '다른 탭에서 운동을 저장하고 있어요. 그 탭을 닫고 운동 정보를 다시 확인해 주세요.'
      : stage === 'cache' ? '이 기기에 저장된 운동의 계정 또는 편집 정보를 확인할 수 없어요. 운동 정보를 다시 확인해 주세요.'
      : errorName === 'QuotaExceededError' ? '이 기기의 저장 공간이 부족해 운동을 저장하지 못했어요.'
      : errorName === 'SecurityError' || errorName === 'NotAllowedError' || errorName === 'NotSupportedError'
        ? '브라우저가 데이터 저장을 허용하지 않았어요. 데이터 저장 설정을 확인해 주세요.'
      : errorName === 'VersionError' || errorName === 'NotFoundError' || stage === 'upgrade'
        ? '저장된 운동을 열지 못했어요. 앱을 최신 버전으로 다시 열어 주세요.'
      : stage ? '이 기기의 운동 저장소를 이용하지 못했어요. 운동 정보를 다시 확인해 주세요.'
      : localStoreErrorMessage
    super(message, { cause })
    this.name = 'LocalStoreError'
    this.errorName = errorName
    if (stage && stage !== 'request') this.diagnostic = recordDiagnostic('client.storage.failed', 'workout',
      errorName === 'QuotaExceededError' ? 'QUOTA' : stage === 'cache' ? 'RESTORE' : stage.toUpperCase(), undefined, cause)
  }
}
export class LocalWriteBlocked extends Error {
  constructor() { super('다른 창이나 기기에서 운동이 바뀌었어요. 운동을 다시 확인해 주세요.'); this.name = 'LocalWriteBlocked' }
}
const scopeKey = (scope: Scope) => [scope.userId, scope.dataGeneration]
const sessionKeys = (scope: Scope, id: string) => IDBKeyRange.bound([...scopeKey(scope), id], [...scopeKey(scope), id, []])
const request = <T>(value: IDBRequest<T>) => new Promise<T>((resolve, reject) => { value.onsuccess = () => resolve(value.result); value.onerror = () => reject(new LocalStoreError(value.error, 'request')) })
export function isAttempt(value: unknown, scope: Scope): value is StartAttempt {
  if (!object(value) || value.userId !== scope.userId || value.dataGeneration !== scope.dataGeneration || !object(value.request)) return false
  const r = value.request
  const source = r.routineId === undefined ? uuid(value.deloadPeriodId) && uuid(r.planId) && counter(r.expectedPlanVersion)
    : uuid(r.routineId) && value.deloadPeriodId === undefined && r.planId === undefined && r.expectedPlanVersion === undefined
  return uuid(r.id) && source && uuid(r.editorDeviceId) && r.dataGeneration === scope.dataGeneration && instant(r.startedAt)
    && typeof r.workoutDate === 'string' && typeof r.startedTimeZone === 'string' && value.requestJson === JSON.stringify(r)
}
/** A workout that ended before this device could save it. Null when its stored content cannot be read. */
export type KeptWorkout = { key: string[]; workout: LocalWorkout | null }

function copyReference(value: unknown, scope: Scope): value is SessionCopyReference {
  if (!object(value) || value.userId !== scope.userId || value.dataGeneration !== scope.dataGeneration || !object(value.server)) return false
  const { server } = value
  return server.userId === scope.userId && server.dataGeneration === scope.dataGeneration
    && uuid(server.id) && value.sessionId === server.id && uuid(server.editorDeviceId) && value.editorDeviceId === server.editorDeviceId
    && counter(server.writerEpoch) && value.writerEpoch === server.writerEpoch && counter(server.version)
    && (server.status === 'ACTIVE' || server.status === 'FINISHED' || server.status === 'AUTO_CLOSED')
    && (server.deletedAt === null || instant(server.deletedAt))
    && (value.discardedEdit === undefined || counter(value.discardedEdit))
}

function closedWriteForUpdate(value: unknown, key: IDBValidKey) {
  return object(value) && uuid(value.userId) && counter(value.dataGeneration) && uuid(value.sessionId)
    && JSON.stringify(key) === JSON.stringify(['closedWrite', value.userId, value.dataGeneration, value.sessionId])
    && (value.kind === 'records' || value.kind === 'delete' || value.kind === 'approval')
    && object(value.body) && value.body.dataGeneration === value.dataGeneration && counter(value.body.expectedVersion)
    && value.requestJson === JSON.stringify(value.body) && (value.status === 'CONFIRMED' || value.status === 'REVIEWED')
}

/** START recovery, server copies, and one complete local workout document per writer epoch. */
export class WorkoutStore {
  private connection: Promise<IDBDatabase> | null = null
  private readonly factory?: IDBFactory
  private readonly randomId: () => string
  private readonly databaseName: string
  constructor(factory?: IDBFactory, randomId = newId, databaseName = workoutDatabaseName) {
    this.factory = factory; this.randomId = randomId; this.databaseName = databaseName
  }
  private open(): Promise<IDBDatabase> {
    if (this.connection) return this.connection
    const forget = () => { if (this.connection === connection) this.connection = null }
    const connection = new Promise<IDBDatabase>((resolve, reject) => {
      const factory = this.factory ?? globalThis.indexedDB
      if (!factory) { reject(new LocalStoreError(new DOMException('IndexedDB is unavailable', 'NotSupportedError'), 'open')); return }
      const opening = factory.open(this.databaseName, workoutDatabaseVersion)
      let failed = false
      const rejectUpgrade = (error?: unknown) => {
        failed = true
        try { opening.transaction?.abort() } catch { /* transaction already aborted */ }
        reject(new LocalStoreError(error, 'upgrade'))
      }
      opening.onupgradeneeded = event => {
        try {
          const db = opening.result
          if (failed) { opening.transaction!.abort(); return }
          if (event.oldVersion !== 0) throw new LocalStoreError(undefined, 'upgrade')
          db.createObjectStore('meta')
          db.createObjectStore('startAttempts', { keyPath: ['userId', 'dataGeneration'] })
          db.createObjectStore('sessionCopies', { keyPath: ['userId', 'dataGeneration', 'sessionId', 'editorDeviceId', 'writerEpoch'] }).createIndex('scope', ['userId', 'dataGeneration'])
          db.createObjectStore('localWorkouts', { keyPath: ['userId', 'dataGeneration', 'sessionId', 'editorDeviceId', 'writerEpoch'] })
        } catch (error) {
          rejectUpgrade(error)
        }
      }
      opening.onerror = () => { failed = true; reject(new LocalStoreError(opening.error, 'open')) }
      opening.onblocked = () => { failed = true; reject(new LocalStoreError(undefined, 'blocked')) }
      opening.onsuccess = () => {
        const db = opening.result
        if (failed) { db.close(); return }
        db.onclose = forget
        db.onversionchange = () => { db.close(); forget() }
        resolve(db)
      }
    }).catch(error => { forget(); throw error instanceof LocalStoreError ? error : new LocalStoreError(error, 'open') })
    this.connection = connection
    return connection
  }
  private run<T>(stores: string[], mode: IDBTransactionMode, action: (tx: IDBTransaction) => Promise<T>): Promise<T> {
    const transact = () => this.transact(stores, mode, action)
    return mode === 'readonly' ? transact() : withAppWrite(transact, () => new LocalStoreError())
  }
  private async transact<T>(stores: string[], mode: IDBTransactionMode, action: (tx: IDBTransaction) => Promise<T>, signal?: AbortSignal): Promise<T> {
    try {
      const tx = (await this.open()).transaction(stores, mode)
      const abort = () => { try { tx.abort() } catch { /* already finished */ } }
      const outcome = new Promise<LocalStoreError | null>(resolve => {
        tx.oncomplete = () => resolve(null)
        tx.onabort = () => resolve(new LocalStoreError(tx.error, 'transaction'))
      })
      try {
        signal?.addEventListener('abort', abort, { once: true })
        if (signal?.aborted) throw new LocalWriteBlocked()
        const result = await action(tx)
        const failure = await outcome
        if (failure) throw failure
        return result
      } catch (error) {
        abort()
        await outcome
        throw error
      } finally { signal?.removeEventListener('abort', abort) }
    } catch (error) {
      if (error instanceof LocalStoreError && error.cause instanceof DOMException) {
        recordDiagnostic('client.storage.failed', 'workout', mode === 'readonly' ? 'READ' : 'WRITE', undefined, error.cause)
      }
      throw error instanceof LocalWriteBlocked || error instanceof LocalStoreError ? error : new LocalStoreError(error, 'transaction')
    }
  }
  private async checkGeneration(tx: IDBTransaction, scope: Scope) {
    const latest: unknown = await request(tx.objectStore('meta').get(['workoutGeneration', scope.userId]))
    if (latest === 'withdrawn' || retiredWorkoutScope(scope) || counter(latest) && BigInt(scope.dataGeneration) < BigInt(latest)) throw new LocalWriteBlocked()
  }
  discardEarlierGenerations(scope: Scope) {
    return this.discardAccountGenerations(scope.userId, scope.dataGeneration, scope.resetGeneration)
  }
  discardWithdrawnAccount(userId: string) {
    return this.discardAccountGenerations(userId)
  }
  /** The account continues on an older server backup. Every kept generation belongs to the history the server lost. */
  discardForRestoredServer(scope: Scope) {
    return this.run(['meta', 'startAttempts', 'sessionCopies', 'localWorkouts'], 'readwrite', async tx => {
      const meta = tx.objectStore('meta'), mark = ['workoutGeneration', scope.userId]
      if (await request(meta.get(mark)) === 'withdrawn') throw new LocalWriteBlocked()
      const range = (prefix: string[]) => IDBKeyRange.bound(prefix, [...prefix, []])
      for (const name of ['startAttempts', 'sessionCopies', 'localWorkouts']) await request(tx.objectStore(name).delete(range([scope.userId])))
      for (const kind of ['takeover', 'closedWrite', 'workoutConflict']) await request(meta.delete(range([kind, scope.userId])))
      const permit: unknown = await request(meta.get('offlineResume'))
      if (offlinePermit(permit) && permit.userId === scope.userId) await request(meta.delete('offlineResume'))
      await request(meta.put(scope.dataGeneration, mark))
    })
  }
  private discardAccountGenerations(userId: string, generation?: string, resetGeneration = generation) {
    return this.run(['meta', 'startAttempts', 'sessionCopies', 'localWorkouts'], 'readwrite', async tx => {
      const meta = tx.objectStore('meta'), mark = ['workoutGeneration', userId]
      const previous: unknown = await request(meta.get(mark))
      if (generation !== undefined && (previous === 'withdrawn' || retiredWorkoutScope({ userId, dataGeneration: generation })
        || counter(previous) && BigInt(previous) > BigInt(generation))) return
      const discard = (value: unknown) => resetGeneration === undefined || counter(value) && BigInt(value) < BigInt(resetGeneration)
      const range = (prefix: string[]) => IDBKeyRange.bound(prefix, [...prefix, []])
      await request(meta.put(generation ?? 'withdrawn', mark))
      for (const name of ['startAttempts', 'sessionCopies', 'localWorkouts']) {
        const store = tx.objectStore(name)
        for (const key of await request(store.getAllKeys(range([userId])))) {
          if (Array.isArray(key) && discard(key[1])) await request(store.delete(key))
        }
      }
      for (const kind of ['takeover', 'closedWrite', 'workoutConflict']) {
        for (const key of await request(meta.getAllKeys(range([kind, userId])))) {
          if (Array.isArray(key) && discard(key[2])) await request(meta.delete(key))
        }
      }
      const permit: unknown = await request(meta.get('offlineResume'))
      if (offlinePermit(permit) && permit.userId === userId && discard(permit.dataGeneration)) {
        await request(meta.delete('offlineResume'))
      }
    })
  }
  deviceId(checkWrite = false) {
    return this.run(checkWrite ? ['meta', 'startAttempts', 'sessionCopies', 'localWorkouts'] : ['meta'], 'readwrite', async tx => {
      const store = tx.objectStore('meta'), existing: unknown = await request(store.get('editorDeviceId'))
      const id = existing === undefined ? this.randomId() : existing
      if (!uuid(id)) throw new LocalStoreError(undefined, 'cache')
      if (existing === undefined || checkWrite) await request(store.put(id, 'editorDeviceId'))
      return id
    })
  }
  clearOfflinePermit(userId?: string) {
    return this.run(['meta'], 'readwrite', async tx => {
      const meta = tx.objectStore('meta')
      if (userId !== undefined) {
        const permit: unknown = await request(meta.get('offlineResume'))
        if (!offlinePermit(permit) || permit.userId !== userId) return
      }
      await request(meta.delete('offlineResume'))
    })
  }
  private async offlineDocument(tx: IDBTransaction, permit: OfflinePermit) {
    const device: unknown = await request(tx.objectStore('meta').get('editorDeviceId'))
    const workout: unknown = await request(tx.objectStore('localWorkouts').get(localKey(permit)))
    if (device !== permit.editorDeviceId || !localWorkout(workout) || withoutDisabledHeartRates(workout) !== workout || workout.finish?.ack) return null
    const latest = await this.latestSession(tx, permit, permit.sessionId)
    if (!session(latest) || latest.status !== 'ACTIVE' || latest.deletedAt || latest.userId !== permit.userId || latest.dataGeneration !== permit.dataGeneration
      || latest.editorDeviceId !== permit.editorDeviceId || latest.writerEpoch !== permit.writerEpoch || JSON.stringify(localKey(workout)) !== JSON.stringify(localKey(permit))
      || !sameSealedWorkout(latest, workout)) return null
    return { permit, workout, server: latest }
  }
  offlineSource() {
    return this.run(['meta', 'localWorkouts', 'sessionCopies'], 'readonly', async tx => {
      const permit: unknown = await request(tx.objectStore('meta').get('offlineResume'))
      return offlinePermit(permit) && !retiredWorkoutScope(permit) ? this.offlineDocument(tx, permit) : null
    })
  }
  saveOfflinePermit(permit: OfflinePermit, allowed: () => boolean) {
    return this.run(['meta', 'localWorkouts', 'sessionCopies'], 'readwrite', async tx => {
      if (!allowed()) return false
      await this.checkGeneration(tx, permit)
      if (!offlinePermit(permit)) throw new LocalWriteBlocked()
      if (!await this.offlineDocument(tx, permit)) {
        const latest = await this.latestSession(tx, permit, permit.sessionId)
        const workout: unknown = await request(tx.objectStore('localWorkouts').get(localKey(permit)))
        // FINISH can commit before a queued admission sees the new workspace state.
        if (!allowed() || session(latest) && (latest.status !== 'ACTIVE' || latest.deletedAt)
          || localWorkout(workout) && workout.finish?.ack) return false
        throw new LocalWriteBlocked()
      }
      if (!allowed()) return false
      await request(tx.objectStore('meta').put(permit, 'offlineResume'))
      if (!allowed()) throw new LocalWriteBlocked()
      return true
    })
  }
  attempt(scope: Scope) {
    return this.run(['startAttempts'], 'readonly', async tx => {
      const value: unknown = await request(tx.objectStore('startAttempts').get(scopeKey(scope)))
      if (value === undefined) return null
      if (!isAttempt(value, scope)) throw new LocalStoreError()
      return value
    })
  }
  prepareStart(scope: Scope, body: StartRequest, deloadPeriodId?: string) {
    return this.run(['startAttempts', 'meta'], 'readwrite', async tx => {
      await this.checkGeneration(tx, scope)
      const store = tx.objectStore('startAttempts'), existing: unknown = await request(store.get(scopeKey(scope)))
      if (existing !== undefined) { if (!isAttempt(existing, scope)) throw new LocalStoreError(); return existing }
      const value = { ...scope, request: body, requestJson: JSON.stringify(body), ...(deloadPeriodId ? { deloadPeriodId } : {}) }
      if (!uuid(scope.userId) || !counter(scope.dataGeneration) || !isAttempt(value, scope)) throw new LocalStoreError()
      await request(store.add(value)); return value
    })
  }
  rejectStart(scope: Scope, requestJson: string) {
    return this.run(['startAttempts'], 'readwrite', async tx => {
      const attempts = tx.objectStore('startAttempts'), key = scopeKey(scope)
      const attempt: unknown = await request(attempts.get(key))
      if (!isAttempt(attempt, scope) || attempt.requestJson !== requestJson) return false
      await request(attempts.delete(key))
      return true
    })
  }
  saveSession(scope: Scope, value: Session, attemptId?: string) {
    if (!session(value) || value.userId !== scope.userId || value.dataGeneration !== scope.dataGeneration) return Promise.reject(new LocalStoreError())
    return this.run(['sessionCopies', 'localWorkouts', 'startAttempts', 'meta'], 'readwrite', async tx => {
      await this.checkGeneration(tx, scope)
      const prior = await this.latestCopy(tx, scope, value.id), latest = prior?.server
      if (latest && BigInt(latest.version) > BigInt(value.version)) return false
      const active = value.status === 'ACTIVE' && !value.deletedAt
      if (latest && (BigInt(value.writerEpoch) < BigInt(latest.writerEpoch)
        || value.writerEpoch === latest.writerEpoch && value.editorDeviceId !== latest.editorDeviceId
        || active && (latest.status !== 'ACTIVE' || latest.deletedAt
          || prior?.writerInvalidated && value.writerEpoch === latest.writerEpoch))) return false
      if (prior) {
        const local: unknown = await request(tx.objectStore('localWorkouts').get(localKey(prior)))
        // Snapshot ACKs can advance the durable local version before the session copy is refreshed.
        if (object(local) && counter(local.serverVersion) && BigInt(value.version) < BigInt(local.serverVersion)) return false
      }
      if (session(latest) && sessionSourceChanged(latest, value)) return false
      await this.replaceSessionCopy(tx, value, active ? value : undefined,
        active && latest?.writerEpoch === value.writerEpoch ? prior?.discardedEdit : undefined)
      if (attemptId) {
        const attempts = tx.objectStore('startAttempts'), attempt: unknown = await request(attempts.get(scopeKey(scope)))
        if (isAttempt(attempt, scope) && attempt.request.id === attemptId) await request(attempts.delete(scopeKey(scope)))
      }
      const meta = tx.objectStore('meta'), takeoverKey = ['takeover', ...scopeKey(scope), value.id, value.editorDeviceId]
      if (active) {
        const pending: unknown = await request(meta.get(takeoverKey))
        if (object(pending) && object(pending.request) && counter(pending.request.expectedWriterEpoch)
          && BigInt(value.writerEpoch) > BigInt(pending.request.expectedWriterEpoch)) await request(meta.delete(takeoverKey))
      }
      return true
    })
  }

  // Quarantine the durable original in the same transaction that revokes its writer.
  // Neither offline admission nor the normal sender reads these keys.
  private async retireLocal(tx: IDBTransaction, key: IDBValidKey, reason: string, closed?: Session) {
    const store = tx.objectStore('localWorkouts')
    const original: unknown = await request(store.get(key))
    if (original === undefined) return
    if (!Array.isArray(key)) throw new LocalStoreError()
    const confirmed = localWorkout(original) && (!hasPendingWorkoutSave(original) ||
      !!closed && !!original.finish && matchesFinish(original, closed))
    if (!confirmed) {
      await request(tx.objectStore('meta').put({ reason, original }, ['workoutConflict', ...key]))
    }
    await request(store.delete(key))
  }
  keptWorkouts(scope: Scope): Promise<KeptWorkout[]> {
    return this.run(['meta'], 'readonly', async tx => {
      await this.checkGeneration(tx, scope)
      const meta = tx.objectStore('meta'), prefix = ['workoutConflict', ...scopeKey(scope)], range = IDBKeyRange.bound(prefix, [...prefix, []])
      const [keys, values]: [IDBValidKey[], unknown[]] = await Promise.all([request(meta.getAllKeys(range)), request(meta.getAll(range))])
      return keys.map((key, index) => {
        const value = values[index], original = object(value) ? value.original : undefined
        return { key: key as string[], workout: localWorkout(original) ? original : null }
      })
    })
  }
  deleteKeptWorkout(scope: Scope, key: string[]) {
    return this.run(['meta'], 'readwrite', async tx => {
      await this.checkGeneration(tx, scope)
      if (JSON.stringify(key.slice(0, 3)) !== JSON.stringify(['workoutConflict', ...scopeKey(scope)])) throw new LocalStoreError()
      await request(tx.objectStore('meta').delete(key))
    })
  }
  private async replaceSessionCopy(tx: IDBTransaction, value: SessionReference, active?: Session, discardedEdit?: string, acknowledged?: LocalWorkout) {
    const { id, userId, dataGeneration, status, version, editorDeviceId, writerEpoch, deletedAt } = value
    const range = sessionKeys(value, id)
    const copies = tx.objectStore('sessionCopies'), workouts = tx.objectStore('localWorkouts'), meta = tx.objectStore('meta')
    const keep = (candidate: IDBValidKey) => Array.isArray(candidate) && candidate[3] === editorDeviceId && candidate[4] === writerEpoch
    // Keep a terminal fence in the same store as the active writer, without the exercise payload.
    await request(copies.delete(range))
    const server = active ?? { id, userId, dataGeneration, status, version, editorDeviceId, writerEpoch, deletedAt }
    await request(copies.put({ userId, dataGeneration, sessionId: id, editorDeviceId, writerEpoch, server,
      ...(discardedEdit === undefined ? {} : { discardedEdit }) } satisfies SessionCopyReference))
    if (deletedAt) {
      const prefix = ['workoutConflict', userId, dataGeneration, id]
      await request(meta.delete(IDBKeyRange.bound(prefix, [...prefix, []])))
    }
    if (!active) {
      const prefix = ['takeover', userId, dataGeneration, id]
      await request(meta.delete(IDBKeyRange.bound(prefix, [...prefix, []])))
    }
    for (const old of await request(workouts.getAllKeys(range))) {
      if (active && keep(old)) continue
      if (deletedAt || acknowledged?.finish?.ack && keep(old)) await request(workouts.delete(old))
      else await this.retireLocal(tx, old, active ? 'EDITOR_OWNERSHIP_LOST' : status, session(value) ? value : undefined)
    }
    const permit: unknown = await request(meta.get('offlineResume'))
    if (offlinePermit(permit) && permit.userId === userId && permit.dataGeneration === dataGeneration
      && permit.sessionId === id && (!active || !keep(localKey(permit)))) await request(meta.delete('offlineResume'))
  }
  prepareTakeover(scope: Scope, sessionId: string, editorDeviceId: string, expectedWriterEpoch: string) {
    return this.run(['meta'], 'readwrite', async tx => {
      await this.checkGeneration(tx, scope)
      const store = tx.objectStore('meta'), key = ['takeover', ...scopeKey(scope), sessionId, editorDeviceId]
      const existing: unknown = await request(store.get(key))
      if (existing !== undefined && !(object(existing) && existing.rejectedAtEpoch === expectedWriterEpoch)) {
        if (!object(existing) || !object(existing.request) || existing.request.dataGeneration !== scope.dataGeneration || existing.request.editorDeviceId !== editorDeviceId
          || !counter(existing.request.expectedWriterEpoch) || existing.requestJson !== JSON.stringify(existing.request)) throw new LocalStoreError()
        return existing as { request: { dataGeneration: string; editorDeviceId: string; expectedWriterEpoch: string }; requestJson: string }
      }
      const body = { dataGeneration: scope.dataGeneration, editorDeviceId, expectedWriterEpoch }
      if (!uuid(sessionId) || !uuid(editorDeviceId) || !counter(expectedWriterEpoch)) throw new LocalStoreError()
      const value = { request: body, requestJson: JSON.stringify(body) }; await request(store.put(value, key)); return value
    })
  }
  rejectTakeover(scope: Scope, sessionId: string, editorDeviceId: string, requestJson: string, current: Session) {
    return this.run(['meta'], 'readwrite', async tx => {
      await this.checkGeneration(tx, scope)
      const store = tx.objectStore('meta'), key = ['takeover', ...scopeKey(scope), sessionId, editorDeviceId]
      const previous: unknown = await request(store.get(key))
      if (!object(previous) || !object(previous.request) || previous.requestJson !== requestJson || !counter(previous.request.expectedWriterEpoch)
        || current.userId !== scope.userId || current.dataGeneration !== scope.dataGeneration || current.id !== sessionId) throw new LocalWriteBlocked()
      const expected = BigInt(previous.request.expectedWriterEpoch), actual = BigInt(current.writerEpoch)
      if (actual > expected && (actual !== expected + 1n || current.editorDeviceId !== editorDeviceId)) {
        await request(store.put({ ...previous, rejectedAtEpoch: current.writerEpoch }, key))
      }
    })
  }
  copies(scope: Scope) {
    return this.run(['sessionCopies'], 'readonly', async tx => {
      const values: unknown[] = await request(tx.objectStore('sessionCopies').index('scope').getAll(scopeKey(scope)))
      if (!values.every(value => copyReference(value, scope))) throw new LocalStoreError(undefined, 'cache')
      return values
    })
  }
  pendingLocalWorkouts(scope: Scope) {
    return this.run(['localWorkouts'], 'readonly', async tx => {
      const prefix = scopeKey(scope)
      const values: unknown[] = await request(tx.objectStore('localWorkouts').getAll(IDBKeyRange.bound(prefix, [...prefix, []])))
      const pending = values.filter(value => !confirmedWorkoutForUpdate(value))
      if (!pending.every(localWorkout) || values.some(value => !object(value) || value.userId !== scope.userId || value.dataGeneration !== scope.dataGeneration)) {
        throw new LocalStoreError(undefined, 'cache')
      }
      return pending.filter(hasPendingWorkoutSave)
    })
  }
  hasPendingWorkoutWrites(scope: Scope) {
    return this.run(['localWorkouts', 'meta'], 'readonly', async tx => {
      const account = scopeKey(scope)
      const range = (prefix: string[]) => IDBKeyRange.bound(prefix, [...prefix, []])
      const [workouts, writes]: [unknown[], unknown[]] = await Promise.all([
        request(tx.objectStore('localWorkouts').getAll(range(account))),
        request(tx.objectStore('meta').getAll(range(['closedWrite', ...account]))),
      ])
      const pending = workouts.filter(value => !confirmedWorkoutForUpdate(value))
      if (!pending.every(localWorkout) || !writes.every(object)
        || workouts.some(workout => !object(workout) || workout.userId !== scope.userId || workout.dataGeneration !== scope.dataGeneration)
        || writes.some(write => write.userId !== scope.userId || write.dataGeneration !== scope.dataGeneration
          || !['PENDING', 'CONFIRMED', 'REVIEWED'].includes(String(write.status)))) throw new LocalStoreError()
      return pending.some(hasPendingWorkoutSave) || writes.some(write => write.status === 'PENDING')
    })
  }
  async hasProtectedUpdateData() {
    const factory = this.factory ?? globalThis.indexedDB
    if (!factory) throw new LocalStoreError()
    const db = await new Promise<IDBDatabase | null>((resolve, reject) => {
      const opening = factory.open(this.databaseName)
      let absent = false
      opening.onupgradeneeded = () => { absent = true; opening.transaction?.abort() }
      opening.onerror = () => absent ? resolve(null) : reject(new LocalStoreError(opening.error, 'open'))
      opening.onblocked = () => reject(new LocalStoreError(undefined, 'blocked'))
      opening.onsuccess = () => resolve(opening.result)
    })
    if (!db) return false
    try {
      const tx = db.transaction(['startAttempts', 'localWorkouts', 'meta'], 'readonly')
      const range = IDBKeyRange.bound(['closedWrite'], ['closedWrite', []])
      const meta = tx.objectStore('meta')
      const [attempts, workouts, writes, writeKeys]: [number, unknown[], unknown[], IDBValidKey[]] = await Promise.all([
        request(tx.objectStore('startAttempts').count()),
        request(tx.objectStore('localWorkouts').getAll()),
        request(meta.getAll(range)),
        request(meta.getAllKeys(range)),
      ])
      if (attempts || writes.some(write => object(write) && write.status === 'PENDING')
        || workouts.some(workout => object(workout) && (workout.syncState === 'UNSENT' || workout.syncState === 'UNKNOWN'
          || workout.pendingSnapshot != null || workout.pendingResolution != null
          || object(workout.finish) && workout.finish.ack == null))) return true
      if (!workouts.every(confirmedWorkoutForUpdate)
        || !writes.every((write, index) => closedWriteForUpdate(write, writeKeys[index]))) throw new LocalStoreError(undefined, 'cache')
      return false
    } finally { db.close() }
  }

  canResumeAfterRequiredUpdate(scope: Scope, deviceId: string, active: Session | null, observedEdit?: string) {
    return this.run(['startAttempts', 'localWorkouts', 'sessionCopies', 'meta'], 'readonly', async tx => {
      await this.checkGeneration(tx, scope)
      const meta = tx.objectStore('meta')
      const range = IDBKeyRange.bound(['closedWrite'], ['closedWrite', []])
      const [starts, workouts, writes, keys, device]: [unknown[], unknown[], unknown[], IDBValidKey[], unknown] = await Promise.all([
        request(tx.objectStore('startAttempts').getAll()),
        request(tx.objectStore('localWorkouts').getAll()),
        request(meta.getAll(range)),
        request(meta.getAllKeys(range)),
        request(meta.get('editorDeviceId')),
      ])
      if (device !== deviceId || !uuid(deviceId) || starts.length > 1
        || !starts.every(value => isAttempt(value, scope) && value.request.editorDeviceId === deviceId
          && (!active || active.id === value.request.id))
        || !writes.every((value, index) => closedWriteForUpdate(value, keys[index]))) return false
      const pending = workouts.filter(value => !confirmedWorkoutForUpdate(value))
      if (!pending.length) return observedEdit === undefined
      if (pending.length !== 1 || !active || active.status !== 'ACTIVE' || active.deletedAt || active.editorDeviceId !== deviceId) return false
      const [workout] = pending
      if (!localWorkout(workout) || withoutDisabledHeartRates(workout) !== workout || workout.finish?.ack
        || workout.userId !== scope.userId || workout.dataGeneration !== scope.dataGeneration
        || workout.sessionId !== active.id || workout.editorDeviceId !== deviceId || workout.writerEpoch !== active.writerEpoch
        || observedEdit !== undefined && workout.editVersion !== observedEdit || !sameSealedWorkout(workout, active)
        || BigInt(active.version) < BigInt(workout.serverVersion)) return false
      const bound = workout.finish?.request?.localRevision ?? (workout.pendingSnapshot && !workout.pendingSnapshot.rejected
        ? workout.pendingSnapshot.request.localRevision : workout.serverRevision)
      const copy = await this.latestCopy(tx, scope, active.id)
      return !!copy && !copy.writerInvalidated && session(copy.server) && copy.server.status === 'ACTIVE'
        && copy.server.editorDeviceId === deviceId && copy.server.writerEpoch === active.writerEpoch
        && BigInt(active.localRevision) <= BigInt(bound)
    })
  }
  private async updateRecoveryWork(tx: IDBTransaction, scope: Scope, deviceId: string, active: Session | null): Promise<UpdateRecoveryWork | null> {
    await this.checkGeneration(tx, scope)
    const starts = tx.objectStore('startAttempts'), local = tx.objectStore('localWorkouts'), meta = tx.objectStore('meta')
    const range = IDBKeyRange.bound(['closedWrite'], ['closedWrite', []])
    const [startWrites, workouts, keys, records, recordKeys, storedDevice] = await Promise.all([
      request(starts.getAll()), request(local.getAll()), request(local.getAllKeys()),
      request(meta.getAll(range)), request(meta.getAllKeys(range)), request(meta.get('editorDeviceId')),
    ])
    if (storedDevice !== deviceId || !uuid(deviceId)) return null
    const pending = workouts.map((value, index) => ({ key: keys[index], value })).filter(work => !confirmedWorkoutForUpdate(work.value))
    const closed = records.map((value, index) => ({ key: recordKeys[index], value })).filter(work => !closedWriteForUpdate(work.value, work.key))
    if (startWrites.length + pending.length + closed.length !== 1) return null
    const [start] = startWrites
    if (isAttempt(start, scope) && start.request.editorDeviceId === deviceId) return { kind: 'start', key: scopeKey(scope), value: start }
    if (active && !active.deletedAt && active.editorDeviceId === deviceId && active.status === 'ACTIVE' && pending.length) {
      const [{ key, value }] = pending
      const id = localKey({ ...scope, sessionId: active.id, editorDeviceId: deviceId, writerEpoch: active.writerEpoch })
      const copy = await this.latestCopy(tx, scope, active.id)
      if (JSON.stringify(key) === JSON.stringify(id) && object(value) && counter(value.editVersion) && session(copy?.server)
        && !copy.writerInvalidated && copy.server.status === 'ACTIVE' && copy.server.editorDeviceId === deviceId
        && copy.server.writerEpoch === active.writerEpoch && copy.server.version === active.version) return { kind: 'workout', key: id, value }
    }
    if (closed.length) {
      const [{ key, value }] = closed
      if (object(value) && value.status === 'PENDING' && uuid(value.sessionId)
        && closedWriteForUpdate({ ...value, status: 'REVIEWED' }, key) && value.userId === scope.userId && value.dataGeneration === scope.dataGeneration) {
        return { kind: 'closed', key: ['closedWrite', ...scopeKey(scope), value.sessionId], value }
      }
    }
    return null
  }
  recoveryForRequiredUpdate(scope: Scope, deviceId: string, active: Session | null) {
    return this.run(['startAttempts', 'localWorkouts', 'sessionCopies', 'meta'], 'readonly', tx => this.updateRecoveryWork(tx, scope, deviceId, active))
  }
  workoutKeysForRequiredUpdate(scope: Scope, deviceId: string) {
    const prefix = scopeKey(scope)
    return this.run(['localWorkouts', 'meta'], 'readonly', async tx => {
      await this.checkGeneration(tx, scope)
      const keys = await request(tx.objectStore('localWorkouts').getAllKeys(IDBKeyRange.bound(prefix, [...prefix, []])))
      return keys.flatMap(key => Array.isArray(key) && key.length === 5 && uuid(key[2]) && key[3] === deviceId && counter(key[4])
        ? [{ ...scope, sessionId: key[2], editorDeviceId: deviceId, writerEpoch: key[4] }] : [])
    })
  }
  // The verified Worker holds the exclusive app-write lock while this one transaction runs.
  discardForRequiredUpdate(scope: Scope, deviceId: string, active: Session | null, expected: UpdateRecoveryWork, allowed: () => boolean, signal: AbortSignal) {
    return this.transact(['startAttempts', 'localWorkouts', 'sessionCopies', 'meta'], 'readwrite', async tx => {
      if (!allowed()) throw new LocalWriteBlocked()
      const work = await this.updateRecoveryWork(tx, scope, deviceId, active)
      if (!work || work.kind !== expected.kind || JSON.stringify(work.key) !== JSON.stringify(expected.key)
        || JSON.stringify(work.value) !== JSON.stringify(expected.value)) throw new LocalWriteBlocked()
      if (work.kind === 'workout') {
        const copies = tx.objectStore('sessionCopies'), copy: SessionCopyReference = await request(copies.get(work.key))
        if (!object(work.value) || !counter(work.value.editVersion)) throw new LocalWriteBlocked()
        await request(copies.put({ ...copy, discardedEdit: work.value.editVersion }))
        await request(tx.objectStore('localWorkouts').delete(work.key))
        const meta = tx.objectStore('meta'), permit: unknown = await request(meta.get('offlineResume'))
        if (offlinePermit(permit) && IDBKeyRange.only(work.key).includes(localKey(permit))) await request(meta.delete('offlineResume'))
      } else await request(tx.objectStore(work.kind === 'start' ? 'startAttempts' : 'meta').delete(work.key))
      if (!allowed()) throw new LocalWriteBlocked()
      return true
    }, signal)
  }
  async discardArchived(scope: Scope, copies: SessionCopyReference[]) {
    const latest = new Map<string, SessionReference>()
    for (const { sessionId, server } of copies) {
      if (server.userId !== scope.userId || server.dataGeneration !== scope.dataGeneration) continue
      const previous = latest.get(sessionId)
      if (!previous || BigInt(server.version) > BigInt(previous.version)) latest.set(sessionId, server)
    }
    const closed = [...latest.values()].filter(server => server.status !== 'ACTIVE' || server.deletedAt)
    if (!closed.length) return
    await this.run(['localWorkouts', 'sessionCopies', 'meta'], 'readwrite', async tx => {
      for (const server of closed) {
        const current = await this.latestSession(tx, scope, server.id)
        if (current && (current.status !== 'ACTIVE' || current.deletedAt)
          && (session(current) || await request(tx.objectStore('localWorkouts').count(sessionKeys(scope, current.id))))) {
          await this.replaceSessionCopy(tx, current)
        }
      }
    })
  }
  readLocal(key: LocalKey) {
    return this.run(['localWorkouts'], 'readonly', async tx => {
      const value: unknown = await request(tx.objectStore('localWorkouts').get(localKey(key)))
      if (value === undefined) return null
      if (!localWorkout(value) || withoutDisabledHeartRates(value) !== value
        || JSON.stringify(localKey(value)) !== JSON.stringify(localKey(key))) throw new LocalStoreError()
      return value
    })
  }
  discardLocal(key: LocalKey, reason = 'EDITOR_OWNERSHIP_LOST') {
    return this.run(['localWorkouts', 'sessionCopies', 'meta'], 'readwrite', async tx => {
      const id = localKey(key), copies = tx.objectStore('sessionCopies')
      const copy: SessionCopyReference | undefined = await request(copies.get(id))
      if (copy?.server.status === 'ACTIVE') {
        const { id: sessionId, userId, dataGeneration, status, version, editorDeviceId, writerEpoch, deletedAt } = copy.server
        await request(copies.put({ ...copy, writerInvalidated: true,
          server: { id: sessionId, userId, dataGeneration, status, version, editorDeviceId, writerEpoch, deletedAt } }))
      }
      if (reason === 'SESSION_DELETED') {
        await request(tx.objectStore('localWorkouts').delete(id))
        const prefix = ['workoutConflict', key.userId, key.dataGeneration, key.sessionId]
        await request(tx.objectStore('meta').delete(IDBKeyRange.bound(prefix, [...prefix, []])))
      } else await this.retireLocal(tx, id, reason)
      const meta = tx.objectStore('meta'), permit: unknown = await request(meta.get('offlineResume'))
      if (offlinePermit(permit) && IDBKeyRange.only(id).includes(localKey(permit))) await request(meta.delete('offlineResume'))
    })
  }
  closedWrite(scope: Scope, sessionId: string) {
    return this.run(['meta'], 'readonly', async tx => {
      const store = tx.objectStore('meta'), key = ['closedWrite', ...scopeKey(scope), sessionId]
      const value: unknown = await request(store.get(key))
      if (value === undefined) return null
      if (!object(value) || value.userId !== scope.userId || value.dataGeneration !== scope.dataGeneration || value.sessionId !== sessionId
        || !object(value.body) || value.body.dataGeneration !== scope.dataGeneration || !counter(value.body.expectedVersion) || value.requestJson !== JSON.stringify(value.body)) throw new LocalStoreError()
      if (!['records', 'delete', 'approval'].includes(String(value.kind)) || !['PENDING', 'CONFIRMED', 'REVIEWED'].includes(String(value.status))) throw new LocalStoreError()
      return value as ClosedWrite
    })
  }
  async pendingClosedWrites(scope: Scope) {
    const prefix = ['closedWrite', ...scopeKey(scope)]
    const keys = await this.run(['meta'], 'readonly', tx => request(tx.objectStore('meta').getAllKeys(IDBKeyRange.bound(prefix, [...prefix, []]))))
    const writes = await Promise.all(keys.map(key => {
      if (!Array.isArray(key) || !uuid(key[3]) || key.length !== 4) throw new LocalStoreError()
      return this.closedWrite(scope, key[3])
    }))
    return writes.filter((write): write is ClosedWrite => write?.status === 'PENDING')
  }
  saveClosedWrite(value: ClosedWrite, previous: ClosedWrite | null, canWrite: () => boolean) {
    return this.run(['meta'], 'readwrite', async tx => {
      await this.checkGeneration(tx, value)
      if (!canWrite()) throw new LocalWriteBlocked()
      const store = tx.objectStore('meta'), key = ['closedWrite', ...scopeKey(value), value.sessionId]
      const existing: unknown = await request(store.get(key))
      const acknowledged = previous && previous.status !== 'PENDING' && existing === undefined
      if (!acknowledged && JSON.stringify(existing ?? null) !== JSON.stringify(previous)
        || value.body.dataGeneration !== value.dataGeneration || value.requestJson !== JSON.stringify(value.body)) throw new LocalWriteBlocked()
      if (previous?.status === 'PENDING' && (previous.requestJson !== value.requestJson || previous.kind !== value.kind)) throw new LocalWriteBlocked()
      if (value.status === 'PENDING') await request(store.put(value, key))
      else await request(store.delete(key))
      if (!canWrite()) throw new LocalWriteBlocked()
    })
  }
  private async latestCopy(tx: IDBTransaction, scope: Scope, id: string) {
    const copies: unknown[] = await request(tx.objectStore('sessionCopies').getAll(sessionKeys(scope, id)))
    if (!copies.every(copy => copyReference(copy, scope))) throw new LocalStoreError(undefined, 'cache')
    return copies.reduce<SessionCopyReference | undefined>((latest, copy) =>
      !latest || BigInt(copy.server.version) > BigInt(latest.server.version) ? copy : latest, undefined)
  }
  private async latestSession(tx: IDBTransaction, scope: Scope, id: string) {
    return (await this.latestCopy(tx, scope, id))?.server
  }
  private async checkWriter(tx: IDBTransaction, key: LocalKey, revision: string) {
    await this.checkGeneration(tx, key)
    const copy = await this.latestCopy(tx, key, key.sessionId), latest = copy?.server
    if (!session(latest) || copy?.writerInvalidated || latest.status !== 'ACTIVE' || latest.deletedAt || latest.editorDeviceId !== key.editorDeviceId || latest.writerEpoch !== key.writerEpoch || BigInt(latest.localRevision) > BigInt(revision)) throw new LocalWriteBlocked()
    return { server: latest, discardedEdit: copy?.discardedEdit }
  }
  openLocal(server: Session, canWrite: () => boolean) {
    const key = { userId: server.userId, dataGeneration: server.dataGeneration, sessionId: server.id, editorDeviceId: server.editorDeviceId, writerEpoch: server.writerEpoch }
    return this.run(['localWorkouts', 'sessionCopies', 'meta'], 'readwrite', async tx => {
      if (!canWrite()) throw new LocalWriteBlocked()
      const id = localKey(key), store = tx.objectStore('localWorkouts'), previous: unknown = await request(store.get(id))
      if (localWorkout(previous)) {
        if (!sameSealedWorkout(previous, server)) throw new LocalWriteBlocked()
        await this.checkWriter(tx, key, previous.finish?.request?.localRevision ?? (previous.pendingSnapshot && !previous.pendingSnapshot.rejected ? previous.pendingSnapshot.request.localRevision : previous.serverRevision))
        return previous
      }
      if (previous !== undefined) throw new LocalWriteBlocked()
      const writer = await this.checkWriter(tx, key, server.localRevision)
      const value = createLocalWorkout(writer.discardedEdit === undefined ? server : writer.server)
      if (writer.discardedEdit !== undefined) value.editVersion = (BigInt(writer.discardedEdit) + 1n).toString()
      if (!canWrite() || !localWorkout(value)) throw new LocalWriteBlocked()
      await request(store.put(value))
      if (!canWrite()) throw new LocalWriteBlocked()
      return value
    })
  }
  saveLocal(value: LocalWorkout, expectedEditVersion: string, canWrite: () => boolean) {
    return this.persistLocal(value, expectedEditVersion, canWrite, false)
  }
  saveSyncLocal(value: LocalWorkout, expectedEditVersion: string, canWrite: () => boolean) {
    return this.persistLocal(value, expectedEditVersion, canWrite, true)
  }
  private persistLocal(value: LocalWorkout, expectedEditVersion: string, canWrite: () => boolean, sync: boolean) {
    if (!localWorkout(value) || withoutDisabledHeartRates(value) !== value) return Promise.reject(new LocalStoreError())
    return this.run(['localWorkouts', 'sessionCopies', 'meta'], 'readwrite', async tx => {
      if (!canWrite()) throw new LocalWriteBlocked()
      const store = tx.objectStore('localWorkouts'), previous: unknown = await request(store.get(localKey(value)))
      if (!localWorkout(previous) || previous.editVersion !== expectedEditVersion || BigInt(value.editVersion) !== BigInt(expectedEditVersion) + 1n
        || !sameSealedWorkout(previous, value)
        || !sync && !!previous.finish
        || previous.finish && (value.finish || previous.finish.ack) && (value.finish?.endedAt !== previous.finish.endedAt || JSON.stringify(value.finish?.snapshot) !== JSON.stringify(previous.finish.snapshot)
          || previous.finish.requestJson && value.finish?.requestJson !== previous.finish.requestJson)
        || !sync && (value.serverRevision !== previous.serverRevision || value.serverVersion !== previous.serverVersion
          || JSON.stringify(value.pendingSnapshot) !== JSON.stringify(previous.pendingSnapshot) || JSON.stringify(value.pendingResolution) !== JSON.stringify(previous.pendingResolution))) throw new LocalWriteBlocked()
      const meaningful = advancesLocalRevision(previous, value, !sync)
      if (BigInt(value.localRevision) !== BigInt(previous.localRevision) + (meaningful ? 1n : 0n)
        || meaningful && value.syncState === 'CLEAN') throw new LocalWriteBlocked()
      const bound = previous.finish?.request?.localRevision ?? (previous.pendingSnapshot && !previous.pendingSnapshot.rejected ? previous.pendingSnapshot.request.localRevision : previous.serverRevision)
      const writer = await this.checkWriter(tx, value, bound)
      if (BigInt(value.serverRevision) < BigInt(previous.serverRevision) || BigInt(value.serverVersion) < BigInt(previous.serverVersion) || BigInt(value.localRevision) < BigInt(value.serverRevision)) throw new LocalWriteBlocked()
      if (!canWrite()) throw new LocalWriteBlocked()
      const ack = sync ? value.finish?.ack : undefined
      if (ack) {
        if (ack.acceptedLocalRevision !== value.localRevision || value.serverRevision !== value.localRevision
          || BigInt(ack.currentVersion) < BigInt(writer.server.version)) throw new LocalWriteBlocked()
        // The ACK remains in the mounted editor for the summary GET. The transaction closes the durable writer.
        await this.replaceSessionCopy(tx, { id: value.sessionId, userId: value.userId, dataGeneration: value.dataGeneration,
          editorDeviceId: value.editorDeviceId, writerEpoch: value.writerEpoch, status: ack.status,
          version: ack.currentVersion, deletedAt: ack.deletedAt }, undefined, undefined, value)
      } else await request(store.put(value))
      if (!canWrite()) throw new LocalWriteBlocked()
    })
  }
  async close() {
    const connection = this.connection
    const db = await connection
    db?.close()
    if (this.connection === connection) this.connection = null
  }
}
