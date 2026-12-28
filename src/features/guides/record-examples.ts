import { addDays, weekDates } from '../home/model.ts'
import type { ActivityTrend, Overview, PerformedExercise, WeightStats } from '../statistics/api.ts'
import type { AnalysisData } from '../statistics/muscle-analysis.ts'
import type { ClosedSummary } from '../workout-online/types.ts'
import type { SetResult } from '../workout-flow/types.ts'
import { exampleRoutines } from './routines.ts'

export function recordExamples() {
  const today = '2026-12-26'
  const routines = exampleRoutines()
  const week = weekDates(today)
  const cards = [0, 1, 2, 0, 0].map((index, i) => {
    const routine = routines[index]
    const exercise = routine.weightPlacements[0]
    const date = addDays(today, -[0, 2, 4, 9, 16][i])
    const kg = i > 2 ? String(50 - 5 * i) : exercise.approvedWeightKg
    const reps = [[11, 8, 9], [8, 9], [10, 10, 9], [10, 10, 10], [12, 11, 10]][i]
    const results: SetResult[] = reps.map(n => ({ kg, reps: n, additionalKg: null, mode: 'approved',
      loadType: exercise.loadType, at: 0, manufacturerId: null }))
    const end = date + 'T09:27:00Z'
    const completed = reps.length === 3 ? 1 : 0
    const row: ClosedSummary = { id: 'record-' + i, routineId: routine.id, routineName: routine.name, version: '1',
      status: 'FINISHED', startedAt: date + 'T09:15:00Z', endedAt: end, closedAt: end, recordDate: date,
      workoutDate: date, displayTimeZone: 'Asia/Seoul', recordCorrected: false,
      timing: { officialWorkoutMs: '720000', knownWorkoutMs: '720000', timingStatus: 'COMPLETE',
        observedWeightMs: '720000', cardioActiveMs: '0' },
      achievement: { displayStatus: completed ? 'FULL' : 'BELOW', plannedExercises: '1',
        completedExercises: String(completed), performedExercises: '1', unverifiableExercises: '0',
        weight: { planned: 1, completed, unknown: 0 }, cardio: { planned: 0, completed: 0, unknown: 0 } } }
    return { row, results, standardId: exercise.standardExerciseId, exercise: exercise.exerciseName, volume: results.reduce((sum, s) => sum + Number(s.kg) * s.reps, 0) }
  })
  const recent = cards.filter(item => item.row.workoutDate >= week[0])
  const stats = (items: typeof cards): WeightStats => ({
    completedSets: String(items.reduce((n, item) => n + item.results.length, 0)), plannedSets: String(items.length * 3),
    reps: String(items.flatMap(item => item.results).reduce((n, s) => n + s.reps, 0)),
    volumeLoadKg: String(items.reduce((n, item) => n + item.volume, 0)), setsWithoutVolume: '0',
  })
  const total = stats(recent)
  const regions = ['CHEST', 'BACK', 'LEGS'] as const
  const groups = recent.map((item, i) => ({ group: regions[i], name: ['가슴', '등', '하체'][i],
    id: String(i), actual: String(item.results.length), planned: '3', volume: String(item.volume) }))
  const muscles = groups.map((row, i) => ({ ...row, name: ['대흉근 중부', '광배근', '대퇴사두근'][i] }))
  const exercises: PerformedExercise[] = recent.map((item, i) => ({
    key: item.standardId, kind: 'WEIGHT', standardExerciseId: item.standardId, name: item.exercise,
    regionCode: regions[i], primaryMuscleName: muscles[i].name, hasMuscleInfo: true,
    manufacturerId: null, loadType: item.results[0].loadType, aliases: [], cardioActivityId: null,
    lastPerformedAt: item.row.closedAt,
  }))
  const analysis: AnalysisData = { groups, total: total.completedSets, plannedTotal: total.plannedSets,
    issues: [], plannedWorkoutDays: recent.length, muscles: [
      ...muscles,
      { id: '3', group: 'CORE', name: '복직근', actual: '0', planned: '0', volume: '0' },
    ],
    frontBack: [{ ...groups[0], name: '전면', actual: '6', planned: '6', volume: String(recent[0].volume + recent[2].volume) },
      { ...groups[1], name: '후면' }], ppl: groups.map((row, i) => ({ ...row, name: ['푸시','풀','하체'][i] })) }
  const unknownByDimension = { frontBack: '0', ppl: '0', region: '0', muscles: '0' }
  const overview: Overview = {
    statistics: { userId: 'example', dataGeneration: '0', fromDate: week[0], toDateExclusive: addDays(week[6], 1),
      planCoverage: 'FULL_SCHEDULE_HISTORY', plannedWorkoutDays: 3, routineAchievementPercent: '66.67',
      summary: total, cardioActiveMs: '0', cardioWorkoutDays: '0', officialWorkoutMs: String(recent.length * 720000),
      days: week.map(date => ({ date, weights: stats(recent.filter(c => c.row.workoutDate === date)), cardioActiveMs: '0' })),
      exercises: recent.map(item => ({ standardExerciseId: item.standardId, name: item.exercise, weights: stats([item]) })),
      cardio: [] },
    hasCompletedWorkout: true, completedSessions: recent.length, noPlannedWorkouts: false,
    effectiveWorkoutDays: '2', unknownPlanDays: 0, unverifiableDays: 0, plannedCardioMs: '0', cardioByKind: [],
    plannedDays: week.map(date => {
      const day = recent.find(item => item.row.workoutDate === date)?.row
      return { date, status: day ? 'PLANNED' : 'REST', plan: null, scheduleVersion: '1', reviewStatus: null, reviewRevision: null,
        achievement: { plannedExercises: day ? 1 : 0, completedExercises: day?.achievement.weight.completed ?? 0,
          selectedSessionId: day?.id ?? null, displayStatus: day?.achievement.displayStatus ?? 'REST', performedRoutine: null, officialFraction: null } }
    }),
    plannedGroups: { byDimension: { frontBack: [], ppl: [], muscles: [], region: [] }, unknownByDimension },
    actualGroups: { byDimension: {
      frontBack: [], ppl: [],
      muscles: muscles.map(m => ({ muscleId: m.id, groupCode: m.group, name: m.name, participatingSets: m.actual,
        contributionSets: m.actual, volumeKg: m.volume })),
      region: groups.map(row => ({ code: row.group, completedSets: row.actual, volumeKg: row.volume })),
    }, unknownByDimension },
  }
  const growth = cards.filter(item => item.row.routineId === cards[0].row.routineId).reverse().map(({ row, results }) => ({
    id: row.id, placementId: 'bench', routineName: row.routineName, occurredAt: row.closedAt,
    recordedAt: row.closedAt, source: 'WORKOUT' as const, sessionId: row.id,
    previousWeightKg: String(Number(results[0].kg) - 5), approvedWeightKg: results[0].kg,
  }))
  // Each example exercise belongs to one region and one primary muscle.
  const trendFor = (selected: string): ActivityTrend => {
    const [kind, target] = selected.split(':')
    const dimension = kind === 'exercise' ? 'EXERCISE' : kind === 'group' ? 'REGION' : kind === 'muscle' ? 'MUSCLE' : 'ALL'
    const chosen = recent.filter((item, i) => dimension === 'ALL' ||
      (dimension === 'EXERCISE' ? item.standardId : dimension === 'REGION' ? regions[i] : muscles[i].id) === target)
    const aggregate = (items: typeof cards) => {
      const { completedSets, volumeLoadKg } = stats(items)
      return { completedSets, volumeKg: volumeLoadKg }
    }
    const { userId, dataGeneration, fromDate, toDateExclusive } = overview.statistics
    return { userId, dataGeneration, range: { fromDate, toDateExclusive }, dimension, target: target ?? null,
      days: week.map(date => ({ date, ...aggregate(chosen.filter(item => item.row.workoutDate === date)) })),
      totals: aggregate(chosen) }
  }
  return { today, cards, recent, overview, analysis, growth, exercises, trendFor }
}
