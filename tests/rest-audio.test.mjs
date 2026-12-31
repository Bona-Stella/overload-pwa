import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { RestAudio, restTonePeak } from '../src/features/workout-flow/rest-audio.ts'

class Context extends EventTarget {
  state = 'suspended'
  ticking = true
  tones = []
  gains = []
  resumeCalls = 0
  suspendCalls = 0
  closeCalls = 0
  destination = {}
  get currentTime() { return this.frozenAt ?? (this.ticking ? performance.now() / 1000 : 0) }
  freeze() { this.frozenAt = this.currentTime }
  change(state) { this.state = state; this.dispatchEvent(new Event('statechange')) }
  resume() {
    this.resumeCalls++
    return this.wake ? this.wake() : Promise.resolve().then(() => this.change('running'))
  }
  async suspend() { this.suspendCalls++; this.change('suspended') }
  async close() { this.closeCalls++; this.state = 'closed' }
  createOscillator() {
    const tone = { frequency: {}, connect: gain => gain, disconnect() { this.disconnected = true },
      start(at) { this.startAt = at }, stop(at) { if (at === undefined) this.cancelled = true; else this.stopAt = at } }
    this.tones.push(tone)
    return tone
  }
  createGain() {
    const gain = { connect() {}, disconnect() {}, gain: {
      setValueAtTime: (value, at) => this.gains.push({ value, at }),
      linearRampToValueAtTime: (value, at) => this.gains.push({ value, at }),
      exponentialRampToValueAtTime: (value, at) => this.gains.push({ value, at }),
    } }
    return gain
  }
}

test('foreground recovery coalesces events, verifies the clock and replaces a stale running or closed context on input', async () => {
  const contexts = []
  let hidden = false
  const audio = new RestAudio(() => { const context = new Context(); contexts.push(context); return context }, () => hidden)
  audio.setOutput({ enabled: true, volume: 70 })
  assert.equal(await audio.prepare(false), false)
  assert.equal(await audio.prepare(true), true)
  const first = contexts[0]
  assert.ok(audio.play(3))
  assert.equal(first.tones.length, 3)
  assert.equal(first.tones[0].frequency.value, 660)
  assert.ok(first.tones.every((tone, i) => Math.abs(tone.startAt - first.tones[0].startAt - i * 0.22) < 1e-8))
  assert.ok(first.tones.every(tone => Math.abs(tone.stopAt - tone.startAt - 0.12) < 1e-8))
  assert.equal(Math.max(...first.gains.map(point => point.value)), restTonePeak(70))
  assert.equal(audio.play(1), false)
  hidden = true
  audio.hide()
  assert.ok(first.tones.every(tone => tone.cancelled && tone.disconnected))
  hidden = false
  first.ticking = false
  const focus = audio.prepare(false, true)
  assert.equal(audio.prepare(false, true), focus)
  assert.equal(await focus, false)
  assert.equal(audio.play(1), false)
  assert.equal(await audio.prepare(true), true)
  assert.equal(first.closeCalls, 1)
  assert.ok(audio.play(1))
  contexts[1].state = 'closed'
  contexts[1].dispatchEvent(new Event('statechange'))
  assert.ok(contexts[1].tones[0].cancelled)
  assert.equal(await audio.prepare(true), true)
  assert.equal(contexts.length, 3)
  audio.dispose()
})

test('interruption, rejected or stalled resume and an obsolete result do not lock out later audio', async () => {
  const contexts = []
  const audio = new RestAudio(() => { const context = new Context(); contexts.push(context); return context }, () => false)
  audio.setOutput({ enabled: true, volume: 100 })
  assert.equal(await audio.prepare(true), true)
  const first = contexts[0]
  first.state = 'interrupted'
  first.dispatchEvent(new Event('statechange'))
  let late
  first.wake = () => new Promise(resolve => { late = resolve })
  const stalled = audio.prepare(false, true)
  while (!late) await delay(10)
  const gesture = audio.prepare(true)
  assert.equal(await stalled, false)
  late()
  assert.equal(await gesture, true)
  assert.equal(first.closeCalls, 1)
  const next = contexts[1]
  next.state = 'suspended'
  next.wake = () => Promise.reject(new Error('interrupted'))
  assert.equal(await audio.prepare(false, true), false)
  assert.equal(await audio.prepare(true), true)
  contexts[2].state = 'suspended'
  contexts[2].wake = () => new Promise(() => {})
  assert.equal(await audio.prepare(false, true), false)
  assert.equal(await audio.prepare(true), true)
  assert.ok(audio.play(1))
  assert.equal(Math.max(...contexts[3].gains.map(point => point.value)), restTonePeak(100))
  audio.setOutput({ enabled: true, volume: 0 })
  assert.equal(restTonePeak(0), 0)
  assert.equal(await audio.prepare(true), false)
  assert.equal(audio.play(1), false)
  audio.dispose()
})

function liveAudio() {
  const contexts = [], page = { hidden: false }
  const audio = new RestAudio(() => { const context = new Context(); contexts.push(context); return context }, () => page.hidden)
  audio.setOutput({ enabled: true, volume: 70 })
  // The rest timer asks four times a second.
  const rest = async (until, limit) => {
    const end = performance.now() + limit
    while (performance.now() < end) {
      audio.keep()
      if (until()) return true
      await delay(50)
    }
    return false
  }
  const leave = () => { contexts.at(-1).change('interrupted'); page.hidden = true; audio.hide() }
  const back = () => { page.hidden = false; return audio.prepare(false, true) }
  return { audio, contexts, rest, leave, back }
}

test('a rest keeps restarting the output after a return until the device is ready, without a tap', async () => {
  const { audio, contexts, rest, leave, back } = liveAudio()
  assert.equal(await audio.prepare(true), true)
  const [context] = contexts
  leave()
  context.wake = () => Promise.reject(new Error('Failed to start the audio device'))
  assert.equal(await back(), false)
  assert.equal(audio.play(1), false)
  assert.equal(await rest(() => context.resumeCalls >= 3, 3500), true)
  context.wake = undefined
  assert.equal(await rest(() => audio.play(1), 4500), true)
  assert.equal(contexts.length, 1)
  audio.dispose()
})

test('a running output with a stopped clock is restarted during a rest and replaced by a tap', async () => {
  const { audio, contexts, rest } = liveAudio()
  assert.equal(await audio.prepare(true), true)
  const [first] = contexts
  await rest(() => false, 400)
  assert.equal(first.suspendCalls, 0)
  first.freeze()
  assert.equal(await rest(() => first.suspendCalls === 1, 2000), true)
  first.frozenAt = undefined
  assert.equal(await rest(() => audio.play(1), 3500), true)
  audio.stop()
  first.freeze()
  await delay(350)
  assert.equal(await audio.prepare(true), true, 'the clock differs from the last look, so one more look is needed')
  await delay(350)
  assert.equal(await audio.prepare(true), true)
  assert.equal(contexts.length, 2)
  assert.equal(first.state, 'closed')
  assert.ok(audio.play(1))
  audio.dispose()
})

test('the first tap after a return replaces even a healthy-looking output, once', async () => {
  const { audio, contexts, leave, back } = liveAudio()
  assert.equal(await audio.prepare(true), true)
  leave()
  assert.equal(await back(), true)
  assert.equal(contexts[0].suspendCalls, 1)
  assert.equal(contexts.length, 1)
  // One tap reports the end of the touch and a click.
  const touch = audio.prepare(true), click = audio.prepare(true)
  assert.equal(touch, click)
  assert.equal(await touch, true)
  assert.equal(await audio.prepare(true), true)
  assert.equal(contexts.length, 2)
  assert.equal(contexts[0].state, 'closed')
  assert.ok(audio.play(1))
  audio.dispose()
})
