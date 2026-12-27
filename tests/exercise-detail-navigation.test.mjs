import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import { chromeExecutable, headless } from './fixtures/chrome-executable.mjs'
import { closeChromium } from './fixtures/close-chromium.mjs'
import { createReviewFixtureServer } from './fixtures/review-server.mjs'
import { EXERCISE, USER } from './fixtures/workout-online-data.mjs'

const entry = '/tests/fixtures/exercise-detail-navigation.jsx'
const routineHeading = '[aria-label="웨이트 1"] h3'
const routineWeight = '[aria-label="웨이트 1"] button'
const routineCardio = '[aria-label="유산소 1"] button'
const workoutTitle = '[data-swipe-current] [data-workout-title-detail]'
const detail = '[data-catalog-detail]'
const cardioId = '40000000-1111-4222-8333-000000000002'
const replacementId = '40000000-1111-4222-8333-000000000003'

test('routine and active workout reuse the standard exercise detail', { timeout: 90000 }, async t => {
  const captureDir = process.env.OVERLOAD_EXERCISE_DETAIL_EVIDENCE
  const profile = await mkdtemp(join(tmpdir(), 'overload-a04-chrome-'))
  const servers = []
  const pending = new Map()
  let browser, closed, socket, id = 0
  const wait = async (check, label) => {
    for (let tries = 0; tries < 160; tries++) {
      const value = await check()
      if (value) return value
      await delay(50)
    }
    throw Error(`Timed out: ${label}${await evaluate('window.exerciseReview?.issue ? " · " + window.exerciseReview.issue : ""')}`)
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id
    pending.set(requestId, { resolve, reject })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  const evaluate = async expression => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description ?? expression)
    return response.result.value
  }
  const viewport = (width, height = 760) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 })
  const capture = async name => {
    if (!captureDir) return
    await evaluate('document.fonts.ready.then(() => true)')
    await delay(310)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(resolve(captureDir, name + '.png'), Buffer.from(data, 'base64'))
  }
  const start = async config => {
    const server = await createReviewFixtureServer(entry, config)
    servers.push(server)
    await server.listen()
    return `http://127.0.0.1:${server.httpServer.address().port}`
  }
  const load = async url => {
    await send('Page.navigate', { url })
    await wait(() => evaluate(`location.href === ${JSON.stringify(url)} && window.exerciseReview?.ready`), url)
  }
  const press = selector => wait(() => evaluate(`(() => {
    const button = document.querySelector(${JSON.stringify(selector)})
    if (!button?.getClientRects().length || button.disabled || button.closest('[inert]')) return false
    button.click()
    return true
  })()`), selector)
  const pressLabel = label => wait(() => evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find(node =>
      (node.textContent.trim() === ${JSON.stringify(label)} || node.ariaLabel === ${JSON.stringify(label)}) &&
      node.getClientRects().length && !node.disabled && !node.closest('[inert]'))
    if (!button) return false
    button.click()
    return true
  })()`), label)
  const openDetail = async (selector, expected, label) => {
    await press(selector)
    await wait(() => evaluate(`document.querySelector('${detail} h2')?.textContent.includes(${JSON.stringify(label)})`), label)
    assert.deepEqual(await evaluate('window.exerciseReview.requests.filter(r => r.action === "detail").at(-1)'), { owner: USER, id: expected, action: 'detail' })
    assert.equal(await evaluate('scrollY'), 0)
    assert.equal(await evaluate('document.querySelector("[data-exercise-detail-source]").inert'), true)
  }
  const back = async browserBack => {
    if (browserBack) await evaluate('history.back()')
    else await press(`${detail} header button`)
    await wait(() => evaluate(`!document.querySelector('${detail}')`), 'source page restored')
  }
  const workoutFacts = () => evaluate(`(async () => {
    const { writable, workout } = window.exerciseReview.snapshot()
    const stored = await window.exerciseReview.stored()
    const { currentExerciseId, drafts, weights, rests, timers, writerEpoch, snapshot } = workout
    return { writable, currentExerciseId, drafts, weights, rests, timers, writerEpoch, sets: snapshot.performedSets,
      durableSets: stored.snapshot.performedSets, durableDrafts: stored.drafts }
  })()`)
  try {
    if (captureDir) await mkdir(captureDir, { recursive: true })
    const origin = await start()
    browser = spawn(chromeExecutable(), [...headless, '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
      '--disable-background-networking', '--no-first-run', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
    closed = new Promise(resolve => browser.once('close', resolve))
    const port = await wait(async () => {
      try { return Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]) } catch { return false }
    }, 'Chromium port')
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
    socket.onmessage = event => {
      const message = JSON.parse(event.data), handler = pending.get(message.id)
      if (!handler) return
      pending.delete(message.id)
      if (message.error) handler.reject(Error(message.error.message))
      else handler.resolve(message.result)
    }
    await send('Page.enable')
    await t.test('routine rows, supported widths, browser return and video policy', async () => {
      await viewport(393)
      if (captureDir) {
        const baseline = execFileSync('git', ['show', 'e9f9806:src/features/workout-online/RoutineDetail.tsx'], { encoding: 'utf8' })
        const previous = await start({ plugins: [{ name: 'routine-before-a04', enforce: 'pre', transform: (_code, path) =>
          path.endsWith('/src/features/workout-online/RoutineDetail.tsx') ? baseline : undefined }] })
        await load(previous + '/before')
        assert.equal(await evaluate(`!!document.querySelector('${routineWeight}')`), false)
        await capture('01-routine-before-393')
      }
      await load(origin + '/routine')
      await capture('02-routine-after-393')
      for (const width of [320, 360, 393, 430, 1280]) {
        await viewport(width)
        const layout = await evaluate(`(() => {
          const title = document.querySelector('${routineHeading}'), button = document.querySelector('${routineWeight}')
          const head = title.getBoundingClientRect(), link = button.getBoundingClientRect()
          const name = title.lastElementChild
          return { separate: head.right <= link.left, sameRow: head.bottom > link.top && link.bottom > head.top,
            clipped: name.scrollWidth > name.clientWidth, visible: link.right <= innerWidth, arrow: !!button.querySelector('svg'), overflow: document.documentElement.scrollWidth > innerWidth }
        })()`)
        assert.deepEqual(layout, { separate: true, sameRow: true, clipped: width === 1280 ? layout.clipped : true, visible: true, arrow: true, overflow: false }, `${width}px`)
        if (width === 320 || width === 360) await capture(`03-routine-long-name-${width}`)
      }
      await viewport(393, 520)
      const sourceTop = await evaluate('scrollTo(0, 75); scrollY')
      assert.ok(sourceTop > 0)
      await openDetail(routineWeight, EXERCISE, '인클라인 체스트 프레스')
      await capture('04-detail-from-routine-weight')
      await back(true)
      assert.equal(await evaluate('scrollY'), sourceTop)
      assert.equal(await evaluate(`document.activeElement === document.querySelector('${routineWeight}')`), true)
      await openDetail(routineCardio, cardioId, '실내 자전거')
      await back(false)
      for (const tier of ['PLUS', 'TEST', 'DEMO']) {
        await load(origin + '/routine?deload&tier=' + tier)
        await openDetail(routineCardio, cardioId, '실내 자전거')
        assert.equal(await evaluate(`document.querySelector('${detail}').textContent.includes('동작 시연')`), tier === 'PLUS')
        if (tier === 'PLUS') {
          await wait(() => evaluate('window.exerciseReview.requests.some(r => r.action === "video")'), 'PLUS video request')
          assert.deepEqual(await evaluate('window.exerciseReview.requests.at(-1)'), { owner: USER, id: cardioId, action: 'video' })
        } else assert.equal(await evaluate('window.exerciseReview.requests.some(r => r.action === "video")'), false)
      }
    })
    await t.test('weight preparation, rest alarms, durable set and draft, and cardio timer in both modes', async () => {
      await viewport(393, 760)
      for (const query of ['workout', 'workout&deload']) {
        await load(origin + '/flow?' + query)
        await wait(() => evaluate(`!!document.querySelector('${workoutTitle}')`), 'current exercise title')
        if (!query.includes('deload')) {
          for (const width of [320, 360, 393, 430, 1280]) {
            await viewport(width)
            assert.ok(await evaluate(`(() => {
              const title = document.querySelector('${workoutTitle}'), heading = title.closest('h1')
              const list = heading.nextElementSibling
              return title.getBoundingClientRect().right <= list.getBoundingClientRect().left && list.getBoundingClientRect().right <= innerWidth
                && getComputedStyle(title).fontSize === getComputedStyle(heading).fontSize && !title.querySelector('svg')
            })()`), `workout title and list controls at ${width}px`)
            if (width === 320) await capture('05-workout-long-name-320')
          }
          await viewport(393)
        }
        await capture(query.includes('deload') ? '05-workout-deload' : '05-workout-normal')
        await evaluate(`window.originalFrame = document.querySelector('[data-workout-frame]'); window.originalMemo = document.querySelector('[data-workout-memo]');
          const memo = window.originalMemo; memo.focus(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(memo, '시트 높이 3');
          memo.dispatchEvent(new Event('input', { bubbles: true })); memo.blur(); true`)
        const before = await workoutFacts()
        const depth = await evaluate('history.length')
        if (query.includes('deload')) {
          await evaluate(`document.querySelector('${workoutTitle}').focus()`)
          assert.equal(await evaluate(`document.activeElement === document.querySelector('${workoutTitle}')`), true)
          await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', text: ' ', windowsVirtualKeyCode: 32 })
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
        } else await evaluate(`(() => { const title = document.querySelector('${workoutTitle}'); title.click(); title.click() })()`)
        await wait(() => evaluate(`!!document.querySelector('${detail}')`), 'preparation detail')
        assert.equal(await evaluate('history.length'), depth + 1)
        assert.deepEqual(await workoutFacts(), before)
        await evaluate(`document.querySelector('${detail} summary').click()`)
        await capture('06-detail-from-workout-' + (query.includes('deload') ? 'deload' : 'normal'))
        await back(false)
        assert.equal(await evaluate(`window.originalFrame === document.querySelector('[data-workout-frame]') && window.originalMemo === document.querySelector('[data-workout-memo]') && window.originalMemo.value === '시트 높이 3'`), true)
        await pressLabel('운동 시작하기')
        await wait(() => evaluate(`Math.abs(document.querySelector('[aria-label="진행 중량"]').getBoundingClientRect().top - document.querySelector('[data-keyboard-header]').getBoundingClientRect().bottom - 8) <= 1`), 'original start alignment')
        await evaluate('scrollTo(0, 45); true')
        await pressLabel('1세트 완료')
        await pressLabel('휴식 화면 최소화')
        const resting = await workoutFacts()
        assert.equal(resting.durableSets[0].reps, 9)
        assert.equal(resting.durableSets[0].weightKg, '42.5')
        const scroll = await evaluate('scrollY')
        const timer = () => evaluate(`document.querySelector('[data-keyboard-header] .sr-only').parentElement.parentElement.textContent`)
        const clock = await timer()
        await press(workoutTitle)
        await wait(() => evaluate(`!!document.querySelector('${detail}')`), 'detail during rest')
        await wait(() => evaluate('window.exerciseReview.audioStarts() > 0'), 'rest alarm fires underneath detail')
        assert.notEqual(await timer(), clock)
        await back(true)
        assert.equal(await evaluate('scrollY'), scroll)
        assert.equal(await evaluate('document.activeElement.matches("button[data-workout-title-detail]") && !document.querySelector("[data-keyboard-open]")'), true)
        assert.equal(await evaluate('window.exerciseReview.guardCalls'), 0, 'leaving detail does not flush or unmount the same editor')
        assert.deepEqual(await workoutFacts(), resting)
        await delay(330)
        assert.equal(await evaluate('scrollY'), scroll, 'return does not restart weight-start auto-scroll')
        await pressLabel('다음 운동 · 실내 자전거')
        await pressLabel('운동 시작하기')
        await wait(() => evaluate('Object.values(window.exerciseReview.snapshot().workout.timers).some(timer => timer.runningSince)'), 'cardio starts')
        await openDetail(workoutTitle, cardioId, '실내 자전거')
        await capture('07-detail-from-workout-cardio')
        const cardioBefore = await workoutFacts()
        await delay(1150)
        assert.deepEqual(await workoutFacts(), cardioBefore)
        await back(false)
        assert.match(await evaluate(`document.querySelector('[data-swipe-current]').textContent`), /측정 중/)
      }
    })
    await t.test('replacement UUID, late response, network error and title swipe', async () => {
      await load(origin + '/flow?workout&replacement')
      await evaluate('window.exerciseReview.replace()')
      await wait(() => evaluate(`document.querySelector('${workoutTitle}')?.textContent.includes('머신 체스트 프레스')`), 'replacement title')
      await evaluate('window.exerciseReview.offline = true')
      await press(workoutTitle)
      await wait(() => evaluate('[...document.querySelectorAll("[role=alert]")].some(node => node.textContent.trim())'), 'offline notice')
      assert.equal(await evaluate(`!!document.querySelector('${detail}')`), false)
      assert.equal((await workoutFacts()).writable, true)
      await evaluate('window.exerciseReview.offline = false; window.exerciseReview.fail = true')
      await press(workoutTitle)
      await wait(() => evaluate('window.exerciseReview.requests.length >= 2'), '404 detail read')
      assert.equal(await evaluate(`!!document.querySelector('${detail}')`), false)
      await evaluate('window.exerciseReview.fail = false; window.exerciseReview.pauseRead = true')
      await press(workoutTitle)
      await wait(() => evaluate('!!window.exerciseReview.releaseRead'), 'detail read held')
      const point = await evaluate(`(() => { const rect = document.querySelector('${workoutTitle}').getBoundingClientRect(); return { x: Math.min(275, rect.right - 5), y: rect.y + rect.height / 2 } })()`)
      const touch = (type, x) => send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: point.y }] })
      await touch('touchStart', point.x)
      await touch('touchMove', point.x - 70)
      await touch('touchMove', point.x - 165)
      await touch('touchEnd')
      await wait(() => evaluate(`document.querySelector('${workoutTitle}')?.textContent.includes('실내 자전거')`), 'swipe from title goes to cardio')
      await evaluate('window.exerciseReview.releaseRead(); window.exerciseReview.pauseRead = false')
      await delay(300)
      assert.equal(await evaluate(`!!document.querySelector('${detail}')`), false)
      await press('[data-swipe-current] nav[aria-label="운동 종목 이동"] button:first-child')
      await wait(() => evaluate(`document.querySelector('${workoutTitle}')?.textContent.includes('머신 체스트 프레스')`), 'replacement shown again')
      // The stale response may warm the existing UUID cache but cannot open its old screen.
      await press(workoutTitle)
      await wait(() => evaluate(`document.querySelector('${detail} h2')?.textContent === '머신 체스트 프레스'`), 'replacement detail')
      assert.equal(await evaluate('window.exerciseReview.requests.at(-1).id'), replacementId)
    })
  } finally {
    socket?.close()
    if (browser) await closeChromium(browser, profile, closed)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    await Promise.all(servers.map(server => server.close()))
  }
})
