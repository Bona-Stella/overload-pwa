import {recordTime as formatRecordTime} from '../../components/record-time.ts'
import { changedOriginalCombination } from './approval-weight.ts'
import type { Session, StandardExercise } from './types.ts'
import type { WeightSummary, CardioSummary } from '../workout-flow/WorkoutSummary.tsx'
import { resultView } from '../workout-local/flow-data.ts'

export {setVolume} from './record-summary.ts'
import {setVolume,recordSummary} from './record-summary.ts'
import {achievementReasons,creditedReplacement} from '../statistics/display-achievement.ts'
import {recordRange} from '../../components/record-time.ts'

export const weightGoal = ({ minReps, maxReps, setCount }: { minReps: number; maxReps: number; setCount: number }) =>
  `${minReps}–${maxReps}회 × ${setCount}세트`

/** Exercises follow the order in which they were first performed. The rest keep the plan order below them. */
const byFirstPerformed = <T extends { id: string }>(items: T[], records: { id: string; at: string }[]) => {
  const first = new Map<string, number>()
  for (const { id, at } of records) first.set(id, Math.min(first.get(id) ?? Infinity, Date.parse(at)))
  const performed = items.filter(item => first.has(item.id)).sort((a, b) => first.get(a.id)! - first.get(b.id)!)
  return [...performed, ...items.filter(item => !first.has(item.id))]
}

export function summaryData(server: Session, definitions: StandardExercise[] = []) {
  const snapshot = server.snapshot.state, initial = server.initialPlan
  const recordFacts = recordSummary(server)
  const reasons = achievementReasons(server)
  const replacements = new Map(snapshot.appliedPlan.weightExercises.flatMap(({ sessionExerciseId: id }) => {
    const slot = snapshot.sessionExercises.find(e => e.id === id)?.replacesInitialExerciseId
    return slot ? [[slot, id] as const] : []
  }))
  const ids = [...new Set([...initial.weightExercises.map(e=>e.sessionExerciseId), ...snapshot.appliedPlan.weightExercises.map(e => e.sessionExerciseId), ...snapshot.performedSets.map(s => s.sessionExerciseId)])]
    .filter(id => !replacements.has(id) || snapshot.performedSets.some(s => s.sessionExerciseId === id))
  const weights: WeightSummary[] = ids.map(id => {
    const planned = initial.weightExercises.find(e => e.sessionExerciseId === id)
    const applied = snapshot.appliedPlan.weightExercises.find(e => e.sessionExerciseId === id)
    const registry = snapshot.sessionExercises.find(e => e.id === id)
    const original = initial.weightExercises.find(e => e.sessionExerciseId === registry?.replacesInitialExerciseId)
    const target = planned ?? original ?? applied
    const actual = snapshot.performedSets.filter(s => s.sessionExerciseId === id)
    const excluded = !applied && !actual.length
    if (excluded) reasons[id] = ['오늘 제외']
    else if (original && !reasons[id] && !actual.length && reasons[original.sessionExerciseId]) reasons[id] = reasons[original.sessionExerciseId]
    const loadSemantics = server.loadSemanticsByExercise?.[id]
    return { id, excluded, replacement: original && { from: original.exerciseName, credited: creditedReplacement(server, id) }, loadSemantics, loadType: applied?.loadType ?? planned?.loadType ?? null, name: planned?.exerciseName ?? definitions.find(e => e.id === registry?.standardExerciseId)?.name ?? '운동 중 추가한 종목',
      referenceKg: planned?.approvedWeightKg ?? null, planned: target?.setCount, goal: target && weightGoal(target),
      results: actual.sort((a, b) => a.ordinal - b.ordinal)
        .map(s => ({ id: s.ordinal, recordId: s.id, result: resultView(s), volume: setVolume(s, loadSemantics) })) }
  })
  const cardioIds = [...new Set([...initial.cardioActivities.map(e=>e.sessionActivityId), ...snapshot.appliedPlan.cardioActivities.map(e => e.sessionActivityId), ...snapshot.cardioResults.map(e => e.sessionActivityId)])]
  const cardio: CardioSummary[] = cardioIds.flatMap(id => {
    const original = initial.cardioActivities.find(e => e.sessionActivityId === id)
    const appliedPlan = snapshot.appliedPlan.cardioActivities.find(e => e.sessionActivityId === id)?.plan
    const plan = original?.plan ?? appliedPlan
    const record = snapshot.cardioResults.find(e => e.sessionActivityId === id)
    const excluded = !appliedPlan && !record
    if (excluded) reasons[id] = ['오늘 제외']
    return [{ id, plan, appliedPlan, excluded, recordId: record?.id, added: !original, phase: record?.status === 'COMPLETED' ? 'completed' : record?.status === 'SKIPPED' ? 'skipped' : 'ready',
      draft: { distance: '', speed: '', bpm: '', correctedSeconds: null }, result: record?.result ?? undefined }]
  })
  return { recordFacts,achievementReasons:reasons,recordRange:recordRange(server.startedAt,server.endedAt,server.startedTimeZone,server.workoutDate), historicalWeights: historicalReviews(server), reviewExcluded: changedOriginalCombination(initial, snapshot), routine: initial.routineName, recordTime:formatRecordTime(server.startedAt,server.startedTimeZone,server.workoutDate), date: server.workoutDate, deload: initial.routineId === null,
    plannedSets: recordFacts.plannedSets,
    weights: byFirstPerformed(weights, snapshot.performedSets.map(set => ({ id: set.sessionExerciseId, at: set.completedAt }))),
    cardio: byFirstPerformed(cardio, snapshot.cardioResults.flatMap(item => item.status === 'COMPLETED' ? [{ id: item.sessionActivityId, at: item.occurredAt }] : [])),
    whole: recordFacts.status.kind === 'complete' }
}

/** Frozen FINISH evidence only. Corrections and current evaluations never manufacture a past judgment. */
export function historicalReviews(server:Session):WeightSummary[]{
  const evaluation=server.completionAssessment
  if(server.initialPlan.routineId===null||server.status!=='FINISHED'||!evaluation||evaluation.overallWeightPlanComplete!==true)return []
  return evaluation.exercises.flatMap(e=>{
    const p=server.initialPlan.weightExercises.find(p=>p.sessionExerciseId===e.sessionExerciseId),context=e.comparisonContext
    if(!e.eligible||!p||!context||!['INCREASE','DECREASE'].includes(e.advice)||context.routineId!==server.initialPlan.routineId||context.sourcePlacementId!==p.sourcePlacementId||context.standardExerciseId!==p.standardExerciseId||e.evaluatedReps.length!==context.plannedSetCount||e.evaluatedPerformedSetIds.length!==context.plannedSetCount)return []
    return [{id:e.sessionExerciseId,name:p.exerciseName,loadType:p.loadType,loadSemantics:server.loadSemanticsByExercise?.[e.sessionExerciseId],results:[],review:{direction:e.advice==='INCREASE'?'increase' as const:'decrease' as const,referenceKg:context.approvedWeightKg,planned:context.plannedSetCount,completed:e.evaluatedReps.length,incomplete:false,sets:e.evaluatedReps.map((reps,i)=>({id:e.evaluatedPerformedSetIds[i],reps,contributes:e.advice==='INCREASE'||reps<context.minReps}))}}]
  })
}
