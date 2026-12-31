import type { WorkoutTransport } from '../workout-online/api.ts'
import { WorkoutApiError } from '../workout-online/api.ts'
import type { CardioPlacement, CardioPlan, CreateRoutine, Routine, RoutineDeleteTarget, Scope, Session, WeightPlacement } from '../workout-online/types.ts'
import { retiredWorkoutScope } from '../workout-online/workout-generation.ts'
import * as v from '../workout-online/validation.ts'
import { routineTags } from '../home/tags.ts'
import { sameDeloadPolicy, validDeloadPolicyValues } from './policy.ts'
import type { DeloadPolicy, DeloadPolicyValues } from './policy.ts'

export type Fraction = { numerator: string; denominator: string }
const analysisStatuses = ['DISABLED', 'AWAITING_TIME_ZONE', 'INITIAL', 'PAUSED', 'CONFIRMED', 'AWAITING_REVIEW', 'PENDING', 'RECALCULATING'] as const
export type HomeAnalysis = Scope & { enabled: boolean; version: string; timeZone: string | null;
  calculationStatus: typeof analysisStatuses[number]; epochInitialWeeks: Fraction; confirmedWeeks: Fraction | null; displayWeeks?: Fraction | null;
  recommendationThreshold: Fraction; recommendationReady: boolean; policy: DeloadPolicy }
export type HomeProtection = 'ACTIVE' | 'COMPLETED' | null
export const methods = ['KEEP', 'THREE', 'TWO', 'FREE', 'REST'] as const
export const splits = ['ORIGINAL', 'PPL', 'FRONT_BACK', 'UPPER_LOWER', 'EQUAL', 'FREE', 'REST'] as const
export type Method = typeof methods[number]
export type Split = typeof splits[number]
export type Choice = { method: Method; split: Split; dates: string[] }
export type Issue = { code: string; sourceId: string | null }
export type Option = Omit<Choice, 'dates'> & { suggestedDates: string[]; available: boolean; issues: Issue[] }
export type Eligibility = { eligible: boolean; today: string | null; timeZone: string | null; reasons: string[]; revision: string;
  recentActual: boolean; afterPreviousCompletion: boolean; todayClear: boolean; activeSessionClear: boolean }
export type EligibilityView = Scope & { eligibility: Eligibility; activePeriod: boolean }
export type Options = Scope & { sourcePresetId: string; sourcePresetVersion: string; options: Option[] }
export type MethodOptions = Options & { periodId: string; periodVersion: string; today: string; availableDates: string[] }
type PlanWeight = Omit<WeightPlacement, 'approvedWeightKg'> & { approvedWeightKg: string | null }
type Origin = { sourceWeekday: number; sourceRoutineId: string; sourceVersion: string }
  | { sourceWeekday: null; sourceRoutineId: null; sourceVersion: null }
export type GeneratedPlan = { label: string; date: string; tag?: Routine['tag'];
  weights: (Origin & { original: PlanWeight; weightKg: string; setCount: number; minReps: number; maxReps: number })[]
  cardio: (Origin & { original: CardioPlacement; target: CardioPlan })[] }
type Source = Scope & { timeZone: string; today: string; presetId: string; presetVersion: string; days: { weekday: number; routine: Routine }[] }
export type PlanPreview = Scope & { source: Source; choice: Choice; generated: { plans: GeneratedPlan[]; issues: Issue[] }; previewToken: string }
export type Preview = PlanPreview & { eligibility: Eligibility }
export type MethodPreview = PlanPreview & { periodId: string; periodVersion: string }
type SavedContent = { label: string; tag?: Routine['tag']; weights: PlanWeight[]; cardio: CardioPlacement[] }
export type DeloadRoutine = { id: string; version: string; retained: boolean; content: SavedContent }
export type SavedPlan = { id: string; position: number; version: string; plannedDate: string; deletedAt: string | null; plan?: GeneratedPlan;
  routineId: string | null; current: SavedContent }
type PeriodStatus = NonNullable<HomeProtection> | 'CANCELLED'
export type Period = Scope & { id: string; version: string; status: PeriodStatus; startDate: string; timeZone: string;
  closedDate?: string | null; closedAt?: string | null; endReason?: string | null; processedAt?: string | null; returnedToGeneral?: boolean;
  currentMethod: Method; currentSplit: Split; recommendedEndDate: string; maximumEndDate: string; hasActivity: boolean; plans: SavedPlan[]; source: Source
  routines: DeloadRoutine[]; performedDates: string[] }
export type Current = Scope & { period: (Period & { status: NonNullable<HomeProtection> }) | null }
export type HistoryPeriod = { id: string; status: Exclude<PeriodStatus, 'ACTIVE'>; startDate: string; timeZone: string;
  closedDate: string | null; closedAt: string; endReason: string | null; method: Method; split: Split }
export type PeriodHistory = Scope & { periods: HistoryPeriod[]; nextOffset: number | null }
export type PreviewInput = Choice & { dataGeneration: string; presetId?: string }
export type StartInput = PreviewInput & { requestId: string; previewToken: string }
export type PlanContent = Pick<CreateRoutine, 'name' | 'tag' | 'weightPlacements' | 'cardioPlacements'>
export type DeloadRoutineInput = (PlanContent & { automatic?: boolean }) | { sourceRoutineIds: string[] }
export type DeloadAssignment = { date: string; routineId: string | null }
export type Change = { dataGeneration: string; expectedVersion: string; requestId: string }

const fraction = (x: unknown): x is Fraction => v.object(x) && v.text(x.numerator) && /^\d+$/.test(x.numerator)
  && v.text(x.denominator) && /^[1-9]\d*$/.test(x.denominator)
export const date = (x: unknown): x is string => v.text(x) && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(x)
  && Number.isFinite(Date.parse(x)) && new Date(x + 'T00:00:00Z').toISOString().slice(0, 10) === x
function zone(x: unknown): x is string {
  if (!v.text(x) || /^[+-]/.test(x)) return false
  try { new Intl.DateTimeFormat('en', { timeZone: x }); return true } catch { return false }
}
const member = (values: readonly string[], value: unknown) => v.text(value) && values.includes(value)
const weekday = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7
const dayList = (value: unknown): value is string[] => v.array(value, date) && value.length <= 7 && new Set(value).size === value.length
const methodSplit = (value: Record<string, unknown>) => member(methods, value.method) && member(splits, value.split)
const issue = (x: unknown) => v.object(x) && v.name(x.code) && v.nullable(x.sourceId, v.uuid)
const optionShape = (x: unknown) => v.object(x) && v.name(x.method) && v.name(x.split)
  && dayList(x.suggestedDates) && typeof x.available === 'boolean' && v.array(x.issues, issue)
const supportedOptions = (value: Options) => ({ ...value, options: value.options.filter(methodSplit) })
const eligibility = (x: unknown) => v.object(x) && typeof x.eligible === 'boolean' && v.nullable(x.today, date)
  && v.nullable(x.timeZone, zone) && v.array(x.reasons, v.name) && v.name(x.revision)
  && typeof x.recentActual === 'boolean' && typeof x.afterPreviousCompletion === 'boolean'
  && typeof x.todayClear === 'boolean' && typeof x.activeSessionClear === 'boolean'
const ownerMatches = (x: Record<string, unknown>, scope: Scope) => x.userId === scope.userId && x.dataGeneration === scope.dataGeneration
const source = (x: unknown, scope: Scope) => v.object(x) && ownerMatches(x, scope) && date(x.today) && zone(x.timeZone)
  && v.uuid(x.presetId) && v.counter(x.presetVersion) && v.array(x.days, row =>
    v.object(row) && weekday(row.weekday) && v.routine(row.routine) && ownerMatches(row.routine, scope))
const planWeight = (x: unknown) => v.object(x) && v.uuid(x.id) && v.uuid(x.standardExerciseId) && v.name(x.exerciseName) && v.equipment(x)
  && v.targets(x) && v.weightKg(x.initialWeightKg) && v.nullable(x.approvedWeightKg, v.weightKg) && v.nullable(x.deletedAt, v.instant)
  && (x.loadSemantics === undefined || v.loadSemantics(x.loadSemantics))
const planCardio = (x: unknown) => v.object(x) && v.uuid(x.id) && v.cardioPlan(x.plan) && v.nullable(x.deletedAt, v.instant)
const origin = (x: Record<string, unknown>) => weekday(x.sourceWeekday) && v.uuid(x.sourceRoutineId) && v.counter(x.sourceVersion)
  || x.sourceWeekday === null && x.sourceRoutineId === null && x.sourceVersion === null
const planTag = (tag: unknown) => tag == null || member(routineTags, tag)
const generatedPlan = (x: unknown) => v.object(x) && v.name(x.label) && date(x.date) && planTag(x.tag)
  && v.array(x.weights, row => v.object(row) && origin(row) && planWeight(row.original) && v.weightKg(row.weightKg) && v.targets(row))
  && v.array(x.cardio, row => v.object(row) && origin(row) && planCardio(row.original) && v.cardioPlan(row.target))
const savedContent = (x: unknown) => v.object(x) && v.name(x.label) && planTag(x.tag)
  && v.array(x.weights, planWeight) && v.array(x.cardio, planCardio)
const savedRoutine = (x: unknown) => v.object(x) && v.uuid(x.id) && v.counter(x.version)
  && typeof x.retained === 'boolean' && savedContent(x.content)
const savedPlan = (x: unknown) => v.object(x) && v.uuid(x.id) && Number.isSafeInteger(x.position) && v.counter(x.version)
  && date(x.plannedDate) && v.nullable(x.deletedAt, v.instant) && v.nullable(x.routineId, v.uuid)
  && (x.plan === undefined || generatedPlan(x.plan)) && savedContent(x.current)
const period = (x: unknown, scope: Scope) => v.object(x) && ownerMatches(x, scope) && v.uuid(x.id) && v.counter(x.version)
  && member(['ACTIVE', 'COMPLETED', 'CANCELLED'], x.status) && date(x.startDate) && zone(x.timeZone) && date(x.recommendedEndDate) && date(x.maximumEndDate)
  && (x.closedDate === undefined || v.nullable(x.closedDate, date)) && (x.closedAt === undefined || v.nullable(x.closedAt, v.instant))
  && (x.endReason === undefined || v.nullable(x.endReason, v.name)) && (x.processedAt === undefined || v.nullable(x.processedAt, v.instant))
  && (x.returnedToGeneral === undefined || x.returnedToGeneral === false || x.returnedToGeneral === true
    && x.status === 'COMPLETED' && x.endReason === 'MANUAL_COMPLETION' && date(x.closedDate))
  && member(methods, x.currentMethod) && member(splits, x.currentSplit) && typeof x.hasActivity === 'boolean'
  && source(x.source, scope) && v.array(x.plans, savedPlan)
  && v.array(x.routines, savedRoutine) && v.array(x.performedDates, date)
  && new Set(x.performedDates).size === x.performedDates.length
  && x.performedDates.every(day => date(day) && day >= String(x.startDate) && day <= String(x.maximumEndDate))
const policy = (x: unknown): x is DeloadPolicy => v.object(x) && v.counter(x.version) && validDeloadPolicyValues(x)
const analysis = (x: Record<string, unknown>) => typeof x.enabled === 'boolean' && v.counter(x.version) && v.nullable(x.timeZone, zone)
  && member(analysisStatuses, x.calculationStatus) && fraction(x.epochInitialWeeks) && v.nullable(x.confirmedWeeks, fraction)
  && (x.displayWeeks === undefined || v.nullable(x.displayWeeks, fraction))
  && fraction(x.recommendationThreshold) && policy(x.policy)
  && BigInt(x.recommendationThreshold.numerator) === BigInt(x.policy.targetWeeks) * BigInt(x.recommendationThreshold.denominator)
  && typeof x.recommendationReady === 'boolean'
const historyPeriod = (x: unknown) => v.object(x) && v.uuid(x.id) && member(['COMPLETED', 'CANCELLED'], x.status)
  && date(x.startDate) && v.nullable(x.closedDate, date) && v.instant(x.closedAt) && zone(x.timeZone)
  && v.nullable(x.endReason, v.name) && methodSplit(x)
const root = '/api/v1/deload-periods'
const periodPath = (id: string) => root + '/' + encodeURIComponent(id)
const routinePath = (id: string, routine: string) => periodPath(id) + '/routines/' + encodeURIComponent(routine)
const planPreview = (data: Record<string, unknown>, scope: Scope, choice: Choice, presetId?: string) =>
  source(data.source, scope) && v.object(data.source) && (!presetId || data.source.presetId === presetId)
  && v.object(data.choice) && data.choice.method === choice.method && data.choice.split === choice.split && dayList(data.choice.dates)
  && v.object(data.generated) && v.array(data.generated.plans, generatedPlan) && v.array(data.generated.issues, issue)
  && v.text(data.previewToken) && /^[0-9a-f]{64}$/.test(data.previewToken)

export class DeloadApi {
  private readonly transport: WorkoutTransport
  constructor(transport: WorkoutTransport) { this.transport = transport }
  private async request<T>(scope: Scope, path: string, method: string, body: unknown, signal: AbortSignal,
    validate: (value: Record<string, unknown>) => boolean): Promise<T> {
    if (retiredWorkoutScope(scope)) throw new WorkoutApiError('REQUEST_SUPERSEDED')
    const { status, data, evidence } = await this.transport.workoutRequest(scope.userId, path, method, body, signal)
    if (signal.aborted || retiredWorkoutScope(scope)) throw new WorkoutApiError('REQUEST_SUPERSEDED')
    if (status !== 200 || !v.object(data) || !v.uuid(data.userId) || !v.counter(data.dataGeneration)) throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    if (data.userId !== scope.userId) throw new WorkoutApiError('OWNER_MISMATCH')
    if (data.dataGeneration !== scope.dataGeneration) throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409)
    if (!validate(data)) throw new WorkoutApiError('RESPONSE_INVALID', status, evidence)
    return data as T
  }
  analysis(scope: Scope, signal: AbortSignal) {
    return this.request<HomeAnalysis>(scope, '/api/v1/deload-analysis', 'GET', undefined, signal, analysis)
  }
  setting(scope: Scope, current: HomeAnalysis, enabled: boolean, timeZone: string, signal: AbortSignal) {
    return this.request<HomeAnalysis>(scope, '/api/v1/deload-analysis/settings', 'PUT',
      { dataGeneration: scope.dataGeneration, expectedVersion: current.version, enabled, timeZone }, signal, analysis)
  }
  savePolicy(scope: Scope, expectedVersion: string, values: DeloadPolicyValues, signal: AbortSignal) {
    const { targetWeeks, weightPercent, cardioTimePercent, cardioSpeedPercent } = values
    return this.request<HomeAnalysis>(scope, '/api/v1/deload-analysis/policy', 'PUT',
      { dataGeneration: scope.dataGeneration, expectedVersion, targetWeeks, weightPercent, cardioTimePercent, cardioSpeedPercent },
      signal, data => analysis(data) && policy(data.policy) && sameDeloadPolicy(data.policy, values))
  }
  eligibility(scope: Scope, signal: AbortSignal) {
    return this.request<EligibilityView>(scope, root + '/eligibility', 'GET', undefined, signal,
      data => eligibility(data.eligibility) && typeof data.activePeriod === 'boolean')
  }
  async options(scope: Scope, presetId: string | undefined, signal: AbortSignal) {
    return supportedOptions(await this.request<Options>(scope, root + '/options' + (presetId ? '?presetId=' + encodeURIComponent(presetId) : ''), 'GET', undefined, signal,
      data => v.uuid(data.sourcePresetId) && (!presetId || data.sourcePresetId === presetId) && v.counter(data.sourcePresetVersion) && v.array(data.options, optionShape)))
  }
  preview(scope: Scope, body: PreviewInput, signal: AbortSignal) {
    return this.request<Preview>(scope, root + '/preview', 'POST', body, signal, data =>
      eligibility(data.eligibility) && planPreview(data, scope, body, body.presetId))
  }
  async methodOptions(scope: Scope, current: Period, signal: AbortSignal) {
    const value = await this.request<MethodOptions>(scope, periodPath(current.id) + '/method/options', 'GET', undefined, signal, data =>
      data.periodId === current.id && data.periodVersion === current.version && data.sourcePresetId === current.source.presetId
      && data.sourcePresetVersion === current.source.presetVersion && date(data.today) && dayList(data.availableDates) && data.availableDates.every(day => day >= String(data.today)) && v.array(data.options, optionShape))
    return { ...value, options: supportedOptions(value).options }
  }
  methodPreview(scope: Scope, current: Period, choice: Choice, signal: AbortSignal) {
    return this.request<MethodPreview>(scope, periodPath(current.id) + '/method/preview', 'POST',
      { ...choice, dataGeneration: scope.dataGeneration, expectedVersion: current.version }, signal, data =>
        data.periodId === current.id && data.periodVersion === current.version && planPreview(data, scope, choice, current.source.presetId))
  }
  current(scope: Scope, signal: AbortSignal) {
    return this.request<Current>(scope, root + '/current', 'GET', undefined, signal,
      data => data.period === null || period(data.period, scope) && v.object(data.period) && data.period.status !== 'CANCELLED')
  }
  returnToGeneral(scope: Scope, id: string, signal: AbortSignal) {
    return this.request<{ period: Period }>(scope, periodPath(id) + '/return-to-general', 'PUT', { dataGeneration: scope.dataGeneration }, signal,
      data => period(data.period, scope) && v.object(data.period) && data.period.id === id && data.period.returnedToGeneral === true)
  }
  detail(scope: Scope, id: string, signal: AbortSignal) {
    return this.request<Scope & { period: Period }>(scope, periodPath(id), 'GET', undefined, signal,
      data => period(data.period, scope) && v.object(data.period) && data.period.id === id)
  }
  history(scope: Scope, offset: number, signal: AbortSignal) {
    return this.request<PeriodHistory>(scope, root + '/history?offset=' + offset, 'GET', undefined, signal, data =>
      v.array(data.periods, historyPeriod) && data.periods.length <= 50 && (data.nextOffset === null || data.nextOffset === offset + 50))
  }
  completionNotice(scope: Scope, id: string, requestId: string, signal: AbortSignal) {
    return this.request<Scope & { periodId: string; show: boolean }>(scope, periodPath(id) + '/completion-notice',
      'POST', { dataGeneration: scope.dataGeneration, requestId }, signal,
      data => data.periodId === id && typeof data.show === 'boolean')
  }
  end(scope: Scope, id: string, action: 'complete' | 'cancel', body: Change, signal: AbortSignal) {
    if (body.dataGeneration !== scope.dataGeneration) throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409)
    return this.request<Scope & { period: Period }>(scope, periodPath(id) + '/' + action, 'POST', body, signal,
      data => period(data.period, scope) && v.object(data.period) && data.period.id === id
        && data.period.status === (action === 'complete' ? 'COMPLETED' : 'CANCELLED') && date(data.period.closedDate))
  }
  start(scope: Scope, body: StartInput, signal: AbortSignal) {
    return this.writePeriod(scope, root, 'POST', body, signal)
  }
  createRoutine(scope: Scope, id: string, body: Change & DeloadRoutineInput, signal: AbortSignal) {
    return this.writePeriod(scope, periodPath(id) + '/routines', 'POST', body, signal, id)
  }
  edit(scope: Scope, id: string, routine: string, body: Change & PlanContent, signal: AbortSignal) {
    return this.writePeriod(scope, routinePath(id, routine), 'PUT', body, signal, id)
  }
  retain(scope: Scope, id: string, routine: string, body: Change & { retained: boolean }, signal: AbortSignal) {
    return this.writePeriod(scope, routinePath(id, routine) + '/retention', 'PUT', body, signal, id)
  }
  schedule(scope: Scope, id: string, body: Change & { assignments: DeloadAssignment[]; swap?: true }, signal: AbortSignal) {
    return this.writePeriod(scope, periodPath(id) + '/schedule', 'PUT', body, signal, id)
  }
  remove(scope: Scope, id: string, routine: string, body: Change, signal: AbortSignal) {
    return this.writePeriod(scope, routinePath(id, routine), 'DELETE', body, signal, id)
  }
  bulkDelete(scope: Scope, id: string, body: Change & { routines: RoutineDeleteTarget[] }, signal: AbortSignal) {
    return this.writePeriod(scope, periodPath(id) + '/routines', 'DELETE', body, signal, id)
  }
  change(scope: Scope, id: string, body: Change & Choice & { previewToken: string }, signal: AbortSignal) {
    return this.writePeriod(scope, periodPath(id) + '/method', 'PUT', body, signal, id)
  }
  sessions(scope: Scope, id: string, signal: AbortSignal) {
    return this.request<Scope & { periodId: string; sessions: Session[] }>(scope, '/api/v1/workout-sessions/deload/' + encodeURIComponent(id), 'GET', undefined,
      signal, data => data.periodId === id && v.array(data.sessions, x => v.session(x) && x.deloadPeriodId === id && ownerMatches(x, scope)))
  }
  private writePeriod(scope: Scope, path: string, method: string, body: { dataGeneration: string }, signal: AbortSignal, id?: string) {
    if (body.dataGeneration !== scope.dataGeneration) throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409)
    return this.request<Scope & { period: Period }>(scope, path, method, body, signal,
      data => period(data.period, scope) && v.object(data.period) && (!id || data.period.id === id))
  }
}
