import { emptyOverviewGroups } from './fixtures/review/overview-groups.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StatisticsApi, periodFor } from '../src/features/statistics/api.ts'
import { boundRecordPeriod, navigationTarget } from '../src/features/statistics/period-selection.ts'
import { mountPanel } from './fixtures/statistics-panel-hooks.mjs'
import { scope, OTHER } from './fixtures/workout-online-data.mjs'

const panelUrl = new URL('../src/features/statistics/StatisticsPanel.tsx', import.meta.url).href
const growthUrl = new URL('../src/features/statistics/GrowthPanel.tsx', import.meta.url).href
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith('/app/navigation.ts') || specifier === 'react' && ([panelUrl, growthUrl].includes(context.parentURL) || context.parentURL?.endsWith('/useReadErrorToast.ts') || context.parentURL?.endsWith('/useReadRecoveryToast.ts') || context.parentURL?.endsWith('/useRecordDetailHistory.ts') || context.parentURL?.endsWith('/useActivityTrend.ts'))) return { url: new URL('./fixtures/statistics-panel-hooks.mjs', import.meta.url).href, shortCircuit: true }
    return next(specifier, context)
  },
  load(url, context, next) {
    if (url.endsWith('/RecordDisplayContext.ts')) return {format:'module',source:'export const useRecordPreview=()=>null',shortCircuit:true}
    if (url.endsWith('.css')) return { format: 'module', source: 'export default ""', shortCircuit: true }
    if (url.endsWith('.tsx')) return { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } }).outputText }
    return next(url, context)
  },
})
const { StatisticsPanel, StatisticsView } = await import(panelUrl)
const { GrowthPanel } = await import(growthUrl)
const { RecordSubpageHeader } = await import('../src/components/RecordSubpageHeader.tsx')
const now = new Date(2026, 10, 3, 12)
const flush = () => new Promise(resolve => setImmediate(resolve))
// The growth screen is loaded as its own file, which can take more than one turn.
async function openGrowth(f) {
  f.open('growth')
  for (let turn = 0; turn < 200 && !nodes(f.render()).some(node => node.type === GrowthPanel); turn++) await flush()
}
const weights = count => ({ plannedSets: '0', completedSets: String(count), reps: '0', volumeLoadKg: null, setsWithoutVolume: '0' })
function overview(owner, period, count) {
  return { statistics: { ...owner, ...period, planCoverage: 'PARTIAL_SCHEDULE_HISTORY', plannedWorkoutDays: null, routineAchievementPercent: null,
    summary: weights(count), cardioActiveMs: '0', cardioWorkoutDays: '0', days: [], exercises: [], officialWorkoutMs:'0',cardio: [],
  }, hasCompletedWorkout: count > 0, completedSessions: count > 0 ? 1 : 0, noPlannedWorkouts: false, effectiveWorkoutDays: null, unknownPlanDays: 1, unverifiableDays: 0, plannedDays: [], cardioByKind: [], plannedCardioMs: null, ...emptyOverviewGroups() }
}
function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes)
  if (!tree || typeof tree !== 'object') return []
  return [tree, ...nodes(tree.props?.children), ...nodes(tree.props?.action), ...nodes(tree.props?.summaryIssue)]
}
function setup(t, owner = scope, freezeTime = true) {
  const events = new EventTarget()
  if (!globalThis.window) {
    globalThis.window = { history: { state: null }, scrollY: 0, scrollTo() {},
      addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events),
      dispatchEvent: events.dispatchEvent.bind(events), setInterval: () => 0, clearInterval: () => {} }
    globalThis.document = { activeElement: null }
    globalThis.HTMLElement = class {}
    globalThis.requestAnimationFrame = callback => setTimeout(callback, 0)
    globalThis.cancelAnimationFrame = clearTimeout
  }
  if (freezeTime) t.mock.timers.enable({ apis: ['Date'], now: now.getTime() })
  const requests = [], invalid = []
  const api = new StatisticsApi({ workoutRequest: (userId, path, method, body, signal) => new Promise((resolve, reject) => {
    const query = new URL(path, 'https://local.invalid').searchParams
    requests.push({ userId, path, method, body, signal, period: Object.fromEntries(query), reject,
      respond(count, responseOwner = owner) { this.settled=true; resolve({ status: 200, data: overview(responseOwner, Object.fromEntries(query), count) }) },
    }) })
  })
  api.trend = async (_scope, range) => ({ range })
  const props = { api, scope: owner, refreshKey: 'home', onOpen() {}, onInvalid: error => invalid.push(error) }
  const panel = mountPanel(StatisticsPanel, props)
  t.after(() => panel.unmount())
  let tree = panel.render()
  const view = () => nodes(tree).find(node => node.type === StatisticsView)
  const control = () => nodes(tree).find(node => node.type?.name === 'PeriodControls')?.props
  return {
    panel, requests, invalid, view, control,
    render() { tree = panel.render(); return tree },
    refresh(refreshKey) { props.refreshKey = refreshKey; tree = panel.render() },
    update(changes) { Object.assign(props, changes); tree = panel.render() },
    click(label) {
      const button = nodes(tree).find(node => (node.props?.children === label && typeof node.props?.onClick === 'function') || (label === '새로고침' && node.type?.name === 'RefreshButton'))
      assert.ok(button, `missing button ${label}`); (button.props.onRefresh ?? button.props.onClick)(); tree = panel.render()
    },
    back(title) {
      // The growth screen draws its own header from the props it receives.
      const growth = nodes(tree).find(node => node.type === GrowthPanel)
      const { title: shown = title, backLabel, onBack } = (growth ?? nodes(tree).find(node => node.type === RecordSubpageHeader))?.props ?? {}
      assert.equal(shown, title)
      assert.match(renderToStaticMarkup(createElement(RecordSubpageHeader, { title, backLabel, onBack })), /<button[^>]+aria-label="기록으로"/)
      assert.equal(typeof onBack, 'function', 'accessible back button')
      onBack()
      tree = panel.render()
    },
    open(screen) { assert.ok(view()); view().props.onScreen(screen); tree = panel.render() },
    period(value) {
      assert.ok(control(), 'activity period control'); control().onChange(value); tree = panel.render()
    },
    pressed(label) { return nodes(tree).find(node => node.type === 'button' && node.props.children === label)?.props['aria-pressed'] },
    async respond(count) {
      requests.filter(r=>!r.settled&&!r.signal.aborted).forEach(r=>r.respond(count))
      await flush(); tree = panel.render()
      await flush(); tree = panel.render()
    },
  }
}
const expected = (mode = 'week', offset = 0) => periodFor(now, mode, offset)
function requested(f, mode = 'week', offset = 0, since = 0) {
  const request = f.requests.slice(since).findLast(r=>JSON.stringify(r.period)===JSON.stringify(expected(mode,offset)))
  assert.ok(request,'requested statistics period '+mode)
  assert.deepEqual(request.period, expected(mode, offset))
  assert.equal(request.userId, scope.userId); assert.equal(request.method, 'GET'); assert.equal(request.body, undefined)
  assert.equal(request.path, '/api/v1/statistics/overview?' + new URLSearchParams(expected(mode, offset)))
}


test('activity period is retained and muscle statistics reuses the matching current week without another request',async t=>{
  const f=setup(t);requested(f);await f.respond(1)
  f.open('activity');await f.respond(2)
  const beforeMonth=f.requests.length
  f.period({mode:'month',anchor:'2026-10-20'});requested(f,'month',-1,beforeMonth);await f.respond(3)
  f.back('운동 현황');await f.respond(4);assert.equal(f.view().props.screen,'summary')
  const beforeMuscles=f.requests.length
  f.open('muscles');assert.equal(f.requests.length,beforeMuscles)
  assert.equal(f.view().props.screen,'muscles')
  assert.equal(f.view().props.data.summary.completedSets,'4')
  assert.equal(f.control().weekOnly,true)
  assert.equal(f.control().value.mode,'week')
  f.back('주간 근육 통계');await f.respond(6);assert.equal(f.view().props.screen,'summary')
  const beforeReturn=f.requests.length
  f.open('activity')
  assert.equal(f.requests.slice(beforeReturn).some(request => request.period.fromDate === '2026-10-01'), false)
  assert.equal(f.view().props.data.summary.completedSets,'3')
})

test('weekly muscle periods publish complete matching responses and keep activity selection independent', async t => {
  const f = setup(t)
  await f.respond(18)
  f.open('muscles')
  const current = f.control().value
  const first = { mode: 'week', anchor: '2026-10-31' }
  const latest = { mode: 'week', anchor: '2026-10-18' }
  f.period(first)
  const stale = f.requests.at(-1)
  assert.deepEqual(stale.period, { fromDate: '2026-10-26', toDateExclusive: '2026-11-02' })
  assert.deepEqual(f.control().value, current)
  assert.equal(f.view().props.data.summary.completedSets, '18')
  f.period(latest)
  assert.equal(stale.signal.aborted, true)
  assert.deepEqual(f.requests.at(-1).period, { fromDate: '2026-10-12', toDateExclusive: '2026-10-19' })
  await f.respond(9)
  stale.respond(99)
  await flush(); f.render()
  assert.deepEqual(f.control().value, latest)
  assert.equal(f.view().props.data.summary.completedSets, '9')
  f.back('주간 근육 통계'); await f.respond(18)
  f.open('activity'); await f.respond(18)
  assert.deepEqual(f.control().value, current)
  f.back('운동 현황'); await f.respond(18)
  f.open('muscles')
  assert.deepEqual(f.control().value, latest)
  assert.equal(f.view().props.data.summary.completedSets, '9')
})

test('first mode switch retains the committed mode and data, then cached switches send no requests', async t => {
  const f = setup(t)
  f.open('activity')
  assert.equal(f.requests.length, 1, 'the initial week shares the summary read and does not preload the month')
  await f.respond(7)
  const week = f.control().value, month = { ...week, mode: 'month' }
  f.period(month)
  assert.deepEqual(f.control().value, week)
  assert.equal(f.control().pendingMode, 'month')
  assert.equal(f.view().props.data.summary.completedSets, '7')
  assert.equal(f.view().props.activityState, undefined)
  assert.equal(f.requests.length, 2, 'only the month needs a read')
  await f.respond(37)
  assert.deepEqual(f.control().value, month)
  assert.equal(f.control().pendingMode, undefined)
  assert.equal(f.view().props.data.summary.completedSets, '37')
  f.period(week)
  assert.equal(f.view().props.data.summary.completedSets, '7')
  f.period(month)
  assert.equal(f.view().props.data.summary.completedSets, '37')
  assert.equal(f.requests.length, 2)
})

test('switching from a month to a new week shares the pending weekly achievement read', async t => {
  const f = setup(t)
  f.open('activity'); await f.respond(7)
  f.period({ mode: 'month', anchor: '2026-10-01' }); await f.respond(37)
  const committed = f.control().value
  const month = { mode: 'month', anchor: '2026-10-20' }, week = { ...month, mode: 'week' }
  const before = f.requests.length
  f.period(month)
  const request = f.requests.at(-1)
  assert.equal(f.requests.length, before + 1)
  f.period(week)
  assert.equal(f.control().pendingMode, 'week')
  assert.deepEqual(f.control().value, committed)
  assert.equal(f.view().props.data.summary.completedSets, '37')
  assert.equal(request.signal.aborted, false)
  assert.equal(f.requests.length, before + 1)
  await f.respond(13)
  assert.deepEqual(f.control().value, week)
  assert.equal(f.view().props.data.summary.completedSets, '13')
})

test('failed and canceled mode switches cannot replace the committed period', async t => {
  const f = setup(t)
  f.open('activity'); await f.respond(7)
  const week = f.control().value, month = { ...week, mode: 'month' }
  f.period(month)
  const earlier = f.requests.at(-1)
  f.period(week)
  assert.equal(earlier.signal.aborted, true)
  f.period(month)
  const failed = f.requests.at(-1)
  failed.settled = true; failed.reject(Error('offline')); await flush(); f.render()
  earlier.respond(99); await flush(); f.render()
  assert.deepEqual(f.control().value, week)
  assert.equal(f.control().pendingMode, undefined)
  assert.equal(f.view().props.data.summary.completedSets, '7')
  const beforeRetry = f.requests.length
  f.click('새로고침')
  assert.equal(f.requests.length, beforeRetry + 1)
  assert.equal(f.control().pendingMode, 'month')
  assert.equal(f.view().props.data.summary.completedSets, '7')
  await f.respond(0)
  assert.deepEqual(f.control().value, month)
  assert.equal(f.view().props.data.summary.completedSets, '0')
})

test('the first saved workout replaces the current week guide through the existing Overview refresh', async t => {
  const f = setup(t)
  await f.respond(0)
  assert.equal(f.view().props.planning.hasCompletedWorkout, false)
  const before = f.requests.length
  f.update({ dataRevision: 'first-finished', refreshKey: 'first-finished' })
  assert.equal(f.view().props.planning.hasCompletedWorkout, false)
  assert.equal(f.requests.length, before + 1)
  await f.respond(3)
  assert.equal(f.view().props.planning.hasCompletedWorkout, true)
  assert.equal(f.view().props.data.summary.completedSets, '3')
  assert.equal(f.requests.length, before + 1)
})

test('record changes revalidate the current week and revalidate cached months when next selected', async t => {
  const f = setup(t)
  f.open('activity'); await f.respond(7)
  const week = f.control().value, month = { ...week, mode: 'month' }
  f.period(month); await f.respond(37); f.period(week)
  const before = f.requests.length
  f.refresh('records-edited')
  assert.equal(f.requests.length, before + 1)
  assert.equal(f.view().props.data.summary.completedSets, '7')
  await f.respond(8)
  f.period(month)
  assert.equal(f.requests.length, before + 2)
  assert.equal(f.control().pendingMode, undefined)
  assert.equal(f.view().props.data.summary.completedSets, '37')
  await f.respond(38)
  assert.equal(f.view().props.data.summary.completedSets, '38')
})

test('initial schedule metadata after reload does not restart an in-flight month; applied changes and record edits still refresh', async t => {
  const f = setup(t)
  f.update({ dataRevision: 'records-0' })
  f.open('activity'); await f.respond(7)
  const week = f.control().value
  f.period({ ...week, mode: 'month' })
  const inFlight = f.requests.at(-1), count = f.requests.length
  f.update({ schedule: { appliedVersion: '1' }, refreshKey: 'records-0:1' })
  assert.equal(inFlight.signal.aborted, false)
  assert.equal(f.requests.length, count)
  await f.respond(37)
  f.update({ schedule: { appliedVersion: '2' }, refreshKey: 'records-0:2' })
  assert.equal(f.requests.length, count + 2)
  assert.equal(f.view().props.data.summary.completedSets, '37')
  await f.respond(38)
  f.update({ dataRevision: 'records-1', refreshKey: 'records-1:2' })
  assert.equal(f.requests.length, count + 4)
  await f.respond(39)
  assert.equal(f.view().props.data.summary.completedSets, '39')
})
test('calendar period changes abort old reads and late responses cannot replace the selected range',async t=>{
  const f=setup(t);await f.respond(1);f.open('activity');await f.respond(2)
  const committed = f.control().value
  const committedSets = f.view().props.data.summary.completedSets
  f.period({mode:'week',anchor:'2026-10-20'});const earlier=f.requests.at(-1)
  f.period({mode:'month',anchor:'2026-09-20'});const selected=f.requests.findLast(r=>r.period.fromDate==='2026-09-01')
  assert.equal(earlier.signal.aborted,true)
  assert.deepEqual(f.control().value,committed,'dates and chart stay on the same confirmed period while asking for a new one')
  assert.equal(f.view().props.data.summary.completedSets,committedSets,'the prior chart remains present under its own date labels')
  selected.respond(20);await flush();f.render()
  assert.deepEqual(f.control().value, committed, 'monthly overview waits for the new weekly achievement data')
  await f.respond(20);earlier.respond(99);await flush();f.render()
  assert.deepEqual(f.control().value,{mode:'month',anchor:'2026-09-20'})
  assert.equal(f.view().props.data.summary.completedSets,'20')
  assert.equal(f.view().props.activityState,undefined)
})
test('cold muscle statistics retains the Records menu until the overview settles and cached reentry is immediate',async t=>{
  const f=setup(t)
  const initial=f.requests[0]
  f.open('muscles')
  assert.equal(f.view().props.screen,'summary')
  assert.equal(initial.signal.aborted,false)
  assert(!nodes(f.render()).some(n=>n.type?.name==='StatisticsWait'&&n.props.skeleton))
  await f.respond(2)
  assert.equal(f.view().props.screen,'muscles')
  assert.equal(f.view().props.data.summary.completedSets,'2')
  f.back('주간 근육 통계')
  const previous=f.requests.length
  f.open('muscles')
  assert.equal(f.view().props.screen,'muscles')
  assert.equal(f.requests.length,previous)
})
test('revisiting a period renders its own ready snapshot through refresh and a transient failure',async t=>{
  const f=setup(t);await f.respond(3);f.open('activity')
  assert.equal(f.view().props.screen, 'summary')
  await f.respond(3)
  f.period({mode:'month',anchor:'2026-10-20'});await f.respond(12)
  f.back('운동 현황')
  assert.equal(f.view().props.data.summary.completedSets,'3')
  f.requests.at(-1).reject(Error('temporary failure'));await flush();f.render()
  assert.equal(f.view().props.data.summary.completedSets,'3')
  assert(nodes(f.render()).some(n=>n.type?.name==='Toast'&&n.props.toast?.tone==='error'))
  f.open('activity')
  assert.equal(f.view().props.data.summary.completedSets,'12')
})
test('a forbidden revalidation discards previously displayed statistics',async t=>{
  const f=setup(t);await f.respond(3)
  f.update({ refreshKey:'again' });f.render();f.requests.at(-1).reject({ status:403 });await flush();f.render()
  assert.equal(f.view().props.data,null)
  assert(nodes(f.render()).some(n=>n.type?.name==='ReadError'))
})
test('failed requests offer a retry and retain the selected activity period',async t=>{
  const f=setup(t);await f.respond(1);f.open('activity');await f.respond(2)
  f.period({mode:'month',anchor:'2026-10-20'})
  f.requests.findLast(r=>r.period.fromDate==='2026-10-01').reject(Error('offline'));await flush()
  assert(nodes(f.render()).some(n=>n.type?.name==='Toast'&&n.props.toast?.tone==='error'))
  f.click('새로고침');requested(f,'month',-1);await f.respond(0)
  assert.equal(f.view().props.data.summary.completedSets,'0')
})
test('a DELOAD Overview failure still allows independent growth and history navigation', async t => {
  const f = setup(t)
  f.update({ sessionScope: 'DELOAD', workoutApi: {} })
  f.requests.at(-1).reject(Error('Overview unavailable'))
  await flush()
  f.render()
  assert.ok(f.view().props.summaryIssue)
  await openGrowth(f)
  assert.ok(nodes(f.render()).some(node => node.type === GrowthPanel))
  f.back('성장 추적')
  f.requests.at(-1).reject(Error('Overview still unavailable'))
  await flush()
  f.render()
  f.open('history')
  const feed = nodes(f.render()).find(node => node.type?.name === 'RecordFeed' && !node.props.recent)
  assert.ok(feed, 'the history read prepares independently of the failed Overview')
  feed.props.onReadSettled(true)
  assert.ok(nodes(f.render()).some(node => node.type === RecordSubpageHeader && node.props.title === '전체 운동 이력'))
})

test('record periods bound saved future dates and retain the full current week and month across year end', () => {
  const future = { mode: 'month', anchor: '2027-02-05' }
  assert.deepEqual(boundRecordPeriod(future, '2026-12-31'), { mode: 'month', anchor: '2026-12-31' })
  assert.equal(navigationTarget({ mode: 'month', anchor: '2026-12-31' }, '2026-12-31', undefined, 1), undefined)
  assert.equal(navigationTarget({ mode: 'month', anchor: '2026-12-31' }, '2027-01-01', undefined, 1), '2027-01-01')
  assert.equal(navigationTarget({ mode: 'week', anchor: '2026-12-28' }, '2026-12-28', undefined, 1), undefined)
  assert.equal(navigationTarget({ mode: 'week', anchor: '2026-12-28' }, '2027-01-03', ['2027-01-04'], 1), undefined)
  assert.equal(navigationTarget({ mode: 'week', anchor: '2026-12-21' }, '2027-01-04', ['2026-12-27', '2027-01-08'], 1), '2027-01-04')
  assert.equal(navigationTarget({ mode: 'month', anchor: '2027-01-01' }, '2027-01-01', ['2026-11-15', '2027-02-01'], -1), '2026-11-01')
})

test('activity rejects future selections before issuing an Overview request in either mode', async t => {
  const f = setup(t)
  await f.respond(1)
  f.open('activity')
  await f.respond(2)
  for (const mode of ['week', 'month']) {
    const before = f.requests.length
    f.period({ mode, anchor: '2026-12-01' })
    assert.equal(f.requests.length, before)
    assert.equal(f.control().value.anchor, '2026-11-03')
  }
})

test('the visible record screen advances its upper date on the account calendar at midnight', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 31, 23, 59).getTime() })
  const f = setup(t, scope, false)
  f.open('activity')
  await f.respond(1)
  assert.equal(f.control().maxDate, '2026-12-31')
  f.period({ mode: 'month', anchor: '2026-12-31' })
  await f.respond(2)
  assert.equal(navigationTarget(f.control().value, f.control().today, undefined, 1), undefined)
  t.mock.timers.setTime(new Date(2027, 0, 1).getTime())
  window.dispatchEvent(new Event('pageshow'))
  f.render()
  assert.equal(f.control().maxDate, '2027-01-01')
  assert.equal(navigationTarget(f.control().value, f.control().today, undefined, 1), '2027-01-01')
})

test('growth and plan screens stop overview reads',async t=>{
  const f=setup(t);await f.respond(1);const count=f.requests.length
  await openGrowth(f);assert.equal(f.requests.length,count);assert.equal(f.requests.at(-1).signal.aborted,true)
  f.back('성장 추적');await flush();f.render();assert.equal(f.requests.length,count,'returning reuses the confirmed week')
  assert.equal(f.view().props.screen,'summary');assert.equal(f.view().props.data.summary.completedSets,'1')
  f.open('plan');assert.equal(f.requests.length,count)
  assert.equal(f.requests.at(-1).signal.aborted,true)
  assert(nodes(f.render()).some(n=>n.type===RecordSubpageHeader&&n.props.title==='주간 근육 계획'))
})
for(const [name,owner] of [['account',{...scope,userId:OTHER}],['generation',{...scope,dataGeneration:'0'}]]){
  test(name+' boundary aborts old data and starts a fresh period',async t=>{
    const old=setup(t);await old.respond(1);old.open('activity');await old.respond(2)
    old.period({mode:'month',anchor:'2026-10-20'});const pending=old.requests.at(-1);old.panel.unmount()
    assert.equal(pending.signal.aborted,true)
    const next=setup(t,owner,false);assert.deepEqual(next.requests.at(-1).period,expected());await next.respond(10)
    pending.respond(99);await flush();assert.equal(old.panel.lateUpdates,0)
    assert.equal(next.view().props.data.userId,owner.userId)
  })
}
test('owner and generation validation still invalidates the current account scope',async t=>{
  const f=setup(t);f.requests.at(-1).respond(1,{...scope,userId:OTHER});await flush();f.render()
  assert.equal(f.invalid.at(-1).code,'OWNER_MISMATCH');assert.equal(f.view().props.data,null)
  f.click('새로고침');f.requests.at(-1).respond(1,{...scope,dataGeneration:'0'});await flush();f.render()
  assert.equal(f.invalid.at(-1).code,'DATA_GENERATION_MISMATCH')
})
