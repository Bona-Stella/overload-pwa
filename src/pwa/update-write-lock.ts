// The candidate Worker takes this lock exclusively through the activation request.
const updateWriteLock = 'overload.pwa.update-writes'
let prepared = false
let denied = 0

export function holdUpdateWrites(value: boolean) { prepared = value }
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
