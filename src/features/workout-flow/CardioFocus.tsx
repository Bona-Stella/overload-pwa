import { Icon } from '../../components/icons/Icon.tsx'
import { cardioReview, cardioStopwatch } from '../../components/icons/workout.tsx'

import type { ReactNode } from 'react'
import { Button, Card } from '../../components/ui.tsx'
import { compactDuration, exactActivityTime, roundedDurationMs } from '../../components/duration.ts'
import { formatDuration } from '../workout/model.ts'
import { calculatedSpeed, cardioMotionValue, distanceSourceLabel, estimatedCardioDistance, projectCardioResult } from '../workout-online/cardio-measurement.ts'
import { CardioTimeField } from '../workout-online/CardioTimeField.tsx'
import { CardioValue } from './CardioValueRow.tsx'
import { CardioActualFields } from '../workout-online/CardioActualFields.tsx'
import { cardioPlanLabel, cardioPlansMatch, supportsCardioMotion } from '../workout-online/cardio-draft.ts'
import { CardioGoalRows } from '../workout-online/CardioGoalRows.tsx'
import type { RecordField } from '../workout-online/record-changes.ts'
import { cardioPhaseLabel } from './types.ts'
import type { ActualCardio, CardioDraft, CardioFocusData } from './types.ts'
import styles from './WorkoutFlow.module.css'
import cardioStyles from './CardioFocus.module.css'

export function CardioActual({ result, correctedFields, timeModified = correctedFields?.has('time'), showIncline = false }: {
  result: ActualCardio; correctedFields?: ReadonlySet<RecordField>; timeModified?: boolean; showIncline?: boolean
}) {
  const speed = result.measurement?.actualSpeedKmh ?? null
  const incline = result.measurement?.actualInclinePercent ?? null
  const empty = <span data-numeric-value="empty" aria-label="미입력">—</span>
  return <dl className={cardioStyles.actualGrid} aria-label="실제 완료 기록">
    <div><dt>실제 활동 시간</dt>
      <dd><CardioValue modified={timeModified}>{correctedFields?.has('time') ? exactActivityTime(result.activeMs) : compactDuration(result.activeMs)}</CardioValue></dd>
      {result.corrected && <small>자동 기록 {compactDuration(result.timerMs)}</small>}
    </div>
    <div><dt>실제 거리</dt>
      <dd>{result.distanceKm === null ? empty : <><CardioValue modified={correctedFields?.has('distance')}>{cardioMotionValue(result.distanceKm)}</CardioValue><small>km</small></>}</dd>
      {result.distanceKm !== null && <small>{distanceSourceLabel(result.measurement?.distanceSource)}</small>}
    </div>
    <div><dt>평균 속도</dt>
      <dd>{speed === null ? empty : <><CardioValue modified={correctedFields?.has('speed')}>{cardioMotionValue(speed)}</CardioValue><small>km/h</small></>}</dd>
    </div>
    <div><dt>평균 심박수</dt>
      <dd>{result.averageBpm === null ? empty : <><CardioValue modified={correctedFields?.has('bpm')}>{result.averageBpm}</CardioValue><small>BPM</small></>}</dd>
    </div>
    {(showIncline || incline !== null) && <div><dt>실제 경사도</dt>
      <dd>{incline === null ? empty : <><CardioValue modified={correctedFields?.has('incline')}>{cardioMotionValue(incline)}</CardioValue><small>%</small></>}</dd>
    </div>}
  </dl>
}

function CardioReview({ draft, activeMs, plan, previous, estimate, issue, onDraft, onCancel, preview }: {
  draft: CardioDraft; activeMs: number; plan: CardioFocusData['plan']; estimate: boolean; issue: ReactNode
  onDraft: (value: Partial<CardioDraft>) => void; onCancel: () => void; preview: boolean
  previous?: CardioFocusData['previous']
}) {
  const motion = supportsCardioMotion(plan.kind)
  const measuredSeconds = String(roundedDurationMs(activeMs))
  const recordMs = draft.correctedSeconds === null ? activeMs : Number(draft.correctedSeconds) * 1000
  const modified = draft.correctedSeconds !== null && Number(draft.correctedSeconds) !== Number(measuredSeconds)
  const estimated = estimatedCardioDistance(draft, plan.targetDistanceKm, recordMs, estimate)
  const pastDistance = previous?.distanceKm
  const initial = {
    distance: pastDistance && Number(pastDistance) >= .001 && Number(pastDistance) <= 500 ? pastDistance : estimated.distance,
    speed: previous?.actualSpeedKmh ?? (plan.intensity?.mode === 'SPEED' ? plan.intensity.value
      : estimated.distance ? calculatedSpeed(estimated.distance, recordMs) : undefined),
    bpm: previous?.averageBpm == null || previous.averageBpm > 250 ? undefined : String(previous.averageBpm),
  }

  return <Card className={cardioStyles.card}>
    <div className={cardioStyles.reviewHeading}>
      <h2>완료 기록 확인</h2>
      <Icon icon={cardioReview} />
    </div>
    <CardioActualFields autoEstimate={estimate} draft={draft} activeMs={recordMs} bpm={draft.bpm} bpmConfirmed={draft.bpmConfirmed} initial={initial}
      motion={motion} incline={plan.kind === 'TREADMILL'} disabled={preview} onChange={onDraft} onBpm={bpm => onDraft({ bpm, bpmConfirmed: true })}
      time={<CardioTimeField label="실제 활동 시간" seconds={draft.correctedSeconds ?? measuredSeconds}
        displayMs={recordMs} modified={modified} disabled={preview} onChange={seconds => {
          const correctedSeconds = seconds === measuredSeconds ? null : seconds
          const correctedMs = correctedSeconds === null ? activeMs : Number(correctedSeconds) * 1000
          onDraft({ correctedSeconds, ...(motion ? estimatedCardioDistance(draft, plan.targetDistanceKm, correctedMs, estimate) : {}) })
        }} />} />
    {issue}
    <div className={cardioStyles.reviewActions}>
      <Button onClick={preview ? undefined : onCancel}>완료 취소 · 일시정지로 돌아가기</Button>
    </div>
  </Card>
}

export function CardioFocus({ cardio, activeMs, estimate = false, navigation, issue, editing, editTools, onEdit, onDraft, onCancelReview, onUndo, preview = false }: {
  cardio: CardioFocusData; activeMs: number; navigation: ReactNode; issue?: ReactNode
  editing: boolean; editTools: ReactNode; onEdit: () => void; onDraft: (value: Partial<CardioDraft>) => void
  onCancelReview: () => void; onUndo: () => void; preview?: boolean; estimate?: boolean
}) {
  const { plan, initialPlan, phase, draft, result } = cardio
  const changedPlan = initialPlan && !cardioPlansMatch(initialPlan, plan)
  const activityTime = phase === 'skipped' ? '—' : result ? compactDuration(result.activeMs) : formatDuration(activeMs)
  const measurementStatus = {
    ready: '시작하면 측정이 진행돼요', running: '측정 중', paused: '측정 일시정지',
    review: '측정 종료', completed: '측정 종료', skipped: '미수행 · 명시적으로 건너뜀',
  }[phase]
  return <>
    <header className={cardioStyles.heading}>
      <p>CARDIO</p>
      <span className={cardioStyles.phase} data-phase={phase} role="status">
        {phase === 'paused' ? '일시정지' : phase === 'review' ? '완료 확인' : cardioPhaseLabel[phase]}
      </span>
      <h1>{plan.name}</h1>
    </header>
    {navigation}
    <Card className={cardioStyles.card}>
      <h2>적용 계획</h2>
      <CardioGoalRows plan={plan} />
      {changedPlan && <p className="muted small">시작 목표 {cardioPlanLabel(initialPlan)}</p>}
    </Card>
    <Card className={`${cardioStyles.card} ${cardioStyles.timer}`}>
      <p>
        <Icon icon={cardioStopwatch} />
        {phase === 'ready' || phase === 'skipped' ? '실제 활동 시간' : '실제 활동 시간 · 일시정지 제외'}
      </p>
      <strong data-long-time={activityTime.length > 8 || undefined}>{activityTime}</strong>
      <small className={cardioStyles.timerStatus} data-phase={phase}>{measurementStatus}</small>
    </Card>
    {phase === 'review' && <CardioReview key={cardio.id} draft={draft} activeMs={activeMs} plan={plan} previous={cardio.previous} estimate={estimate}
      issue={issue} onDraft={onDraft} onCancel={onCancelReview} preview={preview} />}
    {result && <Card className={cardioStyles.card}>
      <h2>실제 완료 기록</h2>
      <CardioActual result={projectCardioResult(result)} showIncline={plan.kind === 'TREADMILL'} timeModified={result.corrected} />
      <Button onClick={preview ? undefined : onUndo}>유산소 완료 취소</Button>
    </Card>}
    <Button className={styles.editClose} aria-expanded={editing} onClick={preview ? undefined : onEdit}>
      {editing ? '편집 닫기' : '운동·세트 편집'}
    </Button>
    {editing && <section aria-label="운동·세트 편집" className="stack">{editTools}</section>}
  </>
}
