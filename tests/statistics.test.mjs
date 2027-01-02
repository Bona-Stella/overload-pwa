import { emptyOverviewGroups } from './fixtures/review/overview-groups.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StatisticsApi, overview, periodFor, weightStats } from '../src/features/statistics/api.ts'
import { scope, OTHER, routine } from './fixtures/workout-online-data.mjs'

registerHooks({load(url,context,next){
  if(url.endsWith('.css'))return{format:'module',source:'export default new Proxy({}, {get: (_, key) => String(key)})',shortCircuit:true}
  if(url.endsWith('.tsx'))return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText}
  return next(url,context)
}})
const {StatisticsView}=await import('../src/features/statistics/StatisticsPanel.tsx')
const { ActivityTrendChart } = await import('../src/features/statistics/ActivityTrendChart.tsx')
const { ActivityTrendPanel } = await import('../src/features/statistics/ActivityTrendPanel.tsx')
const { SearchResults } = await import('../src/components/SearchList.tsx')
const { actualAnalysis } = await import('../src/features/statistics/muscle-analysis.ts')
const {ScheduleEditor}=await import('../src/features/statistics/WeeklySchedulePanel.tsx')
const weights={plannedSets:'4',completedSets:'3',reps:'28',volumeLoadKg:'2140',setsWithoutVolume:'0'}
const period={fromDate:'2026-10-26',toDateExclusive:'2026-11-02'}
const fixture = () => ({ ...scope, ...period, planCoverage: 'PARTIAL_SCHEDULE_HISTORY', plannedWorkoutDays: null, routineAchievementPercent: null,
  summary: { ...weights }, cardioActiveMs: '1800000', cardioWorkoutDays: '1',
  days: [{ date: '2026-11-01', weights: { ...weights }, cardioActiveMs: '1800000' }],
  exercises: [{ standardExerciseId: OTHER, name: '스쿼트', weights: { ...weights } }],
  officialWorkoutMs: '0',
  cardio: [{ kind: 'TREADMILL', name: '달리기', activeMs: '1800000', distanceKm: '3.8', recordsWithoutDistance: '0' }],
})
function overviewGroups() {
  const groups = emptyOverviewGroups()
  groups.actualGroups.byDimension.muscles = [
    { muscleId: OTHER, name: '대퇴사두근', groupCode: 'LEGS', participatingSets: '3', contributionSets: '3', volumeKg: '2140' },
    { muscleId: scope.userId, name: '보조근', groupCode: 'LEGS', participatingSets: '3', contributionSets: '1.5', volumeKg: null },
  ]
  groups.actualGroups.byDimension.region.find(bucket => bucket.code === 'LEGS').completedSets = '3'
  return groups
}

test('DELOAD Overview accepts an unapproved planned weight and still fences malformed plans', async () => {
  const data = planned()
  data.plannedDays = [{
    date: period.fromDate, status: 'PLANNED', scheduleVersion: null,
    plan: { ...routine, weightPlacements: routine.weightPlacements.map(weight => ({ ...weight, approvedWeightKg: null })) },
    reviewStatus: null, reviewRevision: null,
    achievement: { plannedExercises: 1, completedExercises: 0, selectedSessionId: null, displayStatus: 'SCHEDULED',
      performedRoutine: null, officialFraction: { numerator: '0', denominator: '1' } },
  }]
  const api = new StatisticsApi({ workoutRequest: async () => ({ status: 200, data }) })
  const signal = new AbortController().signal
  assert.deepEqual(await api.overview(scope, period, signal, 'shared', 'DELOAD'), data)
  await assert.rejects(api.overview(scope, period, signal, 'shared', 'GENERAL'), { code: 'RESPONSE_INVALID' })
  const [weight] = data.plannedDays[0].plan.weightPlacements
  weight.initialWeightKg = null
  await assert.rejects(api.overview(scope, period, signal, undefined, 'DELOAD'), { code: 'RESPONSE_INVALID' })
  weight.initialWeightKg = '25'
  data.plannedDays[0].plan.dataGeneration = '55'
  await assert.rejects(api.overview(scope, period, signal, undefined, 'DELOAD'), { code: 'RESPONSE_INVALID' })
})

test('activity trend renders known values from one snapshot and distinguishes zero, unknown and exact decimal labels', () => {
  const html = renderToStaticMarkup(React.createElement(ActivityTrendChart, { label: '총중량', unit: 'kg', data: [
    { id: 'mon', label: '월', value: '0' }, { id: 'tue', label: '화', value: null }, { id: 'wed', label: '수', value: '52.500001' },
  ] }))
  assert.match(html, /data-activity-point="월"[^]*?height="0"[^]*?data-value="0"/)
  assert.match(html, /data-activity-point="수"[^]*?data-value="52\.500001"/)
  assert.match(html, /화: 확인 불가/)
  assert.match(html, /수: 52\.500001kg/)
  assert.equal((html.match(/data-value=/g) ?? []).length, 2)
})

test('overview uses authenticated GET with no write body and preserves the original abort signal',async()=>{
  let request
  const api=new StatisticsApi({workoutRequest:async(...args)=>{request=args;return{status:200,data:planned()}}})
  const signal=new AbortController().signal,result=await api.overview(scope,period,signal)
  assert.equal(result.statistics.summary.volumeLoadKg,'2140');assert.equal(request[0],scope.userId)
  assert.equal(request[1],'/api/v1/statistics/overview?fromDate=2026-10-26&toDateExclusive=2026-11-02')
  assert.equal(request[2],'GET');assert.equal(request[3],undefined);assert.equal(request[4],signal)
})
test('overview rejects other owners, generations and mismatched date ranges before rendering',async()=>{
  for(const [patch,code] of [[{userId:OTHER},'OWNER_MISMATCH'],[{dataGeneration:'9'},'DATA_GENERATION_MISMATCH'],[{fromDate:'2026-10-27'},'RESPONSE_INVALID'],[{toDateExclusive:'2026-11-03'},'RESPONSE_INVALID']]){
    const api=new StatisticsApi({workoutRequest:async()=>({status:200,data:{...planned(),statistics:{...planned().statistics,...patch}}})})
    await assert.rejects(api.overview(scope,period,new AbortController().signal),error=>error.code===code)
  }
})
test('overview retains exact aggregate decimals and valid nulls while rejecting malformed facts',()=>{
  const data=planned();data.statistics.summary.volumeLoadKg='9007199254740993.500001';assert.equal(overview(data),true)
  for(const patch of [{volumeLoadKg:2140},{volumeLoadKg:'2e3'},{volumeLoadKg:'1.0000001'},{completedSets:'3',setsWithoutVolume:'4'}]){
    assert.equal(weightStats({...weights,...patch}),false)
    assert.equal(overview({...data,statistics:{...data.statistics,summary:{...weights,...patch}}}),false)
  }
  assert.equal(overview({...data,statistics:{...data.statistics,fromDate:'2026-02-30'}}),false)
  const unknown=partial()
  unknown.statistics.summary.volumeLoadKg=null;unknown.statistics.summary.setsWithoutVolume='3'
  unknown.statistics.cardio[0].distanceKm=null
  Object.assign(unknown.cardioByKind[0],{distanceKm:null,manualDistanceKm:null,manualRecords:'0',recordsWithoutDistance:'1'})
  assert.equal(overview(unknown),true)
  assert.equal(overview({...unknown,statistics:{...unknown.statistics,plannedWorkoutDays:4,routineAchievementPercent:'75'}}),false)
})

test('overview validates exact half-set contribution without changing integer actual counts', () => {
  const response = planned()
  assert.equal(overview(response), true)
  for (const value of ['3.0', '1.499999', '1.50', 1.5]) {
    const changed = structuredClone(response)
    changed.actualGroups.byDimension.muscles[1].contributionSets = value
    assert.equal(overview(changed), false)
  }
  response.actualGroups.byDimension.region[0].completedSets = '1.5'
  assert.equal(overview(response), false)
})
test('overview forwards cancellation to an in-flight transport request',async()=>{
  const controller=new AbortController(),failure=new DOMException('Cancelled','AbortError')
  const api=new StatisticsApi({workoutRequest:(_owner,_path,_method,_body,signal)=>new Promise((_resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
  })})
  const pending=api.overview(scope,period,controller.signal)
  controller.abort(failure)
  await assert.rejects(pending,error=>error===failure)
})

test('week periods are Monday to Sunday and month periods keep true calendar length',()=>{
  assert.deepEqual(periodFor(new Date(2026,10,1,23,30),'week',0),period)
  assert.deepEqual(periodFor(new Date(2026,10,1),'week',1),{fromDate:'2026-11-02',toDateExclusive:'2026-11-09'})
  assert.deepEqual(periodFor(new Date(2026,0,31),'month',1),{fromDate:'2026-02-01',toDateExclusive:'2026-03-01'})
  assert.deepEqual(periodFor(new Date(2024,1,29),'month',0),{fromDate:'2024-02-01',toDateExclusive:'2024-03-01'})
})
test('summary distinguishes confirmed server records from unsent local facts and does not invent a weekly achievement',()=>{
  const html=renderToStaticMarkup(React.createElement(StatisticsView,{data:partial().statistics,planning:partial(),screen:'activity',onScreen(){},onHistory(){}}))
  assert.match(html,/완료 세트/);assert.match(html,/30분/);assert.match(html,/아직 서버에 저장하지 못한 기록은 빠져 있어요/)
  assert.match(html,/아직 확인할 수 없어요/);assert.doesNotMatch(html.replace(/<[^>]*>/g,''),/75%|100%/)
  assert.doesNotMatch(html,/유산소 수행 기록 보기/);assert.match(html,/운동 이력/);assert.match(html,/운동량 추이/)
  assert.match(html,/주간 루틴 달성/);assert.match(html,/누적 일수/);assert.match(html,/미확인/)
})
test('weekly muscle statistics uses server classifications and preserves exact muscle contributions',()=>{
  const data=partial(), analysis=actualAnalysis(data)
  assert.equal(analysis.muscles.find(m=>m.name==='보조근').actual,'1.5')
  assert.equal(analysis.muscles.find(m=>m.name==='대퇴사두근').actual,'3')
  assert.equal(analysis.muscles.find(m=>m.name==='대퇴사두근').planned,null)
  assert.equal(analysis.groups.find(g => g.id === 'LEGS').actual, '3')
  const html=renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,screen:'muscles',onScreen(){},onHistory(){}}))
  assert.match(html,/주간 근육 통계/)
  assert.match(html,/주간 세트 달성률/)
  assert.match(html,/당시 계획 확인 필요/);assert.doesNotMatch(html,/>주간<|>월간<|type="date"/)
})

const planned=()=>({...overviewGroups(),plannedCardioMs:'0',statistics:{...fixture(),planCoverage:'FULL_SCHEDULE_HISTORY',plannedWorkoutDays:4,routineAchievementPercent:'56.25'},hasCompletedWorkout:true,completedSessions:2,noPlannedWorkouts:false,effectiveWorkoutDays:'2.25',unknownPlanDays:0,unverifiableDays:0,plannedDays:[],cardioByKind:[{kind:'TREADMILL',activeMs:'1800000',distanceKm:'3.8',manualDistanceKm:'3.8',calculatedDistanceKm:null,unknownSourceDistanceKm:null,manualRecords:'1',calculatedRecords:'0',unknownSourceRecords:'0',recordsWithoutDistance:'0'}]})
const partial=()=>({...planned(),statistics:fixture(),...overviewGroups(),plannedCardioMs:null,effectiveWorkoutDays:null,unknownPlanDays:7})
const weekly=()=>({...scope,version:'0',timeZone:'Asia/Seoul',appliedAt:null,assignments:[]})
test('overview accepts verified weekly rate and rejects fabricated denominators for unknown history',async()=>{
  const data=planned();assert.equal(overview(data),true)
  assert.equal(overview({...data,unknownPlanDays:1}),false)
  assert.equal(overview({...data,unverifiableDays:1}),false)
  assert.equal(overview({...data,statistics:{...data.statistics,routineAchievementPercent:'101'}}),false)
  const unknown={...data,unknownPlanDays:7,effectiveWorkoutDays:null,statistics:{...data.statistics,planCoverage:'PARTIAL_SCHEDULE_HISTORY',plannedWorkoutDays:null,routineAchievementPercent:null}}
  assert.equal(overview(unknown),true)
  let request
  const api=new StatisticsApi({workoutRequest:async(...args)=>{request=args;return{status:200,data}}})
  assert.deepEqual(await api.overview(scope,period,new AbortController().signal),data)
  assert.match(request[1],/^\/api\/v1\/statistics\/overview\?/)
})
test('weekly summary displays 2.25 out of 4 and rounded 56 percent without adding extra workouts',()=>{
  const data=planned(),html=renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,screen:'activity',onScreen(){},onHistory(){}}))
  assert.match(html,/2\.25 \/ 4일/);assert.match(html,/56%/);assert.doesNotMatch(html,/아직 확인할 수 없어요/)
})
test('activity summary shows zero only for a received empty total and keeps all decimal places', () => {
  const render = data => renderToStaticMarkup(React.createElement(StatisticsView, {
    data, planning: null, screen: 'activity', onScreen() {}, onOpen() {}, onHistory() {},
  }))
  const volume = html => html.match(/>총중량<\/span><strong>(.*?)<\/strong>/)?.[1]
  assert.equal(volume(render(null)), '')
  for (const total of [null, '0', '2190.00001', '9007199254740993.500001']) {
    const data = fixture()
    data.summary.volumeLoadKg = total
    const expected = total === '2190.00001' ? '2,190.00001'
      : total === '9007199254740993.500001' ? '9,007,199,254,740,993.500001' : '0'
    assert.equal(volume(render(data)), expected + '<small>kg</small>')
  }
})
test('schedule editor has seven routine or rest choices and the shared back header',()=>{
  const html=renderToStaticMarkup(React.createElement(ScheduleEditor,{state:weekly(),routines:[{id:OTHER,name:'routine',version:'0'}],busy:false,onSave(){},onCancel(){}}))
  assert.equal((html.match(/data-dropdown-label="[월화수목금토일]요일 루틴"/g)||[]).length,7);assert.match(html,/루틴 후보 필터/);assert.match(html,/aria-label="루틴으로"/);assert.match(html,/일정 저장/)
})

test('existing schedule editor applies immediately without reservation controls',()=>{
  const state={...weekly(),version:'1',appliedAt:'2026-11-06T00:00:00Z'}
  const html=renderToStaticMarkup(React.createElement(ScheduleEditor,{state,routines:[],busy:false,onSave(){},onCancel(){}}))
  assert.match(html,/일정 저장/);assert.doesNotMatch(html,/저장 즉시 적용|예약|다음 월요일/)
})

test('first registration week renders two out of three without inventing plans before registration',()=>{
  const data=planned();data.statistics.plannedWorkoutDays=3;data.statistics.routineAchievementPercent='66.666667';data.effectiveWorkoutDays='2'
  data.plannedDays=[{date:'2026-11-09',status:'BEFORE_REGISTRATION',scheduleVersion:null,plan:null,reviewStatus:null,reviewRevision:null,achievement:{plannedExercises:null,completedExercises:null,selectedSessionId:null,displayStatus:'UNVERIFIABLE',performedRoutine: null, officialFraction:null}}]
  const render=()=>{
    assert.equal(overview(data),true)
    return renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,achievementAnchor:'2026-11-09',screen:'activity',onScreen(){},onHistory(){}}))
  }
  data.statistics.days=[]
  const html=render()
  assert.match(html,/2 \/ 3일/);assert.match(html,/67%/);assert.match(html,/title="2026-11-09 일정 등록 전"/);assert.doesNotMatch(html,/과거 계획 확인 불가|undefined|null종목/)
  // A free workout before registration is a record. Never call that day missed.
  data.statistics.days=[{date:'2026-11-09',weights,cardioActiveMs:'0'}]
  assert.match(render(),/title="2026-11-09 운동 기록 있음"/);assert.doesNotMatch(render(),/2026-11-09 미수행/)
})
test('weekly achievement shows a rest-day workout and clears the date it replaced',()=>{
  const dates=Array.from({length:7},(_,i)=>'2026-12-'+(21+i)),week={fromDate:dates[0],toDateExclusive:'2026-12-28'}
  const performedRoutine={id:scope.userId,name:'하체',tag:'LEGS'},states=['FULL','REST','MADE_UP','FULL','MISSED','REST','REST']
  const data={...planned(),noPlannedWorkouts:false,effectiveWorkoutDays:'2',plannedDays:dates.map((date,i)=>({date,status:[1,3,5,6].includes(i)?'REST':'PLANNED',
    scheduleVersion:'1',plan:null,reviewStatus:null,reviewRevision:null,achievement:{plannedExercises:1,completedExercises:states[i]==='FULL'?1:0,selectedSessionId:null,
      displayStatus:states[i],performedRoutine:states[i]==='FULL'?performedRoutine:null,officialFraction:null}}))}
  Object.assign(data.statistics,week,{plannedWorkoutDays:3,routineAchievementPercent:'66.666667',days:[]})
  assert.equal(overview(data),true)
  assert.equal(overview({...data,plannedDays:data.plannedDays.map(day=>({...day,achievement:{...day.achievement,performedRoutine:{id:'x',name:'',tag:null}}}))}),false)
  const html=renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,achievementAnchor:dates[0],today:dates[6],screen:'activity',onScreen(){},onHistory(){}}))
  assert.match(html,/2 \/ 3일/);assert.match(html,/title="2026-12-23 다른 날 수행"/);assert.match(html,/title="2026-12-24 전체 달성"/)
  assert.match(html,/× 미수행/)
  assert.match(html,/title="2026-12-25 미수행"/);assert.match(html,/title="2026-12-22 휴식"/);assert.doesNotMatch(html,/미확인/)
})
test('first week uses the server plan and distinguishes no remaining days from an unregistered week', () => {
  const data = planned()
  const dates = Array.from({length: 7}, (_, i) => '2026-12-' + (21+i))
  Object.assign(data.statistics, { fromDate: dates[0], toDateExclusive: '2026-12-28', days: [], plannedWorkoutDays: 0, routineAchievementPercent: null })
  Object.assign(data, { hasCompletedWorkout: false, completedSessions: 0, effectiveWorkoutDays: '0', noPlannedWorkouts: true })
  data.plannedDays = dates.map((date, i) => ({
    date, status: i < 5 ? 'BEFORE_REGISTRATION' : 'REST', scheduleVersion: i < 5 ? null : '1',
    reviewStatus: null, reviewRevision: null, plan: null,
    achievement: { displayStatus: i < 5 ? 'UNVERIFIABLE' : 'REST', plannedExercises: null, completedExercises: null,
      performedRoutine: null, selectedSessionId: null, officialFraction: null },
  }))
  const render = screen => renderToStaticMarkup(React.createElement(StatisticsView, {
    data: data.statistics, planning: data, today: dates[5], achievementAnchor: dates[0], screen,
  }))
  assert.equal(overview(data), true)
  assert.match(render('summary'), /이번 주는 남은 계획이 없어요.*일정을 등록한 날부터 계산해요/)
  assert.match(render('activity'), /이번 주는 남은 계획이 없어요/)
  Object.assign(data, { hasCompletedWorkout: true, completedSessions: 1 })
  assert.match(render('summary'), /이번 주는 남은 계획이 없어요.*자유 운동을 1회 완료했어요/)
  Object.assign(data, { noPlannedWorkouts: false, effectiveWorkoutDays: '1' })
  Object.assign(data.statistics, { plannedWorkoutDays: 1, routineAchievementPercent: '100' })
  Object.assign(data.plannedDays[0], { status: 'PLANNED', scheduleVersion: '1', plan: routine })
  Object.assign(data.plannedDays[0].achievement, { displayStatus: 'MADE_UP', plannedExercises: 1, completedExercises: 0,
    officialFraction: { numerator: '0', denominator: '1' } })
  Object.assign(data.plannedDays[5].achievement, { displayStatus: 'FULL', plannedExercises: 1, completedExercises: 1,
    selectedSessionId: OTHER, performedRoutine: { id: routine.id, name: routine.name, tag: 'PULL' }, officialFraction: { numerator: '1', denominator: '1' } })
  assert.equal(overview(data), true)
  assert.match(render('summary'), /100%.*계획한 1일 중 1일 운동 완료/)
  assert.match(render('activity'), /title="2026-12-21 다른 날 수행".*?aria-label="다른 날 수행".*?data-glyph="rest"/)
})
test('weekly legend names only the final cross results shown that week', () => {
  const dates = Array.from({ length: 7 }, (_, i) => '2026-12-' + (21 + i))
  for (const [first, second, expected] of [
    ['MISSED', 'MISSED', '× 미수행'],
    ['BELOW', 'BELOW', '× 기준 미달'],
    ['BELOW', 'MISSED', '× 미수행·기준 미달'],
    ['FULL', 'FULL', null],
  ]) {
    const data = planned()
    Object.assign(data.statistics, { fromDate: dates[0], toDateExclusive: '2026-12-28', days: [] })
    data.plannedDays = [first, second, 'MISSED', 'UNVERIFIABLE', 'REST', 'REST', 'REST'].map((displayStatus, i) => ({
      date: dates[i], status: displayStatus === 'REST' ? 'REST' : 'PLANNED',
      reviewStatus: i === 2 ? 'PENDING' : null, achievement: { displayStatus },
    }))
    const html = renderToStaticMarkup(React.createElement(StatisticsView, {
      data: data.statistics, planning: data, achievementAnchor: dates[0], today: dates[6], screen: 'activity',
    }))
    assert.deepEqual(html.match(/× [^<]+/g), expected ? [expected] : null)
    assert.match(html, /– 휴식.*· 기록 없음.*\? 미확인/)
    assert.match(html, /title="2026-12-23 운동 판정 대기"/)
  }
})
test('a new account sees both units and pre-registration days instead of unknown evidence',()=>{
  const dates=Array.from({length:7},(_,i)=>'2026-12-'+(21+i)),week={fromDate:dates[0],toDateExclusive:'2026-12-28'}
  const zero={plannedSets:'0',completedSets:'0',reps:'0',volumeLoadKg:null,setsWithoutVolume:'0'}
  const data={...planned(),hasCompletedWorkout:false,completedSessions:0,noPlannedWorkouts:true,effectiveWorkoutDays:'0',cardioByKind:[],
    plannedDays:dates.map(date=>({date,status:'BEFORE_REGISTRATION',scheduleVersion:null,plan:null,reviewStatus:null,reviewRevision:null,
      achievement:{plannedExercises:null,completedExercises:null,selectedSessionId:null,displayStatus:'UNVERIFIABLE',performedRoutine: null, officialFraction:null}}))}
  Object.assign(data.statistics,week,{plannedWorkoutDays:0,routineAchievementPercent:null,summary:zero,officialWorkoutMs:'0',cardioActiveMs:'0',cardioWorkoutDays:'0',days:[],exercises:[],cardio:[]})
  assert.equal(overview(data),true)
  const reads={trendPending:false,search:{query:'',selected:'',selectedName:'',scope:'all',tag:'ALL'},setSearch(){},retryTrend(){},
    trend:{...scope,range:week,dimension:'ALL',target:null,days:dates.map(date=>({date,completedSets:'0',volumeKg:null})),totals:{completedSets:'0',volumeKg:null}}}
  const html=renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,achievementAnchor:dates[0],today:dates[1],screen:'activity',onScreen(){},onHistory(){}}))
  assert.match(html,/– 휴식.*· 기록 없음/)
  assert.doesNotMatch(html,/미수행/)
  assert.match(html,/title="2026-12-21 일정 등록 전"/);assert.match(html,/계획된 운동이 없어요/)
  assert.doesNotMatch(html,/확인할 수 없어요|확인 불가|확인 필요|미확인|aria-label="[^"]*"[^>]*>\?</)
  const trend=metric=>renderToStaticMarkup(React.createElement(ActivityTrendPanel,{data:data.statistics,reads,overviewLoading:false,metric,onMetric(){}}))
  for(const metric of ['sets','volume'])assert.match(trend(metric),/>세트<\/button>.*>총중량<\/button>/)
  assert.match(trend('volume'),/<b>0kg<\/b>/);assert.doesNotMatch(trend('volume'),/확인 불가|>\?</)
  // A bodyweight set without a recorded load is still missing evidence.
  reads.trend.days[0]={date:dates[0],completedSets:'1',volumeKg:null};reads.trend.totals={completedSets:'1',volumeKg:null}
  assert.match(trend('volume'),/총중량<\/button>/);assert.match(trend('volume'),/월 · 확인 불가/)
})
test('cardio totals keep different kinds separate and label manual calculated and unknown legacy distances',()=>{
  const data=planned();data.cardioByKind=[{kind:'TREADMILL',activeMs:'1800000',distanceKm:'4',manualDistanceKm:null,calculatedDistanceKm:'4',unknownSourceDistanceKm:null,manualRecords:'0',calculatedRecords:'1',unknownSourceRecords:'0',recordsWithoutDistance:'0'},
    {kind:'BIKE',activeMs:'3600000',distanceKm:'20',manualDistanceKm:'18',calculatedDistanceKm:null,unknownSourceDistanceKm:'2',manualRecords:'1',calculatedRecords:'0',unknownSourceRecords:'1',recordsWithoutDistance:'0'}]
  assert.equal(overview(data),true)
  const html=renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,screen:'activity',onScreen(){},onHistory(){}}))
  for(const text of ['러닝머신 30분 4 km 계산한 거리','자전거 1시간 20 km 직접 입력 18 km · 출처 미확인 2 km'])assert.ok(shownText(html).includes(text),text)
  assert.doesNotMatch(html,/24 km|총 거리/)
})

test('overview exercise names are escaped when rendered in the current statistics view',()=>{
  const data=planned();data.statistics.exercises[0].name='<img src=x onerror=alert(1)>'
  assert.equal(overview(data),true)
  const html=renderToStaticMarkup(React.createElement(SearchResults,{options:[{id:OTHER,name:data.statistics.exercises[0].name,description:'운동'}],onSelect(){}}))
  assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.doesNotMatch(html,/<img|<script/)
})


test('overview rejects missing or malformed required cardio totals instead of accepting old responses',async()=>{
  const absent=planned();delete absent.cardioByKind
  for(const data of [absent,...[null,{},[{}]].map(cardioByKind=>({...planned(),cardioByKind}))]){
    assert.equal(overview(data),false)
    const api=new StatisticsApi({workoutRequest:async()=>({status:200,data})})
    await assert.rejects(api.overview(scope,period,new AbortController().signal),error=>error.code==='RESPONSE_INVALID')
  }
  const empty={...planned(),cardioByKind:[]}
  assert.equal(overview(empty),true)
  const api=new StatisticsApi({workoutRequest:async()=>({status:200,data:empty})})
  assert.deepEqual(await api.overview(scope,period,new AbortController().signal),empty)
})

test('activity uses cardioByKind for both content and empty state without legacy cardio fallback',()=>{
  const data=planned();data.statistics.cardio[0].name='LEGACY_CARDIO_SENTINEL'
  const render=()=>renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,screen:'activity',onScreen(){},onHistory(){}}))
  data.cardioByKind=[]
  assert.match(render(),/유산소 기록이 없어요/);assert.doesNotMatch(render(),/LEGACY_CARDIO_SENTINEL/)
  data.cardioByKind=planned().cardioByKind;data.statistics.cardio=[]
  const html=render()
  assert.match(shownText(html),/러닝머신 30분 3\.8 km 직접 입력/)
  assert.doesNotMatch(html,/유산소 기록이 없어요|LEGACY_CARDIO_SENTINEL/)
})

test('overview requires planning fields while preserving null evidence and unknown cardio measurements',()=>{
  for(const key of ['plannedDays','effectiveWorkoutDays','unknownPlanDays','unverifiableDays']){
    const data=planned();delete data[key];assert.equal(overview(data),false)
  }
  const data=partial();data.cardioByKind=[{...planned().cardioByKind[0],distanceKm:null,manualDistanceKm:null,manualRecords:'0',recordsWithoutDistance:'1'}]
  data.plannedDays=[{date:period.fromDate,status:'UNKNOWN',scheduleVersion:null,plan:null,reviewStatus:null,reviewRevision:null,achievement:{plannedExercises:null,completedExercises:null,selectedSessionId:null,displayStatus:'UNVERIFIABLE',performedRoutine: null, officialFraction:null}}]
  assert.equal(overview(data),true)
  const activity=renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,screen:'activity',onScreen(){},onHistory(){}}))
  assert.match(shownText(activity),/러닝머신 30분 거리 미입력/);assert.doesNotMatch(activity,/ km/)
  const summary=renderToStaticMarkup(React.createElement(StatisticsView,{data:data.statistics,planning:data,screen:'activity',onScreen(){},onHistory(){}}))
  assert.match(summary,/확인 불가/);assert.doesNotMatch(summary.replace(/<[^>]*>/g,''),/0%|100%|null종목|undefined/)
  const unverifiable=planned();unverifiable.unverifiableDays=1;unverifiable.effectiveWorkoutDays=null;unverifiable.statistics.routineAchievementPercent=null
  assert.equal(overview(unverifiable),true)
  const html=renderToStaticMarkup(React.createElement(StatisticsView,{data:unverifiable.statistics,planning:unverifiable,screen:'activity',onScreen(){},onHistory(){}}))
  assert.match(html,/확인 중/);assert.match(html,/유산소 목표 달성 확인 필요/)
})

const shownText = html => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
function cardioTimeData(activeMs, plans = [{ date: period.fromDate, targets: [{ kind: 'TREADMILL', seconds: 1800 }] }], range = period) {
  const data = planned()
  const kind = plans[0]?.targets[0]?.kind ?? 'TREADMILL'
  Object.assign(data.statistics, range, { cardioActiveMs: activeMs, cardio: activeMs === '0' ? [] : [{ kind, name: kind, activeMs, distanceKm: null, recordsWithoutDistance: '1' }], plannedWorkoutDays: plans.length, routineAchievementPercent: null })
  data.noPlannedWorkouts = plans.length === 0
  data.effectiveWorkoutDays = '0'
  data.cardioByKind = activeMs === '0' ? [] : [{ kind, activeMs, distanceKm: null, manualDistanceKm: null, calculatedDistanceKm: null, unknownSourceDistanceKm: null,
    manualRecords: '0', calculatedRecords: '0', unknownSourceRecords: '0', recordsWithoutDistance: '1' }]
  data.plannedCardioMs = String(plans.flatMap(plan => plan.targets).reduce((total, target) => total + target.seconds * 1000, 0))
  data.plannedDays = []
  for (let at = Date.parse(range.fromDate); at < Date.parse(range.toDateExclusive); at += 86400000) {
    const date = new Date(at).toISOString().slice(0, 10), entry = plans.find(p => p.date === date)
    data.plannedDays.push({ date, status: entry ? 'PLANNED' : 'REST', scheduleVersion: '1',
      plan: entry ? { ...scope, id: OTHER, version: '1', name: '당시 유산소 계획', weightPlacements: [],
        cardioPlacements: entry.targets.map((target, index) => ({ id: index === 0 ? scope.userId : OTHER, deletedAt: null,
          plan: { kind: target.kind, name: target.kind, targetSeconds: target.seconds, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null },
        })),
      } : null, reviewStatus: null, reviewRevision: null, achievement: {
        plannedExercises: entry?.targets.length ?? 0, completedExercises: 0, selectedSessionId: null,
        displayStatus: entry ? 'SCHEDULED' : 'REST', performedRoutine: null, officialFraction: { numerator: '0', denominator: '1' },
      },
    })
  }
  return data
}
function renderCardioTime(data) {
  assert.equal(overview(data), true)
  return shownText(renderToStaticMarkup(React.createElement(StatisticsView, { data: data.statistics, planning: data, screen: 'activity', onScreen() {}, onHistory() {} })))
}

for (const [label, activeMs, text] of [['longer', '2400000', '40분'], ['shorter', '1200000', '20분'], ['equal', '1800000', '30분']]) {
  test(`cardio detail shows actual / planned period time when actual is ${label} without inventing achievement metrics`, () => {
    const html = renderCardioTime(cardioTimeData(activeMs))
    assert.ok(html.includes(`누적 유산소 시간 ${text} 계획 30분`))
    assert.match(html, /계획하지 않은 유산소도 포함해요/)
    assert.doesNotMatch(html, /NaN|Infinity|유산소 달성률/)
  })
}

test('cardio period comparison sums each dated plan once across kinds while preserving kind-specific distances and sources', () => {
  const data = cardioTimeData('5400000', [
    { date: period.fromDate, targets: [{ kind: 'TREADMILL', seconds: 1200 }, { kind: 'BIKE', seconds: 1800 }] },
    { date: '2026-10-30', targets: [{ kind: 'TREADMILL', seconds: 600 }] },
  ])
  data.cardioByKind = [
    { ...planned().cardioByKind[0], activeMs: '1800000' },
    { kind: 'BIKE', activeMs: '3600000', distanceKm: '20', manualDistanceKm: null, calculatedDistanceKm: '20', unknownSourceDistanceKm: null, manualRecords: '0', calculatedRecords: '1', unknownSourceRecords: '0', recordsWithoutDistance: '0' },
  ]
  const html = renderCardioTime(data)
  assert.match(html, /시간 1시간 30분 계획 1시간/)
  for (const text of ['러닝머신 30분 3.8 km 직접 입력', '자전거 1시간 20 km 계산한 거리']) assert.ok(html.includes(text), text)
  assert.doesNotMatch(html, /23.8 km|총 거리/)
})

test('known absence of cardio plans is distinct from unknown historical planning and never becomes a zero denominator', () => {
  const none = cardioTimeData('900000', [])
  let html = renderCardioTime(none)
  assert.match(html, /시간 15분 계획 없음/); assert.doesNotMatch(html, /계획 0분|NaN|Infinity/)
  // A known weight-only plan also has no cardio goal.
  const weightOnly = cardioTimeData('900000')
  weightOnly.plannedCardioMs = '0'
  weightOnly.plannedDays[0].plan.cardioPlacements = []
  weightOnly.plannedDays[0].plan.weightPlacements = routine.weightPlacements
  html = renderCardioTime(weightOnly); assert.match(html, /계획 없음/)
  const unknown = cardioTimeData('900000')
  Object.assign(unknown.statistics, { planCoverage: 'PARTIAL_SCHEDULE_HISTORY', plannedWorkoutDays: null, routineAchievementPercent: null })
  unknown.unknownPlanDays = 1; unknown.effectiveWorkoutDays = null; unknown.plannedCardioMs = null
  Object.assign(unknown.plannedDays[1], { status: 'UNKNOWN', plan: null })
  html = renderCardioTime(unknown)
  assert.match(html, /시간 15분 계획 시간 확인 불가/); assert.doesNotMatch(html, /계획 없음|계획 0분|계획 30분/)
})

test('first-registration exclusions and unverifiable intensity do not erase known time goals', () => {
  const data = cardioTimeData('1800000', [{ date: '2026-10-29', targets: [{ kind: 'TREADMILL', seconds: 1800 }] }])
  for (const day of data.plannedDays.slice(0, 3)) Object.assign(day, { status: 'BEFORE_REGISTRATION', scheduleVersion: null })
  Object.assign(data.plannedDays[3], { status: 'UNVERIFIABLE' })
  data.plannedDays[3].plan.cardioPlacements[0].plan.intensity = { mode: 'SPEED', value: '8' }
  data.unverifiableDays = 1; data.effectiveWorkoutDays = null
  assert.match(renderCardioTime(data), /시간 30분 계획 30분/)
})

test('an explicit zero cumulative actual time and empty performed arrays retain known goals', () => {
  const data = cardioTimeData('0')
  assert.deepEqual(data.cardioByKind, []); assert.deepEqual(data.statistics.cardio, [])
  const html = renderCardioTime(data)
  assert.match(html, /시간 0초 계획 30분/); assert.match(html, /유산소 기록이 없어요/)
})

test('cardio display rounds seconds and preserves large integer counter precision', () => {
  const plans = [{ date: period.fromDate, targets: [{ kind: 'OTHER', seconds: 1 }] }]
  assert.match(renderCardioTime(cardioTimeData('1', plans)), /시간 0초 계획 1초/)
  assert.match(renderCardioTime(cardioTimeData('1', plans)), /기타 0초/)
  assert.match(renderCardioTime(cardioTimeData('59999', plans)), /시간 1분 계획 1초/)
  assert.match(renderCardioTime(cardioTimeData('60001', plans)), /시간 1분 계획 1초/)
  assert.match(renderCardioTime(cardioTimeData('9007199254740993', plans)), /시간 2501999792시간 59분 1초 계획 1초/)
})

test('missing or null actual time and unsupported zero/missing/null plan targets are rejected by the unchanged API validator', async () => {
  const invalid = []
  for (const value of [null, undefined]) {
    const data = cardioTimeData('0'); data.statistics.cardioActiveMs = value; invalid.push(data)
  }
  for (const value of [0, null, undefined]) {
    const data = cardioTimeData('0'); data.plannedDays[0].plan.cardioPlacements[0].plan.targetSeconds = value; invalid.push(data)
  }
  for (const data of invalid) {
    const api = new StatisticsApi({ workoutRequest: async () => ({ status: 200, data }) })
    await assert.rejects(api.overview(scope, period, new AbortController().signal), { code: 'RESPONSE_INVALID' })
  }
})

test('cardio comparison uses only the selected week/month overview returned through the current API query', async () => {
  const ranges = [periodFor(new Date(2026, 10, 3), 'week', -1), periodFor(new Date(2026, 10, 3), 'month', -1)]
  for (const [index, range] of ranges.entries()) {
    const expectedMinutes = (index + 1) * 20
    const data = cardioTimeData(String(expectedMinutes * 60000), [{ date: range.fromDate, targets: [{ kind: 'BIKE', seconds: (index + 1) * 600 }] }], range)
    const api = new StatisticsApi({ workoutRequest: async (userId, path, method, body) => {
      assert.equal(userId, scope.userId); assert.equal(method, 'GET'); assert.equal(body, undefined)
      assert.equal(path, '/api/v1/statistics/overview?' + new URLSearchParams(range))
      return { status: 200, data }
    } })
    const result = await api.overview(scope, range, new AbortController().signal)
    assert.ok(renderCardioTime(result).includes(`시간 ${expectedMinutes}분 계획 ${(index + 1) * 10}분`))
  }
})
