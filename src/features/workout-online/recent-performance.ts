import type { CardioPlan, Equipment, LoadSemantics } from './types.ts'
import * as v from './validation.ts'

export type WeightLookup = Equipment & { key: string; standardExerciseId: string; sourcePlacementId: string | null }
export type CardioLookup = { key: string; standardExerciseId: string; activityId: string; kind: CardioPlan['kind'] }
type EndedSession = { sessionId: string; endedAt: string }
export type RecentPerformance = {
  key: string
  latestWeight: (EndedSession & { performedSetId: string; weightKg: string }) | null
  previousRepetitions: (EndedSession & {
    sessionExerciseId: string; sourcePlacementId: string | null; sets: { ordinal: number; reps: number }[]
  }) | null
}
export type CardioSuggestion = { distanceKm: string | null; averageBpm: number | null; actualSpeedKmh: string | null }
export type RecentCardio = { key: string; previous: CardioSuggestion | null }
export type Suggestion<T> = { status: 'ready'; value: T } | { status: 'pending' | 'failed'; value?: T }
export type Suggestions<T> = ReadonlyMap<string, Suggestion<T>>

const ended = (value: Record<string, unknown>) => v.uuid(value.sessionId) && v.instant(value.endedAt)
const repetitions = (value: unknown) => {
  if (!v.object(value) || !ended(value) || !v.uuid(value.sessionExerciseId) || !v.nullable(value.sourcePlacementId, v.uuid)) return false
  let previous = 0
  return v.array(value.sets, set => {
    if (!v.object(set) || !v.count(set.ordinal) || set.ordinal <= previous || !v.count(set.reps) || set.reps > v.MAX_REPS) return false
    previous = set.ordinal
    return true
  }) && value.sets.length > 0
}
const keysMatch = (value: unknown, requested: { key: string }[], item: (value: Record<string, unknown>) => boolean) =>
  v.object(value) && Array.isArray(value.items) && value.items.length === requested.length &&
    value.items.every((entry, index) => v.object(entry) && entry.key === requested[index].key && item(entry))

export const recentPerformanceResponse = (value: unknown, requested: WeightLookup[]) => keysMatch(value, requested, item => {
  const weight = item.latestWeight, reps = item.previousRepetitions
  if (weight === null || reps === null) return weight === null && reps === null
  return v.object(weight) && ended(weight) && v.uuid(weight.performedSetId) && v.weightKg(weight.weightKg) &&
    v.object(reps) && repetitions(reps) && reps.sessionId === weight.sessionId && reps.endedAt === weight.endedAt
})

export const recentCardioResponse = (value: unknown, requested: CardioLookup[]) => keysMatch(value, requested, item =>
  v.nullable(item.previous, value => v.object(value) && v.nullable(value.distanceKm, v.decimal) &&
    v.nullable(value.averageBpm, v.count) && v.nullable(value.actualSpeedKmh, v.decimal)))

export function suggestedWeight(suggestion?: Suggestion<RecentPerformance>, loadSemantics?: LoadSemantics | null) {
  return suggestion?.value ? suggestion.value.latestWeight?.weightKg ?? (loadSemantics === 'ASSISTANCE' ? '100' : '0') : ''
}
