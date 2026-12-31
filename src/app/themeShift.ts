import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

/**
 * Lets the themed colours fade to the other theme after the user presses the view toggle. The press marks the shell so
 * its colour tokens may transition once the theme is committed; every other theme change still applies at once.
 */
export function useThemeShift(shell: RefObject<HTMLElement | null>) {
  const mark = (button: Element | null) =>
    shell.current?.toggleAttribute('data-theme-shift', button instanceof HTMLElement && button.dataset.themeToggle !== undefined)
  const pressed = useRef(false)

  useEffect(() => {
    const root = shell.current
    // The fade can start late on a busy device, so its own end removes the mark, never a timer.
    const start = (event: TransitionEvent) => { if (event.target === root && event.propertyName === '--accent') pressed.current = false }
    const end = (event: TransitionEvent) => {
      // A second press may already have armed the next change; leave its mark alone.
      if (event.target === root && event.propertyName === '--accent' && !pressed.current) root?.removeAttribute('data-theme-shift')
    }
    root?.addEventListener('transitionrun', start)
    root?.addEventListener('transitionend', end)
    return () => { root?.removeEventListener('transitionrun', start); root?.removeEventListener('transitionend', end) }
  }, [shell])

  /** Call for every press: only the view toggle arms the next theme change. */
  return (button: Element | null) => { pressed.current = !!mark(button) }
}
