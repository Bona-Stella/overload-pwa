import { Component, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AppShell } from '../../app/AppShell.tsx'
import { TransientSurface, useTransientSurface } from '../../app/navigation.ts'
import { temporaryStyles } from '../../components/spotlight/spotlight-position.ts'
import { prepareGuide } from './guide-run.ts'
import type { Example, ExampleProps, GuideResult } from './guide-run.ts'
import '../workout-online/online.css'
import styles from './Guide.module.css'

type Props = Pick<GuideResult, 'guide' | 'source'> & {
  signal: AbortSignal
  onExit: (result: GuideResult) => void
  prepare?: typeof prepareGuide
  onShown?: () => void
}

class Boundary extends Component<{ children: ReactNode; fail: () => void }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.fail() }
  render() { return this.state.failed ? null : this.props.children }
}

// Mount one instance per launch. Cancellation is explicit, including while importing.
export function GuideRun({ guide, source, signal, onExit, onShown, prepare = prepareGuide }: Props) {
  const [Screen, setScreen] = useState<Example>()
  const [result, setResult] = useState<GuideResult>()
  const shown = useRef(false)
  const settled = useRef(false)
  const delivered = useRef(false)
  const finish = useCallback((reason: GuideResult['reason'], failure?: GuideResult['failure']) => {
    if (settled.current) return
    settled.current = true
    setResult({ guide, source, reason, shown: shown.current, ...(failure && { failure }) })
  }, [guide, source])
  useEffect(() => {
    let active = true
    const cancel = () => finish('cancel')
    if (signal.aborted) { cancel(); return }
    signal.addEventListener('abort', cancel)
    void Promise.resolve().then(() => active && !signal.aborted ? prepare(guide) : undefined).then(screen => {
      if (active && !settled.current) setScreen(() => screen)
    }, () => { if (active) finish('failure', 'module') })
    return () => { active = false; signal.removeEventListener('abort', cancel) }
  }, [guide, prepare, finish, signal])
  useEffect(() => {
    if (result && !delivered.current) {
      delivered.current = true
      onExit(result)
    }
  }, [result, onExit])
  useLayoutEffect(() => {
    if (Screen && !result && !signal.aborted) onShown?.()
  }, [Screen, result, signal, onShown])
  if (!Screen || result || signal.aborted) return null
  return createPortal(<Boundary fail={() => finish('failure', 'render')}>
    <Stage Screen={Screen} guide={guide} finish={finish} shownRef={shown} />
  </Boundary>, document.body)
}

const ignore = () => {}

function Stage({ Screen, guide, finish, shownRef }: {
  Screen: Example; guide: Props['guide']; shownRef: { current: boolean }
  finish: (reason: GuideResult['reason'], failure?: GuideResult['failure']) => void
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const back = useRef<(() => void) | null>(null)
  const [step, move] = useState(1)
  const [ready, setReady] = useState(false)
  const attach = useCallback((element: HTMLDivElement | null) => {
    root.current = element
    if (element) setReady(true)
  }, [])
  const close = useCallback(() => {
    // A committed completion or skip owns the result through its exit animation.
    if (!root.current?.querySelector('[data-guide-exit]')) finish('close')
  }, [finish])
  const fail = useCallback((kind: 'measurement' | 'target') => finish('failure', kind), [finish])
  const dismissChild = useCallback(() => {
    const trigger = root.current?.querySelector<HTMLButtonElement>('[data-dropdown][data-open=true] button[aria-expanded=true]')
    if (trigger) { trigger.click(); trigger.focus({ preventScroll: true }); return true }
    const search = root.current?.querySelector('.search-disclosure[aria-expanded=true]')
    if (search) {
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      return true
    }
    if (!back.current) return false
    back.current()
    return true
  }, [])
  const leave = useCallback(() => {
    const modal = root.current?.querySelector<HTMLDialogElement>('dialog[open]')
    if (modal) {
      if (modal.getAttribute('closedby') !== 'none') modal.dispatchEvent(new Event('cancel', { cancelable: true }))
      return true
    }
    if (dismissChild()) return true
    close()
    return false
  }, [close, dismissChild])
  const navigationFailed = useCallback(() => finish('failure', 'navigation'), [finish])
  useTransientSurface(id, leave, navigationFailed)

  useLayoutEffect(() => {
    const node = root.current!
    const prior = document.activeElement
    const top = scrollY
    const inline = temporaryStyles()
    const blocked: HTMLElement[] = []
    for (const sibling of document.body.children) {
      if (!(sibling instanceof HTMLElement) || sibling === node || sibling.matches('script, style, link')) continue
      if (!sibling.inert) {
        sibling.setAttribute('inert', 'inert')
        blocked.push(sibling)
      }
      inline.set(sibling, 'display', 'none')
    }
    const escape = (event: KeyboardEvent) => {
      if (!event.isTrusted || event.key !== 'Escape' || event.defaultPrevented || node.querySelector('dialog[open]')) return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat && !dismissChild()) close()
    }
    window.addEventListener('keydown', escape, true)
    const annotate = () => {
      for (const panel of node.querySelectorAll('dialog[open], [data-dropdown-panel]')) {
        panel.setAttribute('aria-description', '예시 · 실제 데이터에 저장되지 않아요')
      }
    }
    const changes = new MutationObserver(annotate)
    changes.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'data-open'] })
    return () => {
      back.current = null
      changes.disconnect()
      window.removeEventListener('keydown', escape, true)
      inline.clear()
      for (const element of blocked) if (element.getAttribute('inert') === 'inert') element.inert = false
      if (prior instanceof HTMLElement && prior.isConnected && prior !== document.body) {
        prior.focus({ preventScroll: true })
      } else {
        const heading = document.getElementById('root')?.querySelector<HTMLElement>('h1')
        if (heading) {
          const hadIndex = heading.hasAttribute('tabindex')
          if (!hadIndex) heading.tabIndex = -1
          heading.focus({ preventScroll: true })
          if (!hadIndex) heading.removeAttribute('tabindex')
        }
      }
      window.scrollTo({ top, behavior: 'instant' })
    }
  }, [close, dismissChild])
  useLayoutEffect(() => { if (ready) shownRef.current = true }, [shownRef, ready])
  const tab = guide === 'records' ? 'history' : guide === 'routine' ? 'routines' : 'home'
  return <div className={styles.run} ref={attach} data-example={guide} role="region"
    aria-label="예시 · 실제 데이터에 저장되지 않아요">
    {ready && <TransientSurface value><AppShell tab={tab} authenticated focused={guide === 'workout' || guide === 'routine' && step >= 4} onNavigate={ignore}>
      <Screen step={step} move={move} finish={finish} fail={fail} back={back} />
    </AppShell></TransientSurface>}
  </div>
}

// All in-guide subpages and native dialogs share a single browser history entry.
export function ExamplePage({ children, run, onBack }: {
  children: ReactNode; run: ExampleProps; onBack: () => void
}) {
  const { back: backRef } = run
  const title = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const previous = document.activeElement
    const tabs = title.current?.closest('.app-shell')?.querySelector<HTMLElement>('nav:has([data-tab])')
    const block = tabs && !tabs.inert
    if (block) tabs.setAttribute('inert', 'inert')
    const y = window.scrollY
    window.scrollTo({ top: 0, behavior: 'instant' })
    title.current?.focus({ preventScroll: true })
    return () => {
      if (block && tabs.getAttribute('inert') === 'inert') tabs.inert = false
      // On whole-run dismissal Stage has already restored the host's scroll.
      if (!backRef.current) return
      window.scrollTo({ top: y, behavior: 'instant' })
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [backRef])
  useLayoutEffect(() => {
    backRef.current = onBack
    return () => { backRef.current = null }
  }, [backRef, onBack])
  return <section className="stack">
    <div tabIndex={-1} ref={title} className={styles.label}>
      <span>예시 · 실제 데이터에 저장되지 않아요</span>
      <button type="button" onClick={() => run.finish('skip')}>가이드 건너뛰기</button>
    </div>
    {children}
  </section>
}
