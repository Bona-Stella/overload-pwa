import type { Equipment, UpdateRoutine, WeightNew, WeightPlacement } from './types.ts'
import { countDraft, MAX_REPS, MAX_SETS, weightDraft } from './validation.ts'

type WeightCombination = Equipment & Pick<WeightPlacement, 'standardExerciseId' | 'exerciseName' | 'loadSemantics'>
type SavedWeight = WeightCombination & { id: string; restore?: boolean; initialWeightKg: string; approvedWeightKg: string;
  approve: boolean; nextWeightKg: string }

export type WeightDraft = Omit<SavedWeight, 'approvedWeightKg'> & {
  setCount: string; minReps: string; maxReps: string; approvedWeightKg: string | null; original?: SavedWeight
  initialTargets?: ('setCount' | 'minReps' | 'maxReps')[] }

export function savedWeightDraft(placement: WeightPlacement, restore = false): WeightDraft {
  const { id, standardExerciseId, exerciseName, manufacturerId, loadType, loadSemantics, initialWeightKg, approvedWeightKg } = placement
  return { id, standardExerciseId, exerciseName, manufacturerId, loadType, loadSemantics,
    setCount: String(placement.setCount), minReps: String(placement.minReps), maxReps: String(placement.maxReps),
    initialWeightKg, approvedWeightKg, approve: false, nextWeightKg: approvedWeightKg, ...(restore ? { restore } : {}) }
}

function sameCombination(a: WeightCombination, b: WeightCombination) {
  return a.standardExerciseId === b.standardExerciseId && a.manufacturerId === b.manufacturerId && a.loadType === b.loadType
}

export function changeWeightCombination(current: WeightDraft, next: WeightCombination, newPlacementId: string): WeightDraft {
  if (sameCombination(current, next)) return current

  const { original, restore, ...draft } = current
  if (original && sameCombination(original, next)) return { ...draft, ...original }

  const combination = { standardExerciseId: next.standardExerciseId, exerciseName: next.exerciseName,
    manufacturerId: next.manufacturerId, loadType: next.loadType, loadSemantics: next.loadSemantics }
  const { id, standardExerciseId, exerciseName, manufacturerId, loadType, loadSemantics, initialWeightKg, approvedWeightKg, approve, nextWeightKg } = draft
  if (approvedWeightKg === null && standardExerciseId === next.standardExerciseId) return { ...current, ...combination }

  // Only the saved placement for this row can be recovered before the edit is saved.
  const saved = approvedWeightKg === null ? original : { id, standardExerciseId, exerciseName, manufacturerId, loadType, loadSemantics,
    initialWeightKg, approvedWeightKg, approve, nextWeightKg, ...(restore ? { restore } : {}) }
  return { ...draft, ...combination, id: newPlacementId, initialWeightKg: '', approvedWeightKg: null, approve: false, nextWeightKg: '',
    ...(saved ? { original: saved } : {}) }
}

export function newWeights(weights: WeightDraft[]): WeightNew[] {
  return weights.map(w => {
    const setCount = countDraft(w.setCount, MAX_SETS), minReps = countDraft(w.minReps, MAX_REPS), maxReps = countDraft(w.maxReps, MAX_REPS)
    if (minReps > maxReps) throw new Error('최소 반복 수는 최대 반복 수를 넘을 수 없습니다.')
    return { id: w.id, standardExerciseId: w.standardExerciseId, manufacturerId: w.manufacturerId, loadType: w.loadType,
      setCount, minReps, maxReps, initialWeightKg: weightDraft(w.initialWeightKg) }
  })
}
export function updatedWeights(weights: WeightDraft[]): UpdateRoutine['weightPlacements'] {
  return newWeights(weights).map((w, index) => weights[index].approvedWeightKg !== null
    ? { mode: weights[index].restore ? 'RESTORE' : 'EXISTING', id: w.id, manufacturerId: w.manufacturerId, loadType: w.loadType,
      setCount: w.setCount, minReps: w.minReps, maxReps: w.maxReps }
    : { mode: 'NEW', ...w })
}
