import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AppShell } from '../../src/app/AppShell.tsx'
import { CardioFocus } from '../../src/features/workout-flow/CardioFocus.tsx'
import { SessionCardioPlan, SessionExerciseSearch } from '../../src/features/workout-flow/WorkoutDialogs.tsx'
import { ClosedWorkoutView } from '../../src/features/workout-online/ClosedWorkout.tsx'
import { cardioMeasurementDraft } from '../../src/features/workout-online/cardio-measurement.ts'
import { bootstrap, session } from './workout-online-data.mjs'
import { checkCardioRecord, checkCardioTimeEditing } from './check-cardio-record.mjs'
import '../../src/index.css'
import '../../src/App.css'
import '../../src/features/workout-online/online.css'

const activity = { id: crypto.randomUUID(), activityId: crypto.randomUUID(), name: '실내 러닝', kind: 'TREADMILL', category: 'RUNNING', aliases: [] }
const plan = { ...activity, standardExerciseId: activity.id, targetSeconds: 1200, targetDistanceKm: '3.234567', intensity: null, inclinePercent: null, resistance: null }
const id = crypto.randomUUID()
const result = { activeMs: 1230000, timerMs: 1200000, corrected: true, distanceKm: '3.234567', averageBpm: 142,
  measurement: { actualSpeedKmh: '6.123456', distanceSource: 'MANUAL' } }
function recordScenario(plan, result) {
  const server = session({ status: 'FINISHED', endedAt: '2026-10-31T12:21:00Z', closedAt: '2026-10-31T12:21:00Z' })
  server.snapshot.state.appliedPlan.cardioActivities.push({ sessionActivityId: id, plan })
  server.snapshot.state.cardioResults.push({ id: crypto.randomUUID(), sessionActivityId: id, status: 'COMPLETED',
    occurredAt: server.endedAt, startedAt: server.startedAt, result })
  return { plan, result, state: { server, assessment: null, changes: null, copies: [], pending: null, busy: false, writable: true, issue: null, notice: '' } }
}

const rounded = { ...result, activeMs: 1000, timerMs: 1124, corrected: false, distanceKm: '0.002222', averageBpm: null,
  measurement: { actualSpeedKmh: '8', distanceSource: 'CALCULATED', actualInclinePercent: '0' } }
const zero = { ...result, distanceKm: '0', averageBpm: null,
  measurement: { actualSpeedKmh: '0', distanceSource: 'CALCULATED', actualInclinePercent: '0' } }
const scenarios = {
  default: recordScenario(plan, result),
  rounded: recordScenario(plan, rounded),
  manual: recordScenario(plan, { ...rounded, activeMs: 2000, corrected: true, distanceKm: '0.004444' }),
  short: recordScenario(plan, { ...rounded, activeMs: 2000, timerMs: 499, corrected: true, distanceKm: null, measurement: undefined }),
  over: recordScenario(plan, { ...rounded, activeMs: 86400000, timerMs: 86400001, corrected: true, distanceKm: null, measurement: undefined }),
  zero: recordScenario(plan, zero),
  long: recordScenario(plan, { ...result, activeMs: 86400000, distanceKm: '499.123456' }),
  bike: recordScenario({ ...plan, kind: 'BIKE', name: '실내 자전거' }, { ...zero, measurement: { ...zero.measurement, actualInclinePercent: null } }),
  outdoor: recordScenario({ ...plan, kind: 'OUTDOOR', name: '야외 러닝' }, { ...zero, measurement: { ...zero.measurement, actualInclinePercent: null } }),
  stairs: recordScenario({ ...plan, kind: 'STAIRS', name: '계단 오르기', targetDistanceKm: null }, { ...zero, distanceKm: null, measurement: undefined }),
  other: recordScenario({ ...plan, kind: 'OTHER', name: '기타 유산소', targetDistanceKm: null }, { ...zero, distanceKm: null, measurement: undefined }),
}
for (const scenario of [scenarios.rounded, scenarios.manual]) {
  localStorage.setItem('overload.cardio-estimate.v1:' + scenario.state.server.userId, 'on')
}
const controller = { edit: async body => { window.cardioSurface.correction = body.cardioCorrections[0]; return true } }
const catalog = [...bootstrap.exercises, ...Array.from({ length: 16 }, (_, i) => ({ ...bootstrap.exercises[0], id: crypto.randomUUID(), name: '테스트 웨이트 ' + (i + 1) }))]

function Fixture() {
  const [view, setView] = useState('review')
  const [modal, setModal] = useState(null)
  const [scenario, setScenario] = useState('default')
  const [draft, setDraft] = useState({ ...cardioMeasurementDraft(result), distanceSource: 'stored', correctedSeconds: null, bpm: '' })
  const record = scenarios[scenario]
  const estimate = scenario === 'rounded' || scenario === 'manual'
  window.cardioSurface ??= {}
  Object.assign(window.cardioSurface, { setView, setModal, setScenario, draft, checkCardioRecord, checkCardioTimeEditing })
  return <AppShell authenticated focused tab="home" onNavigate={() => {}}>
    {(view === 'review' || view === 'completed') && <CardioFocus activeMs={record.result.timerMs} navigation={null} editing={false} estimate={estimate}
      editTools={null} onEdit={() => {}} onCancelReview={() => {}} onUndo={() => setView('review')}
      onDraft={patch => setDraft(value => ({ ...value, ...patch }))}
      cardio={{ id, plan: record.plan, phase: view, draft, ...(view === 'completed' ? { result: record.result } : {}) }} />}
    {view !== 'review' && view !== 'completed' && <ClosedWorkoutView key={scenario} state={record.state} controller={controller} summary={view === 'summary'} />}
    {(modal === 'add' || modal === 'replace') && <SessionExerciseSearch replace={modal === 'replace'} exercises={catalog}
      onClose={() => setModal(null)} onSelect={exercise => { window.cardioSurface.selected = exercise.name; setModal(null) }} />}
    {(modal === 'cardio-add' || modal === 'cardio-edit') && <SessionCardioPlan
      activities={[activity]} index={1} plan={modal === 'cardio-edit' ? plan : undefined}
      onClose={() => setModal(null)} onSave={value => { window.cardioSurface.plan = value; setModal(null) }} />}
  </AppShell>
}
createRoot(document.getElementById('root')).render(<Fixture />)
