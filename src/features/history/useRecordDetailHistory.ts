import { useLayoutEffect, useRef } from 'react'
import { navigateBack, useScreenHistory } from '../../app/navigation.ts'
import type { RefObject } from 'react'
import type { AppTab } from '../../app/types.ts'

type RecordRoute = { id: string; summary?: boolean; backLabel?: string }

function restoreDetailSourceScroll(position: number) {
  const restore = () => {
    if (Math.abs(window.scrollY - position) > 1) window.scrollTo({ top: position, behavior: 'instant' })
    return Math.abs(window.scrollY - position) <= 1
  }
  if (restore()) return
  const input = new AbortController()
  const observer = new ResizeObserver(() => { if (restore()) stop() })
  const frame = requestAnimationFrame(() => { if (restore()) stop() })
  const stop = () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    input.abort()
  }
  observer.observe(document.querySelector('main') ?? document.body)
  for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(event, stop, { passive: true, signal: input.signal })
  }
  return stop
}

export function useDetailReturn(id: string | undefined, owner: string, { container, workout = false, restoreScroll = workout }: {
  container?: RefObject<HTMLElement | null>; workout?: boolean; restoreScroll?: boolean
} = {}) {
  const triggerRef = useRef<HTMLElement | null>(null)
  const sourceScroll = useRef<number | null>(null)
  const previous = useRef({ id, owner })
  useLayoutEffect(() => {
    const parent = previous.current
    previous.current = { id, owner }
    if (parent.owner !== owner) { triggerRef.current = null; sourceScroll.current = null; return }
    if (container && !container.current?.getClientRects().length) return
    if (id) {
      if (workout && id !== parent.id && window.scrollY !== 0) window.scrollTo({ top: 0, behavior: 'instant' })
      return
    }
    if (!parent.id) return
    const trigger = triggerRef.current
    if (trigger?.isConnected && trigger.getClientRects().length && !trigger.closest('[hidden], [inert]') && !trigger.matches(':disabled')) {
      trigger.focus({ preventScroll: true })
    } else {
      document.querySelector<HTMLElement>('nav[aria-label="기본 탐색"] button[aria-current="page"]:enabled')?.focus({ preventScroll: true })
    }
    if (restoreScroll && sourceScroll.current !== null) return restoreDetailSourceScroll(sourceScroll.current)
  }, [id, owner, container, workout, restoreScroll])
  return (trigger?: HTMLElement) => {
    const active = trigger ?? document.activeElement
    triggerRef.current = active instanceof HTMLElement && active.matches('button, a[href]') ? active : null
    sourceScroll.current = restoreScroll ? window.scrollY : null
  }
}

export function useRecordDetailHistory(key: string, tab: AppTab) {
  const [route, setRoute] = useScreenHistory<RecordRoute | null>(key, null)
  const remember = useDetailReturn(route?.id, key + ':' + tab)
  const open = (id: string, trigger?: HTMLElement) => {
    remember(trigger)
    setRoute({ id })
  }
  const back = () => navigateBack(() => setRoute(null, true))
  return { route, open, back }
}
