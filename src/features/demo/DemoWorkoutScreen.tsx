import { useRef } from 'react'
import { InlineNotice } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Card } from '../../components/ui.tsx'
import { WorkoutSummary } from '../workout-flow/WorkoutSummary.tsx'
import { useWorkoutMotion } from '../workout-flow/workoutMotion.ts'
import { LocalWorkoutScreen } from '../workout-local/LocalWorkoutScreen.tsx'
import type { WorkoutApi } from '../workout-online/api.ts'
import { CombinationMemoProvider } from '../workout-online/CombinationMemo.tsx'
import { trialExercises, trialSummary } from './demo-workout.ts'
import type { useDemoWorkout } from './useDemoWorkout.tsx'

const always = () => true

export function DemoWorkoutScreen({ demo, recentApi, onSettings, openingSettings, origin }: {
  demo: ReturnType<typeof useDemoWorkout>; recentApi?: Pick<WorkoutApi, 'recentPerformance' | 'recentCardio'>
  onSettings?: () => void; openingSettings?: boolean; origin?: string
}) {
  const { trial, workout, result, source, open } = demo
  const content = useRef<HTMLDivElement>(null)
  const shown = open ? trial!.server.id : null
  useWorkoutMotion(content, result ? null : shown, '[data-swipe-current], [data-workout-warmup]', 'start')
  useWorkoutMotion(content, result ? shown : null, '[data-workout-summary-arrival]', 'arrival')
  if (!trial || !source) return null
  const { exercises, manufacturers, settings } = source.data
  return <div ref={content} style={{ display: 'contents' }}>
    {result ? open && workout && <WorkoutSummary {...trialSummary(result, [...exercises, ...trialExercises(workout)])} trial
      routine={result.initialPlan.routineName} date={result.workoutDate} deload={false} manufacturers={manufacturers}
      backLabel={(origin ?? '홈') + '으로'} onBack={demo.close} reviewContent={<Card aria-label="체험 안내">
        <InlineNotice icon={<FeedbackIcon name="info" size={16} />}><strong>체험 운동을 완료했어요.</strong><br />체험한 운동은 운동 기록과 통계에 반영되지 않아요.</InlineNotice>
      </Card>} />
      : <CombinationMemoProvider key={trial.server.id} session={trial.memos} online>
        <LocalWorkoutScreen server={trial.server} editor={trial.controller} settings={settings} definitions={exercises} manufacturers={manufacturers}
          activities={source.activities} authorized={always} authenticated visible={open} recentApi={recentApi} onWorkoutChange={demo.onWorkoutChange}
          onHome={demo.close} onSettings={onSettings} openingSettings={openingSettings} backLabel={origin} />
      </CombinationMemoProvider>}
  </div>
}
