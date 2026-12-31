import type { Example } from './guide-run.ts'

type Decision = {
  now: () => number
  started: number
  valid: () => boolean
  release?: () => void
  suppressed: () => boolean
  read: (signal: AbortSignal) => Promise<boolean>
  module: () => Promise<Example>
  show: (screen: Example) => void
  start: () => void
}

// Close before invoking either branch. Only the read started by this click can authorize a guide.
export function decideWorkout(input: Decision) {
  const cancel = new AbortController()
  const remaining = () => 250 - (input.now() - input.started)
  let timer: ReturnType<typeof setTimeout> | undefined
  let screen: Example | undefined
  let unseen = false
  const settle = (outcome: 'cancel' | 'start' | 'show') => {
    if (cancel.signal.aborted) return
    clearTimeout(timer)
    cancel.abort()
    input.release?.()
    if (outcome === 'cancel' || !input.valid()) return
    if (outcome === 'show' && screen && !input.suppressed() && remaining() > 0) input.show(screen)
    else input.start()
  }
  const check = () => {
    if (cancel.signal.aborted) return
    if (!input.valid()) settle('cancel')
    else if (input.suppressed() || remaining() <= 0) settle('start')
    else if (unseen && screen) settle('show')
  }
  const expire = () => {
    check()
    if (!cancel.signal.aborted) timer = setTimeout(expire, Math.ceil(remaining()))
  }
  expire()
  if (!cancel.signal.aborted) {
    void input.read(cancel.signal).then(ok => { unseen = ok; if (ok) check(); else settle('start') }, () => settle('start'))
    void input.module().then(value => { screen = value; check() }, () => settle('start'))
  }
  return cancel.signal.aborted ? null : () => settle('cancel')
}
