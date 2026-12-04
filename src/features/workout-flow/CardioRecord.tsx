import { cardioGoalText, cardioGoalValues, cardioRangeValues } from '../workout-online/cardio-draft.ts'
import type { RecordField } from '../workout-online/record-changes.ts'
import type { CardioPlan } from '../workout-online/types.ts'
import { cardioRecordMetrics } from './cardio-record-metrics.ts'
import type { CardioRecordMetric } from './cardio-record-metrics.ts'
import type { ActualCardio } from './types.ts'
import styles from './WorkoutFlow.module.css'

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

export function CardioRecordDetails({ result, kind, corrected, deleted }: {
  result: ActualCardio; kind?: CardioPlan['kind']; corrected?: ReadonlySet<RecordField>; deleted?: boolean
}) {
  return <dl className={styles.cardioRecordMetrics} aria-label="실제 완료 기록" data-deletion={deleted || undefined}>
    {cardioRecordMetrics(result, kind, corrected).map(metric => <div key={metric.label}>
      <dt>{metric.label}</dt>
      <dd><CardioRecordedValue {...metric} /></dd>
    </div>)}
  </dl>
}

export function CardioRecordedValue({ value, unit, modified }: Pick<CardioRecordMetric, 'value' | 'unit' | 'modified'>) {
  if (value === null) return <span data-numeric-value="empty" aria-label="미입력">—</span>
  return <><span data-numeric-value={modified ? 'modified' : undefined}>{value}</span>{unit && <small> {unit}</small>}</>
}
