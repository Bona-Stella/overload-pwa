import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'node:http'
import { gunzipSync } from 'node:zlib'
import { AuthApi } from '../src/features/auth/api.ts'
import { diagnosticQueue } from '../src/diagnostics/client.ts'
import { errorDetails, requestIssue, retryAt } from '../src/app/request-issue.ts'
import { operationalLog, reviewLifecycle } from '../scripts/review/operational-log.mjs'
import { safeRoute, upstreamRequest } from '../scripts/review/http-evidence.mjs'

test('transport retains response IDs before parsing and distinguishes cancellation from deadline', async () => {
  const requestId = randomUUID()
  const proxyRequestId = randomUUID()
  for (const [status, body, type, stage] of [
    [502, '', 'text/plain', 'body'],
    [502, 'unavailable', 'text/plain', 'body'],
    [504, '<html>timeout</html>', 'text/html', 'body'],
    [503, '{"code":"WORKOUT_DATA_UNAVAILABLE"}', 'application/json', 'http'],
    [200, '{}', 'application/json', 'dto'],
  ]) {
    const api = new AuthApi(async () => new Response(body, { status, headers: {
      'Content-Type': type, 'X-Request-ID': requestId, 'X-Overload-Review-Request': proxyRequestId,
    } }))
    await assert.rejects(api.session(), error => {
      assert.equal(error.status, status)
      assert.equal(error.requestId, requestId)
      assert.equal(error.proxyRequestId, proxyRequestId)
      assert.equal(error.stage, stage)
      return true
    })
  }
  const api = new AuthApi((_, request) => new Promise((_, reject) => {
    if (request.signal.aborted) reject(request.signal.reason)
    request.signal.addEventListener('abort', () => reject(request.signal.reason), { once: true })
  }), 15)
  await assert.rejects(api.session(AbortSignal.abort()), { stage: 'cancelled' })
  await assert.rejects(api.session(), { stage: 'timeout' })
  await assert.rejects(new AuthApi(async () => { throw new TypeError('private') }).session(), { stage: 'network' })
})

test('blank and non-JSON errors use the actual HTTP status, retry window and safe request IDs', async () => {
  const requestId = randomUUID()
  const cases = [
    [500, '', '서비스가 요청을 처리하지 못했어요.'],
    [502, '<html>private host</html>', '서비스 응답을 받아오지 못했어요.'],
    [503, 'unavailable', '서비스를 지금 이용하기 어려워요.'],
    [504, '{invalid', '서비스 응답이 늦어졌어요.'],
  ]
  for (const [status, body, title] of cases) {
    const api = new AuthApi(async () => new Response(body, { status, headers: { 'X-Request-ID': requestId, 'Retry-After': '7' } }))
    await assert.rejects(api.session(), error => {
      assert.equal(requestIssue(error, 'fallback'), title)
      assert.equal(errorDetails(title, error).requestId, requestId)
      assert.equal(error.retryAfter, 7)
      assert.equal(retryAt(error), status === 503 ? Date.parse(error.occurredAt) + 7000 : undefined)
      return true
    })
  }
  assert.equal(requestIssue({ code: 'TIMEOUT', stage: 'cancelled' }, 'fallback'), '')
  assert.equal(requestIssue({ code: 'CSRF_INVALID', status: 403 }, 'fallback'), '보안 확인이 필요해요. 로그인 상태를 다시 확인해 주세요.')
  assert.equal(requestIssue({ code: 'EMAIL_OWNERSHIP_PROOF_REQUIRED', status: 403 }, 'fallback'), '이메일 소유 확인이 필요해요.')
  assert.equal(requestIssue({ code: 'EDITOR_OWNERSHIP_LOST', status: 409 }, 'fallback'), '운동 편집 권한을 확인해 주세요.')
})

test('only a 204 publishes the same diagnostic ID after retries and storage failure', async t => {
  let time = Date.now()
  const requests = [], changes = []
  const queue = diagnosticQueue({ now: () => time, id: randomUUID, online: () => true,
    store: { getItem() { throw Error('denied') }, setItem() { throw Error('quota') }, removeItem() { throw Error('denied') } },
    send: async body => {
      requests.push(JSON.parse(body))
      return { status: requests.length === 1 ? 503 : 204 }
    },
  })
  t.after(queue.clear)
  const reference = queue.add({ event: 'client.http.failed', errorCode: 'HTTP', component: 'workout', buildVersion: '0.9.2', execution: 'browser' })
  reference.subscribe(() => changes.push(reference.receivedId()))
  await queue.flush()
  assert.equal(reference.receivedId(), undefined)
  assert.deepEqual(changes, [])
  time += 20_000
  await queue.flush()
  assert.deepEqual(requests[1], requests[0])
  assert.deepEqual(changes, [requests[0].events[0].diagnosticId])
})

test('diagnostic queue is anonymous, bounded, expires and drops terminal failure', async t => {
  let time = Date.now()
  let online = false
  let stored
  const calls = []
  const queue = diagnosticQueue({ now: () => time, id: randomUUID, online: () => online,
    store: { getItem() { return stored }, setItem(_, value) { stored = value }, removeItem() { stored = undefined } },
    send: async body => { calls.push(JSON.parse(body)); return { status: 400 } },
  })
  t.after(queue.clear)
  const event = { event: 'client.response.invalid', errorCode: 'DTO', component: 'workout', buildVersion: '0.9.1', execution: 'browser' }
  queue.add({ ...event, message: 'private' })
  assert.equal(stored, undefined)
  queue.add(event)
  queue.add(event)
  assert.equal(JSON.parse(stored).length, 1)
  for (let index = 0; index < 110; index++) queue.add({ ...event, requestId: randomUUID() })
  assert.equal(JSON.parse(stored).length, 100)
  assert.ok(Buffer.byteLength(stored) < 128 * 1024)
  time += 24 * 60 * 60 * 1000
  online = true
  await queue.flush()
  assert.equal(calls.length, 0)
  queue.add(event)
  await queue.flush()
  assert.equal(calls.length, 1)
  assert.equal(stored, undefined)
})

test('diagnostic retry keeps IDs, obeys 429, and is bounded even when storage fails', async t => {
  let time = Date.now()
  const calls = []
  const queue = diagnosticQueue({ now: () => time, id: randomUUID, online: () => true,
    store: { getItem() { throw Error('denied') }, setItem() { throw Error('quota') }, removeItem() { throw Error('denied') } },
    send: async body => {
      calls.push(JSON.parse(body))
      return { status: 429, retryAfter: 120 }
    },
  })
  t.after(queue.clear)
  queue.add({ event: 'workout.sync.failed', errorCode: 'ACK_UNKNOWN', component: 'workout', buildVersion: '0.9.1', execution: 'browser' })
  await queue.flush()
  time += 119_000
  await queue.flush()
  assert.equal(calls.length, 1)
  for (let attempt = 0; attempt < 7; attempt++) { time += 121_000; await queue.flush() }
  assert.equal(calls.length, 5)
  assert.equal(new Set(calls.map(body => body.events[0].diagnosticId)).size, 1)
})

test('process markers distinguish clean start from missing exit and bounded log rotation preserves unrelated files', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'overload-observability-'))
  t.after(async () => {
    if (resolve(directory).startsWith(resolve(tmpdir()) + '\\') || resolve(directory).startsWith(resolve(tmpdir()) + '/')) {
      await rm(directory, { recursive: true, force: true })
    }
  })
  const marker = join(directory, 'state.json')
  const first = await reviewLifecycle(join(directory, 'lifecycle'), marker, { component: 'test' })
  await first.mark('READY')
  const next = await reviewLifecycle(join(directory, 'lifecycle'), marker, { component: 'test' })
  await next.mark('EXITED')
  const records = (await Promise.all((await readdir(join(directory, 'lifecycle'))).map(name => readFile(join(directory, 'lifecycle', name), 'utf8'))))
    .flatMap(file => file.trim().split('\n').map(JSON.parse))
  assert.ok(records.some(record => record.event === 'process.previous_exit_unknown' && record.previousInstanceId === first.instanceId))
  const child = spawn(process.execPath, ['-e', 'process.stdin.resume()'])
  await once(child, 'spawn')
  const departed = once(child, 'close')
  next.write('process.stop_requested', { pid: child.pid, source: 'OPERATOR', outcome: 'REQUESTED' })
  child.stdin.end()
  const [exitCode, signal] = await departed
  next.write('process.child_exited', { pid: child.pid, exitCode, signal, outcome: 'NORMAL' })
  await next.flush()
  assert.equal(exitCode, 0)
  assert.equal(signal, null)
  await writeFile(join(directory, 'legacy.log'), 'previous evidence')
  const log = operationalLog(directory, { component: 'test', category: 'access' }, { days: 7, bytes: 1500, partBytes: 400 })
  for (let index = 0; index < 15; index++) log.write('http.test', { index })
  await log.flush()
  const names = await readdir(directory)
  assert.ok(names.some(name => name.endsWith('.jsonl.gz')))
  assert.equal(await readFile(join(directory, 'legacy.log'), 'utf8'), 'previous evidence')
  for (const name of names.filter(name => name.endsWith('.jsonl.gz'))) {
    for (const line of gunzipSync(await readFile(join(directory, name))).toString().trim().split('\n')) {
      assert.equal(JSON.parse(line).schemaVersion, 1)
    }
  }
  const failed = operationalLog(join(directory, 'legacy.log'), { component: 'test', category: 'access' }, { days: 7, bytes: 1500 })
  failed.write('test.write')
  await failed.flush()
  assert.equal(failed.pendingDrops(), 1)
})

test('proxy observes header deadline and does not record an arbitrary path or query', async t => {
  const server = createServer(() => {})
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  await assert.rejects(upstreamRequest(url, {}, req => req.end(), { headers: 30 }), {
    stage: 'HEADERS', timeout: 'HEADERS_TIMEOUT',
  })
  assert.equal(safeRoute('/api/v1/routines/private-free-text?otp=123456'), '/api/v1/routines/{id}')
  assert.equal(safeRoute('/login/oauth2/code/google?code=private'), '/oauth2/{callback}')
})

test('proxy distinguishes refused socket and response-body interruption', async t => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Length': 40 })
    response.write('partial')
    setTimeout(() => response.destroy(), 25)
  })
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const response = await upstreamRequest(url, {}, req => req.end())
  assert.equal(response.statusCode, 200)
  await assert.rejects(async () => { await Array.fromAsync(response) })
  assert.equal(response.reviewFailure.stage, 'BODY')
  await new Promise(resolveClose => server.close(resolveClose))
  await assert.rejects(upstreamRequest(url, {}, req => req.end()), error =>
    error.stage === 'CONNECT' && error.cause?.code === 'ECONNREFUSED')
})

test('operator lookup keeps drop counts when a neighboring archive is unreadable', async t => {
  const root = await mkdtemp(join(tmpdir(), 'overload-diagnose-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const gateway = join(root, 'gateway')
  const timestamp = new Date().toISOString()
  const day = timestamp.slice(0, 10)
  await mkdir(gateway)
  await writeFile(join(gateway, `events.${day}.00000.jsonl.gz`), 'invalid archive')
  await writeFile(join(gateway, `events.${day}.00001.jsonl`), JSON.stringify({
    schemaVersion: 1, timestamp, event: 'log.write.dropped', count: 25, message: 'fixture-private',
  }))
  const child = spawn(process.execPath, [resolve('scripts/review/diagnose.mjs'), '--root', root])
  const [[code], stdout, stderr] = await Promise.all([
    once(child, 'close'), Array.fromAsync(child.stdout), Array.fromAsync(child.stderr),
  ])
  assert.equal(code, 0)
  assert.match(Buffer.concat(stderr).toString(), /Skipped unreadable log archive/)
  const row = JSON.parse(Buffer.concat(stdout).toString())
  assert.equal(row.count, 25)
  assert.equal(row.message, undefined)
})
