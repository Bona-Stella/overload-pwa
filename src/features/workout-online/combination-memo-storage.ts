import { newId } from '../../id.ts'
import { withAppWrite } from '../../pwa/update-write-lock.ts'
import type { ConfirmedMemo, MemoCombination, MemoEdit } from './combination-memo-contract.ts'
import { counter } from './validation.ts'
import { retiredWorkoutScope } from './workout-generation.ts'
import type { Scope } from './types.ts'

type Draft = { id: string; text: string }
export type MemoDocument = Scope & {
  combination: MemoCombination
  demoDeviceId?: string
  writerId: string
  revision: string
  confirmed: ConfirmedMemo | null
  draft: Draft | null
  queued: string | null
  frozen: MemoEdit | null
}

const storeName = 'memos'
const scopeKey = (scope: Scope) => [scope.userId, scope.dataGeneration]
const combinationKey = (value: MemoCombination) => [value.exerciseId, value.manufacturerId ?? '', value.loadType ?? '']
export const memoKey = (combination: MemoCombination) => JSON.stringify(combinationKey(combination))

/** Each read-modify-write runs in one IndexedDB transaction, including revision allocation. */
export class CombinationMemoStore {
  private connection: Promise<IDBDatabase> | null = null
  private readonly databaseName: string
  private readonly demoDeviceId?: string
  constructor(databaseName = 'overload.combination-memos.v1', demoDeviceId?: string) { this.databaseName = databaseName; this.demoDeviceId = demoDeviceId }

  private open() {
    if (this.connection) return this.connection
    const connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.databaseName, 1)
      let blocked = false
      request.onupgradeneeded = () => {
        if (blocked) { request.transaction!.abort(); return }
        request.result.createObjectStore(storeName).createIndex('scope', ['userId', 'dataGeneration'])
      }
      request.onerror = () => reject(request.error)
      request.onblocked = () => { blocked = true; reject(new Error('IndexedDB blocked')) }
      request.onsuccess = () => {
        const db = request.result
        if (blocked) { db.close(); return }
        const forget = () => { if (this.connection === connection) this.connection = null }
        db.onclose = forget
        db.onversionchange = () => { db.close(); forget() }
        resolve(db)
      }
    })
    this.connection = connection
    void connection.catch(() => { if (this.connection === connection) this.connection = null })
    return connection
  }

  discardEarlierGenerations(scope: Scope) {
    return this.discardAccountGenerations(scope.userId, scope.dataGeneration, scope.resetGeneration)
  }

  discardWithdrawnAccount(userId: string) {
    return this.discardAccountGenerations(userId)
  }

  async resetReviewGeneration(scope: Scope, previous: string, allowed: () => boolean) {
    return withAppWrite(() => this.resetGeneration(scope, previous, allowed), () => new Error('Update in progress'))
  }

  private async resetGeneration(scope: Scope, previous: string, allowed: () => boolean) {
    const db = await this.open()
    return new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      const mark = ['workoutGeneration', scope.userId]
      const range = IDBKeyRange.bound([scope.userId], [scope.userId, []])
      const marker = store.get(mark)
      const docs = store.getAll(range)
      let reset = false
      tx.oncomplete = () => resolve(reset)
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      docs.onsuccess = () => {
        if (!allowed() || marker.result !== undefined && marker.result !== previous && marker.result !== scope.dataGeneration
          || docs.result.some(value => !value || value.userId !== scope.userId || !counter(value.dataGeneration)
            || value.draft !== null || value.queued !== null || value.frozen !== null)) return
        store.delete(range)
        store.put(scope.dataGeneration, mark)
        reset = true
      }
    })
  }

  private discardAccountGenerations(userId: string, generation?: string, resetGeneration = generation) {
    return withAppWrite(() => this.discardGenerations(userId, generation, resetGeneration), () => new Error('Update in progress'))
  }

  private async discardGenerations(userId: string, generation?: string, resetGeneration = generation) {
    const db = await this.open()
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      const mark = ['workoutGeneration', userId]
      const previous = store.get(mark)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      previous.onsuccess = () => {
        if (generation !== undefined && (previous.result === 'withdrawn' || retiredWorkoutScope({ userId, dataGeneration: generation })
          || counter(previous.result) && BigInt(previous.result) > BigInt(generation))) return
        store.put(generation ?? 'withdrawn', mark)
        const keys = store.getAllKeys(IDBKeyRange.bound([userId], [userId, []]))
        keys.onsuccess = () => {
          for (const key of keys.result) {
            if (Array.isArray(key) && (resetGeneration === undefined || counter(key[1]) && BigInt(key[1]) < BigInt(resetGeneration))) store.delete(key)
          }
        }
      }
    })
  }

  async list(scope: Scope, allowed: () => boolean): Promise<MemoDocument[]> {
    const db = await this.open()
    if (!allowed() || retiredWorkoutScope(scope)) return []
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly')
      const request = tx.objectStore(storeName).index('scope').getAll(scopeKey(scope))
      tx.oncomplete = () => resolve(allowed() && !retiredWorkoutScope(scope) ? request.result.filter((doc: MemoDocument) => doc.demoDeviceId === this.demoDeviceId) : [])
      tx.onabort = () => reject(tx.error)
    })
  }

  document(scope: Scope, combination: MemoCombination, allowed: () => boolean,
    change?: (current: MemoDocument) => MemoDocument): Promise<MemoDocument | null> {
    const transact = () => this.readOrWrite(scope, combination, allowed, change)
    return change ? withAppWrite(transact, () => new Error('Update in progress')) : transact()
  }

  private async readOrWrite(scope: Scope, combination: MemoCombination, allowed: () => boolean,
    change?: (current: MemoDocument) => MemoDocument): Promise<MemoDocument | null> {
    const db = await this.open()
    if (!allowed() || retiredWorkoutScope(scope)) return null
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, change ? 'readwrite' : 'readonly')
      const store = tx.objectStore(storeName)
      const key = [...scopeKey(scope), ...combinationKey(combination)]
      const generation = store.get(['workoutGeneration', scope.userId])
      const request = store.get(key)
      let result: MemoDocument | null = null
      tx.oncomplete = () => resolve(allowed() && !retiredWorkoutScope(scope) ? result : null)
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      request.onsuccess = () => {
        if (!allowed() || retiredWorkoutScope(scope) || generation.result === 'withdrawn'
          || counter(generation.result) && BigInt(scope.dataGeneration) < BigInt(generation.result)) return
        try {
          const stored: MemoDocument | undefined = request.result
          const current = stored?.demoDeviceId === this.demoDeviceId ? stored : undefined
          if (!change) { result = current ?? null; return }
          const base = current ?? { ...scope, combination, ...(this.demoDeviceId && { demoDeviceId: this.demoDeviceId }), writerId: newId(), revision: '0',
            confirmed: null, draft: null, queued: null, frozen: null }
          result = change(base)
          if (result !== base) store.put(result, key)
          else if (!current) result = null
        } catch (error) {
          tx.abort()
          reject(error)
        }
      }
    })
  }
}
