// Component test only: synthetic API data and a separate preview memo store.
import React from 'react'
import { createRoot } from 'react-dom/client'
import { RoutineForm } from '../../src/features/workout-online/RoutineForm.tsx'
import { WorkoutApi } from '../../src/features/workout-online/api.ts'
import { PLACEMENT, SESSION, SESSION_EXERCISE, routine, scope } from './workout-online-data.mjs'
import '../../src/index.css'
import '../../src/App.css'
import '../../src/features/workout-online/online.css'
import { SearchExerciseDetails } from '../../src/components/SearchExerciseDetails.tsx'
import { AppShell } from '../../src/app/AppShell.tsx'
import { CombinationMemoProvider } from '../../src/features/workout-online/CombinationMemo.tsx'
import { reviewCombinationMemos } from './review/workout-model.ts'
const squatId = '40000000-1111-4222-8333-000000000002'
const query = new URLSearchParams(location.search)
const equipmentTest = query.get('equipment')
const firstManufacturer = query.has('longManufacturer') ? '검수 플레이트 장비 대한민국 프리미엄 근력 운동 기구 제조사 인터내셔널' : 'A'
const manufacturers = [firstManufacturer, 'B', 'C'].map((name, index) => ({ id: `d3200000-0000-4000-8000-00000000010${index}`, name }))
if (query.has('popoverStress')) {
  manufacturers.push({ id: 'd3200000-0000-4000-8000-000000000104', name: firstManufacturer.repeat(3) })
  for (let index = 5; index <= 15; index++) manufacturers.push({
    id: 'd3200000-0000-4000-8000-' + String(index).padStart(12, '0'), name: '검수 제조사 ' + index,
  })
}
const edited=structuredClone(routine)
edited.weightPlacements[0]={...edited.weightPlacements[0],loadType:'PLATE',approvedWeightKg:'25'}
edited.weightPlacements.push({...edited.weightPlacements[0],id:'20000000-0000-4000-8000-000000000001',exerciseName:'스쿼트',loadType:'STACK',approvedWeightKg:'30'})
if (equipmentTest) Object.assign(edited.weightPlacements[0], { manufacturerId: manufacturers[0].id, approvedWeightKg: '55' })
if (equipmentTest === 'temporary') edited.weightPlacements[0].initialWeightKg = '60.123456'
window.ui={saved:[],closed:0,scheduleCalls:0,routineId:edited.id,secondId:edited.weightPlacements[1].id}
window.equipmentReads = []
const activities=[{id:'ca000000-0000-4000-8000-000000000011',activityId:'ca000000-0000-4000-8000-000000000001',aliases:['treadmill run'],category:'RUNNING',name:'러닝머신',kind:'TREADMILL'}]
const muscle = (number, groupCode, name, role) => ({
  id: 'd3200000-0000-4000-8000-' + String(number).padStart(12, '0'), groupCode, name, role,
})
const benchPrimary = muscle(2, 'CHEST', '대흉근 중부', 'PRIMARY')
const squatPrimary = muscle(28, 'LEGS', '대퇴사두근', 'PRIMARY')
const searchData = { schemaVersion: 1, exercises: [
  { id: edited.weightPlacements[0].standardExerciseId, name: '벤치프레스', aliases: ['Bench Press'],
    frontBackSplit: 'FRONT', pplSplit: 'PUSH', reviewedRegionCode: 'CHEST', firstPrimaryMuscleId: benchPrimary.id,
    muscles: [benchPrimary, muscle(1, 'CHEST', '대흉근 상부', 'PRIMARY'), muscle(23, 'ARMS', '삼두근', 'SECONDARY')] },
  { id: squatId, name: '바벨 스쿼트', aliases: ['Squat'],
    frontBackSplit: 'FRONT', pplSplit: 'LEGS', reviewedRegionCode: 'LEGS', firstPrimaryMuscleId: squatPrimary.id,
    muscles: [squatPrimary, muscle(30, 'LEGS', '대둔근', 'SECONDARY')] },
] }
const api = new WorkoutApi({ async workoutRequest(userId, path, method, body) {
  if (userId !== scope.userId) throw Error('Unexpected account in routine editor fixture')
  if (path === '/api/v1/workout-sessions/recent-performance/lookup' && method === 'POST') {
    const weight = equipmentTest ? await new Promise(resolve => window.equipmentReads.push({ items: body.items, resolve })) : null
    if (weight === 'failed') return { status: 503, data: null }
    const ended = { sessionId: SESSION, endedAt: '2026-12-03T12:00:00Z' }
    return { status: 200, data: { ...scope, items: body.items.map(({ key }) => ({ key,
      latestWeight: weight === null ? null : { ...ended, performedSetId: PLACEMENT, weightKg: weight },
      previousRepetitions: weight === null ? null : { ...ended, sessionExerciseId: SESSION_EXERCISE, sourcePlacementId: null, sets: [{ ordinal: 1, reps: 8 }] },
    })) } }
  }
  if (method !== 'GET' || body !== undefined) throw Error('Unexpected catalog request in routine editor fixture')
  const root = '/api/v1/standard-exercises/'
  if (path === root + 'search-data') return { status: 200, data: searchData }
  const exercise = searchData.exercises.find(item => path === root + item.id)
  if (!exercise) throw Error('Unknown exercise detail request in routine editor fixture')

  const { muscles, ...identity } = exercise
  const targets = role => muscles.filter(m => m.role === role).map(({ id, groupCode, name }) => ({ id, groupCode, name }))
  return { status: 200, data: { ...identity, exerciseType: 'WEIGHT', recordMethod: 'SETS_REPS',
    equipmentDescription: null, jointType: 'COMPOUND', instructionSteps: [], selectableForRoutine: true,
    primaryMuscles: targets('PRIMARY').map((muscle, index) => ({ ...muscle, primaryOrder: index + 1 })),
    secondaryMuscles: targets('SECONDARY'),
  } }
} })
const exercises = await api.catalog(scope.userId, new AbortController().signal)
const controller = { saveRoutine: async body => { window.ui.saved.push(body); return true }, invalidateScope: () => {}, removedRoutine: async () => null }
const memos = reviewCombinationMemos()
if (equipmentTest === 'replacement') {
  window.replacementMemoReads = []
  const prepareRead = memos.prepareRead.bind(memos)
  memos.prepareRead = async (combination, signal) => {
    await new Promise(resolve => window.replacementMemoReads.push({ combination, resolve }))
    await prepareRead(combination, signal)
  }
  const memo = { exerciseId: squatId, manufacturerId: null, loadType: null }
  memos.change(memo, '스쿼트 랙 높이 4')
  await memos.stage(memo)
}
function Fixture() {
  const [revision, setRevision] = React.useState(0)
  window.ui.refreshRecords = () => setRevision(current => current + 1)
  const temporarySave = equipmentTest === 'temporary' ? async body => { window.ui.saved.push(body); return true } : undefined
  return <AppShell authenticated focused tab="routines" onNavigate={() => {}}><SearchExerciseDetails api={api} userId={scope.userId}>
    <CombinationMemoProvider session={memos} online={false}>
      <RoutineForm routine={equipmentTest === 'create' ? null : edited} manufacturers={equipmentTest ? manufacturers : []}
        recentApi={api} recentScope={scope} recordsRevision={revision} memoSession={memos} activities={activities} generation="0" exercises={exercises}
        busy={false} controller={controller} temporarySave={temporarySave} onClose={() => window.ui.closed++} />
    </CombinationMemoProvider>
  </SearchExerciseDetails></AppShell>
}
export const root=createRoot(document.getElementById('root'))
root.render(<Fixture />)

window.loadRoutineList = () => import('./routine-list-ui.jsx')

window.loadAchievementIcon = () => import('../../src/components/AchievementIcon.tsx')
