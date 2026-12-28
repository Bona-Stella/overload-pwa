import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'

const browser = new Set([
  'common-ui-preview.test.mjs',
  'exercise-detail-navigation.test.mjs',
  'preset-review.test.mjs',
  'recent-workout-input.test.mjs',
  'record-detail-cache.test.mjs',
  'record-quality.test.mjs',
  'routine-ui.test.mjs',
  'workout-feedback-ui.test.mjs',
  'workout-tab-refresh.test.mjs',
  'workspace-boundary.test.mjs',
  'settings-reload.test.mjs', // Also covers RELEASE using real Service Workers.
  'work11-browser.test.mjs',
])
const timing = new Set(['rest-audio.test.mjs'])
const [scope, ...options] = process.argv.slice(2)
assert.ok(['fast', 'heavy', 'browser'].includes(scope), 'Expected fast, heavy or browser')
const files = readdirSync('tests').filter(name => name.endsWith('.test.mjs')).sort()
for (const name of [...browser, ...timing]) assert.ok(files.includes(name), 'Unknown test file: ' + name)
const selected = files.filter(name => {
  if (scope === 'browser') return browser.has(name)
  const heavy = browser.has(name) || timing.has(name)
  return scope === 'heavy' ? heavy : !heavy
})
if (options.length === 1 && options[0] === '--list') {
  process.stdout.write(selected.map(name => 'tests/' + name).join('\n') + '\n')
} else {
  const result = spawnSync(process.execPath, [
    '--test', '--test-concurrency=2', ...options, ...selected.map(name => 'tests/' + name),
  ], { stdio: 'inherit' })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
