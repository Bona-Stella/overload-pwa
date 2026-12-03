import { roundedDurationMs } from '../../components/duration.ts'
import { actualSetWeight } from './bodyweight-load.ts'
import { cardioWheelValue } from './cardio-draft.ts'
import { actualAverageBpm, cardioMeasurementDraft, projectCardioCorrection } from './cardio-measurement.ts'
import type { CardioMeasurementDraft } from './cardio-measurement.ts'
import type { CardioCorrection, CardioResult, PerformedSet, RecordEdit, Session } from './types.ts'
import { countDraft, MAX_REPS, weightDraft } from './validation.ts'

export type CorrectionDraft = {
  initial: Session
  record: PerformedSet | CardioResult
  weight: string
  reps: string
  activeMs: number
  corrected: boolean
  measurements: CardioMeasurementDraft
  bpm: string
  autoEstimate: boolean
}

export function newCorrection(initial: Session, record: CorrectionDraft['record'], autoEstimate = false): CorrectionDraft {
  const set = 'ordinal' in record ? record : null
  const cardio = 'result' in record ? record.result : null
  return {
    initial, record, autoEstimate, weight: set ? actualSetWeight(set) : '', reps: set ? String(set.reps) : '',
    activeMs: cardio?.activeMs ?? 0, corrected: cardio?.corrected ?? false,
    measurements: cardio ? cardioMeasurementDraft(cardio) : { distance: '', speed: '' },
    bpm: cardio?.averageBpm == null ? '' : String(cardio.averageBpm),
  }
}

type RecordedCardioTime = Extract<CardioResult, { status: 'COMPLETED' }>['result']

export function automaticRestoreMs(timerMs: number) {
  if (timerMs < 500 || timerMs > 86400000) return null
  return Number(roundedDurationMs(timerMs)) * 1000
}

export function selectCorrectionTime(result: RecordedCardioTime, seconds: string) {
  if (seconds === String(roundedDurationMs(result.activeMs))) {
    return { activeMs: result.activeMs, corrected: result.corrected }
  }
  const activeMs = Number(seconds) * 1000
  return { activeMs, corrected: activeMs !== automaticRestoreMs(result.timerMs) }
}

export function correctionRequest(draft: CorrectionDraft, remove = false) {
  const { initial, record, measurements } = draft
  const body: RecordEdit = { dataGeneration: initial.dataGeneration, expectedVersion: initial.version,
    setCorrections: [], cardioCorrections: [], deletedPerformedSetIds: [], deletedCardioResultIds: [] }
  if (remove) {
    ('ordinal' in record ? body.deletedPerformedSetIds : body.deletedCardioResultIds).push(record.id)
  } else if ('ordinal' in record) {
    const weight = weightDraft(draft.weight)
    const reps = countDraft(draft.reps, MAX_REPS)
    const weightChanged = weight !== actualSetWeight(record)
    if (!weightChanged && reps === record.reps) return null
    // The additional load is the bodyweight fact being corrected; preserve the existing evaluation weight.
    const bodyweight = record.loadType === 'BODYWEIGHT'
    body.setCorrections.push({ id: record.id, weightKg: bodyweight ? record.weightKg : weight, reps,
      ...(bodyweight && weightChanged ? { bodyweightLoad: { additionalWeightKg: weight } } : {}) })
  } else if (record.status === 'COMPLETED') {
    const result = record.result
    const { activeMs } = draft
    if (!Number.isSafeInteger(activeMs) || activeMs < 1 || activeMs > 86400000
        || activeMs !== result.activeMs && activeMs % 1000 !== 0)
      throw Error('활동 시간은 1초~24시간이어야 합니다.')
    const averageBpm = actualAverageBpm(draft.bpm)
    const speed = cardioWheelValue(measurements.speed, 'actualSpeed') || null
    const incline = cardioWheelValue(measurements.incline ?? '', 'incline') || null
    const edit: CardioCorrection = { id: record.id }
    if (activeMs !== result.activeMs) edit.activeMs = activeMs
    if (draft.corrected !== result.corrected) edit.corrected = draft.corrected
    if (averageBpm !== result.averageBpm) edit.averageBpm = averageBpm
    if (measurements.distanceSource === 'manual') {
      const distanceKm = cardioWheelValue(measurements.distance, 'distance') || null
      if (distanceKm !== result.distanceKm || result.measurement?.distanceSource !== 'MANUAL') edit.distanceKm = distanceKm
    }
    const measurement: NonNullable<CardioCorrection['measurement']> = {}
    if (speed !== (result.measurement?.actualSpeedKmh ?? null)) measurement.actualSpeedKmh = speed
    if (incline !== (result.measurement?.actualInclinePercent ?? null)) measurement.actualInclinePercent = incline
    if (measurements.distanceSource !== 'manual' && (edit.activeMs !== undefined || measurement.actualSpeedKmh !== undefined)) {
      const canCalculate = result.distanceKm === null || result.measurement?.distanceSource === 'CALCULATED'
      if (canCalculate && draft.autoEstimate && speed !== null) {
        edit.distanceKm = null
        measurement.distanceSource = 'CALCULATED'
      }
    }
    if (Object.keys(measurement).length) edit.measurement = measurement
    if (Object.keys(edit).length === 1) return null
    projectCardioCorrection(result, edit)
    body.cardioCorrections.push(edit)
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
    return { ...record, result: projectCardioCorrection(record.result, edit) }
  })
  const display: Session = { ...initial, snapshot: { ...initial.snapshot, state: { ...data, performedSets, cardioResults } } }
  const preview: Session = { ...display, snapshot: { ...display.snapshot, state: { ...display.snapshot.state,
    performedSets: performedSets.filter(record => !deleted.has(record.id)),
    cardioResults: cardioResults.filter(record => !deleted.has(record.id)),
  } } }
  const changed = sets.size + cardio.size + body.deletedPerformedSetIds.length + body.deletedCardioResultIds.length > 0
  return { body, display, preview, errors, changed }
}
