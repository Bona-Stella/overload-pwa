import {addDays} from '../src/features/home/model.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {durationLabel,durationParts,durationSeconds} from '../src/components/duration.ts'
import {formatDuration} from '../src/features/workout/model.ts'
import {recordPreviewData,reviewRecordSession} from './fixtures/review/record-data.ts'
import {completedReview,workoutSample} from './fixtures/review/workout-samples.ts'
import {reviewToday} from './fixtures/review/routine-samples.ts'

test('time displays round once and normalize minute/hour boundaries without decimal seconds',()=>{
 for(const [ms,label,clock] of [[400,'0초','00:00:00'],[600,'1초','00:00:01'],[60600,'1분 1초','00:01:01'],[59999,'1분','00:01:00'],[3599600,'1시간','01:00:00'],[6600598,'1시간 50분 1초','01:50:01']]){
  assert.equal(durationLabel(ms),label);assert.equal(formatDuration(ms),clock)
 }
 assert.equal(durationLabel('9007199254740993'),'2501999792시간 59분 1초')
})
test('duration parts have no leading zeros and keep raw precision until an explicit edit',()=>{
 assert.deepEqual(durationParts('0'),{hours:'0',minutes:'0',seconds:'0'})
 assert.deepEqual(durationParts('3601'),{hours:'1',minutes:'0',seconds:'1'})
 for(const s of ['0.001','59.999','1230.125','86400'])assert.equal(durationSeconds(durationParts(s)),s)
})
test('a newly completed preview exercise without catalog classification cannot crash group or muscle searches',()=>{
 const data=workoutSample('workout-complete'),record=reviewRecordSession(completedReview(data))
 const preview=recordPreviewData(data.routines,data.schedule,data.sessions,[],false,[record])
 const range={fromDate:reviewToday,toDateExclusive:addDays(reviewToday,1)}
 for(const selection of [{dimension:'ALL'},{dimension:'REGION',target:'CHEST'},{dimension:'REGION',target:'LEGS'},...preview.definitions.flatMap(e=>e.muscles??[]).map(m=>({dimension:'MUSCLE',target:m.id}))]){
  const {days}=preview.trend(range,selection);assert.equal(days.length,1)
  assert.match(days[0].completedSets,/^\d+$/)
 }
})
