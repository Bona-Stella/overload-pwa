/* global workoutStorageTransition */
/* Activation is requested by an idle app after it verifies this build. */
const shell = __SHELL_CONFIG__
const prefix = 'overload-static-shell-v1-'
const cacheName = prefix + shell.id
const activationKey = new URL('/?overload-activated=' + shell.id, self.location.origin).href
const cooperationKey = new URL('/?overload-cooperation=' + shell.id, self.location.origin).href
const publicAssets = shell.assets.filter(asset => asset.path.startsWith('/') && !asset.path.startsWith('//') && !asset.path.startsWith('/api/'))
const paths = new Map(publicAssets.map(asset => [asset.path, asset]))
let requestedActivation = false
let applying = false
let progressWrites = Promise.resolve()
const appWindows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })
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
async function compatibleDatabase() {
  // Abort creation when no database exists. The Worker only reads existing stores.
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('overload.workout.v1')
    let absent = false, blocked = false
    opening.onupgradeneeded = () => { absent = true; opening.transaction.abort() }
    opening.onerror = () => absent ? resolve(0) : reject(Error('Local storage compatibility could not be checked'))
    opening.onblocked = () => { blocked = true; reject(Error('Local storage compatibility check blocked')) }
    opening.onsuccess = async () => {
      const db = opening.result
      try {
        if (blocked) return
        if (db.version === shell.workoutDatabaseVersion) { resolve(db.version); return }
        if (db.version === workoutStorageTransition.previousWorkoutDatabaseVersion) {
          try {
            const safe = await workoutStorageTransition.canUpgradeWorkoutStorage(db.transaction(workoutStorageTransition.workoutStores, 'readonly'))
            if (safe) { resolve(db.version); return }
          } catch { /* An unreadable v4 store also needs its existing app. */ }
          throw Object.assign(Error('Protected work in the previous workout storage'), { previousStorage: true })
        }
        throw Error('Unverified workout storage: keep the installed app')
      } catch (error) { reject(error) }
      finally { db.close() }
    }
  })
}
self.addEventListener('install', event => event.waitUntil((async () => {
  try { await compatibleDatabase() }
  catch (error) { await diagnostic('INSTALL'); throw error }
  const verified = []
  for (let index = 0; index < publicAssets.length; index += 6) {
    verified.push(...await Promise.all(publicAssets.slice(index, index + 6).map(async asset => [asset.path, await verifiedAsset(asset)])))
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
  const database = await compatibleDatabase()
  const superseded = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
  const cache = await caches.open(cacheName)
  const cooperating = !!await cache.match(cooperationKey)
  if (claim || cooperating) await self.clients.claim()
  // Chromium can switch controllers even if activate.waitUntil rejects. Persist completion across Worker restarts.
  await cache.put(activationKey, new Response(null, { status: 204 }))
  // Cleanup is best effort, after the new shell is usable. Workout IndexedDB is outside this cache namespace.
  if (!cooperating && database !== workoutStorageTransition.previousWorkoutDatabaseVersion) {
    await Promise.allSettled(superseded.map(async name => caches.delete(name)))
  }
}
self.addEventListener('activate', event => event.waitUntil(activateShell(requestedActivation).catch(async error => {
  await diagnostic('ACTIVATION')
  throw error
})))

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

async function cooperate(source, type) {
  if (!self.navigator.locks) return { error: 'other-windows' }
  return self.navigator.locks.request('overload.pwa.update-writes', { ifAvailable: true }, async lock => {
    if (!lock) return { error: 'other-windows' }
    await compatibleDatabase()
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
      journal = await caches.open(cacheName)
      previous = await journal.match(cooperationKey)
      await journal.put(cooperationKey, Response.json({ attempt, expires: Date.now() + 600_000,
        tickets: participants.map(({ ticket }) => ticket), completed: {} }))
      if (!await ready('RECHECK_RELEASE')) return { error: 'other-windows' }
      const final = await appWindows()
      if (Date.now() >= deadline || final.length !== windows.length || !final.every(client =>
        windows.some(original => original.id === client.id))) return { error: 'other-windows' }
      activationRequested = true
      if (type === 'COOPERATE_CLAIM') await activateShell(true)
      else {
        requestedActivation = true
        await self.skipWaiting()
      }
      committed = true
      notifyWindows(windows, { ...target, type: 'COMMIT_RELEASE' })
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
      const activated = !!(await caches.match(activationKey, { cacheName }).catch(() => undefined))
      port.postMessage({ id: shell.id, version: shell.version, activated })
    })())
    return
  }
  if (event.data?.type === 'GET_WORKOUT_RESUME' && event.data.id === shell.id) {
    port.postMessage({ id: shell.id, format: shell.workoutResumeFormat, discard: true })
    return
  }
  const type = event.data?.type
  if (type === 'RELEASE_REOPENED' || type === 'RELEASE_PROGRESS') { reportProgress(event, port); return }
  if (['COOPERATE_APPLY', 'COOPERATE_CLAIM'].includes(type) && event.data.id === shell.id) {
    if (applying) { port.postMessage({ error: 'other-windows' }); return }
    applying = true
    event.waitUntil(cooperate(event.source, type).then(result => port.postMessage(result), error => {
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
      if (database === workoutStorageTransition.previousWorkoutDatabaseVersion && self.navigator?.locks) {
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
    port.postMessage({ error: error.previousStorage ? 'workout' : 'activation' })
  }))
})

// If the old app acquired protected work after installation, automatic activation
// can occur when its last window closes. Retained verified shells keep that work
// accessible to the original app until the storage is safe to upgrade.
async function previousDocument() {
  const prior = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
  if (!prior.length) return undefined
  try { await compatibleDatabase() }
  catch (error) {
    if (!error.previousStorage) return undefined
    for (const name of prior.reverse()) {
      const cache = await caches.open(name)
      const marker = new URL('/?overload-activated=' + name.slice(prefix.length), self.location.origin).href
      if (await cache.match(marker)) {
        const document = await cache.match('/index.html')
        if (document && /name="overload-release" content="v0\.13\.[012]"/.test(await document.clone().text())) return document
      }
    }
  }
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.search) return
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
  event.respondWith((async () => {
    if (path === '/index.html' && event.request.mode === 'navigate') {
      const previous = await previousDocument()
      if (previous) return previous
    }
    return (await (await caches.open(cacheName)).match(path)) ?? verifiedAsset(asset)
  })())
})
