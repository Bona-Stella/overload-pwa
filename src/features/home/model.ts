import { iconGlyphs } from '../../components/icons/glyphs.ts'
import type { PlannedDay } from '../statistics/api.ts'
import type { Routine } from '../workout-online/types.ts'
import { achievementDisplay } from '../statistics/display-achievement.ts'

export const weekdays = ['월', '화', '수', '목', '금', '토', '일']
export function dateInZone(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  return ['year', 'month', 'day'].map(key => parts.find(p => p.type === key)!.value).join('-')
}
export function addDays(date: string, days: number) {
  const value = new Date(date + 'T12:00:00Z'); value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}
export const dayOfWeek = (date: string) => (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1
export const weekDates = (date: string) => Array.from({ length: 7 }, (_, i) => addDays(date, i + 1 - dayOfWeek(date)))
export function dayStatus(day: PlannedDay | undefined, date: string, today: string, emptyInitialPreset = false) {
  const weekday = weekdays[dayOfWeek(date) - 1]
  const rest = { mark: '–', label: '휴식', kind: 'rest' }
  if (day?.status === 'REST' && day.achievement.displayStatus === 'REST' || emptyInitialPreset && day?.status === 'BEFORE_REGISTRATION') {
    return rest
  }
  if (!day || day.status === 'UNKNOWN') return { mark: weekday, label: '확인 불가', kind: 'unknown' }
  if (day.status === 'BEFORE_REGISTRATION') return { mark: weekday, label: '일정 등록 전', kind: 'empty' }
  if (date > today) return { mark: weekday, label: '예정', kind: 'planned' }
  switch (day.achievement.displayStatus) {
    case 'PENDING': return { mark: weekday, label: '운동 판정 대기', kind: 'unknown' }
    case 'REST': return rest
    case 'SCHEDULED': return { mark: weekday, label: date === today ? '오늘 예정' : '검사 대기', kind: 'planned' }
    case 'MISSED': return day.reviewStatus === 'PENDING'
      ? { mark: weekday, label: '운동 판정 대기', kind: 'unknown' }
      : { mark: iconGlyphs.close, label: '미수행', kind: 'missed' }
    case 'MADE_UP': return { mark: '–', label: '다른 날 수행', kind: 'made-up' }
    case 'UNVERIFIABLE': return { mark: weekday, label: '달성 확인 불가', kind: 'unknown' }
    default: return achievementDisplay(day.achievement.displayStatus)
  }
}
/** Past days show their outcome. Today shows it as soon as a finished workout has been assessed. */
export const showsDayResult = (day: PlannedDay | undefined, date: string, today: string) => date < today
  || date === today && !!day && ['FULL', 'PARTIAL', 'BELOW'].includes(day.achievement.displayStatus)
export const activeWeights = (routine: Routine) => routine.weightPlacements.filter(p => p.deletedAt === null)
export const activeCardio = (routine: Routine) => routine.cardioPlacements.filter(p => p.deletedAt === null)
