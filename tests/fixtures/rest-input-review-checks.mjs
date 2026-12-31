import assert from 'node:assert/strict'

export async function verifyRestInputShield({ origin, send, evaluate, wait, click }) {
  const frame = '[data-workout-frame]'
  const screen = '[data-rest-screen]'
  const surface = screen + ' > div'
  const toggle = screen + ' button'
  const reps = 'button[aria-label="2세트 이번 반복 횟수 증가"]'
  const repsValue = '[data-set-input="2"] [data-numeric-value]'
  const nextExercise = '[data-exercise-navigation] button:last-child'
  const dom = selector => 'document.querySelector(' + JSON.stringify(selector) + ')'
  const locked = expected => wait(() => evaluate(`${dom(frame)}?.hasAttribute('data-rest-input-blocked') === ${expected}`), 'rest input lock ' + expected)
  const point = selector => evaluate(`(() => { const r = ${dom(selector)}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`)
  const touch = async ({ x, y }, drag = 0) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    if (drag) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + drag }] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const mouse = async point => {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
  }
  const key = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode, modifiers })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode, modifiers })
  }
  const isHit = (selector, { x, y }) => evaluate(`${dom(selector)}.contains(document.elementFromPoint(${x}, ${y}))`)
  const scroll = () => evaluate('scrollY')
  const repetition = () => evaluate(`Number(${dom(repsValue)}.textContent)`)
  const panel = () => evaluate(`${dom('[data-swipe-current] h1')}.textContent`)
  const wheel = ({ x, y }, deltaY) => send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaY, deltaX: 0 })
  const show = selector => evaluate(`${dom(selector)}.scrollIntoView({ block: 'center', behavior: 'instant' })`)
  const pauseAfterToggle = () => evaluate(`(async () => {
    ${dom(toggle)}.click();
    await new Promise(requestAnimationFrame);
    const animation = ${dom(surface)}.getAnimations()[0];
    animation.pause(); animation.currentTime = 90;
  })()`)

  await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 640, deviceScaleFactor: 1, mobile: true })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.restOutputs = [];
    window.AudioContext = class extends AudioContext { constructor() { super(); window.restOutputs.push(this) } };` })
  await send('Page.navigate', { url: origin + '/rest-audio-preview?swipe=1&matrix=1&visual=dim' })
  await click('준비운동 완료')
  await click('운동 시작하기')
  await click('1세트 완료')
  await locked(true)
  const currentExercise = await panel()
  const clockPoint = await point('[data-keyboard-header]')
  assert.equal(await isHit(screen, clockPoint), true)
  await touch(clockPoint)
  const outputs = () => evaluate('window.restOutputs.length')
  const onlyLastRuns = () => evaluate(`window.restOutputs.every((output, index, all) => output.state === (index === all.length - 1 ? 'running' : 'closed'))`)
  // The buttons above are pressed by script. This is the first touch the browser accepts for sound.
  await wait(onlyLastRuns, 'the first real touch starts the sound output')
  const before = await outputs()
  await evaluate(`(() => {
    for (const hidden of [true, false]) {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    }
    delete document.hidden;
  })()`)
  await touch(clockPoint)
  await wait(async () => await outputs() === before + 1, 'a tap on the dimmed screen starts a new sound output after a return')
  await wait(onlyLastRuns, 'only the new output runs')
  await touch(clockPoint)
  assert.equal(await outputs(), before + 1)
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier })
  assert.equal(await evaluate(`${dom('[data-keyboard-header]')}.inert && ${dom(nextExercise)}.closest('header').inert`), true)

  // The real footer stays usable and buys time to exercise the input transitions.
  const extend = `${frame} footer button:first-child`
  const beforeExtension = await evaluate(`parseInt(${dom(screen + ' strong')}.textContent, 10)`)
  await touch(await point(extend))
  await wait(() => evaluate(`parseInt(${dom(screen + ' strong')}.textContent, 10) >= ${beforeExtension + 27}`), 'footer extends while the rest screen is expanded')
  await show(reps)
  const repsPoint = await point(reps)
  const initialReps = await repetition()
  const initialScroll = await scroll()
  assert.equal(await isHit(screen, repsPoint), true)
  await mouse(repsPoint)
  await touch(repsPoint)
  await wheel(repsPoint, 210)
  await touch(repsPoint, -110)
  await key('PageDown', 'PageDown', 34)
  assert.equal(await scroll(), initialScroll)
  assert.equal(await repetition(), initialReps)
  assert.equal(await panel(), currentExercise)

  await evaluate(`${dom(reps)}.focus(); ${dom(nextExercise)}.click()`)
  assert.equal(await evaluate(`document.activeElement === ${dom(reps)}`), false)
  assert.equal(await panel(), currentExercise)
  await evaluate(`${dom(toggle)}.focus()`)
  await key('Tab', 'Tab', 9)
  assert.equal(await evaluate(`document.activeElement === ${dom(frame + ' footer button')}`), true)
  await key('Tab', 'Tab', 9, 8)
  assert.equal(await evaluate(`document.activeElement === ${dom(toggle)}`), true)

  await touch(await point(toggle))
  await locked(false)
  assert.equal(await scroll(), initialScroll)
  assert.equal(await isHit(reps, repsPoint), true)
  await touch(repsPoint)
  await wait(async () => await repetition() === initialReps + 1, 'background reps are editable after minimizing')
  await wheel(repsPoint, 210)
  await wait(async () => await scroll() > initialScroll, 'background scroll works after minimizing')
  await show(reps)
  const transitionPoint = await point(reps)

  await pauseAfterToggle()
  await locked(true)
  assert.equal(await isHit(screen, transitionPoint), true)
  await touch(transitionPoint)
  assert.equal(await repetition(), initialReps + 1)
  await evaluate(`${dom(surface)}.getAnimations()[0].finish()`)
  assert.equal(await isHit(screen, transitionPoint), true)

  await pauseAfterToggle()
  await locked(true)
  await mouse(transitionPoint)
  await touch(transitionPoint)
  assert.equal(await repetition(), initialReps + 1)
  assert.equal(await isHit(screen, transitionPoint), true)
  const end = `${frame} footer button:last-child`
  await touch(await point(end))
  await wait(() => evaluate(`!${dom(screen)} && !${dom(frame)}.hasAttribute('data-rest-input-blocked')`), 'ending during collapse releases the input lock')
  assert.equal(await evaluate(`${dom('[data-keyboard-header]')}.inert || !!${dom(reps)}.closest('[inert]')`), false)
  assert.equal(await isHit(reps, await point(reps)), true)
  await mouse(await point(reps))
  await wait(async () => await repetition() === initialReps + 2, 'background input works after rest ends')
  const afterRest = await scroll()
  await wheel(await point(reps), 210)
  await wait(async () => await scroll() > afterRest, 'background scroll works after rest ends')

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await click('2세트 완료')
  await locked(true)
  await touch(await point(toggle))
  await locked(false)
  assert.equal(await evaluate(`${dom(surface)}.getAnimations().length`), 0)
}
