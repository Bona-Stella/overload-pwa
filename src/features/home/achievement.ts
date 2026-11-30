import type { AchievementCounts, Session } from '../workout-online/types.ts'

export const achievementCount = (value: AchievementCounts) => `${value.completed}/${value.planned}`
export const achievementUncertainty = (value?: AchievementCounts) => value?.unknown ? ' · 일부 미확인' : ''
export const hasActualPerformance = (session: Session) => BigInt(session.achievement?.performedExercises ?? '0') > 0n
