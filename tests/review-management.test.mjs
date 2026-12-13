import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPrivateManagementPath } from '../scripts/review/management.mjs'

test('public review proxy rejects management paths before SPA or API forwarding', () => {
  for (const path of [
    '/actuator', '/actuator/', '/actuator/health', '/ACTUATOR/metrics', '/_ops', '/_ops/metrics',
    '/%61ctuator/health', '/%2561ctuator/health', '/%2factuator/health', '//actuator/health',
    '/hello/../actuator/health', '/%2e/actuator/health', '/actuator;ignored/health',
    'http://127.0.0.1:4175/actuator/health?x=1',
  ]) assert.equal(isPrivateManagementPath(path), true, path)

  for (const path of ['/', '/routines', '/api/v1/health', '/api/v1/diagnostics/client',
    '/actuator-guide', '/_ops-example', '/api/v1/workouts?next=/actuator', '/invalid%']) {
    assert.equal(isPrivateManagementPath(path), false, path)
  }
})
