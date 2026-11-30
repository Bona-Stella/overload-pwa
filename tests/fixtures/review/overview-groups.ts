import type { Overview } from '../../../src/features/statistics/api.ts'
import { frontBackCodes, pplCodes, regionCodes } from '../../../src/features/workout-online/validation.ts'

export function emptyOverviewGroups(): Pick<Overview, 'plannedGroups' | 'actualGroups'> {
  const unknown = { frontBack: '0', ppl: '0', region: '0', muscles: '0' }
  const plans = (codes: readonly string[]) => codes.map(code => ({ code, plannedSets: '0' }))
  const actuals = (codes: readonly string[]) => codes.map(code => ({ code, completedSets: '0', volumeKg: null }))
  return {
    plannedGroups: { unknownByDimension: { ...unknown }, byDimension: {
      frontBack: plans(frontBackCodes), ppl: plans(pplCodes), region: plans(regionCodes), muscles: [],
    } },
    actualGroups: { unknownByDimension: { ...unknown }, byDimension: {
      frontBack: actuals(frontBackCodes), ppl: actuals(pplCodes), region: actuals(regionCodes), muscles: [],
    } },
  }
}
