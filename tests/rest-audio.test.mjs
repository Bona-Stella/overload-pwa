import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RestAudio, restTonePeak } from '../src/features/workout-flow/rest-audio.ts'

class Context extends EventTarget {
  state = 'suspended'
  ticking = true
  tones = []
  gains = []
  resumeCalls = 0
  closeCalls = 0
  destination = {}
  get currentTime() { return this.ticking ? performance.now() / 1000 : 0 }
  resume() {
    this.resumeCalls++
    return this.wake ? this.wake() : Promise.resolve().then(() => { this.state = 'running' })
  }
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
