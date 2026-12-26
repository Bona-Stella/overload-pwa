export type SpotlightStep = {
  target: string
  panel?: string
  group?: string
  radius?: number
  title: string
  body: string
  example?: boolean
}

// The connected panel is absolutely positioned, so its parent rect alone only covers the trigger.
function bounds(target: HTMLElement, panel: HTMLElement | null) {
  const base = target.getBoundingClientRect()
  if (!panel) return base
  const list = panel.getBoundingClientRect()
  const x = Math.min(base.left, list.left), y = Math.min(base.top, list.top)
  return new DOMRect(x, y, Math.max(base.right, list.right) - x, Math.max(base.bottom, list.bottom) - y)
}

export function positionGuide(target: HTMLElement, panel: HTMLElement | null, layer: HTMLElement, card: HTMLElement, tabs: HTMLElement | null, group?: string) {
  const viewport = window.visualViewport
  const safe = getComputedStyle(layer)
  const top = (viewport?.offsetTop ?? 0) + parseFloat(safe.paddingTop) + 8
  const bottom = Math.min((viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) - parseFloat(safe.paddingBottom),
    tabs?.getBoundingClientRect().top ?? Infinity) - 8
  const left = (viewport?.offsetLeft ?? 0) + parseFloat(safe.paddingLeft)
  const right = Math.min(document.documentElement.clientWidth, (viewport?.offsetLeft ?? 0) + (viewport?.width ?? innerWidth)) - parseFloat(safe.paddingRight)
  const gap = panel ? 15 : group ? 18 : 24
  const width = Math.min(332, right - left)
  card.style.width = width + 'px'
  if (panel) {
    // Leave room for the compact progress/skip row even in landscape. The product list owns scrolling.
    const room = bottom - top - target.offsetHeight - card.offsetHeight - gap - 8
    panel.style.setProperty('--spot-panel-limit', Math.max(80, room) + 'px')
  }
  let rect = bounds(target, panel)
  card.style.maxHeight = Math.max(80, bottom - top - rect.height - gap - 8) + 'px'
  const height = card.offsetHeight
  if (group && !panel) {
    // Reserve only the extra room required by enlarged text above the first option.
    const first = target.closest(group)?.firstElementChild
    const stage = layer.closest<HTMLElement>('[data-guide-step]')
    if (stage && first) {
      const start = first.getBoundingClientRect().top + scrollY - (parseFloat(stage.style.paddingTop) || 0)
      stage.style.paddingTop = Math.max(0, Math.ceil(top + gap + height - start)) + 'px'
      rect = bounds(target, panel)
    }
  }
  const above = (!!group && !panel || rect.bottom + gap + height > bottom) && rect.top - gap - height >= top - 0.5
  const minY = top + (above ? gap + height : 8)
  const maxY = bottom - rect.height - (above ? 8 : gap + height)
  const shift = rect.top - Math.max(minY, Math.min(rect.top, maxY))
  if (Math.abs(shift) >= 1) {
    window.scrollBy({ top: shift, behavior: 'instant' })
    rect = bounds(target, panel)
  }
  const x = Math.max(left, Math.min(right - width, rect.left + (rect.width - width) / 2))
  const y = above ? rect.top - gap - height : rect.bottom + gap
  // Keep the standard inset for wide controls. Point into a narrow, offset target.
  const arrow = x + 46 < rect.left || x + 46 > rect.right ? rect.left + rect.width / 2 - x : 46
  layer.dataset.side = above ? 'above' : 'below'
  for (const [key, value] of Object.entries({
    x: rect.left - 7, y: rect.top - 7, w: rect.width + 14, h: rect.height + 14,
    left: x, top: y, arrow: Math.max(21, Math.min(width - 21, arrow)),
  })) layer.style.setProperty('--spot-' + key, value + 'px')
}
