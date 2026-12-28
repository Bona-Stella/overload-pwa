import {suggestedApproval} from '../../../src/features/workout-online/approval-weight.ts'

import type { WeightSummary } from '../../../src/features/workout-flow/WorkoutSummary.tsx'
import { activeCardio, activeWeights } from '../../../src/features/home/model.ts'
import { actualSetWeight } from '../../../src/features/workout-online/bodyweight-load.ts'
import { projectCardioResult } from '../../../src/features/workout-online/cardio-measurement.ts'
import { cardioCompletionInput } from '../../../src/features/workout-local/completion-input.ts'
import { CombinationMemoSession } from '../../../src/features/workout-online/combination-memo-session.ts'
import type { MemoDocument } from '../../../src/features/workout-online/combination-memo-storage.ts'
import { CombinationMemoStore, memoKey } from '../../../src/features/workout-online/combination-memo-storage.ts'
import type { CardioPlan, Equipment, InitialPlan, Routine, Session, StandardExercise } from '../../../src/features/workout-online/types.ts'
import { countDraft, decimalDraft } from '../../../src/features/workout-online/validation.ts'
import { restSeconds } from '../../../src/features/workout-local/model.ts'
import { suggestedReps } from '../../../src/features/workout/reps.ts'
import type { ActualCardio, CardioFocusData, SetDraft, SetResult, SetRow, WeightFocusData } from '../../../src/features/workout-flow/types.ts'
import { defaultRestPolicy } from '../../../src/features/workout-online/workout-settings.ts'
import type { WorkoutSettingsResponse } from '../../../src/features/workout-online/types.ts'
import { newId } from '../../../src/id.ts'
import { accountAlertPreferences, defaultRestAlerts, REST_TEST_MIDDLE_SECONDS, REST_TEST_SECONDS } from '../../../src/features/workout-flow/rest-alerts.ts'
import type { RestMiddleSeconds } from '../../../src/features/workout-flow/rest-alerts.ts'

export const reviewSettings: WorkoutSettingsResponse = {
  userId: '10000000-1111-4222-8333-000000000001', dataGeneration: '0', version: '0',
  rest: defaultRestPolicy, alerts: accountAlertPreferences(defaultRestAlerts),
}
export const reviewClock = () => Date.now()

// A guide owns one disposable session. Its editor must never open the device memo DB.
class GuideMemos extends CombinationMemoStore {
  private readonly entries = new Map<string, MemoDocument>()

  override async list() { return [...this.entries.values()] }

  override async document(...[scope, combination, allowed, change]: Parameters<CombinationMemoStore['document']>) {
    if (!allowed()) return null
    const key = memoKey(combination)
    const current = this.entries.get(key)
    if (!change) return current ?? null
    const base = current ?? { ...scope, combination, writerId: newId(), revision: '0',
      confirmed: null, draft: null, queued: null, frozen: null }
    const next = change(base)
    if (next !== base) this.entries.set(key, next)
    return this.entries.get(key) ?? null
  }
}

export const guideCombinationMemos = () => reviewMemos(new GuideMemos())
export const reviewCombinationMemos = () => reviewMemos(new CombinationMemoStore('overload.review-combination-memos.v1'))

function reviewMemos(store: CombinationMemoStore) {
  const unavailable = async () => { throw new Error('Review memos are device-local') }
  return new CombinationMemoSession({ userId: newId(), dataGeneration: '0' },
    { combinationMemo: unavailable, saveCombinationMemo: unavailable }, () => true, () => false, () => {},
    store)
}

export type ReviewWeight = WeightFocusData & { memo: string } & {
  nextSlot: number; started?: boolean; rest?: { ends: number; slot: number; middleAt: RestMiddleSeconds | typeof REST_TEST_MIDDLE_SECONDS }
}
export type ReviewCardio = CardioFocusData & {
  accumulated: number; runningSince: number | null
}
export type ReviewSession = {
  id: string; startedAt: number; warmup: boolean; currentId: string; deload: boolean; initialPlan: InitialPlan
  weights: ReviewWeight[]; cardio: ReviewCardio[]; transition?: { exerciseId: string; at: number }
}
export type ReviewRecord = { session: ReviewSession; endedAt: number; workoutDate?:string; judgments?:WeightSummary[] }

function slot(id: number, kg: string, fallbackReps: string, previous?: SetDraft): SetRow {
  return { id, previous, repsInitial: true, draft: { kg: kg || '0', reps: previous?.reps ?? fallbackReps } }
}

export function previousSets(sessions: Session[], standardId: string, equipment: Equipment, approved?: string) {
  for (const session of sessions) {
    const plan = session.initialPlan.weightExercises.find(p => p.standardExerciseId === standardId &&
      p.manufacturerId === equipment.manufacturerId && p.loadType === equipment.loadType)
    if (!plan) continue
    const records = session.snapshot.state.performedSets.filter(s => s.sessionExerciseId === plan.sessionExerciseId &&
      s.manufacturerId === equipment.manufacturerId && s.loadType === equipment.loadType &&
      (approved === undefined || approved === s.weightKg && s.weightContext.kind === 'INITIAL_APPROVED'))
    if (records.length) return new Map(records.map(s => [s.ordinal, {
      kg: actualSetWeight(s), reps: String(s.reps),
    }]))
  }
  return new Map<number, SetDraft>()
}

export function makeCardio(plan: CardioPlan, id = newId()): ReviewCardio {
  return { id, plan: structuredClone(plan), phase: 'ready', accumulated: 0, runningSince: null,
    draft: { distance: '', speed: '', bpm: '', correctedSeconds: null } }
}

export function startReview(routine: Routine, deload: boolean, now: number, history: Session[]): ReviewSession {
  const plannedWeights = activeWeights(routine), plannedCardio = activeCardio(routine)
  if (!plannedWeights.length && !plannedCardio.length) throw Error('루틴에 운동 종목이 필요합니다.')
  const initialPlan: InitialPlan = {
    schemaVersion: 2, routineId: routine.id, routineName: routine.name, routineVersion: routine.version,
    weightExercises: plannedWeights.map(p => ({ ...p, sourcePlacementId: p.id, sessionExerciseId: newId() })),
    cardioActivities: plannedCardio.map(p => ({ sourcePlacementId: p.id, sessionActivityId: newId(), plan: structuredClone(p.plan) })),
  }
  const weights = initialPlan.weightExercises.map((p): ReviewWeight => {
    const previous = deload ? undefined : previousSets(history, p.standardExerciseId, p, p.approvedWeightKg)
    return {
      id: p.sessionExerciseId, standardId: p.standardExerciseId, name: p.exerciseName,
      min: p.minReps, max: p.maxReps, working: p.approvedWeightKg, approved: p.approvedWeightKg, mode: 'approved',
      manufacturerId: p.manufacturerId, loadType: p.loadType, memo: '', nextSlot: p.setCount + 1,
      sets: Array.from({ length: p.setCount }, (_, i) => slot(i + 1, p.approvedWeightKg, suggestedReps(p.minReps, p.maxReps), previous?.get(i + 1))),
    }
  })
  const cardio = initialPlan.cardioActivities.map(p => makeCardio(p.plan, p.sessionActivityId))
  return { id: newId(), startedAt: now, warmup: weights.length > 0, currentId: weights[0]?.id ?? cardio[0].id, deload, initialPlan, weights, cardio }
}

export function newReviewWeight(exercise: StandardExercise, history: Map<number, SetDraft>, equipment: Equipment): ReviewWeight {
  const working = history.get(1)?.kg ?? history.values().next().value?.kg ?? ''
  return { id: newId(), standardId: exercise.id, name: exercise.name, min: 6, max: 10,
    ...equipment, working, workingInitial: true, approved: null, mode: 'today', memo: '', nextSlot: 4,
    sets: [1, 2, 3].map(id => slot(id, history.get(id)?.kg ?? working, suggestedReps(6, 10), history.get(id))) }
}

export const doneCount = (weight: ReviewWeight) => weight.sets.filter(s => s.result).length
export const weightDone = (weight: ReviewWeight) => weight.sets.every(s => s.result)
export const restRemaining = (weight: ReviewWeight | undefined, now: number) =>
  weight?.rest && !weightDone(weight) ? Math.max(0, Math.ceil((weight.rest.ends - now) / 1000)) : 0
export const cardioElapsed = (cardio: ReviewCardio, now: number) =>
  cardio.accumulated + (cardio.runningSince === null ? 0 : Math.max(0, now - cardio.runningSince))

export function addSet(weight: ReviewWeight): ReviewWeight {
  return { ...weight, nextSlot: weight.nextSlot + 1, sets: [...weight.sets, slot(weight.nextSlot, weight.working, suggestedReps(weight.min, weight.max))] }
}

export function changeWeight(weight: ReviewWeight, value: string, mode: 'today' | 'progression', history = new Map<number, SetDraft>()): ReviewWeight {
  const kg = decimalDraft(value)
  return { ...weight, working: kg, workingInitial: false, approved: mode === 'progression' ? kg : weight.approved, mode,
    sets: weight.sets.map(s => {
      if (s.result) return s
      const previous = mode === 'progression' ? history.get(s.id) : undefined
      return { ...s, previous, repsInitial: true, draft: { ...s.draft, kg, reps: previous?.reps ?? suggestedReps(weight.min, weight.max) } }
    }) }
}

export function finishSet(session: ReviewSession, weight: ReviewWeight, set: SetRow, now: number, previewRest: boolean,
  middleAt = defaultRestAlerts.middleAt): ReviewSession {
  if (set.result || restRemaining(weight, now)) return session
  const kg = decimalDraft(set.draft.kg)
  const result: SetResult = {
    kg, reps: countDraft(set.draft.reps), at: now,
    manufacturerId: weight.manufacturerId, loadType: weight.loadType,
    additionalKg: weight.loadType === 'BODYWEIGHT' ? kg : null,
    mode: kg === weight.approved && weight.mode !== 'today' ? weight.mode : 'today',
  }
  const updated = { ...weight, sets: weight.sets.map(s => s.id === set.id ? { ...s, repsInitial: false, result } : s) }
  const complete = weightDone(updated)
  updated.rest = complete ? undefined : { slot: set.id,
    ends: now + (previewRest ? REST_TEST_SECONDS : restSeconds(reviewSettings.rest, weight.max)) * 1000,
    middleAt: previewRest ? REST_TEST_MIDDLE_SECONDS : middleAt }
  return { ...session, weights: session.weights.map(w => w.id === updated.id ? updated : w),
    transition: complete ? { exerciseId: weight.id, at: now } : undefined }
}

export function cancelSet(weight: ReviewWeight, id: number): ReviewWeight {
  return { ...weight, rest: weight.rest?.slot === id ? undefined : weight.rest,
    sets: weight.sets.map(s => s.id === id ? { ...s, result: undefined } : s) }
}

export function nextPending(session: ReviewSession) {
  const { weights, cardio, currentId, initialPlan } = session
  const index = weights.findIndex(w => w.id === currentId)
  const ordered = [...weights.slice(index + 1), ...weights.slice(0, index + 1)].filter(w => !weightDone(w))
  const cardioIndex = cardio.findIndex(c => c.id === currentId)
  const orderedCardio = [...cardio.slice(cardioIndex + 1), ...cardio.slice(0, cardioIndex + 1)]
  return (ordered.find(w => initialPlan.weightExercises.some(p => p.sessionExerciseId === w.id)) ?? ordered[0])?.id
    ?? orderedCardio.find(c => c.phase !== 'completed')?.id
}

export function recordCardio(cardio: ReviewCardio, estimate = false): ActualCardio {
  const timerMs = cardio.accumulated
  return projectCardioResult({ timerMs, ...cardioCompletionInput(cardio.draft, cardio.plan.kind, timerMs, estimate) })
}

type WeightAdvice = { text: string; advice?: 'increase' | 'decrease' | 'maintain'; kg?: string; reps?: string }
export function sessionAdvice(session: ReviewSession, weight: ReviewWeight, final = false): WeightAdvice {
  const initial = session.initialPlan.weightExercises.find(p => p.sessionExerciseId === weight.id)
  if (session.deload) return { text: '디로딩 운동 · 검토 제외' }
  if (!initial || initial.setCount !== weight.sets.length) return { text: '임시 세트 구성 · 검토 제외' }
  if (final && session.initialPlan.weightExercises.some(p => {
    const current = session.weights.find(w => w.id === p.sessionExerciseId)
    return !current || doneCount(current) < p.setCount
  })) return { text: '일부 원래 계획 미완료 · 검토 제외' }
  const results = weight.sets.flatMap(s => s.result ? [s.result] : [])
  if (results.length !== initial.setCount) return { text: '일부 세트 미완료 · 검토 제외' }
  const kg = results[0].kg
  if (results.some(r => r.mode === 'today' || r.kg !== kg) || kg !== weight.approved) return { text: '임시 또는 혼합 중량 · 검토 제외' }
  const advice = results.every(r => r.reps >= initial.maxReps) ? 'increase'
    : results.some(r => r.reps < initial.minReps) ? 'decrease' : 'maintain'
  return { advice, text: advice === 'increase' ? '당시 증량 가능' : advice === 'decrease' ? '당시 감량 검토' : '당시 유지', kg,
    reps: results.map(r => r.reps).join(' / ') }
}

export function setVolume(result: SetResult) {
  const kg = result.loadType === 'BODYWEIGHT' ? result.additionalKg : result.kg
  return kg === null ? null : Number(kg) * result.reps
}

/** Review-only adapter over the existing single-session assessment; never pools sets. */
export function reviewIncreaseReminder(current: ReviewSession, weight: ReviewWeight, records: ReviewRecord[]) {
  const placement = current.initialPlan.weightExercises.find(p => p.sessionExerciseId === weight.id)
  if (current.deload || !placement || weight.approved === null || weight.mode === 'today' ||
    placement.setCount !== weight.sets.length || placement.minReps !== weight.min || placement.maxReps !== weight.max ||
    placement.manufacturerId !== weight.manufacturerId || placement.loadType !== weight.loadType) return null
  const candidates = records.flatMap(record => {
    const old = record.session
    if (old.id === current.id || record.endedAt > current.startedAt || old.initialPlan.routineId !== current.initialPlan.routineId || old.deload ||
      old.initialPlan.weightExercises.some(p => { const w = old.weights.find(w => w.id === p.sessionExerciseId); return !w || w.standardId !== p.standardExerciseId || w.manufacturerId !== p.manufacturerId || w.loadType !== p.loadType }) ||
      old.weights.some(w => !old.initialPlan.weightExercises.some(p => p.sessionExerciseId === w.id))) return []
    const original = old.initialPlan.weightExercises.find(p => p.sourcePlacementId === placement.sourcePlacementId &&
      p.standardExerciseId === placement.standardExerciseId && p.setCount === placement.setCount &&
      p.minReps === placement.minReps && p.maxReps === placement.maxReps && p.manufacturerId === placement.manufacturerId && p.loadType === placement.loadType)
    const candidate = old.weights.find(w => w.id === original?.sessionExerciseId)
    if (!candidate || candidate.manufacturerId !== weight.manufacturerId || candidate.loadType !== weight.loadType) return []
    const assessment = sessionAdvice(old, candidate, true)
    return assessment.advice && assessment.kg === weight.approved
      ? [{ qualifies: assessment.advice === 'increase', kg: assessment.kg!, sum: candidate.sets.reduce((sum,s) => sum+(s.result?.reps??0),0), at: record.endedAt, id: old.id }] : []
  })
  const best = candidates.toSorted((a,b) => b.sum-a.sum || b.at-a.at || a.id.localeCompare(b.id))[0]
  return best?.qualifies ? best : null
}

/** Capture the existing review result at demo finish, not when a historical detail is opened. */
export function captureReview(session:ReviewSession,endedAt:number,workoutDate:string):ReviewRecord{
  const copy=structuredClone(session),changed=copy.initialPlan.weightExercises.some(p=>{const w=copy.weights.find(w=>w.id===p.sessionExerciseId);return !w||w.manufacturerId!==p.manufacturerId||w.loadType!==p.loadType})
  const judgments:WeightSummary[]=changed?[]:copy.weights.flatMap(w=>{
    const p=copy.initialPlan.weightExercises.find(p=>p.sessionExerciseId===w.id),a=sessionAdvice(copy,w,true)
    if(!p||!a.kg||(a.advice!=='increase'&&a.advice!=='decrease'))return []
    return [{id:w.id,name:w.name,loadType:w.loadType,results:[],review:{direction:a.advice,referenceKg:a.kg,recommendedKg:suggestedApproval(a.kg,a.advice,w.loadType) ?? undefined,planned:p.setCount,completed:w.sets.filter(s=>s.result).length,incomplete:false,sets:w.sets.flatMap(s=>s.result?[{id:String(s.id),reps:s.result.reps,contributes:a.advice==='increase'||s.result.reps<p.minReps}]:[])}}]
  })
  return {session:copy,endedAt,workoutDate,judgments}
}
