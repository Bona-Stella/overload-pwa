// The candidate Worker takes this lock exclusively through the activation request.
const updateWriteLock = 'overload.pwa.update-writes'
// Both releases must understand the current IndexedDB documents and sealed workout requests.
export const workoutDatabaseName = 'overload.workout.v1'
export const workoutDatabaseVersion = 5
export const workoutResumeFormat = `workout-idb${workoutDatabaseVersion}-document2-sealed1`
let prepared = false
let denied = 0

export function holdUpdateWrites(value: boolean) { prepared = value }
export const updateWritesHeld = () => prepared
export const updateWriteRevision = () => denied

export async function withAppWrite<T>(write: () => Promise<T>, blocked: () => Error): Promise<T> {
  const run = (available: boolean) => {
    if (available && !prepared) return write()
    denied++
    throw blocked()
  }
  const locks = globalThis.navigator?.locks
  if (!locks) return run(true)
  return locks.request(updateWriteLock, { mode: 'shared', ifAvailable: true }, lock => run(!!lock))
}
