import {GrowthPanel} from '../../src/features/statistics/GrowthPanel.tsx'
import {RecordChart} from '../../src/features/statistics/RecordChart.tsx'
import '../../src/features/statistics/statistics.css'
// Component-only deterministic regression fixture. No API, IndexedDB or real account.
import React,{useCallback,useEffect,useState,useSyncExternalStore} from 'react'
import {createRoot} from 'react-dom/client'
import {LocalWorkoutController} from '../../src/features/workout-local/controller.ts'
import {LocalStoreError, WorkoutStore} from '../../src/features/workout-online/storage.ts'
import {addCardio,addWeight,changeEquipment,changeWeight,createLocalWorkout,editDraft,exerciseRest,startExercise,updateTargets} from '../../src/features/workout-local/model.ts'
import {WorkoutFrame,WeightRecommendation} from '../../src/features/workout-flow/WorkoutFrame.tsx'
import {Button} from '../../src/components/ui.tsx'
import {ClosedWorkout,ClosedWorkoutView} from '../../src/features/workout-online/ClosedWorkout.tsx'
import {SavedWeightReview} from '../../src/features/workout-online/SavedWeightReview.tsx'
import {LocalWorkoutView} from '../../src/features/workout-local/LocalWorkoutFlow.tsx'
import {AccountRestAlertSettings} from '../../src/features/settings/AccountRestAlertSettings.tsx'
import {cachedWorkoutSettings,cacheWorkoutSettings} from '../../src/features/workout-online/workout-settings.ts'
import {useProgressAssessment} from '../../src/features/workout-local/useProgressAssessment.ts'
import {AppShell} from '../../src/app/AppShell.tsx'
import {changeScreenPath, navigateBack} from '../../src/app/navigation.ts'
import {LoginScreens} from '../../src/features/auth/LoginScreens.tsx'
import {AuthContext} from '../../src/features/auth/context.ts'
import {AuthApi} from '../../src/features/auth/api.ts'
import {AuthController} from '../../src/features/auth/controller.ts'
import {WorkoutApi} from '../../src/features/workout-online/api.ts'
import {WorkoutOnlineController} from '../../src/features/workout-online/controller.ts'
import {WorkoutHandoff} from '../../src/features/workout-online/WorkoutHandoff.tsx'
import {CombinationMemoProvider} from '../../src/features/workout-online/CombinationMemo.tsx'
import {reviewCombinationMemos} from './review/workout-model.ts'
import {LocalWorkoutScreen} from '../../src/features/workout-local/LocalWorkoutScreen.tsx'
import {CardioFocus} from '../../src/features/workout-flow/CardioFocus.tsx'
import {session,deloadSession,bootstrap,USER,OTHER} from './workout-online-data.mjs'
import {handoffTransport} from './handoff-transport.mjs'
import '../../src/index.css'
import '../../src/App.css'
import '../../src/features/workout-online/online.css'
const activeStartedAt = new Date(Date.now() - 60_000).toISOString()
const equipmentMode = new URLSearchParams(location.search).get('equipment')
const workC = new URLSearchParams(location.search).has('work-c')
const activeSession = (equipmentMode === 'deload' ? deloadSession : session)({ startedAt: activeStartedAt, lastWorkoutSyncedAt: activeStartedAt })
const equipmentReads = []
const backgroundWeightReads = []
const equipmentApi = { recentPerformance: (_scope, items, signal) => new Promise((resolve, reject) => {
  const respond = weightKg => weightKg === 'failed' ? reject(new Error('Offline fixture'))
    : resolve({ items: items.map(({ key }) => ({ key, latestWeight: weightKg === null ? null : { weightKg } })) })
  if (equipmentMode && items[0].key.startsWith('[')) {
    backgroundWeightReads.push(items)
    respond(null)
  } else if (equipmentMode) equipmentReads.push({ items, signal, respond })
  else respond(null)
}) }
const manufacturers = [{ id: 'd3200000-0000-4000-8000-000000000100', name: '검수 플레이트 장비' }]
let stored=createLocalWorkout(activeSession,bootstrap.settings),gate=null,release=null,failNextDraft=false
stored.warmupCompleted=true
if (workC) {
 const first = stored.currentExerciseId
 const standardId = activeSession.initialPlan.weightExercises[0].standardExerciseId
 updateTargets(stored, first, 2, 6, 10)
 addWeight(stored, standardId, '다음 웨이트', undefined, { manufacturerId: null, loadType: 'STACK' })
 updateTargets(stored, stored.currentExerciseId, 1, 6, 10)
 changeWeight(stored, stored.currentExerciseId, '20', false, Date.now())
 addCardio(stored, { kind: 'OTHER', name: '준비된 유산소', targetSeconds: 60, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null })
 const planned = stored.snapshot.appliedPlan.cardioActivities[0]
 stored.initialPlan.cardioActivities.push({ ...structuredClone(planned), sourcePlacementId: crypto.randomUUID() })
 stored.currentExerciseId = first
}
editDraft(stored,stored.currentExerciseId,1,{reps:'8'})
const c=new LocalWorkoutController({readLocal:async()=>structuredClone(stored),openLocal:async()=>structuredClone(stored),saveLocal:async(next,expected,guard)=>{
 if(gate)await gate
 if(!guard()||expected!==stored.editVersion)throw Error('Fixture write conflict')
 if(failNextDraft){failNextDraft=false;throw new LocalStoreError()}
 stored=structuredClone(next)
}},()=>true,async()=>({held:()=>true,release(){}}))
window.feedbackAudio={starts:0,stops:0,resumes:0}
window.AudioContext=class extends EventTarget{
 state='running';destination={};started=performance.now()
 constructor(){super();window.feedbackAudio.context=this}
 get currentTime(){return (performance.now()-this.started)/1000}
 createGain(){return{gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}
 createOscillator(){
  const context=this
  let timer
  return {frequency:{value:0},connect(g){return g},disconnect(){},start(){
   window.feedbackAudio.starts++
   window.feedbackAudio.onStart?.()
  },stop(at){
   clearTimeout(timer)
   if(at===undefined)window.feedbackAudio.stops++
   else timer=setTimeout(()=>this.onended?.(),Math.max(0,(at-context.currentTime)*1000))
  }}
 }
 async close(){this.state='closed'} async suspend(){this.state='suspended';this.dispatchEvent(new Event('statechange'))} async resume(){window.feedbackAudio.resumes++;this.state='running';this.dispatchEvent(new Event('statechange'))}
}
window.feedback={
 c,ready:false,equipmentReads,backgroundWeightReads,
 currentRest:()=>exerciseRest(c.getSnapshot().workout)??null,
 rest:(seconds,middleAt)=>c.change((w,now)=>{
   const id=w.currentExerciseId, startedAt=new Date(now).toISOString(), last=w.snapshot.performedSets.find(set=>set.id===w.restAudioSetId)
   if(last)last.completedAt=startedAt
   w.rests[id]={sessionExerciseId:id,ordinal:last?.ordinal??1,startedAt,endsAt:new Date(now+seconds*1000).toISOString(),seconds,middleAt}
 }),
 hold(){gate=new Promise(r=>release=r)},release(){gate=null;release?.()},failDraft(){failNextDraft=true},
 title:name=>c.change(w=>{w.exerciseNames[w.currentExerciseId]=name}),
 draft:(ordinal, value)=>c.change(w=>editDraft(w,w.currentExerciseId,ordinal,value)),
 plateSetup:(loadType,value)=>c.change((w,now)=>{
   const id=w.currentExerciseId
   changeEquipment(w,id,{manufacturerId:null,loadType})
   if(value===null)delete w.weights[id]
   else changeWeight(w,id,value,false,now)
 }),
 stored:()=>stored
}
const recordServer=session({status:'FINISHED',endedAt:'2026-10-31T12:30:00Z',closedAt:'2026-10-31T12:30:01Z'})
recordServer.initialPlan.weightExercises=[]
recordServer.snapshot.state.appliedPlan.weightExercises=[]
recordServer.snapshot.state.sessionExercises=[]
const reviewExercises=[]
for(const [i,name]of ['슈퍼 버티컬 체스트 프레스','케이블 오버헤드 트라이셉스 익스텐션','머신 숄더 프레스'].entries()){
 const id=crypto.randomUUID(),ref=['45','30','40'][i],reps=[[12,12,13],[12,12,7],[10,10,9]][i],planned=i===2?4:3
 recordServer.initialPlan.weightExercises.push({sessionExerciseId:id,sourcePlacementId:crypto.randomUUID(),standardExerciseId:bootstrap.exercises[0].id,exerciseName:name,setCount:planned,minReps:8,maxReps:12,initialWeightKg:ref,approvedWeightKg:ref,manufacturerId:null,loadType:'PLATE'})
 recordServer.snapshot.state.appliedPlan.weightExercises.push({sessionExerciseId:id,setCount:planned,minReps:8,maxReps:12,manufacturerId:null,loadType:'PLATE'})
 recordServer.snapshot.state.sessionExercises.push({id,kind:'WEIGHT',standardExerciseId:bootstrap.exercises[0].id})
 const sets=reps.map((reps,n)=>({id:crypto.randomUUID(),sessionExerciseId:id,ordinal:n+1,weightKg:ref,reps,completedAt:recordServer.startedAt,weightContext:{kind:'INITIAL_APPROVED',requestId:null},manufacturerId:null,loadType:n===2?'STACK':'PLATE'}))
 recordServer.snapshot.state.performedSets.push(...sets)
 reviewExercises.push({sessionExerciseId:id,advice:i===0?'INCREASE':'DECREASE',reasonCodes:[],referenceWeightKg:ref,plannedSetCount:planned,completedSetCount:3,minReps:8,maxReps:12,incomplete:i===2,sets:sets.map(s=>({performedSetId:s.id,ordinal:s.ordinal,reps:s.reps,contributes:i===0||s.reps<8}))})
}
const cardioId=crypto.randomUUID(),cardioPlan={kind:'TREADMILL',name:'시간 정정 러닝',targetSeconds:1200,targetDistanceKm:'2',targetSpeedKmh:null}
recordServer.initialPlan.cardioActivities=[{sourcePlacementId:crypto.randomUUID(),sessionActivityId:cardioId,plan:cardioPlan}]
recordServer.snapshot.state.appliedPlan.cardioActivities=[{sessionActivityId:cardioId,plan:cardioPlan}]
recordServer.snapshot.state.cardioResults=[{id:crypto.randomUUID(),sessionActivityId:cardioId,status:'COMPLETED',occurredAt:recordServer.endedAt,startedAt:recordServer.startedAt,result:{activeMs:1230000,timerMs:1200000,corrected:true,distanceKm:'2.05',averageBpm:120,measurement:{actualSpeedKmh:null,distanceSource:'MANUAL'}}}]
window.feedback.corrections=[]
window.feedback.resolvedApprovals=[]
window.feedback.trySummaryBack=()=>{
 changeScreenPath(location.pathname+'?approval-draft-check')
 navigateBack(()=>{})
}
const recordController={
 edit:async body=>{window.feedback.corrections.push(body);return true},
 approvalContext:async (id, version)=>{
  if(version!==recordServer.version)return null
  const plan=recordServer.initialPlan.weightExercises.find(exercise=>exercise.sessionExerciseId===id)
  return plan?{routineVersion:recordServer.initialPlan.routineVersion,weight:plan.approvedWeightKg,eventId:null}:null
 },
 resolve:async (...request)=>{window.feedback.resolvedApprovals.push(request);return true},
}
const recordState={server:recordServer,changes:{events:[]},pending:null,busy:false,writable:true,issue:null,notice:''}
const derivedRecordState=structuredClone(recordState)
const derivedRecord=derivedRecordState.server.snapshot.state.cardioResults[0]
derivedRecord.result={activeMs:600000,timerMs:600000,corrected:false,distanceKm:'1',averageBpm:null,measurement:{actualSpeedKmh:'6',distanceSource:'CALCULATED'}}
const memos = reviewCombinationMemos()
window.feedback.estimateCardio = enabled => {
 localStorage.setItem('overload.cardio-estimate.v1:' + recordServer.userId, enabled ? 'on' : 'off')
 window.dispatchEvent(new Event('overload:cardio-estimate'))
}
if (!equipmentMode || workC) await c.open(activeSession,bootstrap.settings)
const frozenRecordState=structuredClone(recordState),frozenServer=frozenRecordState.server,first=frozenServer.initialPlan.weightExercises[0]
frozenServer.initialPlan.weightExercises=[first]
frozenServer.snapshot.state.appliedPlan.weightExercises=frozenServer.snapshot.state.appliedPlan.weightExercises.slice(0,1)
frozenServer.snapshot.state.performedSets=frozenServer.snapshot.state.performedSets.filter(s=>s.sessionExerciseId===first.sessionExerciseId).map(s=>({...s,loadType:'PLATE'}))
const pendingApprovalState=structuredClone(recordState)
pendingApprovalState.server.snapshot.approvalResults=[{
 id:crypto.randomUUID(),sessionExerciseId:first.sessionExerciseId,status:'PENDING',reason:'ROUTINE_CHANGED',
}]
pendingApprovalState.server.completionAssessment={pendingApprovals:pendingApprovalState.server.snapshot.approvalResults.map(({id,sessionExerciseId})=>({sessionExerciseId,requestIds:[id]}))}
const recordViewStates={frozen:frozenRecordState,'pending-approval':pendingApprovalState,'derived-cardio':derivedRecordState,'derived-summary':derivedRecordState}
const frozenSets=structuredClone(frozenServer.snapshot.state.performedSets)
frozenServer.completionAssessment={schemaVersion:2,ruleVersion:'task009-completion-v1',sessionVersion:'0',assessedAt:frozenServer.closedAt,overallWeightPlanComplete:true,exercises:[{sessionExerciseId:first.sessionExerciseId,eligible:true,reasonCodes:[],comparisonContext:{routineId:frozenServer.initialPlan.routineId,sourcePlacementId:first.sourcePlacementId,standardExerciseId:first.standardExerciseId,approvedWeightKg:first.approvedWeightKg,plannedSetCount:3,minReps:first.minReps,maxReps:first.maxReps,unit:'KG'},evaluatedPerformedSetIds:frozenSets.map(s=>s.id),evaluatedReps:frozenSets.map(s=>s.reps),repsSum:'37',benchmarkEvidence:null,advice:'INCREASE',adviceReason:'ALL_AT_OR_ABOVE_MAX_REPS'}]}
frozenServer.snapshot.state.performedSets[0].reps=5
const savedReviewItem = {
 sessionExerciseId:first.sessionExerciseId, sourcePlacementId:first.sourcePlacementId, name:first.exerciseName,
 loadType:first.loadType, approvalEventId:null, recommendedWeightKg:'50', guidance:reviewExercises[0],
}
const savedReviewNegative = ['MAINTAIN','UNAVAILABLE'].map(advice=>({
 ...savedReviewItem, name:'표시하면 안 되는 '+advice, sessionExerciseId:crypto.randomUUID(), recommendedWeightKg:null,
 guidance:{...savedReviewItem.guidance,advice},
}))
function SavedReviewFixture({ mode }) {
 const [api]=useState(()=>{
  let attempts=0
  return {weightReview:async()=>{
   if(mode==='failure'&&attempts++===0)throw Error('Read failed')
   const exercises=mode==='candidate'?[savedReviewItem,...savedReviewNegative]:savedReviewNegative
   return {userId:frozenServer.userId,dataGeneration:frozenServer.dataGeneration,sessionId:frozenServer.id,
    version:frozenServer.version,current:[],frozen:mode==='legacy-event'?null:{sessionVersion:'0',exercises},
    approvals:mode==='legacy-event'?[{id:'saved-approval',sessionExerciseId:first.sessionExerciseId,source:'WORKOUT',previousWeightKg:'45',nextWeightKg:'50'}]:[],
   }
  }}
 })
 return <ClosedWorkoutView state={frozenRecordState} controller={recordController}
  reviewContent={<SavedWeightReview api={api} session={frozenServer} readOnly disabled authorized={()=>true} onChanged={async()=>{}}/>}/>
}
function ApprovalSummaryFixture({ empty }) {
 const [fixture]=useState(()=>{
  const controls={posts:0,reads:0,confirmedRoutineVersions:[],holdPost:false,rejectPost:false,failAfterPost:false,failReads:false,losePostResponse:false}
  window.feedback.approvalNetwork=controls
  const exercises=empty?[]:recordServer.initialPlan.weightExercises.map((plan,index)=>({
   sessionExerciseId:plan.sessionExerciseId,sourcePlacementId:plan.sourcePlacementId,name:plan.exerciseName,
   recommendedWeightKg:['50','25','35'][index],approvalEventId:null,loadType:plan.loadType,guidance:reviewExercises[index],
  }))
  let version='0', approvals=[]
  const view=()=>({
   userId:recordServer.userId,dataGeneration:recordServer.dataGeneration,sessionId:recordServer.id,version,routineVersion:version,
   frozen:{sessionVersion:'0',exercises},approvals,
   current:exercises.map(item=>({sessionExerciseId:item.sessionExerciseId,available:true,
    approvalEventId:null,approvedWeightKg:approvals.find(event=>event.sessionExerciseId===item.sessionExerciseId)?.nextWeightKg??item.guidance.referenceWeightKg})),
  })
  return {version:()=>version,api:{
   weightReview:async()=>{controls.reads++;if(controls.failReads)throw Error('Read failed');return view()},
   approveReview:async(_scope,_id,body)=>{
    controls.posts++
    if(controls.holdPost) await new Promise(resolve=>{controls.resumePost=resolve})
    if(controls.rejectPost)throw Error('SESSION_VERSION_CONFLICT')
    if(body.expectedVersion!==version||body.expectedRoutineVersion!==version)throw Error('Stale version')
    version=String(Number(version)+1)
    approvals=[...approvals,...body.approvals.map(event=>({...event,source:'WORKOUT_REVIEW'}))]
    if(controls.failAfterPost)controls.failReads=true
    if(controls.losePostResponse)throw Error('Committed response lost')
    return view()
   },
  }}
 })
 const [version,setVersion]=useState('0')
 const refresh=useCallback(async()=>setVersion(fixture.version()),[fixture])
 const onRoutineApproved=useCallback((_scope,id,version)=>{
  if(id===recordServer.initialPlan.routineId)window.feedback.approvalNetwork.confirmedRoutineVersions.push(version)
 },[])
 const server={...recordServer,version}
 return <ClosedWorkoutView state={{...recordState,server}} controller={recordController} summary
  reviewContent={<SavedWeightReview api={fixture.api} session={server} readOnly={false} disabled={false} authorized={()=>true} onChanged={refresh} onRoutineApproved={onRoutineApproved}/>}/>
}
const growthRequests={ fail: false, hold: false, overlap: false, release: null, count: 0, searchWaits: {} }
window.feedback.growthRequests=growthRequests
const growthApi={
 search:async (_scope, _period, _zone, query)=>{
  const name=await (query.startsWith('지연') ? new Promise(resolve=>{growthRequests.searchWaits[query]=resolve}) : '승인 이력 검증을 위한 매우 긴 운동명')
  return {exercises:[{standardExerciseId:bootstrap.exercises[0].id,name,aliases:[],regionCode:'CHEST',primaryMuscleName:'대흉근 중부',lastApprovalAt:recordServer.endedAt}],nextOffset:null}
 },
 history:async()=>{
  const {overlap}=growthRequests
  growthRequests.count++
  if(growthRequests.fail)throw new Error('검수용 조회 실패')
  if(growthRequests.hold)await new Promise(resolve=>{growthRequests.release=resolve})
  return {points:[
    ...(overlap?[{id:'other',placementId:'other',routineName:'다른 루틴',previousWeightKg:'50',approvedWeightKg:'52.500001',occurredAt:'2026-11-11T10:00:00Z',recordedAt:'2026-11-11T10:00:01Z',source:'ROUTINE_EDITOR',sessionId:null}]:[]),
    {id:'second',placementId:'placement',routineName:'검토 루틴',previousWeightKg:'55.000001',approvedWeightKg:'52.500001',occurredAt:'2026-11-11T10:00:00Z',recordedAt:'2026-11-11T10:00:01Z',source:'ROUTINE_EDITOR',sessionId:null},
    {id:'first',placementId:'placement',routineName:'검토 루틴',previousWeightKg:'50.000001',approvedWeightKg:'55.000001',occurredAt:'2026-11-01T10:00:00Z',recordedAt:'2026-11-01T10:00:01Z',source:'ROUTINE_EDITOR',sessionId:null},
  ],nextCursor:null}
 }
}
const onGrowthInvalid=()=>{}
function Preferences({ owner, onBack }) {
 const scope = {...bootstrap.settings,userId:owner}
 const [settings,setSettings] = useState(()=>cachedWorkoutSettings(scope)??scope)
 return <AccountRestAlertSettings settings={settings} locked={false} hidden={false} onBack={onBack} onRequest={async patch=>{
   if(!patch)return settings
   const next={...settings,version:String(BigInt(settings.version)+1n),alerts:{...settings.alerts,...patch.alerts}}
   cacheWorkoutSettings(next);setSettings(next);return null
 }}/>
}
function RestSafetyFixture({ finalFooter = false, validation = false }) {
 const [fixture]=useState(()=>{
  const realNow=Date.now.bind(Date)
  const startedAt=new Date(realNow()-10000).toISOString()
  let server=session({startedAt,lastWorkoutSyncedAt:startedAt})
  if(finalFooter){
   Object.assign(server.initialPlan.weightExercises[0],{setCount:1,approvedWeightKg:'25'})
   server.snapshot.state.appliedPlan.weightExercises[0].setCount=1
  }
  let local=createLocalWorkout(server,bootstrap.settings), online=true, heldWrite, failRest=false, failNextWrite=false
  local.warmupCompleted=true
  startExercise(local,local.currentExerciseId,realNow())
  if(!validation)for(const ordinal of [1,2,3])editDraft(local,local.currentExerciseId,ordinal,{reps:'8'})
  const requests=[], assessments=[], finishRequests=[]
  const saveLocal=async(value,expected,allowed)=>{
   if(heldWrite)await heldWrite.promise
   if(!allowed()||expected!==local.editVersion)throw new LocalStoreError()
   if(failNextWrite){failNextWrite=false;throw new LocalStoreError()}
   if(failRest&&exerciseRest(local)&&!exerciseRest(value)){failRest=false;throw new LocalStoreError()}
   local=structuredClone(value)
  }
  const store={openLocal:async()=>structuredClone(local),readLocal:async()=>structuredClone(local),saveLocal,saveSyncLocal:saveLocal,saveSession:async()=>{}}
  const api={detail:async()=>structuredClone(server),finish:async(...args)=>{
   finishRequests.push(args)
   throw new Error('fixture retains the active session')
  },snapshot:async(scope,id,body)=>{
   requests.push(structuredClone(body))
   const at=new Date().toISOString(),version=String(BigInt(server.version)+1n)
   server={...server,version,localRevision:body.localRevision,lastSnapshotSavedAt:at,lastWorkoutSyncedAt:at,
    snapshot:{...server.snapshot,state:structuredClone(body.snapshot)}}
   return {userId:scope.userId,dataGeneration:scope.dataGeneration,sessionId:id,writerEpoch:body.writerEpoch,acceptedLocalRevision:body.localRevision,version,
    snapshotSavedAt:at,lastWorkoutSyncedAt:at,duplicate:false,approvalResults:[]}
  }}
  const newController=()=>new LocalWorkoutController(store,()=>true,async()=>({held:()=>true,release(){}}),{api,online:()=>online})
  const assessmentApi=finalFooter ? {progressAssessment:()=>new Promise((resolve,reject)=>{
   const {id:sessionId,userId,dataGeneration,version,writerEpoch,localRevision}=server
   const sessionExerciseId=server.initialPlan.weightExercises[0].sessionExerciseId
   assessments.push({
    answer:()=>resolve({sessionId,userId,dataGeneration,version,writerEpoch,localRevision,
     evaluation:{exercises:[{sessionExerciseId,advice:'INCREASE',eligible:true,comparisonContext:{approvedWeightKg:'25'}}]}}),
    fail:()=>reject(new Error('평가 조회 실패')),
   })
  })} : undefined
  return {newController,assessmentApi,assessments,finishRequests,server:()=>server,requests,local:()=>local,failNextWrite(){failNextWrite=true},hold(fail=false){
   failRest=fail
   let release
   const promise=new Promise(resolve=>{release=resolve})
   heldWrite={promise,release}
  },release(){const current=heldWrite;heldWrite=null;current?.release()},expire(){
   const offset=Date.parse(exerciseRest(local).endsAt)-Date.now()+1
   const previous=Date.now
   Date.now=()=>previous()+offset
   window.dispatchEvent(new Event('pageshow'))
  },offline(){online=false},online(){online=true}}
 })
 const [controller,replace]=useState(fixture.newController)
 const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot)
 const progress=useProgressAssessment(state.workout,fixture.assessmentApi)
 useEffect(()=>{
  void controller.open(fixture.server(),bootstrap.settings)
  return ()=>controller.stop()
 },[controller,fixture])
 window.restSafety={...fixture,controller,reopen:()=>replace(fixture.newController())}
 return <AppShell authenticated focused tab="home" onNavigate={()=>{}}>
  <LocalWorkoutView state={state} controller={controller} definitions={bootstrap.exercises}
   progressAssessment={progress.value} progressAssessmentPending={progress.pending}/>
 </AppShell>
}
function Fixture(){const state=useSyncExternalStore(c.subscribe,c.getSnapshot),[advice,setAdvice]=useState(null),[record,setRecord]=useState(null),[history,setHistory]=useState([]);window.feedback.history=setHistory;window.feedback.advice=setAdvice;window.feedback.record=setRecord;return <AppShell authenticated focused tab="home" displayTheme={workC && equipmentMode === 'deload' ? 'deload' : 'normal'} onNavigate={()=>{}}>{record?.startsWith('alerts')?<Preferences key={record} owner={record==='alerts' ? USER : OTHER} onBack={()=>setRecord(null)}/>:record==='growth'?<GrowthPanel api={growthApi} scope={recordServer} onInvalid={onGrowthInvalid} onOpen={()=>{}} refreshKey="fixture"/>:record==='chart'?<RecordChart data={[{id:'zero',label:'실제 0',value:'0'},{id:'missing',label:'미확인',value:null},{id:'value',label:'정확한 수치',value:'52.500001'}]} label="수치 검증" unit="kg"/>:record?.startsWith('saved-review:') ? <SavedReviewFixture key={record} mode={record.split(':')[1]}/> : record?.startsWith('approval-summary:') ? <ApprovalSummaryFixture key={record} empty={record==='approval-summary:empty'}/> : record==='cardio-completed' ? <CardioFocus cardio={{id:cardioId,plan:cardioPlan,phase:'completed',result:derivedRecord.result}} preview/> : record==='handoff' ? <HandoffFixture/> : record ? <ClosedWorkoutView key={record} state={recordViewStates[record] ?? recordState} controller={recordController} summary={record==='summary'||record==='derived-summary'} onBack={()=>setRecord(null)}/> : advice ? <WorkoutFrame routine="안내 높이 검증" workoutMs={0} timerLabel="준비 중" deload={false} position={1} count={2} onHome={()=>{}} onEnd={()=>{}} actions={<><WeightRecommendation direction={advice.direction} kg={advice.kg}/><Button variant="primary">다음 종목으로</Button></>}><p>두 줄 안내와 다음 종목 버튼</p></WorkoutFrame> : <LocalWorkoutView state={state} settings={cachedWorkoutSettings(bootstrap.settings) ?? bootstrap.settings} controller={c} definitions={bootstrap.exercises} manufacturers={manufacturers} history={history} equipmentApi={equipmentApi}/>} </AppShell>}

const failedDeviceRead=async()=>{
 window.feedback.deviceReads=(window.feedback.deviceReads??0)+1
 throw new Error('검수용 기기 조회 실패')
}
function HandoffFixture() {
 const [fixture]=useState(()=>{
  const transport=handoffTransport({post:['timeout'],detail:['timeout']})
  const auth=new AuthController(new AuthApi(transport.fetch,200))
  const store=new WorkoutStore(indexedDB,()=>crypto.randomUUID(),`handoff-${crypto.randomUUID()}`)
  const controller=new WorkoutOnlineController(new WorkoutApi(auth),store)
  const authorized=()=>auth.getSnapshot().status==='authenticated'&&controller.getSnapshot().detail?.editorDeviceId===controller.getSnapshot().deviceId
  const editor=new LocalWorkoutController(store,authorized)
  return {transport,auth,controller,editor,authorized}
 })
 const {transport,auth,controller,editor,authorized}=fixture
 const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot)
 useEffect(()=>{
  const disconnect=controller.connect(auth)
  void auth.start()
  return disconnect
 },[auth,controller])
 window.feedback.handoff={transport,state:controller.getSnapshot,editor:editor.getSnapshot}
 if(!state.detail||!state.deviceId) return null
 if(state.copySaved&&authorized()) return <LocalWorkoutScreen server={state.detail} settings={bootstrap.settings} definitions={bootstrap.exercises} editor={editor} authorized={authorized} authenticated/>
 return <WorkoutHandoff session={state.detail} saved={state.copySaved} busy={state.busy} readDevices={failedDeviceRead} onRefresh={()=>void controller.showDetail(state.detail.id)} onTakeover={controller.takeover}/>
}
const authInput = new URLSearchParams(location.search).get('input')
const now = Date.now()
const challenge = authInput === 'otp' ? { id:'fixture', email:'sample@example.invalid', expiresAt:now+300000 } : null
const root = createRoot(document.getElementById('root'))
// The 12-second rest test is offered to TEST accounts only.
const testAccount = { status: 'authenticated', userId: USER, tier: 'TEST' }
const auth = { state: testAccount, controller: { getSnapshot: () => testAccount } }
function ButtonTimingProbe() {
  const [loading,setLoading]=useState(false), [issue,setIssue]=useState(false)
  return <section className="theme">
    <Button id="pending-primary" variant="primary" loading={loading} onClick={()=>{
      const trial=window.feedback.buttonTrial
      trial.calls++
      setIssue(false)
      setLoading(true)
      trial.finish=()=>{setIssue(trial.fail);setLoading(false)}
    }}>버튼 처리 확인</Button>
    <Button id="pending-peer" pending={loading}>취소</Button>
    <Button id="pending-unavailable" disabled loading={loading}>실행 불가</Button>
    {issue&&<p role="alert">실패 예시</p>}
  </section>
}
window.feedback.mountButtonProbe=()=>{
  const host=document.body.appendChild(document.createElement('div'))
  const probe=createRoot(host)
  probe.render(<ButtonTimingProbe/>)
  window.feedback.unmountButtonProbe=()=>{probe.unmount();host.remove()}
}
const finishedSummarySource=session({status:'FINISHED',version:'1',endedAt:'2026-10-31T12:30:00.000Z',closedAt:'2026-10-31T12:30:01.000Z'})
function ConfirmedSummaryFixture(){
 const [cache]=useState(()=>new Map())
 const [summaryReads]=useState(()=>[])
 const [api]=useState(()=>({
  async detail(){summaryReads.push('detail');if(summaryReads.filter(x=>x==='detail').length===1)throw new Error('summary read failed');return finishedSummarySource},
  async changes(){summaryReads.push('changes');return {...recordState.changes,version:summaryReads.includes('detail')?finishedSummarySource.version:'0'}},
  async weightReview(){summaryReads.push('weightReview');return {userId:finishedSummarySource.userId,dataGeneration:finishedSummarySource.dataGeneration,sessionId:finishedSummarySource.id,version:finishedSummarySource.version,current:[],approvals:[],frozen:null}},
  async finish(){summaryReads.push('finish');throw new Error('unexpected finish')},
 }))
 window.feedback.summaryReads=summaryReads
 return <AppShell authenticated focused tab="home" onNavigate={()=>{}}><ClosedWorkout api={api} scope={finishedSummarySource} recordId={finishedSummarySource.id}
  session={finishedSummarySource} cache={cache} authorized={()=>true} accountReady summary onServer={()=>{}} onRoutineApproved={()=>{}} /></AppShell>
}
function FailedDeleteFixture(){
 const [state,setState]=useState(recordState)
 const [controller]=useState(()=>({async delete(){
  setState(current=>({...current,issue:'저장 결과를 확인하지 못했습니다.',pending:{status:'PENDING'}}))
  return false
 }}))
 return <AppShell authenticated focused tab="history" onNavigate={()=>{}}><ClosedWorkoutView state={state} controller={controller}/></AppShell>
}
if(equipmentMode && !workC)root.render(<AppShell authenticated focused tab="home" onNavigate={()=>{}}>
  <LocalWorkoutScreen server={activeSession} settings={bootstrap.settings} definitions={bootstrap.exercises}
    manufacturers={manufacturers} editor={c} authorized={()=>true} authenticated recentApi={equipmentApi}/>
</AppShell>)
else if(authInput==='rest-safety')root.render(<RestSafetyFixture/>)
else if(authInput==='final-footer')root.render(<RestSafetyFixture finalFooter/>)
else if(authInput==='validation')root.render(<RestSafetyFixture validation/>)
else if(authInput==='confirmed-summary')root.render(<ConfirmedSummaryFixture/>)
else if(authInput==='failed-delete')root.render(<FailedDeleteFixture/>)
else if(authInput) void import('../../src/features/auth/auth.css').then(()=>root.render(<AppShell authenticated={false} tab="home" onNavigate={()=>{}}>
  <LoginScreens state={{pending:null,challenge,resendAt:0,verifyAt:0,notice:'',updatedAt:now}} controller={{}} now={now} onLegal={()=>{}} />
</AppShell>))
else root.render(<AuthContext value={auth}><CombinationMemoProvider session={memos} online={false}><Fixture/></CombinationMemoProvider></AuthContext>)
window.feedback.ready=true

const queries=[]
const api={progressAssessment:(_scope,id,signal)=>new Promise(resolve=>queries.push({id,signal,resolve}))}
function Probe(){
 const [w,set]=useState(null),progress=useProgressAssessment(w,api)
 window.progressProbe={
  queries,
  revision(revision,clean=true){
   const w=createLocalWorkout(session(),bootstrap.settings)
   w.initialPlan.weightExercises[0].setCount=1
   w.snapshot.performedSets=[{sessionExerciseId:w.currentExerciseId}]
   w.localRevision=revision;w.serverRevision=revision;w.serverVersion=revision;w.syncState=clean?'CLEAN':'UNSENT'
   set(w)
  },
  answer(index,advice){const q=queries[index];q.resolve({writerEpoch:'0',localRevision:String(index+1),version:String(index+1),evaluation:{exercises:[{advice}]}})}
 }
 return <output id="progress-probe">{progress.value?.evaluation?.exercises[0]?.advice??'NONE'}</output>
}
createRoot(document.body.appendChild(document.createElement('div'))).render(<Probe/>)
