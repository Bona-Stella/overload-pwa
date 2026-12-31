import type { ReactNode } from 'react'
import styles from '../ui.module.css'

export function FixedActionFooter({ label, paired, children }: { label: string; paired?: boolean; children: ReactNode }) {
  return <footer className={styles.fixedFooter} aria-label={label}>
    {paired ? <div className={styles.actionPair}>{children}</div> : children}
  </footer>
}
