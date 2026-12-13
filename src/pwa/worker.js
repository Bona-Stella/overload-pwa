/* Activation is requested by an idle app after it verifies this build. */
const shell = __SHELL_CONFIG__
const prefix = 'overload-static-shell-v1-'
const cacheName = prefix + shell.id
const activationKey = new URL('/?overload-activated=' + shell.id, self.location.origin).href
const publicAssets = shell.assets.filter(asset => asset.path.startsWith('/') && !asset.path.startsWith('//') && !asset.path.startsWith('/api/'))
const paths = new Map(publicAssets.map(asset => [asset.path, asset]))
let requestedActivation = false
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
  // Read the version only. Abort creation when no database exists; never migrate/write workout data.
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('overload.workout.v1')
    let absent = false
    opening.onupgradeneeded = () => { absent = true; opening.transaction.abort() }
    opening.onerror = () => absent ? resolve(0) : reject(Error('Local storage compatibility could not be checked'))
    opening.onblocked = () => reject(Error('Local storage compatibility check blocked'))
    opening.onsuccess = () => {
      const db = opening.result, version = db.version
      db.close()
      version <= 3 ? resolve(version) : reject(Error('Newer workout storage: keep the installed app'))
    }
  })
}
self.addEventListener('install', event => event.waitUntil((async () => {
  await compatibleDatabase()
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
  const superseded = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName)
  if (claim) await self.clients.claim()
  // Chromium can switch controllers even if activate.waitUntil rejects. Persist completion across Worker restarts.
  const cache = await caches.open(cacheName)
  await cache.put(activationKey, new Response(null, { status: 204 }))
  // Cleanup is best effort, after the new shell is usable. Workout IndexedDB is outside this cache namespace.
  await Promise.allSettled(superseded.map(async name => caches.delete(name)))
}
self.addEventListener('activate', event => event.waitUntil(activateShell(requestedActivation).catch(async error => {
  await diagnostic('ACTIVATION')
  throw error
})))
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
  const type = event.data?.type
  if (!['APPLY_RELEASE', 'CLAIM_RELEASE', 'CHECK_RELEASE_WINDOW'].includes(type) || event.data.id !== shell.id) return
  event.waitUntil((async () => {
    try {
      const database = await compatibleDatabase()
      if (type === 'CHECK_RELEASE_WINDOW' && database !== 0 && database !== 3) {
        port.postMessage({ error: 'activation' })
        return
      }
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (windows.length !== 1 || windows[0].id !== event.source.id) {
        port.postMessage({ error: 'other-windows' })
        return
      }
      if (type === 'CLAIM_RELEASE') await activateShell(true)
      else if (type === 'APPLY_RELEASE') {
        requestedActivation = true
        await self.skipWaiting()
      }
      port.postMessage({ id: shell.id })
    } catch {
      diagnostic('ACTIVATION')
      port.postMessage({ error: 'activation' })
    }
  })())
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.search) return
  const path = event.request.mode === 'navigate' && ['/', '/account'].includes(url.pathname) ? '/index.html' : url.pathname
  const asset = paths.get(path)
  if (!asset) return
  event.respondWith((async () => (await (await caches.open(cacheName)).match(path)) ?? verifiedAsset(asset))())
})
