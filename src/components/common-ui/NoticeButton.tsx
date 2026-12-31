import type { ComponentPropsWithRef } from 'react'
import { useDelayedPending } from '../useDelayedPending.ts'
import { Icon } from '../icons/Icon.tsx'
import { chevronRight } from '../icons/common.tsx'
import { FeedbackIcon } from './FeedbackIcon.tsx'
import styles from './ContentFeedback.module.css'

/** The small grey button of an error screen or a notice. The press area stays 44px while the visible surface is 36px. */
export function NoticeButton({ icon = false, centered = false, loading = false, pending = false, disabled, className, children, ...props }: ComponentPropsWithRef<'button'> & {
  /** Marks an action that asks again: retry, recheck or save again. */
  icon?: boolean
  centered?: boolean
  loading?: boolean
  /** Temporarily lock this button while leaving its normal appearance. */
  pending?: boolean
}) {
  const spinning = useDelayedPending(loading)
  return <button {...props} type="button" className={className ? `${styles.noticeButton} ${className}` : styles.noticeButton} data-centered={centered || undefined}
    disabled={disabled || loading || pending} data-button-pending={loading || (pending && !disabled) || undefined} aria-busy={loading || undefined}>
    <span className={styles.noticeSurface}>
      {icon && <span className={styles.refreshIcon}><FeedbackIcon name="syncing" size={16} spinning={spinning} /></span>}
      <span>{children}</span>
    </span>
  </button>
}

/** The same small surface for a link that opens another screen. */
export function NoticeLink({ children, ...props }: Omit<ComponentPropsWithRef<'a'>, 'className'>) {
  return <a {...props} className={styles.noticeLink}><span className={styles.noticeSurface}>{children}<Icon icon={chevronRight} size={14} /></span></a>
}
