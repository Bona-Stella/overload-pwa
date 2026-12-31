import type { ReactNode } from 'react'
import styles from './StatusIndicator.module.css'

type StatusTagProps = { label: string; icon?: ReactNode } & (
  | { kind: 'recommendation'; onOpenDetails?: () => void }
  | { kind: 'activity' | 'quantity' | 'corrected' | 'replacement' | 'success' | 'error' | 'neutral' | 'warning' }
)

export function StatusTag(props: StatusTagProps) {
  const tag = <span className={styles.tag} data-kind={props.kind}>{props.icon}{props.label}</span>
  return props.kind === 'recommendation' && props.onOpenDetails
    ? <button type="button" className={styles.tagTrigger} aria-haspopup="dialog" onClick={props.onOpenDetails}>{tag}</button>
    : tag
}

export function StatusDot({ kind }: { kind: 'neutral' | 'deload' }) {
  return <span className={styles.dot} data-status-dot={kind} aria-hidden="true" />
}
