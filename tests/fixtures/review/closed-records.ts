import { addDays, dateInZone } from '../../../src/features/home/model.ts'
import { selectedPeriod } from '../../../src/features/statistics/period-selection.ts'
import type { ClosedPage, ClosedRoutineCandidates, ClosedSummary, Scope, Session } from '../../../src/features/workout-online/types.ts'

export function previewClosedSummary(session: Session, recordDate = session.workoutDate): ClosedSummary {
  if (session.status === 'ACTIVE' || !session.closedAt || !session.achievement) throw new Error('Preview record requires closed-session facts')
  const { id, status, version, startedAt, endedAt, closedAt, workoutDate, achievement, timing } = session
  return { id, status, version, startedAt, endedAt, closedAt, workoutDate, recordDate, displayTimeZone: session.startedTimeZone, achievement, timing,
    routineName: session.initialPlan.routineName, routineId: session.initialPlan.routineId, recordCorrected: !!session.recordCorrected }
}

const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase()
const closed = (sessions: Session[]) => sessions.filter(session => session.status !== 'ACTIVE' && !session.deletedAt)
  .sort((a, b) => (b.endedAt ?? b.closedAt!).localeCompare(a.endedAt ?? a.closedAt!) || b.id.localeCompare(a.id))
const routineKey = (session: Session) => session.initialPlan.routineId ?? (session.deloadPlanId ? 'deload:' + session.deloadPlanId : null)
export const previewExerciseKey = (id: string) => id.replaceAll('-', '').padStart(64, '0')

export function previewRoutineCandidates(scope: Scope, params: URLSearchParams, sessions: Session[]): ClosedRoutineCandidates {
  const term = normalize(params.get('q') ?? '')
  const items = new Map<string, ClosedRoutineCandidates['items'][number]>()
  const matches = new Set<string>()
  for (const session of closed(sessions)) {
    const key = routineKey(session)
    if (!key) continue
    const name = session.initialPlan.routineName
    if (normalize(name).includes(term)) matches.add(key)
    if (!items.has(key)) items.set(key, { key, name, lastClosedAt: session.endedAt ?? session.closedAt! })
  }
  const rows = [...items.values()].filter(item => matches.has(item.key))
  const cursor = Number(params.get('cursor') ?? 0), limit = Number(params.get('limit') ?? 20)
  return { ...scope, items: rows.slice(cursor, cursor + limit), nextCursor: rows.length > cursor + limit ? String(cursor + limit) : null }
}

export function previewClosedPage(scope: Scope, params: URLSearchParams, today: string, timeZone: string, sessions: Session[]): ClosedPage {
  const view = params.get('view')
  const target = params.get('target')
  const limit = Number(params.get('limit') ?? '20')
  const cursor = Number(params.get('cursor') ?? '0')
  const range: ClosedPage['range'] = view === 'RECENT_7_DAYS'
    ? { fromDate: addDays(today, -6), toDateExclusive: addDays(today, 1), dateBasis: 'RECORD_END_DATE', timeZone }
    : view === 'MONTH'
      ? { ...selectedPeriod({ mode: 'month', anchor: params.get('month') + '-01' }), dateBasis: 'WORKOUT_DATE', timeZone: null }
      : { fromDate: null, toDateExclusive: null, dateBasis: null, timeZone: null }
  const rows = closed(sessions).flatMap(session => {
    const orderAt = session.endedAt ?? session.closedAt!
    const date = view === 'RECENT_7_DAYS' ? dateInZone(new Date(orderAt), timeZone) : session.workoutDate
    if (range.fromDate && range.toDateExclusive && (date < range.fromDate || date >= range.toDateExclusive)) return []
    if (view === 'RECENT_PERFORMED' && !Number(session.achievement?.performedExercises)) return []
    if (view === 'SEARCH') {
      if (params.get('searchBy') === 'ROUTINE') {
        if (routineKey(session) !== target) return []
      } else {
        const { performedSets, cardioResults, sessionExercises, appliedPlan } = session.snapshot.state
        const performed = new Set(performedSets.map(set => set.sessionExerciseId))
        const measured = new Set(cardioResults.filter(result => result.status === 'COMPLETED').map(result => result.sessionActivityId))
        const ids = [
          ...sessionExercises.filter(exercise => performed.has(exercise.id)).map(exercise => exercise.standardExerciseId),
          ...appliedPlan.cardioActivities.filter(activity => measured.has(activity.sessionActivityId))
            .map(activity => activity.plan.standardExerciseId ?? activity.plan.activityId),
        ]
        if (!ids.some(id => id && previewExerciseKey(id) === target)) return []
      }
    }
    return [previewClosedSummary(session, date)]
  })
  return { ...scope, range, sessions: rows.slice(cursor, cursor + limit), nextCursor: rows.length > cursor + limit ? String(cursor + limit) : null }
}
