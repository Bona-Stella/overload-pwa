import { activeCardio, activeWeights, addDays, dateInZone, dayOfWeek, weekdays } from '../home/model.ts'
import type { ClosedSummary, Routine, RoutineSummary, Session } from '../workout-online/types.ts'
import type { Choice, DeloadRoutine, Fraction, HistoryPeriod, HomeAnalysis, Method, Option, Period, Split } from './api.ts'

export type DeloadBand = { id: string; from: string; through: string; ongoing?: boolean }

export function deloadBands(history: readonly HistoryPeriod[], period?: Period | null, today?: string): DeloadBand[] {
  const bands: DeloadBand[] = history.flatMap(row => row.status === 'COMPLETED' && row.closedDate
    ? [{ id: row.id, from: row.startDate, through: row.closedDate }] : [])
  if (!period || bands.some(row => row.id === period.id)) return bands
  if (period.status === 'COMPLETED' && period.closedDate) bands.push({ id: period.id, from: period.startDate, through: period.closedDate })
  if (period.status === 'ACTIVE' && today && today >= period.startDate) bands.push({ id: period.id,
    from: period.startDate, through: today < period.maximumEndDate ? today : period.maximumEndDate, ongoing: true })
  return bands
}

export function deloadRecordRow(session: Session): ClosedSummary | null {
  if (!session.deloadPeriodId || session.status === 'ACTIVE' || !session.closedAt || session.deletedAt) return null
  const snapshot = session.snapshot.state
  const weights = new Set(snapshot.performedSets.map(row => row.sessionExerciseId)).size
  const cardio = new Set(snapshot.cardioResults.filter(row => row.status === 'COMPLETED' && row.result.activeMs > 0).map(row => row.sessionActivityId)).size
  if (weights + cardio === 0) return null
  const { id, version, status, startedAt, endedAt, closedAt, workoutDate, timing } = session
  return { id, version, routineId: null, routineName: session.initialPlan.routineName, status, startedAt, endedAt, closedAt, workoutDate,
    recordDate: workoutDate, displayTimeZone: session.startedTimeZone, timing, recordCorrected: !!session.recordCorrected,
    achievement: { plannedExercises: '0', completedExercises: String(weights + cardio), unverifiableExercises: '0',
      performedExercises: String(weights + cardio), displayStatus: 'UNVERIFIABLE', weight: { planned: weights, completed: weights, unknown: 0 },
      cardio: { planned: cardio, completed: cardio, unknown: 0 } } }
}

export function weeksLabel(fraction: Fraction) {
  const value = BigInt(fraction.numerator) * 10n / BigInt(fraction.denominator)
  return value % 10n ? (value / 10n) + '.' + (value % 10n) : String(value / 10n)
}
export function analysisWeeks(analysis?: HomeAnalysis) {
  return analysis?.confirmedWeeks ?? (analysis?.calculationStatus === 'INITIAL' ? analysis.epochInitialWeeks : null)
}

export const deloadStatusLabel: Record<HomeAnalysis['calculationStatus'], string> = {
  DISABLED: '분석 꺼짐', AWAITING_TIME_ZONE: '운동 날짜 확인 중', INITIAL: '초기 누적',
  PAUSED: '누적 일시 정지', CONFIRMED: '누적 확정', AWAITING_REVIEW: '주간 판정 대기',
  PENDING: '집계 대기', RECALCULATING: '다시 계산 중',
}

export function deloadProgress(analysis?: HomeAnalysis) {
  if (!analysis || !analysis.enabled && !analysis.displayWeeks) return null
  const weeks = analysis.displayWeeks ?? analysisWeeks(analysis)
  if (!weeks) return { label: null, fill: 0, aboveHalf: false }
  const n = BigInt(weeks.numerator), d = BigInt(weeks.denominator)
  const threshold = analysis.recommendationThreshold
  const numerator = n * BigInt(threshold.denominator)
  const denominator = d * BigInt(threshold.numerator)
  const atThreshold = numerator >= denominator
  const fill = atThreshold ? 100 : Number(numerator * 10_000n / denominator) / 100
  const aboveHalf = numerator * 2n > denominator
  const color = atThreshold ? '#C96763' : numerator * 4n > denominator * 3n ? '#D98D55' : aboveHalf ? '#D6BC65' : 'var(--normal-accent)'
  return { label: weeksLabel(weeks) + '/' + weeksLabel(threshold) + '주', fill, color, aboveHalf }
}

export const methodLabel: Record<Method, string> = { KEEP: '원본 유지형', THREE: '3일형', TWO: '2일형', FREE: '자율 구성', REST: '완전 휴식' }
export const methodTitle: Record<Method, string> = { KEEP: '기존 운동일 유지', THREE: '주 3일 운동', TWO: '주 2일 운동', FREE: '자율 구성', REST: '완전 휴식' }
export const splitLabel: Record<Split, string> = { ORIGINAL: '원본 요일·분할', PPL: '밀기·당기기·하체', FRONT_BACK: '전면·후면', UPPER_LOWER: '상체·하체', EQUAL: '균등 분배', FREE: '자율 구성', REST: '휴식' }
export const completedTodayNotice = {
  title: '오늘 디로딩을 완료했어요.',
  description: '완료 당일에는 새 디로딩을 시작할 수 없어요.',
}
export const reasonLabel: Record<string, string> = {
  RECENT_GENERAL_ACTIVITY_REQUIRED: '오늘을 제외한 최근 7일에 실제 일반 운동 기록이 필요해요.',
  POST_COMPLETION_ACTIVITY_REQUIRED: '이전 디로딩이 완료된 뒤 새 일반 운동을 수행해야 해요.',
  DELOAD_COMPLETED_TODAY: `${completedTodayNotice.title} ${completedTodayNotice.description}`,
  TODAY_GENERAL_ACTIVITY: '오늘은 이미 일반 운동을 수행했어요.',
  ACTIVE_GENERAL_SESSION: '진행 중인 일반 운동을 먼저 종료해 주세요.',
  AWAITING_TIME_ZONE: '시간대가 확정된 뒤 시작할 수 있어요.',
  CLASSIFICATION_REQUIRED: '일부 운동의 분류가 확인되지 않았어요.',
  SPLIT_UNAVAILABLE: '원본 운동으로 이 분할을 만들 수 없어요.',
  SPLIT_ORDER_UNRESOLVED: '원본에서 분할 순서를 확정할 수 없어요.',
  DELOAD_INSUFFICIENT_DATES: '권장 기간 안에 이 방식으로 운동일을 배치할 수 없어요.',
  CARDIO_TIME_ROUNDS_TO_ZERO: '일부 유산소의 감량 시간이 0분이에요.',
  CARDIO_TARGET_OUT_OF_RANGE: '감량한 유산소 목표가 운동별 입력 범위를 벗어나요.',
}
export const issueLabel = (code: string) => reasonLabel[code] ?? '현재 조건에서는 이 선택을 사용할 수 없어요.'
export const shortDate = (value: string) => value.slice(5).replace('-', '.')
export const deloadDateLabel = (date: string) => `${shortDate(date)} ${weekdays[dayOfWeek(date) - 1]}`
export function choiceReady(options: Option[], choice: Choice, dates: string[]) {
  return options.some(option => option.available && option.method === choice.method && option.split === choice.split
    && option.suggestedDates.length === choice.dates.length && new Set(choice.dates).size === choice.dates.length
    && choice.dates.every(date => dates.includes(date)))
}
export function datesBetween(first: string, last: string) {
  const result: string[] = []
  for (let day = first; day <= last && result.length < 10; day = addDays(day, 1)) result.push(day)
  return result
}
export function deloadScheduleDates(period: Pick<Period, 'startDate' | 'recommendedEndDate' | 'maximumEndDate'>, today: string) {
  return today > period.recommendedEndDate
    ? datesBetween(addDays(period.recommendedEndDate, 1), period.maximumEndDate)
    : datesBetween(period.startDate, period.recommendedEndDate)
}
export function localPeriodDay(period: Period, now: Date) {
  const today = dateInZone(now, period.timeZone)
  return { today, day: Math.min(10, Math.max(1, datesBetween(period.startDate, today).length)) }
}
export function temporaryRoutine(period: Period, routine: Pick<DeloadRoutine, 'id' | 'version' | 'content'>): Routine {
  const { id, version, content } = routine
  return { userId: period.userId, dataGeneration: period.dataGeneration, id, version, name: content.label, tag: content.tag ?? null,
    cardioPlacements: content.cardio, weightPlacements: content.weights.map(weight => ({ ...weight, approvedWeightKg: weight.initialWeightKg })) }
}

export function temporaryRoutineSummary(routine: Routine): RoutineSummary {
  const weights = activeWeights(routine), cardio = activeCardio(routine)
  return { id: routine.id, version: routine.version, name: routine.name, tag: routine.tag, firstCardioExerciseName: cardio[0]?.plan.name ?? null,
    scheduleSummary: { weightExerciseCount: weights.length, cardioExerciseCount: cardio.length,
      plannedWeightSets: String(weights.reduce((total, weight) => total + weight.setCount, 0)),
      representativeExerciseNames: [...weights.map(weight => weight.exerciseName), ...cardio.map(item => item.plan.name)].slice(0, 3) } }
}
