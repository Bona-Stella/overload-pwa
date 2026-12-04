import { newId } from '../../id.ts'
import type { ConfirmedMemo, MemoCombination, MemoEdit } from './combination-memo-contract.ts'
import { counter } from './validation.ts'
import { retiredWorkoutScope } from './workout-generation.ts'
import type { Scope } from './types.ts'

type Draft = { id: string; text: string }
export type MemoDocument = Scope & {
  combination: MemoCombination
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
  constructor(databaseName = 'overload.combination-memos.v1') { this.databaseName = databaseName }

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

  async discardEarlierGenerations(scope: Scope) {
    const db = await this.open()
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      const mark = ['workoutGeneration', scope.userId]
      const previous = store.get(mark)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      previous.onsuccess = () => {
        if (counter(previous.result) && BigInt(previous.result) > BigInt(scope.dataGeneration)) return
        store.put(scope.dataGeneration, mark)
        const keys = store.getAllKeys(IDBKeyRange.bound([scope.userId], [scope.userId, []]))
        keys.onsuccess = () => {
          for (const key of keys.result) {
            if (Array.isArray(key) && counter(key[1]) && BigInt(key[1]) < BigInt(scope.dataGeneration)) store.delete(key)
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
      tx.oncomplete = () => resolve(allowed() && !retiredWorkoutScope(scope) ? request.result : [])
      tx.onabort = () => reject(tx.error)
    })
  }

  async document(scope: Scope, combination: MemoCombination, allowed: () => boolean,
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
        if (!allowed() || retiredWorkoutScope(scope)
          || counter(generation.result) && BigInt(scope.dataGeneration) < BigInt(generation.result)) return
        try {
          const current: MemoDocument | undefined = request.result
          if (!change) { result = current ?? null; return }
          const base = current ?? { ...scope, combination, writerId: newId(), revision: '0',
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
