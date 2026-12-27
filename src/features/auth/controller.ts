import { signupDocuments } from './legal-document.ts'
import { deloadPreviewRequest, deloadWriteRequest, exerciseDemoRequest, workoutResetPath } from './api.ts'
import { routineExportPath, routineImportPath } from '../workout-online/routine-file.ts'
import { combinationMemoRoot } from '../workout-online/combination-memo-contract.ts'
import { AuthApi, AuthError } from './api.ts'
import { isPublicDemoEmail, maskEmail, publicDemoEmail } from './email-display.ts'
import { emptyAccount } from './account.ts'
import type { AccountState } from './account.ts'
import type { AccountTier, GoogleSignup, DeviceLogout, LoginDevices, ServerSession } from './api.ts'
import type { AuthBoundary } from '../workout-local/offline-access.ts'
import { offlineStore } from '../workout-local/offline.ts'
import { rememberAccountWithdrawal, withdrawnWorkoutAccount } from '../workout-online/workout-generation.ts'
import { accountWithdrawalConfirmed, retryAccountWorkoutCleanup } from '../workout-online/account-workout-cleanup.ts'
import type { Scope } from '../workout-online/types.ts'
import { errorDetails, requestIssue, retryAt } from '../../app/request-issue.ts'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import { createWelcomeEntry } from './welcomeEntry.ts'
import type { AnonymousScreen, EntryReason } from './welcomeEntry.ts'
import { suspensionReason } from './suspension.ts'
import type { SuspensionReason } from './suspension.ts'
import type { InquiryRequest } from '../support/inquiry.ts'

export type AuthIssue = { code: string; message: string; tone?: 'warning'; details?: ErrorDetailsData; retryAt?: number; limitedUntil?: number; suspension?: SuspensionReason }
export type AuthState = {
  status: 'checking' | 'anonymous' | 'authenticated' | 'unavailable'
  userId: string | null
  tier?: AccountTier
  publicDemoDeviceId?: string
  anonymousEntry?: { screen: AnonymousScreen; revision: number }
  demoIdleDeadline?: number
  demoAbsoluteDeadline?: number
  // Memory-only access for an already open workout after expiry. Never admits a cold restart.
  localWorkoutUserId?: string | null
  // A transient outage can admit the scoped local workout. A definite 401 cannot.
  offlineNetworkFailure?: boolean
  pending: null | 'request' | 'verify' | 'demo' | 'logout' | 'withdrawal' | 'remote-logout' | 'google' | 'restore' | 'account' | 'proof-request' | 'proof-verify' | 'identity-unlink' | 'email-change-request' | 'email-change-cancel' | 'link' | 'link-navigation'
  signup?: GoogleSignup
  challenge: null | { id: string; email: string; expiresAt: number; localCode?: boolean; verificationUnavailable?: boolean }
  resendAt: number
  resendLimited?: boolean
  verifyAt: number
  issue: AuthIssue | null
  notice: string
  accountSuccess?: { id: number; message: string; tone?: 'info' }
  updatedAt: number
  accountOpen: boolean
  account: AccountState
}
export type WithdrawalResult = { kind: 'confirmed' } | { kind: 'rejected'; code: string }
  | { kind: 'unconfirmed'; sameAccount: boolean }
export const demoExpiredNotice = '데모 이용 시간이 종료됐어요. 진행 중이던 운동은 서버에 저장된 기록까지만 남아요.'
const demoClosedNotice = '지금은 데모를 이용할 수 없어요. 잠시 후 다시 시도하거나 다른 방법으로 로그인해 주세요.'
const loginExpiredNotice = '로그인이 만료됐어요. 다시 로그인해 주세요.'
const demoMarker = 'overload.auth.public-demo'
function previousDemo() {
  try { return globalThis.localStorage?.getItem(demoMarker) === 'true' } catch { return false }
}
function rememberDemo(active: boolean) {
  try { if (active) globalThis.localStorage?.setItem(demoMarker, 'true'); else globalThis.localStorage?.removeItem(demoMarker) } catch { /* optional display marker */ }
}
const withdrawalUnconfirmed = '회원 탈퇴 요청의 결과를 확인하지 못했어요.'
const withdrawalConfirmed = '회원 탈퇴를 완료했어요.'
const withdrawalRejections = ['INVALID_REQUEST', 'CSRF_INVALID', 'ACCESS_DENIED', 'EMAIL_OWNERSHIP_PROOF_REQUIRED',
  'REAUTH_EMAIL_REQUIRED', 'ACCOUNT_MISMATCH', 'DATA_GENERATION_MISMATCH']

export const loginSummary = ({ identities, contact }: Pick<AccountState, 'identities' | 'contact'>) => ({
  email: contact?.status === 'VERIFIED' ? contact.maskedEmail : undefined,
  loginMethods: [...new Set(identities.map(identity => identity.provider))],
})
export type ReturnFlow = 'none' | 'complete' | 'failed' | `suspended:${SuspensionReason}` | 'account' | 'signup' | 'link-complete' | 'link-failed'
export const isLoginEmail = (address: string) => address.length <= 254 &&
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(address)
function googleReturn(path: string, search: string): ReturnFlow {
  const query = new URLSearchParams(search), google = query.get('google')
  if (path === '/auth/complete') return google === 'signup' ? 'signup' : 'complete'
  return google === 'suspended' ? `suspended:${suspensionReason(query.get('reason'))}` : 'failed'
}
export const returnFlow = (path: string, search = ''): ReturnFlow => path === '/auth/complete' || path === '/auth/failed' ? googleReturn(path, search)
  : path === '/account/link/complete' ? 'link-complete' : path === '/account/link/failed' ? 'link-failed' : path === '/account' ? 'account' : 'none'
/** Trying again gives the same answer, so this carries no error details or retry time. */
const suspendedIssue = (reason: SuspensionReason = 'OPERATIONS'): AuthIssue =>
  ({ code: 'ACCOUNT_SUSPENDED', message: '이용이 정지된 계정이에요', suspension: reason })
export function authIssue(error: unknown, messageOverride?: string): AuthIssue {
  const e = error instanceof AuthError ? error : new AuthError('REQUEST_FAILED')
  if (e.code === 'ACCOUNT_SUSPENDED') return suspendedIssue(e.suspension)
  let message = requestIssue(e, '요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.')
  if (e.status === 429 && e.requestWait) message = ''
  else if (e.code === 'DEVICE_STORAGE') message = '이 기기에 로그인 정보를 저장하지 못했어요. 브라우저의 데이터 저장 설정을 확인해 주세요.'
  else if (e.code === 'CSRF_INVALID') message = '보안 확인 시간이 지났어요. 한 번 더 눌러 주세요.'
  else if (e.code === 'OTP_INVALID') message = '코드가 맞지 않거나 만료됐어요. 받은 메일과 유효시간을 확인해 주세요.'
  else if (e.status === 429) message = '지금은 더 요청할 수 없어요. 안내된 시간이 지난 뒤 다시 시도해 주세요.'
  else if (e.code === 'CODE_EXPIRED') message = '코드가 만료됐어요. 재발송 가능 시간을 확인해 새 코드를 요청해 주세요.'
  else if (e.code === 'GOOGLE_FAILED') message = 'Google 로그인을 완료하지 못했어요. 다시 시도해 주세요.'
  else if (e.code === 'GOOGLE_NOT_CONFIRMED') message = 'Google 로그인 결과를 확인하지 못했어요. 다시 로그인해 주세요.'
  else if (e.code === 'SIGNUP_DOCUMENTS_REQUIRED') message = '최신 앱에서 가입 안내를 확인한 뒤 다시 시작해 주세요.'
  else if (e.code === 'EMAIL_OWNERSHIP_PROOF_REQUIRED') message = '이메일을 다시 확인한 뒤 10분 안에 시도해 주세요.'
  else if (e.code === 'EMAIL_UNAVAILABLE') message = '이 주소는 사용할 수 없어요. 다른 이메일을 입력해 주세요.'
  else if (e.code === 'GOOGLE_SIGNUP_EXPIRED') message = '인증이 만료됐어요. Google 로그인을 다시 시작해 주세요.'
  else if (e.code === 'EMAIL_UNCHANGED') message = '현재 주소와 같은 이메일이에요.'
  else if (e.code === 'PUBLIC_DEMO_UNAVAILABLE') message = demoClosedNotice
  else if (e.code === 'REVIEW_ACCOUNT_ONLY') message = '이 검수 환경에서는 지정된 검수 계정으로만 이메일 로그인을 요청할 수 있어요.'
  else if (e.code === 'OTP_UNAVAILABLE') message = '지금은 이메일 인증을 완료할 수 없어요. 잠시 후 다시 시도해 주세요.'
  else if (e.code === 'EMAIL_LOGIN_UNAVAILABLE') message = '현재 이메일 로그인을 사용할 수 없어요. 기존 로그인 수단을 유지해요.'
  else if (e.code === 'IDENTITY_ALREADY_OWNED') message = '이 로그인 수단은 이미 다른 계정에 연결되어 있어요. 계정은 자동으로 합쳐지지 않아요.'
  else if (e.code === 'LAST_LOGIN_IDENTITY') message = '마지막으로 사용할 수 있는 로그인 수단은 해제할 수 없어요. 다른 로그인 수단을 먼저 연결해 주세요.'
  else if (e.code === 'IDENTITY_NOT_FOUND') message = '해제할 로그인 수단을 찾지 못했어요. 계정 정보를 다시 확인해 주세요.'
  else if (e.code === 'IDENTITY_AMBIGUOUS') message = '같은 종류의 로그인 수단이 여러 개라 해제할 수 없어요. 고객지원으로 문의해 주세요.'
  else if (e.code === 'IDENTITY_CHANGE_SUPERSEDED') message = '로그인 수단이 먼저 변경되어 이 요청을 처리하지 못했어요. 현재 상태를 확인한 뒤 다시 시도해 주세요.'
  else if (e.code === 'GOOGLE_LINK_FAILED') message = 'Google 로그인이 연결됐는지 확인하지 못했어요. 연결된 로그인 수단에 없다면 이메일을 확인한 뒤 다시 연결해 주세요.'
  else if (e.code === 'GOOGLE_LINK_NOT_CONFIRMED') message = 'Google 로그인이 연결됐는지 확인하지 못했어요. 로그인 수단을 확인한 뒤 다시 연결해 주세요.'
  else if (e.code === 'REAUTH_EMAIL_REQUIRED') message = '이메일을 다시 확인해 주세요.'
  else if (e.code === 'AUTHENTICATION_REQUIRED') message = loginExpiredNotice
  else if (e.code === 'SESSION_CHANGED') message = '계정 상태가 바뀌었어요. 로그인 상태를 다시 확인해 주세요.'
  message = messageOverride ?? message
  return { code: e.code, message, details: message ? errorDetails(message, e, 'auth') : undefined, retryAt: retryAt(e) }
}

/** The demo limit is separate from the email code limit, so it must not hold back an email login. */
export function demoLoginIssue(error: unknown): AuthIssue {
  if (!(error instanceof AuthError) || error.status !== 429) return authIssue(error)
  const limitedUntil = retryAt(error)
  return limitedUntil ? { ...authIssue(error, ''), limitedUntil }
    : authIssue(error, '지금은 더 요청할 수 없어요. 잠시 후 다시 시도해 주세요.')
}

/** The server ended this DEMO login because DEMO itself is closed. */
const closedDemo = (error: unknown) => error instanceof AuthError && error.status === 401 && error.code === 'PUBLIC_DEMO_UNAVAILABLE'
function transientSessionFailure(error: unknown) {
  return error instanceof AuthError && (['NETWORK', 'TIMEOUT'].includes(error.code) || (error.status ?? 0) >= 500)
}

function invalidatesIssuedCode(error: unknown) {
  return error instanceof AuthError && (['NETWORK', 'TIMEOUT', 'RESPONSE_INVALID'].includes(error.code)
    || error.code === 'OTP_UNAVAILABLE' && !!error.requestWait
    || error.status >= 500 && !['OTP_UNAVAILABLE', 'EMAIL_LOGIN_UNAVAILABLE'].includes(error.code))
}

export class AuthController {
  private state: AuthState = { status: 'checking', userId: null, pending: null, challenge: null, resendAt: 0, verifyAt: 0, issue: null, notice: '', updatedAt: 0, accountOpen: false, account: emptyAccount() }
  private listeners = new Set<() => void>()
  private running = false
  private started = false
  private readonly api: AuthApi
  private readonly now: () => number
  private readonly navigate: (path: string) => void
  private readonly route: (path: string) => void
  private generation = 0
  private resumePending = false
  private resumeFlow: ReturnFlow = 'none'
  private restoringFlow?: ReturnFlow
  private localWorkoutLocked = false
  private sessionRejected = false
  private demoClosed = false
  private readSessionCheck: { generation: number; result: Promise<ServerSession | null> } | null = null
  private devicesCache: { snapshot: LoginDevices; observedAt: number } | null = null
  private readonly boundary?: AuthBoundary
  private readonly deviceId: () => Promise<string>
  private readonly welcomeEntry = createWelcomeEntry()
  private entryRevision = 0
  constructor(api = new AuthApi(), now = () => Date.now(), navigate = (path: string) => window.location.assign(path), route: (path: string) => void = () => {}, boundary?: AuthBoundary, deviceId = () => offlineStore.deviceId()) { this.api = api; this.now = now; this.navigate = navigate; this.route = route; this.boundary = boundary; this.deviceId = deviceId }
  getSnapshot = () => this.state
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  private successSequence = 0
  private accountSucceeded(message: string, tone?: 'info') {
    this.set({ notice: '', accountSuccess: { id: ++this.successSequence, message, ...(tone && { tone }) } })
  }
  dismissAccountSuccess = (id: string | number) => {
    if (this.state.accountSuccess?.id === id) this.set({ accountSuccess: undefined })
  }
  private set(patch: Partial<AuthState>) {
    const previous = this.state
    if (patch.status === 'anonymous' && !patch.anonymousEntry && previous.status !== 'anonymous') {
      const reason = previous.publicDemoDeviceId ? 'demoEnded' : previous.userId || previous.localWorkoutUserId ? 'signedOut' : 'launch'
      // Keep the already chosen entry on a connection-check retry for an anonymous visitor.
      patch = { ...patch, anonymousEntry: reason === 'launch' && previous.anonymousEntry ? previous.anonymousEntry : this.anonymousEntry(reason) }
    }
    this.state = { ...previous, ...patch, updatedAt: this.now() }
    if (patch.status === 'authenticated' && this.state.userId) {
      this.welcomeEntry.onConfirmedSession(this.state.publicDemoDeviceId ? 'publicDemo' : 'regular')
    }
    const { status, userId, pending } = this.state
    if (userId !== previous.userId) clearDiagnostics()
    if (this.state.accountSuccess && (status !== 'authenticated' || !this.state.accountOpen || userId !== previous.userId ||
      patch.pending && patch.pending !== previous.pending)) this.state = { ...this.state, accountSuccess: undefined }
    if (status !== 'authenticated' || pending === 'logout' || pending === 'withdrawal' || pending === 'restore' ||
      previous.userId !== userId) this.devicesCache = null
    this.listeners.forEach(listener => listener())
  }
  private anonymousEntry(reason: EntryReason) {
    return { screen: this.welcomeEntry.anonymousScreen(reason), revision: ++this.entryRevision }
  }
  start(flow: ReturnFlow = 'none') {
    if (this.started) return
    this.started = true
    return this.restore(flow)
  }
  resume(flow: ReturnFlow = 'none') {
    if (this.state.pending === 'restore' && this.restoringFlow === flow && !this.resumePending) return
    this.devicesCache = null
    this.generation++
    this.set({ account: this.accountDuringRestore(flow), challenge: null, notice: '', issue: null })
    this.api.clearCsrf?.()
    if (['google', 'link-navigation'].includes(this.state.pending ?? '')) { this.running = false; this.set({ pending: null }) }
    if (this.running) { this.resumePending = true; this.resumeFlow = flow; return }
    return this.restore(flow)
  }
  private accountDuringRestore(flow: ReturnFlow): AccountState {
    const { account, accountOpen, status } = this.state
    return flow === 'account' && accountOpen && status === 'authenticated' && account.loaded
      ? { ...emptyAccount(), loaded: true, identities: account.identities, contact: account.contact }
      : emptyAccount()
  }
  private async readSession(signal?: AbortSignal) {
    this.demoClosed = false
    try { return await this.api.session(signal) }
    catch (error) {
      if (!closedDemo(error)) throw error
      this.demoClosed = true
      return null
    }
  }
  private demoEndNotice() {
    const notice = this.demoClosed ? demoClosedNotice : demoExpiredNotice
    this.demoClosed = false
    return notice
  }
  private async loadSession(flow: ReturnFlow = 'none', notice = '') {
    const generation = this.generation
    const retryStartupRead = (error: unknown) => {
      if (this.state.status !== 'checking' || generation !== this.generation || globalThis.navigator?.onLine === false ||
        !transientSessionFailure(error) || retryAt(error)) throw error
    }
    const checked = await this.readSession().catch(error => { retryStartupRead(error); return this.readSession() })
    if (generation !== this.generation) throw new AuthError('SESSION_CHANGED', 409)
    const session = checked && !withdrawnWorkoutAccount(checked.userId) ? checked : null
    const expiredDemo = !session && (this.demoClosed || !!this.state.publicDemoDeviceId || previousDemo())
    const lostLogin = !session && !!(this.state.userId ?? this.state.localWorkoutUserId)
    if (!session) this.sessionRejected = true
    if (session?.publicDemoDeviceId || expiredDemo) {
      this.localWorkoutLocked = true
      await this.boundary?.deny()
    } else await this.boundary?.identity(session?.userId ?? null)
    rememberDemo(!!session?.publicDemoDeviceId)
    let csrfIssue: AuthIssue | null = null
    try { await this.api.refreshCsrf().catch(error => { retryStartupRead(error); return this.api.refreshCsrf() }) }
    catch (error) {
      if (session) throw error
      // The confirmed anonymous state survives a failure to prefetch a token for the next login action.
      csrfIssue = authIssue(error)
    }
    if (generation !== this.generation) throw new AuthError('SESSION_CHANGED', 409)
    const signup = flow === 'signup' && !session ? await this.api.googleSignup().catch(error => {
      csrfIssue = authIssue(error)
      return undefined
    }) : undefined
    if (generation !== this.generation) throw new AuthError('SESSION_CHANGED', 409)
    if (session) this.localWorkoutLocked = false
    const issue = flow.startsWith('suspended:') ? suspendedIssue(suspensionReason(flow.slice('suspended:'.length)))
      : flow === 'failed' ? authIssue(new AuthError('GOOGLE_FAILED'))
      : flow === 'link-failed' ? authIssue(new AuthError('GOOGLE_LINK_FAILED'))
      : flow === 'link-complete' && !session ? authIssue(new AuthError('AUTHENTICATION_REQUIRED', 401))
      : flow === 'complete' && !session ? authIssue(new AuthError('GOOGLE_NOT_CONFIRMED')) : csrfIssue
    this.set({ signup, status: session ? 'authenticated' : 'anonymous', userId: session?.userId ?? null, tier: session?.tier, publicDemoDeviceId: session?.publicDemoDeviceId, demoIdleDeadline: session?.demoIdleDeadline, demoAbsoluteDeadline: session?.demoAbsoluteDeadline, offlineNetworkFailure: false,
      ...(!session && (expiredDemo || flow !== 'none') && { anonymousEntry: this.anonymousEntry(expiredDemo ? 'demoEnded' : 'start') }),
      localWorkoutUserId: session || this.localWorkoutLocked ? null : this.state.localWorkoutUserId ?? this.state.userId, challenge: null,
      account: session?.userId === this.state.userId ? this.accountDuringRestore(flow) : emptyAccount(),
      accountOpen: Boolean(session && ['account', 'link-complete', 'link-failed'].includes(flow)), issue: expiredDemo ? null : issue, notice: expiredDemo ? this.demoEndNotice() : lostLogin ? loginExpiredNotice : notice })
    if (expiredDemo) this.route('/')
  }
  async restore(flow: ReturnFlow = this.state.accountOpen ? 'account' : 'none') {
    if (this.running) return
    this.sessionRejected = false
    this.restoringFlow = flow
    // Keep the chosen local screen mounted during a connection check; pending still fences sending.
    this.running = true; this.set({ pending: 'restore', issue: null })
    const generation = ++this.generation
    this.set({ account: this.accountDuringRestore(flow) })
    try {
      await this.loadSession(flow)
      if (this.state.accountOpen && this.state.userId) {
        await this.readAccount(this.state.userId, this.generation)
        if (flow === 'link-failed') this.set({ issue: authIssue(new AuthError('GOOGLE_LINK_FAILED')) })
        if (flow === 'link-complete') {
          if (!this.state.account.identities.some(identity => identity.provider === 'google')) this.set({ issue: authIssue(new AuthError('GOOGLE_LINK_NOT_CONFIRMED')) })
          else this.accountSucceeded('Google 로그인 수단 연결을 확인했어요.')
        }
      }
    }
    catch (error) {
      if (generation !== this.generation) return
      if (error instanceof AuthError && error.status === 401 && error.code !== 'OTP_INVALID') this.accountFailure(error)
      else this.set({ status: 'unavailable', offlineNetworkFailure: !this.sessionRejected && (!previousDemo() || !!this.state.publicDemoDeviceId) && transientSessionFailure(error), issue: authIssue(error), challenge: null, account: emptyAccount() })
    }
    finally {
      this.restoringFlow = undefined
      await this.finish()
    }
  }
  async requestOtp(email: string) {
    if (this.running || this.state.status !== 'anonymous') return
    if (import.meta.env?.MODE === 'private-review') return this.loginPrivateReview(email)
    const signup = this.state.signup
    if (!signup && isPublicDemoEmail(email)) return this.loginPublicDemo()
    if (this.now() < this.state.resendAt) return
    const entered = email.trim()
    const at = entered.indexOf('@')
    const address = entered.slice(0, at + 1) + entered.slice(at + 1).toLowerCase()
    if (!signup?.link && !isLoginEmail(address)) {
      this.set({ issue: { code: 'EMAIL_INVALID', message: '올바른 이메일 주소를 입력해 주세요.' } }); return
    }
    this.running = true
    const issuedAt = this.now()
    const challenge = this.state.challenge
    this.set({ pending: 'request', issue: null, notice: '' })
    try {
      const result = await this.api.requestOtp(address, signup)
      this.set({ challenge: { id: result.challengeId, email: address, expiresAt: issuedAt + 300_000, localCode: result.localCode },
        ...this.otpResend(result),
        notice: result.localCode ? '' : '인증코드를 보냈어요. 메일함을 확인해 주세요.' })
    } catch (error) {
      if (signup && error instanceof AuthError && error.code === 'GOOGLE_SIGNUP_EXPIRED') {
        this.set({ signup: undefined, challenge: null, issue: authIssue(error), notice: '' })
        return
      }
      const failure = error instanceof AuthError ? error : undefined
      const uncertain = failure && (['NETWORK', 'TIMEOUT', 'RESPONSE_INVALID'].includes(failure.code)
        || failure.status >= 500 && !['OTP_UNAVAILABLE', 'EMAIL_LOGIN_UNAVAILABLE'].includes(failure.code))
      const invalidated = invalidatesIssuedCode(error)
      const message = uncertain
        ? '인증코드 발송 결과를 확인할 수 없어요. 잠시 기다린 뒤 새 코드를 직접 요청해 주세요.'
        : failure?.code === 'OTP_UNAVAILABLE' ? '인증코드를 발급하지 못했어요. 안내된 대기 시간이 지나면 다시 요청해 주세요.' : undefined
      this.set({ issue: authIssue(error, message),
        challenge: challenge && invalidated ? { ...challenge, verificationUnavailable: true } : challenge,
        ...this.otpResend(failure ?? {}) })
      if (error instanceof AuthError && error.code === 'LOGOUT_REQUIRED') await this.recoverSession()
    } finally { await this.finish() }
  }
  private async loginPrivateReview(email: string) {
    const address = email.trim().toLowerCase()
    if (address !== 'developer@overload.test' && !isPublicDemoEmail(address)) {
      this.set({ issue: { code: 'REVIEW_ACCOUNT_REQUIRED', message: '허용된 검수 계정의 이메일을 입력해 주세요.' } })
      return
    }
    const generation = this.generation
    this.running = true
    this.set({ pending: 'verify', challenge: null, issue: null, notice: '' })
    try {
      await this.api.loginPrivateReview(address, await this.loginDeviceId())
      await this.confirmEmailSession(generation, isPublicDemoEmail(address))
    } catch (error) {
      if (error instanceof AuthError && error.status === 403) {
        this.set({ issue: { code: 'ACCESS_DENIED', message: '검수 접속에 사용한 계정의 이메일을 입력해 주세요.' } })
      } else {
        this.set({ issue: authIssue(error) })
        if (error instanceof AuthError && error.status === 409) await this.recoverSession()
      }
    } finally { await this.finish() }
  }
  async loginPublicDemo() {
    if (this.running || this.state.status !== 'anonymous' || this.state.signup || this.state.challenge || import.meta.env?.MODE === 'private-review') return
    const generation = this.generation
    this.running = true
    this.set({ pending: 'demo', challenge: null, issue: null, notice: '' })
    try {
      await this.api.loginPublicDemo(publicDemoEmail)
      await this.confirmEmailSession(generation, true)
    } catch (error) {
      this.set({ issue: demoLoginIssue(error) })
      if (error instanceof AuthError && error.code === 'LOGOUT_REQUIRED') {
        await this.recoverSession()
      } else if (error instanceof AuthError && ['NETWORK', 'TIMEOUT', 'RESPONSE_INVALID'].includes(error.code)) {
        try { await this.confirmEmailSession(generation, true) } catch { /* Keep the original failure and never repost. */ }
      }
    } finally { await this.finish() }
  }
  private async confirmEmailSession(generation: number, demo = false) {
    const session = await this.readSession()
    if (!session || withdrawnWorkoutAccount(session.userId) || demo && (session.tier !== 'TEST' || !session.publicDemoDeviceId)) throw new AuthError('RESPONSE_INVALID')
    if (session.publicDemoDeviceId) await this.boundary?.deny()
    else await this.boundary?.identity(session.userId)
    rememberDemo(!!session.publicDemoDeviceId)
    await this.api.refreshCsrf()
    if (generation !== this.generation) throw new AuthError('SESSION_CHANGED', 409)
    this.localWorkoutLocked = false
    this.set({ status: 'authenticated', userId: session.userId, tier: session.tier, publicDemoDeviceId: session.publicDemoDeviceId, demoIdleDeadline: session.demoIdleDeadline, demoAbsoluteDeadline: session.demoAbsoluteDeadline,
      localWorkoutUserId: null, offlineNetworkFailure: false, signup: undefined, challenge: null, issue: null })
  }
  private otpResend(result: { localCode?: boolean; requestWait?: import('./api.ts').OtpRequestWait; retryAfter?: number; challengeId?: string }) {
    const wait = result.requestWait
    const milliseconds = wait?.milliseconds ?? (result.retryAfter ? result.retryAfter * 1000 : result.challengeId && !result.localCode ? 60_000 : 0)
    return { resendAt: milliseconds > 0 ? this.now() + milliseconds : 0,
      resendLimited: wait ? wait.kind === 'REQUEST_LIMIT' : !!result.retryAfter }
  }
  async verifyOtp(code: string) {
    const challenge = this.state.challenge
    if (this.running || this.state.status !== 'anonymous' || !challenge || challenge.verificationUnavailable || this.now() < this.state.verifyAt || !/^\d{6}$/.test(code)) return
    if (this.now() >= challenge.expiresAt) { this.set({ issue: authIssue(new AuthError('CODE_EXPIRED')) }); return }
    const generation = this.generation
    this.running = true; this.set({ pending: 'verify', issue: null, notice: '' })
    try {
      const deviceId = await this.loginDeviceId()
      await this.api.verifyOtp(challenge.email, challenge.id, code, deviceId, this.state.signup)
      // A consumed OTP is never retried if session restoration or CSRF retrieval fails.
      this.set({ challenge: null })
      await this.confirmEmailSession(generation)
    } catch (error) {
      if (error instanceof AuthError && (error.code === 'ACCOUNT_SUSPENDED' || this.state.signup && error.code === 'GOOGLE_SIGNUP_EXPIRED')) {
        this.set({ signup: undefined, challenge: null, issue: authIssue(error), notice: '' })
        return
      }
      const limited = error instanceof AuthError && error.status === 429
      const wait = limited ? error.retryAfter * 1000 : 0
      this.set({ issue: authIssue(error),
        verifyAt: limited ? this.now() + wait : this.state.verifyAt })
      const uncertain = error instanceof AuthError && (['NETWORK', 'TIMEOUT', 'RESPONSE_INVALID'].includes(error.code) || error.status >= 500)
      if (!this.state.challenge || uncertain) this.set({ status: 'unavailable', challenge: null })
    } finally { await this.finish() }
  }
  async cancelOtp() {
    if (this.running) return
    const signup = this.state.signup
    if (signup && this.state.challenge && !signup.link) {
      this.set({ challenge: null, issue: null, notice: '' })
      return
    }
    this.set({ signup: undefined, challenge: null, issue: null, notice: '' })
    if (signup) {
      this.running = true
      this.set({ pending: 'request' })
      try { await this.api.cancelGoogleSignup(signup.attemptId) }
      catch (error) { this.set({ issue: authIssue(error) }) }
      finally { await this.finish() }
    }
  }
  async logout(request?: DeviceLogout) {
    const expected = this.state.userId
    if (this.running || this.state.status !== 'authenticated' || !expected) return false
    this.localWorkoutLocked = true
    this.running = true
    const generation = ++this.generation
    this.set({ pending: 'logout', localWorkoutUserId: null, offlineNetworkFailure: false, issue: null })
    try {
      await this.boundary?.deny()
      await this.prepareWrite(expected, generation)
      if (request) {
        const devices = await this.api.devices()
        if (devices.userId !== expected || !devices.devices.some(device => device.current) || request.scope === 'OTHERS'
          || request.scope === 'DEVICE' && request.deviceId !== devices.currentDeviceId) throw new AuthError('RESPONSE_INVALID')
        const result = await this.api.logoutDevices(request)
        if (result.userId !== expected || !result.currentSessionRevoked) throw new AuthError('RESPONSE_INVALID')
      } else await this.api.logout()
    } catch (error) {
      // A response can be lost after revocation commits. Read the session once and never replay a logout.
      this.set({ issue: authIssue(error) })
    }
    try {
      const session = await this.readSession()
      if (session) {
        if (session.userId !== expected) { this.invalidateLocalWorkoutAccess(); return false }
        this.localWorkoutLocked = false
        await this.boundary?.identity(expected)
        if (request) await this.api.devices()
        this.set({ issue: { code: 'LOGOUT_UNCONFIRMED', message: '로그아웃 결과를 확인하지 못했어요. 최신 기기 목록을 확인한 뒤 다시 시도해 주세요.' } })
        return false
      }
      this.api.clearCsrf?.()
      rememberDemo(false)
      this.set({ status: 'anonymous', userId: null, tier: undefined, publicDemoDeviceId: undefined, demoIdleDeadline: undefined, demoAbsoluteDeadline: undefined, account: emptyAccount(), accountOpen: false, challenge: null, issue: null, notice: '' })
      await this.api.refreshCsrf().catch(() => {})
      return true
    } catch (error) {
      this.set({ status: 'unavailable', localWorkoutUserId: null, account: emptyAccount(), accountOpen: false, issue: authIssue(error), challenge: null })
      return false
    } finally { await this.finish() }
  }

  async withdrawAccount(expected: Scope): Promise<WithdrawalResult> {
    const owner = expected.userId
    if (this.running || this.state.status !== 'authenticated' || this.state.accountOpen ||
      this.state.userId !== owner || withdrawnWorkoutAccount(owner)) return { kind: 'rejected', code: 'SESSION_CHANGED' }

    this.running = true
    const generation = ++this.generation
    this.set({ pending: 'withdrawal', issue: null, notice: '' })
    try {
      try {
        await this.prepareWrite(owner, generation)
        await this.api.withdrawAccount(owner, expected.dataGeneration)
      } catch (error) {
        const code = error instanceof AuthError ? error.code : 'REQUEST_FAILED'
        if (withdrawalRejections.includes(code) && code !== 'ACCOUNT_MISMATCH') return { kind: 'rejected', code }
        if (generation !== this.generation || withdrawnWorkoutAccount(owner)) return { kind: 'rejected', code: 'SESSION_CHANGED' }
        const sameAccount = await this.reconcileWithdrawal(owner, generation, code === 'ACCOUNT_MISMATCH' || code === 'SESSION_CHANGED'
          ? '로그인 계정 상태가 바뀌어 탈퇴 요청을 실행하지 않았어요.' : withdrawalUnconfirmed)
        return code === 'ACCOUNT_MISMATCH' || code === 'SESSION_CHANGED' ? { kind: 'rejected', code } : { kind: 'unconfirmed', sameAccount }
      }
      // Retire the UUID in the submitted request even if another tab changed the current account.
      this.receiveAccountWithdrawal(owner)
      globalThis.dispatchEvent?.(new CustomEvent(accountWithdrawalConfirmed, { detail: owner }))
      void retryAccountWorkoutCleanup()
      return { kind: 'confirmed' }
    } finally {
      await this.finish()
    }
  }

  receiveAccountWithdrawal(userId: string) {
    rememberAccountWithdrawal(userId)
    if (this.state.userId !== userId && this.state.localWorkoutUserId !== userId) return false
    this.generation++
    this.localWorkoutLocked = true
    this.sessionRejected = true
    this.api.clearCsrf()
    this.set({ status: 'anonymous', userId: null, tier: undefined, publicDemoDeviceId: undefined, localWorkoutUserId: null, offlineNetworkFailure: false,
      account: emptyAccount(), accountOpen: false, challenge: null, issue: null, notice: withdrawalConfirmed, resendAt: 0, verifyAt: 0 })
    this.route('/')
    // The normal CSRF preparation runs on the next login. Never use the retired session's token.
    return true
  }

  private async reconcileWithdrawal(userId: string, generation: number, notice: string) {
    const session = await this.readSession().catch(() => undefined)
    if (generation !== this.generation) return false
    if (session?.userId === userId) return true

    this.localWorkoutLocked = true
    this.api.clearCsrf()
    await this.boundary?.denyOwner?.(userId).catch(() => {})
    if (generation !== this.generation) return false
    const nextUser = session && !withdrawnWorkoutAccount(session.userId) ? session.userId : null
    if (nextUser) {
      await this.boundary?.identity(nextUser).catch(() => {})
      if (generation !== this.generation) return false
      this.localWorkoutLocked = false
    }
    this.set({ status: nextUser ? 'authenticated' : session === undefined ? 'unavailable' : 'anonymous',
      userId: nextUser, tier: nextUser ? session?.tier : undefined, publicDemoDeviceId: nextUser ? session?.publicDemoDeviceId : undefined, localWorkoutUserId: null, offlineNetworkFailure: false, account: emptyAccount(),
      accountOpen: false, challenge: null, issue: null, notice, resendAt: 0, verifyAt: 0 })
    this.route('/')
    return false
  }

  async readDevices(expected: string, signal?: AbortSignal) {
    const generation = this.generation
    if (this.state.status !== 'authenticated' || this.state.userId !== expected) throw new AuthError('SESSION_CHANGED', 409)
    try {
      const devices = await this.api.devices(signal)
      if (signal?.aborted || this.generation !== generation || this.state.status !== 'authenticated'
        || this.state.userId !== expected) throw new AuthError('REQUEST_SUPERSEDED')
      if (devices.userId !== expected) throw new AuthError('SESSION_CHANGED', 409)
      this.devicesCache = { snapshot: devices, observedAt: this.now() }
      return devices
    } catch (error) {
      if (!signal?.aborted && this.generation === generation && error instanceof AuthError) {
        if (error.status === 401 || error.status === 403 || error.code === 'SESSION_CHANGED') this.devicesCache = null
        if (error.status === 401 || error.code === 'SESSION_CHANGED') this.accountFailure(error)
      }
      throw error
    }
  }

  cachedDevices(expected: string) {
    return this.state.status === 'authenticated' && this.state.userId === expected &&
      this.devicesCache?.snapshot.userId === expected ? this.devicesCache : null
  }

  observeDeviceEnvironment(expected: string, environment: import('./api.ts').ExecutionEnvironment, signal: AbortSignal) {
    if (this.state.status !== 'authenticated' || this.state.userId !== expected) return Promise.reject(new AuthError('SESSION_CHANGED', 409))
    return this.api.observeDeviceEnvironment(environment, signal)
  }

  async logoutOtherDevices(request: DeviceLogout, currentDeviceId: string) {
    const expected = this.state.userId
    if (this.running || this.state.status !== 'authenticated' || !expected || request.scope === 'ALL'
      || request.scope === 'DEVICE' && request.deviceId === currentDeviceId) return false
    this.running = true
    const generation = ++this.generation
    this.set({ pending: 'remote-logout', issue: null })
    try {
      await this.prepareWrite(expected, generation)
      const snapshot = await this.readDevices(expected)
      if (snapshot.currentDeviceId !== currentDeviceId || !snapshot.devices.some(device => device.current)
        || request.scope === 'DEVICE' && !snapshot.devices.some(device => device.deviceId === request.deviceId && !device.current)) {
        throw new AuthError('RESPONSE_INVALID')
      }
      const result = await this.api.logoutDevices(request)
      if (result.userId !== expected || result.currentSessionRevoked) throw new AuthError('SESSION_CHANGED', 409)
      return true
    } catch (error) {
      // Refresh the live list even when the response was lost. OTHERS may race with a new login.
      try {
        const session = await this.readSession()
        if (!session) throw new AuthError('AUTHENTICATION_REQUIRED', 401)
        if (session.userId !== expected || session.publicDemoDeviceId !== this.state.publicDemoDeviceId) throw new AuthError('SESSION_CHANGED', 409)
        const devices = await this.readDevices(expected)
        if (devices.currentDeviceId === currentDeviceId && (request.scope === 'DEVICE'
          ? !devices.devices.some(device => device.deviceId === request.deviceId)
          : devices.devices.every(device => device.current))) return true
        this.set({ issue: { code: 'LOGOUT_UNCONFIRMED', message: '로그아웃 결과를 확인하지 못했어요. 최신 기기 목록에서 확인해 주세요.' } })
      } catch (confirmation) {
        if (this.state.status === 'authenticated') this.accountFailure(confirmation instanceof AuthError ? confirmation : error)
      }
      return false
    } finally { await this.finish() }
  }

  private async recoverSession() {
    try { await this.loadSession() } catch (error) { this.set({ status: 'unavailable', issue: authIssue(error) }) }
  }
  private async loginDeviceId() {
    try { return await this.deviceId() }
    catch { throw new AuthError('DEVICE_STORAGE') }
  }

  async googleLogin() {
    if (this.running || this.state.status !== 'anonymous') return
    const generation = this.generation
    this.running = true; this.set({ pending: 'google', challenge: null, issue: null })
    try {
      const deviceId = await this.loginDeviceId()
      if (generation === this.generation && this.state.pending === 'google') {
        this.navigate('/oauth2/authorization/google?' + new URLSearchParams({ deviceId, ...signupDocuments }))
      }
    } catch (error) {
      if (generation === this.generation) { this.set({ issue: authIssue(error) }); await this.finish() }
    }
  }

  private accountPatch(patch: Partial<AccountState>, outer?: Partial<Omit<AuthState, 'account'>>) {
    this.set({ ...outer, account: { ...this.state.account, ...patch } })
  }
  private async finish() {
    this.running = false; this.set({ pending: null })
    if (this.resumePending) { this.resumePending = false; await this.restore(this.resumeFlow) }
  }
  private demoExpired(error?: unknown) {
    if (closedDemo(error)) this.demoClosed = true
    this.generation++
    this.localWorkoutLocked = true
    this.sessionRejected = true
    this.api.clearCsrf()
    rememberDemo(false)
    this.denyLocalRestart()
    this.set({ status: 'anonymous', userId: null, tier: undefined, publicDemoDeviceId: undefined,
      demoIdleDeadline: undefined, demoAbsoluteDeadline: undefined, localWorkoutUserId: null, offlineNetworkFailure: false,
      account: emptyAccount(), accountOpen: false, challenge: null, issue: null, notice: this.demoEndNotice() })
    this.route('/')
  }

  async checkDemo(activity = false) {
    const device = this.state.publicDemoDeviceId
    if (!device || this.state.status !== 'authenticated' || this.state.pending) return
    const generation = this.generation
    const current = () => generation === this.generation && this.state.publicDemoDeviceId === device
    try {
      const window = activity ? await this.api.demoActivity(device) : await this.readSession()
      if (!current()) return
      if (!window || window.publicDemoDeviceId !== device) { this.demoExpired(); return }
      this.set({ demoIdleDeadline: window.demoIdleDeadline, demoAbsoluteDeadline: window.demoAbsoluteDeadline })
    } catch (error) {
      if (!current()) return
      if (error instanceof AuthError && error.status === 401) this.demoExpired(error)
      else if (activity && error instanceof AuthError && error.code === 'CSRF_INVALID') {
        // Re-read the current session, never replay the old activity.
        await this.checkDemo()
        if (current()) await this.api.refreshCsrf().catch(() => {})
      }
    }
  }

  private async owner(expected: string, generation: number, signal?: AbortSignal) {
    const session = await this.readSession(signal)
    if (generation !== this.generation || signal?.aborted || withdrawnWorkoutAccount(expected)) throw new AuthError('SESSION_CHANGED', 409)
    if (!session) throw new AuthError('AUTHENTICATION_REQUIRED', 401)
    if (session.userId !== expected || session.publicDemoDeviceId !== this.state.publicDemoDeviceId) throw new AuthError('SESSION_CHANGED', 409)
    if (this.state.status === 'authenticated' && this.state.userId === expected && this.state.tier !== session.tier) {
      this.set({ tier: session.tier })
    }
  }
  private async accountDetails(expected: string, generation: number, signal?: AbortSignal) {
    await this.owner(expected, generation, signal)
    const [identities, contact] = await Promise.all([this.api.identities(signal), this.api.contact(signal)])
    await this.owner(expected, generation, signal)
    return { identities, contact }
  }
  private async readAccount(expected: string, generation: number) {
    const details = await this.accountDetails(expected, generation)
    this.accountPatch({ ...details, loaded: true,
      unlink: this.state.account.unlink })
  }
  async readSettingsAccount(expected: string, signal: AbortSignal): Promise<{
    tier?: AccountTier; deviceCount?: number; email?: string; loginMethods: AccountState['identities'][number]['provider'][]
  }> {
    if (signal.aborted || this.state.status !== 'authenticated' || this.state.pending !== null || this.state.userId !== expected) {
      throw new AuthError('SESSION_CHANGED', 409)
    }
    if (this.state.publicDemoDeviceId) return { tier: this.state.tier, email: maskEmail(publicDemoEmail), loginMethods: ['email'] }
    const [{ identities, contact }, devices] = await Promise.all([
      this.accountDetails(expected, this.generation, signal), this.readDevices(expected, signal),
    ])
    return { tier: this.state.tier, deviceCount: devices.devices.length, ...loginSummary({ identities, contact }) }
  }
  async submitInquiry(request: InquiryRequest) {
    const { status, userId, publicDemoDeviceId } = this.state
    if (userId && userId !== request.expectedUserId) throw new AuthError('ACCOUNT_CHANGED', 409)
    if (status !== 'authenticated' || publicDemoDeviceId) throw new AuthError('REQUEST_FAILED')
    await this.api.submitInquiry(request)
  }
  async readEmailOwnership(expected: string, signal: AbortSignal) {
    const generation = this.generation
    if (this.state.status !== 'authenticated' || this.state.userId !== expected || this.state.pending) {
      throw new AuthError('SESSION_CHANGED', 409)
    }
    await this.owner(expected, generation, signal)
    const contact = await this.api.contact(signal)
    await this.owner(expected, generation, signal)
    return contact
  }
  async refreshAccountEmailProof(signal: AbortSignal) {
    const { account, accountOpen, userId } = this.state
    const contact = account.contact
    const generation = this.generation
    const current = () => !signal.aborted && generation === this.generation && !this.running &&
      this.state.accountOpen && this.state.userId === userId && this.state.account.contact === contact
    if (!accountOpen || !userId || contact?.status !== 'VERIFIED' ||
      contact.emailProof?.validUntil == null || contact.emailProof.validUntil <= this.now() || !current()) return
    try {
      const updated = await this.readEmailOwnership(userId, signal)
      if (current()) this.accountPatch({ contact: updated })
    } catch (error) {
      if (current() && error instanceof AuthError && (error.status === 401 || error.code === 'SESSION_CHANGED')) this.accountFailure(error)
    }
  }
  private async prepareWrite(expected: string, generation: number) {
    await this.owner(expected, generation)
    const csrf = await this.api.refreshCsrf()
    await this.owner(expected, generation)
    return csrf
  }
  private async checkSessionAfterReadFailure(generation: number, expected: string) {
    if (this.readSessionCheck?.generation !== generation) {
      const result = this.readSession()
      this.readSessionCheck = { generation, result }
      const clear = () => { if (this.readSessionCheck?.result === result) this.readSessionCheck = null }
      void result.then(clear, clear)
    }
    const session = await this.readSessionCheck.result
    if (!session) throw new AuthError('AUTHENTICATION_REQUIRED', 401)
    if (session.userId !== expected || session.publicDemoDeviceId !== this.state.publicDemoDeviceId) throw new AuthError('SESSION_CHANGED', 409)
  }
  async workoutRequest(expected: string, path: string, method: string, body: unknown, signal: AbortSignal, reconcileReset = false) {
    const generation = this.generation
    const current = () => !signal.aborted && this.generation === generation && this.state.status === 'authenticated'
      && this.state.pending === null && this.state.userId === expected && !withdrawnWorkoutAccount(expected)
    const obsolete = () => this.generation === generation && this.state.offlineNetworkFailure && this.state.localWorkoutUserId === expected
      ? new AuthError('NETWORK') : new AuthError('REQUEST_SUPERSEDED')
    if (!current()) throw obsolete()
    // These POST endpoints only read data and return the authenticated owner in the response.
    const scopedReadPost = method === 'POST' && (deloadPreviewRequest(path)
      || /^\/api\/v1\/workout-sessions\/recent-(performance|cardio)\/lookup$/.test(path))
    let preparing = true
    try {
      const csrf = method !== 'GET' && !scopedReadPost ? await this.prepareWrite(expected, generation) : undefined
      if (!current()) throw obsolete()
      preparing = false
      const result = await this.api.workoutRequest(path, method, body, signal, csrf).catch(async error => {
        if (!scopedReadPost || !current() || !(error instanceof AuthError) || error.code !== 'CSRF_INVALID') throw error
        const refreshed = await this.prepareWrite(expected, generation)
        if (!current()) throw obsolete()
        return this.api.workoutRequest(path, method, body, signal, refreshed)
      })
      if ((path === routineExportPath || path === routineImportPath || path === workoutResetPath) && current()) await this.owner(expected, generation, signal)
      if (!current()) throw obsolete()
      if (scopedReadPost && result.data && typeof result.data === 'object' && 'userId' in result.data
        && typeof result.data.userId === 'string' && result.data.userId !== expected) throw new AuthError('SESSION_CHANGED', 409)
      return result
    } catch (error) {
      if (signal.aborted || this.generation !== generation) throw obsolete()
      if (preparing && error instanceof AuthError) error.beforeDispatch = true
      let failure = error
      if (current() && exerciseDemoRequest(path) && error instanceof AuthError && error.code === 'EXERCISE_VIDEO_PLUS_REQUIRED') {
        void this.owner(expected, generation).catch(() => {})
      }
      if (current() && !reconcileReset && !exerciseDemoRequest(path)
        && error instanceof AuthError && ['NETWORK', 'TIMEOUT'].includes(error.code)) {
        const readOnly = path === routineExportPath || method === 'GET' || scopedReadPost
        const recoverableWorkoutWrite = path === routineImportPath || method === 'DELETE' && path === '/api/v1/routines'
          || method === 'POST' && /^\/api\/v1\/workout-sessions(?:\/deload|\/[0-9a-f-]+\/(?:finish|takeover|abandon))?$/.test(path)
          || method === 'PUT' && (/^\/api\/v1\/workout-sessions\/[0-9a-f-]+\/snapshot$/.test(path)
            || path.startsWith(combinationMemoRoot))
          || method === 'PATCH' && path === '/api/v1/workout-settings' || deloadWriteRequest(path, method, body)
        // These writes can reconcile a lost response while the account is still reachable.
        if (globalThis.navigator?.onLine === false || !readOnly && !recoverableWorkoutWrite) this.networkUnavailable(error)
        else {
          try { await this.checkSessionAfterReadFailure(generation, expected) }
          catch (sessionError) {
            if (sessionError instanceof AuthError && ['NETWORK', 'TIMEOUT'].includes(sessionError.code)) {
              if (current()) this.networkUnavailable(error)
            } else if (sessionError instanceof AuthError && (sessionError.status === 401 || sessionError.code === 'SESSION_CHANGED')) {
              failure = sessionError
            }
          }
        }
      }
      if (signal.aborted || this.generation !== generation) throw obsolete()
      // A stale request cancelled by a transport outage is not evidence of another account.
      if (current() && failure instanceof AuthError && (failure.status === 401 || failure.code === 'SESSION_CHANGED')) {
        if (this.state.publicDemoDeviceId) { this.demoExpired(failure); throw failure }
        if (failure.code === 'SESSION_CHANGED') this.localWorkoutLocked = true
        await this.boundary?.deny()
        if (current()) this.set({ status: 'unavailable', offlineNetworkFailure: false, account: emptyAccount(), challenge: null,
          localWorkoutUserId: !this.localWorkoutLocked && failure.status === 401 && failure.code !== 'SESSION_CHANGED' ? expected : null,
          issue: failure === error ? authIssue(failure) : { ...authIssue(failure), details: authIssue(error).details } })
      }
      throw failure
    }
  }
  private accountFailure(error: unknown) {
    const e = error instanceof AuthError ? error : new AuthError('REQUEST_FAILED')
    if (this.state.publicDemoDeviceId && (e.status === 401 || e.code === 'SESSION_CHANGED')) { this.demoExpired(e); return }
    if (e.code === 'EMAIL_OWNERSHIP_PROOF_REQUIRED' && this.state.account.contact?.status === 'VERIFIED' && this.state.account.contact.emailProof) {
      this.accountPatch({ contact: { ...this.state.account.contact, emailProof: null } })
    }
    if (e.code === 'SESSION_CHANGED' || e.status === 401 && e.code !== 'OTP_INVALID') this.denyLocalRestart()
    if (e.code === 'SESSION_CHANGED') this.localWorkoutLocked = true
    if (e.code === 'SESSION_CHANGED') this.set({ status: 'unavailable', localWorkoutUserId: null, account: emptyAccount(), challenge: null })
    else if (e.status === 401 && e.code !== 'OTP_INVALID') this.set({ status: 'anonymous', localWorkoutUserId: this.localWorkoutLocked ? null : this.state.localWorkoutUserId ?? this.state.userId, userId: null, account: emptyAccount(), accountOpen: false })
    this.set({ issue: authIssue(e.status === 401 && e.code !== 'OTP_INVALID' ? new AuthError('AUTHENTICATION_REQUIRED', 401) : error) })
  }
  invalidateLocalWorkoutAccess() {
    this.denyLocalRestart()
    this.generation++; this.localWorkoutLocked = true
    this.set({ status: 'unavailable', userId: null, localWorkoutUserId: null, offlineNetworkFailure: false, account: emptyAccount(), accountOpen: false, issue: authIssue(new AuthError('SESSION_CHANGED')) })
  }
  networkUnavailable(error = new AuthError('NETWORK')) {
    if (this.state.pending !== null || this.state.status !== 'authenticated') return
    this.set({ status: 'unavailable', offlineNetworkFailure: true, localWorkoutUserId: this.state.userId, account: emptyAccount(), accountOpen: false, issue: authIssue(error) })
  }
  private denyLocalRestart() {
    // deny() writes its synchronous fence before yielding; an IDB failure must remain visible.
    void this.boundary?.deny().catch(() => this.set({ offlineNetworkFailure: false, issue: { code: 'LOCAL_ACCESS_FAILED', message: '이 기기에 저장된 운동을 잠그지 못했어요. 브라우저의 저장 공간 설정을 확인해 주세요.' } }))
  }
  async openAccount(updateRoute = true) {
    if (this.running || this.state.status !== 'authenticated' || !this.state.userId) return
    const entering = !this.state.accountOpen
    this.running = true
    const expected = this.state.userId, generation = ++this.generation
    const show = () => {
      this.set({ accountOpen: true })
      if (entering && updateRoute) this.route('/account')
    }
    const account = entering ? { ...emptyAccount(), resendAt: this.state.account.resendAt, resendLimited: this.state.account.resendLimited,
      changeResendAt: this.state.account.changeResendAt, changeResendLimited: this.state.account.changeResendLimited } : this.state.account
    this.set({ account, issue: entering ? null : this.state.issue, notice: '', pending: 'account' })
    try {
      await this.readAccount(expected, generation)
      if (entering && this.generation === generation && this.state.userId === expected && this.state.status === 'authenticated') show()
      this.set({ issue: null })
    }
    catch (error) {
      if (entering || error instanceof AuthError && (error.status === 401 || error.status === 403 || error.code === 'SESSION_CHANGED')) {
        this.accountPatch({ loaded: false, identities: [], contact: null })
      }
      this.accountFailure(error)
      if (entering && !updateRoute && this.generation === generation && this.state.status === 'authenticated') show()
    }
    finally {
      if (!entering && this.state.userId === expected && generation === this.generation) {
        this.accountPatch({ challenge: null, unlink: null, verifyAt: 0 })
      }
      await this.finish()
    }
  }
  closeAccount(updateRoute = true) {
    if (this.running) return
    this.generation++; this.set({ accountOpen: false, account: { ...emptyAccount(), resendAt: this.state.account.resendAt, resendLimited: this.state.account.resendLimited,
      changeResendAt: this.state.account.changeResendAt, changeResendLimited: this.state.account.changeResendLimited }, issue: null, notice: '' })
    if (updateRoute) this.route('/')
  }
  async startSecurityAction(action: 'change' | 'link' | 'unlink') {
    const { userId, account } = this.state
    if (this.running || !userId || !account.loaded || this.state.status !== 'authenticated') return
    const generation = this.generation
    let startLink = false
    this.running = true
    this.set({ pending: 'account', issue: null, notice: '' })
    try {
      const details = await this.accountDetails(userId, generation)
      const google = details.identities.find(value => value.provider === 'google')
      if (action !== 'change' && (action === 'unlink') !== !!google) {
        this.accountPatch(details)
        throw new AuthError('IDENTITY_CHANGE_SUPERSEDED')
      }
      this.accountPatch({ ...details, action, challenge: null, verifyAt: 0, unlink: google && action === 'unlink' ? { userId, identity: google } : null })
      startLink = action === 'link' && details.contact?.status === 'VERIFIED' &&
        (details.contact.emailProof?.validUntil ?? 0) > this.now()
    } catch (error) { this.accountFailure(error) }
    finally { await this.finish() }
    if (startLink && generation === this.generation) await this.confirmGoogle()
  }
  async requestEmailProof() {
    const account = this.state.account
    if (this.running || this.state.status !== 'authenticated' || !this.state.userId || !account.loaded || !account.contact || this.now() < account.resendAt) return
    const expected = this.state.userId, generation = this.generation, started = this.now()
    this.running = true; this.set({ pending: 'proof-request', notice: '' })
    try {
      await this.prepareWrite(expected, generation)
      // Re-read the server-owned recipient. No address or login identity is sent in the OTP body.
      const contact = await this.api.contact()
      await this.owner(expected, generation)
      const result = await this.api.requestEmailProof()
      const resend = this.otpResend(result)
      await this.owner(expected, generation)
      this.accountPatch({ contact, challenge: { id: result.challengeId,
        expiresAt: started + 300_000, localCode: result.localCode }, ...resend }, {
        issue: null, notice: result.localCode ? '서버에 설정한 6자리 테스트 코드를 입력해 주세요.' : '인증코드를 보냈어요. 메일함을 확인해 주세요.',
      })
    } catch (error) {
      this.accountPatch({ challenge: account.challenge && invalidatesIssuedCode(error)
        ? { ...account.challenge, verificationUnavailable: true } : account.challenge,
        ...this.otpResend(error instanceof AuthError ? error : {}) })
      this.accountFailure(error)
    } finally {
      await this.finish()
    }
  }
  async requestEmailChange(email: string) {
    const { account, userId, status } = this.state
    email = email.trim()
    if (this.running || status !== 'authenticated' || !userId || !account.loaded ||
      account.contact?.status !== 'VERIFIED' || this.now() < account.changeResendAt || !isLoginEmail(email)) return
    const generation = this.generation, started = this.now()
    const proofUntil = account.contact.emailProof?.validUntil
    if (proofUntil == null || started > proofUntil) {
      this.set({ issue: authIssue(new AuthError('EMAIL_OWNERSHIP_PROOF_REQUIRED', 403)) })
      return
    }
    this.running = true
    this.set({ pending: 'email-change-request', notice: '' })
    this.accountPatch({ unlink: null })
    try {
      await this.prepareWrite(userId, generation)
      const result = await this.api.requestEmailChange(email)
      const resend = this.otpResend(result)
      await this.owner(userId, generation)
      this.accountPatch({ challenge: { id: result.challengeId, changeEmail: email, expiresAt: started + 300_000 },
        changeResendAt: resend.resendAt, changeResendLimited: resend.resendLimited }, {
        issue: null, notice: '새 이메일로 보낸 인증코드를 입력해 주세요.',
      })
    } catch (error) {
      const e = error instanceof AuthError ? error : new AuthError('REQUEST_FAILED')
      const resend = this.otpResend(e)
      this.accountPatch({ challenge: account.challenge && invalidatesIssuedCode(e)
        ? { ...account.challenge, verificationUnavailable: true } : account.challenge,
        changeResendAt: resend.resendAt, changeResendLimited: resend.resendLimited })
      if (e.code === 'EMAIL_OWNERSHIP_PROOF_REQUIRED' && account.contact.status === 'VERIFIED') {
        this.accountPatch({ contact: { ...account.contact, emailProof: null } })
      }
      this.accountFailure(e)
    } finally { await this.finish() }
  }
  async cancelAction() {
    const { userId, status, account } = this.state
    if (this.running || status !== 'authenticated' || !userId || !account.loaded) return false
    const reset = () => {
      this.accountPatch({ action: undefined, unlink: null, challenge: null, verifyAt: 0 }, { issue: null, notice: '' })
      return true
    }
    if (!account.challenge) return reset()
    this.running = true
    this.set({ pending: 'email-change-cancel', notice: '' })
    try {
      await this.prepareWrite(userId, this.generation)
      if (account.challenge.changeEmail) await this.api.cancelEmailChange()
      else await this.api.cancelEmailProof(account.challenge.id)
      return reset()
    } catch (error) {
      this.accountFailure(error)
      return false
    } finally { await this.finish() }
  }
  async verifyEmailProof(code: string) {
    const account = this.state.account, challenge = account.challenge
    if (this.running || this.state.status !== 'authenticated' || !this.state.userId || !challenge || challenge.verificationUnavailable || this.now() < account.verifyAt || !/^\d{6}$/.test(code)) return
    if (this.now() >= challenge.expiresAt) { this.set({ issue: authIssue(new AuthError('CODE_EXPIRED')) }); return }
    const expected = this.state.userId, generation = this.generation
    let consumed = false, startLink = false
    this.running = true; this.set({ pending: 'proof-verify', notice: '' })
    try {
      await this.prepareWrite(expected, generation)
      if (challenge.changeEmail) await this.api.verifyEmailChange(challenge.changeEmail, challenge.id, code)
      else await this.api.verifyEmailProof(challenge.id, code)
      consumed = true; this.accountPatch({ verifyAt: 0 })
      await this.owner(expected, generation)
      await this.api.refreshCsrf()
      const details = await this.accountDetails(expected, generation)
      const contact = details.contact
      if (contact?.status !== 'VERIFIED' || contact.emailProof?.validUntil == null) throw new AuthError('RESPONSE_INVALID')
      // Publish the confirmed destination together. The consumed code stays locked
      // while account details are being checked, without exposing a request form.
      this.accountPatch({ ...details, loaded: true, challenge: null, verifyAt: 0,
        action: challenge.changeEmail ? undefined : this.state.account.action }, { issue: null })
      if (!challenge.changeEmail) startLink = account.action === 'link' && this.state.account.action === 'link' && this.state.accountOpen
      this.accountSucceeded(challenge.changeEmail ? '이메일을 변경했어요.' :
        '이메일 재인증을 완료했어요.')
      return true
    } catch (error) {
      const e = error instanceof AuthError ? error : new AuthError('REQUEST_FAILED')
      if (e.status === 429) {
        const until = this.now() + e.retryAfter * 1000
        this.accountPatch({ verifyAt: until })
      }
      const uncertain = consumed || ['NETWORK', 'TIMEOUT', 'RESPONSE_INVALID'].includes(e.code) || e.status >= 500
      if (challenge.changeEmail && uncertain) {
        this.api.clearCsrf()
        try {
          const details = await this.accountDetails(expected, generation)
          this.accountPatch({ ...details, loaded: true, challenge: null, action: undefined }, {
            issue: { code: 'EMAIL_CHANGE_UNCONFIRMED', message: '변경 요청 결과를 확인하지 못했어요. 현재 이메일을 확인해 주세요.' },
          })
        } catch (readError) {
          this.accountPatch({ loaded: false, identities: [], contact: null, challenge: null })
          this.accountFailure(readError)
        }
        return false
      }
      if (challenge.changeEmail && e.code === 'EMAIL_OWNERSHIP_PROOF_REQUIRED' && account.contact?.status === 'VERIFIED') {
        this.accountPatch({ challenge: null, contact: { ...account.contact, emailProof: null } })
      }
      if (uncertain) { this.set({ status: 'unavailable', account: emptyAccount() }); this.api.clearCsrf() }
      this.accountFailure(error)
    } finally {
      await this.finish()
      if (startLink && generation === this.generation) await this.confirmGoogle()
    }
  }
  async confirmGoogle() {
    const { userId, account } = this.state
    const selected = account.unlink
    if (this.running || !userId || this.state.status !== 'authenticated' || !account.loaded ||
        !(account.action === 'link' || account.action === 'unlink' && selected?.userId === userId)) return
    const generation = this.generation
    this.running = true
    this.set({ pending: selected ? 'identity-unlink' : 'link', issue: null, notice: '' })
    let navigating = false
    try {
      await this.prepareWrite(userId, generation)
      const { identities } = await this.accountDetails(userId, generation)
      if (identities.find(value => value.provider === 'google')?.id !== selected?.identity.id) throw new AuthError('IDENTITY_CHANGE_SUPERSEDED')
      if (!selected) {
        const destination = await this.api.startGoogleLink()
        await this.owner(userId, generation)
        this.set({ pending: 'link-navigation' })
        this.navigate(destination)
        navigating = true
        return
      }
      await this.api.unlinkIdentity(selected.identity)
      const details = await this.accountDetails(userId, generation)
      if (details.identities.some(value => value.provider === 'google')) throw new AuthError('RESPONSE_INVALID')
      this.accountPatch({ ...details, loaded: true, action: undefined, unlink: null })
      this.accountSucceeded('Google 계정 연결을 해제했어요.')
    } catch (error) {
      if (!(error instanceof AuthError && error.code === 'EMAIL_OWNERSHIP_PROOF_REQUIRED')) {
        try {
          const details = await this.accountDetails(userId, generation)
          this.accountPatch({ ...details, loaded: true, action: undefined, unlink: null })
        } catch (readError) {
          this.accountPatch({ action: undefined, unlink: null })
          this.accountFailure(readError); return
        }
      }
      this.accountFailure(error)
    } finally { if (!navigating) await this.finish() }
  }
}
import { clearDiagnostics } from '../../diagnostics/client.ts'
