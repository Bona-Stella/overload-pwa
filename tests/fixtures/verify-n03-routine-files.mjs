import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchV22Browser, waitFor } from './v22-browser.mjs'

const [run, port = '3096'] = process.argv.slice(2)
const root = '/api/v1/routines'
const exp = 'section[aria-label="루틴 내보내기"]:not([hidden])'
const imp = 'section[aria-label="루틴 가져오기"]:not([hidden])'
const settings = 'section[aria-label="설정"]:not([hidden])'
const auth = '/api/v1/auth'
const fileDir = await mkdtemp(join(tmpdir(), 'overload-n03-browser-'))
const a = await launchV22Browser(run, '.', { frontendPort: Number(port), shortProfile: true, captureEvidence: false })
let b
async function api(driver, method, path, status, body) {
  const response = await driver.api(method, path, body)
  assert.equal(response.status, status, method + ' ' + path + ' ' + JSON.stringify(response.body?.code ?? ''))
  return response.body
}
const contains = (d, text, scope = 'body') => d.evaluate(`document.querySelector(${JSON.stringify(scope)})?.innerText.includes(${JSON.stringify(text)})`)
async function readyText(d, text, scope = 'body') { await waitFor(() => contains(d, text, scope), text) }
async function button(d, scope, text) {
  return d.evaluate(`[...document.querySelectorAll(${JSON.stringify(scope + ' button')})].find(b=>b.textContent.trim()===${JSON.stringify(text)})?.disabled`)
}
async function settingsOpen(d, title) {
  if (!await d.evaluate(`!!document.querySelector(${JSON.stringify(settings)})`)) await d.click('설정', 'nav')
  await waitFor(() => d.evaluate(`(() => {
    const b = [...document.querySelectorAll(${JSON.stringify(settings + ' button')})]
      .find(b => b.getClientRects().length && !b.disabled && b.querySelector('strong')?.textContent === ${JSON.stringify(title)});
    if (!b) return false; b.click(); return true;
  })()`), title)
}
async function login(d, address) {
  await waitFor(() => d.evaluate('!!document.querySelector("#auth-email")'), 'login')
  await d.input('#auth-email', address)
  const mark = d.requests.length
  await d.click('이메일로 계속하기')
  await waitFor(() => d.requests.slice(mark).some(x => x.path.endsWith('/email-otp/request') && x.status === 202), 'OTP 202')
  const { challengeId } = await d.responseForLast(auth + '/email-otp/request')
  await d.input('#auth-code', (await d.control('otp', { issuanceId: challengeId })).code)
  await d.click('인증하기')
  await waitFor(() => d.evaluate('!!document.querySelector(".workout-online") && !document.querySelector("#root")?.inert'), 'authenticated workspace')
}
async function file(d, path) {
  const { root: doc } = await d.send('DOM.getDocument')
  const { nodeId } = await d.send('DOM.querySelector', { nodeId: doc.nodeId, selector: imp + ' input[type=file]' })
  assert(nodeId)
  await d.send('DOM.setFileInputFiles', { nodeId, files: [path] })
}
async function screenshot(d, label) {
  await d.evaluate('scrollTo(0,0)')
  const { data } = await d.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  await writeFile(join(d.directory, 'n03-' + label + '.png'), Buffer.from(data, 'base64'))
}
async function fit(d, scene) {
  for (const width of [320, 393, 430]) {
    await d.send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 2, mobile: true })
    await waitFor(() => d.evaluate(`innerWidth === ${width}`), String(width))
    assert(await d.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), scene + ' ' + width)
    await screenshot(d, scene + '-' + width)
  }
}
try {
  await mkdir(join(fileDir, 'download'))
  await a.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(fileDir, 'download') })
  await a.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  await login(a, 'n03-a-' + crypto.randomUUID() + '@example.invalid')
  const startList = await api(a, 'GET', root, 200)
  const generation = startList.dataGeneration
  const { weightExerciseId, treadmillExerciseId, treadmillActivityId } = a.evidence.catalog
  const weight = { id: crypto.randomUUID(), standardExerciseId: weightExerciseId, manufacturerId: null, loadType: null,
    setCount: 3, minReps: 6, maxReps: 10, initialWeightKg: '60' }
  const plan = { kind: 'TREADMILL', name: 'V22 PWA treadmill', targetSeconds: 603, targetDistanceKm: '1.000001',
    intensity: { mode: 'SPEED', value: '6.5' }, inclinePercent: '3.123456', resistance: null,
    standardExerciseId: treadmillExerciseId, activityId: treadmillActivityId, heartRateBpm: { min: 100, max: 150 }, cadence: { min: 65, max: null } }
  const cardio = { id: crypto.randomUUID(), plan }
  const mixed = await api(a, 'POST', root, 201, { id: crypto.randomUUID(), dataGeneration: generation, name: 'N03 웨이트·러닝', tag: 'MIXED', weightPlacements: [weight], cardioPlacements: [cardio] })
  const other = await api(a, 'POST', root, 201, { id: crypto.randomUUID(), dataGeneration: generation, name: 'N03 보조 루틴',
    weightPlacements: [{ ...weight, id: crypto.randomUUID() }], cardioPlacements: [] })
  const saved = await api(a, 'PUT', root + '/' + mixed.id, 200, { dataGeneration: generation, expectedVersion: mixed.version, name: mixed.name, tag: mixed.tag,
    weightPlacements: [{ id: weight.id, mode: 'EXISTING', manufacturerId: null, loadType: null, setCount: 3, minReps: 6, maxReps: 10 }],
    cardioPlacements: [{ ...cardio, mode: 'EXISTING' }],
    weightApprovals: [{ placementId: weight.id, nextApprovedWeightKg: '62.123456', occurredAt: new Date().toISOString() }] })
  const memoPath = '/api/v1/exercise-combination-memos/' + weightExerciseId
  const saveMemo = (value, driver = a) => api(driver, 'PUT', memoPath, 200, { dataGeneration: generation, writerId: crypto.randomUUID(), writerRevision: '1', text: value })
  await saveMemo('N03 원본 메모')
  const device = (await api(a, 'GET', auth + '/devices', 200)).devices.find(d => d.current).deviceId
  const startedAt = new Date(Date.now() - 90_000).toISOString()
  const workout = await api(a, 'POST', '/api/v1/workout-sessions', 201, { id: crypto.randomUUID(), dataGeneration: generation, routineId: mixed.id,
    editorDeviceId: device, startedAt, workoutDate: startedAt.slice(0, 10), startedTimeZone: 'UTC' })
  await api(a, 'POST', '/api/v1/workout-sessions/' + workout.id + '/finish', 200, { dataGeneration: generation, editorDeviceId: device, writerEpoch: '0',
    localRevision: '1', endedAt: new Date().toISOString(), snapshot: workout.snapshot.state })
  const workoutRecord = await api(a, 'GET', '/api/v1/workout-sessions/' + workout.id, 200)
  const schedule = await api(a, 'GET', '/api/v1/weekly-schedule', 200)

  await settingsOpen(a, '루틴 내보내기')
  await readyText(a, mixed.name, exp)
  assert.deepEqual(await a.evaluate(`[...document.querySelectorAll('${settings.replace(':not([hidden])', '')} [aria-label="데이터 및 앱"] strong')].map(x=>x.textContent)`),
    ['루틴 가져오기', '루틴 내보내기', '앱 새로고침'])
  assert.equal(await button(a, exp, '루틴 0개 내보내기'), true)
  assert.equal(await a.evaluate(`[...document.querySelectorAll('${exp} label')].find(x=>x.innerText.includes('기구 세팅 메모 포함')).querySelector('input').checked`), false)
  await a.evaluate(`[...document.querySelectorAll('${exp} li label')].find(x=>x.innerText.includes('N03 웨이트·러닝')).querySelector('input').click()`)
  assert.equal(await button(a, exp, '루틴 1개 내보내기'), false)
  await a.click('전체 선택', exp)
  assert.equal(await button(a, exp, '루틴 2개 내보내기'), false)
  await a.click('전체 해제', exp)
  assert.equal(await button(a, exp, '루틴 0개 내보내기'), true)
  await a.click('전체 선택', exp)
  await a.evaluate(`[...document.querySelectorAll('${exp} label')].find(x=>x.innerText.includes('기구 세팅 메모 포함')).querySelector('input').click()`)
  await fit(a, 'export')
  await a.send('Emulation.clearDeviceMetricsOverride')
  await a.click('루틴 2개 내보내기', exp)
  const downloaded = join(fileDir, 'download', 'overload-routines.json')
  const raw = await waitFor(async () => readFile(downloaded, 'utf8').catch(() => false), 'native JSON download')
  const exported = JSON.parse(raw)
  await writeFile(join(a.directory, 'n03-exported-example.json'), raw)
  await a.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  const mixedFile = exported.routines.find(r => r.name === mixed.name)
  assert.equal(mixedFile.weightPlacements[0].startingWeightKg, '62.123456')
  assert.deepEqual(mixedFile.cardioPlacements[0].plan, plan)
  assert.equal(exported.equipmentMemos[0].text, 'N03 원본 메모')
  assert.match(exported.memoProof, /^[A-Za-z0-9_-]{43}$/)
  await readyText(a, '다운로드를 요청했어요', exp)
  assert.equal(a.proxy.routineFiles.filter(row => row.path.endsWith('/export') && row.status === 200).length, 1)

  const otherFile = join(fileDir, 'other.json')
  const invalidFile = join(fileDir, 'invalid.json')
  const oversize = join(fileDir, 'large.json')
  await writeFile(otherFile, JSON.stringify({ format: exported.format, version: 1, routines: [mixedFile] }))
  await writeFile(invalidFile, '{"format":"unrelated","version":1,"routines":[]}')
  await writeFile(oversize, ' '.repeat(6_000_001))
  await a.click('설정으로', exp)
  await settingsOpen(a, '루틴 가져오기')
  assert.equal(await button(a, imp, '루틴 가져오기'), true)
  await file(a, invalidFile)
  await readyText(a, '지원하는 Overload 루틴 파일', imp)
  await file(a, oversize)
  await readyText(a, '파일이 너무 커요', imp)
  await file(a, otherFile)
  await readyText(a, 'other.json', imp)
  await a.evaluate(`document.querySelector('${imp} input').dispatchEvent(new Event('cancel'))`)
  await readyText(a, 'other.json', imp)
  await a.click('선택 해제', imp)
  assert.equal(await button(a, imp, '루틴 가져오기'), true)
  await file(a, otherFile)
  await readyText(a, 'other.json', imp)
  await file(a, downloaded)
  await readyText(a, 'overload-routines.json', imp)
  await fit(a, 'import')

  await saveMemo('N03 현재 기기의 메모')
  let release
  const delay = new Promise(done => { release = done })
  a.proxy.fault.beforeRoutineImport = () => delay
  a.proxy.fault.dropRoutineImport = true
  const prior = a.proxy.routineFiles.length
  await a.click('루틴 2개 가져오기', imp)
  try {
    await waitFor(() => a.proxy.routineFiles.length === prior + 1, 'one upload')
    await waitFor(() => a.evaluate(`!!document.querySelector('${imp} button[aria-busy=true] [data-button-spinner]')`), 'G-01 selected button spinner')
    assert.equal(await button(a, imp, '루틴 2개 가져오기'), true)
    await a.evaluate(`document.querySelector('${imp} button[aria-busy=true]').click()`)
    assert.equal(a.proxy.routineFiles.length, prior + 1)
    await readyText(a, 'overload-routines.json', imp)
  } finally { release(); a.proxy.fault.beforeRoutineImport = null }
  try { await readyText(a, '가져오기 결과를 확인하지 못했어요', imp) }
  catch (failure) {
    console.error('Import observations', a.proxy.routineFiles, await a.text(imp) ?? await a.text())
    throw failure
  }
  assert.equal(a.proxy.routineFiles.at(-1).failure, 'AFTER_BACKEND_201')
  const requestHash = a.proxy.routineFiles.at(-1).requestSha256
  await a.click('루틴 2개 가져오기', imp)
  await readyText(a, '루틴 2개를 가져왔어요.', imp)
  await readyText(a, '메모 0개 복원 · 기존 메모 1개 유지', imp)
  assert.equal(a.proxy.routineFiles.at(-1).requestSha256, requestHash)
  assert.equal(a.proxy.routineFiles.at(-1).status, 201)
  const returned = await a.responseForLast(root + '/import')
  assert.equal(returned.preservedMemoCount, 1)
  assert.equal((await api(a, 'GET', memoPath, 200)).text, 'N03 현재 기기의 메모')
  const importedMixed = await api(a, 'GET', root + '/' + returned.routineIds[exported.routines.indexOf(mixedFile)], 200)
  assert.notEqual(importedMixed.id, mixed.id)
  assert.notEqual(importedMixed.weightPlacements[0].id, weight.id)
  assert.equal(importedMixed.weightPlacements[0].initialWeightKg, '62.123456')
  assert.deepEqual(importedMixed.cardioPlacements[0].plan, plan)
  assert.equal((await api(a, 'GET', root, 200)).routines.length, 4)
  assert.deepEqual(await api(a, 'GET', root + '/' + mixed.id, 200), saved)
  assert.deepEqual(await api(a, 'GET', '/api/v1/weekly-schedule', 200), schedule)
  assert.deepEqual(await api(a, 'GET', '/api/v1/workout-sessions/' + workout.id, 200), workoutRecord)
  await screenshot(a, 'import-result')
  await a.click('확인', imp)
  await a.click('루틴', 'nav')
  await waitFor(() => a.evaluate(`[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length && b.innerText.includes('${mixed.name}')).length >= 2`), 'ordinary routine tab includes imported copy')

  b = await launchV22Browser(run, '.', { frontendPort: Number(port) + 1, shortProfile: true, captureEvidence: false })
  await b.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  await login(b, 'n03-b-' + crypto.randomUUID() + '@example.invalid')
  await settingsOpen(b, '루틴 가져오기')
  await file(b, downloaded)
  await readyText(b, 'overload-routines.json', imp)
  await b.click('루틴 2개 가져오기', imp)
  await readyText(b, '루틴 2개를 가져왔어요.', imp)
  await readyText(b, '루틴만 가져왔어요.', imp)
  assert.equal((await api(b, 'GET', memoPath, 200)).text, null)
  assert.equal((await api(b, 'GET', root, 200)).routines.length, 2)

  // Exercise account and generation fences against the disposable database only.
  const cross = await api(b, 'GET', root, 200)
  await b.click('확인', imp)
  await settingsOpen(b, '루틴 가져오기')
  await file(b, otherFile)
  await readyText(b, 'other.json', imp)
  assert(a.evidence.freshDatabase && a.evidence.tmpfsOnly && a.evidence.database === 'overload_v22_isolated')
  assert.match(a.evidence.containerId, /^[a-f0-9]{64}$/)
  assert.match(cross.userId, /^[a-f0-9-]{36}$/)
  const stale = await b.api('POST', root + '/import', { dataGeneration: '1', requestId: crypto.randomUUID(), file: exported })
  assert.equal(stale.status, 409)
  assert.equal(stale.body.code, 'DATA_GENERATION_MISMATCH')
  await b.control('expire-session', { userId: cross.userId })
  await b.click('루틴 1개 가져오기', imp)
  await waitFor(async () => (await b.api('GET', auth + '/session')).status === 401, 'expired source account')
  assert(!b.proxy.routineFiles.some(row => row.path.endsWith('/import') && row.status === 201 && row !== b.proxy.routineFiles[0]))
  await b.close(); b = null

  // Same account with an absent memo row restores the signed memo. This is test data.
  execFileSync('docker', ['exec', a.evidence.containerId, 'psql', '-X', '-qAt', '-U', 'overload_test', '-d', a.evidence.database,
    '-v', 'ON_ERROR_STOP=1', '-c', "DELETE FROM exercise_combination_memos WHERE user_id='" + startList.userId + "'"])
  await settingsOpen(a, '루틴 가져오기')
  await file(a, downloaded)
  await readyText(a, 'overload-routines.json', imp)
  await a.click('루틴 2개 가져오기', imp)
  await readyText(a, '메모 1개 복원 · 기존 메모 0개 유지', imp)
  assert.notEqual(a.proxy.routineFiles.at(-1).requestSha256, requestHash)
  assert.equal((await api(a, 'GET', memoPath, 200)).text, 'N03 원본 메모')
  await a.click('확인', imp)
  await a.evaluate(`(() => {
    const realMatch = window.matchMedia.bind(window)
    window.matchMedia = value => value === '(display-mode: standalone)' ? {matches:true} : realMatch(value)
    Object.defineProperty(navigator, 'canShare', {configurable:true, value: data => data.files[0]?.type === 'application/json'})
    Object.defineProperty(navigator, 'share', {configurable:true, value: async data => {
      window.__n03Shared = {name:data.files[0].name, type:data.files[0].type, size:data.files[0].size}
      throw new DOMException('Canceled in fixture', 'AbortError')
    }})
  })()`)
  await settingsOpen(a, '루틴 내보내기')
  await readyText(a, mixed.name, exp)
  await waitFor(() => a.evaluate(`(() => {
    const choice = document.querySelector('${exp} li input:not(:disabled)')
    if (!choice) return false
    choice.click()
    return true
  })()`), 'routine selection after list refresh')
  await a.click('루틴 1개 내보내기', exp)
  await a.click('파일 저장 또는 공유', exp)
  const shared = await a.evaluate('window.__n03Shared')
  assert.equal(shared.name, 'overload-routines.json')
  assert(shared.size > 0)
  assert.equal(await a.evaluate(`!!document.querySelector('${exp} [role=alert]')`), false)
  assert(await contains(a, '파일 다운로드', exp))

  const report = { download: true, simulatedStandaloneShareCancel: true, viewportWidths: [320, 393, 430], retainedExistingWorkout: true,
    restoredAndPreservedMemos: true, crossAccountSkipped: true, retryBodyIdentical: true, routineListRefreshed: true }
  await writeFile(join(a.directory, 'n03-result.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report))
} finally {
  try { await b?.close() } finally {
    try { await a.close() } finally { await rm(fileDir, { recursive: true, force: true }) }
  }
}
