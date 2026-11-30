const toneSeconds = 0.12
const toneSpacing = 0.22
const resumeTimeoutMs = 450
const clockProbeMs = 70
const clockProbeAttempts = 3
export const restTonePeak = (volume: number) => 0.4 * volume / 100

type EnabledOutput = { enabled: boolean; volume: number }
type Recovery = { gesture: boolean; task: Promise<boolean>; cancel: AbortController }

export function scheduleRestTone(context: BaseAudioContext, tone: OscillatorNode, gain: GainNode, start: number, volume: number) {
  tone.frequency.value = 660
  const peak = restTonePeak(volume)
  // A short attack and a decay to zero keep the original pitch and length without clicks.
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(peak, start + 0.008)
  gain.gain.exponentialRampToValueAtTime(peak / 100, start + 0.11)
  gain.gain.linearRampToValueAtTime(0, start + toneSeconds)
  tone.connect(gain).connect(context.destination)
  tone.start(start)
  tone.stop(start + toneSeconds)
}

function resumeWithinDeadline(context: AudioContext, signal: AbortSignal): Promise<boolean> {
  return new Promise(resolve => {
    const finish = (ready: boolean) => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      resolve(ready)
    }
    const cancel = () => finish(false)
    const timeout = setTimeout(cancel, resumeTimeoutMs)
    signal.addEventListener('abort', cancel, { once: true })
    try { void context.resume().then(() => finish(true), cancel) } catch { cancel() }
  })
}

function waitForClock(signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timeout = setTimeout(done, clockProbeMs)
    signal.addEventListener('abort', done, { once: true })
  })
}

export class RestAudio {
  private context: AudioContext | null = null
  private recovery: Recovery | null = null
  private output: EnabledOutput = { enabled: false, volume: 0 }
  private ready = false
  private broken = false
  private unlocked = false
  private tones = new Map<OscillatorNode, GainNode>()
  private endDeadline: ReturnType<typeof setTimeout> | undefined
  private cancelled: (() => void) | undefined
  private readonly create: () => AudioContext | undefined
  private readonly hidden: () => boolean

  constructor(create: () => AudioContext | undefined, hidden: () => boolean) {
    this.create = create
    this.hidden = hidden
  }

  setOutput(output: EnabledOutput) {
    if (this.output.enabled === output.enabled && this.output.volume === output.volume) return
    this.output = output
    this.stop()
    if (!output.enabled || output.volume === 0) this.invalidate()
  }

  stop = () => {
    clearTimeout(this.endDeadline)
    for (const [tone, gain] of this.tones) {
      tone.onended = null
      try { tone.stop() } catch { /* The node may have failed before start. */ }
      tone.disconnect()
      gain.disconnect()
    }
    this.tones.clear()
    const cancelled = this.cancelled
    this.cancelled = undefined
    cancelled?.()
  }

  hide = () => {
    this.invalidate()
    this.stop()
  }

  private invalidate() {
    this.ready = false
    this.recovery?.cancel.abort()
    this.recovery = null
  }

  private onStateChange = () => {
    if (this.context?.state !== 'running') {
      this.ready = false
      this.stop()
      return
    }
    if (!this.hidden() && !this.ready && !this.recovery) void this.prepare(false)
  }

  private retire() {
    const previous = this.context
    this.invalidate()
    this.stop()
    this.context = null
    this.broken = false
    previous?.removeEventListener('statechange', this.onStateChange)
    if (previous && previous.state !== 'closed') void previous.close().catch(() => {})
  }

  dispose = () => {
    this.retire()
    this.unlocked = false
  }

  prepare = (gesture: boolean, verify = false): Promise<boolean> => {
    if (!this.output.enabled || this.output.volume === 0 || this.hidden()) return Promise.resolve(false)
    if (!verify && this.ready && this.context?.state === 'running') return Promise.resolve(true)
    if (this.recovery && (!gesture || this.recovery.gesture)) return this.recovery.task
    // A real gesture can replace a pending foreground attempt on an unusable context.
    if (this.context?.state === 'closed' || gesture && (this.broken || this.recovery && this.context?.state !== 'running')) this.retire()
    if (this.broken || !gesture && (!this.context || !this.unlocked)) return Promise.resolve(false)
    this.invalidate()
    const cancel = new AbortController()
    const task = this.recover(gesture, cancel.signal)
    this.recovery = { gesture, cancel, task }
    void task.then(() => { if (this.recovery?.task === task) this.recovery = null })
    return task
  }

  private async recover(gesture: boolean, signal: AbortSignal): Promise<boolean> {
    let context = this.context
    try {
      if (!context && gesture) {
        context = this.create() ?? null
        this.context = context
        context?.addEventListener('statechange', this.onStateChange)
      }
      if (!context) return false
      const resumed = context.state === 'running' || await resumeWithinDeadline(context, signal)
      if (signal.aborted || this.hidden() || context !== this.context) return false
      if (resumed && context.state === 'running') {
        const before = context.currentTime
        // A newly started audio device may take more than one render interval to advance.
        for (let attempt = 0; attempt < clockProbeAttempts; attempt++) {
          await waitForClock(signal)
          if (signal.aborted || this.hidden() || context !== this.context) return false
          if (context.state !== 'running') break
          if (context.currentTime > before) {
            this.ready = true
            this.unlocked = true
            return true
          }
        }
      }
    } catch { /* A later trusted gesture can rebuild the graph. */ }
    if (!signal.aborted && context === this.context) { this.broken = true; this.stop() }
    return false
  }

  play(count: 1 | 3, onFinished?: () => void, onCancelled?: () => void) {
    const context = this.context
    if (!this.ready || this.hidden() || context?.state !== 'running' || !this.output.volume || this.tones.size) return false
    const first = context.currentTime
    this.cancelled = onCancelled
    let submitted = false
    try {
      for (let index = 0; index < count; index++) {
        const tone = context.createOscillator()
        const gain = context.createGain()
        this.tones.set(tone, gain)
        tone.onended = () => {
          if (!this.tones.delete(tone)) return
          tone.disconnect()
          gain.disconnect()
          if (!this.tones.size) {
            clearTimeout(this.endDeadline)
            this.cancelled = undefined
            onFinished?.()
          }
        }
        scheduleRestTone(context, tone, gain, first + index * toneSpacing, this.output.volume)
        submitted = true
      }
      this.endDeadline = setTimeout(this.stop, ((count - 1) * toneSpacing + toneSeconds) * 1000 + 200)
      return submitted
    } catch {
      this.stop()
      return submitted
    }
  }
}
