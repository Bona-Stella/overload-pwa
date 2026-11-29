import type { PerformedSet } from './types.ts'

export function actualSetWeight(set: PerformedSet) {
  return set.loadType === 'BODYWEIGHT' ? set.bodyweightLoad!.additionalWeightKg : set.weightKg
}
