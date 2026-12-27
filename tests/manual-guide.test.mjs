import test from 'node:test'
import assert from 'node:assert/strict'
import { guideAccess, guideStateAfter } from '../src/features/guides/manual-guide.ts'

const account = { status: 'authenticated', userId: 'one', pending: null }
const scope = { userId: 'one', dataGeneration: '4' }
const ready = { status: 'ready', scope, block: null, localReady: true, busy: false, exitGuard: false, pendingWrite: false }

test('only verified non-demo sessions can open the manual menu, independent of tier and records', () => {
  for (const tier of ['FREE', 'PLUS', 'TEST']) {
    for (const history of [true, false]) {
      assert.equal(guideAccess({ ...account, tier }, { ...ready, history }).reason, null)
    }
  }
  for (const patch of [{ publicDemoDeviceId: 'demo', tier: 'TEST' }, { userId: null }, { status: 'anonymous' },
    { status: 'unavailable' }, { status: 'checking' }]) assert.equal(guideAccess({ ...account, ...patch }, ready), null)
})

test('unverified safety, active sessions, starts, writes, transfer and exit guards prevent execution', () => {
  for (const patch of [{ status: 'loading' }, { localReady: false }, { revalidatingScope: true }, { attempt: scope },
    { startUnconfirmed: true }, { active: { status: 'ACTIVE' } }, { detail: { status: 'ACTIVE' } },
    { scope: null }, { scope: { ...scope, userId: 'other' } }, { busy: true }, { exitGuard: true }, { pendingWrite: true },
    { block: 'unknown' }, { block: undefined }, { block: 'workout' }, { block: 'unsaved' }]) {
    assert.ok(guideAccess(account, { ...ready, ...patch }).reason, JSON.stringify(patch))
  }
  assert.ok(guideAccess({ ...account, pending: 'logout' }, ready).reason)
})

for (const [current, explicit] of [['UNSEEN', 'SKIPPED'], ['SKIPPED', 'SKIPPED'], ['COMPLETED', 'COMPLETED']]) {
  test('monotonic guide results from ' + current, () => {
    for (const source of ['AUTO', 'MANUAL']) for (const guide of ['home', 'routine', 'workout', 'records']) {
      for (const [reason, expected] of Object.entries({ complete: 'COMPLETED', skip: explicit, close: explicit, failure: current, cancel: current })) {
        const result = { guide, source, reason, shown: true }
        assert.equal(guideStateAfter(current, result), expected)
        assert.equal(guideStateAfter(current, { ...result, shown: false }), current)
      }
    }
  })
}
