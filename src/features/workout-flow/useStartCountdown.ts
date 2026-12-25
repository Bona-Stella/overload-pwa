import { useState, useSyncExternalStore } from 'react'

const EXTENSION_MS = 30_000
type Count = { scope: string; left: number; since: number | null; stopped?: boolean }
const remaining = (count: Count, now: number) => Math.max(0, count.left - (count.since === null ? 0 : Math.max(0, now - count.since)))

function watchFocus(notify: () => void) {
  document.addEventListener('focusin', notify)
  document.addEventListener('focusout', notify)
  return () => {
    document.removeEventListener('focusin', notify)
    document.removeEventListener('focusout', notify)
  }
}
/** Starting moves the page, so wait while the user is typing, reading an overlay or swiping. */
function occupied() {
  const frame = document.querySelector('[data-workout-frame]')
  return !frame?.getClientRects().length || !!frame.querySelector('[data-swiping]') || !!document.querySelector('dialog[open]')
    || !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')
}

/** Counts down to an automatic start. It pauses while held and keeps running when the app is in the background. */
export function useStartCountdown({ id, seconds, held, now }: { id: string | null; seconds: number; held: boolean; now: number }) {
  const busy = useSyncExternalStore(watchFocus, occupied, () => false)
  const [count, setCount] = useState<Count | null>(null)
  const scope = id && `${id}:${seconds}`, paused = held || busy
  if (!scope) { if (count) setCount(null) }
  else if (count?.scope !== scope) setCount({ scope, left: seconds * 1000, since: paused ? null : now })
  else if ((count.since === null) !== paused) setCount({ ...count, left: remaining(count, now), since: paused ? null : now })
  if (!scope || count?.scope !== scope || count.stopped) return null
  const left = remaining(count, now)
  return {
    seconds: Math.ceil(left / 1000),
    due: !paused && left === 0,
    extend: () => setCount(current => current && { ...current, left: current.left + EXTENSION_MS }),
    /** Leave the start to the user when it could not be saved. */
    stop: () => setCount(current => current?.scope === scope ? { ...current, stopped: true } : current),
  }
}
export type StartCountdown = ReturnType<typeof useStartCountdown>
