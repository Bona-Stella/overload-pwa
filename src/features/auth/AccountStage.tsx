import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { usePageMotion } from '../../app/navigation.ts'
import styles from './AccountSettings.module.css'

/** Animate the committed stage in normal flow, keeping only its live controls mounted. */
export function AccountStage({ stage, children }: { stage: string; children: ReactNode }) {
  const surface = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const previous = useRef<{ stage: string; height: number; revision: number } | null>(null)
  const heightMotion = useRef<Animation | null>(null)
  const fade = useRef<Animation | null>(null)
  const { revision } = usePageMotion()

  useLayoutEffect(() => {
    const inner = content.current!
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stop = () => { heightMotion.current?.cancel(); fade.current?.cancel() }
    const observer = new ResizeObserver(() => {
      if (!previous.current) return
      const height = inner.getBoundingClientRect().height
      if (height === previous.current.height) return
      // Same-stage content/viewport changes use their natural height immediately.
      previous.current.height = height
      heightMotion.current?.cancel()
    })
    observer.observe(inner)
    preference.addEventListener('change', stop)
    return () => {
      observer.disconnect()
      preference.removeEventListener('change', stop)
      stop()
    }
  }, [])

  useLayoutEffect(() => {
    const outer = surface.current!, inner = content.current!
    const before = previous.current
    const height = inner.getBoundingClientRect().height
    previous.current = { stage, height, revision }
    if (!before) return
    if (before.revision !== revision) {
      heightMotion.current?.cancel()
      fade.current?.cancel()
      return
    }
    if (before.stage === stage) return

    const from = heightMotion.current?.playState === 'running' || heightMotion.current?.pending
      ? outer.getBoundingClientRect().height : before.height
    heightMotion.current?.cancel()
    fade.current?.cancel()
    if (!outer.animate || document.hidden ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.getAnimations().some(animation => animation.id === 'screen-arrival')) return

    fade.current = inner.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 200, easing: 'ease', fill: 'backwards' })
    fade.current.id = 'account-stage-fade'
    if (Math.abs(from - height) < 1) return
    heightMotion.current = outer.animate([
      { height: `${from}px`, overflow: 'clip' }, { height: `${height}px`, overflow: 'clip' },
    ], { duration: 250, easing: 'ease', fill: 'backwards' })
    heightMotion.current.id = 'account-stage-height'
  }, [stage, revision])

  return <div ref={surface} data-account-stage={stage} className={styles.stage}
    onFocusCapture={event => { if (event.target instanceof HTMLInputElement) heightMotion.current?.cancel() }}>
    <div ref={content} className={styles.stageContent}>{children}</div>
  </div>
}
