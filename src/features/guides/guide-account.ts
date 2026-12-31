import { AuthApi, AuthError } from '../auth/api.ts'
import { updateWritesHeld } from '../../pwa/update-write-lock.ts'
import { guideStateAfter } from './manual-guide.ts'
import type { GuideState } from './manual-guide.ts'
import type { GuideKind, GuideResult } from './guide-run.ts'

const path = '/api/v1/guide-states'
const kinds = ['home', 'routine', 'workout', 'records'] as const
const rank = { UNSEEN: 0, SKIPPED: 1, COMPLETED: 2 }
type States = Record<GuideKind, GuideState>
type End = Pick<GuideResult, 'guide' | 'source'> & { state: Exclude<GuideState, 'UNSEEN'> }
type Recovery = { check: () => void; csrfRetry?: 'verify' | 'retry' }
class RecoveryDeferred extends Error {}

function validStates(data: unknown): data is States {
  return !!data && typeof data === 'object' && kinds.every(key => {
    const value = (data as States)[key]
    return typeof value === 'string' && Object.hasOwn(rank, value)
  })
}

// Each verified login owns its own transport, cancellation and CSRF lifetime.
export class GuideApi extends AuthApi {
  async request(owner: string, signal: AbortSignal, end?: End, recovery?: Recovery) {
    const check = () => {
      signal.throwIfAborted()
      recovery?.check()
    }
    const send = async () => {
      check()
      if (!end) return this.call(path, 'GET', undefined, undefined, signal)
      const csrf = this.csrf ?? await this.refreshCsrf(signal)
      check()
      try {
        return await this.call(path, 'PATCH', { expectedUserId: owner, ...end }, csrf, signal, check)
      } catch (error) {
        // A refusal on the session or CSRF endpoint says nothing about this guide result.
        if (error instanceof AuthError && rejected(error)) throw new GuideRefusal()
        throw error
      }
    }
    const renew = async () => {
      // Keep the one renewal allowance across a pause, even when the lock is released.
      if (recovery) recovery.csrfRetry = 'verify'
      check()
      const current = await this.session(signal)
      if (current?.userId !== owner || current.publicDemoDeviceId) throw new AuthError('GUIDE_OWNER_MISMATCH', 409)
      if (recovery) recovery.csrfRetry = 'retry'
      check()
      await this.refreshCsrf(signal)
      return send()
    }
    const { status, data, contentType } = recovery?.csrfRetry === 'verify' ? await renew() : await send().catch(error => {
      if (signal.aborted || !end || recovery?.csrfRetry || !(error instanceof AuthError) ||
        error.status !== 403 || error.code !== 'CSRF_INVALID') throw error
      return renew()
    })
    signal.throwIfAborted()
    if (status !== 200 || !/^application\/json(?:\s*;|$)/i.test(contentType ?? '') ||
      !data || typeof data !== 'object' || !('userId' in data) || typeof data.userId !== 'string') {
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

const endings: End[] = kinds.flatMap(guide => (['AUTO', 'MANUAL'] as const).flatMap(source =>
  (['SKIPPED', 'COMPLETED'] as const).map(state => ({ guide, source, state }))))
const delays = [2000, 10000]
type Pending = { end: End; retries: number; due: number; sending: boolean; local: boolean; recovery?: Recovery }

function stored(key: string) {
  try { return localStorage.getItem(key) === '1' } catch { return undefined }
}

class GuideRefusal extends Error {}

function rejected(error: AuthError) {
  return error.stage === 'http' && error.contentType === 'application/json' && (
    error.status === 400 && error.code === 'INVALID_REQUEST' ||
    error.status === 403 && error.code === 'ACCESS_DENIED' ||
    error.status === 415 && error.code === 'UNSUPPORTED_MEDIA_TYPE')
}

export class GuideAccountSession {
  readonly owner: string
  private readonly api: Pick<GuideApi, 'request'>
  private readonly invalidate: () => void
  private readonly lifetime = new AbortController()
  private readonly confirmed: Partial<States> = {}
  private readonly ended = new Set<GuideKind>()
  private readonly pending = new Map<string, Pending>()
  private readonly settled = new Set<string>()
  private channel?: BroadcastChannel
  private available = false
  private eligible?: () => boolean
  private recovering = false
  private retryAfter = 0
  private timer?: ReturnType<typeof setTimeout>
  private refreshing?: Promise<boolean>
  private refreshDue = false
  private lastWake = -Infinity
  private answered = false
  readonly failed = new Set<GuideKind>()

  constructor(owner: string, invalidate: () => void, api: Pick<GuideApi, 'request'> = new GuideApi()) {
    this.owner = owner
    this.invalidate = invalidate
    this.api = api
  }

  get closed() { return this.lifetime.signal.aborted }
  close() {
    this.lifetime.abort()
    this.channel?.close()
    clearTimeout(this.timer)
    this.pending.clear()
  }
  listen() {
    if (this.closed || typeof BroadcastChannel === 'undefined') return
    try {
      this.channel = new BroadcastChannel('overload.guides:' + this.owner)
      this.channel.onmessage = ({ data }) => {
        if (this.closed) return
        if (validStates(data)) this.merge(data)
        else if (typeof data === 'string') this.observeMarker(data, '1')
      }
    } catch { /* Storage events and authenticated reads remain available. */ }
  }

  private notify(data: States | string) {
    try { this.channel?.postMessage(data) } catch { /* No dependency on cross-tab delivery. */ }
  }

  private merge(states: States) {
    for (const key of kinds) {
      const previous = this.confirmed[key]
      if (!previous || rank[states[key]] > rank[previous]) this.confirmed[key] = states[key]
    }
  }
  state(guide: GuideKind) { return this.confirmed[guide] ?? 'UNKNOWN' }

  /** The server has reported this guide as unseen since the app last came to the foreground. */
  unseen(guide: GuideKind) { return this.answered && this.state(guide) === 'UNSEEN' && !this.suppressed(guide) }

  suppressed(guide: GuideKind) {
    if (this.closed || this.failed.has(guide) || this.ended.has(guide) ||
      (this.confirmed[guide] && this.confirmed[guide] !== 'UNSEEN')) return true
    if (endings.some(end => end.guide === guide && stored(marker(this.owner, end)))) this.ended.add(guide)
    return this.ended.has(guide)
  }

  observeMarker(key: string | null, value: string | null) {
    if (this.closed || value !== '1') return
    const end = endings.find(item => marker(this.owner, item) === key)
    // The writer may already have removed the key before this event is dispatched.
    if (end) this.ended.add(end.guide)
  }

  private async sync(end?: End, cancel?: AbortSignal, recovery?: Recovery) {
    const signal = cancel ? AbortSignal.any([cancel, this.lifetime.signal]) : this.lifetime.signal
    try {
      const response = await this.api.request(this.owner, signal, end, recovery)
      if (signal.aborted) return
      this.merge(response.states)
      this.answered = true
      if (end) this.notify(response.states)
      return response
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof AuthError &&
        (error.status === 401 || error.status === 409 && error.code === 'GUIDE_OWNER_MISMATCH')) {
        this.close()
        this.invalidate()
      } else if (end) throw error
    }
  }

  async read(guide: GuideKind, cancel?: AbortSignal) {
    if (this.closed) return false
    const response = await this.sync(undefined, cancel)
    return response?.states[guide] === 'UNSEEN' && !this.suppressed(guide)
  }

  // Refreshes have no display authority. Never share these reads with a new entry or START.
  refresh() {
    return this.refreshing ??= this.read('home').finally(() => { this.refreshing = undefined })
  }

  wake() {
    if (this.closed || Date.now() - this.lastWake < 500) return
    this.answered = false
    this.refreshDue = true
    if (this.available) this.allowRecovery(true, this.eligible)
  }

  // Only the background drain is serialized. An explicit exit never queues behind an unrelated retry.
  allowRecovery(value: boolean, eligible?: () => boolean) {
    this.available = value
    this.eligible = eligible
    if (!value) { clearTimeout(this.timer); return }
    const refresh = this.refreshDue
    if (refresh) {
      this.refreshDue = false
      this.lastWake = Date.now()
      void this.refresh()
    }
    this.recover(refresh)
  }

  recover(restart = false) {
    if (this.closed) return
    for (const end of endings) {
      const key = marker(this.owner, end)
      if (this.settled.has(key)) continue
      const task = this.pending.get(key)
      if (!task && stored(key)) {
        this.ended.add(end.guide)
        this.pending.set(key, { end, sending: false, retries: 0, due: 0, local: true })
      } else if (restart && task && !task.sending && task.due === Infinity) {
        task.retries = 0
        task.due = 0
      }
    }
    this.schedule()
  }

  private canRecover() {
    return !this.closed && this.available && !updateWritesHeld() && (this.eligible?.() ?? true)
  }

  private schedule() {
    clearTimeout(this.timer)
    if (this.recovering || !this.pending.size || !this.canRecover()) return
    let next: Pending | undefined
    for (const task of this.pending.values()) {
      if (!task.sending && task.due < (next?.due ?? Infinity)) next = task
    }
    if (!next) return
    const task = next
    this.timer = setTimeout(async () => {
      if (!this.canRecover() || task.sending) return
      this.recovering = true
      await this.send(task, true)
      this.recovering = false
      this.schedule()
    }, Math.max(0, Math.max(this.retryAfter, task.due) - Date.now()))
  }

  private async send(task: Pending, recovery: boolean) {
    const key = marker(this.owner, task.end)
    task.sending = true
    const settle = () => {
      this.pending.delete(key)
      this.settled.add(key)
      try { localStorage.removeItem(key) } catch { /* Ignore this settled marker for the rest of this login. */ }
    }
    const attempt = async () => {
      if (this.closed || recovery && !this.canRecover()) return
      if (task.local && stored(key) === false) {
        this.pending.delete(key)
        return
      }
      if (updateWritesHeld()) throw new AuthError('UPDATE_IN_PROGRESS')
      if (recovery) {
        task.recovery ??= {
          check: () => {
            if (!this.canRecover() || Date.now() < this.retryAfter) throw new RecoveryDeferred()
          },
        }
      }
      const result = await this.sync(task.end, undefined, task.recovery)
      if (result && !this.closed) {
        settle()
        if (!recovery) return result
      }
    }
    try {
      // Coordinate only this exact marker, independently of workout locks. Recheck it after waiting.
      let entered = false
      try {
        const locks = globalThis.window?.navigator.locks
        if (locks && task.local) return await locks.request(key, { signal: this.lifetime.signal }, () => {
          entered = true
          return attempt()
        })
      } catch (error) {
        if (entered || this.closed) throw error
      }
      return await attempt()
    } catch (error) {
      if (this.closed || error instanceof RecoveryDeferred) return
      if (error instanceof GuideRefusal) { settle(); return }
      if (error instanceof AuthError) {
        if (recovery && error.code === 'UPDATE_IN_PROGRESS') {
          // A competing exclusive lock can deny this write before the update event arrives.
          this.allowRecovery(false)
          return
        }
        if (error.status === 403 && error.code === 'CSRF_INVALID') {
          // A second CSRF refusal requires another verified login, not another wake event.
          this.settled.add(key)
          this.pending.delete(key)
          return
        }
        this.retryAfter = Math.max(this.retryAfter, Date.now() + error.retryAfter * 1000)
      }
      task.due = task.retries < delays.length ? Date.now() + delays[task.retries++] : Infinity
    } finally {
      task.sending = false
      this.schedule()
    }
  }

  finish(result: GuideResult) {
    if (this.closed) return
    const { guide, source } = result
    if (result.reason === 'failure') this.failed.add(guide)
    const state = guideStateAfter('UNSEEN', result)
    if (state === 'UNSEEN') return
    this.ended.add(guide)
    const end = { guide, source, state } as End
    const key = marker(this.owner, end)
    if (this.pending.has(key)) return
    this.settled.delete(key)
    const task = { end, sending: false, retries: 0, due: 0, local: false }
    this.pending.set(key, task)
    try { localStorage.setItem(key, '1'); task.local = true } catch { /* Retry in memory while this login lives. */ }
    if (!task.local) this.notify(key)
    return this.send(task, false)
  }
}
