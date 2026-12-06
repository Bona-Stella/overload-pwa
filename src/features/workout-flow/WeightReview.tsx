import type { LoadSemantics } from '../workout-online/types.ts'
import { iconGlyphs } from '../../components/icons/glyphs.ts'
import { useEffect, useRef, useState } from 'react'
import { useNavigationGuard } from '../../app/navigation.ts'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { Button, Card } from '../../components/ui.tsx'
import { CircleCheck } from '../../components/common-ui/CircleCheck.tsx'
import { Dialog } from '../../components/Dialog.tsx'
import { createRepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import type { RepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import { NumberWheel } from '../../components/NumberWheel.tsx'
import { weightDraft } from '../workout-online/validation.ts'
import { adjustApproval, approvalStep, suggestedApproval } from '../workout-online/approval-weight.ts'
import type { WeightSummary } from './WorkoutSummary.tsx'
import styles from './WorkoutFlow.module.css'
import detailStyles from './WorkoutRecordDetail.module.css'

type WeightChange = { previous: string; next: string; loadSemantics?: LoadSemantics }

export function ReviewWeightChange({ previous, next, loadSemantics, confirmed = false }: Omit<WeightChange, 'next'> & { next?: string; confirmed?: boolean }) {
  const direction = next === undefined ? 'same' : compareWeight(next, previous)
  const assisted = loadSemantics === 'ASSISTANCE'
  const tone = assisted && direction !== 'same' ? direction === 'increase' ? 'decrease' : 'increase' : direction
  const directionLabel = (assisted ? (direction === 'increase' ? '보조 중량 증가' : '보조 중량 감소') : direction === 'increase' ? '증량' : '감량') + (confirmed ? '' : ' 검토')
  return <span className={`${styles.reviewChange} approval-values`}>
    <span>{assisted && '보조 중량 '}{previous}kg</span>
    {next !== undefined && <>{' '}<span>{iconGlyphs.forward}</span>{' '}
      <span className={styles.reviewResult} data-approval-direction={tone}>
        <strong>{next}kg</strong>
        {direction !== 'same' && <>{' '}<b role="img" aria-label={directionLabel}>{direction === 'increase' ? iconGlyphs.up : iconGlyphs.down}</b></>}
      </span>
    </>}
  </span>
}

export function WeightApprovalStatus({ previous, next, loadSemantics }: WeightChange) {
  const direction = compareWeight(next, previous)
  const assisted = loadSemantics === 'ASSISTANCE'
  const tone = assisted && direction !== 'same' ? direction === 'increase' ? 'decrease' : 'increase' : direction
  return <span className={styles.reviewApprovalState} data-approval-direction={tone}>
    {direction === 'same' ? '변경 없음' : assisted ? (direction === 'increase' ? '보조 중량 증가 완료' : '보조 중량 감소 완료')
      : direction === 'increase' ? '증량 완료' : '감량 완료'}
  </span>
}

export function WeightReview({ weights, preview = false, readOnly = false, onApprove, onDefer, disabled = false, approvalIssue }: { weights: WeightSummary[]; preview?: boolean; readOnly?: boolean; onApprove?:(choices:{id:string;nextKg:string}[])=>Promise<boolean>;onDefer?:()=>void;disabled?:boolean;approvalIssue?:string }) {
  const [excluded, setExcluded] = useState<string[]>([])
  const [drafts, setDrafts] = useState<Record<string,string>>({})
  const [modal, setModal] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string[]>([]), [approved, setApproved] = useState<string[]>([])
  const [closePointerGuard] = useState(createRepeatPointerGuard)
  const submitting=useRef(false),[saving,setSaving]=useState(false),[confirmationIssue,setConfirmationIssue]=useState('')
  const defaultWeight = (weight: WeightSummary) => weight.review!.recommendedKg ?? (preview ? suggestedApproval(weight.review!.referenceKg, weight.review!.direction, weight.loadType ?? null, weight.loadSemantics) : null)
  const pendingReviews = weights.filter(w => w.review && (readOnly || !approved.includes(w.id) && defaultWeight(w) !== null))
  const targets = pendingReviews.filter(w => !excluded.includes(w.id))
  const confirmedTargets = targets.filter(w => confirming.includes(w.id))
  const current = pendingReviews.find(w => w.id === modal)
  const approvalLabel = targets.length === pendingReviews.length ? '전체 승인' : '선택 승인'
  const nextWeight = (weight: WeightSummary) => drafts[weight.id] ?? defaultWeight(weight)!
  const hasDraft = !!onApprove && !readOnly && !preview && pendingReviews.some(w => drafts[w.id] !== undefined && drafts[w.id] !== defaultWeight(w))
  const [confirm, confirmation] = useConfirmation()
  useNavigationGuard(() => !hasDraft || confirm({ title: '승인 중량 초안을 버릴까요?',
    description: <p>루틴에 이미 저장한 승인 중량은 유지돼요.</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal: true,
  }))
  useEffect(() => {
    if (!hasDraft) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [hasDraft])
  if (!pendingReviews.length) return null
  return <Card className={readOnly ? styles.reviewCard : `${styles.reviewCard} ${detailStyles.pendingReview}`} aria-label={readOnly?"당시 중량 검토":"중량 검토 카드"}>
    <div className="section-heading approval-toolbar">
      <h2 className={detailStyles.reviewTitle}>{readOnly?'당시 중량 검토':'중량 변경 검토 사항'}</h2>
      {!readOnly && onDefer && <Button variant="secondary" shape="control" className={styles.deferButton} pending={saving} onClick={onDefer}>승인 보류</Button>}
      {!readOnly && <Button shape="control" className={styles.approveButton} disabled={!targets.length||!onApprove&&!preview||disabled&&!saving} pending={saving}
        title={preview?'서버에 저장하지 않는 합성 승인 시연':undefined}
        onClick={event => { closePointerGuard.arm(event); setConfirmationIssue(''); setConfirming(targets.map(w => w.id)) }}>
        {approvalLabel}
      </Button>}
    </div>
    {readOnly&&<p className="muted small">운동 종료 당시 저장된 평가와 승인 기록입니다.</p>}
    {!readOnly&&!preview&&!onApprove && <p className="muted small" role="status">선택·무게 수정은 승인 초안입니다. 현재는 검토만 가능하며 공식 승인 중량은 저장되지 않습니다.</p>}{!readOnly&&preview&&!onApprove&&<p className="muted small">합성 승인 시연 · 서버에는 저장하지 않습니다. 실제 계정 승인과 별개입니다.</p>}
    {pendingReviews.map(weight => {
      const review = weight.review!
      const previous = (readOnly ? review.approval?.previousWeightKg : undefined) ?? review.referenceKg
      const next = readOnly ? review.approval?.nextWeightKg ?? review.previewApproval?.nextWeightKg ?? review.recommendedKg : nextWeight(weight)
      const change = <ReviewWeightChange previous={previous} next={next} loadSemantics={weight.loadSemantics} confirmed={readOnly && !!review.approval} />
      const sets = <span data-incomplete={!readOnly && review.incomplete || undefined}>{review.completed}/{review.planned}세트</span>
      const reps = review.sets.length ? review.sets.map((set,i) => <span key={set.id}>{i > 0 && ' / '}<span data-direction={set.contributes ? review.direction : undefined}>{set.reps}회</span></span>) : '완료한 세트 없음'
      return <section className={styles.recordItem + " approval-review-row"} key={weight.id} data-weight-review={review.direction}>
        {readOnly ? <>
          <div className={styles.weightReviewHead}><h3>{weight.name}</h3>{change}</div>
          <div className={styles.reviewHistoryValues}>
            {sets}<span className={styles.reviewHistoryReps}>{reps}</span>
            {review.approval
              ? <WeightApprovalStatus previous={review.approval.previousWeightKg} next={review.approval.nextWeightKg} loadSemantics={weight.loadSemantics} />
              : <span className={styles.reviewApprovalState} title={review.previewApproval ? '합성 승인 시연 · 서버·DB 미저장' : undefined}>
                {review.previewApproval ? '시연 승인 · DB 미저장' : preview ? '미승인 · 합성 표본' : '미승인'}
              </span>}
          </div>
        </> : <div className={`${styles.approvalRow} approval-item`}>
          <CircleCheck label={weight.name + ' 승인 선택'} disabled={disabled||saving} checked={!excluded.includes(weight.id)}
            onCheckedChange={checked => setExcluded(ids => checked ? ids.filter(id => id !== weight.id) : [...ids, weight.id])} />
          <h3 title={weight.name}>{weight.name}</h3>
          <Button shape="control" className={styles.reviewButton} disabled={disabled&&!saving} pending={saving} onClick={event => { closePointerGuard.arm(event); setModal(weight.id) }}>무게 수정</Button>
          <div className={styles.reviewValues}>{change}<div className={styles.reviewEvidence}>{sets}{' · '}{reps}</div></div>
        </div>}
      </section>
    })}
    {confirmedTargets.length > 0 && (onApprove||preview) && <Dialog tone="info" title={preview?'합성 승인 시연':'중량 승인'} closePointerGuard={closePointerGuard} dismissBlocked={saving} onClose={()=>{if(!submitting.current)setConfirming([])}}><p>{onApprove&&!preview?<>선택한 {confirmedTargets.length}종목의 중량을 현재 루틴에 저장해요.</>:<>검수용 {confirmedTargets.length}종목이에요.<br />실제 루틴에는 저장되지 않아요.</>}</p>{(approvalIssue||confirmationIssue)&&<p role="alert">{approvalIssue||confirmationIssue}</p>}<div className="row"><Button variant="neutral" pending={saving} onClick={()=>setConfirming([])}>취소</Button><Button variant="primary" disabled={disabled&&!saving} loading={saving} onClick={async()=>{
      if(submitting.current)return
      submitting.current=true;setSaving(true);setConfirmationIssue('')
      try {
        if (!onApprove || await onApprove(confirmedTargets.map(w => ({ id:w.id, nextKg:nextWeight(w) })))) {
          if (preview) setApproved(ids => [...ids,...confirmedTargets.map(w => w.id)])
          setConfirming([])
        } else setConfirmationIssue('승인 저장을 확인하지 못했습니다. 최신 이력을 확인한 뒤 다시 시도해 주세요.')
      }
      catch{setConfirmationIssue('승인 저장을 확인하지 못했습니다. 연결 상태와 최신 이력을 확인해 주세요.')}
      finally{submitting.current=false;setSaving(false)}
    }}>{preview?'시연 확인':'승인 확인'}</Button></div></Dialog>}
    {current && <ApprovalWeightDialog weight={current} value={nextWeight(current)} closePointerGuard={closePointerGuard}
      onClose={() => setModal(null)} onConfirm={value => { setDrafts(values => ({ ...values, [current.id]:value })); setModal(null) }} />}
    {confirmation}
  </Card>
}

function ApprovalWeightDialog({ weight, value, onConfirm, onClose, closePointerGuard }: { weight: WeightSummary; value: string; onConfirm: (value: string) => void; onClose: () => void; closePointerGuard: RepeatPointerGuard }) {
  const [draft, setDraft] = useState(value), [issue, setIssue] = useState('')
  const step = approvalStep(weight.loadType ?? null)
  const title = weight.loadSemantics === 'ASSISTANCE' ? '승인 예정 보조 중량' : '승인 예정 중량'
  return <Dialog title={title} onClose={onClose} closePointerGuard={closePointerGuard}><div className="stack"><p className="approval-draft-value">현재 승인 {weight.loadSemantics === 'ASSISTANCE' ? '보조 중량' : '중량'} {weight.review!.referenceKg}kg → <strong data-approval-direction={compareWeight(draft,weight.review!.referenceKg)}>{draft||'—'}kg</strong></p>
    <NumberWheel label={title} value={draft} onChange={setDraft} unit="kg" start="0" stepLabel={step} adjust={(s,d) => { try { const next = weightDraft(adjustApproval(s,d,step)); return next === s ? null : next } catch { return null } }} validate={weightDraft} />
    {issue && <p role="alert">{issue}</p>}<div className={styles.actions} data-dialog-actions><Button variant="neutral" onClick={onClose}>취소</Button><Button variant="primary" onClick={() => { try { onConfirm(weightDraft(draft)) } catch { setIssue('0~1,000kg 범위로 입력해 주세요.') } }}>확인</Button></div></div></Dialog>
}

function compareWeight(a:string,b:string){try{const scale=(v:string)=>{const [x,y='']=weightDraft(v).split('.');return BigInt(x)*1000000n+BigInt(y.padEnd(6,'0'))};return scale(a)>scale(b)?'increase':scale(a)<scale(b)?'decrease':'same'}catch{return 'same'}}
