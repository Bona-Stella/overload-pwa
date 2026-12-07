import { LocalWorkoutController } from '../workout-local/controller.ts'
import { acquireEditor } from '../workout-local/lock.ts'
import { matchesFinish } from '../workout-local/sync-state.ts'
import type { LocalWorkout } from '../workout-local/types.ts'
import type { WorkoutApi } from './api.ts'
import type { WorkoutStore } from './storage.ts'
import type { Scope, Session } from './types.ts'

export type LogoutMode = 'sync' | 'keep'

const sameWriter = (workout: LocalWorkout, server: Session) => workout.sessionId === server.id
  && workout.userId === server.userId && workout.dataGeneration === server.dataGeneration
  && workout.editorDeviceId === server.editorDeviceId && workout.writerEpoch === server.writerEpoch

export async function protectWorkoutLogout({ api, store, scope, mounted, mode, current, submit, publicDemoDeviceId }: {
  api: WorkoutApi; store: WorkoutStore; scope: Scope; mounted: LocalWorkoutController | null; mode: LogoutMode
  current: () => boolean; submit: () => Promise<boolean>; publicDemoDeviceId?: string
}) {
  const signal = AbortSignal.timeout(10_000)
  const [deviceId, pending, active, attempt] = await Promise.all([
    publicDemoDeviceId ?? store.deviceId(), store.pendingLocalWorkouts(scope), api.active(scope, signal), store.attempt(scope),
  ])
  if (!current()) return false
  const own = active.session?.editorDeviceId === deviceId ? active.session : null
  const candidates = pending.filter(workout => workout.editorDeviceId === deviceId)
  const confirm = () => current() ? submit() : Promise.resolve(false)
  if (mode === 'sync' && (attempt || candidates.length > 1 || !candidates.length && await store.hasPendingWorkoutWrites(scope))) return false
  const candidate = candidates[0]
  const target = candidate && (!own || mode === 'sync' && !sameWriter(candidate, own))
    ? await api.detail(scope, candidate.sessionId, signal)
    : own
  if (!current()) return false
  if (!target) return confirm()
  if (candidate && mode === 'sync' && !sameWriter(candidate, target)) return false

  const opened = mounted?.getSnapshot().workout
  if (mounted && opened && sameWriter(opened, target)) return mounted.holdForLogout(target, mode === 'sync', confirm)

  const key = { ...scope, sessionId: target.id, editorDeviceId: target.editorDeviceId, writerEpoch: target.writerEpoch }
  const lease = await acquireEditor(key)
  if (!lease) return false
  try {
    if (!current()) return false
    if (mode === 'keep') return await confirm()
    const latest = await store.readLocal(key)
    if (target.status === 'FINISHED') {
      const closed = await api.detail(scope, target.id, signal)
      return !!latest && latest.finish?.request?.localRevision === latest.localRevision
        && matchesFinish(latest, closed) && await confirm()
    }
    if (target.status !== 'ACTIVE' || target.deletedAt || target.editorDeviceId !== deviceId) return false
    if (!latest) return await confirm()
    const editor = new LocalWorkoutController(store, current, async () => ({ held: lease.held, release: () => {} }), { api, online: current })
    try {
      await editor.open(target, false)
      return await editor.holdForLogout(target, true, confirm)
    } finally { editor.stop() }
  } finally { await lease.release() }
}
