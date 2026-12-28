import type { CSSProperties, ReactNode } from 'react'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import { ErrorDetails } from './ErrorDetails.tsx'
import { FeedbackIcon } from './FeedbackIcon.tsx'
import styles from './ContentFeedback.module.css'

export function Skeleton({ shape = 'line', width, height }: {
  shape?: 'line' | 'circle' | 'block'
  width?: CSSProperties['width']
  height?: CSSProperties['height']
}) {
  return <span aria-hidden="true" className={styles.skeleton} data-shape={shape} style={{ width, height }} />
}

export function SkeletonRegion({ loading, loadingLabel = '불러오는 중', children }: {
  loading: boolean
  loadingLabel?: string
  children: ReactNode
}) {
  return <>
    <span role="status" className="sr-only">{loading ? loadingLabel : ''}</span>
    <div aria-busy={loading}><div inert={loading} aria-hidden={loading || undefined}>{children}</div></div>
  </>
}

export function SkeletonSlot({ loading, placeholderWidth = '75%', shape, children }: {
  loading: boolean
  placeholderWidth?: CSSProperties['width']
  shape?: 'line' | 'circle' | 'block'
  children: ReactNode
}) {
  return <span className={styles.skeletonSlot}>
    <span className={styles.skeletonContent} data-concealed={loading || undefined}>{children}</span>
    {loading && <Skeleton width={placeholderWidth} shape={shape} />}
  </span>
}

export function EmptyState({ icon, title, description, action, embedded = false, compact = false, className }: {
  icon: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
  embedded?: boolean
  compact?: boolean
  className?: string
}) {
  return <section className={className ? `${styles.empty} ${className}` : styles.empty} data-content-state="empty" data-embedded={embedded || undefined} data-compact={compact || undefined}>
    <span className={styles.emptyIcon} aria-hidden="true">{icon}</span>
    <h2>{title}</h2>
    {description && <p>{description}</p>}
    {action && <div className={styles.emptyAction}>{action}</div>}
  </section>
}

/** One empty section among others that still have content. */
export function EmptyLine({ icon, title, description }: { icon: ReactNode; title: string; description?: ReactNode }) {
  return <div className={styles.messageLine} data-content-state="empty">
    <span aria-hidden="true">{icon}</span>
    <div><p>{title}</p>{description && <small>{description}</small>}</div>
  </div>
}

/** One line above the content that asks the user to look at something. */
export function AttentionLine({ children, action }: { children: ReactNode; action: ReactNode }) {
  return <div className={styles.readErrorSection} data-tone="warning"><FeedbackIcon name="warning" /><p role="status">{children}</p>{action}</div>
}

/** The finished result of an action, at the top of its card. */
export function DoneMessage({ title, children }: { title: string; children?: ReactNode }) {
  return <div className={`${styles.messageLine} ${styles.done}`} role="status">
    <FeedbackIcon name="check" size={22} />
    <div><h2>{title}</h2>{children}</div>
  </div>
}

/** A failed first read: one line under a section's own heading, or a centred message when the whole screen is empty. */
export function ReadError({ layout = 'section', title = '불러오지 못했어요', description, details, action, children }: {
  layout?: 'section' | 'page'
  title?: string
  description?: ReactNode
  details?: ErrorDetailsData
  action?: ReactNode
  children?: ReactNode
}) {
  const message = title.replace(/\.$/, '')
  return layout === 'section'
    ? <>
      <div className={styles.readErrorSection} data-content-state="error">
        <FeedbackIcon name="critical" /><p role="alert">{message}</p>{description && <small>{description}</small>}<ErrorDetails details={details} />{action}
      </div>
      {children}
    </>
    : <section className={styles.readErrorPage} data-content-state="error">
      <span className={styles.readErrorBadge} aria-hidden="true"><FeedbackIcon name="critical" size={20} /></span>
      <h2 role="alert">{message}</h2>
      {description && <p>{description}</p>}
      <div className={styles.readErrorActions}>{action}<ErrorDetails details={details} /></div>
      {children}
    </section>
}

export function InlineNotice({ icon, tone, children }: { icon: ReactNode; tone?: 'warning'; children: ReactNode }) {
  return <div className={styles.inlineNotice} data-tone={tone}>{icon}<p>{children}</p></div>
}
