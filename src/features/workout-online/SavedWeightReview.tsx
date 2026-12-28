import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {RefreshButton} from '../../components/common-ui/RefreshButton.tsx'
import {readFailure,readWithDeadline} from '../../app/read-deadline.ts'
import {Card} from '../../components/ui.tsx'
import {ReadError} from '../../components/common-ui/ContentFeedback.tsx'
import {Toast} from '../../components/common-ui/Toast.tsx'
import {useReadErrorToast} from '../../components/common-ui/useReadErrorToast.ts'
import {useReadRecoveryToast} from '../../components/common-ui/useReadRecoveryToast.ts'
import {ReviewWeightChange,WeightApprovalStatus,WeightReview} from '../workout-flow/WeightReview.tsx'
import {WeightApprovalHistory} from '../workout-flow/WorkoutSummary.tsx'
import type {WeightSummary} from '../workout-flow/WorkoutSummary.tsx'
import type {WorkoutApi} from './api.ts'
import type {Scope,Session} from './types.ts'
import type {SavedReview,ReviewApproval} from './saved-weight-review.ts'
import {newId} from '../../id.ts'
import styles from '../workout-flow/WorkoutFlow.module.css'

const historyCheckIssue = '중량 승인은 접수됐어요. 승인 이력을 다시 확인해 주세요.'
function confirmsApproval(view: SavedReview, expected: ReviewApproval['approvals']) {
 return expected.every(request => view.approvals.some(event => event.id === request.id
  && event.sessionExerciseId === request.sessionExerciseId && event.previousWeightKg === request.previousWeightKg
  && event.nextWeightKg === request.nextWeightKg && event.source === 'WORKOUT_REVIEW'))
}

export function SavedWeightReview({api,session,cached,readOnly,disabled,onChanged,onRoutineApproved,authorized,preview=false,onReadSettled,onInvalidRead}:{api:Pick<WorkoutApi,'weightReview'|'approveReview'>;session:Session;cached?:SavedReview;readOnly:boolean;disabled:boolean;onChanged:(observedVersion?:string)=>Promise<void>;onRoutineApproved?:(scope:Scope,routineId:string,version:string)=>void;authorized:()=>boolean;preview?:boolean;onReadSettled?:(version:string,verified:SavedReview|null)=>void;onInvalidRead?:(error:unknown)=>boolean}){
 const [view,setView]=useState<SavedReview|null>(readOnly ? cached ?? null : null),[issue,setIssue]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0)
 const [settledReload,setSettledReload]=useState(0)
 const [readVersion,setReadVersion]=useState<string|null>(null)
 const [deferred,setDeferred]=useState(false)
 const deferredScroll=useRef<number|null>(null)
 const historyTrigger=useRef<HTMLElement>(null)
 useLayoutEffect(()=>{
  if(!deferred||deferredScroll.current===null)return
  historyTrigger.current?.focus({preventScroll:true})
  document.scrollingElement?.scrollTo({top:deferredScroll.current,behavior:'instant'})
  deferredScroll.current=null
 },[deferred])
 const access=useRef(authorized)
 useEffect(()=>{access.current=authorized},[authorized])
 const flight=useRef<AbortController|null>(null),mounted=useRef(false)
 const awaitingHistory=useRef<{requests:ReviewApproval['approvals'];acknowledged:boolean}|null>(null)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;flight.current?.abort()}},[])
 useEffect(() => {
  const abort = new AbortController()
  flight.current?.abort()
  flight.current = abort
  const authorizedRead = () => !abort.signal.aborted && mounted.current && access.current()
  void readWithDeadline(abort.signal, signal => api.weightReview({userId:session.userId,dataGeneration:session.dataGeneration},session.id,signal)).then(saved => {
   if (!authorizedRead()) return
   setSettledReload(reload)
   setReadVersion(session.version)
   if (saved.version !== session.version && !awaitingHistory.current) {
    setView(null)
    setIssue('조회 중 기록이 바뀌었어요.')
    if (BigInt(saved.version) > BigInt(session.version)) void onChanged(saved.version)
    return
   }
   const expected = awaitingHistory.current
   const confirmed = expected && confirmsApproval(saved, expected.requests)
   if (expected?.acknowledged && !confirmed) { setIssue(historyCheckIssue); return }
   awaitingHistory.current = null
   setView(saved)
   setIssue('')
   if (confirmed && saved.routineVersion !== null && session.initialPlan.routineId !== null) onRoutineApproved?.(saved, session.initialPlan.routineId, saved.routineVersion)
   if (confirmed || (!readOnly && saved.version !== session.version)) void onChanged()
  }).catch(error => {
   if (authorizedRead() && !onInvalidRead?.(error)) {
    setSettledReload(reload)
    setReadVersion(session.version)
    setIssue(awaitingHistory.current?.acknowledged ? historyCheckIssue : readFailure(error, '승인 이력을 불러오지 못했어요.'))
   }
  })
  return () => abort.abort()
 }, [api,session.id,session.userId,session.dataGeneration,session.version,session.initialPlan.routineId,reload,onChanged,onRoutineApproved,readOnly,onInvalidRead])
 const current=view?.version===session.version&&view.sessionId===session.id&&view.userId===session.userId&&view.dataGeneration===session.dataGeneration?view:null
 useLayoutEffect(()=>{if(readVersion===session.version)onReadSettled?.(readVersion, issue ? null : current)},[readVersion,session.version,onReadSettled,current,issue])
 const frozen=current?.frozen
 const refreshing = reload !== settledReload
 const feedback=useReadErrorToast(readOnly && current && !refreshing ? issue : null)
 const recovery=useReadRecoveryToast(authorized() ? session.id+':'+session.version : null, refreshing ? 'pending' : issue ? 'failed' : current ? 'ready' : 'pending')
 const retry=issue && <RefreshButton appearance={current ? 'refresh' : 'retry'} loading={refreshing} failure={!current ? issue : null} onRefresh={()=>{
  const refresh = () => setReload(n=>n+1)
  if(awaitingHistory.current) refresh()
  else recovery.retry(refresh)
 }} />
 if(!current)return issue ? <Card><h2>중량 변경 승인 이력</h2><ReadError action={retry} /></Card> : <div role="status" className="sr-only">당시 중량 검토 확인 중…</div>
 const loadSemantics = current.loadSemanticsByExercise ?? session.loadSemanticsByExercise
 const approvals=current.approvals.filter(a=>a.source==='WORKOUT_REVIEW')
 const weights:WeightSummary[]=(frozen?.exercises??[]).flatMap(item=>{
  const g=item.guidance
  if(item.recommendedWeightKg===null||g.referenceWeightKg===null||(g.advice!=='INCREASE'&&g.advice!=='DECREASE'))return []
  return [{id:item.sessionExerciseId,name:item.name,loadType:item.loadType as WeightSummary['loadType'],loadSemantics:loadSemantics?.[item.sessionExerciseId],results:[],review:{direction:g.advice==='INCREASE'?'increase':'decrease',referenceKg:g.referenceWeightKg,recommendedKg:item.recommendedWeightKg,planned:g.plannedSetCount,completed:g.completedSetCount,incomplete:g.incomplete,sets:g.sets.map(s=>({id:s.performedSetId,reps:s.reps,contributes:s.contributes})),approval:approvals.find(a=>a.sessionExerciseId===item.sessionExerciseId)}}]
 })
 const historyWeights=readOnly||deferred?weights:weights.filter(w=>w.review?.approval)
 const otherApprovals=current.approvals.filter(a=>a.source!=='WORKOUT_REVIEW'||!historyWeights.some(w=>w.id===a.sessionExerciseId))
 const history=(historyWeights.length>0||otherApprovals.length>0)?<WeightApprovalHistory summaryRef={historyTrigger}>
    <WeightReview weights={historyWeights} readOnly preview={preview}/>
    {otherApprovals.map(a=>{
      const name=frozen?.exercises.find(i=>i.sessionExerciseId===a.sessionExerciseId)?.name
        ??session.initialPlan.weightExercises.find(i=>i.sessionExerciseId===a.sessionExerciseId)?.exerciseName??'운동'
      const source=a.source==='WORKOUT'?'운동 중 승인':a.source==='WORKOUT_REVIEW'?'종료 후 승인':'종료 후 PENDING 해결'
      return <section className={styles.reviewEvent} key={a.id}>
        <div className={styles.weightReviewHead}><h3>{name}</h3><ReviewWeightChange previous={a.previousWeightKg} next={a.nextWeightKg} loadSemantics={loadSemantics?.[a.sessionExerciseId]} confirmed/></div>
        <div className={styles.reviewHistoryValues}><span className="muted">{source}</span><WeightApprovalStatus previous={a.previousWeightKg} next={a.nextWeightKg} loadSemantics={loadSemantics?.[a.sessionExerciseId]}/></div>
      </section>
    })}
  </WeightApprovalHistory>:null
 const toast=<Toast toast={feedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
 if(readOnly)return <>{history}{retry}{toast}</>
 if(!frozen)return <>{retry}{history}{toast}</>
 const unapproved=weights.filter(w=>!approvals.some(a=>a.sessionExerciseId===w.id))
 const reviewable=unapproved.filter(w=>current.current.some(c=>c.sessionExerciseId===w.id&&c.available&&c.approvedWeightKg===w.review!.referenceKg))
 const blocked=reviewable.length>0&&reviewable.length<unapproved.length
 const latest=current.version===session.version
 async function approve(choices:{id:string;nextKg:string}[]){
  if(busy||disabled||issue||awaitingHistory.current||!latest||!mounted.current||!access.current()||!current?.routineVersion)return false
  const abort=new AbortController();flight.current?.abort();flight.current=abort;setBusy(true);setIssue('')
  const body:ReviewApproval={dataGeneration:session.dataGeneration,expectedVersion:current.version,expectedRoutineVersion:current.routineVersion,confirm:true,approvals:choices.map(c=>({id:newId(),sessionExerciseId:c.id,previousWeightKg:current.current.find(v=>v.sessionExerciseId===c.id)!.approvedWeightKg!,nextWeightKg:c.nextKg,expectedApprovalEventId:current.current.find(v=>v.sessionExerciseId===c.id)!.approvalEventId}))}
  const submitted={requests:body.approvals,acknowledged:false}
  awaitingHistory.current=submitted
  try{
   await api.approveReview(session,session.id,body,abort.signal)
   if(!mounted.current||!access.current()||abort.signal.aborted)return false
   submitted.acknowledged=true
   const saved=await api.weightReview(session,session.id,abort.signal)
   if(!mounted.current||!access.current()||abort.signal.aborted)return false
   if(!confirmsApproval(saved,body.approvals))throw Error('unconfirmed')
   awaitingHistory.current=null
   if(saved.routineVersion!==null&&session.initialPlan.routineId!==null)onRoutineApproved?.(saved,session.initialPlan.routineId,saved.routineVersion)
   setView(saved);await onChanged();return true
  }catch{
   if(mounted.current&&access.current()&&!abort.signal.aborted){setIssue(submitted.acknowledged ? historyCheckIssue : '중량 승인 결과를 확인하지 못했어요. 승인 이력을 다시 확인해 주세요.');setReload(n=>n+1)}
   return false
  }finally{if(mounted.current)setBusy(false)}
 }
 return <>{!deferred&&blocked&&<p className="notice">루틴이나 중량이 변경됐어요. 이전 추천 중량은 적용할 수 없어요.</p>}
  {!deferred&&<WeightReview key={session.id+':'+frozen.sessionVersion} weights={reviewable} preview={preview} disabled={disabled||busy||!!issue||!latest} onApprove={approve} approvalIssue={issue}
    onDefer={()=>{deferredScroll.current=document.scrollingElement?.scrollTop??0;setDeferred(true)}}/>}
  {history}
  {retry}
  {toast}
 </>
}
