import { setTimeout as delay } from 'node:timers/promises'
// Opt-in local fault injection. Successful responses originate at the verified real Backend.
import { createHash } from 'node:crypto'
import { withV22Connection } from './v22-environment.mjs'
export function pwaWriteProxy(evidence, { onSessionIssued } = {}) {
  const origin = evidence.backendOrigin
  const target = new URL(origin)
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || !target.port || target.username || target.password || target.pathname !== '/' || target.search || target.hash) throw Error('Verified loopback origin required')
  const fault = { beforeReview: false, beforeSnapshot: false, beforeFinish: null, dropSnapshot: false, dropFinish: false, beforeSettings: null, beforeRoutineImport: null, dropRoutineImport: false, beforeWorkoutReset: null, dropWorkoutReset: false, blockSettingsRead: false, beforeAccountWithdrawal: null, dropAccountWithdrawal: false, snapshotDelayMs: 0, failRecentPerformance: false }
  const records = [], settingsWrites = [], routineFiles = [], workoutResets = [], accountWithdrawals = []
  let failed = false, pendingAuthentication = 0
  async function middleware(req, res, next) {
    const url = new URL(req.url, origin), path = url.pathname
    if (url.origin !== target.origin || !/^\/(api|oauth2)(\/|$)/.test(path)) { next(); return }
    if (failed) { res.destroy(); return }
    const snapshot = req.method === 'PUT' && /^\/api\/v1\/workout-sessions\/[a-f0-9-]+\/snapshot$/.test(path)
    const review=req.method==='POST'&&/^\/api\/v1\/workout-sessions\/[a-f0-9-]+\/weight-review-approvals$/.test(path)
    const finish = req.method === 'POST' && /^\/api\/v1\/workout-sessions\/[a-f0-9-]+\/finish$/.test(path)
    const settings = req.method === 'PATCH' && path === '/api/v1/workout-settings'
    const workoutReset = req.method === 'POST' && path === '/api/v1/account/workout-reset'
    const accountWithdrawal = req.method === 'DELETE' && path === '/api/v1/account'
    const settingsRead = req.method === 'GET' && path === '/api/v1/workout-settings'
    const routineImport = req.method === 'POST' && path === '/api/v1/routines/import'
    const routineExport = req.method === 'POST' && path === '/api/v1/routines/export'
    const chunks = []; for await (const chunk of req) chunks.push(chunk)
    const body = Buffer.concat(chunks)
    let revision
    try { revision = JSON.parse(body.toString()).localRevision } catch { /* The real Backend validates the input. */ }
    const row = { method: req.method, path, revision, requestSha256: createHash('sha256').update(body).digest('hex'), bytes: body.length, forwarded: false }
    if (routineImport || routineExport) routineFiles.push(row)
    if (workoutReset) workoutResets.push(row)
    if (accountWithdrawal) accountWithdrawals.push(row)
    if (snapshot || finish || review) records.push(row)
    if (settings) settingsWrites.push({ body: JSON.parse(body.toString()), result: row })
    if(review&&fault.beforeReview){row.failure='BEFORE_UPSTREAM';res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({code:'VERIFICATION_UPSTREAM_UNAVAILABLE'}));return}
    if (snapshot && fault.beforeSnapshot) { row.failure = 'BEFORE_UPSTREAM'; res.destroy(); return }
    if (fault.failRecentPerformance && path === '/api/v1/workout-sessions/recent-performance/lookup') {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end('{"code":"VERIFICATION_UPSTREAM_UNAVAILABLE"}')
      return
    }
    if (snapshot && fault.snapshotDelayMs) {
      await delay(fault.snapshotDelayMs)
      if (res.destroyed) { row.failure = 'BEFORE_UPSTREAM_TIMEOUT'; return }
    }
    try {
      if (settings && await fault.beforeSettings?.() === 'reject') {
        row.status = 400
        res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({ code: 'INVALID_REQUEST' }))
        return
      }
      if (settingsRead && fault.blockSettingsRead || workoutReset && await fault.beforeWorkoutReset?.() === 'reject') {
        row.status = 500
        res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({ code: 'WORKOUT_DATA_WRITE_FAILED' }))
        return
      }
      if (accountWithdrawal) {
        const rejected = await fault.beforeAccountWithdrawal?.()
        if (rejected) {
          row.status = rejected.status
          res.writeHead(rejected.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          res.end(JSON.stringify({ code: rejected.code }))
          return
        }
      }
      if (finish) await fault.beforeFinish?.(path)
      if (routineImport) await fault.beforeRoutineImport?.()
      await withV22Connection(evidence, 'control')
      await withV22Connection(evidence, 'backend', async send => {
        row.forwarded = true
        // The Backend compresses JSON. The acknowledgement must stay readable here.
        const response = await send(path + url.search, { method: req.method, headers: { ...req.headers, connection: 'keep-alive', 'accept-encoding': 'identity' } }, body)
        const output = []
        for await (const chunk of response) output.push(chunk)
        const bytes = Buffer.concat(output); row.status = response.statusCode
        if (response.statusCode >= 200 && response.statusCode < 400 && onSessionIssued) {
          for (const cookie of response.headers['set-cookie'] ?? []) {
            const session = /^SESSION=([a-f0-9-]{36});/i.exec(cookie)
            if (session && /;\s*Max-Age=[1-9]\d*(?:;|$)/i.test(cookie)) onSessionIssued(session[1])
          }
        }
        if ((routineImport || routineExport) && response.statusCode >= 400) {
          try { row.code = JSON.parse(bytes.toString()).code } catch { /* Upstream did not return a JSON error. */ }
        }
        if (routineImport && response.statusCode === 201 && fault.dropRoutineImport) {
          fault.dropRoutineImport = false
          row.failure = 'AFTER_BACKEND_201'
          // A partial body models loss after response headers and avoids Chromium retrying a reused HTTP socket.
          res.writeHead(201, { 'Content-Type': 'application/json', 'Content-Length': bytes.length, 'Cache-Control': 'no-store' })
          res.write(bytes.subarray(0, 1))
          await delay(100)
          res.destroy()
          return
        }
        if (workoutReset && response.statusCode === 200 && fault.dropWorkoutReset) {
          fault.dropWorkoutReset = false
          row.failure = 'AFTER_BACKEND_200'
          res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': bytes.length, 'Cache-Control': 'no-store' })
          res.write(bytes.subarray(0, 1))
          await delay(100)
          res.destroy()
          return
        }
        if (accountWithdrawal && response.statusCode === 204 && fault.dropAccountWithdrawal) {
          fault.dropAccountWithdrawal = false
          row.failure = 'AFTER_BACKEND_204'
          // The page times out without seeing an HTTP status. Closing a reused socket can trigger a Chromium retry.
          return
        }
        if (response.statusCode === 200) {
          let ack
          try { ack = JSON.parse(bytes.toString()) } catch { /* Do not hide invalid Backend responses. */ }
          if (ack?.acceptedLocalRevision === revision && typeof ack?.duplicate === 'boolean') {
            row.ack = { duplicate: ack.duplicate, revision: ack.acceptedLocalRevision, version: ack.version, currentVersion: ack.currentVersion }
            if (snapshot && fault.dropSnapshot || finish && fault.dropFinish) { row.failure = 'AFTER_BACKEND_200'; res.destroy(); return }
          }
        }
        res.writeHead(response.statusCode, response.headers); res.end(bytes)
      })
    } catch {
      failed = true
      row.failure = 'UPSTREAM_OWNERSHIP_OR_CONNECTION'
      res.destroy()
    }
  }
  const plugin = { name: 'isolated-v22-proxy', configurePreviewServer(vite) {
    vite.middlewares.use((req, res, next) => {
      const authenticating = onSessionIssued && req.method === 'POST'
        && /^\/api\/v1\/auth\/(?:email-otp\/verify|reauth\/)/.test(req.url)
      if (authenticating) pendingAuthentication++
      void middleware(req, res, next).catch(() => { failed = true; res.destroy() }).finally(() => {
        if (authenticating) pendingAuthentication--
      })
    })
  } }
  return { fault, records, settingsWrites, routineFiles, workoutResets, accountWithdrawals, middleware, plugin,
    authenticationSettled: () => pendingAuthentication === 0,
    assertConnected() { if (failed) throw Error('V22 upstream verification or connection failed') } }
}
