import { validNoticeDetail, validNoticeList } from '../notices/contract.ts'
import { signupDocuments } from './legal-document.ts'
import { counter } from '../workout-online/validation.ts'
import { routineExportPath, routineImportPath } from '../workout-online/routine-file.ts'
import { combinationMemoRoot, memoLoadTypes } from '../workout-online/combination-memo-contract.ts'
import { appVersion } from '../../pwa/version-policy.ts'
import { withAppWrite } from '../../pwa/update-write-lock.ts'
import { isMaskedEmail } from './email-display.ts'
import { httpEvidence, recordHttpError } from '../../diagnostics/client.ts'
import type { DiagnosticReference, HttpEvidence, HttpStage } from '../../diagnostics/client.ts'
import { suspensionReason } from './suspension.ts'
import type { SuspensionReason } from './suspension.ts'
import type { InquiryRequest } from '../support/inquiry.ts'

export type AccountTier = 'TEST' | 'FREE' | 'PLUS'
export type DemoWindow = { publicDemoDeviceId: string; demoIdleDeadline: number; demoAbsoluteDeadline: number }
export type ServerSession = { userId: string; tier: AccountTier } & Partial<DemoWindow>

function demoWindow(data: Record<string, unknown>): DemoWindow {
  const instant = (value: unknown) => typeof value === 'string' ? Date.parse(value) : NaN
  const checked = instant(data.checkedAt), idle = instant(data.idleExpiresAt), absolute = instant(data.absoluteExpiresAt)
  if (!uuid(data.deviceId) || !Number.isFinite(checked) || !(idle > checked) || !(absolute > checked)) throw new AuthError('RESPONSE_INVALID')
  const now = Date.now()
  return { publicDemoDeviceId: data.deviceId, demoIdleDeadline: now + idle - checked, demoAbsoluteDeadline: now + absolute - checked }
}
export type Identity = { id: string; provider: 'email' | 'google' }
export type Contact = { status: 'VERIFIED'; maskedEmail: string; emailProof: { verifiedAt: string; validUntil: number | null } | null }
export type GoogleSignup = { attemptId: string; link: boolean; maskedEmail: string }
export type OtpRequestWait = { kind: 'RESEND_COOLDOWN' | 'REQUEST_LIMIT'; milliseconds: number }
type Csrf = { headerName: string; token: string }
export class AuthError extends Error {
  beforeDispatch = false
  suspension?: SuspensionReason
  readonly status: number
  readonly code: string
  readonly retryAfter: number
  readonly requestId?: string
  readonly proxyRequestId?: string
  readonly contentType?: string
  readonly stage?: HttpStage
  readonly component?: HttpEvidence['component']
  readonly occurredAt = new Date().toISOString()
  readonly diagnostic?: DiagnosticReference
  readonly requestWait?: OtpRequestWait
  constructor(code: string, status = 0, retryAfter = 0, stage?: HttpStage, evidence?: HttpEvidence,
    requestWait?: OtpRequestWait) {
    super('인증 요청을 완료하지 못했어요.')
    this.name = 'AuthError'; this.code = code; this.status = status; this.retryAfter = retryAfter
    this.requestId = evidence?.requestId
    this.proxyRequestId = evidence?.proxyRequestId
    this.contentType = evidence?.contentType
    this.stage = stage
    this.component = evidence?.component
    this.requestWait = requestWait
    if (stage && evidence) this.diagnostic = recordHttpError(stage, evidence)
  }
}
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
function otpRequestWait(value: unknown): OtpRequestWait | undefined {
  if (!object(value) || (value.kind !== 'RESEND_COOLDOWN' && value.kind !== 'REQUEST_LIMIT')
    || typeof value.retryAt !== 'string' || typeof value.checkedAt !== 'string') return
  const milliseconds = Date.parse(value.retryAt) - Date.parse(value.checkedAt)
  if (Number.isFinite(milliseconds) && milliseconds <= 3_600_000) return { kind: value.kind, milliseconds: Math.max(0, milliseconds) }
}
function retrySeconds(header: string) {
  if (/^\d+$/.test(header)) return Math.min(86400, Number(header))
  if (!/^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(header)) return 0
  const date = Date.parse(header)
  return Number.isFinite(date) ? Math.max(0, Math.min(86400, Math.ceil((date - Date.now()) / 1000))) : 0
}
function closedWorkoutPage(path: string, method: string, body: unknown) {
  if (method !== 'GET' || body !== undefined || !path.startsWith('/api/v1/workout-sessions/closed') || /[\s\\#]/.test(path)) return false
  const url = new URL(path, 'https://local.invalid'), keys = [...url.searchParams.keys()]
  if (new Set(keys).size !== keys.length) return false
  const params = url.searchParams
  const view = params.get('view'), limit = params.get('limit'), cursor = params.get('cursor')
  const allowed = ['limit', 'cursor', 'sessionScope']
  if (!validRecordSessionScope(params)) return false
  if (limit !== null && !/^(?:[1-9]|[1-4][0-9]|50)$/.test(limit)
    || cursor !== null && !/^[A-Za-z0-9_-]{1,240}$/.test(cursor)) return false
  if (url.pathname === '/api/v1/workout-sessions/closed/routine-candidates') {
    return keys.every(key => [...allowed, 'q'].includes(key))
  }
  if (url.pathname !== '/api/v1/workout-sessions/closed') return false
  allowed.push('view')
  if (view === 'MONTH') {
    if (!/^(?!0000)\d{4}-(?:0[1-9]|1[0-2])$/.test(params.get('month') ?? '')) return false
    allowed.push('month')
  } else if (view === 'RECENT_7_DAYS') {
    allowed.push('timeZone')
  } else if (view === 'SEARCH') {
    const by = params.get('searchBy'), target = params.get('target') ?? ''
    if (by === 'ROUTINE' ? !uuid(target.startsWith('deload:') ? target.slice(7) : target)
      : by !== 'EXERCISE' || !/^[a-f0-9]{64}$/.test(target)) return false
    allowed.push('searchBy', 'target')
  } else if (view !== 'ALL' && view !== 'RECENT_PERFORMED') return false
  return keys.every(key => allowed.includes(key))
}

function trainingScheduleRequest(path: string, method: string, body: unknown) {
  const root = '/api/v1/weekly-schedule'
  if (method === 'GET') return body === undefined && path === root
  if (!object(body)) return false
  if (method === 'POST') return path === root + '/presets'
  if (method === 'PUT' && (path === root + '/active' || path === root + '/rotation')) return true
  const preset = /^\/api\/v1\/weekly-schedule\/presets\/([^/]+)(\/(?:assignments|name))?$/.exec(path)
  return !!preset && uuid(preset[1]) && (preset[2] ? method === 'PUT' : method === 'DELETE')
}

const deloadRoot = '/api/v1/deload-periods'
export function deloadPreviewRequest(path: string) {
  if (path === deloadRoot + '/preview') return true
  const preview = /^\/api\/v1\/deload-periods\/([^/]+)\/method\/preview$/.exec(path)
  return !!preview && uuid(preview[1])
}
export function deloadWriteRequest(path: string, method: string, body: unknown) {
  if (!object(body) || !counter(body.dataGeneration)) return false
  if (method === 'POST') {
    const end = /^\/api\/v1\/deload-periods\/([^/]+)\/(complete|cancel)$/.exec(path)
    const createRoutine = /^\/api\/v1\/deload-periods\/([^/]+)\/routines$/.exec(path)
    const notice = path.endsWith('/completion-notice') && path.startsWith(deloadRoot + '/')
      && uuid(path.slice(deloadRoot.length + 1, -'/completion-notice'.length))
    return uuid(body.requestId) && (path === deloadRoot || notice || counter(body.expectedVersion)
      && (!!end && uuid(end[1]) || !!createRoutine && uuid(createRoutine[1])))
  }
  if (method === 'PUT' && (path === '/api/v1/deload-analysis/settings' || path === '/api/v1/deload-analysis/policy')) return counter(body.expectedVersion)
  const bulk = /^\/api\/v1\/deload-periods\/([^/]+)\/routines$/.exec(path)
  if (bulk) return method === 'DELETE' && uuid(bulk[1]) && counter(body.expectedVersion) && uuid(body.requestId)
    && Array.isArray(body.routines) && body.routines.length > 0
    && body.routines.every(target => object(target) && uuid(target.id) && counter(target.expectedVersion))
  const returning = /^\/api\/v1\/deload-periods\/([^/]+)\/return-to-general$/.exec(path)
  if (returning) return method === 'PUT' && uuid(returning[1]) && Object.keys(body).length === 1
  const route = /^\/api\/v1\/deload-periods\/([^/]+)\/(method|schedule|routines\/([^/]+)(\/retention)?)$/.exec(path)
  return !!route && uuid(route[1]) && (!route[3] || uuid(route[3])) && counter(body.expectedVersion) && uuid(body.requestId)
    && (method === 'PUT' && (!route[4] || typeof body.retained === 'boolean') || method === 'DELETE' && !!route[3] && !route[4])
}

function deloadRequest(path: string, method: string, body: unknown) {
  if (method !== 'GET') return deloadWriteRequest(path, method, body) || method === 'POST' && deloadPreviewRequest(path)
    && object(body) && counter(body.dataGeneration) && (path === deloadRoot + '/preview' || counter(body.expectedVersion))
  if (body !== undefined) return false
  if (['/api/v1/deload-analysis', deloadRoot + '/current', deloadRoot + '/eligibility', deloadRoot + '/options'].includes(path)) return true
  if (path === deloadRoot + '/history' || /^\/api\/v1\/deload-periods\/history\?offset=(0|[1-9]\d{0,9})$/.test(path)) return true
  if (path.startsWith(deloadRoot + '/') && uuid(path.slice(deloadRoot.length + 1))) return true
  const methodOptions = /^\/api\/v1\/deload-periods\/([^/]+)\/method\/options$/.exec(path)
  if (methodOptions && uuid(methodOptions[1])) return true
  const preset = /^\/api\/v1\/deload-periods\/options\?presetId=([^&]+)$/.exec(path)
  return !!preset && uuid(preset[1])
}

function validRecordSessionScope(query: URLSearchParams) {
  return !query.has('sessionScope') || ['GENERAL', 'DELOAD', 'ALL'].includes(query.get('sessionScope') ?? '')
}

function statisticsRequest(path: string, method: string, body: unknown) {
  if (method !== 'GET' || body !== undefined || /[\s\\#]/.test(path)) return false
  const queryStart = path.indexOf('?')
  if (queryStart === -1) return path === '/api/v1/statistics/performed-exercises' || path === '/api/v1/statistics/deload-record-dates'
  const pathname = path.slice(0, queryStart), query = new URLSearchParams(path.slice(queryStart + 1))
  let required: string[], optional: string[] = []
  if (pathname === '/api/v1/statistics/overview') {
    required = ['fromDate', 'toDateExclusive']
    optional = ['sessionScope']
  }
  else if (pathname === '/api/v1/statistics/trend') {
    required = ['fromDate', 'toDateExclusive', 'dimension']
    optional = ['target', 'sessionScope']
  } else if (pathname === '/api/v1/statistics/performed-exercises') {
    if (query.has('fromDate') !== query.has('toDateExclusive')) return false
    required = []
    optional = ['fromDate', 'toDateExclusive', 'kind', 'groupBy', 'q', 'regionCode', 'limit', 'cursor', 'sessionScope']
  }
  else if (pathname === '/api/v1/statistics/weekly-muscle-plan') {
    if (!uuid(query.get('presetId'))) return false
    required = ['presetId']
  } else {
    const growth = /^\/api\/v1\/statistics\/growth\/exercises(?:\/([^/]+))?$/.exec(pathname)
    if (!growth || growth[1] !== undefined && !uuid(growth[1])) return false
    required = ['period', 'timeZone']
    optional = growth[1] === undefined ? ['q', 'offset', 'groupCode'] : ['cursor']
    if (query.has('cursor') && !/^[A-Za-z0-9_-]{1,240}$/.test(query.get('cursor')!)) return false
  }
  const keys = [...query.keys()]
  return new Set(keys).size === keys.length && required.every(key => query.has(key))
    && keys.every(key => required.includes(key) || optional.includes(key))
    && validRecordSessionScope(query)
    && (!query.has('groupCode') || ['CHEST','BACK','SHOULDERS','ARMS','LEGS','CORE','CARDIO','OTHER'].includes(query.get('groupCode')!))
}

function exerciseDetailRequest(path: string, method: string, body: unknown) {
  const match = /^\/api\/v1\/standard-exercises\/([^/]+)$/.exec(path)
  return method === 'GET' && body === undefined && !!match && uuid(match[1])
}

export function exerciseDemoRequest(path: string) {
  const match = /^\/api\/v1\/standard-exercises\/([^/]+)\/demo-video$/.exec(path)
  return !!match && uuid(match[1])
}

function combinationMemoRequest(path: string, method: string, body: unknown) {
  if (!path.startsWith(combinationMemoRoot) || /[\s\\#]/.test(path)) return false
  if (!(method === 'GET' && body === undefined || method === 'PUT' && object(body))) return false
  const split = path.indexOf('?')
  const id = path.slice(combinationMemoRoot.length, split === -1 ? undefined : split)
  if (!uuid(id)) return false
  const query = new URLSearchParams(split === -1 ? '' : path.slice(split + 1))
  const keys = [...query.keys()]
  return new Set(keys).size === keys.length && keys.every(key => key === 'manufacturerId' ? uuid(query.get(key))
    : key === 'loadType' && memoLoadTypes.includes(query.get(key) ?? ''))
}

export type LoginDevice = {
  deviceId: string; current: boolean; status: 'SIGNED_IN'
  os: string | null; browser: string | null; deviceType: 'DESKTOP' | 'MOBILE' | 'TABLET' | null
  executionEnvironment: ExecutionEnvironment | null
  loginStartedAt: string; lastAuthenticatedAt: string
}
export type ExecutionEnvironment = 'BROWSER' | 'STANDALONE'
export type LoginDevices = { userId: string; currentDeviceId: string | null; devices: LoginDevice[] }
export type DeviceLogout = { scope: 'DEVICE'; deviceId: string } | { scope: 'OTHERS' | 'ALL' }
type DeviceRevocation = { userId: string; revokedDeviceCount: number; revokedSessionCount: number; currentSessionRevoked: boolean }

function loginDevice(value: unknown): value is LoginDevice {
  const label = (item: unknown) => item === null || typeof item === 'string' && item.length <= 60 && item.length > 0
  const instant = (item: unknown) => typeof item === 'string' && Number.isFinite(Date.parse(item))
  return object(value) && uuid(value.deviceId) && typeof value.current === 'boolean' && value.status === 'SIGNED_IN'
    && label(value.os) && label(value.browser) && (value.deviceType === null || value.deviceType === 'DESKTOP' || value.deviceType === 'MOBILE' || value.deviceType === 'TABLET')
    && (value.executionEnvironment === null || value.executionEnvironment === 'BROWSER' || value.executionEnvironment === 'STANDALONE')
    && instant(value.loginStartedAt) && instant(value.lastAuthenticatedAt)
}

export const workoutResetPath = '/api/v1/account/workout-reset'

export class AuthApi {
  protected csrf: Csrf | null = null
  private csrfGeneration = 0
  private readonly fetcher: typeof fetch
  private readonly timeoutMs: number
  constructor(fetcher: typeof fetch = (input, init) => fetch(input, init), timeoutMs = 10_000) { this.fetcher = fetcher; this.timeoutMs = timeoutMs }
  clearCsrf() { this.csrfGeneration++; this.csrf = null }
  protected call(path: string, method = 'GET', body?: unknown, csrf?: Csrf, parent?: AbortSignal, beforeDispatch?: () => void) {
    const generation = this.csrfGeneration
    const send = () => {
      // The shared update lock can be granted after the caller's eligibility changed.
      beforeDispatch?.()
      if (csrf && generation !== this.csrfGeneration) throw Object.assign(new AuthError('REQUEST_SUPERSEDED'), { beforeDispatch: true })
      return this.send(path, method, body, csrf, parent)
    }
    return method === 'GET' ? send() : withAppWrite(send, () => new AuthError('UPDATE_IN_PROGRESS', 0, 0, 'cancelled'))
  }
  private async send(path: string, method: string, body?: unknown, csrf?: Csrf, parent?: AbortSignal) {
    const started = performance.now()
    let evidence = httpEvidence(path, started)
    const controller = new AbortController()
    const cancel = () => controller.abort()
    parent?.addEventListener('abort', cancel, { once: true })
    if (parent?.aborted) cancel()
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs)
    try {
      const response = await this.fetcher(path, { method, credentials: 'include', cache: 'no-store', redirect: 'error', signal: controller.signal,
        headers: { Accept: 'application/json', 'X-Workout-Recovery': '1', ...(appVersion ? { 'X-App-Version': appVersion } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(csrf ? { [csrf.headerName]: csrf.token } : {}) },
        ...(body === undefined ? {} : { body: path === routineImportPath && typeof body === 'string' ? body : JSON.stringify(body) }) })
      evidence = httpEvidence(path, started, response)
      if (method === 'GET') controller.signal.throwIfAborted()
      if (response.status === 401) this.clearCsrf()
      const retryAfter = retrySeconds(response.headers?.get('Retry-After') ?? '')
      let data: unknown = null
      if (response.status !== 204) {
        try { data = path === routineExportPath && response.ok ? await response.blob() : await response.json() }
        catch {
          const stage = parent?.aborted ? 'cancelled' : controller.signal.aborted ? 'timeout' : 'body'
          throw new AuthError(controller.signal.aborted ? 'TIMEOUT' : 'RESPONSE_INVALID', response.status, retryAfter, stage, evidence)
        }
      }
      if (method === 'GET') controller.signal.throwIfAborted()
      if (!response.ok) {
        const code = object(data) && typeof data.code === 'string' && /^[A-Z_]{1,80}$/.test(data.code) ? data.code : 'REQUEST_FAILED'
        if (code === 'CSRF_INVALID' || response.status === 401) this.clearCsrf()
        const requestWait = object(data) && (code === 'OTP_RATE_LIMITED' || code === 'OTP_UNAVAILABLE')
          ? otpRequestWait(data.requestWait) : undefined
        const failure = new AuthError(code, response.status, retryAfter, 'http', evidence, requestWait)
        if (code === 'ACCOUNT_SUSPENDED') failure.suspension = suspensionReason(object(data) ? data.reason : undefined)
        throw failure
      }
      return { status: response.status, data, contentType: response.headers.get('Content-Type'), requestId: evidence.requestId ?? null, evidence,
        ...(path === routineExportPath ? { attachment: response.headers.get('Content-Disposition') } : {}) }
    } catch (error) {
      if (error instanceof AuthError) throw error
      const stage = parent?.aborted ? 'cancelled' : controller.signal.aborted ? 'timeout' : 'network'
      throw new AuthError(controller.signal.aborted ? 'TIMEOUT' : 'NETWORK', evidence.status ?? 0, 0, stage,
        { ...evidence, durationMs: httpEvidence(path, started).durationMs })
    } finally { clearTimeout(timeout); parent?.removeEventListener('abort', cancel) }
  }
  /** Uses the existing in-memory CSRF token; the controller prepares writes and fences the account. */
  async workoutRequest(path: string, method: string, body: unknown, signal: AbortSignal, prepared?: Csrf & { generation: number }) {
    if ((path === '/api/v1/workout-sessions/closed' || path.split('?')[0] === '/api/v1/workout-sessions/closed/routine-candidates')
      && !closedWorkoutPage(path, method, body)) throw new AuthError('INVALID_REQUEST', 400)
    const reset = path === workoutResetPath && method === 'POST' && object(body)
      && Object.keys(body).length === 1 && counter(body.expectedDataGeneration)
    if (path.startsWith('/api/v1/workout-sessions/deload/') && (method !== 'GET' || body !== undefined
      || !uuid(path.slice('/api/v1/workout-sessions/deload/'.length)))) throw new AuthError('INVALID_REQUEST', 400)
    if (path === '/api/v1/workout-sessions/deload' && (method !== 'POST' || !object(body)
      || !uuid(body.planId) || !counter(body.expectedPlanVersion) || Object.hasOwn(body, 'routineId') || Object.hasOwn(body, 'periodId'))) throw new AuthError('INVALID_REQUEST', 400)
    if (!reset && !/^\/api\/v1\/(workout-settings|routines|workout-sessions)(\/[-a-zA-Z0-9]+)*$/.test(path) && !(method === 'GET' && body === undefined && (exerciseDemoRequest(path) || ['/api/v1/standard-exercises/search-data', '/api/v1/standard-exercises/catalog', '/api/v1/standard-exercises/cardio-choices', '/api/v1/manufacturers'].includes(path))) && !exerciseDetailRequest(path, method, body) && !closedWorkoutPage(path, method, body) && !statisticsRequest(path, method, body) && !trainingScheduleRequest(path, method, body) && !deloadRequest(path, method, body) && !combinationMemoRequest(path, method, body)
      || !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) throw new AuthError('INVALID_REQUEST', 400)
    if ((path === routineImportPath || path === routineExportPath) && (method !== 'POST'
      || (path === routineImportPath ? typeof body !== 'string' : !object(body)))) throw new AuthError('INVALID_REQUEST', 400)
    const csrf = prepared ?? this.csrf
    if (method !== 'GET' && (!csrf || prepared && prepared.generation !== this.csrfGeneration)) {
      throw Object.assign(new AuthError('CSRF_INVALID', 403), { beforeDispatch: true })
    }
    const result = await this.call(path, method, body, method === 'GET' ? undefined : csrf!, signal)
    if (result.status !== 204 && !/^application\/json(?:\s*;|$)/i.test(result.contentType ?? '')) {
      throw new AuthError('RESPONSE_INVALID', result.status, 0, 'mime', result.evidence)
    }
    return result
  }
  async noticeList(owner: string, signal: AbortSignal) {
    const { data, status, evidence } = await this.call('/api/v1/notices', 'GET', undefined, undefined, signal)
    if (status !== 200 || !validNoticeList(data, owner)) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    return data.items
  }
  async noticeDetail(owner: string, id: string, signal: AbortSignal) {
    if (!uuid(id)) throw new AuthError('INVALID_REQUEST', 400)
    const { data, status, evidence } = await this.call('/api/v1/notices/' + id, 'GET', undefined, undefined, signal)
    if (status !== 200 || !validNoticeDetail(data, owner, id)) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    return data
  }
  async markNoticeRead(owner: string, id: string, revision: number, signal: AbortSignal) {
    if (!uuid(id) || !uuid(owner) || !Number.isSafeInteger(revision) || revision < 1) throw new AuthError('INVALID_REQUEST', 400)
    const result = await this.ownedWrite('/api/v1/notices/' + id + '/read', 'PUT', { expectedUserId: owner, revision }, signal)
    if (result.status !== 204) throw new AuthError('RESPONSE_INVALID', result.status, 0, 'dto', result.evidence)
  }
  async submitInquiry(request: InquiryRequest) {
    const { status, data, evidence } = await this.ownedWrite('/api/v1/support/inquiries', 'POST', request)
    if (status !== 201 || !object(data) || data.id !== request.requestId) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
  }
  /** The body names its owner, so a rejected token can be replaced without reaching another account. */
  private async ownedWrite(path: string, method: 'POST' | 'PUT', body: { expectedUserId: string } & Record<string, unknown>, signal?: AbortSignal) {
    if (!this.csrf) await this.refreshCsrf()
    const send = () => this.call(path, method, body, this.csrf!, signal)
    return send().catch(async error => {
      if (!(error instanceof AuthError) || error.code !== 'CSRF_INVALID' || signal?.aborted) throw error
      await this.refreshCsrf()
      return send()
    })
  }
  async refreshCsrf(signal?: AbortSignal) {
    // Parallel writes may still be verifying their owner. Only invalidation retires their tokens.
    const generation = this.csrfGeneration
    const { status, data, evidence } = await this.call('/api/v1/auth/csrf', 'GET', undefined, undefined, signal)
    if (status !== 200 || !object(data) || typeof data.token !== 'string' || !data.token || data.token.length > 4096
      || typeof data.headerName !== 'string' || !/^X-[A-Za-z0-9-]{1,60}$/.test(data.headerName)) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    if (generation !== this.csrfGeneration) throw new AuthError('REQUEST_SUPERSEDED')
    this.csrf = { token: data.token, headerName: data.headerName }
    return { ...this.csrf, generation }
  }
  private async post(path: string, body: unknown) {
    if (!this.csrf) await this.refreshCsrf()
    const csrf = this.csrf
    if (!csrf) throw new AuthError('RESPONSE_INVALID')
    return this.call(path, 'POST', body, csrf)
  }
  async session(signal?: AbortSignal): Promise<ServerSession | null> {
    try {
      const { status, data, evidence } = await this.call('/api/v1/auth/session', 'GET', undefined, undefined, signal)
      if (status !== 200 || !object(data) || !uuid(data.userId)
        || (data.tier !== 'TEST' && data.tier !== 'FREE' && data.tier !== 'PLUS')) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
      if (data.publicDemo === true) {
        if (data.tier !== 'TEST' || !uuid(data.deviceId)) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
        return { userId: data.userId, tier: data.tier, ...demoWindow(data) }
      }
      return { userId: data.userId, tier: data.tier }
    } catch (error) {
      if (error instanceof AuthError && error.status === 401 && error.code !== 'PUBLIC_DEMO_UNAVAILABLE') return null
      throw error
    }
  }
  async demoActivity(deviceId: string): Promise<DemoWindow> {
    const csrf = this.csrf
    if (!csrf) throw new AuthError('CSRF_INVALID', 403)
    const { data, status } = await this.call('/api/v1/auth/public-demo/activity', 'POST', { deviceId }, csrf)
    if (status !== 200 || !object(data) || data.deviceId !== deviceId) throw new AuthError('RESPONSE_INVALID')
    return demoWindow(data)
  }
  async loginPublicDemo(email: string) {
    const { status, evidence } = await this.post('/api/v1/auth/public-demo/login', { email })
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    this.clearCsrf()
  }
  async loginPrivateReview(email: string, deviceId: string) {
    const { status, evidence } = await this.post('/api/v1/auth/private-review/login', { email, deviceId })
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    this.clearCsrf()
  }
  async requestOtp(email: string, signup?: GoogleSignup) {
    const { status, data, evidence } = signup
      ? await this.post('/api/v1/auth/google/signup/request', { attemptId: signup.attemptId, allowLink: true, email: signup.link ? undefined : email })
      : await this.post('/api/v1/auth/email-otp/request', { email, signupDocuments })
    if (status !== 202 || !object(data) || data.status !== 'ACCEPTED' || !uuid(data.challengeId)
      || (data.localCode !== undefined && data.localCode !== true)) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    const requestWait = otpRequestWait(data.requestWait)
    return { challengeId: data.challengeId, localCode: data.localCode === true, ...(requestWait ? { requestWait } : {}) }
  }
  async verifyOtp(email: string, challengeId: string, code: string, deviceId: string, signup?: GoogleSignup) {
    const { status, evidence } = signup
      ? await this.post('/api/v1/auth/google/signup/verify', { attemptId: signup.attemptId, challengeId, code })
      : await this.post('/api/v1/auth/email-otp/verify', { email, challengeId, code, deviceId })
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    this.clearCsrf()
  }
  async withdrawAccount(expectedUserId: string, expectedDataGeneration: string) {
    if (!uuid(expectedUserId) || !counter(expectedDataGeneration)) throw new AuthError('INVALID_REQUEST', 400)
    if (!this.csrf) throw new AuthError('CSRF_INVALID', 403)
    const { status, evidence } = await this.call('/api/v1/account', 'DELETE', { expectedUserId, expectedDataGeneration }, this.csrf)
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    this.clearCsrf()
  }
  async logout() {
    const { status, evidence } = await this.post('/api/v1/auth/logout', {})
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    this.clearCsrf()
  }
  async devices(signal?: AbortSignal): Promise<LoginDevices> {
    const { status, data, evidence } = await this.call('/api/v1/auth/devices', 'GET', undefined, undefined, signal)
    if (status !== 200 || !object(data) || !uuid(data.userId) || (data.currentDeviceId !== null && !uuid(data.currentDeviceId))
      || !Array.isArray(data.devices) || !data.devices.every(loginDevice)
      || new Set(data.devices.map(device => device.deviceId)).size !== data.devices.length
      || data.devices.some(device => device.current !== (device.deviceId === data.currentDeviceId))) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    return { userId: data.userId, currentDeviceId: data.currentDeviceId, devices: data.devices }
  }
  async observeDeviceEnvironment(executionEnvironment: ExecutionEnvironment, signal: AbortSignal) {
    // Use the token from the current authenticated app session. A changed cookie must not accept it.
    if (!this.csrf) throw new AuthError('CSRF_INVALID', 403)
    const { status, evidence } = await this.call('/api/v1/auth/devices/current', 'PATCH', { executionEnvironment }, this.csrf, signal)
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
  }
  async logoutDevices(request: DeviceLogout): Promise<DeviceRevocation> {
    const { status, data, evidence } = await this.post('/api/v1/auth/devices/logout', request)
    if (status !== 200 || !object(data) || !uuid(data.userId) || typeof data.currentSessionRevoked !== 'boolean'
      || typeof data.revokedDeviceCount !== 'number' || !Number.isSafeInteger(data.revokedDeviceCount) || data.revokedDeviceCount < 0
      || typeof data.revokedSessionCount !== 'number' || !Number.isSafeInteger(data.revokedSessionCount)
      || data.revokedSessionCount < data.revokedDeviceCount) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    if (data.currentSessionRevoked) this.clearCsrf()
    return { userId: data.userId, currentSessionRevoked: data.currentSessionRevoked,
      revokedDeviceCount: data.revokedDeviceCount, revokedSessionCount: data.revokedSessionCount }
  }
  async identities(signal?: AbortSignal): Promise<Identity[]> {
    const { status, data, evidence } = await this.call('/api/v1/auth/identities', 'GET', undefined, undefined, signal)
    if (status !== 200 || !object(data) || !Array.isArray(data.identities) || data.identities.length > 2) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    const identities = data.identities.map(value => {
      if (!object(value) || !uuid(value.id) || (value.provider !== 'email' && value.provider !== 'google')) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
      return { id: value.id, provider: value.provider } as Identity
    })
    if (new Set(identities.map(value => value.id)).size !== identities.length ||
        new Set(identities.map(value => value.provider)).size !== identities.length || !identities.some(value => value.provider === 'email')) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    return identities
  }
  async contact(signal?: AbortSignal): Promise<Contact> {
    const beganAt = Date.now()
    const { status, data, evidence } = await this.call('/api/v1/auth/reauth/email/contact', 'GET', undefined, undefined, signal)
    if (status !== 200 || !object(data)) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    if (data.status === 'VERIFIED' && isMaskedEmail(data.maskedEmail)) {
      const contact: Extract<Contact, { status: 'VERIFIED' }> = {
        status: 'VERIFIED', maskedEmail: data.maskedEmail, emailProof: null,
      }
      const proof = data.emailProof
      if (proof === undefined) return contact
      if (object(proof) && typeof proof.valid === 'boolean' && typeof proof.verifiedAt === 'string'
          && typeof proof.checkedAt === 'string' && typeof proof.expiresAt === 'string') {
        const verifiedAt = Date.parse(proof.verifiedAt), checkedAt = Date.parse(proof.checkedAt), expiresAt = Date.parse(proof.expiresAt)
        if (verifiedAt <= checkedAt && verifiedAt <= expiresAt && (proof.valid ? checkedAt <= expiresAt : checkedAt >= expiresAt)) {
          // Use the server's remaining interval, conservatively including the read's transit time.
          return { ...contact, emailProof: { verifiedAt: proof.verifiedAt, validUntil: proof.valid ? beganAt + expiresAt - checkedAt : null } }
        }
      }
      throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    }
    throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
  }
  async requestEmailProof() {
    const { status, data, evidence } = await this.post('/api/v1/auth/reauth/email/request', {})
    if (status !== 202 || !object(data) || data.status !== 'ACCEPTED' || !uuid(data.challengeId)
      || (data.localCode !== undefined && data.localCode !== true)) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    const requestWait = otpRequestWait(data.requestWait)
    return { challengeId: data.challengeId, localCode: data.localCode === true, ...(requestWait ? { requestWait } : {}) }
  }
  async cancelEmailProof(challengeId: string) {
    if (!uuid(challengeId)) throw new AuthError('INVALID_REQUEST', 400)
    const { status, evidence } = await this.post('/api/v1/auth/reauth/email/cancel', { challengeId })
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
  }
  async verifyEmailProof(challengeId: string, code: string) {
    if (!uuid(challengeId) || !/^\d{6}$/.test(code)) throw new AuthError('INVALID_REQUEST', 400)
    const { status, evidence } = await this.post('/api/v1/auth/reauth/email/verify', { challengeId, code })
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    this.clearCsrf()
  }
  async requestEmailChange(email: string) {
    const { status, data, evidence } = await this.post('/api/v1/auth/reauth/email/change/request', { email })
    if (status !== 202 || !object(data) || data.status !== 'ACCEPTED' || !uuid(data.challengeId)) {
      throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    }
    return { challengeId: data.challengeId, requestWait: otpRequestWait(data.requestWait) }
  }
  async verifyEmailChange(email: string, challengeId: string, code: string) {
    if (!uuid(challengeId) || !/^\d{6}$/.test(code)) throw new AuthError('INVALID_REQUEST', 400)
    const { status, evidence } = await this.post('/api/v1/auth/reauth/email/change/verify', { email, challengeId, code })
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
    this.clearCsrf()
  }
  async cancelEmailChange() {
    const { status, evidence } = await this.post('/api/v1/auth/reauth/email/change/cancel', {})
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
  }
  async unlinkIdentity(identity: Identity) {
    if (!uuid(identity.id) || identity.provider !== 'google') throw new AuthError('INVALID_REQUEST', 400)
    const { status, evidence } = await this.post(`/api/v1/auth/identities/${identity.provider}/unlink`, { identityId: identity.id })
    if (status !== 204) throw new AuthError('RESPONSE_INVALID', status, 0, 'dto', evidence)
  }
  async startGoogleLink() {
    const { status, data } = await this.post('/oauth2/link/google', undefined)
    if (status !== 200 || !object(data) || typeof data.authorizationUrl !== 'string') throw new AuthError('RESPONSE_INVALID')
    const url = new URL(data.authorizationUrl)
    if (url.origin !== 'https://accounts.google.com' || url.pathname !== '/o/oauth2/v2/auth' || url.username || url.password || url.hash ||
        !url.searchParams.get('state') || !url.searchParams.get('nonce') || !url.searchParams.get('code_challenge')) throw new AuthError('RESPONSE_INVALID')
    return url.href
  }
  async googleSignup(): Promise<GoogleSignup> {
    const { status, data } = await this.call('/api/v1/auth/google/signup')
    if (status !== 200 || !object(data) || !uuid(data.attemptId) || typeof data.link !== 'boolean' ||
        !(isMaskedEmail(data.maskedEmail) || !data.link && data.maskedEmail === '')) throw new AuthError('RESPONSE_INVALID')
    return { attemptId: data.attemptId, link: data.link, maskedEmail: data.maskedEmail }
  }
  async cancelGoogleSignup(attemptId: string) {
    const { status } = await this.post('/api/v1/auth/google/signup/cancel', { attemptId })
    if (status !== 204) throw new AuthError('RESPONSE_INVALID')
  }
}
