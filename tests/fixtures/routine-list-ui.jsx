// Isolated component fixture. Real React components/API validator, in-memory transport only.
import React, { useState } from 'react'
import { root } from './routine-ui.jsx'
import { routine, bootstrap, session, start } from './workout-online-data.mjs'
import { WorkspaceView } from '../../src/features/workout-online/WorkoutWorkspace.tsx'
import { useRoutineEditorRoutes } from '../../src/features/workout-online/useRoutineEditorRoutes.ts'
import { HomePanel } from '../../src/features/home/HomePanel.tsx'
import { DeloadPeriodPane } from '../../src/features/deload/DeloadPeriodPane.tsx'
import { useDeloadControls } from '../../src/features/deload/useDeloadControls.ts'
import { useTrainingSchedule } from '../../src/features/workout-online/useTrainingSchedule.ts'
import { WorkoutApiError } from '../../src/features/workout-online/api.ts'
import { AppShell } from '../../src/app/AppShell.tsx'
import { navigateBack, useScreenHistory } from '../../src/app/navigation.ts'
import { CombinationMemoProvider } from '../../src/features/workout-online/CombinationMemo.tsx'
import { reviewCombinationMemos } from './review/workout-model.ts'
import { addDays, dateInZone, dayOfWeek } from '../../src/features/home/model.ts'
import { analysisFixture, periodFixture } from './deload-ui-data.mjs'

const scope = { userId: routine.userId, dataGeneration: routine.dataGeneration }
const ids = [routine.id, '30000000-1111-4222-8333-000000000002', '30000000-1111-4222-8333-000000000003']
const treadmill = { id: 'ca000000-0000-4000-8000-000000000011', activityId: 'ca000000-0000-4000-8000-000000000001', category: 'RUNNING', name: '러닝머신', kind: 'TREADMILL', aliases: [] }
const cardio = (name, choice) => ({ id: crypto.randomUUID(), deletedAt: null, plan: { kind: 'TREADMILL', name, targetSeconds: 600, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null,
  ...(choice && { standardExerciseId: choice.id, activityId: choice.activityId }) } })
const longManufacturer = { id: crypto.randomUUID(), name: 'VeryLongUnbrokenManufacturerName'.repeat(3) }
const plans = [
  { ...structuredClone(routine), tag: 'PUSH', createdAt: '2026-11-01T00:00:00Z', name: '상체 PUSH · 매우 긴 루틴 이름의 말줄임 검토',
    weightPlacements: [
      routine.weightPlacements[0],
      { ...routine.weightPlacements[0], id: crypto.randomUUID(), exerciseName: '스쿼트' },
      { ...routine.weightPlacements[0], id: crypto.randomUUID(), exerciseName: '데드리프트 · 장문의 운동 이름으로 모바일 카드 배치 검토'.repeat(3),
        loadType: 'PLATE', manufacturerId: longManufacturer.id },
    ], cardioPlacements: [cardio('러닝머신', treadmill), cardio('트랙 러닝')] },
  { ...structuredClone(routine), id: ids[1], tag: 'CARDIO', createdAt: '2026-11-03T00:00:00Z', name: '달리기', weightPlacements: [], cardioPlacements: [cardio('야외 러닝')] },
  { ...structuredClone(routine), id: ids[2], tag: null, createdAt: '2026-11-02T00:00:00Z', name: '태그 없는 매우 긴 하체 루틴 이름', cardioPlacements: [] },
]
let calendar = { ...scope, version: '1', timeZone: 'Asia/Seoul', appliedAt: '2026-11-06T00:00:00Z', assignments: [{ dayOfWeek: 1, routineId: ids[0] }, { dayOfWeek: 3, routineId: ids[1] }, { dayOfWeek: 5, routineId: ids[0] }] }
let swapPeriod
let lastBulkDelete
let editedInactive
const ui = window.listUi = { ids, requests: [], selected: [], edited: [], deleted: [], started: [], routineWrites:[], invalid: [], activeError: false, versionConflict: false, loseAck: false }
const presetId = '90000000-0000-4000-8000-000000000011'
const additionalPresets = [
  { id: '90000000-0000-4000-8000-000000000012', assignments: [{ dayOfWeek: 1, routineId: ids[2] }, { dayOfWeek: 2, routineId: ids[0] }] },
  { id: '90000000-0000-4000-8000-000000000013', assignments: [{ dayOfWeek: 1, routineId: ids[0] }] },
  { id: '90000000-0000-4000-8000-000000000014', assignments: [] },
]
const transport = { workoutRequest: async (owner, path, method, body) => {
  if (owner !== scope.userId) throw Error('Fixture owner mismatch')
  if (path === '/api/v1/deload-periods/current') return { status: 200, data: { ...scope, period: swapPeriod ?? (ui.deloadPeriod ? periodFixture(dateInZone(new Date(), calendar.timeZone), ui.deloadPeriod) : null) } }
  if (path === '/api/v1/deload-analysis') return { status: 200, data: analysisFixture() }
  ui.requests.push({ path, method, body: structuredClone(body) })
  if (method === 'DELETE' && swapPeriod && path === '/api/v1/deload-periods/' + swapPeriod.id + '/routines') {
    if (lastBulkDelete?.requestId === body.requestId) return { status: 200, data: { ...scope, period: swapPeriod } }
    if (ui.bulkConflict) throw new WorkoutApiError('DELOAD_ROUTINE_VERSION_CONFLICT', 409)
    const ids = new Set(body.routines.map(routine => routine.id))
    swapPeriod = { ...swapPeriod, version: String(BigInt(swapPeriod.version) + 1n),
      routines: swapPeriod.routines.filter(routine => !ids.has(routine.id)),
      plans: swapPeriod.plans.filter(plan => !ids.has(plan.routineId)) }
    lastBulkDelete = body
    if (ui.loseBulkAck) { ui.loseBulkAck = false; throw new WorkoutApiError('NETWORK') }
    return { status: 200, data: { ...scope, period: swapPeriod } }
  }
  if (method === 'PUT' && swapPeriod && path === '/api/v1/deload-periods/' + swapPeriod.id + '/schedule') {
    if (body.expectedVersion !== swapPeriod.version) throw new WorkoutApiError('DELOAD_PERIOD_VERSION_CONFLICT', 409)
    const previous = swapPeriod.plans
    const dates = new Set(body.assignments.map(({ date }) => date))
    const changed = body.assignments.flatMap(({ date, routineId }) => {
      const plan = previous.find(candidate => candidate.routineId === routineId && dates.has(candidate.plannedDate))
      return plan ? [{ ...plan, id: crypto.randomUUID(), plannedDate: date }] : []
    })
    swapPeriod = { ...swapPeriod, version: String(BigInt(swapPeriod.version) + 1n),
      plans: [...previous.filter(plan => !dates.has(plan.plannedDate)), ...changed] }
    return { status: 200, data: { ...scope, period: swapPeriod } }
  }
  if (method === 'GET' && path === '/api/v1/weekly-schedule' && ui.scheduleReadError) throw Error('Schedule is temporarily unavailable')
  if (method === 'PUT') {
    if (ui.presetSamples && body.swapWeekStart && path === '/api/v1/weekly-schedule/presets/' + additionalPresets[0].id + '/assignments') {
      const base = editedInactive ?? { ...additionalPresets[0], presetVersion: '1' }
      if (body.expectedPresetVersion !== base.presetVersion) throw new WorkoutApiError('PRESET_VERSION_CONFLICT', 409)
      editedInactive = { ...base, assignments: structuredClone(body.assignments), presetVersion: String(BigInt(base.presetVersion) + 1n) }
    } else {
      if (path !== '/api/v1/weekly-schedule/presets/' + presetId + '/assignments') throw Error('Fixture requires V30 assignment endpoint')
      if (ui.activeError) throw new WorkoutApiError('ACTIVE_SESSION_EXISTS', 409)
      if (ui.versionConflict || body.expectedPresetVersion !== calendar.version) throw new WorkoutApiError('PRESET_VERSION_CONFLICT', 409)
      const changed = calendar.version === '0' || JSON.stringify(body.assignments) !== JSON.stringify(calendar.assignments)
      calendar = { ...calendar, assignments: structuredClone(body.assignments), version: (BigInt(calendar.version) + (changed ? 1n : 0n)).toString(), appliedAt: '2026-11-06T01:00:00Z' }
      if (ui.holdSwap && body.swapWeekStart) {
        ui.holdSwap = false
        await new Promise(resolve => { ui.releaseSwap = resolve })
      }
      if (ui.loseAck) { ui.loseAck = false; throw Error('응답 유실 · 입력 유지') }
    }
  }
  const value = { ...scope, stateVersion: calendar.appliedAt ? '1' : '0',
    activePresetId: presetId, autoEnabled: false, timeZone: calendar.timeZone, appliedAt: calendar.appliedAt,
    appliedScheduleVersion: calendar.appliedAt ? calendar.version : null, nextRotationAt: null,
    presets: [{ id: presetId, displayOrder: 1, presetVersion: calendar.version, rotationIncluded: false, assignments: structuredClone(calendar.assignments) },
      ...(ui.presetSamples ? additionalPresets.map((preset, i) => ({ ...preset, displayOrder: i + 2, presetVersion: '1', rotationIncluded: false,
        ...(i === 0 ? editedInactive : undefined) })) : [])] }
  if (ui.holdRead && method === 'GET') { ui.holdRead = false; return new Promise(resolve => { ui.releaseRead = () => resolve({ status: 200, data: value }) }) }
  return { status: 200, data: value }
} }
const summary = ({ id, name, version, tag, createdAt, weightPlacements, cardioPlacements }) => ({ id, name, version, tag, createdAt,
  scheduleSummary: { weightExerciseCount: weightPlacements.length, cardioExerciseCount: cardioPlacements.length,
    plannedWeightSets: String(weightPlacements.reduce((total, placement) => total + placement.setCount, 0)),
    representativeExerciseNames: [...weightPlacements.map(placement => placement.exerciseName), ...cardioPlacements.map(placement => placement.plan.name)].slice(0, 2) },
})
const summaries = plans.map(summary)
const api = { routine: async (_scope, id) => structuredClone(plans.find(p => p.id === id)), cardioChoices: async () => [], routines: async () => ({ ...scope, routines: summaries }), closed: async () => ({ ...scope, sessions: [], next: null }) }
const statistics = { overview: async (_scope, period) => ({ plannedDays: Array.from({ length: 7 }, (_, i) => {
  const date = addDays(period.fromDate, i), assignment = calendar.assignments.find(a => a.dayOfWeek === dayOfWeek(date)), plan = plans.find(p => p.id === assignment?.routineId)
  const review = ui.homeReviews?.[i] ?? (i === 0 ? ui.homeReview : null)
  const displayStatus = { pending: 'PENDING', completed: 'FULL', partial: 'PARTIAL', below: 'BELOW', missed: 'MISSED', rest: 'REST', unknown: 'UNVERIFIABLE' }[review]
    ?? (plan ? 'SCHEDULED' : 'REST')
  const performed = ['completed', 'partial', 'below'].includes(review)
  return { date, status: review === 'pending' ? 'PENDING' : displayStatus === 'REST' ? 'REST' : 'PLANNED',
    scheduleVersion: calendar.version, plan: displayStatus === 'REST' ? null : plan ?? null,
    reviewStatus: performed ? 'PERFORMED' : review === 'missed' ? 'MISSED' : null, reviewRevision: performed ? '1' : null,
    achievement: { displayStatus, plannedExercises: null, completedExercises: null, selectedSessionId: null,
      performedRoutine: null, officialFraction: performed ? { numerator: '1', denominator: review === 'completed' ? '1' : '2' } : null } }
}) }) }
function ReviewWorkspace() {
  const [memos] = useState(reviewCombinationMemos)
  const initial = { userId: scope.userId, scope, data: { ...bootstrap, manufacturers: [longManufacturer], scope, routines: summaries }, selected: null, active: null, detail: null, deviceId: null, attempt: null, status: 'ready', busy: false, localReady: true, copySaved: false, issue: null, notice: '' }
  const [state, setState] = useState(initial), [refresh, setRefresh] = useState(0), [tab, setTab] = useState('routines')
  const [deloadRoute, setDeloadRoute] = useState(null)
  const [bulkDetail, setBulkDetail] = useScreenHistory('deload-plan:bulk-fixture', null)
  const [bulkActive, setBulkActive] = useScreenHistory('routine-selection:fixture', false)
  const bulkMode = window.bulkRoutineFixture ? {
    active: bulkActive, enter: () => setBulkActive(true), exit: () => navigateBack(() => setBulkActive(false, true)),
  } : undefined
  const routes = useRoutineEditorRoutes(scope)
  const [controller] = useState(() => {
    let current = initial
    const update = patch => { current = { ...current, ...patch }; setState(current) }
    ui.setBusy = busy => update({ busy })
    ui.setActive = active => update({ active: active ? session() : null })
    ui.setAttempt = active => update({ attempt: active ? { ...scope, request: start, requestJson: JSON.stringify(start) } : null })
    ui.staleSelection = () => update({ selected: { ...plans[0], version: '0', weightPlacements: [{ ...plans[0].weightPlacements[0], exerciseName: 'STALE EXERCISE' }] } })
    return { getSnapshot: () => current, refresh: async () => setRefresh(n => n + 1), invalidateScope: error => ui.invalid.push(error?.code), select: async id => { ui.selected.push(id); update({ selected: plans.find(p => p.id === id) }) }, deleteRoutine: async () => { ui.deleted.push(current.selected?.id);update({selected:null});return true },
      deleteRoutines: async (_scope, targets) => {
        ui.bulkTargets = structuredClone(targets)
        if (ui.bulkConflict) return false
        const ids = new Set(targets.map(target => target.id))
        update({ data: { ...current.data, routines: current.data.routines.filter(routine => !ids.has(routine.id)) } })
        calendar = { ...calendar, version: String(BigInt(calendar.version) + 1n), assignments: calendar.assignments.filter(assignment => !ids.has(assignment.routineId)) }
        return true
      },
      removedRoutine: async () => null, saveRoutine:async body=>{
        ui.routineWrites.push(structuredClone(body))
        if (ui.loseSave) { ui.loseSave = false; return false }
        if (ui.publishSaved) {
          const saved = { ...scope, id: body.id, version: '1', name: body.name, tag: body.tag, createdAt: '2026-12-31T00:00:0' + ui.routineWrites.length + 'Z',
            weightPlacements: body.weightPlacements.map(p => ({ ...p, exerciseName: '벤치프레스', approvedWeightKg: p.initialWeightKg, deletedAt: null })),
            cardioPlacements: body.cardioPlacements.map(p => ({ ...p, deletedAt: null })) }
          plans.push(saved)
          update({ data: { ...current.data, routines: [...current.data.routines, summary(saved)] } })
        }
        return true
      },start:async()=>{ui.started.push(current.selected?.id)} }
  })
  const training = useTrainingSchedule(transport, scope, String(refresh), controller.invalidateScope)
  const controls = useDeloadControls({ transport, scope, enabled: !!window.weekSwapFixture, training, revision: String(refresh),
    onInvalid: controller.invalidateScope, current: () => true, prepareTransition: async () => true, readActive: async () => state.active })
  ui.enterDeloadSwap = () => {
    const startDate = addDays(dateInZone(new Date(), calendar.timeZone), -2)
    swapPeriod = periodFixture(startDate, { performedDates: [startDate], hasActivity: true })
    setRefresh(n => n + 1)
  }
  ui.enterDeloadBulk = () => {
    const period = periodFixture(dateInZone(new Date(), calendar.timeZone))
    swapPeriod = { ...period, plans: period.plans.slice(0,1) }
    setRefresh(n => n + 1)
  }
  ui.showHome = () => setTab('home')
  ui.setHomeReview = value => {ui.homeReview=value;setRefresh(n=>n+1)}
  ui.showRoutines = () => setTab('routines')
  ui.refresh = () => setRefresh(n => n + 1)
  ui.calendar = () => structuredClone(calendar)
  ui.remoteSwap = assignments => {
    calendar = { ...calendar, assignments, version: String(BigInt(calendar.version) + 1n) }
  }
  ui.setHomeSchedule = assignments => {
    calendar = { ...calendar, assignments, version: String(BigInt(calendar.version) + 1n) }
    setRefresh(n => n + 1)
  }
  ui.todayWeekday = () => dayOfWeek(dateInZone(new Date(), calendar.timeZone))
  ui.useUnregistered = () => { calendar = { ...calendar, version: '0', appliedAt: null, assignments: [] }; setRefresh(n => n + 1) }
  const activePeriod = training.period?.status === 'ACTIVE' ? training.period : null
  const [visible, setVisible] = useState(true)
  ui.hide = () => setVisible(false)
  ui.reveal = () => setVisible(true)
  return <AppShell authenticated tab={tab} focused={visible && tab === 'routines' && (routes.focused || !!bulkMode?.active)} routineEditor={visible && tab === 'routines' && routes.focused}
    displayTheme={bulkMode && activePeriod ? 'deload' : 'normal'} onNavigate={setTab}>
    <div hidden={tab !== 'routines'}>{visible && <CombinationMemoProvider session={memos} online={false}>
      {window.weekSwapFixture && activePeriod ? <DeloadPeriodPane period={activePeriod} today={dateInZone(new Date(), activePeriod.timeZone)}
        tab="routines" swapVisible={tab === 'routines'} header={null} records={{ sessionsVerified: true }} serverActive={state.active}
        writable={!training.loading} writePending={training.loading} inheritedLock={state.busy} controls={controls} exercises={[]} activities={[treadmill]} manufacturers={[]}
        controller={controller} route={bulkMode ? bulkDetail : deloadRoute} setRoute={bulkMode ? setBulkDetail : setDeloadRoute} navigationKey="swap-deload"
        bulkMode={bulkMode} publishPeriod={training.publishPeriod} refreshPeriod={training.refresh} />
        : <WorkspaceView state={state} controller={controller} api={api} activities={[treadmill]} training={training} enabled routes={routes}
          visible={tab === 'routines'} bulkMode={bulkMode} prepareScheduleSwap={window.weekSwapFixture ? async () => !controller.getSnapshot().attempt : undefined} />}
    </CombinationMemoProvider>}</div>
    {tab === 'home' && (activePeriod ? <DeloadPeriodPane period={activePeriod} today={dateInZone(new Date(), activePeriod.timeZone)}
      tab="home" header={null} records={{sessionsVerified:false}} serverActive={null} writable={false} inheritedLock={false}
      controls={{}} exercises={[]} activities={[treadmill]} manufacturers={[]} controller={controller} generalRoutines={summaries}
      onRoutines={() => setTab('routines')} onStart={async () => {}} onResume={() => {}}
      onRefresh={ui.refresh} onOpen={() => {}} onHistory={() => {}} route={null} setRoute={() => {}} navigationKey="review-deload" /> : <HomePanel scope={scope} routines={summaries} api={api} training={training} statistics={statistics} visit={refresh} refreshKey={String(refresh)} active={null} attempt={false} busy={false} localReady issue={null} onStart={async () => {}} onResume={() => {}} onRetry={() => {}} onNavigate={setTab} onOpen={() => {}} onInvalid={() => {}}/>)}
  </AppShell>
}
root.render(<ReviewWorkspace/> )
