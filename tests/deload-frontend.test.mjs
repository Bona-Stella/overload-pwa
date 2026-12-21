import assert from 'node:assert/strict'
import test from 'node:test'
import { AuthApi } from '../src/features/auth/api.ts'
import { DeloadApi } from '../src/features/deload/api.ts'
import { analysisWeeks, choiceReady, deloadBands, deloadProgress, deloadRecordRow, localPeriodDay, temporaryRoutine, weeksLabel } from '../src/features/deload/presentation.ts'
import { isAttempt } from '../src/features/workout-online/storage.ts'
import { WorkoutApi } from '../src/features/workout-online/api.ts'
import { initializeAnalysisTimeZone } from '../src/features/statistics/deload-home.ts'
import { scope, OTHER } from './fixtures/workout-online-data.mjs'
import { analysisFixture, datesFrom, eligibilityFixture, exerciseFixture, periodFixture, previewFixture } from './fixtures/deload-ui-data.mjs'

const today = '2026-12-08'
const root = '/api/v1/deload-periods'

test('preview requires a complete and distinct set of in-range dates for an available method', () => {
  const dates = datesFrom('2026-12-09')
  const options = [
    { method: 'THREE', split: 'PPL', available: false, suggestedDates: [dates[0], dates[2], dates[4]] },
    { method: 'THREE', split: 'EQUAL', available: true, suggestedDates: [dates[0], dates[2], dates[4]] },
    { method: 'REST', split: 'REST', available: true, suggestedDates: [] },
  ]
  const choice = { method: 'THREE', split: 'EQUAL', dates: dates.slice(0, 3) }
  assert.equal(choiceReady(options, choice, dates), true)
  assert.equal(choiceReady(options, { ...choice, dates: dates.slice(0, 2) }, dates), false)
  assert.equal(choiceReady(options, { ...choice, dates: [dates[0], dates[0], dates[1]] }, dates), false)
  assert.equal(choiceReady(options, { ...choice, dates: ['2026-12-08', dates[0], dates[1]] }, dates), false)
  assert.equal(choiceReady(options, { ...choice, split: 'PPL' }, dates), false)
  assert.equal(choiceReady(options, { method: 'REST', split: 'REST', dates: [] }, dates), true)
})
const saved = periodFixture(today)
const signal = new AbortController().signal
const requestId = '81000000-1111-4222-8333-000000000011'
const make = (response) => new DeloadApi({ workoutRequest: async () => ({ status: 200, data: response }) })

test('automatic time zone registration uses the current generation and preserves OFF and the epoch', async () => {
  const nextScope = { ...scope, dataGeneration: '7' }
  const before = analysisFixture({ ...nextScope, enabled: false, version: '14', timeZone: null,
    calculationStatus: 'DISABLED', epoch: '11', epochStartedAt: '2026-12-08T12:00:00Z' })
  const saved = { ...before, version: '15', timeZone: 'America/Toronto' }
  const calls = []
  const transport = { workoutRequest: async (owner, path, method, body) => {
    calls.push({ owner, path, method, body })
    return { status: 200, data: saved }
  } }
  assert.deepEqual(await initializeAnalysisTimeZone(transport, nextScope, before, 'America/Toronto', signal), saved)
  assert.equal(await initializeAnalysisTimeZone(transport, nextScope, saved, 'Asia/Seoul', signal), saved)
  assert.deepEqual(calls, [{ owner: nextScope.userId, path: '/api/v1/deload-analysis/settings', method: 'PUT',
    body: { dataGeneration: '7', expectedVersion: '14', enabled: false, timeZone: 'America/Toronto' } }])
})

test('automatic time zone registration skips invalid and offset-only device values', async t => {
  let detected
  t.mock.method(Intl, 'DateTimeFormat', function () { return { resolvedOptions: () => ({ timeZone: detected }) } })
  const before = analysisFixture({ timeZone: null, calculationStatus: 'AWAITING_TIME_ZONE' })
  const transport = { workoutRequest: async () => assert.fail('Unsupported zone must not be written') }
  for (detected of [undefined, '', '+09:00']) {
    assert.equal(await initializeAnalysisTimeZone(transport, scope, before, null, signal), before)
  }
})

test('a retired automatic registration cannot reconcile into another account or data generation', async () => {
  const before = analysisFixture({ timeZone: null, calculationStatus: 'AWAITING_TIME_ZONE' })
  const abort = new AbortController()
  const response = Promise.withResolvers()
  const calls = []
  const transport = { workoutRequest: async (_owner, _path, method) => {
    calls.push(method)
    return response.promise
  } }
  const result = initializeAnalysisTimeZone(transport, scope, before, 'America/Toronto', abort.signal)
  abort.abort()
  response.resolve({ status: 200, data: { ...before, userId: OTHER, dataGeneration: '7' } })
  await assert.rejects(result, { name: 'AbortError' })
  assert.deepEqual(calls, ['PUT'])
})
test('an unknown well-formed deload option does not invalidate supported options or relax required fields', async () => {
  const rest = { method: 'REST', split: 'REST', suggestedDates: [], available: true, issues: [] }
  const future = { ...rest, method: 'FUTURE', split: 'FUTURE' }
  const base = { ...scope, sourcePresetId: saved.source.presetId, sourcePresetVersion: saved.source.presetVersion }
  const api = make({ ...base, options: [future, rest] })
  assert.deepEqual((await api.options(scope, undefined, signal)).options, [rest])
  await assert.rejects(make({ ...base, options: [{ ...future, suggestedDates: null }, rest] }).options(scope, undefined, signal),
    { code: 'RESPONSE_INVALID' })
  await assert.rejects(make({ ...base, sourcePresetVersion: null, options: [rest] }).options(scope, undefined, signal),
    { code: 'RESPONSE_INVALID' })
})
test('deload analysis distinguishes INITIAL, OFF, uncertainty and confirmed server fractions', async () => {
  const initial = await make(analysisFixture()).analysis(scope, signal)
  assert.equal(weeksLabel(analysisWeeks(initial)), '0')
  const pending = analysisFixture({ calculationStatus: 'PENDING' })
  assert.equal(analysisWeeks(await make(pending).analysis(scope, signal)), null)
  const off = analysisFixture({ calculationStatus: 'DISABLED', enabled: false })
  assert.equal(analysisWeeks(await make(off).analysis(scope, signal)), null)
  const confirmed = analysisFixture({ calculationStatus: 'CONFIRMED', confirmedWeeks: { numerator: '34', denominator: '4' }, recommendationReady: true })
  assert.equal(weeksLabel(analysisWeeks(await make(confirmed).analysis(scope, signal))), '8.5')
  assert.equal(deloadProgress(initial).fill, 0)
  assert.equal(deloadProgress(pending).label, null)
  assert.equal(deloadProgress(off), null)
  assert.deepEqual(deloadProgress({ ...confirmed, confirmedWeeks: { numerator: '2141', denominator: '180' } }),
    { label: '11.8/8주', fill: 100, color: '#C96763', aboveHalf: true })
  assert.deepEqual(deloadProgress({ ...confirmed, confirmedWeeks: { numerator: '5', denominator: '3' } }),
    { label: '1.6/8주', fill: 20.83, color: 'var(--normal-accent)', aboveHalf: false })
  const displayWeeks = { numerator: '6', denominator: '1' }
  for (const actual of [initial, pending, off, confirmed, { ...initial, calculationStatus: 'PAUSED' }]) {
    const reserved = await make({ ...actual, displayWeeks }).analysis(scope, signal)
    assert.deepEqual(deloadProgress(reserved), { label: '6/8주', fill: 75, color: '#D6BC65', aboveHalf: true })
    assert.deepEqual(analysisWeeks(reserved), analysisWeeks(actual))
    assert.equal(reserved.recommendationReady, actual.recommendationReady)
  }
  assert.equal(deloadProgress({ ...confirmed, confirmedWeeks: { numerator: '4', denominator: '1' } }).aboveHalf, false)
  const justAboveHalf = deloadProgress({ ...confirmed, confirmedWeeks: { numerator: '400001', denominator: '100000' } })
  assert.equal(justAboveHalf.fill, 50)
  assert.equal(justAboveHalf.aboveHalf, true)
  await assert.rejects(make({ ...initial, displayWeeks: { numerator: '6', denominator: '0' } }).analysis(scope, signal), { code: 'RESPONSE_INVALID' })
  await assert.rejects(make({ ...initial, dataGeneration: '0' }).analysis(scope, signal), { code: 'DATA_GENERATION_MISMATCH' })
})
test('deload color boundaries follow the exact fraction of each configured target', () => {
  for (const target of [4, 7, 8, 12]) {
    const progress = (numerator, denominator) => deloadProgress(analysisFixture({
      recommendationThreshold: { numerator: String(target), denominator: '1' },
      confirmedWeeks: { numerator: String(numerator), denominator: String(denominator) },
    }))
    assert.equal(progress(target, 2).color, 'var(--normal-accent)')
    assert.equal(progress(target * 100 + 1, 200).color, '#D6BC65')
    assert.equal(progress(target * 3, 4).color, '#D6BC65')
    assert.equal(progress(target * 300 + 1, 400).color, '#D98D55')
    assert.equal(progress(target, 1).color, '#C96763')
    assert.equal(progress(target * 2, 1).fill, 100)
  }
})

test('the existing authenticated transport admits scoped deload routes and keeps exact write bodies', async () => {
  const captured = []
  const choice = { method: 'TWO', split: 'EQUAL', dates: [today, datesFrom(today)[3]] }
  const body = { ...choice, dataGeneration: scope.dataGeneration, presetId: OTHER }
  const csrf = '/api/v1/auth/csrf'
  const policy = { targetWeeks: 12, weightPercent: 95, cardioTimePercent: 75, cardioSpeedPercent: 50 }
  const auth = new AuthApi(async (path, options) => {
    captured.push({ path, options })
    const data = path === csrf ? { headerName: 'X-CSRF-TOKEN', token: 'deload-test' } : path.endsWith('/eligibility')
      ? { ...scope, eligibility: eligibilityFixture(today), activePeriod: false } : path.endsWith('/preview') ? previewFixture(today, choice)
      : path.endsWith('/policy') ? analysisFixture({ policy: { version: '2', ...policy },
        recommendationThreshold: { numerator: '12', denominator: '1' } }) : { ...scope, period: saved }
    return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })
  })
  const api = new DeloadApi({ workoutRequest: (_user, ...args) => auth.workoutRequest(...args) })
  await auth.refreshCsrf()
  assert.equal((await api.savePolicy(scope, '1', policy, signal)).policy.version, '2')
  assert.equal(captured.at(-1).path, '/api/v1/deload-analysis/policy')
  assert.deepEqual(JSON.parse(captured.at(-1).options.body), { ...policy, dataGeneration: scope.dataGeneration, expectedVersion: '1' })
  assert.equal(new Headers(captured.at(-1).options.headers).get('X-CSRF-TOKEN'), 'deload-test')
  assert.equal((await api.eligibility(scope, signal)).eligibility.eligible, true)
  const preview = await api.preview(scope, body, signal)
  const start = { ...body, requestId, previewToken: preview.previewToken }
  await api.start(scope, start, signal)
  assert.deepEqual(JSON.parse(captured.at(-1).options.body), start)
  const plan = saved.plans[1]
  const write = { dataGeneration: scope.dataGeneration, expectedVersion: saved.version, requestId }
  const schedule = { ...write, assignments: [{ date: today, routineId: plan.routineId }] }
  await api.schedule(scope, saved.id, schedule, signal)
  assert.equal(captured.at(-1).path, root + '/' + saved.id + '/schedule')
  assert.deepEqual(JSON.parse(captured.at(-1).options.body), schedule)
  await api.retain(scope, saved.id, plan.routineId, { ...write, retained: true }, signal)
  assert.equal(captured.at(-1).path, root + '/' + saved.id + '/routines/' + plan.routineId + '/retention')
  assert.equal(new Headers(captured.at(-1).options.headers).get('X-CSRF-TOKEN'), 'deload-test')
  for (const [path, method, payload] of [
    [root + '/options?presetId=' + OTHER + '&presetId=' + OTHER, 'GET', undefined],
    [root + '/' + saved.id + '/cancel', 'DELETE', write],
    [root + '/' + saved.id + '/plans/' + plan.id + '/date', 'DELETE', write],
    ['/api/v1/workout-sessions/deload/' + saved.id, 'DELETE', write],
  ]) await assert.rejects(auth.workoutRequest(path, method, payload, signal), { code: 'INVALID_REQUEST' })
})

test('a deload workout START reuses the durable request and rejects a different sealed period', async () => {
  const request = { id: requestId, dataGeneration: scope.dataGeneration, planId: saved.plans[0].id, expectedPlanVersion: '0',
    editorDeviceId: OTHER, startedAt: today + 'T03:00:00Z', startedTimeZone: saved.timeZone, workoutDate: today }
  const payload = JSON.stringify(request)
  assert.equal(isAttempt({ ...scope, request, requestJson: payload }, scope), false)
  assert.equal(isAttempt({ ...scope, request, requestJson: payload, deloadPeriodId: saved.id }, scope), true)
  const session = exerciseFixture(saved, request)
  const calls = []
  const api = new WorkoutApi({ workoutRequest: async (_owner, path, method, body) => {
    calls.push([path, method, JSON.stringify(body)])
    return { status: 201, data: session }
  } })
  assert.equal((await api.startDeload(scope, request, saved.id, signal)).initialPlan.routineId, null)
  assert.deepEqual(calls[0], ['/api/v1/workout-sessions/deload', 'POST', payload])
  await assert.rejects(api.startDeload(scope, request, OTHER, signal), { code: 'RESPONSE_INVALID' })
  assert.equal(deloadRecordRow(session), null)
  assert.equal(deloadRecordRow({ ...session, status: 'AUTO_CLOSED', deletedAt: request.startedAt, closedAt: request.startedAt }), null)
})

test('period termination accepts server completion or cancellation only for the exact action and period', async () => {
  const body = { dataGeneration: scope.dataGeneration, expectedVersion: '0', requestId }
  const terminal = { ...saved, status: 'COMPLETED', closedDate: today }
  assert.equal((await make({ ...scope, period: terminal }).end(scope, saved.id, 'complete', body, signal)).period.closedDate, today)
  await assert.rejects(make({ ...scope, period: terminal }).end(scope, saved.id, 'cancel', body, signal), { code: 'RESPONSE_INVALID' })
  const cancelled = { ...terminal, status: 'CANCELLED', closedAt: today + 'T03:00:00Z' }
  assert.equal((await make({ ...scope, period: cancelled }).end(scope, saved.id, 'cancel', body, signal)).period.status, 'CANCELLED')
  await assert.rejects(make({ ...scope, period: cancelled }).current(scope, signal), { code: 'RESPONSE_INVALID' })
  assert.deepEqual(deloadBands([{ ...cancelled, method: 'REST', split: 'REST', endReason: 'USER_CANCELLED' }]), [])
  assert.deepEqual(deloadBands([], saved, saved.maximumEndDate),
    [{ id: saved.id, from: saved.startDate, through: saved.maximumEndDate, ongoing: true }])
})
test('scoped periods and sealed temporary targets stay independent of ordinary source routines', async () => {
  assert.equal((await make({ ...scope, period: saved }).current(scope, signal)).period.id, saved.id)
  await assert.rejects(make({ ...scope, period: { ...saved, userId: OTHER } }).current(scope, signal), { code: 'RESPONSE_INVALID' })
  const plan = temporaryRoutine(saved, saved.routines[0])
  assert.equal(plan.weightPlacements[0].approvedWeightKg, '50')
  assert.equal(saved.source.days[0].routine.weightPlacements[0].approvedWeightKg, '60')
  assert.deepEqual(localPeriodDay(saved, new Date('2026-12-08T15:00:00Z')), { today: '2026-12-09', day: 2 })
})
