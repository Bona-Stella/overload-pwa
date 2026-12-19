import type { ReactNode } from 'react'
import styles from './SettingsReveal.module.css'

/** Keep the content in normal flow during both directions; closed controls are inert immediately. */
export function SettingsReveal({ open, children, className, id }: { open: boolean; children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={[styles.reveal, className].filter(Boolean).join(' ')} data-settings-reveal data-open={open} inert={!open} aria-hidden={!open || undefined}>
    <div className={styles.clip}><div className={styles.content}>{children}</div></div>
  </div>
}
