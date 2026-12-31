import { Button, StatusNotice } from '../../components/ui.tsx'
import { approvalStep } from '../workout-online/approval-weight.ts'
import type { LoadType } from '../workout-online/types.ts'
import { SaveNote } from './SaveStatus.tsx'
import { KgWheel } from './WeightFocus.tsx'
import styles from './WorkoutFlow.module.css'

/** The one form for a weight the user has to settle, during a workout and after it. */
export function ApprovalForm({ name, weightLabel, reason, value, loadType, disabled, approvable = true, issue, onChange, onDecide }: {
  name: string; weightLabel: string; reason: string; value: string; loadType: LoadType | null; disabled: boolean
  /** Keeping the routine weight is the only choice when the exercise left the routine. */
  approvable?: boolean; issue?: string; onChange: (value: string) => void; onDecide: (keep: boolean) => void
}) {
  return <section className={styles.approvalForm} aria-label={`${name} ${weightLabel} 승인`}>
    <SaveNote title={`${name} ${weightLabel}을 정해 주세요`} reason={reason} />
    {approvable && <KgWheel boxed="compact" required label={`승인할 ${weightLabel}`} value={value || '0'} valueState={value ? undefined : 'initial'}
      step={approvalStep(loadType) === '2.5' ? 2.5 : 1} disabled={disabled} onChange={onChange} />}
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    <div className={styles.actions}>
      <Button disabled={disabled} onClick={() => onDecide(true)}>현재 {weightLabel} 유지</Button>
      {approvable && <Button variant="primary" disabled={disabled} onClick={() => onDecide(false)}>이 {weightLabel} 승인</Button>}
    </div>
  </section>
}
