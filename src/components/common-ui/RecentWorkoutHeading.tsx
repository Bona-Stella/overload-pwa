import { Button } from '../ui.tsx'
import { Icon } from '../icons/Icon.tsx'
import { chevronRight } from '../icons/common.tsx'
import styles from './RecentWorkoutHeading.module.css'

export function RecentWorkoutHeading({ range, onViewAll }: { range?: string; onViewAll?: () => void }) {
  return <div className={styles.heading}>
    <h2 className={styles.title}>최근 운동</h2>
    {range && <span className={styles.range}>{range}</span>}
    {onViewAll && <Button compact className={styles.viewAll} onClick={onViewAll}>전체 보기<Icon icon={chevronRight} width={5} height={12} viewBox="7 0 10 24" /></Button>}
  </div>
}
