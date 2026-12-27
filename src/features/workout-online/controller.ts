import type { ManufacturerPreferences } from './manufacturer-preferences.ts'
import { routineMatches } from './routine-match.ts'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { errorDetails, requestIssue, retryAt } from '../../app/request-issue.ts'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import { newId } from '../../id.ts'
import type { AuthController, AuthState } from '../auth/controller.ts'
import { WorkoutApi, WorkoutApiError } from './api.ts'
import { WorkoutStore, LocalStoreError } from './storage.ts'
import type { StartAttempt, SessionCopyReference } from './storage.ts'
import type { Scope, Session, Routine, RoutineList, CreateRoutine, UpdateRoutine, WorkoutSettingsResponse, WorkoutSettingsPatch, StartRequest, RoutineDeleteTarget } from './types.ts'
import { acquireEditor, supportsWorkoutEditing, usesReviewEditorLock } from '../workout-local/lock.ts'
import { retiredWorkoutScope } from './workout-generation.ts'
import { cacheWorkoutSettings, matchesWorkoutSettings } from './workout-settings.ts'
import { sessionSourceChanged } from './validation.ts'

export type WorkoutSettingsIssue = { message: string; conflict?: boolean; unconfirmed?: boolean; tone?: 'warning' | 'error' }
type Bootstrap = Awaited<ReturnType<WorkoutApi['bootstrap']>>['data']
type AuthSource = Pick<AuthController, 'getSnapshot' | 'subscribe'>
type Store = Pick<WorkoutStore, 'deviceId' | 'attempt' | 'prepareStart' | 'saveSession' | 'copies'> & Partial<Pick<WorkoutStore, 'prepareTakeover' | 'rejectTakeover' | 'rejectStart' | 'discardArchived'>>
type RoutineRefresh = { version: string; failed: boolean; retrying?: boolean }
export type OnlineState = { userId: string | null; scope: Scope | null; data: Bootstrap | null; selected: Routine | null;
  active: Session | null; detail: Session | null; deviceId: string | null; attempt: StartAttempt | null;
  routineRefreshes: ReadonlyMap<string, RoutineRefresh>;
  revalidatingScope?: boolean; readIssue?: boolean; issueCode?: string; startUnconfirmed?: boolean; routineSaveRejected?: boolean;
  issueDetails?: ErrorDetailsData; retryAt?: number;
  status: 'idle' | 'loading' | 'ready'; busy: boolean; localReady: boolean; localIssue?: string; copySaved: boolean; issue: string | null; notice: string; recordsRevision: number;
  // The part of recordsRevision that came from saving the open workout. It leaves past records unchanged.
  progressSaves: number; overviewRevision?: number; deletedRecords: ReadonlySet<string> }
const empty = (): OnlineState => ({ userId: null, scope: null, data: null, selected: null, active: null, detail: null, deviceId: null, attempt: null,
  routineRefreshes: new Map(), status: 'idle', busy: false, localReady: false, localIssue: undefined, copySaved: false, issue: null, notice: '', recordsRevision: 0, progressSaves: 0, deletedRecords: new Set() })
const eligible = (state: AuthState) => state.status === 'authenticated' && state.pending === null ? state.userId : null
export function onlineIssue(error: unknown): string {
  if (error instanceof LocalStoreError) return error.message
  const e = error as { code?: string; status?: number }
  if (e?.code === 'DATA_GENERATION_MISMATCH') return '운동 데이터가 변경됐어요. 로그인 상태와 운동 정보를 다시 확인해 주세요.'
  if (e?.code === 'WORKOUT_GENERATION_UNVERIFIED') return '서버의 운동 데이터가 이 기기에 남은 기록보다 이전 상태예요.'
  if (e?.status === 401 || e?.code === 'SESSION_CHANGED' || e?.code === 'OWNER_MISMATCH') return '로그인 상태를 다시 확인해 주세요.'
  if (e?.code === 'CSRF_INVALID') return '보안 확인이 만료됐어요. 다시 시도해 주세요.'
  if (e?.code === 'ACTIVE_SESSION_EXISTS') return '이미 진행 중인 운동이 있어요. 현재 운동을 확인해 주세요.'
  if (e?.code === 'ROUTINE_VERSION_CONFLICT') return '루틴이 변경됐어요. 최신 루틴을 확인해 주세요.'
  if (e?.code === 'START_EXPIRED') return '이전 시작 요청은 오래되어 취소했어요. 운동을 다시 시작해 주세요.'
  if (e?.code === 'CLOCK_CONTEXT_INVALID') return '기기의 날짜와 시간 설정을 확인해 주세요.'
  return requestIssue(error, '요청을 완료하지 못했어요. 현재 상태를 확인해 주세요.')
}
function takeoverBoundary(error: unknown) {
  const { code, status } = (error ?? {}) as { code?: string; status?: number }
  return status === 401 || ['DATA_GENERATION_MISMATCH', 'OWNER_MISMATCH', 'SESSION_CHANGED', 'AUTHENTICATION_REQUIRED'].includes(code ?? '')
}
// The server closes a workout after two quiet hours, so an older unanswered START has nothing left to resume.
const startLifetimeMs = 2 * 60 * 60 * 1000
/** The server looks the requested ID up before refusing a START, so its own refusal proves that nothing started. */
function refusedStart(error: unknown) {
  const { status = 0, code, stage } = (error ?? {}) as { status?: number; code?: string; stage?: string }
  return status >= 400 && status < 500 && ![401, 403, 408, 425, 426, 429].includes(status)
    && stage !== 'body' && stage !== 'timeout' && code !== undefined && !['REQUEST_FAILED', 'RESPONSE_INVALID'].includes(code)
}
export function startBody(scope: Scope, routineId: string, deviceId: string, id: string, now: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (type: string) => parts.find(x => x.type === type)!.value
  return { id, dataGeneration: scope.dataGeneration, routineId, editorDeviceId: deviceId, startedAt: now.toISOString(),
    workoutDate: `${part('year')}-${part('month')}-${part('day')}`, startedTimeZone: zone }
}
export type DeloadStartPlan = { periodId: string; planId: string; version: string; date: string; timeZone: string }
function matchesStartSource(session: Session, pending: StartAttempt) {
  const request = pending.request
  if ('routineId' in request) return session.initialPlan.routineId === request.routineId
  return session.initialPlan.routineId === null && session.deloadPeriodId === pending.deloadPeriodId
    && session.deloadPlanId === request.planId && session.initialPlan.routineVersion === request.expectedPlanVersion
}
function matchesStartFacts(session: Session, pending: StartAttempt, requireWriter = true) {
  const { request } = pending
  return session.id === request.id && (!requireWriter || !session.deletedAt && session.editorDeviceId === request.editorDeviceId)
    && matchesStartSource(session, pending) && Date.parse(session.startedAt) === Date.parse(request.startedAt)
    && session.workoutDate === request.workoutDate && session.startedTimeZone === request.startedTimeZone
}

/** Account-bound online management and explicit editor takeover. */
export class WorkoutOnlineController {
  private state = empty()
  private listeners = new Set<() => void>()
  private readonly api: WorkoutApi
  private readonly store: Store
  private auth: AuthSource | null = null
  private owner: string | null = null
  private sequence = 0
  private abort: AbortController | null = null
  private routineRead: AbortController | null = null
  private settingsRead: { scope: Scope; version: string; abort: AbortController; result: Promise<WorkoutSettingsIssue | null> } | null = null
  private needsRevalidation = false
  private readonly onBoundary?: () => void
  private readonly prepareGeneration?: (scope: Scope) => Promise<boolean>
  constructor(api: WorkoutApi, store: Store = new WorkoutStore(), onBoundary?: () => void, prepareGeneration?: (scope: Scope) => Promise<boolean>) {
    this.api = api; this.store = store; this.onBoundary = onBoundary; this.prepareGeneration = prepareGeneration
  }
  switchGeneration = async (scope: Scope, fromAnotherTab = false) => {
    if (this.owner !== scope.userId) return false
    const cleanup = fromAnotherTab ? undefined : this.prepareGeneration?.(scope)
    this.cancel()
    this.cancelRoutineRead()
    this.cancelSettingsRead()
    this.needsRevalidation = false
    this.set({ ...empty(), userId: this.owner })
    const cleaned = await cleanup
    if (this.owner === scope.userId) await this.refresh()
    return cleaned !== false
  }
  getSnapshot = () => this.state
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  private set(patch: Partial<OnlineState>) {
    const released = this.state.busy && patch.busy === false
    this.state = { ...this.state, ...(Object.hasOwn(patch, 'issue') ? { readIssue: false, issueCode: undefined, startUnconfirmed: undefined, routineSaveRejected: undefined, issueDetails: undefined, retryAt: undefined } : {}), ...patch }
    this.listeners.forEach(fn => fn())
    if (released) void this.refreshApprovedRoutines()
  }
  private cancel() { this.sequence++; this.abort?.abort(); this.abort = null }
  private cancelRoutineRead() { this.routineRead?.abort(); this.routineRead = null }
  private cancelSettingsRead() { this.settingsRead?.abort.abort(); this.settingsRead = null }
  connect(auth: AuthSource) {
    this.auth = auth
    let demoDevice: string | undefined
    const update = () => {
      const authState = auth.getSnapshot()
      if (this.settingsRead && (eligible(authState) !== this.owner || authState.accountOpen)) this.cancelSettingsRead()
      // Keep only this already admitted workout when authentication expires in memory.
      if (authState.localWorkoutUserId === this.owner && this.owner && this.state.detail?.status === 'ACTIVE') {
        this.cancel(); this.cancelRoutineRead(); this.needsRevalidation = true; this.set({ busy: false, status: 'ready' }); return
      }
      // Preserve mounted management drafts in memory during a transient outage. They stay hidden
      // until the same account revalidates. Logout, expiration and account switches clear the scope.
      if (authState.offlineNetworkFailure && this.owner && authState.localWorkoutUserId === this.owner && this.state.scope) {
        this.cancel(); this.cancelRoutineRead(); this.needsRevalidation = true; this.set({ busy: false }); return
      }
      const owner = authState.status === 'authenticated' && (authState.pending === null || authState.userId === this.owner) ? authState.userId : null
      const device = authState.publicDemoDeviceId
      const sameDevice = device === demoDevice
      demoDevice = device
      if (this.owner === owner && sameDevice) {
        if (this.needsRevalidation && eligible(authState)) { this.needsRevalidation = false; void this.refresh(true) }
        else if (eligible(authState)) void this.refreshApprovedRoutines()
        return
      }
      this.needsRevalidation = false
      this.cancel(); this.cancelRoutineRead(); this.owner = owner; this.state = empty(); this.set({ userId: owner })
      if (owner) void this.refresh()
    }
    const unsubscribe = auth.subscribe(update); update()
    return () => { unsubscribe(); this.cancel(); this.cancelRoutineRead(); this.cancelSettingsRead(); this.auth = null; this.owner = null; this.state = empty(); this.set({}) }
  }
  private context() {
    const userId = this.owner
    if (!userId || !this.auth || eligible(this.auth.getSnapshot()) !== userId || this.state.busy) return null
    this.cancel(); const sequence = this.sequence, abort = new AbortController(); this.abort = abort
    return { userId, signal: abort.signal, current: () => this.sequence === sequence && !abort.signal.aborted && this.owner === userId && !!this.auth && eligible(this.auth.getSnapshot()) === userId }
  }
  private failure(error: unknown, readIssue = false, outcome?: Pick<OnlineState, 'startUnconfirmed' | 'routineSaveRejected' | 'issueDetails'>) {
    const { code, status } = (error as { code?: string; status?: number } | null) ?? {}
    const issue = readIssue ? readFailure(error, onlineIssue(error)) : onlineIssue(error)
    if (!issue) return
    const issueDetails = errorDetails(issue, error, 'workout')
    if (code === 'DATA_GENERATION_MISMATCH' && this.prepareGeneration) {
      const previousScope = this.state.scope
      this.cancel()
      this.cancelRoutineRead()
      this.cancelSettingsRead()
      this.set({ ...empty(), userId: this.owner, issue, issueCode: code, issueDetails, status: 'ready' })
      if (previousScope) void this.refresh()
      return
    }
    if (['DATA_GENERATION_MISMATCH', 'OWNER_MISMATCH', 'SESSION_CHANGED', 'AUTHENTICATION_REQUIRED'].includes(code ?? '')) {
      this.cancelRoutineRead()
      this.cancelSettingsRead()
      this.onBoundary?.()
      this.set({ ...empty(), userId: this.owner, issue, issueCode: code, issueDetails, status: 'ready' }); return
    }
    this.set({ issue, issueCode: code, issueDetails, retryAt: retryAt(error), readIssue: readIssue && status !== 401 && status !== 403, ...outcome })
  }
  refresh = async (keepDraftScope = false, mode?: 'overview') => {
    const overviewOnly = mode === 'overview'
    const context = this.context(); if (!context) return
    this.cancelRoutineRead()
    const previous = this.state
    this.set({ userId: context.userId, status: 'loading', busy: true, localIssue: undefined, revalidatingScope: keepDraftScope && !!previous.scope })
    try {
      const { data, active } = await readWithDeadline(context.signal, async signal => {
        const existing = overviewOnly && previous.data ? previous.data : null
        const { data, active } = existing
          ? await Promise.all([this.api.routines(existing.scope, signal), this.api.active(existing.scope, signal)])
            .then(([{ routines }, { session }]) => ({ data: { ...existing, routines }, active: session }))
          : await this.api.bootstrap(context.userId, signal)
        if (previous.scope?.userId === data.scope.userId && previous.scope.dataGeneration === data.scope.dataGeneration) {
          this.routineListPatch(data.routines)
        }
        signal.throwIfAborted()
        if (context.current() && previous.scope && (previous.scope.userId !== data.scope.userId || previous.scope.dataGeneration !== data.scope.dataGeneration)) {
          this.cancelSettingsRead()
          this.set({ ...empty(), userId: context.userId, status: 'loading', busy: true })
        }
        if (!overviewOnly && context.current()) await this.prepareGeneration?.(data.scope)
        if (retiredWorkoutScope(data.scope)) throw new WorkoutApiError('REQUEST_SUPERSEDED')
        signal.throwIfAborted()
        return { data, active }
      })
      if (!context.current()) return
      const sameScope = previous.scope?.userId === data.scope.userId && previous.scope.dataGeneration === data.scope.dataGeneration
      if (sameScope && active && [previous.active, previous.detail].some(known => sessionSourceChanged(known, active))) {
        throw new WorkoutApiError('RESPONSE_INVALID')
      }
      const detail = active ?? (sameScope ? previous.detail : null)
      const copySaved = sameScope && previous.copySaved && previous.detail?.id === detail?.id
        && previous.detail?.writerEpoch === detail?.writerEpoch && previous.detail?.editorDeviceId === detail?.editorDeviceId
      const selected = sameScope && data.routines.some(r => r.id === previous.selected?.id && r.version === previous.selected.version) ? previous.selected : null
      const currentSettings = this.state.data?.settings
      if (sameScope && currentSettings && BigInt(currentSettings.version) > BigInt(data.settings.version)) {
        data.settings = currentSettings
      }
      const currentPreferences = this.state.data?.manufacturerPreferences
      if (sameScope && currentPreferences && BigInt(currentPreferences.version) > BigInt(data.manufacturerPreferences.version)) {
        data.manufacturerPreferences = currentPreferences
      }
      cacheWorkoutSettings(data.settings)
      this.set({ scope: sameScope ? previous.scope : data.scope, data, active, detail, copySaved: copySaved && !!active, selected, issue: null,
        routineRefreshes: this.remainingRoutineRefreshes(data.routines),
        recordsRevision: sameScope ? previous.recordsRevision + Number(!overviewOnly) : 0,
        progressSaves: sameScope ? previous.progressSaves : 0,
        overviewRevision: sameScope ? (previous.overviewRevision ?? 0) + Number(overviewOnly) : 0 })
      let deviceId: string | null = null, attempt: StartAttempt | null = null, copies: SessionCopyReference[] = []
      try {
        const localDeviceId = await this.store.deviceId(true)
        deviceId = this.auth?.getSnapshot().publicDemoDeviceId ?? localDeviceId
        attempt = await this.store.attempt(data.scope)
        if (attempt && this.auth?.getSnapshot().publicDemoDeviceId && attempt.request.editorDeviceId !== deviceId
          && await this.store.rejectStart?.(data.scope, attempt.requestJson)) attempt = null
        copies = await this.store.copies(data.scope)
        if (!context.current()) return
        await this.store.discardArchived?.(data.scope, copies)
        if (!context.current()) return
        this.set({ deviceId, attempt, localReady: true })
        if (active) {
          const confirmedAttempt = attempt && matchesStartFacts(active, attempt) ? attempt : null
          if (await this.store.saveSession(data.scope, active, confirmedAttempt?.request.id) === false) {
            if (context.current()) this.set({ active: sameScope ? previous.active : null, detail: sameScope ? previous.detail : null, copySaved: false })
            throw new WorkoutApiError('RESPONSE_INVALID')
          }
          if (context.current()) this.set({ copySaved: true, ...(confirmedAttempt ? { attempt: null } : {}) })
        }
        const unresolvedStart = this.state.attempt
        if (!overviewOnly && unresolvedStart && unresolvedStart.request.editorDeviceId === deviceId && unresolvedStart.request.id !== active?.id) {
          const started = await readWithDeadline(context.signal, signal => this.api.detail(data.scope, unresolvedStart.request.id, signal)).catch(() => null)
          if (context.current() && started && matchesStartFacts(started, unresolvedStart, false)
            && await this.store.saveSession(data.scope, started, unresolvedStart.request.id) && context.current()) {
            this.set({ attempt: null })
          }
        }
        // An empty ACTIVE lookup does not identify the terminal session. Check the exact
        // previous session even if another device has already started a different one.
        const unchecked = new Set(copies.filter(copy => copy.server.status === 'ACTIVE').map(copy => copy.sessionId))
        if (sameScope && previous.detail?.status === 'ACTIVE') unchecked.add(previous.detail.id)
        if (active) unchecked.delete(active.id)
        await Promise.all([...unchecked].map(async id => {
          const verified = await readWithDeadline(context.signal, signal => this.api.detail(data.scope, id, signal))
          if (!context.current() || await this.store.saveSession(data.scope, verified) === false) return
          if (context.current() && this.state.detail?.id === id) {
            this.observeSession(verified)
            this.set({ copySaved: true })
          }
        }))
      } catch (error) {
        if (!(error instanceof LocalStoreError)) throw error
        if (context.current()) this.set({ deviceId, attempt, localReady: false, localIssue: error.message, copySaved: false, issue: onlineIssue(error) })
      }
    } catch (error) {
      if (context.current()) {
        // Recovery after an outage must verify the prior scope before showing it again.
        if (overviewOnly && (error as { code?: string } | null)?.code === 'DATA_GENERATION_MISMATCH') {
          this.failure(error, true)
          if (context.current()) await this.refresh()
          return
        }
        if (keepDraftScope && previous.detail?.status !== 'ACTIVE') this.set({ ...empty(), userId: context.userId })
        if ((error as { code?: string } | null)?.code === 'WORKOUT_GENERATION_UNVERIFIED') {
          this.cancelSettingsRead()
          this.set({ ...empty(), userId: context.userId, status: 'ready', issue: onlineIssue(error), issueCode: 'WORKOUT_GENERATION_UNVERIFIED' })
        } else if ((error as { code?: string } | null)?.code === 'REQUEST_SUPERSEDED' && !previous.data) {
          this.failure(new WorkoutApiError('WORKOUT_GENERATION_UNVERIFIED'), true)
        } else this.failure(error, true)
      }
    }
    finally {
      if (context.current()) this.set({ status: 'ready', busy: false, revalidatingScope: false })
    }
  }
  private currentScope(scope: Scope) {
    return !retiredWorkoutScope(scope) && this.state.scope?.userId === scope.userId && this.state.scope.dataGeneration === scope.dataGeneration
      && !!this.auth && eligible(this.auth.getSnapshot()) === scope.userId && !this.needsRevalidation
  }
  private remainingRoutineRefreshes(routines: RoutineList['routines']) {
    return new Map([...this.state.routineRefreshes].filter(([id, refresh]) => {
      const routine = routines.find(r => r.id === id)
      return routine && BigInt(routine.version) < BigInt(refresh.version)
    }))
  }
  private routineListPatch(routines: RoutineList['routines']) {
    const data = this.state.data
    const known = new Map(data?.routines.map(routine => [routine.id, routine.version]))
    if (routines.some(routine => BigInt(routine.version) < BigInt(known.get(routine.id) ?? '0'))) throw new WorkoutApiError('RESPONSE_INVALID')
    return { data: data ? { ...data, routines } : null, routineRefreshes: this.remainingRoutineRefreshes(routines) }
  }
  observeRoutineApproval = (scope: Scope, routineId: string, version: string) => {
    const { data } = this.state
    if (!data || !this.currentScope(scope)) return
    const summary = data.routines.find(r => r.id === routineId)
    const pending = this.state.routineRefreshes.get(routineId)
    // V36 increases the routine version for each committed batch. An equal or newer
    // list already covers that batch, including confirmations delivered more than once.
    const confirmedVersion = BigInt(version)
    if (summary && BigInt(summary.version) >= confirmedVersion || pending && BigInt(pending.version) >= confirmedVersion) return
    this.cancelRoutineRead()
    this.set({
      routineRefreshes: new Map(this.state.routineRefreshes).set(routineId, { version, failed: false }),
      recordsRevision: this.state.recordsRevision + 1,
    })
    void this.refreshApprovedRoutines()
  }
  retryRoutineRefresh = (routineId: string) => {
    const refresh = this.state.routineRefreshes.get(routineId)
    if (!refresh?.failed) return
    this.set({ routineRefreshes: new Map(this.state.routineRefreshes).set(routineId, { ...refresh, failed: false, retrying: true }) })
    void this.refreshApprovedRoutines()
  }
  refreshRoutineList = async (scope: Scope, signal: AbortSignal) => {
    const context = this.currentScope(scope) ? this.context() : null
    if (!context) throw new WorkoutApiError('WRITE_CONFLICT', 409)
    this.cancelRoutineRead()
    this.set({ busy: true })
    try {
      const list = await this.api.routines(scope, AbortSignal.any([context.signal, signal]))
      if (!context.current() || !this.currentScope(scope) || signal.aborted) return
      this.set(this.routineListPatch(list.routines))
    } finally {
      if (context.current()) this.set({ busy: false })
    }
  }
  private async refreshApprovedRoutines() {
    const { scope, data } = this.state
    if (!scope || !data || !this.currentScope(scope) || this.state.busy || this.routineRead) return
    const pending = [...this.state.routineRefreshes].filter(([, refresh]) => !refresh.failed)
    if (!pending.length) return
    const request = new AbortController()
    this.routineRead = request
    const current = () => this.routineRead === request && this.currentScope(scope)
    const markFailed = (refreshes: ReadonlyMap<string, RoutineRefresh>) => {
      const next = new Map(refreshes)
      for (const [id, refresh] of pending) if (next.get(id) === refresh) next.set(id, { ...refresh, failed: true })
      return next
    }
    try {
      const list = await this.api.routines(scope, request.signal)
      if (!current()) return
      const patch = this.routineListPatch(list.routines)
      this.set({ ...patch, routineRefreshes: markFailed(patch.routineRefreshes) })
    } catch (error) {
      if (!current()) return
      const code = (error as { code?: string })?.code
      if (['DATA_GENERATION_MISMATCH', 'OWNER_MISMATCH', 'SESSION_CHANGED', 'AUTHENTICATION_REQUIRED'].includes(code ?? '')) this.failure(error)
      else this.set({ routineRefreshes: markFailed(this.state.routineRefreshes) })
    } finally {
      if (this.routineRead === request) {
        this.routineRead = null
        void this.refreshApprovedRoutines()
      }
    }
  }
  select = async (id: string) => {
    const scope = this.state.scope, context = this.context(); if (!scope || !context) return
    this.set({ busy: true, selected: null, issue: null, notice: '' })
    try { const value = await this.api.routine(scope, id, context.signal); if (context.current()) this.set({ selected: value }) }
    catch (error) { if (context.current()) this.failure(error) }
    finally { if (context.current()) this.set({ busy: false }) }
  }
  private acceptManufacturerPreferences(scope: Scope, value: ManufacturerPreferences) {
    const data = this.state.data
    if (this.state.scope !== scope || !data || data.manufacturerPreferences && BigInt(data.manufacturerPreferences.version) > BigInt(value.version)) return
    this.set({ data: { ...data, manufacturerPreferences: value } })
  }
  readManufacturerPreferences = async (scope: Scope, signal: AbortSignal) => {
    const value = await this.api.manufacturerPreferences(scope, signal)
    if (!signal.aborted) this.acceptManufacturerPreferences(scope, value)
    return this.state.scope === scope ? this.state.data?.manufacturerPreferences ?? value : value
  }
  saveManufacturerPreferences = async (scope: Scope, expectedVersion: string, useAll: boolean, selectedIds: string[], signal: AbortSignal) => {
    try {
      const value = await this.api.saveManufacturerPreferences(scope, expectedVersion, useAll, selectedIds, signal)
      if (!signal.aborted) this.acceptManufacturerPreferences(scope, value)
      return value
    } catch (error) {
      if (!signal.aborted && this.state.scope === scope) this.settingsBoundary(error)
      throw error
    }
  }
  private acceptWorkoutSettings(scope: Scope, settings: WorkoutSettingsResponse) {
    const data = this.state.data
    if (this.state.scope !== scope || !data || BigInt(data.settings.version) > BigInt(settings.version)) return
    cacheWorkoutSettings(settings)
    this.set({ data: { ...data, settings } })
  }

  // Only opportunistic tab and online reads can share a request. Editing and START need their own read.
  refreshWorkoutSettings = async (purpose: 'fresh' | 'background' = 'fresh'): Promise<WorkoutSettingsIssue | null> => {
    const { scope, data } = this.state, auth = this.auth
    const current = () => !!scope && this.state.scope === scope && auth === this.auth && !!auth
      && eligible(auth.getSnapshot()) === scope.userId && !this.needsRevalidation && !this.state.revalidatingScope
    if (!scope || !data || !current()) return { message: '현재 계정의 휴식 설정을 확인할 수 없어요.' }
    const share = purpose === 'background' && !auth?.getSnapshot().accountOpen
    const version = data.settings.version, pending = this.settingsRead
    if (share && pending?.scope === scope && pending.version === version) return pending.result
    if (share) this.cancelSettingsRead()
    const abort = new AbortController()
    const read = async () => {
      try {
        const settings = await readWithDeadline(abort.signal, signal => this.api.getWorkoutSettings(scope, signal), 10_000)
        if (current() && !abort.signal.aborted) { this.acceptWorkoutSettings(scope, settings); return null }
      } catch (error) {
        if (current() && !abort.signal.aborted) this.settingsBoundary(error)
      }
      return { message: '최신 휴식 설정을 불러오지 못했어요.' }
    }
    const result = read()
    if (!share) return result
    this.settingsRead = { scope, version, abort, result }
    try { return await result }
    finally {
      if (this.settingsRead?.result === result) this.settingsRead = null
    }
  }

  private settingsBoundary(error: unknown) {
    const { code, status } = (error as { code?: string; status?: number } | null) ?? {}
    if (status === 401 || ['DATA_GENERATION_MISMATCH', 'OWNER_MISMATCH', 'SESSION_CHANGED', 'AUTHENTICATION_REQUIRED'].includes(code ?? '')) {
      this.failure(status === 401 ? { code: 'AUTHENTICATION_REQUIRED', status } : error)
      return true
    }
    return false
  }

  requestWorkoutSettings = async (patch: WorkoutSettingsPatch | null): Promise<WorkoutSettingsIssue | WorkoutSettingsResponse | null> => {
    if (!patch) return await this.refreshWorkoutSettings() ?? this.state.data?.settings ?? { message: '최신 휴식 설정을 불러오지 못했어요.' }
    const { scope, data } = this.state
    const context = scope && data && this.context()
    if (!scope || !data || !context) return { message: '현재 휴식 설정을 확인할 수 없어요. 연결을 확인해 주세요.' }
    this.cancelSettingsRead()
    this.set({ busy: true })
    const interrupted = { unconfirmed: true, tone: 'warning' as const, message: '휴식 설정 저장 결과를 확인하지 못했어요.' }
    const conflict = { conflict: true, message: '휴식 설정이 변경됐어요. 최신 설정을 확인해 주세요.' }
    try {
      const settings = await this.api.patchWorkoutSettings(scope, patch, context.signal)
      if (!context.current()) return interrupted
      this.acceptWorkoutSettings(scope, settings)
      return null
    } catch (error) {
      if (!context.current() || this.settingsBoundary(error)) return interrupted
      const { code, status } = (error as { code?: string; status?: number } | null) ?? {}
      if (code === 'WRITE_CONFLICT') return conflict
      if (status && status < 500 && code !== 'RESPONSE_INVALID') return { message: '휴식 설정을 저장하지 못했어요.' }
      try {
        const latest = await readWithDeadline(context.signal, signal => this.api.getWorkoutSettings(scope, signal))
        if (!context.current()) return interrupted
        this.acceptWorkoutSettings(scope, latest)
        const current = this.state.data?.settings
        if (current && matchesWorkoutSettings(current, patch)) return null
        return latest.version === patch.expectedVersion ? interrupted : conflict
      } catch (readError) {
        if (context.current()) this.settingsBoundary(readError)
        return interrupted
      }
    } finally {
      if (context.current()) {
        // A read that began during the write cannot satisfy a post-write refresh.
        this.cancelSettingsRead()
        this.set({ busy: false })
      }
    }
  }
  showDetail = async (id: string): Promise<Session | null> => {
    const scope = this.state.scope, context = this.context(); if (!scope || !context) return null
    this.set({ busy: true, issue: null })
    try {
      const detail = await readWithDeadline(context.signal, signal => this.api.detail(scope, id, signal))
      if (!context.current()) return null
      const known = this.state.detail
      if ([known, this.state.active].some(value => value?.id === id
        && (BigInt(value.version) > BigInt(detail.version) || sessionSourceChanged(value, detail)))) {
        throw new WorkoutApiError('RESPONSE_INVALID')
      }
      if (await this.store.saveSession(scope, detail) === false) throw new WorkoutApiError('RESPONSE_INVALID')
      if (!context.current()) return null
      if (known?.id !== id || known.editorDeviceId !== detail.editorDeviceId || known.writerEpoch !== detail.writerEpoch) this.set({ copySaved: false })
      if (this.state.detail?.id === id) this.observeSession(detail)
      else this.set({ detail, active: detail.status === 'ACTIVE' ? detail : this.state.active?.id === detail.id ? null : this.state.active })
      const published = this.state.detail
      if (!context.current() || published?.id !== detail.id || published.version !== detail.version
        || published.editorDeviceId !== detail.editorDeviceId || published.writerEpoch !== detail.writerEpoch) return null
      this.set({ copySaved: true })
      return detail
    } catch (error) { if (context.current()) this.failure(error) }
    finally { if (context.current()) this.set({ busy: false }) }
    return null
  }
  // The server read that follows a finish reports the closed record through observeSession.
  observeWorkoutSave = (scope: Scope) => {
    if (this.currentScope(scope)) this.set({ recordsRevision: this.state.recordsRevision + 1, progressSaves: this.state.progressSaves + 1 })
  }
  observeSession = (detail: Session) => {
    const current = this.state.detail
    if (!current || !this.owner || detail.userId !== this.owner || detail.dataGeneration !== this.state.scope?.dataGeneration || detail.id !== current.id
      || BigInt(detail.version) < BigInt(current.version) || sessionSourceChanged(current, detail)) return
    const recordsChanged = detail.status !== 'ACTIVE' && (current.version !== detail.version || current.status !== detail.status || current.deletedAt !== detail.deletedAt)
    this.set({ detail, active: detail.status === 'ACTIVE' ? detail : this.state.active?.id === detail.id ? null : this.state.active,
      recordsRevision: this.state.recordsRevision + Number(recordsChanged) })
  }
  observeClosedRecord = (detail: Session, changed = false) => {
    if (detail.status === 'ACTIVE' || detail.userId !== this.state.scope?.userId || detail.dataGeneration !== this.state.scope?.dataGeneration
      || sessionSourceChanged(this.state.detail, detail) || sessionSourceChanged(this.state.active, detail)) return
    const revision = this.state.recordsRevision
    this.observeSession(detail)
    const deleted = !!detail.deletedAt && !this.state.deletedRecords.has(detail.id)
    if (deleted || changed && this.state.recordsRevision === revision) {
      this.set({ recordsRevision: this.state.recordsRevision + Number(this.state.recordsRevision === revision),
        deletedRecords: deleted ? new Set(this.state.deletedRecords).add(detail.id) : this.state.deletedRecords })
    }
  }
  invalidateScope = (error: unknown) => this.failure(error)
  takeover = async () => {
    const { scope, detail, deviceId } = this.state, context = this.context()
    if (!context || !scope || !detail || !deviceId || detail.editorDeviceId === deviceId || detail.status !== 'ACTIVE' || detail.deletedAt || !this.store.prepareTakeover) return
    const current = () => context.current() && this.state.scope === scope && this.state.detail?.id === detail.id && this.state.deviceId === deviceId
    const latest = (server: Session) => [this.state.detail, this.state.active].every(known =>
      known?.id !== server.id || !sessionSourceChanged(known, server) && (BigInt(known.version) < BigInt(server.version)
      || known.version === server.version && known.writerEpoch === server.writerEpoch
      && known.editorDeviceId === server.editorDeviceId && known.status === server.status && known.deletedAt === server.deletedAt))
    const unconfirmed = '기기 변경 결과를 확인하지 못했어요. 다시 시도해 주세요.'
    this.set({ busy: true, issue: null })
    let lease: Awaited<ReturnType<typeof acquireEditor>> = null
    let confirming = false
    try {
      lease = await acquireEditor({ ...scope, sessionId: detail.id, editorDeviceId: deviceId, writerEpoch: detail.writerEpoch })
      if (!current()) return
      const fixed = lease?.held() && await this.store.prepareTakeover(scope, detail.id, deviceId, detail.writerEpoch)
      if (!current()) return
      if (!fixed || !lease?.held()) return '다른 탭이나 창에서 이 운동을 열고 있어요. 닫은 뒤 다시 확인해 주세요.'
      const before = this.state.detail
      if (before?.status !== 'ACTIVE' || before.deletedAt) return
      if (before.writerEpoch !== detail.writerEpoch || before.editorDeviceId !== detail.editorDeviceId) {
        return '편집 기기가 바뀌었어요. 현재 상태를 확인하고 다시 선택해 주세요.'
      }
      const expectedEpoch = BigInt(fixed.request.expectedWriterEpoch)
      let server: Session
      try {
        server = await this.api.takeover(scope, detail.id, fixed.request, context.signal)
        if (server.status !== 'ACTIVE' || server.deletedAt || server.editorDeviceId !== deviceId || BigInt(server.writerEpoch) !== expectedEpoch + 1n) {
          throw new WorkoutApiError('RESPONSE_INVALID')
        }
      } catch (error) {
        if (!current()) return
        const { code, status } = (error ?? {}) as { code?: string; status?: number }
        if (takeoverBoundary(error) || status && status < 500 && !['NETWORK', 'TIMEOUT', 'RESPONSE_INVALID',
          'EDITOR_OWNERSHIP_LOST', 'SESSION_AUTO_CLOSED', 'SESSION_NOT_ACTIVE', 'SESSION_DELETED'].includes(code ?? '')) throw error
        confirming = true
        server = await this.api.detail(scope, detail.id, context.signal)
      }
      if (!current()) return
      if (!latest(server) || server.status === 'ACTIVE' && server.editorDeviceId === deviceId && BigInt(server.writerEpoch) <= expectedEpoch) return unconfirmed
      if (await this.store.saveSession(scope, server) === false) throw new WorkoutApiError('RESPONSE_INVALID')
      if (!current()) return
      if (confirming && server.status === 'ACTIVE' && !server.deletedAt && server.editorDeviceId !== deviceId) {
        await this.store.rejectTakeover?.(scope, detail.id, deviceId, fixed.requestJson, server)
      }
      // Release the takeover request's lock before publishing/mounting the new epoch editor.
      await lease.release(); lease = null
      if (!current() || !latest(server)) return
      this.observeSession(server)
      if (!current() || this.state.detail !== server) return
      this.set({ copySaved: true })
      if (server.status === 'ACTIVE' && !server.deletedAt && server.editorDeviceId !== deviceId) {
        return server.writerEpoch === detail.writerEpoch ? unconfirmed : '편집 기기가 바뀌었어요. 현재 상태를 확인하고 다시 선택해 주세요.'
      }
    } catch (error) {
      if (!current()) return
      if (takeoverBoundary(error)) { this.failure(error); return }
      if (error instanceof LocalStoreError) return error.message
      return confirming ? unconfirmed : onlineIssue(error)
    }
    finally { await lease?.release(); if (context.current()) this.set({ busy: false }) }
  }
  start = async (deload?: DeloadStartPlan | 'retry') => {
    if (this.state.retryAt && Date.now() < this.state.retryAt) return
    if (!supportsWorkoutEditing()) return
    const { scope, selected, deviceId, attempt, localReady, active } = this.state
    if (attempt && ('planId' in attempt.request) !== !!deload || deload === 'retry' && !attempt) return
    if (!deload && !attempt && selected && this.state.routineRefreshes.has(selected.id)) return
    const context = this.context(); if (!scope || !deviceId || !localReady || !context || (!attempt && ((!selected && !deload) || active))) return
    const priorUnconfirmed = !!attempt && this.state.startUnconfirmed !== false
    let unconfirmedDetails = priorUnconfirmed ? this.state.issueDetails : undefined
    this.set({ busy: true, issue: null, notice: '', copySaved: false })
    let lease: Awaited<ReturnType<typeof acquireEditor>> = null
    let canHaveStarted = !!attempt
    try {
      let pending = attempt
      if (!pending) {
        const plan = deload && deload !== 'retry' ? deload : null
        const { routineId, ...facts } = startBody(scope, selected?.id ?? '', deviceId, newId(), new Date(),
          plan?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
        if (plan && facts.workoutDate !== plan.date) throw new WorkoutApiError('DELOAD_DATE_CONFLICT', 409)
        const body: StartRequest = plan ? { ...facts, planId: plan.planId, expectedPlanVersion: plan.version } : { ...facts, routineId }
        pending = await this.store.prepareStart(scope, body, plan?.periodId)
      }
      if (!context.current()) return
      this.set({ attempt: pending })
      if (('planId' in pending.request) !== !!deload || pending.request.editorDeviceId !== deviceId) throw new WorkoutApiError('ACTIVE_SESSION_EXISTS', 409)
      if (deload && deload !== 'retry' && (!('planId' in pending.request) || pending.deloadPeriodId !== deload.periodId
        || pending.request.planId !== deload.planId || pending.request.expectedPlanVersion !== deload.version)) throw new WorkoutApiError('RESPONSE_INVALID')
      if (usesReviewEditorLock()) {
        lease = await acquireEditor({ ...scope, sessionId: pending.request.id, editorDeviceId: deviceId, writerEpoch: '0' })
        if (!context.current()) return
        if (!lease?.held()) { this.set({ issue: '다른 탭이나 창에서 이 운동을 열고 있어요. 닫은 뒤 다시 시도해 주세요.' }); return }
      }
      const readStarted = async () => {
        const { session } = await this.api.active(scope, context.signal)
        if (!context.current() || !session) return null
        const request = pending.request
        if (session.id !== request.id) {
          this.set({ active: session })
          throw new WorkoutApiError('ACTIVE_SESSION_EXISTS', 409)
        }
        if (session.status !== 'ACTIVE' || !matchesStartFacts(session, pending)) throw new WorkoutApiError('RESPONSE_INVALID')
        return session
      }
      let detail: Session | null = null
      const expired = !!attempt && Date.now() - Date.parse(attempt.request.startedAt) > startLifetimeMs
      if (attempt && (attempt.deloadPeriodId || expired)) {
        try {
          detail = await this.api.detail(scope, pending.request.id, context.signal)
          if (!matchesStartFacts(detail, pending)) throw new WorkoutApiError('RESPONSE_INVALID')
        } catch (error) {
          if ((error as { status?: number }).status !== 404) throw error
          if (expired && await this.store.rejectStart?.(scope, pending.requestJson)) {
            if (context.current()) this.set({ attempt: null })
            throw new WorkoutApiError('START_EXPIRED')
          }
        }
      }
      if (!detail && attempt) detail = await readStarted()
      if (!context.current()) return
      if (!detail) try {
        canHaveStarted = true
        detail = 'planId' in pending.request ? await this.api.startDeload(scope, pending.request, pending.deloadPeriodId!, context.signal)
          : await this.api.start(scope, pending.request, context.signal)
      }
      catch (error) {
        if (!context.current()) return
        const { status = 0, code, stage } = (error ?? {}) as { status?: number; code?: string; stage?: string }
        if (status >= 400 && status < 500 && stage !== 'body' && stage !== 'timeout' && code !== 'REQUEST_FAILED'
          || ['DATA_GENERATION_MISMATCH', 'OWNER_MISMATCH', 'SESSION_CHANGED', 'AUTHENTICATION_REQUIRED'].includes(code ?? '')) {
          canHaveStarted = priorUnconfirmed
          // Keep nothing to retry after a refusal. Sending the same start again could never succeed.
          if (refusedStart(error) && await this.store.rejectStart?.(scope, pending.requestJson)) {
            canHaveStarted = false
            if (context.current()) this.set({ attempt: null })
          }
          if (code === 'ACTIVE_SESSION_EXISTS') await readStarted()
          throw error
        }
        unconfirmedDetails ??= errorDetails('운동 시작 상태를 확인하지 못했어요.', error, 'workout')
        if (retryAt(error)) throw error
        detail = await readStarted()
        if (!detail) throw error
      }
      if (!context.current()) return
      if (!matchesStartSource(detail, pending)) throw new WorkoutApiError('RESPONSE_INVALID')
      // The attempt remains durable until the server copy commits in the same local transaction.
      if (await this.store.saveSession(scope, detail, pending.request.id) === false) throw new WorkoutApiError('RESPONSE_INVALID')
      if (!context.current()) return
      await lease?.release(); lease = null
      if (!context.current()) return
      this.set({ detail, active: detail.status === 'ACTIVE' ? detail : null, attempt: null, copySaved: true })
    } catch (error) {
      if (context.current()) {
        const startUnconfirmed = canHaveStarted && !!this.state.attempt && !this.state.active
        this.failure(error instanceof RangeError ? new WorkoutApiError('CLOCK_CONTEXT_INVALID', 422) : error, false,
          { startUnconfirmed, ...(startUnconfirmed && unconfirmedDetails ? { issueDetails: unconfirmedDetails } : {}) })
      }
    }
    finally { await lease?.release(); if (context.current()) this.set({ busy: false }) }
  }
  /** Gives up an unanswered START. The server is asked first, so a workout that did start stays available. */
  cancelStart = async (): Promise<'cancelled' | 'started' | undefined> => {
    const { scope, attempt } = this.state
    const context = this.context()
    if (!scope || !attempt || !context) return
    this.set({ busy: true, issue: null, notice: '' })
    try {
      const started = await readWithDeadline(context.signal, signal => this.api.detail(scope, attempt.request.id, signal))
        .catch(error => { if ((error as { status?: number }).status === 404) return null; throw error })
      if (!context.current()) return
      if (started) {
        if (!matchesStartFacts(started, attempt, false) || await this.store.saveSession(scope, started, attempt.request.id) === false) throw new WorkoutApiError('RESPONSE_INVALID')
        if (!context.current()) return
        const open = started.status === 'ACTIVE' && !started.deletedAt
        this.set({ attempt: null, ...(open ? { active: started, detail: started, copySaved: true } : {}) })
        return open ? 'started' : 'cancelled'
      }
      if (!await this.store.rejectStart?.(scope, attempt.requestJson)) throw new LocalStoreError()
      if (context.current()) this.set({ attempt: null })
      return 'cancelled'
    } catch (error) { if (context.current()) this.failure(error, false, { startUnconfirmed: true }) }
    finally { if (context.current()) this.set({ busy: false }) }
  }
  removedRoutine = async (id: string) => {
    const scope = this.state.scope, context = this.context()
    if (!scope || !context) return null
    this.set({ busy: true, issue: null })
    try {
      const removed = await this.api.removedPlacements(scope, id, context.signal)
      return context.current() ? removed : null
    } catch (error) { if (context.current()) this.failure(error); return null }
    finally { if (context.current()) this.set({ busy: false }) }
  }
  deleteRoutine = async (confirmedVersion?: string) => {
    const scope = this.state.scope, selected = this.state.selected
    if (selected && confirmedVersion !== undefined && confirmedVersion !== selected.version) {
      this.failure(new WorkoutApiError('ROUTINE_VERSION_CONFLICT', 409))
      return false
    }
    const context = this.context()
    if (!scope || !selected || !context) return false
    this.cancelRoutineRead()
    this.set({ busy: true, issue: null })
    try {
      await this.api.deleteRoutine(scope, selected.id, selected.version, context.signal)
      const list = await this.api.routines(scope, context.signal)
      if (!context.current()) return false
      this.set({ ...this.routineListPatch(list.routines), selected: null })
      return true
    } catch (error) { if (context.current()) this.failure(error); return false }
    finally { if (context.current()) this.set({ busy: false }) }
  }
  deleteRoutines = async (scope: Scope, targets: RoutineDeleteTarget[]) => {
    const { data, active, attempt } = this.state
    if (scope !== this.state.scope || !data || active || attempt) return false
    const context = this.context()
    if (!context) return false
    this.cancelRoutineRead()
    this.set({ busy: true, issue: null })
    try {
      try {
        await this.api.deleteRoutines(scope, targets, context.signal)
      } catch (error) {
        const status = (error as { status?: number } | null)?.status ?? 0
        if (!context.current() || status >= 400 && status < 500) throw error
        await this.api.deleteRoutines(scope, targets, context.signal)
      }
      if (!context.current()) return false
      const ids = new Set(targets.map(target => target.id))
      this.set(this.routineListPatch(data.routines.filter(routine => !ids.has(routine.id))))
      return true
    } catch (error) {
      if (context.current()) this.failure(error)
      return false
    } finally {
      if (context.current()) this.set({ busy: false })
    }
  }
  saveRoutine = async (body: CreateRoutine | UpdateRoutine, id?: string, confirming = false, homeCreation = false) => {
    const scope = this.state.scope, context = this.context(); if (!scope || !context) return false
    this.cancelRoutineRead()
    this.set({ busy: true, issue: null, notice: '' })
    let rejected = false
    const explicitRejection = (error: unknown) => {
      const status = (error as { status?: number } | null)?.status ?? 0
      return !confirming && status >= 400 && status < 500
    }
    try {
      let value: Routine
      if (id) {
        try{value=await this.api.updateRoutine(scope,id,body as UpdateRoutine,context.signal)}catch(error){
          if(!context.current())throw error
          rejected = explicitRejection(error)
          const latest=await this.api.routine(scope,id,context.signal)
          if(BigInt(latest.version)!==BigInt((body as UpdateRoutine).expectedVersion)+1n||!routineMatches(latest,body))throw error
          rejected = false
          value=latest
        }
      }
      else {
        const creation = body as CreateRoutine
        // A prior creation may have committed without its response. Re-read its fixed UUID first.
        try {
          value = await this.api.routine(scope, creation.id, context.signal)
          if(!routineMatches(value,body))throw new WorkoutApiError('ROUTINE_ID_CONFLICT',409)
        } catch (error) {
          if ((error as { status?: number }).status !== 404) throw error
          try { value = await this.api.createRoutine(scope, creation, context.signal) }
          catch (failure) { rejected = explicitRejection(failure); throw failure }
        }
      }
      try {
        const list = homeCreation && !id
          ? await readWithDeadline(context.signal, signal => this.api.routines(scope, signal))
          : await this.api.routines(scope, context.signal)
        if (!context.current()) return false
        this.set({ ...this.routineListPatch(list.routines), selected: value })
      } catch (error) {
        if (!homeCreation || id || !context.current()) throw error
        // The owner already received a valid create response. Recover the list as a read.
        this.failure(error, true, { routineSaveRejected: false })
        return context.current() && this.state.scope === scope
      }
      const preferences = this.state.data?.manufacturerPreferences
      if (preferences && !preferences.useAll && value.weightPlacements.some(p => p.manufacturerId && !preferences.selectedIds.includes(p.manufacturerId))) {
        await this.readManufacturerPreferences(scope, context.signal).catch(error => this.settingsBoundary(error))
      }
      return true
    } catch (error) {
      if (context.current()) this.failure(error, false, { routineSaveRejected: rejected })
      return false
    }
    finally { if (context.current()) this.set({ busy: false }) }
  }
}
