import { iconGlyphs } from '../../components/icons/glyphs.ts'
import type { AchievementStatus, Session } from '../workout-online/types.ts'
import type { Statistics } from './api.ts'

const statuses = {
  FULL: { kind: 'complete', mark: iconGlyphs.check, label: '전체 달성' },
  PARTIAL: { kind: 'partial', mark: iconGlyphs.partial, label: '부분 달성' },
  BELOW: { kind: 'missed', mark: iconGlyphs.close, label: '기준 미달' },
  UNVERIFIABLE: { kind: 'unknown', mark: iconGlyphs.unknown, label: '확인 불가' },
}

export function achievementDisplay(status?: AchievementStatus) {
  return statuses[status ?? 'UNVERIFIABLE']
}

/** A workout outside the assigned plan. It is a record, not a plan result. */
export const recordedDisplay = { ...statuses.FULL, label: '운동 기록 있음' }
export const hasPerformed = (day?: Statistics['days'][number]) =>
  !!day && (day.weights.completedSets !== '0' || day.cardioActiveMs !== '0')

const messages: Record<string, string> = {
  SETS_NOT_PERFORMED: '계획 세트 미수행',
  SETS_BELOW_GOAL: '계획 세트 미수행',
  CARDIO_NOT_PERFORMED: '계획 종목 미수행',
  TIME_BELOW_GOAL: '시간 목표 미달',
  DISTANCE_NOT_RECORDED: '거리 미기록',
  DISTANCE_BELOW_GOAL: '거리 목표 미달',
  EVIDENCE_UNAVAILABLE: '달성 여부 확인 불가',
  REPLACEMENT_NOT_ELIGIBLE: '대체 인정 안 됨',
}

export function achievementReasons(session: Session) {
  const result: Record<string, string[]> = {}
  for (const detail of session.achievementDetails) {
    for (const code of detail.reasonCodes) {
      if (messages[code]) (result[detail.sessionExerciseId] ??= []).push(messages[code])
    }
  }
  return result
}

/** The server credits a replacement to the planned exercise. Its detail then names the replacement. */
export const creditedReplacement = (session: Session, id: string) => session.achievementDetails.some(detail =>
  detail.sessionExerciseId === id && detail.initialSlotId !== id && !detail.reasonCodes.includes('REPLACEMENT_NOT_ELIGIBLE'))

/** Group goal shortfalls without hiding missing or unverifiable facts. */
export function groupedAchievementReasons(reasons: string[]) {
  const distinct = [...new Set(reasons)]
  const shortfalls = distinct.filter(reason => reason.endsWith(' 목표 미달'))
  if (shortfalls.length < 2) return distinct
  const combined = shortfalls.map(reason => reason.slice(0, -' 목표 미달'.length)).join(', ') + ' 목표 미달'
  return distinct.flatMap(reason => reason === shortfalls[0] ? [combined] : shortfalls.includes(reason) ? [] : [reason])
}
