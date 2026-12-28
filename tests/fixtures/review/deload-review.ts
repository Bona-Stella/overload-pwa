import type { AccountTier } from '../../../src/features/auth/api.ts'
import type { Choice, DeloadAssignment, DeloadRoutine, EligibilityView, HomeAnalysis, MethodOptions, Period, PlanPreview, SavedPlan } from '../../../src/features/deload/api.ts'
import { defaultDeloadPolicy, sameDeloadPolicy } from '../../../src/features/deload/policy.ts'
import type { DeloadPolicyValues } from '../../../src/features/deload/policy.ts'
import { addDays } from '../../../src/features/home/model.ts'
import { datesBetween, deloadScheduleDates } from '../../../src/features/deload/presentation.ts'
import { newId } from '../../../src/id.ts'
import type { WorkoutTransport } from '../../../src/features/workout-online/api.ts'
import type { Routine } from '../../../src/features/workout-online/types.ts'
import { reviewResponse } from './review-read.ts'
import { reviewSample, scope } from './routine-samples.ts'

export const reviewDays = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const
export type ReviewDay = typeof reviewDays[number]
export const deloadCases = {
  active: '진행 중 · 미수행',
  'extension-assigned': '연장 일정 · 루틴 배정',
  performed: '오늘 실제 수행 있음',
  empty: '오늘 무수행 종료',
  exercising: '현재 운동 진행 중',
  free: '자율 구성 · 모두 휴식',
  'free-frozen': '자율 구성 · 오늘 수행 완료',
  retained: '보관·미보관 및 미배정 루틴',
  rest: '완전 휴식',
  ineligible: '시작 자격 미충족',
  'time-zone': '시간대 미확정',
  'time-zone-failure': '시간대 미확정 · 저장 실패',
  uncertain: '시작 결과 미확인',
  'uncertain-failure': '시작 결과 미확인 · 재확인 실패',
  'workout-unknown': '운동 시작 결과 미확인',
  acknowledged: '기간 경과 안내 확인 완료',
  completed: '완료 당일',
  'returned-today': '완료 당일 · 일반 모드 복귀 후',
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

export type PolicyReviewFault = 'none' | 'failure' | 'conflict' | 'unconfirmed'

export function createDeloadExample(day: ReviewDay, mode: DeloadCase, tier: AccountTier, onPolicyFaultConsumed?: () => void) {
  const today = addDays(startDate, mode === 'automatic' ? 10 : day - 1)
  const testAccount = tier === 'TEST'
  const unzoned = mode === 'time-zone' || mode === 'time-zone-failure'
  const uncertain = mode === 'uncertain' || mode === 'uncertain-failure'
  const free = mode === 'free' || mode === 'free-frozen'
  const method = free ? 'FREE' : mode === 'rest' ? 'REST' : 'KEEP'
  const split = method === 'KEEP' ? 'ORIGINAL' : method
  const returnedToday = mode === 'returned-today'
  const completed = mode === 'completed' || mode === 'automatic' || returnedToday
  const source = { ...scope, today: startDate, presetId, presetVersion: '1', timeZone,
    days: [1, 3, 5, 7].map(weekday => ({ weekday, routine })) }
  const content = { label: routine.name, tag: routine.tag, weights: routine.weightPlacements, cardio: routine.cardioPlacements }
  const newRoutine = (label: string, retained = false): DeloadRoutine => ({
    id: newId(), version: '0', retained, content: { ...content, label },
  })
  const scheduled = newRoutine(routine.name)
  const makePlan = (date: string, value: DeloadRoutine): SavedPlan => ({
    id: newId(), routineId: value.id, position: datesBetween(startDate, date).length - 1,
    version: '0', plannedDate: date, deletedAt: null, current: value.content,
  })
  const performed = mode === 'performed' || mode === 'free-frozen'
  const plan = makePlan(mode === 'automatic' ? addDays(today, -1) : today, scheduled)
  const extensionRest = day >= 8 && mode === 'active'
  const initial: Period = { ...scope, id: periodId, status: completed ? 'COMPLETED' : 'ACTIVE', version: '1',
    source, timeZone, startDate, recommendedEndDate: addDays(startDate, 6), maximumEndDate: addDays(startDate, 9),
    closedDate: mode === 'automatic' ? addDays(startDate, 9) : completed ? today : null,
    endReason: mode === 'automatic' ? 'AUTOMATIC_COMPLETION' : completed ? 'MANUAL_COMPLETION' : null,
    returnedToGeneral: returnedToday,
    currentMethod: method, currentSplit: split, hasActivity: performed, performedDates: performed ? [today] : [],
    plans: extensionRest ? [makePlan(addDays(startDate, 6), scheduled)]
      : method === 'KEEP' || performed ? [plan] : [],
    routines: completed ? [] : mode === 'retained' || free || method === 'REST'
      ? [...(performed || method === 'KEEP' ? [scheduled] : []), newRoutine('보관한 루틴', true),
        newRoutine('일반 루틴에서 불러온 예시'), newRoutine('직접 생성한 루틴', true)]
      : [scheduled] }
  const beforeCompletion: EligibilityView = { ...scope, activePeriod: false, eligibility: {
    eligible: (testAccount || mode !== 'ineligible') && !unzoned, recentActual: mode !== 'ineligible',
    afterPreviousCompletion: true, todayClear: true, activeSessionClear: true, today,
    timeZone: unzoned ? null : timeZone, revision: 'preview',
    reasons: mode === 'ineligible' && !testAccount ? ['RECENT_GENERAL_ACTIVITY_REQUIRED'] : unzoned ? ['AWAITING_TIME_ZONE'] : [],
  } }
  const completedTodayEligibility: EligibilityView = { ...beforeCompletion, eligibility: {
    ...beforeCompletion.eligibility, eligible: testAccount, afterPreviousCompletion: false, reasons: testAccount ? [] : ['DELOAD_COMPLETED_TODAY'],
  } }
  const initialEligibility = (mode === 'completed' || returnedToday) ? completedTodayEligibility : beforeCompletion
  const initialAnalysis: HomeAnalysis = { ...scope, enabled: true, version: '0', timeZone: initialEligibility.eligibility.timeZone,
    calculationStatus: unzoned ? 'AWAITING_TIME_ZONE' : 'INITIAL', epochInitialWeeks: { numerator: '0', denominator: '1' },
    displayWeeks: testAccount ? { numerator: '6', denominator: '1' } : undefined,
    confirmedWeeks: null, recommendationThreshold: { numerator: '8', denominator: '1' }, recommendationReady: false,
    policy: { version: '0', ...defaultDeloadPolicy } }
  const initialPeriod = mode === 'ineligible' || unzoned || uncertain ? undefined : initial
  let analysis = initialAnalysis
  let policyFault: PolicyReviewFault = 'none'
  let eligibility = initialEligibility
  const periodPath = root + '/' + periodId
  let period = initial
  let noticeRequest: string | undefined
  const advance = (change: Partial<Period>) => {
    period = { ...period, ...change, version: String(Number(period.version) + 1) }
    return { ...scope, period }
  }
  const availableDates = () => datesBetween(today, day < 8 ? period.recommendedEndDate : period.maximumEndDate)
    .filter(date => !period.performedDates.includes(date))
  const options = (starting: boolean): MethodOptions => {
    const dates = starting ? datesBetween(today, addDays(today, 6)) : availableDates()
    const option = (method: Choice['method'], split: Choice['split'], count: number) => ({
      method, split, suggestedDates: dates.length >= count ? dates.slice(0, count) : [],
      available: dates.length >= count, issues: dates.length >= count ? [] : [{ code: 'DELOAD_INSUFFICIENT_DATES', sourceId: null }],
    })
    return { ...scope, sourcePresetId: presetId, sourcePresetVersion: '1', periodId, periodVersion: period.version, today, availableDates: dates,
      options: [option('KEEP', 'ORIGINAL', 1), option('THREE', 'EQUAL', 3), option('TWO', 'EQUAL', 2),
        option('FREE', 'FREE', 0), option('REST', 'REST', 0)] }
  }
  const arrange = (choice: Choice, starting = false): Partial<Period> => {
    const added = choice.dates.map((_, index) => newRoutine(choice.method === 'KEEP' ? routine.name : '추천 루틴 ' + (index + 1)))
    const replaceable = availableDates()
    return { currentMethod: choice.method, currentSplit: choice.split,
      routines: [...(starting ? period.routines.filter(value => value.retained) : period.routines), ...added],
      plans: [...(starting ? [] : period.plans.filter(plan => !replaceable.includes(plan.plannedDate))),
        ...choice.dates.map((date, index) => makePlan(date, added[index]))] }
  }
  const transport: WorkoutTransport = {
    async workoutRequest(_user, path, requestMethod, body) {
      const request = body as Choice & { requestId?: string; sourceRoutineIds?: string[]; assignments?: DeloadAssignment[]; retained?: boolean }
      if (path === root + '/current') return reviewResponse({ ...scope, period })
      if (path === '/api/v1/deload-analysis') return reviewResponse(analysis)
      if (path === '/api/v1/deload-analysis/settings') {
        if (mode === 'time-zone-failure') throw { code: 'NETWORK' }
        const value = body as { timeZone: string; enabled: boolean }
        analysis = { ...analysis, ...value, version: String(Number(analysis.version) + 1),
          calculationStatus: value.enabled ? 'INITIAL' : 'DISABLED' }
        if (unzoned) eligibility = { ...eligibility, eligibility: { ...eligibility.eligibility, eligible: true, timeZone: value.timeZone, reasons: [] } }
        return reviewResponse(analysis)
      }
      if (path === '/api/v1/deload-analysis/policy' && requestMethod === 'PUT') {
        const value = body as DeloadPolicyValues & { expectedVersion: string }
        const fault = policyFault
        policyFault = 'none'
        if (fault !== 'none') onPolicyFaultConsumed?.()
        if (fault === 'failure') throw { code: 'INVALID_REQUEST', status: 400 }
        const policy = analysis.policy
        if (fault === 'conflict') {
          analysis = { ...analysis, policy: { ...policy, version: String(Number(policy.version) + 1),
            weightPercent: policy.weightPercent === 90 ? 85 : 90 } }
        }
        if (value.expectedVersion !== analysis.policy.version) throw { code: 'DELOAD_POLICY_VERSION_CONFLICT', status: 409 }
        if (!sameDeloadPolicy(value, policy)) {
          const { targetWeeks, weightPercent, cardioTimePercent, cardioSpeedPercent } = value
          analysis = { ...analysis, recommendationThreshold: { numerator: String(targetWeeks), denominator: '1' },
            policy: { targetWeeks, weightPercent, cardioTimePercent, cardioSpeedPercent, version: String(Number(policy.version) + 1) } }
        }
        if (fault === 'unconfirmed') throw { code: 'NETWORK' }
        return reviewResponse(analysis)
      }
      if (path === root + '/eligibility') return reviewResponse(eligibility)
      if (path.startsWith(root + '/options') || path === periodPath + '/method/options') return reviewResponse(options(path.startsWith(root + '/options')))
      if (path === root + '/preview' || path === periodPath + '/method/preview') {
        const preview: PlanPreview = { ...scope, source: { ...source, today }, choice: request, previewToken: 'a'.repeat(64),
          generated: { plans: request.dates.map(date => ({ date, label: routine.name, weights: [], cardio: [] })), issues: [] } }
        return reviewResponse({ ...preview, eligibility: eligibility.eligibility, periodId, periodVersion: period.version })
      }
      if (path === periodPath + '/completion-notice') {
        noticeRequest ??= request.requestId
        return reviewResponse({ ...scope, periodId, show: mode !== 'acknowledged' && noticeRequest === request.requestId })
      }
      if (path === periodPath + '/complete' || path === periodPath + '/cancel') return reviewResponse(advance({
        status: path.endsWith('/complete') ? 'COMPLETED' : 'CANCELLED', closedDate: today, endReason: 'MANUAL_COMPLETION',
      }))
      if (path === periodPath + '/return-to-general') {
        eligibility = completedTodayEligibility
        return reviewResponse(advance({ returnedToGeneral: true }))
      }
      if (path === periodPath + '/method') return reviewResponse(advance(arrange(request)))
      if (path === root && requestMethod === 'POST') return reviewResponse(advance({
        ...arrange(request, true), status: 'ACTIVE', closedDate: null, endReason: null, returnedToGeneral: false,
      }))
      if (path === periodPath + '/routines') {
        const input = body as { name?: string; tag?: Routine['tag']; automatic?: boolean; weightPlacements?: SavedPlan['current']['weights']; cardioPlacements?: SavedPlan['current']['cardio'] }
        const created = request.sourceRoutineIds ? request.sourceRoutineIds.flatMap(id => {
          const imported = sample.routines.find(value => value.id === id)
          if (!imported) return []
          const content = { label: imported.name, tag: imported.tag, weights: imported.weightPlacements.map(weight => ({
            ...weight, approvedWeightKg: null, setCount: Math.ceil(weight.setCount / 2),
          })), cardio: imported.cardioPlacements }
          return [{ ...newRoutine(content.label, false), content }]
        }) : [{ ...newRoutine(input.name ?? routine.name, !input.automatic), content: { label: input.name ?? routine.name, tag: input.tag,
          weights: input.weightPlacements ?? [], cardio: input.cardioPlacements ?? [] } }]
        return reviewResponse(advance({ routines: [...period.routines, ...created] }))
      }
      if (path === periodPath + '/schedule' && request.assignments) {
        const editable = deloadScheduleDates(period, today).filter(date => date >= today && !period.performedDates.includes(date))
        if (request.assignments.some(value => !editable.includes(value.date))) {
          return { ...reviewResponse({ code: 'DELOAD_DATE_CONFLICT' }), status: 409 }
        }
        const dates = new Set(request.assignments.map(value => value.date))
        const updated = request.assignments.flatMap(assignment => {
          const value = period.routines.find(entry => entry.id === assignment.routineId)
          return value ? [makePlan(assignment.date, value)] : []
        })
        return reviewResponse(advance({ plans: [...period.plans.filter(plan => !dates.has(plan.plannedDate)), ...updated] }))
      }
      const previous = period.routines.find(value => path === periodPath + '/routines/' + value.id
        || path === periodPath + '/routines/' + value.id + '/retention')
      if (previous && path.endsWith('/retention')) return reviewResponse(advance({
        routines: period.routines.map(value => value.id === previous.id ? { ...value, retained: !!request.retained } : value),
      }))
      if (previous && requestMethod === 'DELETE') return reviewResponse(advance({
        routines: period.routines.filter(value => value.id !== previous.id),
        plans: period.plans.filter(plan => plan.routineId !== previous.id || plan.plannedDate < today || period.performedDates.includes(plan.plannedDate))
          .map(plan => plan.routineId === previous.id ? { ...plan, routineId: null } : plan),
      }))
      if (previous && requestMethod === 'PUT') {
        const input = body as { name: string; tag?: Routine['tag']; weightPlacements: SavedPlan['current']['weights']; cardioPlacements: SavedPlan['current']['cardio'] }
        const content = { label: input.name, tag: input.tag, weights: input.weightPlacements, cardio: input.cardioPlacements }
        return reviewResponse(advance({
          routines: period.routines.map(value => value.id === previous.id ? { ...value, content } : value),
          plans: period.plans.map(plan => plan.routineId === previous.id && plan.plannedDate >= today && !period.performedDates.includes(plan.plannedDate)
            ? { ...plan, current: content } : plan),
        }))
      }
      throw new Error('지원하지 않는 디로딩 검수 동작')
    },
  }
  const workout = { ...sample.sessions[0], deloadPlanId: plan.id, deloadPeriodId: periodId, workoutDate: today, status: 'ACTIVE' as const }
  return { today, transport, eligibility: initialEligibility, initialAnalysis, initialPeriod, confirmedStart: initial, uncertain,
    setPolicyFault: (value: PolicyReviewFault) => { policyFault = value },
    workout, active: mode === 'exercising' ? workout : null,
    // The home calendar shows today's result once the finished workout has been assessed.
    performedDays: performed ? [{ date: today, plan: routine, status: 'PLANNED' as const, scheduleVersion: '1',
      reviewStatus: 'PERFORMED' as const, reviewRevision: '1', achievement: { plannedExercises: null, completedExercises: null,
        selectedSessionId: workout.id, displayStatus: 'FULL' as const, performedRoutine: null, officialFraction: { numerator: '1', denominator: '1' } } }] : [],
    sessions: performed || mode === 'empty' ? [{ ...workout, status: 'FINISHED' as const }] : [] }
}
