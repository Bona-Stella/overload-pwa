import { randomUUID } from 'node:crypto'
import { appendFileSync, renameSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { performance } from 'node:perf_hooks'

export function reviewTrace(file: string, layer: string) {
  function write(event: string, fields = {}) {
    try {
      if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) >= 2 * 1024 * 1024) renameSync(file, file + '.1')
      appendFileSync(file, JSON.stringify({ time: new Date().toISOString(), layer, pid: process.pid, event, ...fields }) + '\n')
    } catch (error) {
      console.error(layer, 'trace write failed', (error as NodeJS.ErrnoException).code)
    }
  }
  function fields(req: IncomingMessage) {
    const path = req.url?.split('?', 1)[0]
    return { method: req.method, path: path?.startsWith('/api/') ? path : path?.startsWith('/oauth2/') ? '/oauth2/*' : shellPath(path) ?? '/(pwa)',
      requestId: req.headers['x-overload-review-request'] }
  }
  function shellPath(path?: string) {
    return path && (/^\/(?:sw\.js|release\.json|index\.html|manifest\.webmanifest)$/.test(path)
      || /^\/(?:assets|icons|startup)\/[a-zA-Z0-9_.-]+$/.test(path)
      || /^\/icons\/official-v\d+\/[a-zA-Z0-9_.-]+\.(?:png|ico)$/.test(path)) ? path : undefined
  }
  function observe(req: IncomingMessage, res: ServerResponse, fromRelay = false) {
    const incoming = req.headers['x-overload-review-request']
    const requestId = fromRelay && typeof incoming === 'string' && /^[a-f0-9-]{36}$/.test(incoming) ? incoming : randomUUID()
    req.headers['x-overload-review-request'] = requestId
    res.setHeader('x-overload-review-request', requestId)
    const started = performance.now()
    const elapsed = () => Math.round(performance.now() - started)
    const outcome = () => ({ ...fields(req), springRequestId: res.getHeader('x-request-id'), ms: elapsed() })
    res.once('finish', () => {
      const asset = shellPath(req.url?.split('?', 1)[0])
      if (asset) write('static_response', { ...outcome(), status: res.statusCode, mime: res.getHeader('content-type'), cache: res.getHeader('cache-control') })
      else if (req.url?.startsWith('/api/') || res.statusCode >= 400) write('response', { ...outcome(), status: res.statusCode })
    })
    res.once('close', () => {
      if (!res.writableFinished) write('downstream_close', { ...outcome(), status: res.headersSent ? res.statusCode : null })
    })
  }
  function failure(event: string, error: NodeJS.ErrnoException, req?: IncomingMessage) {
    write(event, { ...(req && fields(req)), type: error.name, code: error.code,
      message: error.message.split(/[\r\n]/, 1)[0].slice(0, 160) })
  }
  return { write, observe, failure }
}
