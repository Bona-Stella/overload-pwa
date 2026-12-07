
import { readFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { request } from 'node:http'
import { allowedAddress } from './home-review-access.mjs'
import { reviewTrace } from './catalog-review-trace.ts'

const trace = reviewTrace('logs/catalog-review-tls.jsonl', 'lan-tls')
const ip = process.argv[2] ?? '192.168.0.3'
const localOrigin = 'https://' + ip + ':4176'
const gateway = 'http://127.0.0.1:4175'
const server = createServer({
  key: readFileSync(new URL('../.local-backups/common-review/lan-tls/server-key.pem', import.meta.url)),
  cert: readFileSync(new URL('../.local-backups/common-review/lan-tls/server.pem', import.meta.url)),
}, (req, res) => {
  trace.observe(req, res)
  const url = new URL(req.url, localOrigin)
  const topLevel = req.method === 'GET' && url.pathname === '/' &&
    req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document'
  if (req.headers.host !== ip + ':4176' || url.origin !== localOrigin ||
      !allowedAddress(req.socket.remoteAddress, { address: ip, netmask: '255.255.255.0' }) ||
      url.pathname.startsWith('/__review/launcher') ||
      req.headers.origin && req.headers.origin !== localOrigin ||
      req.headers['sec-fetch-site'] === 'cross-site' && !topLevel) {
    res.writeHead(403).end()
    return
  }
  const headers = { ...req.headers, host: '127.0.0.1:4175' }
  if (req.headers.origin === localOrigin) headers.origin = gateway
  for (const name of ['connection', 'keep-alive', 'upgrade', 'transfer-encoding', 'te', 'trailer']) delete headers[name]
  const upstream = request(gateway + url.pathname + url.search, { method: req.method, headers, agent: false }, incoming => {
    const responseHeaders = incoming.headers
    for (const name of ['connection', 'keep-alive', 'upgrade', 'transfer-encoding', 'te', 'trailer']) delete responseHeaders[name]
    if (responseHeaders['set-cookie']) {
      responseHeaders['set-cookie'] = responseHeaders['set-cookie'].map(cookie => /;\s*Secure\b/i.test(cookie) ? cookie : cookie + '; Secure')
    }
    res.writeHead(incoming.statusCode, responseHeaders)
    incoming.on('error', error => {
      trace.failure('pwa_response_error', error, req)
      res.destroy()
    })
    incoming.pipe(res)
  })
  upstream.on('error', error => {
    if (res.destroyed || req.aborted) return
    trace.failure('pwa_connect_error', error, req)
    if (!res.headersSent) res.writeHead(502).end()
    else res.destroy()
  })
  res.on('close', () => { if (!res.writableFinished) upstream.destroy() })
  req.pipe(upstream)
})
server.on('error', error => {
  trace.failure('listener_error', error)
  process.exitCode = 1
})
server.on('close', () => trace.write('closed'))
process.once('exit', code => trace.write('process_exit', { code }))
server.listen(4176, ip, () => trace.write('listening', { port: 4176 }))
