import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { chromeExecutable, headless } from './fixtures/chrome-executable.mjs'

test('record detail cache in isolated Chromium', async t => {
  const executable = chromeExecutable()
  const bundle = await build({ configFile: false, envDir: false, logLevel: 'error', build: {
    write: false, minify: false, lib: { entry: resolve('tests/fixtures/record-detail-cache.jsx'), formats: ['es'] },
  }, define: { 'process.env.NODE_ENV': '"production"' }, esbuild: { jsx: 'automatic' } })
  const files = bundle[0].output
  const entry = files.find(file => file.isEntry)
  const result = Promise.withResolvers()
  const http = createServer(async (req, res) => {
    if (req.url === '/result' && req.method === 'POST') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      res.writeHead(204).end()
      result.resolve(JSON.parse(Buffer.concat(chunks).toString()))
    } else if (req.url === '/') res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(
      `<!doctype html><link rel="stylesheet" href="/fixture.css"><main id="root"></main><script type="module">import('./${entry.fileName}').catch(e =>
        fetch('/result', {method:'POST', body:JSON.stringify({checks:[{name:'fixture startup',error:e.stack}]})}))</script>`)
    else if (req.url === '/fixture.css') {
      res.writeHead(200, { 'Content-Type': 'text/css' }).end(files.find(file => file.fileName.endsWith('.css')).source)
    } else {
      const file = files.find(file => req.url === '/' + file.fileName)
      if (file) res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(file.code)
      else res.writeHead(404).end()
    }
  })
  const profile = await mkdtemp(join(tmpdir(), 'overload-record-cache-'))
  await new Promise((done, fail) => http.once('error', fail).listen(0, '127.0.0.1', done))
  const browser = spawn(executable, [...headless, '--disable-gpu', '--disable-background-networking',
    '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile, 'http://127.0.0.1:' + http.address().port],
  { windowsHide: true, stdio: 'ignore' })
  const closed = new Promise(done => browser.once('close', done))
  browser.once('error', result.reject)
  browser.once('exit', code => result.reject(Error('Chromium exited: ' + code)))
  const deadline = setTimeout(() => result.reject(Error('Chromium fixture timed out')), 45_000)
  try {
    const { checks, measurements } = await result.promise
    t.diagnostic(JSON.stringify(measurements))
    assert.ok(checks.length)
    for (const { name, actual, expected, error } of checks) {
      await t.test(name, () => { assert.ifError(error); assert.deepEqual(actual, expected) })
    }
  } finally {
    clearTimeout(deadline)
    browser.kill()
    await closed
    http.closeAllConnections()
    await new Promise(done => http.close(done))
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
})
