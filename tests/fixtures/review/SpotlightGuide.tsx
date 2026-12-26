import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Glyph } from '../../../src/components/icons/Glyph.tsx'
import { positionGuide } from './spotlight-position.ts'
import type { SpotlightStep } from './spotlight-position.ts'
import styles from './Spotlight.module.css'

type Exit = 'skip' | 'complete'
type Guide = {
  steps: readonly SpotlightStep[]
  step: number
  hidden: boolean
  returnReady: boolean
  onStep: (next: number) => void
  onClose: (result: Exit) => void
  notice?: string
  replay?: number
  suspended?: boolean
  advance?: boolean
}

export function Spotlight({ children, ...guide }: Guide & { children: ReactNode }) {
  return <div className={styles.stage} data-guide-step={guide.step} onBlurCapture={event => {
    if (event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-expanded] [data-guide-skip]')) event.stopPropagation()
  }}>
    {children}
    <div className={styles.mount} hidden={guide.hidden}>
      {!guide.suspended && <SpotlightLayer key={guide.replay === undefined ? guide.step : guide.step + ':' + guide.replay} {...guide} />}
    </div>
  </div>
}

// Mounted with the restored screen. No part of the example remains under this fading scrim.
export function SpotlightReveal() {
  return <div className={styles.reveal} aria-hidden="true" />
}

function restrictBackground(stage: HTMLElement, target: HTMLElement | null, tabs: HTMLElement | null, second: HTMLElement | null) {
  const blocked: HTMLElement[] = []
  const block = (node: HTMLElement) => {
    if (!node.inert) { node.inert = true; blocked.push(node) }
  }
  if (tabs) block(tabs)
  const visit = (parent: HTMLElement) => {
    for (const child of parent.children) {
      if (!(child instanceof HTMLElement) || child instanceof HTMLDialogElement || child.classList.contains(styles.mount)) continue
      if (child === target || child === second) continue
      if (child.contains(target) || child.contains(second)) visit(child)
      else block(child)
    }
  }
  visit(stage)
  return () => blocked.forEach(node => { node.inert = false })
}

function SpotlightLayer({ steps, step, hidden, returnReady, onStep, onClose, notice, advance }: Guide) {
  const layer = useRef<HTMLDivElement>(null)
  const item = steps[step - 1]
  const [requested, setDestination] = useState<number | Exit>()
  const destination = requested ?? (advance && step < steps.length ? step + 1 : undefined)
  const skip = () => setDestination('skip')
  const exiting = typeof destination === 'string'
  const fadeOnly = exiting && !item.example
  const leaving = destination !== undefined && (!fadeOnly || returnReady)

  useLayoutEffect(() => {
    const overlay = layer.current
    if (!overlay || !leaving || destination === undefined || (exiting && !returnReady)) return
    // Finish an interrupted first entrance once. Keep this backdrop mounted across step changes.
    overlay.closest(`.${styles.mount}`)?.getAnimations().forEach(animation => animation.finish())
    const effect = fadeOnly ? overlay : overlay.querySelector('[data-spotlight]')
    let active = true
    // CSS is the timing source. Hidden layers and reduced motion have no animation to await.
    void Promise.allSettled(effect?.getAnimations().map(animation => animation.finished) ?? []).then(() => {
      if (!active) return
      if (typeof destination === 'number') onStep(destination)
      else onClose(destination)
    })
    return () => { active = false }
  }, [destination, exiting, fadeOnly, leaving, onClose, onStep, returnReady])

  useLayoutEffect(() => {
    const overlay = layer.current
    const stage = overlay?.closest<HTMLElement>('[data-guide-step]')
    const card = overlay?.querySelector<HTMLElement>('[role=dialog]')
    const content = card?.querySelector<HTMLElement>('.' + styles.content)
    if (!stage || !overlay || !card || !content) return
    const showOverflow = () => {
      card.toggleAttribute('data-more', content.scrollHeight - content.clientHeight - content.scrollTop > 1)
    }
    content.addEventListener('scroll', showOverflow)
    overlay.toggleAttribute('data-group', !!item.group)
    const shell = stage.closest('.app-shell')
    const tabs = shell?.querySelector<HTMLElement>('nav:has([data-tab])') ?? null
    const tools = shell?.querySelector<HTMLElement>('[data-guide]')
    let target: HTMLElement | null = null
    let panel: HTMLElement | null = null
    let second: HTMLElement | null = null
    let interactive: HTMLElement | null = null
    let release: (() => void) | undefined
    const measure = () => {
      const candidate = stage.querySelector<HTMLElement>(item.target)
      const next = candidate?.getClientRects().length && candidate.offsetWidth && candidate.offsetHeight ? candidate : null
      const expanded = item.panel && next?.querySelector<HTMLElement>(item.panel)
      const list = expanded && expanded.getClientRects().length ? expanded : null
      const allowed = !list && item.group ? next?.closest<HTMLElement>(item.group) ?? next : next
      const action = next && item.secondary ? stage.querySelector<HTMLElement>(item.secondary) : null
      const secondary = action?.getClientRects().length ? action : null
      if (next !== target || allowed !== interactive || secondary !== second || !release) {
        if (second) resize.unobserve(second)
        second = secondary
        if (second) resize.observe(second)
        overlay.toggleAttribute('data-paired', !!second)
        interactive = allowed
        release?.()
        if (target) resize.unobserve(target)
        target = next
        if (target) resize.observe(target)
        release = restrictBackground(stage, interactive, tabs, second)
        overlay.toggleAttribute('data-missing', !target)
        if (!target) {
          card.style.removeProperty('width')
          card.style.removeProperty('max-height')
          if (!hidden) card.focus({ preventScroll: true })
        }
      }
      if (list !== panel) {
        if (panel) resize.unobserve(panel)
        panel = list
        if (panel) resize.observe(panel)
        overlay.toggleAttribute('data-expanded', !!panel)
      }
      if (target && !hidden) {
        const anchor = panel?.closest<HTMLElement>('[data-dropdown="action"], [data-dropdown="value"]') ?? target
        positionGuide(anchor, panel, overlay, card, tabs, item.group, item.fixed, second, item.includePrevious, item.scrollTarget)
      }
      showOverflow()
    }
    const resize = new ResizeObserver(measure)
    for (const node of [stage, card, tabs, ...stage.querySelectorAll('[data-keyboard-header], footer')]) if (node) resize.observe(node)
    const changes = new MutationObserver(measure)
    changes.observe(stage, { childList: true, subtree: true, attributes: true,
      attributeFilter: ['hidden', 'data-open', 'data-placement', 'class', 'data-click-action', 'data-spot-target'] })
    measure()
    const sources = [window, window.visualViewport]
    for (const source of sources) {
      source?.addEventListener('resize', measure)
      source?.addEventListener('scroll', measure)
    }
    // The compact skip button is outside the connected dropdown. Keep it mounted until click.
    const keepOpen = (event: PointerEvent) => {
      if (panel && event.target instanceof Node && card.contains(event.target)) event.stopPropagation()
    }
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (panel) target?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')?.click()
        else skip()
      }
      if (event.key !== 'Tab' || hidden) return
      const controls = [...stage.querySelectorAll<HTMLElement>('button:not(:disabled)')]
        .filter(el => !el.closest('[inert]') && el.getClientRects().length)
      if (tools) controls.push(tools)
      if (!controls.length) return
      const index = controls.indexOf(document.activeElement as HTMLElement)
      const current = index < 0 && event.shiftKey ? 0 : index
      event.preventDefault()
      const next = controls[(current + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]
      next.focus({ preventScroll: true })
      if (content.contains(next)) {
        const box = content.getBoundingClientRect()
        const button = next.getBoundingClientRect()
        // Keep the focus outline visible without scrolling the highlighted screen.
        content.scrollBy({ top: Math.min(0, button.top - box.top - 4) + Math.max(0, button.bottom - box.bottom + 4),
          behavior: 'instant' })
      } else if (item.scrollTarget && target?.contains(next)) {
        const rect = target.getBoundingClientRect(), button = next.getBoundingClientRect()
        target.scrollBy({ top: Math.min(0, button.top - rect.top) + Math.max(0, button.bottom - rect.bottom), behavior: 'instant' })
      } else if (next.closest('[data-dropdown-scroll]')) next.scrollIntoView({ block: 'nearest' })
    }
    window.addEventListener('pointerdown', keepOpen, true)
    window.addEventListener('keydown', keys)
    if (!hidden) card.focus({ preventScroll: true })
    return () => {
      release?.()
      if (item.scrollTarget && target) {
        for (const key of ['max-height', 'min-height', 'overflow-y', 'overscroll-behavior']) target.style.removeProperty(key)
      }
      if (item.group || item.scrollTarget) stage.style.removeProperty('padding-top')
      content.removeEventListener('scroll', showOverflow)
      changes.disconnect()
      resize.disconnect()
      window.removeEventListener('pointerdown', keepOpen, true)
      window.removeEventListener('keydown', keys)
      for (const source of sources) {
        source?.removeEventListener('resize', measure)
        source?.removeEventListener('scroll', measure)
      }
    }
  }, [item, hidden])

  return <div ref={layer} className={styles.layer} data-leaving={leaving ? fadeOnly ? 'fade' : 'cover' : undefined}>
    <div className={styles.spot} style={{ borderRadius: item.radius }} data-spotlight aria-hidden="true"><i /></div>
    {item.secondary && <div className={styles.spot + ' ' + styles.secondary} style={{ borderRadius: item.radius }} aria-hidden="true"><i /></div>}
    <GuideBubble item={item} step={step} count={steps.length} notice={notice} onMove={setDestination} />
  </div>
}

function GuideBubble({ item, step, count, notice, onMove }: {
  item: SpotlightStep; step: number; count: number; notice?: string; onMove: (next: number | Exit) => void
}) {
  const last = step === count
  return <section className={styles.card} role="dialog" aria-labelledby="spot-title" tabIndex={-1}
    aria-describedby="spot-progress spot-description">
    <div className={styles.content}>
      <div className={styles.top}>
        <div className={styles.progress}>
          <span className={styles.dots} aria-hidden="true">{Array.from({ length: count }, (_, index) =>
            <i key={index} data-current={step === index + 1 || undefined} data-past={step > index + 1 || undefined} />)}</span>
          <span id="spot-progress">{step} / {count}{item.example && <span className={styles.example}>예시</span>}</span>
        </div>
        <button type="button" className={styles.skip} data-guide-skip onClick={() => onMove('skip')}>가이드 건너뛰기</button>
      </div>
      <h3 id="spot-title">{item.title}</h3>
      <p id="spot-description">{item.body}</p>
      {notice && <p role="status">{notice}</p>}
      <div className={styles.bottom}>
        <button type="button" disabled={step === 1} onClick={() => onMove(step - 1)}>
          <Glyph name="previous" /> 이전
        </button>
        <button type="button" className={styles.next} onClick={() => onMove(last ? 'complete' : step + 1)}>
          {last ? '완료' : '다음'} <Glyph name={last ? 'check' : 'next'} />
        </button>
      </div>
    </div>
  </section>
}
