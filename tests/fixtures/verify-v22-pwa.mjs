// Real production app and current isolated Backend via the V22 test launcher. Only the test proxy may discard genuine responses.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { launchV22Browser, waitFor } from './v22-browser.mjs'
import { workoutDatabaseVersion } from '../../src/pwa/update-write-lock.ts'

const [run, mode = 'sync', port = '3000', outDir = 'dist'] = process.argv.slice(2)
const attempt = crypto.randomUUID()
assert(['sync', 'boundaries', 'finish', 'cardio', 'restart', 'takeover', 'expiry', 'resilience'].includes(mode))
assert(/^\d+$/.test(port) && Number(port) >= 1024 && Number(port) <= 65535)
const captureEvidence = process.env.OVERLOAD_CAPTURE_V22_PWA === '1'
const d = await launchV22Browser(run, '.', { frontendPort: Number(port), workerDiagnostics: true, shortProfile: true, captureEvidence, outDir })
const { evidence: verified, proxy } = d
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const note = (name, evidence = {}) => { d.notes.push({ name, result: 'PASS', ...evidence }); console.log('PASS ' + name) }
const dbRead = `(async()=>{const name='overload.workout.v1';if(!(await indexedDB.databases()).some(x=>x.name===name))return {workouts:[],version:null};
  const db=await new Promise((r,j)=>{const q=indexedDB.open(name);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
  try{return await new Promise((r,j)=>{const tx=db.transaction(['localWorkouts','meta','sessionCopies'],'readonly');
    const m=tx.objectStore('meta').getAll(IDBKeyRange.bound(['workoutConflict'],['workoutConflict',[]])),w=tx.objectStore('localWorkouts').getAll(),p=tx.objectStore('meta').get('offlineResume'),c=tx.objectStore('sessionCopies').getAll();
    tx.oncomplete=()=>r({conflicts:m.result,workouts:w.result,permit:p.result,copies:c.result,version:db.version,fence:JSON.parse(localStorage.getItem('overload.offline.access.v1'))});tx.onabort=()=>j(tx.error)})}finally{db.close()}})()`
const saved = () => d.evaluate(dbRead)
const workout = async id => (await saved()).workouts.find(w => w.sessionId === id)
const detail = async id => { const value = await d.api('GET', '/api/v1/workout-sessions/' + id); assert.equal(value.status, 200); return value.body }
const textHas = value => d.evaluate(`document.body.innerText.includes(${JSON.stringify(value)})`)
const selector = css => d.evaluate(`!!document.querySelector(${JSON.stringify(css)})`)
const statsCount = () => d.evaluate('document.querySelectorAll(".statistics").length')
const issued = new Map()
async function login(account) {
  await waitFor(() => selector('#auth-email'), 'login UI')
  await d.input('#auth-email', `${mode}-${account}-${attempt}@example.invalid`)
  await waitFor(() => Date.now() >= (issued.get(account) ?? 0) + 61000, 'real email cooldown', 90000)
  await waitFor(() => d.evaluate('!document.getElementById("auth-email").form.querySelector("button[type=submit]").disabled'), 'normal OTP submit', 90000)
  const marker = d.requests.length; await d.click('이메일로 계속하기')
  await waitFor(() => d.requests.slice(marker).some(r => r.path.endsWith('/email-otp/request') && r.status === 202), 'OTP issuance')
  issued.set(account, Date.now())
  const challenge = await d.responseForLast('/api/v1/auth/email-otp/request')
  let message = await d.control('otp', { issuanceId: challenge.challengeId }); await d.input('#auth-code', message.code); message = null
  await d.click('인증하기'); await waitFor(() => selector('[aria-label="홈"]'), 'authenticated workspace')
  await d.passGuides()
  const session = await d.api('GET', '/api/v1/auth/session'); assert.equal(session.status, 200); return session.body
}
async function prepare(name, weightOnly = false, cardioOnly = false) {
  const routines = (await d.api('GET', '/api/v1/routines')).body
  const plan = cardioOnly
    ? { kind: 'TREADMILL', name: 'V22 PWA treadmill', standardExerciseId: verified.catalog.treadmillExerciseId, activityId: verified.catalog.treadmillActivityId }
    : { kind: 'OUTDOOR', name: 'V22 PWA cardio', standardExerciseId: verified.catalog.cardioExerciseId, activityId: verified.catalog.cardioActivityId }
  const routine = await d.api('POST', '/api/v1/routines', { id: crypto.randomUUID(), name, dataGeneration: routines.dataGeneration,
    weightPlacements: cardioOnly ? [] : [{ id: crypto.randomUUID(), standardExerciseId: weightOnly ? verified.catalog.weightExerciseId : verified.catalog.bodyweightExerciseId, manufacturerId: null, loadType: weightOnly ? 'PLATE' : 'BODYWEIGHT', setCount: 3, minReps: 2, maxReps: 4, initialWeightKg: '80' }],
    cardioPlacements: weightOnly ? [] : [{ id: crypto.randomUUID(), plan: { ...plan,
      targetSeconds: 60, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null } }],
  })
  assert.equal(routine.status, 201); return routine.body
}
async function start(routine) {
  await reload()
  await waitFor(() => selector('[aria-label="오늘의 루틴"]'), 'real home after login')
  // Home names this choice differently until a weekly schedule is set.
  await d.click(await waitFor(() => d.evaluate(`document.querySelector('[aria-label="홈"] [data-dropdown-label$="루틴 선택"]')?.dataset.dropdownLabel`),
    'routine choice on Home'), '[aria-label="홈"]')
  if (await selector('[aria-label="루틴 일정 필터"]')) await d.click('전체', '[aria-label="루틴 일정 필터"]')
  await waitFor(() => d.evaluate(`(() => {
    const button = [...document.querySelectorAll('[aria-label="선택할 루틴"] button')]
      .find(item => item.querySelector('strong')?.textContent === ${JSON.stringify(routine.name)} && !item.disabled)
    if (!button) return false
    button.click()
    return true
  })()`), 'saved routine in home chooser')
  await d.click('운동 시작', '[aria-label="홈"]')
  if (routine.weightPlacements.length) await d.click('준비운동 완료', '[data-workout-frame]')
  await d.click('운동 시작하기', '[data-workout-frame]')
  const server = (await d.api('GET', '/api/v1/workout-sessions/active')).body.session
  const cardio = server.initialPlan.cardioActivities[0]
  if (routine.cardioPlacements.length) {
    const expected = routine.cardioPlacements[0].plan
    assert.equal(cardio.plan.standardExerciseId, expected.standardExerciseId)
    assert.equal(cardio.plan.activityId, expected.activityId)
    assert.equal(server.snapshot.state.sessionExercises.find(item => item.id === cardio.sessionActivityId).standardExerciseId,
      expected.standardExerciseId)
  }
  await waitFor(async () => { const x = await saved(); return x.version === workoutDatabaseVersion && x.workouts.some(w => w.sessionId === server.id && w.schemaVersion === 2) && x.permit?.sessionId === server.id && x.fence?.allowed && x.permit.nonce === x.fence.nonce }, 'durable offline permit in the current workout store')
  return server
}
async function enterNumber(label, value, scope = '[data-swipe-current]') {
  await d.click(label, scope)
  const picker = 'dialog[open]:not(:has(dialog[open]))'
  await d.click('직접 입력', picker)
  await d.input(picker + ' input', String(value))
  await d.click('확인', picker)
}
async function setDraft(n, reps, extra) {
  if (extra !== undefined) {
    await d.click('중량 변경', '[data-swipe-current]')
    await enterNumber('변경 중량', extra, 'dialog[open]')
    await d.click('확인', 'dialog[open]')
    await waitFor(() => selector('dialog[open]').then(open => !open), 'working weight change saved')
  }
  await enterNumber(`${n}세트 이번 반복 횟수`, reps)
}
async function complete(n) {
  if (await textHas('휴식 종료')) await d.click('휴식 종료', '[data-workout-frame]')
  await waitFor(() => d.evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(`[data-swipe-current] button[aria-label="${n}세트 완료"]`)});if(!b||b.matches(':disabled')||!b.getClientRects().length)return false;b.click();return true})()`), 'set completion')
}
const reload = async () => { const before = await d.evaluate('performance.timeOrigin'); await d.send('Page.reload'); await waitFor(async () => { try { return (await d.evaluate('performance.timeOrigin')) !== before } catch { return false } }, 'new document') }
const offlineFrame = '[aria-label="오프라인 운동 이어가기"] [data-workout-frame]:not([hidden])'
async function coldResume(server) {
  assert.equal(await d.evaluate('navigator.onLine'), false)
  await waitFor(() => selector(offlineFrame), 'offline workout reopened automatically')
  const { workouts, permit, fence, version } = await saved()
  assert.equal(version, workoutDatabaseVersion)
  assert.equal(permit.sessionId, server.id)
  for (const key of ['userId', 'dataGeneration', 'editorDeviceId', 'writerEpoch']) {
    assert.equal(permit[key], server[key], key)
  }
  assert.deepEqual(fence, { userId: permit.userId, dataGeneration: permit.dataGeneration, nonce: permit.nonce, allowed: true })
  const local = workouts.find(w => w.sessionId === server.id && w.writerEpoch === server.writerEpoch)
  assert.equal(local.schemaVersion, 2)
  for (const key of ['userId', 'dataGeneration', 'editorDeviceId']) assert.equal(local[key], permit[key], key)
  assert(await selector(offlineFrame + ' [aria-label=' + JSON.stringify(server.initialPlan.routineName) + ']'))
  assert.equal(await textHas('로그인되었습니다.'), false)
  assert.equal(await selector('.statistics, .workout-online'), false)
  return local
}
async function online() {
  await d.setOffline(false)
  // The real online event may already have started reauthentication.
  await d.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/^(로그인 상태 )?다시 확인$/.test(b.textContent.trim())&&!b.disabled);b?.click()})()`)
}
const saveIssue = '[data-workout-frame]:not([hidden]) [data-workout-save-status]:is([data-workout-save-status="waiting"], [data-workout-save-status="failed"], [data-workout-save-status="recovering"], [data-workout-save-status="check"])'
const outage = label => waitFor(() => selector('.auth-recovery, ' + saveIssue), label)
async function retryWrite() {
  if (await selector('.auth-recovery')) {
    await d.click('다시 확인', '.auth-recovery')
  } else {
    const panel = '[data-workout-save-details]'
    if (!await selector(panel)) {
      await d.evaluate(`document.querySelector('[data-workout-frame]:not([hidden]) button[aria-label$="· 데이터 상태 확인"]').click()`)
    }
    await d.click('저장 결과 확인', panel)
    if (await selector(panel)) await d.click('닫기', panel)
  }
}
async function logout() {
  await d.click('설정', 'nav')
  await d.click('로그아웃'); await d.click('로그아웃', 'dialog[open]'); await waitFor(() => selector('#auth-email'), 'logout UI')
  assert.equal(await statsCount(), 0); assert.equal(await selector('[data-workout-frame], .workout-online'), false)
}
const docker = promisify(execFile)
async function queryIsolatedDatabase(sql) {
  const label = await docker('docker', ['container', 'inspect', verified.containerId, '--format', '{{index .Config.Labels "com.overload.verification.run"}}'], { windowsHide: true })
  assert.equal(label.stdout.trim(), run)
  const result = await docker('docker', ['exec', verified.containerId, 'psql', '-U', 'overload_test', '-d', verified.database, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', `BEGIN READ ONLY; ${sql}; ROLLBACK;`], { windowsHide: true })
  return JSON.parse(result.stdout.trim())
}
async function verifyDatabaseSchema() {
  const actual = await queryIsolatedDatabase(`
    SELECT json_build_object(
      'database', current_database(),
      'versions', array_agg(version ORDER BY installed_rank),
      'successful', bool_and(success),
      'videoAccess', to_regclass('public.exercise_video_access') IS NOT NULL,
      'gifAccess', to_regclass('public.exercise_gif_access') IS NOT NULL,
      'videoUsage', to_regclass('public.exercise_video_usage') IS NOT NULL,
      'calendarInitializer', to_regprocedure('public.initialize_workout_calendar(uuid,bigint)') IS NOT NULL
    ) FROM flyway_schema_history`)
  assert.deepEqual(actual, {
    database: verified.database, versions: verified.migrationVersions, successful: true,
    videoAccess: true, gifAccess: false, videoUsage: true, calendarInitializer: false,
  })
  note('Live isolated PostgreSQL matches the readiness history and schema', { flyway: actual.versions.at(-1) })
}
async function commitProof(id) {
  assert.match(id, /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/)
  const sql = `SELECT json_build_object('version',version::text,'revision',local_revision::text,'hash',last_snapshot_hash,'status',status,'endedAt',ended_at,'sets',(SELECT count(*) FROM performed_sets WHERE session_id=s.id),'cardio',(SELECT count(*) FROM cardio_results WHERE session_id=s.id),'changes',(SELECT count(*) FROM record_change_events WHERE session_id=s.id)) FROM workout_sessions s WHERE id='${id}'::uuid`
  return queryIsolatedDatabase(sql)
}
async function shellProof() {
  assert.equal(await d.evaluate('isSecureContext'), true)
  await waitFor(() => d.evaluate('(async()=>(await navigator.serviceWorker.getRegistration())?.active?.state==="activated")()'), 'SW activation')
  await reload(); await waitFor(() => d.evaluate('!!navigator.serviceWorker.controller'), 'controlled production page')
  const manifest = await d.send('Page.getAppManifest'); assert.equal(manifest.errors.length, 0)
  const install = await d.send('Page.getInstallabilityErrors')
  const expected = JSON.parse((await readFile(resolve(outDir, 'sw.js'), 'utf8')).split('\n').find(line => line.startsWith('const shell = ')).slice('const shell = '.length))
  const cached = await d.evaluate(`(async()=>{const keys=await caches.keys();const rows=[];for(const key of keys){const c=await caches.open(key);for(const req of await c.keys()){
    const url=new URL(req.url), response=await c.match(req);
    if(url.pathname==='/' && url.search==='?overload-activated=${expected.id}' && response.status===204)continue;
    const bytes=await response.arrayBuffer(), digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');rows.push({key,path:url.pathname+url.search,sha256:digest})}}return rows})()`)
  assert(cached.every(x => x.key === 'overload-static-shell-v1-' + expected.id))
  assert.deepEqual(cached.map(({ path, sha256 }) => ({ path, sha256 })).sort((a, b) => a.path.localeCompare(b.path)), expected.assets.filter(asset => !expected.optional?.includes(asset.path)).sort((a, b) => a.path.localeCompare(b.path)))
  note('Secure production SW active/controlling; Cache Storage exactly matches the hashes of the files the app needs, without the guide files', { cacheEntries: cached.length, shell: expected.id, installabilityErrors: install.installabilityErrors.length })
}

async function recoverFinish(path, closing) {
  const fixedHash = sha(closing.finish.requestJson)
  await waitFor(() => textHas('운동 기록 요약'), 'workout summary after authenticated FINISHED detail')
  const replay = await d.api('POST', path, JSON.parse(closing.finish.requestJson))
  assert.equal(replay.status, 200)
  assert.equal(replay.body.duplicate, true)
  const recovered = await waitFor(() => proxy.records.find(row => row.path === path && row.ack?.duplicate && !row.failure), 'server duplicate FINISH ACK')
  assert.equal(recovered.requestSha256, fixedHash)
  assert.equal(recovered.ack.revision, closing.finish.request.localRevision)
  await waitFor(async () => {
    const local = await workout(closing.sessionId)
    return !local || local.finish?.ack?.acceptedLocalRevision === recovered.ack.revision
      && local.serverRevision === recovered.ack.revision && local.syncState === 'CLEAN'
  }, 'local FINISH protection resolved after server confirmation')
  return recovered
}

async function reconnectWithLostFinish(path, server, intent) {
  let release
  const hold = new Promise(resolve => { release = resolve })
  proxy.fault.beforeFinish = requestPath => requestPath === path ? hold : undefined
  proxy.fault.dropFinish = true
  let row, closing
  try {
    await online()
    row = await waitFor(() => proxy.records.find(record => record.path === path && !record.forwarded),
      'durable FINISH reaches proxy before sending')
    closing = (await workout(server.id))?.finish
    assert.ok(closing?.requestJson, 'the FINISH request must be durable before it can be sent')
    assert.equal(closing.ack, undefined)
    assert.equal(closing.endedAt, intent.endedAt)
    assert.equal(closing.request.writerEpoch, server.writerEpoch)
    assert.equal(sha(closing.requestJson), row.requestSha256)
  } finally {
    proxy.fault.beforeFinish = null
    release()
  }
  await waitFor(() => row.failure === 'AFTER_BACKEND_200', 'FINISH committed before the browser lost its ACK')
  assert.equal(row.ack.duplicate, false)
  assert.equal(row.ack.revision, closing.request.localRevision)
  proxy.fault.dropFinish = false
  return { closing, lost: row }
}

async function roundedCardio() {
  await login('cardio')
  await d.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
  await d.click('설정', 'nav')
  await d.evaluate(`[...document.querySelectorAll('main button')].find(row => row.querySelector('strong')?.textContent === '편의 기능').click()`)
  await d.click('유산소 거리 자동 추정', 'main')
  await d.click('설정으로', 'main')
  await d.click('홈', 'nav')
  const routine = await prepare('B-05 유산소', false, true)
  const server = await start(routine), id = server.id
  const frame = '[data-workout-frame]:not([hidden])'
  const timer = await waitFor(async () => Object.values((await workout(id)).timers).find(t => t.runningSince), 'running cardio in IndexedDB')
  // Stop the real controller at a reproducible elapsed time without editing the draft or IndexedDB.
  const stopAt = Date.parse(timer.runningSince) + 1124
  await waitFor(() => Date.now() >= stopAt, 'timer reaches sample')
  await d.evaluate(`window.realNow = Date.now; Date.now = () => ${stopAt}`)
  try {
    await d.click('유산소 완료', frame)
    await waitFor(async () => Object.values((await workout(id)).timers).some(t => t.reviewing && t.accumulatedMs === 1124), 'review paused at 1124 ms')
  } finally {
    await d.evaluate('Date.now = window.realNow; delete window.realNow')
  }
  assert.match(await d.text('[data-swipe-current]'), /00:00:01/)
  const hasAutomaticTime = () => d.evaluate('/자동으로 잰 시간|자동 기록으로 복원/.test(document.body.innerText)')
  assert.equal(await hasAutomaticTime(), false)
  await d.click('실제 활동 시간 수정', frame)
  assert(await textHas('자동으로 잰 시간 00:00:01'))
  await d.click('시간 적용', frame)
  await enterNumber('실제 평균 속도 (km/h)', '8')
  await enterNumber('실제 경사도 (%)', '2.5')
  const actual = { timerMs: 1124, activeMs: 1000, corrected: false, distanceKm: null, averageBpm: null,
    measurement: { actualSpeedKmh: '8', distanceSource: 'CALCULATED', actualInclinePercent: '2.5' } }
  note('Review shows 1 s for the paused 1124 ms timer')
  proxy.fault.dropSnapshot = true
  await d.click('유산소 기록 확정', frame)
  const fixed = await waitFor(async () => {
    const local = await workout(id)
    return local?.pendingSnapshot?.request.snapshot.cardioResults.length && local
  }, 'sealed cardio snapshot')
  assert.deepEqual(fixed.snapshot.cardioResults[0].result, actual)
  assert.deepEqual(JSON.parse(fixed.pendingSnapshot.requestJson).snapshot.cardioResults[0].result, actual)
  note('IndexedDB and sealed snapshot agree on the automatic result')
  await outage('snapshot ACK discarded')
  proxy.fault.dropSnapshot = false
  await retryWrite()
  await waitFor(async () => (await workout(id))?.syncState === 'CLEAN', 'duplicate ACK protected by revision')
  const savedActual = { ...actual, distanceKm: '0.002222' }
  assert.deepEqual((await detail(id)).snapshot.state.cardioResults[0].result, savedActual)
  assert.match(id, /^[a-f0-9-]{36}$/)
  const db = () => queryIsolatedDatabase(`SELECT json_build_array(timer_ms,active_ms,corrected,distance,measurement->>'actualInclinePercent') FROM cardio_results WHERE session_id='${id}'::uuid`)
  assert.deepEqual(await db(), [1124, 1000, false, 0.002222, '2.5'])
  note('Spring detail and PostgreSQL match after snapshot replay')
  async function checkRecordedMetrics(surface, time = '0:01', distance = '0.002222', corrected = false) {
    const individual = surface === 'Individual completion'
    const recorded = await waitFor(() => d.evaluate(`(() => {
      const grid = [...document.querySelectorAll('[aria-label="실제 완료 기록"]')].find(item => item.getClientRects().length)
      if (!grid) return false
      const bounds = grid.getBoundingClientRect()
      return [...grid.children].map(cell => {
        const value = cell.querySelector('dd')
        const rect = cell.getBoundingClientRect()
        return { label: cell.querySelector('dt').firstChild.textContent, value: value.textContent,
          source: cell.querySelector('dd + dd')?.textContent ?? null,
          modified: value.firstElementChild.dataset.numericValue === 'modified',
          column: Math.round(2 * (rect.left - bounds.left) / bounds.width),
          halfWidth: Math.abs(rect.width * 2 - bounds.width) < 1,
          vertical: parseFloat(getComputedStyle(cell).borderInlineStartWidth),
          horizontal: Math.abs(parseFloat(getComputedStyle(cell, '::before').inlineSize) - bounds.width) < 1 }
      })
    })()`), surface)
    assert.deepEqual(recorded.map(cell => [cell.label, cell.value, cell.source, cell.modified]), [
      ['실제 활동 시간', time, null, corrected], ['실제 거리', `${distance} km`, null, false],
      ['평균 속도', '8.0 km/h', null, false], ['평균 심박수', '—', null, false], ['실제 경사도', '2.5 %', null, false],
    ], surface)
    if (individual) {
      assert.deepEqual(recorded.map(cell => [cell.column, cell.halfWidth, cell.vertical, cell.horizontal]), [
        [0, true, 0, false], [1, true, 1, false], [0, true, 0, true], [1, true, 1, false], [0, true, 0, true],
      ], surface)
    } else {
      assert.ok(recorded.every(cell => cell.vertical === 0 && !cell.horizontal), surface)
    }
    assert.equal(await hasAutomaticTime(), false, surface)
    note(`${surface}: displayed metrics, calculated distance, correction state and layout match`)
  }
  await checkRecordedMetrics('Individual completion')
  let finish
  proxy.fault.beforeFinish = async () => { finish = (await workout(id)).finish.requestJson }
  await d.click('운동 종료 및 요약', frame)
  await waitFor(() => textHas('운동 기록 요약'), 'server finish summary')
  proxy.fault.beforeFinish = null
  assert.deepEqual(JSON.parse(finish).snapshot.cardioResults[0].result, fixed.snapshot.cardioResults[0].result)
  assert.equal((await d.api('POST', '/api/v1/workout-sessions/' + id + '/finish', JSON.parse(finish))).body.duplicate, true)
  note('Sealed and replayed FINISH retains the result')
  await checkRecordedMetrics('Finish summary')
  await reload()
  await d.click('홈으로', 'main')
  await d.click('기록', 'nav')
  await waitFor(() => d.evaluate(`(() => { const button = [...document.querySelectorAll('button[data-session-id="${id}"]')].find(b => b.getClientRects().length); if (button) button.click(); return !!button })()`), 'open finished cardio from History')
  await checkRecordedMetrics('History detail')
  async function openWheel() {
    await d.click('운동 기록 메뉴')
    await d.click('기록 정정')
    await d.evaluate(`document.querySelector('[aria-label="유산소 수행"] button[aria-expanded="false"]').click()`)
    assert.equal(await hasAutomaticTime(), false)
    await d.click('실제 활동 시간 편집')
    assert(await textHas('자동으로 잰 시간 00:00:01'))
  }
  await openWheel()
  await enterNumber('실제 활동 초', '2', '[aria-label="수행 정정"]')
  await d.click('변경사항 저장')
  await waitFor(async () => (await detail(id)).snapshot.state.cardioResults[0].result.activeMs === 2000, 'manual time saved')
  assert.deepEqual(await db(), [1124, 2000, true, 0.004444, '2.5'])
  await checkRecordedMetrics('History detail after correction', '0:02', '0.004444', true)
  await openWheel()
  await d.click('자동 기록으로 복원')
  await d.click('변경사항 저장')
  await waitFor(async () => !(await detail(id)).snapshot.state.cardioResults[0].result.corrected, 'rounded automatic time restored')
  assert.deepEqual(await db(), [1124, 1000, false, 0.002222, '2.5'])
  await checkRecordedMetrics('History detail after automatic restore')
  note('1124 ms timer, 1 s review, IndexedDB, fixed snapshot/FINISH replay, database, history, correction and restore')
}

async function synchronization() {
  const a = await login('a')
  await d.click('설정', 'nav')
  await d.evaluate(`[...document.querySelectorAll('main button')].find(row => row.querySelector('strong')?.textContent === '편의 기능').click()`)
  await d.click('유산소 거리 자동 추정', 'main')
  assert(await selector('[aria-label="유산소 거리 자동 추정"][aria-checked="true"]'))
  await d.click('설정으로', 'main')
  await d.click('홈', 'nav')
  const routine = await prepare('V22 offline A'), server = await start(routine), id = server.id
  const repsButton = '[data-swipe-current] button[aria-label="1세트 이번 반복 횟수"]'
  await shellProof(); await waitFor(() => selector(repsButton + ':enabled'), 'reloaded editor')
  const firstTab = await d.openSecondTab()
  await d.click('운동 이어가기', '[aria-label="홈"]')
  await waitFor(() => selector(repsButton + ':disabled'), 'same-profile second tab editor is disabled')
  await d.closeTabAndSelect(firstTab); assert.equal(await selector(repsButton + ':enabled'), true)
  note('Second Chrome tab is read-only while first owns the editor lock')
  const baseline = await commitProof(id)
  const firstAttempt = proxy.records.length
  proxy.fault.beforeSnapshot = true
  await setDraft(1, 2, '5.123456'); await complete(1)
  const fixed = await waitFor(async () => (await workout(id))?.pendingSnapshot, 'frozen snapshot')
  await waitFor(() => proxy.records.some(r => r.failure === 'BEFORE_UPSTREAM'), 'request blocked before upstream')
  await outage('retryable connection failure')
  assert.deepEqual(await commitProof(id), baseline)
  assert(proxy.records.filter(r => r.failure === 'BEFORE_UPSTREAM').every(r => !r.forwarded && r.requestSha256 === sha(fixed.requestJson)))
  note('Before-upstream network failure leaves committed DB unchanged and retains frozen JSON', { revision: fixed.request.localRevision, requestSha256: sha(fixed.requestJson) })
  proxy.fault.beforeSnapshot = false; proxy.fault.dropSnapshot = true
  const snapPath = '/api/v1/workout-sessions/' + id + '/snapshot'
  await retryWrite()
  await waitFor(() => proxy.records.some(r => r.path === snapPath && r.failure === 'AFTER_BACKEND_200' && r.ack.duplicate === false), 'server committed snapshot before ACK loss')
  await outage('snapshot ACK loss recognized')
  const accepted = await commitProof(id); assert.equal(accepted.sets, 1); assert.equal(accepted.revision, fixed.request.localRevision); assert.match(accepted.hash, /^[a-f0-9]{64}$/)
  assert.equal((await workout(id)).pendingSnapshot.requestJson, fixed.requestJson)
  const retryMark = proxy.records.length; await retryWrite()
  await waitFor(() => proxy.records.slice(retryMark).some(r => r.path === snapPath && r.ack?.duplicate && r.failure === 'AFTER_BACKEND_200'), 'real duplicate ACK also discarded')
  await outage('uncertain request preserved')
  assert.deepEqual(await commitProof(id), accepted)
  assert(proxy.records.slice(firstAttempt).filter(r => r.path === snapPath).every(r => r.requestSha256 === sha(fixed.requestJson)))
  note('Snapshot ACK lost after actual commit; same wire bytes and canonical DB hash, revision, version, and rows across retries', { committed: accepted, requestSha256: sha(fixed.requestJson) })
  await d.setOffline(true); assert.equal(await d.evaluate('navigator.onLine'), false)
  assert.equal(await d.evaluate('fetch("/api/v1/auth/session",{cache:"no-store"}).then(()=>false,()=>true)'), true)
  await setDraft(2, 3, '0'); await complete(2)
  await waitFor(async () => (await workout(id)).snapshot.performedSets.length === 2, 'offline second set committed locally')
  await setDraft(3, 4)
  await waitFor(async () => Object.values((await workout(id)).drafts).some(v => v.reps === '4'), 'offline draft committed')
  const beforeRestart = await workout(id), beforeWrites = proxy.records.length
  assert.equal(beforeRestart.pendingSnapshot.requestJson, fixed.requestJson); assert.deepEqual(await commitProof(id), accepted)
  await reload(); await coldResume(server)
  assert.equal((await d.text('[data-swipe-current] button[aria-label="3세트 이번 반복 횟수"]')).replace(/\s+/g, ''), '4회')
  await d.restartBrowser(); await coldResume(server)
  assert.equal(new Set(d.browserPids).size, 2)
  const reopened = await workout(id)
  // Foreground checkpoints may advance on reopen. The requests and exercise facts are immutable.
  const withoutCheckpoints = value => ({
    ...value, clock: undefined, editVersion: undefined,
    snapshot: { ...value.snapshot, timeline: undefined, weightTiming: undefined },
  })
  assert.deepEqual(withoutCheckpoints(reopened), withoutCheckpoints(beforeRestart))
  assert(BigInt(reopened.editVersion) >= BigInt(beforeRestart.editVersion))
  assert.equal(proxy.records.length, beforeWrites)
  note('Offline cached shell, reload and full Chrome restart automatically restore the workout', { revision: beforeRestart.localRevision, frozenSha256: sha(fixed.requestJson) })
  await complete(3); await waitFor(async () => (await workout(id)).snapshot.performedSets.length === 3, 'third set committed offline')
  await d.click('다음 종목으로', '[data-workout-frame]')
  await d.click('운동 시작하기', '[data-workout-frame]')
  const timer = await waitFor(async () => Object.values((await workout(id)).timers).find(t => t.runningSince), 'durable offline timer')
  await d.restartBrowser(); await coldResume(server)
  assert.deepEqual(Object.values((await workout(id)).timers).find(t => t.runningSince), timer)
  await d.click('유산소 완료', '[data-workout-frame]')
  await d.click('실제 활동 시간 수정', '[data-swipe-current]')
  await enterNumber('실제 활동 분', '1')
  await enterNumber('실제 활동 초', '0')
  await d.click('시간 적용', '[data-swipe-current]')
  await enterNumber('실제 평균 속도 (km/h)', '7.2')
  await d.click('유산소 기록 확정', '[data-workout-frame]')
  const local = await waitFor(async () => { const w = await workout(id); return w?.snapshot.cardioResults.length === 1 && w }, 'offline cardio result committed locally')
  const byOrdinal = local.snapshot.performedSets.slice().sort((x, y) => x.ordinal - y.ordinal)
  assert.equal(byOrdinal[0].bodyweightLoad.additionalWeightKg, '5.123456')
  assert.equal(byOrdinal[1].bodyweightLoad.additionalWeightKg, '0')
  assert.equal(byOrdinal[2].bodyweightLoad.additionalWeightKg, '0')
  const localCardio = local.snapshot.cardioResults[0].result
  assert.equal(localCardio.activeMs, 60000)
  assert.equal(localCardio.distanceKm, null)
  assert.equal(localCardio.measurement.actualSpeedKmh, '7.2')
  assert.equal(localCardio.measurement.distanceSource, 'CALCULATED')
  assert.equal(local.pendingSnapshot.requestJson, fixed.requestJson); assert.equal(proxy.records.length, beforeWrites)
  note('Offline set zero and precision, cardio timer restart and calculated distance preserve the confirmed facts')
  proxy.fault.dropSnapshot = false; await online()
  await waitFor(async () => { const w = await workout(id); return w?.syncState === 'CLEAN' && !w.pendingSnapshot && w.serverRevision === local.localRevision }, 'all snapshot ACKs committed locally')
  const synced = await workout(id), stored = await detail(id)
  assert.equal(synced.lastAck.acceptedLocalRevision, local.localRevision)
  assert(Object.values(synced.presence).every(p => p === 'SERVER_CONFIRMED'))
  assert.deepEqual(stored.initialPlan, server.initialPlan); assert.equal(stored.snapshot.state.performedSets.length, 3); assert.equal(stored.snapshot.state.cardioResults.length, 1)
  assert.deepEqual(stored.snapshot.state.performedSets.map(s => s.id).sort(), byOrdinal.map(s => s.id).sort())
  assert.equal(stored.snapshot.state.cardioResults[0].id, local.snapshot.cardioResults[0].id)
  assert.deepEqual(stored.snapshot.state.cardioResults[0].result, { ...localCardio, distanceKm: '0.12' })
  assert(proxy.records.some(r => r.path === snapPath && r.requestSha256 === sha(fixed.requestJson) && r.ack?.duplicate === true && !r.failure))
  const snapshotCount = proxy.records.length
  await waitFor(() => selector('[data-workout-save-status="saved"]'), 'clean UI')
  assert.equal(proxy.records.length, snapshotCount)
  note('Reconnect replays exact frozen snapshot, saves new revision once, clears pending state and stops writes', { committed: await commitProof(id) })
  const invalidCsrf = await d.api('PUT', snapPath, fixed.request, false); assert.equal(invalidCsrf.status, 403)
  const wrongGeneration = await d.api('PUT', snapPath, { ...fixed.request, dataGeneration: String(BigInt(server.dataGeneration) + 1n) }); assert.equal(wrongGeneration.status, 409); assert.equal(wrongGeneration.body.code, 'DATA_GENERATION_MISMATCH')
  note('Real authenticated API rejects missing CSRF and wrong generation')
  await d.setOffline(true); await d.click('운동 종료 및 요약', '[data-workout-frame]')
  const intent = await waitFor(async () => (await workout(id)).finish, 'offline FINISH intent'); assert.equal(intent.requestJson, undefined)
  await d.restartBrowser()
  assert.deepEqual((await coldResume(server)).finish, intent)
  const finishPath = '/api/v1/workout-sessions/' + id + '/finish'
  const { closing, lost } = await reconnectWithLostFinish(finishPath, server, intent)
  const closedProof = await commitProof(id)
  assert.equal(closedProof.status, 'FINISHED'); assert.equal(closedProof.sets, 3); assert.equal(closedProof.cardio, 1)
  const fixedFinish = lost.requestSha256
  await recoverFinish(finishPath, { sessionId: id, finish: closing })
  assert.deepEqual(await commitProof(id), closedProof)
  assert(proxy.records.filter(r => r.path === finishPath).every(r => r.requestSha256 === fixedFinish))
  const finalWrites = proxy.records.length
  await reload()
  await d.click('홈으로', 'main')
  await d.click('기록', 'nav')
  await waitFor(() => textHas('이번 주 요약'), 'visible statistics after FINISH reload')
  assert.equal(proxy.records.length, finalWrites)
  note('Offline FINISH intent survives restart; real commit then lost ACK, exact duplicate replay, immutable DB and final local ACK', { committed: closedProof, requestSha256: fixedFinish })
  const fromDate = server.workoutDate
  const toDateExclusive = new Date(Date.parse(fromDate + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)
  const overview = await d.api('GET', '/api/v1/statistics/overview?' + new URLSearchParams({ fromDate, toDateExclusive }))
  assert.equal(overview.status, 200)
  const stats = overview.body.statistics
  assert.equal(stats.summary.completedSets, '3')
  const muscles = overview.body.actualGroups.byDimension.muscles.filter(muscle => muscle.participatingSets !== '0')
  assert.deepEqual(muscles.map(muscle => [muscle.groupCode, muscle.participatingSets]).sort(), [['ARMS', '3'], ['CHEST', '3']])
  assert.equal(muscles.find(muscle => muscle.groupCode === 'ARMS').contributionSets, '1.5')
  await d.click('주간 근육 통계', '.statistics')
  await d.click('근육별', '[aria-label="분석 기준"]')
  await waitFor(() => d.evaluate(`[...document.querySelectorAll('.analysis-row')].some(row =>
    row.querySelector('strong')?.textContent === 'V22 synthetic secondary' &&
    row.querySelector('[title="참여 3세트"]')?.textContent.startsWith('1.5 /'))`), 'separate exact contribution and actual count')
  note('Real Backend and PWA show secondary 1.5 contribution and three actual completed sets separately')
  assert.equal(a.userId, stored.userId)
  // Explicit clearing is an online closed-record operation, never an offline edit.
  const sealed = await detail(id), cardio = sealed.snapshot.state.cardioResults[0], weight = sealed.snapshot.state.performedSets.find(s => s.ordinal === 1)
  const base = { dataGeneration: sealed.dataGeneration, expectedVersion: sealed.version, setCorrections: [], cardioCorrections: [], deletedPerformedSetIds: [], deletedCardioResultIds: [] }
  const correction = { id: cardio.id, averageBpm: 120 }
  const partial = await d.api('PATCH', '/api/v1/workout-sessions/' + id + '/records', {
    ...base, cardioCorrections: [correction], setCorrections: [{ id: weight.id, weightKg: weight.weightKg, reps: weight.reps + 1 }],
  })
  assert.equal(partial.status, 200)
  const partiallyEdited = (await detail(id)).snapshot.state
  assert.deepEqual(partiallyEdited.cardioResults[0].result.measurement, cardio.result.measurement)
  assert.equal(partiallyEdited.cardioResults[0].result.distanceKm, cardio.result.distanceKm)
  // The service does not collect heart rate, so a sent value is dropped.
  assert.equal(partiallyEdited.cardioResults[0].result.averageBpm, null)
  const partiallyEditedSet = partiallyEdited.performedSets.find(s => s.id === weight.id)
  assert.equal(partiallyEditedSet.reps, weight.reps + 1)
  assert.deepEqual(partiallyEditedSet.bodyweightLoad, weight.bodyweightLoad)
  const removed = await d.api('PATCH', '/api/v1/workout-sessions/' + id + '/records', { ...base, expectedVersion: partial.body.version,
    cardioCorrections: [{ id: cardio.id, distanceKm: null, measurement: { actualSpeedKmh: null, distanceSource: null } }],
  })
  assert.equal(removed.status, 200)
  // Current BODYWEIGHT corrections require a numeric additional weight, including zero.
  const invalidClear = await d.api('PATCH', '/api/v1/workout-sessions/' + id + '/records', { ...base, expectedVersion: removed.body.version,
    setCorrections: [{ id: weight.id, weightKg: weight.weightKg, reps: weight.reps, bodyweightLoad: { additionalWeightKg: null } }],
  })
  assert.equal(invalidClear.status, 400)
  const edited = await detail(id)
  assert.equal(edited.version, removed.body.version)
  assert.deepEqual(edited.snapshot.state.performedSets.find(s => s.id === weight.id), partiallyEditedSet)
  assert.deepEqual(edited.snapshot.state.cardioResults[0].result.measurement, { actualSpeedKmh: null, distanceSource: null, actualInclinePercent: null })
  assert.equal(edited.snapshot.state.cardioResults[0].result.distanceKm, null)
  assert.deepEqual(edited.initialPlan, sealed.initialPlan); assert.deepEqual(edited.completionAssessment, sealed.completionAssessment)
  assert.equal((await commitProof(id)).hash, closedProof.hash)
  note('Online closed-record API preserves omitted cardio measurement and stores explicit null clearing without rewriting sealed FINISH', { kind: 'BROWSER_API' })
}

async function boundaries() {
  const a = await login('a'), routine = await prepare('V22 private offline A'), server = await start(routine), id = server.id
  await shellProof()
  await waitFor(() => selector('[data-swipe-current] button[aria-label="1세트 이번 반복 횟수"]:enabled'), 'A editor')
  proxy.fault.beforeSnapshot = true
  await setDraft(1, 2, '0'); await complete(1)
  const frozen = await waitFor(async () => (await workout(id)).pendingSnapshot, 'A fixed request before send')
  await outage('A connection failed before upstream'); proxy.fault.beforeSnapshot = false
  await d.setOffline(true); assert.equal(await textHas('온라인으로 운동 시작'), false)
  await setDraft(2, 3); await complete(2)
  const original = await waitFor(async () => { const w = await workout(id); return w.snapshot.performedSets.length === 2 && w }, 'offline A record')
  assert.equal(original.syncState, 'UNKNOWN'); assert.equal(original.pendingSnapshot.requestJson, frozen.requestJson); assert.equal((await commitProof(id)).sets, 0)
  assert((await d.control('expire-session', { userId: a.userId })).expired > 0)
  const boundaryMark = proxy.records.length; await online(); await reload()
  await waitFor(async () => await selector('#auth-email') && !(await saved()).permit, 'revoked offline permit on real 401')
  assert.equal((await d.api('GET', '/api/v1/auth/session')).status, 401)
  assert.equal(proxy.records.length, boundaryMark); assert.equal((await commitProof(id)).sets, 0)
  await d.setOffline(true); await d.restartBrowser(); await waitFor(() => textHas('연결을 확인해 주세요'), 'expired offline cold start')
  assert.equal(await selector('[data-workout-frame], .workout-online'), false)
  assert.equal(await textHas(routine.name), false); assert.equal(await statsCount(), 0)
  assert.equal(proxy.records.length, boundaryMark)
  assert.equal(JSON.stringify(await workout(id)), JSON.stringify(original))
  assert.equal((await saved()).fence.allowed, false)
  note('Offline expiry then real 401 revokes cold access without sending or erasing A fixed request or newer offline facts')
  await online(); await waitFor(() => selector('#auth-email'), 'anonymous after reconnect')
  const b = await login('b'); assert.notEqual(b.userId, a.userId)
  await d.click('기록', 'nav')
  await waitFor(() => textHas('이번 주 요약'), 'B statistics'); assert.equal(await statsCount(), 1); assert.equal(await textHas(routine.name), false)
  assert.equal(await selector('[data-workout-frame]'), false); assert.equal((await d.api('GET', '/api/v1/workout-sessions/' + id)).status, 404)
  assert.equal(proxy.records.length, boundaryMark); assert.equal(JSON.stringify(await workout(id)), JSON.stringify(original))
  await logout(); assert.equal(await statsCount(), 0); assert(!(await saved()).permit)
  note('B does not see, retag, or transmit A local work; logout clears protected DOM and permit')
  await login('a'); await waitFor(async () => (await workout(id)).syncState === 'CLEAN' && (await detail(id)).snapshot.state.performedSets.length === 2, 'only A resumes and syncs own records')
  assert.deepEqual((await detail(id)).snapshot.state.performedSets.map(s => s.id).sort(), original.snapshot.performedSets.map(s => s.id).sort())
  assert(proxy.records.slice(boundaryMark).some(r => r.status === 200 && r.requestSha256 === sha(frozen.requestJson)))
  note('Same-account reauthentication verifies namespace before replaying exact fixed A bytes and original UUIDs', { requestSha256: sha(frozen.requestJson) })
  await d.click('운동 이어가기', '[aria-label="홈"]')
  proxy.fault.beforeSnapshot = true
  await setDraft(3, 4)
  await complete(3)
  const stale = await waitFor(async () => {
    const local = await workout(id)
    return local?.snapshot.performedSets.length === 3 && local.pendingSnapshot
  }, 'third set and frozen request while A is still the editor')
  await outage('third set preserved after blocked send')
  assert.equal(stale.request.writerEpoch, server.writerEpoch)
  assert.equal((await commitProof(id)).sets, 2)
  const editorDeviceId = crypto.randomUUID()
  const takeover = await d.api('POST', '/api/v1/workout-sessions/' + id + '/takeover', { dataGeneration: server.dataGeneration, editorDeviceId, expectedWriterEpoch: server.writerEpoch })
  assert.equal(takeover.status, 200)
  const takeoverMark = proxy.records.length
  const path = '/api/v1/workout-sessions/' + id + '/snapshot'
  proxy.fault.beforeSnapshot = false
  const rejected = await d.api('PUT', path, JSON.parse(stale.requestJson))
  assert.equal(rejected.status, 409)
  assert(proxy.records.slice(takeoverMark).some(r => r.path === path && r.status === 409 && r.requestSha256 === sha(stale.requestJson)))
  await reload()
  await waitFor(async () => !(await workout(id)), 'discard invalid local source after confirmed ownership loss')
  assert.equal(await selector('[data-workout-frame]:not([hidden]) [data-swipe-current] button[aria-label="3세트 완료"]:enabled'), false)
  assert(!proxy.records.slice(takeoverMark).some(r => r.path === path && r.ack))
  const current = await detail(id)
  assert.equal(current.editorDeviceId, editorDeviceId)
  assert.equal(current.writerEpoch, String(BigInt(server.writerEpoch) + 1n))
  assert.deepEqual(current.snapshot.state.performedSets.map(s => s.id).sort(), original.snapshot.performedSets.map(s => s.id).sort())
  const proof = await commitProof(id); assert.equal(proof.sets, 2); assert.equal(proof.revision, '0')
  note('Actual server takeover rejects old writer 409 and discards invalid local authority without merging facts', { committed: proof })
}

async function finishRecovery() {
  await login('a')
  const routine = await prepare('Offline FINISH recovery', true)
  const server = await start(routine), id = server.id
  await shellProof()
  const increaseReps = async ordinal => {
    await d.click(`${ordinal}세트 이번 반복 횟수 증가`, '[data-swipe-current]')
    const reps = await d.evaluate(`Number.parseInt(document.querySelector('[data-swipe-current] button[aria-label="${ordinal}세트 이번 반복 횟수"]').textContent, 10)`)
    assert.ok(reps > 0)
    return reps
  }
  const firstReps = await increaseReps(1)
  await complete(1)
  const onlineSet = await waitFor(async () => {
    const local = await workout(id)
    return local?.lastAck?.acceptedLocalRevision === local?.localRevision && local?.snapshot.performedSets[0]
  }, 'online set and snapshot ACK')
  assert.equal(onlineSet.reps, firstReps)
  assert.equal((await commitProof(id)).sets, 1)

  await d.setOffline(true)
  assert.equal(await d.evaluate('navigator.onLine'), false)
  await d.click('휴식 종료', '[data-workout-frame]')
  const secondReps = await increaseReps(2)
  await complete(2)
  const localSets = await waitFor(async () => {
    const local = await workout(id)
    return local?.snapshot.performedSets.length === 2 && local.snapshot.performedSets
  }, 'second set preserved in IndexedDB while offline')
  assert.equal(localSets[0].id, onlineSet.id)
  assert.equal(localSets[1].reps, secondReps)
  await d.click('운동 종료', '[data-workout-frame]')
  await d.click('운동 종료', 'dialog[open]')
  const intention = await waitFor(async () => (await workout(id))?.finish, 'durable offline FINISH intent')
  assert.equal(intention.ack, undefined)
  assert.equal((await commitProof(id)).status, 'ACTIVE')
  await reload()
  assert.deepEqual((await coldResume(server)).finish, intention)
  note('Offline set and FINISH intent survived a reload of the installed shell without a server completion')

  const path = '/api/v1/workout-sessions/' + id + '/finish'
  const { closing, lost } = await reconnectWithLostFinish(path, server, intention)
  const committed = await commitProof(id)
  assert.equal(committed.status, 'FINISHED')
  assert.equal(committed.sets, 2)
  const recovered = await recoverFinish(path, { sessionId: id, finish: closing })
  assert.equal(recovered.requestSha256, lost.requestSha256)
  assert.equal(recovered.ack.revision, lost.ack.revision)
  assert.deepEqual(await commitProof(id), committed)
  const setFacts = sets => sets.map(({ id, ordinal, reps, weightKg }) => [id, ordinal, reps, weightKg]).sort()
  assert.deepEqual(setFacts((await detail(id)).snapshot.state.performedSets), setFacts(localSets))
  assert(localSets.every(set => !('bodyweightLoad' in set)))
  note('Server FINISHED detail resolved local protection, and replay of the exact bytes received the same revision without another write')
  await reload()
  await d.click('홈으로', 'main')
  await waitFor(() => d.evaluate(`document.querySelector('[aria-label="최근 운동"]')?.innerText.includes(${JSON.stringify(routine.name)})`), 'finished record visible on Home')
  assert.equal(await textHas('운동 이어가기'), false)
  await d.click('기록', 'nav')
  await waitFor(() => d.evaluate(`(() => {
    const record = [...document.querySelectorAll('[aria-label="최근 7일 운동 기록"] button[data-session-id="${id}"]')]
      .find(button => button.getClientRects().length > 0);
    if (!record) return false;
    record.click(); return true;
  })()`), 'finished record visible in History')
  await waitFor(() => textHas('운동 기록 상세'), 'same finished record opens from History')
  assert.deepEqual(await commitProof(id), committed)
  note('FINISH replay used the same bytes, writer epoch and revision; ACK, two original sets, Home and History agreed')
}

async function offlineFinishRestart() {
  await login('restart')
  const { dataGeneration } = (await d.api('GET', '/api/v1/routines')).body
  const routine = await d.api('POST', '/api/v1/routines', {
    id: crypto.randomUUID(), name: '오프라인 저장 검증', dataGeneration,
    weightPlacements: Array.from({ length: 2 }, () => ({ id: crypto.randomUUID(), standardExerciseId: verified.catalog.weightExerciseId,
      manufacturerId: null, loadType: 'PLATE', setCount: 2, minReps: 2, maxReps: 8, initialWeightKg: '20' })),
    cardioPlacements: [],
  })
  assert.equal(routine.status, 201)
  const server = await start(routine.body), id = server.id
  await shellProof()
  const frame = '[data-workout-frame]:not([hidden])'
  const status = name => waitFor(() => selector(frame + ' [data-workout-save-status="' + name + '"]'), name)
  await status('saved')
  assert.equal((await commitProof(id)).sets, 0)
  note('Started two exercises with a verified empty server session')

  // An individual put succeeds, then its transaction aborts. The prior committed facts must survive.
  await setDraft(1, 5)
  await waitFor(async () => Object.values((await workout(id)).drafts).some(v => v.reps === '5'), 'first committed draft')
  await d.evaluate(`(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(value, ...args) {
      const request = put.call(this,value,...args)
      if (this.name === 'localWorkouts' && value.snapshot.performedSets.length) {
        IDBObjectStore.prototype.put = put
        request.addEventListener('success', () => { window.testPutSucceeded = true; this.transaction.abort() })
      }
      return request
    }
  })()`)
  await complete(1)
  await status('failed')
  assert(await d.evaluate('window.testPutSucceeded'))
  assert.equal((await workout(id)).snapshot.performedSets.length, 0)
  assert.equal(await selector('dialog[open]'), false)
  assert.equal((await commitProof(id)).sets, 0)
  note('Real IndexedDB transaction abort after successful put did not publish a set or dispatch it')

  await d.setOffline(true)
  assert.equal(await d.evaluate('navigator.onLine'), false)
  for (let index = 0; index < 2; index++) {
    if (index) await d.click('운동 시작하기', frame)
    for (const n of [1, 2]) {
      await setDraft(n, 4 + index + n)
      await complete(n)
      await waitFor(async () => (await workout(id)).snapshot.performedSets.length === index * 2 + n, 'offline local commit')
    }
  }
  await status('waiting')
  assert.equal(await selector('dialog[open]'), false)
  await d.click('운동 종료 및 요약', frame)
  await waitFor(async () => (await workout(id))?.finish, 'offline finish')
  const original = await workout(id)
  assert.equal(original.finish.ack, undefined)
  assert.equal(new Set(original.snapshot.performedSets.map(r => r.sessionExerciseId)).size, 2)
  assert.equal((await commitProof(id)).sets, 0)
  assert.equal(await selector('dialog[open]'), false)
  note('Offline: 2 exercises, 4 durable sets, FINISH intent, no ACK and no modal')
  await reload()
  assert.deepEqual((await coldResume(server)).finish, original.finish)
  await d.restartBrowser()
  const reopened = await coldResume(server)
  assert.equal(new Set(d.browserPids).size, 2)
  for (const key of ['finish', 'snapshot', 'writerEpoch', 'localRevision', 'pendingSnapshot']) assert.deepEqual(reopened[key], original[key])
  assert.equal(await selector('dialog[open]'), false)
  note('Reload and separate Chrome process restored identical IndexedDB facts and finish time')
  await d.setOffline(false)
  await waitFor(async () => (await commitProof(id)).status === 'FINISHED', 'automatic FINISH after reconnect', 40000)
  await waitFor(async () => !(await workout(id)), 'closed writer cleaned up')
  const proof = await commitProof(id)
  assert.equal(proof.revision, original.localRevision)
  assert.equal(Date.parse(proof.endedAt), Date.parse(original.finish.endedAt))
  assert.equal(proof.sets, 4)
  const rows = await queryIsolatedDatabase(`SELECT json_agg(json_build_array(id,session_exercise_id,ordinal,reps,weight) ORDER BY id)
    FROM performed_sets WHERE session_id='${id}'::uuid AND deleted_at IS NULL`)
  const expected = original.snapshot.performedSets.map(r => [r.id,r.sessionExerciseId,r.ordinal,r.reps,Number(r.weightKg)])
  assert.deepEqual(rows, expected.sort((a,b) => a[0].localeCompare(b[0])))
  assert.equal(new Set(rows.map(r => r[0])).size, 4)
  assert.equal(proxy.records.filter(row => row.path.endsWith('/finish') && row.status === 200).length, 1)
  note('Spring FINISHED and PostgreSQL: 4 unique matching IDs, slots, reps, weights, revision and endedAt; one POST 200')
  await waitFor(() => textHas('운동 기록 요약'), 'server summary')
  await d.click('홈으로', 'main')
}

async function conflictPreservation() {
  await login('conflict')
  const server = await start(await prepare('Pending copy', true)), id = server.id
  await shellProof()
  await waitFor(() => selector('[data-workout-save-status="saved"]'), 'clean writer')
  proxy.fault.beforeSnapshot = true
  await setDraft(1, 5)
  await complete(1)
  await waitFor(async () => (await workout(id))?.pendingSnapshot, 'sealed snapshot')
  const original = await workout(id)
  assert.equal(original.snapshot.performedSets.length, 1)
  const path = '/api/v1/workout-sessions/' + id
  if (mode === 'takeover') {
    const reply = await d.api('POST', path + '/takeover', { dataGeneration: server.dataGeneration,
      editorDeviceId: crypto.randomUUID(), expectedWriterEpoch: server.writerEpoch })
    assert.equal(reply.status, 200)
  } else {
    // This must be the last scenario on a disposable V22 server. Advance its test clock by 24h.
    for (let i = 0; i < 144; i++) await d.control('expire-email-proof', {})
    await d.api('GET', '/api/v1/workout-sessions/active')
    assert.equal((await detail(id)).status, 'AUTO_CLOSED')
  }
  proxy.fault.beforeSnapshot = false
  const rejected = await d.api('PUT', path + '/snapshot', JSON.parse(original.pendingSnapshot.requestJson))
  assert.equal(rejected.status, 409)
  await reload()
  await waitFor(async () => (await saved()).conflicts.length, 'quarantined copy')
  await reload()
  const state = await saved()
  assert.equal(state.permit, undefined)
  assert.equal(state.workouts.length, 0)
  assert.equal(state.conflicts.length, 1)
  assert.deepEqual(state.conflicts[0].original, original)
  const proof = await commitProof(id)
  assert.equal(proof.sets, 0)
  assert.equal(proof.status, mode === 'expiry' ? 'AUTO_CLOSED' : 'ACTIVE')
  note(mode + ': old PUT 409, server sets 0, identical IndexedDB original after reload, no writer or resume permit')
}

async function resilience() {
  await login('five-exercises')
  const { dataGeneration } = (await d.api('GET', '/api/v1/routines')).body
  const routine = await d.api('POST', '/api/v1/routines', {
    id: crypto.randomUUID(), name: 'Five exercises, three sets', dataGeneration,
    weightPlacements: Array.from({ length: 5 }, () => ({ id: crypto.randomUUID(), standardExerciseId: verified.catalog.weightExerciseId,
      manufacturerId: null, loadType: 'PLATE', setCount: 3, minReps: 2, maxReps: 8, initialWeightKg: '20' })),
    cardioPlacements: [],
  })
  assert.equal(routine.status, 201, JSON.stringify(routine.body))
  proxy.fault.failRecentPerformance = true
  const server = await start(routine.body), id = server.id
  await shellProof()
  const snapPath = `/api/v1/workout-sessions/${id}/snapshot`
  const performed = []
  async function record(exercise, ordinal) {
    await setDraft(ordinal, 4 + ordinal)
    await complete(ordinal)
    const local = await waitFor(async () => {
      const current = await workout(id)
      return current?.snapshot.performedSets.find(row => row.sessionExerciseId === exercise && row.ordinal === ordinal)
    }, `durable set ${performed.length + 1}`)
    assert.equal(local.reps, 4 + ordinal)
    performed.push([local.id, local.sessionExerciseId, local.ordinal, local.reps, Number(local.weightKg)])
  }
  const exercises = server.initialPlan.weightExercises.map(row => row.sessionExerciseId)
  assert.equal(exercises.length, 5)
  proxy.fault.snapshotDelayMs = 500
  await record(exercises[0], 1)
  await waitFor(async () => (await workout(id)).syncState === 'CLEAN', '500 ms snapshot ACK')
  assert.equal((await commitProof(id)).sets, 1)
  assert(d.requests.some(row => row.path.endsWith('/recent-performance/lookup') && row.status === 503))
  assert.equal(await textHas('이전 운동 기록을 확인하지 못했어요'), false)
  note('500 ms snapshot and failed history lookup leave local set entry and server ACK available')

  proxy.fault.snapshotDelayMs = 12000
  await record(exercises[0], 2)
  const fixed = await waitFor(async () => (await workout(id)).pendingSnapshot, 'immutable timed-out request')
  await waitFor(() => proxy.records.find(row => row.path === snapPath && row.failure === 'BEFORE_UPSTREAM_TIMEOUT'), 'actual fetch timeout')
  assert.equal((await commitProof(id)).sets, 1)
  assert.equal((await workout(id)).pendingSnapshot.requestJson, fixed.requestJson)
  proxy.fault.snapshotDelayMs = 0
  await record(exercises[0], 3)
  await waitFor(async () => (await commitProof(id)).sets === 3 && (await workout(id)).syncState === 'CLEAN', 'timed-out and newer sets synced')
  note('Timed-out snapshot retained the identical request and the next completion synchronized both sets')

  await d.setOffline(true)
  const offlineSince = Date.now()
  for (const exercise of exercises.slice(1)) {
    await d.click('운동 시작하기', '[data-workout-frame]')
    for (const ordinal of [1, 2, 3]) await record(exercise, ordinal)
    if (exercise === exercises[1]) {
      await reload()
      assert.equal((await coldResume(server)).snapshot.performedSets.length, 6)
      await d.restartBrowser()
      assert.equal((await coldResume(server)).snapshot.performedSets.length, 6)
    }
  }
  await d.send('Page.setWebLifecycleState', { state: 'frozen' })
  await new Promise(resolve => setTimeout(resolve, Math.max(1000, 60_000 - (Date.now() - offlineSince))))
  await d.send('Page.setWebLifecycleState', { state: 'active' })
  assert.equal((await workout(id)).snapshot.performedSets.length, 15)
  assert.equal((await commitProof(id)).sets, 3)
  note('One minute offline, freeze/resume, reload and browser restart preserve all 15 sets in real IndexedDB')

  proxy.fault.snapshotDelayMs = 500
  proxy.fault.dropSnapshot = true
  await online()
  const dropped = await waitFor(() => proxy.records.find(row => row.path === snapPath && row.failure === 'AFTER_BACKEND_200' && !row.ack?.duplicate), 'real commit with lost ACK')
  proxy.fault.dropSnapshot = false
  await waitFor(() => proxy.records.find(row => row.path === snapPath && row.ack?.duplicate && !row.failure && row.requestSha256 === dropped.requestSha256), 'identical replay gets duplicate ACK')
  await waitFor(async () => (await workout(id))?.syncState === 'CLEAN', 'all local sets acknowledged')
  const local = await workout(id)
  const sql = `SELECT json_agg(json_build_array(id, session_exercise_id, ordinal, reps, weight) ORDER BY id) FROM performed_sets WHERE session_id='${id}'::uuid AND deleted_at IS NULL`
  const sort = rows => rows.toSorted((a, b) => a[0].localeCompare(b[0]))
  assert.deepEqual(await queryIsolatedDatabase(sql), sort(performed))
  assert.equal(local.localRevision, local.serverRevision)
  assert.equal(local.pendingSnapshot, null)
  assert.equal(new Set(performed.map(row => row[0])).size, 15)
  note('Reconnection and lost ACK preserve exact set IDs, slots, reps and weights with one database row per set')
  await d.click('운동 종료', '[data-workout-frame]')
  await waitFor(async () => (await commitProof(id)).status === 'FINISHED', 'clean isolated workout finish')
  await waitFor(async () => !await workout(id), 'FINISH removes confirmed local copy')
  await waitFor(() => textHas('운동 기록 요약'), 'finished workout summary')
  await d.click('홈으로', 'main')
}

try {
  await verifyDatabaseSchema()
  await waitFor(() => selector('#auth-email'), 'fresh anonymous profile')
  assert.equal((await saved()).workouts.length, 0); note('Independent Chrome profile has no previous workout data')
  await ({ sync: synchronization, boundaries, finish: finishRecovery, cardio: roundedCardio, restart: offlineFinishRestart, takeover: conflictPreservation, expiry: conflictPreservation, resilience }[mode])()
  console.log('V22_PWA_' + mode.toUpperCase() + '_PASS')
} catch (error) {
  console.error(mode + ' failed:', error.message)
  d.notes.push({ name: mode, result: 'FAIL', error: error.message }); throw error
} finally {
  if (captureEvidence) await writeFile(resolve(d.directory, `pwa-${mode}-${attempt}.json`), JSON.stringify({ run, mode, browserPids: d.browserPids, notes: d.notes, writes: proxy.records }, null, 2))
  await d.close()
}
