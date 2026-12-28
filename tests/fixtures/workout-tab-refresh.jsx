import React, { useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { AuthApi } from '../../src/features/auth/api.ts'
import { AuthApp } from '../../src/features/auth/AuthApp.tsx'
import { AuthContext } from '../../src/features/auth/context.ts'
import { AuthController } from '../../src/features/auth/controller.ts'
import { WorkoutStore } from '../../src/features/workout-online/storage.ts'
import { cachedWorkoutSettings } from '../../src/features/workout-online/workout-settings.ts'
import { offlineAccess } from '../../src/features/workout-local/offline.ts'
import { OfflineAccess } from '../../src/features/workout-local/offline-access.ts'
import { bootstrap, routine, scope, session, start, DEVICE, EXERCISE, OTHER } from './workout-online-data.mjs'
import { emptyOverviewGroups } from './review/overview-groups.ts'
import '../../src/index.css'
import { screenStability } from './g01-screen-stability.mjs'
import { ActivityTrendPanel } from '../../src/features/statistics/ActivityTrendPanel.tsx'
import { GrowthPanel } from '../../src/features/statistics/GrowthPanel.tsx'
import { StatisticsApi } from '../../src/features/statistics/api.ts'
import { initialActivitySearch } from '../../src/features/statistics/useActivityTrend.ts'
import { candidateStability } from './record-candidate-stability.mjs'
import { analysisFixture, datesFrom, eligibilityFixture, exerciseFixture, periodFixture, previewFixture } from './deload-ui-data.mjs'
import { deloadRecordRow } from '../../src/features/deload/presentation.ts'
import { addDays, dateInZone } from '../../src/features/home/model.ts'
import { routineSummary } from './review/routine-samples.ts'

const settings = '/api/v1/workout-settings'
const routines = '/api/v1/routines'
const overview = '/api/v1/statistics/overview'
const trend = '/api/v1/statistics/trend'
const growth = '/api/v1/statistics/growth/exercises'
const performed = '/api/v1/statistics/performed-exercises'
const closed = '/api/v1/workout-sessions/closed'
const activePath = '/api/v1/workout-sessions/active'
const performedDates = '/api/v1/statistics/deload-record-dates'
const startPath = '/api/v1/workout-sessions'
const devices = '/api/v1/auth/devices'
const schedule = '/api/v1/weekly-schedule'
const protection = '/api/v1/deload-periods/current'
const contact = '/api/v1/auth/reauth/email/contact'
const reauth = '/api/v1/auth/reauth/email'
const unlink = '/api/v1/auth/identities/google/unlink'
const g01 = location.pathname === '/g01'
const f59 = location.pathname === '/f59'
const phaseD = location.pathname === '/phase-d' || location.pathname === '/phase-d-standalone'
const routineMotion = location.pathname === '/routine-motion'
const deloadMotion = location.pathname === '/deload-motion'
if (location.pathname === '/phase-d-standalone') Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
const workoutArrival = location.pathname === '/workout-arrival'
const guideTab = location.pathname === '/guide-tab'
const guideRequests = []
if (guideTab) {
  const states = { home: 'COMPLETED', routine: 'UNSEEN', workout: 'COMPLETED', records: 'UNSEEN' }
  const send = window.fetch.bind(window)
  window.fetch = async (input, options) => {
    const path = new URL(input, location.origin).pathname
    if (path === '/api/v1/auth/csrf') return response({ headerName: 'X-CSRF-TOKEN', token: 'isolated-tab-fixture' })
    if (path !== '/api/v1/guide-states') return send(input, options)
    const end = options.method === 'PATCH' ? JSON.parse(options.body) : null
    guideRequests.push(end ? end.guide + ' ' + end.state + ' ' + end.source : 'GET')
    if (end) states[end.guide] = end.state
    // The read for the routine tab never returns. The one for records says another device has closed it.
    else if (guideRequests.length === 2) return new Promise(() => {})
    else if (guideRequests.length > 2) {
      states.records = 'COMPLETED'
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    return response({ userId: scope.userId, states: { ...states }, ...(end && { showReplayHint: false }) })
  }
}
const homeWeekReview = location.pathname === '/home-week'
if (homeWeekReview) {
  // This review reads Monday as today and Tuesday as a coming day, whatever day it runs on.
  const RealDate = Date, seoulDay = new RealDate(RealDate.now() + 9 * 3600000).getUTCDay()
  const sinceMonday = (seoulDay + 6) % 7 * 86400000
  window.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [RealDate.now() - sinceMonday])) }
    static now() { return RealDate.now() - sinceMonday }
  }
}
const r02 = location.pathname === '/r02'
const deload = location.pathname.startsWith('/deload-') || homeWeekReview
const deloadPerform = location.pathname.startsWith('/deload-perform-')
const deloadTransitions = location.pathname === '/deload-transitions'
const publicDeload = location.pathname.startsWith('/deload-') && location.pathname.endsWith('-mobile')
const deloadRoot = '/api/v1/deload-periods'
const alternatePreset = '81000000-1111-4222-8333-000000000010'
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
let routineSummaries = bootstrap.routines, routineDetail = routine, maskedEmail = 'f•••@e•••.test'
const createdRoutines = new Map()
const longRoutineName = '태그 없는 긴 루틴 이름 '.repeat(8).trim()
const untaggedRoutine = { ...routine, id: OTHER, name: longRoutineName, tag: null }
const taggedRoutine = { ...routine, tag: 'PUSH' }
const homeWeekRoutines = [taggedRoutine, untaggedRoutine]
let appliedScheduleName = null
let hasGoogle = false, hasDevice = false, deloadPeriod = null
let deloadAnalysis = analysisFixture(), deloadEligible = false, staleStart = true, lostStart = true, fixedStart = null
const deloadToday = () => dateInZone(new Date(), 'Asia/Seoul')
const recordDate = addDays(deloadToday(), -1)
const recordStart = recordDate + 'T02:00:00Z', recordEnd = recordDate + 'T02:30:00Z'
const fadeRecord = session({ status: 'FINISHED', version: '2', workoutDate: recordDate, startedAt: recordStart, endedAt: recordEnd, closedAt: recordEnd })
let generalRecentCount = 4
const finishedDeloadSessions = new Map()
let terminalDeload = null, fixedEnd = null, lostEnd = true
let completionNoticeId = null
if (deloadPerform) {
  deloadPeriod = periodFixture(publicDeload ? addDays(deloadToday(), -7) : deloadToday())
  if (publicDeload) {
    const plan = deloadPeriod.plans[0]
    plan.plannedDate = deloadToday()
    active = exerciseFixture(deloadPeriod, { id: '81000000-1111-4222-8333-000000000049', planId: plan.id, expectedPlanVersion: plan.version,
      startedAt: new Date().toISOString(), workoutDate: deloadToday(), startedTimeZone: deloadPeriod.timeZone, editorDeviceId: EXERCISE })
  }
}
if (deloadMotion) deloadPeriod = periodFixture(deloadToday())
let benchmarkAvailable = true, verifiedAt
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
  else if (path === settings + '/manufacturers') reply = response({ ...scope, version: '0', useAll: true,
    selectedIds: [], lockedIds: [], routineCounts: {} })
  else if (path === '/api/v1/auth/session') reply = response({ userId: scope.userId, tier: publicDeload ? 'TEST' : 'FREE', ...(publicDeload ? { publicDemo: true, deviceId: DEVICE, checkedAt: new Date().toISOString(), idleExpiresAt: new Date(Date.now() + 1800000).toISOString(), absoluteExpiresAt: new Date(Date.now() + (deloadPerform ? 240000 : 7200000)).toISOString() } : {}) })
  else if (path === '/api/v1/auth/csrf') reply = response({ headerName: 'X-CSRF-TOKEN', token: 'isolated-tab-fixture' })
  else if (path === '/api/v1/auth/identities') reply = response({
    identities: [{ id: EXERCISE, provider: 'email' },
      ...(hasGoogle ? [{ id: OTHER, provider: 'google' }] : [])],
  })
  else if (path === contact) reply = response(maskedEmail ? { status: 'VERIFIED', maskedEmail, ...(verifiedAt && { emailProof: { verifiedAt: new Date(verifiedAt).toISOString(), checkedAt: new Date().toISOString(), expiresAt: new Date(verifiedAt + 600_000).toISOString(), valid: true } }) } : { status: 'REQUIRED' })
  else if (path === reauth + '/request') reply = response({ status: 'ACCEPTED', challengeId: OTHER }, 202)
  else if (path === reauth + '/verify' || path === unlink) {
    if (path.endsWith('/verify')) verifiedAt = Date.now()
    reply = new Response(null, { status: 204 })
  }
  else if (path === devices) reply = response({ userId: scope.userId, currentDeviceId: hasDevice ? DEVICE : null,
    devices: hasDevice ? [{ deviceId: DEVICE, current: true, status: 'SIGNED_IN', os: 'macOS', browser: 'Chrome',
      deviceType: 'DESKTOP', executionEnvironment: 'BROWSER', loginStartedAt: '2026-11-01T00:00:00Z', lastAuthenticatedAt: '2026-11-01T00:30:00Z' }] : [] })
  else if (routineMotion && path === routines && method === 'POST') {
    const created = { ...scope, id: body.id, name: body.name, tag: body.tag, version: '1', createdAt: new Date().toISOString(),
      weightPlacements: body.weightPlacements.map(placement => ({ ...placement, exerciseName: '벤치프레스', approvedWeightKg: placement.initialWeightKg, deletedAt: null })),
      cardioPlacements: body.cardioPlacements.map(placement => ({ ...placement, deletedAt: null })) }
    createdRoutines.set(created.id, created)
    routineSummaries = [...routineSummaries, routineSummary(created)]
    reply = response(created, 201)
  }
  else if (path === routines) reply = response({ ...scope, routines: routineSummaries })
  else if (path === routines + '/' + routine.id) reply = response(homeWeekReview ? taggedRoutine : routineDetail)
  else if (routineMotion && path.startsWith(routines + '/')) {
    const created = createdRoutines.get(path.split('/').at(-1))
    reply = created ? response(created) : response({ code: 'ROUTINE_NOT_FOUND' }, 404)
  }
  else if (homeWeekReview && path === routines + '/' + untaggedRoutine.id) reply = response(untaggedRoutine)
  else if (path === '/api/v1/standard-exercises/search-data') reply = response({ schemaVersion: 1, exercises: bootstrap.exercises })
  else if (path === '/api/v1/standard-exercises/catalog') reply = response({ exercises: [] })
  else if (path === '/api/v1/standard-exercises/cardio-choices') reply = response({ activities: [] })
  else if (path === '/api/v1/manufacturers') reply = response({ manufacturers: [] })
  else if (homeWeekReview && path === schedule) reply = response({ ...scope,
    stateVersion: appliedScheduleName ? '1' : '0', activePresetId: OTHER, timeZone: 'Asia/Seoul', autoEnabled: false, nextRotationAt: null,
    appliedScheduleVersion: appliedScheduleName ? '1' : null, appliedAt: appliedScheduleName ? '2026-11-06T00:00:00Z' : null,
    presets: [{ id: alternatePreset, name: '다른 일정', displayOrder: 1, presetVersion: '0', rotationIncluded: false, assignments: [] },
      { id: OTHER, name: appliedScheduleName ?? '미적용 일정', displayOrder: 2, presetVersion: '0', rotationIncluded: false,
      assignments: appliedScheduleName ? homeWeekRoutines.map(({ id }, i) => ({ dayOfWeek: i + 1, routineId: id })) : [] }] })
  else if (path === schedule) reply = response({ ...scope, stateVersion: '0', activePresetId: OTHER,
    timeZone: 'Asia/Seoul', appliedScheduleVersion: null, appliedAt: null, autoEnabled: false, nextRotationAt: null,
    presets: [{ id: OTHER, name: '검수 일정', displayOrder: 1, presetVersion: '0', rotationIncluded: false,
      assignments: Array.from({ length: 7 }, (_, day) => ({ dayOfWeek: day + 1, routineId: routine.id })) },
    ...(deload || routineMotion ? [{ id: alternatePreset, name: '순환 제외 검수 일정', displayOrder: 2, presetVersion: '0', rotationIncluded: false,
      assignments: Array.from({ length: 7 }, (_, day) => ({ dayOfWeek: day + 1, routineId: routine.id })) }] : [])] })
  else if (path === protection) reply = response({ ...scope, period: deloadPeriod })
  else if (deload && path === deloadRoot + '/history') reply = response({ ...scope, nextOffset: null,
    periods: terminalDeload ? [{ id: terminalDeload.id, status: terminalDeload.status, startDate: terminalDeload.startDate,
      timeZone: terminalDeload.timeZone, closedDate: terminalDeload.closedDate, closedAt: terminalDeload.closedAt,
      endReason: terminalDeload.endReason, method: terminalDeload.currentMethod, split: terminalDeload.currentSplit }] : [] })
  else if (deloadPerform && (path === deloadRoot + '/' + deloadPeriod?.id || path === deloadRoot + '/' + terminalDeload?.id))
    reply = response({ ...scope, period: deloadPeriod ?? terminalDeload })
  else if (path === '/api/v1/deload-analysis') reply = response(deloadAnalysis)
  else if (deload && path === '/api/v1/deload-analysis/settings' && method === 'PUT') {
    deloadAnalysis = analysisFixture({ enabled: body.enabled, version: (BigInt(body.expectedVersion) + 1n).toString(),
      calculationStatus: body.enabled ? 'INITIAL' : 'DISABLED' })
    reply = response(deloadAnalysis)
  }
  else if (deload && path === deloadRoot + '/eligibility') {
    const completedToday = deloadPeriod?.status === 'COMPLETED' && deloadPeriod.closedDate === deloadToday()
    reply = response({ ...scope, activePeriod: deloadPeriod?.status === 'ACTIVE',
      eligibility: eligibilityFixture(deloadToday(), completedToday
        ? { eligible: false, afterPreviousCompletion: false, reasons: ['DELOAD_COMPLETED_TODAY'] }
        : deloadEligible ? {} : { eligible: false, reasons: ['RECENT_GENERAL_ACTIVITY_REQUIRED'] }) })
  }
  else if (deload && path === deloadRoot + '/options') {
    const dates = datesFrom(deloadToday())
    reply = response({ ...scope, sourcePresetId: searchParams.get('presetId') ?? OTHER, sourcePresetVersion: '0',
      options: [['KEEP', 'ORIGINAL', dates], ['THREE', 'PPL', [dates[0], dates[2], dates[4]]], ['THREE', 'EQUAL', [dates[0], dates[2], dates[4]]],
        ['TWO', 'FRONT_BACK', [dates[0], dates[3]]], ['TWO', 'EQUAL', [dates[0], dates[3]]], ['REST', 'REST', []]]
        .map(([method, split, suggestedDates]) => ({ method, split, suggestedDates, available: true, issues: [] })) })
  }
  else if (deload && path === deloadRoot + '/preview' && method === 'POST') reply = response(previewFixture(deloadToday(),
    { method: body.method, split: body.split, dates: body.dates },
    { source: { ...periodFixture(deloadToday()).source, presetId: body.presetId } }))
  else if (deload && path === deloadRoot && method === 'POST') {
    if (staleStart) { staleStart = false; return response({ code: 'DELOAD_PREVIEW_STALE' }, 409) }
    if (!fixedStart) {
      fixedStart = body
      deloadPeriod = periodFixture(deloadToday(), { currentMethod: body.method, currentSplit: body.split,
        source: { ...periodFixture(deloadToday()).source, presetId: body.presetId } })
    }
    if (JSON.stringify(body) !== JSON.stringify(fixedStart)) return response({ code: 'DELOAD_REQUEST_CONFLICT' }, 409)
    if (lostStart) { lostStart = false; return response({ code: 'SERVICE_UNAVAILABLE' }, 503) }
    reply = response({ ...scope, period: deloadPeriod })
  }
  else if (deload && (path === startPath + '/deload/' + deloadPeriod?.id || path === startPath + '/deload/' + terminalDeload?.id)) {
    const periodId = path.split('/').at(-1)
    reply = response({ ...scope, periodId, sessions: [...finishedDeloadSessions.values(), ...(active ? [active] : [])]
      .filter(value => value.deloadPeriodId === periodId && !value.abandoned) })
  }
  else if (deloadPerform && method === 'POST' && deloadPeriod && path === deloadRoot + '/' + deloadPeriod.id + '/completion-notice') {
    completionNoticeId ??= body.requestId
    reply = response({ ...scope, periodId: deloadPeriod.id, show: completionNoticeId === body.requestId })
  }
  else if (deloadPerform && method === 'POST' && path.startsWith(deloadRoot + '/') && /\/(complete|cancel)$/.test(path)) {
    if (fixedEnd && JSON.stringify(fixedEnd) !== JSON.stringify(body)) return response({ code: 'DELOAD_REQUEST_CONFLICT' }, 409)
    if (active) return response({ code: 'ACTIVE_SESSION_EXISTS' }, 409)
    const cancelled = path.endsWith('/cancel')
    if (cancelled && deloadPeriod?.hasActivity) return response({ code: 'DELOAD_ACTIVITY_RECORDED' }, 409)
    if (!fixedEnd) {
      fixedEnd = body
      terminalDeload = { ...deloadPeriod, version: String(BigInt(body.expectedVersion) + 1n), status: cancelled ? 'CANCELLED' : 'COMPLETED',
        closedDate: deloadToday(), closedAt: new Date().toISOString(), endReason: cancelled ? 'USER_CANCELLED' : 'MANUAL_COMPLETION' }
      deloadPeriod = cancelled ? null : terminalDeload
      if (!cancelled) deloadAnalysis = analysisFixture({ version: '1' })
    }
    if (lostEnd) { lostEnd = false; return response({ code: 'SERVICE_UNAVAILABLE' }, 503) }
    reply = response({ ...scope, period: terminalDeload })
  }
  else if (deloadPerform && method === 'PUT' && path === deloadRoot + '/' + deloadPeriod?.id + '/return-to-general') {
    deloadPeriod = { ...deloadPeriod, returnedToGeneral: true }
    reply = response({ ...scope, period: deloadPeriod })
  }
  else if (deload && deloadPeriod && path.startsWith(deloadRoot + '/' + deloadPeriod.id + '/')) {
    const route = path.slice((deloadRoot + '/' + deloadPeriod.id).length)
    const { id, version, source, routines, plans } = deloadPeriod
    if (route === '/method/options') {
      return response({ ...scope, sourcePresetId: source.presetId, sourcePresetVersion: source.presetVersion,
        periodId: id, periodVersion: version, today: deloadToday(), availableDates: datesFrom(deloadToday()),
        options: [{ method: 'REST', split: 'REST', suggestedDates: [], available: true, issues: [] }] })
    }
    if (route === '/method/preview') {
      const preview = previewFixture(deloadToday(), { method: body.method, split: body.split, dates: body.dates }, { source })
      return response({ ...preview, periodId: id, periodVersion: version })
    }
    if (body?.expectedVersion !== version) return response({ code: 'DELOAD_PERIOD_VERSION_CONFLICT' }, 409)
    let updates
    if (route === '/method') {
      updates = { currentMethod: body.method, currentSplit: body.split, plans: [] }
    } else if (route === '/schedule') {
      const dates = new Set(body.assignments.map(value => value.date))
      const updated = body.assignments.flatMap(({ date, routineId }) => {
        const selected = routines.find(value => value.id === routineId)
        return selected ? [{ id: crypto.randomUUID(), position: 0, routineId, version: '0',
          plannedDate: date, deletedAt: null, current: selected.content }] : []
      })
      updates = { plans: [...plans.filter(plan => !dates.has(plan.plannedDate)), ...updated] }
    } else if (route.startsWith('/routines/')) {
      const routineId = route.split('/')[2]
      if (method === 'DELETE') updates = {
        routines: routines.filter(value => value.id !== routineId), plans: plans.filter(plan => plan.routineId !== routineId),
      }
      else {
        const before = routines.find(value => value.id === routineId)?.content
        if (!before) return response({ code: 'DELOAD_ROUTINE_NOT_FOUND' }, 404)
        const content = {
          label: body.name,
          weights: body.weightPlacements.map(weight => ({ ...before.weights.find(value => value.id === weight.id), ...weight,
            approvedWeightKg: null, deletedAt: null })),
          cardio: body.cardioPlacements.map(cardio => ({ ...cardio, deletedAt: null })),
        }
        updates = {
          routines: routines.map(value => value.id === routineId ? { ...value, version: String(BigInt(value.version) + 1n), content } : value),
          plans: plans.map(plan => plan.routineId === routineId ? { ...plan, current: content } : plan),
        }
      }
    } else return response({ code: 'DELOAD_PLAN_NOT_FOUND' }, 404)
    deloadPeriod = { ...deloadPeriod, ...updates, version: String(BigInt(version) + 1n) }
    reply = response({ ...scope, period: deloadPeriod })
  }
  else if (path === overview) reply = response({ statistics: { ...scope, fromDate: searchParams.get('fromDate'),
    toDateExclusive: searchParams.get('toDateExclusive'), planCoverage: 'PARTIAL_SCHEDULE_HISTORY', plannedWorkoutDays: null,
    routineAchievementPercent: null, summary: { plannedSets: '0', completedSets: g01 ? String(rangeDays(searchParams).length) : '0', reps: '0', volumeLoadKg: null, setsWithoutVolume: '0' },
    officialWorkoutMs: '0', sessionsWithoutCompleteTiming: '0', cardioActiveMs: '0', cardioWorkoutDays: '0', days: [], exercises: [], cardio: [] },
  hasCompletedWorkout: g01, completedSessions: g01 ? 1 : 0, noPlannedWorkouts: false, effectiveWorkoutDays: null, unknownPlanDays: 7, unverifiableDays: 0,
  plannedDays: homeWeekReview ? rangeDays(searchParams).map((date, i) => {
    const plan = !appliedScheduleName ? null : i === 0 ? { ...taggedRoutine, tag: null }
      : i === 1 ? { ...untaggedRoutine, tag: 'LEGS' } : null
    return { date, plan, status: plan ? 'PLANNED' : 'REST', scheduleVersion: appliedScheduleName ? '1' : null, reviewStatus: null, reviewRevision: null,
      achievement: { displayStatus: plan ? 'SCHEDULED' : 'REST', plannedExercises: null, completedExercises: null, selectedSessionId: null, performedRoutine: null, officialFraction: null } }
  }) : [], cardioByKind: [], plannedCardioMs: null, ...emptyOverviewGroups() })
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
      exercises: (paged ? rows.slice(offset ? 1 : 0, offset ? 2 : 1) : rows).map(row => ({ ...row, primaryMuscleName: null, lastApprovalAt: candidateDate })) })
  } else if (path === growth || path === growth + '/' + EXERCISE) {
    const period = searchParams.get('period'), date = '2026-11-01T00:00:00Z'
    const result = { ...scope, period, range: { fromDate: period === 'all' ? null : '2026-10-01', toDateExclusive: '2026-12-01', timeZone: searchParams.get('timeZone') } }
    const kg = { 1: '45', 3: '50', 6: '55', all: '60' }[period]
    reply = response(path === growth ? { ...result, query: searchParams.get('q'), offset: 0, nextOffset: null,
      exercises: [{ standardExerciseId: EXERCISE, name: '벤치프레스', aliases: [], regionCode: 'CHEST', primaryMuscleName: '대흉근 중부', lastApprovalAt: date }] }
      : { ...result, standardExerciseId: EXERCISE, nextCursor: null, points: [{ id: OTHER, placementId: EXERCISE, routineName: '이전 루틴',
        previousWeightKg: '40', approvedWeightKg: kg, occurredAt: date, recordedAt: date, source: 'ROUTINE_EDITOR', sessionId: null }] })
  }
  else if (path === performedDates) reply = response({
    ...scope, dates: [...finishedDeloadSessions.values()].flatMap(session => deloadRecordRow(session) ? [session.workoutDate] : []),
  })
  else if (path === closed) {
    const month = searchParams.get('month')
    const sessions = phaseD && searchParams.get('view') === 'RECENT_7_DAYS' ? [{
      ...recentFixture(new URLSearchParams({ sessionScope: 'GENERAL', limit: 1 }))[0],
      id: fadeRecord.id, version: fadeRecord.version, routineName: routine.name, recordDate, workoutDate: recordDate,
      startedAt: recordStart, endedAt: recordEnd, closedAt: recordEnd,
    }] : deloadTransitions && searchParams.get('view') === 'RECENT_PERFORMED'
      ? recentFixture(searchParams)
      : searchParams.get('sessionScope') === 'DELOAD'
      ? [...finishedDeloadSessions.values()].flatMap(session => {
          const row = deloadRecordRow(session)
          return row && (!month || row.workoutDate.startsWith(month)) ? [row] : []
        }) : []
    reply = response({ ...scope, sessions, nextCursor: null,
      range: { fromDate: null, toDateExclusive: null, timeZone: null, dateBasis: null },
    })
  }
  else if (phaseD && path === `${startPath}/${fadeRecord.id}`) reply = response(fadeRecord)
  else if (phaseD && path === `${startPath}/${fadeRecord.id}/record-change-events`)
    reply = response({ ...scope, sessionId: fadeRecord.id, version: fadeRecord.version, events: [] })
  else if (phaseD && path === `${startPath}/${fadeRecord.id}/weight-review`)
    reply = response({ ...scope, sessionId: fadeRecord.id, version: fadeRecord.version, frozen: null, current: [], approvals: [], routineVersion: null })
  else if (path === activePath) reply = response({ ...scope, session: active })
  else if (deloadPerform && path === startPath + '/deload' && method === 'POST') {
    if (!deloadPeriod?.plans.some(plan => plan.id === body.planId && plan.version === body.expectedPlanVersion && plan.plannedDate === body.workoutDate)
      || publicDeload && body.editorDeviceId !== DEVICE) return response({ code: 'DELOAD_PLAN_VERSION_CONFLICT' }, 409)
    if (active) return response(active, 200)
    active = exerciseFixture(deloadPeriod, body)
    reply = response(active, 201)
  } else if (deloadPerform && method === 'POST' && active && path === startPath + '/' + active.id + '/abandon') {
    if (body.editorDeviceId !== active.editorDeviceId || body.writerEpoch !== active.writerEpoch || body.localRevision !== active.localRevision
      || body.expectedVersion !== active.version) return response({ code: 'EDITOR_OWNERSHIP_LOST' }, 409)
    const abandoned = { ...active, status: 'AUTO_CLOSED', version: String(BigInt(active.version) + 1n),
      closedAt: new Date().toISOString(), abandoned: true }
    finishedDeloadSessions.set(abandoned.id, abandoned)
    active = null
    reply = response(abandoned)
  } else if (deloadPerform && method === 'POST' && active && path === startPath + '/' + active.id + '/finish') {
    const now = new Date().toISOString(), version = String(BigInt(active.version) + 1n)
    const completionAssessment = { schemaVersion: 2, ruleVersion: 'deload-record-only-v1', sessionVersion: version,
      assessedAt: now, overallWeightPlanComplete: null, exercises: [], pendingApprovals: [] }
    const result = { ...active, status: 'FINISHED', version, localRevision: body.localRevision, endedAt: body.endedAt, closedAt: now,
      lastSnapshotSavedAt: now, lastWorkoutSyncedAt: now, completionAssessment, snapshot: { ...active.snapshot, state: body.snapshot } }
    deloadPeriod.hasActivity = !!result.snapshot.state.performedSets.length
    finishedDeloadSessions.set(result.id, result)
    active = null
    reply = response({ ...scope, sessionId: result.id, status: result.status, version, currentVersion: version,
      writerEpoch: result.writerEpoch, acceptedLocalRevision: body.localRevision, endedAt: body.endedAt, closedAt: now,
      snapshotSavedAt: now, lastWorkoutSyncedAt: now, deletedAt: null, approvalResults: [], completionAssessment, duplicate: false, achievement: null })
  } else if (deloadPerform && path.startsWith(startPath + '/') && finishedDeloadSessions.has(path.split('/')[4])) {
    const value = finishedDeloadSessions.get(path.split('/')[4])
    reply = response(path.endsWith('/record-change-events') ? { ...scope, sessionId: value.id, version: value.version, events: [] } : value)
  }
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

function recentFixture(query) {
  const rows = Array.from({ length: 3 + generalRecentCount }, (_, index) => {
    const date = addDays(deloadToday(), -index - 1)
    const time = date + 'T02:00:00Z'
    const general = index >= 3
    return { id: '81000000-1111-4222-8333-' + String(120 + index).padStart(12, '0'), version: '1',
      routineId: general ? routine.id : null, routineName: general ? '일반 표본 ' + (index - 2) : '디로딩 표본 ' + (index + 1),
      status: 'FINISHED', startedAt: time, endedAt: time, closedAt: time, workoutDate: date, recordDate: date,
      displayTimeZone: 'Asia/Seoul', timing: session().timing, recordCorrected: false,
      achievement: { plannedExercises: '1', completedExercises: '1', unverifiableExercises: '0', performedExercises: '1',
        displayStatus: 'FULL', weight: { planned: 1, completed: 1, unknown: 0 }, cardio: { planned: 0, completed: 0, unknown: 0 } } }
  })
  return rows.filter(row => query.get('sessionScope') !== 'GENERAL' || row.routineId !== null).slice(0, Number(query.get('limit')))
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
  node.checkVisibility() && !node.disabled && (node.textContent.trim() === label || node.ariaLabel === label
    || document.getElementById(node.getAttribute('aria-labelledby'))?.textContent.trim() === label))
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
  check('A-04 returning Home checks recent workouts and the schedule result once', homeReads(measurements.unchangedHomeRoundTrip), [1, 1])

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
  for (const [name, email] of [['settingsCatalogRoundTrip', undefined], ['settingsCatalogWithExternalChange', 'n•••@e•••.test']]) {
    await measure(name + 'Open', async () => {
      ;(await until(() => [...(settingsMain()?.querySelectorAll('button') ?? [])].find(b => b.textContent.includes('운동 종목 보기')), 'catalog link')).click()
      await until(() => button('설정으로 돌아가기'), 'settings catalog')
    })
    if (email) maskedEmail = email
    hasGoogle = hasDevice = !!email
    await measure(name + 'Return', async () => {
      button('설정으로 돌아가기').click()
      await until(() => settingsMain()?.innerText.includes('0대'), 'the verified settings summary is reused on return')
    })
    const counts = await measure(name + 'Refresh', async () => {
      await tap('settings')
      await until(() => {
        const summary = settingsMain()?.innerText ?? ''
        return email ? [email, 'Google', '1대'].every(value => summary.includes(value)) : summary.includes('0대')
      }, 'explicit refresh displays the latest verified account summary')
    })
    const paths = [
      '/api/v1/auth/session', '/api/v1/auth/identities', contact, devices,
    ]
    check('A-04 ' + name + ' defers account queries until explicit refresh',
      paths.map(path => measurements[name + 'Return']['settings GET ' + path] ?? 0), [0, 0, 0, 0])
    check('A-04 ' + name + ' revalidates account ownership and data on refresh',
      paths.map(path => counts['settings GET ' + path] ?? 0), [2, 1, 1, 1])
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
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  }
  try {
    await measure('hideHomeBeforeWeekChange', () => tap('routines'))
    window.Date = class extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [NativeDate.now() + 7 * 86400000])) }
    }
    deloadPeriod = periodFixture(deloadToday(), { status: 'COMPLETED', closedDate: deloadToday(), endReason: 'MANUAL_COMPLETION' })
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
      [homeReads(measurements.homeReturnInNewWeek), !!startButton(), document.body.innerText.includes('오늘은 쉬어가는 날')], [[1, 1], false, true])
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
  await until(() => visible('section[aria-label="홈"] [aria-label="최근 운동"] [data-content-state="error"]'), 'permission-denied empty cache')
  check('A-04 a current denied response removes the cached body', cachedRecent(), false)
  const withoutCache = hold(closed)
  await tap('home')
  await until(() => withoutCache.length, 'retry without a verified body')
  release(closed, 'GET', response({ code: 'WORKOUT_DATA_READ_FAILED' }, 503))
  await flush()
  await until(() => visible('section[aria-label="홈"] [aria-label="최근 운동"] [data-content-state="error"]'), 'ordinary error without a verified body')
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
  ;(await until(() => [...document.querySelectorAll('[aria-label="선택할 루틴"] [data-dropdown-item]')]
    .find(option => option.checkVisibility() && option.textContent.includes(routine.name)), 'restore routine choice')).click()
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
      check('the bottom menu is hidden on a history subpage', !!tab(name), false)
      button('기록으로').click()
      await until(() => !visible('.record-search input'), 'history returns to root')
      await flush()
      check('T08 leaving a history subpage sends no settings GET', count(settings, 'GET', subpage), 0)
      check('F-17 leaving a history subpage reaches the root top', [beforeRoot > 0, scrollY], [true, 0])
      history.forward()
      const reopened = await until(() => visible('.record-search input'), 'history Forward restores search')
      check('T08 History Forward preserves the search term', reopened.value, '벤치')
      check('F-17 History Forward enters the subpage at the top', scrollY, 0)
      button('기록으로').click()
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
    check('the bottom menu is hidden while the rest draft is open', !!tab('home'), false)
    visible('section[aria-label="세트 사이 휴식"] button[aria-label="설정으로"]').click()
    ;(await until(() => button('버리기'), 'leaving protects the rest draft')).click()
    await tap('home')
    await until(() => selectedTab() === 'home' && startButton(), 'Home after draft discard')
    check('F-59 Home opens at the top after the draft is discarded', scrollY, 0)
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
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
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
  check('F-59 warm Home keeps its content while it refreshes once', [count(overview, 'GET', unchangedFrom), count(closed, 'GET', unchangedFrom)], [1, 1])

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

async function pageFades() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fades = () => document.getAnimations().filter(animation => animation.id === 'screen-arrival')
  const nav = () => visible('nav[aria-label="기본 탐색"]')
  const bounds = node => ['x', 'y', 'width', 'height'].map(key => node.getBoundingClientRect()[key])
  const click = async label => (await until(() => button(label), label)).click()
  const openTab = name => () => tap(name)
  const scene = () => {
    if (visible('form[aria-label="루틴 생성"]')) return 'create'
    if (visible('form[aria-label="루틴 편집"]')) return 'edit'
    if (visible('section[aria-label="루틴 상세"]')) return 'routine-detail'
    if (visible('main h1')?.textContent === '운동 기록 상세') return 'record-detail'
    if (visible('section[aria-label="세트 사이 휴식"]')) return 'rest'
    return selectedTab()
  }
  const fullOpacity = node => {
    for (let current = node; current; current = current.parentElement) {
      if (Number(getComputedStyle(current).opacity) !== 1) return false
    }
    return true
  }
  const noFade = async (name, action) => {
    let animated = false
    let id = requestAnimationFrame(function sample() {
      animated ||= fades().length > 0
      id = requestAnimationFrame(sample)
    })
    try { await action(); await flush(); check(name, animated || fades().length > 0, false) }
    finally { cancelAnimationFrame(id) }
  }
  let nativeCaptures = 0
  const trace = []
  const animateElement = Element.prototype.animate
  const cancelAnimation = Animation.prototype.cancel
  Element.prototype.animate = function (...args) {
    const animation = animateElement.apply(this, args)
    if (args[1]?.duration === 220) trace.push(['start', scene(), this.tagName, performance.now()])
    return animation
  }
  Animation.prototype.cancel = function () {
    if (this.id === 'screen-arrival') trace.push(['cancel', scene(), performance.now(), new Error().stack])
    return cancelAnimation.call(this)
  }
  const startViewTransition = document.startViewTransition?.bind(document)
  if (startViewTransition) document.startViewTransition = (...args) => {
    nativeCaptures++
    return startViewTransition(...args)
  }

  async function transition(name, action, destination, { native = false, inspect = false } = {}) {
    await until(() => !fades().length, 'previous fade finished')
    const fixed = nav(), box = fixed && bounds(fixed)
    const source = scene(), sourceScroll = scrollY
    const snapshot = () => {
      const current = scene()
      return { scene: current, animated: fades().length > 0, scroll: scrollY,
        settingsReady: current !== 'settings' || !!visible('section[aria-label="설정"]')?.innerText.includes('0대') }
    }
    const frames = [snapshot()]
    let frameId = requestAnimationFrame(function sample() {
      frames.push(snapshot())
      frameId = requestAnimationFrame(sample)
    })
    try {
      await action()
      await until(() => scene() === destination, name)
      if (reduced || native) {
        await flush()
        check(name + ' uses immediate live navigation', frames.every(frame => !frame.animated) && !fades().length, true)
      } else {
        const running = await until(() => {
          const animations = fades()
          return animations.length > 0 && animations
        }, name + ' visible body animation')
        check(name + ' animates opacity for 220ms', running.every(animation => {
          const { duration, delay } = animation.effect.getTiming()
          return duration === 220 && delay === 0 &&
            animation.effect.getKeyframes().map(frame => frame.opacity).join() === '0.45,1'
        }), true)
        const footer = visible('form[aria-label="루틴 생성"] > footer, form[aria-label="루틴 편집"] > footer')
        check(name + ' keeps the real fixed footer opaque', footer ? [getComputedStyle(footer).position, fullOpacity(footer)] : ['fixed', true], ['fixed', true])
        if (fixed && nav()) {
          const selected = fixed.querySelector('[aria-current="page"]')
          const rect = selected.getBoundingClientRect()
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
          check(name + ' keeps the tab bar live and fully opaque',
            [nav() === fixed, bounds(fixed), fullOpacity(fixed), hit?.closest('button') === selected], [true, box, true, true])
        }
        if (inspect) {
          const body = running.map(animation => animation.effect.target)
            .filter(node => node.getBoundingClientRect().height > 40)
          check(name + ' has an animated visible content region', body.length > 0, true)
          const target = body[0]
          running.forEach(animation => animation.pause())
          const sampled = []
          for (const time of [0, 60, 120, 200]) {
            running.forEach(animation => { animation.currentTime = time })
            await frame()
            sampled.push(Number(getComputedStyle(target).opacity))
          }
          check(name + ' is perceptible from the first frame and reaches full opacity smoothly',
            [sampled[0] >= .44 && sampled[0] <= .46, sampled[1] > sampled[0], sampled[2] > sampled[1], sampled[3] > sampled[2]], [true, true, true, true])
          running.forEach(animation => animation.finish())
        }
        await until(() => !fades().length, name + ' settled')
      }
      check(name + ' never paints another page between its source and destination',
        [...new Set(frames.map(frame => frame.scene))].every(value => value === source || value === destination), true)
      check(name + ' animates only the committed destination', frames.every(frame => !frame.animated || frame.scene === destination), true)
      if (native) {
        check(name + ' retains the source scroll until the destination renders', frames.every(frame => frame.scene !== source || frame.scroll === sourceScroll), true)
        check(name + ' retains the complete settings summary on history traversal', frames.every(frame => frame.settingsReady), true)
      }
    } catch (error) { throw Error(error.message + '\n' + JSON.stringify(trace.slice(-8))) }
    finally { cancelAnimationFrame(frameId) }
  }

  await until(startButton, 'first Home ready')
  check('initial render skips motion', fades().length, 0)
  await transition('Routines tab', openTab('routines'), 'routines', { inspect: true })
  await transition('Routine creation', () => click('+ 새 루틴'), 'create', { inspect: true })
  await transition('Routine creation browser back', () => history.back(), 'routines', { native: true })
  await transition('Routine detail', () => click(`${routine.name} 상세`), 'routine-detail')
  await transition('Routine edit', () => click('편집'), 'edit')
  await transition('Routine edit back', () => click('루틴 상세로'), 'routine-detail')
  await transition('Routine detail back', () => click('루틴 목록으로'), 'routines')

  const reads = hold(closed)
  await transition('History tab with delayed records', async () => {
    await tap('history')
    await until(() => reads.length, 'history request starts')
    await noFade('history read keeps the existing page visible', flush)
    check('history stays on Routines until the response', selectedTab(), 'routines')
    release(closed)
  }, 'history')
  await transition('Record detail', async () => {
    const row = await until(() => visible('.recent-records [data-session-id]'), 'recent record')
    row.click()
  }, 'record-detail')
  check('record preview survives until its route is presented', count(`${startPath}/${fadeRecord.id}`), 1)
  await transition('Record detail browser back', () => history.back(), 'history', { native: true })
  await transition('Settings tab', openTab('settings'), 'settings')
  const openRest = async () => {
    const row = await until(() => [...nav().parentElement.querySelectorAll('main button')].find(node =>
      node.checkVisibility() && node.textContent.includes('세트 사이 휴식')), 'rest settings row')
    row.click()
  }
  await transition('Rest settings subpage', openRest, 'rest')
  await transition('Rest settings browser back', () => history.back(), 'settings', { native: true })
  await transition('Rest settings reentry', openRest, 'rest')
  await transition('Rest settings app back', () => click('설정으로'), 'settings')
  await transition('Home tab', openTab('home'), 'home')
  await noFade('same-tab refresh skips motion', openTab('home'))
  scrollTo(0, 120)
  await frame()
  const backRead = hold(devices)
  await transition('Browser back between tabs', () => history.back(), 'settings', { native: true })
  await until(() => backRead.length, 'history traversal revalidates the account summary')
  check('Settings keeps the verified account summary during slow History revalidation', visible('section[aria-label="설정"]')?.innerText.includes('0대'), true)
  release(devices)
  await flush()
  await transition('Browser forward between tabs', () => history.forward(), 'home', { native: true })

  const previous = history.state.overloadNavigation
  const pendingSettings = hold(devices)
  await tap('settings')
  await until(() => pendingSettings.length, 'settings request pending')
  check('unprepared tab preserves the source history', [scene(), history.state.overloadNavigation === previous], ['home', true])
  await tap('routines')
  await until(() => selectedTab() === 'routines', 'rapid transition through Routines')
  release(devices)
  await until(() => !fades().length, 'superseding animation settled')
  check('superseded data cannot reopen settings or add a History entry', [scene(), history.state.overloadNavigation.index - previous.index], ['routines', 1])
  await tap('settings')
  await tap('home')
  await until(() => selectedTab() === 'home' && !fades().length, 'latest rapid tab settles')
  await noFade('no preceding tab is shown after rapid navigation', flush)
  check('rapid navigation ends on Home', selectedTab(), 'home')
  check('navigation never uses native snapshot overlays', nativeCaptures, 0)
}

async function routineCreationMotion() {
  const click = async label => (await until(() => button(label), label)).click()
  const input = async (selector, value) => {
    const element = await until(() => visible(selector), selector)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const dialog = () => visible('dialog[open][data-message-tone="success"]')
  const sample = () => {
    const assign = dialog() && [...dialog().querySelectorAll('button')].find(node=>node.textContent.trim()==='배정하기')
    const css = assign && getComputedStyle(assign)
    return { time: performance.now(), scene: dialog() ? 'dialog' : visible('form[aria-label="주간 일정 편집"]') ? 'assignment' : visible('form[aria-label="루틴 생성"]') ? 'create' : 'list',
      dialogs: document.querySelectorAll('dialog[open][data-message-tone="success"]').length,
      assign: css && { disabled: assign.disabled, background: css.backgroundColor, color: css.color, opacity: css.opacity, filter: css.filter },
      fade: document.getAnimations().filter(a=>a.id==='screen-arrival').map(a=>({ duration: a.effect.getTiming().duration, easing: a.effect.getTiming().easing, opacity: getComputedStyle(a.effect.target).opacity })) }
  }
  await until(startButton, 'home ready')
  await tap('routines')
  await click('2번 프리셋 보기')
  await until(() => visible('[aria-label="2번 프리셋 보기"][aria-pressed="true"]'), 'second preset')
  await click('+ 새 루틴')
  await input('input[placeholder="나의 루틴"]', '모션 검수 루틴')
  await click('+ 웨이트 종목 추가')
  ;(await until(() => visible('[aria-label="표준 운동 목록"] button'), 'weight choice')).click()
  await click('설정 중량'); await click('직접 입력')
  await input('dialog[open] input', '20'); await click('확인')
  await until(() => !visible('dialog[open]'), 'weight confirmation closed')
  const protectionReads = hold(protection)
  const frames = []
  let frameId = requestAnimationFrame(function record() { frames.push(sample()); frameId = requestAnimationFrame(record) })
  try {
    await click('루틴 생성')
    await until(() => protectionReads.length && !visible('form[aria-label="루틴 생성"]'), 'saved routine awaiting protection read')
    await flush()
    check('B-02 holds the initial offer until its revalidation settles', !dialog(), true)
    release(protection)
    await until(() => dialog() && button('배정하기'), 'complete creation offer')
    await flush()
    const openFrames = frames.filter(f=>f.scene==='dialog')
    check('B-02 one dialog and enabled assignment on every displayed frame', openFrames.length > 0 && openFrames.every(f=>f.dialogs===1 && f.assign && !f.assign.disabled), true)
    check('B-02 assignment style stable across the first frames', new Set(openFrames.map(f=>JSON.stringify(f.assign))).size, 1)
    check('B-02 actual creation requested once', count(routines,'POST'), 1)
    const begin = frames.length
    await click('배정하기')
    await until(() => visible('form[aria-label="주간 일정 편집"]'), 'assignment editor')
    await until(() => !document.getAnimations().some(a=>a.id==='screen-arrival'), 'assignment fade settled')
    await flush()
    const transition = frames.slice(begin)
    check('B-05 assignment directly follows dialog without a list frame', transition.every(f=>f.scene==='dialog'||f.scene==='assignment'), true)
    check('B-05 assignment fades with Phase D timing', transition.some(f=>f.scene==='assignment'&&f.fade.some(a=>a.duration===220&&a.easing==='ease-out')), true)
    check('B-05 assignment preserves the viewed preset', visible('[data-dropdown-label="편집할 주간 일정"]').dataset.value, alternatePreset)
    const weekday = visible('[data-dropdown-label="월요일 루틴"]')
    weekday.click()
    await until(() => visible('[role="listbox"] [role="option"]'), 'assignment candidates')
    check('B-05 newly saved routine is the first candidate after rest', [...document.querySelectorAll('[role="listbox"] [role="option"]')].some(node=>node.textContent.includes('새 루틴 · 모션 검수 루틴')), true)
    weekday.click()
    measurements.routineCreationMotion = frames
  } finally { cancelAnimationFrame(frameId); release(protection) }
}

async function deloadRoutineMotion() {
  await until(() => visible('section[aria-label="디로딩 홈"]'), 'deload home')
  await tap('routines')
  await until(() => visible('section[aria-label="디로딩 루틴"]'), 'deload routines')
  await until(() => !document.getAnimations().some(a=>a.id==='screen-arrival'), 'tab fade settled')
  const frames = []
  const sample = () => ({ scene: visible('form[aria-label="루틴 생성"]') ? 'create' : visible('section[aria-label="디로딩 루틴"]') ? 'list' : 'other',
    fade: document.getAnimations().filter(a=>a.id==='screen-arrival').map(a=>({duration:a.effect.getTiming().duration, easing:a.effect.getTiming().easing, opacity:getComputedStyle(a.effect.target).opacity})) })
  let frameId = requestAnimationFrame(function record() { frames.push(sample()); frameId = requestAnimationFrame(record) })
  try {
    ;(await until(() => button('+ 새 루틴'), 'deload new routine')).click()
    await until(() => visible('form[aria-label="루틴 생성"]'), 'deload routine creation')
    await until(() => !document.getAnimations().some(a=>a.id==='screen-arrival'), 'creation fade settled')
    await flush()
    check('deload new routine uses the shared 220ms fade', frames.some(f=>f.scene==='create'&&f.fade.some(a=>a.duration===220&&a.easing==='ease-out')),true)
    check('deload creation paints only source and destination',frames.every(f=>f.scene==='create'||f.scene==='list'),true)
    ;(await until(() => button('루틴 목록으로'), 'back to deload routines')).click()
    await until(() => visible('section[aria-label="디로딩 루틴"]'), 'deload list restored')
    await until(() => !document.getAnimations().some(a=>a.id==='screen-arrival'), 'return fade settled')
    check('deload routine return keeps the deload theme', document.querySelector('.app-shell').dataset.theme, 'deload')
    measurements.deloadRoutineMotion = frames
  } finally { cancelAnimationFrame(frameId) }
}

async function deloadScreens() {
  const choose = async label => (await until(() => button(label), label)).click()
  const openDetail = async () => (await until(() => visible('button[aria-label^="디로딩 상세"]:not(:disabled)'), 'deload header')).click()
  const eligiblePath = deloadRoot + '/eligibility'
  await until(() => visible('button[aria-label^="디로딩 상세"]')?.textContent.includes('누적 0주'), 'initial gauge')
  const slow = hold(eligiblePath)
  await openDetail()
  await until(() => slow.length, 'eligibility in flight')
  await flush()
  check('deload detail retains Home until eligibility arrives', [!!visible('section[aria-label="홈"]'), !!visible('section[aria-label="디로딩 상세"]')], [true, false])
  release(eligiblePath)
  await until(() => document.body.innerText.includes('최근 일반 운동 기록이 없어요.'), 'eligibility reasons')
  await choose('디로딩 분석')
  await until(() => visible('[role="switch"]')?.getAttribute('aria-checked') === 'false', 'analysis off')
  deloadEligible = true
  await choose('디로딩 분석')
  await until(() => visible('[role="switch"]')?.getAttribute('aria-checked') === 'true', 'analysis on')
  check('analysis writes use the confirmed version and fixed zone', requests.filter(r => r.path.endsWith('deload-analysis/settings')).map(r =>
    [r.body.expectedVersion, r.body.enabled, r.body.timeZone]), [['0', false, 'Asia/Seoul'], ['1', true, 'Asia/Seoul']])
  await choose('홈으로')
  await until(() => !visible('section[aria-label="디로딩 상세"]'), 'closed detail')
  await openDetail()
  await choose('디로딩 시작 계획')
  const sourcePicker = await until(() => visible('[data-dropdown-label="주간 루틴 일정 선택"]'), 'source preset picker')
  sourcePicker.click()
  const sourceOption = await until(() => visible('[role="option"][data-value="' + alternatePreset + '"]'), 'source preset option')
  sourceOption.click()
  await until(() => visible('[data-dropdown-label="주간 루틴 일정 선택"]')?.textContent.includes('순환 제외 검수 일정'), 'prepared alternate preset')
  await choose('주 3일 운동 펼치기')
  await choose('균등 분배')
  await choose('이 일정으로 미리보기')
  await until(() => document.body.innerText.includes('원본 루틴') && document.body.innerText.includes('60kg · 3세트') && document.body.innerText.includes('50kg · 2세트'), 'server comparison')
  const previewBody = requests.find(r => r.path === deloadRoot + '/preview').body
  check('comparison renders the server-selected split and supports an excluded source preset', [previewBody.split, previewBody.presetId], ['EQUAL', alternatePreset])
  const old = { ...scope, request: start, requestJson: JSON.stringify(start) }
  await store.prepareStart(scope, old.request)
  await choose('디로딩 시작')
  await until(() => document.body.innerText.includes('아직 저장하지 않은 운동을 먼저'), 'pending workout blocker')
  check('local fixed START protects the period transition', count(deloadRoot, 'POST'), 0)
  await store.rejectStart(scope, old.requestJson)
  await choose('디로딩 시작')
  await until(() => document.body.innerText.includes('새 미리보기를 확인'), 'stale token')
  await choose('최신 계획 다시 선택')
  await choose('이 일정으로 미리보기')
  await choose('디로딩 시작')
  await choose('다시 확인')
  await until(() => visible('[aria-label="디로딩 진행 현황"]'), 'confirmed active period')
  await choose('홈으로')
  await until(() => visible('section[aria-label="디로딩 홈"]') && button('보기 전환') && button('운동 시작'), 'active period home ready for workout')
  const starts = requests.filter(r => r.path === deloadRoot && r.method === 'POST').map(r => r.body)
  check('start retry keeps the exact fixed request and stale preview requires a fresh ID', [starts.length, starts[0].requestId !== starts[1].requestId, JSON.stringify(starts[1]) === JSON.stringify(starts[2])], [3, true, true])
  check('exercise start is on Home and period termination stays in the detail',
    [!!button('운동 시작'), !!button('완료하기'), !!button('디로딩 취소')], [true, false, false])
  await choose('보기 전환')
  await until(() => visible('section[aria-label="홈"]'), 'general view ready')
  check('general view keeps the original plan and blocks START', [!!visible('section[aria-label="홈"]'), !!startButton()], [true, false])
  await tap('routines')
  await until(() => visible('button') && document.body.innerText.includes('일반 보기에서는 루틴과 운동 기록을 조회만 할 수 있어요.'), 'read-only original routines')
  check('ordinary routine and schedule writes are disabled', ['+ 새 루틴', '주간 일정 편집'].map(label =>
    !button(label)), [true, true])
  await tap('home')
  await choose('보기 전환')
  await choose('오늘만 다른 루틴 선택')
  const temporaryChoice = await until(() => [...document.querySelectorAll('[aria-label="선택할 루틴"] button')].find(node =>
    node.checkVisibility() && node.querySelector('strong')?.textContent === '임시 하체'), 'shared temporary chooser row')
  const temporaryId = deloadPeriod.routines.find(value => value.content.label === '임시 하체').id
  temporaryChoice.click()
  await until(() => visible('[aria-label="디로딩 홈"] [aria-label="오늘의 루틴"]')?.textContent.includes('임시 하체'), 'today assignment published')
  check('today selection writes only today without moving the other date',
    [requests.find(r => r.path.endsWith('/schedule') && r.method === 'PUT').body.assignments,
      deloadPeriod.plans.find(plan => plan.plannedDate === datesFrom(deloadToday())[1])?.routineId],
    [[{ date: deloadToday(), routineId: temporaryId }], temporaryId])
  if (collapsed()) await tap('routines')
  await tap('routines')
  await until(() => visible('section[aria-label="디로딩 루틴"]'), 'temporary list')
  await choose('임시 하체 상세')
  await choose('편집')
  const input = await until(() => visible('input[placeholder="나의 루틴"]'), 'temporary editor')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '편집한 루틴')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await choose('변경 사항 저장')
  await until(() => document.body.innerText.includes('편집한 루틴') && !visible('input[placeholder="나의 루틴"]'), 'temporary edit published')
  const edit = requests.find(r => r.method === 'PUT' && r.path.endsWith('/routines/' + temporaryId))
  check('temporary edit preserves weights and cadence, drops retired BPM, and omits official approval fields',
    [edit.body.name, edit.body.weightPlacements[0].initialWeightKg, edit.body.cardioPlacements[0].plan.inclinePercent,
      edit.body.cardioPlacements[0].plan.heartRateBpm, edit.body.cardioPlacements[0].plan.cadence, Object.hasOwn(edit.body, 'weightApprovals')],
    ['편집한 루틴', '50', '0', null, { min: 125, max: null }, false])
  await choose('이전으로')
  await choose('주간 일정 편집')
  const dates = await until(() => {
    const displayed = [...document.querySelectorAll('form[aria-label="주간 일정 편집"] [data-dropdown-label$="요일 루틴"]')]
      .filter(node => node.checkVisibility())
    return displayed.length >= 4 ? displayed : null
  }, 'date assignment selectors')
  dates[3].click()
  const addDate = await until(() => visible('[role="option"][data-value="' + temporaryId + '"]'), 'routine for the empty date')
  addDate.click()
  await choose('일정 저장')
  await choose('저장')
  await until(() => !visible('form[aria-label="주간 일정 편집"]'), 'date assignment returned to list')
  check('the date editor can assign the same routine to an empty date',
    requests.filter(request => request.path.endsWith('/schedule')).at(-1).body.assignments,
    [{ date: datesFrom(deloadToday())[3], routineId: temporaryId }])
  await choose('편집한 루틴 상세')
  await choose('루틴 삭제')
  await choose('삭제')
  await until(() => visible('section[aria-label="디로딩 루틴"]') && !document.body.innerText.includes('편집한 루틴'), 'deleted routine leaves the active period')
  check('only the temporary routine and its assignments were deleted',
    [deloadPeriod.routines.some(value => value.id === temporaryId), deloadPeriod.plans.some(plan => plan.routineId === temporaryId),
      deloadPeriod.status, requests.filter(r => r.method === 'DELETE').every(r => r.path.includes('/routines/'))], [false, false, 'ACTIVE', true])
  await tap('home')
  await openDetail()
  await choose('운동 방식 다시 선택')
  await choose('이 일정으로 미리보기')
  await choose('변경 적용')
  await until(() => deloadPeriod.currentMethod === 'REST', 'rest period published')
  const restWrite = requests.findLast(row => row.method === 'PUT' && row.path.endsWith('/method'))
  check('rest conversion uses period version and submits no invented plans',
    [deloadPeriod.currentMethod, deloadPeriod.plans.length, restWrite.body.dates], ['REST', 0, []])
  check('deload surfaces fit the selected Chromium viewport', document.documentElement.scrollWidth <= innerWidth, true)
  measurements.deloadViewport = [innerWidth, publicDeload ? 'public' : 'normal']
}

const workoutEntrance = { from: '32px 0px', to: '0px 0px', duration: 250, easing: 'cubic-bezier(.2, .7, .3, 1)' }

function observeWorkoutStart() {
  const starts = []
  const summaries = []
  const animate = Element.prototype.animate
  Element.prototype.animate = function (keyframes, options) {
    const animation = animate.call(this, keyframes, options)
    queueMicrotask(() => {
      const motions = animation.id === 'workout-start' ? starts : animation.id === 'workout-arrival' ? summaries : null
      motions?.push({
        from: keyframes[0].translate, to: keyframes.at(-1).translate, duration: options.duration, easing: options.easing,
      })
    })
    return animation
  }
  return { starts, summaries, restore: () => { Element.prototype.animate = animate } }
}

async function routineTabGuide() {
  const guide = () => document.querySelector('[data-guide-step]')
  await until(startButton, 'home before the routine guide')
  await until(() => guideRequests.length === 1, 'guide states read at sign-in')
  // The app has started this same download. Press the tab once it has arrived.
  await Promise.all([import('../../src/features/guides/RoutineExample.tsx'), import('../../src/features/guides/RecordsExample.tsx')])
  await flush()
  await tap('routines')
  check('the routine guide opens while its own read is still waiting', (await until(guide, 'routine guide')).dataset.guideStep, '1')
  check('the routine list stays under the guide', selectedTab(), 'routines')
  ;(await until(() => document.querySelector('[data-guide-skip]'), 'skip button')).click()
  await until(() => !guide(), 'routine guide closed')
  await until(() => guideRequests.length === 3, 'closed guide saved')
  check('closing it is saved once', [...guideRequests], ['GET', 'GET', 'routine SKIPPED AUTO'])
  await tap('home')
  await until(() => selectedTab() === 'home', 'home after the guide')
  await tap('routines')
  await until(() => selectedTab() === 'routines', 'routines again')
  await flush()
  check('it does not open again', guide(), null)
  await tap('history')
  await until(() => selectedTab() === 'history', 'records tab')
  await flush()
  check('a guide just closed on another device stays closed', [guideRequests.at(-1), !!guide()], ['GET', false])
}

async function generalWorkoutArrival() {
  const { starts, restore } = observeWorkoutStart()
  try {
    ;(await until(startButton, 'general home workout start')).click()
    await until(() => visible('[data-workout-frame]'), 'general workout opened')
    check('general home START enters from the right', starts, [workoutEntrance, workoutEntrance])
    check('general workout START is sent once', count(startPath, 'POST'), 1)
    check('the new workout has no horizontal overflow', document.documentElement.scrollWidth <= innerWidth, true)
  } finally { restore() }
}

async function deloadPerformances() {
  const { starts, summaries, restore } = observeWorkoutStart()
  const choose = async label => (await until(() => {
    const root = Array.from(document.querySelectorAll('dialog[open]')).at(-1) ?? document
    return [...root.querySelectorAll('button')].find(node => node.checkVisibility() && !node.disabled
      && (node.textContent.trim() === label || node.ariaLabel === label))
  }, label)).click()
  const openDetail = async () => (await until(() => visible('button[aria-label^="디로딩 상세"]:not(:disabled)'), 'period header')).click()
  const goHome = async () => (await until(() => [...document.querySelectorAll('main button')].find(node =>
    node.checkVisibility() && !node.disabled && node.textContent.trim().endsWith('홈')), 'workout Home')).click()
  const has = text => document.body.innerText.includes(text)
  const navigateTab = async name => {
    if (selectedTab() === name) return
    if (collapsed()) await tap(name)
    if (selectedTab() !== name) await tap(name)
    await until(() => selectedTab() === name, name + ' selected')
  }
  const endHistory = async () => {
    await navigateTab('history')
    const all = await until(() => [...document.querySelectorAll('button')].find(node =>
      node.checkVisibility() && !node.disabled && /^(기간 이력|전체 보기)/.test(node.textContent.trim())), 'history feed')
    all.click()
    await until(() => visible('section.record-feed[aria-label="전체 운동 이력"]'), 'common history feed')
  }
  if (publicDeload) {
    await until(() => auth.getSnapshot().publicDemoDeviceId === DEVICE, 'verified public login')
    await until(() => has('다른 사용자가 운동 체험 중'), 'shared active editor')
    check('public login cannot resume, take over or force-end another login', [!!button('운동 이어가기'), !!button('편집권 가져오기'), !!button('무수행 회차 정리')], [false, false, false])
    active = null
    const refresh = await until(() => button('새로고침'), 'shared editor refresh')
    refresh.click()
    await choose('계속하기')
    await until(() => !document.querySelector('dialog[open]'), 'advice closed')
    check('the eighth-day prompt keeps the active period and only appears once', has('권장 디로딩 기간이 지났어요'), false)
  }
  await choose('운동 시작')
  await until(() => has('DELOAD') && button('준비운동 완료'), 'common workout view')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  check('home START enters from the right like the next exercise', starts, reduced ? [] : [workoutEntrance, workoutEntrance])
  check('workout entrance does not introduce horizontal scrolling', document.documentElement.scrollWidth <= innerWidth, true)
  const started = requests.find(row => row.path === startPath + '/deload')
  const minimum = publicDeload ? DEVICE : active.editorDeviceId
  check('exercise START preserves the plan version, zoned date and the current editor',
    [started.body.planId, started.body.expectedPlanVersion, started.body.startedTimeZone, started.body.editorDeviceId, Object.hasOwn(started.body, 'routineId')],
    [deloadPeriod.plans[0].id, '0', 'Asia/Seoul', minimum, false])
  check('the shared warmup uses the sealed deload weight', has('50kg'), true)
  if (publicDeload) await until(() => has('데모 이용 시간이 5분 이내에 종료돼요.'), 'non-modal DEMO expiry warning')
  await goHome()
  await choose('운동 이어가기')
  await until(() => has('DELOAD') && button('준비운동 완료'), 'same session reopened')
  check('workout resume does not replay the entrance', starts.length, reduced ? 0 : 2)
  check('resuming does not issue a second workout START', count(startPath + '/deload', 'POST'), 1)
  if (location.pathname === '/deload-perform-summary') {
    await choose('종료')
    await until(() => document.querySelector('dialog[open]'), 'exercise finish confirmation')
    await choose('운동 종료')
    await until(() => visible('[data-workout-summary-arrival]'), 'confirmed workout summary')
    check('workout FINISH summary enters from the right like START', summaries, reduced ? [] : [workoutEntrance, workoutEntrance])
    check('summary entrance does not produce horizontal overflow', document.documentElement.scrollWidth <= innerWidth, true)
    check('exercise FINISH is sent once', requests.filter(row => row.path.endsWith('/finish')).length, 1)
    await until(() => !document.querySelector('[data-workout-arriving]'), 'summary slide cleanup')
    restore()
    return
  }
  restore()
  if (location.pathname === '/deload-perform-arrival') return
  if (publicDeload) {
    await goHome()
    await openDetail()
    await until(() => has('진행 중인 운동을 먼저 종료해 주세요'), 'active session protection')
    check('public login cannot cancel a period with its own active workout', !!button('디로딩 취소'), false)
    await choose('홈으로')
    await choose('운동 이어가기')
    await choose('종료')
    await until(() => document.querySelector('dialog[open]'), 'empty workout finish confirmation')
    await frame()
    await choose('운동 종료')
    await until(() => requests.some(row => row.path.endsWith('/finish')), 'empty workout finished by its editor')
    const emptyFinish = requests.find(row => row.path.endsWith('/finish'))
    check('public empty finish preserves its editor and has no performed sets',
      [emptyFinish.body.editorDeviceId, emptyFinish.body.snapshot.performedSets.length, count(startPath + '/deload', 'POST'),
        requests.some(row => row.path.endsWith('/takeover'))], [DEVICE, 0, 1, false])
    await choose('홈으로 돌아가기')
    await openDetail()
    await until(() => button('디로딩 취소'), 'idle period can be cancelled')
    await choose('디로딩 취소')
    await until(() => document.querySelector('dialog[open]'), 'period cancellation confirmation')
    await choose('디로딩 취소')
    await choose('다시 확인')
    await until(startButton, 'general training returns immediately after cancellation')
    const ends = requests.filter(row => row.path.endsWith('/cancel'))
    check('cancellation retries the exact request and preserves the prior analysis epoch',
      [ends.length, JSON.stringify(ends[0].body) === JSON.stringify(ends[1].body), deloadAnalysis.version, !!visible('[aria-label="디로딩 홈"]')],
      [2, true, '0', false])
  } else {
    await choose('준비운동 완료')
    await choose('운동 시작하기')
    const completeFirst = await until(() => visible('button[data-click-action$=":complete:1"]:not(:disabled)'), 'first weight set')
    completeFirst.click()
    await until(() => [...requests].reverse().find(row => row.path.endsWith('/snapshot') && row.body.snapshot.performedSets.length), 'weight SNAPSHOT')
    await choose('휴식 종료')
    await choose('다음 운동 · 러닝머신')
    await choose('운동 시작하기')
    await until(() => button('일시정지'), 'cardio timer running')
    await new Promise(resolve => setTimeout(resolve, 1100))
    await choose('유산소 완료')
    await choose('유산소 기록 확정')
    await until(() => requests.some(row => row.path.endsWith('/snapshot') && row.body.snapshot.cardioResults.length), 'cardio SNAPSHOT')
    await choose('종료')
    await choose('운동 종료')
    await until(() => has('운동 기록 요약') && has('DELOAD'), 'common deload finish summary')
    check('deload summary renders neutral facts in the common card', [
      !!visible('[data-state="deload"]'), has('기준 미달'), has('세트 목표 미달'), has('계획 세트 미수행'), has('운동을 이어가지 못할 수 있어요'),
    ], [true, false, false, false, false])
    const finish = requests.find(row => row.path.endsWith('/finish'))
    const ended = [...finishedDeloadSessions.values()].at(-1)
    let storage = null
    const late = new OfflineAccess(store, { getItem: () => storage, setItem: (_key, value) => { storage = value } })
    late.scope(scope)
    let rejected = false
    try {
      await late.grant({ ...scope, sessionId: ended.id, editorDeviceId: ended.editorDeviceId, writerEpoch: ended.writerEpoch }, () => true)
    } catch (error) {
      if (error.name !== 'LocalWriteBlocked') throw error
      rejected = true
    }
    check('the real IndexedDB cancels a late admission after FINISH without opening a fence',
      [rejected, JSON.parse(storage)?.allowed ?? false, await late.source()], [true, false, null])
    check('partial mixed FINISH retains actual sets and excludes approval and benchmarks', [
      finish.body.snapshot.performedSets[0]?.weightKg, finish.body.snapshot.performedSets[0]?.weightContext.kind,
      finish.body.snapshot.cardioResults[0]?.result?.activeMs > 0, finish.body.snapshot.approvalRequests.length,
      requests.some(row => /\/benchmarks$|\/weight-review$|\/recent-(cardio|performance)\/lookup$/.test(row.path))],
    ['50', 'TODAY_ONLY', true, 0, false])
    await choose('홈으로 돌아가기')
    await openDetail()
    check('recorded activity suppresses the period cancellation action', !!button('디로딩 취소'), false)
    await choose('디로딩 완료')
    await choose('완료')
    await choose('다시 확인')
    await until(() => has('디로딩이 완료되었어요.'), 'completed day protection')
    check('same-day completion keeps protection and refreshes the analysis', [!!startButton(), deloadAnalysis.version], [false, '1'])
    await choose('홈으로')
    await until(() => !visible('section[aria-label="디로딩 상세"]'), 'closed period detail')
    await navigateTab('history')
    await choose('운동 현황')
    await until(() => visible('[data-activity-point] rect[data-value]'), 'unshaded common graph with server bars')
    check('deload activity uses the common graph without fixed bands', [!!visible('[data-deload-band]'), !!visible('[data-activity-point] rect[data-value]')], [false, true])
    await choose('기록으로')
    await endHistory()
    const record = await until(() => visible('.record-feed [data-session-id]'), 'saved deload session card')
    check('common history reuses the mixed deload session card', ['디로딩', '웨이트 1종목', '유산소 1종목'].map(text => record.textContent.includes(text)), [true, true, true])
    await choose('달력 열기')
    await until(() => visible('.record-calendar [data-deload-day] [aria-label="디로딩"]'), 'calendar marks the actual period')
    // Closing the calendar steps back in history, which would undo a tab opened in the same instant.
    const stepped = new Promise(resolve => addEventListener('popstate', resolve, { once: true }))
    await choose('닫기')
    await stepped
    await choose('기록으로')
    await navigateTab('home')
    await openDetail()
    await choose('일반 모드로 복귀')
    await until(() => !visible('section[aria-label="디로딩 상세"]') && has('오늘은 쉬어가는 날'), 'same-day normal rest')
    await openDetail()
    await until(() => has('완료 당일에는 새 디로딩을 시작할 수 없어요.'), 'same-day general mode still blocks a new deload')
    await choose('홈으로')
    await until(() => !visible('section[aria-label="디로딩 상세"]') && has('오늘은 쉬어가는 날'), 'same-day normal rest')
    check('manual return restores the rest recommendation and allows an explicit routine choice', [
      document.querySelector('.app-shell')?.dataset.theme, !!startButton(), !!button('오늘만 다른 루틴 선택'),
      requests.filter(row => row.path.endsWith('/return-to-general')).map(row => row.body.dataGeneration),
    ], ['normal', false, true, [scope.dataGeneration]])
    deloadPeriod = null
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await until(startButton, 'server returned to ordinary training')
    check('return uses the unchanged active general preset', has(routine.name), true)
    const overdue = periodFixture(addDays(deloadToday(), -10), { id: '81000000-1111-4222-8333-000000000099',
      currentMethod: 'REST', currentSplit: 'REST', plans: [] })
    deloadPeriod = overdue
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await until(() => visible('[aria-label="디로딩 홈"]') && has('오늘 배정된 루틴이 없어요.'), 'overdue active kept until the server closes it')
    check('the calendar deadline alone does not unlock general training', !!startButton(), false)
    terminalDeload = { ...overdue, status: 'COMPLETED', closedDate: overdue.maximumEndDate,
      closedAt: new Date().toISOString(), endReason: 'AUTOMATIC_COMPLETION' }
    deloadPeriod = null
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await until(startButton, 'automatic closure restores ordinary training')
    deloadPeriod = periodFixture(deloadToday(), { id: '81000000-1111-4222-8333-000000000098' })
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await until(() => visible('[aria-label="디로딩 홈"]'), 'later deload restores deload history')
    await endHistory()
    await choose('달력 열기')
    await until(() => visible('.record-calendar [data-deload-day]'), 'rest period is visible in the calendar')
    if (overdue.maximumEndDate.slice(0, 7) !== deloadToday().slice(0, 7)) await choose('달력 이전 달')
    const restEnd = await until(() => visible('.record-calendar button[aria-label="' + overdue.maximumEndDate + '"] [aria-label="디로딩"]'), 'automatic rest end boundary')
    check('automatic full rest remains visible without creating performed records', !!restEnd && !requests.some(row => row.path.includes(overdue.id) && row.method === 'POST'), true)
  }
  measurements.deloadPerform = [innerWidth, publicDeload ? 'public' : 'normal']
  check('workout and period surfaces fit the selected viewport', document.documentElement.scrollWidth <= innerWidth, true)
}

async function deloadTransitionPublication() {
  const deloadHome = () => visible('[aria-label="디로딩 홈"]')
  const generalHome = () => visible('section[aria-label="홈"]')
  const recent = () => visible('[aria-label="최근 운동"]')
  const recentText = () => recent()?.innerText ?? ''
  const periodControls = () => visible('[aria-label="조회 기간"]')
  const previous = () => periodControls()?.querySelector('[aria-label="이전 기간"]')
  const select = async label => (await until(() => button(label), label)).click()
  const toTab = async name => { await tap(name); await until(() => selectedTab() === name, name + ' selected') }
  const changePeriod = async next => {
    const from = requests.length
    deloadPeriod = next
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await until(() => count(protection, 'GET', from), 'current period revalidation')
    await flush()
  }

  await until(() => startButton() && recentText().includes('디로딩 표본 1'), 'unrestricted ordinary home')
  check('W05-03 ordinary home retains the unscoped query',
    [...new Set(requests.filter(row => row.path === closed && row.query.includes('RECENT_PERFORMED')).map(row => row.query))],
    ['view=RECENT_PERFORMED&limit=3'])
  await toTab('settings')
  const period = periodFixture(deloadToday())
  const sessionPath = startPath + '/deload/' + period.id
  const firstRead = hold(sessionPath)
  await changePeriod(period)
  await tap('home')
  await until(() => firstRead.length, 'cold period sessions pending')
  await flush()
  check('W05-01 holds Settings and the selected tab during a cold Home read', [selectedTab(), !!deloadHome(), !!recent()], ['settings', false, false])
  release(sessionPath, 'GET', response({ code: 'SERVICE_UNAVAILABLE' }, 503))
  await until(() => document.body.innerText.includes('디로딩 최근 운동을 불러오지 못했어요'), 'home opening error')
  check('W05-01 a failed first read preserves Settings', [selectedTab(), !!deloadHome()], ['settings', false])
  const secondRead = hold(sessionPath)
  await tap('home')
  await until(() => secondRead.length, 'home retry started')
  await tap('routines')
  await until(() => selectedTab() === 'routines', 'newer tap wins')
  release(sessionPath)
  await flush()
  check('W05-01 a late response cannot publish Home after a newer tab request', [selectedTab(), !!deloadHome()], ['routines', false])
  await toTab('home')
  check('W05-01 the first Home frame has the verified empty recent list',
    [!!deloadHome(), recent()?.getAttribute('aria-busy'), recentText().includes('아직 운동 기록이 없어요')], [true, 'false', true])
  const warmCount = count(sessionPath)
  await toTab('settings')
  await toTab('home')
  check('W05-01 a warm Home reuses the exact period session response', [count(sessionPath) - warmCount, recent()?.getAttribute('aria-busy')], [0, 'false'])

  await select('보기 전환')
  await until(generalHome, 'general view published')
  check('W05-03 the three recent general rows are shown in server order',
    [...recentText().matchAll(/일반 표본 (\d)/g)].map(match => match[1]), ['1', '2', '3'])
  check('W05-03 general viewing sends GENERAL before the limit and preserves write protection',
    [requests.filter(row => row.path === closed && row.query.includes('sessionScope=GENERAL') && row.query.includes('RECENT_PERFORMED')).length,
      requests.some(row => row.path === closed && ['view=RECENT_PERFORMED','sessionScope=GENERAL','limit=3'].every(term => row.query.includes(term))),
      !!startButton()], [1, true, false])
  await select('보기 전환')
  await until(deloadHome, 'deload view restored')
  check('W05-03 returning to deload never uses the general rows', [recentText().includes('일반 표본'), recentText().includes('아직 운동 기록이 없어요')], [false, true])
  await select('보기 전환')
  await until(generalHome, 'cached general view restored')
  check('W05-03 same-context general view is reused', requests.filter(row => row.path === closed && row.query.includes('sessionScope=GENERAL') && row.query.includes('RECENT_PERFORMED')).length, 1)
  generalRecentCount = 0
  const generalRead = hold(closed)
  await tap('home')
  await until(() => generalRead.some(read => !read.signal?.aborted), 'general recent refresh')
  check('W05-03 refresh retains the verified general list during its read', recentText().includes('일반 표본 1'), true)
  release(closed)
  await until(() => recentText().includes('아직 운동 기록이 없어요'), 'empty general response')
  await select('보기 전환')
  await until(deloadHome, 'return to deload after general refresh')

  await toTab('history')
  const datesReply = response({ ...scope, dates: [addDays(deloadToday(), -40), deloadToday()] })
  const coldDates = hold(performedDates)
  await select('운동 현황')
  await until(() => coldDates.length, 'initial activity dates pending')
  await flush()
  check('W05-02 the record root stays visible until activity dates arrive',
    [selectedTab(), !!button('운동 현황'), !!periodControls()], ['history', true, false])
  release(performedDates, 'GET', response({ code: 'SERVICE_UNAVAILABLE' }, 503))
  await until(() => document.body.innerText.includes('디로딩 운동 날짜를 불러오지 못했어요'), 'activity opening error')
  check('W05-02 a failed first read keeps the record root', [!!button('운동 현황'), !!periodControls()], [true, false])
  const lateDates = hold(performedDates)
  await select('운동 현황')
  await until(() => lateDates.length, 'date retry pending')
  await toTab('settings')
  release(performedDates, 'GET', datesReply.clone())
  await flush()
  check('W05-02 leaving Records aborts its pending destination', [selectedTab(), !!periodControls(), lateDates[0].signal.aborted], ['settings', false, true])
  await toTab('history')
  const finalDates = hold(performedDates)
  await select('운동 현황')
  await until(() => finalDates.length, 'date retry after returning to records')
  release(performedDates, 'GET', datesReply)
  await until(periodControls, 'activity published')
  check('W05-02 the first Activity frame has the correct period buttons',
    [previous()?.disabled, periodControls()?.querySelector('[aria-label="다음 기간"]')?.disabled, finalDates.length], [false, true, 1])
  const currentWeek = periodControls().innerText
  await select('이전 기간')
  await until(() => periodControls().innerText !== currentWeek, 'previous exercised week')
  await select('월간')
  await until(() => button('월간')?.getAttribute('aria-pressed') === 'true', 'monthly period')
  const datesCount = count(performedDates)
  await select('기록으로')
  await until(() => !periodControls(), 'record root restored')
  await select('운동 현황')
  await until(periodControls, 'activity reopened')
  check('W05-02 revisiting Activity and choosing a week or month reuse the dates', count(performedDates) - datesCount, 0)

  const refreshedDates = hold(performedDates)
  await changePeriod({ ...period, version: '1' })
  await until(() => refreshedDates.length, 'activity dates revalidated with the new period revision')
  const heldControls = periodControls()
  const heldButtons = [previous()?.disabled, heldControls.querySelector('[aria-label="다음 기간"]')?.disabled]
  release(performedDates, 'GET', response({ code: 'SERVICE_UNAVAILABLE' }, 503))
  await until(() => document.body.innerText.includes('디로딩 운동 날짜를 불러오지 못했어요'), 'visible date refresh error')
  check('W05-02 revalidation failure retains the mounted controls and their last verified state',
    [periodControls() === heldControls, previous()?.disabled, periodControls()?.querySelector('[aria-label="다음 기간"]')?.disabled],
    [true, ...heldButtons])
  const emptyDates = hold(performedDates)
  await select('새로고침')
  await until(() => emptyDates.length, 'activity dates retried')
  check('W05-02 the stale date state is retained while a retry is in flight', periodControls() === heldControls, true)
  release(performedDates, 'GET', response({ ...scope, dates: [] }))
  await until(() => previous()?.disabled, 'activity dates settled to zero')
  check('W05-02 an empty successful date response removes historical movement without remounting',
    [periodControls() === heldControls, previous()?.disabled, emptyDates.length], [true, true, 1])
}

async function homeWeekDetails() {
  const week = () => visible('[aria-label="이번 주 일정"]')
  const heading = () => week()?.querySelector('h2')?.parentElement
  const tiles = () => week()?.querySelectorAll('button[aria-pressed]')
  const detail = () => week()?.querySelector(':scope > button')
  const selectDay = async index => {
    tiles()[index].click()
    await until(() => tiles()[index].ariaPressed === 'true', 'selected date')
  }
  const activateSchedule = async name => {
    appliedScheduleName = name
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await until(() => heading()?.querySelector('[title]')?.title === name, 'applied schedule name')
  }
  const fixedPositions = () => Array.from(heading().children).slice(0, 2).map(child => {
    const { left, width } = child.getBoundingClientRect()
    return [left, width]
  })
  const checkHeader = (name, deload = false) => {
    const boxes = Array.from(heading().children, child => child.getBoundingClientRect())
    const center = box => box.top + box.height / 2
    check(name + ' keeps the labels in one row without an applied tag', boxes.length === (deload ? 3 : 4) &&
      boxes.every(box => Math.abs(center(box) - center(boxes[0])) < 1) &&
      Math.abs(boxes.at(-1).right - heading().getBoundingClientRect().right) < 1, true)
  }
  const checkAction = name => {
    const action = detail().lastElementChild
    check(name + ' keeps the entire detail action visible', action.textContent === '상세보기' &&
      action.getBoundingClientRect().right < detail().getBoundingClientRect().right && action.scrollWidth <= action.clientWidth, true)
  }

  await until(() => tiles()?.length === 7, 'initial weekly schedule')
  check('D-01 unapplied placeholder preset is hidden', heading().children.length, 2)
  await activateSchedule('검수 일정')
  const baseline = fixedPositions()
  await activateSchedule('아주 긴 주간 일정 이름 '.repeat(7).trim())
  checkHeader('D-01 general header')
  check('D-02 home shows the applied preset number', heading().querySelector('[aria-label="2번 일정"]')?.textContent, '2')
  check('D-01 fixed header positions survive name changes', fixedPositions(), baseline)
  const name = heading().querySelector('[title]')
  check('D-01 long schedule name ellipsizes', [getComputedStyle(name).textOverflow, name.scrollWidth > name.clientWidth], ['ellipsis', true])

  await selectDay(0)
  check('D-01 current routine tag appears even when the saved date has no tag',
    [tiles()[0].lastElementChild.textContent, detail().firstElementChild.textContent.endsWith(routine.name)], ['PUSH', true])
  await selectDay(1)
  check('D-01 a removed tag does not come back from an older date plan',
    [tiles()[1].lastElementChild.textContent, detail().firstElementChild.textContent.endsWith(longRoutineName)], [longRoutineName, true])
  checkAction('D-01 long general routine')
  const read = hold(routines + '/' + untaggedRoutine.id)
  detail().click()
  await until(() => read.length, 'general routine detail read')
  check('D-01 keeps the selected Home visible during the detail read', [!!week(), tiles()[1].ariaPressed], [true, 'true'])
  release(routines + '/' + untaggedRoutine.id)
  await until(() => [...document.querySelectorAll('h2[title]')].some(node => node.title === longRoutineName && node.checkVisibility()), 'general routine detail')
  await until(() => button('홈으로'), 'return to Home').then(node => node.click())
  await until(() => week() && tiles()[1]?.ariaPressed === 'true', 'selected Home day restored')
  await selectDay(2)
  check('D-01 general rest omits the detail action', detail() === null && week().querySelector(':scope > p')?.textContent.endsWith('휴식'), true)

  deloadPeriod = periodFixture(deloadToday())
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  await until(() => heading()?.querySelector('[title]')?.title === '디로딩 주간', 'deload schedule')
  checkHeader('D-01 deload header', true)
  check('D-02 deload has no number badge', !!heading().querySelector('[aria-label$="번 일정"]'), false)
  await selectDay(2)
  check('D-01 deload rest omits the detail action', detail() === null, true)
  await selectDay(1)
  check('D-01 deload day keeps its own label', tiles()[1].lastElementChild.textContent, '임시 하체')
  checkAction('D-01 temporary routine')
  detail().click()
  await until(() => visible('h2[title="임시 하체"]'), 'matching temporary routine detail')
  check('D-01 deload detail uses the selected temporary routine', visible('h2[title="임시 하체"]').textContent, '임시 하체')
}

try {
  if (g01) { hasGoogle = true; maskedEmail = 'n•••@e•••.test' }
  if (homeWeekReview) routineSummaries = homeWeekRoutines.map(({ id, name, tag }) => ({ ...bootstrap.routines[0], id, name, tag }))
  await auth.start()
  const scenarios = guideTab ? [routineTabGuide] : workoutArrival ? [generalWorkoutArrival] : homeWeekReview ? [homeWeekDetails] : routineMotion ? [routineCreationMotion] : deloadMotion ? [deloadRoutineMotion] : phaseD ? [pageFades] : deloadTransitions ? [deloadTransitionPublication] : deloadPerform ? [deloadPerformances] : deload ? [deloadScreens] : g01 ? screenStability({ button, check, count, flush, hold, release, response, tap, until, visible, requests,
    startButton, settings, overview, trend, growth, exercise: EXERCISE, reauth, unlink, auth,
    removeGoogle: () => { hasGoogle = false }, saveSettings: body => { serverSettings = body },
    benchmarkPath: () => startPath + '/' + active.id + '/benchmarks', setBenchmark: value => { benchmarkAvailable = value },
    scope: () => ({ ...scope, active })
  }) : f59 ? [tabPublication] : r02 ? candidateStability({ performed, growth, hold, release, response, check, until, visible, button, flush, requests })
    : [inactiveReads, inactiveRecovery, repeatedHome, otherTabs, tabReentryScroll, recoveryAndStart]
  for (const scenario of scenarios) {
    try { await scenario() }
    catch (error) {
      checks.push({ name: scenario.name, error: error.stack })
      if (deload) measurements.deloadFailure = { body: document.body.innerText.slice(0, 1200), labels: [...document.querySelectorAll('button[aria-label]')].map(node => node.ariaLabel).slice(0, 30),
        auth: auth.getSnapshot().status, requests: requests.map(({ method, path }) => method + ' ' + path).slice(-30) }
      for (const pending of holds.values()) for (const read of pending) read.resolve(read.reply)
      holds.clear()
    }
  }
} finally {
  root.unmount()
  await fetch('/result', { method: 'POST', body: JSON.stringify({ checks, measurements }) })
}
