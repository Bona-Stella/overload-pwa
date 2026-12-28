import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromeExecutable } from '../chrome-executable.mjs'
import { closeChromium } from '../close-chromium.mjs'
import { createReviewFixtureServer } from '../review-server.mjs'
import { onboardingScenarios } from './onboarding-scenarios.ts'

const reviewPath = '/common-ui-preview.html?fixture=onboarding'
const [endpoint, media] = process.argv.slice(2)
const local = endpoint ? null : await createReviewFixtureServer()
if (local) await local.listen()
const origin = endpoint ? new URL(endpoint).origin : `http://127.0.0.1:${local.httpServer.address().port}`
const profile = await mkdtemp(join(tmpdir(), 'p01-'))
const browser = spawn(chromeExecutable(), ['--headless=new', '--no-first-run', '--disable-background-networking',
  '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore', windowsHide: true })
const closed = once(browser, 'exit')
let socket, requestId = 0
const pending = new Map(), errors = [], serviceTraffic = [], persistence = []

async function wait(check, label, timeout = 10500) {
  const until = Date.now() + timeout
  while (Date.now() < until) {
    const value = await check()
    if (value) return value
    await delay(30)
  }
  throw Error(`${label}: ${await evaluate('document.body?.innerText?.slice(0, 900)').catch(() => '')}`)
}

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    pending.set(++requestId, { resolve, reject })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
}

async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  assert.ok(!response.exceptionDetails, response.exceptionDetails?.exception?.description)
  return response.result.value
}

async function viewport(width, height = 844) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: false, deviceScaleFactor: 1 })
}

async function visit(id = '', tier = 'FREE') {
  await send('Page.navigate', { url: `${origin}${reviewPath}&tier=${tier}${id ? `&scenario=${id}` : ''}` })
  await wait(() => evaluate(id ? `document.querySelector('[data-onboarding-scenario=${JSON.stringify(id)}][data-onboarding-ready=true]') !== null`
    : `document.querySelector('nav[aria-label="시나리오 목록"]') !== null`), id || 'catalog')
}

async function click(label, selector = 'button') {
  await wait(() => evaluate(`(() => {
    const control = [...document.querySelectorAll(${JSON.stringify(selector)})].find(el => {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[hidden], [inert]') || !el.getClientRects().length) return false
      const text = (el.dataset.dropdownLabel ?? el.getAttribute('aria-label') ?? el.innerText.trim()).replace(/\\s+/g, ' ')
      return ${label instanceof RegExp ? `${label}.test(text)` : `text === ${JSON.stringify(label)}`}
    })
    if (!control) return false
    control.click(); return true
  })()`), String(label))
  await delay(media ? 480 : 90)
}

async function pointerClick(label, selector) {
  const point = await wait(() => evaluate(`(() => {
    const button = [...document.querySelectorAll(${JSON.stringify(selector)})].find(el => !el.disabled && el.getClientRects().length &&
      (el.getAttribute('aria-label') ?? el.innerText.trim()) === ${JSON.stringify(label)})
    if (!button) return null
    button.scrollIntoView({ block: 'nearest' })
    const box = button.getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  })()`), label)
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
  if (media) await delay(480)
}

const text = value => wait(() => evaluate(`document.body.innerText.includes(${JSON.stringify(value)})`), value)
const screen = value => wait(() => evaluate(`document.querySelector('[data-onboarding-screen="${value}"]') !== null`), value)
const tools = async label => { await click(/검수 도구 (열기|다시 표시)/); await click(label, 'dialog[open] button') }
const pick = async (name = /가슴·삼두/, all = true) => {
  await click(/^(오늘 할 루틴 선택|오늘만 다른 루틴 선택)$/)
  if (all) await click('전체')
  await click(name, '[data-dropdown-item]')
}

async function picture(name) {
  if (!media) return
  await delay(180)
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(media, name + '.png'), Buffer.from(data, 'base64'))
}

async function finishWorkout(shot) {
  const warmup = await evaluate(`Array.from(document.querySelectorAll('button')).some(x => x.getClientRects().length && x.innerText.trim()==='준비운동 완료')`)
  if (warmup) await click('준비운동 완료')
  const first = await evaluate(`Array.from(document.querySelectorAll('button')).some(x => x.getClientRects().length && x.innerText.trim()==='운동 시작하기')`)
  if (first) await click('운동 시작하기')
  await click('1세트 완료')
  await click('운동 종료')
  await click('운동 종료', 'dialog[open] button')
  await screen('summary')
  await picture(shot)
  await click('홈으로')
  await screen('home')
}

let cast
async function startVideo(name) {
  if (!media) return
  const frames = join(media, 'frames-' + name)
  await mkdir(frames, { recursive: true })
  cast = { frames, count: 0, writes: [], times: [] }
  await send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 })
}

async function stopVideo() {
  if (!cast) return
  await delay(650)
  await send('Page.stopScreencast')
  const { times, frames, writes } = cast
  cast = undefined
  await Promise.all(writes)
  const entries = times.flatMap(({ file, timestamp }, index) => [
    `file '${file}'`, `duration ${times[index + 1] ? Math.max(1 / 120, times[index + 1].timestamp - timestamp) : 0.65}`,
  ])
  await writeFile(join(frames, 'timing.txt'), [...entries, `file '${times.at(-1).file}'`].join('\n'))
}

const readFailure = '최신 루틴과 일정을 불러오지 못했어요.'
const createdTitle = '루틴 생성 완료'
const recordedToday = '오늘 운동을 기록했어요'
const calendarStatus = label => wait(() => evaluate(`document.querySelector('[aria-current="date"]')?.ariaLabel.endsWith(${JSON.stringify(label)})`), label)
const recentRows = () => evaluate(`[...document.querySelectorAll('[aria-label="최근 운동"] [data-session-id]')]
  .map(card => ({ id: card.dataset.sessionId, version: card.dataset.sessionVersion, text: card.innerText }))`)

async function checkSpotlight() {
  const guide = '[data-guide-step]'
  const at = step => wait(() => evaluate(`document.querySelector('[data-guide-step="${step}"] #spot-title') !== null`), 'guide ' + step)
  const open = async id => {
    await send('Page.navigate', { url: origin + '/common-ui-preview.html?fixture=spotlight&scenario=' + id })
    await wait(() => evaluate(`document.querySelector('[data-onboarding-scenario="${id}"]') !== null`), id)
  }
  const home = async () => {
    await wait(() => evaluate(`!document.querySelector('[data-guide-step], dialog[open]') && document.body.innerText.includes('첫 루틴을 준비해 보세요')`), 'restore home')
    assert.doesNotMatch(await evaluate('document.body.innerText'), /가슴·삼두|운동 시작|오늘 할 루틴 선택/)
  }
  for (const id of ['complete', 'skip']) { await open(id); await home() }
  for (const step of [1, 2, 3]) {
    await open('step-' + step); await at(step)
    assert.equal(await evaluate("document.querySelector('#spot-progress').textContent.includes('예시')"), step > 1)
    await click('가이드 건너뛰기'); await home()
    assert.equal(await evaluate("document.activeElement.dataset.homeSetupTarget"), 'create')
  }
  await open('start'); await at(1)
  assert.equal(await evaluate(`document.querySelector('#spot-title').parentElement.querySelector('button:disabled') !== null`), true)
  for (const step of [2, 3, 2, 1, 2, 3]) {
    await click(step > Number(await evaluate(`document.querySelector('[data-guide-step]').dataset.guideStep`)) ? '다음' : '이전', '[role=dialog] button')
    await at(step)
    assert.equal(await evaluate(`document.getAnimations().some(a => a.id.startsWith('home-setup-')) || !!document.querySelector('[data-guide-step] [data-loading-skeleton]')`), false)
  }
  await click('완료', '[role=dialog] button'); await home()
  await tools('처음부터 다시 보기'); await at(1)
  await click('루틴 만들기', guide + ' button'); await screen('create')
  await open('step-1'); await click('루틴 가져오기', guide + ' button'); await screen('import')
  await open('step-2'); await click('오늘 할 루틴 선택', guide + ' button')
  await wait(() => evaluate(`(() => {
    const root = document.querySelector('[data-guide-step]')
    const trigger = root.querySelector('[data-dropdown=content]').getBoundingClientRect()
    const list = root.querySelector('[data-dropdown-panel]')?.getBoundingClientRect()
    const spot = root.querySelector('[data-spotlight]')
    const rect = spot.getBoundingClientRect()
    return list && Math.abs(rect.top - Math.min(trigger.top, list.top) + 7) < 1 &&
      Math.abs(rect.bottom - Math.max(trigger.bottom, list.bottom) - 7) < 1 &&
      getComputedStyle(spot).boxShadow.includes('0.76') && !root.querySelector('#spot-title').offsetHeight &&
      root.querySelector('[data-guide-skip]').offsetHeight >= 44 && document.querySelector('nav[data-collapsed]').inert
  })()`), 'expanded spotlight')
  await click(/휴식/, guide + ' [data-rest-option]')
  await text('휴식은 예시 운동에 포함되지 않아요.')
  await click('오늘 할 루틴 선택', guide + ' button')
  await click('가이드 건너뛰기'); await home()
  await open('step-2'); await click('오늘 할 루틴 선택', guide + ' button')
  await click(/가슴·삼두/, '[data-dropdown-item]'); await at(3)
  await text('운동은 이렇게 시작해요')
  await click('운동 시작', guide + ' button'); await screen('workout')
  await open('step-3'); await at(3)
  await evaluate("document.querySelector('[data-guide-step] [data-click-action=start]').remove()")
  await wait(() => evaluate("!document.querySelector('[data-spotlight]').getClientRects().length"), 'missing target')
  await click('가이드 건너뛰기'); await home()
  console.log('PASS R01: example, focus, expanded bounds, rest, list skip, updated title, missing target')
  console.log('PASS spotlight: six entries, reverse, complete, skip, replay, create, import, select and START')
}

async function checkRoutineGuide() {
  const open = async id => {
    await send('Page.navigate', { url: origin + '/common-ui-preview.html?fixture=spotlight-routines&scenario=' + id })
    await wait(() => evaluate("!!document.querySelector('[data-routine-guide]')"), id)
  }
  const at = step => wait(() => evaluate(`document.querySelector('#spot-progress')?.textContent === '${step} / 5${step === 1 ? '' : '예시'}'`), 'routine guide ' + step)
  const move = async (label, step) => {
    await click(label, '[role=dialog] button')
    await at(step)
  }
  const rows = () => evaluate(`[...document.querySelectorAll('button[data-dropdown-label$="요일 루틴"]')].map(el => el.innerText)`)
  await open('planned')
  await at(1)
  for (const step of [2, 3, 4, 5]) await move('다음', step)
  assert.deepEqual(await rows(), ['가슴·삼두', '휴식', '등·이두', '휴식', '하체', '휴식', '휴식'])
  for (const step of [4, 3, 2, 1]) await move('이전', step)
  await click('가이드 건너뛰기')
  await wait(() => evaluate("document.querySelectorAll('[data-routine-detail]').length === 4"), 'original routines')
  assert.doesNotMatch(await evaluate('document.body.innerText'), /가슴·삼두|등·이두/)
  await open('step-3')
  await click('주간 일정 편집')
  await at(4)
  for (const [day, value] of [['월', '휴식'], ['화', '하체']]) {
    await click(day + '요일 루틴')
    await wait(() => evaluate("!!document.querySelector('[data-expanded]')"), 'highlighted list')
    await click(value, '[role=option]')
  }
  await move('다음', 5)
  assert.deepEqual(await rows(), ['휴식', '하체', '등·이두', '휴식', '하체', '휴식', '휴식'])
  await click('일정 저장')
  await click('취소', 'dialog button')
  await wait(() => evaluate("!document.querySelector('dialog[open]')"), 'dismiss confirmation')
  await at(5)
  await click('일정 저장')
  await click('저장', 'dialog button')
  await wait(() => evaluate(`document.querySelectorAll('[aria-label="루틴 주간 일정"] [aria-label*="하체"]').length === 2`), 'memory schedule')
  await open('step-5')
  await at(5)
  await click('완료', '[role=dialog] button')
  await wait(() => evaluate("!!document.querySelector('[data-routine-guide=complete]')"), 'complete without save')
  assert.equal(await evaluate("document.querySelectorAll('[data-routine-detail]').length"), 0)
  await open('step-4')
  for (const day of ['월', '수', '금', '일']) {
    await click(day + '요일 루틴')
    await wait(() => evaluate("!!document.querySelector('[data-expanded]')"), 'rest options')
    await click('휴식', '[role=option]')
  }
  await move('다음', 5)
  await text('저장할 변경 사항이 없어요')
  assert.equal(await evaluate("document.querySelector('form button[type=submit]').disabled"), true)
  await move('이전', 4)
  assert.equal(await evaluate("document.querySelector('[data-spot-target] button').dataset.dropdownLabel"), '일요일 루틴')
  await click('가이드 건너뛰기')
  console.log('PASS unchanged schedule with disabled submit, previous day retained')
  console.log('PASS routine spotlight: forward/reverse, restoration, rest, custom assignment, cancel/save and completion')
}

async function checkR01() {
  // The assertions here use the product headings and controls, independently of the scenario seed.
  await visit('create-refresh-failed')
  await wait(() => evaluate(`document.querySelector('dialog[open] [data-dialog-heading]')?.textContent === ${JSON.stringify(createdTitle)}`), createdTitle)
  assert.equal(await evaluate(`document.querySelector('dialog[open] dd')?.textContent`), '가슴·삼두')
  assert.equal(await evaluate(`document.querySelector('[aria-label="오늘의 루틴"] h2')?.textContent`), readFailure)
  assert.equal(await evaluate(`Array.from(document.querySelectorAll('dialog[open] button')).some(button => button.innerText.trim() === '배정하기' && !button.disabled && button.getAttribute('aria-disabled') !== 'true')`), true)
  await picture('after-create-refresh-modal')
  await startVideo('r01-create-refresh')
  await click('나중에', 'dialog[open] button'); await text(readFailure)
  await picture('after-create-dismissed')
  await click('새로고침', 'button[data-refresh]'); await text('오늘 할 루틴을 선택하세요')
  await picture('after-create-recovery')
  await click('오늘 할 루틴 선택')
  assert.equal(await evaluate(`[...document.querySelectorAll('button[data-dropdown-item] strong')].filter(el => el.textContent === '가슴·삼두').length`), 1)
  await click(/가슴·삼두/, '[data-dropdown-item]'); await click('운동 시작'); await screen('workout')
  await stopVideo()
  await visit('create-refresh-failed'); await text(createdTitle)
  await click('닫기', 'dialog[open] button'); await text(readFailure)
  assert.equal(await evaluate(`document.querySelector('dialog[open]') === null`), true)
  await visit('create-refresh-failed'); await text(createdTitle)
  await click('배정하기', 'dialog[open] button'); await screen('schedule')
  console.log('PASS 11-02 product modal, enabled assignment, both dismissals, read-only retry, single routine and START')

  for (const [action, label, result] of [['delete', '삭제', '오늘 예정'], ['correct', '정정', '기준 미달']]) {
    await visit('remote-workout-corrected'); await text(recordedToday); await calendarStatus('전체 달성')
    const before = await evaluate('performance.timeOrigin')
    await startVideo('r01-remote-' + action)
    await tools('같은 날 다른 유효 운동 추가'); await text('새 루틴 · 등·이두')
    const originalRows = await recentRows()
    assert.equal(originalRows.length, 2)
    const extra = originalRows.find(row => row.text.includes('새 루틴 · 등·이두'))
    assert.ok(extra)
    await tools(`다른 기기 기록 ${label} 반영`); await calendarStatus(result)
    await text(recordedToday)
    await wait(async () => (await recentRows()).length === 1, 'one remaining performed record')
    assert.deepEqual(await recentRows(), [extra])
    const planName = await evaluate(`document.querySelector('[aria-label="이번 주 일정"]').innerText`)
    assert.match(planName, /가슴·삼두/)
    await picture(`after-remote-${action}-with-survivor`)
    await tools('초기 상태로 복원'); await text(recordedToday); await calendarStatus('전체 달성')
    await tools(`다른 기기 기록 ${label} 반영`); await calendarStatus(result)
    await text('아직 운동 기록이 없어요')
    assert.equal(await evaluate(`document.querySelector('[aria-label="오늘의 루틴"] h2')?.textContent === ${JSON.stringify(recordedToday)}`), false)
    assert.equal(await evaluate(`performance.timeOrigin === ${before} && new URL(location.href).searchParams.get('scenario') === 'remote-workout-corrected'`), true)
    await picture(`after-remote-${action}-last`)
    await stopVideo()
  }
  console.log('PASS 11-11 separate delete and correction, survivor and last record, retained plan, recalculated achievement and reset without reload')

  await visit('routine-chosen'); await text('운동 시작')
  await startVideo('r01-settings')
  await click('설정', '[data-tab="settings"]'); await screen('settings'); await text('세트 사이 휴식')
  assert.equal(await evaluate(`document.querySelector('[data-tab="settings"]')?.getAttribute('aria-current')`), 'page')
  assert.equal(await evaluate(`document.querySelector('input[type="file"]')`), null)
  await picture('after-settings-tab')
  await click(/세트 사이 휴식/, 'section[aria-label="설정"] button'); await text('세트 사이 휴식')
  await click('홈', '[data-tab="home"]'); await screen('home'); await text('운동 시작')
  await stopVideo()
  console.log('PASS Settings opens the reused settings fixture and preserves Home selection')

  for (const [id, expected] of [['create-filled', '벤치 프레스'], ['routine-created', createdTitle], ['import-file-single', 'overload-single.json'],
    ['import-file-multiple', 'overload-multiple.json'], ['create-refresh-failed', createdTitle], ['retry-succeeded', '오늘 할 루틴을 선택하세요']]) {
    await visit(id); await text(expected); await delay(60)
    const entry = await evaluate('window.onboardingEntry')
    assert.deepEqual(entry.intermediate, [], id)
    assert.match(entry.first, new RegExp(expected), id)
    await picture(`after-entry-${id}`)
  }
  console.log('PASS first visible frame contains the target for routine input, creation dialogs, JSON selection and read recovery')
}

try {
  if (media) await mkdir(media, { recursive: true })
  const [port] = await wait(() => readFile(join(profile, 'DevToolsActivePort'), 'utf8').then(content => content.trim().split(/\r?\n/), () => false), 'Chromium startup')
  const tabs = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json())
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await once(socket, 'open')
  socket.addEventListener('message', event => {
    const packet = JSON.parse(event.data)
    const handler = pending.get(packet.id)
    if (handler) { pending.delete(packet.id); packet.error ? handler.reject(Error(packet.error.message)) : handler.resolve(packet.result) }
    if (packet.method === 'Runtime.exceptionThrown') errors.push(packet.params.exceptionDetails.exception?.description)
    if (packet.method === 'Runtime.consoleAPICalled' && packet.params.args[0]?.value === 'P01 persistence') persistence.push(packet.params.args[1]?.value)
    if (packet.method === 'Network.requestWillBeSent' && /\/(api|oauth2|__review)\//.test(new URL(packet.params.request.url).pathname)) serviceTraffic.push(packet.params.request.url)
    if (packet.method === 'Page.screencastFrame') {
      void send('Page.screencastFrameAck', { sessionId: packet.params.sessionId })
      if (!cast) return
      const file = `${String(++cast.count).padStart(6, '0')}.jpg`
      cast.times.push({ file, timestamp: packet.params.metadata.timestamp })
      cast.writes.push(writeFile(join(cast.frames, file), Buffer.from(packet.params.data, 'base64')))
    }
  })
  for (const domain of ['Page', 'Network', 'Runtime']) await send(domain + '.enable')
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    for (const [prototype, keys] of [[Storage.prototype, ['getItem', 'setItem', 'removeItem', 'clear']],
      [IDBFactory.prototype, ['open', 'deleteDatabase']], [CacheStorage.prototype, ['open', 'match', 'keys', 'delete']],
      [ServiceWorkerContainer.prototype, ['register']]]) {
      for (const key of keys) {
        const original = prototype[key]; prototype[key] = function (...args) { console.log('P01 persistence', key); return original.call(this, ...args) }
      }
    }
    window.onboardingEntry = { intermediate: [], first: '' };
    const sampleEntry = () => {
      const root = document.querySelector('[data-onboarding-ready]');
      const shell = root?.querySelector('.app-shell');
      if (shell && getComputedStyle(shell).visibility === 'visible') {
        if (root.dataset.onboardingReady === 'false') onboardingEntry.intermediate.push(root.dataset.onboardingScreen);
        else { onboardingEntry.first = shell.innerText; return; }
      }
      requestAnimationFrame(sampleEntry);
    };
    requestAnimationFrame(sampleEntry);
  ` })
  await viewport(393)
  await visit()
  const items = await evaluate(`[...document.querySelectorAll('nav[aria-label="시나리오 목록"] a')].map(a => ({ id: new URL(a.href).searchParams.get('scenario'), title: a.textContent.trim() }))`)
  assert.equal(items.length, 82)
  assert.equal(new Set(items.map(item => item.id)).size, items.length)
  assert.equal(await evaluate("document.querySelectorAll('nav details').length"), 11)
  await checkSpotlight()
  await checkRoutineGuide()
  await checkR01()
  await picture('scenario-list')
  const failures = []
  if (!process.env.P01_PATHS_ONLY) for (const item of items) {
    try {
      await visit(item.id)
      assert.equal(await evaluate("!!document.querySelector('[data-guide-step]')"), false)
      assert.equal(await evaluate(`document.querySelector('[data-onboarding-error]')?.textContent ?? null`), null)
      const seed = onboardingScenarios.find(scenario => scenario.id === item.id)
      await screen(seed.screen ?? 'home')
      if (seed.offer || seed.action === 'end') assert.equal(await evaluate(`Boolean(document.querySelector('dialog[open]'))`), true)
      if (seed.workout === 'performing') await text('세트 기록')
      if (seed.action === 'choose' || seed.action === 'change') {
        await wait(() => evaluate(`Array.from(document.querySelectorAll('button')).some(button => button.innerText.trim() === '운동 시작' && !button.disabled)`), 'enabled Start')
      }
      if (seed.records === 'partial' && seed.plan === 'assigned') {
        await wait(() => evaluate(`Boolean(document.querySelector('[aria-current=date][aria-label$="부분 달성"]'))`), 'official PARTIAL')
      }
      if (seed.plan === 'preserved' && seed.count) {
        await text('오늘 운동을 기록했어요')
        await text('운동 기록은 기록 탭에서 확인할 수 있어요.')
      }
      assert.ok(await evaluate('document.body.innerText.trim().length > 20'))
      console.log(`PASS ${item.title} ${item.id}`)
    } catch (error) { failures.push({ id: item.id, error: error.message }); console.log('FAIL', item.id, error.message) }
  }
  assert.deepEqual(failures, [])
  for (const width of process.env.P01_PATHS_ONLY ? [] : [320, 375, 393, 430, 1280]) {
    await viewport(width)
    for (const scenario of ['empty-home', 'routine-created', 'chooser-open', 'workout-end-confirm', 'recreated-after-deletion', 'create-refresh-failed', 'remote-workout-corrected']) {
      await visit(scenario)
      const gap = await evaluate('document.documentElement.scrollWidth - innerWidth')
      assert.ok(gap <= 1, `${scenario} at ${width}px overflows by ${gap}px`)
      await picture(`${scenario}-${width}`)
    }
    await visit('empty-home'); await click('설정', '[data-tab="settings"]'); await screen('settings')
    assert.ok(await evaluate('document.documentElement.scrollWidth - innerWidth <= 1'), `settings overflows at ${width}px`)
    console.log(`PASS responsive ${width}px`)
  }
  await viewport(393)
  await visit('empty-home')
  await startVideo('route-A')
  await text('첫 루틴을 준비해 보세요')
  await click('루틴 만들기'); await screen('create')
  await tools('예시 루틴 입력')
  await text('벤치 프레스')
  await wait(() => evaluate(`document.querySelector('button[aria-label="설정 중량"]')?.innerText.includes('40')`), '40kg fixture input')
  await click('루틴 생성', 'button[type=submit]')
  await text('루틴 생성 완료'); await picture('creation-home-modal')
  await click('나중에', 'dialog[open] button')
  await pick()
  await click('운동 시작'); await screen('workout')
  await finishWorkout('workout-summary')
  await text('오늘 운동을 기록했어요')
  await text('운동 기록은 기록 탭에서 확인할 수 있어요.')
  await picture('unconfigured-completed')
  await stopVideo()
  console.log('PASS A create → later → select → finish → summary → Home')

  await visit('empty-home'); await startVideo('route-B'); await click('루틴 가져오기'); await screen('import')
  await tools('단일 루틴 예시 파일 선택'); await click('루틴 1개 가져오기'); await click('확인')
  await pick(); await click('운동 시작'); await screen('workout')
  await stopVideo()
  console.log('PASS B JSON → select → start')

  await visit('routine-created'); await startVideo('route-C'); await click('배정하기', 'dialog[open] button'); await screen('schedule')
  const today = await evaluate(`new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',weekday:'long'}).format()`)
  await click(`${today} 루틴`); await click(/가슴·삼두/, 'button[role=option], [role=option] button, button[data-dropdown-item]')
  await click('일정 저장'); await click('저장', 'dialog[open] button'); await screen('home'); await text('가슴·삼두')
  await picture('schedule-applied'); await stopVideo()
  console.log('PASS C assign today → apply schedule → Home')

  await visit('rest-day-home'); await startVideo('route-D'); await pick(); await click('운동 시작'); await finishWorkout('rest-workout-summary')
  await text('오늘은 주간 일정의 휴식일이에요.'); await picture('rest-completed')
  await stopVideo()
  console.log('PASS D genuine scheduled rest → workout → rest-day Home')

  for (const method of ['create', 'import']) {
    await visit('before-last-deletion'); await text('가슴·삼두')
    await startVideo(`route-E-${method}`)
    await click('루틴'); await screen('routines'); await click(/가슴·삼두/, 'button[data-routine-detail]'); await screen('detail')
    await click(/루틴 삭제|^삭제$/); await click('삭제', 'dialog[open] button'); await screen('home')
    if (method === 'create') {
      await click('루틴 만들기'); await tools('예시 루틴 입력'); await text('벤치 프레스')
      await wait(() => evaluate(`document.querySelector('button[aria-label="설정 중량"]')?.innerText.includes('40')`), '40kg fixture input')
      await click('루틴 생성', 'button[type=submit]')
      await click('나중에', 'dialog[open] button')
    } else {
      await click('루틴 가져오기'); await tools('단일 루틴 예시 파일 선택'); await click('루틴 1개 가져오기'); await click('확인')
    }
    await text('오늘 운동을 기록했어요'); await text('운동 기록은 기록 탭에서 확인할 수 있어요.')
    await wait(() => evaluate(`document.querySelector('[aria-current=date][aria-label$="전체 달성"]') !== null && document.querySelector('[aria-label="이번 주 일정"]').innerText.includes('가슴·삼두')`), 'preserved FULL on calendar')
    await picture(`preserved-after-${method}`)
    await pick(/새 루틴/); await click('운동 시작'); await screen('workout')
    await stopVideo()
    console.log(`PASS E preserved plan/record, ${method}, new workout`)
  }

  await visit('remote-workout-ended'); await tools('다른 기기 운동 종료 반영'); await text('오늘 운동을 기록했어요')
  await click(/가슴·삼두/, '[aria-label="최근 운동"] button'); await text('운동 기록 상세'); await click('홈으로')
  await visit('today-record-failed'); await text('오늘 운동 기록을 불러오지 못했어요.'); await click('새로고침', 'button[data-refresh]'); await text('오늘 할 루틴을 선택하세요')
  await visit('overview-delay'); await tools('주간 조회 응답 반영'); await text('가슴·삼두')
  // The host OS may already request reduced motion. Exercise both branches explicitly.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
  await visit('empty-home')
  await startVideo('controls-motion')
  await pointerClick('검수 도구 열기', 'button'); await pointerClick('다음 단계', 'dialog[open] button'); await text('첫 루틴을 준비해 보세요')
  assert.equal(await evaluate('new URL(location.href).searchParams.get("scenario")'), 'empty-home-settled')
  await pointerClick('검수 도구 열기', 'button'); await pointerClick('이전 단계', 'dialog[open] button'); await text('첫 루틴을 준비해 보세요')
  assert.equal(await evaluate('new URL(location.href).searchParams.get("scenario")'), 'empty-home')
  await tools('애니메이션 다시 재생')
  await wait(() => evaluate(`document.getAnimations().some(animation => animation.id === 'home-setup-create' && animation.effect.getTiming().duration === 900)`), '900ms create cue')
  await delay(1000)
  await tools('검수 도구 숨기기'); await click('검수 도구 다시 표시'); await click('현재 단계 다시 보기', 'dialog[open] button')
  await stopVideo()
  await send('Page.reload'); await text('첫 루틴을 준비해 보세요')
  assert.equal(await evaluate('new URL(location.href).searchParams.get("scenario")'), 'empty-home')
  const navigation = await send('Page.getNavigationHistory')
  assert.equal(new URL(navigation.entries[navigation.currentIndex - 1].url).searchParams.get('scenario'), 'empty-home-settled')
  await evaluate('history.back()'); await wait(() => evaluate(`new URL(location.href).searchParams.get('scenario')==='empty-home-settled'`), 'back')
  await evaluate('history.forward()'); await wait(() => evaluate(`new URL(location.href).searchParams.get('scenario')==='empty-home'`), 'forward')
  await visit('routine-created', 'PLUS'); await text('루틴 생성 완료')
  assert.equal(await evaluate('new URL(location.href).searchParams.get("tier")'), 'PLUS')
  await click('나중에', 'dialog[open] button'); await tools('현재 단계 다시 보기'); await text('루틴 생성 완료')
  await send('Page.navigate', { url: `${origin}${reviewPath}&scenario=unknown-scenario` })
  await text('해당 시나리오를 찾지 못했어요.')
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await visit('empty-home'); await text('첫 루틴을 준비해 보세요'); await delay(460)
  assert.equal(await evaluate(`document.getAnimations().some(animation => animation.id.startsWith('home-setup-'))`), false)
  assert.deepEqual(serviceTraffic, [])
  assert.deepEqual(persistence, [])
  assert.deepEqual(errors, [])
  console.log('PASS navigation, motion, reload, history, account tier, remote refresh, API and persistence isolation')
} finally {
  if (cast) await stopVideo().catch(() => {})
  socket?.close()
  await closeChromium(browser, profile, closed)
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {})
  await local?.close()
}
