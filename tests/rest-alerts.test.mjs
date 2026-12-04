import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accountAlertPreferences, defaultRestAlerts, restAlertPreferences, restAlertVisual, REST_PREVIEW_SECONDS } from '../src/features/workout-flow/rest-alerts.ts'

test('OFF retains independent choices and test mode stays on the device', () => {
  const preferences = { visual: 'off', top: false, bottom: true, threshold: 3, sound: false, volume: 0, middle: true, middleAt: 20, testMode: true }
  const account = accountAlertPreferences(preferences)
  assert.equal(account.visual, 'OFF')
  assert.ok(!Object.hasOwn(account, 'testMode'))
  assert.deepEqual(restAlertPreferences(account, true), preferences)
  assert.deepEqual(restAlertPreferences(undefined, false), defaultRestAlerts)
})

test('rest alert visuals use the current time, do not overlap and exclude unselected areas', () => {
  for (const threshold of [3, 5, 10]) {
    for (const [top, bottom] of [[true, true], [true, false], [false, true], [false, false]]) {
      const alerts = { ...defaultRestAlerts, threshold, top, bottom }
      assert.deepEqual(restAlertVisual(alerts, threshold), { dim: false, top, bottom })
      for (const seconds of [threshold + 1, 0]) assert.deepEqual(restAlertVisual(alerts, seconds), { dim: false, top: false, bottom: false })
    }
  }
  const dim = { ...defaultRestAlerts, visual: 'dim' }
  assert.equal(REST_PREVIEW_SECONDS, 12)
  for (const seconds of [180, 38, 13, 12, 10, 1]) assert.deepEqual(restAlertVisual(dim, seconds), { dim: true, top: false, bottom: false })
  assert.deepEqual(restAlertVisual(dim, 0), { dim: false, top: false, bottom: false })
  assert.deepEqual(restAlertVisual({ ...dim, visual: 'off' }, 5), { dim: false, top: false, bottom: false })
})
