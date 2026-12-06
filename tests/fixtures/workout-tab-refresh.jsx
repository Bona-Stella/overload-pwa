import React, { useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { AuthApi } from '../../src/features/auth/api.ts'
import { AuthApp } from '../../src/features/auth/AuthApp.tsx'
import { AuthContext } from '../../src/features/auth/context.ts'
import { AuthController } from '../../src/features/auth/controller.ts'
import { WorkoutStore } from '../../src/features/workout-online/storage.ts'
import { cachedWorkoutSettings } from '../../src/features/workout-online/workout-settings.ts'
import { offlineAccess } from '../../src/features/workout-local/offline.ts'
import { bootstrap, routine, scope, session, DEVICE, EXERCISE, OTHER } from './workout-online-data.mjs'
import { emptyOverviewGroups } from './review/overview-groups.ts'
import '../../src/index.css'
import { screenStability } from './g01-screen-stability.mjs'
import { ActivityTrendPanel } from '../../src/features/statistics/ActivityTrendPanel.tsx'
import { GrowthPanel } from '../../src/features/statistics/GrowthPanel.tsx'
import { StatisticsApi } from '../../src/features/statistics/api.ts'
import { initialActivitySearch } from '../../src/features/statistics/useActivityTrend.ts'
import { candidateStability } from './record-candidate-stability.mjs'

const settings = '/api/v1/workout-settings'
const routines = '/api/v1/routines'
const overview = '/api/v1/statistics/overview'
const trend = '/api/v1/statistics/trend'
const growth = '/api/v1/statistics/growth/exercises'
const performed = '/api/v1/statistics/performed-exercises'
const closed = '/api/v1/workout-sessions/closed'
const activePath = '/api/v1/workout-sessions/active'
const startPath = '/api/v1/workout-sessions'
const devices = '/api/v1/auth/devices'
const schedule = '/api/v1/weekly-schedule'
const protection = '/api/v1/deload-periods/current'
const contact = '/api/v1/auth/reauth/email/contact'
const reauth = '/api/v1/auth/reauth/email'
const emailLink = '/api/v1/auth/identities/email/link'
const unlink = '/api/v1/auth/identities/google/unlink'
const g01 = location.pathname === '/g01'
const f59 = location.pathname === '/f59'
const r02 = location.pathname === '/r02'
const checks = [], measurements = {}, requests = [], holds = new Map()
const check = (name, actual, expected) => checks.push({ name, actual, expected })
const response = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
const count = (path, method = 'GET', from = 0) => requests.slice(from).filter(r => r.path === path && r.method === method).length
const hold = (path, method = 'GET') => { const pending = []; holds.set(method + path, pending); return pending }
const release = (path, method = 'GET', reply) => {
  const key = method + path
  const pending = holds.get(key) ?? []
  holds.delete(key)
  for (const read of pending) read.resolve(reply ?? read.reply)
}
const store = new WorkoutStore()
let serverSettings = structuredClone(bootstrap.settings), active = null
let routineSummaries = bootstrap.routines, routineDetail = routine, maskedEmail
let hasGoogle = false, hasDevice = false, deloadPeriod = null
let benchmarkAvailable = true, emailLoginLinked = false, verifiedAt
let candidateRevision = 0
const candidateDate = '2026-12-04T02:00:00Z'
function candidateRows(query, region) {
  return [
    { standardExerciseId: EXERCISE, name: candidateRevision ? candidateRevision + '차 벤치프레스' : '벤치프레스', aliases: ['프레스'], regionCode: 'CHEST' },
    { standardExerciseId: OTHER, name: '랫풀다운', aliases: [], regionCode: 'BACK' },
    { standardExerciseId: DEVICE, name: '시티드로우', aliases: ['로우'], regionCode: 'BACK' },
  ].filter(row => (!region || row.regionCode === region) &&
    [row.name, ...row.aliases].some(name => name.includes(query ?? '')))
}
async function fetcher(input, options) {
  const { pathname: path, searchParams } = new URL(input, location.origin)
  const method = options.method
  const body = options.body ? JSON.parse(options.body) : null
  requests.push({ path, method, body, query: searchParams.toString(), tab: document.querySelector('nav button[aria-current="page"]')?.dataset.tab })
  let reply
  if (path === settings && method === 'PATCH' && g01) {
    const version = (BigInt(serverSettings.version) + 1n).toString()
    reply = response({ ...serverSettings, version, alerts: { ...serverSettings.alerts, ...body.alerts } })
  } else if (path === settings) reply = response(serverSettings)
  else if (path === '/api/v1/auth/session') reply = response({ userId: scope.userId })
  else if (path === '/api/v1/auth/csrf') reply = response({ headerName: 'X-CSRF-TOKEN', token: 'isolated-tab-fixture' })
  else if (path === '/api/v1/auth/identities') reply = response({ identities: [...(g01 ? [{ id: EXERCISE, provider: 'email' }] : []), ...(hasGoogle ? [{ id: OTHER, provider: 'google' }] : [])] })
  else if (path === contact) reply = response(maskedEmail ? { status: 'VERIFIED', maskedEmail, emailLoginLinked, ...(verifiedAt && { emailProof: { verifiedAt: new Date(verifiedAt).toISOString(), checkedAt: new Date().toISOString(), expiresAt: new Date(verifiedAt + 600_000).toISOString(), valid: true } }) } : { status: 'REQUIRED' })
  else if (path === emailLink) reply = response({ status: 'ALREADY_LINKED', identity: { id: EXERCISE, provider: 'email' } })
  else if (path === reauth + '/request') reply = response({ status: 'ACCEPTED', challengeId: OTHER }, 202)
  else if (path === reauth + '/verify' || path === unlink) {
    if (path.endsWith('/verify')) verifiedAt = Date.now()
    reply = new Response(null, { status: 204 })
  }
  else if (path === devices) reply = response({ userId: scope.userId, currentDeviceId: hasDevice ? DEVICE : null,
    devices: hasDevice ? [{ deviceId: DEVICE, current: true, status: 'SIGNED_IN', os: 'macOS', browser: 'Chrome',
      deviceType: 'DESKTOP', executionEnvironment: 'BROWSER', loginStartedAt: '2026-11-01T00:00:00Z', lastAuthenticatedAt: '2026-11-01T00:30:00Z' }] : [] })
  else if (path === routines) reply = response({ ...scope, routines: routineSummaries })
  else if (path === routines + '/' + routine.id) reply = response(routineDetail)
  else if (path === '/api/v1/standard-exercises/search-data') reply = response({ schemaVersion: 1, exercises: bootstrap.exercises })
  else if (path === '/api/v1/standard-exercises/catalog') reply = response({ exercises: [] })
  else if (path === '/api/v1/standard-exercises/cardio-choices') reply = response({ activities: [] })
  else if (path === '/api/v1/manufacturers') reply = response({ manufacturers: [] })
  else if (path === schedule) reply = response({ dataGeneration: scope.dataGeneration, stateVersion: '0', activePresetId: OTHER,
    timeZone: 'Asia/Seoul', appliedScheduleVersion: null, appliedAt: null, autoEnabled: false, nextRotationAt: null,
    presets: [{ id: OTHER, name: '검수 일정', displayOrder: 1, presetVersion: '0', rotationIncluded: false,
      assignments: Array.from({ length: 7 }, (_, day) => ({ dayOfWeek: day + 1, routineId: routine.id })) }] })
  else if (path === protection) reply = response({ ...scope, period: deloadPeriod })
  else if (path === '/api/v1/deload-analysis') reply = response({ ...scope, enabled: true, calculationStatus: 'INITIAL',
    confirmedWeeks: null, recommendationThreshold: { numerator: '8', denominator: '1' } })
  else if (path === overview) reply = response({ statistics: { ...scope, fromDate: searchParams.get('fromDate'),
    toDateExclusive: searchParams.get('toDateExclusive'), planCoverage: 'PARTIAL_SCHEDULE_HISTORY', plannedWorkoutDays: null,
    routineAchievementPercent: null, summary: { plannedSets: '0', completedSets: g01 ? String(rangeDays(searchParams).length) : '0', reps: '0', volumeLoadKg: null, setsWithoutVolume: '0' },
    officialWorkoutMs: '0', sessionsWithoutCompleteTiming: '0', cardioActiveMs: '0', cardioWorkoutDays: '0', days: [], exercises: [], cardio: [] },
  effectiveWorkoutDays: null, unknownPlanDays: 7, unverifiableDays: 0, plannedDays: [], cardioByKind: [], plannedCardioMs: null, ...emptyOverviewGroups() })
  else if (path === trend) {
    const dates = rangeDays(searchParams)
    reply = response({ ...scope, dimension: searchParams.get('dimension'), target: searchParams.get('target'),
      range: { fromDate: searchParams.get('fromDate'), toDateExclusive: searchParams.get('toDateExclusive') },
      totals: { completedSets: String(dates.length), volumeKg: String(dates.length * 40) },
      days: dates.map(date => ({ date, completedSets: '1', volumeKg: '40' })) })
  } else if (path === performed && r02) {
    const rows = candidateRows(searchParams.get('q'), searchParams.get('regionCode'))
    const cursor = searchParams.get('cursor')
    const paged = searchParams.get('regionCode') === 'BACK' && rows.length === 2
    reply = response({ ...scope, range: { fromDate: searchParams.get('fromDate'), toDateExclusive: searchParams.get('toDateExclusive') },
      items: (paged ? rows.slice(cursor ? 1 : 0, cursor ? 2 : 1) : rows).map(row => ({
        ...row, key: row.standardExerciseId.replaceAll('-', '').padStart(64, '0'), kind: 'WEIGHT',
        manufacturerId: null, loadType: null, cardioActivityId: null, lastPerformedAt: candidateDate, hasMuscleInfo: true,
      })), nextCursor: paged && !cursor ? 'next_page' : null })
  } else if (path === growth && r02) {
    const rows = candidateRows(searchParams.get('q'), searchParams.get('groupCode'))
    const offset = Number(searchParams.get('offset'))
    const paged = searchParams.get('groupCode') === 'BACK' && rows.length === 2
    reply = response({ ...scope, period: searchParams.get('period'), range: { fromDate: '2026-09-05', toDateExclusive: '2026-12-06', timeZone: searchParams.get('timeZone') },
      query: searchParams.get('q'), offset, nextOffset: paged && !offset ? 50 : null,
      exercises: (paged ? rows.slice(offset ? 1 : 0, offset ? 2 : 1) : rows).map(row => ({ ...row, lastApprovalAt: candidateDate })) })
  } else if (path === growth || path === growth + '/' + EXERCISE) {
    const period = searchParams.get('period'), date = '2026-11-01T00:00:00Z'
    const result = { ...scope, period, range: { fromDate: period === 'all' ? null : '2026-10-01', toDateExclusive: '2026-12-01', timeZone: searchParams.get('timeZone') } }
    const kg = { 1: '45', 3: '50', 6: '55', all: '60' }[period]
    reply = response(path === growth ? { ...result, query: searchParams.get('q'), offset: 0, nextOffset: null,
      exercises: [{ standardExerciseId: EXERCISE, name: '벤치프레스', aliases: [], regionCode: 'CHEST', lastApprovalAt: date }] }
      : { ...result, standardExerciseId: EXERCISE, nextCursor: null, points: [{ id: OTHER, placementId: EXERCISE, routineName: '이전 루틴',
        previousWeightKg: '40', approvedWeightKg: kg, occurredAt: date, recordedAt: date, source: 'ROUTINE_EDITOR', sessionId: null }] })
  }
  else if (path === closed) reply = response({ ...scope, sessions: [], nextCursor: null,
    range: { fromDate: null, toDateExclusive: null, timeZone: null, dateBasis: null },
 })
  else if (path === activePath) reply = response({ ...scope, session: active })
  else if (path === startPath && method === 'POST') {
    const { id, startedAt, workoutDate, startedTimeZone, editorDeviceId } = body
    active = session({ id, startedAt, workoutDate, startedTimeZone, editorDeviceId, lastWorkoutSyncedAt: startedAt })
    if (g01) {
      Object.assign(active.initialPlan.weightExercises[0], { approvedWeightKg: '40', loadType: 'PLATE' })
      active.snapshot.state.appliedPlan.weightExercises[0].loadType = 'PLATE'
    }
    reply = response(active, 201)
  } else if (active && path === startPath + '/' + active.id) reply = response(active)
  else if (active && path === startPath + '/' + active.id + '/benchmarks') {
    const slot = active.initialPlan.weightExercises[0]
    const context = { ...slot, routineId: active.initialPlan.routineId, plannedSetCount: slot.setCount, unit: 'KG' }
    reply = response({ ...scope, sessionId: active.id, version: active.version, writerEpoch: active.writerEpoch,
      items: [{ sessionExerciseId: slot.sessionExerciseId, context, reasonCode: benchmarkAvailable ? null : 'NO_BENCHMARK',
        benchmark: benchmarkAvailable ? { sessionId: OTHER, sessionVersion: '1', endedAt: active.startedAt,
          performedSetIds: [OTHER, EXERCISE, DEVICE], reps: [10, 10, 10], repsSum: '30', ruleVersion: 'task009-completion-v2' } : null }] })
  } else if (active && path === startPath + '/' + active.id + '/snapshot' && method === 'PUT') {
    const now = new Date().toISOString(), version = String(BigInt(active.version) + 1n)
    active = { ...active, version, localRevision: body.localRevision, snapshot: { ...active.snapshot, state: body.snapshot }, lastWorkoutSyncedAt: now }
    reply = response({ ...scope, sessionId: active.id, version, writerEpoch: active.writerEpoch, acceptedLocalRevision: body.localRevision,
      snapshotSavedAt: now, lastWorkoutSyncedAt: now, approvalResults: [], duplicate: false })
  } else if (path.endsWith('/recent-performance/lookup')) reply = response({ ...scope, items: [] })
  else throw new Error('Unexpected API request: ' + method + ' ' + path)
  const pending = holds.get(method + path)
  if (!pending) return reply
  const gate = Promise.withResolvers()
  pending.push({ ...gate, reply, signal: options.signal })
  return gate.promise
}

function rangeDays(params) {
  const start = Date.parse(params.get('fromDate')), end = Date.parse(params.get('toDateExclusive'))
  return Array.from({ length: (end - start) / 86400000 }, (_, index) => new Date(start + index * 86400000).toISOString().slice(0, 10))
}

const auth = new AuthController(new AuthApi(fetcher), undefined, undefined, undefined, offlineAccess)
function App() {
  const state = useSyncExternalStore(auth.subscribe, auth.getSnapshot, auth.getSnapshot)
  return <AuthContext value={{ state, controller: auth }}><AuthApp /></AuthContext>
}
const root = createRoot(document.querySelector('#root'), { onUncaughtError: error => checks.push({ name: 'React render', error: error.stack }) })
const statistics = new StatisticsApi(auth)
const noAction = () => {}
const testPeriod = { fromDate: '2026-11-30', toDateExclusive: '2026-12-07' }
function CandidateFixture() {
  const [panel, setPanel] = useState('activity')
  const [revision, invalidate] = useState(0)
  const [search, setSearch] = useState(initialActivitySearch)
  return <>
    <button onClick={() => setPanel('growth')}>성장 후보 검증</button>
    <button onClick={() => { candidateRevision++; invalidate(value => value + 1) }}>기록 변경 표본 적용</button>
    {panel === 'activity' ? <ActivityTrendPanel data={testPeriod} overviewLoading={false} metric="sets" onMetric={noAction}
      reads={{ api: statistics, scope, revision: String(revision), onInvalid: noAction, search, setSearch, trendPending: false, retryTrend: noAction }} />
      : <GrowthPanel api={statistics.growth} scope={scope} refreshKey={String(revision)} onInvalid={noAction} onOpen={noAction} />}
  </>
}
root.render(r02 ? <CandidateFixture /> : <App />)
const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
const flush = async () => { await frame(); await frame(); await frame() }
async function until(predicate, name) {
  for (let i = 0; i < 180; i++) {
    const value = await predicate()
    if (value) return value
    await frame()
  }
  throw new Error('Timed out: ' + name)
}
const visible = selector => [...document.querySelectorAll(selector)].find(node => node.checkVisibility())
const button = label => [...document.querySelectorAll('button')].find(node =>
  node.checkVisibility() && !node.disabled && (node.textContent.trim() === label || node.ariaLabel === label))
const tab = name => visible(`nav button[data-tab="${name}"]:not([inert]):not(:disabled)`)
async function tap(name, times = 1) {
  for (let i = 0; i < times; i++) {
    const target = await until(() => tab(name), name + ' tab')
    target.click()
    await frame()
  }
}
const collapsed = () => visible('nav[aria-label="기본 탐색"]')?.dataset.collapsed === 'true'
const selectedTab = () => visible('nav [aria-current="page"]')?.dataset.tab
const position = () => [history.length, history.state, location.href, scrollY]
const startButton = () => visible('[data-click-action="start"]:not(:disabled)')
const routineFilter = () => visible('button[data-dropdown-label="저장된 루틴 필터"]')

let measuredFrom = 0
async function measure(name, action) {
  await action?.()
  await flush()
  const rows = requests.slice(measuredFrom).map(({ method, path, query, tab }) => [tab ?? '-', method, path + (query ? '?' + query : '')].join(' '))
  measuredFrom = requests.length
  const counts = rows.reduce((counts, key) => ({ ...counts, [key]: (counts[key] ?? 0) + 1 }), {})
  measurements[name] = counts
  return counts
}
const homeReads = counts => Object.entries(counts).reduce(([recent, week], [request, n]) =>
  [recent + (request.includes('view=RECENT_PERFORMED') ? n : 0), week + (request.includes(overview + '?') ? n : 0)], [0, 0])

async function inactiveReads() {
  await until(startButton, 'initial home ready')
  await measure('initialHome')
  await measure('homeToRoutines', () => tap('routines'))
  const from = requests.length
  const retap = await measure('routineRetap', async () => {
    await tap('routines')
    await until(() => count(protection, 'GET', from), 'routine protection refreshed')
  })
  check('A-04 inactive home sends neither recent nor weekly requests on routine retap', homeReads(retap), [0, 0])
  check('A-04 routine retap keeps list, ACTIVE, settings, schedule and protection',
    [routines, activePath, settings, schedule, protection].map(path => count(path, 'GET', from)), [1, 1, 1, 1, 1])
  await measure('routinesToHome', () => tap('home'))
  await measure('homeToHistory', () => tap('history'))
  await measure('historyRetap', () => tap('history'))
  await measure('historyToHome', () => tap('home'))
  await measure('unchangedHomeRoundTrip', async () => { await tap('routines'); await tap('home') })
  check('A-04 unchanged home round trip reuses its current data', homeReads(measurements.unchangedHomeRoundTrip), [0, 0])

  await measure('homeToRoutinesForUpdate', () => tap('routines'))
  routineDetail = { ...routine, name: '다른 기기에서 수정된 루틴', version: (BigInt(routine.version) + 1n).toString() }
  routineSummaries = [{ ...bootstrap.routines[0], name: routineDetail.name, version: routineDetail.version }]
  const changed = requests.length
  await measure('routineVersionChange', async () => {
    await tap('routines')
    await until(() => count(protection, 'GET', changed) && document.body.innerText.includes(routineDetail.name), 'changed and revalidated routines')
  })
  check('A-04 changed server routine defers the home recent read', homeReads(measurements.routineVersionChange)[0], 0)
  check('A-04 changed routine defers the inactive record feed',
    Object.keys(measurements.routineVersionChange).some(request => request.includes('view=RECENT_7_DAYS')), false)
  const recent = hold(closed), week = hold(overview)
  scrollTo(0, 100)
  await flush()
  if (collapsed()) await tap('routines')
  await measure('homeReturnWithDelayedRead', () => tap('home'))
  check('A-04 return requests the current home keys',
    [recent.some(read => !read.signal.aborted), week.some(read => !read.signal.aborted)], [true, true])
  check('F-59 the routine screen and its scroll stay visible before Home is ready', [
    selectedTab(), scrollY, !!visible('[data-loading-skeleton]'),
  ], ['routines', 100, false])
  release(closed)
  release(overview)
  await until(() => startButton() && document.body.innerText.includes(routineDetail.name), 'home displays the updated version')
  check('A-04 valid recent and weekly body is present on the first Home frame', [
    !!visible('section[aria-label="홈"] [aria-label="이번 주 일정"] button[aria-current="date"]'),
    visible('section[aria-label="홈"] [aria-label="최근 운동"]')?.innerText.includes('아직 운동 기록이 없어요'),
    !!visible('[data-loading-skeleton="home-recent"],[data-loading-skeleton="home-week"]'),
  ], [true, true, false])
  check('F-17 the destination opens at the top when it is ready', scrollY, 0)
  scrollTo(0, 0)
  await flush()
  routineDetail = { ...routine, version: (BigInt(routineDetail.version) + 1n).toString() }
  routineSummaries = [{ ...bootstrap.routines[0], version: routineDetail.version }]
  await measure('restoreFixtureRoutine', async () => { await tap('home'); await until(() => startButton() && document.body.innerText.includes(routine.name), 'fixture routine restored') })

  const settingsMain = () => visible('section[aria-label="설정"]')
  await measure('settingsFirstVisit', async () => { await tap('settings'); await until(() => settingsMain()?.innerText.includes('0대'), 'account summary') })
  for (const [name, email] of [['settingsCatalogRoundTrip', undefined], ['settingsCatalogWithExternalChange', 'n***@***']]) {
    await measure(name + 'Open', async () => {
      ;(await until(() => [...(settingsMain()?.querySelectorAll('button') ?? [])].find(b => b.textContent.includes('운동 종목 보기')), 'catalog link')).click()
      await until(() => button('설정으로 돌아가기'), 'settings catalog')
    })
    maskedEmail = email
    hasGoogle = hasDevice = !!email
    await measure(name + 'Return', async () => {
      button('설정으로 돌아가기').click()
      await until(() => {
        const summary = settingsMain()?.innerText ?? ''
        return email ? [email, 'Google', '1대'].every(value => summary.includes(value)) : summary.includes('0대')
      }, 'updated contact, login method and device summary')
    })
    const counts = measurements[name + 'Return']
    check('A-04 ' + name + ' revalidates account ownership and data', [
      '/api/v1/auth/session', '/api/v1/auth/identities', contact, devices,
    ].map(path => counts['settings GET ' + path] ?? 0), [2, 1, 1, 1])
  }
  await tap('home')
}

async function inactiveRecovery() {
  const NativeDate = window.Date
  const currentDay = () => visible('section[aria-label="홈"] [aria-current="date"]')?.ariaLabel?.slice(0, 10)
  const firstDay = await until(currentDay, 'cached day before app return')
  const returnToApp = () => {
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new PageTransitionEvent('pageshow'))
  }
  try {
    await measure('hideHomeBeforeWeekChange', () => tap('routines'))
    window.Date = class extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [NativeDate.now() + 7 * 86400000])) }
    }
    deloadPeriod = { status: 'COMPLETED', currentMethod: 'RECOVERY' }
    const from = requests.length
    await measure('weekBoundaryWithHiddenHome', async () => {
      returnToApp()
      await until(() => count(schedule, 'GET', from), 'schedule verified on app return')
    })
    check('A-04 app return checks schedule and deload once without hidden home reads',
      [count(schedule, 'GET', from), count(protection, 'GET', from), homeReads(measurements.weekBoundaryWithHiddenHome)], [1, 1, [0, 0]])
    await measure('homeReturnInNewWeek', async () => {
      await tap('home')
      await until(() => currentDay() && currentDay() !== firstDay, 'new week replaces old week')
    })
    check('A-04 new week has a new overview key and confirmed deload blocks START',
      [homeReads(measurements.homeReturnInNewWeek), !!startButton(), document.body.innerText.includes('일반 운동은 다음 날부터 시작할 수 있습니다')], [[1, 1], false, true])
  } finally {
    window.Date = NativeDate
    deloadPeriod = null
    returnToApp()
  }
  await until(startButton, 'home returns to the fixture date')
  await flush()

  const cachedRecent = () => visible('section[aria-label="홈"] [aria-label="최근 운동"]')?.innerText.includes('아직 운동 기록이 없어요')
  const late = hold(closed)
  await tap('home')
  await until(() => late.length, 'pending home recent read')
  await tap('routines')
  await until(() => selectedTab() === 'routines', 'Routines published before checking Home read cancellation')
  await until(() => late.every(read => read.signal.aborted), 'abandoned Home read aborted')
  check('A-04 leaving home cancels an in-flight display read', late.every(read => read.signal.aborted), true)
  const pending = hold(closed)
  await tap('home')
  await until(() => pending.length, 'deferred home request on return')
  check('F-59 Home is still hidden while the current recent read is unsettled', selectedTab(), 'routines')
  release(closed, 'GET', response({ code: 'WORKOUT_DATA_READ_FAILED' }, 503))
  await until(() => document.body.innerText.includes('최근 운동을 모두 불러오지 못했어요'), 'cache revalidation error')
  for (const read of late) read.resolve(response({ code: 'AUTHORIZATION_DENIED' }, 403))
  await flush()
  check('A-04 ordinary failure keeps valid data and late denial cannot evict it', cachedRecent(), true)
  const rejected = hold(closed)
  await tap('home')
  await until(() => rejected.length, 'retry after ordinary failure')
  release(closed, 'GET', response({ code: 'AUTHORIZATION_DENIED' }, 403))
  await until(() => document.body.innerText.includes('최근 운동을 불러오지 못했어요'), 'permission-denied empty cache')
  check('A-04 a current denied response removes the cached body', cachedRecent(), false)
  const withoutCache = hold(closed)
  await tap('home')
  await until(() => withoutCache.length, 'retry without a verified body')
  release(closed, 'GET', response({ code: 'WORKOUT_DATA_READ_FAILED' }, 503))
  await flush()
  await until(() => document.body.innerText.includes('최근 운동을 불러오지 못했어요'), 'ordinary error without a verified body')
  check('A-04 ordinary failure without a cache shows an error instead of an empty result', cachedRecent(), false)
  await tap('home')
  await until(cachedRecent, 'home recent recovered')
}

async function repeatedHome() {
  await until(startButton, 'routinely scheduled START')
  await flush()
  const chooser = await until(() => button('오늘만 다른 루틴 선택'), 'home choice')
  chooser.click()
  ;(await until(() => button('휴식'), 'rest filter')).click()
  await frame()
  ;(await until(() => visible('[aria-label="선택할 루틴"] [data-dropdown-item]'), 'temporary rest')).click()
  await until(() => document.body.innerText.includes('오늘은 쉬어가는 날'), 'temporary selection')
  await flush()
  scrollTo(0, 150)
  await until(collapsed, 'collapsed navigation')
  const from = requests.length, before = position()
  await tap('home')
  await until(() => !collapsed(), 'expanded navigation')
  check('T08 collapsed first tap only expands', [count(settings, 'GET', from), count(routines, 'GET', from), position()], [0, 0, before])
  hold(settings)
  hold(routines)
  await tap('home', 4)
  measurements.homeBurst = { settings: count(settings, 'GET', from), routines: count(routines, 'GET', from) }
  check('T01 four home retaps share the settings GET and routine list', measurements.homeBurst, { settings: 1, routines: 1 })
  release(settings)
  await flush()
  await tap('home')
  measurements.homeGuardAfterSettings = count(settings, 'GET', from)
  check('T01 held routine refresh blocks another settings read after settings settles', measurements.homeGuardAfterSettings, 1)
  release(routines)
  await until(() => count(activePath, 'GET', from), 'home active session refresh')
  await flush()
  check('T08 home retap preserves History, scroll and temporary rest', [position(), !!startButton()], [before, false])
  chooser.click()
  check('T08 home filter remains selected', (await until(() => button('휴식'), 'rest filter retained')).getAttribute('aria-pressed'), 'true')
  button('전체').click()
  await frame()
  ;(await until(() => visible('[aria-label="선택할 루틴"] [data-dropdown-item]'), 'restore routine choice')).click()
  await until(startButton, 'rest selection cleared')
  scrollTo(0, 0)
  await flush()
  const again = requests.length
  hold(settings)
  await tap('home')
  await until(() => count(activePath, 'GET', again), 'completed home refresh can run again')
  measurements.completed = { settings: count(settings, 'GET', again), routines: count(routines, 'GET', again) }
  check('T02 new tap after settlement performs a fresh read', measurements.completed, { settings: 1, routines: 1 })
  release(settings, 'GET', response({ code: 'WORKOUT_DATA_READ_FAILED' }, 500))
  await until(startButton, 'ordinary failure retains valid home')
  await flush()
  check('T03 ordinary settings failure preserves the last valid settings', cachedWorkoutSettings(scope)?.version, '0')
  const retry = requests.length
  serverSettings = { ...serverSettings, version: '1' }
  await tap('home')
  await until(() => cachedWorkoutSettings(scope)?.version === '1', 'settings retry succeeds')
  measurements.failedThenRetried = [count(settings, 'GET', again) - count(settings, 'GET', retry), count(settings, 'GET', retry)]
  check('T03 failure clears the flight and permits retry', measurements.failedThenRetried, [1, 1])
  await until(startButton, 'home refresh completes')
}

async function otherTabs() {
  for (const [name, required] of [['routines', [routines, activePath]], ['history', [overview, closed]], ['settings', [devices]]]) {
    await tap(name)
    await until(() => tab(name)?.ariaCurrent === 'page', name + ' active')
    await flush()
    if (name === 'routines') {
      ;(await until(routineFilter, 'routine filter')).click()
      ;(await until(() => button('오래된순'), 'routine filter option')).click()
      await flush()
    }
    const from = requests.length, before = position()
    hold(settings)
    for (const path of required) hold(path)
    await tap(name, 4)
    await until(() => count(required[0], 'GET', from), name + ' requests its main data')
    release(settings)
    await flush()
    await tap(name)
    for (const path of required) release(path)
    await until(() => required.every(path => count(path, 'GET', from)), name + ' required refreshes')
    await flush()
    const counts = Object.fromEntries([settings, ...required].map(path => [path, count(path, 'GET', from)]))
    measurements[name] = counts
    check('T07 ' + name + ' preserves required reads with one settings GET', Object.values(counts), [1, ...required.map(() => 1)])
    check('T08 ' + name + ' root retap preserves history and scroll', position(), before)
    if (name === 'routines') {
      check('T08 routine filter remains selected', routineFilter()?.textContent.trim(), '오래된순')
    } else if (name === 'history') {
      const all = [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.startsWith('전체 보기'))
      all.click()
      const input = await until(() => visible('.record-search input'), 'history search input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '벤치')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await flush()
      const subpage = requests.length
      const padding = document.createElement('div')
      padding.style.height = '800px'
      document.querySelector('main').append(padding)
      scrollTo(0, 80)
      await flush()
      const beforeRoot = scrollY
      if (collapsed()) await tap(name)
      await tap(name)
      await until(() => !visible('.record-search input'), 'history returns to root')
      check('T08 history subpage retap follows navigation without settings GET', count(settings, 'GET', subpage), 0)
      check('F-17 history subpage retap reaches the root top', [beforeRoot > 0, scrollY], [true, 0])
      history.forward()
      const reopened = await until(() => visible('.record-search input'), 'history Forward restores search')
      check('T08 History Forward preserves the search term', reopened.value, '벤치')
      check('F-17 History Forward enters the subpage at the top', scrollY, 0)
      await tap(name)
      await until(() => !visible('.record-search input'), 'history root restored')
      padding.remove()
    }
  }
}

async function tabReentryScroll() {
  const padding = document.createElement('div')
  padding.style.height = '800px'
  document.querySelector('main').append(padding)
  const activate = async name => {
    if (collapsed()) await tap(visible('nav [aria-current="page"]').dataset.tab)
    await tap(name)
    await until(() => tab(name)?.ariaCurrent === 'page', name + ' active')
    await flush()
  }
  const offset = async top => { scrollTo(0, top); await flush(); return scrollY }
  try {
    for (const name of ['home', 'routines', 'history', 'settings']) {
      await activate(name)
      const before = await offset(150)
      const departure = history.state.overloadNavigation.index
      await activate(name === 'settings' ? 'home' : 'settings')
      const first = scrollY
      const away = await offset(170)
      history.back()
      await until(() => history.state.overloadNavigation.index === departure && tab(name)?.ariaCurrent === 'page', name + ' Back')
      await flush()
      const back = scrollY
      await offset(190)
      history.forward()
      await until(() => history.state.overloadNavigation.index === departure + 1, name + ' Forward')
      await flush()
      const forward = scrollY
      await offset(210)
      await activate(name)
      check('F-17 ' + name + ' tab reentry, Back and Forward', [before, away, first, back, forward, scrollY], [150, 170, 0, 0, 0, 0])
    }
    const before = await offset(150)
    const index = history.state.overloadNavigation.index
    button('로그아웃').click()
    await until(() => document.querySelector('dialog[open]') && history.state.overloadNavigation.index === index + 1, 'logout dialog')
    history.back()
    await until(() => !document.querySelector('dialog[open]'), 'close logout with Back')
    await flush()
    check('F-17 modal Back preserves the settings offset and entry', [scrollY, history.state.overloadNavigation.index], [before, index])

    const restLink = [...document.querySelectorAll('button')].find(item => item.checkVisibility() && item.textContent.includes('세트 사이 휴식'))
    const editRest = async value => {
      restLink.click()
      await until(() => visible('section[aria-label="세트 사이 휴식"]'), 'rest settings opened')
      check('F-17 settings subpage opens at the top', scrollY, 0)
      button('편집').click()
      const field = await until(() => visible('button[aria-label="6~10회 휴식 (초)"]'), 'rest draft wheel')
      field.click()
      ;(await until(() => button('직접 입력'), 'rest direct entry')).click()
      const input = await until(() => visible('dialog[open] input'), 'rest input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      button('확인').click()
      return until(() => field.textContent === value && field, 'confirmed rest draft')
    }
    const field = await editRest('1234')
    const restScroll = await offset(180)
    const restEntry = history.state.overloadNavigation
    history.back()
    await until(() => document.querySelector('dialog[open]'), 'discard rest draft prompt')
    const cancel = [...document.querySelectorAll('dialog[open] button')].find(item => item.textContent.trim() === '취소')
    cancel.click()
    await until(() => history.state.overloadNavigation.index === restEntry.index && !document.querySelector('dialog[open]'), 'stay on rest settings')
    await flush()
    check('F-17 cancelled traversal preserves the draft, scroll and History',
      [field.textContent, scrollY, history.state.overloadNavigation], ['1234', restScroll, restEntry])
    visible('section[aria-label="세트 사이 휴식"] button[aria-label="설정으로"]').click()
    ;(await until(() => button('버리기'), 'discard confirmation')).click()
    await until(() => !visible('section[aria-label="세트 사이 휴식"]'), 'return to settings')
    await flush()
    check('F-17 accepted app Back returns to the top and restores focus', [scrollY, document.activeElement === restLink], [0, true])
    await editRest('1235')
    await tap('home')
    ;(await until(() => button('버리기'), 'tab navigation protects the rest draft')).click()
    await until(() => selectedTab() === 'home' && startButton(), 'Home after draft discard')
    check('F-59 the draft confirmation completes the waiting tab navigation', scrollY, 0)
  } finally { padding.remove() }
}

async function recoveryAndStart() {
  await tap('home')
  await until(startButton, 'home ready before recovery')
  await flush()
  const from = requests.length
  const reading = hold(settings)
  window.dispatchEvent(new Event('online'))
  await until(() => reading.length, 'online settings refresh')
  await tap('home')
  const returningSchedule = hold(schedule)
  window.dispatchEvent(new PageTransitionEvent('pageshow'))
  await until(() => returningSchedule.length && !startButton(), 'browser return locks START while the schedule reloads')
  release(schedule)
  await until(startButton, 'home ready during pending background settings')
  const start = requests.length
  measurements.recovery = { settings: count(settings, 'GET', from), schedules: count(schedule, 'GET', from) }
  check('T09 online and retap share one settings read while browser return still refreshes schedule', [measurements.recovery.settings, measurements.recovery.schedules > 0], [1, true])
  serverSettings = { ...serverSettings, version: '2', rest: serverSettings.rest.map(interval => interval.minReps === 6 ? { ...interval, seconds: 177 } : interval) }
  hold(startPath, 'POST')
  startButton().click()
  await until(() => count(settings, 'GET', start), 'START issues its own GET')
  check('T05 START does not send before fresh settings settle', count(startPath, 'POST', start), 0)
  for (const request of reading.slice(count(settings, 'GET', from) - 1)) request.resolve(response(serverSettings))
  await until(() => count(startPath, 'POST', start), 'fixed START')
  const pending = await store.attempt(scope)
  const sent = requests.find(r => r.path === startPath && r.method === 'POST').body
  measurements.start = { settings: count(settings, 'GET', start), posts: count(startPath, 'POST', start) }
  check('T05 fresh settings precede one START and the sent body is already durable', [measurements.start, cachedWorkoutSettings(scope)?.rest.find(interval => interval.minReps === 6)?.seconds, pending?.request],
    [{ settings: 1, posts: 1 }, 177, sent])
  release(settings)
  release(startPath, 'POST')
  await until(() => visible('[data-workout-frame]'), 'workout editor opened')
  check('T05 saved session copy retires the fixed request and late GET keeps latest settings',
    [(await store.copies(scope)).some(copy => copy.sessionId === sent.id), await store.attempt(scope), cachedWorkoutSettings(scope)?.version], [true, null, '2'])
}

async function tabPublication() {
  const selectors = { home: '홈', routines: '루틴', history: '운동 기록·분석', settings: '설정' }
  const section = tab => visible(`main section[aria-label="${selectors[tab]}"]`)
  const sample = () => {
    const tab = selectedTab()
    const content = section(tab)
    return {
      tab, sections: Object.keys(selectors).filter(section),
      placeholder: !!visible('main [data-loading-skeleton], main article[aria-busy="true"]'),
      content: content?.innerText, size: content?.offsetHeight,
      grayLock: [...document.querySelectorAll('nav button[data-button-pending]')].some(button => getComputedStyle(button).opacity !== '1'),
    }
  }
  async function transition(name, from, to, arrive, select = tap) {
    await until(() => selectedTab() === from && section(from) && !sample().placeholder, from + ' ready')
    const frames = [sample()]
    let frameId = requestAnimationFrame(function record() {
      frames.push(sample())
      frameId = requestAnimationFrame(record)
    })
    try {
      await select(to)
      await arrive()
      await until(() => selectedTab() === to, to + ' published')
      await flush()
      check(name + ' paints only the source and the complete destination', [
        [...new Set(frames.map(frame => frame.tab))],
        frames.every(frame => frame.sections.join() === frame.tab && !frame.placeholder && !frame.grayLock),
        frames.every(frame => {
          const first = frames.find(previous => previous.tab === frame.tab)
          return frame.content === first?.content && frame.size === first?.size
        }),
      ], [[from, to], true, true])
    } finally { cancelAnimationFrame(frameId) }
  }
  await until(startButton, 'initial Home')
  await transition('F-59 initial routines', 'home', 'routines', flush)
  const week = hold(overview), recent = hold(closed)
  await transition('F-59 cold history with independent reads', 'routines', 'history', async () => {
    await until(() => week.length && recent.length, 'both history requests')
    check('F-59 destination control blocks duplicates without changing selection', [
      document.querySelector('nav [data-tab="history"]').disabled, selectedTab(), week.length, recent.length,
    ], [true, 'routines', 1, 1])
    release(overview)
    await flush()
    check('F-59 Overview alone cannot publish history', selectedTab(), 'routines')
    release(closed)
  })
  const account = hold(devices)
  await transition('F-59 cold settings', 'history', 'settings', async () => {
    await until(() => account.length, 'account summary requested')
    await flush()
    release(devices)
  })
  const unchangedFrom = requests.length
  await transition('F-59 warm Home', 'settings', 'home', flush)
  check('F-59 warm Home uses its existing cache', [count(overview, 'GET', unchangedFrom), count(closed, 'GET', unchangedFrom)], [0, 0])

  const first = hold(devices)
  await transition('F-59 latest selection during a slow request', 'home', 'routines', async () => {
    await until(() => first.length, 'superseded settings read')
    await tap('routines')
    await until(() => first[0].signal.aborted, 'settings canceled')
    release(devices)
  }, () => tap('settings'))

  routineDetail = { ...routine, version: (BigInt(routine.version) + 1n).toString(), name: '새로 확인된 루틴' }
  routineSummaries = [{ ...bootstrap.routines[0], version: routineDetail.version, name: routineDetail.name }]
  await tap('routines')
  await until(() => section('routines')?.innerText.includes(routineDetail.name) && !visible('[data-button-pending]'), 'routine revision updated')
  const homeDetail = hold(routines + '/' + routine.id)
  await transition('F-59 invalidated Home', 'routines', 'home', async () => {
    await until(() => homeDetail.length, 'new routine detail requested')
    await flush()
    release(routines + '/' + routine.id)
  })
  check('F-59 first Home display uses the changed routine', section('home').innerText.includes(routineDetail.name), true)
  const previous = sample()
  routineDetail = { ...routineDetail, version: (BigInt(routineDetail.version) + 1n).toString(), name: '다시 갱신한 루틴' }
  routineSummaries = [{ ...routineSummaries[0], version: routineDetail.version, name: routineDetail.name }]
  const updatedDetail = hold(routines + '/' + routine.id)
  await tap('home')
  await until(() => updatedDetail.length, 'Home re-read for the newer version')
  await flush()
  check('F-59 a visible Home keeps the plan and action while a replacement is pending',
    [sample().content, sample().size, sample().placeholder, getComputedStyle(visible('[data-click-action="start"]')).opacity],
    [previous.content, previous.size, false, '1'])
  release(routines + '/' + routine.id)
  await until(() => startButton() && section('home').innerText.includes(routineDetail.name), 'updated Home retap')
  const result = hold(devices)
  await transition('F-59 failed settings read', 'home', 'settings', async () => {
    await until(() => result.length, 'pending failing settings read')
    release(devices, 'GET', response({ code: 'WORKOUT_DATA_READ_FAILED' }, 503))
  })
  await until(() => visible('main [data-refresh]'), 'settings retry available')
  check('F-59 the failed read clears the navigation lock', !!tab('settings'), true)

  await tap('home')
  await until(() => selectedTab() === 'home', 'back on Home')
  const oldAccount = hold(devices)
  await tap('settings')
  await until(() => oldAccount.length, 'previous session summary')
  auth.invalidateLocalWorkoutAccess()
  await until(() => !selectedTab() && !section('home'), 'account fence hides the source')
  release(devices)
  await flush()
  check('F-59 a late settings response cannot restore an invalidated account', [oldAccount[0].signal.aborted, selectedTab(), !!section('settings')], [true, undefined, false])
}

try {
  if (g01) { hasGoogle = true; maskedEmail = 'n***@***' }
  await auth.start()
  const scenarios = g01 ? screenStability({ button, check, count, flush, hold, release, response, tap, until, visible, requests,
    startButton, settings, overview, trend, growth, exercise: EXERCISE, reauth, emailLink, unlink, auth,
    removeGoogle: () => { hasGoogle = false }, setEmailLinked: value => { emailLoginLinked = value }, saveSettings: body => { serverSettings = body },
    benchmarkPath: () => startPath + '/' + active.id + '/benchmarks', setBenchmark: value => { benchmarkAvailable = value },
    scope: () => ({ ...scope, active })
  }) : f59 ? [tabPublication] : r02 ? candidateStability({ performed, growth, hold, release, response, check, until, visible, button, flush, requests })
    : [inactiveReads, inactiveRecovery, repeatedHome, otherTabs, tabReentryScroll, recoveryAndStart]
  for (const scenario of scenarios) {
    try { await scenario() }
    catch (error) {
      checks.push({ name: scenario.name, error: error.stack })
      for (const pending of holds.values()) for (const read of pending) read.resolve(read.reply)
      holds.clear()
    }
  }
} finally {
  root.unmount()
  await fetch('/result', { method: 'POST', body: JSON.stringify({ checks, measurements }) })
}
