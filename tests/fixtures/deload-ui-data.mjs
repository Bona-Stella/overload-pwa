import { routine, scope, OTHER, deloadSession } from './workout-online-data.mjs'

const add = (date, amount) => new Date(Date.parse(date) + 86400000 * amount).toISOString().slice(0, 10)
export const analysisFixture = (overrides = {}) => ({ ...scope, enabled: true, version: '0', timeZone: 'Asia/Seoul',
  calculationStatus: 'INITIAL', epochInitialWeeks: { numerator: '0', denominator: '1' }, confirmedWeeks: null,
  recommendationThreshold: { numerator: '8', denominator: '1' }, recommendationReady: false,
  policy: { version: '0', targetWeeks: 8, weightPercent: 85, cardioTimePercent: 50, cardioSpeedPercent: 85 }, ...overrides })
export const datesFrom = today => Array.from({ length: 7 }, (_, i) => add(today, i))
export const eligibilityFixture = (today, overrides = {}) => ({ eligible: true, timeZone: 'Asia/Seoul', today, reasons: [], revision: 'fixture-revision',
  recentActual: true, afterPreviousCompletion: true, todayClear: true, activeSessionClear: true, ...overrides })
const original = { ...routine.weightPlacements[0], initialWeightKg: '60', approvedWeightKg: '60' }
const cardio = { id: '80000000-1111-4222-8333-000000000010', deletedAt: null, plan: { kind: 'TREADMILL', name: '러닝머신', targetSeconds: 2400,
  targetDistanceKm: null, intensity: null, inclinePercent: '0', resistance: null,
  heartRateBpm: { min: 110, max: 130 }, cadence: { min: 125, max: null } } }
export const periodFixture = (today, overrides = {}) => {
  const period = { ...scope, id: '81000000-1111-4222-8333-000000000001', version: '0', status: 'ACTIVE',
  startDate: today, timeZone: 'Asia/Seoul', recommendedEndDate: add(today, 6), maximumEndDate: add(today, 9), currentMethod: 'KEEP',
  currentSplit: 'ORIGINAL', hasActivity: false,
  source: { ...scope, timeZone: 'Asia/Seoul', today, presetId: OTHER, presetVersion: '0',
    days: Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, routine: { ...routine, weightPlacements: [original], cardioPlacements: [cardio] } })) },
  plans: ['임시 상체', '임시 하체'].map((label, i) => ({ id: `81000000-1111-4222-8333-00000000000${i + 2}`, version: '0', position: i,
    plannedDate: add(today, i), deletedAt: null, routineId: `81000000-1111-4222-9333-00000000000${i + 2}`,
    current: { label, weights: [{ ...original, setCount: 2, approvedWeightKg: null, initialWeightKg: '50' }],
      cardio: [{ ...cardio, plan: { ...cardio.plan, targetSeconds: 1200 } }] } })), performedDates: [], ...overrides }
  return { ...period, routines: overrides.routines ?? period.plans.map(plan => ({
    id: plan.routineId, version: plan.version, retained: false, content: plan.current,
  })) }
}
export const previewFixture = (today, choice, overrides = {}) => ({ ...scope, eligibility: eligibilityFixture(today),
  source: periodFixture(today).source, choice, previewToken: 'a'.repeat(64),
  generated: { issues: [], plans: ['FREE', 'REST'].includes(choice.method) ? [] : periodFixture(today).plans.map((plan, i) => ({
    label: plan.current.label, date: choice.dates[i] ?? plan.plannedDate,
    weights: [{ sourceWeekday: i + 1, sourceRoutineId: routine.id, sourceVersion: routine.version,
      original, weightKg: '50', setCount: 2, minReps: 6, maxReps: 10 }],
    cardio: [{ sourceWeekday: i + 1, sourceRoutineId: routine.id, sourceVersion: routine.version,
      original: cardio, target: { ...cardio.plan, targetSeconds: 1200 } }],
  })) }, ...overrides })

export function exerciseFixture(period, body) {
  const { planId, expectedPlanVersion, id, startedAt, workoutDate, startedTimeZone, editorDeviceId } = body
  const plan = period.plans.find(row => row.id === planId)
  const result = deloadSession({ deloadPeriodId: period.id, deloadPlanId: planId, id, startedAt, workoutDate, startedTimeZone, editorDeviceId,
    lastWorkoutSyncedAt: startedAt })
  const initial = result.initialPlan
  initial.routineName = plan.current.label
  initial.routineVersion = expectedPlanVersion
  initial.deloadOrigin.version = expectedPlanVersion
  initial.deloadOrigin.content = plan.current
  const weight = initial.weightExercises[0]
  weight.setCount = plan.current.weights[0].setCount
  result.snapshot.state.appliedPlan.weightExercises[0].setCount = weight.setCount
  const cardio = plan.current.cardio[0]
  if (cardio) {
    const sessionActivityId = '81000000-1111-4222-8333-000000000041'
    const value = { sessionActivityId, sourcePlacementId: cardio.id, plan: cardio.plan }
    initial.cardioActivities = [value]
    result.snapshot.state.appliedPlan.cardioActivities = [value]
    result.snapshot.state.sessionExercises.push({ id: sessionActivityId, kind: 'CARDIO', standardExerciseId: null })
    initial.deloadOrigin.initialSource.cardio = [{ sourceWeekday: 5, sourceRoutineId: routine.id, sourceVersion: routine.version,
      original: period.source.days[0].routine.cardioPlacements[0], target: cardio.plan }]
  }
  return result
}
