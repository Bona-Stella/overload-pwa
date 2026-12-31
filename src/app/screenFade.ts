import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { usePageMotion } from './navigation.ts'
import commonUi from '../components/ui.module.css'

const fixedRegion = `[data-screen-fixed], .${commonUi.fixedFooter}, .online-routine > header, .statistics-wait, dialog, [role="dialog"], [popover]`
const noop = () => {}

function contentTargets(main: HTMLElement) {
  const fixed = new Set(main.querySelectorAll(fixedRegion))
  const parents = new Set<Element>()
  for (const region of fixed) {
    for (let parent = region.parentElement; parent && main.contains(parent); parent = parent.parentElement) {
      parents.add(parent)
    }
  }
  const targets: HTMLElement[] = []
  const visit = (node: HTMLElement) => {
    if (fixed.has(node) || node.hidden) return
    const style = getComputedStyle(node)
    if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed' || style.position === 'sticky') return
    if (parents.has(node) || style.display === 'contents') {
      for (const child of node.children) if (child instanceof HTMLElement) visit(child)
    } else targets.push(node)
  }
  visit(main)
  return targets
}

/** Animate live, committed body content. History and page preparation never wait for motion. */
export function useScreenFade(content: RefObject<HTMLElement | null>, authenticated: boolean) {
  const motion = usePageMotion()
  const previousRevision = useRef(motion.revision)
  const cancel = useRef(noop)

  useLayoutEffect(() => {
    const interrupt = () => cancel.current()
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    // The committed History revision cancels the old fade. A raw popstate listener
    // can run after the new revision's layout effect and accidentally cancel its arrival.
    const events = ['pointerdown', 'touchstart', 'keydown', 'pagehide'] as const
    for (const event of events) window.addEventListener(event, interrupt, { capture: true, passive: true })
    document.addEventListener('visibilitychange', interrupt)
    preference.addEventListener('change', interrupt)
    return () => {
      interrupt()
      for (const event of events) window.removeEventListener(event, interrupt, true)
      document.removeEventListener('visibilitychange', interrupt)
      preference.removeEventListener('change', interrupt)
    }
  }, [])

  useLayoutEffect(() => {
    if (!authenticated) cancel.current()
    if (motion.revision === previousRevision.current) return
    previousRevision.current = motion.revision
    cancel.current()
    const main = content.current
    if (!motion.animated || !authenticated || !main || document.hidden || !main.animate ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return

    const targets = contentTargets(main)
    const animations: Animation[] = []
    try {
      for (const node of targets) {
        const opacity = Number(getComputedStyle(node).opacity)
        const animation = node.animate([{ opacity: opacity * .45 }, { opacity }], { duration: 220, easing: 'ease-out', fill: 'backwards' })
        animation.id = 'screen-arrival'
        animations.push(animation)
      }
    } catch {
      animations.forEach(animation => animation.cancel())
      return
    }
    if (!animations.length) return

    // A fixed control or dialog may become ready just after its page. Keep it interactive
    // and at full opacity even if it is inserted into an animating parent.
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element) || !targets.some(target => target.contains(node))) continue
          const regions = node.matches(fixedRegion) ? [node] : [...node.querySelectorAll(fixedRegion)]
          if (regions.some(region => region.getClientRects().length > 0)) {
            stop()
            return
          }
        }
      }
    })
    const finish = () => {
      observer.disconnect()
      if (cancel.current === stop) cancel.current = noop
    }
    const stop = () => { animations.forEach(animation => animation.cancel()); finish() }
    cancel.current = stop
    observer.observe(main, { childList: true, subtree: true })
    void Promise.allSettled(animations.map(animation => animation.finished)).then(finish)
    return stop
  }, [authenticated, content, motion])
}
