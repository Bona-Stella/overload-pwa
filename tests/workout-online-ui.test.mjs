import { routineSummary } from './fixtures/review/routine-samples.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { scope, DEVICE, OTHER, bootstrap, routine, session } from './fixtures/workout-online-data.mjs'
registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier,context) } catch(error) {
      if(!specifier.startsWith('.'))throw error
      for(const extension of ['.ts','.tsx']){try{return nextResolve(specifier+extension,context)}catch{/* current TSX resolution */}}
      throw error
    }
  },
  load(url,context,nextLoad){
    if(url.endsWith('.css'))return{format:'module',source:'export default ""',shortCircuit:true}
    if(url.endsWith('.tsx'))return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText}
    return nextLoad(url,context)
  }
})
const {AuthContext}=await import('../src/features/auth/context.ts')
const {WeightReview}=await import('../src/features/workout-flow/WeightReview.tsx')
const {WorkspaceView}=await import('../src/features/workout-online/WorkoutWorkspace.tsx')
const {WorkoutHandoff}=await import('../src/features/workout-online/WorkoutHandoff.tsx')
const {useRoutineEditorRoutes}=await import('../src/features/workout-online/useRoutineEditorRoutes.ts')
const {RoutineForm}=await import('../src/features/workout-online/RoutineForm.tsx')
const {RoutineDetail}=await import('../src/features/workout-online/RoutineDetail.tsx')
const {RoutineCards}=await import('../src/features/workout-online/RoutineCards.tsx')
const {CombinationMemo,CombinationMemoProvider}=await import('../src/features/workout-online/CombinationMemo.tsx')
const {LocalWorkoutView}=await import('../src/features/workout-local/LocalWorkoutScreen.tsx')
const {ClosedWorkoutView}=await import('../src/features/workout-online/ClosedWorkout.tsx')
const {summaryData}=await import('../src/features/workout-online/summary-data.ts')
const {WorkoutSummary}=await import('../src/features/workout-flow/WorkoutSummary.tsx')
const {trialSession,trialResult,trialSummary}=await import('../src/features/demo/demo-workout.ts')
const {createLocalWorkout,applyLocalChange,editDraft,completeSet,replaceWeight}=await import('../src/features/workout-local/model.ts')
const render=(type,props)=>renderToStaticMarkup(React.createElement(type,props))
const state={...scope,scope,userId:scope.userId,data:bootstrap,selected:null,active:null,detail:null,deviceId:DEVICE,attempt:null,status:'ready',busy:false,localReady:true,copySaved:false,issue:null,notice:''}
const editorState=workout=>({workout:{...workout,warmupCompleted:true},writable:true,loading:false,pending:0,issue:null,drafts:{},cardioDrafts:{},unsavedDrafts:false})
test('AUTO_CLOSED UI keeps actual end absent, hides the former assessment route and protocol counters',()=>{
  const server=session({status:'AUTO_CLOSED',closedAt:'2026-11-01T01:00:00.000Z'})
  const html=render(ClosedWorkoutView,{state:{server,changes:{events:[]},copies:[],pending:null,busy:false,writable:false,issue:null,notice:''},controller:{}})
  assert.match(html,/종료 미확인/);assert.match(html,/운동을 자동으로 마쳤어요/);assert.doesNotMatch(html,/평가 변경 이력|기록 변경 이력|수정됨/);assert.match(html,/읽기 전용/);assert.doesNotMatch(html,/epoch|revision|hash/)
})
test('deleted closed-session UI blocks corrections, recovery and deletion controls while retaining its history',()=>{
  const server=session({status:'AUTO_CLOSED',closedAt:'2026-11-01T01:00:00.000Z',deletedAt:'2026-11-01T01:01:00.000Z'})
  const html=render(ClosedWorkoutView,{state:{server,assessment:null,changes:{events:[]},copies:[],pending:null,busy:false,writable:true,issue:null,notice:''},controller:{}})
  assert.match(html,/삭제된 운동/);assert.doesNotMatch(html,/평가 변경 이력|기록 변경 이력|수정됨/);assert.doesNotMatch(html,/선택한 완료 수행 복구 확인|운동 전체 논리 삭제|세트 정정·삭제/)
})
test('closed history shows preserved before/after values without exposing request protocol fields',()=>{
  const server=session({status:'AUTO_CLOSED',closedAt:'2026-11-01T01:00:00.000Z',version:'2',recordCorrected:true}),event={id:OTHER,recordKind:'SET',changeKind:'CORRECTED',recordedAt:server.closedAt,before:{ordinal:1,weightKg:'60',reps:8},after:{ordinal:1,weightKg:'62.5',reps:9},changeContext:{sessionVersion:'2'}}
  const html=render(ClosedWorkoutView,{state:{server,assessment:null,changes:{events:[event]},copies:[],pending:null,busy:false,writable:true,issue:null,notice:''},controller:{}})
  assert.match(html,/기록 변경 이력/);assert.match(html,/수정됨/);assert.match(html,/<details><summary><time/);assert.match(html,/60kg.*62.5kg/);assert.match(html,/8회.*9회/);assert.doesNotMatch(html,/sessionVersion|epoch|revision|hash/)
})
test('a preserved explicit cardio skip may be deleted without inventing completed measurements',()=>{
  const server=session({status:'AUTO_CLOSED',closedAt:'2026-11-01T01:00:00.000Z'});server.snapshot.state.cardioResults=[{id:OTHER,sessionActivityId:DEVICE,status:'SKIPPED',startedAt:null,occurredAt:server.closedAt,result:null}]
  const html=render(ClosedWorkoutView,{state:{server,assessment:null,changes:{events:[]},copies:[],pending:null,busy:false,writable:true,issue:null,notice:''},controller:{}})
  assert.match(html,/미시작|건너뜀/);assert.match(html,/기록 정정/);assert.doesNotMatch(html,/유산소 정정·삭제|거리 0 km|심박수 0/)
})

test('the public demo shows a record with its correction controls disabled and explains why',()=>{
  const server=session({status:'FINISHED',endedAt:'2026-11-01T01:00:00.000Z',closedAt:'2026-11-01T01:00:00.000Z'})
  const props={state:{server,assessment:null,changes:{events:[]},copies:[],pending:null,busy:false,writable:true,issue:null,notice:''},controller:{}}
  const view=publicDemoDeviceId=>render(AuthContext,{value:{state:{status:'authenticated',userId:scope.userId,tier:'TEST',publicDemoDeviceId}},children:React.createElement(ClosedWorkoutView,props)})
  const correct=html=>html.match(/<button[^>]*>(?:(?!<\/button>).)*기록 정정/)?.[0]
  const remove=html=>html.match(/<button[^>]*>(?:(?!<\/button>).)*기록 전체 삭제/)?.[0]
  assert.match(view(DEVICE),/데모에서는 운동 기록을 수정할 수 없어요/);assert.match(correct(view(DEVICE)),/disabled/);assert.match(remove(view(DEVICE)),/disabled/)
  assert.doesNotMatch(view(undefined),/데모에서는/);assert.doesNotMatch(correct(view(undefined)),/disabled/);assert.doesNotMatch(remove(view(undefined)),/disabled/)
})
test('a trial result shows a swapped exercise as one planned exercise',()=>{
  const server=trialSession({...routine,weightPlacements:[{...routine.weightPlacements[0],setCount:1}]},DEVICE)
  const workout=applyLocalChange(createLocalWorkout(server),w=>{replaceWeight(w,w.currentExerciseId,OTHER,'덤벨프레스')
    editDraft(w,w.currentExerciseId,1,{weight:'20',reps:'8'});completeSet(w,w.currentExerciseId,1,Date.parse(w.startedAt)+1000)})
  const result=trialResult(server,{...workout,finish:{endedAt:new Date(Date.parse(server.startedAt)+2000).toISOString(),snapshot:workout.snapshot}})
  const html=render(WorkoutSummary,{...trialSummary(result,[{id:OTHER,name:'덤벨프레스',aliases:[]}]),trial:true,deload:false,onBack:()=>{}})
  assert.match(html,/1\/1<\/strong><small>수행\/계획 종목/);assert.match(html,/1\/1<\/strong>\s*<small>수행\/계획 세트/)
  assert.match(html,/덤벨프레스/);assert.doesNotMatch(html,/벤치프레스|완료한 세트 없음/)
})
test('real workout view reuses approved layout with exact weight and truthful local status',()=>{
  const w=createLocalWorkout(session(),bootstrap.settings),html=render(LocalWorkoutView,{state:editorState(w),controller:{},definitions:bootstrap.exercises})
  assert.match(html,/999.999999/);assert.match(html,/data-workout-frame/);assert.match(html,/1세트 이번 반복 횟수/);assert.match(html,/기구 세팅 메모/);assert.match(html,/운동 종료/)
  assert.doesNotMatch(html,/목표 달성|증량 가능|합성 데이터|서버 저장 완료/)
})
test('real completed set is shown only from persisted facts, and read-only tabs disable edits',()=>{
  const w=applyLocalChange(createLocalWorkout(session(),bootstrap.settings),x=>{editDraft(x,x.currentExerciseId,1,{weight:'0.000001',reps:'8'});completeSet(x,x.currentExerciseId,1,Date.parse(x.startedAt)+1000)})
  const html=render(LocalWorkoutView,{state:{...editorState(w),writable:false},controller:{},definitions:[]})
  assert.match(html,/<fieldset disabled=""/);assert.doesNotMatch(html,/revision|epoch|hash/);assert.match(html,/>8<\/span><small>회<\/small>/);assert.match(html,/aria-label="1세트 완료 취소"/)
})

test('routine memos hide routine save status and preserve actionable feedback',()=>{
  const text = '시트 높이 3'
  const renderMemo = (compact, state, online = true) => render(CombinationMemoProvider, {
    online,
    session: { snapshot: () => ({ text, ...state }) },
    children: React.createElement(CombinationMemo, { exerciseId: OTHER, equipment: routine.weightPlacements[0], compact }),
  })
  const saved = renderMemo(true, { saved: true })
  assert.match(saved, /<textarea[^>]*>시트 높이 3<\/textarea>/)
  assert.doesNotMatch(saved, /저장됨|메모 지우기|role="status"/)
  assert.match(renderMemo(true, { pending: true }), /저장 대기 중/)
  assert.match(renderMemo(true, { pending: true, issue: 'write' }), /메모를 저장하지 못했어요.*메모 다시 시도/)
  for (const html of [renderMemo(false, {}), renderMemo(false, { saved: true }),
    renderMemo(false, { pending: true }), renderMemo(false, { pending: true }, false)]) {
    assert.match(html, /<textarea[^>]*>시트 높이 3<\/textarea>/)
    assert.doesNotMatch(html, /메모 지우기|role="status"|메모 다시 시도/)
  }
  assert.match(renderMemo(false, { pending: true, issue: 'storage' }, false), /이 기기에 메모를 저장하지 못했어요.*메모 다시 시도/)
  assert.match(renderMemo(false, { pending: true, issue: 'write' }), /메모를 저장하지 못했어요.*메모 다시 시도/)
  assert.match(renderMemo(false, { issue: 'read' }), /최신 메모를 확인하지 못했어요.*메모 다시 시도/)
})

test('BODYWEIGHT and ordinary exercise share the working weight and set controls',()=>{
  const s=session();Object.assign(s.initialPlan.weightExercises[0],{loadType:'BODYWEIGHT',approvedWeightKg:'0'});s.snapshot.state.appliedPlan.weightExercises[0].loadType='BODYWEIGHT'
  const w=createLocalWorkout(s,bootstrap.settings)
  const html=render(LocalWorkoutView,{state:editorState(w),controller:{},definitions:[]})
  assert.match(html,/진행 중량 \(추가 중량\)/)
  const ordinary=render(LocalWorkoutView,{state:editorState(createLocalWorkout(session(),bootstrap.settings)),controller:{},definitions:[]})
  for(const view of [html,ordinary]){
    assert.match(view,/중량 변경.*1세트 이번 반복 횟수.*1세트 완료/)
    assert.doesNotMatch(view,/1세트 추가 중량 kg|체중은 포함하지 않습니다/)
  }
})

test('BODYWEIGHT history distinguishes explicit extra from unknown legacy weight in records and correction audit',()=>{
  const server=session({status:'FINISHED',closedAt:'2026-11-01T01:00:00Z'}),id=server.initialPlan.weightExercises[0].sessionExerciseId
  const record={id:OTHER,sessionExerciseId:id,ordinal:1,weightKg:'80',reps:8,completedAt:server.startedAt,weightContext:{kind:'TODAY_ONLY',requestId:null},manufacturerId:null,loadType:'BODYWEIGHT',bodyweightLoad:{additionalWeightKg:'10'}}
  server.snapshot.state.performedSets=[record]
  const before={...record};delete before.bodyweightLoad
  const event={id:DEVICE,recordKind:'SET',recordId:OTHER,changeKind:'CORRECTED',recordedAt:server.closedAt,before,after:record,changeContext:{sessionVersion:'2'}}
  const html=render(ClosedWorkoutView,{state:{server,assessment:null,changes:{events:[event]},copies:[],pending:null,busy:false,writable:true,issue:null,notice:''},controller:{}})
  assert.match(html,/추가 <span[^>]*>10kg<\/span> × 8회/);assert.match(html,/80kg/)
  assert.doesNotMatch(html,/명시적 추가 중량 80 kg|체중 80/)
})
test('INTEGER-sized planned count renders a bounded pending window rather than allocating planned slots',()=>{
  const w=createLocalWorkout(session(),bootstrap.settings);w.snapshot.appliedPlan.weightExercises[0].setCount=100
  const html=render(LocalWorkoutView,{state:editorState(w),controller:{},definitions:[]})
  assert.equal((html.match(/role="group" aria-label="\d+세트 이번 반복 횟수"/g)??[]).length,20);assert.match(html,/100세트/)
})
test('failed local write is never labeled as successful local saving',()=>{
  const html=render(LocalWorkoutView,{state:{...editorState(createLocalWorkout(session(),bootstrap.settings)),issue:'저장 실패'},controller:{},definitions:[]})
  assert.match(html,/data-workout-save-status="failed"/)
  assert.match(html,/aria-label="저장 실패 · 데이터 상태 확인"/)
  assert.doesNotMatch(html,/<aside|<dialog|이 기기에 저장됨/)
})
test('new account shows empty routines without demo seeds or workout input controls',()=>{
  const RoutineWorkspace=props=>React.createElement(WorkspaceView,{...props,routes:useRoutineEditorRoutes(props.state.scope)})
  const html=render(RoutineWorkspace,{state:{...state,data:{...bootstrap,routines:[]}},controller:{},enabled:true,
    training:{schedule:{version:'0',activeId:OTHER,autoEnabled:false,presets:[{id:OTHER,name:'01 주간 일정',version:'0',included:false,assignments:[]}]},
      protection:null,loading:false,busy:false,canWrite:true}})
  assert.match(html,/data-content-state="empty".*등록된 루틴이 없어요/s);assert.equal((html.match(/새 루틴/g) ?? []).length,1)
  assert.doesNotMatch(html,/PUSH|PULL|LEGS|세트 완료|운동 종료<|타이머 시작/)
})
test('compact routine cards show only active exercise summaries and keep detail separate from the action menu',()=>{
  const detail={...routine,weightPlacements:[...routine.weightPlacements,{...routine.weightPlacements[0],id:OTHER,exerciseName:'제거된 종목',deletedAt:'2026-11-06T00:00:00Z'},{...routine.weightPlacements[0],id:DEVICE,exerciseName:'추가 종목'}]}
  const html=render(RoutineCards,{summaries:[routineSummary(detail)],busy:false,onSelect(){},onNew(){},onEdit(){},onDelete(){}})
  assert.match(html,/벤치프레스 외 1/);assert.doesNotMatch(html,/제거된 종목|추가 종목/)
  assert.match(html,/ROUTINE 01/);assert.match(html,/CARDIO/);assert.match(html,/없음/)
  assert.match(html,/aria-label="실제 계정 루틴 Ω 상세"/);assert.match(html,/aria-label="실제 계정 루틴 Ω 메뉴"/)
  assert.match(html,/>수정<\/button>/);assert.match(html,/>삭제<\/button>/)
})

test('routine weekly tiles distinguish unregistered, explicit rest and an unavailable assigned routine',()=>{
  const props={summaries:[],details:new Map(),busy:false,onSelect(){},onNew(){}}
  const week={...scope,version:'0',timeZone:'Asia/Seoul',appliedAt:null,assignments:[]}
  const unregistered=render(RoutineCards,{...props,week})
  assert.match(unregistered,/미등록/);assert.doesNotMatch(unregistered,/휴식/)
  const rest=render(RoutineCards,{...props,week:{...week,version:'1',appliedAt:'2026-11-06T00:00:00Z'}})
  assert.match(rest,/휴식/);assert.doesNotMatch(rest,/미등록/)
  const unavailable=render(RoutineCards,{...props,week:{...week,version:'1',assignments:[{dayOfWeek:1,routineId:OTHER}]}})
  assert.match(unavailable,/월요일 · 루틴 확인 필요/)
})

test('routine detail formats stored goals and schedule membership without form controls',()=>{
  const selected = { ...routine, tag: 'PUSH', createdAt: '2026-11-14T16:00:00Z', cardioPlacements: [
    { id: 'bike', deletedAt: null, plan: { kind: 'BIKE', name: '실내 사이클', targetSeconds: 601, targetDistanceKm: null, standardExerciseId: 'indoor-bike', activityId: 'bike-activity',
      intensity: { mode: 'PACE', value: '3.125' }, resistance: '7.5', inclinePercent: null } },
    { id: 'run', deletedAt: null, plan: { kind: 'TREADMILL', name: '당시 러닝머신 이름', targetSeconds: 1200, targetDistanceKm: '2.5', standardExerciseId: 'treadmill', activityId: 'run-activity',
      intensity: { mode: 'SPEED', value: '8' }, resistance: null, inclinePercent: '0' } },
    { id: 'unlinked', deletedAt: null, plan: { kind: 'TREADMILL', name: '러닝머신', targetSeconds: 1200,
      targetDistanceKm: null, intensity: null, resistance: null, inclinePercent: null } },
  ] }
  const activities = [
    { id: 'walking-pad', activityId: 'walk-activity', category: 'WALKING', name: '실내 걷기', kind: 'TREADMILL', aliases: [] },
    { id: 'treadmill', activityId: 'run-activity', category: 'RUNNING', name: '러닝머신', kind: 'TREADMILL', aliases: [] },
    { id: 'indoor-bike', activityId: 'bike-activity', category: 'CYCLING', name: '실내 자전거', kind: 'BIKE', aliases: [] },
  ]
  const presets = [
    { id: '1', name: '배정되지 않은 프리셋', assignments: [] },
    { id: '2', name: '연결된 일정', assignments: [{dayOfWeek: 7, routineId: routine.id}, {dayOfWeek: 1, routineId: routine.id}] },
  ]
  const original = structuredClone(selected)
  const html=render(RoutineDetail,{routine:selected,exercises:bootstrap.exercises,activities,manufacturers:bootstrap.manufacturers,presets,timeZone:'Asia/Seoul',managementBlocked:false,onBack(){},onEdit(){},onDelete(){}})
  assert.match(html,/승인 중량.*999\.999999.*kg/)
  assert.match(html,/<h2[^>]*>실제 계정 루틴 Ω<\/h2>.*생성 · <time[^>]*>2026\.11\.15/)
  assert.match(html,/당시 러닝머신 이름<\/span><\/h3>.*달리기 · 러닝머신/)
  assert.match(html,/실내 사이클<\/span><\/h3><\/div><div[^>]*><span title="사이클 · 실내 자전거">사이클 · 실내 자전거<\/span>/)
  assert.match(html,/aria-label="유산소 3".*유산소 분류 미확인/)
  assert.doesNotMatch(html,/걷기 · 실내 걷기/)
  assert.match(html,/목표 시간.*10:01.*목표 페이스.*3:08.*분\/km.*목표 저항<\/dt><dd>8<\/dd>/)
  assert.match(html,/목표 경사도<\/dt><dd>0\.0<small>%/)
  assert.deepEqual(selected, original)
  assert.match(html,/총 1개 일정.*>2<.*연결된 일정.*>월<.*>일</)
  const temporaryHtml=render(RoutineDetail,{routine:selected,exercises:bootstrap.exercises,activities,manufacturers:bootstrap.manufacturers,presets:[presets[1]],temporary:true,managementBlocked:false,onBack(){}})
  assert.match(temporaryHtml,/총 1개 일정.*>01<.*연결된 일정.*>월<.*>일</)
  assert.doesNotMatch(html,/<(?:form|fieldset|input|select|textarea)|배정되지 않은 프리셋|루틴 저장|제거한 배치|종목 추가|증량 가능|감량 가능|메모 없음/)
})
test('an ACTIVE session with no performed sets shows real plan totals and can be taken over',()=>{
  const props={saved:true,busy:false,onRefresh(){},onTakeover:async()=>undefined,onRoutine(){}}
  const html=render(WorkoutHandoff,{...props,session:session({editorDeviceId:OTHER})})
  assert.match(html,/다른 기기.*편집 권한 보유.*이 기기.*읽기 전용/);assert.match(html,/이 기기로 운동 가져오기/)
  assert.match(html,/WEIGHT.*0 \/ 1.*CARDIO.*0 \/ 0.*아직 저장한 세트가 없어요\./)
  assert.doesNotMatch(html,/<input|세트 완료|운동 기록 상세 보기/)
  for(const status of ['FINISHED','AUTO_CLOSED']) assert.equal(render(WorkoutHandoff,{...props,session:session({status})}),'')
})
test('handoff progress counts completed exercises and shows the last server set independently', () => {
  const value = session({ editorDeviceId: OTHER })
  const workout = applyLocalChange(createLocalWorkout(value, bootstrap.settings), draft => {
    const id = draft.currentExerciseId
    editDraft(draft, id, 1, { weight: '60', reps: '8' })
    completeSet(draft, id, 1, Date.parse(value.startedAt) + 1000)
  })
  value.snapshot.state = workout.snapshot
  const html = render(WorkoutHandoff, { session: value, saved: true, busy: false, onRefresh() {}, onTakeover() {} })
  assert.match(html, /WEIGHT<\/span><p><strong>0 \/ 1<\/strong> 종목/)
  assert.match(html, /aria-label="운동 순번 1">01<\/strong>.*벤치프레스.*60 kg · 8회.*1 \/ 3.*세트 완료/)
  assert.doesNotMatch(html,/<img/)
  const cardioId=crypto.randomUUID()
  const plan={kind:'TREADMILL',name:'러닝머신',targetSeconds:600,targetDistanceKm:null,intensity:null,inclinePercent:null,resistance:null}
  value.snapshot.state.appliedPlan.cardioActivities=[{sessionActivityId:cardioId,plan}]
  value.snapshot.state.cardioResults=[{id:crypto.randomUUID(),sessionActivityId:cardioId,status:'COMPLETED',startedAt:value.startedAt,occurredAt:new Date(Date.parse(value.startedAt)+10_000).toISOString(),result:{activeMs:9000,distanceKm:null,averageBpm:null}}]
  const cardioHtml=render(WorkoutHandoff,{session:value,saved:true,busy:false,onRefresh(){},onTakeover:async()=>undefined})
  assert.match(cardioHtml,/aria-label="운동 순번 2">02<\/strong>.*러닝머신.*9초/)
})
test('routine editor shows a single weight stepper and leaves approval to explicit save confirmation',()=>{
  const html=render(RoutineForm,{routine,generation:scope.dataGeneration,exercises:bootstrap.exercises,busy:false,controller:{},onClose(){}})
  assert.match(html,/aria-label="설정 중량".*999\.999999/)
  assert.match(html,/<footer[^>]*><button[^>]*type="button"[^>]*>취소<\/button><button[^>]*>변경 사항 저장<\/button>/)
  assert.doesNotMatch(html,/structureModified|자동 증량|최초 0 kg|현재 승인|type="checkbox"|새 승인 중량 \(kg\)/)
})
test('server strings are escaped, and the local-save warning never claims workout recording is ready',()=>{
  const value=session();value.initialPlan.routineName='<img src=x onerror=alert(1)>'
  const html=render(WorkoutHandoff,{session:value,saved:false,busy:false,onRefresh(){}})
  assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img/);assert.match(html,/운동 정보 다시 확인/)
})

test('standard routine UI shows catalog search and optional equipment without personal creation',()=>{
  const html=render(RoutineForm,{routine:null,generation:scope.dataGeneration,exercises:[],manufacturers:[],busy:false,controller:{},onClose(){}})
  assert.match(html,/aria-expanded="false"/);assert.match(html,/웨이트 종목 추가/);assert.doesNotMatch(html,/role="combobox"/)
  assert.doesNotMatch(html,/내 종목 생성|목록에 없는 내 종목|내 운동 종목/)
  const edit=render(RoutineForm,{routine,generation:scope.dataGeneration,exercises:bootstrap.exercises,manufacturers:[],busy:false,controller:{},onClose(){}})
  assert.match(edit,/제조사 · 선택/);assert.match(edit,/부하 방식 · 선택/);assert.match(edit,/<details[^>]*><summary[^>]*><span>제거한 종목 복원<\/span>/)
})

test('closed completed sets display the recorded manufacturer rather than the current plan equipment',()=>{
  const server=session({status:'AUTO_CLOSED',closedAt:'2026-11-01T01:00:00.000Z'})
  server.snapshot.state.performedSets=[{id:OTHER,sessionExerciseId:server.initialPlan.weightExercises[0].sessionExerciseId,ordinal:1,weightKg:'60',reps:8,completedAt:server.startedAt,weightContext:{kind:'INITIAL_APPROVED',requestId:null},manufacturerId:DEVICE,loadType:'PLATE'}]
  const html=render(ClosedWorkoutView,{state:{server,assessment:null,changes:{events:[]},copies:[],pending:null,busy:false,writable:true,issue:null,notice:''},controller:{},manufacturers:[{id:DEVICE,name:'파나타'}]})
  assert.match(html,/파나타 · 원판식/)
})

test('workout status reflects confirmed storage and offers details without opening a dialog',()=>{
  const w=createLocalWorkout(session(),bootstrap.settings)
  const view=patch=>render(LocalWorkoutView,{state:{...editorState(w),...patch},controller:{},definitions:[]})
  assert.match(view({syncStatus:'SAVED'}),/data-workout-save-status="saved"/)
  assert.doesNotMatch(view({syncStatus:'WAITING'}),/<aside|<dialog/)
  assert.match(view({pending:1,unsavedDrafts:true}),/data-workout-save-status="saving"/)
  assert.match(view({workout:{...w,syncState:'UNSENT'},syncStatus:'WAITING'}),/전송 대기 · 데이터 상태 확인/)
  assert.match(view({syncStatus:'CHECK',syncIssue:'서버 저장 실패'}),/저장 실패 · 데이터 상태 확인/)
  assert.match(view({unsavedDrafts:true}),/data-workout-save-status="failed"/)
  assert.doesNotMatch(view({unsavedDrafts:true}),/입력 다시 저장|<dialog|<aside/)
})
test('saved provisional recommendations distinguish increase, decrease and no advice without changing approval',()=>{
  const source=session()
  source.initialPlan.weightExercises[0].approvedWeightKg='60'
  let w=createLocalWorkout(source,bootstrap.settings)
  for(let n=1;n<=3;n++)w=applyLocalChange(w,x=>{editDraft(x,x.currentExerciseId,n,{weight:x.initialPlan.weightExercises[0].approvedWeightKg,reps:'10'});completeSet(x,x.currentExerciseId,n,Date.parse(x.startedAt)+n*1000)})
  delete w.rests[w.currentExerciseId]
  const result={eligible:true,sessionExerciseId:w.currentExerciseId,comparisonContext:{approvedWeightKg:w.initialPlan.weightExercises[0].approvedWeightKg}}
  const view=advice=>render(LocalWorkoutView,{state:editorState(w),controller:{},definitions:[],progressAssessment:{evaluation:{exercises:[{...result,advice}]}}})
  assert.match(view('INCREASE'),/증량 가능/);assert.match(view('DECREASE'),/감량 검토/)
  assert.doesNotMatch(view('MAINTAIN'),/증량 가능|감량 검토/)
  w.weights[w.currentExerciseId].context={kind:'TODAY_ONLY',requestId:null}
  assert.doesNotMatch(view('INCREASE'),/증량 가능/)
})


function reviewedSession(advice='INCREASE', reps=[12,12,13],planned=3,min=8,max=12) {
  const server=session({status:'FINISHED',endedAt:'2026-10-31T12:30:00Z',closedAt:'2026-10-31T12:30:01Z'})
  const e=server.initialPlan.weightExercises[0];e.approvedWeightKg='40';e.setCount=planned
  server.snapshot.state.appliedPlan.weightExercises[0].setCount=planned
  server.snapshot.state.performedSets=reps.map((reps,i)=>({id:crypto.randomUUID(),sessionExerciseId:e.sessionExerciseId,ordinal:i+1,weightKg:'45',reps,completedAt:server.startedAt,manufacturerId:null,loadType:null,weightContext:{kind:'INITIAL_APPROVED',requestId:null}}))
  const review={sessionExerciseId:e.sessionExerciseId,advice,reasonCodes:[],referenceWeightKg:advice==='UNAVAILABLE'?null:'45',plannedSetCount:planned,completedSetCount:reps.length,minReps:min,maxReps:max,incomplete:reps.length<planned,
    sets:server.snapshot.state.performedSets.map(s=>({performedSetId:s.id,ordinal:s.ordinal,reps:s.reps,contributes:advice==='INCREASE'||advice==='DECREASE'&&s.reps<min}))}
  return {server, review}
}
const closedState=pair=>({...pair,changes:{events:[]},copies:[],pending:null,busy:false,writable:true,issue:null,notice:''})
const endView=pair=>{
  const r=pair.review
  const reviewContent=r&&['INCREASE','DECREASE'].includes(r.advice)
    ? React.createElement(WeightReview,{weights:[{id:r.sessionExerciseId,name:'Bench press',results:[],review:{
        direction:r.advice==='INCREASE'?'increase':'decrease',referenceKg:r.referenceWeightKg,recommendedKg:r.advice==='INCREASE'?'47.5':'42.5',planned:r.plannedSetCount,
        completed:r.completedSetCount,incomplete:r.incomplete,sets:r.sets.map(s=>({id:s.performedSetId,reps:s.reps,contributes:s.contributes}))
      }}]}) : null
  return render(ClosedWorkoutView,{state:closedState({server:pair.server}),controller:{},summary:true,onBack(){},reviewContent})
}
test('summary keeps weight review and actual WEIGHT and CARDIO results without a preservation card',()=>{
  const pair=reviewedSession(), server=pair.server
  const plan = {kind:'BIKE',name:'실내 사이클',targetSeconds:600,targetDistanceKm:'2.5',intensity:null,inclinePercent:null,resistance:null}
  server.initialPlan.cardioActivities = [{sessionActivityId:OTHER,sourcePlacementId:OTHER,plan}]
  server.snapshot.state.appliedPlan.cardioActivities = [{sessionActivityId:OTHER,plan}]
  server.snapshot.state.sessionExercises.push({id:OTHER,kind:'CARDIO',standardExerciseId:null})
  server.snapshot.state.cardioResults = [{id:crypto.randomUUID(),sessionActivityId:OTHER,status:'COMPLETED',
    startedAt:'2026-10-31T12:20:00Z',occurredAt:server.endedAt,result:{timerMs:600000,activeMs:600000,corrected:false,distanceKm:'2.5',averageBpm:null}}]
  server.achievement = { plannedExercises:'2', completedExercises:'2', performedExercises:'2', unverifiableExercises:'0',
    displayStatus:'FULL', weight:{planned:1,completed:1,unknown:0},cardio:{planned:1,completed:1,unknown:0} }
  const before=structuredClone(server),html=endView(pair)
  assert.match(html,/<h1[^>]*>운동 기록 요약<\/h1>/);assert.match(html,/10\.31 · 토 · 21:00–21:30/);assert.match(html,/전체 완료/)
  assert.match(html,/aria-label="홈으로"/);assert.doesNotMatch(html,/기록 보존 안내/)
  assert.match(html,/3\/3세트/);assert.match(html,/>45kg<\/span>.*>→</);assert.match(html,/기준 40kg · 6–10회 × 3세트/)
  assert.match(html,/45kg × 12회/);assert.match(html,/1,665kg/)
  assert.doesNotMatch(html,/운동 수행<|이번 수행|유지 검토|기록 정정·복구 및 서버 평가 상세/);assert.match(html,/운동 기록 메뉴/)
  assert.match(html,/중량 변경 검토 사항.*<h3>WEIGHT<\/h3>.*<h3>CARDIO<\/h3>.*실내 사이클/)
  assert.match(html,/2\.5.*km/)
  assert.deepEqual(pair.server,before)
})
test('repetition contribution colors follow server review and missing planned sets create no fabricated repetitions',()=>{
  for(const [advice,reps,planned,marked,incomplete] of [
    ['INCREASE',[12,12,13],3,3,false],
    ['DECREASE',[12,12,7],3,1,false],
    ['DECREASE',[8,7,7],3,2,false],
    ['DECREASE',[10,10,9],4,0,true],
    ['DECREASE',[10,7,9],4,1,true],
  ]){
    const html=endView(reviewedSession(advice,reps,planned))
    assert.match(html,new RegExp(reps.length+'/'+planned+'세트'))
    assert.equal((html.match(/data-direction="(?:increase|decrease)"/g)??[]).length,marked)
    assert.equal(html.includes('data-incomplete="true"'),incomplete)
    assert.match(html,new RegExp('aria-label="'+(advice==='INCREASE'?'증량 검토':'감량 검토')+'"'))
    assert.doesNotMatch(html,/이번 수행|· 3세트|· 4세트|유지 검토/)
  }
})
test('history detail preserves original reference and actual equipment while exposing lightweight management menu',()=>{
  const html=render(ClosedWorkoutView,{state:closedState(reviewedSession()),controller:{},onBack(){}})
  assert.match(html,/운동 기록 상세/);assert.match(html,/웨이트 수행/);assert.match(html,/45kg × 12회/)
  assert.match(html,/aria-label="운동 기록 메뉴"/);assert.match(html,/기록 정정|기록 전체 삭제/);assert.doesNotMatch(html,/평가 변경 이력|기록 보존 안내|누락 수행 복구/)
  assert.doesNotMatch(html,/기록 정정·복구 및 서버 평가 상세|명시 종료|서버 종료 확정/)
})
test('summary uses corrected records independently from the approved routine weight',()=>{
  const pair=reviewedSession('DECREASE',[10,10,9],4)
  const mapped=summaryData(pair.server)
  assert.equal(mapped.weights[0].referenceKg,'40')
  assert.equal(mapped.weights[0].results[0].result.kg,'45')
})
