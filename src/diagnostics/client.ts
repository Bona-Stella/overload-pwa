import { appVersion, isAppVersion } from '../pwa/version-policy.ts'

export const diagnosticPath = '/api/v1/diagnostics/client'
const storageKey = 'overload.diagnostics.v1'
const ttl = 24 * 60 * 60 * 1000
const queueLimit = 100
const byteLimit = 128 * 1024
const batchLimit = 8
const maxAttempts = 5
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const release = /^[a-f0-9]{24}$/

const events = {
  'client.boot.failed': ['STARTUP', 'ASSET'],
  'client.render.failed': ['RENDER'],
  'client.javascript.failed': ['UNCAUGHT', 'REJECTION'],
  'client.http.failed': ['HTTP', 'NETWORK', 'TIMEOUT', 'BODY', 'MIME'],
  'client.response.invalid': ['DTO'],
  'client.storage.failed': ['OPEN', 'UPGRADE', 'BLOCKED', 'READ', 'WRITE', 'TRANSACTION', 'QUOTA', 'RESTORE'],
  'workout.sync.failed': ['LOCAL', 'SEND', 'ACK_UNKNOWN', 'READBACK', 'EDITOR_CHANGED', 'GENERATION_CHANGED', 'AUTO_CLOSED'],
  'workout.sync.recovered': ['READBACK', 'REPLAY', 'ACK', 'AUTO_CLOSED'],
  'pwa.update.failed': ['POLICY', 'RELEASE', 'REGISTRATION', 'INSTALL', 'DOWNLOAD', 'ASSET', 'HASH', 'CACHE', 'ACTIVATION', 'MESSAGE', 'VERIFICATION'],
  'pwa.update.deferred': ['OTHER_WINDOWS', 'UNSAVED', 'WORKOUT', 'UNKNOWN'],
  'pwa.update.recovered': ['VERIFICATION'],
} as const

type EventName = keyof typeof events
const components = ['app', 'auth', 'workout', 'routines', 'catalog', 'statistics', 'deload', 'settings', 'pwa'] as const
type Component = typeof components[number]
const exceptionTypes = ['TypeError', 'SyntaxError', 'ReferenceError', 'RangeError', 'AbortError', 'TimeoutError',
  'QuotaExceededError', 'SecurityError', 'NotAllowedError', 'NotSupportedError', 'VersionError', 'NotFoundError',
  'InvalidStateError', 'UnknownError', 'DataError', 'ConstraintError', 'NetworkError', 'Other'] as const
type ExceptionType = typeof exceptionTypes[number]

type Event = {
  schemaVersion: 1; diagnosticId: string; occurredAt: string; buildVersion: string; releaseId?: string
  execution: 'browser' | 'standalone'; event: EventName; component: Component; errorCode: string
  status?: number; requestId?: string; proxyRequestId?: string; exceptionType?: ExceptionType; durationMs?: number
}
type DiagnosticReceipt = {
  receivedId: () => string | undefined
  subscribe: (listener: () => void) => () => void
}
export type DiagnosticReference = Pick<Event, 'event' | 'errorCode' | 'occurredAt'> & { receipt?: DiagnosticReceipt }
type Entry = { event: Event; attempts: number; accept?: () => void }
type DiagnosticOptions = {
  now: () => number; send: (body: string, signal: AbortSignal) => Promise<{ status: number; retryAfter?: number }>
  store?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>; online: () => boolean; id: () => string
}
export type HttpEvidence = {
  component: Component; status?: number; requestId?: string; proxyRequestId?: string; contentType?: string; durationMs?: number
}
export type HttpStage = 'cancelled' | 'timeout' | 'network' | 'http' | 'body' | 'mime' | 'dto'

const includes = (values: readonly unknown[], value: unknown) => values.includes(value)
const validId = (value: unknown): value is string => typeof value === 'string' && uuid.test(value)
const statusCode = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 100 && Number(value) <= 599
const duration = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 120_000
const keyNames = new Set(['schemaVersion', 'diagnosticId', 'occurredAt', 'buildVersion', 'releaseId', 'execution',
  'event', 'component', 'errorCode', 'status', 'requestId', 'proxyRequestId', 'exceptionType', 'durationMs'])

function validEvent(value: unknown, now: number): value is Event {
  if (!value || typeof value !== 'object') return false
  const e = value as Event
  const at = typeof e.occurredAt === 'string' && e.occurredAt.length === 24 ? Date.parse(e.occurredAt) : NaN
  return Object.keys(e).every(key => keyNames.has(key)) && e.schemaVersion === 1 && validId(e.diagnosticId)
    && at > now - ttl && at <= now + 60_000 && isAppVersion(e.buildVersion) && e.buildVersion.length <= 32
    && (e.releaseId === undefined || typeof e.releaseId === 'string' && release.test(e.releaseId))
    && (e.execution === 'browser' || e.execution === 'standalone') && Object.hasOwn(events, e.event)
    && includes(events[e.event], e.errorCode) && includes(components, e.component)
    && (e.status === undefined || statusCode(e.status)) && (e.requestId === undefined || validId(e.requestId))
    && (e.proxyRequestId === undefined || validId(e.proxyRequestId))
    && (e.exceptionType === undefined || includes(exceptionTypes, e.exceptionType))
    && (e.durationMs === undefined || duration(e.durationMs))
}

export function diagnosticQueue({ now, send, store, online, id }: DiagnosticOptions) {
  let entries: Entry[] = []
  let inFlight: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let nextSend = 0
  try {
    const saved = store?.getItem(storageKey)
    if (saved && saved.length <= byteLimit) {
      const value: unknown = JSON.parse(saved)
      if (Array.isArray(value)) entries = value.slice(-queueLimit).filter(row =>
        validEvent(row?.event, now()) && Number.isInteger(row.attempts) && row.attempts >= 0 && row.attempts < maxAttempts)
        .map(({ event, attempts }) => ({ event, attempts }))
    }
  } catch { /* Unavailable storage does not disable in-memory diagnostics. */ }

  function save() {
    entries = entries.filter(entry => validEvent(entry.event, now())).slice(-queueLimit)
    while (JSON.stringify(entries).length > byteLimit) entries.shift()
    try {
      if (entries.length) store?.setItem(storageKey, JSON.stringify(entries))
      else store?.removeItem(storageKey)
    } catch { /* Memory queue remains bounded even when storage quota is exhausted. */ }
  }

  function schedule() {
    if (!entries.length || inFlight || timer || !online()) return
    timer = setTimeout(() => { timer = undefined; void flush() }, Math.max(1000, nextSend - now()))
  }

  async function flush() {
    save()
    if (inFlight || !online() || !entries.length || now() < nextSend) { schedule(); return }
    const batch = entries.slice(0, batchLimit)
    const active = new AbortController()
    inFlight = active
    const timeout = setTimeout(() => active.abort(), 5000)
    let retry = true
    let delay = 1000
    try {
      const result = await send(JSON.stringify({ events: batch.map(item => item.event) }), active.signal)
      retry = result.status === 429 || result.status >= 500
      if (result.status === 429) delay = Math.max(delay, Math.min(300, result.retryAfter ?? 0) * 1000)
      if (result.status === 204 && inFlight === active) for (const entry of batch) entry.accept?.()
    } catch { /* Disconnected or response unknown. The same IDs are used on retry. */ }
    finally {
      clearTimeout(timeout)
      if (inFlight === active) {
        inFlight = undefined
        const handled = new Set(batch)
        entries = entries.filter(entry => !handled.has(entry) || retry && ++entry.attempts < maxAttempts)
        nextSend = now() + Math.max(delay, retry ? 5000 * 2 ** Math.max(...batch.map(e => e.attempts)) : 0)
        save()
        schedule()
      }
    }
  }

  function add(event: Omit<Event, 'schemaVersion' | 'diagnosticId' | 'occurredAt'>, timestamp = now()) {
    const value: Event = { ...event, schemaVersion: 1, diagnosticId: id(), occurredAt: new Date(timestamp).toISOString() }
    if (!validEvent(value, timestamp)) return
    if (entries.some(({ event: old }) => old.event === value.event && old.component === value.component
      && old.errorCode === value.errorCode && old.requestId === value.requestId && old.status === value.status
      && timestamp - Date.parse(old.occurredAt) < 30_000)) return
    let received: string | undefined
    const listeners = new Set<() => void>()
    entries.push({ event: value, attempts: 0, accept: () => {
      received = value.diagnosticId
      for (const listener of listeners) listener()
      listeners.clear()
    } })
    save()
    schedule()
    return { receivedId: () => received, subscribe(listener: () => void) {
      if (!received) listeners.add(listener)
      return () => { listeners.delete(listener) }
    } } satisfies DiagnosticReceipt
  }

  function clear() {
    entries = []
    inFlight?.abort()
    inFlight = undefined
    clearTimeout(timer)
    timer = undefined
    nextSend = 0
    save()
  }

  save()
  return { add, flush, clear, schedule }
}

declare const __OVERLOAD_DIAGNOSTICS_ENABLED__: boolean
let active: ReturnType<typeof diagnosticQueue> | undefined
let confirmedRelease: string | undefined
let execution: Event['execution'] = 'browser'

export function diagnosticContext() {
  return { buildVersion: appVersion, releaseId: confirmedRelease, execution }
}

export function startDiagnostics() {
  if (active || typeof window === 'undefined') return
  execution = (navigator as Navigator & { standalone?: boolean }).standalone || window.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser'
  if (typeof __OVERLOAD_DIAGNOSTICS_ENABLED__ === 'undefined' || !__OVERLOAD_DIAGNOSTICS_ENABLED__) return
  let store: Storage | undefined
  try { store = window.sessionStorage } catch { /* Browser can deny storage access. */ }
  active = diagnosticQueue({
    now: Date.now, online: () => navigator.onLine !== false, id: () => crypto.randomUUID(), store,
    async send(body, signal) {
      const response = await fetch(diagnosticPath, { method: 'POST', credentials: 'omit', redirect: 'error',
        cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body, signal })
      return { status: response.status, retryAfter: Number(response.headers.get('Retry-After')) || undefined }
    },
  })
  window.addEventListener('online', active.schedule)
  window.addEventListener('error', (event: globalThis.Event) => {
    if (event instanceof ErrorEvent) recordDiagnostic('client.javascript.failed', 'app', 'UNCAUGHT', undefined, event.error)
    else if (event.target instanceof HTMLScriptElement || event.target instanceof HTMLLinkElement) recordDiagnostic('client.boot.failed', 'app', 'ASSET')
  }, true)
  window.addEventListener('unhandledrejection', event => {
    if (event.reason?.name !== 'AbortError' && event.reason?.stage !== 'cancelled') {
      recordDiagnostic('client.javascript.failed', 'app', 'REJECTION', undefined, event.reason)
    }
  })
  navigator.serviceWorker?.addEventListener('message', ({ data, source }) => {
    if (source instanceof ServiceWorker && data?.type === 'OVERLOAD_DIAGNOSTIC' && includes(events['pwa.update.failed'], data.code)) {
      recordDiagnostic('pwa.update.failed', 'pwa', data.code)
    }
  })
  active.schedule()
}

export function diagnosticRelease(id: string) {
  if (release.test(id)) confirmedRelease = id
}

export function clearDiagnostics() { active?.clear() }

export function recordDiagnostic(event: EventName, component: Component, errorCode: string, http?: HttpEvidence, failure?: unknown, timestamp = Date.now()): DiagnosticReference | undefined {
  if (!includes(events[event], errorCode)) return
  const details = { event, errorCode, occurredAt: new Date(timestamp).toISOString() }
  if (!active || !appVersion) return details
  try {
    const name = failure instanceof Error || failure instanceof DOMException ? failure.name : undefined
    const receipt = active.add({ event, component, errorCode, buildVersion: appVersion, execution, releaseId: confirmedRelease,
      status: http?.status, requestId: http?.requestId, proxyRequestId: http?.proxyRequestId, durationMs: http?.durationMs,
      exceptionType: name ? includes(exceptionTypes, name) ? name as ExceptionType : 'Other' : undefined }, timestamp)
    return { ...details, receipt }
  } catch { /* Diagnostics must never change the caller's outcome. */ }
  return details
}

/** index.html keeps a failed start because this module had not loaded yet. */
export function reportStartupFailure(now = Date.now()) {
  try {
    const saved = localStorage.getItem('overload.startupFailure')
    if (!saved) return
    localStorage.removeItem('overload.startupFailure')
    const { code, at, status } = JSON.parse(saved) as { code?: unknown; at?: unknown; status?: unknown }
    if (typeof code !== 'string' || typeof at !== 'number' || at > now || now - at > ttl) return
    recordDiagnostic('client.boot.failed', 'app', code, { component: 'app', status: statusCode(status) ? status : undefined }, undefined, at)
  } catch { /* A damaged or unavailable record must not stop the app. */ }
}

function httpComponent(path: string): Component {
  const section = path.split(/[/?]/, 4)[3] ?? ''
  if (section === 'auth' || section === 'account') return 'auth'
  if (section.startsWith('deload')) return 'deload'
  if (section === 'statistics' || section === 'approved-weight-growth') return 'statistics'
  if (section === 'routines' || section === 'training-schedule') return 'routines'
  if (section === 'standard-exercises' || section === 'manufacturers') return 'catalog'
  if (section === 'workout-settings' || section === 'support') return 'settings'
  return 'workout'
}

export function httpEvidence(path: string, started: number, response?: Response): HttpEvidence {
  const server = response?.headers?.get('X-Request-ID'), proxy = response?.headers?.get('X-Overload-Review-Request')
  const type = response?.headers?.get('Content-Type')?.split(';', 1)[0]?.toLowerCase()
  return { component: httpComponent(path), durationMs: Math.min(120_000, Math.round(performance.now() - started)), status: response?.status,
    requestId: validId(server) ? server : undefined, proxyRequestId: validId(proxy) ? proxy : undefined,
    contentType: type && /^(?:application|text)\/[a-z0-9.+-]{1,40}$/.test(type) ? type : undefined }
}

export function recordHttpError(stage: HttpStage, http: HttpEvidence) {
  if (stage === 'cancelled' || http.status && http.status < 500 && stage !== 'dto' && http.status >= 400) return
  if (stage === 'dto') return recordDiagnostic('client.response.invalid', http.component, 'DTO', http)
  return recordDiagnostic('client.http.failed', http.component, stage.toUpperCase(), http)
}
