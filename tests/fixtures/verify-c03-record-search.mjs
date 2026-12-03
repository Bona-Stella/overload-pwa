import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { dateInZone } from '../../src/features/home/model.ts'
import { chooseDropdown } from './dropdown-driver.mjs'
import { launchV22Browser, waitFor } from './v22-browser.mjs'

const [run, port = '3000'] = process.argv.slice(2)
const browser = await launchV22Browser(run, '.', { frontendPort: Number(port), shortProfile: true, captureEvidence: false })
const sessions = '/api/v1/workout-sessions'
const routines = '/api/v1/routines'
const candidatePath = sessions + '/closed/routine-candidates'
const performedPath = '/api/v1/statistics/performed-exercises'
const feed = '.record-feed[aria-label="전체 운동 이력"]'
const resultSelector = feed + ' .record-search li > button:first-child'
const input = feed + ' input[placeholder="이름 검색"]'
const zone = 'Asia/Seoul'
const exists = selector => browser.evaluate('!!document.querySelector(' + JSON.stringify(selector) + ')')
const rows = () => browser.evaluate('Array.from(document.querySelectorAll(' + JSON.stringify(resultSelector + ' strong') + '), e => e.textContent)')
const appears = label => waitFor(async () => (await rows()).includes(label), label + ' candidate')
const select = label => browser.evaluate('Array.from(document.querySelectorAll(' + JSON.stringify(resultSelector) + ')).find(b => b.querySelector("strong").textContent === ' + JSON.stringify(label) + ').click()')
const cards = () => browser.evaluate('Array.from(document.querySelectorAll(' + JSON.stringify(feed + ' [data-session-id]') + '), e => e.dataset.sessionId)')
const period = () => browser.text(feed + ' .record-period-row b')
const captured = []

async function call(method, path, status, input) {
  const result = await browser.api(method, path, input)
  assert.equal(result.status, status, method + ' ' + path + ': ' + JSON.stringify(result.body))
  return result.body
}

async function capture(name) {
  const screenshot = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const path = join(browser.directory, 'c03-' + name + '.png')
  await writeFile(path, Buffer.from(screenshot.data, 'base64'))
  captured.push(path)
}

try {
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  await browser.send('Emulation.setTimezoneOverride', { timezoneId: zone })
  await waitFor(() => exists('#auth-email'), 'normal login')
  await browser.input('#auth-email', 'history-' + crypto.randomUUID() + '@example.invalid')
  await browser.click('이메일로 계속하기')
  await waitFor(() => browser.requests.some(r => r.path.endsWith('/email-otp/request') && r.status === 202), 'OTP issued')
  const challenge = await browser.responseForLast('/api/v1/auth/email-otp/request')
  await browser.input('#auth-code', (await browser.control('otp', { issuanceId: challenge.challengeId })).code)
  await browser.click('인증하기')
  await waitFor(() => exists('.workout-online'), 'authenticated application')
  const dataGeneration = (await call('GET', routines, 200)).dataGeneration
  const { weightExerciseId, cardioExerciseId, cardioActivityId } = browser.evidence.catalog
  const gear = { manufacturerId: null, loadType: 'PLATE', setCount: 3, minReps: 6, maxReps: 10 }
  const named = '전신 근력 루틴'
  const oldName = '이전 근력 루틴'
  const cardioName = '야외 달리기 루틴'
  const editorDeviceId = crypto.randomUUID()
  const weight = { id: crypto.randomUUID(), standardExerciseId: weightExerciseId, initialWeightKg: '60', ...gear }
  const cardio = { id: crypto.randomUUID(), plan: { kind: 'OUTDOOR', name: 'V22 PWA cardio', standardExerciseId: cardioExerciseId,
    activityId: cardioActivityId, targetSeconds: 60, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null } }
  const original = await call('POST', routines, 201, { id: crypto.randomUUID(), name: oldName, dataGeneration, weightPlacements: [weight], cardioPlacements: [] })
  const runner = await call('POST', routines, 201, { id: crypto.randomUUID(), name: cardioName, dataGeneration, weightPlacements: [], cardioPlacements: [cardio] })
  const now = Date.now()
  async function close(routineId, minutesAgo, fact) {
    const id = crypto.randomUUID(), started = now - minutesAgo * 60000
    const iso = ms => new Date(ms).toISOString()
    const active = await call('POST', sessions, 201, { id, dataGeneration, routineId, editorDeviceId, startedAt: iso(started),
      workoutDate: dateInZone(new Date(started), zone), startedTimeZone: zone })
    const snapshot = active.snapshot.state
    if (fact === 'weight') snapshot.performedSets = [{ id: crypto.randomUUID(), sessionExerciseId: active.initialPlan.weightExercises[0].sessionExerciseId,
      ordinal: 1, weightKg: '60', reps: 8, completedAt: iso(started + 60000), weightContext: { kind: 'INITIAL_APPROVED', requestId: null },
      manufacturerId: null, loadType: 'PLATE' }]
    if (fact === 'cardio') snapshot.cardioResults = [{ id: crypto.randomUUID(), sessionActivityId: active.initialPlan.cardioActivities[0].sessionActivityId,
      status: 'COMPLETED', startedAt: iso(started + 1000), occurredAt: iso(started + 61000),
      result: { timerMs: 60000, activeMs: 60000, corrected: false, distanceKm: null, averageBpm: null } }]
    await call('POST', sessions + '/' + id + '/finish', 200, { dataGeneration, editorDeviceId, writerEpoch: active.writerEpoch,
      localRevision: '1', snapshot, endedAt: iso(started + 120000) })
    return id
  }

  const weighted = await close(original.id, 25, 'weight')
  const updated = await call('PUT', routines + '/' + original.id, 200, { name: named, dataGeneration, expectedVersion: original.version,
    weightPlacements: [{ mode: 'EXISTING', id: weight.id, ...gear }], cardioPlacements: [], weightApprovals: [] })
  const empty = await close(original.id, 15)
  const measured = await close(runner.id, 8, 'cardio')
  await call('DELETE', routines + '/' + original.id, 204, { dataGeneration, expectedVersion: updated.version })
  const searched = await call('GET', candidatePath + '?' + new URLSearchParams({ q: oldName }), 200)
  assert.deepEqual(searched.items.map(row => [row.key, row.name]), [[original.id, named]])
  const exercises = await call('GET', performedPath + '?kind=ALL&groupBy=EXERCISE', 200)
  const strength = exercises.items.find(item => item.standardExerciseId === weightExerciseId)
  const running = exercises.items.find(item => item.standardExerciseId === cardioExerciseId)
  assert.ok(strength?.regionCode && running)
  const paths = {
    routine: sessions + '/closed?' + new URLSearchParams({ view: 'SEARCH', searchBy: 'ROUTINE', target: original.id }),
    weight: sessions + '/closed?' + new URLSearchParams({ view: 'SEARCH', searchBy: 'EXERCISE', target: strength.key }),
    cardio: sessions + '/closed?' + new URLSearchParams({ view: 'SEARCH', searchBy: 'EXERCISE', target: running.key }),
  }
  for (const [key, ids] of [['routine', [empty, weighted]], ['weight', [weighted]], ['cardio', [measured]]]) {
    const history = await call('GET', paths[key], 200)
    assert.deepEqual(history.sessions.map(row => row.id), ids)
  }

  await browser.click('기록')
  await waitFor(() => browser.evaluate(`(() => {
    const button = [...document.querySelectorAll('.recent-records button')].find(b => b.textContent.trim().startsWith('전체 보기'))
    if (!button || !button.getClientRects().length) return false
    button.click()
    return true
  })()`), 'open entire history from records tab')
  await waitFor(() => exists(feed + ' .record-period'), 'history month')
  await browser.click('이전 기간', feed)
  const month = await period()
  await waitFor(async () => (await browser.text(feed)).includes('선택한 기간에 운동 기록이 없어요'), 'previous month has no records')
  await browser.click('검색 목록 열기', feed)
  await appears(named)
  assert.equal(await browser.evaluate('document.querySelector(' + JSON.stringify(input) + ').value'), '')
  assert.equal(await exists(feed + ' .record-period'), false)
  await browser.evaluate('window.scrollTo(0,0)')
  await capture('mobile-empty-routine')
  await browser.input(input, oldName)
  await waitFor(async () => JSON.stringify(await rows()) === JSON.stringify([named]), 'historical routine name')
  await select(named)
  await waitFor(async () => JSON.stringify(await cards()) === JSON.stringify([empty, weighted]), 'full history outside selected month')
  await browser.evaluate('document.querySelector(' + JSON.stringify(feed + ' [data-session-id="' + weighted + '"]') + ').click()')
  await waitFor(async () => (await browser.text()).includes('운동 기록 상세'), 'selected record detail')
  await browser.evaluate('history.back()')
  await waitFor(async () => (await cards()).includes(weighted), 'return to selected search result')
  await browser.click('선택 해제', feed)
  assert.equal(await period(), month)
  const switchScope = value => chooseDropdown(browser.evaluate, feed + ' button[aria-haspopup="listbox"]', value)
  await switchScope('EXERCISE')
  await appears(strength.name)
  assert.ok((await rows()).includes(running.name))
  const tagNames = await browser.evaluate('Array.from(document.querySelectorAll(' + JSON.stringify(feed + ' [aria-label="운동 부위 필터"] button') + '), e => e.textContent.trim())')
  assert.equal(tagNames.length, 7)
  await browser.click('가슴', feed)
  await waitFor(async () => JSON.stringify(await rows()) === JSON.stringify([strength.name]), 'server-side chest filter')
  await browser.evaluate('window.scrollTo(0,0)')
  await capture('mobile-exercise-region')
  for (const width of [320, 393, 430, 1280]) {
    await browser.send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 600 })
    assert.equal(await browser.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true)
  }
  await select(strength.name)
  await waitFor(async () => JSON.stringify(await cards()) === JSON.stringify([weighted]), 'exercise result outside the selected month')
  await browser.click('선택 해제', feed)
  assert.equal(await period(), month)
  await browser.click('검색 목록 열기', feed)
  await appears(strength.name)
  assert.deepEqual(await rows(), [strength.name])
  await browser.evaluate(`(() => {
    const original = window.fetch
    window.fetch = async (request, options) => {
      const response = await original(request, options)
      const url = new URL(typeof request === 'string' ? request : request.url, location.href)
      if (url.pathname === ${JSON.stringify(performedPath)} && url.searchParams.get('q') === 'V22')
        return new Promise(resolve => { window.releaseRecordSearch = () => resolve(response) })
      return response
    }
  })()`)
  await browser.input(input, 'V22')
  await waitFor(() => browser.evaluate('typeof window.releaseRecordSearch === "function"'), 'hold genuine candidate response')
  await browser.input(input, 'no-history-match')
  await waitFor(async () => (await browser.text(feed)).includes('검색 결과가 없어요'), 'new query completes empty')
  await browser.evaluate('window.releaseRecordSearch()')
  await browser.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
  assert.deepEqual(await rows(), [])
  await browser.click('검색 닫기', feed)
  assert.equal(await period(), month)
  assert.equal(await browser.evaluate('document.querySelector(' + JSON.stringify(input) + ').value'), '')
  assert.deepEqual(await rows(), [])
  await browser.click('검색 목록 열기', feed)
  await appears(strength.name)
  await browser.click('전체', feed + ' [aria-label="운동 부위 필터"]')
  await appears(running.name)
  await select(running.name)
  await waitFor(async () => JSON.stringify(await cards()) === JSON.stringify([measured]), 'cardio search selection')
  await browser.click('선택 해제', feed)
  // Together with the two routines above, these empty closures span two candidate pages.
  for (let index = 0; index < 20; index++) {
    const routine = await call('POST', routines, 201, { id: crypto.randomUUID(), name: '이력 검증 ' + index, dataGeneration,
      weightPlacements: [{ ...weight, id: crypto.randomUUID() }], cardioPlacements: [] })
    await close(routine.id, 30 + index * 3)
  }
  await switchScope('ROUTINE')
  await waitFor(async () => (await rows()).length === 20, 'first routine candidate page')
  await browser.click('후보 더 불러오기', feed)
  await waitFor(async () => (await rows()).length === 22, 'append candidates across the bookmark')
  assert.equal(new Set(await rows()).size, 22)
  console.log(JSON.stringify({ routineRecords: 2, weightRecords: 1, cardioRecords: 1, routineCandidates: 22,
    tags: tagNames, captures: captured }))
} finally {
  await browser.close()
}
