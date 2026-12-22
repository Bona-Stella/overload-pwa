import { cardioPlanLabel } from '../src/features/workout-online/cardio-draft.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { dateInZone, weekDates, dayStatus } from '../src/features/home/model.ts'
import { readSelectedRoutine, routineDetailKey } from '../src/features/home/load.ts'
import { routine, scope, OTHER, session, bootstrap } from './fixtures/workout-online-data.mjs'
registerHooks({ load(url, context, next) {
  if (url.endsWith('.css')) return { format: 'module', source: 'export default new Proxy({}, {get:(_,key)=>String(key)})', shortCircuit: true }
  if (url.endsWith('.tsx')) return { format: 'module', source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } }).outputText, shortCircuit: true }
  return next(url, context)
} })
const { HomeStartup, HomeView, RoutinePlan } = await import('../src/features/home/HomePanel.tsx')
const { RecentWorkout } = await import('../src/features/home/RecentWorkout.tsx')
const { ReviewHeader } = await import('./fixtures/review/ReviewHeader.tsx')
const cardio = { kind: 'TREADMILL', name: '러닝머신', targetSeconds: 1200, targetDistanceKm: null, intensity: { mode: 'SPEED', value: '8.123456' }, inclinePercent: null, resistance: null }
test('schedule timezone determines today across local midnight and international date line', () => {
  const instant = new Date('2026-11-01T15:30:00Z')
  assert.equal(dateInZone(instant, 'Asia/Seoul'), '2026-11-02')
  assert.equal(dateInZone(instant, 'America/Los_Angeles'), '2026-11-01')
  assert.equal(dateInZone(new Date('2026-12-31T12:00:00Z'), 'Pacific/Kiritimati'), '2027-01-01')
})
test('Monday-Sunday date arithmetic survives DST and year boundaries', () => {
  assert.deepEqual(weekDates('2027-01-01'), ['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'])
  assert.deepEqual(weekDates('2026-11-01'), ['2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30','2026-10-31','2026-11-01'])
})
test('past-day marks distinguish server achievement from pending, missed and rest', () => {
  const classify = (displayStatus, status = 'PLANNED') => dayStatus({ status, achievement: { displayStatus } }, '2026-11-02', '2026-11-05')
  assert.equal(classify('FULL').mark, '✓')
  assert.equal(classify('PARTIAL').mark, '△')
  assert.equal(classify('BELOW').label, '기준 미달')
  assert.equal(classify('MISSED').label, '미수행')
  assert.equal(classify('PENDING').label, '운동 판정 대기')
  assert.equal(classify('UNVERIFIABLE').mark, '월')
  assert.equal(classify('REST', 'REST').mark, '–')
  assert.equal(classify('REST', 'BEFORE_REGISTRATION').label, '일정 등록 전')
  assert.equal(classify('SCHEDULED').label, '검사 대기')
})
test('the common day classifier retains same-day results for the Today card and Records',()=>{
  const mark=(displayStatus,date,today)=>dayStatus({status:'PLANNED',achievement:{displayStatus}},date,today).mark
  assert.equal(mark('SCHEDULED','2026-11-02','2026-11-02'),'월')
  assert.equal(mark('FULL','2026-11-02','2026-11-02'),'✓')
  assert.equal(mark('MISSED','2026-11-02','2026-11-03'),'×')
  assert.equal(mark('REST','2026-11-02','2026-11-02'),'–')
  assert.equal(mark('REST','2026-11-03','2026-11-02'),'화')
  assert.equal(mark('PARTIAL','2026-11-02','2026-11-02'),'△')
  assert.equal(mark('PENDING','2026-11-04','2026-11-06'),'수')
  assert.equal(dayStatus(undefined,'2026-11-05','2026-11-06').mark,'목')
})
test('Home uses past results and keeps weekdays for today and future rest', () => {
  const historical = { ...routine, name: '이전 전체 루틴 이름', tag: 'UPPER' }
  const days = [
    { date: '2026-12-21', status: 'PLANNED', achievement: { displayStatus: 'MISSED' }, plan: historical },
    { date: '2026-12-22', status: 'PLANNED', achievement: { displayStatus: 'BELOW' }, plan: historical },
    { date: '2026-12-23', status: 'REST', achievement: { displayStatus: 'REST' } },
  ]
  const html = renderToStaticMarkup(React.createElement(HomeView, {
    today: '2026-12-22', overview: { plannedDays: days },
    data: { schedule: { version: '10', assignments: [] }, routines: new Map(),
      summaries: [{ ...bootstrap.routines[0], name: '현재 루틴 이름', tag: 'LOWER' }], recentRows: [] },
  }))
  const row = date => html.match(new RegExp('aria-label="' + date + ' [^"]*"[^>]*>.*?<\\/button>'))?.[0] ?? ''
  assert.match(row('2026-12-21'), /UPPER 미수행.*data-glyph/)
  assert.doesNotMatch(row('2026-12-21'), /LOWER/)
  assert.match(row('2026-12-22'), /<strong[^>]*>화<\/strong>/)
  assert.match(row('2026-12-23'), /<strong[^>]*>수<\/strong>.*휴식/)
  assert.match(html, /12\.22 화요일 - 이전 전체 루틴 이름/)
})
test('saved plan strings retain precision and WEIGHT/CARDIO have independent lists and totals', () => {
  const mixed = { ...routine, cardioPlacements: [{ id: OTHER, plan: cardio, deletedAt: null }] }
  const html = renderToStaticMarkup(React.createElement(RoutinePlan, { routine: mixed }))
  assert.ok(html.includes(mixed.weightPlacements[0].approvedWeightKg + 'kg'))
  assert.match(html, /3세트 · 6~10회/)
  assert.match(html, /20:00/);assert.doesNotMatch(html, /8\.1\s?km\/h/)
  assert.equal(cardio.intensity.value, '8.123456')
  assert.equal((html.match(/<ol>/g) ?? []).length, 2)
  assert.equal((html.match(/총 1종목/g) ?? []).length, 2)
  assert.equal(cardioPlanLabel({ ...cardio, intensity: null, targetSeconds: 90, targetDistanceKm: '0' }), '1:30 · 0.0km')
  assert.equal(cardioPlanLabel({ ...cardio, intensity: { mode: 'PACE', value: '5.333333' }, targetDistanceKm: null }), '20:00 · 5:20\u00a0분/km')
})
test('selected routine cache keys isolate account, generation, routine and exact version', () => {
  const key = routineDetailKey(scope, routine.id, routine.version)
  assert.notEqual(key, routineDetailKey({ ...scope, userId: OTHER }, routine.id, routine.version))
  assert.notEqual(key, routineDetailKey({ ...scope, dataGeneration: '1' }, routine.id, routine.version))
  assert.notEqual(key, routineDetailKey(scope, OTHER, routine.version))
  assert.notEqual(key, routineDetailKey(scope, routine.id, String(BigInt(routine.version) + 1n)))
})
test('a selected routine must match the listed version and reads only the requested ID', async () => {
  const calls = []
  const latest = String(BigInt(routine.version) + 1n)
  const signal = new AbortController().signal
  const api = { async routine(...args) { calls.push(args); return routine } }
  await assert.rejects(readSelectedRoutine(scope, api, routine.id, latest, signal), { code: 'ROUTINE_VERSION_CONFLICT' })
  assert.deepEqual(calls, [[scope, routine.id, signal]])
  api.routine = async () => ({ ...routine, version: latest })
  assert.equal((await readSelectedRoutine(scope, api, routine.id, latest, signal)).version, latest)
})
test('weekly data can render while the routine plan is still pending, without fake statistics', () => {
  const startup = renderToStaticMarkup(React.createElement(HomeStartup))
  const view = renderToStaticMarkup(React.createElement(HomeView, {today:'2026-11-02', loading:true, week:{overview:{plannedDays:[]}, evidence:new Map()}}))
  for (const area of ['오늘의 루틴', '이번 주 일정', '최근 운동']) {
    assert.ok(startup.includes(`aria-label="${area}"`))
    assert.ok(view.includes(`aria-label="${area}"`))
  }
  assert.match(view, /data-loading-skeleton="home-today"/)
  assert.doesNotMatch(view, /data-loading-skeleton="home-week"|0세트|0kg|표시할 운동 기록이 없습니다/)
})
test('START stays disabled pending the selected detail, and keeps active and unconfirmed protections', () => {
  const date = '2026-11-02'
  const data = { schedule: { version: '1', assignments: [{ dayOfWeek: 1, routineId: routine.id }] },
    summaries: bootstrap.routines, routines: new Map([[routine.id, routine]]) }
  const render = (patch = {}, options = {}) => renderToStaticMarkup(React.createElement(HomeView, {
    today: date, localReady: true, canStart: true, data: { ...data, ...patch }, ...options,
  }))
  const start = html => html.match(/<button[^>]+data-click-action="start"[^>]*>/)?.[0] ?? ''
  assert.doesNotMatch(start(render()), / disabled=/)
  assert.match(start(render({ routines: new Map() }, { detailPending: true })), / disabled=/)
  assert.match(start(render({ routines: new Map(), unavailable: [routine.id] })), / disabled=/)
  assert.match(start(render({}, { protectedView: true })), / disabled=/)
  assert.match(start(render({}, { canStart: false, startReadIssue: '일정 확인 필요' })), / disabled=/)
  const rest = { schedule: { version: '1', assignments: [] } }
  assert.match(render(rest), /오늘은 쉬어가는 날/)
  assert.equal(start(render(rest)), '')
  assert.match(render(rest, { attempt: true }), /data-click-action="retry-start"[^>]*>운동 시작 상태 확인/)
  const empty = render({ routines: new Map([[routine.id, { ...routine, weightPlacements: [], cardioPlacements: [] }]]) })
  assert.match(start(empty), / disabled=/)
  assert.match(empty, /이 루틴에 등록된 운동이 없어요/)
})
test('a new account shows one routine setup hint and keeps START disabled', () => {
  const html = renderToStaticMarkup(React.createElement(HomeView, {
    today: '2026-11-02', localReady: true, canStart: true,
    data: { schedule: { version: '0', assignments: [] }, summaries: [], routines: new Map() },
  }))
  assert.match(html, /첫 루틴을 준비해 보세요/)
  assert.match(html, /루틴 탭에서 운동과 주간 일정을 등록할 수 있습니다/)
  assert.doesNotMatch(html, /시작할 수 있는 루틴이 없어요/)
  assert.match(html, /<button[^>]*data-click-action="start"[^>]*disabled=""[^>]*>운동 시작<\/button>/)
})
test('empty plan sections remain visible', () => {
  const html = renderToStaticMarkup(React.createElement(RoutinePlan, { routine }))
  assert.match(html, /CARDIO/); assert.match(html, /총 0종목/); assert.match(html, /유산소 계획 없음/)
})
test('recent row renders exercise achievement, omits absent sections and uses neutral unknown state', () => {
  const s=session({status:'FINISHED',achievement:{plannedExercises:'1',completedExercises:'1',unverifiableExercises:'0',performedExercises:'1',
    weight:{planned:1,completed:1,unknown:0},cardio:{planned:0,completed:0,unknown:0},displayStatus:'FULL'}})
  const row={...s,routineName:s.initialPlan.routineName,displayTimeZone:s.startedTimeZone}
  const complete=renderToStaticMarkup(React.createElement(RecentWorkout,{row,onOpen(){}}))
  assert.match(complete,/웨이트 1\/1종목 완료/);assert.match(complete,/data-state="complete"/);assert.doesNotMatch(complete,/0\/0|kg|유산소 0/)
  assert.match(renderToStaticMarkup(React.createElement(RecentWorkout,{row:{...row,achievement:{...row.achievement,displayStatus:'BELOW'}},onOpen(){}})),/data-state="missed"/)
  assert.match(renderToStaticMarkup(React.createElement(RecentWorkout,{row:{...row,achievement:{...row.achievement,displayStatus:'UNVERIFIABLE'}},onOpen(){}})),/data-state="unknown"/)
})
test('ON/OFF header reuses official moon mask with no visible sample badge and no week text when off', () => {
  const on=renderToStaticMarkup(React.createElement(ReviewHeader,{analysisOn:true})),off=renderToStaticMarkup(React.createElement(ReviewHeader,{analysisOn:false}))
  assert.match(on,/5.2\/8주/);assert.doesNotMatch(off,/5.2|65%/);assert.doesNotMatch(on,/>시안<|☾|🌙/);assert.match(on,/aria-label="디로딩"/);assert.match(off,/aria-label="디로딩"/)
  const css=readFileSync('src/components/DeloadMoon.module.css','utf8');assert.match(css,/thick_white_crescent_moon.svg/);assert.match(css,/#6C93C6/)
})
