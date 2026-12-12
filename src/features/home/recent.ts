import type { WorkoutApi } from '../workout-online/api.ts'
import type { Scope } from '../workout-online/types.ts'

export async function loadRecent(api: WorkoutApi, scope: Scope, signal: AbortSignal, sessionScope?: 'GENERAL') {
  const page = await api.closed(scope, { view: 'RECENT_PERFORMED', limit: 3, ...(sessionScope && { sessionScope }) }, signal)
  return page.sessions
}
