import { averageBpmEnabled } from "../workout-online/average-bpm.ts"
import type { CardioDraft } from '../workout-flow/types.ts'
import { actualAverageBpm, actualCardioMeasurement } from '../workout-online/cardio-measurement.ts'
import { supportsCardioMotion } from '../workout-online/cardio-draft.ts'
import type { CardioPlan, Equipment } from '../workout-online/types.ts'
import { automaticCardioMs, countDraft, MAX_REPS, weightDraft } from '../workout-online/validation.ts'
import { WorkoutActionError } from './action-error.ts'
import type { SetDraft } from './types.ts'

function inputValue<T>(read: () => T, message?: string): T {
  try { return read() }
  catch (error) {
    throw new WorkoutActionError(message ?? (error instanceof Error ? error.message : '입력값을 확인해 주세요.'))
  }
}

export function setCompletionInput(draft: SetDraft, loadType: Equipment['loadType']) {
  if (!draft.reps.trim()) throw new WorkoutActionError('반복 횟수를 입력해 주세요.')
  const reps = inputValue(() => countDraft(draft.reps, MAX_REPS), '입력한 반복 횟수를 확인해 주세요.')
  if (!draft.weight.trim()) throw new WorkoutActionError('중량을 입력해 주세요.')
  const weightKg = inputValue(() => weightDraft(draft.weight), '입력한 중량을 확인해 주세요.')
  const bodyweightLoad = loadType === 'BODYWEIGHT' ? { additionalWeightKg: weightKg } : undefined
  return { reps, weightKg, bodyweightLoad }
}

export function cardioCompletionInput(draft: CardioDraft, kind: CardioPlan['kind'], timerMs: number, autoEstimate = false) {
  if (!Number.isSafeInteger(timerMs) || timerMs < 0) throw new WorkoutActionError('타이머 시간 범위를 확인해 주세요.')
  const corrected = draft.correctedSeconds !== null
  if (!corrected && timerMs > 86400000) throw new WorkoutActionError('운동 시간은 24시간 이내로 입력해 주세요.')
  const activeMs = corrected ? inputValue(() => countDraft(draft.correctedSeconds!) * 1000, '정정한 운동 시간을 확인해 주세요.') : automaticCardioMs(timerMs) ?? 0
  if (activeMs < 1) throw new WorkoutActionError('운동 시간을 기록해 주세요.')
  if (activeMs > 86400000) throw new WorkoutActionError('운동 시간은 24시간 이내로 입력해 주세요.')
  const { distanceKm, measurement } = inputValue(() => actualCardioMeasurement(draft, activeMs, autoEstimate))
  if ((distanceKm !== null || measurement.actualSpeedKmh !== null) && !supportsCardioMotion(kind)) {
    throw new WorkoutActionError('거리와 속도는 러닝머신·자전거·야외 운동에만 입력할 수 있습니다.')
  }
  if (measurement.actualInclinePercent != null && kind !== 'TREADMILL') {
    throw new WorkoutActionError('실제 경사도는 러닝머신에만 입력할 수 있습니다.')
  }
  const averageBpm = averageBpmEnabled ? inputValue(() => actualAverageBpm(draft.bpm)) : null
  return { timerMs, activeMs, corrected, distanceKm, measurement, averageBpm }
}
