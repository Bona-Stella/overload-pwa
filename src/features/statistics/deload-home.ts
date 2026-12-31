import type { Scope } from '../workout-online/types.ts'
import type { WorkoutTransport } from '../workout-online/api.ts'
import { DeloadApi, type HomeAnalysis } from '../deload/api.ts'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { deviceTimeZone } from './weekly-schedule.ts'
export type { HomeAnalysis, HomeProtection } from '../deload/api.ts'

export async function readHomeProtection(transport: WorkoutTransport, scope: Scope, signal: AbortSignal) {
  const { period } = await new DeloadApi(transport).current(scope, signal)
  return { period, status: period?.returnedToGeneral ? null : period?.status ?? null }
}

export function readHomeAnalysis(transport: WorkoutTransport, scope: Scope, signal: AbortSignal) {
  return new DeloadApi(transport).analysis(scope, signal)
}

export async function initializeAnalysisTimeZone(transport: WorkoutTransport, scope: Scope, analysis: HomeAnalysis,
  scheduleZone: string | null, signal: AbortSignal) {
  if (analysis.timeZone !== null) return analysis
  const zone = scheduleZone ?? deviceTimeZone()
  if (!zone) return analysis
  const api = new DeloadApi(transport)
  try {
    return await readWithDeadline(signal, writeSignal => api.setting(scope, analysis, analysis.enabled, zone, writeSignal))
  } catch (error) {
    signal.throwIfAborted()
    if (boundaryError(error) || readAccessDenied(error) || (error as { code?: string })?.code === 'REQUEST_SUPERSEDED') throw error
    // A concurrent write or a lost acknowledgement can leave a valid, newer setting on the server.
    // Reconcile once and let reconnect or an explicit refresh start any further attempt.
    return readWithDeadline(signal, readSignal => api.analysis(scope, readSignal))
  }
}
