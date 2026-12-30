import { AddLabel, Glyph } from '../../components/icons/Glyph.tsx'
import { WeekDateGrid } from '../../components/common-ui/WeekDateGrid.tsx'
import type { WeekSwap } from '../../components/common-ui/useWeekSwap.ts'
import { Icon } from '../../components/icons/Icon.tsx'
import { chevronRight } from '../../components/icons/common.tsx'
import { weekColumns, weekRows } from '../../components/icons/routine.tsx'
import { ActionMenu } from '../../components/common-ui/ActionMenu.tsx'
import { SelectDropdown } from '../../components/common-ui/SelectDropdown.tsx'
import { FixedActionFooter } from '../../components/common-ui/FixedActionFooter.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { createRepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import type { SchedulePreset } from './preset-schedule.ts'
import { dateInZone, dayOfWeek, weekDates } from '../home/model.ts'
import { routineTags, scheduleRoutineLabel } from '../home/tags.ts'
import { AchievementIcon } from '../../components/AchievementIcon.tsx'
import { Button, Card } from '../../components/ui.tsx'
import commonUi from '../../components/ui.module.css'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { newestRoutines } from './routine-order.ts'
import { placeCopies } from './routine-copy.ts'
import type { PlacedCopy } from './routine-copy.ts'
import { dayNames } from './routine-schedule.ts'
import type { RoutineDeleteTarget, RoutineList } from './types.ts'
import styles from './Routine.module.css'

function exerciseSummary(first: string | null, count: number) {
  return (first ?? '없음') + (count > 1 ? ` 외 ${count - 1}` : '')
}

export function RoutineCards({ summaries, busy, managementBlocked = false, managementPending = false, openingRoutineId, onSelect, onNew, onEdit, onDelete, onDuplicate, copies, onReorder, retention, canManage, schedule, scheduleEditing = false, week, datedSchedule, presetHeader, presetNavigation, presetAssignments, scheduleState, scheduleLoading = false, listState, listNotice, timeZone, date, temporary, assignedView = false, heading, selection, bulkDelete, swap, presetSelecting = false }: {
  timeZone?: string;
  date?: string; temporary?: boolean; assignedView?: boolean; heading?: ReactNode;
  week?: Pick<SchedulePreset, 'assignments' | 'version'>;
  datedSchedule?: { dates: readonly string[]; byDate: ReadonlyMap<string, { id: string; routineId: string | null; current: { label: string } }> };
  swap?: WeekSwap;
  presetSelecting?: boolean;
  presetHeader?: (viewToggle: ReactNode) => ReactNode; presetNavigation?: ReactNode; presetAssignments?: (id: string) => ReactNode; schedule?: ReactNode; scheduleEditing?: boolean;
  scheduleState?: ReactNode; scheduleLoading?: boolean; listState?: ReactNode; listNotice?: ReactNode;
  onEdit?: (id: string) => void; onDelete?: (id: string) => void; onDuplicate?: (id: string) => void
  copies?: readonly PlacedCopy[]
  /** The user chose what the list shows, so saved copies return to their usual place. */
  onReorder?: () => void
  retention?: (id: string) => { retained: boolean; toggle: () => void } | undefined;
  canManage?: (id: string) => boolean;
  summaries: RoutineList['routines']; busy: boolean; managementBlocked?: boolean; managementPending?: boolean; openingRoutineId?: string | null;
  onSelect: (id: string, trigger: HTMLButtonElement) => void; onNew?: (trigger: HTMLButtonElement) => void;
  selection?: { ids: ReadonlySet<string>; toggle: (id: string) => void; toggleAll: (visibleIds: string[]) => void; pending: boolean }
  bulkDelete?: { active: boolean; available: boolean; pending?: boolean; revision: string; enter: () => void; exit: () => void;
    submit: (targets: RoutineDeleteTarget[]) => Promise<boolean> }
}) {
  const [dateSelection, setDateSelection] = useState<{ date: string; previous: string } | null>(null)
  const [vertical, setVertical] = useState(false)
  const [filter, setFilter] = useState('all')
  const generalList = !temporary && !assignedView && !selection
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
  const today = date ?? dateInZone(new Date(), timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
  const dates = datedSchedule?.dates ?? weekDates(today)
  const selectedDate = dateSelection && dates.includes(dateSelection.date) ? dateSelection.date : null
  const day = selectedDate ? dayOfWeek(selectedDate) : null
  const routineIdOn = (date: string) => datedSchedule ? datedSchedule.byDate.get(date)?.routineId
    : assigned.find(a => a.dayOfWeek === dayOfWeek(date))?.routineId
  const selectedRoutineId = selectedDate ? routineIdOn(selectedDate) : null
  const sorted = newest.filter(r => {
    if (day !== null) return r.id === selectedRoutineId
    if (filter === 'assigned') return assignedIds.has(r.id)
    if (filter === 'unassigned') return !assignedIds.has(r.id)
    if (filter.startsWith('tag:')) return r.tag === filter.slice(4)
    return true
  })
  if (filter === 'all' && day === null) {
    sorted.sort((a, b) => Number(assignedIds.has(b.id)) - Number(assignedIds.has(a.id)))
  } else if (filter === 'oldest') sorted.reverse()
  const filtered = copies?.length ? placeCopies(sorted, newest, copies) : sorted
  const bulkActive = !!bulkDelete?.active
  const revision = bulkActive ? JSON.stringify([bulkDelete.revision, filter, selectedDate, filtered.map(r => [r.id, r.version])]) : ''
  const [picked, setPicked] = useState({ revision, ids: new Set<string>() })
  if (picked.revision !== revision) setPicked({ revision, ids: new Set() })
  const targets = filtered.filter(r => picked.revision === revision && picked.ids.has(r.id))
    .map(r => ({ id: r.id, expectedVersion: r.version }))
  const live = useRef<{ revision: string; submit: NonNullable<typeof bulkDelete>['submit'] } | null>(null)
  const [confirm, dialog] = useConfirmation()
  // Sliding to another schedule keeps the button as it is: normal when usable, dimmed when blocked.
  const newPending = managementPending || !!presetSelecting && !managementBlocked
  const bulkPending = !!bulkDelete?.available && (busy || !!openingRoutineId || !!bulkDelete.pending)
  const bulkReady = !!bulkDelete?.available && !bulkPending
  useLayoutEffect(() => {
    live.current = bulkActive && bulkReady ? { revision, submit: bulkDelete.submit } : null
    return () => { live.current = null }
  }, [bulkActive, bulkDelete, bulkReady, revision])
  const toggle = (id: string) => setPicked(previous => {
    const ids = new Set(previous.ids)
    if (!ids.delete(id)) ids.add(id)
    return { revision, ids }
  })
  const bulkLabel = targets.length ? '선택 해제' : '전체 선택'
  async function confirmDelete() {
    if (!bulkDelete || !live.current || !targets.length) return
    let deleted = false
    await confirm({
      title: `선택한 ${temporary ? '디로딩 임시 루틴' : '루틴'} ${targets.length}개를 삭제할까요?`,
      description: temporary
        ? <p>보관한 루틴도 목록에서 삭제돼요. 오늘부터의 일정에서만 빠지고, 기존 운동 기록은 그대로예요.</p>
        : <p>삭제한 루틴은 모든 주간 일정에서 제외돼요.<br />기존 운동 기록은 유지돼요.</p>,
      confirmLabel: '삭제', destructive: true,
      onConfirm: async () => {
        const current = live.current
        if (current?.revision === revision) deleted = await current.submit(targets)
      },
    })
    if (deleted) bulkDelete.exit()
  }
  const chooseDate = (date: string | null) => {
    setDateSelection(date && date !== selectedDate ? { date, previous: selectedDate ?? today } : null)
    setFilter('all')
    onReorder?.()
  }
  const dayRoutine = (date: string) => summaries.find(r => r.id === routineIdOn(date))
  const emptyDay = week ? !temporary && week.version === '0' && !presetHeader ? '미등록' : '휴식' : ''
  const dayLabel = (date: string) => dayRoutine(date)?.name ?? datedSchedule?.byDate.get(date)?.current.label
    ?? (routineIdOn(date) ? '루틴 확인 필요' : emptyDay)
  const viewToggle = <button type="button" className={styles.viewToggle} aria-label={vertical ? '가로 일정 보기' : '세로 일정 보기'} aria-pressed={vertical} onClick={() => setVertical(v => !v)}>
          <Icon icon={vertical ? weekColumns : weekRows} />
        </button>
  return <div className={`${styles.list} ${bulkActive ? commonUi.withFixedFooter : ''}`} data-general-list={generalList || undefined} data-bulk-mode={bulkActive || undefined} ref={root}>
    {!selection && <>{heading ?? (!assignedView && <header hidden={scheduleEditing} className={styles.hero}>
      <div className={styles.eyebrow}>YOUR TRAINING PLAN</div>
      <div className={styles.title}>
        <div><h2>{temporary ? '디로딩 루틴' : '나의 루틴'}</h2>{!temporary && <p className="muted small">다음 운동을 위한 준비. 나에게 맞는 순서로.</p>}</div>
        {onNew && <Button type="button" disabled={(busy || managementBlocked) && !newPending} pending={newPending} onClick={event => onNew(event.currentTarget)}><AddLabel>새 루틴</AddLabel></Button>}
      </div>
    </header>)}
    <Card className={styles.weekSection} aria-label="루틴 주간 일정" aria-busy={scheduleLoading || undefined}>
      <div className={styles.weekContent} hidden={scheduleEditing}>
        {presetHeader ? presetHeader(viewToggle) : <div className={styles.title}><strong>이번 주 일정</strong>{(!scheduleState || scheduleLoading) && viewToggle}</div>}
        <div inert={presetSelecting} data-preset-motion-region={presetHeader ? true : undefined}>{scheduleState ?? <WeekDateGrid days={dates.map(date => {
          const weekday = dayNames[dayOfWeek(date) - 1]
          const routine = dayRoutine(date)
          const name = dayLabel(date)
          const detail = vertical ? routine?.scheduleSummary : undefined
          const weight = detail?.weightExerciseCount ?? 0
          const cardio = detail?.cardioExerciseCount ?? 0
          return {
            date, weekday, infoTitle: name,
            info: routine ? scheduleRoutineLabel(routine.name, routine.tag ?? undefined) : name,
            infoStatus: name === '휴식' && !routine ? 'rest' : undefined,
            swapValue: datedSchedule ? datedSchedule.byDate.get(date)?.id ?? null : routineIdOn(date) ?? null,
            label: [date, `${weekday}요일`, routine?.tag, name,
              weight ? `웨이트 ${weight}종목` : '', cardio ? `유산소 ${cardio}종목` : ''].filter(Boolean).join(' · '),
            counts: vertical && !routine && name === '휴식' ? <AchievementIcon kind="rest" /> : detail && <span className={styles.planCounts}>
              {!!weight && <span aria-label={`웨이트 ${weight}종목`}><AchievementIcon kind="weight" />{weight}</span>}
              {!!cardio && <span aria-label={`유산소 ${cardio}종목`}><AchievementIcon kind="cardio" />{cardio}</span>}
            </span>,
          }
        })} today={today} selected={selectedDate} previousSelected={selectedDate ? dateSelection?.previous : null} onSelect={chooseDate}
          label={vertical ? '세로 주간 일정' : '가로 주간 일정'} disabled={!week} vertical={vertical} verticalDates={generalList} dateDot fillWeek={!!datedSchedule} swap={swap} />}</div>
        {!generalList && !scheduleState && selectedDate && day !== null && <p className={styles.selectedDay}>{[`${dayNames[day - 1]}요일`, dayRoutine(selectedDate)?.tag, dayLabel(selectedDate)].filter(Boolean).join(' - ')}<button type="button" className="quiet" aria-label="요일 필터 해제" onClick={() => chooseDate(null)}><Glyph name="close" /></button></p>}
      </div>
      {schedule}
    </Card>
    {presetNavigation}</>}
    {listState ?? <div hidden={scheduleEditing}>
      <div className={styles.listHeading} data-preset={!!presetHeader}><strong>{generalList && day !== null ? `${dayNames[day - 1]}요일 선택됨` : `${assignedView ? '배정된 루틴' : '저장된 루틴'} ${summaries.length}개`}</strong>
        {bulkDelete && (bulkActive || bulkDelete.available && !!filtered.length) && <Button shape="control" variant="quiet"
          className={`${commonUi.selectionAction} ${styles.selectAll}`} aria-pressed={bulkActive ? !!targets.length : undefined}
          disabled={!bulkDelete.available || bulkActive && !filtered.length} pending={bulkPending} onClick={() => {
            if (!bulkActive) bulkDelete.enter()
            else setPicked({ revision, ids: new Set(targets.length ? [] : filtered.map(routine => routine.id)) })
          }}>{bulkActive ? bulkLabel : '선택'}</Button>}
        {selection && <Button shape="control" variant="quiet" className={`${commonUi.selectionAction} ${styles.selectAll}`} aria-pressed={!!selection.ids.size} disabled={!selection.ids.size && !filtered.length}
          pending={selection.pending} onClick={() => selection.toggleAll(filtered.map(routine => routine.id))}>
          {selection.ids.size ? '선택 해제' : '전체 선택'}
        </Button>}
        {!assignedView && <SelectDropdown label="저장된 루틴 필터" className={styles.listFilter}
        variant="filter" disabled={day !== null} value={day !== null ? `day:${day}` : filter} onChange={value => { setFilter(value); onReorder?.() }}
        options={[
          ...(day !== null ? [{ id: `day:${day}`, name: dayNames[day - 1] + '요일' }] : []),
          { id: 'all', name: '전체' }, { id: 'newest', name: '최신순' }, { id: 'oldest', name: '오래된순' },
          { id: 'assigned', name: presetHeader ? '이 일정 배정' : '배정된 루틴', disabled: !week },
          { id: 'unassigned', name: presetHeader ? '이 일정 미배정' : '미배정된 루틴', disabled: !week },
          ...(selection ? routineTags.map(tag => ({ id: `tag:${tag}`, name: tag })) : []),
        ]} />}</div>
      {listNotice && <div className={styles.listNotice}>{listNotice}</div>}
      <div inert={presetSelecting} data-preset-motion-region={presetHeader ? true : undefined}>
      {!summaries.length && !(generalList && day !== null) && <EmptyState icon={<FeedbackIcon name="routine" size={24} />}
        title={assignedView ? '이 일정에 배정된 루틴이 없어요.' : '등록된 루틴이 없어요'}
        description={temporary || assignedView || selection ? undefined : '첫 번째 루틴을 만들어 보세요.'} />}
      {(!!summaries.length || generalList && day !== null) && !filtered.length && <EmptyState compact className={generalList && day !== null ? styles.emptyDayCard : undefined} icon={<FeedbackIcon name="search" size={24} />} title={day !== null ? `${dayNames[day-1]}요일에 배정된 루틴이 없어요` : '조건에 맞는 루틴이 없어요'} />}
      <div className={styles.cardList}>{filtered.map(r => {
        const { weightExerciseCount, cardioExerciseCount, representativeExerciseNames } = r.scheduleSummary
        const weight = exerciseSummary(weightExerciseCount ? representativeExerciseNames[0] : null, weightExerciseCount)
        const cardio = exerciseSummary(r.firstCardioExerciseName, cardioExerciseCount)
        const preserve = retention?.(r.id)
        const selected = selection?.ids.has(r.id) ?? (bulkActive && picked.revision === revision && picked.ids.has(r.id))
        const highlighted = selection ? selected : assignedIds.has(r.id)
        const body = <><span className={styles.cardName}>{r.name}</span>
          <span className={styles.exerciseLine}><b>WEIGHT</b><span title={weight}>{weight}</span></span>
          <span className={styles.exerciseLine}><b>CARDIO</b><span title={cardio}>{cardio}</span></span></>
        return <article className={`${styles.compactCard} ${highlighted ? styles.assignedCard : ''}`} key={r.id} aria-label={`${r.name} 루틴 카드`}
          data-routine-selected={selected || undefined}>
          <div className={styles.cardTop}><span className={styles.eyebrow}>ROUTINE {String(newest.findIndex(x => x.id === r.id) + 1).padStart(2, '0')}</span>{r.tag && <span className={styles.tag}>{r.tag}</span>}
            {(selection || bulkActive) && <Button variant="quiet" shape="control" className={`${commonUi.detailAction} ${styles.detailLink}`} pending={(selection ? selection.pending : busy) || !!openingRoutineId}
              aria-label={`${r.name} 상세보기`} aria-busy={openingRoutineId === r.id || undefined} onClick={event => onSelect(r.id, event.currentTarget)}>
              상세보기<Icon icon={chevronRight} />
            </Button>}
            {bulkActive && preserve?.retained && <Icon icon={settingsIcons.folder} className={styles.retained} label="보관됨" />}
            {!selection && !bulkActive && <div className={styles.cardActions}>
              {preserve?.retained && <Icon icon={settingsIcons.folder} className={styles.retained} label="보관됨" />}
              {(onEdit || onDelete || preserve) && (canManage?.(r.id) ?? true) && <ActionMenu label={`${r.name} 메뉴`} actions={[
              ...(onEdit ? [{ label: '수정', disabled: busy || managementBlocked, run: () => onEdit(r.id) }] : []),
              ...(onDuplicate ? [{ label: '복제', disabled: busy || managementBlocked, run: () => onDuplicate(r.id) }] : []),
              ...(preserve ? [{ label: preserve.retained ? '보관 취소' : '보관',
                disabled: busy || managementBlocked, run: preserve.toggle }] : []),
              ...(onDelete ? [{ label: '삭제', danger: true, disabled: busy || managementBlocked, run: (event: MouseEvent<HTMLButtonElement>) => deleteFromMenu(event, r.id) }] : []),
              ]} />}
            </div>}
          </div>
          {selection || bulkActive ? <>
            <div className={styles.cardBody}>{body}</div>
            <button type="button" className={styles.cardSelect} aria-label={`${r.name} 선택`} aria-pressed={selected}
              disabled={selection ? selection.pending : !bulkReady} data-button-pending={(selection ? selection.pending : busy) || undefined}
              onClick={() => selection ? selection.toggle(r.id) : toggle(r.id)} />
          </> : <button type="button" className={styles.cardBody} aria-label={`${r.name} 상세`} data-routine-detail
            disabled={openingRoutineId === r.id} data-button-pending={openingRoutineId === r.id || undefined}
            onPointerDown={detailPointerGuard.pointerDown} onPointerCancel={detailPointerGuard.pointerCancel}
            onClick={event => { if (!detailPointerGuard.blocksClick(event)) onSelect(r.id, event.currentTarget) }}>{body}</button>}
          {presetAssignments?.(r.id)}
        </article>
      })}</div></div>
    </div>}
    {bulkActive && <FixedActionFooter label="선택한 루틴 관리" paired>
      <Button variant="neutral" disabled={busy} onClick={bulkDelete.exit}>취소</Button>
      <Button variant="destructive" disabled={!bulkReady || !targets.length} onClick={() => void confirmDelete()}>{targets.length}개 삭제</Button>
    </FixedActionFooter>}
    {dialog}
  </div>
}
