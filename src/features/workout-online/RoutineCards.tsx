import { WeekDateGrid } from '../../components/common-ui/WeekDateGrid.tsx'
import { iconGlyphs } from '../../components/icons/glyphs.ts'
import { Icon } from '../../components/icons/Icon.tsx'
import { weekColumns, weekRows } from '../../components/icons/routine.tsx'
import { ActionMenu } from '../../components/common-ui/ActionMenu.tsx'
import { SelectDropdown } from '../../components/common-ui/SelectDropdown.tsx'
import { useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { createRepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import type { SchedulePreset } from './preset-schedule.ts'
import { dateInZone, dayOfWeek, weekDates } from '../home/model.ts'
import { scheduleRoutineLabel } from '../home/tags.ts'
import { AchievementIcon } from '../../components/AchievementIcon.tsx'
import { Button, Card } from '../../components/ui.tsx'
import { EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { newestRoutines } from './routine-order.ts'
import { dayNames } from './routine-schedule.ts'
import type { RoutineList } from './types.ts'
import styles from './Routine.module.css'

function exerciseSummary(first: string | null, count: number) {
  return (first ?? '없음') + (count > 1 ? ` 외 ${count - 1}` : '')
}

export function RoutineCards({ summaries, busy, managementBlocked = false, managementPending = false, openingRoutineId, onSelect, onNew, onEdit, onDelete, retention, canManage, schedule, scheduleEditing = false, week, presetHeader, presetNavigation, presetAssignments, scheduleState, scheduleLoading = false, listState, listRetry, timeZone, date, temporary, assignedView = false, heading }: {
  timeZone?: string;
  date?: string; temporary?: boolean; assignedView?: boolean; heading?: ReactNode;
  week?: Pick<SchedulePreset, 'assignments' | 'version'>;
  presetHeader?: (viewToggle: ReactNode) => ReactNode; presetNavigation?: ReactNode; presetAssignments?: (id: string) => ReactNode; schedule?: ReactNode; scheduleEditing?: boolean;
  scheduleState?: ReactNode; scheduleLoading?: boolean; listState?: ReactNode; listRetry?: ReactNode;
  onEdit?: (id: string) => void; onDelete?: (id: string) => void;
  retention?: (id: string) => { retained: boolean; toggle: () => void } | undefined;
  canManage?: (id: string) => boolean;
  summaries: RoutineList['routines']; busy: boolean; managementBlocked?: boolean; managementPending?: boolean; openingRoutineId?: string | null;
  onSelect: (id: string, trigger: HTMLButtonElement) => void; onNew?: (trigger: HTMLButtonElement) => void;
}) {
  const [day, setDay] = useState<number | null>(null)
  const [vertical, setVertical] = useState(false)
  const [filter, setFilter] = useState('all')
  const [detailPointerGuard] = useState(createRepeatPointerGuard)
  const root = useRef<HTMLDivElement>(null)
  function deleteFromMenu(event: MouseEvent<HTMLButtonElement>, id: string) {
    const revealed = event.detail > 0
      ? document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>('button[data-routine-detail]')
      : null
    detailPointerGuard.arm(event, revealed && root.current?.contains(revealed) ? revealed : null)
    onDelete?.(id)
  }
  const assigned = week?.assignments ?? []
  const assignedIds = new Set(assigned.map(a => a.routineId))
  const newest = newestRoutines(summaries)
  const selectedRoutineId = assigned.find(a => a.dayOfWeek === day)?.routineId
  const filtered = newest.filter(r => {
    if (day !== null) return r.id === selectedRoutineId
    if (filter === 'assigned') return assignedIds.has(r.id)
    if (filter === 'unassigned') return !assignedIds.has(r.id)
    return true
  })
  if (filter === 'all' && day === null) {
    filtered.sort((a, b) => Number(assignedIds.has(b.id)) - Number(assignedIds.has(a.id)))
  } else if (filter === 'oldest') filtered.reverse()
  const today = date ?? dateInZone(new Date(), timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
  const dates = weekDates(today)
  const chooseDate = (date: string | null) => {
    const next = date ? dayOfWeek(date) : null
    setDay(current => current === next ? null : next)
    setFilter('all')
  }
  const dayRoutine = (value: number) => summaries.find(r => r.id === assigned.find(a => a.dayOfWeek === value)?.routineId)
  const emptyDay = week ? !temporary && week.version === '0' && !presetHeader ? '미등록' : '휴식' : ''
  const dayLabel = (value: number) => dayRoutine(value)?.name ?? (assigned.some(a => a.dayOfWeek === value) ? '루틴 확인 필요' : emptyDay)
  const viewToggle = <button type="button" className={styles.viewToggle} aria-label={vertical ? '가로 일정 보기' : '세로 일정 보기'} aria-pressed={vertical} onClick={() => setVertical(v => !v)}>
          <Icon icon={vertical ? weekColumns : weekRows} />
        </button>
  return <div className={styles.list} ref={root}>
    {heading ?? (!assignedView && <header hidden={scheduleEditing} className={styles.hero}>
      <div className={styles.eyebrow}>YOUR TRAINING PLAN</div>
      <div className={styles.title}>
        <div><h2>{temporary ? '디로딩 임시 루틴' : '나의 루틴'}</h2>{!temporary && <p className="muted small">다음 운동을 위한 준비. 나에게 맞는 순서로.</p>}</div>
        {onNew && <Button type="button" disabled={(busy || managementBlocked) && !managementPending} pending={managementPending} onClick={event => onNew(event.currentTarget)}>+ 새 루틴</Button>}
      </div>
    </header>)}
    <Card className={styles.weekSection} aria-label="루틴 주간 일정" aria-busy={scheduleLoading || undefined}>
      <div className={styles.weekContent} hidden={scheduleEditing}>
        {presetHeader ? presetHeader(viewToggle) : <div className={styles.title}><strong>이번 주 일정</strong>{viewToggle}</div>}
        {scheduleState ?? <WeekDateGrid days={dates.map((date, index) => {
          const value = index + 1
          const weekday = dayNames[index]
          const routine = dayRoutine(value)
          const detail = vertical ? routine?.scheduleSummary : undefined
          const weight = detail?.weightExerciseCount ?? 0
          const cardio = detail?.cardioExerciseCount ?? 0
          return {
            date, weekday, infoTitle: dayLabel(value),
            info: routine ? scheduleRoutineLabel(routine.name, routine.tag ?? undefined) : dayLabel(value),
            infoStatus: dayLabel(value) === '휴식' && !routine ? 'rest' : undefined,
            label: [date, `${weekday}요일`, routine?.tag, dayLabel(value),
              weight ? `웨이트 ${weight}종목` : '', cardio ? `유산소 ${cardio}종목` : ''].filter(Boolean).join(' · '),
            counts: detail && <span className={styles.planCounts}>
              {!!weight && <span aria-label={`웨이트 ${weight}종목`}><AchievementIcon kind="weight" />{weight}</span>}
              {!!cardio && <span aria-label={`유산소 ${cardio}종목`}><AchievementIcon kind="cardio" />{cardio}</span>}
            </span>,
          }
        })} today={today} selected={day === null ? null : dates[day - 1]} onSelect={chooseDate}
          label={vertical ? '세로 주간 일정' : '가로 주간 일정'} disabled={!week} vertical={vertical} dateDot />}
        {!scheduleState && day !== null && <p className={styles.selectedDay}>{[`${dayNames[day - 1]}요일`, dayRoutine(day)?.tag, dayLabel(day)].filter(Boolean).join(' - ')}<button type="button" className="quiet" aria-label="요일 필터 해제" onClick={() => chooseDate(null)}>{iconGlyphs.close}</button></p>}
      </div>
      {schedule}
    </Card>
    {presetNavigation}
    {listState ?? <div hidden={scheduleEditing}>
      <div className={styles.listHeading} data-preset={!!presetHeader}><strong>{assignedView ? '배정된 루틴' : temporary ? '임시 루틴' : '저장된 루틴'} {summaries.length}개</strong>{!assignedView && <SelectDropdown label="저장된 루틴 필터" className={styles.listFilter}
        variant="filter" disabled={day !== null} value={day !== null ? `day:${day}` : filter} onChange={setFilter}
        options={[
          ...(day !== null ? [{ id: `day:${day}`, name: dayNames[day - 1] + '요일' }] : []),
          { id: 'all', name: '전체' }, { id: 'newest', name: '최신순' }, { id: 'oldest', name: '오래된순' },
          { id: 'assigned', name: presetHeader ? '이 일정 배정' : '배정된 루틴', disabled: !week },
          { id: 'unassigned', name: presetHeader ? '이 일정 미배정' : '미배정된 루틴', disabled: !week },
        ]} />}{listRetry}</div>
      {!summaries.length && <Card><EmptyState embedded icon={<FeedbackIcon name="routine" size={24} />}
        title={assignedView ? '이 일정에 배정된 루틴이 없어요.' : temporary ? '편성된 임시 루틴이 없어요.' : '등록된 루틴이 없어요'}
        description={temporary || assignedView ? undefined : '첫 번째 루틴을 만들어 보세요.'} /></Card>}
      {!!summaries.length && !filtered.length && <EmptyState icon={<FeedbackIcon name="search" size={24} />} title={day !== null ? `${dayNames[day-1]}요일에 배정된 루틴이 없어요` : '조건에 맞는 루틴이 없어요'} />}
      <div className={styles.cardList}>{filtered.map(r => {
        const { weightExerciseCount, cardioExerciseCount, representativeExerciseNames } = r.scheduleSummary
        const weight = exerciseSummary(weightExerciseCount ? representativeExerciseNames[0] : null, weightExerciseCount)
        const cardio = exerciseSummary(r.firstCardioExerciseName, cardioExerciseCount)
        const preserve = retention?.(r.id)
        const days = assigned.filter(a => a.routineId === r.id).sort((a,b) => a.dayOfWeek-b.dayOfWeek).map(a => dayNames[a.dayOfWeek - 1]).join('·') || (week ? '미배정' : '')
        return <article className={`${styles.compactCard} ${assignedIds.has(r.id) ? styles.assignedCard : ''}`} key={r.id} aria-label={`${r.name} 루틴 카드`}>
          <div className={styles.cardTop}><span className={styles.eyebrow}>ROUTINE {String(newest.findIndex(x => x.id === r.id) + 1).padStart(2, '0')}</span>{r.tag && <span className={styles.tag}>{r.tag}</span>}{!presetAssignments && <span className={styles.cardDays} title={days}>{days}</span>}
            {(onEdit || onDelete || preserve) && (canManage?.(r.id) ?? true) && <ActionMenu label={`${r.name} 메뉴`} className={styles.cardMenu} actions={[
              ...(onEdit ? [{ label: '수정', disabled: busy || managementBlocked, run: () => onEdit(r.id) }] : []),
              ...(preserve ? [{ label: preserve.retained ? '보관 취소' : '보관',
                disabled: busy || managementBlocked, run: preserve.toggle }] : []),
              ...(onDelete ? [{ label: '삭제', danger: true, disabled: busy || managementBlocked, run: (event: MouseEvent<HTMLButtonElement>) => deleteFromMenu(event, r.id) }] : []),
            ]} />}
          </div>
          <button type="button" className={styles.cardBody} aria-label={`${r.name} 상세`} data-routine-detail
            disabled={openingRoutineId === r.id} data-button-pending={openingRoutineId === r.id || undefined}
            onPointerDown={detailPointerGuard.pointerDown} onPointerCancel={detailPointerGuard.pointerCancel}
            onClick={event => { if (!detailPointerGuard.blocksClick(event)) onSelect(r.id, event.currentTarget) }}><span className={styles.cardName}>{r.name}</span><span className={styles.exerciseLine}><b>WEIGHT</b><span title={weight}>{weight}</span></span><span className={styles.exerciseLine}><b>CARDIO</b><span title={cardio}>{cardio}</span></span></button>
          {presetAssignments?.(r.id)}
        </article>
      })}</div>
    </div>}
  </div>
}
