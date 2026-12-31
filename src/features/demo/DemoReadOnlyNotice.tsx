import type { ReactNode } from 'react'
import { InlineNotice } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Card } from '../../components/ui.tsx'
import { usePublicDemo } from '../auth/context.ts'
import styles from '../deload/DeloadReadOnlyNotice.module.css'

/** Shown above controls that the public demo leaves visible but disabled. */
export function DemoReadOnlyNotice({ children }: { children: ReactNode }) {
  return usePublicDemo() && <Card className={styles.notice} aria-label="데모 안내">
    <InlineNotice icon={<FeedbackIcon name="info" size={16} />}>{children}</InlineNotice>
  </Card>
}
