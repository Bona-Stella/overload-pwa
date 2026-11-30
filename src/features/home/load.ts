import { WorkoutApiError } from '../workout-online/api.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { Routine, RoutineSummary, Scope, ClosedSummary } from '../workout-online/types.ts'
import type { Overview } from '../statistics/api.ts'
import type { Assignment } from '../statistics/weekly-schedule.ts'

export type HomeWeek = { overview: Overview }
export type HomeData = HomeWeek & {
  summaries: RoutineSummary[]
  schedule: { version: string; assignments: Assignment[] }
  routines: Map<string, Routine>
  recentRows: ClosedSummary[]
}

export function routineDetailKey(scope: Scope, id: string, version: string) {
  return [scope.userId, scope.dataGeneration, id, version].join(':')
}

export async function readSelectedRoutine(scope: Scope, api: Pick<WorkoutApi, 'routine'>, id: string, version: string,
  signal: AbortSignal) {
  const detail = await api.routine(scope, id, signal)
  signal.throwIfAborted()
  if (detail.version !== version) throw new WorkoutApiError('ROUTINE_VERSION_CONFLICT', 409)
  return detail
}

export function boundaryError(error: unknown) {
  return error instanceof Error && 'code' in error && ['OWNER_MISMATCH', 'DATA_GENERATION_MISMATCH', 'AUTHENTICATION_REQUIRED', 'SESSION_CHANGED'].includes(String(error.code))
}

export function readAccessDenied(error: unknown) {
  return !!error && typeof error === 'object' && 'status' in error && (error.status === 401 || error.status === 403)
}
