import { withoutAverageBpm } from "../workout-online/average-bpm.ts"
import { checkpointSessionClock, transitionSessionClock, workoutNow } from './session-clock.ts'
import { LocalStoreError, LocalWriteBlocked, WorkoutStore } from '../workout-online/storage.ts'
import type { Session } from '../workout-online/types.ts'
import { applyLocalChange, editDraft, emptyTimer } from './model.ts'
import { intendFinish } from './sync-state.ts'
import { acquireEditor } from './lock.ts'
import type { EditorLease } from './lock.ts'
import type { CardioTimer, LocalKey, LocalWorkout, SetDraft } from './types.ts'
import { WorkoutSynchronizer } from './sync.ts'
import type { CancelResult, SyncOptions, SyncStatus } from './sync.ts'
import { WorkoutActionError } from './action-error.ts'
import type { WorkoutActionFailure } from './action-error.ts'
import { recordDiagnostic } from '../../diagnostics/client.ts'
import { errorDetails } from '../../app/request-issue.ts'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import { updateWritesHeld } from '../../pwa/update-write-lock.ts'

type Store = Pick<WorkoutStore, 'openLocal' | 'readLocal' | 'saveLocal'> & Partial<Pick<WorkoutStore, 'saveSyncLocal' | 'saveSession' | 'discardLocal'>>
export type EditorState = { workout: LocalWorkout | null; writable: boolean; loading: boolean; pending: number; issue: string | null;
  openFailure?: { kind: 'lock' | 'conflict' | 'storage'; preserved: boolean } | null;
  drafts: Record<string, Partial<SetDraft>>; cardioDrafts: Record<string, Partial<CardioTimer>>; unsavedDrafts: boolean; syncStatus?: SyncStatus; syncIssue?: string | null;
  issueDetails?: ErrorDetailsData; syncDetails?: ErrorDetailsData; syncRetryAt?: number; lastSyncFailure?: ErrorDetailsData }
type DraftCollections = Pick<EditorState, 'drafts' | 'cardioDrafts'>
type DraftPatch = Partial<DraftCollections & Pick<EditorState, 'unsavedDrafts'>>
type DraftWrite = { queued?: DraftPatch; committed: () => DraftPatch | undefined }
type OnActionFailure = (failure: WorkoutActionFailure) => void
/** Serial local transactions. Completion UI only observes committed documents; the sender follows durable changes. */
export class LocalWorkoutController {
  private state: EditorState = { workout: null, writable: false, loading: true, pending: 0, issue: null, drafts: {}, cardioDrafts: {}, unsavedDrafts: false }
  private listeners = new Set<() => void>()
  private lease: EditorLease | null = null
  private stopped = false
  private tail: Promise<unknown> = Promise.resolve()
  private readonly store: Store
  private readonly authorized: () => boolean
  private readonly acquire: typeof acquireEditor
  private draftSerial = 0
  private holdingForLogout = false
  private generation = 0
  private opening: Promise<unknown> = Promise.resolve()
  private releasing: Promise<unknown> = Promise.resolve()
  private readonly syncOptions?: SyncOptions
  private localWriteFailed = false
  private synchronizer: WorkoutSynchronizer | null = null
  constructor(store: Store, authorized: () => boolean, acquire = acquireEditor, sync?: SyncOptions) { this.store = store; this.authorized = authorized; this.acquire = acquire; this.syncOptions = sync }
  getSnapshot = () => this.state
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  private set(patch: Partial<EditorState>) { if (this.stopped) return; this.state = { ...this.state, ...patch }; this.listeners.forEach(fn => fn()) }
  private allowed = () => !this.stopped && !!this.lease?.held() && this.authorized()
  private releaseEditor() {
    const lease = this.lease
    this.lease = null
    if (lease) this.releasing = Promise.resolve(lease.release())
    return this.releasing
  }
  async open(server: Session, syncOnOpen = true) {
    const generation = ++this.generation
    this.stopped = false
    this.synchronizer?.stop()
    this.synchronizer = null
    void this.releaseEditor()
    this.set({ loading: true, writable: false })
    const previousOpening = this.opening
    let opened!: () => void
    this.opening = new Promise<void>(resolve => { opened = resolve })
    const key: LocalKey = { userId: server.userId, dataGeneration: server.dataGeneration, sessionId: server.id, editorDeviceId: server.editorDeviceId, writerEpoch: server.writerEpoch }
    const current = () => generation === this.generation && !this.stopped
    const allowed = () => current() && this.allowed()
    try {
      await previousOpening
      await this.tail
      await this.releasing
      if (!current()) return
      const lease = await this.acquire(key)
      if (!current()) { await lease?.release(); return }
      this.lease = lease
      if (!allowed()) {
        await this.releaseEditor()
        const workout = await this.store.readLocal(key)
        if (current()) this.set({ workout, loading: false,
          issue: lease ? '편집 권한을 다시 확인해 주세요.' : '다른 탭이나 창에서 이 운동을 열고 있어요. 닫은 뒤 다시 확인해 주세요.',
          openFailure: { kind: lease ? 'conflict' : 'lock', preserved: !!workout } })
        return
      }
      let workout = await this.store.openLocal(server, allowed)
      // FINISH was sealed with its last clock checkpoint. Recovery must replay that durable intent as-is.
      if (!workout.finish && workout.clock?.visible) {
        // The recording opens even when the clock is far behind. The next action explains the clock instead.
        const openedAt = Math.max(Date.now(), Date.parse(workout.snapshot.timeline?.throughAt ?? workout.startedAt))
        const next = applyLocalChange(workout, w => {
          checkpointSessionClock(w, openedAt, false)
          if (w.clock) w.clock.visible = false
        }, true)
        await this.store.saveLocal(next, workout.editVersion, allowed)
        workout = next
      }
      if (!current()) return
      if (!allowed()) throw new LocalWriteBlocked()
      this.localWriteFailed = false
      this.set({ workout, loading: false, writable: true, issue: null, openFailure: null, issueDetails: undefined, syncIssue: null, syncStatus: undefined, syncDetails: undefined, syncRetryAt: undefined, lastSyncFailure: undefined })
      if (this.syncOptions && allowed()) {
        this.synchronizer = new WorkoutSynchronizer(this.syncOptions, {
          read: () => this.state.workout, allowed,
          mutate: fn => this.update(fn, true), saveServer: s => this.store.saveSession!(s, s),
          discardLocal: (value, reason) => this.store.discardLocal?.(value, reason),
          block: () => {
            if (!current()) return
            const released = this.releaseEditor()
            this.set({ writable: false })
            return released
          },
          status: (syncStatus, issue, syncDetails, syncRetryAt, lastSyncFailure) => {
            if (current()) this.set({ syncStatus, syncIssue: issue ?? null,
              ...(syncStatus !== 'SENDING' ? { syncDetails, syncRetryAt, lastSyncFailure } : {}), ...(syncStatus === 'OTHER' ? { writable: false } : {}) })
          },
        })
        if (syncOnOpen) void this.synchronizer.retry()
      }
    } catch (error) {
      if (!current()) return
      void this.releaseEditor()
      const preserved = !!await this.store.readLocal(key).catch(() => null)
      const message = error instanceof LocalStoreError || error instanceof LocalWriteBlocked ? error.message : new LocalStoreError().message
      if (current()) this.set({ loading: false, writable: false, issue: message, issueDetails: errorDetails(message, error, 'workout'),
        openFailure: { kind: error instanceof LocalWriteBlocked ? 'conflict' : 'storage', preserved } })
    }
    finally {
      opened()
    }
  }
  change = (transform: (workout: LocalWorkout, now: number) => void): Promise<boolean> => {
    return this.update(transform, false, Date.now())
  }
  private update(transform: (workout: LocalWorkout, now: number) => void, sync: boolean, at?: number, draft?: DraftWrite, onFailure?: OnActionFailure): Promise<boolean> {
    const blocked = () => {
      // The edit lock ended without this screen noticing. Read-only mode offers the check that takes it back.
      if (this.state.writable && !this.stopped && this.lease && !this.lease.held()) this.set({ writable: false })
      onFailure?.({ kind: 'blocked', message: '지금은 이 화면에서 기록할 수 없어요. 운동을 다시 확인해 주세요.' })
      return false
    }
    if (!this.allowed() || !this.state.writable || this.holdingForLogout && !sync) return Promise.resolve(blocked())
    const generation = this.generation
    const allowed = () => generation === this.generation && this.allowed()
    let counted = !onFailure
    if (counted) this.set({ pending: this.state.pending + 1, ...draft?.queued })
    const operation = this.tail.then(async () => {
      if (!allowed() || !this.state.workout || !this.state.writable || !sync && this.state.workout.finish) return blocked()
      const previous = this.state.workout, now = sync ? at ?? Date.now() : workoutNow(this.state.workout, at ?? Date.now())
      let next: LocalWorkout
      try {
        next = applyLocalChange(previous, w => {
          if (!sync) checkpointSessionClock(w, now)
          transform(w, now)
          if (!sync) transitionSessionClock(previous, w, now)
        }, !sync)
      } catch (error) {
        const message = error instanceof WorkoutActionError ? error.message : '현재 운동 상태를 확인한 뒤 다시 시도해 주세요.'
        if (draft) this.set({ issue: message })
        onFailure?.({ kind: 'action', message })
        return false
      }
      if (!counted) { counted = true; this.set({ pending: this.state.pending + 1 }) }
      try {
        if (sync) {
          if (!this.store.saveSyncLocal || !this.store.saveSession) throw new LocalStoreError()
          await this.store.saveSyncLocal(next, previous.editVersion, allowed)
        } else await this.store.saveLocal(next, previous.editVersion, allowed)
        if (!allowed()) return blocked()
        // A server ACK for an older set cannot repair a failed local edit.
        if (!sync) this.localWriteFailed = false
        this.set({ workout: next, ...(!this.localWriteFailed && { issue: null, issueDetails: undefined }), ...draft?.committed() })
        if (!sync && (next.localRevision !== previous.localRevision || !previous.finish && next.finish)) this.synchronizer?.request()
        return true
      } catch (error) {
        if (error instanceof LocalWriteBlocked) void this.releaseEditor()
        const message = error instanceof LocalWriteBlocked || error instanceof LocalStoreError ? error.message : new LocalStoreError().message
        if (!sync) this.localWriteFailed = true
        const diagnostic = sync ? undefined : recordDiagnostic('workout.sync.failed', 'workout', 'LOCAL')
        this.set({ issue: message, issueDetails: errorDetails(message, error, 'workout', diagnostic),
          ...(error instanceof LocalWriteBlocked ? { writable: false } : {}) })
        onFailure?.({ kind: 'storage', message })
        return false
      }
    }).finally(() => { if (counted) this.set({ pending: Math.max(0, this.state.pending - 1) }) })
    this.tail = operation; return operation
  }
  private saveDraft<K extends keyof DraftCollections>(collection: K, key: string, value: DraftCollections[K][string],
    transform: (workout: LocalWorkout) => void) {
    if (!this.allowed() || !this.state.writable || this.holdingForLogout || this.state.workout?.finish) return
    this.draftSerial++
    void this.update(transform, false, Date.now(), {
      queued: { [collection]: { ...this.state[collection], [key]: value }, unsavedDrafts: true },
      committed: () => {
        // An older commit must leave the newest optimistic value in place.
        if (this.state[collection][key] !== value) return
        const remaining = { ...this.state[collection] }
        delete remaining[key]
        const outstanding = { ...this.state, [collection]: remaining }
        const { drafts, cardioDrafts } = outstanding
        return { [collection]: remaining, unsavedDrafts: Object.keys(drafts).length + Object.keys(cardioDrafts).length > 0 }
      },
    })
  }
  draft(id: string, ordinal: number, patch: Partial<SetDraft>) {
    const key = `${id}:${ordinal}`
    const value = { ...this.state.drafts[key], ...patch }
    this.saveDraft('drafts', key, value, workout => editDraft(workout, id, ordinal, value))
  }
  cardioDraft(id: string, patch: Pick<Partial<CardioTimer>, 'distance' | 'distanceSource' | 'speed' | 'speedSource' | 'incline' | 'bpm' | 'bpmConfirmed' | 'correctedSeconds'>) {
    const value = withoutAverageBpm({ ...this.state.cardioDrafts[id], ...patch })
    this.saveDraft('cardioDrafts', id, value, workout => {
      workout.timers[id] = { ...(workout.timers[id] ?? emptyTimer()), ...value }
    })
  }
  async retryDrafts(at = Date.now()) {
    const drafts = { ...this.state.drafts }, cardioDrafts = { ...this.state.cardioDrafts }, serial = this.draftSerial
    return this.update(workout => {
      for (const [key, value] of Object.entries(drafts)) { const at = key.lastIndexOf(':'); editDraft(workout, key.slice(0, at), Number(key.slice(at + 1)), value) }
      for (const [id, value] of Object.entries(cardioDrafts)) workout.timers[id] = { ...(workout.timers[id] ?? emptyTimer()), ...value }
    }, false, at, {
      committed: () => this.draftSerial === serial ? { drafts: {}, cardioDrafts: {}, unsavedDrafts: false } : undefined,
    })
  }
  async complete(transform: (workout: LocalWorkout, now: number) => void, onFailure?: OnActionFailure) {
    // A failed draft must never silently complete using the older persisted input.
    await this.tail
    if (this.state.unsavedDrafts && !await this.retryDrafts()) {
      onFailure?.({ kind: 'storage', message: '입력한 값을 이 기기에 저장하지 못했어요. 저장 상태를 열어 다시 확인해 주세요.' })
      return false
    }
    return this.update(transform, false, Date.now(), undefined, onFailure)
  }
  observeWeightVisibility = (visible: boolean, now = Date.now()) => {
    const workout = this.state.workout
    if (!workout?.clock || updateWritesHeld()) return Promise.resolve(true)
    return this.update(w => { if (w.clock) w.clock.visible = visible }, false, now)
  }
  async settled() { await this.tail }
  flushDrafts = async (at?: number) => { await this.tail; return !this.state.unsavedDrafts || this.retryDrafts(at) }
  retrySync = () => this.holdingForLogout ? undefined : this.synchronizer?.retry()
  resumeSync = (authenticatedAgain = false) => this.holdingForLogout ? undefined : this.synchronizer?.retry(true, authenticatedAgain)
  canRetrySync = () => this.allowed() && !!this.synchronizer
  finish = async (now: number, onFailure?: OnActionFailure) => {
    if (this.holdingForLogout) return false
    if (this.state.workout?.finish) { await this.retrySync(); return false }
    if (!await this.flushDrafts(now)) {
      onFailure?.({ kind: 'storage', message: '입력한 값을 이 기기에 저장하지 못했어요. 저장 상태를 열어 다시 확인해 주세요.' })
      return false
    }
    const saved = await this.update((w, at) => intendFinish(w, at), false, now, undefined, onFailure)
    // A prior snapshot failure can suspend automatic sends. An explicit finish must restart reconciliation.
    if (saved) void this.synchronizer?.retry()
    return saved
  }
  cancelWorkout = async (): Promise<CancelResult> => {
    if (this.holdingForLogout || !this.allowed() || !this.state.writable || this.state.workout?.finish) return 'failed'
    await this.tail
    return await this.synchronizer?.cancelWorkout() ?? 'offline'
  }
  async syncSettled() { await this.synchronizer?.settled(); await this.tail }
  async holdForLogout(server: Session, synchronize: boolean, logout: () => Promise<boolean>) {
    if (this.holdingForLogout || !await this.flushDrafts() || this.holdingForLogout) return false
    this.holdingForLogout = true
    try {
      await this.tail
      const current = () => {
        const w = this.state.workout
        return this.allowed() && this.state.writable && !this.state.unsavedDrafts && !!w && w.userId === server.userId
          && w.dataGeneration === server.dataGeneration && w.sessionId === server.id
          && w.editorDeviceId === server.editorDeviceId && w.writerEpoch === server.writerEpoch
      }
      if (!current()) return false
      const revision = this.state.workout!.localRevision
      if (synchronize && !await this.synchronizer?.confirmForLogout(revision)) return false
      await this.tail
      if (!current() || this.state.workout!.localRevision !== revision) return false
      return await logout()
    } finally { this.holdingForLogout = false }
  }
  resolveApproval = (exerciseId: string, ids: string[], decision: 'KEEP_CURRENT' | 'REAPPROVE', nextWeight: string) => this.holdingForLogout ? undefined : this.synchronizer?.resolve(exerciseId, ids, decision, nextWeight)
  isStopped() { return this.stopped }
  stop() { this.stopped = true; this.generation++; this.synchronizer?.stop(); this.synchronizer = null; void this.releaseEditor() }
}
