import { emptyOverviewGroups } from './fixtures/review/overview-groups.ts'
import { displayDecimal, sumDecimals } from '../src/features/statistics/display-decimal.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { session, scope, OTHER, routine } from './fixtures/workout-online-data.mjs'
import { dayStatus } from '../src/features/home/model.ts'
import { weeklyPlanDisplay, actualAnalysis, weeklySetAchievement } from '../src/features/statistics/muscle-analysis.ts'
import { mergeRecordPages, recordWeek } from '../src/features/history/record-feed.ts'
import { suggestedApproval, approvalStep, adjustApproval, changedOriginalCombination } from '../src/features/workout-online/approval-weight.ts'
import { updatedWeights } from '../src/features/workout-online/routine-weights.ts'

registerHooks({load(url,context,next){
  if(url.endsWith('.css'))return{format:'module',source:'export default new Proxy({}, {get:(_,key)=>String(key)})',shortCircuit:true}
  if(url.endsWith('.tsx'))return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText}
  return next(url,context)
}})
const { MuscleAnalysisView }=await import('../src/features/statistics/MuscleAnalysis.tsx')
const { WeightReview }=await import('../src/features/workout-flow/WeightReview.tsx')
const { StatisticsView }=await import('../src/features/statistics/StatisticsPanel.tsx')
const html=(component,props)=>renderToStaticMarkup(React.createElement(component,props))

test('the day badge displays the server status independently of the official fraction',()=>{
  const day={status:'PLANNED',reviewStatus:'PERFORMED',achievement:{officialFraction:{numerator:'0',denominator:'1'},displayStatus:'PARTIAL',selectedSessionId:OTHER}}
  const before=structuredClone(day)
  assert.equal(dayStatus(day,'2026-11-13','2026-11-14').mark,'△')
  assert.equal(dayStatus({...day,achievement:{...day.achievement,displayStatus:'BELOW'}},'2026-11-13','2026-11-14').mark,'×')
  assert.equal(dayStatus({...day,achievement:{...day.achievement,displayStatus:'FULL'}},'2026-11-13','2026-11-14').mark,'✓')
  assert.equal(dayStatus(day,'2026-11-16','2026-11-14').mark,'월')
  assert.deepEqual(day,before)
})
test('weekly plan displays server buckets, zeroes and independent contribution subtotals',()=>{
  const data = weeklyPlanDisplay({
    plannedSets:'6', plannedWorkoutDays:2, muscleGroupSubtotals:{CHEST:'6',ARMS:'1.5'},
    byDimension:{
      frontBack:[{code:'FRONT',plannedSets:'6'},{code:'BACK',plannedSets:'0'}],
      ppl:[{code:'PUSH',plannedSets:'0'},{code:'LEGS',plannedSets:'6'}],
      region:[{code:'SHOULDERS',plannedSets:'6'}],
      muscles:[{muscleId:'primary',name:'가슴',groupCode:'CHEST',participatingSets:'6',contributionSets:'6',growthGuide:null},
        {muscleId:'secondary',name:'삼두근',groupCode:'ARMS',participatingSets:'3',contributionSets:'1.5',growthGuide:null}],
    },
  })
  assert.equal(data.total,'6')
  assert.equal(data.plannedWorkoutDays,2)
  assert.equal(data.frontBack[1].planned,'0')
  assert.equal(data.ppl[0].planned,'0')
  assert.equal(data.groups[0].planned,'6')
  assert.equal(data.muscles[1].planned,'1.5')
  assert.equal(data.muscles[1].participatingSets,'3')
  assert.equal(data.muscleGroupSubtotals.ARMS,'1.5')
})
test('plan defaults to hiding zero rows and rendering relative bars without guide markers',()=>{
  const row=(id,planned)=>({id,name:id,group:'CHEST',actual:null,planned,volume:null})
  const data={total:'20',plannedWorkoutDays:2,frontBack:[row('positive','20'),row('zero','0')],ppl:[],groups:[],muscles:[],issues:[]}
  const result=html(MuscleAnalysisView,{data,plan:true})
  assert.match(result,/role="switch".*aria-checked="false"/)
  assert.match(result,/20세트/);assert.match(result,/data-chart-kind="horizontal"/)
  assert.doesNotMatch(result,/▼|>zero<|근성장 추천/)
})
test('actual muscle contribution preserves half sets and never weights volume or fabricates missing plans',()=>{
  const groups = emptyOverviewGroups()
  groups.actualGroups.byDimension.muscles = [{ muscleId: 'm', name: '근육', groupCode: 'CHEST',
    participatingSets: '6', contributionSets: '4.5', volumeKg: '100.25' }]
  const result = actualAnalysis({ ...groups, statistics: { summary: { completedSets: '6' } } })
  assert.equal(result.muscles[0].actual,'4.5');assert.equal(result.muscles[0].volume,'100.25');assert.equal(result.muscles[0].planned,null)
})
test('weekly set achievement uses full physical totals, preserves excess and distinguishes missing plans', () => {
  const groups = emptyOverviewGroups()
  groups.actualGroups.byDimension.muscles = [{ muscleId: 'm', name: '근육', groupCode: 'CHEST',
    participatingSets: '18', contributionSets: '9', volumeKg: '500' }]
  const data = actualAnalysis({ ...groups, statistics: { planCoverage: 'FULL_SCHEDULE_HISTORY', summary: { completedSets: '18', plannedSets: '66' } } })
  assert.equal(data.plannedTotal, '66')
  for (const [total, plannedTotal, label, percent] of [
    ['18', '66', '27%', 18 / 66 * 100], ['0', '66', '0%', 0], ['78', '66', '118%', 100], ['80', '66', '121%', 100],
    ['0', '0', '계획 없음', undefined], ['18', '0', '계획 없음', undefined], ['18', null, '미확인', undefined], ['—', '66', '미확인', undefined],
  ]) {
    const sample = { ...data, total, plannedTotal }
    assert.deepEqual(weeklySetAchievement(sample), { label, percent })
    const result = html(MuscleAnalysisView, { data: sample, plan: false })
    assert.ok(result.includes(`aria-valuetext="${label}"`))
    assert.equal(result.includes('aria-valuenow='), percent !== undefined)
    assert.ok(result.includes(`width:${percent ?? 0}%`))
  }
  const partial = actualAnalysis({ ...groups, statistics: { planCoverage: 'PARTIAL_SCHEDULE_HISTORY', summary: { completedSets: '18', plannedSets: '66' } } })
  assert.equal(partial.plannedTotal, null)
  assert.equal(weeklySetAchievement(partial).label, '미확인')
})
test('week captions show actual Monday-Sunday ranges across month and year boundaries',()=>{
  assert.deepEqual(recordWeek('2026-11-01'),{key:'2026-10-26',title:'10월 4주차',range:'10/26~11/1',start:'2026-10-26',end:'2026-11-01'})
  assert.equal(recordWeek('2027-01-01').range,'12/28~1/3')
  assert.equal(recordWeek('2026-11-15').title,'11월 2주차')
})
test('additional pages keep server order, deduplicate by session ID and update the existing summary',()=>{
  const first = { sessions:[{ id:'a',version:'1' },{ id:'b',version:'1' }], nextCursor:'second' }
  const second = { sessions:[{ id:'b',version:'2' },{ id:'c',version:'1' },{ id:'c',version:'1' }], nextCursor:null }
  assert.deepEqual(mergeRecordPages(first, second).sessions, [{ id:'a',version:'1' },{ id:'b',version:'2' },{ id:'c',version:'1' }])
  assert.deepEqual(mergeRecordPages(undefined, second).sessions.map(r=>r.id), ['b','c'])
  assert.equal(mergeRecordPages(first, second).nextCursor,null)
})
test('approval recommendation and manual step differ by load type and remain exact decimals',()=>{
  assert.equal(suggestedApproval('95','increase','PLATE'),'100');assert.equal(suggestedApproval('999.999999','increase','PLATE'),null);assert.equal(suggestedApproval('1','decrease','STACK'),'0')
  assert.equal(suggestedApproval('20','increase','DUMBBELL'),'22');assert.equal(approvalStep('PLATE'),'2.5');assert.equal(approvalStep(null),'1')
  assert.equal(adjustApproval('99999999999990.5',1,'2.5'),'99999999999993')
  assert.throws(()=>adjustApproval('9007199254740993.5',1,'2.5'),/허용 중량/)
})
test('approval UI presents drafts and disabled server action, without invoking any write',()=>{
  const weights=[{id:'w',name:'벤치',loadType:'PLATE',results:[],review:{direction:'increase',referenceKg:'95',recommendedKg:'100',planned:3,completed:3,incomplete:false,sets:[]}}]
  const result=html(WeightReview,{weights})
  assert.match(result,/<h2\b[^>]*>중량 변경 검토 사항<\/h2>/);assert.match(result,/>95kg<\/span>.*→.*data-approval-direction="increase"><strong>100kg/)
  assert.match(result,/<button(?=[^>]*\bdisabled="")[^>]*>전체 승인</)
  assert.match(result,/공식 승인 중량은 저장되지 않습니다/)
})
test('changed combination is excluded in the display while same-combination extra exercise preserves original eligibility',()=>{
  const s=session({status:'FINISHED'}),before=structuredClone(s)
  assert.equal(changedOriginalCombination(s.initialPlan,s.snapshot.state),false)
  s.snapshot.state.appliedPlan.weightExercises.push({...s.snapshot.state.appliedPlan.weightExercises[0],sessionExerciseId:'added'})
  assert.equal(changedOriginalCombination(s.initialPlan,s.snapshot.state),false)
  s.snapshot.state.appliedPlan.weightExercises[0].manufacturerId=OTHER
  assert.equal(changedOriginalCombination(s.initialPlan,s.snapshot.state),true)
  assert.deepEqual(s.initialPlan,before.initialPlan)
})
test('record main is exactly four analysis entries without a separate history analysis card',()=>{
  const result=html(StatisticsView,{data:{...scope,fromDate:'2026-11-09',toDateExclusive:'2026-11-16',summary:{completedSets:'0',volumeLoadKg:'0'},cardioActiveMs:'0',officialWorkoutMs:'0',plannedWorkoutDays:null,routineAchievementPercent:null,days:[],muscles:[],exercises:[]},planning:{effectiveWorkoutDays:null},screen:'summary',onScreen(){},onOpen(){},onHistory(){}})
  for(const title of ['운동 현황','성장 추적','주간 근육 계획','주간 근육 통계'])assert.match(result,new RegExp(title))
  assert.equal((result.match(/<button/g)||[]).length,4);assert.doesNotMatch(result,/근육별 통계 분석|운동 이력 전체 보기/)
})
test('weekly summary distinguishes first workout, zero achievement, free workouts and unready reads in both modes', () => {
  const statistics = { ...scope, fromDate: '2026-11-09', toDateExclusive: '2026-11-16', summary: { completedSets: '0' },
    officialWorkoutMs: '0', cardioActiveMs: '0', plannedWorkoutDays: 3, routineAchievementPercent: '0' }
  const established = { statistics, hasCompletedWorkout: true, completedSessions: 0, noPlannedWorkouts: false, effectiveWorkoutDays: '0' }
  for (const deload of [false, true]) {
    const render = (planning, summaryIssue) => html(StatisticsView, { planning, data: planning?.statistics ?? null,
      screen: 'summary', today: '2026-11-12', deload, summaryIssue, onScreen() {}, onOpen() {}, onHistory() {} })
    const first = render({ ...established, hasCompletedWorkout: false, noPlannedWorkouts: true })
    assert.match(first, /이번 주 요약.*11\.09 – 11\.15.*첫 운동을 기록해 보세요/)
    assert.match(first, /달성률과<br\/>운동 시간, 수행 세트를 확인할 수 있어요\./)
    assert.doesNotMatch(first, /role="progressbar"|총 운동 시간/)
    assert.match(render(established), /0%.*aria-valuenow="0".*계획한 3일 중 0일 운동 완료.*0:00.*0세트.*0:00/)
    const unplanned = { ...established, noPlannedWorkouts: true, statistics: { ...statistics, plannedWorkoutDays: null, routineAchievementPercent: null } }
    const past = render(unplanned)
    assert.match(past, /이번 주에 계획된 운동이 없어요.*자유 운동도 아래 통계에 포함돼요.*0세트/)
    assert.doesNotMatch(past, /—|확인 불가|미확인|role="progressbar"/)
    assert.match(render({ ...unplanned, completedSessions: 2, statistics: { ...unplanned.statistics,
      officialWorkoutMs: '1800000', cardioActiveMs: '300000', summary: { completedSets: '12' } } }), /자유 운동을 2회 완료했어요.*30:00.*12세트.*5:00/)
    assert.match(render(null), /aria-busy="true".*이번 주 요약을 불러오고 있어요/)
    const error = render(null, React.createElement('button', null, '다시 조회'))
    assert.match(error, /다시 조회/)
    assert.doesNotMatch(error, /첫 운동을 기록해 보세요|0세트|role="progressbar"/)
  }
})
test('new equipment combination is serialized as a separate placement, never an approval on the old placement',()=>{
  const draft={...routine.weightPlacements[0],id:OTHER,approvedWeightKg:null,setCount:'3',minReps:'6',maxReps:'10',initialWeightKg:'40',approve:false,nextWeightKg:''}
  const result=updatedWeights([draft])
  assert.equal(result[0].mode,'NEW');assert.equal(result[0].id,OTHER)
})

test('display rounding preserves large decimal strings and exact chart totals',()=>{
 assert.equal(displayDecimal('66.666667'),'66.67')
 assert.equal(displayDecimal('56.25'),'56.25')
 assert.equal(displayDecimal('999999999999999999.999999'),'1,000,000,000,000,000,000')
 assert.equal(sumDecimals(['999999999999999999.5','0.5']),'1000000000000000000')
 assert.equal(sumDecimals(['1.5','2','0.25']),'3.75')
})
