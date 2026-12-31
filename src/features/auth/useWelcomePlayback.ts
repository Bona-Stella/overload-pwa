import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export const welcomeSlideDuration = 5000
export const welcomeGrowthStart = 500
export const welcomeGrowthDuration = 2300
export const welcomeGrowthPoints = [
  { x: 5, kg: 50 }, { x: 54, kg: 50 }, { x: 105, kg: 55 }, { x: 154, kg: 55 },
  { x: 204, kg: 57.5 }, { x: 249, kg: 57.5 }, { x: 295, kg: 60 },
]
// Weight captions update when the moving point crosses each half-kg rounding boundary.
const growthFrames = [welcomeGrowthStart, ...welcomeGrowthPoints.slice(1).flatMap((point, index) => {
  const previous = welcomeGrowthPoints[index]
  return Array.from({ length: (point.kg - previous.kg) * 2 }, (_, step) => {
    const fraction = (step * .5 + .25) / (point.kg - previous.kg)
    const x = previous.x + (point.x - previous.x) * fraction
    return Math.ceil(welcomeGrowthStart + welcomeGrowthDuration * (x - 5) / 290)
  })
}), welcomeGrowthStart + welcomeGrowthDuration]
const frames = [
  [1200, 1500, 1750, 2000, 2650],
  [850, 1500, 1870, 2110, 2770],
  [...growthFrames, 2900],
  [720, 1000, 1210, 1420, 1780, 2140, 2650],
]
const lastIndex = frames.length - 1
const nearestSlide = (element: HTMLDivElement) => Math.max(0, Math.min(lastIndex, Math.round(element.scrollLeft / element.clientWidth)))

type Playback = { index: number; elapsed: number; rendered: number }

/** One clock for the settled slide. Offscreen slides have no scheduled work. */
export function useWelcomePlayback(active = true) {
  const deck = useRef<HTMLDivElement>(null)
  const target = useRef<number | null>(null)
  const touching = useRef(false)
  const deckWidth = useRef(0)
  const settleTimer = useRef<number | undefined>(undefined)
  const clock = useRef<Playback>({ index: 0, elapsed: 0, rendered: 0 })
  const [view, setView] = useState({ index: 0, elapsed: 0 })
  const [moving, setMoving] = useState(false)
  const movingRef = useRef(false)
  const [visible, setVisible] = useState(() => typeof document !== 'undefined' && !document.hidden)
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [automatic, setAutomatic] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [paused, setPaused] = useState(false)
  const [touchActive, setTouchActive] = useState(false)
  const automaticRef = useRef(automatic)
  const suspended = !active || paused || !visible || moving || touchActive

  const stopAutomatic = useCallback(() => {
    automaticRef.current = false
    setAutomatic(false)
    setPaused(false)
  }, [])

  function togglePause() {
    if (automaticRef.current) setPaused(value => !value)
  }

  // Preserve the active visit's CSS transitions and animations alongside its clock.
  // On a new visit the old card's motions are removed by its initial render.
  useLayoutEffect(() => {
    if (!suspended || reduced) return
    const slide = deck.current?.querySelector<HTMLElement>(':scope > [aria-hidden="false"]')
    if (!slide?.getAnimations) return
    const running = slide.getAnimations({ subtree: true })
      .filter(animation => animation.playState === 'running')
    running.forEach(animation => animation.pause())
    return () => {
      running.forEach(animation => {
        if (animation.playState === 'paused') animation.play()
      })
    }
  }, [suspended, reduced, view.index])

  const beginMove = useCallback(() => {
    movingRef.current = true
    setMoving(true)
  }, [])

  const settle = useCallback(() => {
    window.clearTimeout(settleTimer.current)
    const element = deck.current
    if (!element || !element.clientWidth || touching.current) return
    const index = nearestSlide(element)
    if (Math.abs(element.scrollLeft - element.clientWidth * index) > 1) return
    // A scroll-end event from an interrupted smooth scroll must not commit its old destination.
    if (target.current !== null && index !== target.current) return
    target.current = null
    if (index !== clock.current.index) {
      clock.current = { index, elapsed: 0, rendered: 0 }
      setView({ index, elapsed: 0 })
    }
    movingRef.current = false
    setMoving(false)
  }, [])

  const scheduleSettle = useCallback(() => {
    window.clearTimeout(settleTimer.current)
    settleTimer.current = window.setTimeout(settle, 110)
  }, [settle])

  const go = useCallback((index: number) => {
    const element = deck.current
    if (!element) return
    if (!movingRef.current && index === clock.current.index) return
    target.current = index
    beginMove()
    element.scrollTo({ left: element.clientWidth * index, behavior: reduced ? 'instant' : 'smooth' })
    scheduleSettle()
  }, [beginMove, reduced, scheduleSettle])

  function select(index: number) {
    stopAutomatic()
    go(index)
  }

  function onScroll() {
    const element = deck.current
    if (!element) return
    if (deckWidth.current && deckWidth.current !== element.clientWidth) return
    if (!movingRef.current && Math.abs(element.scrollLeft - clock.current.index * element.clientWidth) > 1) {
      if (target.current === null) stopAutomatic()
      beginMove()
    }
    scheduleSettle()
  }

  function interruptScroll() {
    target.current = null
    stopAutomatic()
  }

  function onTouchStart() {
    touching.current = true
    setTouchActive(true)
    if (movingRef.current) interruptScroll()
  }

  function onTouchEnd() {
    touching.current = false
    setTouchActive(false)
    scheduleSettle()
  }

  useLayoutEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    function preferenceChanged() {
      setReduced(preference.matches)
      // Finish the current visit in both directions. Disabling motion reduction does
      // not spontaneously replay the example the user has already been shown.
      stopAutomatic()
      const current = clock.current
      current.elapsed = current.rendered = welcomeSlideDuration
      setView({ index: current.index, elapsed: welcomeSlideDuration })
      if (preference.matches) {
        const element = deck.current
        if (element && movingRef.current) {
          element.scrollTo({ left: element.clientWidth * (target.current ?? nearestSlide(element)), behavior: 'instant' })
          settle()
        }
      }
    }
    function visibilityChanged() { setVisible(!document.hidden) }
    preference.addEventListener('change', preferenceChanged)
    document.addEventListener('visibilitychange', visibilityChanged)
    window.addEventListener('pageshow', visibilityChanged)
    return () => {
      preference.removeEventListener('change', preferenceChanged)
      document.removeEventListener('visibilitychange', visibilityChanged)
      window.removeEventListener('pageshow', visibilityChanged)
    }
  }, [settle, stopAutomatic])

  useLayoutEffect(() => {
    const element = deck.current
    if (!element) return
    deckWidth.current = element.clientWidth
    const observer = new ResizeObserver(() => {
      if (deckWidth.current === element.clientWidth || !element.clientWidth) return
      const index = target.current ?? clock.current.index
      deckWidth.current = element.clientWidth
      touching.current = false
      setTouchActive(false)
      element.scrollTo({ left: deckWidth.current * index, behavior: 'instant' })
      settle()
    })
    observer.observe(element)
    element.addEventListener('scrollend', settle)
    return () => {
      observer.disconnect()
      element.removeEventListener('scrollend', settle)
      window.clearTimeout(settleTimer.current)
    }
  }, [settle])

  useLayoutEffect(() => {
    const element = deck.current
    if (!active || !element?.clientWidth) return
    const index = target.current ?? clock.current.index
    element.scrollTo({ left: element.clientWidth * index, behavior: 'instant' })
    settle()
  }, [active, settle])

  useLayoutEffect(() => {
    if (suspended || reduced) return
    const current = clock.current
    if (current.elapsed >= welcomeSlideDuration) return
    const started = performance.now()
    const from = current.elapsed
    let timer: number | undefined
    let live = true
    const marks = [...frames[current.index], welcomeSlideDuration]
    function advance() {
      if (!live || clock.current !== current || movingRef.current || touching.current || document.hidden) return
      const elapsed = Math.min(welcomeSlideDuration, from + performance.now() - started)
      const rendered = marks.findLast(mark => mark <= elapsed) ?? 0
      if (rendered !== current.rendered) {
        current.rendered = rendered
        setView({ index: current.index, elapsed: rendered })
      }
      if (elapsed >= welcomeSlideDuration) {
        current.elapsed = welcomeSlideDuration
        if (automaticRef.current) {
          if (current.index < lastIndex) go(current.index + 1)
          else stopAutomatic()
        }
        return
      }
      const next = marks.find(mark => mark > elapsed)
      if (next !== undefined) timer = window.setTimeout(advance, Math.max(1, next - elapsed))
    }
    advance()
    return () => {
      live = false
      window.clearTimeout(timer)
      current.elapsed = Math.min(welcomeSlideDuration, Math.max(current.elapsed, from + performance.now() - started))
    }
  }, [view.index, suspended, reduced, go, stopAutomatic])

  return { deck, view, moving, visible, reduced, automatic, paused, togglePause, select, interruptScroll, onScroll, onTouchStart, onTouchEnd }
}
