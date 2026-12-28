import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { SpotlightGuide } from '../../../src/components/spotlight/SpotlightGuide.tsx'
import { temporaryStyles } from '../../../src/components/spotlight/spotlight-position.ts'

const host = document.getElementById('root')!
const root = createRoot(host)
const element = (selector: string) => host.querySelector<HTMLElement>(selector)!
const steps = [
  { target: '[data-target]', panel: '[data-list]', title: '목록', body: '항목 선택', scrollTarget: true, example: true },
  { target: '[data-target]', secondary: '[data-second]', title: '입력', body: '입력 후 완료', example: true },
]
const events: (string | number)[] = []
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const check = (ok: boolean, name: string) => { if (!ok) throw Error(name) }
const opener = document.createElement('button')
opener.dataset.target = ''
opener.style.width = '33px'
document.body.prepend(opener)

function render(visible: boolean, key = 0, step = 1, ready = true, revision = 0) {
  flushSync(() => root.render(<StrictMode>
    <SpotlightGuide visible={visible} steps={steps} step={step} returnReady={ready} revision={revision}
      onClose={exit => events.push(exit)} onStep={next => events.push(next)}>
      <button data-blocked>배경</button>
      <button data-existing inert>기존 차단</button>
      <div key={key} data-target style={{ width: 160, height: 96, minHeight: 60, overflowY: 'scroll', overscrollBehavior: 'none' }}>
        <button>선택</button>
        <div data-list>항목</div>
      </div>
      <button data-second>두 번째</button>
    </SpotlightGuide>
  </StrictMode>))
}

function checkFractionalStyles() {
  const styles = temporaryStyles()
  const node = document.createElement('div')
  for (const key of ['max-height', 'min-height', 'padding-top']) {
    node.style.setProperty(key, '19.25px', 'important')
    styles.set(node, key, '183.796875px')
    styles.set(node, key, '144.328125px')
    styles.restore(node)
    check(node.style.getPropertyValue(key) === '19.25px' && node.style.getPropertyPriority(key) === 'important', key)
    styles.set(node, key, '177.0625px')
    node.style.setProperty(key, '48.375px')
    styles.set(node, key, '150.40625px')
    styles.clear()
    check(node.style.getPropertyValue(key) === '48.375px' && !node.style.getPropertyPriority(key), 'host ' + key)
  }
}

async function checkTaps() {
  const tap = (button: HTMLElement, x: number) => button.dispatchEvent(new PointerEvent('click', {
    bubbles: true, cancelable: true, detail: 1, pointerType: 'touch', clientX: x, clientY: 110,
  }))
  const skip = () => element('[data-guide-skip]')
  const finishMove = async () => {
    await wait(0)
    await Promise.all(element('[data-spotlight]').getAnimations().map(animation => animation.finished))
  }
  const start = async () => {
    render(true, 2, 1)
    element('[data-list]').hidden = true
    await wait(0)
    const next = element('[role=dialog]').querySelectorAll('button')[2]
    check(tap(next, 200), 'first tap')
    await finishMove()
    check(events.join() === '2', 'expected one step callback, got ' + JSON.stringify(events))
    events.length = 0
    render(true, 2, 2)
  }

  await start()
  const stepEffects = () => host.getAnimations({ subtree: true }).filter(a => a.id === 'spot-step')
  const effects = stepEffects()
  check(matchMedia('(prefers-reduced-motion: reduce)').matches
    ? !effects.length
    : [160, 170, 120, 140].every(ms => effects.some(a => a.effect?.getTiming().duration === ms)),
  'paired target fades without moving its shadows')
  window.dispatchEvent(new Event('resize'))
  window.dispatchEvent(new Event('scroll'))
  check(stepEffects().every(a => effects.includes(a)), 'remeasurement cannot replay step effects')
  check(document.activeElement === element('[role=dialog]'), 'arriving step already owns focus')
  const arriving = element('[role=dialog]').getAnimations().some(animation => animation.playState === 'running')
  check(tap(skip(), 200) === !arriving, 'same point, next becomes skip')
  check(tap(skip(), 206) === !arriving, 'small contact drift')
  check(tap(skip(), 50), 'distinct skip during arrival')
  await finishMove()
  check(effects.every(a => a.playState === 'idle'), 'exit cancels step effects')
  check(events.join() === 'skip', 'single close')
  events.length = 0
  flushSync(() => root.render(null))

  for (const reset of ['hide', 'restart', 'unmount']) {
    await start()
    if (reset === 'hide') render(false, 2, 2)
    if (reset === 'unmount') flushSync(() => root.render(null))
    render(true, 2, 2, true, reset === 'restart' ? 1 : 0)
    check(tap(skip(), 200), reset + ' must clear the previous touch')
    flushSync(() => root.render(null))
  }
  render(true, 2, 2)
  check(tap(skip(), 200), 'first skip')
  render(true, 2, 1)
  check(tap(skip(), 200), 'cancelled exit cannot arm the next card')
  flushSync(() => root.render(null))

  render(true, 2, 2)
  const previous = element('[role=dialog]').querySelectorAll('button')[1]
  check(tap(previous, 200), 'first previous')
  render(true, 2, 1)
  check(tap(skip(), 200), 'interrupted step must not block a fresh tap')
  flushSync(() => root.render(null))
  await wait(0)
  check(!events.length, 'cancelled moves cannot deliver callbacks')
}

async function verify() {
  checkFractionalStyles()
  opener.focus()
  render(false)
  const stage = element('[data-guide-step]')
  stage.style.paddingTop = '9px'
  const first = element('[data-target]')
  first.style.setProperty('max-height', '333px', 'important')
  const panel = element('[data-list]')
  panel.style.setProperty('--spot-panel-limit', '12px')
  render(true)
  const dialog = element('[role=dialog]')
  check(dialog === document.activeElement && dialog.getAttribute('aria-labelledby') === element('h3').id, 'dialog focus/name')
  check(dialog.getAttribute('aria-describedby') === 'spot-progress spot-description', 'progress and description')
  check(element('[data-spotlight]').getBoundingClientRect().width === 174, 'scope')
  check(!opener.inert && element('[data-blocked]').inert && first.style.overflowY === 'auto', 'background and scroll')
  check(panel.style.getPropertyValue('--spot-panel-limit') !== '12px', 'panel measurement')
  const tab = (shiftKey = false) => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true }))
  tab()
  check(document.activeElement === first.querySelector('button'), 'first target')
  tab(true)
  check(document.activeElement === element('[data-guide-skip]'), 'compact list has only skip')
  panel.hidden = true
  await wait(0)
  first.querySelector('button')!.focus()
  tab(true)
  check(document.activeElement?.textContent?.trim() === '다음', 'reverse wrap skips disabled previous')
  tab()
  check(document.activeElement === first.querySelector('button'), 'forward wrap without tools')
  panel.hidden = false
  const late = document.createElement('button')
  stage.append(late)
  await wait(0)
  check(late.inert, 'new background')
  late.inert = true
  render(true, 1)
  await wait(0)
  check(first.style.maxHeight === '333px' && first.style.getPropertyPriority('max-height') === 'important', 'original priority')
  check(first.style.minHeight === '60px' && first.style.overflowY === 'scroll' && first.style.overscrollBehavior === 'none', 'original inline styles')
  check(panel.style.getPropertyValue('--spot-panel-limit') === '12px', 'detached panel')
  const second = element('[data-target]')
  check(second.style.overflowY === 'auto', 'replacement measured')
  second.style.minHeight = '27px'
  render(false, 1)
  check(second.style.minHeight === '27px' && !second.style.maxHeight && second.style.overflowY === 'scroll', 'hidden cleanup')
  check(!element('[data-list]').style.getPropertyValue('--spot-panel-limit') && stage.style.paddingTop === '9px', 'panel and stage cleanup')
  check(!element('[data-blocked]').inert && element('[data-existing]').inert && late.inert, 'inert ownership')
  check(document.activeElement === opener, 'opener restored')
  check(tab(), 'hidden layer must not handle Tab')
  late.remove()

  await checkTaps()

  for (let i = 0; i < 20; i++) {
    render(true, i, 2)
    check(element('[data-paired]') !== null && !element('[data-second]').inert, 'secondary target')
    element('[data-guide-skip]').click()
    flushSync(() => root.render(null))
  }
  render(true, 21, 2, false)
  const skip = element('[data-guide-skip]')
  skip.click()
  skip.click()
  await wait(300)
  check(events.length === 0, 'interrupted callbacks and return gate')
  render(true, 21, 2)
  await wait(300)
  render(true, 21, 2)
  await wait(100)
  check(events.join() === 'skip', 'one event per transition')
  root.unmount()
  const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
  window.dispatchEvent(esc)
  check(!esc.defaultPrevented && !opener.inert, 'no remaining input guard')
}

void verify().then(() => { document.title = 'PASS spotlight lifecycle' }, error => {
  document.title = 'FAIL ' + error.message
})
