import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { build } from 'vite'
import { chromeExecutable, headless } from './fixtures/chrome-executable.mjs'
import { closeChromium } from './fixtures/close-chromium.mjs'

async function runFixture(t, mobilePath = '', desktop = false, width = 393, reducedMotion = false) {
  const executable = chromeExecutable()
  // The same delayed-read fixture can reproduce the regression using the original Git source.
  const baseline = process.env.OVERLOAD_MOTION_BASELINE === '1'
  const originalSources = baseline ? new Set(execFileSync('git', ['diff', '--name-only', 'HEAD', '--', 'src'], { encoding: 'utf8' }).trim().split(/\r?\n/)) : new Set()
  const bundle = await build({ configFile: false, envDir: false, logLevel: 'error', plugins: baseline ? [{
    name: 'motion-baseline', enforce: 'pre', load(id) {
      const file = relative(process.cwd(), id).replaceAll('\\', '/')
      if (originalSources.has(file)) return execFileSync('git', ['show', 'HEAD:' + file], { encoding: 'utf8' })
    },
  }] : [], build: {
    write: false, minify: false, lib: { entry: resolve('tests/fixtures/workout-tab-refresh.jsx'), formats: ['es'] },
  }, define: { 'process.env.NODE_ENV': '"production"' }, esbuild: { jsx: 'automatic' } })
  const files = bundle[0].output
  const entry = files.find(file => file.isEntry)
  const stylesheet = files.find(file => file.fileName.endsWith('.css'))
  const result = Promise.withResolvers()
  const server = createServer(async (req, res) => {
    if (req.url === '/result' && req.method === 'POST') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      result.resolve(JSON.parse(Buffer.concat(chunks).toString()))
      return res.writeHead(204).end()
    }
    if (req.url === '/' && mobilePath && !desktop) return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(
      `<!doctype html><iframe title="Overload ${width}px" src="${mobilePath}" width="${width}" height="852" style="border:0"></iframe>`)
    if (req.url === '/' || req.url === mobilePath) return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(
      `<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="/${stylesheet.fileName}"><div id="root"></div>
      <script type="module">import('/${entry.fileName}').catch(error => fetch('/result', {
        method:'POST', body:JSON.stringify({checks:[{name:'fixture startup',error:error.stack}]})}))</script></html>`)
    const file = files.find(file => req.url === '/' + file.fileName)
    if (!file) return res.writeHead(404).end()
    return res.writeHead(200, { 'Content-Type': file === stylesheet ? 'text/css' : 'text/javascript' }).end(file.source ?? file.code)
  })
  const profile = await mkdtemp(join(tmpdir(), 'overload-tab-refresh-'))
  try {
    await new Promise((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done))
    const browser = spawn(executable, [...(reducedMotion ? ['--headless', '--force-prefers-reduced-motion'] : headless), '--disable-gpu', '--disable-background-networking',
      '--no-first-run', '--no-default-browser-check', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', desktop ? '--window-size=1280,900' : '--window-size=660,640',
            '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + (desktop ? mobilePath : '')], { windowsHide: true, stdio: 'ignore' })
    const closed = new Promise(done => browser.once('close', done))
    browser.once('error', result.reject)
    browser.once('exit', code => result.reject(Error('Chromium exited: ' + code)))
    const deadline = setTimeout(() => result.reject(Error('Chromium fixture timed out')), 50_000)
    try {
      const { checks, measurements } = await result.promise
      t.diagnostic(JSON.stringify(measurements))
      assert.ok(checks.length)
      for (const { name, actual, expected, error } of checks) {
        await t.test(name, () => { assert.ifError(error); assert.deepEqual(actual, expected) })
      }
    } finally {
      clearTimeout(deadline)
      await closeChromium(browser, profile, closed)
    }
  } finally {
    server.closeAllConnections()
    await new Promise(done => server.close(done))
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

test('active tab refresh in isolated Chromium', { timeout: 60_000 }, t => runFixture(t))
for (const width of [320, 393, 1280]) {
  test(`WORK D-01 Home schedule and routine details at ${width}px`, { timeout: 60_000 },
    t => runFixture(t, '/home-week', width === 1280, width))
}
test('G-01 screen stability in 393px Chromium', { timeout: 60_000 }, t => runFixture(t, '/g01'))
test('F-59 tab publication in 393px Chromium', { timeout: 60_000 }, t => runFixture(t, '/f59'))
test('Phase D page fades on the desktop shell', { timeout: 60_000 }, t => runFixture(t, '/phase-d', true))
test('Phase D page fades on the 393px shell', { timeout: 60_000 }, t => runFixture(t, '/phase-d'))
test('Phase D page fades in a simulated standalone shell', { timeout: 60_000 }, t => runFixture(t, '/phase-d-standalone'))
test('routine creation motion waits for schedule protection and enters assignment atomically', { timeout: 60_000 }, t => runFixture(t, '/routine-motion'))
test('deload routine creation shares the Phase D page fade', { timeout: 60_000 }, t => runFixture(t, '/deload-motion'))
test('Phase D skips page fades with reduced motion', { timeout: 60_000 }, t => runFixture(t, '/phase-d', false, 393, true))
test('F-60 and F-61 candidate publication in 393px Chromium', { timeout: 60_000 }, t => runFixture(t, '/r02'))
test('PHASE 2-04-B deload screens in desktop Chromium', { timeout: 60_000 }, t => runFixture(t, '/deload-desktop', true))
test('PHASE 2-04-B deload screens in 393px Chromium with public login', { timeout: 60_000 }, t => runFixture(t, '/deload-mobile'))
test('PHASE 2-04-C workout, period completion and records in desktop Chromium', { timeout: 60_000 }, t => runFixture(t, '/deload-perform-desktop', true))
test('PHASE 2-04-C public editor and empty cancellation in 393px Chromium', { timeout: 60_000 }, t => runFixture(t, '/deload-perform-mobile'))
test('WORK H home START slide in desktop Chromium', { timeout: 60_000 }, t => runFixture(t, '/deload-perform-arrival', true))
test('WORK H home START slide in 393px Chromium', { timeout: 60_000 }, t => runFixture(t, '/deload-perform-arrival'))
test('WORK H home START skips the slide with reduced motion', { timeout: 60_000 }, t => runFixture(t, '/deload-perform-arrival', false, 393, true))
test('WORK H general home START slide in Chromium', { timeout: 60_000 }, t => runFixture(t, '/workout-arrival'))
test('WORK H workout FINISH slide in desktop Chromium', { timeout: 60_000 }, t => runFixture(t, '/deload-perform-summary', true))
test('WORK H workout FINISH slide in 393px Chromium', { timeout: 60_000 }, t => runFixture(t, '/deload-perform-summary'))
test('WORK H workout FINISH respects reduced motion', { timeout: 60_000 }, t => runFixture(t, '/deload-perform-summary', false, 393, true))
for (const width of [320, 393, 1280]) {
  test(`WORK 05 deload transition publication at ${width}px`, { timeout: 60_000 },
    t => runFixture(t, '/deload-transitions', width === 1280, width))
}
