import { compactCardioDuration, compactDuration } from '../../components/duration.ts'
import { cardioGoalText, cardioGoalValues, cardioRangeValues, supportsCardioMotion } from '../workout-online/cardio-draft.ts'
import { cardioMotionValue, cardioRecordedValue, distanceSourceLabel } from '../workout-online/cardio-measurement.ts'
import type { RecordField } from '../workout-online/record-changes.ts'
import type { CardioPlan } from '../workout-online/types.ts'
import type { ActualCardio } from './types.ts'
import styles from './WorkoutFlow.module.css'
import detailStyles from './WorkoutRecordDetail.module.css'

export function CardioRecordGoals({ plan, prefix = '목표' }: { plan: CardioPlan; prefix?: string }) {
  const groups = [cardioGoalValues(plan, true), cardioRangeValues(plan)]
  return <div className={styles.cardioRecordGoals}>
    {groups.map((group, index) => group.length > 0 && <p className={styles.recordGoal} key={index}>
      {group.map((goal, part) => <span key={goal.label}>
        {index === 0 && part === 0 ? prefix + ' ' : part > 0 ? ' · ' : ''}{cardioGoalText(goal)}
      </span>)}
    </p>)}
  </div>
}

export function CardioRecordedMetrics({ result, plan, corrected, deleted }: {
  result: ActualCardio; plan?: CardioPlan; corrected?: ReadonlySet<RecordField>; deleted: boolean
}) {
  const motion = plan && supportsCardioMotion(plan.kind)
  const distance = motion ? result.distanceKm : null
  const speed = motion ? result.measurement?.actualSpeedKmh : null
  const incline = plan?.kind === 'TREADMILL' ? result.measurement?.actualInclinePercent : null
  const changed = (field: RecordField) => corrected?.has(field) || field === 'time' && result.corrected ? detailStyles.changedValue : undefined
  return <div aria-label="실제 완료 기록" data-deletion={deleted || undefined}>
    <div className={styles.cardioRecordRow}>
      <strong><span className={changed('time')}>{compactDuration(result.activeMs)}</span>
        {distance !== null && <span className={changed('distance')}> · {cardioRecordedValue(distance)}km</span>}
      </strong>
      {distance !== null && <small>{distanceSourceLabel(result.measurement?.distanceSource)}</small>}
    </div>
    {(speed != null || incline != null) && <div className={styles.cardioRecordRow}>
      {speed != null && <span>평균 속도 <b className={changed('speed')}>{cardioMotionValue(speed)}km/h</b></span>}
      {incline != null && <span>실제 경사도 <b className={changed('incline')}>{cardioMotionValue(incline)}%</b></span>}
    </div>}
    {result.averageBpm !== null && <div className={styles.cardioRecordRow}>
      <span>평균 심박수 <b className={changed('bpm')}>{result.averageBpm} BPM</b></span>
    </div>}
    {result.corrected && <p className={styles.recordGoal}>자동 기록 {compactCardioDuration(result.timerMs)}</p>}
  </div>
}
