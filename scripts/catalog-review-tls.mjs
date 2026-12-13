
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createServer } from 'node:https'
import { allowedAddress } from './home-review-access.mjs'
import { operationalLog, reviewLifecycle } from './review/operational-log.mjs'
import { observeProxy, proxyHeader, proxyKeyHeader, upstreamRequest } from './review/http-evidence.mjs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { isPrivateManagementPath } from './review/management.mjs'

const ip = process.argv[2] ?? '192.168.0.3'
const localOrigin = 'https://' + ip + ':4176'
const gateway = 'http://127.0.0.1:4175'
const root = fileURLToPath(new URL('../', import.meta.url))
const buildId = createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex')
const lifecycle = await reviewLifecycle(join(root, 'logs/common-review/observability/lifecycle-tls'),
  join(root, '.local-backups/common-review/ops-tls.json'), { component: 'lan-tls', buildId })
const log = operationalLog(join(root, 'logs/common-review/observability/tls'),
  { component: 'lan-tls', category: 'access', instanceId: lifecycle.instanceId, buildId },
  { days: 7, bytes: 23 * 1024 * 1024 })
const server = createServer({
  key: readFileSync(new URL('../.local-backups/common-review/lan-tls/server-key.pem', import.meta.url)),
  cert: readFileSync(new URL('../.local-backups/common-review/lan-tls/server.pem', import.meta.url)),
}, async (req, res) => {
  const trace = observeProxy(log, req, res)
  let url
  try { url = new URL(req.url, localOrigin) }
  catch { res.writeHead(400).end(); return }
  const topLevel = req.method === 'GET' && url.pathname === '/' &&
    req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document'
  if (req.headers.host !== ip + ':4176' || url.origin !== localOrigin ||
      !allowedAddress(req.socket.remoteAddress, { address: ip, netmask: '255.255.255.0' }) ||
      url.pathname.startsWith('/__review/launcher') || isPrivateManagementPath(req.url) ||
      req.headers.origin && req.headers.origin !== localOrigin ||
      req.headers['sec-fetch-site'] === 'cross-site' && !topLevel) {
    res.writeHead(403).end()
    return
  }
  const headers = { ...req.headers, host: '127.0.0.1:4175' }
  delete headers[proxyHeader]
  delete headers[proxyKeyHeader]
  delete headers['x-overload-management-key']
  if (req.headers.origin === localOrigin) headers.origin = gateway
  for (const name of ['connection', 'keep-alive', 'upgrade', 'transfer-encoding', 'te', 'trailer']) delete headers[name]
  try {
    const incoming = await upstreamRequest(gateway + url.pathname + url.search, { method: req.method, headers, agent: false },
      upstream => {
        res.once('close', () => { if (!res.writableFinished) upstream.destroy() })
        req.pipe(upstream)
      }, { headers: 20_000, body: 20_000, total: 50_000 })
    if (res.destroyed) { incoming.destroy(); return }
    const responseHeaders = incoming.headers
    trace.upstream(responseHeaders)
    for (const name of ['connection', 'keep-alive', 'upgrade', 'transfer-encoding', 'te', 'trailer']) delete responseHeaders[name]
    if (responseHeaders['set-cookie']) {
      responseHeaders['set-cookie'] = responseHeaders['set-cookie'].map(cookie => /;\s*Secure\b/i.test(cookie) ? cookie : cookie + '; Secure')
    }
    res.writeHead(incoming.statusCode, responseHeaders)
    incoming.on('error', error => {
      if (!res.destroyed) trace.fail(incoming.reviewFailure ?? error, 'BODY')
      res.destroy()
    })
    incoming.pipe(res)
  } catch (error) {
    if (res.destroyed || req.aborted) return
    trace.fail(error, 'CONNECT')
    if (!res.headersSent) res.writeHead(502).end()
    else res.destroy()
  }
})
server.on('tlsClientError', error => {
  log.write('proxy.tls.failed', { outcome: 'FAILED', errorCode: error.code === 'ERR_TLS_HANDSHAKE_TIMEOUT'
    ? 'TLS_TIMEOUT' : 'TLS_HANDSHAKE' }, 'WARN')
})
server.on('error', async error => {
  lifecycle.write('process.start_failed', { outcome: 'FAILED', errorCode: error.code === 'EADDRINUSE' ? 'PORT_IN_USE' : 'LISTENER' }, 'ERROR')
  process.exitCode = 1
  await lifecycle.mark('EXITED')
  await lifecycle.flush()
})
let stopping = false
async function stop(signal) {
  if (stopping) return
  stopping = true
  lifecycle.write('process.stop_requested', { outcome: 'REQUESTED', source: 'SIGNAL', signal })
  await lifecycle.mark('STOP_REQUESTED')
  await new Promise((resolve) => server.close(resolve))
  lifecycle.write('process.exited', { outcome: 'NORMAL', exitCode: 0 })
  await lifecycle.mark('EXITED')
  await Promise.all([lifecycle.flush(), log.flush()])
}
process.once('SIGINT', () => { void stop('SIGINT') })
process.once('SIGTERM', () => { void stop('SIGTERM') })
server.listen(4176, ip, async () => {
  lifecycle.write('process.ready', { outcome: 'READY', listener: ip + ':4176' })
  await lifecycle.mark('READY')
  await lifecycle.flush()
})
