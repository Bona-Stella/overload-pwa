import type { Scope } from '../workout-online/types.ts'
import type { WorkoutTransport } from '../workout-online/api.ts'
import { DeloadApi } from '../deload/api.ts'
export type { HomeAnalysis, HomeProtection } from '../deload/api.ts'

export async function readHomeProtection(transport: WorkoutTransport, scope: Scope, signal: AbortSignal) {
  const { period } = await new DeloadApi(transport).current(scope, signal)
  return { period, status: period?.returnedToGeneral ? null : period?.status ?? null, completeRest: period?.currentMethod === 'REST' }
}

export function readHomeAnalysis(transport: WorkoutTransport, scope: Scope, signal: AbortSignal) {
  return new DeloadApi(transport).analysis(scope, signal)
}
