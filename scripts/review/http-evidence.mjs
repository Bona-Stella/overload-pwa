import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { performance } from 'node:perf_hooks'
import { validId } from './operational-log.mjs'

export const proxyHeader = 'x-overload-review-request'
export const proxyKeyHeader = 'x-overload-proxy-key'
const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])
const fixed = new Set(`health app-version diagnostics client auth email-otp request verify logout session csrf google identity identities link unlink
account reauth reauthentication registration contact cancel devices current devices logout-all reset workout-data workout-sessions records
snapshot finish closed takeover editor active approvals abort recent-cardio recent-performance lookup routine-candidates review
weight-review weight-review-approvals routines import export archive restore settings workout-settings manufacturers preferences
training-schedule presets standard-exercises search-data catalog cardio-choices demo-video video deload-analysis policy deload-periods
deload eligibility options preview plans method completion-notice return-to-general weekly-schedule apply statistics overview
performed-exercises trend deload-record-dates growth exercises history combination-memos`.split(/\s+/))

export function safeRoute(url = '') {
  const path = url.split(/[?#]/, 1)[0]
  if (path.startsWith('/api/v1/')) {
    const segments = path.slice(8).split('/')
    if (segments.length <= 10) return '/api/v1/' + segments.map(value => fixed.has(value) ? value : '{id}').join('/')
    return '/api/v1/{unmapped}'
  }
  if (path.startsWith('/oauth2/') || path.startsWith('/login/oauth2/')) return '/oauth2/{callback}'
  if (/^\/(?:index\.html|release\.json|sw\.js|manifest\.webmanifest)?$/.test(path)) return path
  if (/^\/(?:assets|icons|startup)\/[A-Za-z0-9_.-]{1,120}\.(?:js|css|png|svg|woff2?)$/.test(path)
    || /^\/icons\/official-v\d+\/[A-Za-z0-9_.-]{1,120}\.(?:png|ico)$/.test(path)) {
    return path.slice(0, path.indexOf('/', 1)) + '/{asset}'
  }
  return '/{document}'
}

const knownErrors = new Set(['ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ENETUNREACH', 'EHOSTUNREACH',
  'ABORT_ERR', 'ERR_STREAM_PREMATURE_CLOSE', 'ERR_TLS_HANDSHAKE_TIMEOUT', 'ERR_SSL_HTTP_REQUEST'])
function errorCode(error) {
  if (error?.timeout) return error.timeout
  return knownErrors.has(error?.code) ? error.code : knownErrors.has(error?.cause?.code) ? error.cause.code : 'UNCLASSIFIED'
}

export function observeProxy(log, req, res) {
  const proxyRequestId = randomUUID()
  const method = methods.has(req.method) ? req.method : 'OTHER'
  const route = safeRoute(req.url)
  const started = performance.now()
  let upstreamProxyRequestId
  let requestId
  const fields = () => ({ proxyRequestId, upstreamProxyRequestId, requestId, method, route,
    durationMs: Math.round(performance.now() - started) })
  req.headers[proxyHeader] = proxyRequestId
  res.setHeader(proxyHeader, proxyRequestId)
  res.once('finish', () => {
    const staticFailure = /\/\{asset\}$|\/release\.json$|\/sw\.js$/.test(route) && res.statusCode >= 400
    log.write(staticFailure ? 'proxy.asset.failed' : 'proxy.response.completed',
      { ...fields(), status: res.statusCode, outcome: 'FINISHED' }, staticFailure ? 'WARN' : 'INFO')
  })
  res.once('close', () => {
    if (!res.writableFinished) log.write('proxy.downstream.closed',
      { ...fields(), status: res.headersSent ? res.statusCode : undefined,
        outcome: res.headersSent ? 'HEADERS_SENT' : 'INCOMPLETE' })
  })
  return {
    upstream(headers) {
      if (validId(headers['x-request-id'])) requestId = headers['x-request-id']
      if (validId(headers[proxyHeader])) upstreamProxyRequestId = headers[proxyHeader]
    },
    fail(error, fallback) {
      const phase = error?.stage ?? fallback
      const code = errorCode(error)
      log.write('proxy.upstream.failed', { ...fields(), errorCode: code, stage: phase,
        status: res.headersSent ? res.statusCode : undefined, outcome: res.headersSent ? 'HEADERS_SENT' : 'FAILED' }, 'WARN')
    },
  }
}

export function upstreamRequest(url, options, write, deadlines = {}) {
  const { connect = 4000, headers = 15_000, body = 15_000, total = 0 } = deadlines
  return new Promise((resolve, reject) => {
    let stage = 'CONNECT'
    let timer
    let response
    const handle = request(url, options)
    const all = total ? setTimeout(() => timedOut('TOTAL_TIMEOUT'), total) : undefined
    function timedOut(timeout = stage + '_TIMEOUT') {
      const error = Object.assign(new Error('Upstream timeout'), { stage, timeout })
      handle.destroy(error)
    }
    function setStage(value, ms) {
      stage = value
      clearTimeout(timer)
      timer = setTimeout(timedOut, ms)
    }
    function clear() { clearTimeout(timer); clearTimeout(all) }
    function failed(error) {
      clear()
      const closed = error?.message === 'V22 verified connection closed' || error?.code === 'ECONNRESET'
      const code = knownErrors.has(error?.code) ? ' (' + error.code + ')' : ''
      const wrapped = Object.assign(new Error(closed ? 'Upstream connection closed' : 'Upstream ' + stage.toLowerCase() + ' failed' + code, { cause: error }),
        { stage, timeout: error?.timeout })
      if (response) response.reviewFailure ??= wrapped
      else reject(wrapped)
    }
    setStage('CONNECT', connect)
    const connected = () => { if (stage === 'CONNECT') setStage('HEADERS', headers) }
    handle.once('socket', socket => {
      if (!socket.connecting) connected()
      else socket.once('connect', connected)
    })
    handle.once('error', failed)
    handle.once('response', incoming => {
      response = incoming
      setStage('BODY', body)
      incoming.once('error', failed)
      incoming.once('end', clear)
      incoming.once('close', clear)
      resolve(incoming)
    })
    try { write(handle) } catch (error) { handle.destroy(error) }
  })
}
