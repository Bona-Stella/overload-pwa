import type { ReactNode } from 'react'
import { Icon } from '../../components/icons/Icon.tsx'
import type { IconDefinition } from '../../components/icons/definition.ts'
import { feedbackIcons } from '../../components/icons/feedback.tsx'
import { recordIcons } from '../../components/icons/record.tsx'
import { equipmentMemoEdit } from '../../components/icons/routine.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { Button, Card } from '../../components/ui.tsx'
import styles from './WorkoutResetSettings.module.css'

const dataIcons = {
  account: settingsIcons.withdraw,
  routine: feedbackIcons.routine,
  history: feedbackIcons.record,
  growth: recordIcons.growth,
  memo: equipmentMemoEdit,
  pending: feedbackIcons.upload,
} satisfies Record<string, IconDefinition>

export function DeletedDataCard({ items, warning }: {
  items: readonly { icon: keyof typeof dataIcons; label: string }[]
  warning: ReactNode
}) {
  return <Card className={styles.card}>
    <h2>삭제되는 데이터</h2>
    <ul className={styles.dataList} role="list" aria-label="삭제되는 데이터">
      {items.map(({ icon, label }) => <li key={icon}><Icon icon={dataIcons[icon]} size={18} /><span>{label}</span></li>)}
    </ul>
    <p className={styles.warning}>{warning}</p>
  </Card>
}

export function RoutineBackupCard({ children, disabled, onExport }: {
  children: ReactNode; disabled: boolean; onExport: () => void
}) {
  return <Card className={`${styles.card} ${styles.backup}`} aria-label="루틴 보관">
    <h2>루틴 보관</h2>
    {children}
    <Button className={styles.exportButton} disabled={disabled} onClick={onExport}>
      <Icon icon={settingsIcons.download} />루틴 내보내기
    </Button>
  </Card>
}
