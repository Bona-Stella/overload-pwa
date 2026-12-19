export function revealWorkingWeight(header: HTMLElement | null, completionTop: number, layoutMayShrink = false) {
  if (!header || document.querySelector('dialog[open]')) return
  const frame = header.closest<HTMLElement>('[data-workout-frame]')
  if (!frame || frame.closest('[data-keyboard-open]')) return
  const target = frame.querySelector('[data-swipe-current] :is([aria-label="진행 중량"], [aria-label="진행 보조 중량"])')
  const page = document.scrollingElement
  if (!target?.getClientRects().length || !page) return
  const limit = Math.max(0, page.scrollHeight - page.clientHeight)
  // Collapsing the memo can clamp the old scroll offset to the new document height.
  const expectedTop = layoutMayShrink ? Math.min(completionTop, limit) : completionTop
  if (Math.abs(page.scrollTop - expectedTop) > 1) return
  const position = Math.max(0, page.scrollTop + target.getBoundingClientRect().top - header.getBoundingClientRect().bottom - 8)
  if (position > limit) {
    // A short workout can end before the card reaches the timer. Extend only the frame's bottom.
    const frameTop = page.scrollTop + frame.getBoundingClientRect().top
    frame.style.setProperty('--workout-reveal-min-height', Math.ceil(position + page.clientHeight - frameTop) + 'px')
  }
  if (Math.abs(position - page.scrollTop) > 1) {
    const instant = layoutMayShrink || frame.hasAttribute('data-rest-input-blocked') || matchMedia('(prefers-reduced-motion: reduce)').matches
    page.scrollTo({ top: position, behavior: instant ? 'instant' : 'smooth' })
  }
}
