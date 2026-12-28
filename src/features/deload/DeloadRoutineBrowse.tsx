import { useEffect, useEffectEvent, useState } from 'react'
import { navigateBack } from '../../app/navigation.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { StatusNotice } from '../../components/ui.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { boundaryError } from '../home/load.ts'
import { PresetHeader } from '../workout-online/PresetControls.tsx'
import { RoutineCards } from '../workout-online/RoutineCards.tsx'
import { RoutineDetail } from '../workout-online/RoutineDetail.tsx'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { CombinationMemoSession } from '../workout-online/combination-memo-session.ts'
import type { CardioActivity, Manufacturer, Routine, RoutineSummary, Scope, StandardExercise } from '../workout-online/types.ts'
import type { TrainingSchedule } from '../workout-online/useTrainingSchedule.ts'
import { deloadIssue } from './useDeloadControls.ts'
import styles from './Deload.module.css'

export type DeloadBrowseRoute = { presetId: string; routineId?: string }
export type DeloadRoutineSource = {
  api: WorkoutApi; routines: RoutineSummary[]; exercises: StandardExercise[]; manufacturers: Manufacturer[]
  activities: CardioActivity[]; memoSession: CombinationMemoSession | null
}

export function DeloadRoutineBrowse({ scope, training, source, route, setRoute, onInvalid }: {
  scope: Scope; training: TrainingSchedule; source?: DeloadRoutineSource; route: DeloadBrowseRoute
  setRoute: (next: DeloadBrowseRoute | null, replace?: boolean) => void; onInvalid: (error: unknown) => void
}) {
  const { schedule } = training
  const preset = schedule?.presets.find(item => item.id === route.presetId)
  const assignedIds = new Set(preset?.assignments.map(item => item.routineId))
  const assigned = source?.routines.filter(item => assignedIds.has(item.id)) ?? []
  const listed = assigned.find(item => item.id === route.routineId)
  const [routine, setRoutine] = useState<Routine>()
  const [opening, setOpening] = useState<string | null>(null)
  const [issue, setIssue] = useState<{ id: string; text: string }>()
  const read = usePageRead(!!source && !!preset)
  const detail = listed && routine?.id === listed.id && BigInt(routine.version) >= BigInt(listed.version) ? routine : undefined
  const unavailable = !source || !preset || assigned.length !== assignedIds.size
  const readRoutine = async (id: string, publish: (next: Routine) => void) => {
    if (!source || !assignedIds.has(id)) return
    await read.read(async signal => {
      const next = await source.api.routine(scope, id, signal)
      const summary = assigned.find(item => item.id === id)
      if (!summary || BigInt(next.version) < BigInt(summary.version)) throw new Error('Routine version changed')
      await source.memoSession?.prepareRoutine(next, signal)
      return next
    }, publish, error => {
      if (boundaryError(error)) onInvalid(error)
      setIssue({ id, text: deloadIssue(error, '루틴을 불러오지 못했어요.') })
    })
  }
  const openRoutine = (id: string) => {
    if (opening) return
    setOpening(id)
    setIssue(undefined)
    void readRoutine(id, next => {
      setRoutine(next)
      setRoute({ presetId: route.presetId, routineId: id })
    }).finally(() => setOpening(null))
  }
  const restore = useEffectEvent((id: string) => { void readRoutine(id, setRoutine) })
  const restoreId = !detail && !unavailable && listed && issue?.id !== listed.id ? listed.id : undefined
  useEffect(() => { if (restoreId) restore(restoreId) }, [restoreId])

  const backToPlan = () => navigateBack(() => setRoute(null, true))
  const backToWeek = () => navigateBack(() => setRoute({ presetId: route.presetId }, true))
  return <div className={styles.page} data-deload-routine-browse>
    <div className={styles.page} hidden={!!route.routineId}>
      <RecordSubpageHeader title="상세보기" onBack={backToPlan} backLabel="디로딩 방식 선택으로" />
      {issue && <StatusNotice error>{issue.text}</StatusNotice>}
      {!unavailable && schedule && preset ? <RoutineCards assignedView week={preset} timeZone={schedule.timeZone ?? undefined}
        summaries={assigned} busy={!!opening} openingRoutineId={opening} onSelect={openRoutine}
        presetHeader={viewToggle => <PresetHeader schedule={schedule} viewed={preset} busy={!!opening} readOnly viewOnly viewToggle={viewToggle} />} />
        : training.loading ? <LoadingSkeleton layout="detail" label="주간 루틴 일정을 확인하고 있어요." />
          : <ReadError layout="page" title="주간 일정을 불러오지 못했어요"
            action={training.issue && <RefreshButton appearance="retry" onRefresh={training.refresh} />} />}
    </div>
    {route.routineId && (detail && source ? <RoutineDetail routine={detail} exercises={source.exercises}
      activities={source.activities} manufacturers={source.manufacturers} presets={schedule?.presets}
      timeZone={schedule?.timeZone ?? undefined} managementBlocked memosPrepared={!!source.memoSession}
      onBack={backToWeek} backLabel="주간 루틴 상세보기로" /> : <>
      <RecordSubpageHeader title="루틴 상세" onBack={backToWeek} backLabel="주간 루틴 상세보기로" />
      {restoreId || training.loading ? <LoadingSkeleton layout="detail" label="루틴을 확인하고 있어요." />
        : <ReadError layout="page" title="루틴을 불러오지 못했어요"
          action={!unavailable && listed && <RefreshButton appearance="retry" onRefresh={() => setIssue(undefined)} />} />}
    </>)}
  </div>
}
