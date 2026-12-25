import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { growthChartData, growthPointGroups } from '../src/features/statistics/growth-chart.ts'
import { GrowthApi, growthPoint } from '../src/features/statistics/growth.ts'
import { scope, OTHER } from './fixtures/workout-online-data.mjs'
registerHooks({load(url,context,next){
  if(url.endsWith('.css'))return{format:'module',source:'export default new Proxy({}, {get:(_,key)=>String(key)})',shortCircuit:true}
  if(url.endsWith('.tsx'))return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText}
  return next(url,context)
}})
const {GrowthGraph,GrowthPanel}=await import('../src/features/statistics/GrowthPanel.tsx')
const ID='11111111-1111-4111-8111-111111111111',SECOND='22222222-2222-4222-8222-222222222222'
const envelope=()=>({...scope,period:'3',range:{fromDate:'2026-08-02',toDateExclusive:'2026-11-03',timeZone:'UTC'}})
const point=(id=ID)=>({id,previousWeightKg:'80',approvedWeightKg:'82.5',occurredAt:'2026-11-01T00:00:00Z',recordedAt:'2026-11-01T00:00:01Z',source:'ROUTINE_EDITOR',sessionId:null,placementId:ID,routineName:'삭제된 루틴'})
test('growth search uses authenticated GET, chosen period, literal query and original abort signal',async()=>{
  let request;const data={...envelope(),query:'old %',offset:0,exercises:[{standardExerciseId:OTHER,name:'old exercise',
    aliases:['old %'],regionCode:null,primaryMuscleName:null,lastApprovalAt:'2026-11-01T00:00:00Z'}],nextOffset:null}
  const api=new GrowthApi({workoutRequest:async(...args)=>{request=args;return{status:200,data}}}),signal=new AbortController().signal
  assert.deepEqual(await api.search(scope,'3','UTC','old %',0,signal),data)
  assert.equal(request[0],scope.userId);assert.equal(request[2],'GET');assert.equal(request[3],undefined);assert.equal(request[4],signal)
  assert.match(request[1],/period=3&timeZone=UTC&q=old\+%25&offset=0/)
})
test('growth history rejects mismatched owners, generations, and standard exercises', async () => {
  const data = { ...envelope(), standardExerciseId: OTHER, points: [point()], nextCursor: null }
  for (const [patch, code] of [[{userId:ID},'OWNER_MISMATCH'],[{dataGeneration:'9'},'DATA_GENERATION_MISMATCH'],[{standardExerciseId:ID},'RESPONSE_INVALID']]) {
    const api = new GrowthApi({workoutRequest:async()=>({status:200,data:{...data,...patch}})})
    await assert.rejects(api.history(scope, OTHER, '3', 'UTC', null, new AbortController().signal), error => error.code === code)
  }
})
test('growth validates decimal values, placement provenance and optional workout details', () => {
  assert.equal(growthPoint({...point(),approvedWeightKg:'99999999999999.999999'}), true)
  assert.equal(growthPoint({...point(),source:'WORKOUT',sessionId:null}), true)
  for (const patch of [{approvedWeightKg:82.5},{approvedWeightKg:'8e2'},{source:'DELOAD'},{sessionId:SECOND},{placementId:'unknown'},{approvedWeightKg:'-1'},{routineName:''}])
    assert.equal(growthPoint({...point(),...patch}), false)
})
test('a first workout starts the chart with the performed weight and is not counted as an approval', () => {
  const start = { ...point(SECOND), source: 'FIRST_WORKOUT', previousWeightKg: null, approvedWeightKg: null, performedWeightKg: '77.5',
    occurredAt: '2026-10-01T00:00:00Z', sessionId: OTHER }
  assert.equal(growthPoint(start), true)
  for (const patch of [{ performedWeightKg: null }, { approvedWeightKg: '80' }, { sessionId: null }]) assert.equal(growthPoint({ ...start, ...patch }), false)
  assert.equal(growthPoint({ ...point(), performedWeightKg: '80' }), false)
  assert.deepEqual(growthChartData([point(), start], 'UTC').map(p => [p.value, p.start]), [['77.5', true], ['82.5', false]])
})
test('growth chart keeps independent placement series and every overlapping approval', () => {
  const a = point(), b = {...point(SECOND),placementId:SECOND}
  const c = {...point(OTHER),previousWeightKg:'82.5',approvedWeightKg:'85',occurredAt:'2026-11-02T00:00:00Z'}
  const data = growthChartData([c,b,a], 'UTC')
  assert.deepEqual(data.map(p => [p.id,p.series]), [[ID,ID],[SECOND,SECOND],[OTHER,ID]])
  assert.deepEqual(growthPointGroups(data).get(ID), [SECOND,ID])
  assert.deepEqual(growthPointGroups(data).get(OTHER), [OTHER])
  assert.equal(growthChartData([a], 'UTC').length, 1)
  assert.match(renderToStaticMarkup(React.createElement(GrowthGraph,{points:[],zone:'UTC'})), /data-content-state="empty".*승인 중량 변경 기록이 없어요/s)
})
test('large decimal and zero approved weights render without floating point loss',()=>{
  const html=renderToStaticMarkup(React.createElement(GrowthGraph,{points:[{...point(),approvedWeightKg:'99999999999999.999999'},{...point(SECOND),occurredAt:'2026-11-02T00:00:00Z',approvedWeightKg:'0'}],zone:'UTC'}))
  assert.match(html,/99999999999999\.999999/);assert.match(html,/0kg/);assert.doesNotMatch(html,/NaN|Infinity/)
})
test('growth screen exposes all four periods and historical search without claiming workout load is approval',()=>{
  const html=renderToStaticMarkup(React.createElement(GrowthPanel,{api:new GrowthApi({workoutRequest:async()=>{throw Error('SSR must not fetch')}}),scope,refreshKey:'test',onInvalid(){},onOpen(){}}))
  for(const value of ['1개월','3개월','6개월','전체','과거 운동 검색'])assert.ok(html.includes(value))
  assert.match(html,/분석할 운동을 선택해 주세요/);assert.match(html,/공식 승인 중량만 성장 그래프에 반영/)
})
test('growth rejects repeated cursors and duplicate event IDs within a page', async () => {
  const data = { ...envelope(), standardExerciseId: OTHER, points: [point()], nextCursor: null }
  for (const patch of [{nextCursor:'cursor1'}, {points:[point(),point()]}]) {
    const api = new GrowthApi({workoutRequest:async()=>({status:200,data:{...data,...patch}})})
    await assert.rejects(api.history(scope, OTHER, '3', 'UTC', 'cursor1', new AbortController().signal), {code:'RESPONSE_INVALID'})
  }
})

test('assistance growth keeps the stored kg and labels the graph with its load meaning', async () => {
  const data = { ...envelope(), standardExerciseId: OTHER, loadSemantics: 'ASSISTANCE',
    points: [{ ...point(), previousWeightKg: '50', approvedWeightKg: '45' }], nextCursor: null }
  const api = new GrowthApi({ workoutRequest: async () => ({ status: 200, data }) })
  const history = await api.history(scope, OTHER, '3', 'UTC', null, new AbortController().signal)
  assert.equal(history.points[0].loadSemantics, 'ASSISTANCE')
  assert.equal(history.points[0].approvedWeightKg, '45')
  const html = renderToStaticMarkup(React.createElement(GrowthGraph, { points: history.points, zone: 'UTC' }))
  assert.match(html, /aria-label="승인 보조 중량 변화"/)
  assert.match(html, /45kg/)
})
