import type { CardioResult, ChangeEvents, ClosedResolution, PerformedSet, RecordEdit, Recovery, Scope, Session } from './types.ts'
import { resolutionFact } from '../workout-local/sync-state.ts'
import { decimalDraft } from './validation.ts'

export type ClosedWrite = Scope & { sessionId: string; requestJson: string; status: 'PENDING' | 'CONFIRMED' | 'REVIEWED'; ack?: unknown } & (
  { kind: 'records'; body: RecordEdit } | { kind: 'recovery'; body: Recovery } | { kind: 'delete'; body: { dataGeneration: string; expectedVersion: string } } | { kind: 'approval'; body: ClosedResolution })
type RecordValue = PerformedSet | CardioResult
const context = (v: PerformedSet['weightContext']) => [v.kind, v.requestId]
const measurement = (r: CardioResult) => r.result?.measurement === undefined ? null : [r.result.measurement.actualSpeedKmh, r.result.measurement.distanceSource]
export function sameRecord(a: RecordValue, b: RecordValue, claim?: PerformedSet['weightContext']) {
  if ('ordinal' in a && 'ordinal' in b) return JSON.stringify([a.id, a.sessionExerciseId, a.ordinal, decimalDraft(a.weightKg), a.reps, Date.parse(a.completedAt), context(a.weightContext), a.manufacturerId, a.loadType, a.bodyweightLoad ?? null])
    === JSON.stringify([b.id, b.sessionExerciseId, b.ordinal, decimalDraft(b.weightKg), b.reps, Date.parse(b.completedAt), context(claim ?? b.weightContext), b.manufacturerId, b.loadType, b.bodyweightLoad ?? null])
  if ('status' in a && 'status' in b) return JSON.stringify([a.id, a.sessionActivityId, a.status, a.startedAt && Date.parse(a.startedAt), Date.parse(a.occurredAt), a.result && [a.result.timerMs, a.result.activeMs, a.result.corrected, a.result.distanceKm, a.result.averageBpm, measurement(a)]])
    === JSON.stringify([b.id, b.sessionActivityId, b.status, b.startedAt && Date.parse(b.startedAt), Date.parse(b.occurredAt), b.result && [b.result.timerMs, b.result.activeMs, b.result.corrected, b.result.distanceKm, b.result.averageBpm, measurement(b)]])
  return false
}
/** Confirm a lost online response using preserved server facts, never by raising expectedVersion. */
export function closedWriteFact(write: ClosedWrite, server: Session, changes: ChangeEvents) {
  if (write.kind === 'approval') return resolutionFact(write.body, server)
  const events = changes.events.filter(e => e.changeContext?.sessionVersion === (BigInt(write.body.expectedVersion) + 1n).toString())
  if (write.kind === 'delete') return !!server.deletedAt && events.some(e => e.recordKind === 'SESSION' && e.changeKind === 'DELETED')
  if (write.kind === 'recovery') return [...write.body.performedSets, ...write.body.cardioResults].every(record => {
    const event = events.find(e => e.recordId === record.id && e.changeKind === 'RECOVERED')
    if (event?.after) return sameRecord(record, event.after as RecordValue, event.changeContext?.claimedWeightContext as PerformedSet['weightContext'] | undefined)
    const current = [...server.snapshot.state.performedSets, ...server.snapshot.state.cardioResults].find(x => x.id === record.id)
    return !!current && sameRecord(record, current) // Already present needs no new write or resurrection.
  })
  const b = write.body
  const corrected = (kind: 'SET' | 'CARDIO', id: string) => events.find(e => e.recordKind === kind && e.recordId === id && e.changeKind === 'CORRECTED')?.after
  const setsMatch = b.setCorrections.every(c => {
    const after = corrected('SET', c.id) as Partial<PerformedSet> | undefined
    return after?.weightKg === c.weightKg && after.reps === c.reps
      && (c.bodyweightLoad === undefined || after.bodyweightLoad?.additionalWeightKg === c.bodyweightLoad.additionalWeightKg)
  })
  const cardioMatches = b.cardioCorrections.every(c => {
    const result = (corrected('CARDIO', c.id) as Extract<CardioResult, { status: 'COMPLETED' }> | undefined)?.result
    return result?.activeMs === c.activeMs && result.corrected === c.corrected && result.distanceKm === c.distanceKm && result.averageBpm === c.averageBpm
      && (c.measurement === undefined || result.measurement?.actualSpeedKmh === c.measurement.actualSpeedKmh
        && result.measurement?.distanceSource === c.measurement.distanceSource)
  })
  const deleted = (ids: string[], kind: 'SET' | 'CARDIO') => ids.every(id => events.some(e => e.recordKind === kind && e.recordId === id && e.changeKind === 'DELETED'))
  return setsMatch && cardioMatches && deleted(b.deletedPerformedSetIds, 'SET') && deleted(b.deletedCardioResultIds, 'CARDIO')
}
