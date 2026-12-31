import { WorkoutSummary } from '../workout-flow/WorkoutSummary.tsx'
import type { WeightSummary } from '../workout-flow/WorkoutSummary.tsx'
import type { SetResult } from '../workout-flow/types.ts'

export function ExampleSummary({ name, exercise, results, date, onBack, detail = false, elapsed = 720000 }: {
  name: string; exercise: string; results: SetResult[]; date: string; detail?: boolean; elapsed?: number; onBack: () => void
}) {
  const weight: WeightSummary = {
    id: 'example', name: exercise, planned: 3, goal: '목표 8–12회 × 3세트', loadType: results[0].loadType,
    results: results.map((result, i) => ({ id: i + 1, result, volume: (Number(result.kg) * result.reps).toFixed(6) })),
  }
  return <WorkoutSummary routine={name} date={date} elapsed={elapsed} deload={false}
    weights={[weight]} manufacturers={[]} cardio={[]} plannedSets={3} whole={results.length === 3}
    onBack={onBack} detail={detail} backLabel={detail ? '기록으로' : '운동 안내로'} />
}
