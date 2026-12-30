import { emptyOverviewGroups } from './review/overview-groups.ts'
// Component-only fixture: real React DOM, WorkoutWorkspace and StatisticsPanel; no Backend claims.
import React from 'react'
import { createRoot } from 'react-dom/client'
import { AuthContext } from '../../src/features/auth/context.ts'
import { emptyAccount } from '../../src/features/auth/account.ts'
import { WorkoutWorkspace } from '../../src/features/workout-online/WorkoutWorkspace.tsx'
import { navigateTabRoot, useScreenHistory } from '../../src/app/navigation.ts'
import { AppShell } from '../../src/app/AppShell.tsx'
import { bootstrap, routine, session, USER, OTHER, DEVICE, EXERCISE, PLACEMENT, ROUTINE } from './workout-online-data.mjs'

const host = document.getElementById('root')
let root = createRoot(host)
const weights = count => ({ plannedSets: '0', completedSets: String(count), reps: String(count * 2), volumeLoadKg: null, setsWithoutVolume: '0' })
const held = []
window.boundaryRequests = []
const overviewData = (scope, period) => {
  const count = scope.userId === USER && scope.dataGeneration === '0' ? 7 : 0
  return { statistics: { ...scope, ...period, planCoverage: 'PARTIAL_SCHEDULE_HISTORY', plannedWorkoutDays: null, routineAchievementPercent: null,
    summary: weights(count), cardioActiveMs: '0', cardioWorkoutDays: '0', days: [], exercises: [], officialWorkoutMs: '0', cardio: [] },
    hasCompletedWorkout: true, completedSessions: 0, noPlannedWorkouts: false, effectiveWorkoutDays: null, unknownPlanDays: 1, unverifiableDays: 0, plannedDays: [], cardioByKind: [], plannedCardioMs: null, ...emptyOverviewGroups() }
}
window.boundaryOverview = (scope, period, signal) => {
  const value = overviewData(scope, period)
  const request = { scope, signal }; window.boundaryRequests.push(request)
  if (window.holdBoundaryRequest) { window.holdBoundaryRequest = false; request.held = true; return new Promise(resolve => held.push(() => resolve(value))) }
  return Promise.resolve(value)
}
window.releaseBoundaryResponses = () => held.splice(0).forEach(resolve => resolve())
window.boundaryWeightReview = (scope, id) => new Promise((resolve, reject) => {
  window.finishBoundaryWeightReview = scenario => {
    window.finishBoundaryWeightReview = null
    if (scenario === 'error') return reject(new Error('saved review unavailable'))
    const detail = window.boundaryState.detail ?? window.recordScenario
    const plan = detail.initialPlan.weightExercises[0]
    const advice = scenario === 'maintain' ? 'MAINTAIN' : scenario === 'unavailable' ? 'UNAVAILABLE' : 'INCREASE'
    const candidate = advice === 'INCREASE'
    resolve({ ...scope, sessionId: id, version: detail.version, routineVersion: '1', approvals: [],
      current: [{ sessionExerciseId: plan.sessionExerciseId, available: scenario !== 'blocked', approvedWeightKg: '25' }],
      frozen: scenario === 'empty' ? null : { schemaVersion: 1, sessionVersion: detail.version, assessedAt: detail.closedAt,
        exercises: [{ sessionExerciseId: plan.sessionExerciseId, sourcePlacementId: plan.sourcePlacementId,
          standardExerciseId: plan.standardExerciseId, name: plan.exerciseName, loadType: plan.loadType,
          recommendedWeightKg: candidate ? '30' : null, guidance: { sessionExerciseId: plan.sessionExerciseId, advice,
            referenceWeightKg: '25', plannedSetCount: 3, completedSetCount: 3, incomplete: false,
            sets: [1, 2, 3].map(ordinal => ({ performedSetId: crypto.randomUUID(), ordinal, reps: 10, contributes: candidate })) } }] } })
  }
})
const authentication = {
  getSnapshot: () => window.boundaryAuth,
  invalidateLocalWorkoutAccess() {},
  setDemoWorkout() {},
  async readDevices(userId, signal) {
    signal.throwIfAborted()
    if (userId !== window.boundaryAuth.userId) throw Error('Device fixture account changed')
    return { userId, currentDeviceId: null, devices: [] }
  },
}

function OverviewProbe() {
  const [tab, setTab] = React.useState('home')
  window.overviewProbe.showRecords = () => setTab('history')
  return <WorkoutWorkspace tab={tab} />
}

window.startOverviewProbe = independent => {
  window.resetBoundary()
  window.renderBoundary('A', '0', false, false, 'home')
  const { scope } = window.boundaryState
  const requests = []
  window.overviewProbe = {
    independent,
    requests,
    schedule: { activeId: ROUTINE, timeZone: 'Asia/Seoul', appliedVersion: '1', presets: [{ id: ROUTINE, version: '1', name: '검수 일정', assignments: [] }] },
    request: (userId, path, method, body, signal) => new Promise(resolve => {
      const url = new URL(path, location.origin)
      requests.push({ userId, path, method, body, signal, resolve: () => resolve({status: 200,
        data: overviewData({ ...scope, userId }, Object.fromEntries(url.searchParams))}) })
    }),
  }
  root.render(<AuthContext value={{ state: window.boundaryAuth, controller: authentication }}><OverviewProbe /></AuthContext>)
}

function SettingsRouteHarness() {
  const [view, setView] = useScreenHistory('boundary-settings', null)
  return <>
    <button onClick={() => setView('rest')}>휴식 화면 열기</button>
    <button onClick={() => setView('catalog')}>카탈로그 화면 열기</button>
    <WorkoutWorkspace tab="settings" restOpen={view === 'rest'} catalogOpen={view === 'catalog'}
      onSettingsBack={() => history.back()} onRestExitGuard={guard => { window.settingsExitGuard = guard }} />
  </>
}

function FinishRouteHarness() {
  const { scope, detail } = window.boundaryState
  const [tab] = useScreenHistory('boundary-tab', 'home')
  const [, setWorkout] = useScreenHistory('workout-view:' + scope.userId + ':' + scope.dataGeneration, null)
  return <><button id="test-open-workout" onClick={() => setWorkout(detail.id)}>운동 열기</button>
    <WorkoutWorkspace tab={tab} renderShell={(content, focused) => <AppShell authenticated tab={tab} focused={focused} onNavigate={() => {}}>{content}</AppShell>} onNavigate={async (next, replace, children) => {
      navigateTabRoot('boundary-tab', next, children, undefined, replace)
      return true
    }} />
  </>
}
window.renderBoundary = (owner = 'A', generation = '0', active = false, finishFlow = false, tab = 'history', refreshing = false) => {
  const userId = owner === 'A' ? USER : OTHER, scope = { userId, dataGeneration: generation }
  window.boundaryAuth = { status: owner === 'logout' ? 'anonymous' : owner === 'expired' ? 'unavailable' : 'authenticated', pending: null, userId, account: emptyAccount(), accountOpen: false, localWorkoutUserId: null }
  const detail = active ? session({ ...scope, editorDeviceId: DEVICE, ...(active === 'finished'
    ? { status: 'FINISHED', endedAt: '2026-10-31T12:30:00Z', closedAt: '2026-10-31T12:30:01Z' } : {}) }) : null
  if (finishFlow && active === 'finished' && window.boundaryState?.detail?.status === 'ACTIVE') {
    // The product publishes the finished session first, then marks it as finished on this device.
    window.boundaryState = { ...window.boundaryState, detail }
    window.commitBoundaryFinish?.(detail)
  }
  window.boundaryState = { userId, scope, data: { ...bootstrap, scope, routines: [] }, selected: null,
    active: detail?.status === 'ACTIVE' ? detail : null, detail, deviceId: DEVICE,
    attempt: null, status: refreshing ? 'loading' : 'ready', busy: refreshing, localReady: true, copySaved: finishFlow && !!detail, issue: null, notice: '' }
  root.render(<AuthContext value={{ state: window.boundaryAuth, controller: authentication }}>
    {finishFlow ? <FinishRouteHarness /> : tab === 'settings' ? <SettingsRouteHarness /> : <WorkoutWorkspace tab={tab} />}
  </AuthContext>)
}
window.closeActiveBoundary = async (editorDeviceId, cancelled = false) => {
  const frame = () => new Promise(requestAnimationFrame)
  window.resetBoundary()
  window.renderBoundary('A', '0', true, true)
  await frame()
  navigateTabRoot('boundary-tab', 'routines')
  await frame()
  document.querySelector('#test-open-workout').click()
  await frame()
  const { detail } = window.boundaryState
  const closedAt = new Date().toISOString()
  const closed = { ...detail, editorDeviceId, status: 'AUTO_CLOSED', version: '1', closedAt, ...(cancelled && { deletedAt: closedAt }) }
  window.boundaryState = { ...window.boundaryState, active: null, detail: closed }
  root.render(<AuthContext value={{ state: { ...window.boundaryAuth }, controller: authentication }}><FinishRouteHarness /></AuthContext>)
}
window.startBoundary = () => {
  window.resetBoundary()
  window.recordScenario = null
  navigateTabRoot('boundary-tab','home')
  const scope = {userId:USER,dataGeneration:'0'}
  const selected = {...routine,...scope}
  window.boundaryAuth = {status:'authenticated',pending:null,userId:USER,account:emptyAccount(),accountOpen:false,localWorkoutUserId:null}
  window.boundaryState = {userId:USER,scope,data:{...bootstrap,scope},selected,active:null,detail:null,
    deviceId:DEVICE,attempt:null,status:'ready',busy:false,localReady:true,copySaved:false,issue:null,notice:'',routineRefreshes:new Map()}
  window.startScenario = {listeners:new Set(),routine:selected,session:session({...scope,editorDeviceId:DEVICE}),posts:0}
  root.render(<AuthContext value={{state:window.boundaryAuth,controller:authentication}}>
    <WorkoutWorkspace tab="home" renderShell={(content,focused)=><AppShell authenticated tab="home" focused={focused} onNavigate={()=>{}}>{content}</AppShell>} />
  </AuthContext>)
}
window.openRecordBoundary = tab => {
  window.resetBoundary()
  navigateTabRoot('boundary-tab', tab)
  const scope = { userId: USER, dataGeneration: '0' }
  const ended = new Date()
  const workoutDate = ended.toISOString().slice(0, 10)
  window.recordScenario = { ...session({ ...scope, editorDeviceId: DEVICE, status: 'FINISHED', workoutDate,
    startedAt: new Date(ended.getTime() - 60000).toISOString(), endedAt: ended.toISOString(), closedAt: ended.toISOString(),
    achievement: { plannedExercises: '1', completedExercises: '1', unverifiableExercises: '0', performedExercises: '1',
      displayStatus: 'FULL', weight: { planned: 1, completed: 1, unknown: 0 }, cardio: { planned: 0, completed: 0, unknown: 0 } },
  }), routineName: '검수 루틴' }
  window.renderBoundary('A', '0', false, true, tab)
}
window.openGraphBoundary = () => {
  window.openRecordBoundary('history')
  const scope = window.boundaryState.scope
  const exercise = { standardExerciseId: EXERCISE, name: '벤치프레스', aliases: [], regionCode: 'CHEST', primaryMuscleName: '대흉근 중부', lastApprovalAt: '2026-11-01T09:00:00Z' }
  window.graphBoundary = {
    schedule: { activeId: ROUTINE, presets: [
      { id: ROUTINE, version: '1', name: '테스트 계획', assignments: [{ routineId: ROUTINE }] },
      { id: DEVICE, version: '1', name: '빈 계획', assignments: [] },
    ] },
    routineReads: 0,
    routine: async () => { window.graphBoundary.routineReads++; return { ...routine, ...scope } },
    plan: (scope, presetId) => {
      const hasRoutine = presetId === ROUTINE
      const { byDimension } = emptyOverviewGroups().plannedGroups
      if (hasRoutine) byDimension.frontBack[0].plannedSets = '3'
      const data = { ...scope, presetId, plannedSets: hasRoutine ? '3' : '0', plannedWorkoutDays: hasRoutine ? 1 : 0, byDimension }
      return hasRoutine ? new Promise(resolve => { window.releasePlan = () => resolve(data) }) : Promise.resolve(data)
    },
    exerciseDetail: async () => ({ id: EXERCISE, primaryMuscles: [], secondaryMuscles: [], frontBackSplit: 'FRONT', pplSplit: 'PUSH' }),
    growth: {
      search: async () => ({ exercises: [exercise], nextOffset: null }),
      history: (_owner, _id, period) => new Promise((resolve, reject) => {
        window.releaseGrowth = (failed = false) => {
          window.releaseGrowth = null
          if (failed) { reject(Error('unavailable')); return }
          resolve({ points: [{ id: PLACEMENT, approvedWeightKg: period === 'all' ? '30' : '25', previousWeightKg: '20',
            occurredAt: '2026-10-31T12:00:00Z', placementId: PLACEMENT, routineName: routine.name, sessionId: null }], nextCursor: null })
        }
      }),
    },
  }
}
window.resetBoundary = () => { root.unmount(); host.replaceChildren(); root = createRoot(host); window.boundaryRequests.length = 0; held.length = 0 }
window.renderBoundary()
