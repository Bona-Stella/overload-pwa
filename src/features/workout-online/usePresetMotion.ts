import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

const halfDuration = 125
const regions = '[data-preset-motion-region]'
const motionNodes = (root: HTMLDivElement | null) => [...(root?.querySelectorAll<HTMLElement>(regions) ?? [])]
  .filter(node => node.getClientRects().length > 0)

/** Switch the confirmed preset between the outgoing and incoming halves of one motion. */
export function usePresetMotion(root: RefObject<HTMLDivElement | null>, viewedId: string | undefined, visible: boolean, setViewed: (id: string) => void, presetIds: readonly string[]) {
  const flight = useRef<{ id: string; direction: number; animations: Animation[] } | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const selecting = !!pendingId && visible && viewedId !== pendingId && presetIds.includes(pendingId)
  if (pendingId && !selecting) setPendingId(null)
  const cancel = useCallback(() => {
    const previous = flight.current
    flight.current = null
    previous?.animations.forEach(animation => animation.cancel())
  }, [])
  const intent = useRef(0)
  const select = (id: string, direction: number) => {
    intent.current++
    if (flight.current?.id === id) return
    cancel()
    setPendingId(null)
    if (id === viewedId) return
    if (!visible || !direction || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setViewed(id)
      return
    }
    const targets = motionNodes(root.current)
    if (!targets.length || !targets.every(node => typeof node.animate === 'function')) { setViewed(id); return }
    const animations = targets.map(node => {
      const animation = node.animate([{ transform: 'translateX(0px)', opacity: 1 }, { transform: `translateX(${-12 * direction}px)`, opacity: 0 }],
        { duration: halfDuration, easing: 'ease-in-out', fill: 'both' })
      animation.id = 'preset-view-exit'
      return animation
    })
    const next = { id, direction, animations }
    flight.current = next
    setPendingId(id)
    void Promise.all(animations.map(animation => animation.finished)).then(() => {
      if (flight.current === next) setViewed(id)
    }, () => {})
  }
  useLayoutEffect(() => {
    const current = flight.current
    if (!current || viewedId !== current.id) return
    current.animations.forEach(animation => animation.cancel())
    current.animations = motionNodes(root.current).map(node => {
      const animation = node.animate([{ transform: `translateX(${12 * current.direction}px)`, opacity: 0 }, { transform: 'translateX(0px)', opacity: 1 }],
        { duration: halfDuration, easing: 'ease-in-out', fill: 'backwards' })
      animation.id = 'preset-view-enter'
      return animation
    })
    void Promise.allSettled(current.animations.map(animation => animation.finished)).then(() => {
      if (flight.current === current) cancel()
    })
  }, [viewedId, root, cancel])
  useLayoutEffect(() => {
    if (!visible) { intent.current++; cancel() }
  }, [visible, cancel])
  useLayoutEffect(() => {
    if (flight.current && !presetIds.includes(flight.current.id)) cancel()
  }, [presetIds, cancel])
  useLayoutEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stop = () => {
      const id = flight.current?.id
      cancel()
      setPendingId(null)
      if (id) setViewed(id)
    }
    preference.addEventListener('change', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      preference.removeEventListener('change', stop)
      document.removeEventListener('visibilitychange', stop)
      cancel()
    }
  }, [cancel, setViewed])
  return { select, intent, selecting }
}
