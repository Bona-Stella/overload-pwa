import { cardioGoalValues, cardioRangeValues } from './cardio-draft.ts'
import type { CardioPlan } from './types.ts'
import styles from './CardioFields.module.css'

export function CardioGoalMetrics({ goals, className = '' }: {
  goals: ReturnType<typeof cardioGoalValues>; className?: string
}) {
  return <dl className={`${styles.goalMetrics} ${className}`}>
    {goals.map(({ label, value, unit }) => <div key={label}>
      <dt>{label}</dt>
      <dd>{value}{unit && <small>{unit === '%' ? '' : ' '}{unit}</small>}</dd>
    </div>)}
  </dl>
}

export function CardioGoalRows({ plan, className }: {
  plan: CardioPlan; className?: string
}) {
  const details = cardioRangeValues(plan)
  const rows = [cardioGoalValues(plan), ...(details.length ? [details] : [])]
  return <div className={className}>
    {rows.map((row, index) => <CardioGoalMetrics key={index} goals={row} />)}
  </div>
}
