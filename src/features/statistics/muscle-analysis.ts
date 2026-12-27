import {sumDecimals,displayDecimal,performedVolume} from './display-decimal.ts'
import type { GrowthGuide, RecommendationBasis, WeeklyMusclePlanData } from '../workout-online/types.ts'
import { groupNames } from '../workout-online/catalog-label.ts'
import type { Overview } from './api.ts'

export const muscleGroups = groupNames
export type AnalysisRow = { id: string; name: string; group: string; actual: string | null; planned: string | null; planState?: 'none' | 'unknown'; volume: string | null; participatingSets?: string; growthGuide?: GrowthGuide | null; recommendationBasis?: RecommendationBasis }
export type AnalysisData = { muscles: AnalysisRow[]; frontBack: AnalysisRow[]; ppl: AnalysisRow[]; groups: AnalysisRow[]; total: string; plannedTotal?: string | null; issues: string[]; plannedWorkoutDays?: number; muscleGroupSubtotals?: Record<string, string> }

/** Only the physical set totals from a complete weekly plan can yield a rate. */
export function weeklySetAchievement(data: Pick<AnalysisData, 'total' | 'plannedTotal'>) {
  const { total, plannedTotal } = data
  if (plannedTotal == null || !/^\d+$/.test(plannedTotal)) return { label: '미확인', percent: undefined }
  const planned = BigInt(plannedTotal)
  if (planned === 0n) return { label: '계획 없음', percent: undefined }
  if (!/^\d+$/.test(total)) return { label: '미확인', percent: undefined }
  const actual = BigInt(total)
  const rounded = (actual * 200n + planned) / (2n * planned)
  return { label: displayDecimal(rounded.toString(), 0) + '%', percent: Math.min(100, Number(actual) / Number(planned) * 100) }
}
const base = (id: string, name: string, group = ''): AnalysisRow => ({ id, name, group, actual: null, planned: '0', volume: null })

export function weeklyPlanDisplay(plan: WeeklyMusclePlanData): AnalysisData {
  const { byDimension } = plan
  const rows = (buckets: { code: string; plannedSets: string }[], names: Record<string, string> = {}) =>
    buckets.map(({ code, plannedSets }) => ({ ...base(code, names[code] ?? code), planned: plannedSets }))
  return {
    frontBack: rows(byDimension.frontBack, { FRONT: '전면', BACK: '후면' }),
    ppl: rows(byDimension.ppl),
    groups: rows(byDimension.region, muscleGroups),
    muscles: byDimension.muscles.map(muscle => ({
      ...base(muscle.muscleId, muscle.name, muscle.groupCode), participatingSets: muscle.participatingSets,
      planned: muscle.contributionSets, growthGuide: muscle.growthGuide, recommendationBasis: muscle.recommendationBasis,
    })),
    total: plan.plannedSets,
    plannedWorkoutDays: plan.plannedWorkoutDays,
    muscleGroupSubtotals: plan.muscleGroupSubtotals,
    issues: [],
  }
}

export function actualAnalysis({ statistics, plannedGroups, actualGroups }: Overview): AnalysisData {
  const knownPlan = statistics.planCoverage === 'FULL_SCHEDULE_HISTORY'
  const planned = plannedGroups.byDimension
  const actual = actualGroups.byDimension
  const plan = (value: string | undefined, unknown: string): Pick<AnalysisRow, 'planned' | 'planState'> =>
    !knownPlan || unknown !== '0' ? { planned: null, planState: 'unknown' }
      : !value || value === '0' ? { planned: null, planState: 'none' } : { planned: value }
  const buckets = (dimension: 'frontBack' | 'ppl' | 'region', names: Record<string, string> = {}) =>
    actual[dimension].map(row => ({
      ...base(row.code, names[row.code] ?? row.code),
      ...plan(planned[dimension].find(bucket => bucket.code === row.code)?.plannedSets, plannedGroups.unknownByDimension[dimension]),
      actual: row.completedSets, volume: performedVolume(row.volumeKg, row.completedSets),
    }))
  const plannedMuscles = new Map(planned.muscles.map(row => [row.muscleId, row.contributionSets]))
  return {
    frontBack: buckets('frontBack', { FRONT: '전면', BACK: '후면' }),
    ppl: buckets('ppl'),
    groups: buckets('region', muscleGroups),
    muscles: actual.muscles.map(row => ({
      ...base(row.muscleId, row.name, row.groupCode),
      ...plan(plannedMuscles.get(row.muscleId), plannedGroups.unknownByDimension.muscles),
      actual: row.contributionSets, participatingSets: row.participatingSets,
      volume: performedVolume(row.volumeKg, row.participatingSets),
    })),
    total: statistics.summary.completedSets,
    plannedTotal: knownPlan ? statistics.summary.plannedSets : null,
    issues: [
      ...(!knownPlan ? ['그때의 운동 계획이 일부 남아 있지 않아요.'] : []),
      ...(Object.values(actualGroups.unknownByDimension).some(count => count !== '0') ? ['일부 완료 세트는 어느 근육 운동인지 확인할 수 없어요.'] : []),
      ...(Object.values(plannedGroups.unknownByDimension).some(count => count !== '0') ? ['일부 계획 세트는 어느 근육 운동인지 확인할 수 없어요.'] : []),
    ],
  }
}

export function deloadPlanDisplay({ statistics, plannedGroups, actualGroups }: Overview): AnalysisData {
  const { byDimension } = plannedGroups
  const names = new Map(actualGroups.byDimension.muscles.map(row => [row.muscleId, row]))
  const muscles = byDimension.muscles.flatMap(row => {
    const meta = names.get(row.muscleId)
    return meta ? [{ ...base(row.muscleId, meta.name, meta.groupCode), planned: row.contributionSets, participatingSets: row.participatingSets }] : []
  })
  const rows = (buckets: { code: string; plannedSets: string }[], names: Record<string, string> = {}) =>
    buckets.map(row => ({ ...base(row.code, names[row.code] ?? row.code), planned: row.plannedSets }))
  const subtotals = Object.fromEntries(Object.keys(muscleGroups).map(group => [
    group, sumDecimals(muscles.filter(row => row.group === group).map(row => row.planned)),
  ]))
  return {
    frontBack: rows(byDimension.frontBack, { FRONT: '전면', BACK: '후면' }),
    ppl: rows(byDimension.ppl), groups: rows(byDimension.region, muscleGroups), muscles,
    total: statistics.summary.plannedSets, plannedWorkoutDays: statistics.plannedWorkoutDays ?? undefined,
    muscleGroupSubtotals: subtotals,
    issues: Object.values(plannedGroups.unknownByDimension).some(count => count !== '0') ? ['일부 계획 세트는 어느 근육 운동인지 확인할 수 없어요.'] : [],
  }
}

/** Visible detailed-muscle contribution sums only, never classification or volume totals. */
export function muscleSubtotal(rows:AnalysisRow[]){
 const actual=rows.some(r=>r.actual===null)?'확인 불가':displayDecimal(sumDecimals(rows.map(r=>r.actual!)))
 const planned=rows.every(r=>r.planned===null&&r.planState==='none')?'—':rows.some(r=>r.planned===null&&r.planState!=='none')?'확인 불가':displayDecimal(sumDecimals(rows.flatMap(r=>r.planned===null?[]:[r.planned])))
 return actual+' / '+planned+'세트'
}
