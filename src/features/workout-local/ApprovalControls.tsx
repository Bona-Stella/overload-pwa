import { Button } from '../../components/ui.tsx'
import { useState } from 'react'
import type { EditorState, LocalWorkoutController } from './controller.ts'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { matchesOriginalCombination } from '../workout-online/approval-weight.ts'
import { weightDraft } from '../workout-online/validation.ts'
import { WeightWheelField } from '../workout-flow/WeightWheelFields.tsx'

const approvalReason: Record<string, string> = { ROUTINE_CHANGED: '다른 곳에서 루틴이 바뀌었어요.', SESSION_COMBINATION_CHANGED: '현재 운동의 종목 또는 장비가 바뀌었어요.', SOURCE_REMOVED: '원래 루틴이나 그 안의 운동이 삭제됐어요.', NO_SOURCE_PLACEMENT: '원래 루틴에 없던 운동이에요.', PREDECESSOR_PENDING: '앞서 요청한 중량 승인을 먼저 확인해 주세요.', PREDECESSOR_NOT_APPLIED: '앞서 요청한 중량 승인이 적용되지 않았어요.' }
export function ApprovalControls({ state, controller }: { state: EditorState; controller: LocalWorkoutController }) {
  const workout = state.workout!
  const groups = [...new Set(workout.approvalResults.filter(r => r.status === 'PENDING').map(r => r.sessionExerciseId))]
  return <section className="stack" aria-label="중량 승인 상태">
    {workout.snapshot.approvalRequests.map(request => { const result = workout.approvalResults.find(r => r.id === request.id)
      return <p className="muted small" key={request.id}>{workout.exerciseNames[request.sessionExerciseId] ?? '운동 종목'} · {workout.loadSemanticsByExercise?.[request.sessionExerciseId] === 'ASSISTANCE' ? '보조 중량 요청' : '요청'} {request.nextApprovedWeightKg} kg · {result?.status === 'APPLIED' ? '적용됨' : result?.status === 'NOT_APPLIED' ? '적용하지 않음' : result?.status === 'PENDING' ? '승인 확인 필요' : '연결되면 전송'}</p>
    })}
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
  return <section className="card stack"><h3>{w.exerciseNames[id] ?? '운동 종목'} · 승인 확인 필요</h3>
    <p>{approvalReason[pending[0]?.reason ?? ''] ?? '현재 루틴의 승인 중량을 확인해 주세요.'} 완료한 세트는 그대로 저장돼 있어요. 여기서 선택해도 이전 기록은 바뀌지 않아요.</p>
    <Button disabled={busy} onClick={() => decide(true)}>현재 루틴 중량 유지</Button>
    {canApprove && <>
      <WeightWheelField label={w.loadSemanticsByExercise?.[id] === 'ASSISTANCE' ? '지금 다시 승인할 보조 중량' : '지금 다시 승인할 중량'} value={value} disabled={busy} loadType={source.loadType}
        onChange={next => { setValue(next); setIssue('') }} />
      <Button variant="primary" disabled={busy} onClick={() => decide(false)}>이 중량으로 지금 재승인</Button>
    </>}
    {issue && <p role="alert">{issue}</p>}
    {confirmation}
  </section>
}
