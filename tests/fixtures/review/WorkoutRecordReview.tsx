import {recordTime,recordRange} from '../../../src/components/record-time.ts'
import {reviewRecordSession} from './record-data.ts'
import {recordSummary} from '../../../src/features/workout-online/record-summary.ts'
import {achievementReasons} from '../../../src/features/statistics/display-achievement.ts'

import { useState } from 'react'
import { WeightReview } from '../../../src/features/workout-flow/WeightReview.tsx'
import { WeightApprovalHistory, WorkoutSummary } from '../../../src/features/workout-flow/WorkoutSummary.tsx'
import { manufacturers, reviewToday } from './routine-samples.ts'
import { makeCardio, sessionAdvice, setVolume, weightDone } from './workout-model.ts'
import type { ReviewRecord } from './workout-model.ts'

export function WorkoutRecordReview({ record, onBack, backLabel, detail = false, onPreviewApprove, takeInitialScroll }: {onPreviewApprove?:(choices:{id:string;nextKg:string}[])=>Promise<boolean>; record: ReviewRecord; onBack: () => void; backLabel?: string; detail?: boolean; takeInitialScroll?: () => boolean }) {
  const [deferredFor, setDeferredFor] = useState<string>()
  const saved=reviewRecordSession(record)
  const { session, endedAt } = record
  const { initialPlan, weights, cardio } = session
  const removed = initialPlan.weightExercises.filter(p => !weights.some(w => w.id === p.sessionExerciseId))
  const goal = (p: typeof initialPlan.weightExercises[number]) => `목표 ${p.minReps}–${p.maxReps}회 × ${p.setCount}세트`
  const summaryWeights = weights.map(w => {
    const planned = initialPlan.weightExercises.find(p => p.sessionExerciseId === w.id)
    const advice = sessionAdvice(session, w, true)
    return {
      referenceKg: planned?.approvedWeightKg ?? null,
      id: w.id, loadType:w.loadType, name: w.name, planned: planned?.setCount, goal: planned && goal(planned),
      results: w.sets.flatMap(s => s.result ? [{ id: s.id, result: s.result, volume: setVolume(s.result) }] : []),
      review: planned && advice.kg && (advice.advice === 'increase' || advice.advice === 'decrease') ? {
        direction: advice.advice, referenceKg: advice.kg, planned: planned.setCount, completed: w.sets.filter(s => s.result).length, incomplete: false,
        sets: w.sets.flatMap(s => s.result ? [{ id: String(s.id), reps: s.result.reps, contributes: advice.advice === 'increase' || s.result.reps < planned.minReps }] : []),
      } : undefined,
    }
  })
  const whole = initialPlan.weightExercises.every(p => {
    const current = weights.find(w => w.id === p.sessionExerciseId)
    return current && current.sets.filter(s => s.result).length >= p.setCount
  }) && initialPlan.cardioActivities.every(p => cardio.some(c => c.id === p.sessionActivityId && c.phase === 'completed'))
    && weights.every(weightDone) && cardio.every(c => c.phase === 'completed')
  const plannedSets = initialPlan.weightExercises.reduce((sum, p) => sum + p.setCount, 0)
  const reviewExcluded = removed.length > 0 || weights.some(w => {
    const initial = initialPlan.weightExercises.find(p => p.sessionExerciseId === w.id)
    return !!initial && (initial.manufacturerId !== w.manufacturerId || initial.loadType !== w.loadType)
  })
  const reviewedWeights = summaryWeights.filter(weight => weight.review)
  const reviewContent = !detail && !session.deload && !reviewExcluded && reviewedWeights.length > 0
    ? deferredFor === session.id
      ? <WeightApprovalHistory><WeightReview weights={record.judgments ?? reviewedWeights} readOnly preview /></WeightApprovalHistory>
      : <WeightReview key={JSON.stringify(reviewedWeights)} weights={reviewedWeights} preview onApprove={onPreviewApprove} onDefer={() => setDeferredFor(session.id)} />
    : undefined
  return <WorkoutSummary recordFacts={recordSummary(saved)} achievementReasons={achievementReasons(saved)} recordRange={recordRange(saved.startedAt,saved.endedAt,saved.startedTimeZone,saved.workoutDate)} onPreviewApprove={onPreviewApprove} detail={detail} takeInitialScroll={takeInitialScroll} historicalWeights={record.judgments??[]} previewApproval recordTime={recordTime(new Date(session.startedAt).toISOString(),'Asia/Seoul',record.workoutDate??reviewToday)} routine={initialPlan.routineName} date={record.workoutDate??reviewToday} elapsed={endedAt - session.startedAt} deload={session.deload}
    reviewExcluded={reviewExcluded} reviewContent={reviewContent} manufacturers={manufacturers} plannedSets={plannedSets} whole={whole} onBack={onBack} backLabel={backLabel}
    weights={[...summaryWeights, ...removed.map(p => ({ id: p.sessionExerciseId, name: p.exerciseName, planned: p.setCount, goal: goal(p),
      results: [], referenceKg: p.approvedWeightKg }))]}
    cardio={[
      ...cardio.map(item => ({ ...item, added: !initialPlan.cardioActivities.some(p => p.sessionActivityId === item.id) })),
      ...initialPlan.cardioActivities.filter(p => !cardio.some(c => c.id === p.sessionActivityId)).map(p => ({ ...makeCardio(p.plan, p.sessionActivityId), added: false })),
    ]} />
}
