import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, Card } from '../../components/ui.tsx'
import { WeekDateGrid } from '../../components/common-ui/WeekDateGrid.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { DragOrderHandle } from '../../components/DragOrderHandle.tsx'
import dragStyles from '../../components/DragOrder.module.css'
import { moveOrderItem, useDragOrder } from '../../components/useDragOrder.ts'
import { Icon } from '../../components/icons/Icon.tsx'
import { accountIcons } from '../../components/icons/account.tsx'
import { arrowRight } from '../../components/icons/common.tsx'
import { periodCalendar } from '../../components/icons/period.tsx'
import { iconGlyphs } from '../../components/icons/glyphs.ts'
import { approvalChevron } from '../../components/icons/workout.tsx'
import { addDays, dayOfWeek, weekdays } from '../home/model.ts'
import { routineTags } from '../home/tags.ts'
import { CardioGoalMetrics } from '../workout-online/CardioGoalRows.tsx'
import { cardioGoalValues } from '../workout-online/cardio-draft.ts'
import { ExerciseHeading, RoutineDetailTag } from '../workout-online/RoutineDetail.tsx'
import type { GeneratedPlan, Period, PlanPreview } from './api.ts'
import { datesBetween, deloadDateLabel, issueLabel, methodTitle, splitLabel } from './presentation.ts'
import styles from './DeloadPreview.module.css'

type Reorder = (dates: string[], onReady: () => void) => void

export function DeloadPreview({ preview, sourceName, changePeriod, locked, reordering, onReorder }: {
  preview: PlanPreview; sourceName?: string; changePeriod?: Period; locked: boolean; reordering: boolean; onReorder: Reorder
}) {
  const { source, choice, generated } = preview
  const rest = choice.method === 'REST'
  const free = choice.method === 'FREE'
  const keep = choice.method === 'KEEP'
  const compressed = choice.method === 'TWO' || choice.method === 'THREE'
  const end = changePeriod?.recommendedEndDate ?? addDays(source.today, 6)
  const plans = generated.plans.filter(plan => plan.weights.length || plan.cardio.length)
    .sort((a, b) => a.date.localeCompare(b.date))
  const identify = (plan: GeneratedPlan) => keep ? plan.date : plan.label
  const [expanded, setExpanded] = useState(() => plans[0] ? identify(plans[0]) : null)
  const selectedDate = plans.find(plan => identify(plan) === expanded)?.date ?? null
  const toggle = (key: string) => setExpanded(current => current === key ? null : key)
  return <>
    <Card className={styles.summary} aria-label="선택한 디로딩 방식">
      <div className={styles.summaryTitle}><h2>{methodTitle[choice.method]}</h2>
        {compressed && <StatusTag kind="activity" label={choice.split === 'PPL' ? 'PPL 분배' : splitLabel[choice.split]} />}
      </div>
      {free ? <p className="muted small">정해진 운동 일정 없이 자유롭게 운동을 구성합니다.</p>
        : rest ? <p className="muted small">{changePeriod ? '남은 기간 동안 운동 계획 없이 휴식합니다.' : '7일간 운동 계획 없이 휴식합니다.'}</p> : <>
        {sourceName && <div className={styles.source}><p className="muted small">선택한 주간 루틴 일정</p><strong>{sourceName}</strong></div>}
        <p className="muted small">원본 루틴을 기준으로 디로딩 운동 구성을 비교합니다.</p>
      </>}
    </Card>
    <Card className={styles.period} aria-label="디로딩 예정 기간">
      <div className={styles.periodHeading}>
        <h2>디로딩 예정 기간</h2>
        <p className={`${styles.dateRange} muted small`}><time dateTime={changePeriod?.startDate ?? source.today}>{deloadDateLabel(changePeriod?.startDate ?? source.today)}</time> ~ <time dateTime={end}>{deloadDateLabel(end)}</time></p>
        <StatusTag kind="success" label="권장 7일" />
      </div>
      {!rest && !free && <WeekDateGrid label="디로딩 예정 운동 요일" today={source.today} selected={selectedDate} disabled={reordering}
        onSelect={date => {
          const plan = plans.find(plan => plan.date === date)
          if (plan) toggle(identify(plan))
        }} days={datesBetween(source.today, end).map(date => {
          const weekday = weekdays[dayOfWeek(date) - 1]
          const workout = plans.some(plan => plan.date === date)
          return { date, weekday, selectable: workout, label: `${deloadDateLabel(date)}요일 · ${workout ? '운동' : '휴식'}`,
            info: workout ? iconGlyphs.check : '휴식', infoLabel: workout ? '운동' : undefined,
            infoStatus: workout ? 'workout' : undefined }
      })} />}
    </Card>
    {!!generated.issues.length && <ul className={styles.issues} role="alert">
      {[...new Set(generated.issues.map(entry => issueLabel(entry.code)))].map(issue => <li key={issue}>{issue}</li>)}
    </ul>}
    {rest || free ? <Card className={styles.rest}>
      {free ? <Icon icon={periodCalendar} size={24} /> : <DeloadMoon />}
      {free ? <div><h2>이번 기간은 자율 구성</h2><p className="muted small">미리 배정된 운동 루틴이 없습니다.</p>
        <p className="muted small">디로딩 시작 후 원하는 날에 운동 루틴을 직접 구성할 수 있습니다.</p></div>
        : <div><h2>이번 기간은 완전 휴식</h2><p className="muted small">{changePeriod ? '남은 기간에 예정된 운동 루틴이 없어요.' : '예정된 운동 루틴 없이 7일간 휴식하는 일정입니다.'}</p></div>}
    </Card> : <PreviewRoutines preview={preview} sorted={plans} identify={identify} expanded={expanded} toggle={toggle}
      locked={locked} reordering={reordering} onReorder={onReorder} />}
  </>
}

function PreviewRoutines({ preview, sorted, identify, expanded, toggle, locked, reordering, onReorder }: {
  preview: PlanPreview; sorted: GeneratedPlan[]; identify: (plan: GeneratedPlan) => string
  expanded: string | null; toggle: (key: string) => void; locked: boolean; reordering: boolean; onReorder: Reorder
}) {
  const id = useId()
  const keep = preview.choice.method === 'KEEP'
  const [displayOrder, setDisplayOrder] = useState<string[]>([])
  const plans = displayOrder.length ? displayOrder.flatMap(date => sorted.filter(plan => plan.date === date)) : sorted
  const ids = plans.map(identify)
  const [moveNotice, setMoveNotice] = useState('')
  const sorting = useDragOrder<'preview'>(move)

  function move(_group: 'preview', fromId: string, toId: string, handle: HTMLButtonElement) {
    const from = ids.indexOf(fromId), to = ids.indexOf(toId)
    if (locked || from === to || from < 0 || to < 0) return
    const ordered = moveOrderItem(plans, from, to)
    const publishMove = () => {
      setMoveNotice(`${from + 1}번째 카드가 ${to + 1}번째로 이동했습니다.`)
      requestAnimationFrame(() => handle.focus({ preventScroll: true }))
    }
    if (keep) {
      setDisplayOrder(ordered.map(identify))
      publishMove()
      return
    }
    // Each server choice date is bound to a split slot. Reassign the displayed plans to
    // the same exercise days while retaining any slots which generated no exercises.
    const remapped = new Map(ordered.map((plan, index) => [plan.date, sorted[index].date]))
    onReorder(preview.choice.dates.map(date => remapped.get(date) ?? date), publishMove)
  }

  if (!plans.length) return preview.generated.issues.length ? null : <p className="muted small">편성된 운동이 없어요.</p>
  return <section className={styles.routineSection} aria-label="날짜별 운동 루틴">
    <p role="status" className="sr-only">{reordering ? '변경한 일정을 확인하고 있어요.' : moveNotice}</p>
    <div className={styles.routines} data-order-group data-sorting={!!sorting.drag} aria-busy={reordering || undefined}>
      {plans.map((plan, index) => {
        const key = identify(plan)
        const open = expanded === key
        const title = `${index + 1}일차 루틴`
        const tag = keep ? preview.source.days.find(day => day.weekday === dayOfWeek(plan.date))?.routine.tag
          : preview.choice.split !== 'EQUAL' ? routineTags.find(value => value === plan.label) : undefined
        const panel = `${id}-${plan.date}`
        return <Card key={key} className={`${styles.routine} ${dragStyles.row}`} data-order-row={key} data-dragging={sorting.drag?.from === index}
          data-expanded={open || undefined}
          style={sorting.rowStyle('preview', index)}>
          <div className={styles.routineHeader}>
            <h3><time dateTime={plan.date}>{deloadDateLabel(plan.date)}요일</time>{tag && <RoutineDetailTag tag={tag} uniform />}<span>{title}</span></h3>
            <DragOrderHandle disabled={plans.length < 2} aria-disabled={locked || undefined} aria-label={`${title} 순서 이동`}
              aria-keyshortcuts={plans.length > 1 ? 'ArrowUp ArrowDown' : undefined} {...(!locked && sorting.handleProps('preview', key, ids, index))} />
            <Button variant="quiet" shape="control" className={styles.collapse} aria-label={`${title} ${open ? '접기' : '펼치기'}`}
              aria-controls={panel} aria-expanded={open} pending={!!sorting.drag || reordering} onClick={() => toggle(key)}>
              <Icon icon={approvalChevron} />
            </Button>
          </div>
          <div id={panel} hidden={!open}>{open && <RoutineComparison plan={plan} />}</div>
        </Card>
      })}
    </div>
  </section>
}

function ComparisonValues({ original, target, weight = false }: { original: ReactNode; target: ReactNode; weight?: boolean }) {
  return <div className={weight ? `${styles.values} ${styles.weightValues}` : styles.values}>
    <div>{original}</div><Icon icon={arrowRight} /><div>{target}</div>
  </div>
}

function ComparisonLabels() {
  return <div className={styles.labels}><b>원본 루틴</b><b>디로딩 추천</b></div>
}

function RoutineComparison({ plan }: { plan: GeneratedPlan }) {
  return <div className={styles.comparison}>
    <ComparisonLabels />
    {plan.weights.map((weight, index) => {
      const original = weight.original
      const loadLabel = original.loadSemantics === 'ASSISTANCE' ? '보조 중량' : original.loadType === 'BODYWEIGHT' ? '추가 중량' : null
      return <div key={original.id} className={styles.exercise}>
        <div className={styles.exerciseHeading}><ExerciseHeading as="h4" index={index} name={original.exerciseName} />
          {loadLabel && <small className="muted">{loadLabel}</small>}
        </div>
        <ComparisonValues weight original={weightSummary(original.approvedWeightKg ?? original.initialWeightKg, original)}
          target={weightSummary(weight.weightKg, weight)} />
      </div>
    })}
    {plan.cardio.map((cardio, index) => <CardioComparison key={cardio.original.id} cardio={cardio} index={plan.weights.length + index} />)}
  </div>
}

function CardioComparison({ cardio, index }: { cardio: GeneratedPlan['cardio'][number]; index: number }) {
  const shown = ({ label }: { label: string }) => label === '목표 시간' || label === '목표 거리'
  const originalGoals = cardioGoalValues(cardio.original.plan).filter(shown)
  const targetGoals = cardioGoalValues(cardio.target).filter(shown)
  return <div className={styles.exercise}>
    <div className={styles.exerciseHeading}><ExerciseHeading as="h4" index={index} name={cardio.target.name} /></div>
    <ComparisonValues original={<CardioGoalMetrics goals={originalGoals} className={styles.cardioMetrics} />}
      target={<CardioGoalMetrics goals={targetGoals} className={styles.cardioMetrics} />} />
  </div>
}

function weightSummary(kg: string, { setCount, minReps, maxReps }: { setCount: number; minReps: number; maxReps: number }) {
  const value = `${kg}kg · ${setCount}세트 · ${minReps === maxReps ? minReps : `${minReps}~${maxReps}`}회`
  return <span className={styles.weight} title={value}>{value}</span>
}

export function DeloadStartNotes() {
  return <Card className={styles.notes} aria-label="시작 전 확인">
    <div className={styles.note}>
      <Icon icon={accountIcons.shield} size={20} />
      <div><h3>원본 루틴 보존</h3><p className="muted small">원본 루틴과 공식 승인 중량은 그대로 유지됩니다.</p></div>
    </div>
    <div className={styles.note}>
      <FeedbackIcon name="edit" size={20} />
      <div><h3>시작 후 변경 가능</h3><p className="muted small">디로딩 시작 후 루틴을 생성하거나 편집, 이동, 삭제할 수 있습니다.</p></div>
    </div>
  </Card>
}
