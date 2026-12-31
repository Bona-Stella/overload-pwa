import { appRecoveryPath, appVersion, compareVersions, isAppVersion, readVersionPolicy, updateKind } from './version-policy.ts'
import type { UpdateKind, VersionPolicy } from './version-policy.ts'
import type { ReleaseNote } from './release-notes.ts'
import { errorDetails, requestIssue } from '../app/request-issue.ts'
import type { ErrorDetailsData } from '../app/request-issue.ts'
import { holdUpdateWrites, updateWriteRevision, workoutResumeFormat } from './update-write-lock.ts'

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
export type PwaVersion = 'unconfirmed' | 'checking' | 'current' | 'preparing' | 'waiting' | 'updating' | 'failed'
export type UpdateBlock = 'workout' | 'unsaved' | 'unknown'
type UpdateIssue = 'network' | 'policy' | 'download' | 'release-mismatch' | 'activation' | 'verification' | 'other-windows' | 'cooperation-blocked' | UpdateBlock
type Release = { id: string; version: string; appFiles: string[]; notes?: ReleaseNote[] }
type WorkoutResume = { userId: string; dataGeneration: string; id: string; editorDeviceId: string; writerEpoch: string }
type Progress = { completed: number; total: number }
type Receipt = { release: Release; attempt: string; ticket: string; expires: number }
type Preparation = Receipt & { worker: ServiceWorker; deadline: number; revision: number; timer: ReturnType<typeof setTimeout>; checked: boolean }
export type UpdateResumeStage = 'prepare' | 'verify'
export type UpdateRecovery = { kind: 'workout' | 'start' | 'closed'; commit: (signal: AbortSignal) => Promise<boolean> }
type RecoveryCheck = () => Promise<UpdateRecovery | null>
type ConfirmRecovery = (kind: UpdateRecovery['kind']) => Promise<boolean>
type SafetyCheck = (resume?: UpdateResumeStage) => Promise<UpdateBlock | undefined>
type RecoveryOptions = { check: RecoveryCheck; confirm: ConfirmRecovery }
type State = { ready: boolean; version: PwaVersion; installable: boolean; latest: boolean
  policy?: VersionPolicy; kind?: UpdateKind; issue?: UpdateIssue; issueDetails?: ErrorDetailsData; applying: boolean; notes?: ReleaseNote[]; recoveryFrom?: string
  cooperating?: boolean; recoveryRequired?: boolean
  /** The update window is open. */
  prompt?: boolean
  /** The version put off with 나중에. */
  postponed?: string }
const policyKey = 'overload:app-version-policy'
const postponedKey = 'overload:app-update-postponed'
const appliedKey = 'overload:app-update-target'
const cooperationKey = 'overload:cooperative-update'
const checkInterval = 60_000
const blockedRecheck = 5000
const windowRetryInterval = 600_000
// A slow connection can still be downloading. The Worker ends its own requests, so a failed install is reported at once.
const installLimit = 120_000
const recoveryEntry = typeof window !== 'undefined' && window.location.pathname === appRecoveryPath
let state: State = { ready: false, version: 'unconfirmed', installable: false, latest: false, applying: false }
let registration: ServiceWorkerRegistration | undefined
let registering: Promise<ServiceWorkerRegistration> | undefined
let checking: Promise<PwaVersion> | undefined
let installPrompt: InstallPrompt | undefined
let started = false
let lastCheck = -Infinity
let preparation: Preparation | undefined
let checkWindowSafety: SafetyCheck | undefined
let checkingProgress: string | undefined
let workoutHandoff: { worker: ServiceWorker; id: string; check: SafetyCheck; discard?: UpdateRecovery; permit?: string; resume?: WorkoutResume } | undefined
let reopenedWorkout: WorkoutResume | undefined
let automaticUpdate: { check: SafetyCheck; recovery?: RecoveryOptions } | undefined
let automaticTimer: ReturnType<typeof setTimeout> | undefined
let automaticProbe: Promise<UpdateBlock | undefined> | undefined
let declinedRecovery: string | undefined
let windowRetryAt = 0
export function rememberWorkoutUpdateResume(workout: WorkoutResume | null) {
  if (workoutHandoff) workoutHandoff.resume = workout ? { userId: workout.userId, dataGeneration: workout.dataGeneration,
    id: workout.id, editorDeviceId: workout.editorDeviceId, writerEpoch: workout.writerEpoch } : undefined
}
export function takeWorkoutUpdateResume(workout: WorkoutResume) {
  const target = reopenedWorkout
  if (!target || target.userId !== workout.userId || target.dataGeneration !== workout.dataGeneration || target.id !== workout.id
    || target.editorDeviceId !== workout.editorDeviceId || target.writerEpoch !== workout.writerEpoch) return false
  reopenedWorkout = undefined
  return true
}
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...(Object.hasOwn(patch, 'issue') ? { issueDetails: undefined } : {}), ...patch }
  listeners.forEach(fn => fn())
}
export const pwaSnapshot = () => state
export const updatePostponed = () => state.kind === 'optional' && state.postponed === state.policy?.latestVersion
export const subscribePwa = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export function registerUpdateSafety(check: SafetyCheck) {
  checkWindowSafety = check
  return () => { if (checkWindowSafety === check) checkWindowSafety = undefined }
}

export function registerAutomaticUpdate(check: SafetyCheck, recovery?: RecoveryOptions) {
  const entry = { check, recovery }
  automaticUpdate = entry
  scheduleAutomaticUpdate()
  return () => { if (automaticUpdate === entry) automaticUpdate = undefined }
}

function automaticCandidate() {
  const entry = automaticUpdate, policy = state.policy
  if (!entry || !policy || state.applying || state.cooperating
    || state.version !== 'current' || document.hidden || navigator.onLine === false
    || state.kind === 'current' && !state.recoveryFrom
    || state.kind === 'optional' && (state.prompt || state.postponed === policy.latestVersion)
    || state.kind !== 'required' && Date.now() < windowRetryAt) return
  const release = policy.latestVersion + '/' + policy.minimumSupportedVersion
  if (declinedRecovery === release) return
  return { entry, policy }
}

function probeAutomaticUpdate(): Promise<UpdateBlock | undefined> {
  if (automaticProbe) return automaticProbe
  const candidate = automaticCandidate()
  if (!candidate) return Promise.resolve(undefined)
  const { entry, policy } = candidate
  let blocked: UpdateBlock | undefined
  automaticProbe = Promise.resolve().then(async () => {
    const current = automaticCandidate()
    if (!current || current.entry !== entry || current.policy !== policy) return
    blocked = await entry.check().catch(() => 'unknown' as const)
    if (automaticUpdate !== entry || state.policy !== policy || state.applying || state.cooperating || document.hidden) return
    if (blocked && (state.kind !== 'required' || blocked === 'unknown' && !state.recoveryFrom)) return blocked
    if (state.kind === 'optional') {
      // An optional release is only offered. The window does not open over a field that is being filled in.
      if (document.activeElement?.matches('input, textarea, select')) blocked = 'unknown'
      else set({ prompt: true })
      return blocked
    }
    blocked = await applyUpdate(entry.check, entry.recovery, true)
    return blocked
  }).finally(() => {
    automaticProbe = undefined
    // Protected work usually lasts minutes. Reading its storage state continuously drains the device.
    scheduleAutomaticUpdate(blocked ? blockedRecheck : undefined)
  })
  return automaticProbe
}

function scheduleAutomaticUpdate(delay = 800) {
  if (automaticTimer || automaticProbe || !automaticCandidate()) return
  automaticTimer = setTimeout(() => {
    automaticTimer = undefined
    void probeAutomaticUpdate()
  }, delay)
}

export async function requestAppUpdate() {
  clearTimeout(automaticTimer)
  automaticTimer = undefined
  windowRetryAt = 0
  await automaticProbe
  await checkUpdate(true)
  const entry = automaticUpdate
  if (state.kind !== 'optional' || state.version !== 'current' || !entry) return { latest: state.latest }
  const blocked = await entry.check().catch(() => 'unknown' as const)
  if (!blocked && state.kind === 'optional') set({ prompt: true })
  return { latest: state.latest, blocked }
}

/** Applies the release offered in the update window, together with the other open windows. */
export async function applyOfferedUpdate() {
  const entry = automaticUpdate
  if (entry && state.prompt) await applyUpdate(entry.check, entry.recovery, true)
}

/** The version is not offered again until the user asks for it in Settings. */
export function postponeUpdate() {
  if (state.applying || state.cooperating || !state.policy) return
  const postponed = state.policy.latestVersion
  saveStored(postponedKey, postponed)
  set({ prompt: false, postponed })
}

function updateFailure(issue: UpdateIssue, code: string, error?: unknown) {
  const reason = error instanceof DOMException && error.name === 'TimeoutError' ? { code: 'TIMEOUT' } : error
  const message = requestIssue(reason, issue === 'policy' ? '서버의 앱 버전 정보를 확인하지 못했어요.'
    : issue === 'verification' ? '실행 중인 앱과 배포된 릴리스를 확인하지 못했어요.' : '업데이트를 완료하지 못했어요.')
  const issueDetails = errorDetails(message, error, 'pwa')
  const { status, requestId, proxyRequestId } = issueDetails
  const diagnostic = recordDiagnostic('pwa.update.failed', 'pwa', code, { component: 'pwa', status, requestId, proxyRequestId }, error)
  set({ applying: false, version: 'failed', latest: false, issue, issueDetails: { ...issueDetails, diagnostic } })
}

function readStored(key: string, session = false): unknown {
  try { return JSON.parse((session ? sessionStorage : localStorage).getItem(key) ?? 'null') } catch { return null }
}
function saveStored(key: string, value: unknown, session = false) {
  try {
    const storage = session ? sessionStorage : localStorage
    if (value === null) storage.removeItem(key)
    else storage.setItem(key, JSON.stringify(value))
    return true
  } catch { return false }
}

function releaseInfo(value: unknown): Release {
  const release = value as Partial<Release> | null
  if (!release || !isAppVersion(release.version) || typeof release.id !== 'string' || !/^[a-f0-9]{24}$/.test(release.id)
    || !Array.isArray(release.appFiles)
    || !release.appFiles.every(path => typeof path === 'string' && /^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/.test(path))
    || !release.appFiles.some(path => path.endsWith('.js'))
    || new Set(release.appFiles).size !== release.appFiles.length) throw new Error('Invalid build metadata')
  const notes = Array.isArray(release.notes) && release.notes.every(note => note && typeof note.title === 'string'
    && Array.isArray(note.items) && note.items.every(item => typeof item === 'string')) ? release.notes : undefined
  return { id: release.id, version: release.version, appFiles: release.appFiles, notes }
}
function runningRelease(release: Release) {
  const files = [...document.querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href], link[rel="modulepreload"][href]')]
    .map(element => element.getAttribute('src') ?? element.getAttribute('href'))
    .filter(path => path?.startsWith('/assets/') && /\.(?:js|css)$/.test(path))
  return appVersion === release.version
    && document.querySelector('meta[name="overload-release"]')?.getAttribute('content') === `v${release.version}`
    && files.length === release.appFiles.length
    && release.appFiles.every(path => files.includes(path))
}
function retryableVersionRead(error: unknown) {
  if (!(error instanceof Error)) return false
  const { status, retryAfter } = error as Error & { status?: number; retryAfter?: string | null }
  return !retryAfter && (error instanceof TypeError || error.name === 'TimeoutError' || (status ?? 0) >= 500)
}
async function getJson(path: string, retry = false): Promise<unknown> {
  if (retry) {
    try { return await getJson(path) }
    catch (error) {
      if (navigator.onLine === false || !retryableVersionRead(error)) throw error
      try { return await getJson(path) }
      catch { throw error }
    }
  }
  const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(7000),
    ...(appVersion ? { headers: { 'X-App-Version': appVersion } } : {}) })
  const evidence = {
    status: response.status, retryAfter: response.headers.get('Retry-After'), occurredAt: new Date().toISOString(),
    requestId: response.headers.get('X-Request-Id'), proxyRequestId: response.headers.get('X-Overload-Review-Request'),
  }
  if (!response.ok) throw Object.assign(new Error('Version information unavailable'), evidence)
  try { return await response.json() }
  catch (error) { throw Object.assign(error instanceof Error ? error : new Error('Version information unreadable'), evidence) }
}
function showPolicy(policy: VersionPolicy) {
  if (!appVersion) return
  const kind = state.recoveryRequired || state.recoveryFrom && updateKind(state.recoveryFrom, policy) === 'required'
    ? 'required' : updateKind(appVersion, policy)
  set({ policy, kind, notes: state.policy?.latestVersion === policy.latestVersion ? state.notes : undefined,
    ...(kind !== 'optional' && { prompt: false }) })
}
async function fetchPolicy(retry = false) {
  const response = await getJson('/api/v1/app-version', retry)
  const policy = readVersionPolicy(response)
  if (appVersion && (response as { updateRequired?: unknown }).updateRequired !== (updateKind(appVersion, policy) === 'required')) {
    throw new Error('Conflicting version policy')
  }
  saveStored(policyKey, policy)
  return policy
}

function observeRegistration(value: ServiceWorkerRegistration) {
  const watch = () => {
    const worker = value.installing
    if (!worker) return
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !value.waiting) {
        recordDiagnostic('pwa.update.failed', 'pwa', 'INSTALL')
      }
      else if (worker.state === 'activated') set({ ready: true })
    })
  }
  value.addEventListener('updatefound', watch)
  if (value.installing) watch()
  return value
}
async function workerRegistration() {
  if (!navigator.serviceWorker || !window.isSecureContext) throw new Error('Service Worker is unavailable')
  if (registration) return registration
  return registering ??= workerDeadline(navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })).then(value => {
    registration = observeRegistration(value)
    if (value.active) set({ ready: true })
    return registration
  }).catch(error => {
    recordDiagnostic('pwa.update.failed', 'pwa', 'REGISTRATION', undefined, error)
    throw error
  }).finally(() => { registering = undefined })
}

async function publishedRelease(retry = false) {
  try { return releaseInfo(await getJson('/release.json', retry)) }
  catch (error) {
    recordDiagnostic('pwa.update.failed', 'pwa', 'RELEASE', undefined, error)
    throw error
  }
}

export function registerPwa() {
  if (started) return
  started = true
  const postponed = readStored(postponedKey)
  if (isAppVersion(postponed)) set({ postponed })
  try { showPolicy(readVersionPolicy(readStored(policyKey))) } catch { /* No verified policy has been cached yet. */ }
  const applied = readStored(appliedKey, true)
  if (applied) {
    saveStored(appliedKey, null, true)
    try {
      const release = releaseInfo(applied)
      if (!runningRelease(release)) throw new Error('Unexpected running build')
      reopenedWorkout = (applied as { resume?: WorkoutResume }).resume
      diagnosticRelease(release.id)
      void controllingRelease(release).then(controller => {
        if (controller) recordDiagnostic('pwa.update.recovered', 'pwa', 'VERIFICATION')
        else updateFailure('verification', 'VERIFICATION')
      }, error => updateFailure('verification', 'VERIFICATION', error))
    } catch {
      updateFailure('verification', 'VERIFICATION')
    }
  }
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event as InstallPrompt; set({ installable: true }) })
  window.addEventListener('appinstalled', () => { installPrompt = undefined; set({ installable: false }) })
  navigator.serviceWorker?.addEventListener?.('message', event => { void receiveCooperation(event) })
  navigator.serviceWorker?.addEventListener?.('controllerchange', () => {
    const current = preparation
    if (current && navigator.serviceWorker.controller === current.worker) void commitPreparation(current, true)
  })
  const recheck = (event: Event) => {
    if (document.hidden || navigator.onLine === false) return
    windowRetryAt = 0
    const current = preparation
    if (current && navigator.serviceWorker.controller === current.worker) void commitPreparation(current, true)
    if (event.type === 'online' || state.issue === 'cooperation-blocked' || state.issue === 'other-windows') {
      if (state.version === 'failed') void checkUpdate()
    }
    scheduleAutomaticUpdate()
    void reportReopened()
    if (event.type === 'online' && checking) {
      void checking.then(() => {
        if (!document.hidden && navigator.onLine !== false && state.issue === 'network') void checkUpdate()
      })
    } else if ((event.type === 'online' && state.version === 'failed') || Date.now() - lastCheck >= checkInterval) void checkUpdate()
  }
  window.addEventListener('pageshow', recheck)
  window.addEventListener('focus', recheck)
  window.addEventListener('online', recheck)
  document.addEventListener('visibilitychange', recheck)
  window.setInterval(() => {
    if (!document.hidden && navigator.onLine !== false) void checkUpdate()
  }, checkInterval)
  if (navigator.serviceWorker && window.isSecureContext) void workerRegistration().catch(() => {})
  void checkUpdate()
  void reportReopened()
}

export function checkUpdate(manual = false): Promise<PwaVersion> {
  // The open update window keeps its version and any failure shown. Pressing it reads the policy again.
  if (state.applying || state.cooperating || state.prompt) return Promise.resolve(state.version)
  if (checking) return checking
  lastCheck = Date.now()
  const previousIssue = state.issue
  checking = Promise.resolve().then(async () => {
    const [policy, release] = await Promise.allSettled([
      fetchPolicy(true).then(policy => { showPolicy(policy); return policy }),
      publishedRelease(true).then(release => { if (runningRelease(release)) diagnosticRelease(release.id); return release }),
    ])
    if (policy.status === 'rejected') {
      updateFailure(navigator.onLine === false ? 'network' : 'policy', 'POLICY', policy.reason)
      return state.version
    }
    if (release.status === 'rejected') {
      updateFailure(navigator.onLine === false ? 'network' : 'download', 'DOWNLOAD', release.reason)
      return state.version
    }
    const published = release.value
    if (policy.value.latestVersion !== published.version) {
      updateFailure('release-mismatch', 'DOWNLOAD')
      return state.version
    }
    const latest = runningRelease(published)
    if (state.kind === 'current' && !latest) {
      updateFailure('verification', 'VERIFICATION')
      return state.version
    }
    const controller = navigator.serviceWorker?.controller
    const installed = latest && controller
      ? await askWorker(controller, { type: 'GET_RELEASE' }).catch(() => undefined) : undefined
    if (latest && controller !== navigator.serviceWorker?.controller) {
      // A controller acquired in the middle of the check needs its own verification.
      updateFailure('verification', 'VERIFICATION')
      return state.version
    }
    const previousVersion = installed?.version
    const displacedWorker = isAppVersion(previousVersion) && compareVersions(previousVersion, published.version) < 0
    const controllerMatches = installed?.id === published.id && installed.version === published.version && installed.activated === true
    const needsRecovery = latest && (displacedWorker || !!installed && !controllerMatches || recoveryEntry && !controllerMatches)
    if (latest && controller && !installed && !recoveryEntry) {
      updateFailure('verification', 'VERIFICATION')
      return state.version
    }
    const recoveryFrom = needsRecovery ? displacedWorker ? previousVersion : appVersion : undefined
    const recoveryRequired = needsRecovery && recoveryEntry && !displacedWorker
    set({ version: 'current', issue: undefined, latest: latest && !recoveryFrom, recoveryFrom, recoveryRequired,
      ...(appVersion && { kind: recoveryRequired || updateKind(recoveryFrom ?? appVersion, policy.value) === 'required'
        ? 'required' : updateKind(appVersion, policy.value) }),
      notes: published.notes })

    // Registration can install a worker independently of the version read.
    // Applying a release checks and verifies the exact candidate before taking control.
    if (navigator.serviceWorker && window.isSecureContext) {
      void workerRegistration().then(worker => {
        if (!latest && worker.active && !worker.installing) return workerDeadline(worker.update())
      }).catch(() => {})
    }
    return state.version
  }).finally(() => { checking = undefined; scheduleAutomaticUpdate() })
  set({ version: 'checking', latest: false, ...(previousIssue === 'verification' && !manual ? {} : { issue: undefined }) })
  return checking
}

function askWorker(worker: ServiceWorker, message: object, limit = 8000): Promise<{
  id?: string; version?: string; activated?: boolean; error?: string; completed?: number; total?: number; format?: string; discard?: boolean
}> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel()
    const timeout = setTimeout(() => {
      channel.port1.close()
      recordDiagnostic('pwa.update.failed', 'pwa', 'MESSAGE')
      reject(new Error('Worker did not respond'))
    }, limit)
    channel.port1.onmessage = event => {
      clearTimeout(timeout)
      channel.port1.close()
      resolve(event.data)
    }
    try { worker.postMessage(message, [channel.port2]) }
    catch (error) { clearTimeout(timeout); channel.port1.close(); reject(error) }
  })
}
const wait = (duration: number) => new Promise<void>(resolve => setTimeout(resolve, duration))
async function workerDeadline<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Worker update timed out')), 20_000)
  })
  try { return await Promise.race([operation, timeout]) }
  finally { clearTimeout(timer) }
}
async function verifiedWorker(worker: ServiceWorkerRegistration, published: Release) {
  const matches = async (candidate: ServiceWorker | null) => {
    if (!candidate) return null
    const release = await askWorker(candidate, { type: 'GET_RELEASE' }).catch(() => null)
    return release?.id === published.id && release.version === published.version ? candidate : null
  }
  const matchingInstalled = async () => await matches(worker.waiting) ?? await matches(worker.active)
  const existing = await matchingInstalled()
  if (existing) return existing
  if (!worker.installing) await workerDeadline(worker.update())
  for (const deadline = Date.now() + installLimit; worker.installing && Date.now() < deadline;) await wait(200)
  return matchingInstalled()
}

async function controllingRelease(release: Release, candidate?: ServiceWorker) {
  const deadline = Date.now() + 12_000
  do {
    const controller = navigator.serviceWorker.controller
    if (controller && (!candidate || candidate === controller)) {
      const actual = await askWorker(controller, { type: 'GET_RELEASE' }, Math.min(8000, Math.max(1, deadline - Date.now())))
      if (controller === navigator.serviceWorker.controller && actual?.id === release.id && actual.version === release.version
        && actual.activated === true) return controller
    }
    if (!candidate) break
    await wait(150)
  } while (Date.now() < deadline)
  return null
}

function releasePreparation(current: Preparation | undefined) {
  if (!current || preparation !== current) return
  clearTimeout(current.timer)
  preparation = undefined
  holdUpdateWrites(false)
  set({ cooperating: false })
}

async function isPrepared(current: Preparation) {
  if (preparation !== current || !checkWindowSafety || Date.now() >= current.deadline
    || current.revision !== updateWriteRevision()) return false
  const check = checkWindowSafety
  return !await check() && check === checkWindowSafety && preparation === current
    && Date.now() < current.deadline && current.revision === updateWriteRevision()
}

async function commitPreparation(current: Preparation, verifyTicket = false) {
  if (preparation !== current || !current.checked) return
  current.checked = false
  const stopWaiting = () => {
    if (preparation !== current) return
    releasePreparation(current)
    updateFailure('verification', 'VERIFICATION')
    void reportReopened()
  }
  try {
    if (!await isPrepared(current)) throw new Error('Update readiness lost')
    clearTimeout(current.timer)
    current.timer = setTimeout(stopWaiting, 24_000)
    const controller = await controllingRelease(current.release, current.worker)
    if (controller && verifyTicket) {
      const progress = await askWorker(controller, {
        type: 'RELEASE_PROGRESS', id: current.release.id, attempt: current.attempt, ticket: current.ticket,
      })
      if (typeof progress.total !== 'number') throw new Error('Cooperative update was not committed')
    }
    // The write fence remains in place while the document checks its local state again.
    const check = checkWindowSafety
    if (!controller || preparation !== current || !check || await check() || preparation !== current
      || controller !== navigator.serviceWorker.controller
      || check !== checkWindowSafety || current.revision !== updateWriteRevision()) throw new Error('Coordinated activation could not be verified')
    if (runningRelease(current.release) && !recoveryEntry && !state.recoveryFrom) {
      releasePreparation(current)
      set({ applying: false, version: 'current' })
      void reportReopened()
      return
    }
    if (!saveStored(appliedKey, current.release, true)) throw new Error('Could not preserve the expected release')
    if (recoveryEntry || state.recoveryFrom) window.location.replace('/')
    else window.location.reload()
    clearTimeout(current.timer)
    current.timer = setTimeout(stopWaiting, 12_000)
  } catch (error) {
    if (preparation !== current) return
    releasePreparation(current)
    updateFailure('activation', 'ACTIVATION', error)
    void reportReopened()
  }
}

async function receiveCooperation(event: MessageEvent) {
  const data = event.data
  if (data?.type === 'DISCARD_UPDATE_WORKOUT') {
    const handoff = workoutHandoff
    if (!handoff?.discard || !event.ports[0] || event.source !== handoff.worker || data.id !== handoff.id
      || data.permit !== handoff.permit || typeof data.deadline !== 'number' || !Number.isFinite(data.deadline)
      || data.deadline <= Date.now() || data.deadline > Date.now() + 4000) return
    const discard = handoff.discard
    handoff.discard = undefined
    const ready = await discard.commit(AbortSignal.timeout(Math.max(0, data.deadline - Date.now()))).catch(() => false)
    event.ports[0].postMessage({ ready: ready && workoutHandoff === handoff })
    return
  }
  if (data?.type === 'VERIFY_WORKOUT_RESUME') {
    const handoff = workoutHandoff
    if (!handoff || event.source !== handoff.worker || data.id !== handoff.id) return
    const ready = !await handoff.check('verify').catch(() => 'unknown')
    event.ports[0]?.postMessage({ ready: ready && workoutHandoff === handoff })
    return
  }
  if (!data || !['PREPARE_RELEASE', 'RECHECK_RELEASE', 'CANCEL_RELEASE', 'COMMIT_RELEASE'].includes(data.type)) return
  const worker = event.source
  if (!(worker instanceof ServiceWorker)) return
  const reply = (ready: boolean) => event.ports[0]?.postMessage({ ready })
  let current = preparation
  try {
    if (data.type === 'PREPARE_RELEASE') {
      if (current || workoutHandoff || !checkWindowSafety || !navigator.locks || !registration
        || (worker !== registration.waiting && worker !== registration.active) || !event.ports[0]
        || typeof data.attempt !== 'string' || typeof data.ticket !== 'string'
        || !Number.isFinite(data.deadline) || data.deadline <= Date.now()) { reply(false); return }
      const revision = updateWriteRevision()
      const release = await publishedRelease()
      if (preparation || release.id !== data.id || release.version !== data.version || data.deadline <= Date.now()) {
        reply(false); return
      }
      const receipt = { release, attempt: data.attempt, ticket: data.ticket, expires: Date.now() + 600_000 }
      // If this document cannot preserve its receipt through a reload, it cannot join the attempt.
      if (!saveStored(cooperationKey, receipt, true)) { reply(false); return }
      current = { ...receipt, worker, deadline: data.deadline, revision, checked: false,
        timer: setTimeout(() => {
          if (preparation?.attempt !== receipt.attempt) return
          const wasApplying = state.applying
          releasePreparation(preparation)
          if (wasApplying) updateFailure('activation', 'ACTIVATION')
          void reportReopened()
        }, data.deadline - Date.now()) }
      preparation = current
      holdUpdateWrites(true)
      set({ cooperating: true })
      const ready = await isPrepared(current)
      if (!ready) { releasePreparation(current); saveStored(cooperationKey, null, true) }
      reply(ready)
      return
    }
    if (!current || current.worker !== worker || current.attempt !== data.attempt || current.release.id !== data.id) {
      reply(false); return
    }
    if (data.type === 'CANCEL_RELEASE') {
      releasePreparation(current)
      saveStored(cooperationKey, null, true)
      return
    }
    if (data.type === 'RECHECK_RELEASE') {
      current.checked = data.ticket === current.ticket && await isPrepared(current)
      reply(current.checked)
      return
    }
    await commitPreparation(current)
  } catch {
    if (current && preparation === current) {
      releasePreparation(current)
      saveStored(cooperationKey, null, true)
    }
    reply(false)
  }
}

async function reportReopened() {
  const receipt = readStored(cooperationKey, true) as Receipt | null
  if (!receipt || preparation || checkingProgress === receipt.attempt) return
  if (Date.now() >= receipt.expires) { saveStored(cooperationKey, null, true); return }
  checkingProgress = receipt.attempt
  try {
    const release = releaseInfo(receipt.release)
    const controller = await controllingRelease(release)
    if (!controller) return
    const request = { id: release.id, attempt: receipt.attempt, ticket: receipt.ticket }
    const reopened = runningRelease(release)
    let lastProgress: Progress | undefined
    for (let poll = 0; poll < 12; poll++) {
      const { completed, total } = await askWorker(controller,
        { ...request, type: reopened && poll === 0 ? 'RELEASE_REOPENED' : 'RELEASE_PROGRESS' })
      if (typeof completed !== 'number' || typeof total !== 'number' || preparation || checkingProgress !== receipt.attempt) return
      if (lastProgress?.completed !== completed || lastProgress.total !== total) {
        console.debug('Overload update window verification', completed, total)
        lastProgress = { completed, total }
      }
      if (completed === total) {
        saveStored(cooperationKey, null, true)
        return
      }
      await wait(1000)
    }
  } catch { /* An unverified window stays incomplete. Reopening or coming to the foreground can retry. */ }
  finally { if (checkingProgress === receipt.attempt) checkingProgress = undefined }
}

/** Read-only window check used before replacing disposable review metadata. */
export async function applyUpdate(checkSafety: SafetyCheck, recoveryOptions?: RecoveryOptions, cooperative = false): Promise<UpdateBlock | undefined> {
  if (!appVersion || state.applying || state.cooperating || workoutHandoff || !state.policy) return
  if (checking) await checking
  if (state.applying || state.cooperating || !state.policy) return
  const recovery = !!state.recoveryFrom
  const retry = state.kind === 'required' && state.version === 'failed'
  set({ version: 'checking', applying: true, issue: undefined })
  let phase: UpdateIssue = 'policy'
  let navigating = false
  const retryVersionRead = cooperative || retry
  const fail = (issue: UpdateIssue, error?: unknown) => {
    if (issue === 'cooperation-blocked' || issue === 'workout' || issue === 'unsaved' || issue === 'unknown' || issue === 'other-windows') {
      // An unanswered window pauses every responding one while it is asked. Do not repeat that each minute.
      if (issue === 'cooperation-blocked') windowRetryAt = Date.now() + windowRetryInterval
      recordDiagnostic('pwa.update.deferred', 'pwa', issue === 'cooperation-blocked' ? 'OTHER_WINDOWS' : issue.toUpperCase().replace('-', '_'))
      set({ applying: false, version: 'failed', issue })
    } else {
      const code = issue === 'release-mismatch' ? 'DOWNLOAD' : (issue === 'network' ? phase : issue).toUpperCase()
      updateFailure(issue, code, error)
    }
  }
  try {
    const policy = await fetchPolicy(retryVersionRead)
    showPolicy(policy)
    if (state.kind === 'current' && !recovery) {
      set({ applying: false, version: 'unconfirmed' })
      await checkUpdate()
      return
    }
    phase = 'download'
    set({ version: 'preparing' })
    const [worker, published] = await Promise.all([
      workerRegistration(), publishedRelease(retryVersionRead),
    ])
    if (published.version !== policy.latestVersion || compareVersions(published.version, appVersion) < 0
      || runningRelease(published) !== recovery) { fail(state.kind === 'required' ? 'release-mismatch' : 'download'); return }
    set({ notes: published.notes })
    const candidate = await verifiedWorker(worker, published)
    if (!candidate) {
      // The candidate also refuses to install over workout storage it cannot verify.
      // Report protected work before retrying files.
      const blocked = await checkSafety().catch(() => 'unknown' as const)
      fail(blocked ?? 'download')
      return
    }
    phase = 'activation'
    let blocked = await checkSafety()
    if (recovery && !recoveryEntry && blocked && state.kind === 'required') {
      // Keep the current app open if its in-memory work cannot be handed off.
      const safe = !await checkSafety('prepare')
      if (!safe) { fail(blocked); return }
      window.location.replace(appRecoveryPath)
      navigating = true
      return
    }
    if (blocked && state.kind === 'required' && navigator.locks) {
      const capability = await askWorker(candidate, { type: 'GET_WORKOUT_RESUME', id: published.id }).catch(() => ({}))
      if ('id' in capability && capability.id === published.id && capability.format === workoutResumeFormat) {
        const available = await askWorker(candidate, { type: 'CHECK_RELEASE_WINDOW', id: published.id })
        if (available.error === 'other-windows') { fail('other-windows'); return }
        if (available.id !== published.id) { fail(blocked); return }
        const ready = !await checkSafety('prepare')
        const discard = !ready && !preparation && recoveryOptions && 'discard' in capability && capability.discard === true
          && await recoveryOptions.check().catch(() => null)
        if (discard) {
          if (!saveStored(appliedKey, published, true) || !saveStored(appliedKey, null, true)) { fail('verification'); return }
          if (!await recoveryOptions.confirm(discard.kind)) {
            declinedRecovery = policy.latestVersion + '/' + policy.minimumSupportedVersion
            fail(blocked)
            return
          }
          const currentPolicy = await fetchPolicy()
          showPolicy(currentPolicy)
          if (currentPolicy.latestVersion !== published.version || state.kind !== 'required'
            || (await publishedRelease()).id !== published.id) { fail('policy'); return }
        }
        if ((ready || discard) && !preparation && state.kind === 'required') {
          blocked = undefined
          workoutHandoff = { worker: candidate, id: published.id, check: checkSafety,
            ...(discard ? { discard, permit: crypto.randomUUID() } : {}) }
          holdUpdateWrites(true)
        }
      }
    }
    if (blocked && cooperative && state.kind !== 'required' && !state.prompt) {
      // The app stayed usable during the download, so work may have started. The verified Worker waits for it.
      set({ applying: false, version: 'current' })
      return blocked
    }
    if (blocked) { fail(blocked); return }
    set({ version: 'updating' })
    const waiting = worker.waiting === candidate
    const cooperate = cooperative && !workoutHandoff && !!navigator.locks
    const type = cooperate ? (waiting ? 'COOPERATE_APPLY' : 'COOPERATE_CLAIM') : (waiting ? 'APPLY_RELEASE' : 'CLAIM_RELEASE')
    let coordinated = cooperate
    let decision = await askWorker(candidate, { type, id: published.id,
      ...(workoutHandoff ? { resumeFormat: workoutResumeFormat, discardPermit: workoutHandoff.permit } : {}) }, cooperate || workoutHandoff ? 20_000 : undefined)
    if (decision.error === 'other-windows' && state.kind === 'required' && !workoutHandoff && !cooperate && recoveryOptions) {
      const together = await askWorker(candidate, { type: waiting ? 'COOPERATE_APPLY' : 'COOPERATE_CLAIM', id: published.id }, 20_000)
      if (together.id === published.id) {
        decision = together
        coordinated = true
      }
    }
    if (decision.id !== published.id) {
      fail(decision.error === 'other-windows' ? cooperate ? 'cooperation-blocked' : 'other-windows'
        : decision.error === 'workout' ? 'unknown' : 'activation')
      return
    }
    if (coordinated) {
      // Claiming the existing controller may not emit controllerchange.
      const current = preparation
      if (!waiting && current?.worker === candidate && current.release.id === published.id) await commitPreparation(current, true)
      return
    }
    if (!await controllingRelease(published, candidate)) { fail('activation'); return }
    if (!saveStored(appliedKey, { ...published, resume: workoutHandoff?.resume }, true) && workoutHandoff) { fail('verification'); return }
    if (recovery) window.location.replace('/')
    else window.location.reload()
    navigating = true
  } catch (error) {
    fail(navigator.onLine === false ? 'network' : phase, error)
  } finally {
    const handoff = workoutHandoff
    if (handoff) {
      const release = () => {
        if (workoutHandoff !== handoff) return
        workoutHandoff = undefined
        holdUpdateWrites(false)
        if (navigating) updateFailure('verification', 'VERIFICATION')
      }
      if (navigating) setTimeout(release, 12_000)
      else release()
    } else if (navigating) {
      window.setTimeout(() => {
        if (state.applying) updateFailure('verification', 'VERIFICATION')
      }, 12_000)
    }
  }
}

export async function installApp() {
  const current = installPrompt
  if (!current) return
  installPrompt = undefined
  set({ installable: false })
  await current.prompt()
  await current.userChoice
}
import { diagnosticRelease, recordDiagnostic } from '../diagnostics/client.ts'
