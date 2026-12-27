import { AuthApi, AuthError } from '../auth/api.ts'
import { guideStateAfter } from './manual-guide.ts'
import type { GuideState } from './manual-guide.ts'
import type { GuideKind, GuideResult } from './guide-run.ts'

const path = '/api/v1/guide-states'
const kinds = ['home', 'routine', 'workout', 'records'] as const
const rank = { UNSEEN: 0, SKIPPED: 1, COMPLETED: 2 }
type States = Record<GuideKind, GuideState>
type End = Pick<GuideResult, 'guide' | 'source'> & { state: Exclude<GuideState, 'UNSEEN'> }

function validStates(data: unknown): data is States {
  return !!data && typeof data === 'object' && kinds.every(key => {
    const value = (data as States)[key]
    return typeof value === 'string' && Object.hasOwn(rank, value)
  })
}

// Each verified login owns its own transport, cancellation and CSRF lifetime.
export class GuideApi extends AuthApi {
  async request(owner: string, signal: AbortSignal, end?: End) {
    const send = async () => {
      signal.throwIfAborted()
      if (!end) return this.call(path, 'GET', undefined, undefined, signal)
      const csrf = this.csrf ?? await this.refreshCsrf(signal)
      signal.throwIfAborted()
      return this.call(path, 'PATCH', { expectedUserId: owner, ...end }, csrf, signal)
    }
    const { status, data } = await send().catch(async error => {
      if (signal.aborted || !end || !(error instanceof AuthError) || error.code !== 'CSRF_INVALID') throw error
      const current = await this.session(signal)
      if (current?.userId !== owner || current.publicDemoDeviceId) throw new AuthError('GUIDE_OWNER_MISMATCH', 409)
      await this.refreshCsrf(signal)
      return send()
    })
    signal.throwIfAborted()
    if (status !== 200 || !data || typeof data !== 'object' || !('userId' in data) || typeof data.userId !== 'string') {
      throw new AuthError('RESPONSE_INVALID')
    }
    if (data.userId !== owner) throw new AuthError('GUIDE_OWNER_MISMATCH', 409)
    if (!('states' in data) || !validStates(data.states)) throw new AuthError('RESPONSE_INVALID')
    const hint = 'showReplayHint' in data ? data.showReplayHint : undefined
    if (end && (typeof hint !== 'boolean' || end.source === 'MANUAL' && hint ||
      rank[data.states[end.guide]] < rank[end.state])) throw new AuthError('RESPONSE_INVALID')
    return { states: data.states, showReplayHint: !!end && hint === true }
  }
}

function marker(owner: string, end: End) {
  return `overload.guide-pending.v1:${owner}:${end.guide}:${end.source}:${end.state}`
}

export class GuideAccountSession {
  readonly owner: string
  private readonly api: Pick<GuideApi, 'request'>
  private readonly invalidate: () => void
  private readonly lifetime = new AbortController()
  private readonly confirmed: Partial<States> = {}
  private readonly ended = new Set<GuideKind>()
  readonly failed = new Set<GuideKind>()

  constructor(owner: string, invalidate: () => void, api: Pick<GuideApi, 'request'> = new GuideApi()) {
    this.owner = owner
    this.invalidate = invalidate
    this.api = api
  }

  get closed() { return this.lifetime.signal.aborted }
  close() { this.lifetime.abort() }
  state(guide: GuideKind) { return this.confirmed[guide] ?? 'UNKNOWN' }

  suppressed(guide: GuideKind) {
    if (this.closed || this.failed.has(guide) || this.ended.has(guide) ||
      (this.confirmed[guide] && this.confirmed[guide] !== 'UNSEEN')) return true
    try {
      for (const source of ['AUTO', 'MANUAL'] as const) {
        for (const state of ['SKIPPED', 'COMPLETED'] as const) {
          if (localStorage.getItem(marker(this.owner, { guide, source, state })) === '1') {
            this.ended.add(guide)
            return true
          }
        }
      }
    } catch { /* Memory suppression still applies if storage is denied. */ }
    return false
  }

  private async sync(end?: End, cancel?: AbortSignal) {
    const signal = cancel ? AbortSignal.any([cancel, this.lifetime.signal]) : this.lifetime.signal
    try {
      const response = await this.api.request(this.owner, signal, end)
      if (signal.aborted) return
      for (const key of kinds) {
        const previous = this.confirmed[key]
        if (!previous || rank[response.states[key]] > rank[previous]) this.confirmed[key] = response.states[key]
      }
      if (end) {
        try { localStorage.removeItem(marker(this.owner, end)) } catch { /* Unconfirmed locally. */ }
      }
      return response
    } catch (error) {
      if (!signal.aborted && error instanceof AuthError &&
        (error.status === 401 || error.code === 'GUIDE_OWNER_MISMATCH' || error.code === 'ACCESS_DENIED')) {
        this.close()
        this.invalidate()
      }
    }
  }

  async read(guide: GuideKind, cancel?: AbortSignal) {
    const response = await this.sync(undefined, cancel)
    return response?.states[guide] === 'UNSEEN' && !this.suppressed(guide)
  }

  finish(result: GuideResult) {
    if (this.closed) return
    const { guide, source } = result
    if (result.reason === 'failure') this.failed.add(guide)
    const state = guideStateAfter('UNSEEN', result)
    if (state === 'UNSEEN') return
    this.ended.add(guide)
    const end = { guide, source, state } as End
    try { localStorage.setItem(marker(this.owner, end), '1') } catch { /* Best effort, independent of workout data. */ }
    return this.sync(end)
  }
}
