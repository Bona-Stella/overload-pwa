import { useState } from 'react'
import { Dialog } from '../../components/Dialog.tsx'
import { durationLabel } from '../../components/duration.ts'
import { AttentionLine } from '../../components/common-ui/ContentFeedback.tsx'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { ValueRows } from '../../components/common-ui/ValueRows.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { recordTime } from '../../components/record-time.ts'
import { resultView, workoutExerciseName } from '../workout-local/flow-data.ts'
import type { LocalWorkout } from '../workout-local/types.ts'
import type { KeptWorkout, WorkoutStore } from './storage.ts'
import type { Scope, StandardExercise } from './types.ts'

function records(workout: LocalWorkout, definitions: StandardExercise[]) {
  const { snapshot, initialPlan, exerciseNames, loadSemanticsByExercise } = workout
  const name = (id: string) => workoutExerciseName(id, snapshot, initialPlan, definitions, exerciseNames)
  const sets = snapshot.performedSets.toSorted((a, b) => a.completedAt.localeCompare(b.completedAt)).map(set => {
    const { kg, additionalKg, reps, loadType } = resultView(set)
    const load = loadType === 'BODYWEIGHT' ? '맨몸' + (Number(additionalKg) ? ` + ${additionalKg}kg` : '')
      : (loadSemanticsByExercise?.[set.sessionExerciseId] === 'ASSISTANCE' ? '보조 중량 ' : '') + kg + 'kg'
    return { id: set.id, label: `${name(set.sessionExerciseId)} ${set.ordinal}세트`, value: `${load} × ${reps}회` }
  })
  const cardio = snapshot.cardioResults.flatMap(record => record.status === 'COMPLETED'
    ? [{ id: record.id, label: name(record.sessionActivityId), value: durationLabel(record.result.activeMs) }] : [])
  return [...sets, ...cardio]
}

/** Workouts that ended elsewhere before this device could save them. They never return to the server. */
export function KeptWorkouts({ store, scope, workouts, definitions, onChanged }: {
  store: Pick<WorkoutStore, 'deleteKeptWorkout'>; scope: Scope; workouts: KeptWorkout[]; definitions: StandardExercise[]; onChanged: () => void
}) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [confirm, confirmation] = useConfirmation()
  if (workouts.length === 0) return null
  const remove = async (kept: KeptWorkout) => {
    if (!await confirm({ title: '이 운동 기록을 지울까요?', description: '이 기기에만 있는 기록이라 지우면 되돌릴 수 없어요.', confirmLabel: '지우기', destructive: true })) return
    setFailed(false)
    try {
      await store.deleteKeptWorkout(scope, kept.key)
      if (workouts.length === 1) setOpen(false)
      onChanged()
    }
    catch { setFailed(true) }
  }
  return <>
    <AttentionLine action={<NoticeButton onClick={() => setOpen(true)}>확인하기</NoticeButton>}>저장하지 못한 운동 {workouts.length}건</AttentionLine>
    {open && <Dialog title="저장하지 못한 운동" onClose={() => setOpen(false)}>
      <div className="stack">
        <p className="muted">운동이 먼저 종료되거나 다른 기기로 옮겨져 서버에 저장하지 못한 기록이에요. 운동 기록과 통계에는 포함되지 않아요. 내용을 확인한 뒤 지워 주세요.</p>
        {workouts.map(kept => {
          const { workout } = kept, rows = workout ? records(workout, definitions) : []
          return <Card className="stack" key={kept.key.join(':')} data-kept-workout>
            <h3>{workout?.initialPlan.routineName ?? '내용을 읽을 수 없는 기록'}</h3>
            {workout && <p className="muted small">{recordTime(workout.startedAt, Intl.DateTimeFormat().resolvedOptions().timeZone, '')}</p>}
            {rows.length > 0 ? <ValueRows rows={rows} />
              : workout && <p className="muted">완료한 세트가 없어요.</p>}
            <Button variant="destructive" onClick={() => void remove(kept)}>이 기기에서 지우기</Button>
          </Card>
        })}
        {failed && <StatusNotice error>기록을 지우지 못했어요. 다시 시도해 주세요.</StatusNotice>}
      </div>
    </Dialog>}
    {confirmation}
  </>
}
