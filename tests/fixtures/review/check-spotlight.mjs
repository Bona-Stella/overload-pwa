import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromeExecutable, headless } from '../chrome-executable.mjs'
import { closeChromium } from '../close-chromium.mjs'
import { createReviewFixtureServer } from '../review-server.mjs'

// No app shell, review controls, credentials or real API. A short viewport exercises both scroll areas.
const chrome = chromeExecutable()
const server = await createReviewFixtureServer('/tests/fixtures/review/SpotlightLifecycle.tsx')
const profile = await mkdtemp(join(tmpdir(), 'spotlight-'))
await server.listen()
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
const browser = spawn(chrome, [...headless, '--window-size=568,320', '--no-first-run',
  '--no-default-browser-check', '--disable-background-networking', '--remote-debugging-port=0',
  '--user-data-dir=' + profile, url], { windowsHide: true, stdio: 'ignore' })
const closed = once(browser, 'exit')
try {
  const deadline = Date.now() + 20000
  let result = ''
  while (Date.now() < deadline && browser.exitCode === null) {
    await delay(100)
    const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0]
    if (!port) continue
    const tabs = await fetch('http://127.0.0.1:' + port + '/json/list').then(response => response.json())
    result = tabs.find(tab => tab.url === url)?.title ?? ''
    if (/^(PASS|FAIL) /.test(result)) break
  }
  assert.equal(result, 'PASS spotlight lifecycle')
  console.log(result)
} finally {
  await closeChromium(browser, profile, closed)
  await server.close()
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 })
}
