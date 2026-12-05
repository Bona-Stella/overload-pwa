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

export function DataRemovalHeading({ icon, children, tone }: {
  icon: IconDefinition; children: ReactNode; tone?: 'danger' | 'protected'
}) {
  return <h2 className={styles.heading}>
    <span className={styles.headingIcon} data-tone={tone}><Icon icon={icon} /></span>
    {children}
  </h2>
}

export function DeletedDataCard({ icon, title, description, items, warning }: {
  icon: IconDefinition; title: string; description: string
  items: readonly { icon: keyof typeof dataIcons; label: string }[]
  warning: string
}) {
  return <Card className={styles.card}>
    <div className={styles.intro}>
      <span className={styles.headingIcon} data-tone="danger"><Icon icon={icon} /></span>
      <div className={styles.introText}><h2>{title}</h2><p>{description}</p></div>
    </div>
    <div className={styles.divided}>
      <h3 className={styles.listHeading}><Icon icon={feedbackIcons.destructive} size={16} />삭제되는 데이터</h3>
      <ul className={styles.dataList} role="list" aria-label="삭제되는 데이터">
        {items.map(({ icon, label }) => <li key={icon}><Icon icon={dataIcons[icon]} size={16} /><span>{label}</span></li>)}
      </ul>
    </div>
    <p className={`${styles.divided} ${styles.warning}`}><Icon icon={feedbackIcons.critical} size={16} /><span>{warning}</span></p>
  </Card>
}

export function RoutineBackupCard({ description, note, pending, onExport }: {
  description: string; note?: ReactNode; pending: boolean; onExport: () => void
}) {
  return <Card className={styles.card} aria-label="루틴 보관">
    <DataRemovalHeading icon={settingsIcons.upload}>루틴 보관</DataRemovalHeading>
    <p className={styles.description}>{description}</p>
    {note && <div className={`${styles.divided} ${styles.info}`}>
      <Icon icon={feedbackIcons.info} size={16} /><div>{note}</div>
    </div>}
    <Button className={styles.exportButton} pending={pending} onClick={onExport}>
      <Icon icon={settingsIcons.upload} size={16} />루틴 내보내기
    </Button>
  </Card>
}
