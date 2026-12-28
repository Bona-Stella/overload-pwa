import { useEffect, useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import type { AppTab } from '../../../src/app/types.ts'
import { SessionRecordCard } from '../../../src/features/history/RecordFeed.tsx'
import { HomePanel } from '../../../src/features/home/HomePanel.tsx'
import { activeWorkoutProgress } from '../../../src/features/home/active-workout.ts'
import { dayOfWeek } from '../../../src/features/home/model.ts'
import type { Overview, PlannedDay, StatisticsApi } from '../../../src/features/statistics/api.ts'
import type { WorkoutApi } from '../../../src/features/workout-online/api.ts'
import { previewOption } from './preview-mode.ts'
import { exercises, reviewHome, reviewSample, reviewToday, routinePlan, scope } from './routine-samples.ts'

const sample = reviewSample('normal')
const [original, alternate] = sample.routines
const preset = sample.schedule.presets[0]
const scheduled = { ...sample.schedule, appliedVersion: '1', timeZone: 'Asia/Seoul',
  presets: [{ ...preset, assignments: [{ dayOfWeek: dayOfWeek(reviewToday), routineId: original.id }] }, ...sample.schedule.presets.slice(1)] }
const rest = { ...scheduled, appliedVersion: '2', presets: [{ ...scheduled.presets[0], version: '2', assignments: [] }, ...scheduled.presets.slice(1)] }
const data = reviewHome(sample)
const rows = data.recentRows.map((row, index) => ({ ...row, recordCorrected: index !== 1,
  startedAt: row.workoutDate + ['T01:05:00Z', 'T00:11:00Z', 'T08:00:00+09:00'][index],
  timing: { ...row.timing, officialWorkoutMs: ['10000', '198000', '33000'][index] } }))
const finished = { ...sample.sessions[0], workoutDate: reviewToday, initialPlan: { ...routinePlan(sample.sessions[0]), routineId: original.id } }
const active = { ...finished, status: 'ACTIVE' as const, startedAt: new Date(Date.now() - 754_000).toISOString() }
const alternateFinish = { ...finished, id: sample.sessions[1].id, initialPlan: { ...finished.initialPlan, routineId: alternate.id } }
type Result = PlannedDay['achievement']['displayStatus']
type FixtureState = { result: Result; revision: number; resting?: boolean; visible?: boolean; active?: boolean;
  acknowledged?: boolean;
  finish?: 'default' | 'alternate'; fail?: boolean; denyStart?: boolean; deleted?: boolean; mismatch?: boolean;
  officialUnknown?: boolean; protectedView?: boolean; visit?: number; busy?: boolean; tabRefreshing?: boolean }
const cases = {
  full: { result: 'FULL', revision: 0 },
  partial: { result: 'PARTIAL', revision: 0 },
  below: { result: 'BELOW', revision: 0 },
  unverifiable: { result: 'UNVERIFIABLE', revision: 0 },
  pending: { result: 'PENDING', revision: 0 },
  resting: { result: 'REST', revision: 0, resting: true },
  active: { result: 'PENDING', revision: 0, active: true },
  protected: { result: 'PENDING', revision: 0, protectedView: true },
} satisfies Record<string, FixtureState>
const initial: FixtureState = cases[previewOption('home', cases, 'full')]
const held: { resolve: (overview: Overview) => void; overview: Overview }[] = []
let overviewReads = 0
const requests: string[] = []
let outcome = initial
const api = {
  routine: async (_scope: unknown, id: string) => data.routines.get(id),
  closed: async (_scope: unknown, query: unknown) => {
    requests.push(JSON.stringify(query))
    return { sessions: rows }
  },
} as unknown as WorkoutApi
function homeOverview({ result, resting, fail, mismatch, officialUnknown }: FixtureState): Overview {
  if (fail) throw Error('fixture overview failed')
  const previous = data.overview.plannedDays.find(day => day.date === reviewToday)!
  const day: PlannedDay = { ...previous, plan: resting ? null : mismatch ? alternate : original,
    status: resting ? 'REST' : result === 'UNVERIFIABLE' ? 'UNKNOWN' : result === 'PENDING' ? 'PENDING'
      : officialUnknown ? 'UNVERIFIABLE' : 'PLANNED',
    achievement: { ...previous.achievement, displayStatus: result, officialFraction: officialUnknown ? null : previous.achievement.officialFraction } }
  return { plannedDays: data.overview.plannedDays.map(value => value.date === day.date ? day : value) } as Overview
}
const statistics = { overview: async () => {
  overviewReads++
  const overview = homeOverview(outcome)
  return new Promise(resolve => held.push({ resolve, overview }))
} } as unknown as StatisticsApi
const interactiveStatistics = { overview: async () => homeOverview(initial) } as unknown as StatisticsApi

export default function HomeCompletionPreview({ interactive = false }: { interactive?: boolean }) {
  const [state, setState] = useState(initial)
  const [opened, setOpened] = useState('')
  const [tab, setTab] = useState<AppTab>('home')
  useEffect(() => {
    Object.assign(window, { homeCompletion: {
      update: (patch: Partial<FixtureState>) => { outcome = { ...outcome, ...patch }; setState(outcome) },
      release: () => held.splice(0).forEach(({ resolve, overview }) => resolve(overview)),
      pending: () => held.length,
      overviewReads: () => overviewReads,
      schedule: () => JSON.stringify(scheduled),
      requests, rows, alternateId: alternate.id, originalId: original.id,
    } })
  }, [])
  const closed = state.finish === 'default' ? finished : state.finish === 'alternate' ? alternateFinish : undefined
  const activeSession = state.active ? active : null
  const progress = activeSession ? { ...activeWorkoutProgress(activeSession, null, exercises), confirmedFinished: state.acknowledged } : undefined
  const visible = state.visible !== false && tab === 'home'
  return <AppShell authenticated tab={tab} onNavigate={setTab}>
    <div hidden={!visible}>
      <HomePanel scope={scope} routines={data.summaries} api={api} statistics={interactive ? interactiveStatistics : statistics}
        training={{ loading: false, canWrite: !state.denyStart, schedule: state.resting ? rest : scheduled,
          protection: state.protectedView ? 'ACTIVE' : undefined, refresh: () => {} } as Parameters<typeof HomePanel>[0]['training']}
        visible={visible} visit={state.visit ?? 0} refreshKey={String(state.revision)}
        active={activeSession} progress={progress}
        recentFinish={closed ? { id: closed.id, workoutDate: closed.workoutDate, routineId: closed.initialPlan.routineId,
          performed: true, recordsRevision: state.revision } : undefined}
        deletedRecords={state.deleted ? new Set([rows[0].id]) : undefined}
        attempt={false} busy={!!state.busy} tabRefreshing={state.tabRefreshing} localReady issue={null}
        onStart={async routine => { requests.push('start:' + routine.id) }} onResume={() => { requests.push('resume') }} onRetry={() => {}}
        onNavigate={() => {}} onOpen={setOpened} onInvalid={() => {}} />
    </div>
    {tab === 'history' && <section aria-label="기록 카드 비교"><SessionRecordCard row={rows[0]} onOpen={setOpened} /></section>}
    {opened && <output>{opened}</output>}
  </AppShell>
}
