import type { LoadSemantics, LoadType, Session, Snapshot } from './types.ts'
import { decimalDraft, weightKg } from './validation.ts'

const scaled = (value: string) => { const [a,b=''] = decimalDraft(value).split('.'); return BigInt(a) * 1000000n + BigInt(b.padEnd(6,'0')) }
const format = (value: bigint) => { const fraction = String(value % 1000000n).padStart(6,'0').replace(/0+$/,''); return String(value / 1000000n) + (fraction ? '.' + fraction : '') }
export const approvalStep = (load: LoadType | null) => load === 'PLATE' || load === 'STACK' ? '2.5' : '1'
export function roundWeightToLoadStep(value: string, loadType: LoadType | null) {
  const step = scaled(approvalStep(loadType))
  return format((scaled(value) + step / 2n) / step * step)
}
export function adjustApproval(value: string, direction: -1 | 1, step: string) { return format([0n, scaled(value || '0') + scaled(step) * BigInt(direction)].reduce((a,b) => a > b ? a : b)) }
export function suggestedApproval(reference: string, direction: 'increase' | 'decrease', load: LoadType | null, semantics?: LoadSemantics | null) {
  const add = (direction === 'increase') !== (semantics === 'ASSISTANCE')
  const proposal = adjustApproval(reference, add ? 1 : -1, load === 'PLATE' || load === 'STACK' ? '5' : '2')
  return weightKg(proposal) && proposal !== decimalDraft(reference) ? proposal : null
}
export function matchesOriginalCombination(initial: Session['initialPlan'], snapshot: Snapshot, id: string) {
  const original = initial.weightExercises.find(p => p.sessionExerciseId === id)
  const applied = snapshot.appliedPlan.weightExercises.find(p => p.sessionExerciseId === id)
  const registry = snapshot.sessionExercises.find(e => e.id === id)
  return !!original && !!applied && registry?.standardExerciseId === original.standardExerciseId
    && applied.manufacturerId === original.manufacturerId && applied.loadType === original.loadType
}

export function changedOriginalCombination(initial: Session['initialPlan'], snapshot: Snapshot) {
  if (snapshot.originalCombinationChanged) return true
  const removed = initial.weightExercises.some(p => !snapshot.appliedPlan.weightExercises.some(e => e.sessionExerciseId === p.sessionExerciseId))
  const added = snapshot.appliedPlan.weightExercises.some(e => !initial.weightExercises.some(p => p.sessionExerciseId === e.sessionExerciseId))
  return removed && added || initial.weightExercises.some(p =>
    snapshot.appliedPlan.weightExercises.some(e => e.sessionExerciseId === p.sessionExerciseId)
      && !matchesOriginalCombination(initial, snapshot, p.sessionExerciseId))
}
