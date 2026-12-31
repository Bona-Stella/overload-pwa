import { useEffect, useState } from 'react'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { RoutineDetail } from './RoutineDetail.tsx'
import type { WorkoutApi } from './api.ts'
import type { CardioActivity, Manufacturer, Routine, Scope, StandardExercise } from './types.ts'

export function HandoffRoutine({ api, scope, routineId, definitions, activities, manufacturers, onBack, backLabel, showSchedule, prepared, memosPrepared }: {
  api: WorkoutApi; scope: Scope; routineId: string; definitions: StandardExercise[]
  activities: CardioActivity[]; manufacturers: Manufacturer[]; onBack: () => void; backLabel?: string; showSchedule?: boolean
  prepared?: Routine; memosPrepared?: boolean
}) {
  const [routine, setRoutine] = useState<Routine | null>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (prepared) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => api.routine(scope, routineId, signal)).then(value => {
      if (!abort.signal.aborted) setRoutine(value)
    }).catch(() => { if (!abort.signal.aborted) setRoutine(null) })
    return () => abort.abort()
  }, [api, scope, routineId, retry, prepared])
  const detail = prepared ?? routine
  const recovery = useReadRecoveryToast([scope.userId, scope.dataGeneration, routineId].join(':'), detail ? 'ready' : routine === null ? 'failed' : 'pending')
  if (detail) return <><RoutineDetail routine={detail} exercises={definitions} activities={activities}
    manufacturers={manufacturers} managementBlocked onBack={onBack} backLabel={backLabel ?? '운동 화면으로'} showSchedule={showSchedule} memosPrepared={memosPrepared} />
    <Toast toast={recovery.toast} onDismiss={recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </>
  return <>
    <RecordSubpageHeader title="루틴 상세" onBack={onBack} backLabel={backLabel} />
    {routine === undefined ? <LoadingSkeleton layout="detail" label="루틴을 불러오고 있어요." />
      : <ReadError layout="page" title="루틴을 불러오지 못했어요" action={<RefreshButton appearance="retry" onRefresh={() => recovery.retry(() => { setRoutine(undefined); setRetry(value => value + 1) })} />} />}
  </>
}
