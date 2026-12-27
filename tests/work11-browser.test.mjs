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
import { workoutDatabaseName } from '../src/pwa/update-write-lock.ts'
import { chromeExecutable, headless } from './fixtures/chrome-executable.mjs'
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

async function release(directory, version, common = false, cooperative = false) {
  const entry = common ? '/scripts/review/account-entry.tsx' : '/src/main.tsx'
  const entryFixture = {
    name: 'work11-test-render-probe', enforce: 'pre',
    transformIndexHtml: { order: 'pre', handler: html => html.replace('/src/main.tsx', entry) },
    transform(source, id) {
      const file = id.replaceAll('\\', '/')
      if (cooperative && file.endsWith('/src/features/auth/AuthApp.tsx')) {
        return source.replace('checkSafety={async (cooperative, resume) => {', `checkSafety={async (cooperative, resume) => {
          const probe = (globalThis as any).work13
          if (probe?.beforeSafety) await probe.beforeSafety();
        `)
      }
      if (!file.endsWith(entry)) return
      assert.ok(source.includes('<RenderBoundary>') && source.includes('</RenderBoundary>'))
      return `import { useState } from 'react';
        import { applyUpdate, checkUpdate, pwaSnapshot } from '${common ? '../../src' : '.'}/pwa/registration.ts';
        ${cooperative ? `
          import { WorkoutStore } from './features/workout-online/storage.ts';
          const boots = 1 + Number(sessionStorage.getItem('work13-boots') ?? 0);
          sessionStorage.setItem('work13-boots', String(boots));
          const probe = globalThis.work13 = { boots, phases: [], write: () => new WorkoutStore(undefined, undefined, 'work13-isolated')
            .deviceId().then(() => 'wrote', () => 'blocked') };
          const debug = console.debug.bind(console);
          console.debug = (...args) => {
            if (args[0] === 'Overload update window verification') probe.windowVerification = { completed: args[1], total: args[2] };
            debug(...args);
          };
          navigator.serviceWorker.addEventListener('message', event => {
            const type = event.data?.type;
            probe.phases.push(type);
            if (type === probe.drop) event.stopImmediatePropagation();
            if (type === 'PREPARE_RELEASE' && probe.workoutLock) {
              const acquired = new Promise(resolve => {
                void navigator.locks.request('overload.workout.editor:work13-test', lock => {
                  probe.editorHeld = !!lock;
                  resolve();
                  return new Promise(release => { probe.releaseEditor = release });
                });
              });
              probe.beforeSafety = () => acquired;
            }
            if (type === 'RECHECK_RELEASE' && probe.checkWrite) {
              const write = probe.write().then(result => { probe.writeResult = result });
              probe.beforeSafety = () => write;
            }
            if (type === 'RECHECK_RELEASE' && probe.pause) {
              const wait = new Promise(resolve => { probe.resume = resolve });
              probe.beforeSafety = () => wait;
            }
          });
        ` : ''}
        globalThis.work11 = { checkUpdate, pwaSnapshot, apply: (automatic = false) => applyUpdate(async () => globalThis.work11Block, undefined, automatic) };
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
  const browser = spawn(chromeExecutable(), [...headless, '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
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
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++next
    const timer = setTimeout(() => { pending.delete(id); reject(Error('DevTools timeout: ' + method)) }, 45000)
    pending.set(id, { resolve, reject, timer })
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })
  await send('Page.enable')
  await send('ServiceWorker.enable')
  return { workerErrors, send, async evaluate(expression, sessionId) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)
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
  let published = old, fault, mixed = false, sessionStatus = 401, required = false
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
      minimumSupportedVersion: required ? published.metadata.version : '0.4.1',
      updateRequired: required && request.headers['x-app-version'] !== published.metadata.version }))
    if (path === '/api/v1/auth/session') return send(sessionStatus, sessionStatus === 401 ? '{"code":"AUTHENTICATION_REQUIRED"}' : '{"code":"SERVICE_UNAVAILABLE"}')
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
      // Unchanged files are reused from the installed release, so damage one that differs.
      if (fault === 'hash' && id === next.metadata.id && path === nextEntry) bytes = Buffer.concat([bytes, Buffer.from('\n/* isolated hash mismatch */')])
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
    publish: (version, mode) => { published = version; fault = mode }, mix: value => { mixed = value },
    session: status => { sessionStatus = status }, require: () => { required = true } }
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
      const reopen = `[...document.querySelectorAll('button')].find(button => button.textContent === '앱 다시 열기')`
      await waitFor(() => evaluate(`!!${reopen}`), 'reopen is offered without unsent work')
      await evaluate(`${reopen}.click()`)
      await waitFor(() => evaluate(`performance.timeOrigin !== ${load} && !!document.querySelector('#render-probe')`), 'reopened app')
    })
  }

  await t.test('a required update applies while the session cannot be checked, except with unsent work', async sub => {
    const origin = await originFixture(sub, old, next)
    await controlOld(origin)
    origin.session(503)
    await open(origin)
    await waitFor(async () => (await evaluate('document.body.innerText')).includes('로그인 상태 다시 확인'), 'failed session check')
    const store = work => evaluate(`new Promise((resolve, reject) => {
      const opening = indexedDB.open(${JSON.stringify(workoutDatabaseName)})
      opening.onupgradeneeded = () => { for (const name of ['startAttempts', 'localWorkouts', 'meta'])
        opening.result.createObjectStore(name, name === 'startAttempts' ? { keyPath: ['userId', 'dataGeneration'] } : undefined) }
      opening.onerror = () => reject(opening.error)
      opening.onsuccess = () => {
        try {
          const tx = opening.result.transaction('startAttempts', 'readwrite')
          ${work}
          tx.oncomplete = () => { opening.result.close(); resolve() }
        } catch (error) { reject(error) }
      }
    })`)
    await store("tx.objectStore('startAttempts').put({ userId: 'fixture', dataGeneration: '0' })")
    const load = await evaluate('performance.timeOrigin')
    origin.require()
    origin.publish(next)
    await evaluate('work11.checkUpdate(true)').catch(() => {})
    // The app itself applies the update here, so its own safety check decides.
    await waitFor(async () => (await evaluate('document.body.innerText')).includes('운동 기록 저장 후 업데이트해 주세요.'), 'unsent work is named')
    assert.equal(await evaluate('performance.timeOrigin'), load)
    assert.equal((await controlling())?.id, old.metadata.id)
    await store("tx.objectStore('startAttempts').clear()")
    await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === '업데이트 다시 시도').click()`)
    await waitFor(() => evaluate(`performance.timeOrigin !== ${load} && globalThis.work11?.pwaSnapshot().latest`), 'required update applies')
    assert.equal((await controlling()).id, next.metadata.id)
  })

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
      assert.equal((await snapshot()).version, 'failed')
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

test('WORK 13 cooperative PWA updates in isolated Chromium', { timeout: 240000 }, async t => {
  const directory = await mkdtemp(resolve('logs', 'work13-release-'))
  t.after(async () => {
    assert.equal(resolve(directory, '..'), resolve('logs'))
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
  const old = await release(join(directory, 'current'), '0.9.7', false, true)
  const next = await release(join(directory, 'candidate'), '0.9.8', false, true)
  const { evaluate, send } = await browserFixture(t)
  const snapshot = session => evaluate('globalThis.work11?.pwaSnapshot()', session)
  const verification = session => evaluate('globalThis.work13?.windowVerification', session)
  const atVersion = (release, session) => evaluate(`document.querySelector('meta[name=overload-release]')?.content === 'v${release.metadata.version}'`, session)
  const startTogether = session => evaluate('void work11.apply(true); true', session)

  async function scenario(sub, mode, peerSource = '') {
    const origin = await originFixture(sub, old, next)
    await send('Page.navigate', { url: origin.url })
    await waitFor(() => evaluate('navigator.serviceWorker.getRegistration().then(reg => reg?.active?.state === "activated")'), 'initial worker active')
    const initial = await evaluate('performance.timeOrigin')
    await send('Page.reload')
    await waitFor(() => evaluate(`performance.timeOrigin !== ${initial} && !!globalThis.work13`), 'controlled app reopened')
    await waitFor(async () => (await evaluate(controller))?.id === old.metadata.id, 'primary initial controller')
    await waitFor(async () => (await snapshot())?.latest, 'initial version check settled')
    const { targetId } = await send('Target.createTarget', { url: origin.url + '/' })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    sub.after(async () => { await send('Target.closeTarget', { targetId }).catch(() => {}) })
    await waitFor(async () => (await evaluate(controller, sessionId))?.id === old.metadata.id, 'peer initial controller')
    await waitFor(() => evaluate('!!globalThis.work13', sessionId), 'peer probe mounted')
    if (peerSource) await evaluate(peerSource, sessionId)
    origin.publish(next, mode)
    await evaluate('work11.checkUpdate(true)')
    await waitFor(() => evaluate('navigator.serviceWorker.getRegistration().then(reg => reg?.waiting?.state === "installed")'), 'verified candidate ready')
    return { sessionId, targetId, origin }
  }

  async function blocked(peer, label) {
    await waitFor(async () => (await snapshot())?.issue === 'cooperation-blocked', label)
    assert.equal((await evaluate(controller))?.id, old.metadata.id)
    assert.equal(await atVersion(old), true)
    if (peer) {
      assert.equal(await atVersion(old, peer), true)
      await waitFor(async () => !(await snapshot(peer))?.cooperating, 'peer edit controls restored')
    }
  }

  await t.test('unsaved input retains controller, then both tabs reload and verify exactly once', async sub => {
    const { sessionId } = await scenario(sub)
    const before = await evaluate('performance.timeOrigin'), peerBefore = await evaluate('performance.timeOrigin', sessionId)
    const boots = await evaluate('work13.boots'), peerBoots = await evaluate('work13.boots', sessionId)
    // An optional update waits quietly for the work instead of showing a failure.
    assert.equal(await evaluate('globalThis.work11Block = "unsaved"; work11.apply(true)'), 'unsaved')
    const waiting = await snapshot()
    assert.deepEqual([waiting.issue, waiting.applying, waiting.version], [undefined, false, 'current'])
    assert.equal((await evaluate(controller))?.id, old.metadata.id)
    assert.equal(await evaluate('performance.timeOrigin'), before)
    assert.equal(await evaluate('performance.timeOrigin', sessionId), peerBefore)
    assert.equal(await evaluate('work13.phases.includes("PREPARE_RELEASE")', sessionId), false)
    await evaluate('globalThis.work11Block = undefined')
    await startTogether()
    for (const [session, prior, previousBoots] of [[undefined, before, boots], [sessionId, peerBefore, peerBoots]]) {
      await waitFor(async () => (await verification(session))?.completed === 2, 'all reopened proofs recorded')
      assert.equal(await atVersion(next, session), true)
      assert.notEqual(await evaluate('performance.timeOrigin', session), prior)
      assert.equal(await evaluate('work13.boots', session), previousBoots + 1)
      assert.deepEqual(await evaluate(controller, session), { id: next.metadata.id, version: next.metadata.version, activated: true })
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('script[type=module][src], link[rel=stylesheet][href], link[rel=modulepreload][href]')].map(e => e.getAttribute('src') ?? e.getAttribute('href'))`, session), next.metadata.appFiles)
      assert.equal(await evaluate(`caches.has(${JSON.stringify('overload-static-shell-v1-' + old.metadata.id)})`, session), true)
    }
  })

  for (const [name, script] of [
    ['no response from a peer', 'work13.drop = "PREPARE_RELEASE"'],
    ['a peer acquires the real workout editor lock during preparation', 'work13.workoutLock = true'],
    ['peer attempts a real IndexedDB write after preparation', 'work13.checkWrite = true'],
  ]) {
    await t.test(name, async sub => {
      const { sessionId } = await scenario(sub, undefined, script)
      await startTogether()
      await blocked(sessionId, name)
      if (script.includes('checkWrite')) assert.equal(await evaluate('work13.writeResult', sessionId), 'blocked')
      if (script.includes('workoutLock')) {
        assert.equal(await evaluate('work13.editorHeld', sessionId), true)
        await evaluate('work13.releaseEditor()', sessionId)
      }
    })
  }

  await t.test('the waiting Worker rejects a second attempt during preparation', async sub => {
    const { sessionId } = await scenario(sub, undefined, 'work13.pause = true')
    await startTogether()
    await waitFor(() => evaluate('!!work13.resume', sessionId), 'first attempt holds readiness')
    const response = await evaluate(`(async () => {
      const channel = new MessageChannel();
      const reg = await navigator.serviceWorker.getRegistration();
      return new Promise(resolve => {
        channel.port1.onmessage = event => { channel.port1.close(); resolve(event.data) };
        reg.waiting.postMessage({ type: "COOPERATE_APPLY", id: ${JSON.stringify(next.metadata.id)} }, [channel.port2]);
      });
    })()`, sessionId)
    assert.deepEqual(response, { error: 'other-windows' })
    await evaluate('work13.resume()', sessionId)
    await waitFor(async () => (await verification())?.completed === 2, 'first attempt verifies both windows')
  })

  for (const change of ['close', 'open']) {
    await t.test(`target set changes during preparation: ${change}`, async sub => {
      const { sessionId, targetId, origin } = await scenario(sub, undefined, 'work13.pause = true')
      await startTogether()
      await waitFor(() => evaluate('!!work13.resume', sessionId), 'final readiness paused')
      if (change === 'close') await send('Target.closeTarget', { targetId })
      else {
        const extra = await send('Target.createTarget', { url: origin.url + '/marker' })
        sub.after(() => send('Target.closeTarget', { targetId: extra.targetId }))
        const target = await send('Target.attachToTarget', { targetId: extra.targetId, flatten: true })
        await waitFor(() => evaluate('document.body?.textContent.includes("Isolated page")', target.sessionId), 'new client loaded')
        await evaluate('work13.resume()', sessionId)
      }
      await blocked(change === 'open' ? sessionId : undefined, 'membership change prevents activation')
    })
  }

  await t.test('activation failure keeps previous cache and neither document reloads', async sub => {
    const { sessionId } = await scenario(sub, 'activate')
    await startTogether()
    for (const session of [undefined, sessionId]) {
      await waitFor(async () => (await snapshot(session))?.issue === 'activation', 'verified activation failed')
      assert.equal(await atVersion(old, session), true)
      assert.equal((await evaluate(controller, session))?.activated, false)
      assert.equal(await evaluate(`caches.has(${JSON.stringify('overload-static-shell-v1-' + old.metadata.id)})`, session), true)
    }
  })

  await t.test('controller change recovers a missing commit message and verifies both windows', async sub => {
    const { sessionId } = await scenario(sub, undefined, 'work13.drop = "COMMIT_RELEASE"')
    const peerBoots = await evaluate('work13.boots', sessionId)
    await startTogether()
    await waitFor(async () => await atVersion(next, sessionId), 'controller change reopened peer')
    await waitFor(async () => (await verification())?.completed === 2, 'both windows verified')
    assert.equal((await verification()).total, 2)
    assert.equal(await evaluate('work13.boots', sessionId), peerBoots + 1)
    assert.deepEqual(await evaluate(controller, sessionId), { id: next.metadata.id, version: next.metadata.version, activated: true })
  })
})
