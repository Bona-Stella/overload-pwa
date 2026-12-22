import { withV22Connection } from '../tests/fixtures/v22-environment.mjs'
import { proxyKeyHeader } from './review/http-evidence.mjs'

const ipv4 = value => value.split('.').reduce((out, part) => (out << 8) | Number(part), 0) >>> 0
export function allowedAddress(address, lan) {
  const value = address?.replace(/^::ffff:/, '')
  return value === '127.0.0.1' || value === '::1' || !!lan && /^\d+\.\d+\.\d+\.\d+$/.test(value ?? '') && (ipv4(value) & ipv4(lan.netmask)) === (ipv4(lan.address) & ipv4(lan.netmask))
}
export function reviewAccountRequest(path, method, body, email) {
  if (method !== 'POST' || !['/api/v1/auth/email-otp/request', '/api/v1/auth/email-otp/verify'].includes(path)) return true
  try { return JSON.parse(body.toString()).email === email } catch { return false }
}
export function reviewAccess(evidence, origins, lan, prepareOtpRequest, developerOtp, liveEmail = false) {
  const issued = new Set()
  let requestBlockedUntil = 0, lastLoginResponse = null
  const remaining = () => Math.max(0, Math.ceil((requestBlockedUntil - Date.now()) / 1000))
  const json = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)) }
  return async (req, res, next, trace) => {
    const origin = 'http://' + req.headers.host
    if (!origins.includes(origin) || !allowedAddress(req.socket.remoteAddress, lan)) { json(res, 403, { code: 'REVIEW_LOCAL_NETWORK_ONLY' }); return }
    const path = new URL(req.url, origin).pathname
    if (path === '/__review/config') {
      json(res, 200, { email: evidence.reviewEmail, retryAfter: remaining(), lastLoginResponse, ...(prepareOtpRequest ? { immediateOtp: true } : {}) })
      return
    }
    if (path !== '/__review/otp' && !/^\/(api|oauth2)(\/|$)/.test(path)) { next(); return }
    const routineFile = req.method === 'POST' && ['/api/v1/routines/import', '/api/v1/routines/export'].includes(path)
    const sizeLimit = path === '/api/v1/diagnostics/client' ? 8192 : routineFile ? 6_000_000 : 2_097_152
    if (path === '/api/v1/diagnostics/client' && Number(req.headers['content-length']) > sizeLimit) {
      json(res, 413, { code: 'REVIEW_REQUEST_TOO_LARGE' }); return
    }
    const chunks = []; let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > sizeLimit) { json(res, 413, { code: routineFile ? 'ROUTINE_FILE_TOO_LARGE' : 'REVIEW_REQUEST_TOO_LARGE' }); return }
      chunks.push(chunk)
    }
    if (req.aborted) return
    const body = Buffer.concat(chunks)
    if (path === '/__review/otp') {
      if (req.method !== 'POST' || req.headers.origin !== origin || !req.headers['content-type']?.startsWith('application/json')) { json(res, 403, { code: 'REVIEW_DELIVERY_DENIED' }); return }
      let id
      try { id = JSON.parse(body.toString()).challengeId } catch { json(res, 400, { code: 'INVALID_REQUEST' }); return }
      if (!issued.has(id)) { json(res, 403, { code: 'REVIEW_DELIVERY_DENIED' }); return }
      await withV22Connection(evidence, 'backend'); await withV22Connection(evidence, 'control')
      if (developerOtp) {
        issued.delete(id); json(res, 200, { code: developerOtp }); return
      }
      if (evidence.reviewControlKey || [30, 31, 37, 39, 40].includes(evidence.migrations) || evidence.approvedCatalogReview?.approvedExercises === 30) {
        const delivery = await withV22Connection(evidence, 'control', async send => {
          const headers = { 'Content-Type': 'application/json' }
          if (evidence.reviewControlKey) headers['X-Review-Key'] = evidence.reviewControlKey
          const response = await send('/otp', { method: 'POST', headers }, JSON.stringify({ issuanceId: id }))
          const bytes = Buffer.concat(await Array.fromAsync(response))
          return response.statusCode === 200 ? JSON.parse(bytes.toString()) : null
        })
        if (!delivery || !/^\d{6}$/.test(delivery.code)) { json(res, 404, { code: 'REVIEW_CODE_UNAVAILABLE' }); return }
        issued.delete(id); json(res, 200, { code: delivery.code }); return
      }
      const inbox = await fetch(evidence.inboxOrigin + '/inbox', { method: 'POST', headers: { 'X-Review-Run': evidence.runId }, signal: AbortSignal.timeout(5000) })
      if (!inbox.ok) throw Error('Review delivery unavailable')
      const message = (await inbox.json()).messages.find(m => m.challengeId === id)
      if (!message) { json(res, 404, { code: 'REVIEW_CODE_UNAVAILABLE' }); return }
      issued.delete(id); json(res, 200, { code: message.code }); return
    }
    const reviewAccount = reviewAccountRequest(path, req.method, body, evidence.reviewEmail)
    if (req.headers.origin && req.headers.origin !== origin || !liveEmail && !reviewAccount) { json(res, 403, { code: 'REVIEW_ACCOUNT_ONLY' }); return }
    const requestingOtp = path === '/api/v1/auth/email-otp/request' && req.method === 'POST'
    const immediateOtp = Boolean(requestingOtp && prepareOtpRequest && req.headers['x-overload-review-otp'] === '1')
    if (immediateOtp && (req.headers.origin !== origin || !req.headers['x-csrf-token'])) { json(res, 403, { code: 'REVIEW_ACCOUNT_ONLY' }); return }
    if (requestingOtp && reviewAccount && !immediateOtp && remaining() > 0) {
      res.setHeader('Retry-After', String(remaining()))
      json(res, 429, { code: 'OTP_RATE_LIMITED' }); return
    }
    try { await withV22Connection(evidence, 'control') }
    catch (error) {
      throw Object.assign(new Error('Review control unavailable', { cause: error.cause ?? error }),
        { stage: 'CONTROL', timeout: error.timeout })
    }
    await withV22Connection(evidence, 'backend', async send => {
      if (immediateOtp) await prepareOtpRequest()
      const headers = { ...req.headers, connection: 'keep-alive' }
      delete headers[proxyKeyHeader]
      delete headers['x-overload-management-key']
      if (evidence.observabilityProxyKey) headers[proxyKeyHeader] = evidence.observabilityProxyKey
      const upstream = await send(req.url, { method: req.method, headers }, body)
      trace?.upstream(upstream.headers)
      let bytes
      try { bytes = Buffer.concat(await Array.fromAsync(upstream)) }
      catch (error) { throw upstream.reviewFailure ?? Object.assign(error, { stage: 'BODY' }) }
      if (reviewAccount && ['/api/v1/auth/email-otp/request', '/api/v1/auth/email-otp/verify'].includes(path)) {
        let code = null
        try { const value = JSON.parse(bytes.toString()); if (/^[A-Z_]{1,80}$/.test(value.code ?? '')) code = value.code } catch { /* 204 has no body. */ }
        const header = String(upstream.headers['retry-after'] ?? '')
        const retryAfter = /^\d+$/.test(header) ? Math.min(86400, Number(header)) : 0
        lastLoginResponse = { stage: path.endsWith('/request') ? 'request' : 'verify', status: upstream.statusCode, code, retryAfter,
          client: /iPhone|iPad/.test(req.headers['user-agent'] ?? '') ? 'iOS' : 'other', at: new Date().toISOString() }
        if (requestingOtp && !immediateOtp && upstream.statusCode === 429 && code === 'OTP_RATE_LIMITED' && retryAfter > 0) requestBlockedUntil = Date.now() + retryAfter * 1000
      }
      if (requestingOtp && reviewAccount && upstream.statusCode === 202) {
        const value = JSON.parse(bytes.toString())
        if (typeof value.challengeId === 'string' && (!developerOtp || value.localCode === true)) {
          issued.clear(); issued.add(value.challengeId)
        }
      }
      if (!res.destroyed) { res.writeHead(upstream.statusCode, upstream.headers); res.end(bytes) }
    })
  }
}
