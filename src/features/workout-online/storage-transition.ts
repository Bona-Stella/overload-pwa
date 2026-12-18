import { confirmedWorkoutForUpdate } from '../workout-local/validation.ts'
import { counter, instant, object, uuid } from './validation.ts'
import type { Scope } from './types.ts'
import type { SessionCopyReference } from './storage.ts'
export { appRecoveryPath, isAppVersion, readVersionPolicy, updateKind } from '../../pwa/version-policy.ts'

// These earlier schemas have the same stores and can keep every row during a version change.
export function isEarlierWorkoutStorage(version: number) { return version >= 2 && version <= 4 }
export const workoutDatabaseName = 'overload.workout.v1'
export const workoutStores = ['meta', 'startAttempts', 'sessionCopies', 'localWorkouts']
const scopePath = ['userId', 'dataGeneration']
const workoutPath = [...scopePath, 'sessionId', 'editorDeviceId', 'writerEpoch']

export function copyReference(value: unknown, scope: Scope): value is SessionCopyReference {
  if (!object(value) || value.userId !== scope.userId || value.dataGeneration !== scope.dataGeneration || !object(value.server)) return false
  const { server } = value
  return server.userId === scope.userId && server.dataGeneration === scope.dataGeneration
    && uuid(server.id) && value.sessionId === server.id && uuid(server.editorDeviceId) && value.editorDeviceId === server.editorDeviceId
    && counter(server.writerEpoch) && value.writerEpoch === server.writerEpoch && counter(server.version)
    && (server.status === 'ACTIVE' || server.status === 'FINISHED' || server.status === 'AUTO_CLOSED')
    && (server.deletedAt === null || instant(server.deletedAt))
    && (value.discardedEdit === undefined || counter(value.discardedEdit))
}

export function closedWriteForUpdate(value: unknown, key: IDBValidKey) {
  return object(value) && uuid(value.userId) && counter(value.dataGeneration) && uuid(value.sessionId)
    && JSON.stringify(key) === JSON.stringify(['closedWrite', value.userId, value.dataGeneration, value.sessionId])
    && (value.kind === 'records' || value.kind === 'delete' || value.kind === 'approval')
    && object(value.body) && value.body.dataGeneration === value.dataGeneration && counter(value.body.expectedVersion)
    && value.requestJson === JSON.stringify(value.body) && (value.status === 'CONFIRMED' || value.status === 'REVIEWED')
}

const read = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

export function hasWorkoutStorageLayout(tx: IDBTransaction) {
  if (tx.db.objectStoreNames.length !== workoutStores.length || !workoutStores.every(name => tx.db.objectStoreNames.contains(name))) return false
  const meta = tx.objectStore('meta'), starts = tx.objectStore('startAttempts')
  const copies = tx.objectStore('sessionCopies'), local = tx.objectStore('localWorkouts')
  const samePath = (actual: string | string[] | null, expected: string[] | null) => JSON.stringify(actual) === JSON.stringify(expected)
  return samePath(meta.keyPath, null) && samePath(starts.keyPath, scopePath) && samePath(copies.keyPath, workoutPath)
    && samePath(local.keyPath, workoutPath) && copies.indexNames.contains('scope') && samePath(copies.index('scope').keyPath, scopePath)
}

export async function canUpgradeWorkoutStorage(tx: IDBTransaction) {
  if (!hasWorkoutStorageLayout(tx)) return false
  const meta = tx.objectStore('meta'), starts = tx.objectStore('startAttempts')
  const copies = tx.objectStore('sessionCopies'), local = tx.objectStore('localWorkouts')
  const [attempts, workouts, cached, keys, values]: [number, unknown[], unknown[], IDBValidKey[], unknown[]] = await Promise.all([
    read(starts.count()), read(local.getAll()), read(copies.getAll()), read(meta.getAllKeys()), read(meta.getAll()),
  ])
  if (attempts || !workouts.every(confirmedWorkoutForUpdate) || !cached.every(value => object(value)
    && uuid(value.userId) && counter(value.dataGeneration) && copyReference(value, { userId: value.userId, dataGeneration: value.dataGeneration })
    && (value.server.status !== 'ACTIVE' || !!value.server.deletedAt || value.writerInvalidated === true))) return false
  return keys.every((key, index) => {
    const value = values[index]
    if (key === 'editorDeviceId') return uuid(value)
    if (Array.isArray(key) && key[0] === 'workoutGeneration') return key.length === 2 && uuid(key[1]) && (counter(value) || value === 'withdrawn')
    return Array.isArray(key) && key[0] === 'closedWrite' && closedWriteForUpdate(value, key)
  })
}

/** Called from the verified recovery document after the Worker checks for other windows. */
export function openLegacyWorkoutStorage(targetVersion: number) {
  return new Promise<boolean>(resolve => {
    const opening = indexedDB.open(workoutDatabaseName, targetVersion)
    let blocked = false
    opening.onupgradeneeded = event => {
      const tx = opening.transaction!
      try {
        if (!blocked && isEarlierWorkoutStorage(event.oldVersion) && hasWorkoutStorageLayout(tx)) return
      } catch { /* A database with different stores cannot be recovered here. */ }
      tx.abort()
    }
    opening.onblocked = () => { blocked = true; resolve(false) }
    opening.onerror = () => resolve(false)
    opening.onsuccess = () => { opening.result.close(); resolve(!blocked) }
  })
}
