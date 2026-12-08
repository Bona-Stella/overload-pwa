import { cardioGoalValues, cardioRangeValues } from './cardio-draft.ts'
import type { CardioPlan } from './types.ts'
import styles from './CardioFields.module.css'

export function CardioGoalRows({ plan, className, stacked = false }: {
  plan: CardioPlan; className?: string; stacked?: boolean
}) {
  const details = cardioRangeValues(plan)
  const rows = [cardioGoalValues(plan), ...(details.length ? [details] : [])]
  return <div className={className}>
    {rows.map((row, index) => <dl key={index} className={stacked ? styles.comparisonMetrics : styles.goalMetrics}>
      {row.map(({ label, value, unit }) => <div key={label}>
        <dt>{label}</dt>
        <dd>{value}{unit && <small>{unit === '%' ? '' : ' '}{unit}</small>}</dd>
      </div>)}
    </dl>)}
  </div>
}
