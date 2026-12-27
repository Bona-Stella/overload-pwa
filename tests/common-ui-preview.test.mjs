import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { chromeExecutable } from './fixtures/chrome-executable.mjs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createReviewFixtureServer } from './fixtures/review-server.mjs'
import { checkHomeCompletion } from './fixtures/review/check-home-completion.mjs'
import { checkFront18Preview } from './fixtures/review/check-front18-preview.mjs'
import { checkControlFoundation } from './fixtures/review/check-control-foundation.mjs'
import { checkExpandedPreview } from './fixtures/review/check-expanded-preview.mjs'
import { checkCatalog, checkSituations } from './fixtures/review/check-situations.mjs'
import { checkErrorUxPreview } from './fixtures/review/check-error-ux-preview.mjs'
import { auditMessageDialog } from './fixtures/review/modal-audit.mjs'
import { auditRefreshMotion } from './fixtures/review/refresh-audit.mjs'

async function waitFor(check, label, timeout = 12000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const result = await check()
    if (result) return result
    await delay(40)
  }
  assert.fail('Timed out: ' + label)
}

describe('common UI controls', () => {
  let preview
  before(async () => { preview = await openPreview() })
  after(() => preview?.close())

  test('common navigation and responsive modal layout', { timeout: 90000 }, () => preview.run('layout'))
  test('common dialogs, timing and feedback', { timeout: 90000 }, () => preview.run('feedback'))
  test('common header, states and refresh', { timeout: 90000 }, () => preview.run('header'))
  test('common search, filters and routine tags', { timeout: 90000 }, () => preview.run('filters'))
  for (const [section, name] of [
    ['workout', 'workout saving, approval and handoff'], ['history', 'summary retry, correction and deletion'],
    ['account', 'account reauthentication and devices'], ['routine', 'routine and schedule writes'],
    ['records', 'records, catalog and growth retries'], ['settings', 'rest settings conflict and draft'],
    ['home', 'home loading and workout start'], ['release', 'app version and rest alert settings'],
  ]) test('FRONT 18 ' + name, { timeout: 120000 }, () => preview.run('front18-' + section))
  test('common weight, numeric and timer controls', { timeout: 90000 }, () => preview.run('controls'))
})
test('D-02 Home completion and recent records', { timeout: 60000 }, () => runPreview('home'))
test('first-routine guidance uses content height before the weekly schedule is assigned', { timeout: 60000 }, () => runPreview('first-routine-guide'))
test('update, deload and authentication previews use isolated service UI', { timeout: 90000 }, () => runPreview('expanded'))
test('every preview situation opens its product screen without preparation', { timeout: 300000 }, () => runPreview('situations'))
test('preview list opens a situation, moves between them and returns', { timeout: 60000 }, () => runPreview('catalog'))
test('D-R02 error preview recovers, copies details and restores focus', { timeout: 90000 }, () => runPreview('error-ux'))
test('error report preview walks from the error to the inquiry result for every answer', { timeout: 90000 }, () => runPreview('error-report'))
test('WORK 02-C card preview switches scenarios and themes without account requests', { timeout: 60000 }, () => runPreview('record-cards'))
test('WORK 02-H authentication preview exercises OTP and account states at four widths', { timeout: 90000 }, () => runPreview('auth-account'))
test('WORK 02-I account stages animate without restarting live inputs', { timeout: 90000 }, () => runPreview('auth-motion'))
test('WORK 03-A-01 welcome preview keeps controls stable across slides and viewport sizes', { timeout: 90000 }, () => runPreview('welcome'))
test('WORK 03-A-03 welcome preview rotates weeks, pauses, resumes and honors manual input', { timeout: 150000 }, () => runPreview('welcome-motion'))

test('WORK 03 common preview separates record modes and moves through actual and rest periods', { timeout: 90000 }, () => runPreview('work03'))
test('WORK E shares chart selection, weekly controls and recent workout heading', { timeout: 120000 }, () => runPreview('work-e'))
test('activity total shows zero for empty records and keeps failed reads recoverable', { timeout: 60000 }, () => runPreview('activity-total'))
test('WORK 03 calendar publishes complete months and blocks background controls', { timeout: 90000 }, () => runPreview('calendar'))
test('WORK 03 calendar keeps header coordinates through four, five and six rows', { timeout: 90000 }, () => runPreview('calendar-anchor'))
test('WORK 03 history publishes searches atomically', { timeout: 90000 }, () => runPreview('history-controls'))
test('WORK 03 home preview renders the moon and progress bar together', { timeout: 90000 }, () => runPreview('home-analysis'))
test('WORK 09 deload settings save, review conflicts and restore defaults', { timeout: 90000 }, () => runPreview('deload-settings'))
test('WORK G-04 deload whole-row touch and shared layout motion', { timeout: 120000 }, () => runPreview('deload-motion'))
test('WORK 06 shows one-line weight captions in the workout preview', { timeout: 90000 }, () => runPreview('weight-card'))
test('WORK 05-R03 centers the shared routine weight fields in both modes', { timeout: 90000 }, () => runPreview('routine-centers'))

test('common preview switches account tier across settings, videos and deload at three widths', { timeout: 240000 }, () => runPreview('tiers'))

async function runPreview(focus) {
  const preview = await openPreview()
  try { await preview.run(focus) } finally { await preview.close() }
}

async function openPreview() {
  const directory = resolve('logs/common-ui-preview')
  await mkdir(directory, { recursive: true })
  const profile = await mkdtemp(resolve(directory, 'browser-'))
  const requests = [], exceptions = [], pending = new Map()
  let vite, chrome, socket, lastId = 0, screencast

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++lastId
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
  }
  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    assert.ok(!response.exceptionDetails, response.exceptionDetails?.exception?.description)
    return response.result.value
  }
  async function click(label, selector = 'button') {
    await waitFor(() => evaluate(`(() => {
      const button = [...document.querySelectorAll(${JSON.stringify(selector)})].find(button => {
        const labelled = button.getAttribute('aria-labelledby')?.split(' ').map(id => document.getElementById(id)?.textContent ?? '').join(' ').trim()
        return !button.disabled && button.getClientRects().length && (button.ariaLabel || labelled || (button.querySelector('svg[data-glyph=add]') ? button.textContent : button.innerText).trim()) === ${JSON.stringify(label)}
      })
      if (!button) return false
      button.focus()
      button.click()
      return true
    })()`), label)
  }
  async function key(key, code, windowsVirtualKeyCode) {
    const event = { key, code, windowsVirtualKeyCode }
    await send('Input.dispatchKeyEvent', key === 'Enter'
      ? { ...event, type: 'keyDown', text: '\r' }
      : { ...event, type: 'rawKeyDown' })
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' })
  }
  async function capture(name, selector) {
    if (!process.env.OVERLOAD_CAPTURE_COMMON_UI) return
    if (selector) await evaluate(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:'center'})`)
    await delay(200)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(resolve(directory, name + '.png'), Buffer.from(data, 'base64'))
  }
  const fit = width => evaluate(`document.documentElement.scrollWidth <= ${width}`)
  const modalClosed = () => waitFor(() => evaluate("!document.querySelector('dialog[open]')"), 'dialog closed')
  const status = label => waitFor(() => evaluate(`[...document.querySelectorAll('[role="status"]')].some(e => e.textContent === ${JSON.stringify(label)})`), label)
  const settings = '[data-loading-example]'
  const layout = selector => evaluate(`(() => {
    const area = document.querySelector(${JSON.stringify(selector)})
    const markers = [...area.querySelectorAll('.app-card, ul, li, [class*="skeletonSlot"]')]
    return [area, ...markers, area.closest('section')?.nextElementSibling].filter(Boolean).map(element => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return [x, y + scrollY, width, height]
    })
  })()`)
  const assertLogo = async () => {
    await waitFor(() => evaluate("document.querySelector('header img')?.naturalWidth === 3624"), '4x OVERLOAD image decoded')
    assert.equal(await evaluate(`(() => {
      const img = document.querySelector('header img'), header = img.closest('header')
      const box = img.getBoundingClientRect(), row = header.getBoundingClientRect()
      const title = header.querySelector('h1').getBoundingClientRect()
      return img.alt === 'OVERLOAD' && img.naturalHeight === 428 && !img.closest('a, button') &&
        Math.abs(box.width - Math.min(148, Math.max(112, innerWidth * .35))) < .02 &&
        Math.abs(box.width / box.height - 3624 / 428) < .02 &&
        Math.abs(box.right - row.right) < 1 && title.right < box.left &&
        Math.abs((box.top + box.bottom - row.top - row.bottom) / 2) < 1
    })()`), true, 'logo ratio, bounds and alignment')
  }
  const tags = '[data-routine-tag-list]'
  const search = '[aria-label="운동량 추이 검색 예시"]'
  const longTag = '상체 보조 · 어깨 안정화 운동'
  const dialogs = []
  const front18Layouts = [320, 375, 393, 430, 1280].map(width => ({ width }))
  const clickItem = (selector, title) => waitFor(() => evaluate(`(() => {
    const option = [...document.querySelectorAll(${JSON.stringify(selector + ' [role="option"]:not(:disabled)')})]
      .find(element => element.querySelector('strong')?.textContent === ${JSON.stringify(title)})
    if (!option) return false
    option.focus()
    option.click()
    return true
  })()`), title)

  try {
    const published = process.env.OVERLOAD_COMMON_UI_REVIEW_URL
    if (!published) { vite = await createReviewFixtureServer(); await vite.listen() }
    chrome = spawn(chromeExecutable(), [
      '--headless', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-extensions', '--user-data-dir=' + profile, 'about:blank',
    ], { windowsHide: true, stdio: 'ignore' })
    const port = await waitFor(async () => {
      try { return Number((await readFile(resolve(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]) }
      catch { return false }
    }, 'Chrome')
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
    socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
    socket.onmessage = event => {
      const message = JSON.parse(event.data), request = pending.get(message.id)
      if (request) {
        pending.delete(message.id)
        if (message.error) request.reject(Error(message.error.message))
        else request.resolve(message.result)
      }
      if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails)
      if (message.method === 'Page.screencastFrame') {
        if (screencast) screencast.frames.push({ at: performance.now(), data: message.params.data })
        void send('Page.screencastFrameAck', { sessionId: message.params.sessionId }).catch(() => {})
      }
      if (message.method === 'Network.requestWillBeSent' && /^\/(api|oauth2|__review(?:-media)?)(?:\/|$)/.test(new URL(message.params.request.url).pathname)) requests.push(message.params.request.url)
    }
    socket.onclose = () => {
      for (const request of pending.values()) request.reject(Error('Chrome closed'))
      pending.clear()
    }
    await send('Runtime.enable')
    await send('Network.enable')
    return { close, run }
  } catch (error) {
    await close()
    throw error
  }

  async function run(focus) {
    requests.length = 0
    exceptions.length = 0
    const url = process.env.OVERLOAD_COMMON_UI_REVIEW_URL ?? ('http://127.0.0.1:' + vite.httpServer.address().port + (focus === 'home' ? '/home-completion-preview' : '/common-ui-preview.html'))
    if (focus === 'welcome' || focus === 'welcome-motion') {
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const forbidden = () => { throw Error('Welcome preview must use synthetic data only') }
        IDBFactory.prototype.open = forbidden
        Storage.prototype.setItem = forbidden
        Storage.prototype.getItem = forbidden
        if (window.ServiceWorkerContainer) ServiceWorkerContainer.prototype.register = forbidden
      ` })
      const names = ['루틴 관리', '운동 기록', '성장 분석', '디로딩']
      const deck = '[data-welcome-deck]'
      const indicators = '[aria-label="기능 선택"] button'
      const settled = index => waitFor(() => evaluate(`(() => {
        const deck = document.querySelector('${deck}')
        return deck && Math.abs(deck.scrollLeft - deck.clientWidth * ${index}) < 1 &&
          document.querySelectorAll('${indicators}')[${index}]?.getAttribute('aria-current') === 'step' &&
          !deck.hasAttribute('data-moving') && deck.querySelectorAll(':scope > [aria-hidden="false"]').length === 1
      })()`), 'welcome slide ' + index)
      const position = () => evaluate(`(() => {
        const screen = document.querySelector('main[aria-label="OVERLOAD 시작"]')
        return ['header img', '[aria-label="기능 선택"]', '[data-appearance="primary"]', 'footer']
          .map(selector => { const r = screen.querySelector(selector).getBoundingClientRect(); return [r.x, r.y, r.width, r.height] })
      })()`)
      const dimensions = [[320,568], [360,640], [393,852], [430,932], [1280,900]]
      const measurements = {}
      if (focus === 'welcome-motion') {
        const evidence = []
        const phase = (name, state) => waitFor(() => evaluate(`document.querySelector('[data-miniature="${name}"]')?.dataset.miniaturePhase === '${state}'`), name + ' ' + state)
        const snapshot = async name => {
          if (!process.env.OVERLOAD_CAPTURE_WELCOME_MOTION) return
          if (name.endsWith('-complete')) await delay(300)
          const { data } = await send('Page.captureScreenshot', { format: 'png' })
          await writeFile(resolve(directory, 'welcome-motion-' + name + '.png'), Buffer.from(data, 'base64'))
        }
        const startVideo = async name => {
          if (!process.env.OVERLOAD_CAPTURE_WELCOME_MOTION) return
          screencast = { name, frames: [] }
          await send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 393, maxHeight: 852, everyNthFrame: 1 })
        }
        const stopVideo = async () => {
          if (!screencast) return
          const recording = screencast
          await send('Page.stopScreencast')
          const end = performance.now()
          screencast = undefined
          const folder = resolve(directory, 'welcome-motion-' + recording.name)
          await mkdir(folder, { recursive: true })
          const lines = ['ffconcat version 1.0']
          for (const [index, frame] of recording.frames.entries()) {
            const file = `frame-${String(index).padStart(4, '0')}.jpg`
            await writeFile(resolve(folder, file), Buffer.from(frame.data, 'base64'))
            lines.push(`file '${file}'`, `duration ${Math.max(.001, ((recording.frames[index + 1]?.at ?? end) - frame.at) / 1000).toFixed(4)}`)
          }
          assert.ok(recording.frames.length > 10, 'actual animation frames captured')
          lines.push(`file 'frame-${String(recording.frames.length - 1).padStart(4, '0')}.jpg'`)
          await writeFile(resolve(folder, 'frames.ffconcat'), lines.join('\n') + '\n')
        }
        const viewport = () => send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
        const navigate = async suffix => {
          const navigation = await send('Page.navigate', { url: url + '?fixture=welcome&motion=' + suffix })
          assert.ok(!navigation.errorText, navigation.errorText)
          await settled(0)
        }
        const inactive = () => evaluate(`document.querySelector('[aria-label="주요 기능"]').dataset.automatic === 'false'`)
        const read = name => evaluate(`document.querySelector('[data-miniature="${name}"]').innerText`)
        const record = (name, state) => evidence.push({ name, state, timeMs: Math.round(performance.now() - started) })
        const visitTimes = []
        let started = performance.now()
        await viewport()
        await navigate('auto')
        started = performance.now()
        await startVideo('automatic')
        const fixed = await position()
        visitTimes.push(0)
        await phase('routine', 'initial'); await snapshot('routine-initial'); record('routine', 'initial')
        const week = () => evaluate(`document.querySelector('[data-miniature=routine] [data-week-start][aria-hidden=false]')?.dataset.weekStart`)
        assert.match(await read('routine'), /1주차 일정/)
        assert.equal(await week(), '2026-12-07')
        await phase('routine', 'rotate'); await snapshot('routine-mid'); record('routine', 'rotate')
        for (let sample = 0; sample < 4; sample++) {
          assert.equal(await evaluate(`(() => {
            const panels=[...document.querySelectorAll('[data-week-start]')], box=panels[0].parentElement.getBoundingClientRect()
            const height=panels.reduce((total,panel)=>{ const r=panel.getBoundingClientRect(); return total+(getComputedStyle(panel).visibility==='visible'?Math.max(0,Math.min(box.bottom,r.bottom)-Math.max(box.top,r.top)):0) },0)
            return height>=box.height-1
          })()`), true, 'calendar remains visible during week roll')
          await delay(25)
        }
        await waitFor(async () => (await read('routine')).includes('2주차 일정'), 'second week label')
        await phase('routine', 'complete'); await snapshot('routine-complete'); record('routine', 'complete')
        assert.equal(await week(), '2026-12-14')
        assert.match(await read('routine'), /60kg · 3세트/)
        assert.match(await read('routine'), /상체/)
        assert.doesNotMatch(await read('routine'), /PUSH|PULL|LEGS/)
        await settled(1); visitTimes.push(performance.now() - started)
        await phase('workout', 'initial'); await snapshot('workout-initial'); record('workout', 'initial')
        const workout = '[data-miniature="workout"]'
        const workoutState = () => evaluate(`(() => { const card=document.querySelector('${workout}'); return { reps:card.querySelector('tbody tr:last-child td:nth-child(3) span > span:last-child').innerText, filled:card.querySelectorAll('[data-filled]').length, checked:card.querySelectorAll('[data-checked]').length, rows:[...card.querySelectorAll('td,th')].map(e=>[e.offsetWidth,e.offsetHeight]) } })()`)
        const initial = await workoutState()
        assert.equal(initial.reps, '8회'); assert.equal(initial.filled, 2); assert.equal(initial.checked, 2)
        await waitFor(async () => (await workoutState()).reps === '9회', 'third set increments to nine')
        await snapshot('workout-mid'); record('workout', '9 reps')
        await waitFor(async () => (await workoutState()).reps === '10회', 'third set increments to ten')
        await waitFor(async () => { const s = await workoutState(); return s.checked === 3 && s.filled === 2 }, 'completion check before segment')
        await phase('workout', 'complete'); await snapshot('workout-complete'); record('workout', 'complete')
        const complete = await workoutState()
        assert.equal(complete.filled, 3); assert.equal(complete.checked, 3); assert.deepEqual(complete.rows, initial.rows)
        await settled(2); visitTimes.push(performance.now() - started)
        await phase('growth', 'initial'); await snapshot('growth-initial'); record('growth', 'initial')
        assert.match(await read('growth'), /50\s*kg/)
        const growthValue = () => evaluate(`Number(document.querySelector('[data-miniature="growth"] [role="img"]').ariaLabel.match(/[0-9.]+(?=kg)/)[0])`)
        await waitFor(async () => { const value = await growthValue(); return value >= 54 && value <= 56 }, 'growth middle weight')
        assert.equal(await evaluate(`(() => {
          const plot = document.querySelector('[data-miniature="growth"] [role="img"]')
          const box = plot.getBoundingClientRect(), dot = plot.lastElementChild.getBoundingClientRect()
          const kg = 50 + (86 - (dot.y + dot.height / 2 - box.y) / box.height * 100) / 7.2
          const caption = Number(plot.ariaLabel.match(/[0-9.]+(?=kg)/)[0])
          return Math.abs(kg - caption) < .8
        })()`), true, 'chart point and numeric caption follow the same trajectory')
        await snapshot('growth-mid'); record('growth', 'middle')
        await phase('growth', 'complete'); await snapshot('growth-complete'); record('growth', 'complete')
        assert.equal(await growthValue(), 60); assert.match(await read('growth'), /\+10kg/)
        assert.equal(await evaluate(`(() => { const plot=document.querySelector('[data-miniature="growth"] [role="img"]'); const dot=plot.lastElementChild.getBoundingClientRect(); return dot.width === dot.height && dot.width === 8 })()`), true)
        await settled(3); visitTimes.push(performance.now() - started)
        const moon = () => evaluate(`getComputedStyle(document.querySelector('[data-miniature=deload] [data-moon-tone]')).backgroundColor`)
        await phase('deload', 'initial'); await snapshot('deload-initial'); record('deload', 'initial')
        assert.equal(await moon(), 'rgb(108, 147, 198)')
        assert.equal(await evaluate("document.querySelector('[data-miniature=deload]').hasAttribute('data-theme')"), false)
        await waitFor(() => evaluate("document.querySelector('[data-miniature=deload] b[data-reveal][aria-hidden=false]') !== null"), 'deload comparison reveal')
        await delay(120)
        await snapshot('deload-mid'); record('deload', 'middle')
        await phase('deload', 'complete'); await snapshot('deload-complete'); record('deload', 'complete')
        assert.equal(await evaluate("document.querySelector('[data-miniature=deload]').dataset.theme"), 'deload')
        assert.equal(await moon(), 'rgb(120, 184, 154)')
        assert.deepEqual(await evaluate(`[...document.querySelectorAll('[data-miniature=deload] b')].map(n => n.innerText.replaceAll(' ', ''))`),
          ['60kg', '50kg', '3세트', '2세트', '10회', '8회'])
        await waitFor(inactive, 'automatic presentation stops on last slide')
        assert.equal(await evaluate(`document.querySelector('[aria-label="자동 슬라이드 멈추기"]') === null`), true)
        visitTimes.push(performance.now() - started)
        await delay(700); await settled(3)
        assert.deepEqual(await position(), fixed)
        await stopVideo()
        for (let index = 1; index < visitTimes.length; index++) {
          const duration = visitTimes[index] - visitTimes[index - 1]
          assert.ok(duration >= 4600 && duration < 6000, `real display duration ${Math.round(duration)}ms`)
        }
        await send('Emulation.setTouchEmulationEnabled', { enabled: true })
        await navigate('manual')
        await startVideo('manual')
        const pausedMotions = []
        const pauseState = name => evaluate(`(() => {
          const card = document.querySelector('[data-miniature="${name}"]')
          const visual = [...card.querySelectorAll('[data-week-start], [aria-label="주간 일정 자동 순환"], [data-previous-count], tbody tr:last-child, [data-checked], [data-growth-line], [data-growth-point], [data-moon-tone], [data-reveal]')].map(element => {
            const css = getComputedStyle(element), bounds = element.getBoundingClientRect()
            return [css.transform, css.opacity, css.color, css.backgroundColor, css.clipPath, bounds.x, bounds.y, bounds.width, bounds.height]
          })
          return { phase: card.dataset.miniaturePhase, text: card.innerText,
            motions: card.getAnimations({subtree:true}).filter(animation => animation.playState === 'paused')
              .map(animation => ({ time: animation.currentTime, duration: animation.effect.getTiming().duration })), visual }
        })()`)
        const freezeAndResume = async (name, index, hold = 5300, label = name) => {
          await delay(100)
          await click('자동 슬라이드 멈추기')
          await waitFor(() => evaluate(`document.querySelector('[data-paused=true]') !== null`), 'paused ' + name)
          await delay(100)
          const before = await pauseState(name)
          assert.ok(before.motions.length > 0, 'a visible motion paused in ' + name)
          assert.ok(before.motions.some(motion => motion.time > 0 && motion.time < motion.duration), 'motion actually progressed before pausing: ' + name)
          await snapshot(label + '-paused')
          await delay(hold)
          await settled(index)
          assert.deepEqual(await pauseState(name), before, 'timeline and visible motion remain frozen: ' + name)
          assert.equal(await inactive(), false)
          pausedMotions.push({ name: label, heldMs: hold, phase: before.phase, motions: before.motions })
          await click('자동 슬라이드 계속 재생')
          await waitFor(() => evaluate("document.querySelector('[data-paused=true]') === null"), 'resumed ' + name)
        }
        const swipe = async direction => {
          const y = await evaluate(`document.querySelector('${deck} .app-card').getBoundingClientRect().top + 85`)
          const start = direction === 1 ? 335 : 58
          await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y }] })
          for (let step = 1; step <= 7; step++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start - direction * 39 * step, y }] }); await delay(25) }
          await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        }
        await phase('routine', 'rotate'); await freezeAndResume('routine', 0, 1400)
        await phase('routine', 'complete'); await swipe(1); await settled(1); await phase('workout', 'initial')
        assert.equal(await inactive(), true)
        await waitFor(async () => (await workoutState()).reps === '9회', 'manual workout starts')
        await swipe(-1); await settled(0); await phase('routine', 'initial')
        await click(names[3], indicators)
        await delay(70)
        await click(names[1], indicators)
        await delay(70)
        await click(names[3], indicators)
        await settled(3); await phase('deload', 'initial')
        for (const label of ['시작하기', '데모 체험하기', '이용약관', '개인정보 처리방침']) {
          await click(label); await status(label + ' 선택 · 디자인 검수 중')
        }
        await phase('deload', 'complete')
        await click(names[3], indicators); await phase('deload', 'complete')
        await delay(2500); await settled(3); await stopVideo()
        await click(names[1], indicators); await settled(1); await phase('workout', 'initial')
        assert.equal((await workoutState()).reps, '8회')
        await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 1, mobile: true })
        await settled(1)
        await viewport(); await settled(1)
        await navigate('background')
        await phase('routine', 'rotate')
        const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
        try {
          await send('Target.activateTarget', { targetId })
          await waitFor(() => evaluate('document.hidden'), 'welcome tab backgrounded')
          await waitFor(async () => (await pauseState('routine')).motions.length > 0, 'background freezes the running calendar')
          const hidden = await pauseState('routine')
          await delay(5200)
          assert.equal(await evaluate(`document.querySelector('${indicators}[aria-current]').ariaLabel`), names[0])
          assert.deepEqual(await pauseState('routine'), hidden, 'hidden tab preserves the animation and visit clock')
        } finally { await send('Target.closeTarget', { targetId }) }
        await waitFor(() => evaluate('!document.hidden'), 'welcome tab foregrounded')
        await settled(0)
        await phase('routine', 'complete')
        await navigate('pause')
        await phase('routine', 'rotate')
        await freezeAndResume('routine', 0)
        await phase('routine', 'complete')
        await settled(1)
        await waitFor(async () => (await workoutState()).reps === '9회', 'pause in workout')
        await freezeAndResume('workout', 1)
        await waitFor(async () => { const s = await workoutState(); return s.checked === 3 && s.filled === 3 }, 'pause while completion segment fills')
        await freezeAndResume('workout', 1, 5300, 'workout-completion')
        await phase('workout', 'complete')
        await settled(2)
        await waitFor(async () => (await growthValue()) >= 52, 'pause in growth')
        await freezeAndResume('growth', 2)
        await phase('growth', 'complete')
        await settled(3)
        await phase('deload', 'progress')
        await freezeAndResume('deload', 3)
        await phase('deload', 'complete')
        // Selecting a dot while paused cancels the auto sequence and starts that visit.
        await click('자동 슬라이드 멈추기')
        await click(names[0], indicators); await settled(0)
        assert.equal(await inactive(), true)
        assert.equal(await evaluate(`document.querySelector('[aria-label="자동 슬라이드 계속 재생"]') === null`), true)
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
        await phase('routine', 'complete')
        assert.equal(await evaluate(`document.querySelectorAll('[data-miniature-phase=complete]').length`), 4)
        assert.equal(await evaluate(`document.querySelectorAll('[data-theme="deload"][data-miniature=deload]').length`), 1)
        await click(names[2], indicators); await settled(2); await phase('growth', 'complete')
        assert.equal(await growthValue(), 60)
        await snapshot('reduced-motion')
        assert.equal(await inactive(), true)
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
        for (const [index, [width, height]] of [[320,568], [360,640], [430,932], [1280,900]].entries()) {
          await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 })
          await navigate('layout-' + width)
          await click('자동 슬라이드 멈추기')
          const baseline = await position()
          await click(names[index], indicators); await settled(index)
          const name = ['routine', 'workout', 'growth', 'deload'][index]
          await phase(name, 'initial')
          await phase(name, 'complete')
          assert.deepEqual(await position(), baseline, 'motion layout stays fixed at ' + width)
          assert.equal(await fit(width), true, 'motion fits viewport ' + width)
          assert.equal(await evaluate(`[...document.querySelectorAll('[data-miniature]')].every(card =>
            card.scrollWidth <= card.clientWidth + 1 && card.scrollHeight <= card.clientHeight + 1)`), true, 'card bounds fit ' + width)
        }
        await send('Emulation.setTouchEmulationEnabled', { enabled: false })
        await navigate('trackpad')
        await click(names[3], indicators)
        await delay(100)
        const point = await evaluate(`(() => { const r=document.querySelector('${deck}').getBoundingClientRect(); return { x:r.x+r.width/2, y:r.y+80 } })()`)
        await send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...point, deltaX: -260, deltaY: 0 })
        await waitFor(() => evaluate(`(() => {
          const element=document.querySelector('${deck}')
          const index=Math.round(element.scrollLeft/element.clientWidth)
          return !element.hasAttribute('data-moving') && Math.abs(element.scrollLeft-element.clientWidth*index)<1 &&
            document.querySelectorAll('${indicators}')[index].getAttribute('aria-current')==='step'
        })()`), 'trackpad interruption settles to the visible slide')
        assert.deepEqual(requests, [], 'no API or OAuth requests')
        assert.deepEqual(exceptions, [], 'no runtime errors')
        if (process.env.OVERLOAD_CAPTURE_WELCOME_MOTION) await writeFile(resolve(directory, 'welcome-motion-evidence.json'), JSON.stringify({ visitTimesMs: visitTimes.map(Math.round), events: evidence, pausedMotions }, null, 2))
        return
      }
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      const navigation = await send('Page.navigate', { url })
      assert.ok(!navigation.errorText, navigation.errorText)
      await waitFor(() => evaluate("!!document.querySelector('a[href*=" + JSON.stringify('fixture=welcome') + "]')"), 'welcome menu link')
      for (const [width, height] of dimensions) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 })
        await send('Page.navigate', { url: url + '?fixture=welcome&width=' + width })
        await settled(0)
        await evaluate('document.fonts.ready.then(() => true)')
        assert.equal(await evaluate(`(() => {
          const screen = document.querySelector('main'), r = screen.getBoundingClientRect()
          const dots = [...document.querySelectorAll('${indicators}')]
          const body = document.body.getBoundingClientRect()
          return r.width <= 520 && Math.abs((r.left + r.right) - (body.left + body.right)) < 2 &&
            dots.length === 4 && dots.every(dot => dot.offsetWidth >= 44 && dot.offsetHeight >= 44) &&
            [...screen.querySelectorAll('footer button, [data-appearance]')].every(button => !button.disabled && button.offsetHeight >= 44) &&
            document.querySelector('meta[name=viewport]').content.includes('viewport-fit=cover')
        })()`), true, 'screen and touch controls fit ' + width)
        assert.equal(await fit(width), true, JSON.stringify(await evaluate(`({ width: innerWidth, client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, nodes: [...document.querySelectorAll('main, header, section, ${deck}, footer')].map(e => [e.className, e.getBoundingClientRect().x, e.getBoundingClientRect().width, e.scrollWidth]) })`)))
        const baseline = await position()
        for (const [index, name] of names.entries()) {
          await click(name, indicators)
          await settled(index)
          assert.deepEqual(await position(), baseline, 'fixed layout at ' + width + ', slide ' + index)
          assert.equal(await evaluate(`(() => {
            const slide = document.querySelector('${deck} > [aria-hidden="false"]')
            const card = slide.querySelector('.app-card')
            return card.scrollWidth <= card.clientWidth && ![...slide.querySelectorAll('[data-week-info], th, td, h2, p')].some(e => e.scrollWidth > e.clientWidth + 1) &&
              document.querySelectorAll('${deck} [data-miniature="deload"]').length === 1
          })()`), true, 'miniature content fits ' + name + ' at ' + width)
          if (width === 393) await capture('welcome-393-' + (index + 1))
          if (width === 320) await capture('welcome-320-' + (index + 1))
        }
        measurements[width] = { height, controls: baseline, scrollHeight: await evaluate('document.documentElement.scrollHeight') }
        await key('ArrowRight', 'ArrowRight', 39)
        await settled(3)
        await key('ArrowLeft', 'ArrowLeft', 37)
        await settled(2)
        await evaluate(`(() => { const dots = document.querySelectorAll('${indicators}'); dots[0].click(); dots[3].click(); dots[1].click() })()`)
        await settled(1)
        await click(names[0], indicators)
        await settled(0)
        await key('ArrowLeft', 'ArrowLeft', 37)
        await settled(0)
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await send('Emulation.setTouchEmulationEnabled', { enabled: true })
      await send('Page.navigate', { url: url + '?fixture=welcome&touch=1' })
      await settled(0)
      const swipe = async direction => {
        const box = await evaluate(`(() => { const r = document.querySelector('${deck} .app-card').getBoundingClientRect(); return { y: r.y + r.height / 2 } })()`)
        const start = direction === 1 ? 335 : 58
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y: box.y }] })
        for (let step = 1; step <= 7; step++) {
          await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start - direction * 39 * step, y: box.y }] })
          await delay(25)
        }
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      await swipe(1); await settled(1)
      await swipe(-1); await settled(0)
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 24, right: 24 } })
      assert.equal(await evaluate(`(() => {
        const css = getComputedStyle(document.querySelector('main'))
        return parseFloat(css.paddingTop) >= 47 && parseFloat(css.paddingBottom) >= 34 &&
          parseFloat(css.paddingLeft) >= 24 && parseFloat(css.paddingRight) >= 24
      })()`), true, 'safe area insets keep the screen content inside the device')
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } })
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('${deck}')).scrollBehavior`), 'auto')
      await click(names[3], indicators); await settled(3)
      await delay(1000); await settled(3)
      for (const label of ['시작하기', '데모 체험하기', '이용약관', '개인정보 처리방침']) {
        await click(label)
        await status(label + ' 선택 · 디자인 검수 중')
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: true })
      await evaluate("document.documentElement.style.fontSize = '200%'")
      for (const [index, name] of names.entries()) {
        await click(name, indicators); await settled(index)
        assert.equal(await fit(320), true, 'large text stays within horizontal viewport')
        assert.equal(await evaluate(`(() => {
          const card=document.querySelector('${deck} > [aria-hidden=false] .app-card')
          return card.scrollWidth <= card.clientWidth + 1 && card.scrollHeight <= card.clientHeight + 1
        })()`), true, 'large text fits ' + name)
      }
      await capture('welcome-320-large-deload', '[data-miniature="deload"]')
      await evaluate("document.querySelector('footer').scrollIntoView({block:'end'})")
      assert.equal(await evaluate("document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 1"), true)
      assert.deepEqual(requests, [], 'no API, OAuth or review service requests')
      assert.deepEqual(exceptions, [], 'no runtime error')
      if (process.env.OVERLOAD_CAPTURE_COMMON_UI) await writeFile(resolve(directory, 'welcome-measurements.json'), JSON.stringify(measurements, null, 2))
      return
    }
    if (focus === 'auth-account' || focus === 'auth-motion') {
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const forbidden = name => () => { throw Error('Unexpected preview access: ' + name) }
        for (const method of ['open', 'deleteDatabase']) IDBFactory.prototype[method] = forbidden('IndexedDB.' + method)
        Storage.prototype.setItem = forbidden('persistent state')
        Storage.prototype.removeItem = forbidden('persistent state')
        if (window.ServiceWorkerContainer) ServiceWorkerContainer.prototype.register = forbidden('worker registration')
      ` })
      await send('Page.navigate', { url: url + '?components=1' })
      const actionStyle = label => evaluate(`(() => {
        const button = [...document.querySelectorAll('button[data-size=regular]')].find(b => b.innerText.trim() === ${JSON.stringify(label)})
        if (!button) return null
        const css = getComputedStyle(button)
        return Object.fromEntries(['fontFamily','fontSize','fontWeight','letterSpacing','lineHeight','borderRadius','minHeight','display','alignItems','justifyItems'].map(key => [key, css[key]]))
      })()`)
      const approvedStyle = await waitFor(() => actionStyle('조회 성공'), 'approved common action button')
      assert.equal(approvedStyle.minHeight, '48px')
      await send('Page.navigate', { url: url + '?authAccount=1&scenario=proof-code&theme=deload' })
      const choose = async value => {
        await waitFor(() => evaluate("!!document.querySelector('select')"), 'scenario selector')
        await evaluate(`(() => { const select=document.querySelector('select'); select.value=${JSON.stringify(value)}; select.dispatchEvent(new Event('change',{bubbles:true})) })()`)
        await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
      }
      const fill = (selector, value) => evaluate(`(() => {
        const input = document.querySelector(${JSON.stringify(selector)})
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)})
        input.dispatchEvent(new Event('input',{bubbles:true}))
      })()`)
      const enabled = label => evaluate(`[...document.querySelectorAll('button')].some(b => b.innerText.trim() === ${JSON.stringify(label)} && !b.disabled && b.getAttribute('aria-disabled') !== 'true')`)
      const show = message => waitFor(() => evaluate(`document.body.innerText.includes(${JSON.stringify(message)})`), message)
      if (focus === 'auth-motion') {
        await evaluate(`(() => {
          window.accountMotionStarts = []
          const animate = Element.prototype.animate
          Element.prototype.animate = function (frames, options) {
            const result = animate.call(this, frames, options)
            if (this.closest('[data-account-stage]') && [200, 250].includes(options?.duration)) {
              accountMotionStarts.push({ duration: options.duration, fill: result.effect.getTiming().fill,
                opacity: Number(getComputedStyle(this).opacity), height: this.getBoundingClientRect().height,
                first: frames[0], pending: result.pending })
            }
            return result
          }
        })()`)
        const stage = () => evaluate("document.querySelector('[data-account-stage]')?.dataset.accountStage")
        const animations = () => evaluate("document.getAnimations().filter(a => a.id.startsWith('account-stage-')).map(a => [a.id, a.effect.getTiming().duration])")
        const settled = () => waitFor(async () => !(await animations()).length, 'account stage settled')
        const geometry = () => evaluate(`(() => {
          const node = document.querySelector('[data-account-stage]')
          return { height: node.getBoundingClientRect().height, natural: node.firstElementChild.getBoundingClientRect().height,
            devices: document.querySelector('[aria-label="로그인된 기기 관리"]').getBoundingClientRect().top + scrollY }
        })()`)
        const move = async (label, next, reduced = false) => {
          await settled()
          const before = await geometry()
          const source = await stage()
          await evaluate(`(() => {
            window.accountMotionStarts = []
            window.accountFrames = []
            const sample = () => {
              const node = document.querySelector('[data-account-stage]')
              accountFrames.push({ stage: node.dataset.accountStage, height: node.getBoundingClientRect().height,
                opacity: Number(getComputedStyle(node.firstElementChild).opacity) })
              window.accountFrame = requestAnimationFrame(sample)
            }
            sample()
          })()`)
          await click(label)
          await waitFor(async () => await stage() === next, next)
          const running = await animations()
          const starts = await evaluate('window.accountMotionStarts')
          if (!reduced) {
            const opacity = starts.find(start => start.duration === 200)
            assert.ok(opacity && Math.abs(opacity.opacity - Number(opacity.first.opacity)) < .03, JSON.stringify(starts))
            const height = starts.find(start => start.duration === 250)
            if (height) assert.ok(Math.abs(height.height - before.height) < 1, JSON.stringify(starts))
            assert.ok(starts.every(start => start.fill === 'backwards'), JSON.stringify(starts))
          }
          assert.equal(running.some(([id, duration]) => id === 'account-stage-fade' && duration === 200), !reduced)
          const during = await geometry()
          if (!reduced && Math.abs(before.height - during.natural) > 1) {
            assert.ok(running.some(([id, duration]) => id === 'account-stage-height' && duration === 250))
            assert.ok(during.height >= Math.min(before.height, during.natural) - 1 && during.height <= Math.max(before.height, during.natural) + 1)
          }
          await settled()
          const after = await geometry()
          await evaluate('new Promise(resolve => requestAnimationFrame(resolve))')
          const frames = await evaluate('cancelAnimationFrame(window.accountFrame); window.accountFrames')
          assert.deepEqual([...new Set(frames.map(frame => frame.stage))], [source, next])
          let lastHeight = before.height, lastOpacity = .45
          for (const frame of frames.filter(frame => frame.stage === next)) {
            assert.ok(frame.opacity + .01 >= lastOpacity, 'opacity must never flash back to a darker frame')
            assert.ok(after.height >= before.height ? frame.height + 1 >= lastHeight : frame.height - 1 <= lastHeight,
              'height must move in one direction without jumping back')
            lastHeight = frame.height
            lastOpacity = frame.opacity
          }
          assert.ok(Math.abs(after.height - after.natural) < 1)
          assert.ok(Math.abs(after.devices - before.devices - (after.height - before.height)) < 1)
        }
        const email = 'section[aria-label="계정 설정"] input[type=email]'
        for (const [width, theme] of [[320, '일반'], [393, '디로딩']]) {
          await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
          await click(theme)
          await choose('account-no-proof')
          assert.deepEqual(await animations(), [])
          await move('이메일 변경', 'proof-request')
          await move('인증코드 요청', 'proof-code')
          await evaluate("window.liveOtp = document.getElementById('account-code'); liveOtp.focus()")
          await fill('#account-code', '12345')
          await fill('#account-code', '1234')
          await delay(1050)
          assert.equal(await evaluate("document.activeElement === liveOtp && liveOtp === document.getElementById('account-code') && liveOtp.value === '1234' && liveOtp.autocomplete === 'one-time-code'"), true)
          assert.deepEqual(await animations(), [])
          await click('1분 경과')
          await click('인증코드 재전송')
          assert.deepEqual(await animations(), [])
          assert.equal(await evaluate("document.getElementById('account-code') === liveOtp"), true)
          await fill('#account-code', '000000')
          await click('확인')
          assert.deepEqual(await animations(), [])
          await fill('#account-code', '123456')
          await move('확인', 'change-email')
          await fill(email, 'new@example.test')
          assert.deepEqual(await animations(), [])
          await move('인증코드 요청', 'change-code')
          await fill('#account-code', '123456')
          await move('확인 및 변경', 'methods')
          for (const scenario of ['proof-code', 'change-code']) {
            await choose(scenario)
            await move('취소', 'methods')
          }
          await choose('account-google-no-proof')
          await move('Google 계정 연결 해제', 'proof-request')
          await move('인증코드 요청', 'proof-code')
          await fill('#account-code', '123456')
          await move('확인', 'google-unlink')
          await move('취소', 'methods')
          await move('Google 계정 연결 해제', 'google-unlink')
          await move('연결 해제', 'methods')
          await choose('account-no-proof')
          await move('Google 계정 연결', 'proof-request')
          await move('인증코드 요청', 'proof-code')
          await fill('#account-code', '123456')
          await move('확인', 'google-link')
          await waitFor(async () => await stage() === 'methods', 'Google link completion')
          await settled()
          await choose('account-no-proof')
          await click('이메일 변경')
          await waitFor(async () => await stage() === 'proof-request', 'quick stage')
          await delay(80)
          const interrupted = await geometry()
          assert.ok(Math.abs(interrupted.height - interrupted.natural) > 1, 'first height animation is in flight')
          await click('취소')
          await waitFor(async () => await stage() === 'methods', 'quick cancel')
          const reversal = await evaluate("document.getAnimations().find(a => a.id === 'account-stage-height')?.effect.getKeyframes()[0].height")
          assert.ok(reversal && Math.abs(parseFloat(reversal) - interrupted.natural) > 1, 'reversal starts from the in-flight height')
          await settled()
          await click('로그인된 기기 관리')
          await show('로그인된 기기')
          assert.equal(await stage(), undefined)
          await click('계정 설정으로')
          await waitFor(async () => await stage() === 'methods', 'devices return')
          assert.deepEqual(await animations(), [])
          assert.ok(await fit(width))
        }
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
        await choose('account-no-proof')
        await move('이메일 변경', 'proof-request', true)
        await move('취소', 'methods', true)
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
        await send('Page.navigate', { url: url + '?authAccount=1&scenario=proof-code&slowAccount=1' })
        await show('이메일 재인증')
        const checkPendingCode = async (label, value) => {
          const before = await geometry()
          await click(label)
          await waitFor(() => evaluate("document.querySelector('section[aria-label=\"계정 설정\"]').getAttribute('aria-busy') === 'true'"), 'pending authentication')
          assert.equal(await evaluate("document.getElementById('account-code').value"), value)
          assert.equal(await stage(), 'proof-code')
          assert.deepEqual(await animations(), [])
          assert.ok(Math.abs((await geometry()).height - before.height) < 1)
        }
        await fill('#account-code', '000000')
        await checkPendingCode('확인', '000000')
        await show('코드가 맞지 않거나 만료됐어요.')
        await fill('#account-code', '123456')
        await checkPendingCode('확인', '123456')
        assert.ok(await evaluate("document.querySelector('#auth-feedback')?.textContent.includes('코드가 맞지 않거나 만료됐어요.')"))
        await waitFor(async () => await stage() === 'change-email', 'verified email change')
        await settled()
        for (const [scenario, button, destination] of [['proof-resend', '인증코드 재전송', 'proof-code'], ['proof-code', '취소', 'methods']]) {
          await choose(scenario)
          await fill('#account-code', '654321')
          await checkPendingCode(button, '654321')
          await waitFor(() => evaluate("document.querySelector('section[aria-label=\"계정 설정\"]').getAttribute('aria-busy') === 'false'"), 'account request completed')
          assert.equal(await stage(), destination)
          if (destination === 'proof-code') assert.equal(await evaluate("document.getElementById('account-code').value"), '')
          await settled()
        }
        assert.deepEqual(requests, [])
        assert.deepEqual(exceptions, [])
        return
      }
      const checkPair = async () => {
        const pair = await evaluate(`(() => {
          const cancel = [...document.querySelectorAll('button[data-size=regular]')].find(b => b.innerText.trim() === '취소')
          const buttons = [...cancel.parentElement.children]
          const css = getComputedStyle(cancel.parentElement)
          return { gap: css.columnGap, buttons: buttons.map(b => ({ width: b.getBoundingClientRect().width, height: b.getBoundingClientRect().height, appearance: b.dataset.appearance })) }
        })()`)
        assert.equal(pair.gap, '8px')
        assert.equal(pair.buttons.length, 2)
        assert.equal(pair.buttons[0].width, pair.buttons[1].width)
        assert.ok(pair.buttons.every(b => b.height === 48))
        assert.equal(pair.buttons[0].appearance, 'secondary')
        assert.deepEqual(await actionStyle('취소'), approvedStyle)
      }
      await show('이메일 재인증')
      assert.equal(await evaluate("document.querySelector('.app-shell').dataset.theme"), 'deload')
      for (const width of [320, 360, 393, 430]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
        for (const theme of ['일반', '디로딩']) {
          await click(theme)
          for (const scenario of ['google-enter', 'google-enter-valid', 'google-existing', 'proof', 'proof-code', 'proof-limited', 'change', 'change-code', 'google-unlink']) {
            await choose(scenario)
            await checkPair()
            assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true)
          }
          await choose('proof-code')
          await show('후 재전송 가능')
          const resendHeight = () => evaluate(`document.querySelector('[role=group][aria-label="인증코드 재전송"]').getBoundingClientRect().height`)
          const waitingHeight = await resendHeight()
          await click('1분 경과')
          await show('인증코드 재전송')
          assert.equal(await enabled('인증코드 재전송'), true)
          assert.equal(await resendHeight(), waitingHeight)
          for (const scenario of ['google-requesting', 'proof-sending', 'proof-verifying', 'change-sending', 'change-verifying']) {
            await choose(scenario)
            assert.equal(await evaluate("!!document.querySelector('button[data-size=regular][aria-busy=true][disabled]')"), true)
          }
          await choose('active-limited'); await show('후 재전송 가능')
          await fill('#auth-code','123456')
          assert.equal(await enabled('인증하기'), true)
          assert.equal(await evaluate("!!document.querySelector('#auth-feedback [role=alert]')"), false)
          await choose('verify-limited')
          assert.equal(await evaluate("document.querySelector('#auth-code').disabled"), true)
          await choose('change')
          const selector = 'section[aria-label="계정 설정"] input[type=email]'
          for (const invalid of ['', 'd', 'abc@', 'abc@gmail', 'bad<>@gmail.com']) {
            await fill(selector, invalid)
            assert.equal(await enabled('인증코드 요청'), false)
          }
          await fill(selector, 'new@example.test')
          assert.equal(await enabled('인증코드 요청'), true)
          await click('인증코드 요청')
          await show('새 이메일로 전송된 인증코드를 입력해 주세요.')
          await fill('#account-code','123456')
          await click('확인 및 변경')
          await show('n•••@e•••.test')
          await choose('account')
          assert.equal(await evaluate("document.querySelectorAll('[data-positive=true]').length"), 1)
          await click('Google 계정 연결')
          await show('Google 연결을 준비하고 있어요.')
          await show('Google 계정 연결 해제')
          assert.equal(await evaluate("document.querySelectorAll('[data-positive=true]').length"), 2)
          assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true)
        }
      }
      await choose('google-existing'); await show('기존 계정이 있어요')
      await click('인증코드 요청'); await show('Google 계정 연결 인증')
      await choose('devices'); await show('로그인된 기기')
      assert.equal(await evaluate("location.origin + location.pathname"), new URL(url).origin + new URL(url).pathname)
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'record-cards') {
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await send('Page.navigate', { url: url + '?fixture=record-cards' })
      const summary = '[aria-label="주간 요약 카드 프리뷰"]'
      const showing = text => evaluate(`document.querySelector(${JSON.stringify(summary)})?.innerText.includes(${JSON.stringify(text)})`)
      await waitFor(() => showing('첫 운동을 기록해 보세요'), 'new account preview')
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(summary + ' [data-content-state="empty"] p')}).innerText`),
        '운동을 완료하면 이번 주 루틴 달성률과\n운동 시간, 수행 세트를 확인할 수 있어요.')
      await click('첫 운동 완료 예시')
      await waitFor(() => showing('계획한 3일 중 1일 운동 완료'), 'first workout transition')
      for (const [state, text] of [['past', '자유 운동도 아래 통계에 포함돼요.'], ['zero', '계획한 3일 중 0일 운동 완료'],
        ['free', '이번 주 자유 운동을 2회 완료했어요.'], ['unknown', '이번 주 일정 정보가 부족해요.'], ['loading', '이번 주 요약을 불러오고 있어요.'],
        ['failure', '운동 통계를 불러오지 못했어요.']]) {
        await evaluate(`(() => {
          const select = document.querySelector('select')
          select.value = ${JSON.stringify(state)}
          select.dispatchEvent(new Event('change', { bubbles: true }))
        })()`)
        await waitFor(() => showing(text), state + ' preview')
      }
      await click('새로고침')
      await waitFor(() => showing('계획한 3일 중 1일 운동 완료'), 'retry recovery')
      await click('디로딩')
      assert.equal(await evaluate('document.querySelector(".app-shell").dataset.theme'), 'deload')
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('[aria-label="공통 빈 카드 프리뷰"] [data-content-state="empty"]')]
        .map(card => Math.round(card.getBoundingClientRect().height))`), [168, 168, 168, 168])
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 852, deviceScaleFactor: 1, mobile: true })
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true)
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'deload-motion') {
      const labels = ['권장 유효 주수', '중량 적용률', '시간 적용률', '속도 적용률']
      const section = 'section[aria-label="디로딩 설정"]'
      const query = label => `button[aria-controls][aria-label="${label}"]`
      const node = label => `document.querySelector(${JSON.stringify(query(label))})`
      const touch = (type, point) => send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
      const tap = async point => { await touch('touchStart', point); await touch('touchEnd') }
      const viewport = width => send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 500 })
      const expand = (label, open) => waitFor(() => evaluate(`${node(label)}?.getAttribute('aria-expanded') === '${open}'`), label + ' ' + open)
      const panel = label => `document.getElementById(${node(label)}.getAttribute('aria-controls'))`
      await viewport(393)
      await send('Emulation.setTouchEmulationEnabled', { enabled: true })
      await send('Page.navigate', { url: url + '?fixture=routine&tab=settings' })
      await click('디로딩 설정')
      await waitFor(() => evaluate("!!document.querySelector('button[aria-controls][aria-label=\"권장 유효 주수\"]')"), 'settings detail ready')
      assert.equal(await evaluate("document.querySelector('nav[aria-label=\"기본 탐색\"]')"), null)
      const messages = await evaluate(`(async () => {
        const toggle = document.querySelector('button[role=switch][aria-label="디로딩 분석"]')
        const row = toggle.parentElement.parentElement, following = row.nextElementSibling
        const read = () => {
          const current = row.querySelector('[data-open=true]')
          const closed = row.querySelector('[data-open=false]')
          return {checked: toggle.ariaChecked, message: current.querySelector('p').textContent,
            after: following.getBoundingClientRect().top + scrollY, height: row.getBoundingClientRect().height,
            closed: closed.inert && getComputedStyle(closed).visibility === 'hidden'}
        }
        const frame = () => new Promise(requestAnimationFrame)
        const initial = read()
        toggle.click()
        await frame(); await frame()
        const disabled = read()
        const fade = getComputedStyle(row.querySelector('[data-open=true]')).transitionDuration
        toggle.click()
        await frame(); await frame()
        return {initial, disabled, enabled: read(), fade}
      })()`)
      assert.deepEqual([messages.initial.checked, messages.disabled.checked, messages.enabled.checked], ['true', 'false', 'true'])
      assert.deepEqual([messages.initial.message, messages.disabled.message, messages.enabled.message],
        ['운동 기록을 분석하여 디로딩을 추천해요.', '분석을 다시 켜면 0주부터 시작해요.', '운동 기록을 분석하여 디로딩을 추천해요.'])
      assert.ok([messages.disabled, messages.enabled].every(state => state.closed && state.height === messages.initial.height && state.after === messages.initial.after), JSON.stringify(messages))
      assert.match(messages.fade, /0\.2s/)
      const buttonSizes = await evaluate(`${JSON.stringify(labels)}.map(label => {
        const { width, height } = document.querySelector('button[aria-controls][aria-label="' + label + '"]').getBoundingClientRect()
        return [width, height]
      })`)
      assert.ok(buttonSizes.every(([width, height]) => width >= 300 && height > 70))
      for (const label of labels) {
        await delay(270)
        await evaluate(`${node(label)}.scrollIntoView({ block: 'center', behavior: 'instant' })`)
        const points = await evaluate(`(() => {
          const button = ${node(label)}, line = button.firstElementChild, box = button.getBoundingClientRect()
          const rect = element => element.getBoundingClientRect()
          const center = area => ({ x: Math.round(area.left + area.width / 2), y: Math.round(area.top + area.height / 2) })
          const text = rect(line.firstElementChild), current = rect(line.lastElementChild)
          const number = line.querySelector('strong'), unit = rect(number.querySelector('small'))
          const caption = rect(button.lastElementChild)
          return [
            {x: Math.round(text.left + 3), y: center(text).y},
            {x: Math.round((text.right + current.left) / 2), y: center(text).y},
            {x: Math.round(number.getBoundingClientRect().left + 5), y: center(unit).y},
            center(unit), center(rect(line.querySelector('svg'))), {x: Math.round(caption.left + 8), y: center(caption).y},
            {x: center(box).x, y: Math.round(box.top + 3)},
            {x: center(box).x, y: Math.round(box.bottom - 3)},
            {x: Math.round(box.left + 2), y: Math.round(box.top + 2)},
            {x: Math.round(box.right - 2), y: Math.round(box.top + 2)},
            {x: Math.round(box.left + 2), y: Math.round(box.bottom - 2)},
            {x: Math.round(box.right - 2), y: Math.round(box.bottom - 2)},
          ]
        })()`)
        for (const point of points) {
          assert.equal(await evaluate(`document.elementFromPoint(${point.x}, ${point.y})?.closest('button') === ${node(label)}`), true,
            JSON.stringify({ label, point }))
          await tap(point)
          await waitFor(() => evaluate(`${node(label)}.getAttribute('aria-expanded') === 'true'`),
            label + ' opens at ' + JSON.stringify(point))
          await tap(point)
          await expand(label, false)
        }
      }
      const weight = labels[1], time = labels[2], speed = labels[3]
      await waitFor(() => evaluate(`[...document.querySelectorAll(${JSON.stringify(section + ' [data-settings-reveal][id]')})]
        .every(panel => panel.offsetHeight === 0 && panel.getAnimations().length === 0)`), 'all range panels finish closing')
      await evaluate(`${node(weight)}.scrollIntoView({ block: 'center', behavior: 'instant' })`)
      const swipe = await evaluate(`(() => {
        const box = ${node(weight)}.getBoundingClientRect()
        return {x: Math.round(box.left + box.width / 2), y: Math.round(box.top + 20)}
      })()`)
      const scrollBefore = await evaluate('scrollY')
      await touch('touchStart', swipe)
      for (const dy of [25, 65, 125]) await touch('touchMove', { ...swipe, y: swipe.y - dy })
      await touch('touchEnd')
      await waitFor(() => evaluate(`scrollY > ${scrollBefore}`), 'scrolling an editable row')
      await expand(weight, false)
      await click('웨이트 운동 도움말')
      assert.equal(await evaluate("!!document.querySelector('[role=note]')"), true)
      await expand(weight, false)
      await click('웨이트 운동 도움말')
      const fixed = await evaluate(`(async () => {
        const span = [...document.querySelectorAll(${JSON.stringify(section + ' span')})].find(node => node.textContent === '세트 수·반복 횟수')
        span.scrollIntoView({ block: 'center', behavior: 'instant' })
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const box = span.getBoundingClientRect()
        return { x: Math.round(box.left + 4), y: Math.round(box.top + box.height / 2) }
      })()`)
      assert.equal(await evaluate(`document.elementFromPoint(${fixed.x}, ${fixed.y})?.textContent === '세트 수·반복 횟수'`), true)
      await tap(fixed)
      assert.equal(await evaluate("document.querySelectorAll('[data-open=true] input[type=range]').length"), 0)

      await evaluate(`${node(weight)}.scrollIntoView({ block: 'center', behavior: 'instant' })`)
      const read = await evaluate(`(async () => {
        const button = ${node(weight)}
        const row = button.parentElement
        const below = row.nextElementSibling
        const initial = below.getBoundingClientRect().top
        const y = window.scrollY
        button.click()
        const positions = [], hits = []
        const started = performance.now()
        while (performance.now() - started < 300) {
          await new Promise(resolve => requestAnimationFrame(resolve))
          const rect = below.getBoundingClientRect()
          positions.push(rect.top - initial)
          hits.push(below.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)))
        }
        const during = getComputedStyle(below).transform
        await new Promise(resolve => setTimeout(resolve, 100))
        const final = below.getBoundingClientRect().top - initial
        await new Promise(resolve => requestAnimationFrame(resolve))
        const stable = below.getBoundingClientRect().top - initial === final
        const input = ${panel(weight)}.querySelector('input')
        return { positions, hits, during, final, stable, panel: ${panel(weight)}.offsetHeight,
          viewport: { initial: y, final: scrollY }, value: input.value }
      })()`)
      assert.ok(Math.abs(read.final - read.panel) < 1, JSON.stringify(read))
      assert.ok(read.hits.every(Boolean) && read.stable, JSON.stringify(read))
      assert.ok(read.positions.some(position => position > 0 && position < read.final - 1), JSON.stringify(read))
      assert.equal(read.during, 'none')
      assert.deepEqual(read.viewport, { initial: read.viewport.initial, final: read.viewport.initial })
      const range = await evaluate(`(() => {
        const input = ${panel(weight)}.querySelector('input')
        const rail = input.parentElement.firstElementChild.getBoundingClientRect()
        return { x: Math.round(rail.left), y: Math.round(rail.top + rail.height / 2) }
      })()`)
      await tap(range)
      await expand(weight, true)
      await waitFor(() => evaluate(`${panel(weight)}.querySelector('input').value === '50'`), 'independent range tap')
      await click('웨이트 운동 초기화')
      await expand(weight, true)
      await evaluate(`(async () => {
        const frame = () => new Promise(resolve => setTimeout(resolve, 35))
        ${node(weight)}.click()
        await frame()
        ${node(weight)}.click()
        await frame()
        ${node(time)}.click()
        await frame()
        ${node(speed)}.click()
      })()`)
      await expand(speed, true)
      assert.equal(await evaluate("document.querySelectorAll('[data-open=true] input[type=range]').length"), 1)
      await delay(290)
      await expand(weight, false)
      await expand(time, false)
      assert.equal(await evaluate(`${panel(weight)}.offsetHeight + ${panel(time)}.offsetHeight`), 0)
      await evaluate(`${node(speed)}.click()`)
      await expand(speed, false)
      await delay(290)
      for (const [label, min, max, step] of [[labels[0], 4, 12, 1], [weight, 50, 95, 5], [time, 25, 75, 5], [speed, 50, 95, 5]]) {
        await click(label)
        await waitFor(() => evaluate(`${panel(label)}.offsetHeight >= 65 && ${panel(label)}.getAnimations().length === 0`), label + ' range ready')
        await evaluate(`${panel(label)}.querySelector('input').scrollIntoView({block:'center', behavior:'instant'})`)
        const point = fraction => evaluate(`(() => {
          const rail = ${panel(label)}.querySelector('input').parentElement.firstElementChild.getBoundingClientRect()
          return {x: rail.left + rail.width * ${fraction}, y: rail.top + rail.height / 2}
        })()`)
        const readRange = () => evaluate(`(() => {
          const input = ${panel(label)}.querySelector('input')
          const [rail, thumb] = input.parentElement.children, box = rail.getBoundingClientRect(), knob = thumb.getBoundingClientRect()
          const center = knob.left + knob.width / 2
          return {value: Number(input.value), ratio: (center - box.left) / box.width,
            match: Math.abs(center - rail.firstElementChild.getBoundingClientRect().right) < 1,
            dragging: input.parentElement.hasAttribute('data-range-dragging')}
        })()`)
        await touch('touchStart', await point(0.3))
        await touch('touchMove', await point(0.71))
        const expected = min + Math.round(0.71 * (max - min) / step) * step
        await waitFor(async () => {
          const current = await readRange()
          return current.dragging && current.value === expected && current.match && Math.abs(current.ratio - 0.71) < 0.015
        }, label + ' continuous drag')
        await touch('touchEnd')
        await waitFor(async () => {
          const current = await readRange()
          return !current.dragging && current.value === expected && current.match && Math.abs(current.ratio - (expected - min) / (max - min)) < 0.01
        }, label + ' settled step')
        assert.equal(await evaluate(`${node(label)}.querySelector('strong').textContent === ${JSON.stringify(String(expected) + (label === labels[0] ? '주' : '%'))}`), true)
        await evaluate(`${panel(label)}.querySelector('input').focus({preventScroll:true})`)
        await key('ArrowLeft', 'ArrowLeft', 37)
        assert.equal((await readRange()).value, expected - step)
      }
      await click('유산소 운동 초기화')
      assert.deepEqual(await evaluate(`[${node(time)}, ${node(speed)}].map(button => button.querySelector('strong').textContent)`), ['50%', '85%'])
      await waitFor(() => evaluate(`(() => {
        const input = ${panel(speed)}.querySelector('input'), [rail, thumb] = input.parentElement.children
        const box = rail.getBoundingClientRect(), knob = thumb.getBoundingClientRect()
        return Math.abs((knob.left + knob.width / 2 - box.left) / box.width - 35/45) < 0.01
      })()`), 'card reset aligns the open speed slider')
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'deload-settings') {
      const numericLabels = ['권장 유효 주수', '중량 적용률', '시간 적용률', '속도 적용률', '권장 기간', '최대 기간']
      const cardTitles = ['디로딩 분석', '웨이트 운동', '유산소 운동', '디로딩 기간']
      const cardDescriptions = ['추천 분석 및 권장 주수 설정', '중량·세트·반복 적용 기준', '시간·속도·거리 적용 기준', '권장 및 최대 진행 기간']
      const nav = 'nav[aria-label="기본 탐색"]'
      const detail = 'section[aria-label="디로딩 설정"]'
      const assertNoNavigation = () => evaluate(`!document.querySelector(${JSON.stringify(nav)})`).then(value => assert.equal(value, true))
      const mainPadding = () => evaluate("parseFloat(getComputedStyle(document.querySelector('.app-shell main')).paddingBottom)")
      const readHeader = `(header => {
        const [box, text, action] = header.children
        const icon = box.firstElementChild, caption = text.lastElementChild
        const rect = node => node.getBoundingClientRect()
        const style = node => getComputedStyle(node)
        const center = node => rect(node).top + rect(node).height / 2
        return {
          box: [rect(box).width, rect(box).height, style(box).backgroundColor, style(box).borderRadius, style(box).color],
          icon: [icon.tagName.toLowerCase(), rect(icon).width, rect(icon).height, icon.getAttribute('stroke-width')],
          gap: rect(text).left - rect(box).right,
          caption: [style(caption).fontSize, style(caption).fontWeight, style(caption).color, style(caption).lineHeight],
          aligned: Math.abs(center(box) - center(text)) < 1 && (!action || Math.abs(center(action) - center(text)) < 1)
            && caption.scrollWidth <= caption.clientWidth && (!action || rect(text).right <= rect(action).left),
          captionText: caption.textContent,
        }
      })`
      let mainHeader
      const verifyReadingAlignment = async () => {
        const layout = await evaluate(`(() => {
          const section = document.querySelector(${JSON.stringify(detail)})
          const spans = [...section.querySelectorAll('span')]
          const labels = ${JSON.stringify([...numericLabels, '세트 수·반복 횟수', '거리 · 페이스'])}
          const rect = node => node.getBoundingClientRect()
          const center = box => (box.top + box.bottom) / 2
          const lines = labels.map(label => spans.find(span => span.textContent === label).parentElement)
          const values = lines.map(line => rect(line.lastElementChild.firstElementChild))
          const arrows = lines.map(line => line.lastElementChild.querySelector('svg')?.getBoundingClientRect().right ?? null)
          const [first, second] = lines.slice(4, 6)
          const firstRow = first.parentElement, secondRow = second.parentElement
          const card = first.closest('.app-card'), heading = card.querySelector('[data-deload-setting-heading]')
          const top = rect(first.firstElementChild), bottom = rect(second.firstElementChild)
          const divider = rect(secondRow).top
          const cardPadding = [...section.querySelectorAll('form > .app-card')].map(card => {
            const box = rect(card)
            const header = card.querySelector('[data-deload-setting-heading]')
            const headerText = rect(header.children[1])
            const last = card.lastElementChild
            const label = last.querySelector('p') ?? last.querySelector('button > span:last-child') ?? last.querySelector('div > span:first-child')
            const content = rect(label)
            return [card.querySelector('h2').textContent, headerText.top - box.top - 1, box.bottom - content.bottom - 1]
          })
          return {
            values: values.map(value => value.right),
            centers: lines.map((line, index) => center(rect(line.firstElementChild)) - center(values[index])),
            arrows,
            rowHeights: [rect(firstRow).height, rect(secondRow).height - 1],
            gaps: [top.top - rect(heading).bottom, divider - top.bottom, bottom.top - divider - 1, rect(card).bottom - 1 - bottom.bottom],
            readonly: lines.filter((line, index) => arrows[index] === null).every(line => !line.closest('button')),
            cardPadding,
          }
        })()`)
        const spread = values => Math.max(...values) - Math.min(...values)
        assert.ok(spread(layout.values) < 1, JSON.stringify(layout))
        assert.ok(layout.centers.every(value => Math.abs(value) < 1), JSON.stringify(layout))
        assert.equal(layout.arrows.filter(value => value !== null).length, 4)
        assert.ok(layout.arrows.filter(value => value !== null).every(edge => Math.abs(edge - layout.values[0] - 20) < 1), JSON.stringify(layout))
        assert.deepEqual(layout.rowHeights, [57, 57])
        assert.ok(spread(layout.gaps) < 1, JSON.stringify(layout))
        assert.ok(spread(layout.cardPadding.flatMap(([, top, bottom]) => [top, bottom])) < 1, JSON.stringify(layout))
        assert.equal(layout.readonly, true)
      }
      const open = async (width, mode = '') => {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 500 })
        await send('Emulation.setTouchEmulationEnabled', { enabled: width < 500 })
        await send('Page.navigate', { url: url + '?fixture=routine&tab=settings' + (mode ? '&deloadSettings=' + mode : '') })
        const mainRow = `[...document.querySelectorAll('button[aria-labelledby]')].find(button =>
          document.getElementById(button.getAttribute('aria-labelledby'))?.textContent === '디로딩 설정')`
        await waitFor(() => evaluate(`!!(${mainRow})`), 'settings main row')
        assert.equal(await evaluate("document.querySelector('nav [aria-current=page]').dataset.tab"), 'settings')
        mainHeader = await evaluate(`${readHeader}(${mainRow})`)
        await click('디로딩 설정')
        await waitFor(() => evaluate("document.querySelector('section[aria-label=\"디로딩 설정\"] h1')?.textContent === '디로딩 설정'"), 'deload settings heading')
        await assertNoNavigation()
        assert.ok(await fit(width))
        await verifyReadingAlignment()
      }
      const slider = label => '[data-open=true] input[type=range][aria-label=' + JSON.stringify(label) + ']'
      const setNumber = async (label, value, limits) => {
        if (!await evaluate(`!!document.querySelector(${JSON.stringify(slider(label))})`)) await click(label)
        assert.equal(await evaluate("document.querySelectorAll('section[aria-label=\"디로딩 설정\"] [data-open=true] input[type=range]').length"), 1)
        assert.deepEqual(await evaluate(`(() => {
          const input = document.querySelector(${JSON.stringify(slider(label))})
          return [input.min, input.max, input.step].map(Number)
        })()`), limits)
        await evaluate(`(() => {
          const input = document.querySelector(${JSON.stringify(slider(label))})
          input.focus()
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)})
          input.dispatchEvent(new Event('input', { bubbles: true }))
        })()`)
        await waitFor(() => evaluate(`document.querySelector(${JSON.stringify(slider(label))}).value === ${JSON.stringify(value)}`), label)
      }
      const fault = value => evaluate(`(() => {
        const select = [...document.querySelectorAll('select')].find(element => element.parentElement.textContent.includes('다음 수치 저장 응답'))
        select.value = ${JSON.stringify(value)}
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })()`)
      const shown = text => waitFor(() => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`), text)
      const checkMotion = () => evaluate(`(async () => {
        const target = label => document.querySelector('button[aria-label="' + label + '"][aria-controls]')
        const weeks = target('권장 유효 주수'), weight = target('중량 적용률')
        const panel = button => document.getElementById(button.getAttribute('aria-controls'))
        const first = panel(weeks), second = panel(weight)
        const input = first.querySelector('input')
        const height = node => node.getBoundingClientRect().height
        const revealed = () => height(first) / height(first.firstElementChild.firstElementChild) * 100
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
        const middle = async predicate => {
          for (let i = 0; i < 30; i++) {
            await frame()
            const value = revealed()
            if (predicate(value)) return value
          }
          return null
        }
        const originalScroll = scrollY
        weeks.click()
        const opening = await middle(value => value > 35 && value < 90)
        weeks.click()
        const closing = await middle(value => value > 0 && value < opening)
        weeks.click()
        const reopening = await middle(value => value > closing && value < 100)
        weight.click()
        await frame()
        const root = weeks.closest(${JSON.stringify(detail)})
        const openCount = root.querySelectorAll('[data-open=true][id]').length
        const animations = root.getAnimations({ subtree: true })
        await Promise.allSettled(animations.map(animation => animation.finished))
        await frame()
        const ended = [height(first), height(second), scrollY]
        await frame()
        return { opening, closing, reopening, openCount, ended,
          later: [height(first), height(second), scrollY],
          inner: height(second.firstElementChild), originalScroll,
          stableInput: input.isConnected && first.querySelector('input') === input, inactive: first.inert && input.disabled,
        }
      })()`)
      const verifyValue = async (label, value, state, expanded = false) => {
        assert.deepEqual(await evaluate(`(() => {
          const button = document.querySelector('button[aria-label=' + JSON.stringify(${JSON.stringify(label)}) + ']')
          const number = button.querySelector('[data-numeric-value]')
          const center = document.getElementById(button.getAttribute('aria-controls'))?.matches('[data-open=true]')
            ? document.getElementById(button.getAttribute('aria-controls')).querySelector('strong') : null
          return [number.textContent, number.dataset.numericValue, getComputedStyle(number).color,
            center?.textContent ?? null, center?.dataset.numericValue ?? null, center ? getComputedStyle(center).color : null]
        })()`), [value, state, state === 'modified' ? 'rgb(214, 188, 101)' : 'rgb(240, 241, 244)',
          expanded ? value : null, expanded ? state : null,
          expanded ? state === 'modified' ? 'rgb(214, 188, 101)' : 'rgb(240, 241, 244)' : null])
      }
      const resetButtons = () => evaluate(`[...document.querySelectorAll('section[aria-label="디로딩 설정"] button[aria-label$=" 초기화"]')]
        .map(button => [button.ariaLabel, button.disabled, getComputedStyle(button).color,
          button.getBoundingClientRect().height, button.firstElementChild.getBoundingClientRect().height])`)
      const verifyHelp = async width => {
        for (const title of cardTitles) {
          await click(title + ' 도움말')
          assert.ok(await evaluate(`(() => {
            const note = document.querySelector('section[aria-label="디로딩 설정"] [role="note"]')
            const title = note.closest('[data-deload-setting-heading]').getBoundingClientRect()
            const box = note.getBoundingClientRect()
            return Math.abs(title.left - box.left) < 1 && Math.abs(title.right - box.right) < 1
          })()`), title + ' uses the card inset')
          assert.ok(await fit(width))
          await click(title + ' 도움말')
        }
      }
      const verifyHeaders = async () => {
        const headers = await evaluate(`[...document.querySelectorAll('section[aria-label="디로딩 설정"] .app-card h2')]
          .map(heading => [heading.textContent, ${readHeader}(heading.closest('[data-deload-setting-heading]'))])`)
        assert.deepEqual(headers.map(([title]) => title), cardTitles)
        assert.deepEqual(headers.map(([, header]) => header.captionText), cardDescriptions)
        for (const [, spec] of headers) {
          assert.deepEqual(spec.box, mainHeader.box)
          assert.deepEqual(spec.icon.slice(1, 3), [18, 18])
          assert.equal(spec.gap, mainHeader.gap)
          assert.deepEqual(spec.caption, mainHeader.caption)
          assert.equal(spec.aligned, true)
        }
        assert.deepEqual(headers.map(([, spec]) => spec.icon[0]), ['span', 'svg', 'svg', 'svg'])
        const valueSpecs = await evaluate(`(() => {
          const page = document.querySelector('section[aria-label="디로딩 설정"]')
          return ${JSON.stringify(numericLabels)}.map(label => {
            const row = [...page.querySelectorAll('button[aria-expanded], .app-card span')]
              .find(node => node.ariaLabel === label || (!node.ariaLabel && node.textContent === label))
            const value = (row.querySelector('strong') || row.parentElement.querySelector('strong'))
            const number = getComputedStyle(value), unit = getComputedStyle(value.querySelector('small'))
            return [number.fontSize, number.fontWeight, number.fontVariantNumeric, unit.fontSize]
          })
        })()`)
        assert.deepEqual(valueSpecs, numericLabels.map(() => ['18px', '600', 'tabular-nums', '12px']))
      }
      await open(320)
      await send('Emulation.setDeviceMetricsOverride', { width: 519, height: 911, deviceScaleFactor: 1, mobile: false })
      await verifyReadingAlignment()
      if (process.env.OVERLOAD_CAPTURE_COMMON_UI) {
        await evaluate(`document.querySelector(${JSON.stringify(detail)}).scrollIntoView({ block: 'start', behavior: 'instant' })`)
        await capture('work-g04-deload-settings-519')
        await evaluate(`[...document.querySelectorAll('h2')].find(heading => heading.textContent === '디로딩 기간').closest('.app-card').scrollIntoView({ block: 'end', behavior: 'instant' })`)
        await capture('work-g04-deload-settings-period-519')
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 852, deviceScaleFactor: 1, mobile: true })
      assert.equal(await mainPadding(), 28)
      await shown('예시 50kg → 40kg')
      await shown('예시 4km → 1.7km')
      await verifyHelp(320)
      assert.deepEqual(await resetButtons(), ['디로딩 분석', '웨이트 운동', '유산소 운동'].map(title =>
        [title + ' 초기화', true, 'rgb(169, 173, 183)', 48, 30]))
      await verifyHeaders()
      assert.equal(mainHeader.box[4], 'rgb(159, 188, 227)')
      const actionTypography = () => evaluate(`(() => {
        const button = document.querySelector('section[aria-label="디로딩 설정"] header [data-compact-label]')
        const style = getComputedStyle(button)
        return [style.fontSize, style.fontWeight]
      })()`)
      assert.deepEqual(await actionTypography(), ['13px', '600'])
      await click('디로딩 분석', 'button[role="switch"]')
      await shown('분석을 다시 켜면 0주부터 시작해요.')
      await setNumber('시간 적용률', '45', [25, 75, 5])
      await shown('예시 30분 → 14분')
      await shown('예시 4km → 1.6km')
      assert.deepEqual(await actionTypography(), ['13px', '600'])
      await verifyValue('시간 적용률', '45%', 'modified', true)
      await click('유산소 운동 초기화')
      await verifyValue('시간 적용률', '50%', 'confirmed', true)
      await setNumber('권장 유효 주수', '12', [4, 12, 1])
      await setNumber('중량 적용률', '75', [50, 95, 5])
      await shown('예시 50kg → 35kg')
      await setNumber('시간 적용률', '60', [25, 75, 5])
      await setNumber('속도 적용률', '90', [50, 95, 5])
      await shown('예시 4km → 2.2km')
      await click('웨이트 운동 초기화')
      await shown('예시 50kg → 40kg')
      await shown('예시 4km → 2.2km')
      await setNumber('속도 적용률', '85', [50, 95, 5])
      await setNumber('중량 적용률', '75', [50, 95, 5])
      await click('중량 적용률')
      assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(slider('중량 적용률'))})`), false)
      await shown('예시 50kg → 35kg')
      await fault('failure')
      await click('변경 사항 저장')
      await shown('디로딩을 처리하지 못했어요.')
      await verifyValue('권장 유효 주수', '12주', 'modified')
      await fault('conflict')
      await click('변경 사항 저장')
      await click('최신 설정 확인')
      await shown('최신 저장값은 8주 · 중량 90%')
      await click('변경 사항 저장')
      await shown('디로딩 설정을 저장했어요.')
      await verifyValue('시간 적용률', '60%', 'confirmed')
      assert.deepEqual((await resetButtons()).at(-1), ['유산소 운동 초기화', false, 'rgb(240, 241, 244)', 48, 30])
      await click('유산소 운동 초기화')
      await verifyValue('시간 적용률', '50%', 'modified')
      await verifyValue('속도 적용률', '85%', 'confirmed')
      await verifyValue('권장 유효 주수', '12주', 'confirmed')
      assert.equal(await evaluate("document.querySelectorAll('[data-open=true] input[type=range]').length"), 0)
      assert.equal((await resetButtons()).at(-1)[1], true)
      await click('기본값 복원')
      await fault('unconfirmed')
      await click('변경 사항 저장')
      await click('최신 설정 확인')
      await shown('서버에 저장된 설정을 확인했어요.')
      await click('편집')
      await setNumber('권장 유효 주수', '4', [4, 12, 1])
      await click('설정으로')
      await shown('디로딩 설정 변경을 버릴까요?')
      await click('버리기', 'dialog[open] button')
      await waitFor(() => evaluate("!document.querySelector('section[aria-label=\"디로딩 설정\"]')"), 'discard and exit')
      assert.deepEqual(await evaluate("(() => { const nav = document.querySelector('nav'); return [nav?.dataset.collapsed, nav?.querySelector('[aria-current=page]')?.dataset.tab] })()"), ['false', 'settings'])
      await click('디로딩 설정')
      await shown('분석을 다시 켜면 0주부터 시작해요.')
      await open(393, 'active')
      assert.equal(await evaluate("document.querySelector('.app-shell').dataset.theme"), 'deload')
      await verifyHelp(393)
      await verifyHeaders()
      assert.notEqual(mainHeader.box[4], 'rgb(159, 188, 227)')
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } })
      assert.equal(await mainPadding(), 62)
      await click('편집')
      await assertNoNavigation()
      const footerSpec = () => evaluate(`(() => {
        const page = document.querySelector(${JSON.stringify(detail)})
        const footer = page.querySelector('footer')
        return [footer.offsetHeight, parseFloat(getComputedStyle(footer).paddingBottom),
          parseFloat(getComputedStyle(page).paddingBottom)]
      })()`)
      await waitFor(async () => (await footerSpec())[2] === 79, 'measured footer clearance with safe area')
      assert.deepEqual(await footerSpec(), [101, 43, 79])
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 0 } })
      await waitFor(async () => (await footerSpec())[2] === 79, 'measured footer clearance without safe area')
      assert.deepEqual(await footerSpec(), [67, 9, 79])
      assert.equal(await mainPadding(), 28)
      await evaluate("window.scrollTo({ top: 60, behavior: 'instant' })")
      const motion = await checkMotion()
      assert.ok(motion.opening > motion.closing && motion.closing > 0 && motion.reopening > motion.closing, JSON.stringify(motion))
      assert.equal(motion.openCount, 1)
      assert.deepEqual(motion.ended, [0, motion.inner, motion.originalScroll])
      assert.deepEqual(motion.later, motion.ended)
      assert.ok(motion.stableInput && motion.inactive)
      const weeksButton = "document.querySelector('button[aria-label=\"권장 유효 주수\"][aria-controls]')"
      const weeksPoint = await evaluate(`(() => {
        const rect = ${weeksButton}.getBoundingClientRect()
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) }
      })()`)
      for (const expanded of ['true', 'false', 'true']) {
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [weeksPoint] })
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await waitFor(() => evaluate(`${weeksButton}.getAttribute('aria-expanded') === '${expanded}'`), 'rapid row touch')
      }
      await assertNoNavigation()
      const timeLabel = '시간 적용률'
      const activeTime = JSON.stringify(slider(timeLabel))
      const waitForVisibleTrack = () => waitFor(() => evaluate(`(() => {
        const panel = document.querySelector(${activeTime})?.closest('[data-open=true]')
        return panel?.offsetHeight >= 65 && panel.getAnimations().length === 0
      })()`), 'visible slider track after reveal')
      await click(timeLabel)
      const rangePoint = fraction => evaluate(`(() => {
        const rail = document.querySelector(${activeTime}).parentElement.firstElementChild
        const rect = rail.getBoundingClientRect()
        return { x: Math.round(rect.left + rect.width * ${fraction}), y: Math.round(rect.top + rect.height / 2) }
      })()`)
      const rangeView = () => evaluate(`(() => {
        const input = document.querySelector(${activeTime})
        const [rail, thumb] = input.parentElement.children, fill = rail.firstElementChild
        const panel = input.closest('[data-open=true]')
        const rect = rail.getBoundingClientRect(), knob = thumb.getBoundingClientRect()
        const position = knob.left + knob.width / 2
        const arrow = document.querySelector('button[aria-controls="' + panel.id + '"] svg')
        return {
          value: Number(input.value), position, ratio: (position - rect.left) / rect.width,
          match: Math.abs(position - fill.getBoundingClientRect().right) < 1,
          color: getComputedStyle(fill).backgroundColor, dragging: input.parentElement.hasAttribute('data-range-dragging'),
          transitions: [fill, thumb, panel, arrow].map(node => getComputedStyle(node).transitionDuration.split(',')[0])
        }
      })()`)
      const touch = (type, point) => send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
      const tap = async fraction => {
        const point = await rangePoint(fraction)
        assert.ok(await evaluate(`document.elementFromPoint(${point.x}, ${point.y}) === document.querySelector(${activeTime})`),
          JSON.stringify(point))
        await touch('touchStart', point)
        await touch('touchEnd')
      }
      const settled = fraction => waitFor(async () => {
        const { ratio, match } = await rangeView()
        return match && Math.abs(ratio - fraction) < 0.01
      }, 'range drawing position')
      await waitForVisibleTrack()
      await evaluate(`document.querySelector(${activeTime}).parentElement.scrollIntoView({ block: 'center', behavior: 'instant' })`)
      await settled(0.5)
      assert.deepEqual((await rangeView()).transitions, ['0.15s', '0.15s', '0.25s', '0.25s'])
      assert.equal((await rangeView()).color, 'rgb(120, 184, 154)')
      await capture('work-g04-deload-range-393')

      await tap(0.3)
      await shown('예시 30분 → 12분')
      await verifyValue(timeLabel, '40%', 'modified', true)
      for (const fraction of [0.9, 0, 1]) await tap(fraction)
      await verifyValue(timeLabel, '75%', 'modified', true)
      await settled(1)

      await touch('touchStart', await rangePoint(1))
      const dragPoint = await rangePoint(0.63)
      await touch('touchMove', dragPoint)
      await waitFor(async () => (await rangeView()).value === 55, 'drag updates the draft before release')
      assert.deepEqual(await rangeView().then(({ value, dragging, match, transitions }) =>
        [value, dragging, match, transitions[0], transitions[1]]), [55, true, true, '0s', '0s'])
      assert.ok(Math.abs((await rangeView()).position - dragPoint.x) < 1)
      await verifyValue(timeLabel, '55%', 'modified', true)
      await touch('touchMove', await rangePoint(0.13))
      await touch('touchCancel')
      await verifyValue(timeLabel, '30%', 'modified', true)
      await settled(0.1)
      assert.equal((await rangeView()).dragging, false)

      const scrollBefore = await evaluate('window.scrollY')
      const scrollPoint = await rangePoint(0.1)
      await touch('touchStart', scrollPoint)
      for (const dy of [25, 70, 130]) await touch('touchMove', { x: scrollPoint.x, y: scrollPoint.y - dy })
      await touch('touchEnd')
      await waitFor(() => evaluate(`window.scrollY > ${scrollBefore}`), 'vertical scroll from the range')
      await assertNoNavigation()
      await verifyValue(timeLabel, '30%', 'modified', true)
      await evaluate(`window.scrollTo({ top: ${scrollBefore}, behavior: 'instant' })`)
      await assertNoNavigation()
      const restoredWithMotion = async button => {
        await evaluate(`(() => {
          const fill = document.querySelector(${activeTime}).parentElement.firstElementChild.firstElementChild
          delete fill.dataset.transition
          fill.addEventListener('transitionrun', event => { fill.dataset.transition = event.propertyName }, { once: true })
        })()`)
        await click(button)
        await waitFor(() => evaluate(`document.querySelector(${activeTime}).parentElement.firstElementChild.firstElementChild.dataset.transition === 'width'`),
          'restoring values animates the open range')
      }
      await restoredWithMotion('유산소 운동 초기화')
      await verifyValue(timeLabel, '50%', 'confirmed', true)
      await settled(0.5)
      await setNumber(timeLabel, '70', [25, 75, 5])
      await settled(0.9)
      await restoredWithMotion('기본값 복원')
      await verifyValue(timeLabel, '50%', 'confirmed', true)
      await settled(0.5)
      await click('속도 적용률')
      assert.deepEqual(await evaluate(`(() => {
        const input = document.querySelector('input[aria-label="시간 적용률"]')
        input.focus()
        return [input.disabled, input.parentElement.closest('[inert]') !== null, input === document.activeElement,
          document.querySelectorAll('[data-open=true] input[type=range]').length]
      })()`), [true, true, false, 1])
      await waitFor(() => evaluate("document.querySelector('input[aria-label=\"시간 적용률\"]').closest('[inert]').offsetHeight === 0"),
        'closed panel collapses to zero height')
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      await click(timeLabel)
      assert.deepEqual((await rangeView()).transitions, ['0s', '0s', '0s', '0s'])
      assert.equal(await evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(detail + ' [data-settings-reveal]')}))
        .every(node => node.getAnimations().length === 0)`), true)
      assert.equal(await evaluate(`(() => {
        const panel = document.querySelector(${activeTime}).closest('[data-open=true]')
        return panel.offsetHeight === panel.firstElementChild.offsetHeight
      })()`), true)
      await evaluate(`document.querySelector(${activeTime}).focus()`)
      await key('Home', 'Home', 36)
      await verifyValue(timeLabel, '25%', 'modified', true)
      await key('ArrowRight', 'ArrowRight', 39)
      await verifyValue(timeLabel, '30%', 'modified', true)
      await click('취소')
      await click('버리기', 'dialog[open] button')
      await waitFor(() => evaluate(`!document.querySelector(${activeTime})`), 'cancel closes the range')
      await verifyValue(timeLabel, '50%', 'confirmed')
      await assertNoNavigation()
      assert.ok(await fit(393))
      await send('Emulation.setEmulatedMedia', { features: [] })
      await open(1280, 'completed')
      await verifyHeaders()
      await verifyHelp(1280)
      await click(timeLabel)
      await waitForVisibleTrack()
      await evaluate(`document.querySelector(${activeTime}).parentElement.scrollIntoView({ block: 'center', behavior: 'instant' })`)
      await settled(0.5)
      const from = await rangePoint(0.5), to = await rangePoint(0.21)
      assert.ok(await evaluate(`document.elementFromPoint(${from.x}, ${from.y}) === document.querySelector(${activeTime})`),
        JSON.stringify({ from, to, hit: await evaluate(`document.elementFromPoint(${from.x}, ${from.y})?.outerHTML.slice(0, 220)`) }))
      await send('Input.dispatchMouseEvent', { ...from, type: 'mouseMoved' })
      await send('Input.dispatchMouseEvent', { ...from, type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1 })
      await send('Input.dispatchMouseEvent', { ...to, type: 'mouseMoved', button: 'left', buttons: 1 })
      await waitFor(async () => {
        const { position, dragging, match } = await rangeView()
        return dragging && match && Math.abs(position - to.x) < 1
      }, 'mouse drag follows the pointer')
      await send('Input.dispatchMouseEvent', { ...to, type: 'mouseReleased', button: 'left', clickCount: 1 })
      await verifyValue(timeLabel, '35%', 'modified', true)
      await settled(0.2)
      const point = await rangePoint(0.8)
      await send('Input.dispatchMouseEvent', { ...point, type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1 })
      await send('Input.dispatchMouseEvent', { ...point, type: 'mouseReleased', button: 'left', clickCount: 1 })
      await verifyValue(timeLabel, '65%', 'modified', true)
      await settled(0.8)
      await click('취소')
      await click('버리기', 'dialog[open] button')
      await waitFor(() => evaluate(`!document.querySelector(${activeTime})`), 'desktop cancel closes the range')
      assert.equal(await evaluate("document.querySelector('section[aria-label=\"디로딩 설정\"]').innerText.includes('디로딩 완료')"), false)
      await click('일반 모드로 복귀')
      await waitFor(() => evaluate("document.querySelector('.app-shell').dataset.theme === 'normal'"), 'general theme restored')
      await assertNoNavigation()
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'routine-centers') {
      const card = 'form[aria-label="루틴 생성"] [aria-label="웨이트 1"]'
      const longName = '프라임 피트니스 인터내셔널 트레이닝 시스템'
      const equipment = label => waitFor(() => evaluate(`(() => {
        const node = document.querySelector('${card} [data-dropdown-label="${label}"]:enabled')
        node?.click()
        return !!node
      })()`), label)
      for (const mode of ['normal', 'deload']) {
        await send('Page.navigate', { url: url + (mode === 'normal' ? '?fixture=routine&tab=routines' : '?deload=1&tier=TEST') })
        if (mode === 'deload') {
          await click('진행 중 · 미수행')
          await click('루틴', 'nav button')
        }
        await click('+ 새 루틴')
        await click('+ 웨이트 종목 추가')
        await click('벤치 프레스', 'ul[aria-label="표준 운동 목록"] strong')
        await equipment('제조사 · 선택')
        await click(longName, '[role=listbox] [role=option]')
        for (const width of [320, 393, 1280]) {
          await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 500 })
          const layout = await evaluate(`(() => {
            const card = document.querySelector('${card}')
            const equipment = [...card.querySelectorAll('[data-dropdown-label="제조사 · 선택"], [data-dropdown-label="부하 방식 · 선택"]')]
            const fields = [...card.querySelectorAll('button[data-wheel-value]')].slice(0, 3)
            const centers = node => node.getBoundingClientRect().x + node.getBoundingClientRect().width / 2
            const aligned = (box, text) => Math.abs(centers(box) - centers(text)) < 1
            const uniform = nodes => nodes.every(node => Math.abs(node.getBoundingClientRect().width - nodes[0].getBoundingClientRect().width) < 1)
            const fits = nodes => nodes.every((node, i) => {
              const rect = node.getBoundingClientRect()
              return rect.height >= 44 && rect.left >= card.getBoundingClientRect().left &&
                rect.right <= card.getBoundingClientRect().right && (!i || nodes[i - 1].getBoundingClientRect().right <= rect.left)
            })
            return {
              equipment: uniform(equipment) && fits(equipment) && equipment.every(button =>
                aligned(button, button.parentElement.parentElement.firstElementChild) && aligned(button, button.querySelector('[title]'))),
              targets: uniform(fields) && fits(fields) && fields.every(button => aligned(button, button.parentElement.previousElementSibling)),
              fullName: equipment[0].querySelector('[title]').title,
              noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
            }
          })()`)
          assert.deepEqual(layout, { equipment: true, targets: true, fullName: longName, noOverflow: true }, mode + ' at ' + width)
        }
        await equipment('부하 방식 · 선택')
        await waitFor(() => evaluate("!![...document.querySelectorAll('[role=listbox]')].find(node => node.checkVisibility() && node.ariaLabel === '부하 방식 · 선택')"), 'load options open')
        await key('Escape', 'Escape', 27)
        await click('최소 반복', card + ' button')
        await waitFor(() => evaluate("!!document.querySelector('dialog[open] [aria-label=\"최소 반복 선택값\"]')"), 'repetition wheel opens')
        await click('확인', 'dialog[open] button')
      }
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'weight-card') {
      const previewUrl = url + '?fixture=routine&tab=home&review=weight'
      const card = '[aria-label="진행 중량"]'
      const measure = () => evaluate(`(() => {
        const card = document.querySelector('${card}')
        const caption = card?.querySelector('p')
        if (!caption) return
        const range = document.createRange()
        range.selectNodeContents(caption)
        const lines = [...range.getClientRects()]
        const bounds = card.getBoundingClientRect()
        const equipment = card.querySelector('[aria-label="현재 장비"]').getBoundingClientRect()
        const change = card.querySelector('button').getBoundingClientRect()
        const [working, plate] = card.querySelectorAll('strong')
        const font = getComputedStyle(working)
        const valuesFit = [working, plate].filter(Boolean).every(group => {
          const number = group.querySelector('span')
          const unit = group.querySelector('small')
          return number.getBoundingClientRect().right <= unit.getBoundingClientRect().left &&
            number.offsetHeight <= parseFloat(getComputedStyle(number).lineHeight) + 1
        })
        const value = working.getBoundingClientRect()
        return { text: caption.textContent, weight: working.textContent,
          lines: new Set(lines.map(line => line.top)).size, height: bounds.height,
          plate: plate?.textContent ?? null, columns: getComputedStyle(card).gridTemplateColumns.split(' ').length,
          fits: valuesFit && font.fontFamily.startsWith('"Pretendard Variable"') &&
            document.fonts.check('600 30px "Pretendard Variable"', '중량 12.5') &&
            lines.every(line => line.left >= bounds.left && line.right <= equipment.left &&
            line.top >= Math.max(change.bottom, value.bottom) - 1 && line.bottom <= bounds.bottom),
          pageFits: document.documentElement.scrollWidth === document.documentElement.clientWidth }
      })()`)
      const check = async (text, weight, plate = null) => {
        const result = await waitFor(async () => {
          const value = await measure()
          return value?.text === text && value.plate === plate && value
        }, text)
        assert.deepEqual({ ...result, height: undefined }, { text, weight, lines: 1, height: undefined, plate,
          columns: plate ? 3 : 2, fits: true, pageFits: true })
        return result.height
      }
      const start = async () => {
        await click('운동 시작')
        await click('준비운동 완료')
      }
      const today = async () => {
        await click('중량 변경', card + ' button')
        await click('변경 중량 증가', 'dialog[open] button')
        await click('확인', 'dialog[open] button')
      }
      for (const width of [320, 393]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
        await send('Page.navigate', { url: previewUrl })
        await evaluate('document.fonts.ready.then(() => true)')
        await start()
        const approvedHeight = await check('승인 중량 25kg', '25kg', '12.5kg')
        await today()
        assert.equal(await check('승인 25kg · 오늘만', '27.5kg', '13.75kg'), approvedHeight)
        await click('운동 시작하기')
        await check('승인 25kg · 오늘만', '27.5kg')
        await click('기구 세팅 메모')
        await check('승인 25kg · 오늘만', '27.5kg')

        await click('운동·세트 편집')
        await click('+ 다음 종목 추가')
        await click('바벨 스쿼트', 'dialog[open] ul[aria-label="표준 운동 목록"] strong')
        await click('편집 닫기')
        await check('미승인', '0kg')
        await today()
        await check('미승인 · 오늘만', '2.5kg', '1.25kg')
        await click('운동 시작하기')
        await check('미승인 · 오늘만', '2.5kg')

        await evaluate('history.back(); true')
        await waitFor(() => evaluate(`!![...document.querySelectorAll('select')].find(select => select.value === 'workout-weight')`), 'workout review scenario')
        await evaluate(`(() => {
          const select = [...document.querySelectorAll('select')].find(select => select.value === 'workout-weight')
          select.value = 'active'
          select.dispatchEvent(new Event('change', { bubbles: true }))
        })()`)
        await start()
        await check('디로딩 중량', '15kg', '7.5kg')
        await today()
        await check('디로딩 중량', '17.5kg', '8.75kg')
        await click('운동 시작하기')
        await check('디로딩 중량', '17.5kg')
      }
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'calendar-anchor') {
      await send('Page.enable')
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const RealDate = Date
        window.Date = class extends RealDate {
          constructor(...args) { super(...(args.length ? args : ['2027-06-15T06:00:00Z'])) }
          static now() { return new RealDate('2027-06-15T06:00:00Z').getTime() }
        }
      ` })
      const background = () => evaluate(`[document.querySelector('.record-period').offsetHeight, document.documentElement.scrollHeight,
        document.querySelector('.record-statistics-body').getBoundingClientRect().top, scrollY]`)
      const snapshot = () => evaluate(`(() => {
        const dialog = document.querySelector('dialog.record-calendar[open]')
        const grid = dialog?.querySelector('.record-calendar-grid')
        if (!grid) return
        const header = [...dialog.querySelector('.section-heading').children].map(node => {
          const rect = node.getBoundingClientRect()
          return [rect.left, rect.top, rect.width, rect.height]
        })
        const rect = dialog.getBoundingClientRect()
        const dates = [...grid.querySelectorAll('button')].map(node => node.ariaLabel)
        const weeks = new Set([...grid.querySelectorAll('button')].map(node => node.offsetTop)).size
        return { top: rect.top, height: rect.height, bottom: rect.bottom, header, grid: grid.getBoundingClientRect().top, dates, weeks }
      })()`)
      const ready = month => waitFor(async () => {
        const state = await snapshot()
        return state?.dates[0]?.startsWith('2027-' + month) && state
      }, 'calendar month ' + month)
      const tap = async ([left, top, width, height], label, mobile) => {
        const point = { x: left + width / 2, y: top + height / 2 }
        const hit = await evaluate(`(() => {
          const node = document.elementFromPoint(${point.x},${point.y})
          const button = node?.closest('button')
          return { label: button?.getAttribute('aria-label') ?? button?.textContent, hit: node?.outerHTML?.slice(0, 180),
            stack: document.elementsFromPoint(${point.x},${point.y}).slice(0, 10).map(node => [node.tagName, node.getAttribute('class')]),
            screen: [innerWidth, innerHeight, scrollY], viewport: [visualViewport?.offsetTop, visualViewport?.height] }
        })()`)
        assert.equal(hit.label, label, JSON.stringify({ point, hit }))
        if (mobile) {
          await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
          await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        } else {
          const mouse = { ...point, button: 'left', clickCount: 1 }
          await send('Input.dispatchMouseEvent', { ...mouse, type: 'mousePressed' })
          await send('Input.dispatchMouseEvent', { ...mouse, type: 'mouseReleased' })
        }
      }
      const geometry = []
      for (const [width, height] of [[320, 320], [393, 852], [1280, 900]]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 440 })
        if (width === 320) {
          await send('Page.navigate', { url: url + '?work03=1' })
          await click('운동 현황')
          await waitFor(() => evaluate("!!document.querySelector('.activity-trend-canvas svg')"), 'activity chart')
        }
        await evaluate('window.scrollTo(0, 90)')
        const before = await background()
        await click('달력 열기')
        const initial = await ready('06')
        assert.deepEqual(await background(), before)
        const heights = {}
        for (const [month, direction, weeks] of [['05', 0, 6], ['04', 0, 5], ['03', 0, 5], ['02', 0, 4],
          ['03', 2, 5], ['04', 2, 5], ['05', 2, 6], ['06', 2, 5]]) {
          await tap(initial.header[direction], direction === 0 ? '달력 이전 달' : '달력 다음 달', width < 440)
          const shown = await ready(month)
          assert.equal(shown.weeks, weeks)
          assert.equal(shown.top, initial.top, `dialog top at ${width}px in ${month}`)
          assert.deepEqual(shown.header, initial.header)
          assert.equal(shown.grid, initial.grid)
          assert.ok(shown.bottom <= height, 'dialog fits the viewport')
          heights[weeks] = shown.height
        }
        if (height > 400) assert.ok(heights[4] < heights[5] && heights[5] < heights[6], 'only the bottom grows')
        else {
          assert.ok(await evaluate(`(() => {
            const body = document.querySelector('.record-calendar-body')
            if (!body || body.scrollHeight <= body.clientHeight) return false
            body.scrollTop = body.scrollHeight
            return body.scrollTop > 0
          })()`), 'calendar scrolls inside a short viewport')
          const scrolled = await snapshot()
          assert.deepEqual(scrolled.header, initial.header)
          await tap(initial.header[0], '달력 이전 달', true)
          assert.equal((await ready('05')).grid, initial.grid, 'new month starts at first row')
        }
        await tap(initial.header[3], '닫기', width < 440)
        await waitFor(() => evaluate("!document.querySelector('dialog.record-calendar[open]')"), 'close at original coordinates')
        assert.deepEqual(await background(), before)
        geometry.push({ width, height, top: initial.top, heights })
      }
      console.log('Calendar geometry ' + JSON.stringify(geometry))
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'calendar') {
      await send('Page.enable')
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const RealDate = Date
        window.Date = class extends RealDate {
          constructor(...args) { super(...(args.length ? args : ['2026-12-12T06:00:00Z'])) }
          static now() { return new RealDate('2026-12-12T06:00:00Z').getTime() }
        }
      ` })
      await send('Page.navigate', { url: url + '?work03=1' })
      await click('운동 현황')
      await waitFor(() => evaluate("!!document.querySelector('.activity-trend-canvas svg')"), 'general trend')
      assert.equal(await evaluate("document.querySelector('button[aria-label=\"다음 기간\"]').disabled"), true)
      await click('월간')
      await waitFor(() => evaluate("document.querySelector('[data-period-tabs] button[aria-pressed=true]')?.textContent === '월간'"), 'current month')
      assert.equal(await evaluate("document.querySelector('button[aria-label=\"다음 기간\"]').disabled"), true)
      await click('이전 기간')
      await waitFor(() => evaluate("document.querySelector('.record-period-row b').textContent === '2026/11'"), 'previous month')
      await click('다음 기간')
      await waitFor(() => evaluate("document.querySelector('.record-period-row b').textContent === '2026/12'"), 'return to current month')
      const geometry = () => evaluate(`[document.querySelector('.record-period').offsetHeight,
        document.documentElement.scrollHeight, document.querySelector('.record-statistics-body').getBoundingClientRect().top, scrollY]`)
      const backgroundBefore = await geometry()
      await click('달력 열기')
      const title = () => evaluate("document.querySelector('.record-calendar .section-heading b')?.textContent")
      const shown = label => waitFor(async () => await title() === label, label)
      await shown('2026년 12월')
      assert.deepEqual(await geometry(), backgroundBefore, 'opening the modal preserves page layout')
      const marks = await evaluate(`(() => {
        const grid = document.querySelector('.record-calendar-grid')
        const future = grid.querySelector('[aria-label="2026-12-13"]')
        const moon = grid.querySelector('[aria-label="2026-12-01"] [role=img]')
        return [grid.querySelectorAll('button').length, grid.querySelectorAll('[data-deload-day]').length,
          getComputedStyle(moon).backgroundColor, future.disabled, future.querySelector('small').textContent,
          document.querySelector('button[aria-label="달력 다음 달"]').disabled,
          getComputedStyle(grid.querySelector('[aria-pressed=true]')).borderTopColor]
      })()`)
      assert.deepEqual(marks, [31, 0, 'rgb(120, 184, 154)', true, '', true, 'rgb(108, 147, 198)'])
      for (const width of [320, 393, 1280]) {
        const height = width === 320 ? 320 : 852
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 440 })
        assert.ok(await fit(width), 'calendar fits ' + width)
        assert.ok(await evaluate(`(() => {
          const calendar = document.querySelector('.record-calendar')
          const {left,right,top,bottom} = calendar.getBoundingClientRect()
          const close = calendar.querySelector('[data-calendar-dismiss]').getBoundingClientRect()
          return calendar.matches(':modal') && left >= 0 && right <= ${width} && top >= 0 && bottom <= ${height}
            && close.right <= right && close.bottom <= bottom
            && getComputedStyle(calendar,'::backdrop').backgroundColor === 'rgba(0, 0, 0, 0.65)'
        })()`), 'inline layer and close button fit ' + width)
      }
      await evaluate(`(() => {
        window.calendarReads = []
        window.__reviewCalendarRead = range => new Promise((resolve, reject) => calendarReads.push({from:range.fromDate, resolve, reject}))
        window.calendarNode = document.querySelector('.record-calendar')
        window.calendarSnapshot = () => [
          calendarNode.querySelector('b').textContent,
          calendarNode.querySelector('button[aria-label="달력 다음 달"]').disabled,
          ...[...calendarNode.querySelectorAll('.record-calendar-grid button')].map(button => [button.ariaLabel, button.ariaPressed,
            button.ariaCurrent, button.disabled, button.querySelector('small').innerHTML, button.getAttribute('data-deload-day')])
        ]
        window.calendarAuditFrames = []
        window.calendarAuditFrame = 0
        function auditFrame() {
          calendarAuditFrames.push(JSON.stringify(calendarSnapshot()))
          window.calendarAuditFrame = requestAnimationFrame(auditFrame)
        }
        window.calendarAuditFrame = requestAnimationFrame(auditFrame)
        window.nextCalendarFrames = () => new Promise(resolve => {
          const frames = []
          function take() {
            frames.push(JSON.stringify(calendarSnapshot()))
            if(frames.length === 6) resolve(frames)
            else requestAnimationFrame(take)
          }
          requestAnimationFrame(take)
        })
      })()`)
      const snapshot = () => evaluate('JSON.stringify(calendarSnapshot())')
      const requested = reads => waitFor(async () => JSON.stringify(await evaluate('calendarReads.map(read => read.from)')) === JSON.stringify(reads), 'month requests ' + reads)
      const clickPrevious = () => click('달력 이전 달', '.record-calendar button')
      const clickNext = () => click('달력 다음 달', '.record-calendar button')
      const december = await snapshot()
      await clickPrevious()
      await requested(['2026-11-01'])
      assert.deepEqual(await evaluate('nextCalendarFrames()'), Array(6).fill(december))
      await evaluate("calendarReads[0].reject(Error('fixture read failed'))")
      await waitFor(() => evaluate("!!document.querySelector('.calendar-read-issue')"), 'calendar read failure')
      assert.equal(await snapshot(), december)
      await click('새로고침', '.record-calendar button')
      await requested(['2026-11-01', '2026-11-01'])
      assert.deepEqual(await evaluate('nextCalendarFrames()'), Array(6).fill(december))
      await evaluate('calendarReads[1].resolve()')
      await shown('2026년 11월')
      const november = await snapshot()
      assert.notEqual(november, december)
      assert.deepEqual(await evaluate(`(async () => {
        await nextCalendarFrames()
        cancelAnimationFrame(calendarAuditFrame)
        return [...new Set(calendarAuditFrames)]
      })()`), [december, november])
      assert.ok(await evaluate(`document.querySelector('.record-calendar') === calendarNode
        && !!document.querySelector('[aria-label="2026-11-08"] [role=img]')
        && [...calendarNode.querySelectorAll('.record-calendar-grid button')].every(button => button.ariaLabel.startsWith('2026-11-'))`))
      await clickNext()
      await shown('2026년 12월')
      assert.equal(await snapshot(), december)
      await clickPrevious()
      await shown('2026년 11월')
      assert.equal(await snapshot(), november)
      assert.equal(await evaluate('calendarReads.length'), 2, 'ready calendar cache is reused')
      await clickPrevious()
      await requested(['2026-11-01', '2026-11-01', '2026-10-01'])
      await clickPrevious()
      await requested(['2026-11-01', '2026-11-01', '2026-10-01', '2026-09-01'])
      assert.deepEqual(await evaluate('nextCalendarFrames()'), Array(6).fill(november))
      await evaluate('calendarReads[3].resolve()')
      await shown('2026년 9월')
      const september = await snapshot()
      await evaluate('calendarReads[2].resolve()')
      assert.deepEqual(await evaluate('nextCalendarFrames()'), Array(6).fill(september))
      await clickPrevious()
      await requested(['2026-11-01', '2026-11-01', '2026-10-01', '2026-09-01', '2026-08-01'])
      await evaluate('calendarReads[4].resolve()')
      await shown('2026년 8월')
      assert.ok(await evaluate("document.querySelectorAll('.record-calendar-grid [data-state=empty]').length > 0"))
      await clickPrevious()
      await requested(['2026-11-01', '2026-11-01', '2026-10-01', '2026-09-01', '2026-08-01', '2026-07-01'])
      await evaluate('calendarReads[5].resolve()')
      await shown('2026년 7월')
      assert.ok(await evaluate(`document.querySelector('[aria-label="2026-07-25"] [data-state=complete]')
        && document.querySelector('[aria-label="2026-07-24"] small svg[data-glyph=dot]') !== null`))
      await clickPrevious()
      await requested(['2026-11-01', '2026-11-01', '2026-10-01', '2026-09-01', '2026-08-01', '2026-07-01', '2026-06-01'])
      await evaluate('calendarReads[6].resolve()')
      await shown('2026년 6월')
      assert.equal(await evaluate("document.querySelectorAll('.record-calendar-grid [data-state=empty]').length"), 30)
      assert.ok(await evaluate(`(() => {
        const previous = document.querySelector('button[aria-label="이전 기간"]')
        const active = document.activeElement
        previous.focus()
        return document.activeElement === active && calendarNode.contains(active) && calendarNode.matches(':modal')
      })()`))
      const backgroundY = await evaluate('scrollY')
      await send('Input.dispatchMouseEvent', { x: 3, y: 3, type: 'mousePressed', button: 'left', clickCount: 1 })
      await send('Input.dispatchMouseEvent', { x: 3, y: 3, type: 'mouseReleased', button: 'left', clickCount: 1 })
      await waitFor(() => evaluate("!document.querySelector('.record-calendar')"), 'backdrop closes calendar')
      assert.deepEqual(await evaluate(`[scrollY, document.querySelector('.record-period-row b').textContent,
        document.activeElement?.ariaLabel]`), [backgroundY, '2026/12', '달력 열기'])
      await click('달력 열기')
      await shown('2026년 12월')
      await key('Escape', 'Escape', 27)
      await waitFor(() => evaluate("!document.querySelector('.record-calendar')"), 'Escape closes calendar')
      await click('이전 기간')
      await waitFor(() => evaluate("document.querySelector('.record-period-row b').textContent === '2026/11'"), 'background controls restored')
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'history-controls') {
      await send('Emulation.setFocusEmulationEnabled', { enabled: true })
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await send('Page.navigate', { url: url + '?work03=1' })
      await waitFor(() => evaluate(`(() => {
        const button = [...document.querySelectorAll('[aria-label="최근 7일 운동 기록"] button')]
          .find(node => node.checkVisibility() && node.textContent.trim().startsWith('전체 보기'))
        button?.click()
        return !!button
      })()`), 'open all records')
      const feed = '.record-feed[aria-label="전체 운동 이력"]'
      const search = feed + ' .record-search'
      const candidates = search + ' ul li > button:first-child'
      await waitFor(() => evaluate(`!!document.querySelector('${feed} [data-session-id]')`), 'published month')
      await evaluate(`(() => {
        const feed = document.querySelector('${feed}')
        window.periodNode = feed.querySelector('.record-period')
        window.historySnapshot = () => [feed.querySelector('.record-period-row b')?.textContent,
          [...feed.querySelectorAll('[data-session-id]')].map(button => button.dataset.sessionId)]
        window.historyReads = []
        window.__reviewHistoryRead = query => query.get('view') === 'SEARCH'
          ? new Promise(resolve => historyReads.push({ target:query.get('target'), resolve })) : Promise.resolve()
      })()`)
      const snapshot = () => evaluate('historySnapshot()')
      const month = await snapshot()
      const width = () => evaluate(`document.querySelector('${search} input').getBoundingClientRect().width`)
      const basic = await width()
      const focusInput = () => evaluate(`document.querySelector('${search} input').focus()`)
      const typeText = async value => {
        await evaluate(`(() => { const input = document.querySelector('${search} input'); input.focus(); input.select() })()`)
        if (value) await send('Input.insertText', { text: value })
        else await key('Backspace', 'Backspace', 8)
      }
      const option = async index => {
        await waitFor(() => evaluate(`document.querySelectorAll('${candidates}')[${index}]?.matches(':enabled')`), 'candidate available')
        const point = await evaluate(`(() => {
          const button = document.querySelectorAll('${candidates}')[${index}]
          button.scrollIntoView({block:'center'})
          const {x,y,width,height} = button.getBoundingClientRect()
          return {x:x+width/2,y:y+height/2}
        })()`)
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      const choose = async index => {
        await waitFor(() => evaluate(`(() => {
          const button = document.querySelectorAll('${candidates}')[${index}]
          if (!button?.matches(':enabled')) return false
          button.click()
          return true
        })()`), 'select candidate ' + index)
      }
      await focusInput()
      await waitFor(async () => await width() > basic, 'expanded while input is focused')
      assert.deepEqual(await snapshot(), month)
      assert.equal(await evaluate("historyReads.length"), 0)
      await waitFor(() => evaluate(`!!document.querySelector('${candidates} strong')`), 'search candidates')
      const term = await evaluate(`document.querySelector('${candidates} strong').textContent`)
      await evaluate(`(() => {
        window.candidateNode = document.querySelector('${search} ul')
        window.candidateNames = candidateNode.innerText
        window.candidateReads = []
        window.__reviewCandidateRead = query => new Promise(resolve => candidateReads.push({ query: query.get('q'), resolve }))
      })()`)
      await typeText(term)
      await waitFor(() => evaluate('candidateReads.length === 1'), 'delayed candidate')
      const heldList = () => evaluate(`candidateNode === document.querySelector('${search} ul') &&
        candidateNode.innerText === candidateNames && !document.querySelector('${search} [data-loading-skeleton], ${search} [data-content-state="empty"]')`)
      assert.equal(await heldList(), true)
      await typeText('없는 이름')
      await waitFor(() => evaluate('candidateReads.length === 2'), 'newer candidate request')
      await evaluate('candidateReads[1].resolve()')
      await waitFor(() => evaluate(`!!document.querySelector('${search} [data-content-state="empty"]')`), 'verified empty candidate response')
      await evaluate('candidateReads[0].resolve(); delete window.__reviewCandidateRead')
      await evaluate('new Promise(resolve => requestAnimationFrame(resolve))')
      assert.ok(await evaluate(`!!document.querySelector('${search} [data-content-state="empty"]')`), 'late response is discarded')
      await typeText(term)
      await waitFor(() => evaluate(`document.querySelector('${candidates}:enabled strong')?.textContent === ${JSON.stringify(term)}`), 'filtered candidate')
      await key('Tab', 'Tab', 9)
      assert.equal(await width(), basic)
      assert.equal(await evaluate(`document.querySelector('${search} input').value`), term)
      assert.ok(await evaluate(`document.querySelector('${search} [data-dropdown-label="검색 범위"]').checkVisibility()
        && document.querySelector('${candidates}').checkVisibility()`))
      await focusInput()
      await waitFor(async () => await width() > basic, 'refocus restores expansion')
      await evaluate(`document.querySelector('${feed} .record-period-row b').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`)
      assert.equal(await width(), basic)
      await focusInput()
      await option(0)
      await waitFor(() => evaluate('historyReads.length === 1'), 'touched candidate reads complete history')
      assert.deepEqual(await snapshot(), month, 'monthly list and period survive a delayed history GET')
      assert.ok(await evaluate("document.querySelector('.record-period button[aria-label=\"이전 기간\"]').hasAttribute('data-button-pending')"))
      await evaluate('historyReads[0].resolve()')
      await waitFor(async () => (await snapshot())[0] === '전체기간 조회', 'full history publishes')
      const firstSearch = await snapshot()
      assert.ok(firstSearch[1].length > 0)
      assert.ok(await evaluate(`['이전 기간', '다음 기간', '달력 열기'].every(label => periodNode.querySelector('button[aria-label="' + label + '"]').disabled)
        && periodNode === document.querySelector('${feed} .record-period')`))
      await typeText('')
      await choose(1)
      await waitFor(() => evaluate('historyReads.length === 2'), 'second search request')
      assert.deepEqual(await snapshot(), firstSearch)
      await typeText('')
      await choose(2)
      await waitFor(() => evaluate('historyReads.length === 3'), 'replacement search request')
      await evaluate('historyReads[2].resolve(true)')
      await waitFor(async () => (await snapshot())[1].length === 0, 'confirmed empty search')
      assert.deepEqual(await snapshot(), ['전체기간 조회', []])
      await evaluate('historyReads[1].resolve()')
      await click('선택 해제', search + ' button')
      await waitFor(async () => JSON.stringify(await snapshot()) === JSON.stringify(month), 'cached month is restored with its list')
      assert.ok(await evaluate(`periodNode === document.querySelector('${feed} .record-period')`))
      await click('달력 열기', feed + ' .record-period button')
      await waitFor(() => evaluate("!!document.querySelector('dialog.record-calendar .record-calendar-grid button')"), 'calendar ready')
      await click('달력 이전 달', 'dialog.record-calendar button')
      const selectedDate = await waitFor(() => evaluate(`(() => {
        const selected = document.querySelector('dialog.record-calendar .record-calendar-grid button:not(:disabled)')
        return selected && selected.ariaLabel.slice(0,7).replace('-', '/') !== ${JSON.stringify(month[0])} && selected.ariaLabel
      })()`), 'previous calendar month')
      await click(selectedDate, 'dialog.record-calendar button')
      await waitFor(async () => (await snapshot())[0] === selectedDate.slice(0, 7).replace('-', '/'), 'closed calendar publishes the selected month')
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'home-analysis') {
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await send('Page.navigate', { url: url + '?work03=1&tab=home' })
      const sample = '[aria-label="디로딩 분석 진행률"]'
      await waitFor(() => evaluate(`document.querySelector('${sample}')?.checkVisibility()`), 'home analysis preview')
      const toggle = () => click('디로딩 분석', 'button[role=switch]')
      const colors = () => evaluate(`(() => {
        const icon = document.querySelector('header [data-moon-tone]')
        const fill = icon.closest('header').querySelector('[data-deload-gauge] i')
        return [getComputedStyle(icon).backgroundColor, fill?.style.width ?? null, fill && getComputedStyle(fill).backgroundColor]
      })()`)
      const blue = 'rgb(108, 147, 198)', mint = 'rgb(120, 184, 154)'
      const orange = 'rgb(217, 141, 85)', yellow = 'rgb(214, 188, 101)', red = 'rgb(201, 103, 99)'
      assert.deepEqual(await colors(), [blue, null, null], 'analysis starts off')
      await toggle()
      for (const [stage, moonColor, width, barColor] of [['0', blue, '0%', blue], ['2', blue, '25%', blue],
        ['4', blue, '50%', blue], ['5', mint, '62.5%', yellow], ['6', mint, '75%', yellow],
        ['7', mint, '87.5%', orange], ['8', mint, '100%', red]]) {
        await evaluate(`(() => {
          const select = document.querySelector('${sample}')
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, '${stage}')
          select.dispatchEvent(new Event('change', { bubbles: true }))
        })()`)
        await waitFor(async () => JSON.stringify(await colors()) === JSON.stringify([moonColor, width, barColor]), 'moon and unchanged gauge at ' + stage)
      }
      await toggle()
      assert.deepEqual(await colors(), [blue, null, null], 'disabled at previously full progress')
      assert.equal(await evaluate(`document.querySelector('${sample}').value`), '8')
      await toggle()
      assert.deepEqual(await colors(), [mint, '100%', red], 'resuming preserves the chosen progress')
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'activity-total') {
      await send('Page.navigate', { url: url + '?work03=1&record-loading=1' })
      const total = '[aria-label="운동량 요약"] section:last-child strong'
      const selectRead = value => evaluate(`(() => {
        const select = document.querySelector('.record-preview-controls select')
        select.value = '${value}'
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })()`)
      await click('운동 현황')
      await waitFor(() => evaluate(`document.querySelector('${total}')?.textContent === ''`), 'unreceived activity total')
      await selectRead('error')
      await waitFor(() => evaluate(`document.querySelector('[data-activity-state="error"]')?.innerText.includes('운동량 요약')`), 'activity read failed')
      assert.equal(await evaluate(`document.querySelector('${total}').textContent`), '')
      await selectRead('empty')
      await waitFor(() => evaluate(`document.querySelector('${total}')?.textContent === '0kg'`), 'confirmed empty activity total')
      await selectRead('normal')
      await waitFor(() => evaluate(`(() => {
        const value = document.querySelector('${total}')?.textContent
        return value?.endsWith('kg') && value !== '0kg' && !value.startsWith('—')
      })()`), 'measured activity total')
      return
    }
    if (focus === 'work-e') {
      await send('Page.navigate', { url: url + '?work03=1' })
      const recent = async () => waitFor(() => evaluate(`(() => {
        const button = [...document.querySelectorAll('button')].find(node => node.checkVisibility() && node.textContent.trim() === '전체 보기')
        if (!button) return null
        const heading = button.parentElement, title = heading.querySelector('h2'), surface = button.querySelector('[data-compact-surface]'), arrow = button.querySelector('svg')
        const center = node => { const box = node.getBoundingClientRect(); return (box.top + box.bottom) / 2 }
        const style = getComputedStyle(button), face = getComputedStyle(surface), box = button.getBoundingClientRect()
        const text = document.createRange(); text.selectNodeContents(button.querySelector('[data-compact-label]').firstChild)
        const textBox = text.getBoundingClientRect(), path = arrow.querySelector('path'), pathBox = path.getBoundingClientRect(), surfaceBox = surface.getBoundingClientRect()
        const stroke = parseFloat(getComputedStyle(path).strokeWidth) * arrow.getScreenCTM().a / 2
        const opticalOffset = (textBox.left + pathBox.right + stroke - surfaceBox.left - surfaceBox.right) / 2
        return { width: box.width, height: box.height, color: style.color, font: style.fontSize, border: face.border, radius: face.borderRadius,
          padding: face.paddingInline, arrowWidth: arrow.getBoundingClientRect().width, titleSize: getComputedStyle(title).fontSize,
          opticalOffset: Math.round(opticalOffset * 100) / 100,
          aligned: [...heading.children].every(node => Math.abs(center(node) - center(button)) < 1) }
      })()`), 'recent workout heading')
      const recordHeading = new Map()
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 440 })
        const heading = await recent()
        assert.equal(heading.aligned, true)
        assert.ok(Math.abs(heading.opticalOffset) < 1, `text and visible arrow centered at ${width}px: ${heading.opticalOffset}px`)
        assert.ok(await fit(width))
        recordHeading.set(width, heading)
      }
      console.log('Recent workout heading center offsets', JSON.stringify([...recordHeading].map(([width, heading]) => [width, heading.opticalOffset])))
      await click('운동 현황')
      await waitFor(() => evaluate("!!document.querySelector('.activity-trend-canvas [data-activity-point]')"), 'activity chart')
      await evaluate("document.querySelector('.activity-trend-canvas [data-activity-point]').dispatchEvent(new MouseEvent('click', {bubbles:true}))")
      const selectionFill = await waitFor(() => evaluate("document.querySelector('.activity-trend-canvas .record-chart-selection') && getComputedStyle(document.querySelector('.activity-trend-canvas .record-chart-selection')).fill"), 'activity selection')
      const period = () => evaluate("document.querySelector('.record-period-row b')?.textContent")
      const activityWeek = await period()
      await click('기록으로')
      await click('성장 추적')
      await waitFor(() => evaluate("document.querySelectorAll('[data-chart-point]').length >= 2"), 'growth points')
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 440 })
        for (const index of [0, 1]) {
          const id = await evaluate(`(() => { const point = document.querySelectorAll('[data-chart-point]')[${index}]; point.dispatchEvent(new MouseEvent('click', {bubbles:true})); return point.dataset.chartPoint })()`)
          await waitFor(() => evaluate(`document.querySelector('[data-chart-selection]')?.getAttribute('data-chart-selection') === ${JSON.stringify(id)}`), 'selected growth point')
          const selected = await evaluate(`(() => {
            const active = document.querySelector('[data-chart-point][aria-pressed=true]'), area = document.querySelector('[data-chart-selection]'), svg = area.ownerSVGElement, box = area.getBoundingClientRect(), bounds = svg.getBoundingClientRect()
            const dot = active.querySelector('circle:last-child'), other = [...document.querySelectorAll('[data-chart-point][aria-pressed=false] circle:last-child')]
            return { count: document.querySelectorAll('[data-chart-selection]').length, fill: getComputedStyle(area).fill, selectedFill: getComputedStyle(dot).fill,
              stroke: getComputedStyle(dot).stroke, othersHollow: other.every(point => getComputedStyle(point).fill !== getComputedStyle(point).stroke),
              inside: box.left >= bounds.left && box.right <= bounds.right && box.top >= bounds.top && box.bottom <= bounds.bottom,
              info: !!document.querySelector('[aria-label="선택한 승인 기록"]') }
          })()`)
          assert.equal(selected.count, 1); assert.equal(selected.fill, selectionFill); assert.equal(selected.selectedFill, selected.stroke)
          assert.equal(selected.othersHollow, true); assert.equal(selected.inside, true); assert.equal(selected.info, true)
        }
      }
      await click('기록으로')
      await click('주간 근육 통계')
      await waitFor(() => evaluate("!!document.querySelector('[aria-label=\"주간 세트 달성률\"]')"), 'weekly set achievement')
      assert.equal(await period(), activityWeek)
      assert.equal(await evaluate("!!document.querySelector('[data-period-tabs]')"), false)
      assert.equal(await evaluate("document.querySelector('button[aria-label=\"다음 기간\"]').disabled"), true)
      await click('근육별'); await click('총중량')
      await click('이전 기간')
      await waitFor(async () => (await period()) !== activityWeek, 'previous week')
      assert.equal(await evaluate("[...document.querySelectorAll('button[aria-pressed=true]')].map(b=>b.textContent).includes('총중량')"), true)
      await click('다음 기간'); await waitFor(async () => (await period()) === activityWeek, 'return to this week')
      await click('달력 열기'); await waitFor(() => evaluate("!!document.querySelector('.record-calendar-grid button[aria-current=date]')"), 'calendar dates')
      assert.equal(await evaluate(`(() => { const grid = document.querySelector('.record-calendar-grid'), today = grid.querySelector('[aria-current=date]').ariaLabel
        return [...grid.querySelectorAll('button')].every(button => button.ariaLabel <= today || button.disabled) })()`), true)
      const title = () => evaluate("document.querySelector('.record-calendar .section-heading b')?.textContent")
      const oldMonth = await title()
      await click('달력 이전 달'); await waitFor(async () => (await title()) !== oldMonth, 'calendar month')
      const day = await evaluate("(() => { const button = document.querySelector('.record-calendar-grid button:not(:disabled)'); button.click(); return button.ariaLabel })()")
      const monday = new Date(day + 'T12:00:00Z')
      monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7)
      const sunday = new Date(monday); sunday.setUTCDate(sunday.getUTCDate() + 6)
      const weekLabel = date => date.toISOString().slice(5, 10).replace('-', '/')
      await modalClosed(); await waitFor(async () => (await period()) === weekLabel(monday) + ' ~ ' + weekLabel(sunday), 'calendar selected full week')
      assert.equal(await evaluate("[...document.querySelectorAll('button[aria-pressed=true]')].map(b=>b.textContent).includes('근육별')"), true)
      await click('기록으로'); await click('운동 현황')
      assert.equal(await period(), activityWeek, 'independent activity period')
      await click('기록으로')
      await evaluate(`(() => {
        const select = [...document.querySelectorAll('select')].find(input => input.options[0]?.value === 'general')
        select.value = 'deload'; select.dispatchEvent(new Event('change', { bubbles: true }))
      })()`)
      await waitFor(() => evaluate("document.body.innerText.includes('최근 7일간 운동 기록이 없어요')"), 'empty deload recent records')
      assert.deepEqual(await recent(), recordHeading.get(1280))
      await click('주간 근육 통계')
      await waitFor(() => evaluate("!!document.querySelector('[aria-label=\"주간 세트 달성률\"]')"), 'deload weekly sets')
      assert.equal(await period(), activityWeek)
      assert.equal(await evaluate("!!document.querySelector('[data-period-tabs]')"), false)
      await click('이전 기간'); await waitFor(async () => (await period()) !== activityWeek, 'deload previous week')
      await click('다음 기간'); await waitFor(async () => (await period()) === activityWeek, 'deload current week')
      await send('Page.navigate', { url: url + '?fixture=routine&tab=home' })
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 440 })
        assert.deepEqual(await recent(), recordHeading.get(width))
      }
      await send('Page.navigate', { url: url + '?deload=1&tier=TEST' })
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 440 })
        assert.deepEqual(await recent(), recordHeading.get(width))
      }
      assert.deepEqual(requests, []); assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'work03') {
      await send('Page.navigate', { url: url + '?work03=1' })
      await click('운동 현황')
      await waitFor(() => evaluate("!!document.querySelector('.activity-trend-canvas svg')"), 'general trend')
      await click('기록으로')
      await evaluate(`(() => {
        const select = [...document.querySelectorAll('select')].find(input => input.options[0]?.value === 'general')
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'deload')
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })()`)
      const analysis = '[aria-label="운동 분석 메뉴"]'
      const getMenu = () => evaluate(`[...document.querySelectorAll('${analysis} button')].map(button => button.ariaLabel)`)
      assert.deepEqual(await getMenu(), ['운동 현황', '성장 추적', '주간 근육 계획', '주간 근육 통계'])
      await waitFor(() => evaluate("document.querySelector('[aria-label=\"주간 운동 요약\"] strong')?.textContent === '0:00'"), 'deload zero time')
      await click('성장 추적')
      await waitFor(() => evaluate("document.body.innerText.includes('공식 승인 중량')"), 'growth subpage ready')
      await evaluate(`(() => {
        const input = document.querySelector('input[placeholder="과거 운동 검색"]')
        input.focus()
        input.select()
      })()`)
      await send('Input.insertText', { text: 'bench press' })
      const growthResult = '.record-search ul li button'
      await waitFor(() => evaluate(`[...document.querySelectorAll('${growthResult}')].some(button=>button.textContent.includes('벤치 프레스')&&button.querySelector('small')?.textContent === '가슴 · 대흉근 중부')`), 'official growth exercise classification')
      await click('기록으로')
      await click('운동 현황')
      await click('이전 기간')
      await waitFor(() => evaluate("!!document.querySelector('.activity-trend-canvas [data-value]:not([data-value=\"0\"])')"), 'historical deload sets')
      assert.equal(await evaluate("document.querySelectorAll('[data-deload-band]').length"), 0)
      await evaluate("document.querySelector('.activity-trend-canvas [data-activity-point]').dispatchEvent(new MouseEvent('click', { bubbles: true }))")
      assert.equal(await evaluate("document.querySelector('.record-chart-tooltip')?.textContent.includes('완료 세트')"), true)
      await click('총중량')
      await click('월간')
      await waitFor(() => evaluate("document.querySelector('[data-period-tabs] button[aria-pressed=true]')?.textContent === '월간'"), 'monthly deload')
      await click('검색 목록 열기')
      await waitFor(() => evaluate("document.querySelector('[aria-label=\"선택 기간의 수행 기록 검색 결과\"]')?.textContent.includes('등 · 광배근')"), 'performed exercise muscle')
      assert.equal(await evaluate("document.body.innerText.includes('운동 더 보기')"), false)
      await click('기록으로')
      await waitFor(() => evaluate(`(() => {
        const button = [...document.querySelectorAll('[aria-label="최근 7일 운동 기록"] button')]
          .find(node => node.checkVisibility() && node.textContent.trim().startsWith('전체 보기'))
        button?.click()
        return !!button
      })()`), 'open all records')
      await waitFor(() => evaluate("document.body.innerText.includes('선택한 기간에 운동 기록이 없어요')"), 'current month has no performed deload')
      await click('검색 범위: 루틴별', '.record-feed button')
      await click('운동별')
      const historyResults = '.record-feed .record-search ul'
      await waitFor(() => evaluate(`[...document.querySelectorAll('${historyResults} small')].some(row => row.textContent === '등 · 광배근')`), 'history exercise classification')
      await click('검색 닫기', '.record-feed button')
      await click('이전 기간')
      await waitFor(() => evaluate("document.body.innerText.includes('총 0:00')"), 'unmeasured duration')
      await click('달력 열기')
      await waitFor(() => evaluate("document.querySelectorAll('.record-calendar-grid button [aria-label=디로딩]').length === 2"), 'real month boundaries only')
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 440 })
        assert.ok(await fit(width), 'calendar fits ' + width)
      }
      await click('닫기', '.record-calendar button')
      await click('이전 기간')
      await waitFor(() => evaluate("document.body.innerText.includes('디로딩 루틴 3')"), 'second performed month')
      await click('이전 기간')
      await waitFor(() => evaluate("document.body.innerText.includes('선택한 기간에 운동 기록이 없어요')"), 'complete rest month stays navigable')
      await click('달력 열기')
      assert.ok(await evaluate("document.querySelector('.record-calendar [data-deload-day]') !== null"))
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'tiers') {
      const selected = '[aria-labelledby="preview-tier-label"] [aria-pressed="true"]'
      const chooseTier = async tier => {
        await click(tier, '[aria-labelledby="preview-tier-label"] button')
        await waitFor(() => evaluate(`document.querySelector(${JSON.stringify(selected)})?.textContent === ${JSON.stringify(tier)}`), tier)
      }
      const exercise = name => waitFor(() => evaluate(`(() => {
        const label = [...document.querySelectorAll('button strong')].find(value => value.textContent === ${JSON.stringify(name)} && value.getClientRects().length)
        label?.closest('button').click()
        return !!label
      })()`), name)
      const detail = '[data-catalog-detail]'
      const openCatalog = () => click('운동 종목 보기')
      const requireNoVideo = async () => {
        assert.equal(await evaluate(`!document.querySelector('${detail} video') && !document.querySelector('${detail}').innerText.includes('동작 시연')`), true)
      }
      const play = async (name, portrait) => {
        await exercise(name)
        await waitFor(() => evaluate(`document.querySelector('${detail} video')?.videoWidth`), 'local video metadata')
        assert.deepEqual(await evaluate(`(() => {
          const detail = document.querySelector('[data-catalog-detail]')
          const media = detail.querySelector('video')
          const frame = media.getBoundingClientRect()
          const holder = media.parentElement.getBoundingClientRect()
          return [media.videoHeight > media.videoWidth,
            Math.abs(frame.height - frame.width * media.videoHeight / media.videoWidth) < 1,
            frame.right <= holder.right && frame.right <= innerWidth && detail.offsetWidth <= 520,
            detail.innerText.includes('영상 출처'), new URL(media.currentSrc).origin === location.origin]
        })()`), [portrait, true, true, true, true])
      }
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 768 })
        await send('Page.navigate', { url: url + '?fixture=routine&tab=settings' })
        await waitFor(() => evaluate("document.querySelector('[data-tier]')?.textContent === 'FREE'"), 'FREE account')
        assert.equal(await fit(width), true)
        await openCatalog()
        await exercise('벤치 프레스')
        await waitFor(() => evaluate(`!!document.querySelector('${detail}')`), 'exercise detail')
        await requireNoVideo()
        await chooseTier('TEST')
        await requireNoVideo()
        await click('운동 목록으로 돌아가기')
        await click('설정으로 돌아가기')
        assert.equal(await evaluate("document.querySelector('[data-tier]')?.textContent"), 'TEST')
        await chooseTier('PLUS')
        assert.equal(await evaluate("document.querySelector('[data-tier]')?.textContent"), 'PLUS')
        await openCatalog()
        await play('벤치 프레스', false)
        await click('운동 목록으로 돌아가기')
        await play('랫 풀다운', true)
        assert.equal(await fit(width), true)
        await capture('account-tier-plus-' + width, detail)
      }
      await send('Page.navigate', { url: url + '?deload=1&tier=TEST' })
      await waitFor(() => evaluate("!!document.querySelector('select')"), 'deload modes')
      const showIneligible = () => evaluate(`(() => {
        const select = document.querySelector('select')
        select.value = 'ineligible'
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      const plan = enabled => waitFor(() => evaluate(`[...document.querySelectorAll('button')].some(b => b.textContent === '디로딩 시작 계획' && b.disabled === ${!enabled})`), 'start eligibility')
      await evaluate(`(() => {
        const select = document.querySelector('select')
        select.value = 'completed'
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })()`)
      await click('디로딩 상세 · 디로딩 완료')
      const management = '[aria-label="디로딩 관리"]'
      await waitFor(() => evaluate(`!!document.querySelector(${JSON.stringify(management)})`), 'completed detail')
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(management)}).innerText.includes('디로딩 시작 계획')`), false)
      await click('일반 모드로 복귀')
      await plan(true)
      await showIneligible()
      await plan(true)
      await chooseTier('FREE')
      await plan(false)
      await chooseTier('TEST')
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'first-routine-guide') {
      await send('Page.navigate', { url: url + '?fixture=routine&tab=home' })
      const scenario = '[aria-label="Mock 검토 설정"] label:first-of-type select'
      const card = '[aria-label="오늘의 루틴"]'
      const start = '[data-click-action="start"]'
      const guide = async value => {
        await evaluate(`new Promise(resolve => {
          const select = document.querySelector('${scenario}')
          select.value = '${value}'
          select.dispatchEvent(new Event('change', { bubbles: true }))
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        })`)
        return waitFor(() => evaluate(`(() => {
          const card = document.querySelector('${card}'), start = card?.nextElementSibling, paragraph = card?.querySelector('p')
          if (!paragraph?.textContent.startsWith('루틴 탭에서 운동과 주간 일정') || !start?.matches('${start}')) return null
          const style = getComputedStyle(card), bounds = card.getBoundingClientRect(), button = start.getBoundingClientRect()
          const lines = document.createRange(); lines.selectNodeContents(paragraph)
          return { padding: style.padding, minimum: style.minBlockSize, height: bounds.height,
            paragraphHeight: paragraph.getBoundingClientRect().height,
            belowText: bounds.bottom - paragraph.getBoundingClientRect().bottom,
            lines: lines.getClientRects().length, startGap: button.top - bounds.bottom, buttonHeight: button.height,
            nextGap: start.nextElementSibling.getBoundingClientRect().top - button.bottom, disabled: start.disabled,
            fits: document.documentElement.scrollWidth <= innerWidth }
        })()`), value)
      }
      await waitFor(() => evaluate(`!!document.querySelector('${scenario}')`), 'home scenarios')
      const measurements = []
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 768 })
        await waitFor(() => evaluate(`innerWidth === ${width}`), `${width}px guidance viewport`)
        await evaluate('document.fonts.ready.then(() => true)')
        const empty = await guide('empty')
        const unassigned = await guide('unassigned')
        assert.deepEqual(unassigned, empty, `${width}px guidance layout`)
        assert.equal(empty.padding, '16px 12px')
        assert.equal(empty.minimum, 'auto')
        assert.equal(empty.belowText, 17)
        assert.ok(empty.disabled && empty.fits && empty.buttonHeight >= 48)
        measurements.push(empty)
      }
      const [mobile, , desktop] = measurements
      assert.ok(Math.abs((mobile.height - desktop.height) - (mobile.paragraphHeight - desktop.paragraphHeight)) < 1,
        'the card grows by the rendered copy height when the text wraps')
      await click('오늘만 다른 루틴 선택')
      await click('미배정', '[aria-label="루틴 일정 필터"] button')
      await waitFor(() => evaluate(`(() => {
        const routine = [...document.querySelectorAll('[aria-label="선택할 루틴"] button')]
          .find(button => !button.disabled && button.querySelector('strong')?.textContent === '상체 푸시 + 러닝')
        if (!routine) return false
        routine.click()
        return true
      })()`), 'choose unassigned routine')
      await waitFor(() => evaluate(`!!document.querySelector('${card} ol li') && !!document.querySelector('${start}:enabled')`), 'selected plan and enabled START')
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('${card}')).minBlockSize`), '176px')
      return
    }
    if (focus === 'situations' || focus === 'catalog') {
      if (focus === 'catalog') await checkCatalog({ evaluate, send, waitFor, click, url })
      else {
        const { count, failures } = await checkSituations({ evaluate, send, waitFor, url })
        assert.deepEqual(failures, [], count + ' situations')
      }
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'expanded') {
      await checkExpandedPreview({ evaluate, send, waitFor, click, url })
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'error-ux' || focus === 'error-report') {
      await checkErrorUxPreview({ evaluate, send, waitFor, click, url }, focus === 'error-report')
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (focus === 'home') {
      await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Seoul' })
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await send('Page.navigate', { url })
      await waitFor(() => evaluate('window.homeCompletion?.pending()'), 'Home Overview request')
      await checkHomeCompletion({ evaluate, waitFor, click, send, capture })
      assert.deepEqual(requests, [])
      assert.deepEqual(exceptions, [])
      return
    }
    if (!focus.startsWith('front18-') && focus !== 'controls') {
      await send('Page.navigate', { url: url + '?components=1' })
      await waitFor(() => evaluate("document.querySelector('h1')?.textContent === '공통 컴포넌트'"), 'preview mounted')

      await send('Emulation.setDeviceMetricsOverride', { width:393,height:852,deviceScaleFactor:1,mobile:true })
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    if (focus === 'layout') {
      await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      const tabBar='nav[aria-label="기본 탐색"]'
      const tabPoint = selector => evaluate(`(() => {
        const r=document.querySelector(${JSON.stringify(tabBar+' '+selector)}).getBoundingClientRect()
        return {x:r.x+r.width/2,y:r.y+r.height/2}
      })()`)
      const touchTab = async (x,y) => {
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      }
      await evaluate('scrollTo({top:document.scrollingElement.scrollHeight,behavior:"instant"})')
      await waitFor(()=>evaluate(`document.querySelector(${JSON.stringify(tabBar)}).dataset.collapsed==='true'`),'tabs collapse on scroll')
      const compact=await tabPoint('[aria-current="page"]')
      const point={x:compact.x+10,y:compact.y-5}
      await touchTab(point.x,point.y)
      await waitFor(()=>evaluate(`!!document.elementFromPoint(${point.x},${point.y})?.closest('button[data-tab]:not([aria-current])')`),'the same point reveals another action')
      await touchTab(point.x,point.y)
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(tabBar+' [aria-current="page"]')}).dataset.tab`),'settings')
      const homeTab=await tabPoint('[data-tab="home"]')
      assert.ok(Math.hypot(homeTab.x-point.x,homeTab.y-point.y)>24)
      await touchTab(homeTab.x,homeTab.y)
      await waitFor(()=>evaluate(`!!document.querySelector(${JSON.stringify(tabBar+' [data-tab="home"][aria-current="page"]')})`),'separate location can navigate')
      await click('설정',tabBar+' button')
      await evaluate('scrollTo({top:0,behavior:"instant"})')
      await send('Emulation.setTouchEmulationEnabled',{enabled:false})
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })

      for (const width of [320, 375, 393, 430, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 500 })
        assert.equal(await fit(width), true)
        await click('미완료 운동 종료')
        assert.equal(await evaluate(`(() => {
          const modal = document.querySelector('dialog[open]')
          if (!modal) return false
          const box = modal.getBoundingClientRect()
          const actions = [...modal.querySelectorAll('button[data-size="modal"]')].map(b => b.getBoundingClientRect())
          const style = getComputedStyle(modal)
          const neutral = getComputedStyle(modal.querySelector('[data-appearance="contrast-outline"]'))
          const warning = getComputedStyle(modal.querySelector('[data-appearance="warning"]'))
          const description = modal.querySelector('[data-dialog-description]')
          const textStyle = getComputedStyle(description)
          const sentences = [...description.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
          const lines = sentences.map(node => {
            const range = document.createRange(); range.selectNode(node); return range.getClientRects().length
          })
          return innerWidth === ${width} && box.left >= 16 && box.right <= ${width - 16} && box.width <= 340 &&
            style.borderRadius === '5px' && style.borderColor === 'rgb(53, 57, 65)' && style.borderWidth === '1px' &&
            style.backgroundColor === 'rgb(27, 29, 34)' && modal.querySelector('[data-feedback-icon="warning"]') &&
            textStyle.textAlign === 'center' && textStyle.wordBreak === 'keep-all' && textStyle.fontSize === '14px' &&
            textStyle.color === 'rgb(169, 173, 183)' && sentences.map(node => node.textContent).join('|') === '미완료 종목이 있어요.|완료한 기록만 요약에 표시돼요.' &&
            lines.length === 2 && lines.every(count => count === 1) && description.scrollWidth <= description.clientWidth &&
            modal.querySelector('[data-appearance="warning"]').innerText === '운동 종료' &&
            neutral.borderWidth === '2px' && neutral.borderColor === 'rgb(240, 241, 244)' &&
            neutral.borderRadius === '999px' && warning.backgroundColor === 'rgb(214, 188, 101)' &&
            actions.length === 2 && actions.every(a => a.height === 48) && actions[0].width === actions[1].width
        })()`), true, 'modal geometry at ' + width)
        if (width === 393) await capture('393-confirm')
        await click('취소', 'dialog button')
        await modalClosed()
        if (width === 393) {
          await click('삭제 확인')
          await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
          assert.equal(await evaluate("getComputedStyle(document.querySelector('dialog [data-feedback-icon=destructive]')).color"), 'rgb(240, 100, 115)')
          assert.deepEqual(await evaluate(`[...document.querySelectorAll('dialog button[data-size="modal"]')].map(button => {
            const style = getComputedStyle(button)
            return [button.dataset.appearance, style.backgroundColor, style.borderColor, style.color]
          })`), [
            ['contrast-outline', 'rgba(0, 0, 0, 0)', 'rgb(240, 241, 244)', 'rgb(240, 241, 244)'],
            ['danger-primary', 'rgb(168, 49, 67)', 'rgb(168, 49, 67)', 'rgb(240, 241, 244)'],
          ])
          await capture('393-destructive')
          for (let index = 0; index < 3; index++) await key('Tab', 'Tab', 9)
          assert.deepEqual(await evaluate(`[
            document.activeElement.dataset.appearance,
            document.activeElement.matches(':focus-visible'),
            getComputedStyle(document.activeElement).outlineColor,
          ]`), ['danger-primary', true, 'rgb(240, 183, 191)'])
          await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: false })
          await waitFor(() => evaluate(`((button) => {
            const { x, y, width, height } = button.getBoundingClientRect()
            const center = { x: x + width / 2, y: y + height / 2 }
            return button.contains(document.elementFromPoint(center.x, center.y))
          })(document.activeElement)`), 'desktop destructive action hit area')
          // Check the style independently of the mouse position retained from mobile emulation.
          await send('DOM.enable')
          await send('CSS.enable')
          const { root } = await send('DOM.getDocument')
          const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'dialog[open] [data-appearance="danger-primary"]' })
          await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] })
          await waitFor(() => evaluate(`(() => {
            const button = document.querySelector('dialog [data-appearance=danger-primary]')
            return getComputedStyle(button).backgroundColor === 'rgb(180, 55, 74)'
          })()`), 'destructive action hover color')
          await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover', 'active'] })
          await waitFor(() => evaluate(`(() => {
            const button = document.querySelector('dialog [data-appearance=danger-primary]')
            return getComputedStyle(button).backgroundColor === 'rgb(137, 38, 55)'
          })()`), 'destructive action active color')
          await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] })
          await send('Emulation.setEmulatedMedia', { features: [] })
          await click('닫기', 'dialog button')
          await modalClosed()
          await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
        }
      }
    } else if (focus === 'feedback') {
      for (const [label, tone] of [
        ['일반 안내', 'info'], ['성공 모달 디자인 예시', 'success'], ['미완료 운동 종료', 'warning'],
        ['삭제 확인', 'destructive'], ['미저장 변경', 'destructive'], ['단일 안내', 'error'],
        ['저장 결과 미확인', 'recheck'], ['입력 저장 실패', 'critical'], ['저장 처리 중', 'info'],
      ]) {
        await click(label)
        dialogs.push(await auditMessageDialog({ send, evaluate }, `공통 UI / ${label}`, tone))
        if (label === '입력 저장 실패') await capture('modal-audit-common-recovery')
        await click('닫기', 'dialog .icon-button')
        await modalClosed()
      }
      await click('단일 안내')
      assert.equal(await evaluate(`(() => {
        const modal = document.querySelector('dialog[open]')
        return document.getElementById(modal.getAttribute('aria-describedby')).textContent === '잠시 후 다시 시도해 주세요.' &&
          document.activeElement.id === modal.getAttribute('aria-labelledby') &&
          getComputedStyle(document.documentElement).overflowY === 'hidden' &&
          modal.querySelectorAll('button[data-size="modal"]').length === 1 &&
          getComputedStyle(modal.querySelector('[data-feedback-icon=error]')).color === 'rgb(240, 100, 115)' &&
          getComputedStyle(modal.querySelector('[data-appearance=contrast-outline]')).backgroundColor === 'rgba(0, 0, 0, 0)'
      })()`), true)
      await capture('393-alert')
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 3, y: 20, button: 'left', clickCount: 1 })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 3, y: 20, button: 'left', clickCount: 1 })
      assert.equal(await evaluate("!!document.querySelector('dialog[open]')"), true)
      await key('Tab', 'Tab', 9)
      assert.equal(await evaluate("document.activeElement.ariaLabel"), '닫기')
      await key('Escape', 'Escape', 27)
      await modalClosed()
      assert.equal(await evaluate('document.activeElement.innerText'), '단일 안내')
      await click('미저장 변경')
      await waitFor(() => evaluate('!!history.state?.overloadNavigation?.values?.__dialog'), 'history layer')
      await evaluate('history.back()')
      await modalClosed()
      await click('단일 안내')
      await click('확인', 'dialog button')
      await modalClosed()
      await click('성공 모달 디자인 예시')
      assert.equal(await evaluate("getComputedStyle(document.querySelector('dialog [data-feedback-icon=check]')).color"), 'rgb(116, 166, 138)')
      assert.equal(await evaluate("getComputedStyle(document.querySelector('dialog [data-appearance=contrast-outline]')).borderWidth"), '2px')
      await click('확인', 'dialog button')
      await modalClosed()
      await click('저장 결과 미확인')
      assert.deepEqual(await evaluate(`(() => {
        const dialog = document.querySelector('dialog[open]'), primary = dialog.querySelector('[data-appearance=primary]');
        const icon = getComputedStyle(dialog.querySelector('[data-feedback-icon=syncing]'));
        return [dialog.dataset.messageTone, icon.color, icon.animationName, getComputedStyle(primary).backgroundColor, primary.innerText,
          getComputedStyle(dialog.querySelector('[data-appearance=contrast-outline]')).borderWidth];
      })()`), ['recheck', 'rgb(108, 147, 198)', 'none', 'rgb(108, 147, 198)', '다시 확인', '2px'])
      await click('닫기', 'dialog button[data-appearance=contrast-outline]')
      await modalClosed()
      await click('입력 저장 실패')
      assert.equal(await evaluate("getComputedStyle(document.querySelector('dialog [data-feedback-icon=critical]')).color"), 'rgb(240, 100, 115)')
      assert.deepEqual(dialogs.find(({ use }) => use.endsWith('입력 저장 실패')).samples[2].actions.map(action =>
        [action.label, action.background, action.border, action.disabled]), [
        ['닫기', 'rgba(0, 0, 0, 0)', '2px', false], ['다시 저장', 'rgb(240, 241, 244)', '1px', false],
      ])
      await click('닫기', 'dialog button')
      await modalClosed()
      await click('미완료 운동 종료')
      await click('운동 종료', 'dialog button')
      await modalClosed()
      await status('확인 동작이 실행됐어요.')
      await click('알림 닫기')

      await click('삭제 확인')
      const deleteStyle = await evaluate(`(() => {
        const button = document.querySelector('dialog button[data-appearance="danger-primary"]')
        return [getComputedStyle(button).backgroundColor, button.getBoundingClientRect().toJSON()]
      })()`)
      await click('삭제', 'dialog button')
      const deleteButton = `(() => {
        const button = document.querySelector('dialog button[aria-busy="true"]')
        button.click()
        return { disabled:button.disabled, label:button.innerText, opacity:getComputedStyle(button).opacity, spinner:!!button.querySelector('[data-button-spinner]'),
          style:[getComputedStyle(button).backgroundColor, button.getBoundingClientRect().toJSON()] }
      })()`
      assert.deepEqual(await evaluate(deleteButton), { disabled:true, label:'삭제', opacity:'1', spinner:false, style:deleteStyle })
      await waitFor(() => evaluate("!!document.querySelector('dialog button [data-button-spinner]')"), 'delayed delete spinner')
      assert.deepEqual(await evaluate(deleteButton), { disabled:true, label:'삭제 중', opacity:'1', spinner:true, style:deleteStyle })
      await modalClosed()
      await status('삭제 동작이 완료됐어요.')
      await click('알림 닫기')

      await click('저장 처리 중')
      await click('저장', 'dialog button')
      assert.equal(await evaluate("document.querySelector('dialog button[aria-busy=true]').disabled"), true)
      assert.equal(await evaluate("document.querySelector('dialog button[aria-busy=true]').innerText"), '저장')
      assert.equal(await evaluate("document.querySelector('dialog [aria-label=닫기]').disabled && !!document.querySelector('dialog [data-feedback-icon=syncing]')"), true)
      await key('Escape', 'Escape', 27)
      assert.equal(await evaluate("!!document.querySelector('dialog[open]')"), true)
      await waitFor(() => evaluate("!!document.querySelector('dialog button [data-button-spinner]')"), 'delayed save spinner')
      assert.equal(await evaluate("document.querySelector('dialog button[aria-busy=true]').innerText"), '저장 중')
      await modalClosed()
      await status('변경 사항이 저장됐어요.')
      const toastTypography = () => evaluate(`(() => {
        const style = getComputedStyle(document.querySelector('[data-tone] > span[aria-hidden=true]'));
        return [style.fontFamily, style.fontSize, style.fontWeight, style.color, style.textAlign, style.lineHeight];
      })()`)
      const successTypography = await toastTypography()
      assert.deepEqual(successTypography.slice(1), ['14px', '400', 'rgb(240, 241, 244)', 'left', '20.3px'])
      await click('안내')
      assert.equal(await evaluate("!!document.querySelector('[data-tone=info] [data-feedback-icon=info]')"), true)
      assert.deepEqual(await toastTypography(), successTypography)
      await click('경고')
      assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-tone=warning] [data-feedback-icon=warning]')).color"), 'rgb(214, 188, 101)')
      assert.deepEqual(await toastTypography(), successTypography)
      await click('오류')
      assert.equal(await evaluate(`[...document.querySelectorAll('[role="alert"]')].some(element => element.textContent === '저장하지 못했어요.')`), true)
      assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-tone=error] [data-feedback-icon=error]')).color"), 'rgb(240, 183, 191)')
      assert.equal(await evaluate("document.querySelectorAll('[data-tone]').length"), 1)
      assert.deepEqual(await toastTypography(), successTypography)
      await evaluate(`Promise.all(document.querySelector('[data-tone]').getAnimations().map(animation => animation.finished)).then(() => true)`)
      const toastGap = await evaluate(`(() => {
        const toast = document.querySelector('[data-tone]')
        const nav = document.querySelector('nav[aria-label="기본 탐색"]')
        return nav.getBoundingClientRect().top - toast.getBoundingClientRect().bottom
      })()`)
      assert.ok(toastGap >= 7, 'Toast gap above navigation: ' + toastGap + 'px')
      await capture('393-toast')
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 500 })
        await evaluate(`document.querySelector('[data-tone] > span[aria-hidden=true]').textContent = '운동 기록을 불러오지 못했어요. 연결 상태를 확인한 뒤 다시 시도해 주세요. 현재 입력한 내용은 그대로 보존됩니다. ' + '가'.repeat(40)`)
        assert.equal(await evaluate(`(() => {
          const toast = document.querySelector('[data-tone]'), message = toast.querySelector('span[aria-hidden=true]');
          const pill = toast.getBoundingClientRect(), text = message.getBoundingClientRect();
          const icon = toast.firstElementChild.getBoundingClientRect(), close = toast.lastElementChild.getBoundingClientRect();
          return pill.left >= 0 && pill.right <= innerWidth && text.height > 40 &&
            icon.right < text.left && text.right < close.left && close.right <= pill.right && message.scrollWidth <= message.clientWidth;
        })()`), true, 'long Toast wraps at ' + width)
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await click('성공')
      await status('변경 사항이 저장됐어요.')
      assert.equal(await evaluate("!!document.querySelector('[data-tone=success] [data-feedback-icon=check]')"), true)
      await waitFor(() => evaluate("!document.querySelector('[data-tone]')"), 'toast expires', 6500)

      await click('버튼 예시')
      assert.equal(await evaluate("document.querySelector('button[data-size=regular]:disabled').innerText"), '변경 사항 저장')
      assert.equal(await evaluate(`(() => {
        const button = document.querySelector('button[data-appearance="danger-primary"]:disabled')
        if (!button) return false
        button.click()
        return !document.querySelector('dialog[open]') && getComputedStyle(button).backgroundColor === 'rgb(48, 33, 39)'
      })()`), true)
      await capture('393-buttons', 'button[data-size=regular]')
      await click('변경 사항 저장', 'button[data-size=regular]')
      assert.equal(await evaluate("document.querySelector('button[aria-busy=true]').disabled"), true)
      await waitFor(() => evaluate("!!document.querySelector('button [data-button-spinner]')"), 'delayed common spinner')
      await capture('393-loading-button', 'button[aria-busy=true]')
      await waitFor(() => evaluate("!document.querySelector('button[aria-busy=true]')"), 'save completed')
      await click('알림 닫기')
      await click('버튼 예시')

      await click('스켈레톤 표시')
      assert.equal(await evaluate("document.querySelector('[aria-busy=true] > div').getAttribute('aria-hidden')"), 'true')
      assert.equal(await evaluate(`!!document.querySelector('nav[aria-label="기본 탐색"]')`), true)
      await capture('393-skeleton', settings)
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-shape]')).animationName"), 'none')
      assert.equal(await evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches"), true)
      await click('안내')
      assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-tone]')).animationName"), 'none')
      await click('알림 닫기')
      await click('콘텐츠 표시')
      assert.equal(await evaluate("!document.querySelector('[data-shape]') && document.body.innerText.includes('Google')"), true)
      await capture('393-skeleton-loaded', settings)
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })

      await click('검증 예시')
      assert.equal(await evaluate("document.querySelector('form input').hasAttribute('aria-invalid')"), false)
      await click('변경 사항 저장', 'form button')
      assert.equal(await evaluate(`(() => {
        const input = document.querySelector('form input')
        return input === document.activeElement && input.getAttribute('aria-invalid') === 'true' &&
          document.getElementById(input.getAttribute('aria-describedby')).textContent === '루틴 이름을 입력해 주세요.'
      })()`), true)
      assert.deepEqual(await evaluate(`(() => {
        const style = getComputedStyle(document.activeElement)
        return [style.borderColor, style.outlineColor, style.outlineOffset]
      })()`), ['rgb(177, 123, 131)', 'rgb(177, 123, 131)', '-2px'], 'invalid input keeps one error-colored focus indicator')
      await capture('393-field-error', 'form')
      await send('Input.insertText', { text: '나의 루틴' })
      assert.equal(await evaluate("document.querySelector('form input').hasAttribute('aria-invalid')"), false)
      await click('변경 사항 저장', 'form button')
      await status('변경 사항이 저장됐어요.')
      await click('알림 닫기')

      for (const [trigger, title] of [['루틴 없음', '등록된 루틴이 없어요'], ['기록 없음', '아직 운동 기록이 없어요'], ['검색 결과 없음', '검색 결과가 없어요']]) {
        await click(trigger)
        assert.equal(await evaluate(`(() => {
          const heading = [...document.querySelectorAll('h2')].find(e => e.textContent === ${JSON.stringify(title)})
          return !!heading && !heading.parentElement.querySelector('button, a')
        })()`), true)
      }
      await capture('393-empty', '[class*="_empty_"]')
    } else if (focus === 'header') {
      const refreshExample = '[aria-label="조회 실패·새로고침 예시"]'
      const refreshAction = refreshExample + ' [data-refresh]'
      const commonMotion = {}
      assert.equal(await evaluate("!document.querySelector('[data-tone=success]')"), true, 'initial render has no success toast')
      for (const scenario of ['조회 실패', '응답 시간 초과']) {
        await click(scenario, refreshExample + ' button')
        await evaluate(`(() => { const button = document.querySelector(${JSON.stringify(refreshAction)}); button.click(); button.click() })()`)
        await waitFor(() => evaluate(`document.querySelector(${JSON.stringify(refreshAction)}).disabled`), scenario)
        commonMotion[scenario] = await auditRefreshMotion(evaluate, refreshAction)
        await waitFor(() => evaluate(`[...document.querySelectorAll('[role="alert"]')].some(element => element.textContent === '연결할 수 없어요. 다시 시도해 주세요.')`), scenario + ' alert')
        assert.deepEqual(await evaluate(`(() => {
          const style = getComputedStyle(document.querySelector('[data-content-state=error] [data-tone=error] > span[aria-hidden=true]'));
          return [style.fontSize, style.fontWeight, style.color, style.textAlign, style.lineHeight];
        })()`), ['14px', '400', 'rgb(240, 241, 244)', 'left', '20.3px'])
        assert.equal(await evaluate("!document.querySelector('[data-tone=success]')"), true)
        assert.equal(await evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(refreshAction + ' svg')})).animationName`), 'none')
        await click('알림 닫기')
      }
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      await click('새로고침', refreshAction)
      commonMotion['실패 후 재시도 · 움직임 줄이기'] = await auditRefreshMotion(evaluate, refreshAction, true)
      await waitFor(() => evaluate(`document.querySelector(${JSON.stringify(refreshExample + ' [data-tone=success]')})?.innerText === '운동 기록을 불러왔어요.'`), 'recovered read')
      assert.equal(await evaluate(`document.querySelectorAll(${JSON.stringify(refreshExample + ' [data-tone=success]')}).length`), 1)
      assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(refreshAction)})`), false)
      assert.equal(await evaluate(`!document.querySelector(${JSON.stringify(refreshExample + ' .app-card')})`), true, 'no separate recovery message surface')
      const afterRecovery = await layout(refreshExample)
      await waitFor(() => evaluate("!document.querySelector('[data-tone=success]')"), 'recovery toast expires', 6500)
      assert.deepEqual(await layout(refreshExample), afterRecovery, 'toast dismissal leaves body geometry unchanged')
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
      if (process.env.OVERLOAD_CAPTURE_COMMON_UI) await writeFile(resolve(directory, 'front18-common-refresh-motion.json'), JSON.stringify(commonMotion, null, 2))

      await click('기본 서브페이지 헤더 보기')
      assert.equal(await evaluate("document.querySelector('header h1')?.textContent"), '계정 설정')
      await assertLogo()
      assert.equal(await evaluate("document.querySelector('header').getBoundingClientRect().height"), 44)
      await capture('393-header-logo', 'header')
      await click('우측 액션형')
      assert.equal(await evaluate("!!document.querySelector('header img')"), false)
      assert.deepEqual(await evaluate(`(() => {
        const style = getComputedStyle(document.querySelector('header button[data-appearance=secondary]'));
        return [style.borderColor, style.borderWidth, style.borderRadius, style.minHeight, style.backgroundColor];
      })()`), ['rgb(53, 57, 65)', '1px', '999px', '36px', 'rgb(37, 40, 46)'])
      await click('편집', 'header button')
      await click('취소', 'header button')
      await capture('393-header', 'header')
      await click('헤더 예시 닫기')
      assert.equal(await evaluate('document.activeElement.innerText'), '우측 액션형')

      await click('상태 표시 예시')
      assert.equal(await evaluate("document.querySelectorAll('[data-kind]').length"), 7)
      assert.equal(await evaluate("document.querySelector('[data-kind=recommendation]').getBoundingClientRect().height"), 22)
      await capture('393-status', '[data-kind=activity]')
      await click('증량 가능')
      assert.match(await evaluate("document.querySelector('dialog[open]').innerText"), /목표 반복을 달성한 검토용 예시/)
      await click('확인', 'dialog button')
      await modalClosed()
      await click('오프라인')
      assert.match(await evaluate("document.querySelector('[data-state=offline]').textContent"), /인터넷 연결이 끊겼어요/)
      assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-state=offline]')).borderRadius"), '5px')
      await capture('393-offline', '[data-state=offline]')
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
      await click('동기화 중')
      assert.match(await evaluate("document.querySelector('[data-state=syncing]').textContent"), /운동 기록을 동기화하는 중/)
      assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-state=syncing] [data-feedback-icon=syncing]')).animationName !== 'none'"), true)
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-state=syncing] [data-feedback-icon=syncing]')).animationName"), 'none')
      assert.equal(await evaluate("document.querySelector('[data-feedback-icon=upload]').getAttribute('width')"), '20')
      await send('Emulation.setEmulatedMedia', { features: [] })
      await click('정상')
      assert.equal(await evaluate("!document.querySelector('[data-state=offline], [data-state=syncing]')"), true)
      assert.match(await evaluate('document.querySelector("main").innerText'), /최근 운동 기록/)

      assert.deepEqual(await evaluate(`[...document.querySelectorAll('section[aria-label="목록 UI"] button')].map(b => b.innerText)`),
        ['검색 태그 UI', '루틴 태그 선택 목록'])
    } else if (focus === 'filters') {
      const measurements = {}
      await click('검색 태그 UI')
      assert.equal(await evaluate(`document.querySelector('${search} input').value`), '')
      assert.equal(await evaluate(`document.querySelector('${search} [role="group"] [aria-pressed="true"]').innerText`), '전체')
      await capture('393-search-tags', search)
      await click('검색 범위: 운동별', search + ' button')
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${search} [role="option"]')].map(e => e.innerText)`), ['전체', '운동별', '분류별', '근육별'])
      await capture('393-search-scope', search)
      await key('ArrowDown', 'ArrowDown', 40)
      await key('Enter', 'Enter', 13)
      assert.equal(await evaluate(`document.querySelector('${search} [aria-haspopup="listbox"]').ariaLabel`), '검색 범위: 분류별')
      await click('검색 범위: 분류별', search + ' button')
      await key('ArrowUp', 'ArrowUp', 38)
      await key('Enter', 'Enter', 13)
      await click('등', search + ' [role="group"] button')
      assert.equal(await evaluate(`document.querySelector('${search} [role="group"] [aria-pressed="true"]').innerText`), '등')
      assert.equal(await evaluate(`document.querySelector('${search} li strong').innerText`), '랫 풀다운')
      await click(longTag, search + ' [role="group"] button')
      assert.equal(await evaluate(`document.querySelector('${search} [role="group"] [aria-pressed="true"]').innerText`), longTag)
      await capture('393-search-long-tag', search)
      await evaluate(`document.querySelector('${search} input').focus()`)
      assert.deepEqual(await evaluate(`(() => {
        const style = getComputedStyle(document.activeElement)
        return [style.outlineColor, style.outlineStyle, style.outlineOffset]
      })()`), ['rgb(108, 147, 198)', 'solid', '-2px'], 'the searchable text field uses the shared field focus style')
      await send('Input.insertText', { text: '페이스' })
      assert.equal(await evaluate(`document.querySelector('${search} input').value`), '페이스')
      assert.equal(await evaluate(`document.querySelector('${search} li strong').innerText`), '페이스 풀')
      await click('검색어 지우기', search + ' button')
      assert.equal(await evaluate(`document.querySelector('${search} input').value`), '')

      await click('루틴 태그 선택 목록')
      await clickItem(tags, 'PUSH')
      assert.equal(await evaluate(`document.querySelector('${tags} [aria-selected="true"] strong').textContent`), 'PUSH')
      await key('End', 'End', 35)
      assert.equal(await evaluate('document.activeElement.querySelector("strong").textContent'), 'LEGS', 'keyboard skips disabled CARDIO')
      await key('Enter', 'Enter', 13)
      assert.equal(await evaluate(`document.querySelector('${tags} [aria-selected="true"] strong').textContent`), 'LEGS')
      await key('Escape', 'Escape', 27)
      assert.equal(await evaluate('document.activeElement.innerText'), '루틴 태그 선택 목록')
      await click('루틴 태그 선택 목록')
      assert.equal(await evaluate(`document.querySelector('${tags} [aria-selected="true"] strong').textContent`), 'LEGS')
      await clickItem(tags, '미지정')

      await click('긴 제목')
      for (const width of [320, 375, 393, 430, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 500 })
        await assertLogo()
        if (width === 320) await capture('320-header-long', 'header')
        await click('콘텐츠 표시')
        const loaded = await layout(settings)
        await click('스켈레톤 표시')
        assert.deepEqual(await layout(settings), loaded, 'account card, row, text and following content geometry at ' + width)
        await click('콘텐츠 표시')
        await click('검색 태그 UI')
        await click(longTag, search + ' [role="group"] button')
        assert.equal(await evaluate(`(() => {
          const strip = document.querySelector('${search} [role="group"]')
          const chip = strip.querySelector('[aria-pressed="true"]')
          return strip.scrollWidth > strip.clientWidth && strip.scrollLeft > 0 &&
            chip.innerText === ${JSON.stringify(longTag)} && chip.clientWidth <= strip.clientWidth
        })()`), true, 'long chip scrolls inside the filter strip at ' + width)
        assert.equal(await fit(width), true, 'search fits ' + width)
        await click('루틴 태그 선택 목록')
        const ready = await layout(tags)
        if (width === 393) await capture('393-routine-tags', tags)
        await click('목록 스켈레톤')
        assert.deepEqual(await layout(tags), ready, 'routine tag geometry at ' + width)
        assert.equal(await evaluate(`!!document.querySelector('${tags} [aria-busy="true"] [inert]')`), true)
        if (width === 393) await capture('393-routine-tags-skeleton', tags)
        measurements[width] = { content: loaded, routineTags: ready }
        await click('빈 목록')
        assert.match(await evaluate(`document.querySelector('${tags}').innerText`), /선택할 루틴 태그가 없어요/)
        await click('목록 표시')
        assert.equal(await fit(width), true, 'expanded examples fit ' + width)
      }
      if (process.env.OVERLOAD_CAPTURE_COMMON_UI) await writeFile(resolve(directory, 'layout-measurements.json'), JSON.stringify(measurements, null, 2))
    } else if (focus.startsWith('front18-')) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
      const openedAt = await evaluate('performance.timeOrigin')
      // A distinct URL starts a new history entry instead of reloading the previous preview section.
      await send('Page.navigate', { url: url + '?front18=1&testCase=' + focus })
      await waitFor(() => evaluate('performance.timeOrigin !== ' + openedAt), 'fresh FRONT 18 document')
      const front18 = await checkFront18Preview({ click, evaluate, send, waitFor, modalClosed, capture, dialogs,
        section: focus.slice('front18-'.length), layouts: front18Layouts })
      if (process.env.OVERLOAD_CAPTURE_COMMON_UI) {
        await writeFile(resolve(directory, 'front18-measurements.json'), JSON.stringify(front18, null, 2))
        await writeFile(resolve(directory, 'front18-modal-audit.json'), JSON.stringify(dialogs, null, 2))
      }
    } else if (focus === 'controls') {
      await send('Page.navigate', { url: url + '?controls=1' })
      await waitFor(() => evaluate('!!document.querySelector("[data-control-example=weights]")'), 'control foundation mounted')
      const controlFoundation = await checkControlFoundation({ click, evaluate, send, waitFor, modalClosed, capture })
      if (process.env.OVERLOAD_CAPTURE_COMMON_UI) await writeFile(resolve(directory, 'control-foundation.json'), JSON.stringify(controlFoundation, null, 2))
    }
    assert.deepEqual(requests, [])
    assert.deepEqual(exceptions, [])
    assert.equal(await evaluate('indexedDB.databases().then(dbs => dbs.length)'), 0)
  }

  async function close() {
    if (socket?.readyState === 1) await send('Browser.close').catch(() => {})
    if (chrome?.exitCode === null) chrome.kill()
    if (chrome) await waitFor(() => chrome.exitCode !== null || chrome.signalCode !== null, 'browser exit')
    await vite?.close()
    assert.equal(dirname(profile), directory)
    assert.match(basename(profile), /^browser-/)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}
