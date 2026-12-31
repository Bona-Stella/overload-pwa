
import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { Dialog } from '../../components/Dialog.tsx'
import { useEntryPause } from '../../components/entry-pause.ts'
import { useDragOrder } from '../../components/useDragOrder.ts'
import { DragOrderHandle } from '../../components/DragOrderHandle.tsx'
import dragStyles from '../../components/DragOrder.module.css'
import { CardioPlanFields } from '../workout-online/CardioPlanFields.tsx'
import { ExerciseEditHeading } from '../workout-online/ExerciseEditHeading.tsx'
import { CardioSearch } from '../workout-online/CardioSearch.tsx'
import { cardioPlan, draftCardio, emptyCardio, selectCardio } from '../workout-online/cardio-draft.ts'
import { ExerciseSearch } from '../workout-online/ExerciseSearch.tsx'
import { weightDraft } from '../workout-online/validation.ts'
import { approvalStep } from '../workout-online/approval-weight.ts'
import type { CardioActivity, CardioPlan, StandardExercise } from '../workout-online/types.ts'
import { KgWheel } from './WeightFocus.tsx'
import { usePublicDemo } from '../auth/context.ts'
import { FootNote } from './SaveStatus.tsx'
import segmented from '../../components/common-ui/SegmentedControl.module.css'
import type { WeightFocusData } from './types.ts'
import styles from './WorkoutFlow.module.css'
import editStyles from '../workout-online/RoutineEdit.module.css'
import orderStyles from '../workout-online/Presets.module.css'

export function ConfirmWorkoutAction({ title, action, message, onClose, onConfirm, saveIssue, pending = false, tone = 'info', dismiss = '취소' }: {
  title: string; dismiss?: string; action: string; message: ReactNode; saveIssue?: ReactNode; pending?: boolean; onClose: () => void; onConfirm: () => void
  tone?: 'info' | 'warning' | 'destructive'
}) {
  const cancel = useRef<HTMLButtonElement>(null), paused = useEntryPause() !== null
  return <Dialog title={title} tone={tone} onClose={onClose} dismissBlocked={pending} initialFocus={cancel}>
    <div className="stack"><p>{message}</p>{saveIssue}<div className={styles.actions} data-dialog-actions>
      <Button variant="neutral" ref={cancel} pending={pending} onClick={onClose}>{dismiss}</Button>
      <Button variant={tone === 'info' ? 'primary' : tone} loading={pending} disabled={paused} onClick={onConfirm}>{action}</Button>
    </div></div>
  </Dialog>
}

export function WeightChange({ weight, progressionAllowed, onSave, onClose, progressionNote, saveIssue }: {
  weight: WeightFocusData; progressionAllowed: boolean
  onSave: (value: string, mode: 'today' | 'progression') => void; onClose: () => void
  progressionNote?: string; saveIssue?: ReactNode
}) {
  const demo = usePublicDemo(), paused = useEntryPause() !== null
  const [value, setValue] = useState(weight.workingUnavailable ? '' : weight.working || '0'), [mode, setMode] = useState<'today' | 'progression'>('today')
  const [confirmed, setConfirmed] = useState(!weight.workingInitial && !!weight.working)
  const [issue, setIssue] = useState('')
  const label = weight.loadSemantics === 'ASSISTANCE' ? '보조 중량' : '중량'
  return <Dialog title={label + ' 변경'} onClose={onClose}>
    <div className="stack">
      {saveIssue}
      <p className={styles.approvedWeight}><span>현재 승인 {label}</span> <strong>{weight.approved === null ? '없음' : weight.approved + ' kg'}</strong></p>
      <KgWheel label={'변경 ' + label} required boxed="large" valueState={confirmed ? 'confirmed' : 'initial'}
        step={approvalStep(weight.loadType) === '2.5' ? 2.5 : 1} value={value}
        onChange={next => { setValue(next); setConfirmed(true); setIssue('') }} />
      <div className={styles.weightMode}>
        {!demo && <div className={segmented.segment} role="group" aria-label="변경 방식">
          <Button aria-pressed={mode === 'today'} onClick={() => setMode('today')}>오늘만 변경</Button>
          <Button aria-pressed={mode === 'progression'} disabled={!progressionAllowed} onClick={() => setMode('progression')}>진행 {label} 변경</Button>
        </div>}
        <p role="status">{demo ? '변경한 중량은 이번 체험 운동에만 적용돼요.' : mode === 'today' ? '이번 운동에만 적용하고 기준 기록에는 넣지 않아요.' : progressionNote ?? '다음 정상 운동에 적용하는 승인 흐름을 시연해요.'}</p>
        {!demo && !progressionAllowed && <p>진행 {label} 변경은 원래 루틴에 있던 운동에서만 사용할 수 있어요.</p>}
      </div>
      <FootNote>완료한 세트는 그대로예요.</FootNote>
      {issue && <StatusNotice error>{issue}</StatusNotice>}
      <div className={styles.actions} data-dialog-actions><Button variant="neutral" onClick={onClose}>취소</Button><Button variant="primary" disabled={paused} onClick={() => {
        try { onSave(weightDraft(value), mode) }
        catch (error) { setIssue(error instanceof Error ? error.message : '변경 중량을 확인해 주세요.') }
      }}>확인</Button></div>
    </div>
  </Dialog>
}

type ListItem = { id: string; name: string; status: string }
export function ExerciseList({ weights, cardio, current, onClose, onSelect, onApply, saveIssue }: {
  weights: ListItem[]; cardio: ListItem[]; current: string; saveIssue?: ReactNode; onClose: () => void
  onSelect: (id: string) => void; onApply: (order: { weights: string[]; cardio: string[] }) => void
}) {
  const [order, setOrder] = useState(() => ({ weights: weights.map(w => w.id), cardio: cardio.map(c => c.id) }))
  const [moveNotice, setMoveNotice] = useState('')
  const paused = useEntryPause() !== null
  const helpId = useId()
  const sorting = useDragOrder<'weights' | 'cardio'>(move)
  const changed = order.weights.some((id, i) => weights[i]?.id !== id) || order.cardio.some((id, i) => cardio[i]?.id !== id)
  function move(kind: 'weights' | 'cardio', id: string, targetId: string, handle: HTMLButtonElement) {
    const from = order[kind].indexOf(id), to = order[kind].indexOf(targetId)
    if (from < 0 || to < 0 || from === to) return
    const next = [...order[kind]]
    const [entry] = next.splice(from, 1)
    next.splice(to, 0, entry)
    setOrder({ ...order, [kind]: next })
    setMoveNotice(`${from + 1}번 종목이 ${to + 1}번으로 이동했어요.`)
    requestAnimationFrame(() => handle.focus({ preventScroll: true }))
  }
  return <Dialog title="이번 운동 종목" onClose={onClose}>
    <div className="stack">
      {saveIssue}
      <p className="muted small" id={helpId}>오른쪽 점을 끌면 순서를 바꿀 수 있어요.<span className="sr-only"> 위·아래 방향키로도 바꿀 수 있어요.</span></p>
      <p className="sr-only" role="status">{moveNotice}</p>
      {([['weights', weights], ['cardio', cardio]] as const).map(([kind, source]) => {
        const items = order[kind].map(id => source.find(item => item.id === id)!)
        const dragging = sorting.drag?.group === kind
        return items.length > 0 && <section key={kind} data-order-group={kind} data-sorting={dragging}>
          <h3 className={styles.eyebrow}>{kind === 'weights' ? 'WEIGHT' : 'CARDIO'}</h3>
          {items.map((item, index) => <div className={`${orderStyles.orderRow} ${styles.exerciseOrderRow} ${dragStyles.row}`} key={item.id}
            data-order-row={item.id} data-workout-row={item.id} data-dragging={dragging && sorting.drag?.from === index}
            style={sorting.rowStyle(kind, index)}>
            <span className={orderStyles.number}>{String(index + 1).padStart(2, '0')}</span>
            <Button shape="control" className={styles.listSelect} aria-label={item.name} aria-current={item.id === current ? 'step' : undefined} disabled={paused}
              aria-disabled={!!sorting.drag} onClick={() => { if (!sorting.drag) onSelect(item.id) }}>
              <span className={orderStyles.orderInfo}><strong title={item.name}>{item.name}</strong><small>{item.status}</small></span>
            </Button>
            <div className={orderStyles.orderActions}>
              <DragOrderHandle aria-label={item.name + ' 순서 이동'} aria-describedby={helpId}
                disabled={items.length < 2} {...sorting.handleProps(kind, item.id, order[kind], index)} />
            </div>
          </div>)}
        </section>
      })}
      <div className={styles.actions} data-dialog-actions>
        <Button variant="neutral" onClick={onClose}>목록 닫기</Button>
        <Button variant="primary" disabled={paused || !changed || !!sorting.drag} onClick={() => onApply(order)}>변경하기</Button>
      </div>
    </div>
  </Dialog>
}

export function SessionExerciseSearch({ replace, exercises, onSelect, onClose, saveIssue }: {
  saveIssue?: ReactNode; replace: boolean; exercises: StandardExercise[]; onSelect: (exercise: StandardExercise) => void; onClose: () => void
}) {
  const paused = useEntryPause() !== null
  return <Dialog title={replace ? '현재 종목 교체' : '이번 운동에 종목 추가'} onClose={onClose}>
    <div className="stack">
      {saveIssue}
      <p className="muted small">이번 운동에만 적용돼요.</p>
      <ExerciseSearch exercises={exercises} defaultOpen disabled={paused} onSelect={onSelect} />
      <Button variant="neutral" onClick={onClose}>취소</Button>
    </div>
  </Dialog>
}

export function SessionCardioPlan({ activities, index, plan, canReplace = true, onSave, onClose, saveIssue }: {
  saveIssue?: ReactNode; activities: CardioActivity[]; index: number; plan?: CardioPlan; canReplace?: boolean
  onSave: (plan: CardioPlan) => void; onClose: () => void
}) {
  const [draft, setDraft] = useState(() => plan ? draftCardio(plan) : emptyCardio())
  const [picking, setPicking] = useState(!plan)
  const [issue, setIssue] = useState('')
  const paused = useEntryPause() !== null
  const action = plan ? '유산소 변경 적용' : '유산소 추가'
  return <Dialog title={plan ? '유산소 계획 편집' : '이번 운동에 유산소 추가'} onClose={onClose}>
    <form className="stack" onSubmit={event => {
      event.preventDefault()
      if (picking || paused) return
      try {
        onSave(cardioPlan(draft))
      } catch (error) { setIssue(error instanceof Error ? error.message : '유산소 계획을 확인해 주세요.') }
    }}>
      {saveIssue}
      <p className="muted small">이번 운동에만 적용돼요.</p>
      {picking ? <CardioSearch activities={activities} onSelect={activity => {
        setDraft(selectCardio(draft, activity)); setPicking(false); setIssue('')
      }} /> : <Card className={editStyles.exercise}>
        <ExerciseEditHeading index={index} name={draft.name} picking={picking} disabled={!canReplace} onChange={() => setPicking(true)} />
        <CardioPlanFields key={draft.standardExerciseId ?? draft.name} value={draft} onChange={next => { setDraft(next); setIssue('') }} />
        {!canReplace && <small className="muted">종목 교체는 측정을 시작하기 전에 할 수 있어요.</small>}
      </Card>}
      {issue && <StatusNotice error>{issue}</StatusNotice>}
      <div className={styles.actions} data-dialog-actions><Button variant="neutral" onClick={onClose}>취소</Button>{!picking && <Button variant="primary" type="submit" disabled={paused}>{action}</Button>}</div>
    </form>
  </Dialog>
}
