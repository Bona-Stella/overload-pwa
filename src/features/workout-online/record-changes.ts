import { averageBpmEnabled } from "./average-bpm.ts"
import type { ChangeEvents, Session } from './types.ts'
import { counter, decimal, object } from './validation.ts'

export type RecordChange = ChangeEvents['events'][number]
export type RecordField = 'weight' | 'additional' | 'reps' | 'time' | 'distance' | 'speed' | 'incline' | 'bpm' | 'distanceSource'
type RecordedValues = Partial<Record<RecordField, string | number | null>>
const fields: RecordField[] = ['weight', 'additional', 'reps', 'time', 'distance', 'speed', 'incline', ...(averageBpmEnabled ? ['bpm' as const] : []), 'distanceSource']

const measuredDecimal = (value: unknown) => value === null || decimal(value) ? value : undefined
const measuredInteger = (value: unknown) => value === null || typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined

export function recordValues(kind: RecordChange['recordKind'], value: unknown): RecordedValues {
  if (!object(value)) return {}
  if (kind === 'SET') {
    const bodyweight = value.loadType === 'BODYWEIGHT'
    return {
      weight: bodyweight ? undefined : measuredDecimal(value.weightKg),
      additional: bodyweight ? object(value.bodyweightLoad) ? measuredDecimal(value.bodyweightLoad.additionalWeightKg) : null : undefined,
      reps: measuredInteger(value.reps),
    }
  }
  if (kind !== 'CARDIO' || !object(value.result)) return {}
  const result = value.result
  return {
    time: measuredInteger(result.activeMs),
    distance: measuredDecimal(result.distanceKm),
    speed: object(result.measurement) ? measuredDecimal(result.measurement.actualSpeedKmh) : null,
    incline: object(result.measurement) ? measuredDecimal(result.measurement.actualInclinePercent) ?? null : null,
    bpm: averageBpmEnabled ? measuredInteger(result.averageBpm) : null,
    distanceSource: object(result.measurement) && typeof result.measurement.distanceSource === 'string'
      ? result.measurement.distanceSource : null,
  }
}

export function changedFields(event: RecordChange) {
  const before = recordValues(event.recordKind, event.before)
  const after = recordValues(event.recordKind, event.after)
  return fields.flatMap(field => {
    const previous = before[field], current = after[field]
    return previous !== undefined && current !== undefined && previous !== current
      ? [{ field, previous, current }]
      : []
  })
}

function byEventTime(a: RecordChange, b: RecordChange) {
  // The API can return microseconds and can omit zero fractions.
  const key = (value: string) => value.replace(/(?:\.(\d+))?Z$/, (_, fraction = '') => '.' + fraction.padEnd(6, '0') + 'Z')
  return key(a.recordedAt).localeCompare(key(b.recordedAt)) || a.id.localeCompare(b.id)
}

export function recordChangeGroups(events: RecordChange[]) {
  const groups = new Map<string, RecordChange[]>()
  for (const event of [...events].sort((a, b) => byEventTime(b, a))) {
    if (event.recordKind === 'SESSION') continue
    const version = event.changeContext?.sessionVersion
    // Closed-session writes increase the session version once for all their audit rows.
    const key = counter(version) ? 'version-' + version : event.id
    const group = groups.get(key)
    if (group) group.push(event)
    else groups.set(key, [event])
  }
  return [...groups].map(([id, entries]) => ({ id, entries, recordedAt: entries[0].recordedAt }))
}

export function correctedRecordFields(server: Session, events: RecordChange[], preview = server) {
  const saved = new Map([...server.snapshot.state.performedSets, ...server.snapshot.state.cardioResults].map(record => [record.id, record]))
  const byRecord = new Map<string, RecordChange[]>()
  for (const event of events) {
    if (event.changeKind !== 'CORRECTED' || event.recordKind === 'SESSION') continue
    const list = byRecord.get(event.recordId)
    if (list) list.push(event)
    else byRecord.set(event.recordId, [event])
  }
  const marks = new Map<string, Set<RecordField>>()
  const mark = (kind: 'SET' | 'CARDIO', record: Session['snapshot']['state']['performedSets'][number] | Session['snapshot']['state']['cardioResults'][number]) => {
    const history = byRecord.get(record.id)?.filter(event => event.recordKind === kind)
    history?.sort((a, b) => {
      const first = a.changeContext?.sessionVersion, second = b.changeContext?.sessionVersion
      if (counter(first) && counter(second)) return first.length - second.length || first.localeCompare(second) || byEventTime(a, b)
      // Context-free events come from the active snapshot path before closed corrections.
      return Number(counter(first)) - Number(counter(second)) || byEventTime(a, b)
    })
    const current = recordValues(kind, record)
    const confirmed = recordValues(kind, saved.get(record.id))
    const original = history?.length ? recordValues(kind, history[0].before) : confirmed
    const latest = history?.length ? recordValues(kind, history[history.length - 1].after) : confirmed
    const corrected = new Set(fields.filter(field => {
      if (field === 'time' && 'result' in record && !record.result?.corrected) return false
      if (field === 'distance' && 'result' in record && record.result?.measurement?.distanceSource === 'CALCULATED') return false
      return current[field] != null && original[field] !== undefined && original[field] !== current[field] && (latest[field] === confirmed[field] || confirmed[field] !== current[field])
    }))
    if (corrected.size) marks.set(record.id, corrected)
  }
  for (const set of preview.snapshot.state.performedSets) mark('SET', set)
  for (const cardio of preview.snapshot.state.cardioResults) mark('CARDIO', cardio)
  return marks
}
