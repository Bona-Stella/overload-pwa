import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import styles from './Spotlight.module.css'

export type StepFrame = {
  step: number
  revision?: number
  spot: DOMRect
  radius: string
  card: DOMRect
  side?: string
  compact: boolean
  split: boolean
}

// The keyed layer owns focus and hit testing. Only its last painted geometry crosses steps.
export function useStepMotion(layer: RefObject<HTMLElement | null>, previous: RefObject<StepFrame | null>,
  step: number, revision: number | undefined, leaving: boolean) {
  const source = useRef<StepFrame | null>(null)
  const running = useRef<Animation[]>([])
  useLayoutEffect(() => {
    const root = layer.current!
    const spot = root.querySelector<HTMLElement>('[data-spotlight]')!
    const card = root.querySelector<HTMLElement>('[role=dialog]')!
    const split = () => root.hasAttribute('data-paired') || root.hasAttribute('data-expanded')
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const cancel = () => {
      for (const effect of running.current) effect.cancel()
      running.current = []
    }
    if (previous.current?.step !== step) source.current = previous.current
    const from = source.current
    if (from && from.revision === revision && Math.abs(from.step - step) === 1) {
      root.setAttribute('data-step-motion', '')
      if (!motion.matches && !root.hasAttribute('data-missing')) {
        running.current = animateStep(root, card, spot, from, split())
        motion.addEventListener('change', cancel)
      }
    }
    return () => {
      previous.current = root.hasAttribute('data-missing') ? null : {
        step, revision, spot: spot.getBoundingClientRect(), radius: getComputedStyle(spot).borderRadius,
        card: card.getBoundingClientRect(), side: root.dataset.side, compact: card.hasAttribute('data-short'), split: split(),
      }
      motion.removeEventListener('change', cancel)
      cancel()
    }
  }, [layer, previous, step, revision])

  useLayoutEffect(() => {
    if (leaving) for (const effect of running.current) effect.cancel()
  }, [leaving])
}

function animateStep(root: HTMLElement, card: HTMLElement, spot: HTMLElement, from: StepFrame, split: boolean) {
  const start = from.spot
  const end = spot.getBoundingClientRect()
  const box = card.getBoundingClientRect()
  const distance = Math.hypot(start.left + start.width / 2 - end.left - end.width / 2,
    start.top + start.height / 2 - end.top - end.height / 2)
  // A short centre-to-centre move can still sweep a tall hole through the new card.
  const above = root.dataset.side === 'above'
  const clearance = above ? Math.min(start.top, end.top) - box.bottom : box.top - Math.max(start.bottom, end.bottom)
  const near = clearance >= 8 && !split && !from.split && from.side === root.dataset.side &&
    from.compact === card.hasAttribute('data-short') && distance <= Math.min(240, innerHeight * .36)
  const effects: Animation[] = []
  const play = (node: Element, first: Keyframe, duration: number) => {
    // The measured CSS destination remains live through scroll, resize and rotation.
    effects.push(node.animate([first, {}], { id: 'spot-step', duration, easing: 'ease-out' }))
  }
  if (near) {
    play(spot, { left: start.left + 'px', top: start.top + 'px', width: start.width + 'px',
      height: start.height + 'px', borderRadius: from.radius }, 185)
  } else {
    // Fade only the opening, never the 76% shadow around it.
    for (const hole of root.querySelectorAll('.' + styles.spot)) {
      play(hole, { backgroundColor: 'rgb(0 0 0 / 76%)' }, 160)
      play(hole.firstElementChild!, { opacity: 0 }, 160)
    }
  }
  const travel = Math.min(16, clearance - 8)
  const shift = from.card.top - box.top
  const offset = near ? Math.max(-travel, Math.min(travel, shift, Math.max(0, from.card.bottom - box.bottom))) : 0
  play(card, { transform: 'translateY(' + offset + 'px)', opacity: near ? .74 : .4 }, 170)
  for (const text of card.querySelectorAll('h3, p, #spot-label')) play(text, { opacity: 0 }, 120)
  play(card.querySelector('.' + styles.progress)!, { opacity: .25 }, 140)
  return effects
}
