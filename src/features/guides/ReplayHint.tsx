import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { hostObstructed } from './guide-run.ts'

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
  const [clearance, setClearance] = useState('var(--tabs-height, 56px)')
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
        if (!host || invalid() || performance.now() >= deadline) return cancel()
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
    const pill = wrapper.current?.querySelector<HTMLElement>('[data-screen-fixed]')
    const action = shell.querySelector<HTMLElement>('[data-home-start]:enabled, [data-home-setup-target=create]:enabled')
    if (!pill || !action) return
    const measure = () => {
      const button = action.getBoundingClientRect()
      const dock = shell.querySelector('nav:has([data-tab])')?.getBoundingClientRect().top ?? innerHeight
      const overlaps = button.bottom > dock - 8 - pill.offsetHeight && button.top < dock
      setClearance(overlaps && button.top > pill.offsetHeight + 16
        ? `max(var(--tabs-height, 56px), calc(${innerHeight - button.top}px - env(safe-area-inset-bottom)))`
        : 'var(--tabs-height, 56px)')
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(pill)
    resize.observe(action)
    window.addEventListener('resize', measure)
    return () => { resize.disconnect(); window.removeEventListener('resize', measure) }
  }, [shell])
  return shell && createPortal(<div ref={wrapper} data-guide-hint>
    <Toast toast={message} onDismiss={dismiss} bottomClearance={clearance} />
  </div>, shell)
}
