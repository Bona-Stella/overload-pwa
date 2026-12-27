import type { CSSProperties, ReactNode } from 'react'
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

export function EmptyState({ icon, title, description, action, embedded = false, compact = false, error = false, className }: {
  icon: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
  embedded?: boolean
  compact?: boolean
  error?: boolean
  className?: string
}) {
  return <section className={className ? `${styles.empty} ${className}` : styles.empty} data-content-state={error ? 'error' : 'empty'} data-embedded={embedded || undefined} data-compact={compact || undefined}>
    <span className={styles.emptyIcon} aria-hidden="true">{icon}</span>
    <h2 role={error ? 'alert' : undefined}>{title}</h2>
    {description && <p>{description}</p>}
    {action && <div className={styles.emptyAction}>{action}</div>}
  </section>
}

export function ContentError({ title, action, embedded, description }: { title: string; action?: ReactNode; embedded?: boolean; description?: string }) {
  return <EmptyState icon={<FeedbackIcon name="error" size={24} />} title={title} description={description} action={action} embedded={embedded} error />
}

export function InlineNotice({ icon, tone, children }: { icon: ReactNode; tone?: 'warning'; children: ReactNode }) {
  return <div className={styles.inlineNotice} data-tone={tone}>{icon}<p>{children}</p></div>
}
