import assert from 'node:assert/strict'
import { test } from 'node:test'
import { session, scope } from './fixtures/workout-online-data.mjs'
import { hasActualPerformance } from '../src/features/home/achievement.ts'
import { loadRecent, RECENT_PAGE_LIMIT } from '../src/features/home/recent.ts'
import { routineTags, scheduleRoutineLabel } from '../src/features/home/tags.ts'

const value = (performed = 0) => session({status:'FINISHED',achievement:{
  plannedExercises:'1',completedExercises:'0',unverifiableExercises:'0',performedExercises:String(performed),
  displayStatus:'BELOW',weight:{planned:1,completed:0,unknown:0},cardio:{planned:0,completed:0,unknown:0}
}})
test('recent performance visibility follows the server count independent of planned achievement',()=>{
  assert.equal(hasActualPerformance(value()),false)
  assert.equal(hasActualPerformance(value(1)),true)
  assert.equal(hasActualPerformance(value(3)),true)
})
test('filtered recent list reads another page to fill three, retaining partial actuals and never deleting originals',async()=>{
  const calls=[], empty=value(), partial=value(1), full=value(3)
  const api={async closed(_s,cursor){calls.push(cursor);return cursor?{sessions:['partial','full2','full3'].map(id=>({id,deletedAt:null})),next:null}:{sessions:[{id:'deleted',deletedAt:'x'},{id:'empty',deletedAt:null}],next:{beforeClosedAt:'a',beforeId:'empty'}}},async detail(_s,id){return id==='empty'?empty:id==='partial'?partial:full}}
  const out=await loadRecent(api,scope,new AbortController().signal)
  assert.deepEqual(out.rows.map(r=>r.id),['partial','full2','full3']);assert.equal(calls.length,2);assert.equal(empty.snapshot.state.performedSets.length,0)
})
test('recent scan is bounded at 3 pages / 60 metadata entries and <=4 concurrent detail reads',async()=>{
  let pages=0,active=0,maximum=0,reads=0
  const api={async closed(){pages++;return {sessions:Array.from({length:20},(_,i)=>({id:pages+':'+i,deletedAt:null})),next:{beforeClosedAt:String(pages),beforeId:'x'}}},async detail(){reads++;maximum=Math.max(maximum,++active);await new Promise(r=>setTimeout(r,1));active--;return value()}}
  const out=await loadRecent(api,scope,new AbortController().signal);assert.equal(pages,RECENT_PAGE_LIMIT);assert.equal(reads,60);assert.equal(maximum,4);assert(out.limited);assert.equal(out.rows.length,0)
})
test('detail failures remain neutral candidates; account errors still stop the whole result',async()=>{
  const api={async closed(){return {sessions:[{id:'x',deletedAt:null}],next:null}},async detail(){throw Error('offline')}}
  const out=await loadRecent(api,scope,new AbortController().signal);assert.equal(out.rows.length,1);assert.equal(out.details.size,0);assert(out.failed)
  api.detail=async()=>{throw Object.assign(Error('boundary'),{code:'OWNER_MISMATCH'})};await assert.rejects(loadRecent(api,scope,new AbortController().signal),{code:'OWNER_MISMATCH'})
})
test('tag vocabulary is optional, never inferred from routine name',()=>{
  assert.deepEqual(routineTags,['PUSH','PULL','LEGS','FRONT','BACK','FULL','UPPER','LOWER','CARDIO','MIXED'])
  assert.equal(scheduleRoutineLabel('PUSH처럼 보이는 이름'),'PUSH처럼 보이는 이름');assert.equal(scheduleRoutineLabel('실제 긴 이름','FRONT'),'FRONT')
})
