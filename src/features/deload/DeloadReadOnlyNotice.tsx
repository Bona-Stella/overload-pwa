import { InlineNotice } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Card } from '../../components/ui.tsx'
import styles from './DeloadReadOnlyNotice.module.css'

export function DeloadReadOnlyNotice() {
  return <Card className={styles.notice} aria-label="일반 보기 안내">
    <InlineNotice icon={<FeedbackIcon name="info" size={16} />}>일반 보기에서는 루틴과 운동 기록을 조회만 할 수 있어요.</InlineNotice>
  </Card>
}
