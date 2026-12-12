import { ExerciseIcon } from '../../components/ExerciseIcon.tsx'
import { catalogGroups } from '../workout-online/catalog-browse.ts'
import type { RegionCode } from '../workout-online/types.ts'

export function recordExerciseOption(exercise: { name: string; regionCode?: RegionCode | null; primaryMuscleName?: string | null; kind?: 'WEIGHT' | 'CARDIO' }) {
  const group = catalogGroups[exercise.regionCode ?? (exercise.kind === 'CARDIO' ? 'CARDIO' : 'OTHER')]
  const region = exercise.regionCode || exercise.kind === 'CARDIO' ? group.label : '부위 미분류'
  return {
    name: exercise.name,
    description: region + ' · ' + (exercise.primaryMuscleName ?? '근육 미분류'),
    icon: <ExerciseIcon kind={group.icon} />,
  }
}
