import { Glyph, StatusMark } from '../../components/icons/Glyph.tsx'
import { homeRecordTime } from '../../components/record-time.ts'
import { AchievementIcon } from '../../components/AchievementIcon.tsx'
import type { ClosedSummary, AchievementCounts } from '../workout-online/types.ts'
import { achievementCount, achievementUncertainty } from './achievement.ts'
import { achievementDisplay } from '../statistics/display-achievement.ts'
import styles from './Home.module.css'

const explanation = (label: string, value: AchievementCounts) => `${label} ${value.completed}/${value.planned}종목 완료${value.unknown ? ` · ${value.unknown}종목 미확인` : ''}`
export function RecentWorkout({ row, onOpen }: { row: ClosedSummary; onOpen: (id: string) => void }) {
  const result = row.achievement
  const deload = row.routineId === null
  const fact = (label: string, counts: AchievementCounts) => deload ? `${label} ${counts.completed}종목 수행` : explanation(label, counts)
  const count = (counts: AchievementCounts) => deload ? String(counts.completed) : achievementCount(counts) + achievementUncertainty(counts)
  const status = achievementDisplay(result.displayStatus)
  const state = status.kind, mark = status.mark
  const time = homeRecordTime(row.startedAt, row.displayTimeZone, row.workoutDate)
  const title = [row.workoutDate,row.routineName,[result.weight.planned && fact('웨이트',result.weight),result.cardio.planned && fact('유산소',result.cardio)].filter(Boolean).join(' · ') || (deload ? '기록' : '최초 계획 없음'),deload ? '디로딩' : status.label,row.status === 'AUTO_CLOSED' ? '자동 종료' : ''].filter(Boolean).join(' · ')
  return <button type="button" className={styles.record} data-session-id={row.id} data-session-version={row.version} title={title} aria-label={title} onClick={() => onOpen(row.id)}>
    <time className={styles.recordDate} dateTime={row.startedAt ?? undefined}>{time}</time><strong className={styles.recordName}>{row.routineId === null && '디로딩 · '}{row.routineName}</strong>
    <span className={styles.recordFacts}>{!!result.weight.planned && <span aria-label={fact('웨이트',result.weight)}><AchievementIcon kind="weight" />{count(result.weight)}</span>}{!!result.cardio.planned && <span aria-label={fact('유산소',result.cardio)}><AchievementIcon kind="cardio" />{count(result.cardio)}</span>}</span>
    <span className={styles.recordState} data-state={deload ? undefined : state} aria-label={deload ? '디로딩' : status.label}><span aria-hidden="true"><StatusMark mark={deload ? '·' : mark} /></span></span><span aria-hidden="true"><Glyph name="next" /></span>
  </button>
}
