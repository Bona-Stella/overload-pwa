import { compactDuration } from '../../components/duration.ts'
import { cardioGoalText, cardioGoalValues, cardioRangeValues, supportsCardioMotion } from '../workout-online/cardio-draft.ts'
import { cardioMotionValue, cardioRecordedValue, distanceSourceLabel } from '../workout-online/cardio-measurement.ts'
import type { RecordField } from '../workout-online/record-changes.ts'
import type { CardioPlan } from '../workout-online/types.ts'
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

export function CardioRecordedMetrics({ result, kind, corrected, deleted }: {
  result: ActualCardio; kind?: CardioPlan['kind']; corrected?: ReadonlySet<RecordField>; deleted?: boolean
}) {
  const motion = kind !== undefined && supportsCardioMotion(kind)
  const { measurement, distanceKm, averageBpm } = result
  const speed = measurement?.actualSpeedKmh
  const incline = measurement?.actualInclinePercent
  const calculatedDistance = measurement?.distanceSource === 'CALCULATED'

  return <dl className={styles.cardioRecordMetrics} aria-label="실제 완료 기록" data-deletion={deleted || undefined}>
    <CardioMetric label="실제 활동 시간" value={compactDuration(result.activeMs)} modified={result.corrected} />
    {motion && <CardioMetric label="실제 거리" value={distanceKm === null ? null : cardioRecordedValue(distanceKm)} unit="km"
      modified={!calculatedDistance && corrected?.has('distance')}
      source={distanceKm === null ? undefined : distanceSourceLabel(measurement?.distanceSource)} />}
    {motion && <CardioMetric label="평균 속도" value={speed == null ? null : cardioMotionValue(speed)} unit="km/h" modified={corrected?.has('speed')} />}
    <CardioMetric label="평균 심박수" value={averageBpm} unit="BPM" modified={corrected?.has('bpm')} />
    {kind === 'TREADMILL' && <CardioMetric label="실제 경사도" value={incline == null ? null : cardioMotionValue(incline)} unit="%" modified={corrected?.has('incline')} />}
  </dl>
}

function CardioMetric({ label, value, unit, modified, source }: {
  label: string; value: string | number | null; unit?: string; modified?: boolean; source?: string
}) {
  return <div>
    <dt>{label}</dt>
    <dd>{value === null
      ? <span data-numeric-value="empty" aria-label="미입력">—</span>
      : <><span data-numeric-value={modified ? 'modified' : undefined}>{value}</span>{unit && <small> {unit}</small>}</>}
    </dd>
    {source && <dd className={styles.cardioDistanceSource}>{source}</dd>}
  </div>
}
