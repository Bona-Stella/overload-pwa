
import type { CardioPlan, CardioResult, Equipment, LoadSemantics } from '../workout-online/types.ts'
import type { CardioMeasurementDraft } from '../workout-online/cardio-measurement.ts'
import type { CardioSuggestion } from '../workout-online/recent-performance.ts'

export type WeightMode = 'approved' | 'today' | 'progression'
export type SetDraft = { kg: string; reps: string }
export type SetResult = Equipment & { kg: string; reps: number; additionalKg: string | null; mode: WeightMode; at: number }
export type SetRow = { id: number; draft: SetDraft; previous?: Pick<SetDraft, 'reps'>; result?: SetResult; repsPending?: boolean; repsInitial?: boolean }
export type WeightFocusData = Equipment & {
  id: string; standardId: string; name: string; min: number; max: number
  loadSemantics?: LoadSemantics
  working: string; workingInitial?: boolean; workingUnavailable?: 'pending' | 'unavailable'
  approved: string | null; mode: WeightMode; sets: SetRow[]
  plannedCount?: number
}
export type CardioDraft = CardioMeasurementDraft & { bpm: string; bpmConfirmed?: true; correctedSeconds: string | null }
export type ActualCardio = Extract<CardioResult, { status: 'COMPLETED' }>['result']
export type CardioFocusData = {
  id: string; plan: CardioPlan; initialPlan?: CardioPlan; phase: 'ready' | 'running' | 'paused' | 'review' | 'completed' | 'skipped'
  draft: CardioDraft; result?: ActualCardio; previous?: CardioSuggestion
}
export const cardioPhaseLabel: Record<CardioFocusData['phase'], string> = {
  ready: '유산소 준비', running: '유산소 진행 중', paused: '유산소 일시정지',
  review: '유산소 완료 확인', completed: '유산소 완료', skipped: '명시 건너뜀',
}
export type WeightAdvice = { text: string; advice?: 'increase' | 'decrease' | 'maintain'; kg?: string; reps?: string }
