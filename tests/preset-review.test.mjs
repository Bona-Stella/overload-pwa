import { chooseDropdown, dropdownOptions } from './fixtures/dropdown-driver.mjs'
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { spawn } from 'node:child_process'
import { chromeExecutable, devtoolsPort, headless } from './fixtures/chrome-executable.mjs'
import { pageSettled } from './fixtures/page-settled.mjs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createReviewFixtureServer } from './fixtures/review-server.mjs'
import { verifyCardioCompletion, verifyWorkoutReview } from './fixtures/workout-review-checks.mjs'
import { verifyExerciseSwipe } from './fixtures/workout-swipe-checks.mjs'
import { verifyWorkoutProcess } from './fixtures/workout-process-checks.mjs'
import { verifyWorkoutClockDisplay } from './fixtures/workout-clock-display-checks.mjs'
import { verifyRestInputShield } from './fixtures/rest-input-review-checks.mjs'
import { chooserPanel, chooserRows, chooserTrigger } from './fixtures/home-chooser.mjs'
import { auditMessageDialog } from './fixtures/review/modal-audit.mjs'

describe('isolated preset preview', () => {
  test('exercise switch preserves scroll by button and swipe at four widths', { timeout: 60000 }, () => runPresetReview('scroll'))
  test('exercise swipe preserves frames, input protection and navigation', { timeout: 90000 }, () => runPresetReview('swipe'))
  test('isolated HOME, ROUTINE, SETTINGS, CATALOG and WORKOUT previews support their workflows', { timeout: 150000 }, () => runPresetReview())
})
test('D-01 integrated Preview cardio completion segment', { timeout: 60000 }, () => runPresetReview('cardio'))
test('E-01 workout clock and J-02 workout prep, edit footer, and plate layout', { timeout: 60000 }, () => runPresetReview('clock'))
test('F-56 rest display, settings preview and alert playback', { timeout: 90000 }, () => runPresetReview('rest'))
test('Q-01-R blocks workout input through rest screen transitions', { timeout: 45000 }, () => runPresetReview('rest-input'))
test('workout preview retains session transitions from START through summary', { timeout: 90000 }, () => runPresetReview('process'))

test('account tier and exercise demo layout follow the authenticated tier at narrow widths', { timeout: 240000 }, () => runPresetReview('tiers'))
test('routine creation confirms the viewed schedule once and opens that same preset', { timeout: 60000 }, () => runPresetReview('creation'))
test('routine motion samples real frames, directions, success and reduced motion', { timeout: 60000 }, () => runPresetReview('motion'))
test('WORK D-02~07 weekly and routine management regression', { timeout: 90000 }, () => runPresetReview('weekly'))

async function runPresetReview(focus) {
  const preview = await openPresetReview(focus)
  try { await preview.run(focus) } finally { await preview.close() }
}

async function openPresetReview(entry) {
  const root = resolve('logs/preset-review')
  await mkdir(root, { recursive: true })
  const profile = await mkdtemp(resolve(root, 'browser-'))
  let vite, origin, browser, socket, next = 0
  const pending = new Map(), apiRequests = [], errors = [], responses = new Map()
  let screencast = null
  async function wait(check, label) {
    const deadline = Date.now() + (label === 'home' || label.startsWith('tier:') ? 90000 : 12000)
    while (Date.now() < deadline) {
      const result = await check()
      if (result) return result
      await delay(50)
    }
    assert.fail('Timed out: ' + label)
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async expression => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    assert.ok(!response.exceptionDetails, response.exceptionDetails?.exception?.description)
    return response.result.value
  }
  const click = (text, by = 'textContent', selector = 'button') => wait(() => evaluate(
    '(() => { const e = [...document.querySelectorAll(' + JSON.stringify(selector) + ')].find(e => e.getClientRects().length && !e.disabled && (e[' + JSON.stringify(by) + '] ?? "").trim() === ' + JSON.stringify(text) + '); if (!e) return false; e.click(); return true })()'), text)
  const touchClick = async (text, selector = 'button') => {
    await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    const point = await wait(() => evaluate(`(() => {
      const target=[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>e.getClientRects().length&&!e.disabled&&e.textContent.trim()===${JSON.stringify(text)})
      if(!target)return false
      const box=target.getBoundingClientRect(),x=box.x+box.width/2,y=box.y+box.height/2
      if(!target.contains(document.elementFromPoint(x,y))){target.scrollIntoView({block:'center',behavior:'instant'});return false}
      return {x,y}
    })()`), 'touch ' + text)
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const nav = 'nav[aria-label="기본 탐색"]'
  const navTo = label => wait(() => evaluate(`(() => {
    const buttons = [...document.querySelectorAll('${nav} button:not([inert]):enabled')];
    const target = buttons.find(button => button.ariaLabel === ${JSON.stringify(label)});
    if (target?.getClientRects().length) { target.click(); return true }
    buttons.find(button => button.ariaLabel === '하단 메뉴 펼치기')?.click();
    return false;
  })()`), label)
  const set = (selector, value) => selector.includes('data-dropdown-label') ? chooseDropdown(evaluate, selector, value) : evaluate(
    '(() => { const e = document.querySelector(' + JSON.stringify(selector) + '); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value").set.call(e, ' + JSON.stringify(value) + '); e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", {bubbles:true})); })()')
  const body = () => evaluate("document.body?.innerText ?? ''")
  async function motionTrace(name, action, ready = async () => true) {
    const directory = process.env.ROUTINE_MOTION_CAPTURE_DIR
    if (directory) {
      screencast = []
      await send('Page.startScreencast', { format: 'jpeg', quality: 76, everyNthFrame: 1 })
      await wait(() => screencast.length > 0, 'initial screencast frame')
    }
    await evaluate(`(() => {
      window.motionFrames = []
      window.motionFrameId = requestAnimationFrame(function sample(time) {
        const dialog = document.querySelector('dialog[open][data-message-tone="success"]')
        const assign = dialog && [...dialog.querySelectorAll('button')].find(b=>b.textContent.trim()==='배정하기')
        const css = assign && getComputedStyle(assign)
        const visible = selector => [...document.querySelectorAll(selector)].find(node=>node.getClientRects().length)
        const selected = visible('[aria-label="주간 일정 프리셋"] [aria-pressed="true"]')
        const status = visible('[aria-label="루틴 주간 일정"] [data-mode], [aria-label$="즉시 전환"]')
        const rotation = visible('[aria-label="자동 순환"]')
        const transform = rotation && getComputedStyle(rotation.querySelector('svg')).transform
        const matrix = transform && transform !== 'none' ? new DOMMatrix(transform) : null
        const edit = [...document.querySelectorAll('button')].find(node=>node.getClientRects().length&&node.textContent.trim()==='주간 일정 편집')
        const create = [...document.querySelectorAll('button')].find(node=>node.getClientRects().length&&node.textContent.includes('새 루틴'))
        const fixed = [visible('[data-general-list] > header'),visible('[aria-label="루틴 주간 일정"]'), edit, visible('[aria-label="주간 일정 프리셋"]'), visible('[data-dropdown-label="저장된 루틴 필터"]')]
          .map(node=>node && [node.getBoundingClientRect().x,node.getBoundingClientRect().y,node.getBoundingClientRect().width])
        const animations = document.getAnimations().filter(a=>a.id.startsWith('preset-') || a.id==='screen-arrival' || a.animationName?.includes('preset-'))
          .map(a=>({name:a.id || a.animationName,time:a.currentTime,duration:a.effect.getTiming().duration,easing:a.effect.getTiming().easing,
            keyframes:a.effect.getKeyframes().map(k=>({offset:k.computedOffset,transform:k.transform,opacity:k.opacity})),
            opacity:getComputedStyle(a.effect.target).opacity,transform:getComputedStyle(a.effect.target).transform}))
        window.motionFrames.push({time,create:create&&[create.disabled,getComputedStyle(create).opacity],selected:selected?.textContent,numberTransition:selected&&getComputedStyle(selected).transitionDuration,status:status?.textContent,rotation:rotation?.getAttribute('aria-pressed'),
          angle:matrix ? (Math.atan2(matrix.b,matrix.a)*180/Math.PI+360)%360 : 0,fixed,animations,
          dialog:!!dialog,assign:css && {disabled:assign.disabled,background:css.backgroundColor,color:css.color,opacity:css.opacity,filter:css.filter},
          scene:visible('form[aria-label="주간 일정 편집"]')?'assignment':visible('form[aria-label="루틴 생성"]')?'creation':visible('[aria-label="루틴 주간 일정"]')?'list':'other'})
        window.motionFrameId = requestAnimationFrame(sample)
      })
    })()`)
    let frames
    try {
      await action(); await wait(ready, name); await delay(620)
    } finally {
      frames = await evaluate('cancelAnimationFrame(window.motionFrameId); window.motionFrames')
      if (directory) {
        await send('Page.stopScreencast')
        const captured = screencast; screencast = null
        const folder = resolve(directory, name)
        await mkdir(folder, { recursive: true })
        await writeFile(resolve(folder, 'frames.json'), JSON.stringify(frames, null, 2))
        await Promise.all(captured.map((frame, index) => writeFile(resolve(folder, `frame-${String(index).padStart(3, '0')}.jpg`), Buffer.from(frame.data, 'base64'))))
        await writeFile(resolve(folder, 'capture-times.json'), JSON.stringify(captured.map(frame => frame.metadata.timestamp)))
      }
    }
    return frames
  }
  const audit = (use, tone) => auditMessageDialog({ send, evaluate }, use, tone)
  const scenario = 'aside[aria-label="Mock 검토 설정"] label:nth-of-type(1) select'
  const fault = 'aside[aria-label="Mock 검토 설정"] label:nth-of-type(2) select'
  const editor = 'form[aria-label="주간 일정 편집"]'
  const preset = async number => {
    const label = number + '번 프리셋 보기'
    await click(label, 'ariaLabel')
    await wait(() => evaluate(`document.querySelector('[aria-label="${label}"]')?.getAttribute('aria-pressed') === 'true' && !document.getAnimations().some(a=>a.id.startsWith('preset-view-'))`), 'viewed preset ' + number)
  }
  const menu = () => click('주간 루틴 일정 메뉴', 'ariaLabel')
  const saveSchedule = async () => { await click('일정 저장'); await click('저장', 'textContent', 'dialog[open] button') }
  const verifyWidth = async width => {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
    assert.equal(await evaluate('document.documentElement.scrollWidth <= ' + width), true, 'viewport overflow at ' + width)
  }
  const rowIds = () => evaluate('[...document.querySelectorAll("[data-preset-row]")].map(row => row.dataset.presetRow)')
  const rowTops = () => evaluate('[...document.querySelectorAll("[data-preset-row]")].map(row => row.getBoundingClientRect().top)')
  const drag = async (from, to, { touch = false, cancel = false, during, rows = '[data-preset-row]', handle = '[aria-describedby="preset-order-help"]' } = {}) => {
    const paint = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    // Touch emulation is applied in the renderer. Measure the handles only after it has settled.
    await send('Emulation.setTouchEmulationEnabled', { enabled: touch })
    await paint()
    const { start, end, order, sameGroup } = await wait(() => evaluate(`(() => {
      const rows = document.querySelectorAll(${JSON.stringify(rows)})
      const from = rows[${from}], to = rows[${to}]
      const grip = from?.querySelector(${JSON.stringify(handle)})
      if (!grip || grip.disabled || !to) return false
      const box = grip.getBoundingClientRect()
      const start = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
      // An exercise dialog is mounted before showModal makes its controls hit-testable.
      if (!grip.contains(document.elementFromPoint(start.x, start.y))) return false
      const source = from.getBoundingClientRect()
      const target = to.getBoundingClientRect()
      const distance = (target.y + target.height / 2) - (source.y + source.height / 2)
      // Cross the row midpoint so pointer rounding cannot turn the intended drop into a no-op.
      return { start, end: { x: start.x, y: Math.round(start.y + distance + 4 * Math.sign(distance)) },
        order: [...rows].map(row => row.dataset.orderRow),
        sameGroup: from.closest('[data-order-group]') === to.closest('[data-order-group]') }
    })()`), 'drag handle is ready')
    await evaluate(`(() => {
      window.dragTrace?.stop()
      const controller = new AbortController()
      const events = []
      for (const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']) {
        document.addEventListener(type, event => {
          const group = event.target.closest('[data-order-group]')
          const bounds = group?.getBoundingClientRect()
          const row = event.target.closest('[data-order-row]')
          events.push({type, pointer: event.pointerType, primary: event.isPrimary, x: event.clientX, y: event.clientY,
            target: event.target.closest('button')?.ariaLabel, row: row?.dataset.orderRow, group: bounds && [bounds.left, bounds.top, bounds.right, bounds.bottom],
            transform: row?.style.transform, scrollY})
        }, {capture:true, signal:controller.signal})
      }
      window.dragTrace = {events, stop: () => controller.abort()}
    })()`)
    const dragStarted = () => wait(() => evaluate(`document.querySelectorAll(${JSON.stringify(rows)})[${from}]?.dataset.dragging === 'true'`), 'drag starts on the source row')
    const touchPoint = point => ({ ...point, id: 1, radiusX: 1, radiusY: 1 })
    if (touch) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchPoint(start)] })
      let active = true
      try {
        await dragStarted()
        await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [touchPoint(end)] })
        await paint()
        await during?.()
        await send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] })
        active = false
        await paint()
      } finally {
        if (active) await send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }).catch(() => {})
        await send('Emulation.setTouchEmulationEnabled', { enabled: false })
      }
    } else {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...start, button: 'none', buttons: 0 })
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...start, button: 'left', buttons: 1, clickCount: 1 })
      await dragStarted()
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...end, button: 'left', buttons: 1 })
      await paint()
      await during?.()
      if (cancel) {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...end, button: 'left', clickCount: 1 })
    }
    await wait(() => evaluate(`!document.querySelector(${JSON.stringify(rows + '[data-dragging="true"]')})`), 'the drag has ended')
    await paint()
    if (sameGroup && !cancel) order.splice(to, 0, ...order.splice(from, 1))
    const trace = await evaluate('window.dragTrace.stop(); window.dragTrace.events')
    assert.deepEqual(await evaluate(`[...document.querySelectorAll(${JSON.stringify(rows)})].map(row => row.dataset.orderRow)`), order,
      'a completed drag changes only its own group and cancellation preserves the order: ' + JSON.stringify({start, end, trace}))
  }
  const verifyLiveMove = (from, to, originalOrder, before) => async () => {
    const direction = Math.sign(to - from)
    await wait(async () => {
      const tops = await rowTops()
      return direction * (tops[from] - before[from]) > 10 && direction * (before[to] - tops[to]) > 10
    }, 'dragged row and adjacent row move before release')
    assert.deepEqual(await rowIds(), originalOrder, 'pointer capture stays on the original row until release')
  }
  try {
    vite = await createReviewFixtureServer(entry === 'tiers' ? '/tests/fixtures/review/tier-media.jsx' : undefined)
    await vite.listen()
    origin = 'http://127.0.0.1:' + vite.httpServer.address().port
    browser = spawn(chromeExecutable(),
      [...headless, '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--no-first-run',
        '--disable-background-networking', '--no-proxy-server', '--disable-extensions', '--no-default-browser-check', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
    const port = await devtoolsPort(profile)
    const pages = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
    const page = pages.find(target => target.type === 'page')
    assert.ok(page)
    assert.equal((await fetch(origin + '/routine-preview')).status, 200)
    socket = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
    socket.onmessage = event => {
      const message = JSON.parse(event.data), request = pending.get(message.id)
      if (request) { pending.delete(message.id); message.error ? request.reject(Error(message.error.message)) : request.resolve(message.result) }
      if (message.method === 'Network.requestWillBeSent') responses.set(message.params.requestId, [message.params.request.url])
      if (message.method === 'Network.responseReceived') responses.get(message.params.requestId)?.push(message.params.response.status)
      if (message.method === 'Network.loadingFailed') responses.get(message.params.requestId)?.push(message.params.errorText)
      if (message.method === 'Network.requestWillBeSent' && new URL(message.params.request.url).pathname.startsWith('/api/')) apiRequests.push(message.params.request.url)
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails)
      if (message.method === 'Page.screencastFrame') {
        screencast?.push(message.params)
        void send('Page.screencastFrameAck', { sessionId: message.params.sessionId }).catch(() => {})
      }
    }
    socket.onclose = () => { for (const request of pending.values()) request.reject(Error('Chrome closed')); pending.clear() }
    await send('Page.enable');await send('Page.addScriptToEvaluateOnNewDocument',{source:`{const BaseDate=Date,offset=Date.parse('2026-11-11T03:00:00Z')-BaseDate.now();window.Date=class extends BaseDate{constructor(...args){super(...(args.length?args:[BaseDate.now()+offset]))}static now(){return BaseDate.now()+offset}}}`}); await send('Network.enable'); await send('Runtime.enable')
    return { run: checkedRun, close }
  } catch (error) {
    await close()
    throw error
  }

  async function run(focus) {
    apiRequests.length = 0
    errors.length = 0
    responses.clear()
    if (focus === 'motion') {
      await send('Page.navigate', { url: origin + '/routine-preview?tab=routines' })
      await verifyWidth(393)
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
      await wait(() => evaluate(`!!document.querySelector('[aria-label="1번 프리셋 보기"]')`), 'routine list')
      await evaluate('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))')
      const selected = number => evaluate(`document.querySelector('[aria-label="${number}번 프리셋 보기"]')?.getAttribute('aria-pressed') === 'true'`)
      const number = n => click(n + '번 프리셋 보기', 'ariaLabel')
      const motion = (frames, id) => frames.flatMap(f => f.animations.filter(a => a.name === id))
      for (const [from,to,direction] of [[1,2,1],[2,1,-1]]) {
        const frames = await motionTrace(`preset-${from}-to-${to}`, () => number(to), () => selected(to))
        const exit = motion(frames, 'preset-view-exit'), enter = motion(frames, 'preset-view-enter')
        assert.ok(exit.length && enter.length)
        for (const a of [...exit, ...enter]) assert.deepEqual([a.duration, a.easing], [125, 'ease-in-out'])
        assert.equal(exit[0].keyframes[1].transform, `translateX(${-12*direction}px)`)
        assert.equal(enter[0].keyframes[0].transform, `translateX(${12*direction}px)`)
        assert.ok(frames.some(f => f.animations.filter(a=>a.name==='preset-view-exit').length===3))
        assert.ok(frames.every(f=>JSON.stringify(f.fixed)===JSON.stringify(frames[0].fixed)))
        assert.equal(frames.at(-1).numberTransition,'0.2s, 0.2s, 0.2s')
        assert.equal(frames.at(-1).animations.length, 0)
      }
      const same = await motionTrace('preset-same', () => number(1))
      assert.equal(motion(same, 'preset-view-exit').length, 0)
      const rapid = await motionTrace('preset-rapid', () => evaluate(`(() => {
        document.querySelector('[aria-label="2번 프리셋 보기"]').click()
        document.querySelector('[aria-label="3번 프리셋 보기"]').click()
      })()`), () => selected(3))
      assert.equal(rapid.some(frame=>frame.selected === '2'), false)
      await preset(2); await evaluate(pageSettled)
      const success = await motionTrace('activate-success', () => click('2번 주간 일정으로 즉시 전환','ariaLabel'), async () => (await body()).includes('진행중'))
      assert.ok(success.some(f=>f.animations.some(a=>a.name.includes('preset-success') && a.duration===300)))
      assert.ok(success.some(f=>f.animations.some(a=>a.name.includes('preset-check-in') && a.duration===300)))
      assert.equal(success.at(-1).status, '진행중')
      await preset(1); await evaluate(pageSettled); await set(fault, 'network')
      const failed = await motionTrace('activate-failure', () => click('1번 주간 일정으로 즉시 전환','ariaLabel'), async () => (await body()).includes('연결'))
      assert.equal(failed.some(f=>f.animations.some(a=>a.name.includes('preset-success'))),false)
      assert.equal(failed.at(-1).status, '전환')
      await set(fault, 'none')
      for (const enabled of [true,false]) {
        const frames = await motionTrace(`rotate-${enabled?'on':'off'}`, () => click('자동 순환','ariaLabel'), () => evaluate(`document.querySelector('[aria-label="자동 순환"]').getAttribute('aria-pressed') === '${enabled}'`))
        const rotation = motion(frames,'preset-rotation')
        assert.ok(rotation.length >= 3)
        assert.ok(rotation.every(a=>a.duration===500 && a.easing==='ease-in-out' && a.keyframes[0].transform==='rotate(0deg)' && a.keyframes[1].transform==='rotate(360deg)'))
        const angles = frames.filter(f=>f.animations.some(a=>a.name==='preset-rotation')).map(f=>f.angle)
        assert.ok(Math.max(...angles)>300 && angles.every((angle,i)=>i===0 || angle + .1 >= angles[i-1]))
        assert.equal(frames.at(-1).rotation, String(enabled))
        assert.equal(frames.at(-1).animations.length,0)
      }
      await set(fault, 'network')
      const failedRotation = await motionTrace('rotate-failure', () => click('자동 순환','ariaLabel'), async () => (await body()).includes('연결'))
      assert.ok(motion(failedRotation,'preset-rotation').length>0)
      assert.equal(failedRotation.at(-1).rotation,'false')
      await set(fault, 'none')
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      const reduced = await motionTrace('reduced-preset', () => number(3), () => selected(3))
      assert.equal(motion(reduced,'preset-view-exit').length,0)
      assert.equal(motion(reduced,'preset-view-enter').length,0)
      const reducedRotate = await motionTrace('reduced-rotation', () => click('자동 순환','ariaLabel'), () => evaluate(`document.querySelector('[aria-label="자동 순환"]').getAttribute('aria-pressed')==='true'`))
      assert.equal(motion(reducedRotate,'preset-rotation').length,0)
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
      const added = await motionTrace('preset-add', () => click('빈 프리셋 추가','ariaLabel'), () => selected(4))
      assert.ok(motion(added,'preset-view-exit').length>0 && motion(added,'preset-view-enter').length>0)
      assert.equal(added.at(-1).selected, '4')
      // Blocked management keeps "새 루틴" dimmed on every frame of the slide.
      await set(scenario, 'active'); await preset(1); await evaluate(pageSettled)
      const blocked = await motionTrace('preset-blocked', () => number(2), () => selected(2))
      assert.ok(motion(blocked,'preset-view-exit').length>0)
      assert.deepEqual([...new Set(blocked.map(f=>JSON.stringify(f.create)))], [JSON.stringify([true,'0.42'])])
      assert.deepEqual(errors,[])
      return
    }
    if (focus === 'scroll' || focus === 'swipe') {
      await verifyExerciseSwipe({ origin, send, evaluate, wait, click, set, verifyWidth, scrollOnly: focus === 'scroll' })
      assert.deepEqual(apiRequests, [])
      assert.deepEqual(errors, [])
      assert.equal(await evaluate(`indexedDB.databases().then(dbs => dbs.every(db => db.name === 'overload.review-combination-memos.v1'))`), true)
      return
    }
    if (focus === 'tiers') {
      const samples = [
        ['TEST', 'portrait', 'rgb(73, 58, 39)', 'rgb(232, 189, 121)', '내 계정'],
        ['TEST', 'portrait', 'rgb(73, 58, 39)', 'rgb(232, 189, 121)', '공개 체험 계정'],
        ['FREE', 'portrait', 'rgb(52, 58, 67)', 'rgb(193, 200, 210)', '내 계정'],
        ['PLUS', 'portrait', 'rgb(57, 50, 83)', 'rgb(199, 181, 255)', '내 계정'],
        ['PLUS', 'landscape', 'rgb(57, 50, 83)', 'rgb(199, 181, 255)', '내 계정'],
      ]
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 852, deviceScaleFactor: 1, mobile: true })
      await send('Page.navigate', { url: origin })
      await wait(() => evaluate('typeof window.renderTierSample === "function"'), 'tier: mount')
      for (const [tier, aspect, background, color, name] of samples) {
        await evaluate(`window.renderTierSample(${JSON.stringify(tier)}, ${JSON.stringify(aspect)}, ${name === '공개 체험 계정'})`)
        await wait(() => evaluate(`document.querySelector('main')?.dataset.sample === ${JSON.stringify(aspect)} &&
          document.querySelector('[data-tier]')?.textContent === ${JSON.stringify(tier)} &&
          document.querySelector('[data-tier]')?.previousElementSibling.textContent === ${JSON.stringify(name)}`), 'tier: ' + tier)
        await verifyWidth(320)
        assert.deepEqual(await evaluate(`(() => {
          const pill = document.querySelector('[data-tier]')
          const css = getComputedStyle(pill)
          const title = pill.previousElementSibling
          return [pill.textContent, title.textContent, pill.offsetHeight, css.fontSize, css.fontWeight,
            css.backgroundColor, css.color, css.flexShrink, css.padding, title.closest('button').getBoundingClientRect().right <= innerWidth]
        })()`), [tier, name, 20, '11px', '600', background, color, '0', '3px 8px', true])
        await click('벤치 프레스', 'textContent', 'button strong')
        await wait(() => evaluate('!!document.querySelector("[data-catalog-detail]")'), 'exercise detail')
        if (tier !== 'PLUS') {
          // The common account-tier scenario checks the visible lock. This fixture checks no video request is made.
          assert.equal(await evaluate('document.body.dataset.videoRequested ?? null'), null)
          continue
        }
        await wait(() => evaluate('document.querySelector("video")?.videoWidth'), aspect)
        const result = await evaluate(`(() => {
          const video = document.querySelector('video')
          const frame = video.getBoundingClientRect()
          const parent = video.parentElement.getBoundingClientRect()
          return [video.videoWidth > video.videoHeight,
            Math.abs(frame.height - frame.width * video.videoHeight / video.videoWidth) < 1,
            frame.right <= parent.right && frame.right <= innerWidth]
        })()`)
        assert.deepEqual(result, [aspect === 'landscape', true, true])
      }
      assert.deepEqual(apiRequests, [])
      assert.deepEqual(errors, [])
      return
    }
    if (focus === 'clock') {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
      await verifyWorkoutClockDisplay({ origin, send, evaluate, wait, click, directory: root })
      assert.deepEqual(apiRequests, [])
      assert.deepEqual(errors, [])
      return
    }
    if (focus === 'rest') {
      await verifyWorkoutReview({ origin, send, evaluate, wait, click, set, body, verifyWidth, drag, restOnly: true })
      assert.deepEqual(apiRequests, [])
      assert.deepEqual(errors, [])
      return
    }
    if (focus === 'rest-input') {
      await verifyRestInputShield({ origin, send, evaluate, wait, click })
      assert.deepEqual(apiRequests, [])
      assert.deepEqual(errors, [])
      return
    }
    if (focus === 'process') {
      await verifyWorkoutProcess({ origin, send, evaluate, wait, click, verifyWidth })
      assert.deepEqual(apiRequests, [])
      assert.deepEqual(errors, [])
      assert.equal(await evaluate(`indexedDB.databases().then(dbs => dbs.every(db => db.name === 'overload.review-combination-memos.v1'))`), true)
      return
    }
    if (focus === 'creation') {
      await send('Page.navigate', { url: origin + '/routine-preview?tab=routines' })
      await preset(2)
      const presetId = '10000000-0000-4000-8000-000000000052'
      const presetName = '하체와 등 운동을 번갈아 진행하는 주간 일정'.repeat(3)
      await menu(); await click('주간 일정 이름 변경')
      await set('dialog input[name="name"]', presetName); await click('이름 저장')
      await wait(() => evaluate(`document.querySelector('button[aria-label="2번 프리셋 보기"]')?.title === ${JSON.stringify(presetName)}`), 'viewed schedule renamed')
      for (const width of [320, 393, 1280]) {
        await verifyWidth(width)
        assert.ok(await evaluate(`(() => { const badge=document.querySelector('[aria-label="루틴 주간 일정"] [aria-label="2번 일정"]');
          const name=badge.nextElementSibling, header=badge.parentElement.parentElement, tools=header.lastElementChild;
          return badge.textContent==='2' && name.title===${JSON.stringify(presetName)} && getComputedStyle(name).textOverflow==='ellipsis' &&
            name.scrollWidth>name.clientWidth && name.getBoundingClientRect().right<=tools.getBoundingClientRect().left; })()`), `viewed preset badge, long name and fixed tools at ${width}`)
      }
      await verifyWidth(393)
      const dialog = 'dialog[open][data-message-tone="success"]'
      const create = async (name, capture = false) => {
        if (capture) {
          await evaluate(`Object.defineProperty(navigator, 'standalone', { configurable:true, value:true })`)
          const opening = await motionTrace('new-routine-standalone-simulated', () => touchClick('+ 새 루틴'), () => evaluate(`!!document.querySelector('form[aria-label="루틴 생성"]')`))
          assert.ok(opening.some(f=>f.scene==='creation' && f.animations.some(a=>a.name==='screen-arrival'&&a.duration===220)))
          assert.equal(opening.some(f=>f.scene==='list' && f.animations.some(a=>a.name==='screen-arrival')),false)
        } else await click('+ 새 루틴')
        await set('input[placeholder="나의 루틴"]', name)
        await click('+ 유산소 종목 추가'); await click('달리기')
        await click('러닝머신', 'textContent', '[aria-label="표준 유산소 목록"] strong')
        await click('목표 시간 수정', 'ariaLabel', '[aria-label="유산소 1"] button')
        await click('목표 시간 (분)', 'ariaLabel', '[aria-label="유산소 1"] button')
        await click('직접 입력', 'textContent', 'dialog[open] button')
        await set('dialog[open] input', '20')
        await click('확인', 'textContent', 'dialog[open] button')
        await click('시간 적용')
        if (capture) {
          const frames = await motionTrace('routine-created-dialog', () => click('루틴 생성'), () => evaluate(`!!document.querySelector('${dialog}')`))
          const shown = frames.filter(f=>f.dialog)
          assert.ok(shown.length > 0 && shown.every(f=>!f.assign.disabled))
          assert.equal(new Set(shown.map(f=>JSON.stringify(f.assign))).size,1)
        } else await click('루틴 생성')
        await wait(() => evaluate(`document.querySelector('${dialog} [data-dialog-heading]')?.textContent === '루틴 생성 완료'`), 'creation confirmation')
        assert.equal(await evaluate(`document.querySelector('${dialog} [data-dialog-description]').textContent`),
          '새 루틴을 주간 일정에 배정할까요?')
        assert.deepEqual(await evaluate(`[...document.querySelectorAll('${dialog} dl > *')].map(row=>row.textContent)`),
          ['생성된 루틴', name, '배정할 일정', presetName + '2'])
        assert.equal(await evaluate(`document.querySelectorAll('${dialog}').length`), 1)
        assert.equal(await evaluate(`!!document.querySelector('[aria-label="새 루틴 일정 배정"], form[aria-label="루틴 생성"]')`), false)
        assert.equal(await evaluate(`!!document.querySelector('button[aria-label="2번 프리셋 보기"][aria-pressed="true"]')`), true)
      }
      await create('언더바로_연결한_긴_루틴_이름_가슴과_등_그리고_하체_복합_운동')
      await audit('루틴 생성 완료', 'success')
      for (const width of [320, 393, 1280]) {
        await verifyWidth(width)
        assert.equal(await evaluate(`[...document.querySelectorAll('${dialog} dd')].every(value => {
          const label = value.previousElementSibling.getBoundingClientRect()
          const box = value.getBoundingClientRect()
          return box.left > label.right && box.top === label.top && value.scrollWidth <= value.clientWidth
            && getComputedStyle(value).textAlign === 'end' && (value.querySelector('[aria-label="2번 일정"]')
              ? value.firstElementChild.scrollWidth > value.firstElementChild.clientWidth && getComputedStyle(value.firstElementChild).textOverflow === 'ellipsis'
              : box.height > parseFloat(getComputedStyle(value).lineHeight))
        })`), true, 'the routine name wraps and the schedule name ellipsizes beside its fixed badge at ' + width)
      }
      await click('나중에', 'textContent', dialog + ' button')
      await wait(() => evaluate(`!document.querySelector('${dialog}, ${editor}')`), 'Later closes only the dialog')
      await create('닫기로 닫을 루틴')
      await click('닫기', 'ariaLabel', dialog + ' button')
      await wait(() => evaluate(`!document.querySelector('${dialog}, ${editor}')`), 'Close closes only the dialog')
      await create('배정 후보 새 루틴', true)
      const assignmentFrames = await motionTrace('created-to-assignment', () => touchClick('배정하기', dialog + ' button'), () => evaluate(`!!document.querySelector('${editor}')`))
      assert.ok(assignmentFrames.some(f=>f.scene==='assignment'&&f.animations.some(a=>a.name==='screen-arrival'&&a.duration===220)))
      assert.equal(assignmentFrames.some(f=>f.scene==='list'&&!f.dialog),false)
      const presetSelector = '[data-dropdown-label="편집할 주간 일정"]'
      const monday = '[data-dropdown-label="월요일 루틴"]'
      await wait(() => evaluate(`document.querySelector('${presetSelector}')?.dataset.value === '${presetId}'`), 'matching schedule editor')
      const [newRoutine] = await dropdownOptions(evaluate, monday)
      assert.equal(newRoutine.name, '새 루틴 · 배정 후보 새 루틴')
      assert.equal(await evaluate(`document.querySelector('${monday}').dataset.value`), '', 'a weekday is still unassigned')
      await chooseDropdown(evaluate, monday, newRoutine.id)
        assert.equal(await evaluate(`!!document.querySelector('${monday} svg[data-glyph=star]')`), true)
      assert.equal(await evaluate(`document.querySelector('${monday}').dataset.value`), newRoutine.id)
      await saveSchedule()
      await wait(() => evaluate(`!document.querySelector('${dialog}, ${editor}')`), 'assignment returns to the routine list without reopening the dialog')
      assert.deepEqual(errors, [])
      return
    }
    await wait(async () => !(await send('Page.navigate', { url: origin + '/routine-preview?tab=home' })).errorText, 'page navigation')
    await wait(() => evaluate('!!document.querySelector("[data-session-id]")'), 'home')
    if (focus === 'cardio') {
      await verifyWidth(393)
      await set(scenario, 'workout-cardio')
      await click('운동 시작')
      await verifyCardioCompletion({ click, set, evaluate, wait, body, verifyFrameLayouts: () => verifyWidth(393) })
      assert.deepEqual(apiRequests, [])
      assert.deepEqual(errors, [])
      return
    }
    assert.match(await body(), /상체 푸시 \+ 러닝/)
    assert.match(await body(), /11\.11 수요일 - 상체 푸시 \+ 러닝/)
    assert.equal(await evaluate('document.querySelectorAll("[aria-label=홈] [data-session-id]").length'), 3)
    assert.deepEqual(await evaluate('[...document.querySelectorAll("[aria-label=홈] [data-session-id] [data-state]")].map(e=>e.dataset.state)'), ['complete','missed','unknown'])
    const activeTab = label => wait(() => evaluate(`document.querySelector('${nav} [aria-current=page]')?.ariaLabel === ${JSON.stringify(label)}`), 'active tab ' + label)
    const tabIcons = () => evaluate(`[...document.querySelectorAll('${nav} svg')].map(icon => {
      const style = getComputedStyle(icon);
      return [icon.querySelector('path').getAttribute('d'), style.fill, style.stroke, style.strokeWidth];
    })`)
    const outlinePaths = (await tabIcons()).map(([path]) => path)
    const assertTabIcons = async activeIndex => {
      const icons = await tabIcons()
      const inactiveStroke = 'rgb(209, 213, 221)'
      assert.deepEqual(icons.map(([path]) => path), outlinePaths)
      assert.deepEqual(icons.map(([, ...style]) => style), [
        activeIndex === 0 ? ['rgb(0, 0, 0)', 'none', '1.6px'] : ['none', 'rgb(255, 255, 255)', '1.6px'],
        ['none', activeIndex === 1 ? 'rgb(0, 0, 0)' : inactiveStroke, activeIndex === 1 ? '3px' : '1.6px'],
        ['none', activeIndex === 2 ? 'rgb(0, 0, 0)' : inactiveStroke, activeIndex === 2 ? '3px' : '1.6px'],
        activeIndex === 3 ? ['rgb(0, 0, 0)', 'none', '1.6px'] : ['none', inactiveStroke, '1.6px'],
      ])
    }
    const capsuleAligned = () => evaluate(`(() => {
      const bar = document.querySelector('${nav}'), selected = bar.querySelector('[aria-current=page]');
      const indicator = bar.querySelector('[data-tab-indicator]').getBoundingClientRect();
      const button = selected.getBoundingClientRect();
      return Math.abs(indicator.x + indicator.width / 2 - button.x - button.width / 2) < 1;
    })()`)
    await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'no-preference'}]})
    for (const width of [320, 375, 393, 430, 1280]) {
      await verifyWidth(width)
      assert.ok(await evaluate(`(() => {
        const bar = document.querySelector('${nav}'), bounds = bar.querySelector('[data-tab-surface]').getBoundingClientRect();
        const indicator = bar.querySelector('[data-tab-indicator]'), buttons = [...bar.querySelectorAll('button')];
        const rectangles = buttons.map(b => b.getBoundingClientRect());
        return bounds.width === Math.min(innerWidth-24,336) && bounds.height === 56 && bounds.bottom === innerHeight && Math.abs(bounds.left - (innerWidth - bounds.right)) < 1
          && buttons.map(b => b.ariaLabel).join() === '홈,루틴,기록,설정'
          && buttons.every(b => !b.textContent.trim() && b.querySelector('svg[aria-hidden=true]')?.getBoundingClientRect().width === 24)
          && rectangles.every(r => r.height === 46 && Math.abs(rectangles[0].width-r.width) < 1)
          && buttons.filter(b => b.getAttribute('aria-current') === 'page').length === 1
          && getComputedStyle(indicator,'::before').backgroundColor === 'rgb(108, 147, 198)'
          && getComputedStyle(indicator).transitionDuration.split(', ')[0] === '0.2s'
          && getComputedStyle(buttons[1]).backgroundColor === 'rgba(0, 0, 0, 0)';
      })()`), `capsule layout at ${width}px`)
    }
    await assertTabIcons(0)
    await verifyWidth(393)
    assert.equal(await evaluate("getComputedStyle(document.querySelector('main')).paddingBottom"), '72px')
    await send('Emulation.setSafeAreaInsetsOverride',{insets:{bottom:34}})
    await wait(() => evaluate(`innerHeight-document.querySelector('${nav}').getBoundingClientRect().bottom === 34 && getComputedStyle(document.querySelector('main')).paddingBottom === '106px'`), 'single safe-area offset')
    await send('Emulation.setSafeAreaInsetsOverride',{insets:{bottom:0}})
    await evaluate(`document.querySelector('${nav} button').focus()`)
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    assert.equal(await evaluate(`document.activeElement.ariaLabel === '루틴' && document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle === 'solid'`), true)
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
    await activeTab('루틴')
    await assertTabIcons(1)
    await navTo('기록'); await activeTab('기록')
    await assertTabIcons(2)
    await navTo('설정'); await activeTab('설정')
    await assertTabIcons(3)
    await evaluate('history.back()'); await activeTab('기록')
    await evaluate('history.forward()'); await activeTab('설정')
    await wait(capsuleAligned, 'capsule settles after rapid navigation and browser history')
    await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]})
    await navTo('기록'); await activeTab('기록')
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('${nav} [data-tab-indicator]')).transitionDuration`),'0s')
    assert.ok(await capsuleAligned())
    await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'no-preference'}]})
    await navTo('설정'); await activeTab('설정')
    await navTo('홈'); await activeTab('홈')

    const isCollapsed = () => evaluate(`document.querySelector('${nav}').dataset.collapsed === 'true'`)
    const scrollTo = top => evaluate(`new Promise(resolve => { window.scrollTo(0, ${top}); requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.scrollY))) })`)
    const collapsedGeometry = inset => evaluate(`(() => {
      const bar = document.querySelector('${nav}'), bounds = bar.querySelector('[data-tab-surface]').getBoundingClientRect();
      const active = bar.querySelector('button:not([inert])');
      const icon = active.querySelector('svg').getBoundingClientRect();
      return bounds.width === 46 && bounds.height === 46 && bounds.bottom === innerHeight - ${inset}
        && Math.abs(icon.x + icon.width / 2 - innerWidth / 2) < 1 && icon.width === 24 && icon.height === 24
        && Math.abs(icon.y + icon.height / 2 - (bounds.y + 23)) < 1
        && getComputedStyle(document.querySelector('main')).paddingBottom === '${72 + inset}px'
        && getComputedStyle(bar.querySelector('[data-tab-indicator]'), '::before').backgroundColor === 'rgb(94, 130, 177)'
        && active.getBoundingClientRect().width === 46;
    })()`)
    const expansionFrames = () => evaluate(`new Promise(resolve => {
      const bar = document.querySelector('${nav}');
      const indicator = bar.querySelector('[data-tab-indicator]');
      const snapshot = () => ({
        color: getComputedStyle(indicator, '::before').backgroundColor,
        centers: [...bar.querySelectorAll('svg')].map(icon => {
          const bounds = icon.getBoundingClientRect();
          return bounds.x + bounds.width / 2;
        }),
      });
      const observer = new MutationObserver(() => {
        if (bar.dataset.collapsed !== 'false') return;
        observer.disconnect();
        const animations = bar.getAnimations({subtree: true});
        for (const animation of animations) animation.pause();
        const frames = [0, 100, 200, 339, 340].map(time => {
          for (const animation of animations) animation.currentTime = time;
          return snapshot();
        });
        for (const animation of animations) animation.finish();
        resolve([...frames, snapshot()]);
      });
      observer.observe(bar, {attributes: true, attributeFilter: ['data-collapsed']});
      bar.querySelector('button[aria-expanded=false]').click();
    })`)
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 540, deviceScaleFactor: 1, mobile: true })
    for (const [index, label] of ['홈', '루틴', '기록', '설정'].entries()) {
      if (index !== 0) await navTo(label)
      await activeTab(label)
      await evaluate('document.activeElement.blur()')
      const inset = index % 2 === 0 ? 0 : 34
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: inset } })
      await scrollTo(0)
      for (const position of [2, 1, 3, 20]) await scrollTo(position)
      assert.equal(await isCollapsed(), false, 'small or reversing scroll stays expanded')
      assert.equal(await scrollTo(64), 64)
      await wait(isCollapsed, label + ' scroll collapse')
      await wait(() => collapsedGeometry(inset), label + ' centered circle')
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${nav} button:not([inert])')].map(b => b.ariaLabel)`), ['하단 메뉴 펼치기'])
      assert.equal(await evaluate(`document.querySelectorAll('${nav} button[inert][aria-hidden=true]').length`), 3)
      await assertTabIcons(index)

      const historyIndex = await evaluate('history.state.overloadNavigation.index')
      const [start, middle, late, nearEnd, lastFrame, end] = await expansionFrames()
      await activeTab(label)
      assert.equal(start.color, 'rgb(94, 130, 177)')
      assert.equal(end.color, 'rgb(108, 147, 198)')
      assert.notEqual(middle.color, start.color)
      assert.notEqual(middle.color, end.color)
      for (const [i, target] of end.centers.entries()) {
        let previous = start.centers[i]
        assert.ok(Math.abs(previous - 196.5) < .02, 'expansion starts at the center')
        for (const frame of [middle, late, nearEnd, lastFrame, end]) {
          const current = frame.centers[i]
          assert.ok(Math.abs(current - target) <= Math.abs(previous - target) + .01, 'icon moves toward its slot')
          assert.ok(target < 196.5 ? current >= target - .01 : current <= target + .01, 'icon stays within its final slot center')
          previous = current
        }
        assert.ok(Math.abs(nearEnd.centers[i] - target) < .02, 'icon is already approaching rest in the penultimate frame')
        assert.equal(lastFrame.centers[i], target, 'last animated and settled slot centers match')
      }
      assert.equal(await evaluate('history.state.overloadNavigation.index'), historyIndex)
      assert.equal(await evaluate('window.scrollY'), 64)
      assert.equal(await isCollapsed(), false, 'manual expansion waits for new scrolling')
      await scrollTo(100)
      await wait(isCollapsed, label + ' renewed down scroll')
      await scrollTo(70)
      await activeTab(label)
      await scrollTo(0)
    }
    await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 0 } })
    await navTo('홈'); await activeTab('홈'); await verifyWidth(320)
    const tuesday = () => evaluate('document.querySelector("button[aria-label^=\'2026-11-10\']").click()')
    await tuesday()
    assert.match(await body(), /11\.10 화요일 - 휴식/)
    assert.doesNotMatch(await body(), /당일 배정 확인 불가|확인할 수 있는 계획 없음/)

    await navTo('루틴')
    assert.equal(await evaluate('document.querySelector("[data-mode=active] svg[data-glyph=check]").closest("[data-mode]").textContent'), '진행중')
    await preset(2); await verifyWidth(393); await verifyWidth(320)
    assert.ok(await evaluate(`(() => {
      const status = document.querySelector('[aria-label^="2번 주간 일정으로"]')
      const title = status.parentElement
      const rotation = document.querySelector('[aria-label="자동 순환"]')
      const icon = getComputedStyle(rotation)
      return title.firstElementChild.textContent === '주간 루틴 일정' &&
        status.getBoundingClientRect().right === title.getBoundingClientRect().right &&
        rotation.getBoundingClientRect().top > status.getBoundingClientRect().top &&
        icon.borderTopWidth === '0px' && icon.backgroundColor === 'rgba(0, 0, 0, 0)' &&
        rotation.getBoundingClientRect().width >= 44 &&
        status.querySelector('path').getAttribute('d') === 'M7 7h14m0 0-4-4m4 4-4 4M17 17H3m0 0 4-4m-4 4 4 4'
    })()`))
    const listFilter = '[data-dropdown-label="저장된 루틴 필터"]'
    assert.deepEqual((await dropdownOptions(evaluate, listFilter)).map(o => o.name), ['전체', '최신순', '오래된순', '이 일정 배정', '이 일정 미배정'])
    const firstRoutine = () => evaluate('document.querySelector("article button[aria-label$=\'상세\']").ariaLabel')
    await set(listFilter, 'newest'); assert.match(await firstRoutine(), /가벼운 러닝/)
    await set(listFilter, 'oldest'); assert.match(await firstRoutine(), /등과 팔/)
    await set(listFilter, 'assigned'); assert.equal(await evaluate('document.querySelectorAll("article").length'), 2)
    await set(listFilter, 'all')
    await click('세로 일정 보기', 'ariaLabel')
    for (const width of [320, 393]) {
      await verifyWidth(width)
      assert.ok(await evaluate(`(() => {
        const rows = [...document.querySelectorAll('[aria-label="세로 주간 일정"] button')].filter(row => row.querySelector('img'))
        return rows.length > 0 && rows.every(row => {
          const [date, day, info, counts] = row.children
          const { columnGap, paddingLeft, borderLeftWidth } = getComputedStyle(row)
          return row.children.length === 4 &&
            Math.abs(date.getBoundingClientRect().left - row.getBoundingClientRect().left - parseFloat(paddingLeft) - parseFloat(borderLeftWidth)) < .5 &&
            date.getBoundingClientRect().width === 20 && day.getBoundingClientRect().left > date.getBoundingClientRect().right &&
            Math.abs(info.getBoundingClientRect().left - day.getBoundingClientRect().right - parseFloat(columnGap)) < .5 &&
            info.getBoundingClientRect().right <= counts.getBoundingClientRect().left &&
            getComputedStyle(info).textOverflow === 'ellipsis' && row.getBoundingClientRect().height === 44
        })
      })()`))
    }
    await click('가로 일정 보기', 'ariaLabel')
    assert.equal(await evaluate('document.querySelectorAll("[aria-label=\'가로 주간 일정\'] button").length'), 7)
    await click('세로 일정 보기', 'ariaLabel')
    assert.match(await body(), /전환/)
    assert.match(await body(), /1 기본 훈련 주간 · 월·수·금/)
    assert.match(await body(), /2 하체 중심.* · 화/)
    await navTo('홈')
    assert.match(await evaluate('document.querySelector("[aria-label=홈] h2").innerText'), /상체 푸시/)
    const weekCard = '[aria-label="이번 주 일정"]'
    const todayDate = weekCard + ' button[aria-current="date"]'
    const otherDate = weekCard + ' button[aria-pressed]:not([aria-current])'
    const dateDetail = () => evaluate(`document.querySelector('${weekCard} > p').textContent`)
    const dateCapsules = () => evaluate(`[...document.querySelectorAll('${weekCard} button[aria-pressed]')].flatMap(button => {
      const capsule = getComputedStyle(button, '::after')
      return capsule.content === 'none' ? [] : [[button.ariaCurrent === 'date', capsule.borderTopWidth, capsule.borderTopColor, capsule.borderTopLeftRadius]]
    })`)
    const dateInk = selector => evaluate(`[...document.querySelector(${JSON.stringify(selector)}).children].map(text => getComputedStyle(text).color)`)
    const dateNumberOpacity = selector => evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector + ' > small')})).opacity`)
    const todayFill = () => evaluate(`(() => {
      const button = document.querySelector('${todayDate}')
      return [getComputedStyle(button).backgroundColor, getComputedStyle(button, '::after').backgroundColor]
    })()`)
    const blueDate = 'rgb(108, 147, 198)'
    const activeTodayInk = [blueDate, 'rgb(240, 241, 244)', 'rgb(240, 241, 244)']
    const inactiveTodayInk = [blueDate, 'rgb(169, 173, 183)', 'rgb(169, 173, 183)']
    const selectedCapsule = ['2px', blueDate, '999px']
    const mutedCapsule = ['1px', 'rgb(53, 57, 65)', '999px']
    const unselectedCapsule = ['1px', 'rgba(0, 0, 0, 0)', '999px']
    const todayIndex = await evaluate(`Array.from(document.querySelectorAll('${weekCard} button[aria-pressed]')).findIndex(button => button.ariaCurrent === 'date')`)
    const otherIndex = todayIndex === 0 ? 1 : 0
    const expectedCapsules = selected => Array.from({ length: 7 }, (_, i) => [
      i === todayIndex, ...(i === selected ? selectedCapsule : i === todayIndex ? mutedCapsule : unselectedCapsule),
    ])
    const waitForDate = selector => wait(() => evaluate(
      `document.querySelector(${JSON.stringify(selector)})?.ariaPressed === 'true'`), 'selected home date')
    const pressWeekDate = async selector => {
      const point = await evaluate(`(() => {
        const target = document.querySelector(${JSON.stringify(selector)})
        target.scrollIntoView({ block: 'center' })
        const bounds = target.getBoundingClientRect()
        return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
      })()`)
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
    }
    const savedDateIndex = await evaluate(`[...document.querySelectorAll('${weekCard} button[aria-pressed]')].findIndex(button => button.ariaPressed === 'true')`)
    assert.ok(savedDateIndex >= 0)
    assert.deepEqual(await dateCapsules(), expectedCapsules(savedDateIndex))
    await pressWeekDate(todayDate)
    await waitForDate(todayDate)
    assert.deepEqual(await dateCapsules(), expectedCapsules(todayIndex))
    const todayDetail = await dateDetail()
    assert.deepEqual(await dateInk(todayDate), activeTodayInk)
    assert.equal(await dateNumberOpacity(todayDate), '1')
    assert.deepEqual(await todayFill(), ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'])
    await pressWeekDate(otherDate)
    await waitForDate(otherDate)
    assert.deepEqual(await dateCapsules(), expectedCapsules(otherIndex))
    assert.deepEqual(await dateInk(todayDate), inactiveTodayInk)
    assert.equal(await dateNumberOpacity(todayDate), '0.9')
    assert.equal((await dateInk(otherDate))[0], blueDate)
    assert.equal(await dateNumberOpacity(otherDate), '1')
    const otherDetail = await dateDetail()
    assert.notEqual(otherDetail, todayDetail)
    await pressWeekDate(weekCard + ' h2')
    assert.deepEqual(await dateCapsules(), expectedCapsules(otherIndex))
    assert.deepEqual(await dateInk(todayDate), activeTodayInk)
    assert.equal(await dateNumberOpacity(todayDate), '1')
    assert.equal(await dateDetail(), otherDetail, 'leaving the date grid retains the selected date and its content')
    assert.equal(await evaluate(`document.querySelector('${otherDate}').ariaPressed`), 'true')
    await pressWeekDate(todayDate)
    await waitForDate(todayDate)
    assert.deepEqual(await dateCapsules(), expectedCapsules(todayIndex))
    assert.equal(await dateDetail(), todayDetail)
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    const keyboardDate = otherDate + ':focus-visible'
    assert.equal((await dateInk(keyboardDate))[0], blueDate)
    assert.deepEqual(await dateInk(todayDate), inactiveTodayInk)
    assert.equal(await dateNumberOpacity(todayDate), '0.9')
    assert.equal(await dateDetail(), todayDetail)
    await pressWeekDate(todayDate)
    await evaluate('window.scrollTo(0, 0)')
    const weekTop = () => evaluate(`document.querySelector('[aria-label="이번 주 일정"]').getBoundingClientRect().top + scrollY`)
    const triggerLayout = () => evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(chooserTrigger)})
      const title = document.createRange()
      title.selectNodeContents(button.querySelector('span > span'))
      const bounds = element => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return [x, y + scrollY, width, height]
      }
      return { button: bounds(button), title: bounds(title), icon: bounds(button.querySelector('svg')),
        padding: getComputedStyle(button.firstElementChild).padding }
    })()`)
    const weekBeforeOpen = await weekTop()
    const closedTrigger = await triggerLayout()
    const verticalCenter = ([, y, , height]) => y + height / 2
    assert(Math.abs(verticalCenter(closedTrigger.title) - verticalCenter(closedTrigger.button)) <= 0.5)
    assert.equal(verticalCenter(closedTrigger.icon), verticalCenter(closedTrigger.button))
    assert.equal(await evaluate(`(() => {
      const card = document.querySelector('[aria-label="이번 주 일정"]')
      const { top, bottom } = card.getBoundingClientRect()
      return !card.textContent.includes('주간 일정 관리') &&
        card.firstElementChild.getBoundingClientRect().top - top === bottom - card.lastElementChild.getBoundingClientRect().bottom
    })()`), true, 'weekly card remains compact and symmetrical')
    for (const expanded of ['true', 'false', 'true']) {
      await click('오늘만 다른 루틴 선택', 'textContent', chooserTrigger)
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(chooserTrigger)}).ariaExpanded`), expanded)
      assert.deepEqual(await triggerLayout(), closedTrigger)
      assert.equal(await weekTop(), weekBeforeOpen)
    }
    assert.equal(await evaluate(`(() => {
      const trigger = document.querySelector(${JSON.stringify(chooserTrigger)}).getBoundingClientRect()
      const panel = document.querySelector(${JSON.stringify(chooserPanel)}).getBoundingClientRect()
      const side = document.querySelector(${JSON.stringify(chooserPanel)}).dataset.placement
      return trigger.left === panel.left && trigger.right === panel.right && (side === 'above' ? trigger.top === panel.bottom : trigger.bottom === panel.top)
    })()`), true, 'home trigger and overlay share a joined edge')
    const activeFilter = () => evaluate('document.querySelector("[aria-label=\'루틴 일정 필터\'] [aria-pressed=true]").textContent')
    const homeTitle = () => evaluate('document.querySelector(\'[aria-label="오늘의 루틴"] h2\').textContent')
    const todayCardHeight = () => evaluate(`document.querySelector('[aria-label="오늘의 루틴"]').getBoundingClientRect().height`)
    const hasStart = () => evaluate('!!document.querySelector(\'[aria-label="홈"] [data-click-action="start"]:not(:disabled)\')')
    const chooserOpen = () => evaluate(`document.querySelector(${JSON.stringify(chooserTrigger)}).ariaExpanded === 'true'`)
    const weekText = () => evaluate('document.querySelector(\'[aria-label="이번 주 일정"]\').textContent')
    const openChooser = () => click('오늘만 다른 루틴 선택', 'textContent', chooserTrigger)
    assert.equal(await activeFilter(), '1')
    const filterGroup = '[aria-label="루틴 일정 필터"]'
    const filterButtons = filterGroup + ' button'
    const tagAppearance = selector => evaluate(`(() => {
      const group = document.querySelector(${JSON.stringify(selector)})
      const state = pressed => {
        const pill = group.querySelector('button[aria-pressed="' + pressed + '"] span')
        const style = getComputedStyle(pill)
        return [pill.getBoundingClientRect().height, style.borderRadius, style.backgroundColor,
          style.border, style.color, style.fontSize, style.fontWeight, style.paddingInline, style.lineHeight,
          getComputedStyle(pill.parentElement).alignItems, getComputedStyle(pill.parentElement).backgroundColor]
      }
      return { gap: getComputedStyle(group).gap, selected: state(true), unselected: state(false) }
    })()`)
    assert.deepEqual(await evaluate(`[...document.querySelectorAll(${JSON.stringify(filterButtons)})].map(b => b.textContent)`), ['전체', '미배정', '1', '2', '3', '휴식'])
    assert.equal(await evaluate(`[...document.querySelectorAll(${JSON.stringify(filterButtons)})].every(button => {
      const rect = button.getBoundingClientRect()
      const pill = button.firstElementChild.getBoundingClientRect()
      return rect.width >= 53 && rect.height === 44 && pill.width === rect.width && pill.height === 36
    })`), true, 'home uses the shared content width, touch target and visual pill')
    const homeTagAppearance = await tagAppearance(filterGroup)
    assert.equal(await evaluate(`!!document.querySelector(${JSON.stringify(chooserPanel + ' input[type=search]')})`), false)
    const optionNames = () => evaluate(`[...document.querySelectorAll(${JSON.stringify(chooserRows + ' strong')})].map(e => e.textContent)`)
    const routineNames = async () => (await optionNames()).filter(name => name !== '휴식')
    assert.equal((await optionNames())[0], '휴식')
    assert.equal((await routineNames()).length, 1)
    const originalTitle = await homeTitle()
    const originalHeight = await todayCardHeight()
    assert(originalHeight >= 176)
    const plannedWeek = await weekText()
    assert.equal(await hasStart(), true)
    const filterRest = () => click('휴식', 'textContent', filterButtons)
    const chooseRest = () => click('휴식', 'textContent', chooserRows + ' strong')
    await filterRest()
    assert.equal(await chooserOpen(), true)
    assert.equal(await homeTitle(), originalTitle)
    assert.equal(await hasStart(), true)
    assert.deepEqual(await optionNames(), ['휴식'])
    assert.match(await body(), /오늘은 운동하지 않고 쉬어가요\./)
    await chooseRest()
    assert.equal(await chooserOpen(), false)
    assert.equal(await homeTitle(), '오늘은 쉬어가는 날')
    assert.equal(await hasStart(), false)
    assert.equal(await evaluate(`document.querySelector('[aria-label="오늘의 루틴"] p').textContent`), '정해진 휴식일이에요. 다른 루틴을 선택할 수 있어요.')
    assert.equal(await evaluate(`(() => {
      const card = document.querySelector('[aria-label="오늘의 루틴"]')
      const { top, bottom } = card.getBoundingClientRect()
      const first = card.firstElementChild.getBoundingClientRect()
      const last = card.querySelector('p').getBoundingClientRect()
      return bottom - top < 176 && Math.abs((first.top - top) - (bottom - last.bottom)) <= 1
    })()`), true, 'the home panel still exposes the selected date')
    assert.equal(await weekText(), plannedWeek)
    await openChooser()
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(chooserRows)}).ariaPressed`), 'true')
    await click('오늘의 원래 일정으로')
    assert.equal(await homeTitle(), originalTitle)
    assert.equal(await todayCardHeight(), originalHeight)
    assert.equal(await hasStart(), true)
    assert.equal(await weekText(), plannedWeek)
    await chooseRest()
    await openChooser()
    await click('미배정')
    assert.deepEqual(await routineNames(), ['등과 팔 중심 회복 루틴'])
    await click('전체')
    assert.match(await body(), /가벼운 러닝\s*다른 일정 배정/)
    const optionFonts = selector => evaluate(`(() => {
      const row = document.querySelector(${JSON.stringify(selector)})
      return ['strong', 'small'].map(tag => {
        const { fontSize, fontWeight } = getComputedStyle(row.querySelector(tag))
        return [fontSize, fontWeight]
      })
    })()`)
    const homeOptionFonts = await optionFonts(chooserRows)
    assert.equal(await evaluate(`(() => {
      const panel = document.querySelector(${JSON.stringify(chooserPanel)})
      const list = panel.querySelector('[aria-label="선택할 루틴"]')
      const filters = panel.querySelector(${JSON.stringify(filterGroup)})
      return getComputedStyle(panel).overflowY === 'hidden' && getComputedStyle(list).overflowY === 'auto' &&
        getComputedStyle(list).overscrollBehaviorY === 'contain' && !list.contains(filters)
    })()`), true, 'the home scroll region keeps the filters above the list')
    await click('3')
    assert.match(await body(), /가벼운 러닝/)
    assert.equal(await homeTitle(), '오늘은 쉬어가는 날')
    await click('가벼운 러닝', 'title', chooserRows + ' strong')
    assert.equal(await chooserOpen(), false)
    assert.equal(await homeTitle(), '가벼운 러닝')
    assert.equal(await hasStart(), true)
    await navTo('루틴'); await click('2번 주간 일정으로 즉시 전환', 'ariaLabel')
    await wait(async () => (await body()).includes('진행중'), 'manual activation')
    await navTo('홈'); await click('오늘만 다른 루틴 선택', 'textContent', chooserTrigger)
    assert.equal(await activeFilter(), '2')
    await tuesday()
    assert.match(await body(), /11\.10 화요일 - 휴식/)
    await click('오늘의 원래 일정으로')
    assert.match(await evaluate('document.querySelector("[aria-label=홈] h2").innerText'), /하체 집중/)
    await navTo('루틴'); await click('자동 순환', 'ariaLabel')
    await wait(() => evaluate('document.querySelector("button[aria-label=\'자동 순환\']").getAttribute("aria-pressed") === "true"'), 'rotation enabled')
    assert.equal(await evaluate('document.querySelector("[aria-label=\'보기 · 조회 전용\']").textContent'), '보기')
    assert.equal(await evaluate('document.querySelector("[aria-label=\'보기 · 조회 전용\'] svg circle") !== null'), true)
    assert.equal(await evaluate('document.querySelector("[aria-label$=\'즉시 전환\']") === null'), true)
    await menu(); await click('주간 일정 전체 편집'); await verifyWidth(320)
    assert.ok(await evaluate(`(() => { const page = document.querySelector('[aria-label="주간 일정 전체 편집"]'); const help = page.querySelector('#preset-order-help'); return page.querySelector('header h1').textContent === '주간 일정 전체 편집' && !!page.querySelector('header button[aria-label="루틴으로"]') && page.querySelector('strong').textContent === '항상 1번 일정부터 시작해요.' && !!help.querySelector('[data-feedback-icon=info]') && help.nextElementSibling.textContent.includes('변경사항 저장'); })()`))
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="변경사항 저장").disabled'), true)
    await click(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="제외").ariaLabel'), 'ariaLabel')
    assert.match(await body(), /2개 이상 필요/)
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="변경사항 저장").disabled'), true)
    await click('루틴으로', 'ariaLabel'); await audit('순환 설정 변경 폐기', 'destructive'); await click('버리기', 'textContent', 'dialog[open] button')

    await menu()
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="현재 일정 삭제").disabled'), true)
    await menu()
    await click('빈 프리셋 추가', 'ariaLabel')
    await wait(() => evaluate('!document.querySelector("[aria-label=\'빈 프리셋 추가\']")'), 'four presets')
    await preset(2)
    await menu(); await click('주간 일정 전체 편집')
    const originalOrder = await rowIds()
    for (const width of [320, 393, 1280]) {
      await verifyWidth(width)
      assert.ok(await evaluate(`[...document.querySelectorAll('[data-preset-row]')].every(row => {
        const [badge, info, actions] = [...row.children].map(e=>e.getBoundingClientRect())
        return badge.width === 32 && badge.height === 32 &&
          Math.abs((badge.top + badge.bottom) / 2 - (info.top + info.bottom) / 2) < 1 &&
          info.left - badge.right >= 9 && info.right <= actions.left
      })`))
    }
    await verifyWidth(393)
    const beforeMouse = await rowTops()
    assert.equal(await evaluate('[...document.querySelectorAll("[data-preset-row] button")].some(b=>b.querySelector("[data-glyph=up],[data-glyph=down]"))'), false)
    await drag(0, 2)
    assert.deepEqual(await rowIds(), originalOrder, 'drag cannot cross groups')
    await drag(0, 1, { during: verifyLiveMove(0, 1, originalOrder, beforeMouse), cancel: true })
    assert.deepEqual(await rowIds(), originalOrder, 'Escape cancels live move')
    assert.deepEqual(await rowTops(), beforeMouse)
    await drag(0, 1, { during: verifyLiveMove(0, 1, originalOrder, beforeMouse) })
    assert.deepEqual(await rowIds(), [originalOrder[1], originalOrder[0], ...originalOrder.slice(2)])
    await click('취소'); await click('버리기', 'textContent', 'dialog[open] button')
    await menu(); await click('주간 일정 전체 편집'); await verifyWidth(393)
    assert.deepEqual(await rowIds(), originalOrder, 'cancel preserves saved order')
    await drag(2, 3, { touch: true, during: verifyLiveMove(2, 3, originalOrder, await rowTops()) })
    const touchOrder = [...originalOrder.slice(0, 2), originalOrder[3], originalOrder[2]]
    assert.deepEqual(await rowIds(), touchOrder)
    const beforeTouchCancel = await rowTops()
    await drag(3, 2, { touch: true, cancel: true, during: verifyLiveMove(3, 2, touchOrder, beforeTouchCancel) })
    assert.deepEqual(await rowIds(), touchOrder, 'touch cancellation preserves earlier draft moves')
    assert.deepEqual(await rowTops(), beforeTouchCancel)
    await evaluate('document.querySelector("[data-preset-row] [aria-describedby=preset-order-help]").focus()')
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 })
    assert.deepEqual(await rowIds(), [originalOrder[1], originalOrder[0], originalOrder[3], originalOrder[2]])
    await click('변경사항 저장')
    await wait(async () => (await body()).includes('진행중'), 'first included preset reapplied after reorder')
    await click('자동 순환', 'ariaLabel')
    await wait(() => evaluate('document.querySelector("button[aria-label=\'자동 순환\']").getAttribute("aria-pressed") === "false"'), 'rotation disabled')
    assert.match(await body(), /진행중/)
    await click('주간 일정 편집')
    await set('[data-dropdown-label="수요일 루틴"]', '')
    const presetSelector = '[data-dropdown-label="편집할 주간 일정"]'
    const beforeSwitch = await evaluate('document.querySelector(' + JSON.stringify(presetSelector) + ').dataset.value')
    const nextPreset = (await dropdownOptions(evaluate, presetSelector)).find(option => !option.selected).id
    await set(presetSelector, nextPreset)
    await click('취소', 'textContent', 'dialog[open] button')
    assert.equal(await evaluate('document.querySelector(' + JSON.stringify(presetSelector) + ').dataset.value'), beforeSwitch)
    assert.equal(await evaluate('document.querySelector("[data-dropdown-label=\'수요일 루틴\']").dataset.value'), '')
    await set(presetSelector, nextPreset)
    await click('버리기', 'textContent', 'dialog[open] button')
    await wait(() => evaluate('document.querySelector(' + JSON.stringify(presetSelector) + ').dataset.value === ' + JSON.stringify(nextPreset)), 'confirmed preset switch')
    assert.equal(await evaluate('document.querySelector(' + JSON.stringify(presetSelector) + ').dataset.value'), nextPreset)
    await click('루틴으로', 'ariaLabel', editor + ' button')

    await set(scenario, 'empty')
    assert.match(await body(), /진행중/)
    assert.match(await body(), /저장된 루틴 0개/)
    await click('자동 순환', 'ariaLabel')
    await wait(async () => (await body()).includes('2개 이상 필요'), 'minimum rotation')
    await menu()
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="현재 일정 삭제").disabled'), true)
    await menu()
    const createdName = '시연용 새 루틴 ' + 'TEST'.repeat(12)
    await click('+ 새 루틴'); await set('input[placeholder="나의 루틴"]', createdName)
    await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').click()`)
    assert.deepEqual(await optionFonts('[role="listbox"][aria-label="루틴 태그"] [role="option"]'), homeOptionFonts)
    await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').click()`)
    await click('+ 웨이트 종목 추가')
    await wait(() => evaluate(`!!document.querySelector('[aria-label="표준 운동 목록"] button')`), 'routine picker opened')
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('[aria-label="표준 운동 목록"]')).maxHeight`), '218px')
    await wait(() => evaluate('document.querySelector("[aria-label=\'표준 운동 목록\'] button")?.click() || !!document.querySelector("[aria-label=\'웨이트 1\']")'), 'choose weight')
    await click('설정 중량', 'ariaLabel'); await click('직접 입력'); await set('dialog[open] input', '20'); await click('확인', 'textContent', 'dialog[open] button')
    await click('+ 유산소 종목 추가'); await click('달리기')
    await click('러닝머신', 'textContent', '[aria-label="표준 유산소 목록"] strong')
    await click('목표 시간 수정', 'ariaLabel', '[aria-label="유산소 1"] button')
    await click('목표 시간 (분)', 'ariaLabel', '[aria-label="유산소 1"] button')
    await click('직접 입력', 'textContent', 'dialog[open] button')
    await set('dialog[open] input', '20')
    await click('확인', 'textContent', 'dialog[open] button')
    await click('시간 적용')
    await click('추가 목표 설정', 'textContent', '[aria-label="유산소 1"] summary')
    for (const [label,value] of [['목표 거리 수정','2.5'],['목표 속도 (km/h)','8'],['목표 경사도 (%)','0']]) {
      await click(label, 'ariaLabel', '[aria-label="유산소 1"] button')
      await click('직접 입력', 'textContent', 'dialog[open] button')
      await set('dialog[open] input', value)
      await click('확인', 'textContent', 'dialog[open] button')
    }
    await click('추가 목표 설정', 'textContent', '[aria-label="유산소 1"] summary')
    await set(fault, 'network'); await click('루틴 생성')
    await wait(async () => (await body()).includes('연결이 끊겼어요'), 'routine creation failure')
    assert.equal(await evaluate(`document.querySelector('form[aria-label="루틴 생성"] input[placeholder="나의 루틴"]').value`),createdName)
    assert.doesNotMatch(await body(), /루틴 생성 완료/)
    await click('저장 결과 확인')
    await wait(async () => (await body()).includes('새 루틴을 주간 일정에 배정할까요?'), 'creation confirmation after retry')
    await click('배정하기', 'textContent', 'dialog[open] button')
    const monday = '[data-dropdown-label="월요일 루틴"]'
    const creationOptions = await dropdownOptions(evaluate, monday)
    assert.equal(creationOptions[0].name, '새 루틴 · ' + createdName)
    assert.equal(await evaluate('document.querySelector("[data-dropdown-label=\'월요일 루틴\']").dataset.value'), '')
    const createdId = creationOptions[0].id
    await set('[data-dropdown-label="월요일 루틴"]', createdId)
    await set('[data-dropdown-label="수요일 루틴"]', createdId)
    await click('배정 유무'); await click('배정 미완료')
    assert.equal(await evaluate('document.querySelector("[data-dropdown-label=\'수요일 루틴\']").dataset.value'), createdId)
    await set(fault, 'network'); await saveSchedule()
    await wait(async () => (await body()).includes('연결이 끊겼어요'), 'network error')
    assert.equal(await evaluate('document.querySelector("[data-dropdown-label=\'월요일 루틴\']").dataset.value'), createdId)
    await set(fault, 'conflict'); await saveSchedule()
    await wait(async () => (await body()).includes('버전이 달라졌어요'), 'version conflict')
    await verifyWidth(393); await verifyWidth(320)
    await click('루틴으로', 'ariaLabel', editor + ' button')
    await click('취소', 'textContent', 'dialog[open] button')
    assert.equal(await evaluate('!!document.querySelector(' + JSON.stringify(editor) + ')'), true)
    await click('최신 일정 확인')
    await click('버리기', 'textContent', 'dialog[open] button')
    await wait(() => evaluate('!document.querySelector("dialog[open]") && document.querySelector("[data-dropdown-label=\'월요일 루틴\']").dataset.value === ""'), 'latest schedule reopened')
    assert.equal(await evaluate('document.querySelector("[data-dropdown-label=\'월요일 루틴\']").dataset.value'), '')
    await set('[data-dropdown-label="수요일 루틴"]', createdId); await saveSchedule()
    await wait(async () => (await body()).includes('주간 일정 편집') && !(await evaluate('!!document.querySelector(' + JSON.stringify(editor) + ')')), 'schedule saved')
    await click('주간 일정 편집')
    assert.equal((await dropdownOptions(evaluate, monday)).some(option => option.name === '새 루틴 · ' + createdName), false)
    await click('루틴으로', 'ariaLabel', editor + ' button')
    await navTo('홈')
    assert.match(await evaluate('document.querySelector("[aria-label=홈] h2").innerText'), /시연용 새 루틴/)
    await navTo('루틴'); await click(createdName + ' 상세', 'ariaLabel')
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('[aria-label="루틴 상세"] [aria-label="주간 일정 배정"] li')].map(row=>[...row.children].map(cell=>cell.textContent))`),[['1','기본 훈련 주간','수']])
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('[aria-label="루틴 상세"] [aria-label="유산소 1"] dd')].map(cell=>cell.textContent.trim())`),['20:00','2.5 km','8.0 km/h','0.0%'])
    if (focus === 'weekly') {
      assert.deepEqual(apiRequests, [])
      assert.deepEqual(errors, [])
      return
    }
    await click('편집'); await set('input[placeholder="나의 루틴"]', '시연용 수정 루틴')
    await set(fault, 'network'); await click('변경 사항 저장')
    await wait(async () => (await body()).includes('연결이 끊겼어요'), 'routine save failure')
    assert.equal(await evaluate(`document.querySelector('form[aria-label="루틴 편집"] input[placeholder="나의 루틴"]').value`), '시연용 수정 루틴')
    await click('저장 결과 확인')
    await wait(async () => (await body()).includes('시연용 수정 루틴'), 'routine edited')
    assert.doesNotMatch(await body(), /루틴 생성 완료/)

    await set(scenario, 'normal')
    await click('빈 프리셋 추가', 'ariaLabel')
    await wait(async () => !(await evaluate('!!document.querySelector("button[aria-label=\'빈 프리셋 추가\']")')), 'four presets maximum')
    await send('Emulation.setDeviceMetricsOverride', {width:393,height:400,deviceScaleFactor:1,mobile:true})
    await menu(); await click('주간 일정 이름 변경')
    assert.equal(await evaluate(`document.activeElement.matches('dialog [data-dialog-heading]')`),true,'rename waits for the user to focus the input')
    assert.ok(await evaluate('document.documentElement.scrollHeight > innerHeight'),'fixture has a scrollable background')
    const renamePageScroll = await evaluate('scrollY')
    await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:4,y:200,deltaY:210,deltaX:0})
    await new Promise(r=>setTimeout(r,230))
    assert.equal(await evaluate('scrollY'),renamePageScroll,'modal backdrop does not scroll the document')
    await verifyWidth(393)
    await set('dialog input[name="name"]', '테스트 일정 이름'); await click('이름 저장')
    await wait(async () => (await body()).includes('테스트 일정 이름') && !await evaluate('!!document.querySelector("dialog[open]")'), 'renamed')
    await menu(); await click('현재 일정 삭제'); await audit('주간 일정 삭제', 'destructive'); await click('삭제', 'textContent', 'dialog[open] button')
    await wait(() => evaluate('!!document.querySelector("button[aria-label=\'빈 프리셋 추가\']")'), 'preset deleted')
    await click('상체 푸시 + 러닝 상세', 'ariaLabel')
    await click('루틴 삭제'); await click('취소', 'textContent', 'dialog[open] button')
    assert.match(await body(), /루틴 상세/)
    await click('루틴 삭제'); await click('삭제', 'textContent', 'dialog[open] button')
    await wait(() => evaluate('!document.querySelector("dialog[open]") && !document.querySelector("button[aria-label=\'상체 푸시 + 러닝 상세\']")'), 'routine deleted')
    await preset(2)
    assert.doesNotMatch(await body(), /루틴 확인 필요/)
    await navTo('홈')
    await evaluate('document.querySelector("button[aria-label^=\'2026-11-09\']").click()')
    assert.match(await body(), /11\.09 월요일 - 상체 푸시 \+ 러닝/)
    assert.match(await evaluate('document.querySelector("[aria-label=홈] [data-session-id]").innerText'), /상체 푸시/)
    await set(scenario, 'active'); await click('일반 보기')
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="운동 시작").disabled'), true)
    await navTo('루틴')
    assert.match(await body(), /조회 전용/)
    assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="+ 새 루틴").disabled'), true)
    await click('상체 푸시 + 러닝 상세', 'ariaLabel')
    assert.equal(await evaluate(`[...document.querySelectorAll('[aria-label="루틴 상세"] button')].find(b=>b.textContent.trim()==="루틴 삭제").disabled`), true)
    await click('루틴 목록으로', 'ariaLabel')
    await set(scenario, 'completed')
    assert.match(await body(), /디로딩 완료 당일/)
    await set(scenario, 'unassigned')
    assert.match(await body(), /주간 일정 미배정/)
    assert.equal(await hasStart(), false)
    await set(scenario, 'read-error'); await navTo('홈')
    assert.match(await body(), /TODAY'S ROUTINE[^]*불러오지 못했어요/)
    await click('다시 시도')
    assert.match(await body(), /TODAY'S ROUTINE/)
    assert.doesNotMatch(await body(), /불러오지 못했어요/)

    await send('Page.navigate', { url: origin + '/routine-preview?tab=settings' })
    const settingsPage = 'section[aria-label="설정"]'
    const settingsItem = 'button[aria-labelledby][aria-describedby]'
    await wait(() => evaluate(`!!document.querySelector('${settingsPage}')`), 'full settings')
    assert.equal(await evaluate(`document.querySelectorAll('${settingsPage} h1, ${settingsPage} h2').length`), 0)
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${settingsPage} button strong, ${settingsPage} summary strong')].map(e => e.textContent)`),
      ['내 계정', '세트 사이 휴식', '휴식 타이머 알림', '편의 기능', '운동 종목 보기', '디로딩 설정', '앱 설치',
        '루틴 가져오기', '루틴 내보내기', '전체 운동 데이터 초기화', '회원 탈퇴'])
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${settingsPage} button:disabled strong')].map(e => e.textContent)`),
      ['루틴 가져오기', '루틴 내보내기', '전체 운동 데이터 초기화', '회원 탈퇴'])
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('nav[aria-label="기본 탐색"] button')].map(e => e.ariaLabel)`),
      ['홈', '루틴', '기록', '설정'])
    for (const width of [320, 393]) {
      await verifyWidth(width)
      assert.ok(await evaluate(`(() => {
        window.scrollTo(0, document.documentElement.scrollHeight)
        const last = document.querySelector('${settingsPage} > button')
        return window.scrollY > 0 && last.textContent === '로그아웃' &&
          last.getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top
      })()`))
    }
    await click('로그아웃')
    assert.equal(await evaluate('document.querySelector("dialog[open][data-message-tone=warning] button.warning-action").disabled'), true)
    await audit('설정 Preview 로그아웃', 'warning')
    await click('취소')
    await click('앱 설치', 'textContent', settingsPage + ' button strong')
    assert.match(await body(), /홈 화면에 앱 추가/)
    const installationSurface = () => evaluate(`(() => {
      const card = document.querySelector('${settingsPage} [aria-label="앱 관리"]')
      const workout = card.previousElementSibling, routine = card.nextElementSibling, css = getComputedStyle(card)
      return [css.borderRadius, css.padding, css.marginBlock, card.offsetTop - workout.offsetTop - workout.offsetHeight,
        routine.offsetTop - card.offsetTop - card.offsetHeight]
    })()`)
    assert.deepEqual(await installationSurface(), ['5px', '0px 12px', '0px', 16, 16])
    await click('닫기', 'ariaLabel', 'dialog button')
    assert.deepEqual(await installationSurface(), ['5px', '0px 12px', '0px', 16, 16])
    await click('내 계정', 'ariaLabel', settingsPage + ' button')
    assert.match(await body(), /이메일 변경/)
    const accountPage = 'section[aria-label="계정 설정"]'
    for (const width of [320, 375, 393, 430, 1280]) {
      await verifyWidth(width)
      assert.ok(await evaluate(`(() => {
        const account = document.querySelector('${accountPage}')
        const bounds = account.getBoundingClientRect()
        return bounds.left >= 0 && bounds.right <= innerWidth &&
          [...account.querySelectorAll('.app-card')].every(card => card.scrollWidth <= card.clientWidth && getComputedStyle(card).borderRadius === '5px')
      })()`), 'account detail fits ' + width)
    }
    assert.match(await body(), /이메일 로그인.*연결됨.*Google 로그인.*미연결/s)
    await set('main label select', 'both')
    assert.match(await body(), /이메일 로그인.*연결됨.*Google 로그인.*연결됨/s)
    await set('main label select', 'email')
    await click('로그인된 기기 관리', 'ariaLabel', accountPage + ' button')
    const devicesPage = 'section[aria-label="로그인된 기기"]'
    const devicesMode = devicesPage + ' select'
    assert.match(await body(), /검토용 예시.*이 기기.*iOS · 휴대전화.*다른 기기 2대.*모두 로그아웃.*iPadOS · 태블릿.*macOS · 컴퓨터/s)
    for (const width of [320, 375, 393, 430, 1280]) {
      await verifyWidth(width)
      assert.ok(await evaluate(`[...document.querySelectorAll('${devicesPage} .app-card')].every(card => card.scrollWidth <= card.clientWidth && getComputedStyle(card).borderRadius === '5px')`),
        'devices detail fits ' + width)
      assert.deepEqual(await evaluate(`(() => {
        const page = document.querySelector('${devicesPage}')
        const names = [...page.querySelectorAll('h3')]
        return [...page.querySelectorAll('.app-card')].map(card => getComputedStyle(card).padding)
          .concat(names.map(name => name.getClientRects().length && name.offsetHeight <= 24))
      })()`), ['2px 12px', '2px 12px', true, true, true])
    }
    await set(devicesMode, 'here')
    assert.match(await body(), /iOS · 휴대전화\s*운동 중/)
    await set(devicesMode, 'elsewhere')
    assert.match(await body(), /다른 기기에서 운동 중이라 보기만 할 수 있어요.*iPadOS · 태블릿\s*운동 중/s)
    await click('iPadOS · 태블릿 로그아웃', 'ariaLabel', devicesPage + ' button')
    assert.match(await body(), /로그아웃 확인.*iPadOS · 태블릿.*운동 진행 중인 기기가 포함되어 있어요/s)
    await audit('지정 기기 로그아웃 시연', 'warning')
    await click('취소', 'textContent', 'dialog button')
    await click('모든 기기에서 로그아웃', 'textContent', devicesPage + ' button')
    assert.match(await body(), /이 기기도 로그아웃 대상에 포함돼요/)
    await audit('모든 기기 로그아웃 시연', 'warning')
    await click('시안 확인', 'textContent', 'dialog button')
    assert.match(await body(), /iPadOS · 태블릿.*macOS · 컴퓨터/s)
    await click('다른 기기 모두 로그아웃', 'ariaLabel', devicesPage + ' button')
    assert.match(await body(), /이 기기의 로그인 상태는 유지돼요/)
    await audit('다른 기기 로그아웃 시연', 'warning')
    await click('취소', 'textContent', 'dialog button')
    await set(devicesMode, 'only')
    assert.match(await body(), /다른 기기에 로그인되어 있지 않아요/)
    assert.equal(await evaluate(`[...document.querySelectorAll('${devicesPage} button')].some(b=>b.ariaLabel==='다른 기기 모두 로그아웃')`), false)
    for (const [mode, message] of [
      ['unknown', /현재 기기를 확인할 수 없어요/],
      ['empty', /로그인된 기기가 없어요/],
      ['loading', /로그인된 기기를 확인하고 있어요/],
      ['error', /로그인된 기기를 불러오지 못했어요/],
    ]) {
      await set(devicesMode, mode)
      assert.match(await body(), message)
    }
    await click('계정 설정으로', 'ariaLabel', devicesPage + ' button')
    await wait(() => evaluate(`Boolean(document.querySelector('${accountPage}'))`), 'account restored after devices')
    assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), '로그인된 기기 관리')
    await click('로그인된 기기 관리', 'ariaLabel', accountPage + ' button')
    await evaluate('history.back()')
    await wait(() => evaluate(`Boolean(document.querySelector('${accountPage}'))`), 'browser back restores account')
    await verifyWidth(393)
    await click('설정으로', 'ariaLabel')
    assert.equal(await evaluate('document.activeElement.querySelector("strong").textContent'), '내 계정')
    await click('세트 사이 휴식', 'textContent', settingsItem + ' strong')
    assert.match(await body(), /검토용 예시 휴식 시간이에요/)
    const restPage = 'section[aria-label="세트 사이 휴식"]'
    const restSeconds = restPage + ' button[aria-label="1~10회 휴식 (초)"]'
    const openRestInput = async () => {
      await click('1~10회 휴식 (초)', 'ariaLabel', restSeconds)
      await click('직접 입력', 'textContent', 'dialog[open] button')
    }
    const setRest = async value => {
      await openRestInput()
      await set('dialog[open] input', value)
      await click('확인', 'textContent', 'dialog[open] button')
    }
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${restPage} dt, ${restPage} dd strong')].map(e => e.textContent)`),
      ['1~10회', '03:00', '11~12회', '02:30', '13~15회', '02:00', '16회 이상', '01:30'])
    const cardAction = restPage + ' form button[data-button-size=compact]'
    assert.equal(await evaluate(`document.querySelectorAll('${restPage} header img[alt="OVERLOAD"]').length`), 0)
    assert.equal(await evaluate(`document.querySelectorAll('${restPage} header button').length`), 1)
    const actionStyle = () => evaluate(`(() => { const b = document.querySelector('${cardAction}'), r = b.getBoundingClientRect(), s = getComputedStyle(b);
      return [r.width,r.height,s.backgroundColor,s.borderColor,s.borderRadius,s.padding] })()`)
    const restSwitches = () => evaluate(`[...document.querySelectorAll('${restPage} [role=switch]')].map(e => e.getAttribute('aria-checked'))`)
    const openRows = () => evaluate(`[...document.querySelectorAll('${restPage} [data-settings-reveal][data-open=true]')].map(e => e.textContent)`)
    const uniformTime = restPage + ' [data-rest-field=uniform]'
    assert.match(await body(), /자동 휴식을 끄려면 0초로 설정해 주세요/)
    assert.deepEqual(await restSwitches(), ['false', 'true'])
    assert.equal((await openRows())[0], '저장된 시간 120초')
    await click('구간별 적용', 'ariaLabel', restPage + ' [role=switch]')
    await wait(async () => (await restSwitches()).join() === 'true,false', 'turning one off turns the other on')
    assert.deepEqual(await openRows(), ['모든 운동120초', '저장된 시간 180 · 150 · 120 · 90초'])
    const nearbyTimes = () => evaluate(`(() => { const rows = [...document.querySelectorAll('dialog[open] [aria-label$="선택값"] button')], i = rows.findIndex(e => e.getAttribute('aria-pressed') === 'true');
      return rows.slice(i - 2, i + 3).map(e => parseInt(e.textContent)) })()`)
    await click('모든 운동 휴식 (초)', 'ariaLabel', uniformTime)
    assert.deepEqual(await nearbyTimes(), [110, 115, 120, 125, 130])
    await click('직접 입력', 'textContent', 'dialog[open] button')
    await set('dialog[open] input', '123')
    await click('확인', 'textContent', 'dialog[open] button')
    await wait(() => evaluate(`document.querySelector('${uniformTime}').textContent === '123초'`), 'a typed time keeps its seconds')
    await click('모든 운동 휴식 (초)', 'ariaLabel', uniformTime)
    assert.deepEqual(await nearbyTimes(), [115, 120, 123, 125, 130])
    await click('직접 입력', 'textContent', 'dialog[open] button')
    await set('dialog[open] input', '0')
    await click('확인', 'textContent', 'dialog[open] button')
    await wait(() => evaluate(`document.querySelector('${uniformTime}').textContent === '0초'`), 'one time for every exercise')
    await click('구간별 적용', 'ariaLabel', restPage + ' [role=switch]')
    await wait(async () => (await restSwitches()).join() === 'false,true', 'the bands return')
    assert.equal((await openRows())[0], '저장된 시간 0초')
    // The prepared failure is used by the next save, so it is set after the switches have saved.
    await click('설정으로', 'ariaLabel', restPage + ' button')
    await navTo('루틴'); await set(fault, 'network'); await navTo('설정')
    await click('세트 사이 휴식', 'textContent', settingsItem + ' strong')
    const editStyle = await actionStyle()
    await click('편집', 'textContent', cardAction)
    assert.deepEqual(await actionStyle(), editStyle)
    assert.equal(await evaluate(`document.querySelector('${cardAction}').matches(':focus-visible')`), false)
    await evaluate(`document.querySelector('${restPage} [role=switch]').focus()`)
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    assert.equal(await evaluate(`document.activeElement === document.querySelector('${cardAction}') && getComputedStyle(document.activeElement).outlineStyle === 'solid'`), true)
    for (const width of [320, 375, 393, 430, 1280]) {
      await verifyWidth(width)
      const layout = await evaluate(`(() => {
        const page = document.querySelector('${restPage}'), rows = [...page.querySelectorAll('[data-rest-row]')];
        const firstRow = rows[0], headings = [...firstRow.previousElementSibling.children];
        const centers = headings.map(e => (e.getBoundingClientRect().left + e.getBoundingClientRect().right) / 2);
        const centered = rows.every(row => [...row.querySelectorAll('[data-rest-field]')].every((cell, column) => {
          const {left,right} = cell.getBoundingClientRect();
          return Math.abs((left+right)/2-centers[column]) < .5 && getComputedStyle(cell).textAlign === 'center';
        }));
        const geometry = cell => { const s = getComputedStyle(cell); return [s.height,s.border,s.borderRadius,s.fontSize,s.padding]; };
        const lastRow = rows.at(-1), lastBound = lastRow.querySelector('[data-rest-field="end"]'), lastBoundStyle = getComputedStyle(lastBound);
        const seconds = lastRow.querySelector('button[data-rest-field="seconds"]'), numericStyle = getComputedStyle(seconds);
        const remove = [...page.querySelectorAll('button[aria-label$="구간 삭제"]')];
        const save = page.querySelector('[type=submit]'), saveStyle = getComputedStyle(save);
        return {centered, labels:headings.map(e=>e.textContent), inputGeometry:[geometry(lastBound),geometry(seconds)],
          lastBound:[lastBound.textContent,lastBound.tagName,lastBound.tabIndex,lastBound.isContentEditable],
          passiveCursor:!['text', 'pointer'].includes(lastBoundStyle.cursor),
          mutedBound:lastBoundStyle.backgroundColor !== numericStyle.backgroundColor && lastBoundStyle.color !== numericStyle.color,
          startValues:rows.map(row=>{const cell=row.querySelector('[data-rest-field="start"]');return [cell.tagName,cell.textContent]}),
          wheelCount:page.querySelectorAll('[data-rest-row] button[aria-haspopup="dialog"]').length,
          deleteColumn:remove.every((e,i)=>!e.disabled && e.getBoundingClientRect().left >= rows[i].querySelector('[data-rest-field="seconds"]').getBoundingClientRect().right
            && Math.abs(e.getBoundingClientRect().left-remove[0].getBoundingClientRect().left)<.5),
          addEnabled:![...page.querySelectorAll('button')].find(e=>e.textContent==='+ 구간 추가').disabled,
          saveHeight:save.getBoundingClientRect().height, saveColors:[saveStyle.backgroundColor,saveStyle.color],
          labelGap:firstRow.firstElementChild.getBoundingClientRect().top-firstRow.previousElementSibling.getBoundingClientRect().bottom};
      })()`)
      assert.ok(layout.centered && layout.deleteColumn && layout.addEnabled, `column alignment at ${width}`)
      assert.deepEqual(layout.labels, ['시작 반복', '끝 반복', '휴식 (초)'])
      assert.deepEqual(layout.inputGeometry[0], layout.inputGeometry[1], `cell dimensions at ${width}`)
      assert.deepEqual(layout.lastBound, ['이상', 'SPAN', -1, false])
      assert.ok(layout.mutedBound && layout.passiveCursor, `inactive surface at ${width}`)
      assert.deepEqual(layout.startValues, [['SPAN','1'],['SPAN','11'],['SPAN','13'],['SPAN','16']])
      assert.equal(layout.wheelCount, 7)
      assert.equal(layout.saveHeight, 48)
      assert.deepEqual(layout.saveColors, ['rgb(37, 40, 46)', 'rgb(169, 173, 183)'])
      assert.ok(layout.labelGap <= 12)
    }
    await verifyWidth(393)
    const boundSelector = `${restPage} [data-rest-row] span[data-rest-field="end"]`
    const boundCenter = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(boundSelector)}).getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()`)
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...boundCenter, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...boundCenter, button: 'left', clickCount: 1 })
    assert.equal(await evaluate(`document.activeElement.matches('input, [contenteditable="true"]') || document.activeElement === document.querySelector(${JSON.stringify(boundSelector)})`), false)
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(boundSelector)}).textContent`), '이상')
    await openRestInput()
    await evaluate(`(() => {
      const viewport = window.visualViewport;
      Object.defineProperty(viewport, 'height', {configurable:true, value:innerHeight-280});
      viewport.dispatchEvent(new Event('resize'));
    })()`)
    await wait(() => evaluate(`!document.querySelector('${nav}') && !!document.querySelector(${JSON.stringify(restSeconds)})`), 'the keyboard keeps the edit open')
    await evaluate(`delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event('resize'))`)
    await wait(() => evaluate(`!document.querySelector('${nav}') && !!document.querySelector(${JSON.stringify(restSeconds)})`), 'a settings detail has no bottom menu')
    for (const invalid of ['', '-1', '2.5', '2147483648']) {
      await set('dialog[open] input', invalid)
      await click('확인', 'textContent', 'dialog[open] button')
      assert.match(await evaluate(`document.querySelector('dialog[open] [role="alert"]')?.textContent`), /0~3600초/)
    }
    await set('dialog[open] input', '185')
    await click('확인', 'textContent', 'dialog[open] button')
    await click('취소', 'textContent', cardAction)
    await click('취소', 'textContent', 'dialog[open] button')
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(restSeconds)}).textContent`), '185')
    await click('설정으로', 'ariaLabel', restPage + ' button')
    await click('취소', 'textContent', 'dialog[open] button')
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(restSeconds)}).textContent`), '185')
    await click('취소', 'textContent', cardAction)
    await click('버리기', 'textContent', 'dialog[open] button')
    await wait(() => evaluate(`document.querySelector('${restPage} dt')?.nextElementSibling.textContent.trim() === '03:00'`), 'discarded rest time draft')
    await click('편집', 'textContent', cardAction); await setRest('185')
    await click('변경 사항 저장', 'textContent', restPage + ' button')
    assert.match(await body(), /연결을 확인하지 못했어요. 입력을 유지/)
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(restSeconds)}).textContent`), '185')
    await click('변경 사항 저장', 'textContent', restPage + ' button')
    assert.match(await body(), /03:05/)
    await click('설정으로', 'ariaLabel', restPage + ' button')
    await click('운동 종목 보기', 'textContent', settingsItem + ' strong')
    assert.equal(await evaluate('document.activeElement.textContent'), '운동 종목 보기')
    const group = '.exercise-search [aria-label="운동 부위 필터"]'
    const list = '[aria-label="표준 운동 목록"]'
    const names = () => evaluate(`[...document.querySelectorAll('${list} strong')].map(row => row.textContent)`)
    const query = '.exercise-search input[type="search"]'
    const parts = ['전체', '가슴', '등', '어깨', '팔', '하체', '코어', '유산소', '기타']
    await verifyWidth(393)
    const catalogLayout = await evaluate(`(() => {
      const title=document.activeElement, header=title.closest('header'), list=document.querySelector('${list}')
      const picker=header.querySelector('button'), icon=picker.querySelector('svg')
      return {header:header.offsetHeight, button:picker.offsetWidth, icon:icon.getBoundingClientRect().width,
        list:list.clientHeight, scrollable:list.scrollHeight>list.clientHeight}
    })()`)
    assert.deepEqual([catalogLayout.header,catalogLayout.button,catalogLayout.icon],[44,44,24])
    assert.ok(catalogLayout.list>218 && catalogLayout.scrollable)
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${group} button')].map(b=>b.textContent)`),parts)
    assert.deepEqual(await tagAppearance(group), homeTagAppearance)
    assert.equal(await evaluate('document.querySelectorAll(".exercise-search select").length'),0)
    await evaluate('document.querySelector(".exercise-search .search-disclosure").click()')
    assert.equal((await names()).length,0)
    assert.equal(await evaluate('document.querySelectorAll(".exercise-search [role=group]").length'),0)
    await evaluate('document.querySelector(".exercise-search input").click()')
    assert.equal((await names()).length,12)
    for(const width of [320,375,390,430])await verifyWidth(width)
    for(const part of parts.slice(1)){
      await click(part,'textContent',group+' button');assert.ok((await names()).length>0)
    }
    assert.match(await evaluate(`document.querySelector('${list} button').textContent`),/ETC.*손목 스트레칭/)
    await set(query,'ＬＡＴ　PullDown')
    assert.match(await body(),/검색 결과가 없어요/)
    await click('등','textContent',group+' button')
    assert.deepEqual(await names(),['랫 풀다운'])
    const press = async key => {
      const code = key === 'Enter' ? 13 : 9
      const event = { key, code: key, windowsVirtualKeyCode: code }
      await send('Input.dispatchKeyEvent', key === 'Enter' ? { ...event, type: 'keyDown', text: '\r' } : { ...event, type: 'rawKeyDown' })
      await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' })
    }
    await evaluate(`(() => {
      const spacer = document.createElement('div')
      spacer.id = 'catalog-scroll-spacer'
      spacer.style.height = '600px'
      document.querySelector('main').append(spacer)
      document.querySelector('${list} button').focus({ preventScroll:true })
    })()`)
    assert.equal(await scrollTo(120), 120)
    await press('Enter')
    await wait(async () => await evaluate('!!document.querySelector("[data-catalog-detail]")'), 'exercise detail')
    assert.equal(await evaluate('scrollY'), 0)
    assert.equal(await evaluate('document.activeElement.textContent'), '운동 상세')
    assert.deepEqual(await evaluate(`(() => {
      const header = document.querySelector('[data-catalog-detail] > header');
      const back = header.querySelector('button[aria-label="운동 목록으로 돌아가기"]');
      const title = header.querySelector('h1');
      return [back.offsetWidth, back.offsetHeight, getComputedStyle(title).fontSize, title.offsetTop < back.offsetTop + back.offsetHeight];
    })()`), [44, 44, '22px', true])
    assert.deepEqual(await evaluate('[...document.querySelectorAll("main h2")].filter(e => e.getClientRects().length).map(e => e.textContent)'),
      ['랫 풀다운', '주요 자극 근육', '보조 자극 근육'])
    assert.match(await body(), /후면.*PULL.*등/s)
    assert.match(await body(), /후면.*PULL.*등/s)
    assert.doesNotMatch(await evaluate('document.querySelector("[data-catalog-detail]").innerText'), /조회 전용/)
    assert.match(await body(), /광배근.*등.*핵심.*보조 자극 근육.*이두근.*팔.*능형근/s)
    assert.equal((await body()).match(/핵심/g).length, 1)
    assert.doesNotMatch(await body(), /기구에 앉아/)
    await press('Tab')
    assert.equal(await evaluate('document.activeElement.tagName'), 'SUMMARY')
    await press('Enter')
    assert.deepEqual(await evaluate('[...document.querySelectorAll("details[open] ol li")].map(e => e.textContent)'), [
      '기구에 앉아 허벅지 패드를 체형에 맞게 조절합니다.', '바를 잡고 가슴 방향으로 천천히 당깁니다.', '팔을 천천히 펴면서 시작 자세로 돌아옵니다.',
    ])
    await press('Enter')
    assert.doesNotMatch(await body(), /기구에 앉아/)
    await click('운동 목록으로 돌아가기', 'ariaLabel')
    assert.equal(await evaluate('scrollY'), 0)
    assert.equal(await evaluate(`document.activeElement === document.querySelector('${list} button')`), true)
    assert.equal(await evaluate(`document.querySelector('${query}').value`), 'ＬＡＴ　PullDown')
    await evaluate('document.querySelector("#catalog-scroll-spacer").remove()')
    await set(query, 'HIGH ROW')
    assert.deepEqual(await names(), ['머신 하이 로우'])
    await click('머신 하이 로우', 'textContent', list + ' strong')
    assert.equal(await evaluate('document.activeElement.textContent'), '운동 상세')
    assert.match(await body(), /후면.*PULL.*등/s)
    assert.doesNotMatch(await evaluate('document.querySelector("[data-catalog-detail]").innerText'), /조회 전용/)
    assert.match(await body(), /능형근.*핵심.*중부승모근.*보조 자극 근육.*광배근.*후면삼각근.*이두근/s)
    assert.equal((await body()).match(/핵심/g).length, 1)
    assert.doesNotMatch(await body(), /동작 시연/)
    assert.doesNotMatch(await body(), /약 30~45도/)
    await click('운동 자세 및 방법', 'textContent', 'summary')
    assert.equal(await evaluate('document.querySelectorAll("details[open] ol li").length'), 4)
    assert.match(await body(), /사용자 확인 기반 한국어 초안.*실제 상세 API 응답이 아닙니다/s)
    assert.match(await body(), /약 30~45도/)
    await verifyWidth(320); await verifyWidth(393)
    await click('운동 자세 및 방법', 'textContent', 'summary')
    assert.doesNotMatch(await body(), /약 30~45도/)
    await click('운동 목록으로 돌아가기', 'ariaLabel')
    assert.equal(await evaluate(`document.querySelector('${query}').value`), 'HIGH ROW')
    assert.equal(await evaluate(`document.querySelector('${group} [aria-pressed=true]').textContent`),'등')
    await click('어깨','textContent',group+' button')
    await set(query, '와이드 로우')
    assert.deepEqual(await names(), [], 'the approved region filter excludes secondary-muscle matches')
    await click('등','textContent',group+' button')
    assert.equal((await names()).length, 1)
    await click('체스트 서포티드 와이드 그립 시티드 케이블 로우', 'textContent', list + ' strong')
    await verifyWidth(320); await verifyWidth(393)
    assert.match(await body(), /chest supported seated cable row/)
    assert.doesNotMatch(await body(), /PULL|전면|후면\s*조회 전용/)
    await click('운동 자세 및 방법', 'textContent', 'summary')
    assert.match(await body(), /등록된 운동 방법 정보가 없어요/)
    await click('운동 목록으로 돌아가기', 'ariaLabel')
    await set(query, '')
    await click('유산소','textContent',group+' button')
    await click('걷기', 'textContent', list + ' strong')
    assert.match(await body(), /등록된 주요 자극 근육 정보가 없어요.*등록된 보조 자극 근육 정보가 없어요/s)
    await click('운동 목록으로 돌아가기', 'ariaLabel')
    await click('설정으로 돌아가기', 'ariaLabel')
    await wait(() => evaluate(`document.activeElement.matches('${settingsItem}')`), 'settings focus restored')
    assert.equal(await evaluate(`document.querySelector('${settingsPage}').hidden`), false)
    assert.equal(await evaluate('document.activeElement.querySelector("strong").textContent'), '운동 종목 보기')
    await send('Page.navigate', { url: origin + '/routine-preview?tab=history&record-loading=1' })
    await wait(() => evaluate('!!document.querySelector(".record-statistics-body .app-card[aria-busy=true]")'), 'first records shell')
    for (const width of [320, 375, 393, 430]) {
      await verifyWidth(width)
      assert.equal(await evaluate('!document.querySelector("[data-loading-skeleton=summary]") && !!document.querySelector(`[aria-label="운동 분석 메뉴"]`)'), true)
    }
    await wait(() => evaluate('!!document.querySelector(".record-statistics-body .app-card[aria-busy=false]")'), 'first record data')
    await evaluate('window.reviewRecordCards=document.querySelector(".record-statistics-body"); void 0')
    for (const tab of ['홈','루틴','설정']) {
      await navTo(tab); await activeTab(tab); await navTo('기록'); await activeTab('기록')
      assert.equal(await evaluate('document.querySelector(".record-statistics-body")===window.reviewRecordCards && !document.querySelector("[data-loading-skeleton=summary]")'), true)
    }
    await evaluate('history.back()'); await activeTab('설정')
    await evaluate('history.forward()'); await activeTab('기록')
    assert.equal(await evaluate('document.querySelector(".record-statistics-body")===window.reviewRecordCards'), true)
    await click('운동 현황', 'ariaLabel')
    const activitySearch = 'main input[placeholder="운동·분류·근육 검색"]'
    await wait(() => evaluate(`!!document.querySelector('${activitySearch}')`), 'activity search')
    await evaluate(`document.querySelector('${activitySearch}').focus()`)
    await set(activitySearch, '벤치')
    const detailAction = 'main .record-search li button[aria-label$="상세 보기"]:enabled'
    const detailLabel = await wait(() => evaluate(`document.querySelector('${detailAction}')?.ariaLabel`), 'exercise result detail')
    // Pointer activation can leave focus in the input until the detail opens.
    assert.equal(await evaluate(`document.activeElement.matches('${activitySearch}')`), true)
    await click(detailLabel, 'ariaLabel', detailAction)
    await wait(() => evaluate(`document.activeElement.matches('[data-catalog-detail] h1')`), 'detail heading focus')
    await click('운동 목록으로 돌아가기', 'ariaLabel')
    await wait(() => evaluate(`document.activeElement.ariaLabel === ${JSON.stringify(detailLabel)}`), 'focus returns to the result that opened the detail')
    await verifyWorkoutReview({ origin, send, evaluate, wait, click, set, body, verifyWidth, drag })
    assert.deepEqual(apiRequests, [])
    assert.deepEqual(errors, [])
    assert.equal(await evaluate(`indexedDB.databases().then(dbs => dbs.every(db => db.name === 'overload.review-combination-memos.v1'))`), true)
    assert.equal((await fetch(origin + '/api/v1/weekly-schedule')).status, 404)
  }

  async function checkedRun(focus) {
    try {
      await run(focus)
    } catch (error) {
      if (socket?.readyState === 1) {
        const pageText = await evaluate('document.body?.innerText ?? ""').catch(() => '')
        console.error(pageText.slice(0, 1200), errors, [...responses.values()].slice(-25))
      }
      throw error
    }
  }

  async function close() {
    if (socket?.readyState === 1) { try { await send('Browser.close') } catch { /* browser exited */ } }
    if (browser?.exitCode === null) browser.kill()
    if (browser) await wait(() => browser.exitCode !== null || browser.signalCode !== null, 'browser exit')
    await vite?.close()
    assert.equal(dirname(profile), root)
    assert.match(basename(profile), /^browser-/)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}
