import { additionalLoadInput } from './bodyweight-load.ts'
import { actualAverageBpm, cardioMeasurementDraft, measuredCardio } from './cardio-measurement.ts'
import type { CardioMeasurementDraft } from './cardio-measurement.ts'
import type { CardioResult, PerformedSet, RecordEdit, Session } from './types.ts'
import { countDraft, MAX_REPS, weightDraft } from './validation.ts'

export type CorrectionDraft = {
  initial: Session
  record: PerformedSet | CardioResult
  weight: string
  reps: string
  additional: string
  seconds: string
  corrected: boolean
  measurements: CardioMeasurementDraft
  bpm: string
}

export function newCorrection(initial: Session, record: CorrectionDraft['record']): CorrectionDraft {
  const set = 'ordinal' in record ? record : null
  const cardio = 'result' in record ? record.result : null
  return {
    initial, record, weight: set?.weightKg ?? '', reps: set ? String(set.reps) : '',
    additional: set?.bodyweightLoad?.additionalWeightKg ?? '',
    seconds: cardio ? String(cardio.activeMs / 1000) : '', corrected: cardio?.corrected ?? false,
    measurements: cardio ? cardioMeasurementDraft(cardio) : { distance: '', speed: '' },
    bpm: cardio?.averageBpm == null ? '' : String(cardio.averageBpm),
  }
}

export function correctionRequest(draft: CorrectionDraft, remove = false) {
  const { initial, record, measurements } = draft
  const body: RecordEdit = { dataGeneration: initial.dataGeneration, expectedVersion: initial.version,
    setCorrections: [], cardioCorrections: [], deletedPerformedSetIds: [], deletedCardioResultIds: [] }
  if (remove) {
    ('ordinal' in record ? body.deletedPerformedSetIds : body.deletedCardioResultIds).push(record.id)
  } else if ('ordinal' in record) {
    const weightKg = weightDraft(draft.weight)
    const reps = countDraft(draft.reps, MAX_REPS)
    const additional = record.loadType === 'BODYWEIGHT' ? additionalLoadInput(draft.additional) : undefined
    const changedLoad = additional && additional.additionalWeightKg !== (record.bodyweightLoad?.additionalWeightKg ?? null)
    if (weightKg === record.weightKg && reps === record.reps && !changedLoad) return null
    body.setCorrections.push({ id: record.id, weightKg, reps, ...(changedLoad ? { bodyweightLoad: additional } : {}) })
  } else if (record.status === 'COMPLETED') {
    const result = record.result
    const activeMs = draft.corrected ? Math.round(Number(draft.seconds) * 1000) : result.timerMs
    if (!/^\d{1,5}(\.\d{1,3})?$/.test(draft.seconds) || !Number.isSafeInteger(activeMs) || activeMs < 1 || activeMs > 86400000)
      throw Error('활동 시간은 0.001초~24시간이어야 합니다.')
    const averageBpm = actualAverageBpm(draft.bpm)
    const { distanceKm, measurement } = measuredCardio(measurements.speed, measurements.distanceSource === 'derived' ? '' : measurements.distance,
      activeMs, measurements.distanceSource === 'stored')
    const measurementChanged = measurement.actualSpeedKmh !== (result.measurement?.actualSpeedKmh ?? null)
      || measurement.distanceSource !== (result.measurement?.distanceSource ?? null)
    if (activeMs === result.activeMs && draft.corrected === result.corrected && averageBpm === result.averageBpm
      && distanceKm === result.distanceKm && !measurementChanged) return null
    body.cardioCorrections.push({ id: record.id, activeMs, corrected: draft.corrected, distanceKm, averageBpm,
      ...(result.measurement !== undefined || measurementChanged ? { measurement } : {}) })
  } else return null
  return body
}

export function correctionInput(draft: CorrectionDraft | null) {
  try { return { body: draft ? correctionRequest(draft) : null, error: null } }
  catch (error) { return { body: null, error: error instanceof Error ? error.message : '입력을 확인해 주세요.' } }
}

/** Project the draft separately from confirmed facts and build one versioned request. */
export function batchCorrection(initial: Session, drafts: ReadonlyMap<string, CorrectionDraft>, deleted: ReadonlySet<string>) {
  const body: RecordEdit = { dataGeneration: initial.dataGeneration, expectedVersion: initial.version,
    setCorrections: [], cardioCorrections: [], deletedPerformedSetIds: [], deletedCardioResultIds: [] }
  const data = initial.snapshot.state
  const errors = new Map<string, string>()
  const sets = new Map<string, RecordEdit['setCorrections'][number]>()
  const cardio = new Map<string, RecordEdit['cardioCorrections'][number]>()
  for (const [id, draft] of drafts) {
    const input = correctionInput(draft)
    if (input.error && !deleted.has(id)) errors.set(id, input.error)
    const set = input.body?.setCorrections[0]
    const activity = input.body?.cardioCorrections[0]
    if (set) sets.set(id, set)
    if (activity) cardio.set(id, activity)
  }
  body.setCorrections = [...sets.values()].filter(value => !deleted.has(value.id))
  body.cardioCorrections = [...cardio.values()].filter(value => !deleted.has(value.id))
  const performedSets = data.performedSets.map(record => {
    if (deleted.has(record.id)) body.deletedPerformedSetIds.push(record.id)
    const edit = sets.get(record.id)
    return edit ? { ...record, ...edit } : record
  })
  const cardioResults = data.cardioResults.map(record => {
    if (deleted.has(record.id)) body.deletedCardioResultIds.push(record.id)
    const edit = cardio.get(record.id)
    if (!edit || record.status !== 'COMPLETED') return record
    const { id, ...result } = edit
    return { ...record, id, result: { ...record.result, ...result } }
  })
  const display: Session = { ...initial, snapshot: { ...initial.snapshot, state: { ...data, performedSets, cardioResults } } }
  const preview: Session = { ...display, snapshot: { ...display.snapshot, state: { ...display.snapshot.state,
    performedSets: performedSets.filter(record => !deleted.has(record.id)),
    cardioResults: cardioResults.filter(record => !deleted.has(record.id)),
  } } }
  const changed = sets.size + cardio.size + body.deletedPerformedSetIds.length + body.deletedCardioResultIds.length > 0
  return { body, display, preview, errors, changed }
}
