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
import { scheduleVersionReady } from '../src/features/statistics/weekly-schedule.ts'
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
test('Home shows today as soon as its workout is assessed and otherwise keeps the weekday', () => {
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
  assert.match(row('2026-12-22'), /data-state="missed".*data-glyph.*LOWER/)
  assert.match(row('2026-12-23'), /<strong[^>]*>수<\/strong>.*휴식/)
  assert.match(html, /12\.22 화요일 - 이전 전체 루틴 이름 - 기준 미달/)
  for (const displayStatus of ['SCHEDULED', 'PENDING', 'UNVERIFIABLE']) {
    const waiting = renderToStaticMarkup(React.createElement(HomeView, { today: '2026-12-22',
      overview: { plannedDays: [{ ...days[1], achievement: { displayStatus } }] },
      data: { schedule: { version: '10', assignments: [] }, routines: new Map(), summaries: [], recentRows: [] } }))
    assert.match(waiting, /aria-label="2026-12-22 [^"]*"[^>]*>.*?<strong[^>]*>화<\/strong>/)
    assert.match(waiting, /12\.22 화요일 - 이전 전체 루틴 이름</)
  }
})
test('Home names a day by the tag the routine tab shows', () => {
  const summary = { ...bootstrap.routines[0], name: '현재 이름', tag: 'PUSH' }
  const label = (date, planTag, summaries) => {
    const html = renderToStaticMarkup(React.createElement(HomeView, { today: '2026-12-22',
      overview: { plannedDays: [{ date, status: 'PLANNED', achievement: { displayStatus: 'SCHEDULED' }, plan: { ...routine, id: summary.id, name: '계획 이름', tag: planTag } }] },
      data: { schedule: { version: '10', assignments: [] }, routines: new Map(), summaries, recentRows: [] } }))
    return html.match(new RegExp('aria-label="' + date + ' . (.*?) (?:오늘 예정|예정|검사 대기)"'))?.[1]
  }
  assert.equal(label('2026-12-22', null, [summary]), 'PUSH', 'a tag added after the plan was stored')
  assert.equal(label('2026-12-24', 'UPPER', [summary]), 'PUSH')
  assert.equal(label('2026-12-24', 'UPPER', [{ ...summary, tag: null }]), '계획 이름', 'a removed tag')
  assert.equal(label('2026-12-24', 'UPPER', []), 'UPPER', 'a deleted routine')
  assert.equal(label('2026-12-21', null, [summary]), 'PUSH', 'a past day without a stored tag')
  assert.equal(label('2026-12-21', 'UPPER', [summary]), 'UPPER', 'a past day keeps the tag it had')
})
test('the calendar names the routine that was done and marks the replaced date as done on another day', () => {
  const assigned = { ...routine, id: OTHER, name: '하체 루틴', tag: 'LEGS' }
  const performedRoutine = { id: routine.id, name: '상체 루틴', tag: 'UPPER' }
  const day = (date, status, displayStatus, plan, performed = null) => ({ date, status, plan, achievement: { displayStatus, performedRoutine: performed } })
  const plannedDays = [day('2026-12-21', 'PLANNED', 'FULL', assigned, performedRoutine), day('2026-12-22', 'REST', 'REST', null),
    day('2026-12-23', 'PLANNED', 'MADE_UP', assigned), day('2026-12-24', 'REST', 'FULL', null, performedRoutine), day('2026-12-25', 'REST', 'REST', null),
    day('2026-12-26', 'REST', 'REST', null), day('2026-12-27', 'REST', 'REST', null)]
  const html = renderToStaticMarkup(React.createElement(HomeView, { today: '2026-12-25', overview: { plannedDays },
    data: { summaries: [], routines: new Map(), schedule: { version: '1', assignments: [] } } }))
  assert.match(html, /aria-label="2026-12-21 월 UPPER 전체 달성"/)
  assert.match(html, /aria-label="2026-12-23 수 LEGS 다른 날 수행"[^>]*>.*?data-state="made-up"><svg[^>]*data-glyph="rest"/)
  assert.match(html, /aria-label="2026-12-24 목 UPPER 전체 달성"/)
  assert.match(html, /aria-label="2026-12-22 화 휴식 휴식"/)
})
test('general Home distinguishes confirmed empty routines, unapplied schedules and saved rest', () => {
  const setup = { create() {}, importFile() {}, schedule() {}, pending: false, blocked: false }
  const date = '2026-12-23'
  const render = (data, extra = {}) => renderToStaticMarkup(React.createElement(HomeView, {
    today: date, canStart: true, localReady: true, regularSetup: setup,
    overview: { plannedDays: [{ date, status: 'BEFORE_REGISTRATION', scheduleVersion: null, achievement: { displayStatus: 'UNVERIFIABLE', performedRoutine: null } }] },
    data: { summaries: [], schedule: { version: '0', assignments: [] }, scheduleUnconfigured: true, routines: new Map(), ...data },
    ...extra,
  }))
  const empty = render({})
  assert.match(empty, /첫 루틴을 준비해 보세요/)
  assert.match(empty, />루틴 만들기<\/button>/)
  assert.match(empty, />루틴 가져오기<\/button>/)
  assert.match(empty, /12\.23 수요일 - 일정 미설정/)
  assert.doesNotMatch(empty, /data-click-action="start"|data-dropdown-label="오늘만 다른 루틴 선택"/)

  const summaries = bootstrap.routines
  const unapplied = render({ summaries })
  assert.match(unapplied, /오늘 할 루틴을 선택하세요/)
  assert.match(unapplied, /data-dropdown-label="오늘 할 루틴 선택"/)
  assert.match(unapplied, />주간 일정 설정<\/button>/)
  assert.doesNotMatch(unapplied, /첫 루틴을 준비해 보세요|data-click-action="start"/)

  const manual = render({ summaries, routines: new Map([[routine.id, routine]]) }, {
    selection: { override: { date, routineId: routine.id }, setOverride() {} },
  })
  assert.match(manual, /data-click-action="start"/)
  assert.match(manual, /data-dropdown-label="오늘만 다른 루틴 선택"/)
  assert.match(manual, /오늘 선택한 루틴은 주간 일정에 반영되지 않아요/)

  const rest = render({ summaries, scheduleUnconfigured: false, schedule: { version: '1', assignments: [] } })
  assert.match(rest, /정해진 휴식일이에요/)
  assert.doesNotMatch(rest, /오늘 할 루틴을 선택하세요|주간 일정 설정/)
  assert.match(render({ summaries }, { selection: { override: { date, routineId: null }, setOverride() {} } }), /오늘은 휴식을 선택했어요/)
  assert.match(render({ summaries: [{ ...summaries[0], scheduleSummary: { weightExerciseCount: 0, cardioExerciseCount: 0 } }] }), /시작할 수 있는 루틴이 없어요/)
  assert.doesNotMatch(render({}, { data: null, loading: true }), /첫 루틴을 준비해 보세요/)
  assert.doesNotMatch(render({}, { startReadIssue: '일정 확인 실패' }), /첫 루틴을 준비해 보세요|루틴 가져오기/)
  assert.doesNotMatch(render({}, { attempt: true, startUnconfirmed: true }), /루틴 가져오기/)
  const demo = render({}, { regularSetup: undefined })
  assert.match(demo, /data-dropdown-label="오늘만 다른 루틴 선택"/)
  assert.doesNotMatch(demo, /루틴 가져오기/)
})
test('the last routine can be replaced with an applied schedule, subject to workout and read protections', () => {
  const date = '2026-12-23'
  const regularSetup = { create() {}, importFile() {}, schedule() {}, pending: false, blocked: false }
  const render = extra => renderToStaticMarkup(React.createElement(HomeView, {
    today: date, regularSetup, canStart: true, localReady: true,
    data: { summaries: [], schedule: { version: '8', assignments: [] }, routines: new Map(), recentRows: [] },
    overview: { plannedDays: [{ date, status: 'REST', achievement: { displayStatus: 'REST', performedRoutine: null } }] }, ...extra,
  }))
  assert.match(render(), /첫 루틴을 준비해 보세요.*루틴 가져오기/)
  assert.match(render(), /12\.23 수요일 - 휴식/)
  for (const extra of [
    { active: session }, { attempt: true }, { action: 'start' }, { protectedView: true }, { deloadBlocked: true },
    { completionRestDay: true }, { todayCompleted: true }, { setupChecking: true },
    { startReadIssue: '최신 목록 확인 실패' }, { setupWeekFailed: true }, { regularSetup: undefined },
  ]) assert.doesNotMatch(render(extra), />루틴 가져오기<|>첫 루틴을 준비해 보세요</)
  assert.match(render({ startReadIssue: '최신 목록 확인 실패' }), /TODAY.*data-content-state="error".*불러오지 못했어요.*다시 시도.*이번 주 일정/)
  assert.match(render({ overview: { plannedDays: [{ date, status: 'PLANNED', plan: routine,
    achievement: { displayStatus: 'FULL' } }] } }), /오늘의 운동을 완료했어요/)
})
test('an independently recorded workout replaces the empty Today card and leaves deliberate choices available', () => {
  const date = '2026-12-23'
  const setup = { create() {}, importFile() {}, schedule() {}, pending: false, blocked: false }
  const data = { summaries: bootstrap.routines, schedule: { version: '0', assignments: [] },
    scheduleUnconfigured: true, routines: new Map([[routine.id, routine]]) }
  const render = (extra = {}, changes = {}) => renderToStaticMarkup(React.createElement(HomeView, {
    today: date, localReady: true, canStart: true, regularSetup: setup, todayRecord: 'recorded',
    data: { ...data, ...changes }, ...extra,
  }))
  assert.match(render(), /오늘 운동을 기록했어요.*운동 기록은 기록 탭에서 확인할 수 있어요/)
  assert.match(render(), /data-dropdown-label="오늘 할 루틴 선택".*>주간 일정 설정<\/button>/)
  assert.doesNotMatch(render(), /data-click-action="start"|계획된 웨이트 없음/)
  const appliedRest = { plannedDays: [{ date, status: 'REST', plan: null, achievement: { displayStatus: 'REST', performedRoutine: null } }] }
  assert.match(render({ overview: appliedRest }, { schedule: { version: '1', assignments: [] }, scheduleUnconfigured: false }), /오늘은 주간 일정의 휴식일이에요/)
  const selected = render({ selection: { override: { date, routineId: routine.id }, setOverride() {} } })
  assert.match(selected, /data-click-action="start"/)
  assert.doesNotMatch(selected, /오늘 운동을 기록했어요|data-home-setup-target="start"/)
  assert.match(render({ todayRecord: 'failed' }), /TODAY.*data-content-state="error".*불러오지 못했어요.*다시 시도/)
  assert.doesNotMatch(render({ todayRecord: 'pending' }), /오늘 할 루틴을 선택하세요|data-click-action="start"/)
  assert.match(render({}, { summaries: [] }), /첫 루틴을 준비해 보세요.*루틴 가져오기/)
  for (const extra of [{ active: session }, { attempt: true }, { completionRestDay: true }, { protectedView: true }, { deloadBlocked: true }])
    assert.doesNotMatch(render(extra), /오늘 운동을 기록했어요/)
  const assignments = [{ dayOfWeek: 3, routineId: routine.id }]
  const applied = { schedule: { version: '1', assignments }, scheduleUnconfigured: false }
  assert.match(render({}, applied), /data-click-action="start"/)
  const overview = { plannedDays: [{ date, status: 'PLANNED', plan: routine, achievement: { displayStatus: 'PARTIAL' } }] }
  assert.match(render({ overview }, applied), /오늘의 운동을 완료했어요/)
})
test('the recorded Today card uses rest copy only for a confirmed rest day in the applied schedule', () => {
  const today = '2026-12-23'
  const plan = { ...routine, id: OTHER, name: '보존된 배정 루틴', tag: null }
  const rest = { date: today, status: 'REST', plan: null, achievement: { displayStatus: 'REST', performedRoutine: null } }
  const render = (plannedDays, extra = {}) => renderToStaticMarkup(React.createElement(HomeView, {
    today, localReady: true, canStart: true, todayRecord: 'recorded',
    regularSetup: { create() {}, importFile() {}, schedule() {}, pending: false, blocked: false },
    data: { summaries: bootstrap.routines, schedule: { version: '2', assignments: [] }, routines: new Map() },
    overview: plannedDays && { plannedDays },
    ...extra,
  }))
  const recordedCopy = /오늘 운동을 기록했어요.*운동 기록은 기록 탭에서 확인할 수 있어요/
  const restCopy = /오늘은 주간 일정의 휴식일이에요/
  assert.match(render([rest]), restCopy)
  const preserved = render([{ date: today, status: 'PLANNED', plan, achievement: { displayStatus: 'FULL' } }])
  assert.match(preserved, recordedCopy)
  assert.match(preserved, /12\.23 수요일 - 보존된 배정 루틴/)
  assert.doesNotMatch(preserved, restCopy)
  for (const days of [[], [{ ...rest, date: '2026-12-22' }], [{ date: today, status: 'UNKNOWN', plan: null, achievement: { displayStatus: 'UNVERIFIABLE', performedRoutine: null } }]]) {
    const html = render(days)
    assert.match(html, recordedCopy)
    assert.doesNotMatch(html, restCopy)
  }
  const failed = render(undefined, { weekFailed: true })
  assert.match(failed, recordedCopy)
  assert.match(failed, /이번 주 일정<\/h2>.*불러오지 못했어요.*다시 시도/)
  assert.doesNotMatch(failed, restCopy)
})
test('explicit Home re-registration offers a one-day choice and preserves the applied rest day', () => {
  const date = '2026-12-23'
  const regularSetup = { registered: routine.id, create() {}, importFile() {}, schedule() {}, pending: false, blocked: false }
  const preset = { id: OTHER, name: '적용 일정', assignments: [] }
  const render = extra => renderToStaticMarkup(React.createElement(HomeView, {
    today: date, regularSetup, canStart: true, localReady: true,
    data: { summaries: bootstrap.routines, schedule: { version: '8', assignments: [] }, routines: new Map([[routine.id, routine]]) },
    overview: { plannedDays: [{ date, status: 'REST', achievement: { displayStatus: 'REST', performedRoutine: null } }] }, presetFilter: { presets: [preset], activeId: OTHER, visit: 1 }, ...extra,
  }))
  const recovering = render()
  assert.match(recovering, /정해진 휴식일이에요/)
  assert.match(recovering, /12\.23 수요일 - 휴식/)
  assert.match(recovering, /data-dropdown-label="오늘 할 루틴 선택"/)
  assert.doesNotMatch(recovering, /일정 미설정|주간 일정 설정|data-click-action="start"/)
  const picked = render({ selection: { override: { date, routineId: routine.id }, setOverride() {} } })
  assert.match(picked, /data-click-action="start"/)
  assert.match(picked, /12\.23 수요일 - 휴식/)
  for (const extra of [{ regularSetup: { ...regularSetup, registered: undefined } }, { protectedView: true }, { attempt: true },
    { todayCompleted: true }, { startReadIssue: '목록 확인 실패' }, { setupChecking: true }]) {
    assert.doesNotMatch(render(extra), /data-dropdown-label="오늘 할 루틴 선택"/)
  }
})
test('unconfigured calendar shows dots and retains accessible state and historical results', () => {
  const dates = weekDates('2026-12-23')
  const historical = { date: dates[0], status: 'PLANNED', scheduleVersion: '4', plan: routine, achievement: { displayStatus: 'PARTIAL' } }
  const plannedDays = dates.map(date => ({ date, status: 'BEFORE_REGISTRATION', scheduleVersion: null, achievement: { displayStatus: 'UNVERIFIABLE', performedRoutine: null } }))
  const render = (days, applied = false) => renderToStaticMarkup(React.createElement(HomeView, {
    today: applied ? dates[5] : dates[2], regularSetup: { create() {}, importFile() {}, schedule() {} },
    data: { schedule: { version: applied ? '1' : '0', assignments: [] }, scheduleUnconfigured: !applied, routines: new Map(), summaries: bootstrap.routines },
    overview: { plannedDays: days },
  }))
  const blank = render(plannedDays)
  const labels = html => Array.from(html.matchAll(/<span class="dayInfo"[^>]*>(.*?)<\/span>/g), ([, info]) => {
    if (!info.includes('<svg')) return info
    assert.match(info, /data-glyph="dot"/)
    assert.match(info, /aria-hidden="true"/)
    return '·'
  })
  assert.deepEqual(labels(blank), Array(7).fill('·'))
  const rest = dates.map(date => ({ date, status: 'REST', plan: null, achievement: { displayStatus: 'REST' } }))
  const saturday = { date: dates[5], status: 'PLANNED', plan: routine, achievement: { displayStatus: 'SCHEDULED' } }
  assert.deepEqual(labels(render([...plannedDays.slice(0, 5), saturday, rest[6]], true)), ['·', '·', '·', '·', '·', bootstrap.routines[0].name, '휴식'])
  assert.deepEqual(labels(render(rest, true)), Array(7).fill('휴식'))
  assert.equal((blank.match(/aria-label="2026-12-[^"]*미설정/g) ?? []).length, 7)
  assert.doesNotMatch(blank, />미설정<|[> ]- 휴식</)
  assert.match(blank, /12\.23 수요일 - 일정 미설정/)
  const mixed = render([historical, { date: dates[1], status: 'REST', achievement: { displayStatus: 'REST', performedRoutine: null } }, ...plannedDays.slice(2)])
  assert.match(mixed, /aria-label="2026-12-21 [^"]*부분 달성|aria-label="2026-12-21 [^"]*일부 달성/)
  assert.match(mixed, /aria-label="2026-12-22 [^"]*휴식/)
  assert.equal((mixed.match(/aria-label="2026-12-[^"]*미설정/g) ?? []).length, 5)
})
test('schedule return accepts the confirmed applied version or a newer one', () => {
  assert.equal(scheduleVersionReady('9007199254740994', '9007199254740993'), true)
  assert.equal(scheduleVersionReady('9', '9'), true)
  assert.equal(scheduleVersionReady('9', '10'), false)
  assert.equal(scheduleVersionReady(null, '1'), false)
  assert.equal(scheduleVersionReady(null, null), true)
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
test('the legacy Home used by DEMO keeps one setup hint and a disabled START', () => {
  const html = renderToStaticMarkup(React.createElement(HomeView, {
    today: '2026-11-02', localReady: true, canStart: true,
    data: { schedule: { version: '0', assignments: [] }, summaries: [], routines: new Map() },
  }))
  assert.match(html, /첫 루틴을 준비해 보세요/)
  assert.match(html, /루틴 탭에서 운동과 주간 일정을 등록할 수 있어요/)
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
