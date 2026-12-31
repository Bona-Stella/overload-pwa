import type { Assignment } from '../statistics/weekly-schedule.ts'
import type { Routine, RoutineSummary } from '../workout-online/types.ts'
import type { PresetSchedule } from '../workout-online/preset-schedule.ts'

export function exampleRoutines(): Routine[] {
  return ([
    ['가슴·삼두', '벤치 프레스', 'PUSH', '40'],
    ['등·이두', '랫 풀다운', 'PULL', '35'],
    ['하체', '바벨 스쿼트', 'LEGS', '60'],
  ] as const).map(([name, exerciseName, tag, kg], i) => ({
    id: 'routine-' + i, userId: 'example', dataGeneration: '0', name, version: '1', tag,
    createdAt: `2026-11-0${3 - i}T09:00:00Z`,
    weightPlacements: [{ id: 'weight-' + i, standardExerciseId: 'exercise-' + i, exerciseName,
      manufacturerId: null, loadType: i === 1 ? 'STACK' : 'PLATE', setCount: 3, minReps: 8, maxReps: 12,
      initialWeightKg: kg, approvedWeightKg: kg, deletedAt: null }],
    cardioPlacements: [],
  }))
}

export function exampleSchedule(): PresetSchedule {
  return { activeId: 'week', version: '1', autoEnabled: false,
    presets: [{ id: 'week', name: '기본 주간 일정', included: true, version: '1', assignments: [] }] }
}

export function summary({ id, name, tag, createdAt, version, weightPlacements }: Routine): RoutineSummary {
  return { id, name, version, tag, createdAt, firstCardioExerciseName: null,
    scheduleSummary: { weightExerciseCount: weightPlacements.length, cardioExerciseCount: 0,
      plannedWeightSets: String(weightPlacements[0].setCount), representativeExerciseNames: [weightPlacements[0].exerciseName] } }
}

export type Draft = Partial<Record<number, string>>
// Capture the suggested IDs once, before the editable list can be reordered or shortened.
export function suggestedDays(routines: Routine[]): Draft {
  return Object.fromEntries(routines.slice(0, 3).map(({ id }, i) => [i * 2, id]))
}

export function assignments(routines: Routine[], draft: Draft, defaults: Draft = {}): Assignment[] {
  return Array.from({ length: 7 }).flatMap((_, index) => {
    // An explicit rest is an empty ID. Only untouched days get an example.
    const routineId = draft[index] ?? defaults[index]
    return routineId && routines.some(row => row.id === routineId) ? [{ dayOfWeek: index + 1, routineId }] : []
  })
}
