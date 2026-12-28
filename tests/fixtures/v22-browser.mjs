// Uses the existing Node/CDP approach against real production bytes and a verified disposable backend.
import { spawn } from 'node:child_process'
import { chromeExecutable } from './chrome-executable.mjs'
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { resolve, relative, isAbsolute } from 'node:path'
import { preview } from 'vite'
import { readV22Ready, verifyV22Ownership, withV22Connection } from './v22-environment.mjs'
import { pwaWriteProxy } from './v22-pwa-proxy.mjs'
import { logoutReviewBrowser } from './review-session-logout.mjs'
const sleep = ms => new Promise(r => setTimeout(r, ms))
export async function waitFor(fn, label, timeout = 20000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) { const result = await fn(); if (result) return result; await sleep(100) }
  throw new Error('Timeout: ' + label)
}
export async function launchV22Browser(runId, frontendRoot = '.', options = {}) {
  const frontendPort=options.frontendPort??3000, frontendOrigin='http://127.0.0.1:'+frontendPort
  const evidence = await readV22Ready(runId, frontendRoot, {existingApprovedCatalog:options.existingApprovedCatalog===true}), directory = resolve(frontendRoot, 'logs/verification-v22', runId)
  const issuedSessions = new Set()
  const proxy = pwaWriteProxy(evidence, { onSessionIssued: session => issuedSessions.add(session) })
  await mkdir(directory, { recursive: true })
  // Cache Storage adds deeply nested paths on Windows; keep the PWA test profile root short.
  const profileRoot = options.shortProfile ? resolve(frontendRoot, 'logs/pwa-profiles') : directory
  await mkdir(profileRoot, { recursive: true })
  const profile = resolve(profileRoot, 'browser-profile-' + (options.shortProfile ? crypto.randomUUID().slice(0, 8) : crypto.randomUUID()))
  await mkdir(profile)
  let server, browser, ws, devtoolsPort, targetId, offline = false, next = 0, closing
  let outDir = options.outDir ?? 'dist'
  const browserPids = [], workerErrors = []
  const pending = new Map(), requests = [], rows = new Map(), notes = []
  const driver = {
    evidence, proxy, profile, directory, requests, notes, browserPids, workerErrors,
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++next
        const timer = setTimeout(() => { pending.delete(id); reject(Error('Chromium request timed out: ' + method)) }, 10000)
        pending.set(id, { resolve, reject, timer })
        try { ws.send(JSON.stringify({ id, method, params })) }
        catch (error) { clearTimeout(timer); pending.delete(id); reject(error) }
      })
    },
    waitFor,
    async evaluate(expression) { const r = await driver.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'Browser evaluation failed'); return r.result.value },
    async text(selector = 'body') { return driver.evaluate(`document.querySelector(${JSON.stringify(selector)})?.innerText`) },
    async responseForLast(path) { const entry = [...rows].reverse().find(([, r]) => r.path === path && r.status); if (!entry) throw Error('Response not observed'); const r = await driver.send('Network.getResponseBody', { requestId: entry[0] }); return JSON.parse(r.body) },
    async click(text, scope = 'body') { await waitFor(() => driver.evaluate(`(()=>{const e=[...document.querySelector(${JSON.stringify(scope)})?.querySelectorAll('button')??[]].find(e=>(e.textContent.trim()===${JSON.stringify(text)} || e.innerText.trim()===${JSON.stringify(text)} || e.ariaLabel===${JSON.stringify(text)})&&!e.disabled&&e.getClientRects().length&&!e.closest('[inert]'));if(!e)return false;e.click();return true})()`), `enabled button ${text} in ${scope}`); await sleep(120) },
    async input(selector, value) { await driver.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Input unavailable');const p=e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));e.focus()})()`); await sleep(80) },
    async labelInput(label, value, scope = 'body') { await driver.evaluate(`(()=>{document.querySelector('[data-v22-input]')?.removeAttribute('data-v22-input');const l=[...document.querySelectorAll(${JSON.stringify(scope + ' label')})].find(e=>e.textContent.trim().startsWith(${JSON.stringify(label)}));if(!l)throw Error('Label missing');l.querySelector('input,select').setAttribute('data-v22-input','yes')})()`); await driver.input('[data-v22-input]', value) },
    async api(method, path, body, csrf = true) { return driver.evaluate(`(async()=>{const h={'Accept':'application/json'};${csrf && method !== 'GET' ? "const c=await(await fetch('/api/v1/auth/csrf',{cache:'no-store'})).json();h[c.headerName]=c.token;" : ''}const b=${JSON.stringify(body ?? null)};if(b!==null)h['Content-Type']='application/json';const r=await fetch(${JSON.stringify(path)},{method:${JSON.stringify(method)},headers:h,body:b===null?undefined:JSON.stringify(b),cache:'no-store'});const t=await r.text();return {status:r.status,body:t?JSON.parse(t):null}})()`) },
    // A new member meets the first guide. These checks start from a member who has already seen all of them.
    async passGuides() {
      await waitFor(() => driver.evaluate(`!!document.querySelector('[aria-label="홈"]')`), 'signed-in home')
      const { body: { userId } } = await driver.api('GET', '/api/v1/auth/session')
      for (const guide of ['home', 'routine', 'workout', 'records']) {
        const saved = await driver.api('PATCH', '/api/v1/guide-states', { expectedUserId: userId, guide, state: 'COMPLETED', source: 'MANUAL' })
        if (saved.status !== 200) throw Error('Guide state was not saved')
      }
      const before = await driver.evaluate('performance.timeOrigin')
      await driver.send('Page.reload')
      await waitFor(async () => {
        try { return await driver.evaluate(`performance.timeOrigin !== ${before} && !!document.querySelector('[aria-label="홈"]')`) } catch { return false }
      }, 'home without a guide')
    },
    async control(action, body) {
      await withV22Connection(evidence, 'backend')
      return withV22Connection(evidence, 'control', async send => {
        const response = await send('/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' } }, JSON.stringify(body))
        if (response.statusCode !== 200) throw Error('Fixture command failed')
        return JSON.parse(await Array.fromAsync(response).then(chunks => Buffer.concat(chunks).toString()))
      })
    },
    async setOffline(value) {
      offline = value
      if (!offline) await startPreview()
      await network()
      if (offline) await stopPreview()
    },
    async restartBrowser() { await stopBrowser(); await startBrowser() },
    async serveRelease(directory) { await stopPreview(); outDir = directory; await startPreview() },
    async openSecondTab() {
      const previous = targetId, target = await driver.send('Target.createTarget', { url: 'about:blank' })
      await attach(target.targetId); await network(); await driver.send('Page.navigate', { url: frontendOrigin+'/' })
      return previous
    },
    async selectTab(id) { await attach(id); await network() },
    async closeTabAndSelect(previous) { try { await driver.send('Target.closeTarget', { targetId }) } catch { /* target detached */ } await attach(previous); await network() },
    async close() { return closing ??= close() },
  }
  async function sessionStatus(session) {
    return withV22Connection(evidence, 'backend', async send => {
      const response = await send('/api/v1/auth/session', { headers: { Cookie: 'SESSION=' + session } })
      for await (const _ of response) { /* Discard the response body. */ }
      if (response.statusCode !== 200 && response.statusCode !== 401) throw Error('Review session status could not be confirmed')
      return response.statusCode
    })
  }
  async function activeIssuedSessions() {
    const active = new Set()
    for (const session of issuedSessions) if (await sessionStatus(session) === 200) active.add(session)
    return active
  }
  async function settleAuthentication() {
    await waitFor(proxy.authenticationSettled, 'in-flight review authentication')
    proxy.assertConnected()
  }
  async function finishSessions() {
    await settleAuthentication()
    const active = await activeIssuedSessions()
    if (!active.size) return issuedSessions.size ? 'verified-inactive' : 'no-login'
    if (offline || ws?.readyState !== 1) throw Error('Review session retained: the authenticated browser is unavailable')
    const { cookies } = await driver.send('Network.getCookies', { urls: [frontendOrigin + '/'] })
    const matching = cookies.filter(cookie => cookie.name === 'SESSION' && active.has(cookie.value))
    if (matching.length !== 1 || cookies.filter(cookie => cookie.name === 'SESSION').length !== 1) {
      throw Error('Review session retained: the browser does not hold one session issued by this run')
    }
    await logoutReviewBrowser(driver)
    await settleAuthentication()
    if ((await activeIssuedSessions()).size) throw Error('Review session retained: another session issued by this profile is still valid')
    return 'verified-logout'
  }
  async function close() {
    let sessionCleanup, cleanupError
    try { sessionCleanup = await finishSessions() }
    catch (error) { sessionCleanup = 'unconfirmed'; cleanupError = error }
    try { await stopBrowser() } finally { await stopPreview() }
    const ownProfile = relative(profileRoot, profile)
    if (isAbsolute(ownProfile) || ownProfile.startsWith('..') || !/^browser-profile-[a-f0-9-]+$/.test(ownProfile)) throw Error('Profile cleanup boundary mismatch')
    if (!cleanupError) await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    if (options.captureEvidence !== false) await writeFile(resolve(directory, 'browser-result-' + ownProfile + '.json'), JSON.stringify({
      runId, backendOrigin: evidence.backendOrigin, frontendOrigin, browserPid: browserPids.at(-1), browserPids, previewPid: process.pid,
      profile, notes, requests, workerErrors, stopped: true, sessionCleanup, profileRemoved: !cleanupError,
    }, null, 2))
    if (cleanupError) throw Error('Review browser profile preserved at ' + profile + '. ' + cleanupError.message, { cause: cleanupError })
    await verifyV22Ownership(evidence)
    return sessionCleanup
  }
  async function startPreview() {
    if (server) return
    await verifyV22Ownership(evidence)
    server = await preview({ root: frontendRoot, configFile: false, envDir: false, plugins: [proxy.plugin], build: { outDir }, preview: { host: '127.0.0.1', port: frontendPort, strictPort: true }, clearScreen: false })
  }
  async function stopPreview() {
    if (!server) return
    const http = server.httpServer; server = undefined
    await new Promise((resolve, reject) => { http.close(e => e ? reject(e) : resolve()); http.closeAllConnections() })
  }
  const network = () => driver.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  async function attach(id) {
    if (ws?.readyState === 1) await new Promise(r => { ws.addEventListener('close', r, { once: true }); ws.close() })
    const target = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${devtoolsPort}/json/list`)).json()).find(t => t.type === 'page' && (!id || t.id === id)), 'page target')
    targetId = target.id
    ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
    ws.onmessage = event => {
      const m = JSON.parse(event.data), p = pending.get(m.id)
      if (p) { clearTimeout(p.timer); pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result); return }
      if (m.method === 'Network.requestWillBeSent') { const u = new URL(m.params.request.url); if (u.origin === frontendOrigin && u.pathname.startsWith('/api/')) { const row = { method: m.params.request.method, path: u.pathname, query: u.search }; requests.push(row); rows.set(m.params.requestId, row) } }
      if (m.method === 'Network.responseReceived') { const row = rows.get(m.params.requestId); if (row) row.status = m.params.response.status }
      if (m.method === 'Network.loadingFailed') { const row = rows.get(m.params.requestId); if (row) row.canceled = m.params.canceled === true }
      if (m.method === 'ServiceWorker.workerErrorReported') workerErrors.push(m.params.errorMessage.errorMessage)
      if (m.method === 'Page.javascriptDialogOpening' && options.confirmDialogs === true && m.params.type === 'confirm') void driver.send('Page.handleJavaScriptDialog', { accept: true })
    }
    ws.onclose = () => { for (const p of pending.values()) { clearTimeout(p.timer); p.reject(Error('Browser closed')) } pending.clear() }
    await driver.send('Page.enable'); await driver.send('Network.enable')
    if (options.workerDiagnostics) await driver.send('ServiceWorker.enable')
  }
  async function startBrowser() {
    await rm(resolve(profile, 'DevToolsActivePort'), { force: true })
    browser = spawn(chromeExecutable(), ['--headless', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--window-size=1280,1000', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
    browserPids.push(browser.pid)
    devtoolsPort = await waitFor(async () => { try { return Number((await readFile(resolve(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]) } catch { return false } }, 'CDP readiness')
    await attach(); if (offline) await network()
    await driver.send('Page.navigate', { url: frontendOrigin+'/' })
  }
  async function stopBrowser() {
    if (ws?.readyState === 1) { try { await driver.send('Browser.close') } catch { /* exited */ } }
    if (browser?.exitCode === null) {
      await sleep(500)
      if (browser.exitCode === null && browser.signalCode === null) browser.kill()
      await waitFor(() => browser.exitCode !== null || browser.signalCode !== null, 'browser exit', 5000)
    }
    ws?.close(); ws = undefined; browser = undefined
  }
  try {
    await startPreview(); await startBrowser()
    // These isolated, fresh profiles begin at the product introduction.
    // Existing API/workout scenarios proceed through the regular login action.
    await waitFor(() => driver.evaluate(`(() => {
      if (document.querySelector('#auth-email')?.checkVisibility()) return true
      const button = [...document.querySelectorAll('[aria-label="OVERLOAD 시작"] button')]
        .find(item => item.innerText.trim() === '시작하기' && item.checkVisibility() && !item.disabled)
      if (button) button.click()
      return false
    })()`), 'fresh profile login entry')
    return driver
  } catch (error) { await driver.close(); throw error }
}
