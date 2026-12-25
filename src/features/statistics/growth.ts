import type { LoadSemantics, RegionCode, Scope } from '../workout-online/types.ts'
import type { WorkoutTransport } from '../workout-online/api.ts'
import { WorkoutApiError } from '../workout-online/api.ts'
import * as v from '../workout-online/validation.ts'

export type GrowthPeriod = '1' | '3' | '6' | 'all'
export type GrowthExercise = {
  standardExerciseId: string; name: string; aliases: string[]; regionCode: RegionCode | null; primaryMuscleName: string | null; lastApprovalAt: string | null
}
export type GrowthPoint = {
  id: string; placementId: string; routineName: string
  occurredAt: string; recordedAt: string; loadSemantics?: LoadSemantics; sessionId: string | null
} & (GrowthApproval | GrowthStart)
type GrowthApproval = { source: 'ROUTINE_EDITOR' | 'WORKOUT'; previousWeightKg: string; approvedWeightKg: string; performedWeightKg?: null }
/** The first closed workout of a placement: the weight actually lifted, before any approval. */
type GrowthStart = { source: 'FIRST_WORKOUT'; previousWeightKg: null; approvedWeightKg: null; performedWeightKg: string }
export const growthWeight = (point: GrowthPoint) => point.source === 'FIRST_WORKOUT' ? point.performedWeightKg : point.approvedWeightKg
type Envelope = Scope & { period: GrowthPeriod; range: { fromDate: string | null; toDateExclusive: string; timeZone: string } }
export type GrowthSearch = Envelope & { query: string; offset: number; exercises: GrowthExercise[]; nextOffset: number | null }
export type GrowthHistory = Envelope & { standardExerciseId: string; loadSemantics?: LoadSemantics; points: GrowthPoint[]; nextCursor: string | null }
const date = (x: unknown): x is string => typeof x === 'string' && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x
const integer = (x: unknown): x is number => Number.isInteger(x) && Number(x) >= 0 && Number(x) <= 2147483647
const kg = (x: unknown): x is string => typeof x === 'string' && /^(0|[1-9][0-9]{0,13})(\.[0-9]{0,5}[1-9])?$/.test(x)
const growthExercise = (x: unknown) => v.object(x) && v.uuid(x.standardExerciseId) && v.name(x.name) && v.array(x.aliases, v.name)
  && v.nullable(x.regionCode, v.regionCode) && v.nullable(x.primaryMuscleName, v.name) && v.nullable(x.lastApprovalAt, v.instant)
const bookmark = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_-]{1,240}$/.test(x)
export const growthPoint = (x: unknown): x is GrowthPoint => v.object(x) && v.uuid(x.id) && v.uuid(x.placementId) && v.name(x.routineName)
  && v.instant(x.occurredAt) && v.instant(x.recordedAt)
  && (x.source === 'FIRST_WORKOUT' ? kg(x.performedWeightKg) && x.previousWeightKg === null && x.approvedWeightKg === null && v.uuid(x.sessionId)
    : kg(x.previousWeightKg) && kg(x.approvedWeightKg) && x.previousWeightKg !== x.approvedWeightKg && x.performedWeightKg == null
  && (x.source === 'WORKOUT' && v.nullable(x.sessionId, v.uuid) || x.source === 'ROUTINE_EDITOR' && x.sessionId === null))
export class GrowthApi {
  private readonly transport: WorkoutTransport
  constructor(transport: WorkoutTransport) { this.transport = transport }
  private async read(scope: Scope, path: string, period: GrowthPeriod, zone: string, signal: AbortSignal, extra: Record<string, string> = {}) {
    const result = await this.transport.workoutRequest(scope.userId, '/api/v1/statistics/growth/exercises' + path + '?' + new URLSearchParams({ period, timeZone: zone, ...extra }), 'GET', undefined, signal)
    const x = result.data
    if (result.status !== 200 || !v.object(x) || !v.uuid(x.userId) || !v.counter(x.dataGeneration) || x.period !== period || !v.object(x.range) || !v.nullable(x.range.fromDate, date) || !date(x.range.toDateExclusive) || x.range.timeZone !== zone) throw new WorkoutApiError('RESPONSE_INVALID', result.status, result.evidence)
    if (x.userId !== scope.userId) throw new WorkoutApiError('OWNER_MISMATCH')
    if (x.dataGeneration !== scope.dataGeneration) throw new WorkoutApiError('DATA_GENERATION_MISMATCH', 409)
    return { x, evidence: result.evidence }
  }
  async search(scope: Scope, period: GrowthPeriod, zone: string, query: string, offset: number, signal: AbortSignal, groupCode?:string): Promise<GrowthSearch> {
    query = query.trim()
    const { x, evidence } = await this.read(scope, '', period, zone, signal, { q: query, offset: String(offset),...(groupCode&&groupCode!=='ALL'?{groupCode}:{}) })
    if (x.query !== query || x.offset !== offset || !v.nullable(x.nextOffset, integer) || x.nextOffset !== null && x.nextOffset !== offset + 50 || !v.array(x.exercises, growthExercise) || x.exercises.length > 50) throw new WorkoutApiError('RESPONSE_INVALID', evidence?.status, evidence)
    return x as GrowthSearch
  }
  async history(scope: Scope, id: string, period: GrowthPeriod, zone: string, cursor: string | null, signal: AbortSignal): Promise<GrowthHistory> {
    if (!v.uuid(id) || cursor !== null && !bookmark(cursor)) throw new WorkoutApiError('INVALID_REQUEST', 400)
    const { x, evidence } = await this.read(scope, '/' + id, period, zone, signal, cursor === null ? {} : { cursor })
    if (x.standardExerciseId !== id || x.loadSemantics !== undefined && !v.loadSemantics(x.loadSemantics) || !Array.isArray(x.points) || !x.points.every(growthPoint) || x.points.length > 100
      || new Set(x.points.map(point => point.id)).size !== x.points.length
      || !v.nullable(x.nextCursor, bookmark) || x.nextCursor !== null && (x.nextCursor === cursor || x.points.length !== 100))
      throw new WorkoutApiError('RESPONSE_INVALID', evidence?.status, evidence)
    const history = x as GrowthHistory
    if (history.loadSemantics === undefined) return history
    return { ...history, points: history.points.map(point => ({ ...point, loadSemantics: history.loadSemantics })) }
  }
}
