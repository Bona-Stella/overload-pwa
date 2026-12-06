import { groupNames } from './catalog-label.ts'
import { searchExercises } from './catalog.ts'
import type { CatalogExercise, StandardExercise, StandardExerciseDetail } from './types.ts'

export const catalogGroups = {
  CHEST: { label: groupNames.CHEST, icon: 'chest' },
  BACK: { label: groupNames.BACK, icon: 'back' },
  SHOULDERS: { label: groupNames.SHOULDERS, icon: 'shoulders' },
  ARMS: { label: groupNames.ARMS, icon: 'arms' },
  LEGS: { label: groupNames.LEGS, icon: 'legs' },
  CORE: { label: groupNames.CORE, icon: 'core' },
  CARDIO: { label: '유산소', icon: 'walking' },
  OTHER: { label: '기타', icon: 'other' },
} as const

export type CatalogGroup = keyof typeof catalogGroups
export type CatalogMuscle = NonNullable<StandardExercise['muscles']>[number]
export type CatalogBrowseExercise = CatalogExercise & {
  instructionSteps?: string[]
}

export function catalogDetailView(detail: StandardExerciseDetail): CatalogBrowseExercise {
  return {
    id: detail.id, name: detail.name, aliases: detail.aliases, exerciseType: detail.exerciseType, recordMethod: detail.recordMethod, loadSemantics: detail.loadSemantics,
    equipmentDescription: detail.equipmentDescription, instructionsKo: null, instructionSteps: detail.instructionSteps,
    pplSplit: detail.pplSplit, frontBackSplit: detail.frontBackSplit,
    reviewedRegionCode: detail.reviewedRegionCode, firstPrimaryMuscleId: detail.firstPrimaryMuscleId,
    muscles: [
      ...detail.primaryMuscles.toSorted((a, b) => a.primaryOrder - b.primaryOrder).map(m => ({ ...m, role: 'PRIMARY' as const })),
      ...detail.secondaryMuscles.map(m => ({ ...m, role: 'SECONDARY' as const })),
    ],
  }
}

export function primaryMuscles(exercise: StandardExercise) {
  return exercise.muscles?.filter(muscle => muscle.role === 'PRIMARY') ?? []
}

export function catalogRowGroup(exercise: StandardExercise & { exerciseType?: CatalogExercise['exerciseType'] }): CatalogGroup {
  if (exercise.exerciseType === 'CARDIO') return 'CARDIO'
  return exercise.reviewedRegionCode ?? 'OTHER'
}

export function browseExercises<T extends StandardExercise & { exerciseType?: CatalogExercise['exerciseType'] }>(items: T[], query: string, filter: CatalogGroup | 'ALL') {
  const candidates = filter === 'ALL' ? items : items.filter(item => catalogRowGroup(item) === filter)
  return searchExercises(candidates, query, candidates.length)
}
