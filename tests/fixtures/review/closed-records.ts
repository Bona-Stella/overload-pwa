import { addDays, dateInZone } from '../../../src/features/home/model.ts'
import { selectedPeriod } from '../../../src/features/statistics/period-selection.ts'
import type { ClosedPage, ClosedSummary, Scope, Session, StandardExercise } from '../../../src/features/workout-online/types.ts'

export function previewClosedSummary(session: Session, recordDate = session.workoutDate): ClosedSummary {
  if (session.status === 'ACTIVE' || !session.closedAt || !session.achievement) throw new Error('Preview record requires closed-session facts')
  const { id, status, version, startedAt, endedAt, closedAt, workoutDate, achievement, timing } = session
  return { id, status, version, startedAt, endedAt, closedAt, workoutDate, recordDate, displayTimeZone: session.startedTimeZone, achievement, timing,
    routineName: session.initialPlan.routineName, routineId: session.initialPlan.routineId, recordCorrected: !!session.recordCorrected }
}

export function previewClosedPage(scope: Scope, params: URLSearchParams, today: string, timeZone: string, sessions: Session[], definitions: StandardExercise[]): ClosedPage {
  const view = params.get('view')
  const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase()
  const term = normalize(params.get('q') ?? '')
  const limit = Number(params.get('limit') ?? '20')
  const cursor = Number(params.get('cursor') ?? '0')
  const range: ClosedPage['range'] = view === 'RECENT_7_DAYS'
    ? { fromDate: addDays(today, -6), toDateExclusive: addDays(today, 1), dateBasis: 'RECORD_END_DATE', timeZone }
    : view === 'MONTH'
      ? { ...selectedPeriod({ mode: 'month', anchor: params.get('month') + '-01' }), dateBasis: 'WORKOUT_DATE', timeZone: null }
      : { fromDate: null, toDateExclusive: null, dateBasis: null, timeZone: null }
  const suggestions = new Map<string, string>()
  const rows = sessions.filter(session => session.status !== 'ACTIVE' && !session.deletedAt).flatMap(session => {
    const orderAt = session.endedAt ?? session.closedAt!
    const date = view === 'RECENT_7_DAYS' ? dateInZone(new Date(orderAt), timeZone) : session.workoutDate
    if (range.fromDate && range.toDateExclusive && (date < range.fromDate || date >= range.toDateExclusive)) return []
    if (view === 'RECENT_PERFORMED' && !Number(session.achievement?.performedExercises)) return []
    if (view === 'SEARCH') {
      const { performedSets, cardioResults, appliedPlan, sessionExercises } = session.snapshot.state
      const performed = new Set(performedSets.map(set => set.sessionExerciseId))
      const measured = new Set(cardioResults.filter(result => result.status === 'COMPLETED').map(result => result.sessionActivityId))
      const names = params.get('searchBy') === 'ROUTINE' ? [session.initialPlan.routineName] : [
        ...sessionExercises.filter(exercise => performed.has(exercise.id)).flatMap(exercise => {
          const name = session.initialPlan.weightExercises.find(weight => weight.sessionExerciseId === exercise.id)?.exerciseName
            ?? definitions.find(definition => definition.id === exercise.standardExerciseId)?.name
          return name ? [name] : []
        }),
        ...appliedPlan.cardioActivities.filter(activity => measured.has(activity.sessionActivityId)).map(activity => activity.plan.name),
      ]
      const matching = names.filter(name => params.get('match') === 'EXACT' ? normalize(name) === term : normalize(name).includes(term))
      if (!matching.length) return []
      matching.forEach(name => suggestions.set(normalize(name), name))
    }
    return [previewClosedSummary(session, date)]
  }).sort((a, b) => (b.endedAt ?? b.closedAt).localeCompare(a.endedAt ?? a.closedAt) || b.id.localeCompare(a.id))
  return { ...scope, range, sessions: rows.slice(cursor, cursor + limit), nextCursor: rows.length > cursor + limit ? String(cursor + limit) : null,
    ...(view === 'SEARCH' ? { suggestions: [...suggestions].sort().slice(0, 20).map(([, name]) => ({ name })) } : {}) }
}
