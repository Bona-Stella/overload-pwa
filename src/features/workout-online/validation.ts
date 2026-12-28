import { roundedDurationMs } from '../../components/duration.ts'
import { dateInZone } from '../home/model.ts'
import { routineTags } from '../home/tags.ts'
import type { CardioPlan, CompletionAssessment, DeloadOrigin, InitialPlan, Routine, RoutineList, Session, Snapshot, ApprovalResult } from './types.ts'

export const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
export const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
export const counter = (v: unknown): v is string => typeof v === 'string' && /^(0|[1-9][0-9]{0,18})$/.test(v) && (v.length < 19 || v <= '9223372036854775807')
export const decimal = (v: unknown): v is string => typeof v === 'string' && /^(0|[1-9][0-9]{0,13})(\.[0-9]{0,5}[1-9])?$/.test(v)
export const MAX_COUNT = 2_147_483_647
export const count = (v: unknown): v is number => Number.isInteger(v) && typeof v === 'number' && v >= 1 && v <= MAX_COUNT
export const MAX_WEIGHT_KG = 1000
export const MAX_REPS = 999
export const MAX_SETS = 100
export const MAX_REST_SECONDS = 3600

export const weightKg = (v: unknown): v is string => decimal(v) && Number(v) <= MAX_WEIGHT_KG
const repetitions = (v: unknown): v is number => count(v) && v <= MAX_REPS
const setCount = (v: unknown): v is number => count(v) && v <= MAX_SETS
export const restDuration = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_REST_SECONDS
export const instant = (v: unknown): v is string => typeof v === 'string' && /^(?!0000)[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$/.test(v) && Number.isFinite(Date.parse(v))
export const nullable = (v: unknown, guard: (v: unknown) => boolean) => v === null || guard(v)
export const array = (v: unknown, guard: (v: unknown) => boolean): v is unknown[] => Array.isArray(v) && v.every(guard)
export const text = (v: unknown): v is string => typeof v === 'string'
export const name = (v: unknown): v is string => text(v) && v.trim().length > 0 && !v.includes('\0') && !/[\uD800-\uDFFF]/u.test(v)
export const frontBackCodes = ['FRONT', 'BACK'] as const
export const pplCodes = ['PUSH', 'PULL', 'LEGS'] as const
export const regionCodes = ['CHEST', 'BACK', 'SHOULDERS', 'ARMS', 'LEGS', 'CORE'] as const
export const regionCode = (value: unknown) => regionCodes.some(code => code === value)
export const classification = (value: Record<string, unknown>) => nullable(value.frontBackSplit, x => frontBackCodes.some(code => code === x))
  && nullable(value.pplSplit, x => pplCodes.some(code => code === x)) && nullable(value.reviewedRegionCode, regionCode)
  && nullable(value.firstPrimaryMuscleId, uuid)
export const muscleDefinition = (value: unknown) => object(value) && uuid(value.id) && name(value.name) && regionCode(value.groupCode)
export const catalogMuscle = (value: unknown) => muscleDefinition(value) && object(value) && (value.role === 'PRIMARY' || value.role === 'SECONDARY')

function planBuckets(value: unknown, codes: readonly string[]) {
  return array(value, row => object(row) && counter(row.plannedSets)) && value.length === codes.length
    && value.every((row, i) => object(row) && row.code === codes[i])
}
export const setContribution = (value: unknown): value is string => typeof value === 'string' && /^(0|[1-9][0-9]*)(\.5)?$/.test(value)
const growthRange = (value: unknown): value is {min: number; max: number} =>
  object(value) && count(value.min) && count(value.max) && value.min <= value.max
function muscleRecommendation(row: Record<string, unknown>) {
  const { recommendationBasis: basis, recommendationSource: source, growthGuide: guide } = row
  if (basis === 'EXCLUDED') return guide === null && name(source)
  if (basis === 'MISSING') return guide === null && source === null
  if (!name(source) || !object(guide) || !growthRange(guide.baseline) || !growthRange(guide.focus)
    || guide.focus.min < guide.baseline.min || guide.focus.max < guide.baseline.max) return false
  return basis === 'PRODUCT' && guide.grade === null || basis === 'SOURCE' && ['A', 'B', 'C'].includes(String(guide.grade))
}
export function weeklyMusclePlan(value: unknown) {
  if (!object(value) || !uuid(value.presetId) || !counter(value.presetVersion) || !counter(value.scheduleVersion)
    || !counter(value.plannedSets) || !array(value.routineVersions, row => object(row) && uuid(row.routineId) && counter(row.version))) return false
  const dimensions = value.byDimension, subtotals = value.muscleGroupSubtotals
  const days = value.plannedWorkoutDays
  if (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > 7) return false
  return object(dimensions) && planBuckets(dimensions.frontBack, frontBackCodes) && planBuckets(dimensions.ppl, pplCodes)
    && planBuckets(dimensions.region, regionCodes)
    && array(dimensions.muscles, row => object(row) && uuid(row.muscleId) && regionCode(row.groupCode) && name(row.name)
      && counter(row.participatingSets) && setContribution(row.contributionSets) && muscleRecommendation(row))
    && object(subtotals) && Object.entries(subtotals).every(([code, count]) => regionCode(code) && setContribution(count))
    && dimensions.muscles.every(row => object(row) && typeof row.groupCode === 'string' && Object.hasOwn(subtotals, row.groupCode))
}
export const status = (v: unknown) => v === 'ACTIVE' || v === 'FINISHED' || v === 'AUTO_CLOSED'
export const loadType = (v: unknown): v is import('./types.ts').LoadType => typeof v === 'string' && ['PLATE', 'STACK', 'DUMBBELL', 'BODYWEIGHT'].includes(v)
export const cardioKind = (v: unknown): v is import('./types.ts').CardioPlan['kind'] =>
  v === 'TREADMILL' || v === 'BIKE' || v === 'OUTDOOR' || v === 'STAIRS' || v === 'OTHER'
export const loadSemantics = (v: unknown): v is import('./types.ts').LoadSemantics => v === 'RESISTANCE' || v === 'ASSISTANCE'
export const loadSemanticsByExercise = (v: unknown): v is Record<string, import('./types.ts').LoadSemantics> =>
  object(v) && Object.entries(v).every(([id, semantics]) => uuid(id) && loadSemantics(semantics))
export const equipment = (v: Record<string, unknown>) => nullable(v.manufacturerId, uuid) && nullable(v.loadType, loadType)
const cardioGoalRange = (v: unknown) => object(v) && nullable(v.min, count) && nullable(v.max, count)
export const cardioMeasurement = (v: unknown): v is import('./types.ts').CardioMeasurement => object(v) && nullable(v.actualSpeedKmh, decimal) && nullable(v.distanceSource, x => x === 'MANUAL' || x === 'CALCULATED')
    && (v.actualInclinePercent === undefined || nullable(v.actualInclinePercent, decimal))
export const targets = (v: Record<string, unknown>) => setCount(v.setCount) && repetitions(v.minReps) && repetitions(v.maxReps) && v.minReps <= v.maxReps
export const unique = (values: { id: string }[]) => new Set(values.map(v => v.id)).size === values.length
export function cardioPlan(v: unknown): v is CardioPlan {
  return object(v) && (v.activityId===undefined || uuid(v.activityId)) && (v.standardExerciseId === undefined || (uuid(v.standardExerciseId) && uuid(v.activityId))) && cardioKind(v.kind) && name(v.name) && count(v.targetSeconds) && v.targetSeconds <= 86400
    && (v.heartRateBpm === undefined || cardioGoalRange(v.heartRateBpm))
    && (v.cadence === undefined || cardioGoalRange(v.cadence))
    && nullable(v.targetDistanceKm, decimal) && nullable(v.inclinePercent, decimal) && nullable(v.resistance, decimal)
    && nullable(v.intensity, x => object(x) && ['SPEED', 'PACE'].includes(String(x.mode)) && decimal(x.value))
}
function routineSummary(value: unknown) {
  if (!object(value) || !uuid(value.id) || !name(value.name) || !counter(value.version) || !meta(value)) return false
  const summary = value.scheduleSummary
  if (!object(summary) || !counter(summary.plannedWeightSets) || !array(summary.representativeExerciseNames, name)) return false
  const { weightExerciseCount: weights, cardioExerciseCount: cardio, representativeExerciseNames: names } = summary
  return (weights === 0 || count(weights)) && (cardio === 0 || count(cardio))
    && names.length === Math.min(2, weights + cardio)
    && (weights === 0 ? summary.plannedWeightSets === '0' : BigInt(summary.plannedWeightSets) >= BigInt(weights))
    && (cardio === 0 ? value.firstCardioExerciseName === null : name(value.firstCardioExerciseName))
}
export function routineList(v: unknown): v is RoutineList {
  return object(v) && uuid(v.userId) && counter(v.dataGeneration) && array(v.routines, routineSummary)
    && (v.resetGeneration === undefined || counter(v.resetGeneration) && BigInt(v.resetGeneration) <= BigInt(v.dataGeneration))
    && unique(v.routines as RoutineList['routines'])
}
const meta=(v:Record<string,unknown>)=>(v.tag===undefined||v.tag===null||routineTags.includes(v.tag as typeof routineTags[number]))&&(v.createdAt===undefined||v.createdAt===null||instant(v.createdAt))
type PlannedRoutine = import('./types.ts').PlannedRoutine
export function routine(value: unknown): value is Routine {
  return routinePlan(value, false)
}
export function routinePlan(value: unknown, deload: boolean): value is PlannedRoutine {
  return object(value) && uuid(value.userId) && counter(value.dataGeneration) && uuid(value.id) && counter(value.version) && name(value.name) && meta(value)
    && array(value.weightPlacements, row => originWeight(row) && (deload || object(row) && weightKg(row.approvedWeightKg)))
    && array(value.cardioPlacements, originCardio)
    && unique([...(value.weightPlacements as PlannedRoutine['weightPlacements']), ...(value.cardioPlacements as Routine['cardioPlacements'])])
}
function calendarDate(value: unknown) {
  if (!text(value) || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
function validZone(value: unknown) {
  if (!text(value) || !value || /^[+-]/.test(value)) return false
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true } catch { return false }
}
function plannedWeight(x: Record<string, unknown>) {
  return uuid(x.standardExerciseId) && name(x.exerciseName) && targets(x) && equipment(x) && weightKg(x.initialWeightKg)
}
const originWeight = (x: unknown) => object(x) && uuid(x.id) && plannedWeight(x)
  && nullable(x.approvedWeightKg, weightKg) && nullable(x.deletedAt, instant)
  && (x.loadSemantics === undefined || loadSemantics(x.loadSemantics))
  && (x.loadSemantics !== 'ASSISTANCE' || x.loadType === 'STACK')
const originCardio = (x: unknown) => object(x) && uuid(x.id) && cardioPlan(x.plan) && nullable(x.deletedAt, instant)
const sourcePlacement = (x: Record<string, unknown>) => count(x.sourceWeekday) && x.sourceWeekday <= 7
  && uuid(x.sourceRoutineId) && counter(x.sourceVersion)
  || x.sourceWeekday === null && x.sourceRoutineId === null && x.sourceVersion === null

function deloadOrigin(x: unknown): x is DeloadOrigin {
  if (!object(x) || !uuid(x.periodId) || !uuid(x.planId) || !counter(x.version) || !calendarDate(x.date) || !validZone(x.timeZone)) return false
  const { content, initialSource } = x
  return object(content) && name(content.label) && array(content.weights, originWeight) && array(content.cardio, originCardio)
    && object(initialSource) && name(initialSource.label) && calendarDate(initialSource.date)
    && array(initialSource.weights, w => object(w) && sourcePlacement(w) && originWeight(w.original) && weightKg(w.weightKg) && targets(w))
    && array(initialSource.cardio, c => object(c) && sourcePlacement(c) && originCardio(c.original) && cardioPlan(c.target))
}

function sealedJson(value: unknown) {
  return JSON.stringify(value, (_key, entry: unknown) => object(entry)
    ? Object.fromEntries(Object.entries(entry).sort(([a], [b]) => a.localeCompare(b))) : entry)
}
export function sameSealedWorkout(a: Pick<Session, 'startedAt' | 'initialPlan'>, b: Pick<Session, 'startedAt' | 'initialPlan'>) {
  return a.startedAt === b.startedAt && (a.initialPlan.routineId === null || b.initialPlan.routineId === null
    ? sealedJson(a.initialPlan) === sealedJson(b.initialPlan) : JSON.stringify(a.initialPlan) === JSON.stringify(b.initialPlan))
}

export function sessionSourceChanged(known: Session | null | undefined, next: Session) {
  return known?.id === next.id && (known.initialPlan.routineId === null || next.initialPlan.routineId === null)
    && !sameSealedWorkout(known, next)
}

export function initialPlan(v: unknown): v is InitialPlan {
  if (!object(v) || v.schemaVersion !== 2 || !name(v.routineName) || !counter(v.routineVersion)) return false
  const deload = v.routineId === null
  if (!array(v.weightExercises, x => object(x) && uuid(x.sessionExerciseId) && uuid(x.sourcePlacementId) && plannedWeight(x)
    && (deload ? x.approvedWeightKg === null : weightKg(x.approvedWeightKg)))
    || !array(v.cardioActivities, x => object(x) && uuid(x.sessionActivityId) && uuid(x.sourcePlacementId) && cardioPlan(x.plan))) return false
  if (!deload) return uuid(v.routineId) && v.deloadOrigin === undefined
  const origin = v.deloadOrigin
  if (!deloadOrigin(origin) || origin.version !== v.routineVersion || origin.content.label !== v.routineName
    || origin.content.weights.length !== v.weightExercises.length || origin.content.cardio.length !== v.cardioActivities.length) return false
  const weights = v.weightExercises as InitialPlan['weightExercises']
  const cardio = v.cardioActivities as InitialPlan['cardioActivities']
  return new Set([...weights.map(w => w.sessionExerciseId), ...cardio.map(c => c.sessionActivityId)]).size === weights.length + cardio.length
    && unique([...origin.content.weights, ...origin.content.cardio])
    && weights.every((w, i) => {
      const original = origin.content.weights[i]
      return w.sourcePlacementId === original.id && original.deletedAt === null
        && w.standardExerciseId === original.standardExerciseId && w.exerciseName === original.exerciseName
        && w.manufacturerId === original.manufacturerId && w.loadType === original.loadType
        && w.setCount === original.setCount && w.minReps === original.minReps && w.maxReps === original.maxReps
        && w.initialWeightKg === original.initialWeightKg
    })
    && cardio.every((c, i) => c.sourcePlacementId === origin.content.cardio[i].id && origin.content.cardio[i].deletedAt === null
      && sealedJson(c.plan) === sealedJson(origin.content.cardio[i].plan))
}

export function deloadSnapshot(value: Snapshot) {
  return value.approvalRequests.length === 0 && value.performedSets.every(s => s.weightContext.kind === 'TODAY_ONLY')
}

export function assessmentMatchesPlan(plan: InitialPlan, result: CompletionAssessment | null) {
  if (result === null) return true
  const recordOnly = result.ruleVersion === 'deload-record-only-v1'
  return plan.routineId !== null ? !recordOnly : recordOnly && result.overallWeightPlanComplete === null
    && !result.pendingApprovals?.length
    && result.exercises.every(e => !e.eligible && e.advice === 'UNAVAILABLE' && e.comparisonContext === null && e.benchmarkEvidence === null)
}
export function approvalResults(v: unknown): v is ApprovalResult[] {
  return array(v, x => object(x) && uuid(x.id) && uuid(x.sessionExerciseId) && counter(x.sequence) && ['APPLIED', 'PENDING', 'NOT_APPLIED'].includes(String(x.status))
    && nullable(x.reason, text) && nullable(x.approvalEventId, uuid) && nullable(x.routineVersionBefore, counter) && nullable(x.routineVersionAfter, counter)
    && nullable(x.resolvedAt, instant) && nullable(x.resolvedByRequestId, uuid))
}
function weightContext(v: unknown) {
  return object(v) && (v.kind === 'APPROVAL_REQUEST' ? uuid(v.requestId) : ['INITIAL_APPROVED', 'TODAY_ONLY', 'UNVERIFIED'].includes(String(v.kind)) && v.requestId === null)
}
export function weightTiming(v:unknown):boolean{
 if(!object(v)||v.schemaVersion!==1||typeof v.complete!=='boolean'||!Array.isArray(v.intervals)||v.intervals.length>10000)return false
 let end=-Infinity,total=0
 for(const row of v.intervals){if(!object(row)||!instant(row.startedAt)||!instant(row.endedAt)||!uuid(row.sessionExerciseId)||!uuid(row.attemptId)||!count(row.setOrdinal))return false;const a=Date.parse(row.startedAt),b=Date.parse(row.endedAt);if(a<end||b<=a)return false;end=b;total+=b-a}
 return total<=86400000
}
function timeline(value: unknown) {
  if (!object(value) || value.schemaVersion !== 1 || !instant(value.throughAt) || typeof value.complete !== 'boolean'
    || !Array.isArray(value.phases) || value.phases.length > 10000) return false
  let end = -Infinity
  const through = Date.parse(value.throughAt)
  for (const row of value.phases) {
    if (!object(row) || !['PREPARE_OR_MOVE', 'WEIGHT', 'REST', 'CARDIO', 'COMPLETED_WAIT'].includes(String(row.phase))
      || !instant(row.startedAt) || !instant(row.endedAt) || !nullable(row.sessionExerciseId, uuid)) return false
    const start = Date.parse(row.startedAt), nextEnd = Date.parse(row.endedAt)
    if (start < end || nextEnd <= start || nextEnd > through) return false
    end = nextEnd
  }
  return true
}
export function workoutTiming(value: unknown, closed = true) {
  if (!object(value) || !counter(value.officialWorkoutMs) || !nullable(value.knownWorkoutMs, counter)
    || !nullable(value.observedWeightMs, counter) || !counter(value.cardioActiveMs) || (closed ? !nullable(value.nonPerformingMs, counter) : value.nonPerformingMs !== undefined && !nullable(value.nonPerformingMs, counter))) return false
  if (value.timingStatus === 'COMPLETE') return value.officialWorkoutMs === value.knownWorkoutMs
  return value.officialWorkoutMs === '0' && (value.timingStatus === 'PARTIAL' && value.knownWorkoutMs !== null
    || value.timingStatus === 'UNAVAILABLE' && value.knownWorkoutMs === null)
}
export function validActiveMs(activeMs: unknown): activeMs is number {
  return typeof activeMs === 'number' && activeMs >= 1000 && activeMs <= 86400000 && activeMs % 1000 === 0
}

export function automaticCardioMs(timerMs: number) {
  if (!Number.isSafeInteger(timerMs) || timerMs < 500 || timerMs > 86400000) return null
  return Number(roundedDurationMs(timerMs)) * 1000
}

export function validCardioTime(timerMs: unknown, activeMs: unknown, corrected: unknown) {
  return typeof timerMs === 'number' && Number.isSafeInteger(timerMs) && timerMs >= 0
    && validActiveMs(activeMs) && typeof corrected === 'boolean' && (corrected || activeMs === automaticCardioMs(timerMs))
}

export function snapshot(v: unknown): v is Snapshot {
  return object(v) && (v.originalCombinationChanged === undefined || v.originalCombinationChanged === true) && (v.weightTiming === undefined || weightTiming(v.weightTiming)) && (v.timeline === undefined || timeline(v.timeline)) && array(v.sessionExercises, x => object(x) && uuid(x.id) && (x.kind === 'WEIGHT' ? uuid(x.standardExerciseId) && (x.replacesInitialExerciseId === undefined || uuid(x.replacesInitialExerciseId) && x.replacesInitialExerciseId !== x.id) : x.kind === 'CARDIO' && nullable(x.standardExerciseId, uuid) && x.replacesInitialExerciseId === undefined))
    && object(v.appliedPlan) && v.appliedPlan.schemaVersion === 2
    && array(v.appliedPlan.weightExercises, x => object(x) && uuid(x.sessionExerciseId) && targets(x) && equipment(x))
    && array(v.appliedPlan.cardioActivities, x => object(x) && uuid(x.sessionActivityId) && cardioPlan(x.plan))
    && array(v.performedSets, x => object(x) && uuid(x.id) && uuid(x.sessionExerciseId) && count(x.ordinal) && weightKg(x.weightKg) && repetitions(x.reps) && instant(x.completedAt) && weightContext(x.weightContext) && equipment(x)
      && (x.loadType === 'BODYWEIGHT'
        ? object(x.bodyweightLoad) && Object.keys(x.bodyweightLoad).length === 1 && weightKg(x.bodyweightLoad.additionalWeightKg)
        : x.bodyweightLoad === undefined))
    && array(v.cardioResults, x => object(x) && uuid(x.id) && uuid(x.sessionActivityId) && instant(x.occurredAt)
      && (x.status === 'SKIPPED' ? nullable(x.startedAt, instant) && x.result === null : x.status === 'COMPLETED' && instant(x.startedAt) && object(x.result)
        && validCardioTime(x.result.timerMs, x.result.activeMs, x.result.corrected) && nullable(x.result.distanceKm, decimal) && nullable(x.result.averageBpm, count) && (x.result.measurement === undefined || cardioMeasurement(x.result.measurement))))
    && array(v.deletedPerformedSetIds, uuid) && array(v.deletedCardioResultIds, uuid)
    && array(v.approvalRequests, x => object(x) && uuid(x.id) && uuid(x.sessionExerciseId) && counter(x.sequence) && nullable(x.previousRequestId, uuid)
      && counter(x.expectedRoutineVersion) && weightKg(x.previousApprovedWeightKg) && weightKg(x.nextApprovedWeightKg) && instant(x.occurredAt))
}
function contextFields(c: unknown): c is Record<string, unknown> {
  return object(c) && uuid(c.routineId) && uuid(c.sourcePlacementId) && uuid(c.standardExerciseId)
    && setCount(c.plannedSetCount) && repetitions(c.minReps) && repetitions(c.maxReps)
    && c.minReps <= c.maxReps && weightKg(c.approvedWeightKg) && c.unit === 'KG'
}
function benchmarkEvidence(b: unknown): b is import('./types.ts').BenchmarkEvidence {
  return object(b) && uuid(b.sessionId) && counter(b.sessionVersion) && instant(b.endedAt)
    && array(b.performedSetIds, uuid) && array(b.reps, repetitions) && b.performedSetIds.length === b.reps.length
    && counter(b.repsSum) && b.reps.reduce<bigint>((n, reps) => n + BigInt(reps as number), 0n) === BigInt(b.repsSum) && text(b.ruleVersion)
}
export function sessionBenchmarks(value: unknown): value is import('./types.ts').SessionBenchmarks {
  return object(value) && uuid(value.sessionId) && counter(value.version) && counter(value.writerEpoch)
    && array(value.items, item => object(item) && uuid(item.sessionExerciseId)
      && nullable(item.context, c => contextFields(c) && equipment(c))
      && (item.benchmark === null ? text(item.reasonCode) : item.reasonCode === null
        && object(item.context) && benchmarkEvidence(item.benchmark)
        && item.benchmark.ruleVersion === 'task009-completion-v2' && item.benchmark.reps.length === item.context.plannedSetCount))
}
export function assessment(v: unknown): v is CompletionAssessment {
  return object(v) && v.schemaVersion === 2
    && ['task009-completion-v1', 'task009-completion-v2', 'deload-record-only-v1'].includes(String(v.ruleVersion))
    && counter(v.sessionVersion) && instant(v.assessedAt)
    && (v.overallWeightPlanComplete === null || typeof v.overallWeightPlanComplete === 'boolean')
    && (v.ruleVersion !== 'task009-completion-v2' || array(v.pendingApprovals, p => object(p) && uuid(p.sessionExerciseId)
      && uuid(p.sourcePlacementId) && nullable(p.approvalEventId, uuid) && array(p.requestIds, uuid) && p.requestIds.length > 0
      && object(p.combination) && uuid(p.combination.standardExerciseId) && equipment(p.combination)))
    && array(v.exercises, x => object(x) && uuid(x.sessionExerciseId) && typeof x.eligible === 'boolean' && array(x.reasonCodes, text)
      && nullable(x.comparisonContext, c => contextFields(c) && (v.ruleVersion === 'task009-completion-v1' || equipment(c)))
      && array(x.evaluatedPerformedSetIds, uuid) && array(x.evaluatedReps, repetitions) && counter(x.repsSum)
      && ['INCREASE', 'DECREASE', 'MAINTAIN', 'UNAVAILABLE'].includes(String(x.advice)) && text(x.adviceReason)
      && nullable(x.benchmarkEvidence, benchmarkEvidence))
}
export const achievementStatus = (v: unknown) => typeof v === 'string' && ['FULL', 'PARTIAL', 'BELOW', 'UNVERIFIABLE'].includes(v)
const counts = (v: unknown) => object(v) && [v.planned, v.completed, v.unknown].every(n => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0)
export const achievement = (v: unknown) => object(v) && counter(v.plannedExercises) && counter(v.completedExercises)
  && counter(v.unverifiableExercises) && counter(v.performedExercises) && achievementStatus(v.displayStatus) && counts(v.weight) && counts(v.cardio)
const achievementDetail = (v: unknown) => object(v) && uuid(v.sessionExerciseId) && uuid(v.initialSlotId)
  && (v.kind === 'WEIGHT' || v.kind === 'CARDIO') && achievementStatus(v.status) && array(v.reasonCodes, text)
export function session(v: unknown): v is Session {
  if (!(object(v) && uuid(v.userId) && counter(v.dataGeneration) && uuid(v.id) && status(v.status) && counter(v.version)
    && instant(v.startedAt) && nullable(v.timingEditorStartedAt, instant) && workoutTiming(v.timing, v.status !== 'ACTIVE')
    && (v.status === 'ACTIVE' && v.recordCorrected === undefined || typeof v.recordCorrected === 'boolean') && text(v.workoutDate) && /^\d{4}-\d{2}-\d{2}$/.test(v.workoutDate) && text(v.startedTimeZone)
    && uuid(v.editorDeviceId) && counter(v.writerEpoch) && counter(v.localRevision) && instant(v.lastWorkoutSyncedAt)
    && initialPlan(v.initialPlan) && nullable(v.lastSnapshotSavedAt, instant) && object(v.snapshot) && snapshot(v.snapshot.state)
    && (v.loadSemanticsByExercise === undefined || loadSemanticsByExercise(v.loadSemanticsByExercise))
    && approvalResults(v.snapshot.approvalResults) && array(v.snapshot.recordedContexts, x => object(x) && uuid(x.setId) && text(x.approvalStateAtRecording) && nullable(x.approvedWeightKgAtRecording, weightKg))
    && nullable(v.endedAt, instant) && nullable(v.closedAt, instant) && nullable(v.deletedAt, instant) && nullable(v.completionAssessment, assessment) && nullable(v.achievement, achievement) && array(v.achievementDetails, achievementDetail))) return false
  const { initialPlan: plan, snapshot: saved, completionAssessment, startedAt } = v as unknown as Session
  if (!assessmentMatchesPlan(plan, completionAssessment)) return false
  if (plan.routineId !== null) return v.deloadPeriodId === undefined && v.deloadPlanId === undefined
  return v.deloadPeriodId === plan.deloadOrigin.periodId && v.deloadPlanId === plan.deloadOrigin.planId
    && v.workoutDate === plan.deloadOrigin.date && v.startedTimeZone === plan.deloadOrigin.timeZone
    && dateInZone(new Date(startedAt), plan.deloadOrigin.timeZone).padStart(10, '0') === plan.deloadOrigin.date
    && (v.status === 'FINISHED') === (completionAssessment !== null)
    && deloadSnapshot(saved.state) && saved.approvalResults.length === 0
    && saved.recordedContexts.every(c => c.approvalStateAtRecording === 'TODAY_ONLY' && c.approvedWeightKgAtRecording === null)
}
/** Normalize user drafts without rounding or binary floating-point conversion. */
export function decimalDraft(value: string): string {
  const trimmed = value.trim()
  if (!/^\d+(\.\d{0,6})?$/.test(trimmed)) throw new Error(/^\d+\.\d+$/.test(trimmed) ? '소수점 여섯 자리까지 입력해 주세요.' : '0 이상의 숫자로 입력해 주세요.')
  const [whole, fraction = ''] = trimmed.split('.')
  const result = (whole.replace(/^0+(?=\d)/, '') || '0') + (fraction.replace(/0+$/, '') ? '.' + fraction.replace(/0+$/, '') : '')
  if (!decimal(result)) throw new Error('허용 중량 범위를 확인해 주세요.')
  return result
}
export function weightDraft(value: string): string {
  const result = decimalDraft(value)
  if (!weightKg(result)) throw new Error(`중량을 0~${MAX_WEIGHT_KG}kg 범위로 입력해 주세요.`)
  return result
}

export function countDraft(value: string, maximum = 2147483647): number {
  if (!/^\d+$/.test(value.trim())) throw new Error('양의 정수를 입력해 주세요.')
  const result = Number(value.trim())
  if (!count(result) || result > maximum) throw new Error(`1~${maximum} 범위의 정수를 입력해 주세요.`)
  return result
}

export function weightReview(v: unknown): v is import('./types.ts').WeightReview {
  return object(v) && v.schemaVersion === 1 && v.ruleVersion === 'workout-weight-review-v1' && counter(v.sessionVersion) && instant(v.assessedAt)
    && array(v.exercises, e => object(e) && uuid(e.sessionExerciseId) && ['INCREASE','DECREASE','MAINTAIN','UNAVAILABLE'].includes(String(e.advice))
      && array(e.reasonCodes,text) && nullable(e.referenceWeightKg,weightKg) && setCount(e.plannedSetCount) && Number.isSafeInteger(e.completedSetCount) && Number(e.completedSetCount)>=0
      && repetitions(e.minReps) && repetitions(e.maxReps) && Number(e.minReps)<=Number(e.maxReps) && typeof e.incomplete==='boolean'
      && array(e.sets,s=>object(s)&&uuid(s.performedSetId)&&count(s.ordinal)&&repetitions(s.reps)&&typeof s.contributes==='boolean')
      && e.completedSetCount===e.sets.length && e.incomplete===(e.completedSetCount<Number(e.plannedSetCount))
      && (!['INCREASE','DECREASE'].includes(String(e.advice)) || weightKg(e.referenceWeightKg)))
}
