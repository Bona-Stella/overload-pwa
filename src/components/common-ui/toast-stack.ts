const pills = new Set<HTMLElement>()
const listeners = new Set<() => void>()
const gap = 8
const scrollSettle = 100

const layerOf = (element: Element) => element.closest('dialog[open]')
const shownIn = (layer: Element | null) => [...pills].filter(pill => pill.getClientRects().length && layerOf(pill) === layer)
const liftOf = (pill: HTMLElement) => Number.parseFloat(pill.style.getPropertyValue('--toast-lift')) || 0

/** Keeps the newest notice at its usual place, older ones above it, and the action a notice points to uncovered. */
export function arrangeToasts() {
  for (const layer of new Set([...pills].map(layerOf))) {
    const actions = [...(layer ?? document).querySelectorAll('[data-toast-clear]')]
      .filter(action => action.getClientRects().length && layerOf(action) === layer)
      .map(action => action.getBoundingClientRect()).sort((a, b) => b.top - a.top)
    let ceiling = Infinity
    for (const pill of shownIn(layer).reverse()) {
      // The lift and the entrance are transforms, so offsets always describe the usual place.
      const height = pill.offsetHeight, usual = pill.offsetTop + height
      let bottom = Math.min(usual, ceiling - gap)
      for (const action of actions) {
        const above = action.top - gap
        if (action.bottom > bottom - height - gap && action.top < bottom && above - height > window.innerHeight / 2) bottom = above
      }
      pill.style.setProperty('--toast-lift', `${usual - bottom}px`)
      ceiling = bottom - height
    }
  }
  for (const listener of listeners) listener()
}

export function addToast(pill: HTMLElement) {
  // The guide hint finds its own free place.
  if (pill.closest('[data-guide-hint]')) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const settle = () => {
    clearTimeout(timer)
    timer = setTimeout(arrangeToasts, scrollSettle)
  }
  pills.add(pill)
  const observer = new ResizeObserver(arrangeToasts)
  observer.observe(pill)
  window.addEventListener('scroll', settle, { capture: true, passive: true })
  window.addEventListener('resize', settle)
  return () => {
    clearTimeout(timer)
    observer.disconnect()
    window.removeEventListener('scroll', settle, true)
    window.removeEventListener('resize', settle)
    pills.delete(pill)
    arrangeToasts()
  }
}

/** The top edge of the highest notice in the same layer, or Infinity without one. */
export function toastCeiling(element: Element) {
  return Math.min(Infinity, ...shownIn(layerOf(element)).map(pill => pill.offsetTop - liftOf(pill)))
}

export function onToastChange(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
