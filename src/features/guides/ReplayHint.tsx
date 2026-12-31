import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { focusGuideHeading, hostObstructed } from './guide-run.ts'
import styles from './Guide.module.css'

const message = { id: 'guide-replay', tone: 'info', message: '설정의 ‘사용 가이드’에서 다시 볼 수 있어요.' } as const
const otherToast = '#root [data-screen-fixed][data-tone]:not([data-guide-hint] *):not([hidden] *)'

type Props = {
  response: Promise<{ showReplayHint: boolean } | undefined>
  returned: boolean
  dismiss: () => void
}

// One live AUTO exit owns both the response and its original History entry.
export function ReplayHint({ response, returned, dismiss }: Props) {
  const [shell, setShell] = useState<HTMLElement | null>(null)
  const visible = useRef(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const previousHeading = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const index = history.state?.overloadNavigation?.index
    const events = new AbortController()
    const cancel = () => { events.abort(); dismiss() }
    const invalid = () => document.hidden || history.state?.overloadNavigation?.index !== index ||
      hostObstructed() || !!document.querySelector(otherToast)
    const check = () => { if (invalid()) cancel() }
    const observer = new MutationObserver(check)
    observer.observe(document.getElementById('root')!, { subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ['hidden', 'open', 'role', 'data-open', 'data-tone'] })
    const input = (event: Event) => {
      if (visible.current && (event.target instanceof Node && wrapper.current?.contains(event.target) ||
        event instanceof KeyboardEvent && event.key === 'Tab')) return
      cancel()
    }
    const options = { capture: true, signal: events.signal }
    for (const name of ['keydown', 'pointerdown', 'click', 'wheel', 'touchmove', 'input', 'pagehide', 'visibilitychange']) {
      window.addEventListener(name, input, options)
    }
    // The portal's single transient Back is part of return, not a new navigation.
    window.addEventListener('popstate', check, options)
    check()
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    if (returned) {
      let granted = false
      let deadline = 0
      const show = () => {
        if (!deadline || !granted || events.signal.aborted) return
        const host = document.querySelector<HTMLElement>('#root .app-shell')
        if (!host || invalid() || host.closest('[inert],[hidden]') || !host.getClientRects().length ||
          !host.contains(document.activeElement) || performance.now() >= deadline) return cancel()
        clearTimeout(timer)
        visible.current = true
        setShell(host)
      }
      void response.then(result => {
        if (events.signal.aborted) return
        if (!result?.showReplayHint) return cancel()
        granted = true
        show()
      })
      // Stage restores focus in its layout cleanup. Wait for the matching history pop as well.
      const ready = () => {
        if (events.signal.aborted) return
        if (history.state?.transientSurface) { frame = requestAnimationFrame(ready); return }
        clearTimeout(timer)
        deadline = performance.now() + 300
        timer = setTimeout(cancel, 300)
        show()
      }
      timer = setTimeout(cancel, 300)
      frame = requestAnimationFrame(ready)
    }
    return () => {
      events.abort()
      observer.disconnect()
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [response, returned, dismiss])

  useLayoutEffect(() => {
    if (!shell) return
    const bounds = wrapper.current
    const pill = bounds?.querySelector<HTMLElement>('[data-screen-fixed]')
    if (!bounds || !pill) return
    const viewport = window.visualViewport
    const measure = () => {
      const safe = bounds.getBoundingClientRect()
      const top = Math.max(safe.top, viewport?.offsetTop ?? 0) + 8
      const dock = shell.querySelector('nav[aria-label="기본 탐색"]')?.getBoundingClientRect()
      const bottom = Math.min(safe.bottom, viewport ? viewport.offsetTop + viewport.height : innerHeight,
        dock?.height ? dock.top : innerHeight) - 8
      const height = pill.offsetHeight
      const protectedNodes = [
        ...shell.querySelectorAll('main :is(h1,h2,h3,p,ol,button,a,input,[role=alert]), header :is(button,a)'),
        bounds.contains(document.activeElement) ? null : document.activeElement,
      ]
      const rect = pill.getBoundingClientRect()
      const areas = protectedNodes.flatMap(el => el ? Array.from(el.getClientRects()) : [])
        .filter(r => r.width && r.height && r.right > rect.left && r.left < rect.right && r.top < bottom && r.bottom > top)
      // Prefer the dock, then gaps above controls. Tight layouts may only have
      // the space between the header action and the first title.
      const place = (gap: number) => {
        let y = bottom - height
        for (const area of areas) {
          if (y < area.bottom + gap && y + height > area.top - gap) y = area.top - height - gap
        }
        return y >= top ? y : undefined
      }
      areas.sort((a, b) => b.top - a.top)
      const y = place(8) ?? place(1) ?? place(0)
      // There is no safe placement in a severely occluded viewport. Don't cover a control.
      if (y === undefined) { dismiss(); return }
      pill.style.top = y + 'px'
      pill.style.bottom = 'auto'
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(pill)
    resize.observe(shell)
    resize.observe(bounds)
    const changes = new MutationObserver(measure)
    changes.observe(shell, { childList: true, characterData: true, subtree: true })
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    window.addEventListener('focusin', measure)
    viewport?.addEventListener('resize', measure)
    viewport?.addEventListener('scroll', measure)
    return () => {
      resize.disconnect()
      changes.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('focusin', measure)
      viewport?.removeEventListener('resize', measure)
      viewport?.removeEventListener('scroll', measure)
    }
  }, [shell, dismiss])
  return shell && createPortal(<div ref={wrapper} data-guide-hint className={styles.hint}
    onFocusCapture={({ relatedTarget }) => {
      previousHeading.current = relatedTarget instanceof HTMLElement && relatedTarget.matches('main h1, main h2')
        ? relatedTarget : null
    }}>
    <Toast toast={message} onDismiss={() => {
      // The temporary heading tabindex was removed when focus moved to the close button.
      const target = previousHeading.current
      if (wrapper.current?.contains(document.activeElement) && target && shell.contains(target) &&
        !target.closest('[inert],[hidden]') && target.getClientRects().length) focusGuideHeading(target)
      dismiss()
    }} />
  </div>, shell)
}
