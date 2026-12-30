import { automaticCardioMs } from '../src/features/workout-online/validation.ts'
import { changedFields, correctedRecordFields, recordChangeGroups } from '../src/features/workout-online/record-changes.ts'
import { batchCorrection, correctionRequest, newCorrection } from '../src/features/workout-online/record-correction.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import ts from 'typescript'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {session,SESSION_EXERCISE as E,OTHER,missingTiming} from './fixtures/workout-online-data.mjs'
import {replacedDefinitions,replacedIds,replacedRecord} from './fixtures/review/replaced-record.ts'
import {recordSummary,recordKg} from '../src/features/workout-online/record-summary.ts'
import {achievementReasons,achievementDisplay} from '../src/features/statistics/display-achievement.ts'
import {summaryData} from '../src/features/workout-online/summary-data.ts'
import { compactDuration } from '../src/components/duration.ts'
import {recordRange} from '../src/components/record-time.ts'
registerHooks({load(url,context,next){
 if(url.endsWith('.css'))return {format:'module',source:'export default new Proxy({}, {get:(_,key)=>String(key)})',shortCircuit:true}
 if(url.endsWith('.tsx'))return {format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText}
 return next(url,context)
}})
const {previewClosedSummary}=await import('./fixtures/review/closed-records.ts')
const {SessionRecordCard}=await import('../src/features/history/RecordFeed.tsx')
const {RecentWorkout}=await import('../src/features/home/RecentWorkout.tsx')
const {WorkoutSummary}=await import('../src/features/workout-flow/WorkoutSummary.tsx')
const {WeightReview}=await import('../src/features/workout-flow/WeightReview.tsx')
const {SearchList}=await import('../src/components/SearchList.tsx')
const render=(component,props)=>renderToStaticMarkup(React.createElement(component,props))
export function mixedRecord(){
 const s=session({status:'FINISHED',endedAt:'2026-10-31T13:10:00Z',closedAt:'2026-10-31T13:10:00Z'})
 const goal={kind:'OUTDOOR',name:'야외 러닝',targetSeconds:1200,targetDistanceKm:'2.5',intensity:null,inclinePercent:null,resistance:null}
 s.initialPlan.cardioActivities=[{sessionActivityId:OTHER,sourcePlacementId:OTHER,plan:goal}]
 s.snapshot.state.appliedPlan.cardioActivities=[{sessionActivityId:OTHER,plan:goal}]
 s.snapshot.state.sessionExercises.push({id:OTHER,kind:'CARDIO',standardExerciseId:null})
 s.snapshot.state.performedSets=Array.from({length:3},(_,i)=>({id:'set'+i,sessionExerciseId:E,ordinal:i+1,weightKg:'25',reps:10,completedAt:'2026-10-31T12:30:00Z',manufacturerId:null,loadType:null,weightContext:{kind:'INITIAL_APPROVED',requestId:null}}))
 s.timing={officialWorkoutMs:'4200000',knownWorkoutMs:'4200000',timingStatus:'COMPLETE',observedWeightMs:'2400000',cardioActiveMs:'1200000',nonPerformingMs:'600000'}
 s.snapshot.state.timeline={schemaVersion:1,complete:true,throughAt:s.endedAt,phases:[
  {phase:'WEIGHT',sessionExerciseId:E,startedAt:s.startedAt,endedAt:'2026-10-31T12:40:00Z'},
  {phase:'PREPARE_OR_MOVE',sessionExerciseId:OTHER,startedAt:'2026-10-31T12:40:00Z',endedAt:'2026-10-31T12:50:00Z'},
  {phase:'CARDIO',sessionExerciseId:OTHER,startedAt:'2026-10-31T12:50:00Z',endedAt:s.endedAt},
 ]}
 s.snapshot.state.cardioResults=[{id:'cardio',sessionActivityId:OTHER,status:'COMPLETED',startedAt:'2026-10-31T12:50:00Z',occurredAt:s.endedAt,result:{timerMs:1200000,activeMs:1200000,corrected:false,distanceKm:'2.5',averageBpm:null}}]
 s.achievement = {
   plannedExercises:'2',completedExercises:'2',unverifiableExercises:'0',performedExercises:'2',displayStatus:'FULL',
   weight:{planned:1,completed:1,unknown:0},cardio:{planned:1,completed:1,unknown:0}
 }
 return s
}
test('shared record cards show compact actual/planned counts without changing record facts',()=>{
 const s=mixedRecord(),f=recordSummary(s),before=structuredClone(s)
 assert.deepEqual([f.totalMs,f.weightMs,f.cardioMs,f.inactiveMs],[4200000,2400000,1200000,600000])
 assert.deepEqual([f.completedSets,f.plannedSets,f.volumeKg,f.distanceKm],[3,3,'750','2.5'])
 assert.equal(f.status.kind,'complete');assert.deepEqual(achievementReasons(s),{})
 const row=previewClosedSummary(s),props={row,onOpen:()=>{}}
 const recent=render(SessionRecordCard,props)
 assert.match(recent,/10.31 · 토 · 21:00/);assert.match(recent,/총 1:10:00/)
 assert.match(recent,/웨이트 1\/1종목 · 유산소 1\/1종목/);assert.match(recent,/전체 완료/)
 assert.doesNotMatch(recent,/00:40|00:20|총 3세트|2.5km|750kg|총중량/)
 const unavailable=render(SessionRecordCard,{row,onOpen(){}})
 assert.doesNotMatch(unavailable,/상세 조회 필요|달성 확인 중|0\/0종목/);assert.match(unavailable,/총 1:10:00/);assert.deepEqual(s,before)
})
test('partial timing keeps confirmed time apart from official time and nonperformance',()=>{
 const s=mixedRecord()
 s.timing={...s.timing,officialWorkoutMs:'0',knownWorkoutMs:'3000000',timingStatus:'PARTIAL',observedWeightMs:null}
 const partial=recordSummary(s)
 assert.equal(partial.totalMs,0);assert.equal(partial.inactiveMs,600000);assert.equal(partial.weightMs,null)
 s.timing={...missingTiming}
 assert.equal(recordSummary(s).inactiveMs,null)
 assert.equal(compactDuration(-1),'—');assert.equal(compactDuration('14999'),'0:14')
 assert.equal(compactDuration('3599999'),'59:59');assert.equal(compactDuration('3600000'),'1:00:00')
 assert.equal(recordKg('99999999999999.999999'),'99,999,999,999,999.999999kg')
})

test('record cards show one server-confirmed correction tag next to the date, while Home omits it', () => {
 const row = previewClosedSummary(mixedRecord())
 const tag = /data-kind="corrected">수정됨/g
 for (const recordCorrected of [false, true]) {
  const props = { row: { ...row, version: '9', recordCorrected }, onOpen() {} }
  const record = render(SessionRecordCard, props)
  assert.equal([...record.matchAll(tag)].length, Number(recordCorrected))
  if (recordCorrected) assert.match(record, /<\/time><span[^>]* data-kind="corrected">수정됨<\/span>/)
  assert.doesNotMatch(render(RecentWorkout, props), /수정됨/)
 }
})
test('server reasons keep missing distance and unverifiable evidence visible together',()=>{
 const s=mixedRecord()
 s.achievement.displayStatus='BELOW'
 s.achievementDetails=[
  {sessionExerciseId:E,initialSlotId:E,kind:'WEIGHT',status:'BELOW',reasonCodes:['SETS_NOT_PERFORMED']},
  {sessionExerciseId:OTHER,initialSlotId:OTHER,kind:'CARDIO',status:'BELOW',reasonCodes:['DISTANCE_NOT_RECORDED','EVIDENCE_UNAVAILABLE']}
 ]
 assert.equal(achievementDisplay(s.achievement.displayStatus).kind,'missed')
 assert.deepEqual(achievementReasons(s),{[E]:['계획 세트 미수행'],[OTHER]:['거리 미기록','달성 여부 확인 불가']})
})
test('recent cards render the confirmed server verdict independently of inputs and detail availability',()=>{
 const s=mixedRecord();s.achievement.weight={planned:0,completed:0,unknown:0}
 const renderCard=()=>render(SessionRecordCard,{row:{...previewClosedSummary(s),routineName:'러닝'},onOpen:()=>{}})
 assert.match(renderCard(),/유산소 1\/1종목/)
 assert.match(renderCard(),/전체 완료/)
 s.achievement.displayStatus='UNVERIFIABLE';s.achievement.cardio={planned:1,completed:0,unknown:1}
 assert.match(renderCard(),/확인 불가/);assert.match(renderCard(),/일부 미확인/)
 s.achievement.displayStatus='PARTIAL';assert.match(renderCard(),/부분 완료/)
 s.achievement.displayStatus='BELOW';assert.match(renderCard(),/기준 미달/)
 assert.doesNotMatch(renderCard(),/강도 목표 미달/)
})
test('recent duration labels preserve whole seconds and unknown measurements',()=>{
 for(const [milliseconds,label] of [[2520000,'42:00'],[3600000,'1:00:00'],[4200000,'1:10:00'],[8100000,'2:15:00'],[3599999,'59:59'],[59999,'0:59'],[null,'0:00']]){
  const s=mixedRecord()
  s.timing=milliseconds===null?missingTiming:{...s.timing,officialWorkoutMs:String(milliseconds),knownWorkoutMs:String(milliseconds)}
  const before=structuredClone(s),html=render(SessionRecordCard,{row:previewClosedSummary(s),onOpen:()=>{}})
  assert.ok(html.includes('총 '+label),label)
  assert.deepEqual(s,before)
 }
})
test('detail uses three columns, actual six values and frozen approvals without repeated timestamps or controls',()=>{
 const s=mixedRecord(),data=summaryData(s),html=render(WorkoutSummary,{...data,detail:true,manufacturers:[],onBack:()=>{}})
 assert.match(html,/운동 기록 요약/);assert.match(html,/비수행 시간/);assert.match(html,/10:00/);assert.match(html,/총 3\/3세트 · 총 750kg/)
 assert.equal(recordRange(s.startedAt,s.endedAt,s.startedTimeZone,s.workoutDate),'10/31 · 토 · 21:00–22:10')
 const review={direction:'increase',referenceKg:'25',recommendedKg:'30',planned:1,completed:1,incomplete:false,sets:[{id:'set',reps:23,contributes:true}],approval:{nextWeightKg:'27.5',previousWeightKg:'25',occurredAt:'2026-11-15T10:33:49Z',source:'WORKOUT_REVIEW'}}
 const approved=render(WeightReview,{weights:[{id:E,name:'운동',results:[],review}],readOnly:true})
 assert.match(approved,/data-approval-direction="increase"><strong>27\.5kg/);assert.match(approved,/증량 완료/);assert.doesNotMatch(approved,/11:33|2026|당시 권고|<button|checkbox/)
 const reduced=render(WeightReview,{weights:[{id:E,name:'운동',results:[],review:{...review,approval:{...review.approval,previousWeightKg:'24',nextWeightKg:'20'}}}],readOnly:true})
 assert.match(reduced,/>24kg</);assert.match(reduced,/data-approval-direction="decrease"><strong>20kg/);assert.match(reduced,/감량 완료/)
 const pending=render(WeightReview,{weights:[{id:E,name:'운동',results:[],review:{...review,approval:undefined}}],readOnly:true})
 assert.match(pending,/30kg/);assert.match(pending,/미승인/);assert.doesNotMatch(pending,/증량 완료|감량 완료/)
})
test('a record lists replaced exercises once, in the order they were performed',()=>{
 const s=replacedRecord(mixedRecord()),ids=replacedIds,definitions=replacedDefinitions,before=structuredClone(s),data=summaryData(s,definitions)
 assert.deepEqual(data.weights.map(w=>w.name),['사이드 레터럴 레이즈','트라이셉스 오버헤드 익스텐션','딥스','머신 숄더 프레스'])
 assert.deepEqual(data.weights.map(w=>w.replacement),[{from:'머신 레터럴 레이즈',credited:true},undefined,{from:'펙 덱 플라이',credited:false},undefined])
 const html=render(WorkoutSummary,{...data,manufacturers:[],onBack(){}}),rows=html.split('class="recordItem"').slice(1)
 const [side,triceps,dips,press]=rows
 assert.match(side,/3\/4세트 · 총 360kg.*data-kind="replacement">대체 운동<\/span>.*머신 레터럴 레이즈에서 변경.*>12–20회 × 4세트<.*계획 세트 미수행/)
 assert.match(triceps,/기준 [\d.]+kg · 12–20회 × 2세트/);assert.doesNotMatch(triceps,/대체|변경|미수행/)
 assert.match(dips,/펙 덱 플라이에서 변경.*대체 인정 안 됨/);assert.doesNotMatch(dips,/대체 운동|미수행/)
 assert.match(press,/<b>0\/2세트<\/b>.*오늘 제외/);assert.doesNotMatch(press.split('</section>')[0],/완료한 세트 없음|미수행|총 0kg/)
 assert.match(side,/<small>덤벨<\/small>/);assert.doesNotMatch(html,/제조사 미지정|기준 미지정|세트 목표 미달/)
 assert.deepEqual(s,before)

 // Before the first set the server still names the planned exercise.
 s.snapshot.state.performedSets=s.snapshot.state.performedSets.filter(set=>set.sessionExerciseId!==ids.side)
 s.achievementDetails[0]={...s.achievementDetails[0],sessionExerciseId:ids.raise,reasonCodes:['SETS_NOT_PERFORMED']}
 const none=summaryData(s,definitions),last=none.weights.find(w=>w.id===ids.side)
 assert.deepEqual([last.replacement.credited,none.achievementReasons[ids.side]],[false,['계획 세트 미수행']])
 assert.deepEqual(none.weights.map(w=>w.name).slice(0,2),['트라이셉스 오버헤드 익스텐션','딥스'])

 // A deload is not judged, so the change stays visible without a tag or a warning mark.
 const deload=render(WorkoutSummary,{...data,deload:true,manufacturers:[],onBack(){}})
 assert.match(deload,/머신 레터럴 레이즈에서 변경/);assert.match(deload,/오늘 제외/);assert.doesNotMatch(deload,/대체 운동|대체 인정|계획 세트 미수행/)
})
test('cardio follows the order of completion and an excluded cardio is named once',()=>{
 const s=mixedRecord(),state=s.snapshot.state,[planned]=s.initialPlan.cardioActivities,[record]=state.cardioResults
 const activity=(sessionActivityId,name)=>({...planned,sessionActivityId,plan:{...planned.plan,name}})
 s.initialPlan.cardioActivities=[activity('a','걷기'),activity('b','러닝'),activity('c','사이클')]
 state.appliedPlan.cardioActivities=s.initialPlan.cardioActivities.slice(0,2).map(({sessionActivityId,plan})=>({sessionActivityId,plan}))
 state.cardioResults=[{...record,id:'ra',sessionActivityId:'a',occurredAt:'2026-10-31T13:10:00Z'},{...record,id:'rb',sessionActivityId:'b',occurredAt:'2026-10-31T12:55:00Z'}]
 s.achievementDetails=[{sessionExerciseId:'c',initialSlotId:'c',kind:'CARDIO',status:'BELOW',reasonCodes:['CARDIO_NOT_PERFORMED']}]
 const data=summaryData(s),html=render(WorkoutSummary,{...data,manufacturers:[],onBack(){}})
 assert.deepEqual(data.cardio.map(c=>c.plan.name),['러닝','걷기','사이클'])
 assert.match(html,/사이클.*오늘 제외/);assert.doesNotMatch(html,/계획 종목 미수행|수행 기록 없음/)
})
test('immediate summary uses the original set count and shows only saved cardio measurements',()=>{
 const s=mixedRecord(),state=s.snapshot.state
 state.appliedPlan.weightExercises[0].setCount=4
 state.cardioResults[0].result.measurement={actualSpeedKmh:'7.5',distanceSource:'MANUAL'}
 const renderSummary=()=>render(WorkoutSummary,{...summaryData(s),manufacturers:[],onBack(){}})
 const mixed=renderSummary()
 assert.match(mixed,/<h1[^>]*>운동 기록 요약<\/h1>/)
 assert.match(mixed,/10\.31 · 토 · 21:00–22:10/)
 assert.match(mixed,/총 3\/3세트 · 총 750kg/)
 assert.match(mixed,/수행 기록 1종목 · 목표 달성 1\/1/)
 assert.match(mixed,/20:00.*2\.5<\/span><small> km<\/small>/)
 assert.doesNotMatch(mixed,/직접 입력 거리/)
 assert.match(mixed,/<dt>평균 속도<\/dt><dd><span>7\.5<\/span><small> km\/h<\/small>/)
 assert.doesNotMatch(mixed,/평균 심박수|BPM/)
 assert.doesNotMatch(mixed,/경사도|운동 기록 메뉴|운동 기록 상세|<h2>중량 검토<\/h2>|중량 검토 결과를 확인하지 못했습니다/)

 s.initialPlan.weightExercises=[]
 state.appliedPlan.weightExercises=[]
 state.sessionExercises=state.sessionExercises.filter(e=>e.kind==='CARDIO')
 state.performedSets=[]
 assert.doesNotMatch(renderSummary(),/aria-label="웨이트 수행"/)
 assert.match(renderSummary(),/aria-label="유산소 수행"/)

 const weightOnly=mixedRecord()
 weightOnly.initialPlan.cardioActivities=[]
 weightOnly.snapshot.state.appliedPlan.cardioActivities=[]
 weightOnly.snapshot.state.cardioResults=[]
 const weightHtml=render(WorkoutSummary,{...summaryData(weightOnly),manufacturers:[],onBack(){}})
 assert.match(weightHtml,/aria-label="웨이트 수행"/)
 assert.doesNotMatch(weightHtml,/aria-label="유산소 수행"/)
})

test('summary and detail distinguish two saved cardio workouts from two missed original targets',()=>{
 const s=mixedRecord(), facts=s.snapshot.state
 const [planned]=s.initialPlan.cardioActivities, [performed]=facts.cardioResults
 s.initialPlan.weightExercises.push({...s.initialPlan.weightExercises[0],sessionExerciseId:'second-weight'})
 facts.appliedPlan.weightExercises.push({...facts.appliedPlan.weightExercises[0],sessionExerciseId:'second-weight'})
 facts.performedSets.push(...facts.performedSets.map(set=>({...set,id:'second-'+set.id,sessionExerciseId:'second-weight'})))
 s.initialPlan.cardioActivities=[
  {...planned,plan:{...planned.plan,kind:'TREADMILL',name:'러닝머신',targetSeconds:60,targetDistanceKm:'0.1'}},
  {...planned,sessionActivityId:'outdoor',plan:{...planned.plan,name:'야외 달리기',targetSeconds:60,targetDistanceKm:null}},
 ]
 facts.appliedPlan.cardioActivities=s.initialPlan.cardioActivities.map(({sessionActivityId,plan})=>({sessionActivityId,plan:{...plan,targetSeconds:1}}))
 facts.cardioResults=s.initialPlan.cardioActivities.map(({sessionActivityId},index)=>({
  ...performed,id:'actual-'+index,sessionActivityId,
  result:{...performed.result,activeMs:(index+1)*1000,timerMs:(index+1)*1000,distanceKm:'0.1'},
 }))
 Object.assign(s.achievement,{displayStatus:'PARTIAL',plannedExercises:'4',completedExercises:'2',performedExercises:'4',
  weight:{planned:2,completed:2,unknown:0},cardio:{planned:2,completed:0,unknown:0}})
 s.achievementDetails=s.initialPlan.cardioActivities.map(({sessionActivityId})=>({
  sessionExerciseId:sessionActivityId,initialSlotId:sessionActivityId,kind:'CARDIO',status:'BELOW',reasonCodes:['TIME_BELOW_GOAL']
 }))
 const data=summaryData(s)
 assert.equal(data.whole,false)
 assert.deepEqual(data.cardio.map(item=>item.plan.targetSeconds),[60,60])
 for(const detail of [false,true]){
  const html=render(WorkoutSummary,{...data,detail,manufacturers:[],onBack(){}})
  assert.match(html,/수행 기록 2종목 · 목표 달성 0\/2/)
  assert.match(html,/부분 완료/)
  assert.equal((html.match(/시간 목표 미달/g)??[]).length,2)
  assert.doesNotMatch(html,/전체 완료/)
 }
})
test('only the catalog opts into initially open results and tags',()=>{
 const props={query:'',onQuery:()=>{},options:[],onSelect:()=>{},onClear:()=>{},tags:{label:'운동 부위',selected:'ALL',options:[{id:'ALL',name:'전체'}],onSelect:()=>{}}}
 assert.doesNotMatch(render(SearchList,props),/운동 부위 필터/)
 assert.match(render(SearchList,{...props,defaultOpen:true}),/운동 부위 필터/)
})

test('the inner query clear control requires an open search with text and explicit opt-in', () => {
 const props = { query: '벤치', onQuery() {}, options: [], onSelect() {}, onClear() {} }
 for (const overrides of [{ defaultOpen: true }, { showQueryClear: true }, { defaultOpen: true, showQueryClear: true, query: '' }]) {
  assert.doesNotMatch(render(SearchList, { ...props, ...overrides }), /aria-label="검색어 삭제"/)
 }
 const html = render(SearchList, { ...props, defaultOpen: true, showQueryClear: true })
 assert.match(html, /aria-label="검색어 삭제"/)
 assert.match(html, /aria-label="검색어 지우기"/)
})

test('detail keeps one common title, distinguishes unknown timing from zero, and retains historical review states',()=>{
 const s=mixedRecord(),data=summaryData(s),facts={...data.recordFacts,weightMs:null,inactiveMs:null,cardioMs:0}
 const historicalWeights=[{id:E,name:'미승인 검토',results:[],review:{direction:'decrease',referenceKg:'25',recommendedKg:'20',planned:3,completed:3,incomplete:false,sets:[{id:'set',reps:4,contributes:true}]}}]
 const html=render(WorkoutSummary,{...data,recordFacts:facts,historicalWeights,detail:true,manufacturers:[],onBack(){}})
 assert.equal((html.match(/<h1\b/g)||[]).length,1);assert.match(html,/<h1[^>]*>운동 기록 상세<\/h1>/)
 assert.match(html,/aria-label="기록으로"/);assert.match(html,/전체 완료|부분 완료|기준 미달|확인 불가/)
 assert.match(html,/>—<\/strong><small>수행 시간/);assert.match(html,/>0:00<\/strong><small>수행 시간/)
 assert.match(html,/<details open=""><summary>/);assert.match(html,/미승인/);assert.match(html,/감량 검토/)
 assert.match(html,/중량 변경 승인 이력/);assert.doesNotMatch(html,/기록 보존 안내/);assert.match(html,/기록으로 돌아가기/)
})

test('detail labels cardio values and leaves a time adjusted during the workout unmarked',()=>{
 for(const corrected of [false,true]){
  const s=mixedRecord(),result=s.snapshot.state.cardioResults[0].result
  result.corrected=corrected;result.measurement={actualSpeedKmh:'7.5',distanceSource:'MANUAL'};result.averageBpm=125
  const before=structuredClone(s),data=summaryData(s),html=render(WorkoutSummary,{...data,detail:true,manufacturers:[],onBack(){}})
  assert.doesNotMatch(html,/class="corrected"/)
  assert.match(html,/<dt>실제 거리<\/dt><dd><span>2\.5<\/span><small> km<\/small>/)
  assert.doesNotMatch(html,/직접 입력 거리/)
  assert.match(html,/<dt>평균 속도<\/dt><dd><span>7\.5<\/span><small> km\/h<\/small>/)
  assert.doesNotMatch(html,/평균 심박수|125 BPM/)
  assert.match(html,/<dt>실제 활동 시간<\/dt><dd><span>20:00/)
  assert.doesNotMatch(html,/\(수정\)|자동 기록|자동으로 잰 시간/)
  assert.deepEqual(s,before)
 }
})

test('record metrics retain exact distance and display only actual values with grouped warnings', () => {
 const s=mixedRecord(), result=s.snapshot.state.cardioResults[0].result
 const plan=s.initialPlan.cardioActivities[0].plan
 Object.assign(plan,{kind:'TREADMILL',targetDistanceKm:'1.5',inclinePercent:'2.512345',intensity:{mode:'SPEED',value:'9.123456'},
   heartRateBpm:{min:120,max:160},cadence:{min:null,max:180}})
 result.distanceKm='1.45'
 result.measurement={actualSpeedKmh:'8.123456',actualInclinePercent:'3.512345',distanceSource:'MANUAL'}
 s.recordCorrected=true
 Object.assign(s.achievement,{displayStatus:'PARTIAL',completedExercises:'1',cardio:{planned:1,completed:0,unknown:0}})
 s.achievementDetails=[{sessionExerciseId:OTHER,initialSlotId:OTHER,kind:'CARDIO',status:'PARTIAL',reasonCodes:['DISTANCE_BELOW_GOAL']}]
 const before=structuredClone(s)
 const data=summaryData(s),html=render(WorkoutSummary,{...data,manufacturers:[],onBack(){}})
 assert.match(html,/1\.5km/)
 assert.match(html,/1\.45<\/span><small> km<\/small>/)
 assert.doesNotMatch(html,/직접 입력 거리/)
 assert.match(html,/2\.5%/)
 assert.match(html,/<dt>실제 경사도<\/dt><dd><span>3\.5<\/span><small> %<\/small>/)
 assert.match(html,/9\.1km\/h/)
 assert.match(html,/<dt>평균 속도<\/dt><dd><span>8\.1<\/span><small> km\/h<\/small>/)
 assert.doesNotMatch(html,/512345|123456/)
 assert.deepEqual(s,before)
 assert.match(html,/케이던스 180.*SPM 이하/)
 assert.doesNotMatch(html,/심박수|BPM/)
 assert.match(html,/거리 목표 미달/)
 assert.doesNotMatch(html,/강도 목표 미달/)
 assert.match(html,/data-kind="corrected">수정됨/)
 assert.doesNotMatch(html,/<dt>평균 심박수<\/dt>/)
 assert.doesNotMatch(html,/십자|전체 운동 시간 일부 확인/)
})

test('record history groups edits made after the end by version and leaves out changes made during the workout', () => {
  const record = createAudit('original', 'SET', 'CORRECTED', {weightKg:'20',reps:8}, {weightKg:'25',reps:10}, '2')
  const deleted = { ...createAudit('deleted', 'SET', 'DELETED', {weightKg:'25',reps:8}, null,'2'), recordId:'another-set' }
  const restored = { ...createAudit('restored', 'CARDIO', 'RECOVERED', null, {result:{activeMs:600000}}, '3'), recordedAt:'2026-11-18T03:03:00.000001Z' }
  const earlier = createAudit('earlier', 'SET', 'CORRECTED', {weightKg:'15',reps:8}, {weightKg:'20',reps:8})
  const simultaneous = createAudit('other', 'SET', 'DELETED', {weightKg:'15',reps:8}, null)
  const groups = recordChangeGroups([record, deleted, restored, earlier, simultaneous])
  assert.deepEqual(groups.map(group => group.id), ['version-3', 'version-2'])
  assert.equal(groups[0].entries[0].id, 'restored')
  assert.equal(groups.find(group => group.id === 'version-2').entries.length, 2)
  assert.deepEqual(changedFields(record).map(change => change.field), ['weight','reps'])
})

test('durable audit highlights current changed fields and defers derived distance and reverted values', () => {
  const server=mixedRecord(), set=server.snapshot.state.performedSets[0], cardio=server.snapshot.state.cardioResults[0]
  const original={...set,weightKg:'30',reps:10}
  const edited={...set,weightKg:'40',reps:11}
  const restoredWeight={...edited,weightKg:'30'}
  server.snapshot.state.performedSets[0]=restoredWeight
  const initialCardio={...cardio,result:{...cardio.result,activeMs:1200000,distanceKm:'2',measurement:{actualSpeedKmh:'6',distanceSource:'CALCULATED'}}}
  const correctedCardio={...cardio,result:{...initialCardio.result,corrected:true,activeMs:1500000,distanceKm:'2.5'}}
  server.snapshot.state.cardioResults[0]=correctedCardio
  const events=[
    {...createAudit('set-2','SET','CORRECTED',edited,restoredWeight,'3'),recordId:set.id},
    {...createAudit('set-1','SET','CORRECTED',original,edited,'2'),recordId:set.id},
    {...createAudit('cardio','CARDIO','CORRECTED',initialCardio,correctedCardio,'4'),recordId:cardio.id},
  ]
  const fields=correctedRecordFields(server,events)
  assert.deepEqual([...fields.get(set.id)],['reps'])
  assert.deepEqual([...fields.get(cardio.id)],['time'])
  assert.equal(correctedRecordFields(server,[]).size,0)
  const restored = {...correctedCardio, result:{...correctedCardio.result,timerMs:1200124,activeMs:1200000,corrected:false}}
  const manual = {...restored, result:{...restored.result,activeMs:1201000,corrected:true}}
  server.snapshot.state.cardioResults[0] = restored
  const restoreEvent = {...createAudit('restore','CARDIO','CORRECTED',manual,restored,'5'),recordId:cardio.id}
  assert.deepEqual([...correctedRecordFields(server,[restoreEvent]).get(cardio.id)],['time'])
  assert.equal(correctedRecordFields(server,[{...restoreEvent,changeContext:null}]).has(cardio.id),false)
  const back = {...createAudit('back','CARDIO','CORRECTED',restored,manual,'6'),recordId:cardio.id}
  server.snapshot.state.cardioResults[0] = manual
  assert.equal(correctedRecordFields(server,[restoreEvent,back]).has(cardio.id),false)
})

test('correction keeps explicit distance clearing independent of the automatic setting', () => {
 const s=mixedRecord(), record=s.snapshot.state.cardioResults[0]
 record.result.distanceKm=null
 const draft=newCorrection(s,record,true)
 draft.measurements={...draft.measurements,speed:'15'}
 const withCalculation=correctionRequest(draft).cardioCorrections[0]
 assert.equal(withCalculation.distanceKm,null)
 assert.equal(withCalculation.measurement.distanceSource,'CALCULATED')
 draft.measurements.distanceSource='manual'
 const withClearing=correctionRequest(draft).cardioCorrections[0]
 assert.equal(withClearing.distanceKm,null)
 assert.equal(withClearing.measurement.distanceSource,undefined)
})
test('unchanged seconds, manual edits and explicit automatic restore have distinct PATCH semantics', () => {
  const server = mixedRecord(), record = server.snapshot.state.cardioResults[0]
  for (const [timerMs, activeMs, corrected] of [[1124, 1000, false], [1124, 3000, true], [499, 1000, true]]) {
    record.result = { timerMs, activeMs, corrected, distanceKm: null, averageBpm: null }
    const draft = newCorrection(server, record)
    assert.equal(correctionRequest(draft), null)
    assert.equal(correctionRequest({ ...draft, bpm: '130' }), null)
    for (const fields of [{ measurements: { ...draft.measurements, speed: '8' } },
      { measurements: { ...draft.measurements, incline: '1' } }, { measurements: { ...draft.measurements, distance: '2', distanceSource: 'manual' } }]) {
      const [patch] = correctionRequest({ ...draft, ...fields }).cardioCorrections
      assert.equal('activeMs' in patch || 'corrected' in patch || 'timerMs' in patch, false)
    }
    const restore = automaticCardioMs(timerMs)
    if (timerMs === 499) assert.equal(restore, null)
    else {
      const patch = correctionRequest({ ...draft, activeMs: restore, corrected: false })?.cardioCorrections[0]
      assert.equal(restore, 1000)
      assert.equal(patch?.activeMs, activeMs === 1000 ? undefined : 1000)
      assert.equal(patch?.corrected, corrected ? false : undefined)
    }
  }
  record.result = { timerMs: 1124, activeMs: 1000, corrected: true, distanceKm: null, averageBpm: null }
  const draft = newCorrection(server, record)
  assert.deepEqual(correctionRequest({ ...draft, activeMs: automaticCardioMs(1124), corrected: false }).cardioCorrections,
    [{ id: record.id, corrected: false }])
  assert.equal(automaticCardioMs(86400001), null)
})

test('inline cardio uses known actual inputs to recalculate only distance and keeps original timer out of PATCH', () => {
  const server=mixedRecord(), record=server.snapshot.state.cardioResults[0]
  record.result={timerMs:1200125,activeMs:1200000,corrected:false,distanceKm:null,averageBpm:null}
  const draft=newCorrection(server,record)
  assert.equal(correctionRequest(draft),null)
  const measured=correctionRequest({...draft,measurements:{distance:'',speed:'8',speedSource:'manual'}}).cardioCorrections[0]
  assert.equal(measured.distanceKm,undefined)
  assert.deepEqual(measured.measurement,{actualSpeedKmh:'8'})
  assert.equal('timerMs' in measured,false)
  assert.equal('inclinePercent' in measured,false)
  const direct=correctionRequest({...draft,measurements:{distance:'3.123456',speed:'',distanceSource:'manual'}}).cardioCorrections[0]
  assert.equal(direct.measurement,undefined)
  assert.equal(direct.distanceKm,'3.123456')
})

function createAudit(id,recordKind,changeKind,before,after,version) {
  return {id,recordKind,recordId:id,changeKind,before,after,recordedAt:'2026-11-18T03:03:00Z',
    changeContext:version?{sessionVersion:version}:null}
}

test('one batch projects edits and deletion separately from its versioned request', () => {
  const server=mixedRecord()
  const [first, second]=server.snapshot.state.performedSets
  const cardio=server.snapshot.state.cardioResults[0]
  const drafts=new Map([
    [first.id, {...newCorrection(server,first),reps:String(first.reps+1)}],
    [second.id, {...newCorrection(server,second),reps:String(second.reps+1)}],
    [cardio.id, {...newCorrection(server,cardio),bpm:'130',measurements:{distance:'3',speed:'',distanceSource:'manual'}}],
  ])
  const batch=batchCorrection(server,drafts,new Set([second.id]))
  assert.equal(batch.body.expectedVersion,server.version)
  assert.deepEqual(batch.body.setCorrections.map(record=>record.id),[first.id])
  assert.deepEqual(batch.body.cardioCorrections.map(record=>record.id),[cardio.id])
  assert.equal(batch.body.cardioCorrections[0].distanceKm,'3')
  assert.equal('averageBpm' in batch.body.cardioCorrections[0],false)
  assert.deepEqual(batch.body.deletedPerformedSetIds,[second.id])
  assert.equal(batch.display.snapshot.state.performedSets.length,server.snapshot.state.performedSets.length)
  assert.equal(batch.display.snapshot.state.performedSets[1].reps,second.reps+1)
  assert.equal(batch.preview.snapshot.state.performedSets.length,server.snapshot.state.performedSets.length-1)
  assert.deepEqual([...correctedRecordFields(server,[],batch.display).get(first.id)],['reps'])
  const restored=batchCorrection(server,drafts,new Set())
  assert.equal(restored.body.setCorrections.length,2)
  assert.equal(server.snapshot.state.performedSets[0].reps,first.reps)
})

test('a batch keeps two cardio drafts and two weight corrections independent', () => {
  const server=mixedRecord()
  const [first,second]=server.snapshot.state.performedSets
  const [cardio]=server.snapshot.state.cardioResults
  const next={...structuredClone(cardio),id:crypto.randomUUID(),sessionActivityId:crypto.randomUUID()}
  server.snapshot.state.cardioResults.push(next)
  const drafts=new Map([
    [first.id,{...newCorrection(server,first),reps:'21'}],
    [second.id,{...newCorrection(server,second),reps:'22'}],
    [cardio.id,{...newCorrection(server,cardio),bpm:'130',measurements:{distance:'3',speed:'',distanceSource:'manual'}}],
    [next.id,{...newCorrection(server,next),bpm:'150',measurements:{distance:'4',speed:'',distanceSource:'manual'}}],
  ])
  const result=batchCorrection(server,drafts,new Set())
  assert.equal(result.errors.size,0)
  assert.deepEqual(result.body.setCorrections.map(row=>row.reps),[21,22])
  assert.deepEqual(result.body.cardioCorrections.map(row=>row.distanceKm),['3','4'])
  assert.ok(result.body.cardioCorrections.every(row => !('averageBpm' in row)))
  assert.deepEqual(result.preview.snapshot.state.cardioResults.map(row=>row.result.distanceKm),['3','4'])
  assert.deepEqual(result.preview.snapshot.state.cardioResults.map(row=>row.result.averageBpm),[null,null])
})
