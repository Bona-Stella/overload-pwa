import { useEffect, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { AppShell } from '../../src/app/AppShell.tsx'
import { useNavigationGuard, useScreenHistory } from '../../src/app/navigation.ts'
import { SearchExerciseDetails } from '../../src/components/SearchExerciseDetails.tsx'
import { AuthContext } from '../../src/features/auth/context.ts'
import { dateInZone } from '../../src/features/home/model.ts'
import { LocalWorkoutController } from '../../src/features/workout-local/controller.ts'
import { LocalWorkoutView } from '../../src/features/workout-local/LocalWorkoutFlow.tsx'
import { addCardio, changeWeight, editDraft, replaceWeight } from '../../src/features/workout-local/model.ts'
import { CombinationMemoProvider } from '../../src/features/workout-online/CombinationMemo.tsx'
import { CombinationMemoSession } from '../../src/features/workout-online/combination-memo-session.ts'
import { RoutineDetail } from '../../src/features/workout-online/RoutineDetail.tsx'
import { WorkoutStore } from '../../src/features/workout-online/storage.ts'
import { bootstrap, deloadSession, EXERCISE, routine, scope, session } from './workout-online-data.mjs'
import '../../src/index.css'
import '../../src/App.css'
import '../../src/features/workout-online/online.css'

const params = new URLSearchParams(location.search)
const deload = params.has('deload')
const workout = params.has('workout')
const tier = params.get('tier') ?? 'FREE'
const cardioId = '40000000-1111-4222-8333-000000000002'
const replacementId = '40000000-1111-4222-8333-000000000003'
const longName = '인클라인 체스트 프레스 어깨너비 손잡이 가슴 운동 장비'
const cardioPlan = { standardExerciseId: cardioId, activityId: '50000000-1111-4222-8333-000000000002', name: '실내 자전거', kind: 'BIKE',
  targetSeconds: 120, targetDistanceKm: '2', intensity: null, inclinePercent: null, resistance: null }
const names = { [EXERCISE]: longName, [cardioId]: cardioPlan.name, [replacementId]: '머신 체스트 프레스' }
const plan = { ...routine, name: deload ? '디로딩 임시 루틴' : '전신 루틴',
  weightPlacements: [{ ...routine.weightPlacements[0], exerciseName: longName, approvedWeightKg: '40', initialWeightKg: '40' }],
  cardioPlacements: [{ id: crypto.randomUUID(), plan: cardioPlan, deletedAt: null }] }
const startedAt = new Date(Date.now() - 120_000).toISOString()
const server = (deload ? deloadSession : session)({ startedAt, lastWorkoutSyncedAt: startedAt,
  workoutDate: dateInZone(new Date(startedAt), 'Asia/Seoul') })
if (!deload) server.initialPlan.weightExercises[0].exerciseName = longName
const settings = { ...bootstrap.settings, alerts: { ...bootstrap.settings.alerts, visual: 'DIM' },
  restMode: 'UNIFORM', uniformRestSeconds: 6 }
const store = new WorkoutStore(indexedDB, () => crypto.randomUUID(), 'exercise-detail-' + crypto.randomUUID())
const editor = new LocalWorkoutController(store, () => true)
const memo = new CombinationMemoSession(scope, {}, () => true, () => false, () => {})
const requests = []
let audioStarts = 0
window.AudioContext = class extends EventTarget {
  state = 'running'
  destination = {}
  get currentTime() { return performance.now() / 1000 }
  createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} } }
  createOscillator() { return { frequency: { value: 0 }, connect(gain) { return gain }, disconnect() {}, start() { audioStarts++ }, stop() {} } }
  async resume() { this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() {}
}
const api = {
  async exerciseDetail(owner, id, signal) {
    requests.push({ owner, id, action: 'detail' })
    if (window.exerciseReview.pauseRead) await new Promise(resolve => { window.exerciseReview.releaseRead = resolve })
    signal.throwIfAborted()
    if (window.exerciseReview.offline) throw Object.assign(new Error('offline'), { code: 'NETWORK' })
    if (window.exerciseReview.fail) throw Object.assign(new Error('missing'), { status: 404 })
    return { id, name: names[id], aliases: [id === cardioId ? 'Stationary bike' : 'Chest press'],
      exerciseType: id === cardioId ? 'CARDIO' : 'WEIGHT', recordMethod: id === cardioId ? 'DURATION' : 'SETS_REPS',
      pplSplit: 'PUSH', frontBackSplit: 'FRONT', instructionSteps: ['안정적인 자세로 동작을 진행합니다.'],
      primaryMuscles: id === cardioId ? [] : [{ id: 'd3200000-0000-4000-8000-000000000001', name: '대흉근 상부', groupCode: 'CHEST', primaryOrder: 1 }],
      secondaryMuscles: id === cardioId ? [] : [{ id: 'd3200000-0000-4000-8000-000000000002', name: '삼두근', groupCode: 'ARMS' }] }
  },
  async exerciseDemoVideo(owner, id) { requests.push({ owner, id, action: 'video' }); return null },
}
const review = window.exerciseReview = {
  requests, ready: !workout, guardCalls: 0, audioStarts: () => audioStarts, offline: false, fail: false,
  snapshot: () => editor.getSnapshot(), stored: () => store.readLocal(editor.getSnapshot().workout),
  replace: () => editor.change(value => replaceWeight(value, value.currentExerciseId, replacementId, names[replacementId])),
}

function Fixture() {
  const state = useSyncExternalStore(editor.subscribe, editor.getSnapshot)
  const [route, setRoute] = useScreenHistory('workout-view:' + scope.userId, null)
  useNavigationGuard(() => { review.guardCalls++; return !workout })
  useEffect(() => {
    if (!workout) return
    if (!route) setRoute(server.id, true)
    void store.saveSession(scope, server).then(async () => {
      await editor.open(server, false)
      if (!editor.getSnapshot().writable) throw Error('Fixture open: ' + editor.getSnapshot().issue)
      return editor.change((value, now) => {
        const first = value.currentExerciseId
        value.warmupCompleted = true
        changeWeight(value, first, '42.5', false, now)
        editDraft(value, first, 1, { reps: '9' })
        addCardio(value, cardioPlan)
        value.currentExerciseId = first
      })
    }).then(saved => { review.ready = saved; review.issue = editor.getSnapshot().issue }).catch(error => { review.issue = error.message })
    return () => editor.stop()
  }, [])
  return <AuthContext value={{ state: { status: 'authenticated', tier: tier === 'DEMO' ? 'TEST' : tier, publicDemoDeviceId: tier === 'DEMO' ? 'sample-device' : undefined } }}>
    <AppShell authenticated focused tab={workout ? 'home' : 'routines'} displayTheme={deload ? 'deload' : 'normal'} onNavigate={() => {}}>
      <CombinationMemoProvider session={memo} online={false}>
        <SearchExerciseDetails api={api} userId={scope.userId} workout={workout}>
          {workout ? <LocalWorkoutView settings={settings} state={state} controller={editor} definitions={bootstrap.exercises} /> :
            <RoutineDetail routine={plan} exercises={bootstrap.exercises} activities={[]} manufacturers={[]} onBack={() => {}}
              managementBlocked showSchedule={false} temporary={deload} />}
        </SearchExerciseDetails>
      </CombinationMemoProvider>
    </AppShell>
  </AuthContext>
}
createRoot(document.getElementById('root')).render(<Fixture />)
