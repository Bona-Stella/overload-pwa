import {recordTime as formatRecordTime} from '../../components/record-time.ts'
import { changedOriginalCombination } from './approval-weight.ts'
import type { Session, StandardExercise } from './types.ts'
import type { WeightSummary, CardioSummary } from '../workout-flow/WorkoutSummary.tsx'
import { resultView } from '../workout-local/flow-data.ts'

export {setVolume} from './record-summary.ts'
import {setVolume,recordSummary} from './record-summary.ts'
import {achievementReasons} from '../statistics/display-achievement.ts'
import {recordRange} from '../../components/record-time.ts'

export const weightGoal = ({ minReps, maxReps, setCount }: { minReps: number; maxReps: number; setCount: number }) =>
  `${minReps}–${maxReps}회 × ${setCount}세트`

export function summaryData(server: Session, definitions: StandardExercise[] = []) {
  const snapshot = server.snapshot.state, initial = server.initialPlan
  const recordFacts = recordSummary(server)
  const ids = [...new Set([...initial.weightExercises.map(e=>e.sessionExerciseId), ...snapshot.appliedPlan.weightExercises.map(e => e.sessionExerciseId), ...snapshot.performedSets.map(s => s.sessionExerciseId)])]
  const weights: WeightSummary[] = ids.map(id => {
    const planned = initial.weightExercises.find(e => e.sessionExerciseId === id)
    const applied = snapshot.appliedPlan.weightExercises.find(e => e.sessionExerciseId === id)
    const target = planned ?? applied
    const registry = snapshot.sessionExercises.find(e => e.id === id)
    const actual = snapshot.performedSets.filter(s => s.sessionExerciseId === id)
    const loadSemantics = server.loadSemanticsByExercise?.[id]
    return { id, loadSemantics, loadType: applied?.loadType ?? planned?.loadType ?? null, name: planned?.exerciseName ?? definitions.find(e => e.id === registry?.standardExerciseId)?.name ?? '운동 중 추가한 종목',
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
    return [{ id, plan, appliedPlan, recordId: record?.id, added: !original, phase: record?.status === 'COMPLETED' ? 'completed' : record?.status === 'SKIPPED' ? 'skipped' : 'ready',
      draft: { distance: '', speed: '', bpm: '', correctedSeconds: null }, result: record?.result ?? undefined }]
  })
  return { recordFacts,achievementReasons:achievementReasons(server),recordRange:recordRange(server.startedAt,server.endedAt,server.startedTimeZone,server.workoutDate), historicalWeights: historicalReviews(server), reviewExcluded: changedOriginalCombination(initial, snapshot), routine: initial.routineName, recordTime:formatRecordTime(server.startedAt,server.startedTimeZone,server.workoutDate), date: server.workoutDate, deload: initial.routineId === null,
    plannedSets: recordFacts.plannedSets, weights, cardio,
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
