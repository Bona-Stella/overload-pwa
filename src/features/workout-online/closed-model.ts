import type { CardioResult, ChangeEvents, ClosedResolution, PerformedSet, RecordEdit, Scope, Session } from './types.ts'
import { projectCardioCorrection } from './cardio-measurement.ts'
import { resolutionFact } from '../workout-local/sync-state.ts'

export type ClosedWrite = Scope & { sessionId: string; demoDeviceId?: string; requestJson: string; status: 'PENDING' | 'CONFIRMED' | 'REVIEWED'; ack?: unknown } & (
  { kind: 'records'; body: RecordEdit } | { kind: 'delete'; body: { dataGeneration: string; expectedVersion: string } } | { kind: 'approval'; body: ClosedResolution })
/** Confirm a lost online response using preserved server facts, never by raising expectedVersion. */
export function closedWriteFact(write: ClosedWrite, server: Session, changes: ChangeEvents) {
  if (write.kind === 'approval') return resolutionFact(write.body, server)
  const events = changes.events.filter(e => e.changeContext?.sessionVersion === (BigInt(write.body.expectedVersion) + 1n).toString())
  if (write.kind === 'delete') return !!server.deletedAt && events.some(e => e.recordKind === 'SESSION' && e.changeKind === 'DELETED')
  const b = write.body
  const corrected = (kind: 'SET' | 'CARDIO', id: string) => events.find(e => e.recordKind === kind && e.recordId === id && e.changeKind === 'CORRECTED')?.after
  const setsMatch = b.setCorrections.every(c => {
    const after = corrected('SET', c.id) as Partial<PerformedSet> | undefined
    return after?.weightKg === c.weightKg && after.reps === c.reps
      && (c.bodyweightLoad === undefined || after.bodyweightLoad?.additionalWeightKg === c.bodyweightLoad.additionalWeightKg)
  })
  const cardioMatches = b.cardioCorrections.every(c => {
    const event = events.find(e => e.recordKind === 'CARDIO' && e.recordId === c.id && e.changeKind === 'CORRECTED')
    type Completed = Extract<CardioResult, { status: 'COMPLETED' }>
    const before = (event?.before as Completed | undefined)?.result
    const after = (event?.after as Completed | undefined)?.result
    if (!before || !after) return false
    const expected = projectCardioCorrection(before, c)
    return after.activeMs === expected.activeMs && after.corrected === expected.corrected
      && after.timerMs === expected.timerMs && after.distanceKm === expected.distanceKm && after.averageBpm === expected.averageBpm
      && (after.measurement?.actualSpeedKmh ?? null) === (expected.measurement?.actualSpeedKmh ?? null)
      && (after.measurement?.actualInclinePercent ?? null) === (expected.measurement?.actualInclinePercent ?? null)
      && (after.measurement?.distanceSource ?? null) === (expected.measurement?.distanceSource ?? null)
  })
  const deleted = (ids: string[], kind: 'SET' | 'CARDIO') => ids.every(id => events.some(e => e.recordKind === kind && e.recordId === id && e.changeKind === 'DELETED'))
  return setsMatch && cardioMatches && deleted(b.deletedPerformedSetIds, 'SET') && deleted(b.deletedCardioResultIds, 'CARDIO')
}

export function closedPendingApprovals(server: Session) {
  const pending = server.snapshot.approvalResults.filter(r => r.status === 'PENDING')
  if (server.status === 'AUTO_CLOSED') return server.initialPlan.weightExercises.flatMap(exercise => {
    const requestIds = pending.filter(r => r.sessionExerciseId === exercise.sessionExerciseId).map(r => r.id)
    return requestIds.length ? [{ sessionExerciseId: exercise.sessionExerciseId, requestIds }] : []
  })
  return (server.completionAssessment?.pendingApprovals ?? []).filter(p => p.requestIds.every(id => pending.some(r => r.id === id)))
}
