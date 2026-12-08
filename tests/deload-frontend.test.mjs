import assert from 'node:assert/strict'
import test from 'node:test'
import { AuthApi } from '../src/features/auth/api.ts'
import { DeloadApi } from '../src/features/deload/api.ts'
import { analysisWeeks, localPeriodDay, methodChoices, temporaryRoutine, weeksLabel } from '../src/features/deload/presentation.ts'
import { scope, OTHER } from './fixtures/workout-online-data.mjs'
import { analysisFixture, datesFrom, eligibilityFixture, periodFixture, previewFixture } from './fixtures/deload-ui-data.mjs'

const today = '2026-12-08'
const root = '/api/v1/deload-periods'
const saved = periodFixture(today)
const signal = new AbortController().signal
const requestId = '81000000-1111-4222-8333-000000000011'
const make = (response) => new DeloadApi({ workoutRequest: async () => ({ status: 200, data: response }) })
test('deload analysis distinguishes INITIAL, OFF, uncertainty and confirmed server fractions', async () => {
  const initial = await make(analysisFixture()).analysis(scope, signal)
  assert.equal(weeksLabel(analysisWeeks(initial)), '0')
  const pending = analysisFixture({ calculationStatus: 'PENDING' })
  assert.equal(analysisWeeks(await make(pending).analysis(scope, signal)), null)
  const off = analysisFixture({ calculationStatus: 'DISABLED', enabled: false })
  assert.equal(analysisWeeks(await make(off).analysis(scope, signal)), null)
  const confirmed = analysisFixture({ calculationStatus: 'CONFIRMED', confirmedWeeks: { numerator: '34', denominator: '4' }, recommendationReady: true })
  assert.equal(weeksLabel(analysisWeeks(await make(confirmed).analysis(scope, signal))), '8.5')
  await assert.rejects(make({ ...initial, dataGeneration: '0' }).analysis(scope, signal), { code: 'DATA_GENERATION_MISMATCH' })
})
test('the existing authenticated transport admits only 04-B period routes and keeps exact write bodies', async () => {
  const captured = []
  const choice = { method: 'TWO', split: 'EQUAL', dates: [today, datesFrom(today)[3]] }
  const body = { ...choice, dataGeneration: scope.dataGeneration, presetId: OTHER }
  const csrf = '/api/v1/auth/csrf'
  const auth = new AuthApi(async (path, options) => {
    captured.push({ path, options })
    const data = path === csrf ? { headerName: 'X-CSRF-TOKEN', token: 'deload-test' } : path.endsWith('/eligibility')
      ? { ...scope, eligibility: eligibilityFixture(today), activePeriod: false } : path.endsWith('/preview') ? previewFixture(today, choice)
      : { ...scope, period: saved }
    return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })
  })
  const api = new DeloadApi({ workoutRequest: (_user, ...args) => auth.workoutRequest(...args) })
  await auth.refreshCsrf()
  assert.equal((await api.eligibility(scope, signal)).eligibility.eligible, true)
  const preview = await api.preview(scope, body, signal)
  const start = { ...body, requestId, previewToken: preview.previewToken }
  await api.start(scope, start, signal)
  assert.deepEqual(JSON.parse(captured.at(-1).options.body), start)
  const plan = saved.plans[1]
  const move = { dataGeneration: scope.dataGeneration, expectedVersion: saved.version, requestId, date: today, swapPlanId: saved.plans[0].id }
  await api.move(scope, saved.id, plan.id, move, signal)
  assert.equal(captured.at(-1).path, root + '/' + saved.id + '/plans/' + plan.id + '/date')
  assert.deepEqual(JSON.parse(captured.at(-1).options.body), move)
  assert.equal(new Headers(captured.at(-1).options.headers).get('X-CSRF-TOKEN'), 'deload-test')
  for (const [path, method, payload] of [
    [root + '/options?presetId=' + OTHER + '&presetId=' + OTHER, 'GET', undefined],
    [root + '/' + saved.id + '/cancel', 'POST', move],
    [root + '/' + saved.id + '/plans/' + plan.id + '/date', 'DELETE', move],
    ['/api/v1/workout-sessions/deload/' + saved.id, 'DELETE', move],
  ]) await assert.rejects(auth.workoutRequest(path, method, payload, signal), { code: 'INVALID_REQUEST' })
})
test('scoped periods and sealed temporary targets stay independent of ordinary source routines', async () => {
  assert.equal((await make({ ...scope, period: saved }).current(scope, signal)).period.id, saved.id)
  await assert.rejects(make({ ...scope, period: { ...saved, userId: OTHER } }).current(scope, signal), { code: 'RESPONSE_INVALID' })
  const plan = temporaryRoutine(saved, saved.plans[0])
  assert.equal(plan.weightPlacements[0].approvedWeightKg, '50')
  assert.equal(saved.source.days[0].routine.weightPlacements[0].approvedWeightKg, '60')
  assert.deepEqual(localPeriodDay(saved, new Date('2026-12-08T15:00:00Z')), { today: '2026-12-09', day: 2 })
  assert.deepEqual(new Set(methodChoices(saved, today).map(option => option.method)), new Set(['KEEP', 'THREE', 'TWO', 'REST']))
  assert.deepEqual(methodChoices(saved, saved.maximumEndDate).filter(option => option.available).map(option => option.method), ['REST'])
})
