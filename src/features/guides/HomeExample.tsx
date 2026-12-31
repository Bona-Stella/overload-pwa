import { useState } from 'react'
import { HomeView } from '../home/HomePanel.tsx'
import { HomeTrainingHeader } from '../home/HomeTrainingHeader.tsx'
import { localToday } from '../statistics/period-selection.ts'
import { homeSteps } from './home.ts'
import { GuideLayer } from './GuideLayer.tsx'
import type { ExampleProps } from './guide-run.ts'
import { exampleRoutines, exampleSchedule, summary } from './routines.ts'

const ignore = () => {}

export default function HomeExample(run: ExampleProps) {
  const [today] = useState(localToday)
  const [routines] = useState(exampleRoutines)
  const [schedule] = useState(exampleSchedule)
  const [choice, choose] = useState(routines[0].id)
  const [notice, setNotice] = useState('')
  const { step } = run
  const visible = step === 1 ? [] : routines
  const move = (next: number) => { setNotice(''); run.move(next) }
  const ready = () => move(2)
  return <GuideLayer run={{ ...run, move }} steps={homeSteps} notice={notice}>
    <HomeView key={step} today={today} header={<HomeTrainingHeader />} active={null} localReady canStart
      issue={null} busy={false} attempt={false} todayRecord="empty" recentRows={[]} feedbackVisible={false}
      data={{ summaries: visible.map(summary), routines: new Map(visible.map(item => [item.id, item])),
        schedule: { assignments: [], version: '0' }, scheduleUnconfigured: true }}
      presetFilter={{ presets: schedule.presets, activeId: schedule.activeId, visit: 0 }}
      selection={{ override: step === 3 ? { date: today, routineId: choice } : null, setOverride: next => {
        if (next?.routineId) { choose(next.routineId); move(3) }
        else setNotice('휴식은 예시 운동에 포함되지 않아요. 루틴을 선택해 보세요.')
      } }}
      regularSetup={{ pending: false, blocked: false, create: ready, importFile: ready, schedule: ignore }}
      onStart={async () => setNotice('예시 운동이에요. 실제 운동은 홈에서 시작할 수 있어요.')}
      onOpen={ignore} onNavigate={ignore} onRetry={ignore} onResume={ignore} onRefresh={ignore} />
  </GuideLayer>
}
