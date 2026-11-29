import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { approvedCatalogMedia, highRowGifPath } from '../scripts/approved-catalog-media.mjs'

async function listenForFetch(server) {
  // Fetch rejects some ports even on loopback, including ones Windows can assign with listen(0).
  for (let port = 21820; port < 21840; port++) {
    try {
      const listening = once(server, 'listening')
      server.listen(port, '127.0.0.1')
      await listening
      return port
    } catch (error) {
      if (error.code !== 'EADDRINUSE' && error.code !== 'EACCES') throw error
    }
  }
  throw new Error('No loopback port is available for the media test')
}

test('review media only forwards the exact high-row request and real session cookie to the protected upstream', async t => {
  const observed = []
  const upstream = createServer((req, res) => {
    observed.push({ path: req.url, method: req.method, cookie: req.headers.cookie })
    res.writeHead(403, { 'Cache-Control': 'no-store' }).end()
  })
  const origins = []
  t.after(() => { upstream.close(); upstream.closeAllConnections() })
  const media = approvedCatalogMedia(String(await listenForFetch(upstream)), origins)
  const proxy = createServer((req, res) => { void media(req, res) })
  t.after(() => { proxy.close(); proxy.closeAllConnections() })
  const origin = 'http://127.0.0.1:' + await listenForFetch(proxy)
  origins.push(origin)
  const headers = { Cookie: 'other=secret; SESSION=fixture; XSRF-TOKEN=fixture' }
  for (const [path, options, status] of [
    [highRowGifPath, {}, 401],
    [highRowGifPath + '?v=1', { headers }, 404],
    ['/media/exercises/v1/Other01.gif', { headers }, 404],
    [highRowGifPath, { method: 'POST', headers }, 405],
    [highRowGifPath, { headers: { ...headers, Origin: 'http://foreign.invalid' } }, 403],
    [highRowGifPath, { headers: { ...headers, 'Sec-Fetch-Site': 'cross-site' } }, 403],
  ]) {
    const response = await fetch(origin + path, options)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('cache-control'), 'no-store')
  }
  assert.deepEqual(observed, [])
  const response = await fetch(origin + highRowGifPath, { headers })
  assert.equal(response.status, 403)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(observed, [{ path: highRowGifPath, method: 'GET', cookie: 'SESSION=fixture' }])
})
