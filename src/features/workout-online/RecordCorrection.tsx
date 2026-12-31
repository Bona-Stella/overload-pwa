import { Button, StatusNotice } from '../../components/ui.tsx'
import { WeightWheelField, RecordedRepsField } from '../workout-flow/WeightWheelFields.tsx'
import styles from '../workout-flow/WorkoutRecordDetail.module.css'
import { CardioActualFields } from './CardioActualFields.tsx'
import { CardioTimeField } from './CardioTimeField.tsx'
import { supportsCardioMotion } from './cardio-draft.ts'
import type { CorrectionDraft } from './record-correction.ts'
import { actualSetWeight } from './bodyweight-load.ts'

export function RecordCorrection({ draft, onChange, onDelete, onClose, disabled, deleted, changed, issue }: {
  draft: CorrectionDraft; onChange: (values: Partial<CorrectionDraft>) => void; onDelete: () => void
  onClose: () => void; disabled: boolean; deleted: boolean; changed: boolean; issue?: string
}) {
  const { record, initial } = draft
  const result = 'result' in record ? record.result : null
  const activityId = 'sessionActivityId' in record ? record.sessionActivityId : null
  const kind = initial.snapshot.state.appliedPlan.cardioActivities.find(activity => activity.sessionActivityId === activityId)?.plan.kind
    ?? initial.initialPlan.cardioActivities.find(activity => activity.sessionActivityId === activityId)?.plan.kind
  const { activeMs } = draft
  const seconds = String(activeMs / 1000)

  return <div className={styles.correction} role="group" aria-label="수행 정정">
    <fieldset className={styles.correctionFields} disabled={disabled || deleted}>
      {'ordinal' in record ? <div className={styles.correctionNumbers}>
          <WeightWheelField label={initial.loadSemanticsByExercise?.[record.sessionExerciseId] === 'ASSISTANCE' ? '실제 보조 중량' : record.loadType === 'BODYWEIGHT' ? '실제 추가 중량' : '실제 중량'} value={draft.weight} valueState={draft.weight !== actualSetWeight(record) ? 'modified' : 'confirmed'} loadType={record.loadType}
            onChange={weight => onChange({ weight })} plainSteps/>
          <RecordedRepsField value={draft.reps} modified={draft.reps !== String(record.reps)} onChange={reps => onChange({ reps })} plainSteps/>
        </div>
        : result && <CardioActualFields autoEstimate={draft.autoEstimate} original={result} draft={draft.measurements} bpm={draft.bpm} activeMs={activeMs}
          motion={kind !== undefined && supportsCardioMotion(kind)} incline={kind === 'TREADMILL'} disabled={disabled || deleted}
          onChange={values => onChange({ measurements: { ...draft.measurements, ...values } })} onBpm={bpm => onChange({ bpm })}
          time={<CardioTimeField label="실제 활동 시간" seconds={seconds} modified={activeMs !== result.activeMs} disabled={disabled || deleted}
            automatic={{ timerMs: result.timerMs, adjusted: draft.corrected, onRestore: activeMs => onChange({ activeMs, corrected: false }) }} applyOnChange
            onChange={next => {
              const nextMs = Number(next) * 1000
              if (nextMs !== activeMs) onChange({ activeMs: nextMs, corrected: nextMs === result.activeMs ? result.corrected : true })
            }} />} />}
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
