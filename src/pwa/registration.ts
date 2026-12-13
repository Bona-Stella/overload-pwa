import { appVersion, compareVersions, isAppVersion, readVersionPolicy, updateKind } from './version-policy.ts'
import type { UpdateKind, VersionPolicy } from './version-policy.ts'
import type { ReleaseNote } from './release-notes.ts'
import { errorDetails } from '../app/request-issue.ts'
import type { ErrorDetailsData } from '../app/request-issue.ts'

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
export type PwaVersion = 'unconfirmed' | 'checking' | 'current' | 'preparing' | 'waiting' | 'updating' | 'failed'
export type UpdateBlock = 'workout' | 'unsaved' | 'unknown'
type UpdateIssue = 'network' | 'policy' | 'download' | 'activation' | 'verification' | 'other-windows' | UpdateBlock
type Release = { id: string; version: string; appFiles: string[]; notes?: ReleaseNote[] }
type State = { ready: boolean; version: PwaVersion; installable: boolean; latest: boolean
  policy?: VersionPolicy; kind?: UpdateKind; prompt: boolean; issue?: UpdateIssue; issueDetails?: ErrorDetailsData; applying: boolean; notes?: ReleaseNote[]; recoveryFrom?: string }
const policyKey = 'overload:app-version-policy'
const dismissedKey = 'overload:optional-update-dismissed'
const appliedKey = 'overload:app-update-target'
const checkInterval = 60_000
const recoveryEntry = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('app-recovery') === '1'
let state: State = { ready: false, version: 'unconfirmed', installable: false, latest: false, prompt: false, applying: false }
let registration: ServiceWorkerRegistration | undefined
let checking: Promise<PwaVersion> | undefined
let installPrompt: InstallPrompt | undefined
let started = false
let lastCheck = -Infinity
let dismissed: string | undefined
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...(Object.hasOwn(patch, 'issue') ? { issueDetails: undefined } : {}), ...patch }
  listeners.forEach(fn => fn())
}
export const pwaSnapshot = () => state
export const subscribePwa = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

function updateFailure(issue: UpdateIssue, code: string, error?: unknown) {
  const diagnostic = recordDiagnostic('pwa.update.failed', 'pwa', code, undefined, error)
  set({ applying: false, version: 'failed', issue, issueDetails: { ...errorDetails('업데이트를 완료하지 못했어요.', undefined, 'pwa'), diagnostic } })
}

function readStored(key: string, session = false): unknown {
  try { return JSON.parse((session ? sessionStorage : localStorage).getItem(key) ?? 'null') } catch { return null }
}
function saveStored(key: string, value: unknown, session = false) {
  try {
    const storage = session ? sessionStorage : localStorage
    if (value === null) storage.removeItem(key)
    else storage.setItem(key, JSON.stringify(value))
  } catch { /* Version checks can continue without browser preferences. */ }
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
async function getJson(path: string) {
  const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(7000),
    ...(appVersion ? { headers: { 'X-App-Version': appVersion } } : {}) })
  if (!response.ok) throw new Error('Version information unavailable')
  return response.json() as Promise<unknown>
}
function showPolicy(policy: VersionPolicy, manual = false) {
  if (!appVersion) return
  const kind = updateKind(appVersion, policy)
  set({ policy, kind, notes: state.policy?.latestVersion === policy.latestVersion ? state.notes : undefined,
    prompt: kind === 'optional' && (manual || state.prompt && state.policy?.latestVersion === policy.latestVersion
    || policy.latestVersion !== dismissed) || kind === 'current' && !!state.recoveryFrom && state.prompt })
}
async function fetchPolicy() {
  const response = await getJson('/api/v1/app-version')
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
    if (!state.applying) set({ version: 'preparing', latest: false })
    worker.addEventListener('statechange', () => {
      if (state.applying) return
      if (worker.state === 'redundant' && !value.waiting) {
        updateFailure('download', 'INSTALL')
      }
      else if (value.waiting) set({ version: 'waiting', latest: false })
      else if (worker.state === 'activated') set({ ready: true })
    })
  }
  value.addEventListener('updatefound', watch)
  if (value.installing) watch()
  return value
}
async function workerRegistration() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) throw new Error('Service Worker is unavailable')
  try {
    registration ??= observeRegistration(await workerDeadline(navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })))
  } catch (error) {
    recordDiagnostic('pwa.update.failed', 'pwa', 'REGISTRATION', undefined, error)
    throw error
  }
  return registration
}

async function publishedRelease() {
  try { return releaseInfo(await getJson('/release.json')) }
  catch (error) {
    recordDiagnostic('pwa.update.failed', 'pwa', 'RELEASE', undefined, error)
    throw error
  }
}

export function registerPwa() {
  if (started) return
  started = true
  const saved = readStored(dismissedKey)
  dismissed = typeof saved === 'string' ? saved : undefined
  try { showPolicy(readVersionPolicy(readStored(policyKey))) } catch { /* No verified policy has been cached yet. */ }
  const applied = readStored(appliedKey, true)
  if (applied) {
    saveStored(appliedKey, null, true)
    try {
      const release = releaseInfo(applied)
      if (!runningRelease(release)) throw new Error('Unexpected running build')
      diagnosticRelease(release.id)
      recordDiagnostic('pwa.update.recovered', 'pwa', 'VERIFICATION')
    } catch {
      updateFailure('verification', 'VERIFICATION')
    }
  }
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event as InstallPrompt; set({ installable: true }) })
  window.addEventListener('appinstalled', () => { installPrompt = undefined; set({ installable: false }) })
  const recheck = () => {
    if (!document.hidden && Date.now() - lastCheck >= checkInterval) void checkUpdate()
  }
  window.addEventListener('pageshow', recheck)
  window.addEventListener('online', recheck)
  document.addEventListener('visibilitychange', recheck)
  void checkUpdate()
}

export function checkUpdate(manual = false): Promise<PwaVersion> {
  if (state.applying) return Promise.resolve(state.version)
  if (checking) return manual ? checking.then(version => {
    if (state.kind === 'optional' || state.recoveryFrom) set({ prompt: true })
    return version
  }) : checking
  lastCheck = Date.now()
  const previousIssue = state.issue
  set({ version: 'checking', latest: false, ...(previousIssue === 'verification' && !manual ? {} : { issue: undefined }) })
  checking = (async () => {
    try {
      showPolicy(await fetchPolicy(), manual)
    } catch {
      updateFailure(navigator.onLine === false ? 'network' : 'policy', 'POLICY')
      return state.version
    }
    try {
      const [worker, published] = await Promise.all([workerRegistration(), publishedRelease()])
      if (runningRelease(published)) diagnosticRelease(published.id)
      if (worker.active && !worker.installing) await workerDeadline(worker.update())
      const latest = state.kind === 'current' && state.policy?.latestVersion === published.version && runningRelease(published)
      if (state.kind === 'current' && !worker.installing && !latest) {
        updateFailure('verification', 'VERIFICATION')
        return state.version
      }
      const installed = latest && recoveryEntry && navigator.serviceWorker.controller
        ? await askWorker(navigator.serviceWorker.controller, { type: 'GET_RELEASE' }).catch(() => undefined) : undefined
      const recoveryFrom = installed?.id !== published.id && isAppVersion(installed?.version)
        && compareVersions(installed.version, published.version) < 0 ? installed.version : undefined
      const version = worker.waiting && !latest ? 'waiting' : worker.installing ? 'preparing' : 'current'
      set({ ready: !!worker.active, version, issue: undefined, latest: latest && !recoveryFrom, recoveryFrom,
        ...(recoveryFrom && { prompt: manual || state.prompt }),
        notes: published.version === state.policy?.latestVersion ? published.notes : undefined })
    } catch (error) {
      updateFailure(navigator.onLine === false ? 'network' : 'download', 'DOWNLOAD', error)
    }
    return state.version
  })().finally(() => { checking = undefined })
  return checking
}

export function dismissUpdate() {
  if (state.kind !== 'optional' && !state.recoveryFrom || state.applying) return
  dismissed = state.policy?.latestVersion
  saveStored(dismissedKey, dismissed)
  set({ prompt: false })
}

function askWorker(worker: ServiceWorker, message: object): Promise<{ id?: string; version?: string; error?: string }> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel()
    const timeout = setTimeout(() => {
      channel.port1.close()
      recordDiagnostic('pwa.update.failed', 'pwa', 'MESSAGE')
      reject(new Error('Worker did not respond'))
    }, 8000)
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
  const existing = await matches(worker.waiting ?? (worker.installing ? null : worker.active))
  if (existing) return existing
  if (!worker.installing) await workerDeadline(worker.update())
  for (let elapsed = 0; worker.installing && elapsed < 20_000; elapsed += 200) await wait(200)
  return matches(worker.waiting ?? (worker.installing ? null : worker.active))
}

/** Read-only window check used before replacing disposable review metadata. */
export async function singleReleaseWindow() {
  try {
    const [worker, published] = await Promise.all([workerRegistration(), publishedRelease()])
    if (!runningRelease(published)) return false
    const candidate = await verifiedWorker(worker, published)
    return !!candidate && (await askWorker(candidate, { type: 'CHECK_RELEASE_WINDOW', id: published.id })).id === published.id
  } catch { return false }
}

export async function applyUpdate(checkSafety: () => Promise<UpdateBlock | undefined>) {
  if (!appVersion || state.applying || !state.policy) return
  if (checking) await checking
  if (state.applying || !state.policy) return
  const recovery = !!state.recoveryFrom && recoveryEntry
  set({ version: 'checking', applying: true, issue: undefined })
  let phase: UpdateIssue = 'policy'
  const fail = (issue: UpdateIssue) => {
    if (issue === 'workout' || issue === 'unsaved' || issue === 'unknown' || issue === 'other-windows') {
      recordDiagnostic('pwa.update.deferred', 'pwa', issue.toUpperCase().replace('-', '_'))
      set({ applying: false, version: 'failed', issue })
    } else {
      updateFailure(issue, (issue === 'network' ? phase : issue).toUpperCase())
    }
  }
  try {
    const policy = await fetchPolicy()
    showPolicy(policy, true)
    if (state.kind === 'current' && !recovery) {
      set({ applying: false, version: 'unconfirmed' })
      await checkUpdate()
      return
    }
    phase = 'download'
    set({ version: 'preparing' })
    const [worker, published] = await Promise.all([workerRegistration(), publishedRelease()])
    if (published.version !== policy.latestVersion || compareVersions(published.version, appVersion) < 0
      || runningRelease(published) !== recovery) { fail('download'); return }
    set({ notes: published.notes })
    const candidate = await verifiedWorker(worker, published)
    if (!candidate) { fail('download'); return }
    phase = 'activation'
    const blocked = await checkSafety()
    if (blocked) { fail(blocked); return }
    set({ version: 'updating' })
    const type = worker.waiting === candidate ? 'APPLY_RELEASE' : 'CLAIM_RELEASE'
    const decision = await askWorker(candidate, { type, id: published.id })
    if (decision.id !== published.id) { fail(decision.error === 'other-windows' ? 'other-windows' : 'activation'); return }
    for (let elapsed = 0; navigator.serviceWorker.controller !== candidate && elapsed < 12_000; elapsed += 150) await wait(150)
    if (navigator.serviceWorker.controller !== candidate) {
      const controlled = navigator.serviceWorker.controller
      const actual = controlled && await askWorker(controlled, { type: 'GET_RELEASE' })
      if (!actual || actual.id !== published.id || actual.version !== published.version) { fail('activation'); return }
    }
    saveStored(appliedKey, published, true)
    if (recovery) window.location.replace('/')
    else window.location.reload()
  } catch {
    fail(navigator.onLine === false ? 'network' : phase)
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
