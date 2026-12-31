import { emptyOverviewGroups } from './overview-groups.ts'
import { WorkoutApi, WorkoutApiError } from '../../../src/features/workout-online/api.ts'
import { reviewRead, reviewResponse as response } from './review-read.ts'
import type { WorkoutTransport } from '../../../src/features/workout-online/api.ts'
import type { CreateRoutine, Routine, UpdateRoutine, ClosedQuery, StandardExerciseDetail, WorkoutSettingsPatch } from '../../../src/features/workout-online/types.ts'
import { GrowthApi } from '../../../src/features/statistics/growth.ts'
import type { GrowthPeriod } from '../../../src/features/statistics/growth.ts'
import { StatisticsApi } from '../../../src/features/statistics/api.ts'
import type { Overview, Period } from '../../../src/features/statistics/api.ts'
import { activeWeights, dayOfWeek } from '../../../src/features/home/model.ts'
import { newId } from '../../../src/id.ts'
import { changedSchedule, mockScheduleWrite, unassignRoutine } from './preset-mock.ts'
import { mockSaveRoutine } from './routine-mock.ts'
import { exercises, manufacturers, reviewHome, reviewSample, reviewToday, routineSummary, scope } from './routine-samples.ts'
import { previewClosedPage } from './closed-records.ts'
import { reviewSettings } from './workout-model.ts'
import { catalogSamples } from './catalog-samples.ts'

export type ReadExample = 'normal' | 'delayed' | 'failed' | 'empty'
type RecordRefresh = 'delayed' | 'failed' | 'timeout'
type WriteExample = 'normal' | 'failed' | 'unknown' | 'conflict'
export const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
export const ignore = () => {}
const netError = () => new TypeError('Preview response unavailable')
const disconnected = { workoutRequest: async () => { throw netError() } }

/** Planned sets of one week, grouped the same way the server groups them. */
function plannedMuscles(week: Routine[]) {
  const { unknownByDimension, byDimension } = emptyOverviewGroups().plannedGroups
  const placed = week.flatMap(routine => activeWeights(routine)).flatMap(weight => {
    const exercise = exercises.find(value => value.id === weight.standardExerciseId)
    return exercise ? [{ sets: weight.setCount, exercise }] : []
  })
  const count = (matches: (exercise: (typeof exercises)[number]) => boolean) =>
    String(placed.reduce((sum, value) => sum + (matches(value.exercise) ? value.sets : 0), 0))
  const muscles = new Map(placed.flatMap(({ exercise }) => exercise.muscles ?? []).map(muscle => [muscle.id, muscle]))
  return { plannedSets: count(() => true), plannedWorkoutDays: week.length, unknownByDimension, byDimension: {
    frontBack: byDimension.frontBack.map(row => ({ ...row, plannedSets: count(exercise => exercise.frontBackSplit === row.code) })),
    ppl: byDimension.ppl.map(row => ({ ...row, plannedSets: count(exercise => exercise.pplSplit === row.code) })),
    region: byDimension.region.map(row => ({ ...row, plannedSets: count(exercise => exercise.reviewedRegionCode === row.code) })),
    muscles: [...muscles.values()].map(({ id, name, groupCode }) => {
      const sets = count(exercise => !!exercise.muscles?.some(muscle => muscle.id === id))
      return { muscleId: id, name, groupCode, participatingSets: sets, contributionSets: sets }
    }),
  } }
}

/** A week whose totals stay empty; only the planned days matter to the screens that read it. */
export const exampleOverview = (period: Period, plannedDays: Overview['plannedDays']): Overview => ({
  statistics: { ...scope, ...period, planCoverage: 'FULL_SCHEDULE_HISTORY', plannedWorkoutDays: null, routineAchievementPercent: null,
    summary: { plannedSets: '0', completedSets: '0', reps: '0', volumeLoadKg: null, setsWithoutVolume: '0' },
    cardioActiveMs: '0', cardioWorkoutDays: '0', days: [], exercises: [], officialWorkoutMs: '0', cardio: [] },
  hasCompletedWorkout: true, completedSessions: 0, noPlannedWorkouts: false, effectiveWorkoutDays: null, unknownPlanDays: 0, unverifiableDays: 0,
  plannedDays, cardioByKind: [], plannedCardioMs: '0', ...emptyOverviewGroups(),
})

export function createPageExample(initialSchedule: ReadExample = 'normal') {
  const sample = reviewSample('normal')
  let settings = { ...reviewSettings, ...scope }
  const first = sample.routines[0]
  let { routines, schedule } = sample
  const assignments = schedule.presets[0].assignments
  if (!assignments.some(value => value.dayOfWeek === dayOfWeek(reviewToday))) assignments.push({ dayOfWeek: dayOfWeek(reviewToday), routineId: first.id })
  const historical = sample.sessions[1]
  const recent = { ...historical, workoutDate: reviewToday,
    startedAt: reviewToday + 'T02:00:00Z', endedAt: reviewToday + 'T03:00:00Z', closedAt: reviewToday + 'T03:00:00Z' }
  const recordPage = (query: ClosedQuery, empty = false) => previewClosedPage(scope,
    new URLSearchParams(Object.entries(query).filter(([, value]) => value != null).map(([key, value]) => [key, String(value)])),
    reviewToday, query.view === 'RECENT_7_DAYS' ? query.timeZone : 'Asia/Seoul', empty ? [] : [recent])
  const modes = { routines: 'normal', details: 'normal', plan: 'normal', schedule: initialSchedule, records: 'normal', growthSearch: 'normal', growthDetails: 'normal' } as Record<string, ReadExample>
  const writes = { routines: 'normal', schedule: 'normal', rest: 'normal' } as Record<string, WriteExample>
  let nextRecordRefresh: RecordRefresh | null = null
  let routineReads = 0
  const read = <T,>(key: string, signal: AbortSignal | undefined, result: (mode: ReadExample) => T, keepFailure = false) => {
    if (key === 'routines') routineReads++
    const mode = modes[key]
    return reviewRead(signal, () => {
      if (mode === 'failed') {
        // A canceled read must not consume the fault configured for its retry scenario.
        if (!keepFailure && modes[key] === mode) modes[key] = 'normal'
        throw netError()
      }
      return result(mode)
    }, { slow: mode === 'delayed' })
  }
  const listed = (mode = modes.routines) => (mode === 'empty' ? [] : routines).map(routineSummary)
  const update = (body: CreateRoutine | UpdateRoutine, id?: string) => {
    const fault = writes.routines
    writes.routines = 'normal'
    if (fault === 'failed') throw new WorkoutApiError('INVALID_REQUEST', 422)
    if (fault === 'unknown') throw netError()
    const result = mockSaveRoutine(body, routines.find(routine => routine.id === id))
    routines = [...routines.filter(routine => routine.id !== result.id), result]
    return structuredClone(result)
  }
  const api = Object.assign(new WorkoutApi(disconnected), {
    bootstrap: (_userId: string, signal: AbortSignal) => read('routines', signal, mode => ({ active: null, data: { scope, routines: listed(mode), exercises, manufacturers, settings } })),
    active: async () => ({ ...scope, session: null }),
    routine: (_scope: unknown, id: string, signal: AbortSignal) => {
      return read('details', signal, () => {
        const result = routines.find(routine => routine.id === id)
        if (!result) throw new WorkoutApiError('ROUTINE_NOT_FOUND', 404)
        return structuredClone(result)
      }, true)
    },
    exerciseDetail: async (_user: string, id: string): Promise<StandardExerciseDetail> => {
      const exercise = exercises.find(item => item.id === id)
      if (!exercise) throw new WorkoutApiError('EXERCISE_NOT_FOUND', 404)
      const muscles = exercise.muscles ?? []
      return { id, name: exercise.name, aliases: exercise.aliases, exerciseType: 'WEIGHT', recordMethod: 'SETS_REPS',
        equipmentDescription: null, jointType: null, pplSplit: null, frontBackSplit: null, reviewedRegionCode: exercise.reviewedRegionCode ?? null,
        firstPrimaryMuscleId: exercise.firstPrimaryMuscleId ?? null, instructionSteps: [], selectableForRoutine: true,
        primaryMuscles: muscles.filter(muscle => muscle.role === 'PRIMARY').map(({ id, groupCode, name }, index) => ({ id, groupCode, name, primaryOrder: index + 1 })),
        secondaryMuscles: muscles.filter(muscle => muscle.role === 'SECONDARY').map(({ id, groupCode, name }) => ({ id, groupCode, name })) }
    },
    routines: (_scope: unknown, signal: AbortSignal) => read('routines', signal, mode => ({ ...scope, routines: listed(mode) })),
    weeklyMusclePlan: (_scope: unknown, presetId: string, signal: AbortSignal) => read('plan', signal, () => {
      const preset = schedule.presets.find(value => value.id === presetId)!
      return { ...scope, presetId, presetVersion: preset.version, scheduleVersion: schedule.version,
        routineVersions: [], ...plannedMuscles(preset.assignments.flatMap(({ routineId }) => routines.filter(routine => routine.id === routineId))) }
    }),
    createRoutine: async (_scope: unknown, body: CreateRoutine) => update(body),
    updateRoutine: async (_scope: unknown, id: string, body: UpdateRoutine) => update(body, id),
    deleteRoutine: async (_scope: unknown, id: string) => {
      await sleep(950)
      if (writes.routines === 'failed') { writes.routines = 'normal'; throw netError() }
      schedule = unassignRoutine(schedule, id)
      routines = routines.filter(routine => routine.id !== id)
    },
    closed: async (_owner: unknown, query: ClosedQuery, signal: AbortSignal) => {
      const refresh = nextRecordRefresh
      nextRecordRefresh = null
      if (refresh) return reviewRead(signal, () => {
        if (refresh === 'failed') throw netError()
        return recordPage(query)
      }, { timeout: refresh === 'timeout' })
      return read('records', signal, mode => recordPage(query, mode === 'empty'))
    },
    detail: async () => structuredClone(recent),
    patchWorkoutSettings: async (_scope: unknown, values: WorkoutSettingsPatch) => {
      await sleep(650)
      const fault = writes.rest
      writes.rest = 'normal'
      if (fault === 'conflict') {
        settings = { ...settings, version: String(BigInt(settings.version) + 1n), rest: settings.rest.map(interval => interval.minReps === 1 ? { ...interval, seconds: 150 } : interval) }
      }
      if (settings.version !== values.expectedVersion) throw new WorkoutApiError('WRITE_CONFLICT', 409)
      if (fault === 'failed') throw netError()
      settings = { ...settings, version: String(BigInt(settings.version) + 1n),
        rest: values.rest ?? settings.rest, restMode: values.restMode ?? settings.restMode,
        uniformRestSeconds: values.uniformRestSeconds ?? settings.uniformRestSeconds, alerts: { ...settings.alerts, ...values.alerts } }
      return settings
    },
    getWorkoutSettings: async () => settings,
  })
  const transport: WorkoutTransport = {
    async workoutRequest(_owner, path, method, body, signal) {
      if (path === '/api/v1/deload-periods/current') return response({ ...scope, period: null })
      if (path === '/api/v1/deload-analysis') return response({ ...scope, enabled: true, version: '0', timeZone: 'Asia/Seoul',
        calculationStatus: 'INITIAL', epochInitialWeeks: { numerator: '0', denominator: '1' }, confirmedWeeks: null,
        recommendationThreshold: { numerator: '8', denominator: '1' }, recommendationReady: false,
        policy: { version: '0', targetWeeks: 8, weightPercent: 85, cardioTimePercent: 50, cardioSpeedPercent: 85 } })
      if (!path.startsWith('/api/v1/weekly-schedule')) throw netError()
      let status = 200
      if (method === 'GET') await read('schedule', signal, () => undefined)
      else {
        await sleep(500)
        const fault = writes.schedule
        writes.schedule = 'normal'
        if (fault === 'conflict') { schedule = changedSchedule(schedule); throw new WorkoutApiError('SCHEDULE_STATE_VERSION_CONFLICT', 409) }
        if (fault === 'failed') throw new WorkoutApiError('INVALID_REQUEST', 422)
        if (fault === 'unknown') throw netError()
        const parts = path.split('/'), id = parts[5], expected = schedule.version
        const input = body as { assignments: typeof assignments; name: string; presetId: string; autoEnabled: boolean; presets: { id: string; rotationIncluded: boolean }[] }
        if (path.endsWith('/assignments')) schedule = mockScheduleWrite(schedule, expected,
          { type: 'assign', id, version: schedule.presets.find(preset => preset.id === id)!.version, assignments: input.assignments }, false)
        else if (path.endsWith('/rotation')) schedule = mockScheduleWrite(schedule, expected,
          { type: 'rotate', entries: input.presets.map(p => ({ id: p.id, included: p.rotationIncluded })), enabled: input.autoEnabled }, false)
        else if (path.endsWith('/name')) schedule = mockScheduleWrite(schedule, expected, { type: 'rename', id, name: input.name }, false)
        else if (path.endsWith('/active')) schedule = mockScheduleWrite(schedule, expected, { type: 'activate', id: input.presetId }, false)
        else if (method === 'DELETE') schedule = mockScheduleWrite(schedule, expected, { type: 'delete', id }, false)
        else { schedule = mockScheduleWrite(schedule, expected, { type: 'add', id: newId() }, false); status = 201 }
      }
      return response({ ...scope, stateVersion: schedule.version, activePresetId: schedule.activeId,
        autoEnabled: schedule.autoEnabled, timeZone: 'Asia/Seoul', appliedScheduleVersion: schedule.version, appliedAt: historical.endedAt,
        nextRotationAt: null, presets: schedule.presets.map((preset, index) => ({ ...preset, displayOrder: index + 1,
          presetVersion: preset.version, rotationIncluded: preset.included })) }, status)
    },
  }
  const statistics = Object.assign(new StatisticsApi(disconnected), { overview: async (_scope: unknown, period: Period): Promise<Overview> =>
    exampleOverview(period, reviewHome({ ...sample, schedule, routines }).overview!.plannedDays) })
  const placed = activeWeights(first)[0], lastApprovalAt = recent.endedAt!, leaf = { standardExerciseId: placed.standardExerciseId,
    name: placed.exerciseName, aliases: [], regionCode: 'CHEST' as const, lastApprovalAt }
  const grown = [leaf, ...catalogSamples.filter(value => value.name !== leaf.name && value.exerciseType === 'WEIGHT').map(value => ({ standardExerciseId: value.id,
    name: value.name, aliases: value.aliases, regionCode: value.reviewedRegionCode, primaryMuscleName: value.muscles?.[0]?.name ?? null, lastApprovalAt }))]
  const growthEnvelope = (period: GrowthPeriod, timeZone: string) => ({ ...scope, period, range: { fromDate: null, toDateExclusive: reviewToday, timeZone } })
  const growth = Object.assign(new GrowthApi(disconnected), {
    search: (_scope: unknown, period: GrowthPeriod, zone: string, query: string, offset: number, signal: AbortSignal, group = 'ALL') =>
      read('growthSearch', signal, () => ({ ...growthEnvelope(period, zone), query, offset, exercises: grown.filter(value => value.name.includes(query) && (group === 'ALL' || value.regionCode === group)), nextOffset: null })),
    history: (_scope: unknown, id: string, period: GrowthPeriod, zone: string, _cursor: string | null, signal: AbortSignal) =>
      read('growthDetails', signal, () => ({ ...growthEnvelope(period, zone), standardExerciseId: id,
        points: [{ id: placed.id, placementId: placed.id, routineName: first.name, previousWeightKg: '25', approvedWeightKg: '27.5',
          occurredAt: lastApprovalAt, recordedAt: lastApprovalAt, source: 'WORKOUT', sessionId: recent.id }], nextCursor: null })),
  })
  return { api: api as WorkoutApi, transport, statistics, growth: growth as GrowthApi,
    routineReadCount: () => routineReads,
    setRecordRefresh: (mode: RecordRefresh) => { nextRecordRefresh = mode },
    setRead: (key: string, mode: ReadExample) => { modes[key] = mode }, setWrite: (key: string, mode: WriteExample) => { writes[key] = mode },
    routines: listed, first, presetId: schedule.activeId,
    updateRoutineVersion: () => { routines = routines.map(value => value.id === first.id ? { ...value, version: String(BigInt(value.version) + 1n) } : value) },
    store: { deviceId: async () => recent.editorDeviceId, attempt: async () => null, copies: async () => [],
      prepareStart: async () => { throw netError() }, saveSession: async () => true } }
}
