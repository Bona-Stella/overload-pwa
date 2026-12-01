import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ExerciseSearch } from '/src/features/workout-online/ExerciseSearch.tsx'
import { EquipmentFields } from '/src/features/workout-online/EquipmentFields.tsx'
import { RoutineForm } from '/src/features/workout-online/RoutineForm.tsx'
import { WorkoutStore } from '/src/features/workout-online/storage.ts'
import * as model from '/src/features/workout-local/model.ts'
import { OfflineAccess } from '/src/features/workout-local/offline-access.ts'
import { scope, session, DEVICE, routine } from './workout-online-data.mjs'
import '/src/index.css'
import '/src/App.css'
import '/src/features/workout-online/online.css'

const check=(value,label)=>{if(!value)throw Error(label)},passed=[]
const raw=(name,version,upgrade)=>new Promise((resolve,reject)=>{const q=indexedDB.open(name,version);q.onupgradeneeded=()=>upgrade?.(q.result,q.transaction);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})
const transaction=(db,stores,action,mode='readwrite')=>new Promise((resolve,reject)=>{const tx=db.transaction(stores,mode);action(tx);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)})
const obsolete = name => raw(name, 2, db => db.createObjectStore('obsolete'))
async function databaseTests() {
  const other = await raw('another-app-sentinel', 1, db => db.createObjectStore('private'))
  await transaction(other, ['private'], tx => tx.objectStore('private').put('keep', 'sentinel'))
  localStorage.setItem('another-app-key', 'keep')
  const cache = await caches.open('another-app-cache')
  await cache.put('/sentinel', new Response('keep'))

  const name = 'overload.test.catalog.schema'
  const retired = await obsolete(name)
  await transaction(retired, ['obsolete'], tx => tx.objectStore('obsolete').put('discard', 'sentinel'))
  retired.close()
  const store = new WorkoutStore(indexedDB, () => DEVICE, name)
  check(await store.deviceId() === DEVICE, 'one current schema after opening obsolete storage')
  const inspected = await raw(name, 3)
  check([...inspected.objectStoreNames].join() === 'localWorkouts,meta,sessionCopies,startAttempts', 'only current stores exist')
  const server = session()
  await store.saveSession(scope, server)
  const base = await store.openLocal(server, () => true)
  const workout = model.applyLocalChange(base, draft => {
    const id = draft.currentExerciseId
    model.changeEquipment(draft, id, {manufacturerId:'80000000-1111-4222-8333-000000000001',loadType:'PLATE'})
    model.editDraft(draft, id, 1, {weight:'60',reps:'8'})
    model.completeSet(draft, id, 1, Date.parse(draft.startedAt) + 1000)
    model.changeEquipment(draft, id, {manufacturerId:'80000000-1111-4222-8333-000000000002',loadType:'STACK'})
    model.editDraft(draft, id, 2, {weight:'60',reps:'8'})
    model.completeSet(draft, id, 2, Date.parse(draft.startedAt) + 2000)
  })
  await store.saveLocal(workout, base.editVersion, () => true)
  const access = new OfflineAccess(store)
  access.scope(scope)
  await access.grant(workout, () => true)
  await store.close()
  const reopened = new WorkoutStore(indexedDB, () => crypto.randomUUID(), name)
  check(await reopened.deviceId() === DEVICE, 'current device survives reopening')
  check(JSON.stringify(await reopened.readLocal(workout)) === JSON.stringify(workout), 'current rest and completed records survive reopening')
  check(!!await new OfflineAccess(reopened).source(), 'valid offline permit survives reopening')

  const nextGeneration = session({dataGeneration: '42'})
  await reopened.saveSession(nextGeneration, nextGeneration)
  const keep = await reopened.openLocal(nextGeneration, () => true)
  const { rests, ...incompatible } = workout
  await transaction(inspected, ['localWorkouts'], tx => tx.objectStore('localWorkouts').put({
    ...incompatible, rest: rests[workout.currentExerciseId],
  }))
  check(await reopened.offlineSource() === null, 'invalid local document cannot be admitted offline')
  let denied = false
  let guardCalls = 0
  try { await reopened.openLocal(server, () => ++guardCalls === 1) } catch { denied = true }
  check(denied, 'a revoked writer cannot discard or recreate the document')
  const blockedRead = await new Promise(resolve => {
    const request = inspected.transaction('localWorkouts').objectStore('localWorkouts').get([
      workout.userId, workout.dataGeneration, workout.sessionId, workout.editorDeviceId, workout.writerEpoch,
    ])
    request.onsuccess = () => resolve(request.result)
  })
  check('rest' in blockedRead && !('rests' in blockedRead), 'revoked replacement rolls back')
  const replaced = await reopened.openLocal(server, () => true)
  check(Object.keys(replaced.rests).length === 0 && replaced.editVersion === '0' && replaced.snapshot.performedSets.length === 0, 'recreate from verified server without converting data')
  check(await reopened.offlineSource() === null, 'permit for discarded workout was removed')
  check(JSON.stringify(await reopened.readLocal(keep)) === JSON.stringify(keep), 'other generation stays intact')
  inspected.close()
  await reopened.close()
  check(localStorage.getItem('another-app-key') === 'keep' && await (await cache.match('/sentinel')).text() === 'keep', 'unrelated localStorage and cache stay intact')
  await new Promise(resolve => {
    const read = other.transaction('private').objectStore('private').get('sentinel')
    read.onsuccess = () => { check(read.result === 'keep', 'unrelated IndexedDB stays intact'); resolve() }
  })
  other.close()
  passed.push('현행 스키마·휴식 문서 재열기와 다른 데이터 세대 및 저장소 격리')

  const abortedName = 'overload.test.catalog.abort'
  const aborted = await obsolete(abortedName)
  aborted.close()
  const remove = IDBDatabase.prototype.deleteObjectStore
  IDBDatabase.prototype.deleteObjectStore = function (storeName) {
    remove.call(this, storeName)
    if (this.name === abortedName) throw Error('test upgrade failure')
  }
  const failing = new WorkoutStore(indexedDB, () => DEVICE, abortedName)
  let rejected = false
  try { await failing.deviceId() } catch { rejected = true } finally { IDBDatabase.prototype.deleteObjectStore = remove }
  const unchanged = await raw(abortedName, 2)
  check(rejected && unchanged.version === 2 && unchanged.objectStoreNames.contains('obsolete'), 'failed recreation is atomic')
  unchanged.close()

  const blockedName = 'overload.test.catalog.blocked'
  const holder = await obsolete(blockedName)
  const blockedStore = new WorkoutStore(indexedDB, () => DEVICE, blockedName)
  rejected = false
  try { await blockedStore.deviceId() } catch { rejected = true }
  check(rejected, 'blocked opener fails closed')
  holder.close()
  const kept = await raw(blockedName, 2)
  check(kept.version === 2 && kept.objectStoreNames.contains('obsolete'), 'failed blocked opener cannot replace the schema later')
  kept.close()

  const first=new WorkoutStore(indexedDB,()=>DEVICE,'overload.test.catalog.versionchange');await first.deviceId()
  const newer=await raw('overload.test.catalog.versionchange',4);check(newer.version===4,'versionchange closes active store connection')
  rejected=false;try{await first.deviceId()}catch{rejected=true}check(rejected,'older client cannot reopen or overwrite newer DB');newer.close()
  const fresh=new WorkoutStore(indexedDB,()=>DEVICE,'overload.test.catalog.fresh');await fresh.deviceId();await fresh.saveSession(scope,session());await fresh.close()
  const again=new WorkoutStore(indexedDB,()=>DEVICE,'overload.test.catalog.fresh');check((await again.copies(scope)).length===1,'fresh DB3 never resets');await again.close()
  passed.push('생성 실패 원자 롤백·탭 차단·상위 버전 fence·현행 v3 보존')
  return passed
}
const exercises=[{id:'40000000-1111-4222-8333-000000000001',name:'벤치프레스',aliases:['Bench Press','공통 별칭']},{id:'40000000-1111-4222-8333-000000000002',name:'덤벨 벤치프레스',aliases:['공통 별칭']}]
export function SearchFixture(){const[selected,setSelected]=useState(''),[equipment,setEquipment]=useState({manufacturerId:null,loadType:null});return <main className="page stack"><ExerciseSearch exercises={exercises} onSelect={x=>setSelected(x.id)} /><output id="selected">{selected}</output><EquipmentFields value={equipment} manufacturers={[]} onChange={setEquipment}/><output id="equipment">{JSON.stringify(equipment)}</output><ExerciseSearch exercises={[]} onSelect={()=>{}} />
  <RoutineForm routine={routine} generation={scope.dataGeneration} exercises={exercises} manufacturers={[]} busy={false} controller={{saveRoutine:async(body)=>{window.savedRoutine=body;return false},removedRoutine:async()=>({...routine,weightPlacements:[{...routine.weightPlacements[0],id:crypto.randomUUID(),deletedAt:new Date().toISOString()}]})}} onClose={()=>{}} />
  </main>}
window.catalogResult={status:'RUNNING',passed}
try{await databaseTests();createRoot(document.querySelector('#root')).render(<SearchFixture/>);window.catalogResult.status='UI_READY'}catch(error){window.catalogResult={status:'FAIL',passed,error:error.stack}}
