import {sumDecimals,displayDecimal} from './display-decimal.ts'
import type { GrowthGuide, RecommendationBasis, WeeklyMusclePlanData } from '../workout-online/types.ts'
import { groupNames } from '../workout-online/catalog-label.ts'
import type { Statistics } from './api.ts'

export const muscleGroups = groupNames
export type AnalysisRow = { id: string; name: string; group: string; actual: string | null; planned: string | null; planState?: 'none' | 'unknown'; volume: string | null; participatingSets?: string; growthGuide?: GrowthGuide | null; recommendationBasis?: RecommendationBasis }
export type AnalysisData = { muscles: AnalysisRow[]; frontBack: AnalysisRow[]; ppl: AnalysisRow[]; groups: AnalysisRow[]; total: string; issues: string[]; plannedWorkoutDays?: number; muscleGroupSubtotals?: Record<string, string> }
export const halfString = (value: bigint) => `${value / 2n}${value % 2n ? '.5' : ''}`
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

export function actualAnalysis(statistics: Statistics): AnalysisData {
  const muscles = new Map<string, AnalysisRow>()
  for (const m of statistics.muscles) {
    const row = muscles.get(m.id) ?? { ...base(m.id, m.name, m.groupCode), actual: '0', planned: statistics.planCoverage==='FULL_SCHEDULE_HISTORY'?'0':null }
    const toHalves = (s: string) => { const [whole, fraction] = s.split('.'); return BigInt(whole) * 2n + (fraction === '5' ? 1n : 0n) }
    row.actual = halfString(toHalves(row.actual!) + toHalves(m.contributionSets))
    if(row.planned!==null)row.planned=halfString(toHalves(row.planned)+BigInt(m.weights.plannedSets)*(m.role==='PRIMARY'?2n:1n))
    // Existing volume policy is PRIMARY participation, without the contribution coefficient.
    if (m.role === 'PRIMARY') row.volume = m.weights.volumeLoadKg
    muscles.set(m.id, row)
  }
  for(const row of muscles.values())if(row.planned==='0'){row.planned=null;row.planState='none'}else if(row.planned===null)row.planState='unknown'
  return { muscles: [...muscles.values()], frontBack: [base('FRONT', '전면'), base('BACK', '후면')].map(r => ({ ...r, planned: null })),
    ppl: [base('PUSH', 'PUSH'), base('PULL', 'PULL'), base('LEGS', 'LEGS')].map(r => ({ ...r, planned: null })),
    groups: Object.entries(muscleGroups).map(([id, name]) => ({ ...base(id, name), planned: null })), total: statistics.summary.completedSets,
    issues: [statistics.planCoverage==='FULL_SCHEDULE_HISTORY'?'근육별 실제 기여와 당시 계획을 표시합니다. 분류별 독립 집계는 아직 확인할 수 없습니다.':'실제 근육 기여를 표시합니다. 분류별 값과 당시 계획은 아직 확인할 수 없습니다.'] }
}

/** Visible detailed-muscle contribution sums only, never classification or volume totals. */
export function muscleSubtotal(rows:AnalysisRow[]){
 const actual=rows.some(r=>r.actual===null)?'확인 불가':displayDecimal(sumDecimals(rows.map(r=>r.actual!)))
 const planned=rows.every(r=>r.planned===null&&r.planState==='none')?'—':rows.some(r=>r.planned===null&&r.planState!=='none')?'확인 불가':displayDecimal(sumDecimals(rows.flatMap(r=>r.planned===null?[]:[r.planned])))
 return actual+' / '+planned+'세트'
}
