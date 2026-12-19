import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'

const settled = { opacity: 1, translate: '0px 0px' }
export const motionPreference = '(prefers-reduced-motion: reduce)'
export const exerciseEasing = 'cubic-bezier(.2, .7, .3, 1)'
export const exerciseSlideDistance = 32
export const exerciseSlideDuration = 250

export function workoutMotionAllowed() {
  return !document.hidden && !matchMedia(motionPreference).matches
}

export function animateWorkout(nodes: Iterable<Element>, keyframes: Keyframe[], duration: number, id: string, easing = 'ease-out') {
  if (!workoutMotionAllowed()) return []
  return Array.from(nodes).filter(node => typeof node.animate === 'function' && node.getClientRects().length).map(node => {
    const animation = node.animate(keyframes, { duration, easing })
    animation.id = id
    return animation
  })
}

export function finishWorkoutMotion(animations: Animation[], onStop?: () => void) {
  const events = new AbortController()
  const { signal } = events
  const finish = () => {
    if (signal.aborted) return
    events.abort()
    onStop?.()
  }
  const cancel = () => {
    animations.forEach(animation => animation.cancel())
    finish()
  }
  for (const event of ['pointerdown', 'touchstart', 'keydown', 'wheel', 'pagehide']) {
    window.addEventListener(event, cancel, { capture: true, passive: true, signal })
  }
  document.addEventListener('visibilitychange', cancel, { signal })
  matchMedia(motionPreference).addEventListener('change', cancel, { signal })
  void Promise.allSettled(animations.map(animation => animation.finished)).then(finish)
  return cancel
}

/** Only a committed semantic state can trigger this effect. */
export function useWorkoutMotion(
  root: RefObject<HTMLElement | null>, state: string | number | null, selector: string,
  kind: 'arrival' | 'start' | 'warmup' | 'phase',
) {
  const previous = useRef<string | number | null>(state)
  const played = useRef<string | number | null>(null)
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = state
    const arrival = kind === 'arrival' || kind === 'start'
    if (state === null || !root.current ||
        (arrival ? state === played.current : before === null || before === state) ||
        (kind === 'warmup' && before !== 0)) return
    if (arrival) {
      played.current = state
      const content = kind === 'start'
        ? root.current.querySelector<HTMLElement>('[data-workout-frame]:not([hidden])') : root.current
      if (!content) return
      const animations = animateWorkout(content.querySelectorAll(selector), [
        { opacity: 0, translate: `${exerciseSlideDistance}px 0px` }, settled,
      ], exerciseSlideDuration, 'workout-' + kind, exerciseEasing)
      if (!animations.length) return
      content.setAttribute('data-workout-arriving', '')
      return finishWorkoutMotion(animations, () => content.removeAttribute('data-workout-arriving'))
    }
    const from = kind === 'warmup' ? { opacity: .72, translate: '12px 0px' } : { opacity: .72 }
    const animations = animateWorkout(root.current.querySelectorAll(selector), [from, kind === 'phase' ? { opacity: 1 } : settled],
      kind === 'warmup' ? 220 : 180, 'workout-' + kind, kind === 'warmup' ? exerciseEasing : 'ease-out')
    if (animations.length) return finishWorkoutMotion(animations)
  }, [root, state, selector, kind])
}

const startLayout = '[data-swipe-current] [data-workout-start-layout]'

export function captureWorkoutStart(header: HTMLElement | null) {
  const frame = header?.closest('[data-workout-frame]')
  return new Map(Array.from(frame?.querySelectorAll(startLayout) ?? [], node => [node, node.getBoundingClientRect().top + window.scrollY]))
}

export function animateWorkoutStart(positions: Map<Element, number>) {
  const animations: Animation[] = []
  for (const [node, before] of positions) {
    if (!node.isConnected) continue
    const delta = before - (node.getBoundingClientRect().top + window.scrollY)
    if (Math.abs(delta) > 1) {
      animations.push(...animateWorkout([node], [{ translate: `0px ${delta}px` }, settled], 250, 'workout-start-layout', 'ease'))
    }
    // The fold changes document height while the memo moves to its new position.
    const fold = node.querySelector('[data-settings-reveal]')
    animations.push(...(fold?.getAnimations().filter(animation =>
      'transitionProperty' in animation && animation.transitionProperty === 'grid-template-rows') ?? []))
  }
  return animations
}
