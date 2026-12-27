/* global workoutStorageTransition */
/* Activation is requested by an idle app after it verifies this build. */
const shell = __SHELL_CONFIG__
const recoveryPath = workoutStorageTransition.appRecoveryPath
const prefix = 'overload-static-shell-v1-'
const cacheName = prefix + shell.id
const activationKey = new URL('/?overload-activated=' + shell.id, self.location.origin).href
const cooperationKey = new URL('/?overload-cooperation=' + shell.id, self.location.origin).href
const legacyRecoveryKey = new URL('/?overload-legacy-recovery=' + shell.id, self.location.origin).href
const publicAssets = shell.assets.filter(asset => asset.path.startsWith('/') && !asset.path.startsWith('//') && !asset.path.startsWith('/api/'))
const paths = new Map(publicAssets.map(asset => [asset.path, asset]))
let requestedActivation = false
let activation
let applying = false
let progressWrites = Promise.resolve()
async function appWindows() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  // The common review preview uses fixtures and has no live workout state or preparation listener.
  return shell.previewPath ? windows.filter(client => new URL(client.url).pathname !== shell.previewPath) : windows
}
const recoveryWindow = client => {
  const url = new URL(client.url)
  return url.pathname === recoveryPath || url.pathname === '/' && url.searchParams.get('app-recovery') === '1'
}
function diagnostic(code) {
  return Promise.resolve().then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true })).then(clients => {
    for (const client of clients) client.postMessage({ type: 'OVERLOAD_DIAGNOSTIC', code })
  }).catch(() => {})
}
async function verifiedAsset(asset) {
  let response, bytes
  try {
    response = await fetch(asset.path + '?overload-release=' + shell.id, {
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok || response.type === 'opaque') throw Error('App shell unavailable')
    bytes = await response.clone().arrayBuffer()
  } catch (error) {
    diagnostic('ASSET')
    throw error
  }
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('')
  if (digest !== asset.sha256) {
    diagnostic('HASH')
    throw Error('App shell differs from this build')
  }
  return response
}
async function compatibleDatabase(allowProtectedLegacy = false) {
  // Abort creation when no database exists. The Worker only reads existing stores.
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(workoutStorageTransition.workoutDatabaseName)
    let absent = false, blocked = false
    opening.onupgradeneeded = () => { absent = true; opening.transaction.abort() }
    opening.onerror = () => absent ? resolve(0) : reject(Error('Local storage compatibility could not be checked'))
    opening.onblocked = () => { blocked = true; reject(Error('Local storage compatibility check blocked')) }
    opening.onsuccess = async () => {
      const db = opening.result
      try {
        if (blocked) return
        if (db.version === shell.workoutDatabaseVersion) { resolve(db.version); return }
        if (workoutStorageTransition.isEarlierWorkoutStorage(db.version)) {
          const tx = db.transaction(workoutStorageTransition.workoutStores, 'readonly')
          if (!workoutStorageTransition.hasWorkoutStorageLayout(tx)) throw Error('Unrecognized legacy workout storage')
          if (allowProtectedLegacy || await workoutStorageTransition.canUpgradeWorkoutStorage(tx)) { resolve(db.version); return }
          throw Object.assign(Error('Legacy workout storage needs the recovery document'), { legacyStorage: true })
        }
        throw Error('Unverified workout storage: keep the installed app')
      } catch (error) { reject(error) }
      finally { db.close() }
    }
  })
}
self.addEventListener('install', event => event.waitUntil((async () => {
  try { await compatibleDatabase(true) }
  catch (error) { await diagnostic('INSTALL'); throw error }
  const verified = []
  const required = publicAssets.filter(asset => !shell.optional?.includes(asset.path))
  for (let index = 0; index < required.length; index += 6) {
    verified.push(...await Promise.all(required.slice(index, index + 6).map(async asset => [asset.path, await verifiedAsset(asset)])))
  }
  try {
    const cache = await caches.open(cacheName)
    await Promise.all(verified.map(([path, response]) => cache.put(path, response)))
  } catch (error) {
    diagnostic('CACHE')
    throw error
  }
})()))
async function activateShell(claim) {
  if (!claim && await needsLegacyRecovery()) return
  const database = await compatibleDatabase()
  const superseded = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
  const cache = await caches.open(cacheName)
  const cooperating = await cache.match(cooperationKey)
  if (claim || cooperating) await self.clients.claim()
  // Chromium can switch controllers even if activate.waitUntil rejects. Persist completion across Worker restarts.
  await cache.put(activationKey, new Response(null, { status: 204 }))
  // Cleanup is best effort, after the new shell is usable. Workout IndexedDB is outside this cache namespace.
  if (!cooperating && !workoutStorageTransition.isEarlierWorkoutStorage(database)) {
    await Promise.allSettled(superseded.map(async name => caches.delete(name)))
  }
  return cooperating
}
self.addEventListener('activate', event => {
  activation = activateShell(requestedActivation).catch(async error => {
    // Closing the last legacy window can activate this Worker before workout recovery.
    // Keep the verified shell and wait for explicit recovery before marking it active.
    if (error.legacyStorage && !requestedActivation) { await markLegacyRecovery(); return }
    console.warn('Overload Worker activation failed', error.name)
    await diagnostic('ACTIVATION')
    throw error
  })
  event.waitUntil(activation.then(notifyActivatedWindows))
})

function askWindow(client, message) {
  return new Promise(resolve => {
    const channel = new MessageChannel()
    const finish = ready => { clearTimeout(timeout); channel.port1.close(); resolve(ready) }
    const timeout = setTimeout(() => finish(false), 4000)
    channel.port1.onmessage = event => finish(event.data?.ready === true)
    try { client.postMessage(message, [channel.port2]) }
    catch { finish(false); channel.port2.close() }
  })
}

function notifyWindows(windows, message) {
  for (const client of windows) {
    try { client.postMessage(message) } catch { /* The document may have gone away. */ }
  }
}

async function notifyActivatedWindows(cooperation) {
  const pending = (await cooperation?.json())?.pending
  if (!pending || Date.now() >= pending.deadline) return
  const windows = (await appWindows()).filter(client => pending.clientIds.includes(client.id))
  notifyWindows(windows, { type: 'COMMIT_RELEASE', id: shell.id, attempt: pending.attempt })
}

async function cooperate(source, type) {
  if (!self.navigator.locks) return { error: 'other-windows' }
  return self.navigator.locks.request('overload.pwa.update-writes', { ifAvailable: true }, async lock => {
    if (!lock) return { error: 'other-windows' }
    const database = await compatibleDatabase()
    if (database === shell.workoutDatabaseVersion && await needsLegacyRecovery() && !recoveryWindow(source)) return { error: 'workout' }
    const windows = await appWindows()
    if (!windows.some(client => client.id === source.id)) return { error: 'other-windows' }
    const attempt = crypto.randomUUID()
    const deadline = Date.now() + 12_000
    const target = { attempt, deadline, id: shell.id, version: shell.version }
    const participants = windows.map(client => ({ client, ticket: crypto.randomUUID() }))
    const ready = async stage => (await Promise.all(participants.map(({ client, ticket }) =>
      askWindow(client, { ...target, type: stage, ticket })))).every(Boolean)
    let activationRequested = false, committed = false, journal, previous
    try {
      if (!await ready('PREPARE_RELEASE')) return { error: 'other-windows' }
      if (!await ready('RECHECK_RELEASE')) return { error: 'other-windows' }
      journal = await caches.open(cacheName)
      previous = await journal.match(cooperationKey)
      await journal.put(cooperationKey, Response.json({ attempt, expires: Date.now() + 600_000,
        tickets: participants.map(({ ticket }) => ticket), completed: {},
        // The Worker can restart between the request and the activate event.
        ...(type === 'COOPERATE_APPLY' && { pending: { attempt, deadline, clientIds: windows.map(client => client.id) } }) }))
      const final = await appWindows()
      if (Date.now() >= deadline || final.length !== windows.length || !final.every(client =>
        windows.some(original => original.id === client.id))) return { error: 'other-windows' }
      activationRequested = true
      if (type === 'COOPERATE_CLAIM') {
        await activateShell(true)
        notifyWindows(windows, { ...target, type: 'COMMIT_RELEASE' })
      } else {
        requestedActivation = true
        await self.skipWaiting()
      }
      committed = true
      return { id: shell.id }
    } finally {
      if (!committed) {
        notifyWindows(windows, { ...target, type: 'CANCEL_RELEASE' })
        if (journal && !activationRequested) {
          await (previous ? journal.put(cooperationKey, previous) : journal.delete(cooperationKey)).catch(() => {})
        }
      }
    }
  })
}

function reportProgress(event, port) {
  const message = event.data
  const report = progressWrites.then(async () => {
    const cache = await caches.open(cacheName)
    const progress = await (await cache.match(cooperationKey))?.json()
    if (!progress || message.id !== shell.id || message.attempt !== progress.attempt || Date.now() >= progress.expires
      || !progress.tickets.includes(message.ticket)) return {}
    if (message.type === 'RELEASE_REOPENED' && await cache.match(activationKey)
      && !progress.completed[message.ticket] && !Object.values(progress.completed).includes(event.source.id)) {
      progress.completed[message.ticket] = event.source.id
      await cache.put(cooperationKey, Response.json(progress))
    }
    return { completed: Object.keys(progress.completed).length, total: progress.tickets.length }
  })
  progressWrites = report.catch(() => {})
  event.waitUntil(report.then(value => port.postMessage(value), () => port.postMessage({})))
}

self.addEventListener('message', event => {
  const port = event.ports[0]
  if (!port || event.source?.type !== 'window') return
  if (event.data?.type === 'GET_RELEASE') {
    event.waitUntil((async () => {
      // A client can observe the new controller while its activate event is still running.
      await activation?.catch(() => {})
      const activated = !!(await caches.match(activationKey, { cacheName }).catch(() => undefined))
      const legacy = !activated && await caches.match(legacyRecoveryKey, { cacheName }).catch(() => undefined)
      const previousVersion = legacy && (await legacy.json().catch(() => ({}))).previousVersion
      port.postMessage({ id: shell.id, version: shell.version, activated, ...(legacy && { legacyStorage: true, previousVersion }) })
    })())
    return
  }
  if (event.data?.type === 'GET_WORKOUT_RESUME' && event.data.id === shell.id) {
    port.postMessage({ id: shell.id, format: shell.workoutResumeFormat, discard: true })
    return
  }
  const type = event.data?.type
  if (type === 'CHECK_LEGACY_RECOVERY' && event.data.id === shell.id) {
    event.waitUntil((async () => {
      if (!recoveryWindow(event.source)) return { error: 'activation' }
      const database = await compatibleDatabase(true)
      if (!workoutStorageTransition.isEarlierWorkoutStorage(database)) return { id: shell.id }
      const windows = await appWindows()
      if (windows.length !== 1 || windows[0].id !== event.source.id) return { error: 'other-windows' }
      await markLegacyRecovery()
      return { id: shell.id, legacyStorage: true }
    })().then(value => port.postMessage(value), () => port.postMessage({ error: 'activation' })))
    return
  }
  if (type === 'RELEASE_REOPENED' || type === 'RELEASE_PROGRESS') { reportProgress(event, port); return }
  if (['COOPERATE_APPLY', 'COOPERATE_CLAIM'].includes(type) && event.data.id === shell.id) {
    if (applying) { port.postMessage({ error: 'other-windows' }); return }
    applying = true
    event.waitUntil(cooperate(event.source, type).then(result => port.postMessage(result), error => {
      console.warn('Overload cooperative Worker activation failed', error.name)
      diagnostic('ACTIVATION')
      port.postMessage({ error: 'activation' })
    }).finally(() => { applying = false }))
    return
  }
  if (!['APPLY_RELEASE', 'CLAIM_RELEASE', 'CHECK_RELEASE_WINDOW'].includes(type) || event.data.id !== shell.id) return
  const resume = event.data.resumeFormat !== undefined
  const permit = event.data.discardPermit
  const alone = async () => {
    const windows = await appWindows()
    return windows.length === 1 && windows[0].id === event.source.id
  }
  const applySingle = async () => {
    const database = await compatibleDatabase()
    if (!await alone() || applying) return { error: 'other-windows' }
    if (type !== 'CHECK_RELEASE_WINDOW' && database === shell.workoutDatabaseVersion && await needsLegacyRecovery()
      && !recoveryWindow(event.source)) return { error: 'workout' }
    if (resume) {
      if (database !== shell.workoutDatabaseVersion) return { error: 'workout' }
      if (permit !== undefined) {
        if (typeof permit !== 'string' || !await askWindow(event.source, {
          type: 'DISCARD_UPDATE_WORKOUT', id: shell.id, permit, deadline: Date.now() + 3000,
        })) return { error: 'workout' }
        if (!await alone() || applying) return { error: 'other-windows' }
      }
      const verify = () => askWindow(event.source, { type: 'VERIFY_WORKOUT_RESUME', id: shell.id })
      if (!await verify()) {
        // A visibility change can queue one last checkpoint before the write fence takes effect.
        await new Promise(resolve => setTimeout(resolve, 100))
        if (!await alone() || applying) return { error: 'other-windows' }
        if (!await verify()) return { error: 'workout' }
      }
      if (!await alone() || applying) return { error: 'other-windows' }
    }
    if (type === 'CLAIM_RELEASE') await activateShell(true)
    else if (type === 'APPLY_RELEASE') {
      requestedActivation = true
      await self.skipWaiting()
    }
    return { id: shell.id }
  }
  const result = (async () => {
    if (!resume) {
      const database = await compatibleDatabase()
      if (workoutStorageTransition.isEarlierWorkoutStorage(database) && self.navigator?.locks) {
        return self.navigator.locks.request('overload.pwa.update-writes', { ifAvailable: true }, lock => lock ? applySingle() : { error: 'other-windows' })
      }
      return applySingle()
    }
    if (!self.navigator.locks || type === 'CHECK_RELEASE_WINDOW' || typeof shell.workoutResumeFormat !== 'string'
      || event.data.resumeFormat !== shell.workoutResumeFormat) return { error: 'workout' }
    if (!await alone() || applying) return { error: 'other-windows' }
    try {
      return await self.navigator.locks.request('overload.pwa.update-writes', { signal: AbortSignal.timeout(5000) }, applySingle)
    } catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') return { error: 'workout' }
      throw error
    }
  })()
  event.waitUntil(result.then(value => port.postMessage(value), error => {
    diagnostic('ACTIVATION')
    port.postMessage({ error: error.legacyStorage ? 'workout' : 'activation' })
  }))
})

async function needsLegacyRecovery() {
  return !!await caches.match(legacyRecoveryKey, { cacheName }) && !await caches.match(activationKey, { cacheName })
}

async function markLegacyRecovery() {
  const cache = await caches.open(cacheName)
  if (await cache.match(legacyRecoveryKey)) return
  const names = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
  for (const name of names.reverse()) {
    const html = await (await caches.match('/index.html', { cacheName: name }))?.text()
    const previousVersion = html?.match(/name="overload-release" content="v(\d+\.\d+\.\d+)"/)?.[1]
    if (workoutStorageTransition.isAppVersion(previousVersion)) {
      await cache.put(legacyRecoveryKey, Response.json({ previousVersion, previousCache: name }))
      return
    }
  }
  await cache.put(legacyRecoveryKey, Response.json({}))
}

async function legacyNavigation() {
  const prior = await (await caches.match(legacyRecoveryKey, { cacheName }))?.json().catch(() => ({}))
  if (prior?.previousCache?.startsWith(prefix) && workoutStorageTransition.isAppVersion(prior.previousVersion)) {
    const document = await caches.match('/index.html', { cacheName: prior.previousCache })
    if (document) {
      try {
        const response = await fetch('/api/v1/app-version', { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(5000) })
        if (!response.ok) return document
        const policy = workoutStorageTransition.readVersionPolicy(await response.json())
        if (workoutStorageTransition.updateKind(prior.previousVersion, policy) !== 'required') return document
      } catch { return document }
    }
  }
  return Response.redirect(new URL(recoveryPath, self.location.origin).href, 302)
}

async function appDocument() {
  try {
    if (await needsLegacyRecovery()) return await legacyNavigation()
    const cache = await caches.open(cacheName)
    const load = async path => {
      const saved = await cache.match(path)
      if (saved) return saved
      const response = await verifiedAsset(paths.get(path))
      await cache.put(path, response.clone())
      return response
    }
    const [document] = await Promise.all([load('/index.html'), ...shell.appFiles.map(load)])
    return document
  } catch {
    // The old controller may have lost its shell after the origin stopped serving it.
    // The same-origin recovery document runs the normal release and workout checks.
    return Response.redirect(new URL(recoveryPath, self.location.origin).href, 302)
  }
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  if (event.request.mode === 'navigate' && (url.pathname === recoveryPath || url.pathname === '/' && url.search === '?app-recovery=1')) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(async error => {
      if (!await needsLegacyRecovery()) throw error
      return (await caches.match('/index.html', { cacheName })) ?? verifiedAsset(paths.get('/index.html'))
    }))
    return
  }
  if (url.search) return
  const path = event.request.mode === 'navigate' && ['/', '/account'].includes(url.pathname) ? '/index.html' : url.pathname
  const asset = paths.get(path)
  if (!asset) {
    // After a coordinated switch an older document can still request its fingerprinted assets.
    if (event.request.mode !== 'navigate' && url.pathname.startsWith('/assets/')) event.respondWith((async () => {
      for (const name of await caches.keys()) {
        if (name === cacheName || !name.startsWith(prefix)) continue
        const response = await caches.match(url.pathname, { cacheName: name })
        if (response) return response
      }
      return fetch(event.request)
    })())
    return
  }
  if (path === '/index.html' && event.request.mode === 'navigate') event.respondWith(appDocument())
  else event.respondWith((async () => (await caches.match(path, { cacheName })) ?? verifiedAsset(asset))())
})
