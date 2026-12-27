import type { SpotlightStep } from './spotlight-types.ts'

// Only restore properties we wrote, including an existing !important priority.
// A subsequent write by the screen supersedes the temporary value.
export function temporaryStyles() {
  const changes = new Map<HTMLElement, Map<string, { value: string; priority: string; applied: string }>>()
  const restore = (node: HTMLElement) => {
    const properties = changes.get(node)
    if (!properties) return
    for (const [key, { value, priority, applied }] of properties) {
      if (node.style.getPropertyValue(key) === applied && !node.style.getPropertyPriority(key)) {
        node.style.setProperty(key, value, priority)
      }
    }
    changes.delete(node)
  }
  const set = (node: HTMLElement, key: string, value: string) => {
    let properties = changes.get(node)
    if (!properties) {
      properties = new Map()
      changes.set(node, properties)
    }
    const current = node.style.getPropertyValue(key)
    const priority = node.style.getPropertyPriority(key)
    const previous = properties.get(key)
    if (current !== value || priority) node.style.setProperty(key, value)
    // CSSOM can round fractional px values. Compare with the serialized write.
    const applied = node.style.getPropertyValue(key)
    if (!previous || previous.applied !== current || priority) {
      properties.set(key, { value: current, priority, applied })
    } else previous.applied = applied
  }
  return { set, restore, clear: () => changes.forEach((_, node) => restore(node)) }
}

// The connected panel is absolutely positioned, so its parent rect alone only covers the trigger.
function bounds(target: HTMLElement, panel: HTMLElement | null) {
  const base = target.getBoundingClientRect()
  if (!panel) return base
  const list = panel.getBoundingClientRect()
  const x = Math.min(base.left, list.left), y = Math.min(base.top, list.top)
  return new DOMRect(x, y, Math.max(base.right, list.right) - x, Math.max(base.bottom, list.bottom) - y)
}

export function positionGuide(
  stage: HTMLElement, target: HTMLElement, panel: HTMLElement | null, layer: HTMLElement, card: HTMLElement,
  tabs: HTMLElement | null, secondary: HTMLElement | null, item: SpotlightStep, styles: ReturnType<typeof temporaryStyles>,
) {
  const { group, fixed, includePrevious, scrollTarget } = item
  const viewport = window.visualViewport
  const safe = getComputedStyle(layer)
  const top = (viewport?.offsetTop ?? 0) + parseFloat(safe.paddingTop) + 8
  const bottom = Math.min((viewport?.offsetTop ?? 0) + (viewport?.height ?? innerHeight) - parseFloat(safe.paddingBottom),
    tabs?.getBoundingClientRect().top ?? Infinity) - 8
  const left = (viewport?.offsetLeft ?? 0) + parseFloat(safe.paddingLeft)
  const right = Math.min(document.documentElement.clientWidth, (viewport?.offsetLeft ?? 0) + (viewport?.width ?? innerWidth)) - parseFloat(safe.paddingRight)
  const gap = panel ? 15 : group ? 18 : scrollTarget && bottom - top < 340 ? 18 : 24
  const width = Math.min(332, right - left)
  card.style.width = width + 'px'
  if (panel) {
    // Leave room for the compact progress/skip row even in landscape. The product list owns scrolling.
    const room = bottom - top - target.offsetHeight - card.offsetHeight - gap - 8
    styles.set(panel, '--spot-panel-limit', Math.max(80, room) + 'px')
  }
  if (scrollTarget) {
    // Short landscape viewports need two independently scrollable areas. Keep the
    // original grid, labels and button heights, even when only one row fits.
    styles.set(stage, 'padding-top', Math.max(0, top + 8 - stage.getBoundingClientRect().top - scrollY) + 'px')
    const room = Math.max(92, bottom - top - gap - 8 - 80)
    if (room < 280) {
      styles.set(target, 'max-height', room + 'px')
      styles.set(target, 'min-height', '0px')
      styles.set(target, 'overflow-y', 'auto')
      styles.set(target, 'overscroll-behavior', 'contain')
    } else styles.restore(target)
  }
  const previous = target.previousElementSibling
  const included = includePrevious && previous instanceof HTMLElement && previous.matches(includePrevious) ? previous : panel
  let rect = bounds(target, included)
  // The card may overlay a dimmed dock. The input and its 7px cutout must never do so.
  const workout = fixed === undefined ? null : stage
  const header = workout?.querySelector('[data-keyboard-header]')
  const footer = workout?.querySelector('[data-workout-phase-footer]')
  const upper = Math.max(top, (header?.getBoundingClientRect().bottom ?? 0) + 8)
  const lower = Math.min(bottom, (footer?.getBoundingClientRect().top ?? Infinity) - 8)
  const docked = !!header && !!footer && !fixed
  const preferAbove = docked && (!!secondary || bottom - top < 440 || rect.bottom + gap + 180 > bottom)
  const space = fixed ? rect.top - top : docked ? (preferAbove ? lower - top : bottom - upper) - rect.height
    : bottom - top - rect.height - 8
  card.style.maxHeight = Math.max(fixed || docked ? 72 : 80, space - gap - (docked ? 1 : 0)) + 'px'
  const height = card.offsetHeight
  if (group && !panel) {
    // Reserve only the extra room required by enlarged text above the first option.
    const first = target.closest(group)?.firstElementChild
    if (first && stage.contains(first)) {
      const start = first.getBoundingClientRect().top + scrollY - (parseFloat(stage.style.paddingTop) || 0)
      styles.set(stage, 'padding-top', Math.max(0, Math.ceil(top + gap + height - start)) + 'px')
      rect = bounds(target, included)
    }
  }
  const above = fixed || preferAbove || !docked && (!!group && !panel || rect.bottom + gap + height > bottom) && rect.top - gap - height >= top - 0.5
  const minY = Math.max(upper, top + (above ? gap + height : 8))
  const maxY = Math.min(lower, bottom - (above ? 8 : gap + height)) - rect.height
  const shift = rect.top - Math.max(minY, Math.min(rect.top, maxY))
  if (!fixed && Math.abs(shift) >= 1) {
    window.scrollBy({ top: shift, behavior: 'instant' })
    rect = bounds(target, included)
  }
  if (secondary) {
    const other = secondary.getBoundingClientRect()
    // Split the two shadows in the gap above the fixed action, so the rest stays dimmed once.
    const split = Math.round((other.top + rect.bottom) / 2)
    for (const [key, value] of Object.entries({
      x: other.left - 7, y: other.top - 7, w: other.width + 14, h: other.height + 14,
      lower: rect.bottom + 7 - split, upper: split - other.top + 7,
    })) layer.style.setProperty('--second-' + key, value + 'px')
  }
  const x = Math.max(left, Math.min(right - width, rect.left + (rect.width - width) / 2))
  const y = above ? rect.top - gap - card.offsetHeight : rect.bottom + gap
  // Keep the standard inset for wide controls. Point into a narrow, offset target.
  const arrow = x + 46 < rect.left || x + 46 > rect.right ? rect.left + rect.width / 2 - x : 46
  layer.dataset.side = above ? 'above' : 'below'
  for (const [key, value] of Object.entries({
    x: rect.left - 7, y: rect.top - 7, w: rect.width + 14, h: rect.height + 14,
    left: x, top: y, arrow: Math.max(21, Math.min(width - 21, arrow)),
  })) layer.style.setProperty('--spot-' + key, value + 'px')
}
