import type { Session } from '../../../src/features/workout-online/types.ts'

const id = (value: number) => `72000000-1111-4222-8333-${String(value).padStart(12, '0')}`
export const replacedIds = { raise: id(1), press: id(2), fly: id(3), triceps: id(4), side: id(5), dips: id(6) }
export const replacedDefinitions = [
  { id: replacedIds.side, name: '사이드 레터럴 레이즈', aliases: [] },
  { id: replacedIds.dips, name: '딥스', aliases: [] },
]

/** One credited replacement short of a set, one that does not count, one excluded exercise and one kept as planned. */
export function replacedRecord(source: Session): Session {
  const session = structuredClone(source), state = session.snapshot.state, ids = replacedIds
  const [plan] = session.initialPlan.weightExercises, [applied] = state.appliedPlan.weightExercises, [performed] = state.performedSets
  const planned = (sessionExerciseId: string, exerciseName: string, setCount: number) =>
    ({ ...plan, sessionExerciseId, exerciseName, setCount, minReps: 12, maxReps: 20 })
  session.initialPlan.weightExercises = [planned(ids.raise, '머신 레터럴 레이즈', 4), planned(ids.press, '머신 숄더 프레스', 2),
    planned(ids.fly, '펙 덱 플라이', 2), planned(ids.triceps, '트라이셉스 오버헤드 익스텐션', 2)] as typeof session.initialPlan.weightExercises
  const replaces: Record<string, string> = { [ids.side]: ids.raise, [ids.dips]: ids.fly }
  state.sessionExercises = [...Object.values(ids).map(id => ({ id, kind: 'WEIGHT' as const, standardExerciseId: id,
    ...(replaces[id] ? { replacesInitialExerciseId: replaces[id] } : {}) })), ...state.sessionExercises.filter(item => item.kind === 'CARDIO')]
  const target = (sessionExerciseId: string, setCount: number) => ({ ...applied, sessionExerciseId, setCount, minReps: 12, maxReps: 20 })
  state.appliedPlan.weightExercises = [target(ids.triceps, 2), target(ids.dips, 2), target(ids.side, 4)]
  const start = Date.parse(session.startedAt)
  const sets = (sessionExerciseId: string, count: number, minute: number) => Array.from({ length: count }, (_, index) => ({ ...performed,
    id: id(sessionExerciseId === ids.side ? 100 + index : sessionExerciseId === ids.dips ? 200 + index : 300 + index), sessionExerciseId, ordinal: index + 1,
    weightKg: '6', reps: 20, manufacturerId: null, loadType: 'DUMBBELL' as const, completedAt: new Date(start + (minute + index) * 60_000).toISOString() }))
  state.performedSets = [...sets(ids.triceps, 2, 15), ...sets(ids.dips, 2, 20), ...sets(ids.side, 3, 5)]
  const detail = (sessionExerciseId: string, initialSlotId: string, status: 'FULL' | 'PARTIAL' | 'BELOW', ...reasonCodes: string[]) =>
    ({ sessionExerciseId, initialSlotId, kind: 'WEIGHT' as const, status, reasonCodes })
  session.achievementDetails = [detail(ids.side, ids.raise, 'PARTIAL', 'SETS_BELOW_GOAL'), detail(ids.press, ids.press, 'BELOW', 'SETS_NOT_PERFORMED'),
    detail(ids.fly, ids.fly, 'BELOW', 'SETS_NOT_PERFORMED'), detail(ids.dips, ids.fly, 'BELOW', 'REPLACEMENT_NOT_ELIGIBLE'), detail(ids.triceps, ids.triceps, 'FULL'),
    ...session.achievementDetails.filter(item => item.kind === 'CARDIO')]
  if (session.achievement) Object.assign(session.achievement, { displayStatus: 'PARTIAL', weight: { planned: 4, completed: 1, unknown: 0 } })
  return session
}
