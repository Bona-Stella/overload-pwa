import { useId, useState } from 'react'
import { Button, StatusNotice } from '../../components/ui.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { DurationWheel } from '../../components/DurationWheel.tsx'
import { WeightWheelField, RecordedRepsField } from '../workout-flow/WeightWheelFields.tsx'
import styles from '../workout-flow/WorkoutRecordDetail.module.css'
import { CardioActualFields } from './CardioActualFields.tsx'
import { supportsCardioMotion } from './cardio-draft.ts'
import { formatDuration } from '../../components/duration.ts'
import { automaticCardioMs } from './validation.ts'
import type { CorrectionDraft } from './record-correction.ts'
import { actualSetWeight } from './bodyweight-load.ts'

export function RecordCorrection({ draft, onChange, onDelete, onClose, disabled, deleted, changed, issue }: {
  draft: CorrectionDraft; onChange: (values: Partial<CorrectionDraft>) => void; onDelete: () => void
  onClose: () => void; disabled: boolean; deleted: boolean; changed: boolean; issue?: string
}) {
  const [timeOpen, setTimeOpen] = useState(false)
  const timeId = useId()
  const { record, initial } = draft
  const result = 'result' in record ? record.result : null
  const activityId = 'sessionActivityId' in record ? record.sessionActivityId : null
  const kind = initial.snapshot.state.appliedPlan.cardioActivities.find(activity => activity.sessionActivityId === activityId)?.plan.kind
    ?? initial.initialPlan.cardioActivities.find(activity => activity.sessionActivityId === activityId)?.plan.kind
  const { activeMs } = draft
  const seconds = String(activeMs / 1000)
  const restoreMs = result ? automaticCardioMs(result.timerMs) : null

  return <div className={styles.correction} role="group" aria-label="수행 정정">
    <fieldset className={styles.correctionFields} disabled={disabled || deleted}>
      {'ordinal' in record ? <div className={styles.correctionNumbers}>
          <WeightWheelField label={record.loadType === 'BODYWEIGHT' ? '실제 추가 중량' : '실제 중량'} value={draft.weight} valueState={draft.weight !== actualSetWeight(record) ? 'modified' : 'confirmed'} loadType={record.loadType}
            onChange={weight => onChange({ weight })} plainSteps/>
          <RecordedRepsField value={draft.reps} modified={draft.reps !== String(record.reps)} onChange={reps => onChange({ reps })} plainSteps/>
        </div>
        : result && <>
        <div className={styles.correctionTime}>
          <span>실제 활동 시간</span>
          <Button variant="quiet" aria-label="실제 활동 시간 편집" aria-expanded={timeOpen} aria-controls={timeOpen ? timeId : undefined}
            onClick={() => setTimeOpen(open => !open)}>{formatDuration(activeMs)} <FeedbackIcon name="edit" size={16}/></Button>
          {timeOpen && <div id={timeId}>
            <DurationWheel seconds={seconds} onChange={next => {
              const nextMs = Number(next) * 1000
              if (nextMs !== activeMs) onChange({ activeMs: nextMs, corrected: nextMs === result.activeMs ? result.corrected : true })
            }}/>
            {draft.corrected && <Button variant="quiet" disabled={restoreMs === null} onClick={() => restoreMs !== null && onChange({ activeMs: restoreMs, corrected: false })}>
              자동 기록으로 복원
            </Button>}
            {draft.corrected && restoreMs === null && <small className="muted">원복할 활동 시간은 1초~24시간이어야 합니다.</small>}
          </div>}
          {draft.corrected && <small className="muted">자동 기록 {formatDuration(result.timerMs)}</small>}
        </div>
        <CardioActualFields autoEstimate={draft.autoEstimate} original={result} draft={draft.measurements} bpm={draft.bpm} activeMs={activeMs}
          motion={kind !== undefined && supportsCardioMotion(kind)} incline={kind === 'TREADMILL'}
          onChange={values => onChange({ measurements: { ...draft.measurements, ...values } })} onBpm={bpm => onChange({ bpm })}/>
      </>}
    </fieldset>
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    <div className={styles.editorActions}>
      <Button variant="quiet" className={styles.removePerformance} disabled={disabled || deleted}
        onClick={onDelete}>{'ordinal' in record ? '세트 삭제' : '수행 삭제'}</Button>
      <Button variant="quiet" className={styles.foldEditor} data-draft-changed={changed || undefined} onClick={onClose}>
        <span>{changed ? '적용' : '닫기'}</span>
      </Button>
    </div>
  </div>
}
