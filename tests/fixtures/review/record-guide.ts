import { newId } from '../../../src/id.ts'
import { addDays, dayOfWeek, weekDates } from '../../../src/features/home/model.ts'
import type { PlannedDay } from '../../../src/features/statistics/api.ts'
import { recordSteps } from '../../../src/features/guides/records.ts'
import { exampleRecord, initialOnboardingData, workoutReads } from './onboarding-data.ts'
import type { OnboardingData } from './onboarding-data.ts'
import { recordPreviewData } from './record-data.ts'
import { reviewSample, scope } from './routine-samples.ts'

export const recordList = '?fixture=spotlight-records'
export const recordUrl = (id: string) => recordList + '&scenario=' + id
export const analysis = ['운동 현황', '성장 추적', '주간 근육 계획', '주간 근육 통계']
export const pages = ['activity', 'growth', 'plan', 'muscles']

export function guideSteps(id: string, missing: boolean) {
  const steps = recordSteps(id)
  return missing ? steps.map(item => item.step === 3 ? { ...item, target: '[data-missing-session]' } : item) : steps
}

const cases: [string, string, number?][] = [
  ['start', '처음부터 보기', 1], ...guideSteps('', false).map(({ label, step }): [string,string,number] => ['step-' + step, label, step]),
  ...pages.map((id, i): [string,string,number] => [id, analysis[i], 2]),
  ['detail', '최근 운동 기록 상세', 3], ['history', '전체 운동 이력', 4], ['previous', '이전 달', 4],
  ['calendar', '달력', 4], ['routine', '루틴별 검색 결과', 4], ['exercise', '운동별 검색 결과', 4],
  ['search-detail', '검색 결과 상세', 4],
  ['empty', '첫 운동 전'], ['planned', '이번 주 수행 없음'], ['free', '계획 없는 자유 운동'],
  ['past', '과거 기록만 있음'], ['general', '일반 기록'], ['multi', '같은 날 여러 운동'],
  ['deload', '디로딩 이력'], ['many', '긴 이름과 다수 기록'], ['loading', '느린 조회'],
  ['error', '조회 실패와 다시 시도'], ['missing', '대상 카드 누락', 3],
  ['complete', '완료 후 원본'], ['skip', '건너뛰기 후 원본'], ['preserve', '이전 달과 검색 조건 보존'],
  ['active', '일반 운동 중 진입 제한'], ['active-deload', '디로딩 중 진입 제한'], ['linked', '직접 운동하고 기록 탭으로'],
]
export const recordCases = cases.map(([id, title, step], i) => ({ id, title, step, number: String(i + 1).padStart(2, '0') }))

function sample(id: string) {
  const planned = !['free', 'empty', 'past'].includes(id)
  const data = initialOnboardingData({ ...recordCases[0], count: 3, plan: planned ? 'assigned' : 'none' })
  const { today, routines: [bench, pull, legs] } = data
  const previous = addDays(today.slice(0, 7) + '-01', -1)
  const running = reviewSample('normal').routines[3]
  const combined = { ...pull, name: '등·하체', weightPlacements: [...pull.weightPlacements, ...legs.weightPlacements] }
  data.routines = [bench, combined, legs, running]
  data.publishedRoutines = data.routines
  if (planned) {
    const assignments = [bench, combined, legs].map((routine, i) => ({
      dayOfWeek: dayOfWeek(addDays(today, -i)), routineId: routine.id,
    }))
    data.publishedAssignments = assignments
    data.schedule.presets[0].assignments = assignments
  }
  if (id === 'empty') return data
  const older = exampleRecord(bench, addDays(previous, -10))
  data.records = [older, exampleRecord(legs, addDays(today, -9))]
  if (id === 'past' || id === 'planned') return data
  const full = exampleRecord(bench, today, undefined, '18')
  full.session.weights[0].sets.forEach(({ result }, i) => { if (result) result.reps = [11, 8, 9][i] })
  const partial = exampleRecord(combined, addDays(today, -1))
  partial.session.weights[1].sets.forEach(row => { row.result = undefined })
  const cardio = exampleRecord(running, today)
  cardio.endedAt = cardio.session.startedAt + 1200000
  Object.assign(cardio.session.cardio[0], { phase: 'completed',
    result: { activeMs: 1200000, timerMs: 1200000, corrected: false, distanceKm: '2.6', averageBpm: null,
      measurement: { actualSpeedKmh: '8', distanceSource: 'MANUAL' } } })
  data.records.unshift(full, cardio, partial, exampleRecord(legs, addDays(today, -2), 1))
  if (id === 'many') {
    const long = structuredClone(legs)
    long.name = '하체 집중 · 스쿼트와 보조 운동을 포함한 긴 루틴 이름'
    long.weightPlacements[0].exerciseName += ' · 깊은 가동 범위를 유지하는 긴 운동 이름'
    for (let i = 0; i < 24; i++) data.records.push(exampleRecord(long, addDays(today, -Math.floor(i / 4)), 1, String(10 + i % 4)))
  }
  return data
}

// Weekly plan preferences are keyed by user alone. Give each guide run its own
// in-memory user, stable across subpages, without touching the original settings.
export function exampleModel(id: string, generation: number) {
  return recordModel(id, generation, undefined, newId())
}

export function recordModel(id: string, generation: number, direct?: OnboardingData, userId = scope.userId) {
  const data = direct ?? sample(id)
  const { today, routines, schedule } = data
  const identity = { userId, dataGeneration: String(generation) }
  const reads = workoutReads(data)
  const dates = weekDates(today)
  const days: PlannedDay[] = reads.statistics.overview({ fromDate: dates[0], toDateExclusive: addDays(dates[6], 1) })
    .plannedDays.map(day => ({ ...day, plan: day.plan && { ...day.plan, ...identity } }))
  const sessions = reads.performedSessions.map(row => ({
    ...row, ...identity, recordCorrected: direct ? row.recordCorrected : row.achievement?.displayStatus === 'PARTIAL',
  }))
  const deload = id === 'deload'
  const seeds = deload ? reviewSample('normal').sessions : []
  const fixture = recordPreviewData(routines, schedule, seeds, days, false, deload ? [] : sessions, deload, false, { today, scope: identity })
  let failNext = id === 'error'
  function checkOverview() {
    if (!failNext) return
    failNext = false
    throw Error('Synthetic first read failure')
  }
  return { today, routines, schedule, fixture, deload, scope: identity, id, days, sessions: fixture.sessions, checkOverview }
}
export type RecordModel = ReturnType<typeof recordModel>
