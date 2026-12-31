import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launchV22Browser, waitFor } from './v22-browser.mjs'

const [run, port = '3012'] = process.argv.slice(2)
const browser = await launchV22Browser(run, '.', { frontendPort: Number(port), shortProfile: true, captureEvidence: false })
const settingsPath = '/api/v1/workout-settings'
const page = '[aria-label="세트 사이 휴식"]'
const dialog = 'dialog[open]'
const frame = '[data-workout-frame]'
const email = 'rest-' + crypto.randomUUID() + '@example.invalid'
const issued = new Map()
const check = async (driver, method, path, status, body) => {
  const response = await driver.api(method, path, body)
  assert.equal(response.status, status, `${method} ${path} ${JSON.stringify(response.body)}`)
  return response.body
}
const read = (driver = browser) => check(driver, 'GET', settingsPath, 200)
const intervals = (ends, seconds) => ends.map((maxReps, i) => ({
  minReps: i === 0 ? 1 : ends[i - 1] + 1, maxReps, seconds: seconds[i],
}))
const getVisible = css => browser.evaluate(`Boolean(document.querySelector(${JSON.stringify(css)})?.getClientRects().length)`)
const rows = () => browser.evaluate(`[...document.querySelectorAll('${page} [data-rest-row]')].map(row => {
  const [start, end, seconds] = [...row.querySelectorAll('[data-rest-field]')].map(e => e.textContent);
  return {minReps: +start, maxReps: end === '이상' ? null : +end, seconds: +seconds};
})`)
const drafts = expected => waitFor(async () => JSON.stringify(await rows()) === JSON.stringify(expected), 'expected interval draft')
const edit = () => browser.click('편집', page)
const save = () => browser.click('변경 사항 저장', page)
const add = () => browser.click('+ 구간 추가', page)
const submitButton = page + ' button[type=submit]'
const patch = async (value, changes, driver = browser) =>
  check(driver, 'PATCH', settingsPath, 200, { dataGeneration: value.dataGeneration, expectedVersion: value.version, ...changes })

async function login(driver, address) {
  await waitFor(() => driver.evaluate('!!document.querySelector("#auth-email")'), 'login')
  await waitFor(() => Date.now() - (issued.get(address) ?? 0) >= 61000, 'OTP resend cooldown', 90000)
  await driver.input('#auth-email', address)
  await waitFor(() => driver.evaluate(`document.querySelector('#auth-email').value === ${JSON.stringify(address)}
    && !document.querySelector('#auth-email').form.querySelector('button[type=submit]').disabled`), 'enabled OTP form')
  const marker = driver.requests.length
  await driver.click('이메일로 계속하기')
  await waitFor(() => driver.requests.slice(marker).some(r => r.path.endsWith('/email-otp/request') && r.status === 202), 'OTP issue')
  issued.set(address, Date.now())
  const request = await driver.responseForLast('/api/v1/auth/email-otp/request')
  await driver.input('#auth-code', (await driver.control('otp', { issuanceId: request.challengeId })).code)
  await driver.click('인증하기')
  await driver.passGuides()
}

async function open(driver = browser) {
  await driver.click('설정')
  await waitFor(() => driver.evaluate(`(() => {
    const row = [...document.querySelectorAll('button')].find(b => b.querySelector('strong')?.textContent === '세트 사이 휴식' && b.getClientRects().length && !b.disabled);
    if (!row) return false; row.click(); return true;
  })()`), 'rest settings link')
  await waitFor(() => driver.evaluate(`!!document.querySelector('${page} dl')`), 'rest summary')
}
async function capture(name) {
  await browser.evaluate('window.scrollTo(0,0)')
  const { data } = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  await writeFile(join(browser.directory, `l02-${name}.png`), Buffer.from(data, 'base64'))
}
async function viewport(width) {
  await browser.send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 2, mobile: true })
  await waitFor(() => browser.evaluate(`innerWidth === ${width}`), `viewport ${width}`)
}
async function readLayout(expected, width) {
  const actual = await browser.evaluate(`(() => {
    const cells = [...document.querySelectorAll('${page} dl > div')];
    return { texts: cells.map(e => [e.querySelector('dt').textContent, e.querySelector('dd strong').textContent]),
      row: cells.map(e => e.getBoundingClientRect().top), font: cells.map(e => parseFloat(getComputedStyle(e.querySelector('strong')).fontSize)),
      content: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth };
  })()`)
  assert.equal(actual.scroll, actual.content, `${width}px horizontal layout`)
  assert.ok(actual.font.every(font => font >= 14))
  const time = sec => [Math.floor(sec / 60), sec % 60].map(value => String(value).padStart(2, '0')).join(':')
  assert.deepEqual(actual.texts, expected.map(x =>
    [x.maxReps === null ? x.minReps + '회 이상' : `${x.minReps}~${x.maxReps}회`, time(x.seconds)]))
  if (expected.length === 4) assert.equal(new Set(actual.row).size, 1)
  if (expected.length > 4) assert.ok(actual.row[4] > actual.row[0])
}
async function editLayout(expected) {
  for (const width of [320, 393, 430]) {
    await viewport(width)
    await drafts(expected)
    assert.equal(await browser.evaluate('document.documentElement.scrollWidth'), width)
  }
  await viewport(393)
}
async function choose(label, value) {
  await browser.click(label, page)
  await browser.click(String(value) + ' 회', dialog)
  await browser.click('확인', dialog)
}
async function direct(label, value, scope = page, keepOpen = false) {
  await browser.click(label, scope)
  await browser.click('직접 입력', dialog)
  await browser.input(dialog + ' input', String(value))
  await browser.click('확인', dialog)
  if (!keepOpen) await waitFor(async () => !await getVisible(dialog), 'wheel closed')
}
const assertWrite = async (index, baseline, rest) => {
  await waitFor(() => browser.proxy.settingsWrites[index]?.result.status, 'PATCH response')
  const { body, result } = browser.proxy.settingsWrites[index]
  assert.deepEqual(body, { dataGeneration: baseline.dataGeneration, expectedVersion: baseline.version, rest })
  assert.equal(result.status, 200)
  await waitFor(() => getVisible(page + ' dl'), 'saved read-only view')
  const after = await read()
  assert.equal(after.version, String(BigInt(baseline.version) + 1n))
  assert.deepEqual(after.rest, rest)
  assert.deepEqual(after.alerts, baseline.alerts)
  return after
}
const localWorkout = id => browser.evaluate(`(async () => {
  const db = await new Promise((ok, fail) => { const request = indexedDB.open('overload.workout.v1');
    request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error); });
  try { return await new Promise((ok,fail) => { const request = db.transaction('localWorkouts').objectStore('localWorkouts').getAll();
    request.onsuccess = () => ok(request.result.find(w => w.sessionId === ${JSON.stringify(id)})); request.onerror = () => fail(request.error); }); }
  finally { db.close(); }
})()`)

try {
  await viewport(393)
  await browser.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Seoul' })
  await login(browser, email)
  const defaults = await read()
  assert.deepEqual(defaults.rest, intervals([10, 12, 15, null], [180, 150, 120, 90]))
  await open()
  for (const width of [320, 393, 430]) {
    await viewport(width)
    await readLayout(defaults.rest, width)
  }
  await viewport(393)
  await capture('01-default')
  await edit()
  await drafts(defaults.rest)
  assert.equal(await browser.evaluate(`document.querySelector('${submitButton}').disabled`), true)
  await capture('02-before-edit')
  await choose('1~10회 끝 반복', 7)
  await direct('1~7회 끝 반복', 12, page, true)
  assert.match(await browser.text(dialog + ' [role="alert"]'), /1~11회/)
  await browser.click('취소', dialog)
  await drafts(intervals([7, 12, 15, null], [180, 150, 120, 90]))
  await capture('03-boundary')
  await add()
  await add()
  await drafts(intervals([7, 12, 15, 18, 21, null], [180, 150, 120, 90, 90, 90]))
  await capture('04-added')
  await browser.click('8~12회 구간 삭제', page)
  await drafts(intervals([12, 15, 18, 21, null], [180, 120, 90, 90, 90]))
  await capture('05-deleted-middle')
  assert.equal(browser.proxy.settingsWrites.length, 0)
  const five = await rows()
  await editLayout(five)
  const release = Promise.withResolvers()
  browser.proxy.fault.beforeSettings = () => release.promise
  await save()
  const buttonBox = () => browser.evaluate(`(() => {
    const b = document.querySelector('${submitButton}'); const r = b.getBoundingClientRect(), s = getComputedStyle(b);
    return [r.width,r.height,s.color,s.backgroundColor,s.opacity];
  })()`)
  const pendingBox = await buttonBox()
  await waitFor(() => getVisible(submitButton + ' [data-button-spinner]'), 'delayed save spinner')
  assert.deepEqual(await buttonBox(), pendingBox)
  assert.equal(await browser.evaluate(`document.querySelector('${submitButton}').disabled`), true)
  await capture('06-saving')
  release.resolve()
  browser.proxy.fault.beforeSettings = null
  let saved = await assertWrite(0, defaults, five)
  for (const width of [320, 393, 430]) {
    await viewport(width)
    await readLayout(five, width)
    await capture('07-five-' + width)
  }
  await edit()
  await browser.click('1~12회 구간 삭제', page)
  await drafts(intervals([15, 18, 21, null], [120, 90, 90, 90]))
  await capture('05b-deleted-first')
  await browser.click('22회 이상 구간 삭제', page)
  await drafts(intervals([15, 18, null], [120, 90, 90]))
  await capture('05c-deleted-last')
  await browser.click('19회 이상 구간 삭제', page)
  await direct('16회 이상 휴식 (초)', 0)
  const two = intervals([15, null], [120, 0])
  await editLayout(two)
  await save()
  saved = await assertWrite(1, saved, two)
  for (const width of [320, 393, 430]) { await viewport(width); await readLayout(two, width) }
  await edit()
  await browser.click('16회 이상 구간 삭제', page)
  await drafts(intervals([null], [120]))
  assert.equal(await browser.evaluate(`document.querySelector('${page} button[aria-label="1회 이상 구간 삭제"]').disabled`), true)
  await browser.click('취소', page)
  await browser.click('취소', dialog)
  await drafts(intervals([null], [120]))
  await browser.click('취소', page)
  await browser.click('버리기', dialog)
  await waitFor(() => getVisible(page + ' dl'), 'discarded draft')
  assert.equal(browser.proxy.settingsWrites.length, 2)

  await edit()
  await browser.click('16회 이상 구간 삭제', page)
  await direct('1회 이상 휴식 (초)', 3600)
  const one = intervals([null], [3600])
  await editLayout(one)
  browser.proxy.fault.beforeSettings = async () => 'reject'
  await save()
  await waitFor(() => browser.proxy.settingsWrites[2]?.result.status === 400, 'rejected PATCH')
  await drafts(one)
  assert.deepEqual(await read(), saved)
  browser.proxy.fault.beforeSettings = null
  const anotherValue = await patch(saved, { rest: intervals([4, null], [39, 41]) })
  await save()
  await waitFor(() => browser.proxy.settingsWrites[4]?.result.status === 409, 'actual write conflict')
  await browser.click('최신 설정 확인', page)
  await waitFor(() => getVisible(page + ' dl[aria-label="최신 저장값"]'), 'latest server comparison')
  await drafts(one)
  await capture('08-conflict')
  assert.equal(browser.proxy.settingsWrites.length, 5)
  assert.deepEqual(await read(), anotherValue)
  await save()
  saved = await assertWrite(5, anotherValue, one)
  const oneSaved = saved
  for (const width of [320, 393, 430]) { await viewport(width); await readLayout(one, width) }
  await capture('09-one-saved')

  const routine = await check(browser, 'POST', '/api/v1/routines', 201, {
    id: crypto.randomUUID(), dataGeneration: saved.dataGeneration, name: 'L02 휴식 경계 검증',
    weightPlacements: [{ id: crypto.randomUUID(), standardExerciseId: browser.evidence.catalog.weightExerciseId,
      manufacturerId: null, loadType: 'PLATE', setCount: 3, minReps: 4, maxReps: 8, initialWeightKg: '60' }],
    cardioPlacements: [],
  })
  const policy = intervals([7, null], [0, 3600])
  saved = await patch(saved, { rest: policy })
  await browser.evaluate("history.replaceState(null, '', '/'); location.reload()")
  await browser.click(await waitFor(() => browser.evaluate(`document.querySelector('[aria-label="홈"] [data-dropdown-label$="루틴 선택"]')?.dataset.dropdownLabel`).catch(() => null),
    'routine chooser'), '[aria-label="홈"]')
  await waitFor(() => browser.evaluate(`(() => {
    const b = [...document.querySelectorAll('[aria-label="선택할 루틴"] button')].find(e => e.querySelector('strong')?.textContent === ${JSON.stringify(routine.name)});
    if (!b || b.disabled) return false; b.click(); return true;
  })()`), 'synthetic routine choice')
  await browser.click('운동 시작', '[aria-label="홈"]')
  await browser.click('준비운동 완료', frame)
  await browser.click('운동 시작하기', frame)
  const session = (await check(browser, 'GET', '/api/v1/workout-sessions/active', 200)).session
  const exercise = session.initialPlan.weightExercises[0].sessionExerciseId
  await direct('1세트 이번 반복 횟수', 4, '[data-swipe-current]')
  await browser.click('1세트 완료', '[data-swipe-current]')
  const started = await waitFor(async () => (await localWorkout(session.id))?.rests[exercise], 'persisted variable rest')
  assert.equal(started.seconds, 3600)
  assert.equal(Date.parse(started.endsAt) - Date.parse(started.startedAt), 3_600_000)
  await capture('10-real-rest')
  saved = await patch(saved, { rest: intervals([8, null], [0, 12]) })
  await browser.send('Page.reload')
  await waitFor(async () => await getVisible(frame) || await browser.evaluate(`[...document.querySelectorAll('[aria-label="홈"] button')]
    .some(b => b.getClientRects().length && !b.disabled && b.textContent.trim() === '운동 이어가기')`), 'workout or resume after reload')
  if (!await getVisible(frame)) await browser.click('운동 이어가기', '[aria-label="홈"]')
  await waitFor(() => getVisible(frame), 'workout resumed')
  assert.deepEqual((await localWorkout(session.id)).rests[exercise], started)
  await browser.click('휴식 종료', frame)
  if (await browser.evaluate(`[...document.querySelectorAll('${frame} button')].some(b => b.getClientRects().length && b.textContent.trim() === '운동 시작하기')`)) {
    await browser.click('운동 시작하기', frame)
  }
  await direct('2세트 이번 반복 횟수', 4, '[data-swipe-current]')
  await browser.click('2세트 완료', '[data-swipe-current]')
  const completed = await waitFor(async () => {
    const state = await localWorkout(session.id)
    return state?.snapshot.performedSets.length === 2 && state
  }, 'new zero-second rest')
  assert.equal(completed.rests[exercise], undefined)
  assert.deepEqual(completed.snapshot.performedSets.map(row => row.reps), [4, 4])
  assert.deepEqual((await read()).alerts, defaults.alerts)
  await waitFor(async () => (await check(browser, 'GET', '/api/v1/workout-sessions/' + session.id, 200))
    .snapshot.state.performedSets.length === 2, 'both completed sets stored by Spring')

  const second = await launchV22Browser(run, '.', { frontendPort: Number(port) + 1, shortProfile: true, captureEvidence: false })
  try {
    await login(second, 'other-' + crypto.randomUUID() + '@example.invalid')
    const other = await read(second)
    assert.notEqual(other.userId, defaults.userId)
    assert.deepEqual(other.rest, defaults.rest)
    await second.click('설정')
    await second.click('로그아웃')
    await second.click('로그아웃', dialog)
    await login(second, email)
    assert.deepEqual(await read(second), saved)
    await open(second)
  } finally { await second.close() }

  await writeFile(join(browser.directory, 'l02-result.json'), JSON.stringify({
    migrations: browser.evidence.migrations,
    request: browser.proxy.settingsWrites[5].body, response: oneSaved,
    workout: { targetMaxReps: 8, performedReps: [4, 4], originalEndsAt: started.endsAt, nextRestSeconds: 0 },
    settingsWrites: browser.proxy.settingsWrites.map(x => ({ status: x.result.status, forwarded: x.result.forwarded })),
  }, null, 2))
  console.log('PASS V58 interval editing, responsive layout, conflicts, timer restore, account and device settings')
} catch (error) {
  await capture('failure').catch(() => {})
  console.error(await browser.text().catch(() => ''))
  throw error
} finally { await browser.close() }
