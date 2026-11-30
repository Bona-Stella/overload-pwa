import { cardioGoalValues, cardioRangeValues } from './cardio-draft.ts'
import type { CardioPlan } from './types.ts'
import styles from './CardioFields.module.css'

export function CardioGoalRows({ plan, compactTime, className }: {
  plan: CardioPlan; compactTime?: boolean; className?: string
}) {
  const details = cardioRangeValues(plan)
  const rows = [cardioGoalValues(plan, compactTime), ...(details.length ? [details] : [])]
  return <div className={className}>
    {rows.map((row, index) => <dl key={index} className={styles.goalMetrics}>
      {row.map(({ label, value, unit }) => <div key={label}>
        <dt>{label}</dt>
        <dd>{value}{unit && <small>{unit === '%' ? '' : ' '}{unit}</small>}</dd>
      </div>)}
    </dl>)}
  </div>
}
