import { iconGlyphs } from '../../components/icons/glyphs.ts'
import {homeRecordTime} from '../../components/record-time.ts'
import { AchievementIcon } from '../../components/AchievementIcon.tsx'
import type { Session } from '../workout-online/types.ts'
import { achievementCount, achievementUncertainty, sessionAchievement } from './achievement.ts'
import { compactDuration } from '../../components/duration.ts'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { sessionDisplayStatus } from '../statistics/display-achievement.ts'
import type { Achievement } from './achievement.ts'
import type { RecentRow } from './recent.ts'
import styles from './Home.module.css'

const explanation = (label: string, value: Achievement) => `${label} ${value.completed}/${value.planned}종목 완료${value.unknown ? ` · ${value.unknown}종목 미확인` : ''}`
export function RecentWorkout({ row, detail, onOpen }: { row: RecentRow; detail?: Session; onOpen: (id: string) => void }) {
  const result = detail ? sessionAchievement(detail) : null
  const status=detail?sessionDisplayStatus(detail):{kind:'unknown',mark:iconGlyphs.unknown,label:'확인 불가'}
  const state = status.kind, mark = status.mark
  const duration = compactDuration((detail?.timing ?? row.timing).officialWorkoutMs)
  const corrected = detail?.recordCorrected ?? row.recordCorrected
  const title = [row.workoutDate,row.routineName,corrected ? '수정됨' : '',result ? [result.weight.planned && explanation('웨이트',result.weight),result.cardio.planned && explanation('유산소',result.cardio)].filter(Boolean).join(' · ') || '최초 계획 없음' : '수행 상세 확인 불가','전체 운동 시간 ' + duration,status.label,row.status === 'AUTO_CLOSED' ? '자동 종료' : ''].filter(Boolean).join(' · ')
  return <button type="button" className={styles.record} data-session-id={row.id} data-session-version={detail?.version} title={title} aria-label={title} onClick={() => onOpen(row.id)}>
    <span className={styles.recordDate}><time>{homeRecordTime(row.startedAt,detail?.startedTimeZone??Intl.DateTimeFormat().resolvedOptions().timeZone,row.workoutDate)} · {duration}</time>{corrected && <StatusTag kind="corrected" label="수정됨" />}</span><strong className={styles.recordName}>{row.routineName}</strong>
    <span className={styles.recordFacts}>{result ? <>{!!result.weight.planned && <span aria-label={explanation('웨이트',result.weight)}><AchievementIcon kind="weight" />{achievementCount(result.weight) + achievementUncertainty(result.weight)}</span>}{!!result.cardio.planned && <span aria-label={explanation('유산소',result.cardio)}><AchievementIcon kind="cardio" />{achievementCount(result.cardio) + achievementUncertainty(result.cardio)}</span>}</> : <span aria-label="수행 상세 미확인">—</span>}</span>
    <span className={styles.recordState} data-state={state} aria-label={status.label}><span aria-hidden="true">{mark}</span></span><span aria-hidden="true">{iconGlyphs.next}</span>
  </button>
}
