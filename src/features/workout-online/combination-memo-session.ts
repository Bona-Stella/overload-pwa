import { newId } from '../../id.ts'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { activeWeights } from '../home/model.ts'
import type { WorkoutApi } from './api.ts'
import { normalizeMemoText, validMemoText } from './combination-memo-contract.ts'
import type { ConfirmedMemo, MemoCombination } from './combination-memo-contract.ts'
import { CombinationMemoStore, memoKey } from './combination-memo-storage.ts'
import type { MemoDocument } from './combination-memo-storage.ts'
import type { Routine, Scope } from './types.ts'

type MemoApi = Pick<WorkoutApi, 'combinationMemo' | 'saveCombinationMemo'>
export type MemoStore = Pick<CombinationMemoStore, 'list' | 'document'>
type Issue = 'input' | 'storage' | 'read' | 'write'
type Snapshot = { text: string; loaded: boolean; pending: boolean; saved: boolean; edited: boolean; issue?: Issue }
export const emptyMemo: Snapshot = { text: '', loaded: false, pending: false, saved: false, edited: false }

type Entry = {
  combination: MemoCombination
  listeners: Set<() => void>
  snapshot: Snapshot
  document: MemoDocument | null
  loaded: boolean
  optimistic?: NonNullable<MemoDocument['draft']>
  localEdit?: string
  storageFailed: boolean
  inputFailed: boolean
  readFailed: boolean
  writeFailed: boolean
  tail: Promise<unknown>
  reading?: Promise<void>
  sending?: Promise<void>
  sendAgain?: boolean
}
const hasPending = (doc: MemoDocument) => doc.draft !== null || doc.queued !== null || doc.frozen !== null
const latest = (current: ConfirmedMemo | null, { text, version, updatedAt }: ConfirmedMemo) =>
  current && BigInt(current.version) >= BigInt(version) ? current : { text, version, updatedAt }

export class CombinationMemoSession {
  private readonly entries = new Map<string, Entry>()
  private channel?: BroadcastChannel
  private network = new AbortController()
  private readonly store: MemoStore
  private readonly scope: Scope
  private readonly api: MemoApi
  private readonly allowed: () => boolean
  private readonly online: () => boolean
  private readonly onInvalid: (error: unknown) => void

  constructor(scope: Scope, api: MemoApi, allowed: () => boolean, online: () => boolean, onInvalid: (error: unknown) => void,
    store: MemoStore = new CombinationMemoStore()) {
    this.scope = scope
    this.api = api
    this.allowed = allowed
    this.online = online
    this.onInvalid = onInvalid
    this.store = store
  }

  connect() {
    if (this.network.signal.aborted) this.network = new AbortController()
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('overload.combination-memos:' + this.scope.userId + ':' + this.scope.dataGeneration)
      this.channel = channel
      channel.onmessage = ({ data }) => {
        const entry = typeof data === 'string' ? this.entries.get(data) : undefined
        if (entry && this.allowed()) void this.reload(entry)
      }
    }
    return () => {
      this.network.abort()
      this.channel?.close()
      this.channel = undefined
    }
  }

  watch(combination: MemoCombination, listener: () => void) {
    const entry = this.entry(combination)
    entry.listeners.add(listener)
    void this.reload(entry)
    return () => { entry.listeners.delete(listener) }
  }

  snapshot(combination: MemoCombination): Snapshot {
    return this.allowed() ? this.entries.get(memoKey(combination))?.snapshot ?? emptyMemo : emptyMemo
  }

  visit(combination: MemoCombination) {
    const entry = this.entry(combination)
    void this.reload(entry)
    void this.refresh(entry)
    void this.send(entry)
  }

  async prepareRead(combination: MemoCombination, signal: AbortSignal) {
    const entry = this.entry(combination)
    if (!entry.loaded && !entry.snapshot.pending) await this.reload(entry)
    signal.throwIfAborted()
    const refreshed = this.refresh(entry)
    if (!entry.document?.confirmed && !entry.snapshot.pending) await refreshed
  }

  async prepareRoutine(routine: Routine, signal: AbortSignal) {
    await Promise.all(activeWeights(routine).map(placement => this.prepareRead({
      exerciseId: placement.standardExerciseId, manufacturerId: placement.manufacturerId, loadType: placement.loadType,
    }, signal)))
  }

  change(combination: MemoCombination, text: string) {
    if (!this.allowed()) return
    const entry = this.entry(combination)
    entry.inputFailed = !validMemoText(text)
    if (entry.inputFailed) { this.publish(entry); return }
    const edit = { id: newId(), text }
    entry.optimistic = edit
    entry.localEdit = edit.id
    this.publish(entry)
    void this.persist(entry, edit)
  }

  async stage(combination: MemoCombination) {
    const entry = this.entries.get(memoKey(combination))
    if (!entry || !this.allowed()) return true
    const edit = entry.optimistic
    const localEdit = entry.localEdit
    if (edit && !await this.persist(entry, edit)) return false
    if (localEdit) {
      try {
        await this.update(entry, doc => doc.draft?.id === localEdit
          ? { ...doc, queued: doc.draft.text, draft: null } : doc)
      } catch { this.storageFailed(entry); return false }
      if (entry.localEdit === localEdit) entry.localEdit = undefined
    }
    void this.send(entry)
    return !entry.optimistic
  }

  async flushLocal() {
    const pending = [...this.entries.values()].filter(entry => entry.optimistic || entry.localEdit || entry.document && hasPending(entry.document))
    return (await Promise.all(pending.map(entry => this.stage(entry.combination)))).every(Boolean)
  }

  async hasPendingUpdateData() {
    const pending = () => [...this.entries.values()].some(entry =>
      entry.optimistic || entry.localEdit || entry.document && hasPending(entry.document))
    return pending() || (await this.store.list(this.scope, this.allowed)).some(hasPending) || pending()
  }

  async resume() {
    if (!this.canSend()) return
    // Reconnect even when the pending combination is no longer mounted.
    const documents = await this.store.list(this.scope, this.allowed).catch(() => null)
    if (!documents || !this.canSend()) return
    await Promise.all(documents.filter(hasPending).map(async doc => {
      const entry = this.entry(doc.combination)
      try {
        await this.update(entry, value => value.draft && value.draft.id === doc.draft?.id
          ? { ...value, queued: value.draft.text, draft: null } : value)
      } catch { this.storageFailed(entry); return }
      void this.send(entry)
    }))
  }

  private entry(combination: MemoCombination) {
    const key = memoKey(combination)
    const existing = this.entries.get(key)
    if (existing) return existing
    const entry: Entry = { combination, listeners: new Set(), snapshot: emptyMemo, document: null, loaded: false,
      storageFailed: false, inputFailed: false, readFailed: false, writeFailed: false, tail: Promise.resolve() }
    this.entries.set(key, entry)
    return entry
  }

  private publish(entry: Entry) {
    if (!this.allowed()) return
    const doc = entry.document
    const text = entry.optimistic?.text ?? doc?.draft?.text ?? doc?.queued
      ?? (doc?.frozen ? doc.frozen.text ?? '' : doc?.confirmed?.text ?? '')
    const pending = !!entry.optimistic || !!doc && hasPending(doc)
    entry.snapshot = { text, loaded: entry.loaded, pending, edited: pending || !!doc && doc.revision !== '0',
      saved: !!doc?.confirmed && doc.confirmed.version !== '0',
      issue: entry.inputFailed ? 'input' : entry.storageFailed ? 'storage' : entry.writeFailed && doc && hasPending(doc) ? 'write' : entry.readFailed ? 'read' : undefined }
    entry.listeners.forEach(listener => listener())
  }

  private storageFailed(entry: Entry) {
    entry.storageFailed = true
    this.publish(entry)
  }

  private async reload(entry: Entry) {
    try { await this.update(entry) } catch { this.storageFailed(entry) }
  }

  private update(entry: Entry, change?: (doc: MemoDocument) => MemoDocument) {
    const next = entry.tail.then(async () => {
      if (!this.allowed()) return null
      let changed = false
      const doc = await this.store.document(this.scope, entry.combination, this.allowed, change && (current => {
        const updated = change(current)
        changed = current !== updated
        return updated
      }))
      if (!this.allowed()) return null
      entry.document = doc
      entry.loaded = true
      if (changed) this.channel?.postMessage(memoKey(entry.combination))
      this.publish(entry)
      return doc
    })
    entry.tail = next.catch(() => {})
    return next
  }

  private async persist(entry: Entry, edit: NonNullable<Entry['optimistic']>) {
    try {
      const saved = await this.update(entry, doc => entry.optimistic === edit ? { ...doc, draft: edit } : doc)
      if (!saved) return false
      if (entry.optimistic === edit) entry.optimistic = undefined
      entry.storageFailed = false
      this.publish(entry)
      return true
    } catch { this.storageFailed(entry); return false }
  }

  private canSend() { return this.allowed() && this.online() && !this.network.signal.aborted }

  private invalid(error: unknown) {
    const code = (error as { code?: string } | null)?.code
    if (code === 'DATA_GENERATION_MISMATCH' || code === 'OWNER_MISMATCH' || code === 'SESSION_CHANGED' || code === 'AUTHENTICATION_REQUIRED') {
      this.onInvalid(error)
    }
  }

  private refresh(entry: Entry) {
    if (!this.canSend() || entry.reading) return entry.reading
    const signal = this.network.signal
    entry.reading = readWithDeadline(signal, readSignal => this.api.combinationMemo(this.scope, entry.combination, readSignal)).then(async value => {
      if (signal.aborted || !this.canSend()) return
      try {
        await this.update(entry, doc => {
          const confirmed = latest(doc.confirmed, value)
          return confirmed === doc.confirmed ? doc : { ...doc, confirmed }
        })
        entry.readFailed = false
        this.publish(entry)
      } catch { this.storageFailed(entry) }
    }).catch(error => {
      if (!signal.aborted && this.canSend()) {
        entry.readFailed = true
        this.publish(entry)
        this.invalid(error)
      }
    }).finally(() => {
      entry.reading = undefined
      if (signal !== this.network.signal) this.refresh(entry)
    })
    return entry.reading
  }

  private send(entry: Entry) {
    if (!this.canSend()) return
    if (entry.sending) { entry.sendAgain = true; return }
    const signal = this.network.signal
    entry.sending = this.sendPending(entry, signal).finally(() => {
      entry.sending = undefined
      if (!entry.sendAgain) return
      entry.sendAgain = false
      if (entry.document && (entry.document.queued !== null || entry.document.frozen)) this.send(entry)
    })
  }

  private async sendPending(entry: Entry, signal: AbortSignal) {
    while (this.canSend() && !signal.aborted) {
      let frozen: MemoDocument['frozen']
      try {
        const doc = await this.update(entry, current => {
          if (current.frozen || current.queued === null) return current
          const revision = (BigInt(current.revision) + 1n).toString()
          if (revision.length === 19 && revision > '9223372036854775807') throw new Error('Memo revision exhausted')
          return { ...current, revision, queued: null, frozen: {
            dataGeneration: this.scope.dataGeneration, writerId: current.writerId, writerRevision: revision,
            text: normalizeMemoText(current.queued),
          } }
        })
        frozen = doc?.frozen ?? null
      } catch { this.storageFailed(entry); return }
      if (!frozen || !this.canSend() || signal.aborted) return
      let result
      try {
        result = await this.api.saveCombinationMemo(this.scope, entry.combination, frozen, signal)
      } catch (error) {
        if (!signal.aborted && this.allowed()) {
          entry.writeFailed = true
          this.publish(entry)
          if (this.canSend()) this.invalid(error)
        }
        return
      }
      if (signal.aborted || !this.canSend()) return
      try {
        await this.update(entry, doc => {
          const confirmed = latest(doc.confirmed, result)
          return doc.frozen?.writerRevision === frozen.writerRevision
            ? { ...doc, confirmed, frozen: null }
            : confirmed === doc.confirmed ? doc : { ...doc, confirmed }
        })
        entry.writeFailed = false
        entry.readFailed = false
        this.publish(entry)
      } catch { this.storageFailed(entry); return }
    }
  }
}
