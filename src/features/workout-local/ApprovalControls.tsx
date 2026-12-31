import { useState } from 'react'
import type { EditorState, LocalWorkoutController } from './controller.ts'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { matchesOriginalCombination } from '../workout-online/approval-weight.ts'
import { weightDraft } from '../workout-online/validation.ts'
import { ApprovalForm } from '../workout-flow/ApprovalForm.tsx'

const approvalReason: Record<string, string> = { ROUTINE_CHANGED: '다른 곳에서 루틴이 바뀌었어요.', SESSION_COMBINATION_CHANGED: '현재 운동의 종목 또는 장비가 바뀌었어요.', SOURCE_REMOVED: '원래 루틴이나 그 안의 운동이 삭제됐어요.', NO_SOURCE_PLACEMENT: '원래 루틴에 없던 운동이에요.', PREDECESSOR_PENDING: '앞서 요청한 중량 승인을 먼저 확인해 주세요.', PREDECESSOR_NOT_APPLIED: '앞서 요청한 중량 승인이 적용되지 않았어요.' }
export function ApprovalControls({ state, controller }: { state: EditorState; controller: LocalWorkoutController }) {
  const workout = state.workout!
  const groups = [...new Set(workout.approvalResults.filter(r => r.status === 'PENDING').map(r => r.sessionExerciseId))]
  const settled = workout.snapshot.approvalRequests.flatMap(request => {
    const status = workout.approvalResults.find(result => result.id === request.id)?.status
    return status === 'PENDING' ? [] : [{ request, text: status === 'APPLIED' ? '적용됨' : status === 'NOT_APPLIED' ? '적용하지 않음' : '연결되면 전송' }]
  })
  return <section className="stack" aria-label="중량 승인 상태">
    {settled.map(({ request, text }) => <p className="muted small" key={request.id}>{workout.exerciseNames[request.sessionExerciseId] ?? '운동 종목'} · {workout.loadSemanticsByExercise?.[request.sessionExerciseId] === 'ASSISTANCE' ? '보조 중량 ' : ''}{request.nextApprovedWeightKg} kg · {text}</p>)}
    {groups.map(id => <ApprovalChoice key={id + ':' + workout.approvalResults.filter(r => r.sessionExerciseId === id && r.status === 'PENDING').map(r => r.id).join(':')} state={state} controller={controller} id={id} />)}
  </section>
}
function ApprovalChoice({ state, controller, id }: { state: EditorState; controller: LocalWorkoutController; id: string }) {
  const w = state.workout!, pending = w.approvalResults.filter(r => r.sessionExerciseId === id && r.status === 'PENDING')
  const [value, setValue] = useState(w.snapshot.approvalRequests.filter(r => r.sessionExerciseId === id).at(-1)?.nextApprovedWeightKg ?? '')
  const [issue, setIssue] = useState('')
  const busy = !state.writable || state.pending > 0 || state.syncStatus === 'SENDING' || !!w.finish
  const source = w.initialPlan.weightExercises.find(e => e.sessionExerciseId === id)
  const canApprove = source && matchesOriginalCombination(w.initialPlan, w.snapshot, id) && !pending.some(r => r.reason === 'SOURCE_REMOVED' || r.reason === 'NO_SOURCE_PLACEMENT')
  const [confirm, confirmation] = useConfirmation()
  const decide = (keep: boolean) => {
    let kg = ''
    if (!keep) {
      try { kg = weightDraft(value) }
      catch { setIssue(value.trim() ? '입력한 중량을 확인해 주세요.' : '중량을 입력해 주세요.'); return }
    }
    setIssue('')
    void confirm({
      title: keep ? '현재 루틴 중량을 유지할까요?' : '새 중량을 승인할까요?',
      description: <p>{keep ? '남은 승인 요청은 적용하지 않아요.' : <>{kg} kg을 지금부터 적용해요.<br />이전 기록은 그대로예요.</>}</p>,
      confirmLabel: keep ? '현재 중량 유지' : '중량 승인',
      onConfirm: async () => {
        const saved = await controller.resolveApproval(id, pending.map(r => r.id), keep ? 'KEEP_CURRENT' : 'REAPPROVE', kg)
        if (!saved && !controller.getSnapshot().syncIssue) setIssue('중량 승인 요청을 진행하지 못했어요. 연결과 현재 운동 상태를 확인해 주세요.')
      },
    })
  }
  return <>
    <ApprovalForm name={w.exerciseNames[id] ?? '이 운동의'} weightLabel={w.loadSemanticsByExercise?.[id] === 'ASSISTANCE' ? '보조 중량' : '중량'}
      reason={approvalReason[pending[0]?.reason ?? ''] ?? '현재 루틴의 승인 중량을 확인해 주세요.'}
      value={value} loadType={source?.loadType ?? null} disabled={busy} approvable={!!canApprove} issue={issue}
      onChange={next => { setValue(next); setIssue('') }} onDecide={decide} />
    {confirmation}
  </>
}
