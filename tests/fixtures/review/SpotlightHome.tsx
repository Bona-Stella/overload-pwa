import { useMemo, useState } from 'react'
import { HomeView } from '../../../src/features/home/HomePanel.tsx'
import { HomeTrainingHeader } from '../../../src/features/home/HomeTrainingHeader.tsx'
import { addDays, weekDates } from '../../../src/features/home/model.ts'
import type { Routine } from '../../../src/features/workout-online/types.ts'
import { Spotlight } from './SpotlightGuide.tsx'
import { initialOnboardingData, workoutReads } from './onboarding-data.ts'
import { routineSummary } from './routine-samples.ts'
import { guideCases, guideSteps } from './spotlight.ts'
import type { Step } from './spotlight.ts'

type GuideProps = { step: Step; onStep: (step: Step) => void; onClose: (result: 'skip' | 'complete') => void; hidden: boolean; returnReady: boolean }

export function SpotlightHome({ today, onCreate, onImport, onStart, ...guide }: GuideProps & {
  today: string; onCreate: () => void; onImport: () => void; onStart: (routine: Routine) => Promise<void>
}) {
  // These are presentation inputs only. The original HomePanel and its model stay untouched.
  const { routine, schedule, overview } = useMemo(() => {
    const seed = initialOnboardingData({ ...guideCases[0], count: 1 })
    const [fromDate] = weekDates(today)
    return { routine: seed.routines[0], schedule: seed.schedule,
      overview: workoutReads({ ...seed, today }).statistics.overview({ fromDate, toDateExclusive: addDays(fromDate, 7) }) }
  }, [today])
  const { step, onStep } = guide
  const [rest, setRest] = useState(0)
  const move = (index: number) => {
    const next = guideSteps[index - 1]
    if (next) { setRest(0); onStep(next.step) }
  }
  const routines = step === 1 ? [] : [routine]
  const override = step === 3 ? { date: today, routineId: routine.id } : null
  const ignore = () => {}
  return <Spotlight {...guide} steps={guideSteps} onStep={move}
    notice={step === 2 && rest ? '휴식은 예시 운동에 포함되지 않아요. 가슴·삼두를 선택해 보세요.' : undefined}>
    <HomeView key={step + '-' + rest} today={today} header={<HomeTrainingHeader />} active={null} localReady canStart
      issue={null} busy={false} attempt={false} todayRecord="empty" recentRows={[]} overview={overview}
      data={{ summaries: routines.map(routineSummary), routines: new Map(routines.map(item => [item.id, item])),
        schedule: { assignments: [], version: '0' }, scheduleUnconfigured: true }}
      presetFilter={{ presets: schedule.presets, activeId: schedule.activeId, visit: 0 }}
      selection={{ override, setOverride: next => {
        if (next?.routineId === routine.id) move(step + 1)
        else if (next?.routineId === null) setRest(value => value + 1)
      } }}
      regularSetup={{ pending: false, blocked: false, create: onCreate, importFile: onImport, schedule: ignore }}
      onStart={onStart} onOpen={ignore} onNavigate={ignore} onRetry={ignore} onResume={ignore} onRefresh={ignore} />
  </Spotlight>
}
