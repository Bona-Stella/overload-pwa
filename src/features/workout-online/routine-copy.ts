import { activeCardio, activeWeights } from '../home/model.ts'
import { cardioPlan, draftCardio } from './cardio-draft.ts'
import type { CardioDraft } from './cardio-draft.ts'
import { newWeights, savedWeightDraft } from './routine-weights.ts'
import type { WeightDraft } from './routine-weights.ts'
import type { CardioActivity, CreateRoutine, Manufacturer, Routine, StandardExercise } from './types.ts'

export type RoutineCopy = { name: string; tag: Routine['tag']; weights: WeightDraft[]; cardio: CardioDraft[]; omitted: number }
/** A copy saved from a card stays under its original until the list is shown again. */
export type PlacedCopy = { id: string; after: string }

export function copyName(name: string, existing: readonly string[]) {
  const base = name.replace(/ 복사본(?: \d+)?$/, '') + ' 복사본'
  if (!existing.includes(base)) return base
  let number = 2
  while (existing.includes(`${base} ${number}`)) number++
  return `${base} ${number}`
}

/** A new routine that starts at the approved weights. The server accepts only exercises and manufacturers in the current catalog. */
export function copyRoutine(routine: Routine, { names, exercises, manufacturers, activities, newId }: {
  names: readonly string[]; exercises: readonly StandardExercise[]; manufacturers: readonly Manufacturer[]
  /** Null while the cardio choices are unknown. The server then decides. */
  activities: readonly CardioActivity[] | null; newId: () => string
}): RoutineCopy {
  const placedWeights = activeWeights(routine), placedCardio = activeCardio(routine)
  const weights = placedWeights
    .filter(p => exercises.some(e => e.id === p.standardExerciseId)
      && (p.manufacturerId === null || manufacturers.some(m => m.id === p.manufacturerId)))
    .map(p => ({ ...savedWeightDraft(p), id: newId(), initialWeightKg: p.approvedWeightKg, approvedWeightKg: null, nextWeightKg: '' }))
  const cardio = placedCardio.flatMap(({ plan }) => {
    if (!activities) return [draftCardio(plan)]
    const current = activities.find(a => a.id === plan.standardExerciseId && a.activityId === plan.activityId)
    return current ? [{ ...draftCardio(plan), name: current.name, kind: current.kind }] : []
  })
  return { name: copyName(routine.name, names), tag: routine.tag ?? null, weights, cardio,
    omitted: placedWeights.length + placedCardio.length - weights.length - cardio.length }
}

export function copyRequest(copy: RoutineCopy, dataGeneration: string, newId: () => string): CreateRoutine {
  return { id: newId(), dataGeneration, name: copy.name, tag: copy.tag ?? null, weightPlacements: newWeights(copy.weights),
    cardioPlacements: copy.cardio.map(draft => ({ id: newId(), plan: cardioPlan(draft) })) }
}

export function placeCopies<T extends { id: string }>(shown: readonly T[], all: readonly T[], copies: readonly PlacedCopy[]) {
  return copies.reduce<T[]>((list, { id, after }) => {
    const copy = all.find(item => item.id === id)
    if (!copy || !list.some(item => item.id === after)) return list
    return list.filter(item => item.id !== id).flatMap(item => item.id === after ? [item, copy] : [item])
  }, [...shown])
}
