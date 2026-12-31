import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

globalThis.__OVERLOAD_APP_VERSION__ = '0.1.0'
const { compareVersions, readVersionPolicy, updateKind } = await import('../src/pwa/version-policy.ts')
const { applyUpdate, checkUpdate, pwaSnapshot, registerPwa } = await import('../src/pwa/registration.ts')

test('release versions compare numerically and reject invalid formats or support ranges', () => {
  assert.equal(compareVersions('0.1.0', '0.2.0'), -1)
  assert.equal(compareVersions('0.9.0', '0.10.0'), -1)
  assert.equal(compareVersions('0.2.9', '0.2.10'), -1)
  assert.equal(compareVersions('0.2.99', '0.2.100'), -1)
  assert.equal(compareVersions('0.2.99999999999999999999', '0.2.100000000000000000000'), -1)
  assert.equal(compareVersions('1.0.0', '0.10.0'), 1)
  assert.equal(compareVersions('0.1.0', '0.1.0'), 0)
  assert.throws(() => compareVersions('0.01.0', '0.2.0'))
  assert.throws(() => compareVersions('v0.1.0', '0.2.0'))
  assert.throws(() => compareVersions('0.1.0\n', '0.2.0'))
  assert.throws(() => readVersionPolicy({ latestVersion: '0.2.0', minimumSupportedVersion: '0.3.0' }))
  const policy = { latestVersion: '0.3.0', minimumSupportedVersion: '0.2.0' }
  assert.deepEqual(['0.3.0', '0.2.0', '0.1.0'].map(version => updateKind(version, policy)), ['current', 'optional', 'required'])
})

test('the update history starts at the first official version and never runs ahead of the app', async () => {
  const { releaseHistory } = await import('../src/pwa/release-notes.ts')
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  const versions = releaseHistory.map(release => release.version)
  assert.equal(versions[0], version, 'this build describes itself')
  for (const [index, entry] of versions.entries()) {
    if (index) assert.equal(compareVersions(entry, versions[index - 1]), -1, 'newest first')
    // A review build before the official history lists only itself.
    assert.ok(entry === version || compareVersions(entry, '0.17.0') >= 0, entry + ' belongs to development')
  }
  assert.ok(releaseHistory.every(({ notes }) => notes.length && notes.every(note => note.title && note.items.length)))
})

test('version verification, required policy persistence and guarded activation', async t => {
  const currentFiles = ['/assets/index-one.js', '/assets/index-one.css']
  let published = { version: '0.1.0', id: 'a'.repeat(24), appFiles: currentFiles }
  let policy = { latestVersion: '0.1.0', minimumSupportedVersion: '0.1.0', updateRequired: false }
  let carrier, forceFailure = false, releaseOffline = false, reloads = 0, activations = 0, denied = false, online = true
  let transientPolicy = false
  const policyFailures = []
  const reads = []
  let activateError = false
  const serviceWorker = { controller: { postMessage(_message, [port]) {
    port.postMessage({ id: 'a'.repeat(24), version: '0.1.0', activated: true })
  } }, async register() { return registration } }
  const registration = Object.assign(new EventTarget(), { active: {}, waiting: null, installing: null, async update() {
    assert.fail('A running release does not need a blocking worker update check')
  } })
  const stored = () => {
    const items = new Map()
    return { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) }
  }
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), { isSecureContext: true, setInterval: () => 0, setTimeout: () => 0,
      location: { reload: () => { reloads++ } } }),
    document: Object.assign(new EventTarget(), {
      querySelector: () => ({ getAttribute: () => 'v0.1.0' }),
      querySelectorAll: () => currentFiles.map(path => ({ getAttribute: () => path })),
    }),
    localStorage: stored(), sessionStorage: stored(),
  })
  t.after(() => { for (const key of ['window','document','localStorage','sessionStorage']) delete globalThis[key] })
  t.mock.getter(globalThis, 'navigator', () => ({ serviceWorker, onLine: online }))
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    reads.push(path)
    assert.equal(options.cache, 'no-store')
    assert.equal(options.headers['X-App-Version'], '0.1.0')
    if (path === '/api/v1/app-version' && transientPolicy) {
      transientPolicy = false
      return new Response(null, { status: 503 })
    }
    if (path === '/api/v1/app-version' && policyFailures.length) {
      const [status, id] = policyFailures.shift()
      return new Response(null, { status, headers: { 'X-Request-ID': id } })
    }
    if (path === '/release.json' && releaseOffline) { online = false; throw new TypeError('connection lost during download') }
    if (forceFailure) throw new TypeError('fetch failed')
    return Response.json(path === '/release.json' ? published : policy)
  })
  registerPwa()
  window.dispatchEvent(new Event('pageshow'))
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(await checkUpdate(true), 'current')
  assert.deepEqual(reads.splice(0), ['/api/v1/app-version', '/release.json'])
  transientPolicy = true
  assert.equal(await checkUpdate(), 'current')
  assert.deepEqual(reads.splice(0), ['/api/v1/app-version', '/release.json', '/api/v1/app-version'])
  assert.equal(pwaSnapshot().latest, true)
  const originalRequest = '10000000-1111-4222-8333-000000000101'
  policyFailures.push([503, originalRequest], [504, '10000000-1111-4222-8333-000000000102'])
  assert.equal(await checkUpdate(), 'failed')
  const { issueDetails } = pwaSnapshot()
  assert.equal(issueDetails.status, 503)
  assert.equal(issueDetails.requestId, originalRequest)
  assert.equal(issueDetails.diagnostic.event, 'pwa.update.failed')
  assert.equal(issueDetails.diagnostic.errorCode, 'POLICY')
  assert.equal(issueDetails.diagnostic.receipt, undefined)
  published = { ...published, appFiles: ['/assets/other.js'] }
  await checkUpdate()
  assert.equal(pwaSnapshot().latest, false)

  policy = { ...policy, latestVersion: '0.3.0' }
  assert.equal(await checkUpdate(), 'failed')
  assert.equal(pwaSnapshot().kind, 'optional')
  assert.equal(pwaSnapshot().issue, 'release-mismatch')
  assert.equal(pwaSnapshot().latest, false)

  policy = { ...policy, minimumSupportedVersion: '0.2.0', updateRequired: true }
  assert.equal(await checkUpdate(), 'failed')
  assert.equal(pwaSnapshot().kind, 'required')
  assert.equal(pwaSnapshot().issue, 'release-mismatch')
  forceFailure = true
  assert.equal(await checkUpdate(), 'failed')
  assert.equal(pwaSnapshot().kind, 'required')
  assert.equal(pwaSnapshot().latest, false)
  assert.equal(pwaSnapshot().issue, 'policy')
  online = false
  await checkUpdate()
  assert.equal(pwaSnapshot().issue, 'network')
  online = true
  forceFailure = false

  await applyUpdate(async () => undefined)
  assert.equal(pwaSnapshot().issue, 'release-mismatch')
  releaseOffline = true
  await applyUpdate(async () => undefined)
  assert.equal(pwaSnapshot().issue, 'network')
  assert.equal(pwaSnapshot().applying, false)
  releaseOffline = false
  online = true
  published = { version: '0.3.0', id: 'b'.repeat(24), appFiles: ['/assets/index-new.js'] }
  carrier = { postMessage(message, [port]) {
    if (message.type === 'GET_RELEASE') port.postMessage({ id: published.id, version: published.version,
      activated: serviceWorker.controller === carrier })
    else {
      activations++
      if (activateError) port.postMessage({ error: 'activation' })
      else if (denied) port.postMessage({ error: 'other-windows' })
      else { serviceWorker.controller = carrier; port.postMessage({ id: published.id }) }
    }
  } }
  registration.waiting = carrier
  await applyUpdate(async () => 'unsaved')
  assert.equal(pwaSnapshot().issue, 'unsaved')
  assert.equal(activations, 0)
  denied = true
  await applyUpdate(async () => undefined)
  assert.equal(pwaSnapshot().issue, 'other-windows')
  assert.equal(reloads, 0)
  denied = false
  activateError = true
  await applyUpdate(async () => undefined)
  assert.equal(pwaSnapshot().issue, 'activation')
  assert.equal(pwaSnapshot().applying, false)
  assert.equal(reloads, 0)
  activateError = false
  await Promise.all([applyUpdate(async () => undefined), applyUpdate(async () => undefined)])
  assert.equal(reloads, 1)
  assert.equal(activations, 3)
})
