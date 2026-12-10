import type { Choice, EligibilityView, HomeAnalysis, MethodOptions, Period, PlanPreview, SavedPlan } from '../../../src/features/deload/api.ts'
import { addDays, dayOfWeek } from '../../../src/features/home/model.ts'
import { newId } from '../../../src/id.ts'
import type { WorkoutTransport } from '../../../src/features/workout-online/api.ts'
import { reviewSample, scope } from './routine-samples.ts'

export const reviewDays = [1, 7, 8, 9, 10] as const
export type ReviewDay = typeof reviewDays[number]
export const deloadCases = {
  active: '진행 중 · 미수행',
  performed: '실제 수행 있음',
  free: '자율 구성 · 미정',
  'free-rest': '자율 구성 · 휴식',
  'free-frozen': '자율 구성 · 배정 및 편집 제한',
  rest: '완전 휴식',
  ineligible: '시작 자격 미충족',
  'time-zone': '시간대 미확정',
  'time-zone-failure': '시간대 미확정 · 저장 실패',
  uncertain: '시작 결과 미확인',
  'uncertain-failure': '시작 결과 미확인 · 재확인 실패',
  acknowledged: '기간 경과 안내 확인 완료',
  completed: '완료 당일',
  automatic: '자동 완료 후',
} as const
export type DeloadCase = keyof typeof deloadCases
export const sample = reviewSample('normal')
const startDate = '2026-12-07'
const timeZone = 'Asia/Seoul'
const periodId = '81000000-1111-4222-8333-000000000001'
const presetId = sample.schedule.activeId
const [routine] = sample.routines
const root = '/api/v1/deload-periods'

export function createDeloadExample(day: ReviewDay, mode: DeloadCase) {
  const today = addDays(startDate, mode === 'automatic' ? 10 : day - 1)
  const unzoned = mode === 'time-zone' || mode === 'time-zone-failure'
  const uncertain = mode === 'uncertain' || mode === 'uncertain-failure'
  const free = mode === 'free' || mode === 'free-rest' || mode === 'free-frozen'
  const method = free ? 'FREE' : mode === 'rest' ? 'REST' : 'KEEP'
  const split = method === 'KEEP' ? 'ORIGINAL' : method
  const completed = mode === 'completed' || mode === 'automatic'
  const source = { ...scope, today: startDate, presetId, presetVersion: '1', timeZone,
    days: [{ weekday: dayOfWeek(startDate), routine }] }
  const plan: SavedPlan = { id: newId(), position: 0, version: '0', deletedAt: null, plannedDate: today,
    current: { label: routine.name, weights: routine.weightPlacements, cardio: routine.cardioPlacements } }
  const initial: Period = { ...scope, id: periodId, status: completed ? 'COMPLETED' : 'ACTIVE', version: '1',
    source, timeZone, startDate, recommendedEndDate: addDays(startDate, 6), maximumEndDate: addDays(startDate, 9),
    closedDate: mode === 'automatic' ? addDays(startDate, 9) : completed ? today : null,
    endReason: mode === 'automatic' ? 'AUTOMATIC_COMPLETION' : completed ? 'MANUAL_COMPLETION' : null,
    currentMethod: method, currentSplit: split, hasActivity: mode === 'performed' || mode === 'free-frozen',
    plans: method === 'KEEP' || mode === 'free-frozen' ? [plan] : [],
    restDates: mode === 'free-rest' ? [today] : [] }
  const initialEligibility: EligibilityView = { ...scope, activePeriod: false, eligibility: {
    eligible: mode !== 'ineligible' && !unzoned, recentActual: mode !== 'ineligible',
    afterPreviousCompletion: true, todayClear: true, activeSessionClear: true, today,
    timeZone: unzoned ? null : timeZone, revision: 'preview',
    reasons: mode === 'ineligible' ? ['RECENT_GENERAL_ACTIVITY_REQUIRED'] : unzoned ? ['AWAITING_TIME_ZONE'] : [],
  } }
  const initialAnalysis: HomeAnalysis = { ...scope, enabled: true, version: '0', timeZone: initialEligibility.eligibility.timeZone,
    calculationStatus: unzoned ? 'AWAITING_TIME_ZONE' : 'INITIAL', epochInitialWeeks: { numerator: '0', denominator: '1' },
    confirmedWeeks: null, recommendationThreshold: { numerator: '8', denominator: '1' }, recommendationReady: false }
  const initialPeriod = mode === 'ineligible' || unzoned || uncertain ? undefined : initial
  let analysis = initialAnalysis
  let eligibility = initialEligibility
  const periodPath = root + '/' + periodId
  let period = initial
  let noticeRequest: string | undefined
  const advance = (change: Partial<Period>) => {
    period = { ...period, ...change, version: String(Number(period.version) + 1) }
    return { ...scope, period }
  }
  const options = (): MethodOptions => ({ ...scope, sourcePresetId: presetId, sourcePresetVersion: '1',
    periodId, periodVersion: period.version, today, lastPlanDate: period.recommendedEndDate, options: [
      { method: 'KEEP', split: 'ORIGINAL', suggestedDates: day < 8 ? [today] : [], available: day < 8, issues: [] },
      { method: 'FREE', split: 'FREE', suggestedDates: [], available: true, issues: [] },
      { method: 'REST', split: 'REST', suggestedDates: [], available: true, issues: [] },
    ] })
  const arrange = (choice: Choice) => ({ currentMethod: choice.method, currentSplit: choice.split, restDates: [],
    plans: choice.dates.map((date, position) => ({ ...plan, id: newId(), plannedDate: date, position })) })
  const transport: WorkoutTransport = {
    async workoutRequest(_user, path, requestMethod, body) {
      const request = body as Choice & { requestId?: string; date?: string; rest?: boolean; routineId?: string }
      const respond = (data: unknown) => ({ status: 200, data, contentType: 'application/json', requestId: null })
      if (path === '/api/v1/deload-analysis') return respond(analysis)
      if (path === '/api/v1/deload-analysis/settings') {
        if (mode === 'time-zone-failure') throw { code: 'NETWORK' }
        const value = body as { timeZone: string; enabled: boolean }
        analysis = { ...analysis, ...value, version: String(Number(analysis.version) + 1),
          calculationStatus: value.enabled ? 'INITIAL' : 'DISABLED' }
        if (unzoned) eligibility = { ...eligibility, eligibility: { ...eligibility.eligibility, eligible: true, timeZone: value.timeZone, reasons: [] } }
        return respond(analysis)
      }
      if (path === root + '/eligibility') return respond(eligibility)
      if (path.startsWith(root + '/options') || path === periodPath + '/method/options') return respond(options())
      if (path === root + '/preview' || path === periodPath + '/method/preview') {
        const preview: PlanPreview = { ...scope, source: { ...source, today }, choice: request, previewToken: 'a'.repeat(64),
          generated: { plans: request.dates.map(date => ({ date, label: routine.name, weights: [], cardio: [] })), issues: [] } }
        return respond({ ...preview, eligibility: eligibility.eligibility, periodId, periodVersion: period.version })
      }
      if (path === periodPath + '/completion-notice') {
        noticeRequest ??= request.requestId
        return respond({ ...scope, periodId, show: mode !== 'acknowledged' && noticeRequest === request.requestId })
      }
      if (path === periodPath + '/complete' || path === periodPath + '/cancel') return respond(advance({
        status: path.endsWith('/complete') ? 'COMPLETED' : 'CANCELLED', closedDate: today, endReason: 'MANUAL_COMPLETION',
      }))
      if (path === periodPath + '/return-to-general') return respond(advance({ returnedToGeneral: true }))
      if (path === periodPath + '/method') return respond(advance(arrange(request)))
      if (path === root && requestMethod === 'POST') return respond(advance({
        ...arrange(request), status: 'ACTIVE', closedDate: null, endReason: null, returnedToGeneral: false,
      }))
      if (path === periodPath + '/plans' && request.date) {
        const date = request.date
        const selected = sample.routines.find(value => value.id === request.routineId)
        const content = body as { name?: string; weightPlacements?: SavedPlan['current']['weights']; cardioPlacements?: SavedPlan['current']['cardio'] }
        const current = { label: selected?.name ?? content.name ?? routine.name,
          weights: selected?.weightPlacements ?? content.weightPlacements ?? [],
          cardio: selected?.cardioPlacements ?? content.cardioPlacements ?? [] }
        return respond(advance({ plans: [...period.plans, { ...plan, id: newId(), plannedDate: date, current }],
          restDates: period.restDates?.filter(value => value !== date) }))
      }
      if (path.startsWith(periodPath + '/free-days/') && request.date) {
        const dates = (period.restDates ?? []).filter(value => value !== request.date)
        return respond(advance({ restDates: request.rest ? [...dates, request.date] : dates }))
      }
      const previous = period.plans.find(value => path === periodPath + '/plans/' + value.id || path === periodPath + '/plans/' + value.id + '/date')
      if (previous && requestMethod === 'DELETE') return respond(advance({ plans: period.plans.filter(value => value !== previous) }))
      if (previous && path.endsWith('/date') && request.date) {
        const date = request.date
        return respond(advance({ plans: period.plans.map(value => value === previous ? { ...value, plannedDate: date }
          : value.plannedDate === date ? { ...value, plannedDate: previous.plannedDate } : value) }))
      }
      if (previous && requestMethod === 'PUT') {
        const content = body as { name: string; weightPlacements: SavedPlan['current']['weights']; cardioPlacements: SavedPlan['current']['cardio'] }
        return respond(advance({ plans: period.plans.map(value => value === previous ? { ...value, current: {
          label: content.name, weights: content.weightPlacements, cardio: content.cardioPlacements,
        } } : value) }))
      }
      throw new Error('지원하지 않는 디로딩 검수 동작')
    },
  }
  return { today, transport, eligibility: initialEligibility, initialAnalysis, initialPeriod, confirmedStart: initial, uncertain,
    sessions: mode === 'free-frozen' ? [{ ...sample.sessions[0], deloadPlanId: plan.id, deloadPeriodId: periodId }] : [] }
}
