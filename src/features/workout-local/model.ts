import { roundedDurationMs } from '../../components/duration.ts'
import { defaultRestPolicy } from '../workout-online/workout-settings.ts'
import type { RestPolicy } from '../workout-online/types.ts'
import type { ActiveWeightContext, CardioPlan, Equipment, LoadSemantics, Session } from '../workout-online/types.ts'
import { newId } from '../../id.ts'
import { count, counter, MAX_SETS, weightDraft, snapshot, targets, cardioPlan, uuid, equipment } from '../workout-online/validation.ts'
import type { CardioTimer, LocalWorkout, SetDraft } from './types.ts'
import { slotKey } from './types.ts'
import { estimatedCardioDistance } from '../workout-online/cardio-measurement.ts'
import { supportsCardioMotion } from '../workout-online/cardio-draft.ts'
import { defaultRestAlerts, REST_TEST_MIDDLE_SECONDS, REST_TEST_SECONDS } from '../workout-flow/rest-alerts.ts'
import type { RestAlerts } from '../workout-flow/rest-alerts.ts'
import { WorkoutActionError } from './action-error.ts'
import { cardioCompletionInput, setCompletionInput } from './completion-input.ts'
import { matchesOriginalCombination } from '../workout-online/approval-weight.ts'
import { initializeSessionClock } from './session-clock.ts'
import { actualSetWeight } from '../workout-online/bodyweight-load.ts'

export function increment(value: string) {
  const next = (BigInt(value) + 1n).toString()
  if (!counter(next)) throw new Error('이 운동에서 저장할 수 있는 횟수를 넘었어요. 운동을 종료해 주세요.')
  return next
}
export function createLocalWorkout(server: Session): LocalWorkout {
  const state = structuredClone(server.snapshot.state)
  const deload = server.initialPlan.routineId === null
  const weights: LocalWorkout['weights'] = {}
  for (const e of state.appliedPlan.weightExercises) {
    const origin = server.initialPlan.weightExercises.find(x => x.sessionExerciseId === e.sessionExerciseId)
    const initial = origin?.loadType === e.loadType ? origin : undefined
    const last = state.performedSets.filter(x => x.sessionExerciseId === e.sessionExerciseId && x.loadType === e.loadType)
      .reduce<(typeof state.performedSets)[number] | undefined>((latest, set) =>
        !latest || Date.parse(set.completedAt) >= Date.parse(latest.completedAt) ? set : latest, undefined)
    // A prior request/record is historical context, never an implicit new approval.
    weights[e.sessionExerciseId] = { value: last ? actualSetWeight(last) : (deload ? initial?.initialWeightKg : initial?.approvedWeightKg) ?? '0',
      ...(!origin && !last && !deload ? { initial: true } : {}),
      context: deload || last?.weightContext.kind === 'UNVERIFIED' ? { kind: 'TODAY_ONLY', requestId: null }
        : last?.weightContext ?? { kind: initial ? 'INITIAL_APPROVED' : 'TODAY_ONLY', requestId: null } }
  }
  const workout: LocalWorkout = { schemaVersion: 2, userId: server.userId, dataGeneration: server.dataGeneration, sessionId: server.id, editorDeviceId: server.editorDeviceId,
    writerEpoch: server.writerEpoch, startedAt: server.startedAt, initialPlan: structuredClone(server.initialPlan), snapshot: state,
    editVersion: '0', localRevision: server.localRevision, serverRevision: server.localRevision, serverVersion: server.version, syncState: 'CLEAN',
    recordedContexts: structuredClone(server.snapshot.recordedContexts), approvalResults: structuredClone(server.snapshot.approvalResults),
    presence: Object.fromEntries([...state.performedSets, ...state.cardioResults].map(x => [x.id, 'SERVER_CONFIRMED'])), cancelled: { sets: [], cardio: [] },
    loadSemanticsByExercise: { ...server.loadSemanticsByExercise },
    drafts: {}, weights, timers: {}, exerciseNames: Object.fromEntries(server.initialPlan.weightExercises.map(x => [x.sessionExerciseId, x.exerciseName])),
    currentExerciseId: state.appliedPlan.weightExercises.find(e => !weightDone(state, e.sessionExerciseId))?.sessionExerciseId
      ?? state.appliedPlan.cardioActivities.find(a => !state.cardioResults.some(r => r.sessionActivityId === a.sessionActivityId))?.sessionActivityId
      ?? state.appliedPlan.cardioActivities.at(-1)?.sessionActivityId ?? state.appliedPlan.weightExercises.at(-1)?.sessionExerciseId ?? '',
    startedWeights: {}, preparationFrom: {},
    warmupCompleted: server.localRevision !== '0' || state.performedSets.length > 0 || state.cardioResults.length > 0 || !state.appliedPlan.weightExercises.length,
    rests: {} }
  initializeSessionClock(workout, server, Date.now())
  return workout
}
export const emptyTimer = (): CardioTimer => ({ startedAt: null, runningSince: null, accumulatedMs: 0, segments: [], distance: '', speed: '', bpm: '', correctedSeconds: null, reviewing: false })
function eventTime(workout: LocalWorkout, now: number) {
  if (!Number.isSafeInteger(now) || now < Date.parse(workout.startedAt)) throw new WorkoutActionError('기기의 시간이 운동을 시작한 시간보다 이전이에요. 날짜·시간 설정을 확인해 주세요.')
  return new Date(now).toISOString()
}
function freshId(workout: LocalWorkout, randomId: () => string) {
  const id = randomId(), state = workout.snapshot
  if (!uuid(id) || [...state.sessionExercises, ...state.performedSets, ...state.cardioResults, ...state.approvalRequests, ...workout.cancelled.sets, ...workout.cancelled.cardio].some(x => x.id === id)
    || state.deletedPerformedSetIds.includes(id) || state.deletedCardioResultIds.includes(id)) throw new Error('세트를 저장하지 못했어요. 다시 시도해 주세요.')
  return id
}
export function restSeconds(policy: RestPolicy, maxReps: number) {
  return policy.find(interval => maxReps >= interval.minReps
    && (interval.maxReps === null || maxReps <= interval.maxReps))?.seconds ?? 0
}
export function exerciseRest(workout: LocalWorkout, id = workout.currentExerciseId) {
  return workout.rests[id]
}
export function latestRestForAudio(workout: LocalWorkout) {
  // Other exercises can retain their own rest display after the latest set was completed.
  const sets = workout.snapshot.performedSets
  const latest = workout.restAudioSetId
    ? sets.find(set => set.id === workout.restAudioSetId)
    : sets.reduce<typeof sets[number] | undefined>(
      (a, b) => !a || Date.parse(b.completedAt) >= Date.parse(a.completedAt) ? b : a, undefined)
  if (!latest) return undefined
  const rest = exerciseRest(workout, latest.sessionExerciseId)
  return rest?.ordinal === latest.ordinal && Date.parse(rest.startedAt) === Date.parse(latest.completedAt) ? rest : undefined
}

export function restRemaining(workout: LocalWorkout, now: number, id = workout.currentExerciseId) {
  const rest = exerciseRest(workout, id)
  return rest ? Math.max(0, Math.ceil((Date.parse(rest.endsAt) - now) / 1000)) : 0
}
export function weightDone(snapshot: LocalWorkout['snapshot'], id: string) {
  const plan = snapshot.appliedPlan.weightExercises.find(e => e.sessionExerciseId === id)
  return !!plan && snapshot.performedSets.filter(s => s.sessionExerciseId === id).length >= plan.setCount
}
export function nextWeightOrdinal(workout: LocalWorkout, id: string) {
  if (weightDone(workout.snapshot, id) || !workout.snapshot.appliedPlan.weightExercises.some(e => e.sessionExerciseId === id)) return
  const unavailable = new Set(workout.excludedSetOrdinals?.[id])
  for (const set of workout.snapshot.performedSets) if (set.sessionExerciseId === id) unavailable.add(set.ordinal)
  let ordinal = 1
  while (unavailable.has(ordinal)) ordinal++
  return ordinal
}
export function weightStarted(workout: LocalWorkout, id: string) {
  return !!workout.startedWeights?.[id] || workout.snapshot.performedSets.some(s => s.sessionExerciseId === id)
}
export function completeWarmup(workout: LocalWorkout, now: number) {
  if (workout.warmupCompleted !== false) return
  workout.warmupCompletedAt = eventTime(workout, now)
  workout.warmupCompleted = true
}
export function startExercise(workout: LocalWorkout, id: string, now: number) {
  if (workout.warmupCompleted === false || workout.currentExerciseId !== id) throw new WorkoutActionError('현재 준비 중인 종목을 확인해 주세요.')
  if (workout.snapshot.appliedPlan.weightExercises.some(e => e.sessionExerciseId === id)) {
    if (weightDone(workout.snapshot, id) || weightStarted(workout, id)) return
    const starts = workout.startedWeights ??= {}
    starts[id] = eventTime(workout, now)
  } else {
    timerAction(workout, id, 'start', now)
  }
  if (workout.preparationFrom) delete workout.preparationFrom[id]
}
export function preparationCompletedAt(workout: LocalWorkout, id: string) {
  const recordId = workout.preparationFrom?.[id]
  if (!recordId) return
  const set = workout.snapshot.performedSets.find(s => s.id === recordId)
  return set && weightDone(workout.snapshot, set.sessionExerciseId) ? set.completedAt
    : workout.snapshot.cardioResults.find(c => c.id === recordId)?.occurredAt
}
export function exerciseOrder(snapshot: LocalWorkout['snapshot']) {
  return [...snapshot.appliedPlan.weightExercises.map(e => e.sessionExerciseId), ...snapshot.appliedPlan.cardioActivities.map(c => c.sessionActivityId)]
}
export function exercisePreparationStartedAt(workout: LocalWorkout, id: string) {
  const anchored = preparationCompletedAt(workout, id)
  if (anchored) return anchored
  const { snapshot } = workout, order = exerciseOrder(snapshot)
  const previous = order[order.indexOf(id) - 1]
  if (previous && weightDone(snapshot, previous)) {
    const completedAt = snapshot.performedSets.reduce<string | undefined>((latest, set) =>
      set.sessionExerciseId === previous && (!latest || Date.parse(set.completedAt) > Date.parse(latest)) ? set.completedAt : latest, undefined)
    if (completedAt) return completedAt
  }
  return snapshot.cardioResults.find(r => r.sessionActivityId === previous && r.status === 'COMPLETED')?.occurredAt
    ?? workout.warmupCompletedAt ?? workout.startedAt
}
/** Called inside the same durable transaction as the new completion record. */
export function advanceAfterCompletion(workout: LocalWorkout, id: string) {
  if (workout.currentExerciseId !== id) return
  const { snapshot } = workout
  const weight = weightDone(snapshot, id)
  const record = weight ? snapshot.performedSets.findLast(s => s.sessionExerciseId === id)
    : snapshot.cardioResults.find(c => c.sessionActivityId === id && c.status === 'COMPLETED')
  if (!record) return
  const order = exerciseOrder(snapshot)
  const next = order.slice(order.indexOf(id) + 1).find(target => !weightDone(snapshot, target) && !snapshot.cardioResults.some(c => c.sessionActivityId === target))
  if (!next) return
  if (!weightStarted(workout, next) && !workout.timers[next]?.startedAt) {
    const origins = workout.preparationFrom ??= {}
    origins[next] = record.id
  }
  // Keep the existing finish/continue choice at the WEIGHT → CARDIO boundary.
  if (!weight || snapshot.appliedPlan.weightExercises.some(e => e.sessionExerciseId === next)) workout.currentExerciseId = next
}
export function draftFor(workout: LocalWorkout, id: string, ordinal: number): SetDraft {
  return { weight: workout.weights[id]?.value ?? '', reps: '', ...workout.drafts[slotKey(id, ordinal)] }
}
export function editDraft(workout: LocalWorkout, id: string, ordinal: number, patch: Partial<ReturnType<typeof draftFor>>) {
  requireWeight(workout, id)
  if (!count(ordinal) || workout.snapshot.performedSets.some(x => x.sessionExerciseId === id && x.ordinal === ordinal)) throw new WorkoutActionError('완료한 세트는 먼저 완료 취소해 주세요.')
  const key = slotKey(id, ordinal)
  workout.drafts[key] = { ...workout.drafts[key], ...patch }
}
function requireWeight(workout: LocalWorkout, id: string) {
  const e = workout.snapshot.appliedPlan.weightExercises.find(x => x.sessionExerciseId === id)
  if (!e) throw new WorkoutActionError('지금 계획에 없는 운동이에요.')
  return e
}
export function completeSet(workout: LocalWorkout, id: string, ordinal: number, now: number, randomId = newId,
  alerts: Partial<RestAlerts> = defaultRestAlerts, policy: RestPolicy = defaultRestPolicy) {
  const plan = requireWeight(workout, id)
  if (!count(ordinal) || workout.snapshot.performedSets.some(x => x.sessionExerciseId === id && x.ordinal === ordinal)) throw new WorkoutActionError('이미 완료한 세트예요.')
  if (workout.snapshot.performedSets.filter(set => set.sessionExerciseId === id).length >= MAX_SETS)
    throw new WorkoutActionError(`종목마다 최대 ${MAX_SETS}세트까지 완료할 수 있어요.`)
  const draft = draftFor(workout, id, ordinal), { weightKg, reps, bodyweightLoad } = setCompletionInput(draft, plan.loadType)
  const completedAt = eventTime(workout, now), selected = workout.weights[id]
  let context: ActiveWeightContext = selected?.context ?? { kind: 'TODAY_ONLY', requestId: null }
  const approved = context.kind === 'INITIAL_APPROVED' ? workout.initialPlan.weightExercises.find(x => x.sessionExerciseId === id)?.approvedWeightKg
    : context.kind === 'APPROVAL_REQUEST' ? workout.snapshot.approvalRequests.find(x => x.id === context.requestId)?.nextApprovedWeightKg : null
  if (approved !== weightKg) context = { kind: 'TODAY_ONLY', requestId: null }
  const approval = context.kind === 'APPROVAL_REQUEST' ? workout.snapshot.approvalRequests.find(x => x.id === context.requestId) : null
  if (approval && Date.parse(approval.occurredAt) > now) throw new WorkoutActionError('기기의 시간이 중량을 승인한 시간보다 이전이에요. 날짜·시간 설정을 확인해 주세요.')
  const attempt = workout.clock?.attempt
  const setId = attempt?.sessionExerciseId === id && attempt.setOrdinal === ordinal ? attempt.attemptId : randomId()
  const performed = { id: freshId(workout, () => setId), sessionExerciseId: id, ordinal, weightKg, reps, completedAt, weightContext: { ...context }, manufacturerId: plan.manufacturerId, loadType: plan.loadType,
    ...(bodyweightLoad ? { bodyweightLoad } : {}) }
  if (selected?.initial) workout.weights[id] = { value: weightKg, context }
  workout.snapshot.performedSets.push(performed); workout.presence[performed.id] = 'LOCAL_ONLY'
  workout.restAudioSetId = performed.id
  // Preserve the original input text, including trailing decimal zeros.
  workout.drafts[slotKey(id, ordinal)] = draft
  const { rests } = workout
  const seconds = alerts.testMode ? REST_TEST_SECONDS : restSeconds(policy, plan.maxReps)
  if (!seconds || weightDone(workout.snapshot, id)) delete rests[id]
  else {
    const middleAt = alerts.testMode ? REST_TEST_MIDDLE_SECONDS : alerts.middleAt ?? defaultRestAlerts.middleAt
    const audio = { sound: alerts.sound ?? defaultRestAlerts.sound, middle: alerts.middle ?? defaultRestAlerts.middle,
      volume: alerts.volume ?? defaultRestAlerts.volume }
    rests[id] = { startedAt: completedAt, endsAt: new Date(now + seconds * 1000).toISOString(), seconds, sessionExerciseId: id, ordinal, middleAt, audio }
  }
}
export function undoSet(workout: LocalWorkout, recordId: string) {
  const record = workout.snapshot.performedSets.find(x => x.id === recordId)
  if (!record) throw new WorkoutActionError('완료 기록을 찾지 못했어요.')
  const starts = workout.startedWeights ??= {}
  starts[record.sessionExerciseId] ??= record.completedAt
  workout.cancelled.sets.push(structuredClone(record))
  // Local-only tombstones stay in cancelled, not in a server deletion list for nonexistent rows.
  // Unknown delivery must be reconciled in 5C; it is never silently treated as local-only.
  if (workout.presence[record.id] !== 'LOCAL_ONLY') workout.snapshot.deletedPerformedSetIds.push(record.id)
  if (!workout.presence[record.id] || workout.presence[record.id] === 'UNKNOWN') { workout.presence[record.id] = 'UNKNOWN'; workout.syncState = 'UNKNOWN' }
  workout.snapshot.performedSets = workout.snapshot.performedSets.filter(x => x.id !== recordId)
  const draft = workout.drafts[slotKey(record.sessionExerciseId, record.ordinal)] ??= { reps: String(record.reps) }
  const working = workout.weights[record.sessionExerciseId]?.value
  if (draft.weight === undefined || working !== undefined && actualSetWeight(record) !== working) {
    draft.weight = working ?? actualSetWeight(record)
  }
  if (exerciseRest(workout, record.sessionExerciseId)?.ordinal === record.ordinal) delete workout.rests[record.sessionExerciseId]
}
export function changeWeight(workout: LocalWorkout, id: string, value: string, approve: boolean, now: number, randomId = newId) {
  requireWeight(workout, id)
  const weight = weightDraft(value)
  let context: ActiveWeightContext = { kind: 'TODAY_ONLY', requestId: null }
  if (approve) {
    if (workout.initialPlan.routineId === null) throw new WorkoutActionError('디로딩 중량은 이번 운동에만 적용할 수 있어요.')
    const resolving = workout.pendingResolution
    if (resolving && !resolving.rejected && resolving.request.sessionExerciseId === id) throw new WorkoutActionError('이 운동의 중량 승인 결과를 먼저 확인해 주세요. 오늘만 변경은 계속할 수 있어요.')
    const initial = workout.initialPlan.weightExercises.find(x => x.sessionExerciseId === id)
    if (!initial || !matchesOriginalCombination(workout.initialPlan, workout.snapshot, id)) throw new WorkoutActionError('원래 루틴의 운동과 장비일 때만 중량을 승인할 수 있어요.')
    const previous = workout.snapshot.approvalRequests.filter(x => x.sessionExerciseId === id).sort((a, b) => BigInt(a.sequence) < BigInt(b.sequence) ? -1 : 1).at(-1)
    const occurredAt = eventTime(workout, now)
    if (previous && Date.parse(previous.occurredAt) > now) throw new WorkoutActionError('기기의 시간이 앞서 승인한 시간보다 이전이에요. 날짜·시간 설정을 확인해 주세요.')
    const request = { id: freshId(workout, randomId), sessionExerciseId: id, sequence: previous ? increment(previous.sequence) : '1', previousRequestId: previous?.id ?? null,
      expectedRoutineVersion: previous?.expectedRoutineVersion ?? workout.initialPlan.routineVersion,
      previousApprovedWeightKg: previous?.nextApprovedWeightKg ?? initial.approvedWeightKg, nextApprovedWeightKg: weight, occurredAt }
    workout.snapshot.approvalRequests.push(request); context = { kind: 'APPROVAL_REQUEST', requestId: request.id }
  }
  setWorkingWeight(workout, id, value, context)
}
function setWorkingWeight(workout: LocalWorkout, id: string, value: string, context: ActiveWeightContext) {
  workout.weights[id] = { value, context }
  for (const [key, draft] of Object.entries(workout.drafts)) {
    if (key.startsWith(id + ':') && !workout.snapshot.performedSets.some(x => slotKey(id, x.ordinal) === key && x.sessionExerciseId === id)) draft.weight = value
  }
}
export function updateTargets(workout: LocalWorkout, id: string, setCount: number, minReps: number, maxReps: number) {
  if (!targets({ setCount, minReps, maxReps })) throw new WorkoutActionError('세트와 반복 목표 범위를 확인해 주세요.')
  Object.assign(requireWeight(workout, id), { setCount, minReps, maxReps })
}
export function changeEquipment(workout: LocalWorkout, id: string, settings: Equipment) {
  if (!equipment(settings) || workout.loadSemanticsByExercise?.[id] === 'ASSISTANCE' && settings.loadType !== 'STACK') {
    throw new WorkoutActionError('장비 설정을 확인해 주세요.')
  }
  const current = requireWeight(workout, id)
  if (!workout.weights[id]?.initial && current.loadType !== settings.loadType &&
    (current.loadType === 'BODYWEIGHT' || settings.loadType === 'BODYWEIGHT')) {
    setWorkingWeight(workout, id, '0', { kind: 'TODAY_ONLY', requestId: null })
  }
  if (workout.initialPlan.weightExercises.some(p => p.sessionExerciseId === id)
    && (current.manufacturerId !== settings.manufacturerId || current.loadType !== settings.loadType)) workout.snapshot.originalCombinationChanged = true
  Object.assign(current, settings)
}
export function addWeight(workout: LocalWorkout, standardExerciseId: string, name: string, randomId = newId, settings: Equipment = { manufacturerId: null, loadType: null },
  loadSemantics?: LoadSemantics | null) {
  if (!uuid(standardExerciseId) || !equipment(settings)) throw new WorkoutActionError('표준 운동과 장비 설정을 확인해 주세요.')
  const id = freshId(workout, randomId)
  if (loadSemantics) (workout.loadSemanticsByExercise ??= {})[id] = loadSemantics
  const loadType = loadSemantics === 'ASSISTANCE' ? 'STACK' : settings.loadType
  workout.snapshot.sessionExercises.push({ id, kind: 'WEIGHT', standardExerciseId })
  workout.snapshot.appliedPlan.weightExercises.push({ sessionExerciseId: id, setCount: 3, minReps: 6, maxReps: 10, ...settings, loadType })
  workout.weights[id] = { value: '0', initial: true, context: { kind: 'TODAY_ONLY', requestId: null } }; workout.exerciseNames[id] = name; workout.currentExerciseId = id
}
export function replaceWeight(workout: LocalWorkout, id: string, standardExerciseId: string, name: string, randomId = newId, loadSemantics?: LoadSemantics | null) {
  const target = requireWeight(workout, id)
  if (workout.snapshot.performedSets.some(s => s.sessionExerciseId === id)) throw new WorkoutActionError('완료 기록을 먼저 취소해 주세요.')
  const index = workout.snapshot.appliedPlan.weightExercises.findIndex(e => e.sessionExerciseId === id)
  const source = workout.snapshot.sessionExercises.find(e => e.id === id)?.replacesInitialExerciseId ?? workout.initialPlan.weightExercises.find(p => p.sessionExerciseId === id)?.sessionExerciseId
  addWeight(workout, standardExerciseId, name, randomId, undefined, loadSemantics)
  const added = workout.currentExerciseId
  if (source) {
    workout.snapshot.sessionExercises.find(e => e.id === added)!.replacesInitialExerciseId = source
    workout.snapshot.originalCombinationChanged = true
  }
  updateTargets(workout, added, target.setCount, target.minReps, target.maxReps)
  removeExercise(workout, id)
  const plan = workout.snapshot.appliedPlan.weightExercises
  const addition = plan.splice(plan.findIndex(e => e.sessionExerciseId === added),1)[0]
  plan.splice(index,0,addition); workout.currentExerciseId = added
}
export function updateCardioPlan(workout: LocalWorkout, id: string, plan: CardioPlan, estimate = false) {
  if (!cardioPlan(plan) || plan.name.length > 100) throw new WorkoutActionError('유산소 이름(100자 이내)과 계획을 확인해 주세요.')
  const activity = workout.snapshot.appliedPlan.cardioActivities.find(x => x.sessionActivityId === id)
  if (!activity) throw new WorkoutActionError('지금 계획에 없는 유산소예요.')
  if (workout.snapshot.cardioResults.some(result => result.sessionActivityId === id)) throw new WorkoutActionError('이미 완료한 유산소의 계획은 바꿀 수 없어요.')
  const previous = activity.plan
  if (plan.standardExerciseId !== previous.standardExerciseId || plan.activityId !== previous.activityId
    || plan.kind !== previous.kind || plan.name !== previous.name) throw new WorkoutActionError('다른 유산소는 종목 교체로 적용해 주세요.')
  activity.plan = structuredClone(plan)
  const timer = workout.timers[id]
  if (timer?.reviewing) applyCardioEstimate(timer, plan, estimate)
}
export function addCardio(workout: LocalWorkout, plan: CardioPlan, randomId = newId) {
  if (!cardioPlan(plan) || plan.name.length > 100) throw new WorkoutActionError('유산소 이름(100자 이내)과 계획을 확인해 주세요.')
  const id = freshId(workout, randomId)
  workout.snapshot.sessionExercises.push({ id, kind: 'CARDIO', standardExerciseId: plan.standardExerciseId ?? null })
  workout.snapshot.appliedPlan.cardioActivities.push({ sessionActivityId: id, plan: structuredClone(plan) }); workout.currentExerciseId = id
}
export function replaceCardio(workout: LocalWorkout, id: string, plan: CardioPlan, randomId = newId) {
  const activities = workout.snapshot.appliedPlan.cardioActivities
  const index = activities.findIndex(activity => activity.sessionActivityId === id)
  if (index < 0 || workout.timers[id]?.startedAt || workout.snapshot.cardioResults.some(result => result.sessionActivityId === id)) {
    throw new WorkoutActionError('측정 시작 전의 유산소만 교체할 수 있어요.')
  }
  if (!plan.standardExerciseId || !plan.activityId) throw new WorkoutActionError('표준 유산소 종목을 선택해 주세요.')
  addCardio(workout, plan, randomId)
  activities.splice(index, 1, activities.pop()!)
  delete workout.timers[id]
}
export function removeExercise(workout: LocalWorkout, id: string) {
  if (workout.snapshot.performedSets.some(x => x.sessionExerciseId === id) || workout.snapshot.cardioResults.some(x => x.sessionActivityId === id)) throw new WorkoutActionError('완료 기록을 먼저 취소해 주세요.')
  const p = workout.snapshot.appliedPlan, position = exerciseOrder(workout.snapshot).indexOf(id)
  if (p.weightExercises.length + p.cardioActivities.length <= 1) throw new WorkoutActionError('현재 계획에는 한 종목 이상이 필요해요.')
  if (workout.timers[id]?.runningSince) throw new WorkoutActionError('유산소 타이머를 먼저 정지해 주세요.')
  p.weightExercises = p.weightExercises.filter(x => x.sessionExerciseId !== id); p.cardioActivities = p.cardioActivities.filter(x => x.sessionActivityId !== id)
  delete workout.rests[id]
  if (workout.startedWeights) delete workout.startedWeights[id]
  if (workout.preparationFrom) delete workout.preparationFrom[id]
  // The next exercise takes over the number. Without one, the exercise before it is shown.
  if (workout.currentExerciseId === id) {
    const order = exerciseOrder(workout.snapshot)
    workout.currentExerciseId = order[Math.min(position, order.length - 1)]
  }
}
/** Stays on the open number, but never leaves an exercise that has a completed set or a cardio measurement. */
export function reorderExercises(workout: LocalWorkout, order: { weights: string[]; cardio: string[] }) {
  const { snapshot, currentExerciseId: current } = workout, plan = snapshot.appliedPlan
  const position = exerciseOrder(snapshot).indexOf(current)
  plan.weightExercises = order.weights.map(id => plan.weightExercises.find(e => e.sessionExerciseId === id)!)
  plan.cardioActivities = order.cardio.map(id => plan.cardioActivities.find(e => e.sessionActivityId === id)!)
  if (workout.timers[current]?.startedAt || snapshot.performedSets.some(set => set.sessionExerciseId === current)) return
  workout.currentExerciseId = exerciseOrder(snapshot)[position]
}
export function elapsed(timer: CardioTimer, now: number) {
  const delta = timer.runningSince ? now - Date.parse(timer.runningSince) : 0
  if (delta < 0) throw new WorkoutActionError('기기의 시간이 타이머를 시작한 시간보다 이전이에요. 날짜·시간 설정을 확인해 주세요.')
  const value = timer.accumulatedMs + delta
  if (!Number.isSafeInteger(value) || value < 0) throw new WorkoutActionError('타이머 시간 범위를 확인해 주세요.')
  return value
}
export function timerAction(workout: LocalWorkout, id: string, action: 'start' | 'pause', now: number) {
  if (!workout.snapshot.appliedPlan.cardioActivities.some(x => x.sessionActivityId === id) || workout.snapshot.cardioResults.some(x => x.sessionActivityId === id)) throw new WorkoutActionError('현재 측정할 수 없는 유산소예요.')
  const at = eventTime(workout, now), timer = workout.timers[id] ??= emptyTimer()
  if (timer.segments.at(-1) && Date.parse(timer.segments.at(-1)!.stoppedAt) > now) throw new WorkoutActionError('기기의 시간이 타이머를 멈춘 시간보다 이전이에요. 날짜·시간 설정을 확인해 주세요.')
  if (action === 'start' && !timer.runningSince) { timer.startedAt ??= at; timer.runningSince = at; timer.reviewing = false }
  if (action === 'pause' && timer.runningSince) {
    timer.accumulatedMs = elapsed(timer, now); timer.segments.push({ startedAt: timer.runningSince, stoppedAt: at }); timer.runningSince = null
  }
}
function applyCardioEstimate(timer: CardioTimer, plan: CardioPlan, enabled: boolean) {
  if (!supportsCardioMotion(plan.kind)) return
  const activeMs = timer.correctedSeconds === null ? Number(roundedDurationMs(timer.accumulatedMs)) * 1000 : Number(timer.correctedSeconds) * 1000
  Object.assign(timer, estimatedCardioDistance({ ...timer, speed: timer.speed ?? '' }, plan.targetDistanceKm, activeMs, enabled))
}
export function reviewCardio(workout: LocalWorkout, id: string, now: number, estimate = false) {
  timerAction(workout, id, 'pause', now)
  const timer = workout.timers[id]
  if (!timer.startedAt) throw new WorkoutActionError('유산소를 먼저 시작해 주세요.')
  const plan = workout.snapshot.appliedPlan.cardioActivities.find(activity => activity.sessionActivityId === id)!.plan
  applyCardioEstimate(timer, plan, estimate)
  timer.reviewing = true
}
export function completeCardio(workout: LocalWorkout, id: string, now: number, randomId = newId, autoEstimate = false,
  confirmed?: ReturnType<typeof cardioCompletionInput>) {
  if (confirmed && (!workout.timers[id]?.reviewing || workout.timers[id].accumulatedMs !== confirmed.timerMs)) {
    throw new WorkoutActionError('입력값이 변경됐어요. 현재 값을 확인한 뒤 완료해 주세요.')
  }
  timerAction(workout, id, 'pause', now)
  const timer = workout.timers[id], activity = workout.snapshot.appliedPlan.cardioActivities.find(x => x.sessionActivityId === id)
  if (!timer?.startedAt || !activity) throw new WorkoutActionError('유산소를 먼저 시작해 주세요.')
  const timerMs = timer.accumulatedMs
  if (timerMs > now - Date.parse(timer.startedAt)) throw new WorkoutActionError('운동 시간이 맞지 않아요. 기기의 날짜·시간과 타이머를 확인해 주세요.')
  const { activeMs, corrected, distanceKm, measurement, averageBpm } = confirmed ?? cardioCompletionInput({ ...timer, speed: timer.speed ?? '' }, activity.plan.kind, timerMs, autoEstimate)
  const result = { id: freshId(workout, randomId), sessionActivityId: id, status: 'COMPLETED' as const, startedAt: timer.startedAt, occurredAt: eventTime(workout, now),
    result: { timerMs, activeMs, corrected, distanceKm, averageBpm, ...(distanceKm !== null || measurement.actualSpeedKmh !== null || measurement.actualInclinePercent !== null ? { measurement } : {}) } }
  workout.snapshot.cardioResults.push(result); workout.presence[result.id] = 'LOCAL_ONLY'
}
export function undoCardio(workout: LocalWorkout, recordId: string) {
  const record = workout.snapshot.cardioResults.find(x => x.id === recordId)
  if (!record) throw new WorkoutActionError('완료 유산소를 찾지 못했어요.')
  workout.cancelled.cardio.push(structuredClone(record))
  if (workout.presence[record.id] !== 'LOCAL_ONLY') workout.snapshot.deletedCardioResultIds.push(record.id)
  if (!workout.presence[record.id] || workout.presence[record.id] === 'UNKNOWN') { workout.presence[record.id] = 'UNKNOWN'; workout.syncState = 'UNKNOWN' }
  workout.snapshot.cardioResults = workout.snapshot.cardioResults.filter(x => x.id !== recordId)
}
// Persist every checkpoint locally. Phase transitions and record edits advance the snapshot revision.
export function advancesLocalRevision(previous: LocalWorkout, next: LocalWorkout, deferTiming: boolean) {
  const snapshotJson = (state: LocalWorkout['snapshot']) => JSON.stringify(deferTiming ? { ...state, weightTiming: undefined, timeline: undefined } : state)
  return snapshotJson(previous.snapshot) !== snapshotJson(next.snapshot)
    || previous.clock?.transitionEdit !== next.clock?.transitionEdit
    || !previous.finish && !!next.finish
}

export function applyLocalChange(previous: LocalWorkout, transform: (next: LocalWorkout) => void, deferTiming = false): LocalWorkout {
  const next = structuredClone(previous); transform(next)
  for (const record of previous.snapshot.performedSets) {
    const current = next.snapshot.performedSets.find(s => s.id === record.id)
    if (current && (current.manufacturerId !== record.manufacturerId || current.loadType !== record.loadType)) throw new WorkoutActionError('완료 당시 장비는 변경할 수 없어요.')
  }
  if (!snapshot(next.snapshot)) throw new Error('운동을 저장하지 못했어요. 입력한 내용을 확인해 주세요.')
  if (advancesLocalRevision(previous, next, deferTiming)) {
    next.localRevision = increment(previous.localRevision)
    next.syncState = next.syncState === 'UNKNOWN' ? 'UNKNOWN' : 'UNSENT'
  }
  next.editVersion = increment(previous.editVersion)
  return next
}
