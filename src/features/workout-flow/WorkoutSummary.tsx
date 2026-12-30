import { Glyph, StatusMark } from '../../components/icons/Glyph.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { approvalChevron } from '../../components/icons/workout.tsx'
import {compactRecordTime} from '../../components/record-time.ts'
import {recordKg} from '../workout-online/record-summary.ts'
import type {RecordSummary} from '../workout-online/record-summary.ts'

import { Fragment } from 'react'
import type { ReactNode, Ref } from 'react'
import type { RecordField } from '../workout-online/record-changes.ts'
import { Button, Card } from '../../components/ui.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { cardioPlansMatch } from '../workout-online/cardio-draft.ts'
import { compactDuration } from '../../components/duration.ts'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { achievementCount, achievementUncertainty } from '../home/achievement.ts'
import type { AchievementCounts } from '../workout-online/types.ts'
import { groupedAchievementReasons } from '../statistics/display-achievement.ts'
import { equipmentLabel } from '../workout-online/equipment.ts'
import { CardioRecordDetails, CardioRecordGoals } from './CardioRecord.tsx'
import { WeightReview } from './WeightReview.tsx'
import type { LoadType, Manufacturer } from '../workout-online/types.ts'
import type { CardioFocusData, SetResult } from './types.ts'
import styles from './WorkoutFlow.module.css'
import detailStyles from './WorkoutRecordDetail.module.css'

export type CardioSummary = Omit<CardioFocusData, 'plan'> & { plan?: CardioFocusData['plan']; appliedPlan?: CardioFocusData['plan']; added: boolean; excluded?: boolean; recordId?: string }
export type WeightSummary = {
  id: string; name: string; excluded?: boolean; replacement?: { from: string; credited: boolean }; loadSemantics?: import('../workout-online/types.ts').LoadSemantics; loadType?: LoadType | null; planned?: number; goal?: string; referenceKg?: string | null
  results: { id: number; recordId?: string; result: SetResult; volume: number | string | null }[]
  review?: { direction: 'increase' | 'decrease'; referenceKg: string; planned: number; completed: number; incomplete: boolean; recommendedKg?:string; previewApproval?:{nextWeightKg:string;occurredAt:string}; approval?:{previousWeightKg:string;nextWeightKg:string;occurredAt:string;source:string};
    sets: { id: string; reps: number; contributes: boolean }[] }
}

const micros = (value: number | string) => {
  const [whole, fraction = ''] = String(value).split('.')
  return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0').slice(0, 6))
}
const sumVolume = (results: WeightSummary['results']) => results.reduce((sum, set) => sum + micros(set.volume ?? 0), 0n)
const formatKg = (value: bigint) => {
  const fraction = String(value % 1000000n).padStart(6, '0').replace(/0+$/, '')
  return (value / 1000000n).toLocaleString('ko-KR') + (fraction ? '.' + fraction : '') + 'kg'
}

export function WeightApprovalHistory({ children, summaryRef }: { children: ReactNode; summaryRef?: Ref<HTMLElement> }) {
  return <Card className={detailStyles.review}>
    <details open><summary ref={summaryRef}><h2 className={detailStyles.reviewTitle}>중량 변경 승인 이력</h2><Icon icon={approvalChevron} /></summary>
      <div>{children}</div>
    </details>
  </Card>
}

export function WorkoutSummary({ routine, date, recordTime, elapsed, deload, trial = false, weights, cardio, manufacturers, plannedSets, whole, onBack, backLabel, detail = false, recordMenu, children, timing, reviewExcluded = false, previewApproval = false, historicalWeights = [], onPreviewApprove, reviewContent, recordFacts, recordRange, achievementReasons = {}, recordChanges, recordFooter }: {
  recordFacts?:RecordSummary;recordRange?:string;achievementReasons?:Record<string,string[]>
  routine: string; date: string; recordTime?:string; elapsed?: number; deload: boolean; trial?: boolean; weights: WeightSummary[]
  onPreviewApprove?:(choices:{id:string;nextKg:string}[])=>Promise<boolean>;reviewContent?:ReactNode; historicalWeights?: WeightSummary[]; previewApproval?: boolean; reviewExcluded?: boolean; timing?: { start: string; end: string }; detail?: boolean; recordMenu?: ReactNode; children?: ReactNode
  cardio: CardioSummary[]; manufacturers: Manufacturer[]; plannedSets: number; whole: boolean; onBack: () => void; backLabel?: string
  recordFooter?: ReactNode
  recordChanges?: { preview?: boolean; deleted?: ReadonlySet<string>; corrected: ReadonlyMap<string, ReadonlySet<RecordField>>;
    controls: (recordId: string, label: string) => { trigger?: ReactNode; editor?: ReactNode } }
}) {
  // Neither a deload workout nor a trial workout is measured against the routine's goals.
  const unjudged = deload || trial
  const summaryLabel = trial ? '체험 운동 요약' : '운동 기록 요약'
  const isDeleted = (id?: string) => !!id && recordChanges?.deleted?.has(id) === true
  const results = weights.flatMap(weight => weight.results.filter(set => !isDeleted(set.recordId)))
  const volume = sumVolume(results)
  const unknown = results.filter(set => set.volume === null).length
  const reviews = weights.filter(w => !!w.review)
  const weekday = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + 'T12:00:00Z').toLocaleDateString('ko-KR', { weekday: 'long', timeZone: 'UTC' }) : ''
  const dateLabel = (recordRange ?? compactRecordTime(recordTime ?? date + (weekday ? ' · ' + weekday : ''))).replaceAll('/', '.')
  const completedCardio = cardio.filter(item => item.phase === 'completed' && !isDeleted(item.recordId)).length
  const cardioCount = `${completedCardio}/${cardio.length}`
  const weightVolume = unknown && unknown === results.length ? '미확인' : formatKg(volume)
  const mark = (id: string | undefined, field: RecordField) => !!id && recordChanges?.corrected.get(id)?.has(field) === true
  const displayValue = (id: string | undefined, field: RecordField, value: string) => mark(id, field) ? <span className={detailStyles.changedValue}>{value}</span> : value
  const count = (value?: AchievementCounts) => value?.planned ? achievementCount(value) : '—'
  const warnings = (id: string, excluded = false) => {
    if (unjudged) return excluded && <div className={styles.achievementReasons}>오늘 제외</div>
    const reasons = groupedAchievementReasons(achievementReasons[id] ?? [])
    return reasons.length > 0 && <div className={styles.achievementReasons}>
      {reasons.map(reason => <span key={reason}><span aria-hidden="true"><StatusMark mark={recordFacts?.status.mark} /></span> {reason}</span>)}
    </div>
  }
  const returnLabel = backLabel ?? (detail ? '기록으로' : '홈으로')
  return <article className={`${styles.summary} ${detailStyles.detail}`}>
    <RecordSubpageHeader title={trial ? '체험 운동 결과' : detail ? '운동 기록 상세' : '운동 기록 요약'} onBack={onBack} backLabel={returnLabel} />
    <Card hero className={`${styles.summaryHeader} ${detailStyles.summaryCard}`} data-workout-summary-arrival>
      <div className={detailStyles.summaryInfo}>
        <div className={detailStyles.summaryTop}>
          <div className={detailStyles.recordDateGroup}>
            <p className={`${styles.recordDate} ${detailStyles.date}`}>{dateLabel}</p>
            {recordFacts?.recordCorrected && <StatusTag kind="corrected" label="수정됨" />}
          </div>
          {deload ? <span className={detailStyles.status} data-state="deload">DELOAD</span>
            : !trial && recordFacts && <span className={detailStyles.status} data-state={recordFacts.status.kind}><b aria-hidden="true"><StatusMark mark={recordFacts.status.mark} /></b>{recordFacts.status.kind==='complete'?'전체 완료':recordFacts.status.kind==='partial'?'부분 완료':recordFacts.status.label}</span>}
          {!unjudged && !recordFacts && !detail && whole && <span className={detailStyles.status} data-state="complete"><b aria-hidden="true"><Glyph name="check" /></b>전체 루틴 완료</span>}
          {recordMenu && <div className={detailStyles.menu}>{recordMenu}</div>}
        </div>
        <h2 className={`${styles.recordRoutine} ${detailStyles.routine}`} title={routine}>{routine}</h2>
      </div>
      {recordFacts ? <div className={styles.recordColumns} aria-label={summaryLabel}>
        <section><h3>전체</h3><strong>{compactDuration(recordFacts.totalMs)}</strong><small>전체 운동 시간</small>
          {trial ? <><strong>{weights.filter(weight => weight.results.length > 0).length + completedCardio}/{weights.length + cardio.length}</strong><small>수행/계획 종목</small></>
            : <><strong>{compactDuration(recordFacts.inactiveMs)}</strong><small>비수행 시간</small></>}</section>
        <section><h3>웨이트</h3><strong>{compactDuration(recordFacts.weightMs)}</strong><small>수행 시간</small>
          <strong>{unjudged ? `${recordFacts.completedSets}/${recordFacts.plannedSets}` : count(recordFacts.achievement?.weight)}</strong>
          <small>{unjudged ? '수행/계획 세트' : <>목표 달성/계획 종목{achievementUncertainty(recordFacts.achievement?.weight)}</>}</small></section>
        <section><h3>유산소</h3><strong>{compactDuration(recordFacts.cardioMs)}</strong><small>수행 시간</small>
          <strong>{unjudged ? cardio.length ? cardioCount : '—' : count(recordFacts.achievement?.cardio)}</strong>
          <small>{unjudged ? '수행/계획 종목' : <>목표 달성/계획 종목{achievementUncertainty(recordFacts.achievement?.cardio)}</>}</small></section>
      </div> : !detail ? <div className={styles.recordColumns} aria-label={summaryLabel}>
        <section><h3>전체</h3><strong>{compactDuration(elapsed)}</strong><small>전체 운동 시간</small>
          <strong>–</strong><small>비수행 시간</small></section>
        <section><h3>웨이트</h3><strong>–</strong><small>수행 시간</small>
          <strong>{results.length}/{plannedSets}</strong><small>완료 세트</small></section>
        <section><h3>유산소</h3><strong>–</strong><small>수행 시간</small>
          <strong>{cardio.length ? cardioCount : '–'}</strong><small>완료/전체 종목</small></section>
      </div> : <dl className={styles.metrics}>
        <div><dt>전체 운동 시간</dt><dd>{compactDuration(elapsed)}</dd></div>
        <div><dt>완료 세트</dt><dd>{results.length}/{plannedSets}</dd></div>
        <div><dt>총 볼륨</dt><dd>{weightVolume}</dd></div>
      </dl>}
      {!recordFacts&&!detail&&timing && <dl className={styles.recordTimes}><div><dt>운동 시작</dt><dd>{timing.start}</dd></div><div><dt>운동 종료</dt><dd>{timing.end}</dd></div></dl>}
      {recordChanges?.preview && <small className="muted">미저장 변경 미리보기</small>}
      {unknown > 0 && <small>볼륨 미확인 {unknown}세트</small>}
    </Card>
    {reviewContent === undefined && !unjudged && detail && historicalWeights.some(w => w.review)
      ? <WeightApprovalHistory><WeightReview weights={historicalWeights} readOnly preview={previewApproval}/></WeightApprovalHistory>
      : reviewContent}
    {reviewContent===undefined && !detail && !unjudged && !reviewExcluded && reviews.length > 0
      && <WeightReview key={JSON.stringify(reviews)} weights={reviews} preview={previewApproval} onApprove={onPreviewApprove} />}
    {(weights.length > 0 || cardio.length > 0) && <Card className={styles.performance} data-workout-summary-arrival>
      {weights.length > 0 && <section aria-label="웨이트 수행">
        <div className={styles.performanceHeading}><h3 className={styles.eyebrow}>WEIGHT</h3><hr/>
          {detail ? recordFacts && <b>총 {recordFacts.completedSets}/{recordFacts.plannedSets}세트 · 총 {recordKg(recordFacts.volumeKg)}</b>
            : <b>총 {results.length}/{plannedSets}세트 · {weightVolume === '미확인' ? '볼륨 미확인' : '총 ' + weightVolume}</b>}</div>
        {weights.map((weight,index) => {
          const active = weight.results.filter(set => !isDeleted(set.recordId))
          const known = active.filter(set => set.volume !== null)
          return <section className={styles.recordItem} data-achievement={!unjudged && achievementReasons[weight.id]?.length?recordFacts?.status.kind:undefined} key={weight.id}>
            <div className={styles.recordHead}><h4 title={weight.name}><span className={detailStyles.number}>{String(index+1).padStart(2,'0')}</span>{weight.name}</h4>
              <b>{weight.planned === undefined ? `${active.length}세트` : `${active.length}/${weight.planned}세트`}
                {!weight.excluded && ' · ' + (known.length || !active.length ? '총 ' + formatKg(sumVolume(known)) : '볼륨 미확인')}</b></div>
            {!trial && weight.replacement && <div className={styles.replacement}>
              {!unjudged && weight.replacement.credited && <StatusTag kind="replacement" label="대체 운동" />}
              <p className={styles.recordGoal}>{weight.replacement.from}에서 변경</p>
            </div>}
            <div className={styles.recordGoalRow}>
              <p className={styles.recordGoal}>{!weight.replacement && (weight.referenceKg == null ? '기준 미지정 · ' : '기준 ' + weight.referenceKg + 'kg · ')}{weight.goal ?? '세션에서 추가'}</p>
              {warnings(weight.id, weight.excluded)}
            </div>
            {weight.results.map(({ id, recordId, result, volume }) => {
              const controls = recordId && recordChanges?.controls(recordId, weight.name + ' ' + id + '세트')
              return <Fragment key={id}>
                <div className={`${styles.recordSet} ${detail ? detailStyles.weightSet : ''}`} data-editable={!!(controls && controls.trigger) || undefined} data-deletion={isDeleted(recordId) || undefined}>
                  <div>{isDeleted(recordId) && <small className={detailStyles.deletionLabel}>삭제 예정</small>}<strong>{result.loadType === 'BODYWEIGHT' ? result.additionalKg === null ? '맨몸' :
                    <>추가 {displayValue(recordId, 'additional', result.additionalKg + 'kg')}</> :
                    <>{weight.loadSemantics === 'ASSISTANCE' && '보조 중량 '}{displayValue(recordId, 'weight', result.kg + 'kg')}</>} × {displayValue(recordId, 'reps', result.reps + '회')}</strong></div>
                  <small>{equipmentLabel(result, manufacturers)}</small>
                  <span>{volume === null ? '미확인' : formatKg(micros(volume))}</span>
                  {controls && controls.trigger}
                </div>
                {controls && controls.editor}
              </Fragment>
            })}
            {!weight.results.length && !weight.excluded && <p className="muted small">완료한 세트 없음</p>}
          </section>
        })}
      </section>}
      {cardio.length > 0 && <section aria-label="유산소 수행">
        <div className={styles.performanceHeading}><h3 className={styles.eyebrow}>CARDIO</h3><hr/>
          <b>{trial ? cardioCount : '수행 기록 ' + completedCardio}종목{!unjudged && recordFacts?.achievement?.cardio.planned ? ` · 목표 달성 ${count(recordFacts.achievement?.cardio)}${achievementUncertainty(recordFacts.achievement?.cardio)}` : ''}</b></div>
        {cardio.map((item,index) => {
          const controls = item.recordId && recordChanges?.controls(item.recordId, item.plan?.name ?? '유산소')
          const correctedFields = item.recordId ? recordChanges?.corrected.get(item.recordId) : undefined
          return <section className={styles.recordItem} data-achievement={!unjudged && achievementReasons[item.id]?.length?recordFacts?.status.kind:undefined} key={item.id}>
          <div className={`${styles.recordHead} ${styles.cardioRecordHead}`} data-deletion={isDeleted(item.recordId) || undefined}>
            <h4><span className={detailStyles.number}>{String(index+1).padStart(2,'0')}</span>{item.plan?.name ?? '운동 정보 확인 필요'}{item.added && <small className="muted"> · 세션에서 추가</small>}</h4>
            {warnings(item.id, item.excluded)}
            {isDeleted(item.recordId) && <small className={detailStyles.deletionLabel}>삭제 예정</small>}
            {controls && controls.trigger}
          </div>
          {item.plan && item.appliedPlan && !cardioPlansMatch(item.plan, item.appliedPlan)
            ? <><CardioRecordGoals plan={item.plan} prefix="시작 목표" /><CardioRecordGoals plan={item.appliedPlan} prefix="적용 목표" /></>
            : item.plan && <CardioRecordGoals plan={item.plan} />}
          {item.result
            ? <CardioRecordDetails result={item.result} kind={(item.appliedPlan ?? item.plan)?.kind} corrected={correctedFields} deleted={isDeleted(item.recordId)} />
            : !item.excluded && <p className={styles.recordGoal}>{!unjudged && (item.phase === 'ready' ? '미수행 · ' : '미완료 · 건너뜀 · ')}{trial ? '완료한 기록 없음' : '수행 기록 없음'}</p>}
          {controls && controls.editor}
        </section>})}
      </section>}
    </Card>}
    {children}
    {recordFooter || <Button onClick={onBack}>{returnLabel} 돌아가기</Button>}
  </article>
}
