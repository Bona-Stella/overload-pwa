import { AddLabel } from '../../components/icons/Glyph.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { memoChevron } from '../../components/icons/workout.tsx'

import { Fragment, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Button, Card, Help } from '../../components/ui.tsx'
import { CircleCheck } from '../../components/common-ui/CircleCheck.tsx'
import { SettingsReveal } from '../../components/common-ui/SettingsReveal.tsx'
import { NumberWheel, NumberWheelReadout } from '../../components/NumberWheel.tsx'
import type { NumericValueState } from '../../components/wheel-options.ts'
import { adjustRepsDraft } from '../workout/reps.ts'
import { halfWeight } from '../workout/weight.ts'
import { adjustApproval } from '../workout-online/approval-weight.ts'
import { countDraft, MAX_REPS, MAX_SETS, weightDraft } from '../workout-online/validation.ts'
import { LOAD_LABELS } from '../workout-online/equipment.ts'
import { EquipmentFields } from '../workout-online/EquipmentFields.tsx'
import type { Equipment, Manufacturer } from '../workout-online/types.ts'
import type { WeightFocusData } from './types.ts'
import styles from './WorkoutFlow.module.css'
import { useFitWorkoutTitle } from './useFitWorkoutTitle.ts'
import { WorkoutTitleAction } from './WorkoutTitleAction.tsx'

function adjustKg(value: string, direction: -1 | 1, step?: 1 | 2.5) {
  try {
    const next = weightDraft(adjustApproval(value, direction, String(step ?? 2.5)))
    return next === value || !value && direction < 0 ? null : next
  } catch { return null }
}
function adjustReps(value: string, direction: -1 | 1) {
  if (!value || value === '0') return direction > 0 ? '1' : null
  const next = adjustRepsDraft(value, direction)
  return next !== null && Number(next) <= MAX_REPS ? next : null
}
export function KgWheel({ label, value, onChange, step = 2.5, compact = false, preview, disabled, pending, required = false, valueState, valueNote, stableValue, boxed, plainSteps }: {
  label: string; value: string; onChange: (value: string) => void; step?: 1 | 2.5; compact?: boolean; preview?: boolean; disabled?: boolean; pending?: boolean; required?: boolean; valueState?: NumericValueState; valueNote?: string; stableValue?: boolean; boxed?: 'large' | 'compact'; plainSteps?: boolean
}) {
  return <NumberWheel preview={preview} disabled={disabled} pending={pending} label={label} value={value} onChange={onChange} unit="kg" start="0"
    displayValue={!value && !required ? '—' : undefined} valueState={valueState ?? (!value && !required ? 'empty' : undefined)} valueNote={valueNote}
    adjust={(value, direction) => adjustKg(value, direction, step)} validate={value => required || value.trim() ? weightDraft(value) : ''}
    stepLabel={compact || plainSteps ? '' : String(step)} compactStepper={compact} plainSteps={plainSteps} stableValue={stableValue} boxed={boxed} />
}

// A decimal point takes roughly half a tabular digit. Keep the actual value intact.
function weightWidth(value: string) {
  return { '--weight-digits': value.length - (value.includes('.') ? 0.5 : 0) } as CSSProperties
}

export function WeightFocus({ weight, position, description, manufacturers, progressNote, issue, deload, preparing, resting, completionProtected, editing, editTools,
  onReps, onComplete, onUndo, onExcludeSet, onAddSet, onWeight, onEdit, onList, onEnd, exit, approvalNote, memoContent, memoOpen = true, onMemoToggle, preview = false }: {
  weight: WeightFocusData; position: number; description: string; manufacturers: Manufacturer[]; progressNote?: string
  issue?: ReactNode; deload: boolean; preparing?: boolean; resting: boolean; completionProtected?: boolean; editing: boolean; editTools: ReactNode
  onReps: (id: number, reps: string) => void; onComplete: (id: number) => void
  onUndo: (id: number) => void; onExcludeSet: (id: number) => void
  onAddSet: () => void
  onWeight: () => void; onEdit: () => void
  onList: () => void; onEnd: () => void; exit?: Omit<WorkoutExitProps, 'onEnd'>
  memoContent: ReactNode; approvalNote?: string; preview?: boolean
  memoOpen?: boolean; onMemoToggle?: () => void
}) {
  const completed = weight.sets.filter(s => s.result).length
  const count = weight.plannedCount ?? weight.sets.length
  const activeOrdinal = weight.sets.find(set => !set.result)?.id
  const title = `${String(position).padStart(2, '0')}. ${weight.name}`
  const titleRef = useFitWorkoutTitle(title, !preview)
  const manufacturer = manufacturers.find(m => m.id === weight.manufacturerId)
  const plateWeight = preparing && weight.loadType === 'PLATE' ? halfWeight(weight.working) : null
  const workingInitial = weight.workingInitial || !weight.working
  const shownWeight = weight.working || (weight.workingUnavailable ? '—' : '0')
  const todayOnly = weight.mode === 'today' && !!weight.working
  const approved = weight.approved === null ? '미승인' : `${todayOnly ? '승인' : '승인 중량'} ${weight.approved}kg`
  const weightCaption = deload ? '디로딩 중량' : `${approved}${todayOnly ? ' · 오늘만' : ''}`
  const memoId = useId()
  const training = <Fragment key="training">
    <Card className={styles.sets} data-workout-start-layout>
      <div className={styles.setsHeading}><h2>세트 기록</h2><span>{weight.min}–{weight.max}회 × {count}세트</span>
        <b><span>{completed}/{count}</span>{' '}<span className={styles.setCompletion}>{completed >= count && '완료'}</span></b></div>
      <div className={styles.setProgress} role="progressbar" aria-label="현재 종목 세트 진행률" aria-valuenow={completed} aria-valuemin={0} aria-valuemax={count}>
        <span key={weight.id} style={{ transform: `scaleX(${count ? completed / count : 0})` }} />
      </div>
      {issue}
      <div role="table" aria-label="세트별 기존 기록과 이번 기록">
        <div role="row" className={styles.setHead}>
          <span role="columnheader">세트</span><span role="columnheader">기존 기록</span><span role="columnheader">이번 기록</span><span role="columnheader">상태</span>
        </div>
        {weight.sets.map((set, index) => {
          const ordinal = set.id
          const result = set.result
          const canAddHere = index === weight.sets.length - 1
          return <div key={`${weight.id}:${set.id}`} role="row" className={styles.setRow} data-done={!!result || undefined}
            data-active={!preparing && !resting && !completionProtected && ordinal === activeOrdinal || undefined}>
            <b role="cell">{String(ordinal).padStart(2, '0')}</b>
            <span role="cell" className={styles.prior}>{set.previous ? set.previous.reps + '회' : '—'}</span>
            <div role="cell" className={styles.setValues} data-set-input={ordinal}>{result ? <NumberWheelReadout value={String(result.reps)} unit="회" plainSteps /> :
              <NumberWheel preview={preview} label={`${ordinal}세트 이번 반복 횟수`} value={set.draft.reps || '0'}
                onChange={reps => onReps(set.id, reps)} unit="회" start="0" valueState={set.repsInitial || !set.draft.reps ? 'initial' : 'confirmed'} plainSteps stableValue
                valueNote={set.repsPending ? '이전 기록 확인 중' : undefined}
                adjust={adjustReps} validate={value => String(countDraft(value, MAX_REPS))} />
            }
            </div>
            <div role="cell" className={styles.checkCell} data-completion-protected={!result && completionProtected || undefined}>
              <CircleCheck label={`${ordinal}세트 ${result ? '완료 취소' : '완료'}`} checked={!!result}
                animated={!preview} disabled={!result && (resting || completionProtected)} onClick={preview ? undefined : () => result ? onUndo(set.id) : onComplete(set.id)} />
            </div>
            {editing && (canAddHere || !result) && <div className={styles.setActions}>
              {canAddHere && <Button onClick={onAddSet} disabled={count >= MAX_SETS}><AddLabel>세트 추가</AddLabel></Button>}
              {!result && <Button disabled={count === 1} onClick={() => onExcludeSet(set.id)}>{ordinal}세트 제외</Button>}
            </div>}
          </div>
        })}
      </div>
    </Card>
    {weight.sets.length < count && <p className="muted small">입력할 세트 주변 20개와 완료 기록을 표시해요. 전체 {count}세트 계획은 유지돼요.</p>}
    <div className={styles.editReveal} data-workout-start-layout>
      <SettingsReveal open={!editing}>
        <Button aria-expanded={false} onClick={preview ? undefined : onEdit}>운동·세트 편집</Button>
      </SettingsReveal>
      <SettingsReveal open={editing} className={styles.editToolsReveal} unmountOnClose>
        <section aria-label="운동·세트 편집" className="stack">{editTools}</section>
      </SettingsReveal>
    </div>
  </Fragment>
  const memo = <section key="memo" className={styles.memoSection} data-workout-memo-card={weight.id} data-workout-start-layout>
    {onMemoToggle && <Button shape="control" variant="quiet" className={styles.memoToggle} aria-expanded={memoOpen} aria-controls={memoId} onClick={preview ? undefined : onMemoToggle}>
        기구 세팅 메모
        <Icon icon={memoChevron} />
      </Button>}
    <SettingsReveal id={memoId} open={!onMemoToggle || memoOpen} className={styles.memoReveal}>{memoContent}</SettingsReveal>
  </section>
  return <>
    <section className={styles.focus}>
      <p className={styles.eyebrow}>WEIGHT</p>
      <div className={styles.focusTitle}>
        <h1 ref={titleRef} className={styles.exerciseTitle} title={title} aria-label={title}>
          <WorkoutTitleAction key={`${weight.id}:${weight.standardId}`} exerciseId={weight.standardId} name={weight.name} title={title} preview={preview} />
        </h1>
        <Button compact className={styles.listTrigger} onClick={preview ? undefined : onList}>종목 보기/변경</Button>
      </div>
      <p className="muted small">{description}</p>
      {progressNote && <p className="muted small">{progressNote}</p>}
    </section>
    <Card hero className={styles.working} data-workout-start-layout aria-label={weight.loadSemantics === 'ASSISTANCE' ? '진행 보조 중량' : '진행 중량'}>
      <div className={styles.workingHead}>
        <span className={styles.workingLabel}>{weight.loadSemantics === 'ASSISTANCE' ? '진행 보조 중량' : weight.loadType === 'BODYWEIGHT' ? '진행 중량 (추가 중량)' : '진행 중량'} · 잠금</span>
        {plateWeight !== null && <span className={`${styles.workingLabel} ${styles.plateLabel}`}>한쪽 원판</span>}
        <Button compact variant="quiet" className={styles.weightChange} onClick={preview ? undefined : onWeight}>{weight.loadSemantics === 'ASSISTANCE' ? '보조 중량 변경' : '중량 변경'}</Button>
      </div>
      <div className={styles.workingValues}>
        <strong><span style={weightWidth(shownWeight)} data-numeric-value={workingInitial ? 'initial' : undefined}
          aria-label={weight.workingUnavailable === 'pending' ? '이전 중량 확인 중' : weight.workingUnavailable
            ? '진행 중량 미입력' : workingInitial ? `${shownWeight} kg 초기값` : undefined}>{shownWeight}</span><small>kg</small></strong>
        <p className="muted small">{weightCaption}
          {weight.mode === 'progression' && (' · ' + (approvalNote ?? '진행 중량 변경 시연'))}</p>
      </div>
      {plateWeight !== null && <div className={`${styles.workingValues} ${styles.plateSide}`}>
        <strong><span style={weightWidth(plateWeight)}>{plateWeight}</span><small>kg</small></strong>
      </div>}
      <div className={styles.equipment} aria-label="현재 장비">{manufacturer && <span>{manufacturer.name}</span>}<span>{weight.loadType ? LOAD_LABELS[weight.loadType] : '부하 미지정'}</span></div>
    </Card>
    {preparing ? [memo, training] : [training, memo]}
    <WorkoutExit {...exit} onEnd={onEnd} preview={preview} data-workout-start-layout />
  </>
}

type WorkoutExitProps = { onSettings?: () => void; openingSettings?: boolean; onCancel?: () => void; onEnd?: () => void }

/** Rarely used ways out of the workout. The warmup and cardio screens finish from their header instead. */
export function WorkoutExit({ onSettings, openingSettings, onCancel, onEnd, preview = false, ...props }: WorkoutExitProps & {
  preview?: boolean; 'data-workout-start-layout'?: boolean
}) {
  if (!onSettings && !onCancel && !onEnd) return null
  return <div {...props} className={`${styles.actions} ${styles.workoutExit}`}>
    {onSettings && <Button variant="quiet" loading={openingSettings} onClick={preview ? undefined : onSettings}>설정</Button>}
    {onCancel && <Button variant="quiet" onClick={preview ? undefined : onCancel}>운동 취소</Button>}
    {onEnd && <Button variant="quiet" className={styles.endWorkout} onClick={preview ? undefined : onEnd}>운동 종료</Button>}
  </div>
}

export function EquipmentEditor({ equipment, manufacturers, readWeight, onApply, editingWeight = false }: {
  equipment: Equipment & Pick<WeightFocusData, 'loadSemantics'>; manufacturers: Manufacturer[]
  readWeight?: (value: Equipment, field: keyof Equipment, signal: AbortSignal) => Promise<string | null>
  onApply: (value: Equipment, weight?: string) => void | Promise<boolean>
  editingWeight?: boolean
}) {
  const [draft, setDraft] = useState<Equipment>(() => ({
    manufacturerId: equipment.manufacturerId, loadType: equipment.loadType,
  }))
  const [lastField, setLastField] = useState<keyof Equipment>('manufacturerId')
  const lookup = useRef<AbortController | null>(null)
  const [phase, setPhase] = useState<'reading' | 'saving' | null>(null)
  useLayoutEffect(() => () => {
    lookup.current?.abort()
    lookup.current = null
  }, [])
  useLayoutEffect(() => {
    if (editingWeight) lookup.current?.abort()
  }, [editingWeight])

  async function apply() {
    const manufacturerChanged = draft.manufacturerId !== equipment.manufacturerId
    const loadChanged = draft.loadType !== equipment.loadType
    if (editingWeight || lookup.current || !manufacturerChanged && !loadChanged) return
    const field = manufacturerChanged && loadChanged ? lastField : manufacturerChanged ? 'manufacturerId' : 'loadType'
    const request = new AbortController()
    lookup.current = request
    setPhase('reading')
    try {
      const weight = await readWeight?.(draft, field, request.signal)
      if (request.signal.aborted || weight === null) return
      setPhase('saving')
      await onApply(draft, weight)
    } finally {
      if (lookup.current === request) {
        lookup.current = null
        setPhase(null)
      }
    }
  }

  return <Card>
    <div className={styles.headingRow}><h2>현재 세션의 장비 설정</h2>
      <Help label="장비 변경 범위">다음 세트부터 적용돼요. 이미 완료한 세트의 장비와 원래 루틴은 바뀌지 않아요.</Help></div>
    <EquipmentFields disabled={phase === 'saving'} loadSemantics={equipment.loadSemantics} value={draft} onChange={(value, field) => {
      lookup.current?.abort()
      lookup.current = null
      setPhase(null)
      setDraft(value)
      setLastField(field)
    }} manufacturers={manufacturers} />
    <Button loading={phase !== null} keepLabelDuringLoading onClick={() => void apply()}>오늘만 장비 변경 적용</Button>
  </Card>
}
