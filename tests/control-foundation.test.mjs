import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extendWheelOptions, wheelOptions } from '../src/components/wheel-options.ts'
import { adjustCardioWheel, adjustPaceWheel, cardioEntryValue, cardioGoalValues, cardioPlan, cardioRangeValues, cardioWheelValue, draftCardio, emptyCardio, paceDirectValue, paceFromSeconds, paceLabel, parseGoalRange } from '../src/features/workout-online/cardio-draft.ts'
import { actualAverageBpm } from '../src/features/workout-online/cardio-measurement.ts'
import { durationParts, durationSeconds } from '../src/components/duration.ts'

test('wheel window extends both ways while retaining the centered value and bounded row count', () => {
  const adjust = (value, direction) => {
    const next = Number(value) + direction
    return next >= 1 && next <= 1000 ? String(next) : null
  }
  for (const direction of [-1, 1]) {
    let options = wheelOptions('500', adjust)
    for (let index = 0; index < 16; index++) {
      const center = direction === -1 ? 2 : options.length - 3
      const extension = extendWheelOptions(options, adjust, direction)
      assert.equal(extension.options[center + extension.shift], options[center])
      assert.ok(extension.options.length <= 61)
      assert.equal(new Set(extension.options).size, extension.options.length)
      options = extension.options
    }
    assert.ok(direction === -1 ? Number(options[0]) < 200 : Number(options.at(-1)) > 800)
  }
  assert.equal(extendWheelOptions(wheelOptions('1', adjust), adjust, -1), null)
  assert.equal(extendWheelOptions(wheelOptions('1000', adjust), adjust, 1), null)
})

test('cardio wheel uses exact tenths from zero while direct input retains off-grid precision and bounds', () => {
  let distance = '0.0'
  for (let index = 0; index < 80; index++) distance = adjustCardioWheel(distance, 1, 'distance')
  assert.equal(distance, '8.0')
  for (let index = 0; index < 80; index++) distance = adjustCardioWheel(distance, -1, 'distance')
  assert.equal(distance, '0.0')
  assert.equal(adjustCardioWheel('60', 1, 'speed'), null)
  assert.equal(adjustCardioWheel('59.9', 1, 'speed'), '60.0')
  assert.equal(adjustCardioWheel('200', 1, 'distance'), null)
  assert.equal(adjustCardioWheel('0.1', -1, 'distance'), '0.0')
  assert.equal(adjustCardioWheel('0.0', -1, 'distance'), null)
  assert.equal(cardioWheelValue('52.300001', 'distance'), '52.300001')
  assert.equal(cardioWheelValue('', 'distance'), '')
  assert.throws(() => cardioWheelValue('0', 'distance'), /0\.1~200km/)
})

test('typed cardio values stay in a sensible range while estimated and stored ones keep the server limits', () => {
  for (const [value, field, expected] of [['0.1', 'distance', '0.1'], ['200', 'distance', '200'], ['5.25', 'distance', '5.25'],
    ['60', 'speed', '60'], ['0', 'actualSpeed', '0'], ['12.50', 'actualSpeed', '12.5'], ['', 'speed', '']]) {
    assert.equal(cardioEntryValue(value, field), expected)
  }
  for (const [value, field, message] of [['0.05', 'distance', '거리는 0.1~200km로 입력해 주세요.'], ['200.1', 'distance', '거리는 0.1~200km로 입력해 주세요.'],
    ['abc', 'distance', '거리는 0.1~200km로 입력해 주세요.'], ['-1', 'actualSpeed', '속도는 0.1~60km/h로 입력해 주세요.'],
    ['61', 'speed', '속도는 0.1~60km/h로 입력해 주세요.'], ['5.123', 'distance', '소수점 둘째 자리까지 입력해 주세요.']]) {
    assert.throws(() => cardioEntryValue(value, field), { message })
  }
  assert.equal(cardioWheelValue('0.041667', 'distance'), '0.041667')
  assert.equal(cardioWheelValue('72.5', 'actualSpeed'), '72.5')
})

test('goal and record time wheels retain whole seconds when changing minutes', () => {
  const cardio = { ...emptyCardio(), kind: 'TREADMILL', name: '러닝머신', distance: '5.123', intensity: '8.125' }
  assert.equal(cardioPlan({ ...cardio, seconds: '86400' }).targetSeconds, 86400)
  assert.throws(() => cardioPlan({ ...cardio, seconds: '86401' }))
  assert.equal(durationSeconds({ ...durationParts('62'), minutes: '2' }), '122')
  assert.throws(() => durationSeconds({ ...durationParts('62'), hours: '24' }))
})

test('pace wheel rolls across minutes and retains the decimal-minute API contract', () => {
  const next = adjustPaceWheel('415', 1)
  assert.equal(paceLabel(Number(next)), '7:00')
  assert.equal(adjustPaceWheel(next, -1), '415')
  assert.equal(adjustPaceWheel('0', 1), '60')
  assert.equal(adjustPaceWheel('60', -1), '0')
  assert.equal(adjustPaceWheel('3600', 1), null)
  assert.equal(paceFromSeconds('415'), '6.916667')
  assert.equal(paceDirectValue('6:55'), '6.916667')
  assert.equal(paceDirectValue('6.512345'), '6.512345')
  assert.equal(paceDirectValue('1:00'), '1')
  assert.equal(paceDirectValue('60:00'), '60')
  assert.equal(paceDirectValue(''), '')
  for (const value of ['0', '0:00', '0:59', '3:60', '60:01']) assert.throws(() => paceDirectValue(value))
})

test('incline, resistance and actual average BPM preserve their separate bounds and optional values', () => {
  let incline = '0.0'
  for (let index=0; index<121; index++) incline = adjustCardioWheel(incline,1,'incline')
  assert.equal(incline,'12.1')
  assert.equal(adjustCardioWheel('0.0',-1,'incline'),null)
  assert.equal(adjustCardioWheel('50.0',1,'incline'),null)
  assert.equal(cardioWheelValue('0','incline'),'0')
  assert.equal(cardioWheelValue('','incline'),'')
  assert.equal(cardioWheelValue('3.512345','incline'),'3.512345')
  assert.equal(adjustCardioWheel('8',1,'resistance'),'9')
  assert.equal(adjustCardioWheel('100',1,'resistance'),null)
  assert.equal(cardioWheelValue('7.123456','resistance'),'7.123456')
  assert.throws(() => cardioWheelValue('0','resistance'))
  assert.equal(actualAverageBpm(''),null)
  assert.equal(actualAverageBpm('20'),20)
  assert.equal(actualAverageBpm('250'),250)
  for (const value of ['0','19','251','130.5']) assert.throws(() => actualAverageBpm(value),/20~250 BPM/)
})

test('cardio goal ranges support blank and single endpoints and enforce maximums and ordering', () => {
  assert.equal(parseGoalRange('heartRateBpm', { min: '', max: '' }), null)
  assert.deepEqual(parseGoalRange('heartRateBpm', { min: '', max: '250' }), { min: null, max: 250 })
  assert.deepEqual(parseGoalRange('cadence', { min: '1', max: '300' }), { min: 1, max: 300 })
  assert.throws(() => parseGoalRange('cadence', { min: '101', max: '100' }))
  assert.throws(() => parseGoalRange('cadence', { min: '0', max: '300' }))
  assert.throws(() => parseGoalRange('heartRateBpm', { min: '130', max: '251' }))
  const bike = { ...emptyCardio(), kind: 'BIKE', name: 'test', seconds: '86400', distance: '500', resistance: '100' }
  assert.equal(cardioPlan(bike).resistance, '100')
  assert.equal(cardioPlan({ ...bike, activityId: 'ca000000-0000-4000-8000-000000000008' }).resistance, null)
  assert.throws(() => cardioPlan({ ...bike, distance: '500.000001' }))
  assert.throws(() => cardioPlan({ ...bike, seconds: '86401' }))
})

test('goal rows show configured values only, with shared precision and exact partial limits', () => {
  const plan = {
    kind: 'TREADMILL', name: '러닝머신', targetSeconds: 1088, targetDistanceKm: '5.123456',
    intensity: { mode: 'PACE', value: '6.916667' }, inclinePercent: '0', resistance: null,
    heartRateBpm: { min: null, max: 160 }, cadence: { min: 155, max: null },
  }
  assert.deepEqual(cardioGoalValues(plan).map(row => [row.value, row.unit]), [
    ['18:08', undefined], ['5.1', 'km'], ['6:55', '분/km'], ['0.0', '%'],
  ])
  assert.deepEqual(cardioRangeValues(plan).map(row => [row.value, row.unit]), [
    ['155', 'SPM 이상'],
  ])
  const incomplete = { ...plan, targetDistanceKm: null, intensity: null, inclinePercent: null, heartRateBpm: undefined, cadence: undefined }
  assert.deepEqual(cardioGoalValues(incomplete), [{ label: '목표 시간', value: '18:08' }])
  assert.deepEqual(cardioRangeValues(incomplete), [])
  const cycling = { ...plan, kind: 'BIKE', inclinePercent: null, resistance: '7.512345', cadence: { min: 70, max: 90 } }
  assert.deepEqual(cardioGoalValues(cycling).at(-1), { label: '목표 저항', value: '8' })
  assert.deepEqual(cardioRangeValues(cycling).at(-1), { label: '목표 케이던스', value: '70–90', unit: 'RPM' })
  const draft = draftCardio({ ...plan, inclinePercent: '2.512345' })
  assert.equal(cardioPlan({ ...draft, heartRateBpm: { ...draft.heartRateBpm, min: '120' } }).inclinePercent, '2.512345')
  assert.equal(cardioPlan(draft).targetDistanceKm, '5.123456')
  assert.equal(cardioPlan(draft).intensity.value, '6.916667')
})

test('cadence allows independent endpoints while disabled target heart rate stays out of the plan', () => {
  const plan = { ...cardioPlan({ ...emptyCardio(), kind: 'BIKE', name: '사이클', seconds: '60' }) }
  for (const [field, unit] of [['cadence', 'RPM']]) {
    for (const [min, max, value, suffix] of [
      ['', '', null, null],
      ['120', '', '120', ' 이상'],
      ['', '160', '160', ' 이하'],
      ['120', '160', '120–160', ''],
      ['140', '140', '140', ''],
    ]) {
      const saved = cardioPlan({ ...draftCardio(plan), [field]: { min, max } })
      assert.deepEqual(saved[field], value === null ? undefined : { min: min ? Number(min) : null, max: max ? Number(max) : null })
      assert.deepEqual(cardioRangeValues(saved).map(row => [row.value, row.unit]), value === null ? [] : [[value, unit + suffix]])
    }
    assert.throws(() => parseGoalRange(field, { min: '160', max: '120' }), /최소값은 최대값 이하여야/)
  }
  const disabled = cardioPlan({ ...draftCardio(plan), heartRateBpm: { min: '120', max: '160' } })
  assert.equal(disabled.heartRateBpm, undefined)
  assert.deepEqual(cardioRangeValues(disabled), [])
})
