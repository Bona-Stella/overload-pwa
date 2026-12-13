import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import react from '@vitejs/plugin-react'
import { build } from 'vite'
import { appShell } from '../scripts/pwa-build.ts'
import { chromeExecutable } from './fixtures/chrome-executable.mjs'
import { closeChromium } from './fixtures/close-chromium.mjs'

const currentVersion = '0.9.2'
const candidateVersion = '0.9.3'
const secret = 'SYNTHETIC_RENDER_SECRET /local/fixture/StackTrace'
const intake = '/api/v1/diagnostics/client'
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

async function waitFor(check, label, ms = 15000) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const result = await check()
    if (result) return result
    await delay(50)
  }
  assert.fail('Timed out: ' + label)
}

async function release(directory, version, common = false) {
  const entry = common ? '/scripts/review/account-entry.tsx' : '/src/main.tsx'
  const entryFixture = {
    name: 'work11-test-render-probe', enforce: 'pre',
    transformIndexHtml: { order: 'pre', handler: html => html.replace('/src/main.tsx', entry) },
    transform(source, id) {
      if (!id.replaceAll('\\', '/').endsWith(entry)) return
      assert.ok(source.includes('<RenderBoundary>') && source.includes('</RenderBoundary>'))
      return `import { useState } from 'react';
        import { applyUpdate, checkUpdate, pwaSnapshot } from '${common ? '../../src' : '.'}/pwa/registration.ts';
        globalThis.work11 = { checkUpdate, pwaSnapshot, apply: () => applyUpdate(async () => globalThis.work11Block) };
        function Probe({ children }) {
          const [fails, setFails] = useState(false);
          if (fails) throw new TypeError(${JSON.stringify(secret)});
          return <><button id="render-probe" onClick={() => setFails(true)}>Render probe</button>{children}</>;
        }
        ${source.replace('<RenderBoundary>', '<RenderBoundary><Probe>').replace('</RenderBoundary>', '</Probe></RenderBoundary>')}`
    },
  }
  await build({ configFile: false, envDir: false, logLevel: 'error', plugins: [entryFixture, react(), appShell(version, true)],
    build: { outDir: directory, emptyOutDir: true } })
  const metadata = JSON.parse(await readFile(join(directory, 'release.json'), 'utf8'))
  return { directory, metadata }
}

async function browserFixture(t) {
  const parent = resolve('logs/pwa-profiles')
  await mkdir(parent, { recursive: true })
  const profile = await mkdtemp(join(parent, 'work11-'))
  const browser = spawn(chromeExecutable(), ['--headless', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    '--no-first-run', '--disable-background-networking', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  const closed = once(browser, 'exit')
  let ws
  t.after(async () => {
    ws?.close()
    await closeChromium(browser, profile, closed)
    assert.ok(browser.exitCode !== null || browser.signalCode !== null)
    assert.equal(resolve(profile, '..'), parent)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
  const port = await waitFor(async () => {
    try { return Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]) } catch { return false }
  }, 'Chromium DevTools')
  const [target] = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter(item => item.type === 'page')
  ws = new WebSocket(target.webSocketDebuggerUrl)
  await Promise.race([once(ws, 'open'), once(ws, 'error').then(() => { throw Error('DevTools socket error') })])
  let next = 0
  const pending = new Map(), workerErrors = []
  ws.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data), row = pending.get(message.id)
    if (row) {
      pending.delete(message.id)
      clearTimeout(row.timer)
      if (message.error) row.reject(Error(message.error.message))
      else row.resolve(message.result)
    }
    if (message.method === 'ServiceWorker.workerErrorReported') workerErrors.push(message.params.errorMessage.errorMessage)
  })
  ws.addEventListener('close', () => {
    for (const row of pending.values()) { clearTimeout(row.timer); row.reject(Error('DevTools socket closed')) }
    pending.clear()
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next
    const timer = setTimeout(() => { pending.delete(id); reject(Error('DevTools timeout: ' + method)) }, 45000)
    pending.set(id, { resolve, reject, timer })
    ws.send(JSON.stringify({ id, method, params }))
  })
  await send('Page.enable')
  await send('ServiceWorker.enable')
  return { workerErrors, send, async evaluate(expression) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    assert.ok(!exceptionDetails, exceptionDetails?.exception?.description)
    return result.value
  } }
}

const workerFaults = {
  open: `const originalOpen = CacheStorage.prototype.open;
    CacheStorage.prototype.open = function(name) { return name.endsWith(shell.id) ? Promise.reject(new Error('fixture cache open')) : originalOpen.call(this, name) };`,
  put: `Cache.prototype.put = () => Promise.reject(new Error('fixture cache put'));`,
  activate: `CacheStorage.prototype.keys = () => Promise.reject(new Error('fixture activate cleanup'));`,
  'drop-release': `self.addEventListener('message', event => { if (event.data?.type === 'GET_RELEASE') event.stopImmediatePropagation() });`,
  'drop-apply-reply': `const post = MessagePort.prototype.postMessage;
    self.addEventListener('message', event => {
      if (event.data?.type === 'APPLY_RELEASE' && event.ports[0]) event.ports[0].postMessage = () => {};
      else if (event.ports[0]) event.ports[0].postMessage = post.bind(event.ports[0]);
    });`,
}

async function originFixture(t, old, next = old) {
  let published = old, fault, mixed = false
  const diagnostics = []
  const oldEntry = old.metadata.appFiles.find(p => p.endsWith('.js'))
  const nextEntry = next.metadata.appFiles.find(p => p.endsWith('.js'))
  const releases = new Map([old, next].map(item => [item.metadata.id, item]))
  const http = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1'), path = url.pathname
    const method = request.method
    function send(status, body, type = 'application/json') {
      response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body)
    }
    if (method === 'POST' && path === intake) {
      const data = Buffer.concat(await Array.fromAsync(request))
      const value = JSON.parse(data)
      assert.equal(request.headers.origin, `http://127.0.0.1:${http.address().port}`)
      assert.equal(request.headers.cookie, undefined)
      assert.equal(request.headers.authorization, undefined)
      assert.ok(data.length <= 8192 && value.events.length <= 8)
      diagnostics.push(...value.events)
      return send(204)
    }
    if (method !== 'GET') return send(405)
    if (path === '/api/v1/app-version') return send(200, JSON.stringify({ latestVersion: published.metadata.version,
      minimumSupportedVersion: '0.4.1', updateRequired: false }))
    if (path === '/api/v1/auth/session') return send(401, '{"code":"AUTHENTICATION_REQUIRED"}')
    if (path === '/api/v1/auth/csrf') return send(200, '{"headerName":"X-CSRF-TOKEN","token":"isolated-fixture"}')
    if (path === '/release.json') return send(200, JSON.stringify(published.metadata))
    if (path === '/marker') return send(200, '<p>Isolated page outside the app shell asset list</p>', 'text/html')
    const id = url.searchParams.get('overload-release')
    if (id && !releases.has(id)) return send(404)
    const files = id ? [releases.get(id)] : [...new Set([published, old, next])]
    const document = path === '/' || path === '/account', filename = document ? 'index.html' : path.slice(1)
    if (!/^[\w./-]+$/.test(filename) || filename.includes('..')) return send(404)
    for (const file of files) {
      let bytes = await readFile(join(file.directory, filename)).catch(error => { if (error.code !== 'ENOENT') throw error })
      if (!bytes) continue
      if (filename === 'sw.js' && workerFaults[fault]) bytes = Buffer.from(bytes.toString().replace('let requestedActivation = false',
        workerFaults[fault] + '\nlet requestedActivation = false'))
      if (document && mixed) bytes = Buffer.from(bytes.toString().replace(oldEntry, nextEntry))
      if (fault === 'hash' && id === next.metadata.id && filename.endsWith('.css')) bytes = Buffer.concat([bytes, Buffer.from('\n/* isolated hash mismatch */')])
      const type = filename.split('.').at(-1)
      return send(200, bytes, ({ html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json',
        png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' })[type] ?? 'application/octet-stream')
    }
    return send(404)
  })
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve, reject) => {
    http.close(error => error ? reject(error) : resolve())
    http.closeAllConnections()
  }))
  return { url: 'http://127.0.0.1:' + http.address().port, diagnostics,
    publish: (version, mode) => { published = version; fault = mode }, mix: value => { mixed = value } }
}

const workerRelease = `worker => !worker ? null : new Promise(resolve => {
  const channel = new MessageChannel(); const timeout = setTimeout(() => { channel.port1.close(); resolve(null) }, 250);
  channel.port1.onmessage = event => { clearTimeout(timeout); channel.port1.close(); resolve(event.data) };
  worker.postMessage({ type: 'GET_RELEASE' }, [channel.port2]);
})`
const controller = `(${workerRelease})(navigator.serviceWorker.controller)`
const registration = `(async () => { const reg = await navigator.serviceWorker.getRegistration();
  return { active: reg?.active?.state, waiting: reg?.waiting?.state, installing: reg?.installing?.state };
})()`

test('WORK 11 Chromium render and Worker technical follow-up', { timeout: 210000 }, async t => {
  const directory = await mkdtemp(resolve('logs', 'work11-release-'))
  t.after(async () => {
    assert.equal(resolve(directory, '..'), resolve('logs'))
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
  const old = await release(join(directory, 'current'), currentVersion)
  const next = await release(join(directory, 'candidate'), candidateVersion)
  const common = await release(join(directory, 'common'), currentVersion, true)
  const { evaluate, send, workerErrors } = await browserFixture(t)
  const snapshot = () => evaluate('globalThis.work11?.pwaSnapshot()')
  const controlling = () => evaluate(controller)
  const open = async (origin, path = '/') => {
    await send('Page.navigate', { url: origin.url + path })
    await waitFor(() => evaluate(`location.href === ${JSON.stringify(origin.url + path)} && !!globalThis.work11`), 'app entry')
  }
  async function controlOld(origin) {
    await open(origin)
    await waitFor(() => evaluate('navigator.serviceWorker.getRegistration().then(reg => reg?.active?.state === "activated")'), 'initial worker active')
    const initial = await evaluate('performance.timeOrigin')
    await send('Page.reload')
    await waitFor(() => evaluate(`performance.timeOrigin !== ${initial} && !!globalThis.work11`), 'controlled app entry')
    await waitFor(async () => (await controlling())?.id === old.metadata.id, 'initial worker controller')
    await evaluate('work11.checkUpdate()')
  }
  function received(origin, code) {
    return waitFor(() => origin.diagnostics.find(event => event.errorCode === code), 'diagnostic ' + code)
  }
  async function originalShell(origin) {
    const name = 'overload-static-shell-v1-' + old.metadata.id
    const html = await evaluate(`caches.match('/index.html', { cacheName: ${JSON.stringify(name)} }).then(response => response?.text())`)
    assert.ok(html?.includes('content="v' + currentVersion + '"'), 'original verified HTML remains cached at ' + origin.url)
  }
  async function startCandidate(origin, fault) {
    origin.publish(next, fault)
    await evaluate('work11.checkUpdate(true)')
  }
  async function success(origin) {
    const before = await evaluate('performance.timeOrigin')
    await evaluate('work11.apply()').catch(error => {
      if (!String(error).includes('context') && !String(error).includes('navigat')) throw error
    })
    await waitFor(() => evaluate(`performance.timeOrigin !== ${before} && globalThis.work11?.pwaSnapshot().latest`), 'candidate reload verifies it').catch(async error => {
      throw new Error(`Update did not settle: ${JSON.stringify({ state: await snapshot(), controller: await controlling() })}`, { cause: error })
    })
    assert.deepEqual(await controlling(), { id: next.metadata.id, version: candidateVersion, activated: true })
    assert.equal(await evaluate('document.querySelector("meta[name=overload-release]").content'), 'v' + candidateVersion)
    await waitFor(() => origin.diagnostics.some(e => e.event === 'pwa.update.recovered' && e.errorCode === 'VERIFICATION'
      && e.buildVersion === candidateVersion && e.releaseId === next.metadata.id), 'candidate verification diagnostic')
  }

  for (const [label, asset] of [['application entry', old], ['common review entry', common]]) {
    await t.test('C05-02 actual React render throw through ' + label, async sub => {
      const origin = await originFixture(sub, asset)
      await open(origin)
      await evaluate('work11.checkUpdate()')
      await evaluate(`document.body.insertAdjacentHTML('afterbegin', '<aside id="outside-root">Outside React root</aside>')`)
      const load = await evaluate('performance.timeOrigin')
      await evaluate('document.querySelector("#render-probe").click()')
      await waitFor(async () => (await evaluate('document.body.innerText')).includes('앱 화면을 열지 못했어요'), 'render fallback')
      const event = await received(origin, 'RENDER')
      assert.equal(event.event, 'client.render.failed')
      assert.equal(event.buildVersion, currentVersion)
      assert.equal(event.releaseId, asset.metadata.id)
      assert.equal(event.exceptionType, 'TypeError')
      assert.match(event.diagnosticId, uuid)
      assert.doesNotMatch(JSON.stringify(origin.diagnostics), /SYNTHETIC_RENDER_SECRET|StackTrace|\/local\/fixture|"message"|"stack"/)
      const contents = await evaluate('document.body.innerText')
      assert.doesNotMatch(contents, /SYNTHETIC_RENDER_SECRET|StackTrace|\/local\/fixture/)
      assert.equal(await evaluate('!!document.querySelector("#outside-root") && !document.querySelector("#render-probe")'), true)
      await delay(300)
      assert.equal(await evaluate('performance.timeOrigin'), load)
      assert.equal(origin.diagnostics.filter(row => row.event === 'client.render.failed').length, 1)
    })
  }

  for (const [fault, code] of [['open', 'CACHE'], ['put', 'CACHE'], ['hash', 'HASH']]) {
    await t.test(`${fault === 'hash' ? 'C05-08/13' : 'C05-11'} candidate ${fault} failure preserves the installed shell`, async sub => {
      const origin = await originFixture(sub, old, next)
      await controlOld(origin)
      await startCandidate(origin, fault)
      await waitFor(async () => (await snapshot()).version === 'failed', 'candidate install fails')
      await received(origin, code)
      await received(origin, 'INSTALL')
      assert.equal((await controlling())?.id, old.metadata.id)
      assert.deepEqual(await evaluate(registration), { active: 'activated' })
      assert.equal((await snapshot()).latest, false)
      await originalShell(origin)
      origin.publish(next)
      await success(origin)
    })
  }

  await t.test('C05-08/13 mismatched document asset list is not the published release', async sub => {
    const origin = await originFixture(sub, old, next)
    origin.mix(true)
    await open(origin)
    await waitFor(() => evaluate('navigator.serviceWorker.getRegistration().then(reg => reg?.active?.state === "activated")'), 'mixed-load worker installed from verified bytes')
    await evaluate('work11.checkUpdate()')
    await waitFor(async () => (await snapshot()).issue === 'verification', 'mixed document is unverified')
    assert.equal((await snapshot()).latest, false)
    assert.equal(await evaluate('document.querySelector("meta[name=overload-release]").content'), 'v' + currentVersion)
    assert.equal(await evaluate(`!!document.querySelector('script[src=${JSON.stringify(next.metadata.appFiles.find(p => p.endsWith('.js')))}]')`), true)
    await received(origin, 'VERIFICATION')
    origin.mix(false)
    await open(origin, '/?verified=1')
    await waitFor(async () => (await snapshot()).latest, 'consistent document becomes current')
  })

  for (const fault of ['activate', 'drop-release', 'drop-apply-reply']) {
    await t.test(`C05-12 ${fault} cannot report a completed update`, async sub => {
      const origin = await originFixture(sub, old, next)
      await controlOld(origin)
      await startCandidate(origin, fault)
      await waitFor(async () => (await evaluate(registration)).waiting === 'installed', 'candidate waits for consent')
      if (fault === 'activate') {
        await evaluate('globalThis.work11Block = "unsaved"; work11.apply()')
        assert.equal((await snapshot()).issue, 'unsaved')
        assert.equal((await controlling())?.id, old.metadata.id)
        await evaluate('globalThis.work11Block = undefined')
      }
      const before = await evaluate('performance.timeOrigin')
      await evaluate('work11.apply()')
      assert.equal(await evaluate('performance.timeOrigin'), before)
      assert.equal((await snapshot()).latest, false)
      assert.equal((await snapshot()).applying, false)
      assert.equal((await snapshot()).issue, fault === 'drop-release' ? 'download' : 'activation')
      assert.ok((await evaluate('document.body.innerText')).includes('업데이트를 완료하지 못했어요.'))
      if (fault === 'activate') {
        await received(origin, 'ACTIVATION')
        assert.ok(workerErrors.some(text => text.includes('fixture activate cleanup')))
        assert.deepEqual(await evaluate(registration), { active: 'activated' })
        assert.deepEqual(await controlling(), { id: next.metadata.id, version: candidateVersion, activated: false })
      } else await received(origin, 'MESSAGE')
      if (fault === 'drop-release') assert.equal((await controlling())?.id, old.metadata.id)
      if (fault === 'drop-apply-reply') assert.deepEqual(await controlling(), { id: next.metadata.id, version: candidateVersion, activated: true })
      if (fault !== 'drop-apply-reply') await originalShell(origin)
      // An apply reply can be lost even when this Worker is active. Retry against that same controller.
      if (fault !== 'drop-apply-reply') origin.publish(next)
      if (fault === 'activate') {
        await evaluate('work11.checkUpdate(true)')
        await waitFor(async () => (await evaluate(registration)).waiting === 'installed', 'fixed candidate waits for retry')
      }
      await success(origin)
    })
  }
})
