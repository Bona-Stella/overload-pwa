import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import styles from './SettingsReveal.module.css'

/** Keep the content in normal flow during both directions; closed controls are inert immediately. */
export function SettingsReveal({ open, children, className, id, unmountOnClose = false }: {
  open: boolean; children: ReactNode; className?: string; id?: string; unmountOnClose?: boolean
}) {
  const surface = useRef<HTMLDivElement>(null)
  const [retained, setRetained] = useState(open)
  if (unmountOnClose && open && !retained) setRetained(true)
  useLayoutEffect(() => {
    if (!unmountOnClose || open || !retained) return
    const animations = surface.current?.getAnimations() ?? []
    let active = true
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (active) setRetained(false)
    })
    return () => { active = false }
  }, [open, retained, unmountOnClose])
  return <div ref={surface} id={id} className={[styles.reveal, className].filter(Boolean).join(' ')} data-settings-reveal data-open={open} inert={!open} aria-hidden={!open || undefined}>
    <div className={styles.clip}><div className={styles.content}>{(!unmountOnClose || open || retained) && children}</div></div>
  </div>
}
