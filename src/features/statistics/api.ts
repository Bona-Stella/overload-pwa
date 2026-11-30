import type { WorkoutTransport } from '../workout-online/api.ts'
import { WorkoutApiError } from '../workout-online/api.ts'
import type { Equipment, RegionCode, Scope } from '../workout-online/types.ts'
import * as v from '../workout-online/validation.ts'
import { GrowthApi } from './growth.ts'

export type WeightStats = { plannedSets: string; completedSets: string; reps: string; volumeLoadKg: string | null; setsWithoutVolume: string }
export type Statistics = Scope & { fromDate: string; toDateExclusive: string; planCoverage: 'FULL_SCHEDULE_HISTORY' | 'PARTIAL_SCHEDULE_HISTORY'; plannedWorkoutDays: number | null; routineAchievementPercent: string | null;
  summary: WeightStats; cardioActiveMs: string; unmappedCompletedSets: string;
  officialWorkoutMs: string | null; sessionsWithoutCompleteTiming: string;
  days: { date: string; weights: WeightStats; cardioActiveMs: string }[];
  exercises: { standardExerciseId: string; name: string; weights: WeightStats }[];
  muscles: { id: string; name: string; groupCode: string; role: 'PRIMARY' | 'SECONDARY'; weights: WeightStats; contributionSets: string }[];
  groupActuals: { groupCode: string; completedSets: string }[];
  groups: { groupCode: string; role: 'PRIMARY' | 'SECONDARY'; weights: WeightStats }[];
  cardio: { kind: string; name: string; activeMs: string; distanceKm: string | null; recordsWithoutDistance: string }[];
  recentSessions: { id: string; routineName: string; workoutDate: string; startedAt: string; status: 'FINISHED' | 'AUTO_CLOSED' }[] }
export type Period = { fromDate: string; toDateExclusive: string }
export type PerformedExercise = Equipment & {
  key: string; kind: 'WEIGHT' | 'CARDIO'; standardExerciseId: string | null; name: string; aliases: string[];
  cardioActivityId: string | null; regionCode: RegionCode | null; hasMuscleInfo: boolean; lastPerformedAt: string
}
export type PerformedQuery = {
  period?: Period; kind?: 'ALL' | PerformedExercise['kind']; groupBy?: 'EXERCISE' | 'COMBINATION';
  q?: string; regionCode?: RegionCode; limit?: number; cursor?: string
}
type PerformedPage = Scope & { range: { fromDate: string | null; toDateExclusive: string | null }; items: PerformedExercise[]; nextCursor: string | null }
export type TrendSelection = { dimension: 'ALL'; target?: never }
  | { dimension: 'EXERCISE' | 'MUSCLE'; target: string }
  | { dimension: 'REGION'; target: RegionCode }
  | { dimension: 'FRONT_BACK'; target: 'FRONT' | 'BACK' }
  | { dimension: 'PPL'; target: 'PUSH' | 'PULL' | 'LEGS' }
type TrendTotal = { completedSets: string; volumeKg: string | null }
export type ActivityTrend = Scope & { range: Period; dimension: TrendSelection['dimension']; target: string | null; days: (TrendTotal & { date: string })[]; totals: TrendTotal }
export type PlannedDay = { date: string; status: 'UNKNOWN' | 'BEFORE_REGISTRATION' | 'REST' | 'PLANNED' | 'UNVERIFIABLE' | 'PENDING'; scheduleVersion: string | null;
  plan: import('../workout-online/types.ts').Routine | null; plannedExercises: number | null; completedExercises: number | null; effectiveDay: string | null; selectedSessionId: string | null; reviewStatus: string | null; reviewRevision: string | null;
  displayStatus: import('../workout-online/types.ts').AchievementStatus | 'REST' | 'PENDING' | 'MISSED' | 'SCHEDULED'
  officialFraction: { numerator: string; denominator: string } | null }
export type CardioTotal = { kind: string; activeMs: string; distanceKm: string | null; manualDistanceKm: string | null; calculatedDistanceKm: string | null; unknownSourceDistanceKm: string | null; manualRecords: string; calculatedRecords: string; unknownSourceRecords: string; recordsWithoutDistance: string }
export type Overview = { statistics: Statistics; effectiveWorkoutDays: string | null; unknownPlanDays: number; unverifiableDays: number; plannedDays: PlannedDay[]; cardioByKind: CardioTotal[] }
const nonnegative = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 2147483647
const fraction = (x: unknown, maximum: number): x is string => typeof x === 'string' && /^(0|[1-9][0-9]*)(\.[0-9]{0,11}[1-9])?$/.test(x) && Number(x) <= maximum
export const date = (x: unknown): x is string => typeof x === 'string' && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(x)
  && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x
const decimal = (x: unknown): x is string => typeof x === 'string' && /^(0|[1-9][0-9]*)(\.[0-9]{0,5}[1-9])?$/.test(x)
export const weightStats = (x: unknown): x is WeightStats => v.object(x) && v.counter(x.plannedSets) && v.counter(x.completedSets) && v.counter(x.reps)
  && v.nullable(x.volumeLoadKg, decimal) && v.counter(x.setsWithoutVolume) && BigInt(x.setsWithoutVolume) <= BigInt(x.completedSets)
const group = v.regionCode
const cursor = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{1,240}$/.test(x)
const candidate = (x: unknown): x is PerformedExercise => v.object(x) && typeof x.key === 'string' && /^[a-f0-9]{64}$/.test(x.key)
  && (x.kind === 'WEIGHT' || x.kind === 'CARDIO') && v.nullable(x.standardExerciseId, v.uuid) && v.name(x.name) && v.array(x.aliases, v.name)
  && v.equipment(x) && v.nullable(x.cardioActivityId, v.uuid) && v.nullable(x.regionCode, group) && typeof x.hasMuscleInfo === 'boolean' && v.instant(x.lastPerformedAt)
const trendTotal = (x: unknown): x is TrendTotal => v.object(x) && v.counter(x.completedSets) && v.nullable(x.volumeKg, decimal)
const trendDay = (x: unknown): x is ActivityTrend['days'][number] => v.object(x) && date(x.date) && trendTotal(x)
const sameRange = (range: unknown, period?: Period) => v.object(range) && range.fromDate === (period?.fromDate ?? null) && range.toDateExclusive === (period?.toDateExclusive ?? null)
const role = (x: unknown) => x === 'PRIMARY' || x === 'SECONDARY'
const contributionSets = (value: unknown, completed: string, role: 'PRIMARY' | 'SECONDARY') => {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)\.[05]$/.test(value)) return false
  const [whole, half] = value.split('.')
  return BigInt(whole) * 2n + (half === '5' ? 1n : 0n) === BigInt(completed) * (role === 'PRIMARY' ? 2n : 1n)
}
function facts(x: unknown): x is Statistics {
  return v.object(x) && v.uuid(x.userId) && v.counter(x.dataGeneration) && date(x.fromDate) && date(x.toDateExclusive)
    && weightStats(x.summary) && v.counter(x.cardioActiveMs) && v.counter(x.unmappedCompletedSets)
    && v.nullable(x.officialWorkoutMs, v.counter) && v.counter(x.sessionsWithoutCompleteTiming)
    && v.array(x.days, d => v.object(d) && date(d.date) && weightStats(d.weights) && v.counter(d.cardioActiveMs))
    && v.array(x.exercises, e => v.object(e) && v.uuid(e.standardExerciseId) && v.name(e.name) && weightStats(e.weights))
    && v.array(x.muscles, m => v.object(m) && v.uuid(m.id) && v.name(m.name) && group(m.groupCode) && role(m.role) && weightStats(m.weights)
      && contributionSets(m.contributionSets, m.weights.completedSets, m.role))
    && v.array(x.groupActuals, g => v.object(g) && group(g.groupCode) && v.counter(g.completedSets))
    && v.array(x.groups, g => v.object(g) && group(g.groupCode) && role(g.role) && weightStats(g.weights))
    && v.array(x.cardio, c => v.object(c) && v.name(c.kind) && v.name(c.name) && v.counter(c.activeMs) && v.nullable(c.distanceKm, decimal) && v.counter(c.recordsWithoutDistance))
    && v.array(x.recentSessions, s => v.object(s) && v.uuid(s.id) && v.name(s.routineName) && date(s.workoutDate) && v.instant(s.startedAt) && ['FINISHED', 'AUTO_CLOSED'].includes(String(s.status)))
}
export function overview(x: unknown): x is Overview {
  return v.object(x) && facts(x.statistics) && ['FULL_SCHEDULE_HISTORY', 'PARTIAL_SCHEDULE_HISTORY'].includes(x.statistics.planCoverage)
    && v.nullable(x.statistics.plannedWorkoutDays, n => nonnegative(n) && n <= 366)
    && v.nullable(x.statistics.routineAchievementPercent, n => fraction(n, 100))
    && v.nullable(x.effectiveWorkoutDays, n => fraction(n, 366)) && nonnegative(x.unknownPlanDays) && x.unknownPlanDays <= 366
    && nonnegative(x.unverifiableDays) && x.unverifiableDays <= 366
    && (x.unknownPlanDays === 0 ? x.statistics.planCoverage === 'FULL_SCHEDULE_HISTORY' : x.statistics.planCoverage === 'PARTIAL_SCHEDULE_HISTORY' && x.statistics.plannedWorkoutDays === null && x.statistics.routineAchievementPercent === null && x.effectiveWorkoutDays === null)
    && (x.unverifiableDays === 0 || x.statistics.routineAchievementPercent === null && x.effectiveWorkoutDays === null)
    && v.array(x.cardioByKind, c => v.object(c) && v.name(c.kind) && v.counter(c.activeMs) && v.nullable(c.distanceKm, decimal) && v.nullable(c.manualDistanceKm, decimal) && v.nullable(c.calculatedDistanceKm, decimal) && v.nullable(c.unknownSourceDistanceKm, decimal) && v.counter(c.manualRecords) && v.counter(c.calculatedRecords) && v.counter(c.unknownSourceRecords) && v.counter(c.recordsWithoutDistance))
    && v.array(x.plannedDays, d => v.object(d) && date(d.date) && ['UNKNOWN', 'BEFORE_REGISTRATION', 'REST', 'PLANNED', 'UNVERIFIABLE', 'PENDING'].includes(String(d.status)) && v.nullable(d.scheduleVersion, v.counter)
      && v.nullable(d.plan, v.routine) && v.nullable(d.plannedExercises, nonnegative) && v.nullable(d.completedExercises, nonnegative) && v.nullable(d.effectiveDay, n => fraction(n, 1)) && v.nullable(d.selectedSessionId, v.uuid) && v.nullable(d.reviewStatus, s => typeof s === 'string' && ['PENDING','PENDING_ACTIVE','UNKNOWN','MISSED','PERFORMED','EMPTY'].includes(s)) && v.nullable(d.reviewRevision, v.counter)
      && (v.achievementStatus(d.displayStatus) || ['REST','PENDING','MISSED','SCHEDULED'].includes(String(d.displayStatus)))
      && v.nullable(d.officialFraction, f => v.object(f) && v.counter(f.numerator) && v.counter(f.denominator) && f.denominator !== '0'))
}
export class StatisticsApi {
  private readonly transport: WorkoutTransport
  readonly growth: GrowthApi
  constructor(transport: WorkoutTransport) { this.transport = transport; this.growth = new GrowthApi(transport) }
  private async activity(scope: Scope, path: string, params: URLSearchParams, signal: AbortSignal) {
    if (!v.uuid(scope.userId) || !v.counter(scope.dataGeneration)) throw new WorkoutApiError('INVALID_REQUEST', 400)
    const result = await this.transport.workoutRequest(scope.userId, '/api/v1/statistics/' + path + '?' + params, 'GET', undefined, signal)
    const data = result.data
    if (result.status !== 200 || !v.object(data) || !v.uuid(data.userId) || !v.counter(data.dataGeneration)) throw new WorkoutApiError('RESPONSE_INVALID', result.status)
    if (data.userId !== scope.userId) throw new WorkoutApiError('OWNER_MISMATCH')
    if (data.dataGeneration !== scope.dataGeneration) throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409)
    return data
  }
  async performedExercises(scope: Scope, query: PerformedQuery, signal: AbortSignal): Promise<PerformedPage> {
    const { period, ...filters } = query
    const params = new URLSearchParams(period)
    for (const [key, value] of Object.entries(filters)) if (value !== undefined) params.set(key, String(value))
    const data = await this.activity(scope, 'performed-exercises', params, signal)
    if (!sameRange(data.range, period) || !Array.isArray(data.items) || !data.items.every(candidate) || data.items.length > (query.limit ?? 20)
      || !v.nullable(data.nextCursor, cursor) || data.nextCursor !== null && data.nextCursor === query.cursor
      || new Set(data.items.map(row => row.key)).size !== data.items.length) throw new WorkoutApiError('RESPONSE_INVALID')
    return data as PerformedPage
  }
  async trend(scope: Scope, period: Period, selection: TrendSelection, signal: AbortSignal): Promise<ActivityTrend> {
    const params = new URLSearchParams({ ...period, dimension: selection.dimension })
    if (selection.target) params.set('target', selection.target)
    const data = await this.activity(scope, 'trend', params, signal)
    const start = Date.parse(period.fromDate)
    const dayMs = 86_400_000
    if (!sameRange(data.range, period) || data.dimension !== selection.dimension || data.target !== (selection.target ?? null)
      || !trendTotal(data.totals) || !Array.isArray(data.days) || !data.days.every(trendDay)
      || data.days.length !== (Date.parse(period.toDateExclusive) - start) / dayMs
      || data.days.some((day, index) => Date.parse(day.date) !== start + index * dayMs)) throw new WorkoutApiError('RESPONSE_INVALID')
    return data as ActivityTrend
  }
  async overview(scope: Scope, period: Period, signal: AbortSignal): Promise<Overview> {
    if (!v.uuid(scope.userId) || !v.counter(scope.dataGeneration) || !date(period.fromDate) || !date(period.toDateExclusive)) throw new WorkoutApiError('INVALID_REQUEST', 400)
    const result = await this.transport.workoutRequest(scope.userId, '/api/v1/statistics/overview?' + new URLSearchParams(period), 'GET', undefined, signal)
    if (result.status !== 200 || !overview(result.data)) throw new WorkoutApiError('RESPONSE_INVALID', result.status)
    const data = result.data.statistics
    if (data.userId !== scope.userId) throw new WorkoutApiError('OWNER_MISMATCH')
    if (data.dataGeneration !== scope.dataGeneration) throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409)
    if (data.fromDate !== period.fromDate || data.toDateExclusive !== period.toDateExclusive) throw new WorkoutApiError('RESPONSE_INVALID')
    return result.data
  }
}

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function periodFor(now: Date, mode: 'week' | 'month', offset: number): Period {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (mode === 'week') start.setDate(start.getDate() - (start.getDay() + 6) % 7 + offset * 7)
  else { start.setDate(1); start.setMonth(start.getMonth() + offset) }
  const end = new Date(start)
  if (mode === 'week') end.setDate(end.getDate() + 7); else end.setMonth(end.getMonth() + 1)
  return { fromDate: localDate(start), toDateExclusive: localDate(end) }
}
