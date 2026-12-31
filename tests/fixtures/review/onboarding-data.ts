import { addDays, dateInZone, dayOfWeek, weekDates } from '../../../src/features/home/model.ts'
import type { PlannedDay } from '../../../src/features/statistics/api.ts'
import type { Assignment } from '../../../src/features/statistics/weekly-schedule.ts'
import type { PresetSchedule } from '../../../src/features/workout-online/preset-schedule.ts'
import type { Routine, WeightPlacement } from '../../../src/features/workout-online/types.ts'
import { previewClosedSummary } from './closed-records.ts'
import type { OnboardingScenario } from './onboarding-scenarios.ts'
import { recordPreviewData, reviewRecordSession } from './record-data.ts'
import { exercises, reviewSample, scope } from './routine-samples.ts'
import { captureReview, startReview } from './workout-model.ts'
import type { ReviewRecord, ReviewSession } from './workout-model.ts'

export const timeZone = 'Asia/Seoul'
const routineShelf = reviewSample('normal').routines
const original = { ...routineShelf[0], name: '가슴·삼두', cardioPlacements: [],
  weightPlacements: routineShelf[0].weightPlacements.map(placement => ({ ...placement, initialWeightKg: '40', approvedWeightKg: '40' })) } satisfies Routine
const alternate = { ...routineShelf[2], name: '등·이두' }
const third = { ...routineShelf[1], name: '하체' }
export const replacement = { ...alternate, name: '새 루틴 · 등·이두' }

export type OnboardingSchedule = PresetSchedule & { appliedVersion: string | null; timeZone: string }
export type OnboardingData = {
  today: string
  routines: Routine[]
  schedule: OnboardingSchedule
  publishedAssignments: Assignment[]
  publishedRoutines: Routine[]
  records: ReviewRecord[]
}

export function performed(session: ReviewSession, at: number, sets = Infinity): ReviewSession {
  return { ...session, warmup: false, weights: session.weights.map(weight => ({ ...weight, started: true,
    sets: weight.sets.map((set, index) => index < sets ? { ...set, result: {
      at, kg: weight.approved ?? '0', reps: index === 0 ? 8 : 9, mode: 'approved', manufacturerId: weight.manufacturerId,
      loadType: weight.loadType, additionalKg: null,
    } } : set),
  })) }
}

export function exampleRecord(routine: Routine, date: string, sets?: number, hour = '08'): ReviewRecord {
  const started = Date.parse(`${date}T${hour}:15:00+09:00`)
  const ended = started + 12 * 60000
  return captureReview(performed(startReview(routine, false, started, []), ended - 60000, sets), ended, date)
}

export function changeRemoteRecord(records: ReviewRecord[], id: string, action: 'delete' | 'correct'): ReviewRecord[] {
  if (action === 'delete') return records.filter(record => record.session.id !== id)
  return records.map(record => record.session.id === id ? { ...record, session: { ...record.session,
    weights: record.session.weights.map(weight => ({ ...weight, sets: weight.sets.map(set => ({ ...set, result: undefined })) })),
    cardio: record.session.cardio.map(activity => activity.phase === 'completed' ? { ...activity, phase: 'ready', result: undefined } : activity),
  } } : record)
}

export function initialOnboardingData(scenario: OnboardingScenario): OnboardingData {
  const today = dateInZone(new Date(), timeZone)
  const plan = scenario.plan ?? 'none'
  const seed = { ...reviewSample('empty').schedule, appliedVersion: plan === 'none' ? null : '1', timeZone }
  const replaced = plan === 'preserved' || scenario.records === 'deleted'
  const primary = scenario.records === 'partial' ? { ...original, weightPlacements: [...original.weightPlacements, ...alternate.weightPlacements] } : original
  const routines = (replaced ? [replacement, third] : [primary, alternate, third]).slice(0, scenario.count ?? 0)
  const todayAssignment = { dayOfWeek: dayOfWeek(today), routineId: original.id }
  const assignments = plan === 'assigned' ? [todayAssignment] : []
  const publishedAssignments = plan === 'preserved' ? [todayAssignment] : assignments
  const schedule = { ...seed, presets: [{ ...seed.presets[0], name: '기본 주간 일정', assignments, version: seed.appliedVersion ?? '0' }] }
  const createRecord = (routine: Routine, sets?: number, hour?: string) => exampleRecord(routine, today, sets, hour)
  let records: ReviewRecord[] = []
  switch (scenario.records) {
    case 'past': records = [exampleRecord(original, addDays(weekDates(today)[0], -3))]; break
    case 'partial': {
      const full = createRecord(primary)
      const [first, second] = full.session.weights
      records = [{ ...full, session: { ...full.session, weights: [first, { ...second, sets: second.sets.map(set => ({ ...set, result: undefined })) }] } }]
      break
    }
    case 'other': records = [createRecord(alternate)]; break
    case 'twice': records = [createRecord(original, undefined, '10'), createRecord(original)]; break
    case 'extra': records = [createRecord(replaced ? replacement : alternate, undefined, '10'), createRecord(original)]; break
    case 'full': case 'deleted': records = [createRecord(original)]; break
  }
  return { today, routines, schedule, publishedAssignments, publishedRoutines: [primary, alternate, third, replacement], records }
}

export function workoutReads(data: OnboardingData) {
  const sessions = data.records.map(reviewRecordSession)
  const performedSessions = sessions.filter(session => Number(session.achievement?.performedExercises) > 0)
  const plannedDays = weekDates(data.today).map((date): PlannedDay => {
    const { appliedVersion } = data.schedule
    const assignment = data.publishedAssignments.find(item => item.dayOfWeek === dayOfWeek(date))
    const plan = data.publishedRoutines.find(routine => routine.id === assignment?.routineId) ?? null
    const eligible = sessions.filter(session => plan && session.workoutDate === date && session.initialPlan.routineId === plan.id)
    const selected = eligible.find(session => session.achievement?.displayStatus === 'FULL') ?? eligible[0]
    // The server owns the official result. Match the equivalent synthetic record to the published plan.
    const result = selected?.achievement
    const completed = result ? Number(result.completedExercises) : null
    const planned = plan ? plan.weightPlacements.length + plan.cardioPlacements.length : null
    const displayStatus = result?.displayStatus ?? (plan ? 'SCHEDULED' : 'REST')
    const hasPerformed = eligible.some(session => Number(session.achievement?.performedExercises) > 0)
    return { date, plan, scheduleVersion: appliedVersion, status: !appliedVersion ? 'BEFORE_REGISTRATION' : plan ? 'PLANNED' : 'REST',
      reviewStatus: hasPerformed ? 'PERFORMED' : null, reviewRevision: hasPerformed ? '1' : null,
      achievement: { displayStatus, plannedExercises: planned, completedExercises: completed, selectedSessionId: selected?.id ?? null,
        performedRoutine: null, officialFraction: planned ? { numerator: String(completed ?? 0), denominator: String(planned) } : null } }
  })
  return { sessions, performedSessions, statistics: recordPreviewData(data.publishedRoutines, data.schedule, [], plannedDays, false, sessions),
    recent: performedSessions.slice(0, 3).map(session => previewClosedSummary(session)),
  }
}

type FileWeight = Pick<WeightPlacement, 'standardExerciseId' | 'manufacturerId' | 'loadType' | 'setCount' | 'minReps' | 'maxReps'> & { startingWeightKg: string }
type FileRoutine = Pick<Routine, 'name' | 'tag'> & { weightPlacements: FileWeight[]; cardioPlacements: { plan: Routine['cardioPlacements'][number]['plan'] }[] }

export function exampleFile(mode: 'single' | 'multiple' | 'bad-file', afterDeletion: boolean) {
  const routines = mode === 'multiple' ? [original, alternate, third] : [afterDeletion ? replacement : original]
  const file = { format: 'overload-routines', version: 1, routines: routines.map(({ name, tag, weightPlacements }) => ({
    name, tag, cardioPlacements: [], weightPlacements: weightPlacements.map(({ standardExerciseId, manufacturerId, loadType, setCount, minReps, maxReps, approvedWeightKg }) => ({
      standardExerciseId, manufacturerId, loadType, setCount, minReps, maxReps, startingWeightKg: approvedWeightKg ?? '0',
    })),
  })) }
  return new File([mode === 'bad-file' ? '{}' : JSON.stringify(file, null, 2)], `overload-${mode}.json`, { type: 'application/json' })
}

export function importRoutines(body: string): Routine[] {
  // RoutineImportSettings has already validated the file and generated the import request body.
  const { file } = JSON.parse(body) as { file: { routines: FileRoutine[] } }
  return file.routines.map(({ name, tag, weightPlacements, cardioPlacements }) => ({
    ...scope, id: crypto.randomUUID(), name, tag, version: '1', createdAt: new Date().toISOString(),
    weightPlacements: weightPlacements.map(({ startingWeightKg, ...placement }) => ({ ...placement,
      id: crypto.randomUUID(), exerciseName: exercises.find(exercise => exercise.id === placement.standardExerciseId)?.name ?? '가져온 종목',
      initialWeightKg: startingWeightKg, approvedWeightKg: startingWeightKg, deletedAt: null,
    })),
    cardioPlacements: cardioPlacements.map(({ plan }) => ({ id: crypto.randomUUID(), plan, deletedAt: null })),
  }))
}
