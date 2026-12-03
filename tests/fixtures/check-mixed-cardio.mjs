import { WorkoutStore } from '../../src/features/workout-online/storage.ts'
import { addCardio, timerAction, completeCardio, applyLocalChange } from '../../src/features/workout-local/model.ts'
import { acceptSnapshot, sealSnapshot, intendFinish, sealFinish } from '../../src/features/workout-local/sync-state.ts'
import { session } from './workout-online-data.mjs'

export async function checkMixedCardio() {
  const database = 'overload.test.b02.' + crypto.randomUUID()
  const store = new WorkoutStore(indexedDB, crypto.randomUUID.bind(crypto), database)
  const reader = new WorkoutStore(indexedDB, crypto.randomUUID.bind(crypto), database)
  const s = session(), key = { ...s, sessionId: s.id }, allowed = () => true
  const plan = { kind: 'OTHER', name: '시간 측정', targetSeconds: 60, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null }
  const at = Date.parse(s.startedAt)
  try {
    await store.saveSession(s, s)
    let local = await store.openLocal(s, allowed)
    async function save(transform, sync = false) {
      const next = applyLocalChange(local, transform)
      if (sync) await store.saveSyncLocal(next, local.editVersion, allowed)
      else await store.saveLocal(next, local.editVersion, allowed)
      local = next
    }
    await save(w => {
      addCardio(w, plan)
      const id = w.currentExerciseId
      timerAction(w, id, 'start', at)
      completeCardio(w, id, at + 1124)
      // Seed the representation written by the pre-B-02 app before its first seal.
      w.snapshot.cardioResults[0].result.activeMs = 1124
    })
    await save(sealSnapshot, true)
    const frozen = local.pendingSnapshot.requestJson
    local = await reader.openLocal(s, allowed)
    await save(w => {
      addCardio(w, plan)
      const id = w.currentExerciseId
      timerAction(w, id, 'start', at + 2000)
      completeCardio(w, id, at + 3500)
    })
    const mixed = await reader.readLocal(key)
    if (mixed.pendingSnapshot.requestJson !== frozen) throw Error('Old pending snapshot changed')
    await save(w => acceptSnapshot(w, { userId: s.userId, dataGeneration: s.dataGeneration, sessionId: s.id,
      writerEpoch: s.writerEpoch, acceptedLocalRevision: w.pendingSnapshot.request.localRevision, version: '1',
      snapshotSavedAt: s.startedAt, lastWorkoutSyncedAt: s.startedAt, duplicate: true, approvalResults: [] }), true)
    await save(w => intendFinish(w, at + 4000))
    await save(sealFinish, true)
    const closing = await reader.openLocal(s, allowed)
    const times = JSON.parse(closing.finish.requestJson).snapshot.cardioResults.map(r => [r.result.timerMs, r.result.activeMs, r.result.corrected])
    return { times, legacy: JSON.parse(frozen).snapshot.cardioResults[0].result.activeMs,
      exactFinish: closing.finish.requestJson === local.finish.requestJson,
      otherEpoch: await reader.readLocal({ ...key, writerEpoch: '1' }),
      otherGeneration: await reader.readLocal({ ...key, dataGeneration: '0' }) }
  } finally {
    await Promise.all([store.close(), reader.close()])
  }
}
