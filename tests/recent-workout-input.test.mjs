import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { chromeExecutable, headless } from './fixtures/chrome-executable.mjs'
import { closeChromium } from './fixtures/close-chromium.mjs'

test('recent workout input in isolated Chromium', t => runRecentWorkoutInput(t, false))
test('heart rate help stays hidden when average BPM is enabled', t => runRecentWorkoutInput(t, true))
test('heart rate help retains its inline position on desktop', t => runRecentWorkoutInput(t, false, true))

async function runRecentWorkoutInput(t, averageBpmEnabled, desktop = false) {
  const executable = chromeExecutable()
  const bundle = await build({ configFile: false, envDir: false, logLevel: 'error', build: {
    write: false, minify: false, lib: { entry: resolve('tests/fixtures/recent-workout-input.jsx'), formats: ['es'] },
  }, define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.VITE_CARDIO_AVERAGE_BPM_ENABLED': JSON.stringify(String(averageBpmEnabled)) }, esbuild: { jsx: 'automatic' } })
  const chunks = bundle[0].output.filter(file => file.type === 'chunk')
  const css = bundle[0].output.find(file => file.type === 'asset' && file.fileName.endsWith('.css'))
  const entry = chunks.find(file => file.isEntry)
  const result = Promise.withResolvers()
  const http = createServer(async (req, res) => {
    if (req.url === '/result' && req.method === 'POST') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      res.writeHead(204).end()
      result.resolve(JSON.parse(Buffer.concat(chunks).toString()))
    } else if (req.url === '/' || req.url === '/?goals-only=1') res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(
      `<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/${css.fileName}"><main id="root"></main><script type="module">import('./${entry.fileName}').catch(e =>
        fetch('/result', {method:'POST', body:JSON.stringify([{name:'fixture startup',error:e.stack}])}))</script>`)
    else {
      if (req.url === '/' + css.fileName) {
        res.writeHead(200, { 'Content-Type': 'text/css' }).end(css.source)
        return
      }
      const file = chunks.find(file => req.url === '/' + file.fileName)
      if (file) res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(file.code)
      else res.writeHead(404).end()
    }
  })
  const profile = await mkdtemp(join(tmpdir(), 'overload-input-'))
  await new Promise((done, fail) => http.once('error', fail).listen(0, '127.0.0.1', done))
  const browser = spawn(executable, [...headless, '--disable-gpu', '--disable-background-networking', desktop ? '--window-size=1280,852' : '--window-size=393,852',
    '--no-first-run', '--no-default-browser-check', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    'http://127.0.0.1:' + http.address().port + (desktop ? '/?goals-only=1' : '')],
  { windowsHide: true, stdio: 'ignore' })
  const closed = new Promise(done => browser.once('close', done))
  browser.once('error', result.reject)
  browser.once('exit', code => result.reject(Error('Chromium exited: ' + code)))
  const deadline = setTimeout(() => result.reject(Error('Chromium fixture timed out')), 45_000)
  try {
    for (const { name, actual, expected, error } of await result.promise) {
      await t.test(name, () => { assert.ifError(error); assert.deepEqual(actual, expected) })
    }
  } finally {
    clearTimeout(deadline)
    await closeChromium(browser, profile, closed)
    http.closeAllConnections()
    await new Promise(done => http.close(done))
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}
