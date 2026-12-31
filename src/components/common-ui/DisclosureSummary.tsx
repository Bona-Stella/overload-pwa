import type { ReactNode } from 'react'
import { Icon } from '../icons/Icon.tsx'
import { approvalChevron } from '../icons/workout.tsx'
import styles from './DisclosureSummary.module.css'

/** The heading of a `details` section. The browser's own triangle never shows. */
export function DisclosureSummary({ children }: { children: ReactNode }) {
  return <summary className={styles.summary}><span>{children}</span><Icon icon={approvalChevron} /></summary>
}
