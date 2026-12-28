import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode, RefObject } from 'react'
import { Glyph } from '../icons/Glyph.tsx'
import { positionGuide, temporaryStyles } from './spotlight-position.ts'
import type { SpotlightStep } from './spotlight-types.ts'
import { useStepMotion } from './spotlight-motion.ts'
import type { StepFrame } from './spotlight-motion.ts'
import styles from './Spotlight.module.css'

type Exit = 'skip' | 'complete'
export type SpotlightProps = {
  children: ReactNode
  steps: readonly SpotlightStep[]
  step: number
  visible?: boolean
  navigation?: (stage: HTMLElement) => HTMLElement | null
  additionalControls?: (stage: HTMLElement) => HTMLElement[]
  returnReady: boolean
  onStep: (next: number) => void
  onClose: (result: Exit) => void
  onIntent?: (result: Exit) => void
  notice?: ReactNode
  revision?: number
  advance?: boolean
  exampleLabel?: string
  reserveDocks?: boolean
  onFailure?: (type: 'measurement' | 'target') => void
}

type Tap = { step: number; pointer: string; x: number; y: number }
type LayerProps = Omit<SpotlightProps, 'children'> & {
  originRef: RefObject<HTMLElement | null>
  tapRef: RefObject<Tap | null>
  frameRef: RefObject<StepFrame | null>
}

export function SpotlightGuide({ children, visible = true, ...guide }: SpotlightProps) {
  const originRef = useRef<HTMLElement | null>(null)
  const tapRef = useRef<Tap | null>(null)
  const frameRef = useRef<StepFrame | null>(null)
  useLayoutEffect(() => { if (!visible) frameRef.current = null }, [visible])
  useLayoutEffect(() => () => { tapRef.current = null }, [visible, guide.revision])

  useEffect(() => {
    if (!visible) return
    return () => {
      // A restored screen may already have chosen its own destination.
      const previous = originRef.current
      originRef.current = null
      if (document.activeElement === document.body && previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [visible])

  return <div className={styles.stage} data-guide-step={guide.step} onKeyDownCapture={event => {
    if ((event.key === 'Enter' || event.key === ' ') &&
        event.currentTarget.querySelector('[data-opening]:not([hidden])')) event.preventDefault()
  }} onBlurCapture={event => {
    if (event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-expanded] [data-guide-skip]')) event.stopPropagation()
  }}>
    {children}
    {visible && guide.exampleLabel && <div className={styles.transition} data-example-transition hidden aria-hidden="true">
      <span>예시</span>
    </div>}
    <div className={styles.mount} hidden={!visible}>
      {visible && <SpotlightLayer key={guide.step + ':' + (guide.revision ?? 0)} originRef={originRef} tapRef={tapRef} frameRef={frameRef} {...guide} />}
    </div>
  </div>
}

// Mounted with the restored screen. No part of the example remains under this fading scrim.
export function SpotlightReveal() {
  return <div className={styles.reveal} aria-hidden="true" />
}

// Reconcile siblings on DOM replacement as well as on changes to the highlight.
// Leave nodes already blocked by the host under its control.
function background(stage: HTMLElement, tabs: HTMLElement | null) {
  const blocked = new Set<HTMLElement>()
  const release = (node: HTMLElement) => {
    if (node.getAttribute('inert') === 'inert') node.inert = false
    blocked.delete(node)
  }
  const update = (target: HTMLElement | null, second: HTMLElement | null) => {
    const inactive = new Set<HTMLElement>()
    if (tabs) inactive.add(tabs)
    const visit = (parent: HTMLElement) => {
      for (const child of parent.children) {
        if (!(child instanceof HTMLElement) || child instanceof HTMLDialogElement || child.classList.contains(styles.mount) ||
          child.hasAttribute('data-example-transition')) continue
        if (child === target || child === second) continue
        if (child.contains(target) || child.contains(second)) visit(child)
        else inactive.add(child)
      }
    }
    visit(stage)
    for (const node of blocked) if (!inactive.has(node)) release(node)
    for (const node of inactive) {
      if (node.inert) continue
      // A later host write via node.inert = true sets the empty attribute.
      node.setAttribute('inert', 'inert')
      blocked.add(node)
    }
  }
  return { update, clear: () => blocked.forEach(release) }
}

function SpotlightLayer({ steps, step, revision, originRef, tapRef, frameRef, navigation, additionalControls, returnReady, onStep, onClose, onIntent, notice, advance, onFailure, exampleLabel, reserveDocks }: LayerProps) {
  const layer = useRef<HTMLDivElement>(null)
  const item = steps[step - 1]
  const [request, setRequest] = useState<{ next: number | Exit; tap: Tap | null }>()
  const delivered = useRef(false)
  const destination = advance && step < steps.length ? step + 1 : request?.next
  const move = useCallback((next: number | Exit, event?: MouseEvent<HTMLButtonElement>) => {
    let tap: Tap | null = null
    if (event?.detail) {
      const { clientX: x, clientY: y, nativeEvent } = event
      const pointer = nativeEvent instanceof PointerEvent ? nativeEvent.pointerType : 'mouse'
      const previous = tapRef.current
      // The arriving card can put a different action under the same finger.
      // Allow a small amount of contact drift in viewport CSS pixels.
      if (previous?.step === step && previous.pointer === pointer &&
        Math.hypot(x - previous.x, y - previous.y) <= 12 &&
        event.currentTarget.closest('[role=dialog]')?.getAnimations().some(a => a.playState === 'running')) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (typeof next === 'number') tap = { step: next, pointer, x, y }
    }
    if (request || delivered.current) return
    if (typeof next === 'string') onIntent?.(next)
    setRequest({ next, tap })
  }, [step, tapRef, request, onIntent])
  const exiting = typeof destination === 'string'
  const fadeOnly = exiting && !item.example
  const leaving = exiting && (!fadeOnly || returnReady)

  useLayoutEffect(() => {
    const overlay = layer.current
    if (!overlay || destination === undefined || (exiting && !returnReady)) return
    // Finish an interrupted first entrance once. Keep this backdrop mounted across step changes.
    overlay.closest(`.${styles.mount}`)?.getAnimations().forEach(animation => animation.finish())
    if (typeof destination === 'number') {
      if (delivered.current) return
      delivered.current = true
      tapRef.current = advance ? null : request?.tap ?? null
      onStep(destination)
      return
    }
    const effect = fadeOnly ? overlay : overlay.querySelector('[data-spotlight]')
    let active = true
    // CSS is the timing source. Hidden layers and reduced motion have no animation to await.
    void Promise.allSettled(effect?.getAnimations().filter(a => a.id !== 'spot-step').map(a => a.finished) ?? []).then(() => {
      if (!active || delivered.current) return
      delivered.current = true
      tapRef.current = null
      onClose(destination)
    })
    return () => { active = false }
  }, [advance, destination, exiting, fadeOnly, leaving, onClose, onStep, request, returnReady, tapRef])

  useLayoutEffect(() => {
    const overlay = layer.current
    const stage = overlay?.closest<HTMLElement>('[data-guide-step]')
    const card = overlay?.querySelector<HTMLElement>('[role=dialog]')
    const content = card?.querySelector<HTMLElement>('.' + styles.content)
    if (!stage || !overlay || !card || !content) return
    const marker = stage.querySelector<HTMLElement>('[data-example-transition]')
    const revealControl = (next: HTMLElement) => {
      const box = content.getBoundingClientRect()
      const button = next.getBoundingClientRect()
      // Keep the focus outline visible without scrolling the highlighted screen.
      content.scrollBy({ top: Math.min(0, button.top - box.top - 4) + Math.max(0, button.bottom - box.bottom + 4),
        behavior: 'instant' })
    }
    const showOverflow = () => {
      card.toggleAttribute('data-more', content.scrollHeight - content.clientHeight - content.scrollTop > 1)
    }
    content.addEventListener('scroll', showOverflow)
    overlay.toggleAttribute('data-group', !!item.group)
    const tabs = navigation?.(stage) ?? null
    const blocked = background(stage, tabs)
    const layout = temporaryStyles()
    const previous = document.activeElement
    if (!originRef.current && previous instanceof HTMLElement && previous !== document.body && !stage.contains(previous)) {
      originRef.current = previous
    }
    let target: HTMLElement | null = null
    let panel: HTMLElement | null = null
    let second: HTMLElement | null = null
    let interactive: HTMLElement | null = null
    let active = true
    let refresh = true
    let retry = 0
    let missingSince = 0
    let stableFrames = 0
    let viewport = ''
    function recheck(now: number) {
      retry = 0
      if (!active || !onFailure || target || !stage) return
      const view = window.visualViewport
      const size = [view?.width, view?.height, view?.offsetTop, stage?.offsetHeight].join('/')
      const waiting = stage?.querySelector('dialog[open], [data-open=true]') ||
        stage?.getAnimations({ subtree: true }).some(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))
      stableFrames = !waiting && viewport === size ? stableFrames + 1 : 0
      viewport = size
      measure()
      if (!target && ((now - missingSince >= 600 && stableFrames >= 4) || now - missingSince >= 3000)) {
        onFailure('target')
      }
    }
    function measure() {
      try {
        update()
        if (!active || !onFailure) return
        if (target) {
          cancelAnimationFrame(retry)
          retry = missingSince = stableFrames = 0
        } else if (!retry) {
          if (!missingSince) missingSince = performance.now()
          retry = requestAnimationFrame(recheck)
        }
      } catch (error) {
        if (!onFailure) throw error
        onFailure('measurement')
      }
    }
    const update = () => {
      if (!active) return
      const focused = item.interactiveGroup && document.activeElement?.matches(':focus-visible')
        ? document.activeElement.closest<HTMLElement>(item.target) : null
      const candidate = focused && stage.contains(focused) ? focused : stage.querySelector<HTMLElement>(item.target)
      const next = candidate?.getClientRects().length && candidate.offsetWidth && candidate.offsetHeight &&
        (!onFailure || getComputedStyle(candidate).visibility === 'visible') ? candidate : null
      const expanded = item.panel && next?.querySelector<HTMLElement>(item.panel)
      const list = expanded && expanded.getClientRects().length ? expanded : null
      const container = item.group ?? item.interactiveGroup
      const group = !list && container ? next?.closest<HTMLElement>(container) : null
      const allowed = group && stage.contains(group) ? group : next
      const action = next && item.secondary ? stage.querySelector<HTMLElement>(item.secondary) : null
      const secondary = action?.getClientRects().length ? action : null
      if (next !== target || allowed !== interactive || secondary !== second || refresh) {
        if (second) resize.unobserve(second)
        second = secondary
        if (second) resize.observe(second)
        overlay.toggleAttribute('data-paired', !!second)
        interactive = allowed
        refresh = false
        if (target !== next) layout.clear()
        if (target) resize.unobserve(target)
        target = next
        if (target) resize.observe(target)
        blocked.update(interactive, second)
        overlay.toggleAttribute('data-missing', !target)
        if (!target) {
          card.style.removeProperty('width')
          card.style.removeProperty('max-height')
          card.removeAttribute('data-short')
          card.focus({ preventScroll: true })
        }
      }
      if (list !== panel) {
        if (panel) {
          resize.unobserve(panel)
          layout.restore(panel)
        }
        panel = list
        if (panel) resize.observe(panel)
        overlay.toggleAttribute('data-expanded', !!panel)
        if (marker && panel) overlay.setAttribute('data-opened', '')
      }
      if (target) {
        const dropdown = panel?.closest<HTMLElement>('[data-dropdown="action"], [data-dropdown="value"]')
        const anchor = dropdown && target.contains(dropdown) ? dropdown : target
        positionGuide(stage, anchor, panel, overlay, card, tabs, second, item, layout, reserveDocks)
      }
      if (marker) {
        const box = card.getBoundingClientRect()
        marker.style.setProperty('--label-top', box.top + 12 + 'px')
        marker.style.setProperty('--label-left', box.left + 14 + 'px')
      }
      showOverflow()
    }
    // Recheck focus only when the scroll pane itself changes size, never on manual scroll.
    const resize = new ResizeObserver(entries => {
      measure()
      const focused = document.activeElement
      if (focused instanceof HTMLElement && content.contains(focused) && entries.some(entry => entry.target === content)) {
        revealControl(focused)
      }
    })
    resize.observe(content)
    for (const node of [stage, card, tabs, ...stage.querySelectorAll('[data-keyboard-header], footer')]) if (node) resize.observe(node)
    const changes = new MutationObserver(records => {
      if (records.some(record => record.type === 'childList')) refresh = true
      measure()
    })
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
      if (event.defaultPrevented || stage.querySelector('dialog[open]') ||
        (event.target instanceof Element && event.target.closest('dialog[open]'))) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (panel) target?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')?.click()
        else move('skip')
      }
      // The initial focus and the fixed skip button sit outside the scroll pane.
      if (event.target instanceof Node && card.contains(event.target) && !content.contains(event.target) &&
          content.scrollHeight > content.clientHeight && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault()
        content.scrollBy({ top: event.key === 'ArrowUp' ? -32 : 32, behavior: 'instant' })
      }
      if (event.key !== 'Tab') return
      const controls = [...stage.querySelectorAll<HTMLElement>('button'), ...(additionalControls?.(stage) ?? [])]
        .filter(el => !el.matches(':disabled') && !el.closest('[inert], [hidden]') &&
          el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
      if (!controls.length) return
      const index = controls.indexOf(document.activeElement as HTMLElement)
      const current = index < 0 && event.shiftKey ? 0 : index
      event.preventDefault()
      const next = controls[(current + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]
      next.focus({ preventScroll: true })
      if (content.contains(next)) {
        revealControl(next)
      } else if (item.interactiveGroup && interactive?.contains(next)) {
        measure()
      } else if (item.scrollTarget && target?.contains(next)) {
        const rect = target.getBoundingClientRect(), button = next.getBoundingClientRect()
        target.scrollBy({ top: Math.min(0, button.top - rect.top) + Math.max(0, button.bottom - rect.bottom), behavior: 'instant' })
      } else if (next.closest('[data-dropdown-scroll]')) next.scrollIntoView({ block: 'nearest' })
    }
    window.addEventListener('pointerdown', keepOpen, true)
    window.addEventListener('keydown', keys)
    card.focus({ preventScroll: true })
    return () => {
      active = false
      cancelAnimationFrame(retry)
      changes.disconnect()
      resize.disconnect()
      blocked.clear()
      layout.clear()
      content.removeEventListener('scroll', showOverflow)
      window.removeEventListener('pointerdown', keepOpen, true)
      window.removeEventListener('keydown', keys)
      for (const source of sources) {
        source?.removeEventListener('resize', measure)
        source?.removeEventListener('scroll', measure)
      }
    }
  }, [item, navigation, additionalControls, originRef, move, onFailure, reserveDocks])

  useStepMotion(layer, frameRef, step, revision, leaving)

  // The example itself paints before a fading card can identify it. Keep the
  // marker outside both opacity animations, including while the old step exits.
  useLayoutEffect(() => {
    const mount = layer.current?.parentElement
    const marker = mount?.previousElementSibling
    if (!mount || !(marker instanceof HTMLElement) || !marker.hasAttribute('data-example-transition')) return
    const opening = mount.getAnimations()
    const effects = [...opening, ...layer.current!.querySelector('[role=dialog]')!.getAnimations().filter(a => a.id !== 'spot-step')]
    marker.toggleAttribute('hidden', !leaving && !effects.length)
    marker.toggleAttribute('data-opening', opening.length > 0)
    let active = true
    if (!leaving) void Promise.allSettled(effects.map(a => a.finished)).then(() => {
      if (active) marker.setAttribute('hidden', '')
    })
    return () => { active = false }
  }, [leaving])

  return <div ref={layer} className={styles.layer} data-retrying={onFailure ? true : undefined}
    data-guide-exit={exiting ? destination : undefined} data-leaving={leaving ? fadeOnly ? 'fade' : 'cover' : undefined}>
    <div className={styles.spot} style={{ borderRadius: item.radius }} data-spotlight aria-hidden="true"><i /></div>
    {item.secondary && <div className={styles.spot + ' ' + styles.secondary} style={{ borderRadius: item.radius }} aria-hidden="true"><i /></div>}
    <GuideBubble label={step === 1 ? exampleLabel : undefined} item={item} step={step} count={steps.length} notice={notice} onMove={move} />
  </div>
}

function GuideBubble({ label, item, step, count, notice, onMove }: {
  label?: string; item: SpotlightStep; step: number; count: number; notice?: ReactNode; onMove: (next: number | Exit, event: MouseEvent<HTMLButtonElement>) => void
}) {
  const last = step === count
  return <section className={styles.card} role="dialog" aria-labelledby="spot-title" tabIndex={-1}
    aria-describedby={label ? "spot-progress spot-label spot-description" : "spot-progress spot-description"}>
    <div className={styles.top}>
      <div className={styles.progress}>
        <span className={styles.dots} aria-hidden="true">{Array.from({ length: count }, (_, index) =>
          <i key={index} data-current={step === index + 1 || undefined} data-past={step > index + 1 || undefined} />)}</span>
        <span id="spot-progress">{step} / {count}{(item.example || label) && <span className={styles.example}>예시</span>}</span>
      </div>
      <button type="button" className={styles.skip} data-guide-skip onClick={event => onMove('skip', event)}>가이드 건너뛰기</button>
    </div>
    {label && <span id="spot-label" className={styles.label}>{label}</span>}
    <div className={styles.content} data-guide-scroll>
      <h3 id="spot-title">{item.title}</h3>
      <p id="spot-description">{item.body}</p>
      {notice && <p role="status">{notice}</p>}
      <div className={styles.bottom}>
        <button type="button" disabled={step === 1} onClick={event => onMove(step - 1, event)}>
          <Glyph name="previous" /> 이전
        </button>
        <button type="button" className={styles.next} onClick={event => onMove(last ? 'complete' : step + 1, event)}>
          {last ? '완료' : '다음'} <Glyph name={last ? 'check' : 'next'} />
        </button>
      </div>
    </div>
  </section>
}
