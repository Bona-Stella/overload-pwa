const toneSeconds = 0.12
const toneSpacing = 0.22
const resumeTimeoutMs = 450
const clockProbeMs = 70
const clockProbeAttempts = 3
const clockCheckMs = 300
// The audio device is often not ready at the moment an iPhone shows the app again.
const settleMs = 250
const suspendTimeoutMs = 250
const firstRetryMs = 500
const longestRetryMs = 4000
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

// An iPhone may leave the request pending, so each step has its own limit.
function withinDeadline(change: () => Promise<void>, limit: number, signal: AbortSignal): Promise<boolean> {
  return new Promise(resolve => {
    const finish = (done: boolean) => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      resolve(done)
    }
    const cancel = () => finish(false)
    const timeout = setTimeout(cancel, limit)
    signal.addEventListener('abort', cancel, { once: true })
    try { void change().then(() => finish(true), cancel) } catch { cancel() }
  })
}

function pause(duration: number, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timeout = setTimeout(done, duration)
    signal.addEventListener('abort', done, { once: true })
  })
}

export class RestAudio {
  private context: AudioContext | null = null
  private recovery: Recovery | null = null
  private output: EnabledOutput = { enabled: false, volume: 0 }
  private ready = false
  // After the app was away, a running context can still be silent. Script cannot hear that,
  // so it is restarted once on return and replaced on the next tap.
  private restart = false
  private replace = false
  private clock = { at: 0, time: 0 }
  private retry = { at: 0, delay: firstRetryMs }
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
    this.interrupted()
    this.invalidate()
    this.stop()
  }

  private interrupted() {
    this.restart = this.replace = !!this.context
    this.resetRetry()
  }

  private resetRetry() { this.retry = { at: 0, delay: firstRetryMs } }

  private clockMoves(context: AudioContext) {
    const at = performance.now()
    if (at - this.clock.at < clockCheckMs) return true
    const moved = context.currentTime > this.clock.time
    this.clock = { at, time: context.currentTime }
    return moved
  }

  private invalidate() {
    this.ready = false
    this.recovery?.cancel.abort()
    this.recovery = null
  }

  private onStateChange = () => {
    if (this.context?.state !== 'running') {
      if (!this.recovery) this.interrupted()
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
    this.restart = this.replace = false
    previous?.removeEventListener('statechange', this.onStateChange)
    if (previous && previous.state !== 'closed') void previous.close().catch(() => {})
  }

  dispose = () => {
    this.retire()
    this.resetRetry()
  }

  /** Called while a rest runs, so a lost output is found and restarted before the alert is due. */
  keep = () => {
    if (!this.context || this.recovery) return
    if (this.ready && this.clockMoves(this.context)) return
    this.ready = false
    if (performance.now() >= this.retry.at) void this.prepare(false)
  }

  prepare = (gesture: boolean, verify = false): Promise<boolean> => {
    if (!this.output.enabled || this.output.volume === 0 || this.hidden()) return Promise.resolve(false)
    if (this.recovery && (!gesture || this.recovery.gesture)) {
      // One tap reports several events, and an iPhone may accept only a later one.
      if (gesture && this.context?.state !== 'running') void this.context?.resume().catch(() => {})
      return this.recovery.task
    }
    const usable = this.ready && this.context?.state === 'running' && this.clockMoves(this.context)
    if (usable && !verify && !(gesture && this.replace && !this.tones.size)) return Promise.resolve(true)
    if (gesture) {
      this.resetRetry()
      if (!usable || this.replace) this.retire()
    } else if (!this.context || this.context.state === 'closed') return Promise.resolve(false)
    this.invalidate()
    const cancel = new AbortController()
    const task = this.recover(gesture, cancel.signal)
    this.recovery = { gesture, cancel, task }
    void task.then(ready => {
      if (this.recovery?.task !== task) return
      this.recovery = null
      if (ready) this.resetRetry()
      else this.retry = { at: performance.now() + this.retry.delay, delay: Math.min(this.retry.delay * 2, longestRetryMs) }
    })
    return task
  }

  private async recover(gesture: boolean, signal: AbortSignal): Promise<boolean> {
    try {
      // Only a tap may start a new output. This part must run before the first wait.
      if (!this.context && gesture) {
        this.context = this.create() ?? null
        this.context?.addEventListener('statechange', this.onStateChange)
      }
      const context = this.context
      if (!context) return false
      const lost = () => signal.aborted || this.hidden() || context !== this.context
      if (!gesture) {
        if (!this.restart && context.state === 'running' && await this.verifyClock(context, lost, signal)) return true
        if (lost()) return false
        this.restart = false
        await pause(settleMs, signal)
        if (lost()) return false
        // Resuming alone does nothing for a context that still says it is running.
        await withinDeadline(() => context.suspend(), suspendTimeoutMs, signal)
        if (lost()) return false
      }
      if (context.state !== 'running' && !await withinDeadline(() => context.resume(), resumeTimeoutMs, signal)) return false
      return await this.verifyClock(context, lost, signal)
    } catch { return false /* A later attempt or tap can restart the output. */ }
  }

  private async verifyClock(context: AudioContext, lost: () => boolean, signal: AbortSignal) {
    const before = context.currentTime
    // A newly started audio device may take more than one render interval to advance.
    for (let attempt = 0; attempt < clockProbeAttempts; attempt++) {
      await pause(clockProbeMs, signal)
      if (lost() || context.state !== 'running') return false
      if (context.currentTime > before) {
        this.clock = { at: performance.now(), time: context.currentTime }
        this.ready = true
        return true
      }
    }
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
