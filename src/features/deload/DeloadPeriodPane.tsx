import { useState } from 'react'
import { navigateBack } from '../../app/navigation.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { SelectDropdown } from '../../components/common-ui/SelectDropdown.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { HomeView } from '../home/HomePanel.tsx'
import type { ActiveWorkoutProgress } from '../home/active-workout.ts'
import { addDays, dayOfWeek, weekdays, weekDates } from '../home/model.ts'
import { ScheduleEditor } from '../statistics/WeeklySchedulePanel.tsx'
import { presetNumber } from '../workout-online/preset-schedule.ts'
import { RoutineDetail } from '../workout-online/RoutineDetail.tsx'
import { RoutineForm } from '../workout-online/RoutineForm.tsx'
import { RoutineCards } from '../workout-online/RoutineCards.tsx'
import type { WorkoutOnlineController } from '../workout-online/controller.ts'
import type { CardioActivity, ClosedSummary, Manufacturer, RoutineList, Session, StandardExercise } from '../workout-online/types.ts'
import type { Period, SavedPlan } from './api.ts'
import { datesBetween, deloadDateLabel, shortDate, temporaryRoutine, temporaryRoutineSummary } from './presentation.ts'
import type { DeloadControls } from './useDeloadControls.ts'
import type { DeloadRecordsState } from './useDeloadRecords.ts'
import styles from './Deload.module.css'
import type { ReactNode } from 'react'

type PaneProps = {
  period: Period; today: string; tab: 'home' | 'routines'; header: ReactNode; serverActive: Session | null;
  records: DeloadRecordsState; writable: boolean; controls: DeloadControls; inheritedLock: boolean
  exercises: StandardExercise[]; activities: CardioActivity[]; manufacturers: Manufacturer[]; controller: WorkoutOnlineController;
  generalRoutines: RoutineList['routines']
  onRoutines: () => void; onStart?: (plan: SavedPlan) => void; onRetryStart?: () => void; action?: 'start' | 'retry' | 'resume' | null
  startIssue?: string | null; recentRecords?: ClosedSummary[]; onOpen: (id: string) => void; onHistory: () => void
  progress?: ActiveWorkoutProgress; sharedWorkoutBusy: boolean; onResume: () => void; onRefresh: () => void
  route: DeloadPlanRoute; setRoute: (route: DeloadPlanRoute, replace?: boolean) => void; navigationKey: string
}
export type DeloadPlanRoute = { page: 'detail'; plan: string } | { page: 'edit'; plan: string; version: string }
  | { page: 'schedule'; version: string } | { page: 'free-day'; date: string }
  | { page: 'create'; date: string; version: string } | null
export function DeloadPeriodPane({ period, today, tab, header, serverActive, records, writable, inheritedLock,
  controls, exercises, activities, manufacturers, controller, generalRoutines, onRoutines, onStart, onRetryStart, action, startIssue, recentRecords,
  onOpen, onHistory, progress, sharedWorkoutBusy, onResume, onRefresh, route, setRoute, navigationKey }: PaneProps) {
  const [confirmation, dialog] = useConfirmation()
  const [restOverride, setRestOverride] = useState<string | null>(null)
  const active = period.status === 'ACTIVE'
  const free = period.currentMethod === 'FREE'
  const restDates = new Set(period.restDates)
  const { sessions } = records
  const frozen = new Set(sessions?.flatMap(session => session.deloadPlanId ? [session.deloadPlanId] : []))
  if (serverActive?.deloadPlanId) frozen.add(serverActive.deloadPlanId)
  const periodWritable = active && writable && today >= period.startDate && today <= period.maximumEndDate && records.sessionsVerified
    && !controls.changeUncertain
  const busy = !!controls.busy || inheritedLock
  const editable = (plan: SavedPlan) => periodWritable && !frozen.has(plan.id) && (!free || plan.plannedDate >= today)
  const plans = period.plans.filter(plan => plan.deletedAt === null).sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
  const todayPlan = plans.find(plan => plan.plannedDate === today)
  const canMove = (plan: SavedPlan) => plan.plannedDate >= today && editable(plan)
  const todayOptions = plans.filter(plan => plan.id !== todayPlan?.id && canMove(plan))
  const week = new Set(weekDates(today))
  const assignments = plans.filter(plan => week.has(plan.plannedDate)).map(plan => ({ dayOfWeek: dayOfWeek(plan.plannedDate), routineId: plan.id }))
  const routines = new Map(plans.map(plan => [plan.id, temporaryRoutine(period, plan)]))
  const summaries = Array.from(routines.values(), temporaryRoutineSummary)
  const target = route && 'plan' in route ? plans.find(plan => plan.id === route.plan)
    : route?.page === 'free-day' && free ? plans.find(plan => plan.plannedDate === route.date) : undefined
  const stale = !!route && 'version' in route && route.version !== period.version
  const issue = controls.issue && !['start', 'setting'].includes(controls.issue.action) ? controls.issue.text : null
  const root = () => setRoute(null, true)
  const back = () => navigateBack(root)
  const open = (plan: SavedPlan) => setRoute({ page: 'detail', plan: plan.id })
  const canConfigure = (date: string) => free && periodWritable && !busy && date >= today && date <= period.maximumEndDate
  const openDay = (date: string, replace = false) => {
    const plan = plans.find(value => value.plannedDate === date)
    if (plan) open(plan)
    else if (canConfigure(date)) setRoute({ page: 'free-day', date }, replace)
  }
  const deletePlan = async (plan: SavedPlan) => {
    if (!editable(plan) || busy) return
    await confirmation({ title: '임시 루틴을 삭제할까요?', confirmLabel: '삭제', destructive: true,
      description: <p>{plan.current.label} · {shortDate(plan.plannedDate)} 일정이 {free ? '미정' : '휴식'}으로 바뀝니다.</p>,
      onConfirm: async () => { if (await controls.remove(period, plan.id)) root() } })
  }
  const message = <>
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    {stale && <StatusNotice error>기간이 변경됐어요. 이전 화면으로 돌아가 최신 계획을 다시 열어 주세요.</StatusNotice>}
    {controls.changeUncertain && !['complete', 'cancel'].includes(controls.changeUncertain) && <StatusNotice>임시 계획 저장 결과를 확인하지 못했어요.
      <Button loading={controls.busy === controls.changeUncertain} onClick={() => void controls.retryChange()}>저장 결과 확인</Button>
    </StatusNotice>}
    {active && records.sessionFailed && <StatusNotice>임시 루틴의 수행 상태를 확인하지 못했어요.
      <Button onClick={records.retrySessions}>다시 확인</Button></StatusNotice>}
  </>
  if (route?.page === 'schedule') {
    const dates = datesBetween(period.startDate, period.maximumEndDate)
    const byDate = new Map(plans.map(plan => [plan.plannedDate, plan]))
    const byId = new Map(plans.map(plan => [plan.id, plan]))
    const slotAssignments = dates.flatMap((date, index) => {
      const plan = byDate.get(date)
      return plan ? [{ dayOfWeek: index + 1, routineId: plan.id }] : []
    })
    return <section className={styles.page}>
      {message}<ScheduleEditor key={route.version} state={{ assignments: slotAssignments }} routines={summaries}
        busy={busy} readOnly={stale || !periodWritable} navigationKey={navigationKey} onCancel={root}
        moveOnly={{ slots: dates.map((date, index) => {
          const plan = byDate.get(date)
          return { slot: index + 1, label: `${shortDate(date)} ${weekdays[dayOfWeek(date) - 1]}요일`,
            locked: date < today || !!plan && !canMove(plan), emptyLabel: free && !restDates.has(date) ? '미정' : '휴식' }
        }), canMove: id => {
          const plan = byId.get(id)
          return !!plan && canMove(plan)
        }, openSlot: free ? slot => openDay(dates[slot - 1], true) : undefined }}
        onSave={async (_assignments, move) => {
          if (!move || stale || busy || !periodWritable) return false
          const plan = byId.get(move.routineId)
          const date = dates[move.slot - 1]
          const resident = byDate.get(date)
          if (!plan || !canMove(plan) || !date || date < today || (resident?.id ?? null) !== move.swapId
            || resident && !canMove(resident)) return false
          return controls.move(period, plan.id, date, move.swapId)
        }} />
    </section>
  }
  if (route?.page === 'create') {
    const date = route.date
    const blocked = stale || !canConfigure(date) || plans.some(plan => plan.plannedDate === date)
    return <section className={styles.page}>
      {message}<RoutineForm key={date} routine={null} generation={period.dataGeneration} exercises={exercises}
        activities={activities} manufacturers={manufacturers} busy={busy} managementBlocked={blocked}
        controller={controller} onClose={back} navigationKey={navigationKey} backLabel="일정 구성으로"
        temporarySave={content => !blocked ? controls.createPlan(period, { date, ...content }) : Promise.resolve(false)} />
    </section>
  }
  if (route?.page === 'free-day' && !target) {
    const { date } = route
    const available = canConfigure(date)
    const rest = restDates.has(date)
    return <section className={styles.page}>
      <RecordSubpageHeader title="일정 구성" onBack={back} backLabel="이전으로" backDisabled={busy} />
      {message}<Card aria-label="자율 구성 일정">
        <div className={styles.heading}><h2>{deloadDateLabel(date)}요일</h2><span className="muted small">{rest ? '휴식' : '미정'}</span></div>
        <SelectDropdown label="기존 루틴 선택" options={generalRoutines} disabled={!available || !generalRoutines.length}
          onChange={id => {
            const routine = generalRoutines.find(value => value.id === id)
            if (!available || !routine) return
            void confirmation({ title: '선택한 루틴을 배정할까요?', confirmLabel: '배정',
              description: <p>{routine.name} · {deloadDateLabel(date)}요일</p>,
              onConfirm: async () => { await controls.createPlan(period, { date, routineId: id }) } })
          }} />
        <Button variant="primary" disabled={!available} onClick={() => setRoute({ page: 'create', date, version: period.version })}>임시 루틴 생성</Button>
        <Button disabled={!available} onClick={() => void controls.restDay(period, date, !rest)}>{rest ? '미정으로 변경' : '휴식으로 지정'}</Button>
      </Card>
      {dialog}
    </section>
  }
  if (route && 'plan' in route && !target) return <section className={styles.page}>
    <RecordSubpageHeader title="임시 루틴" onBack={back} backLabel="임시 루틴 목록으로" />
    {message}<StatusNotice>현재 기간의 임시 루틴을 찾지 못했어요.</StatusNotice>
  </section>
  if (route?.page === 'edit' && target) return <section className={styles.page}>
    {message}<RoutineForm key={target.id} routine={temporaryRoutine(period, target)} generation={period.dataGeneration} exercises={exercises}
      activities={activities} manufacturers={manufacturers} busy={inheritedLock} managementBlocked={stale || !editable(target)}
      controller={controller} onClose={back} backLabel="임시 루틴 상세로" temporarySave={content => controls.edit(period, target.id, content)} />
  </section>
  if ((route?.page === 'detail' || route?.page === 'free-day') && target) return <section className={styles.page}>
    {message}<RoutineDetail routine={temporaryRoutine(period, target)} exercises={exercises} activities={activities} manufacturers={manufacturers}
      onBack={back} backLabel="이전으로" onEdit={editable(target) ? () => { if (!busy) setRoute({ page: 'edit', plan: target.id, version: period.version }) } : undefined}
      managementBlocked={!editable(target)} managementPending={busy} memoActive={false}
      onDelete={editable(target) ? () => void deletePlan(target) : undefined}
      temporary scheduleEntries={[{ id: period.id, number: presetNumber(0),
        name: `${shortDate(period.startDate)} ~ ${shortDate(period.maximumEndDate)}`, days: [dayOfWeek(target.plannedDate)] }]} />
    {dialog}
  </section>

  if (tab === 'routines') return <section className={styles.page} aria-label="디로딩 임시 루틴">
    {message}
    <RoutineCards temporary summaries={summaries} week={{ assignments, version: period.version }} date={today} busy={busy}
      onSelect={id => { const plan = plans.find(value => value.id === id); if (plan) open(plan) }}
      schedule={periodWritable && <button type="button" className="outline full action-pill" disabled={busy || !free && !plans.some(canMove)}
        onClick={() => setRoute({ page: 'schedule', version: period.version })}>주간 일정 편집</button>}
      onEdit={id => setRoute({ page: 'edit', plan: id, version: period.version })}
      onDelete={id => { const plan = plans.find(value => value.id === id); if (plan) void deletePlan(plan) }}
      canManage={id => plans.some(plan => plan.id === id && editable(plan))} />
    {dialog}
  </section>

  return <><HomeView today={today} header={header}
    headerActions={<>{message}{!serverActive && today >= addDays(period.recommendedEndDate, 2) &&
      <StatusNotice>권장 7일이 지났어요. 최대 기간이 끝나면 자동으로 완료돼요.</StatusNotice>}</>}
    active={serverActive} progress={progress}
    sharedWorkoutBusy={sharedWorkoutBusy} onResume={onResume} onRefresh={onRefresh} onOpen={onOpen} onHistory={onHistory}
    onNavigate={onRoutines} onStart={async () => { if (todayPlan) onStart?.(todayPlan) }} onRetry={() => onRetryStart?.()}
    recentRows={recentRecords} recentFailed={records.sessionFailed}
    issue={startIssue ?? null} action={action} attempt={!!onRetryStart} busy={busy}
    localReady={!!onStart || !!onRetryStart} canStart={periodWritable && !!onStart}
    data={{ summaries, routines, schedule: { assignments, version: period.version } }}
    hideChooser={period.currentMethod === 'REST'}
    protectedView={!periodWritable}
    selection={{ override: restOverride === today ? { date: today, routineId: null } : null, setOverride: selection => {
      if (!periodWritable || busy) return
      if (!selection || selection.routineId === null) {
        setRestOverride(selection?.date ?? null)
        return
      }
      const plan = todayOptions.find(option => option.id === selection?.routineId)
      if (!todayPlan || !editable(todayPlan) || !plan) return
      void confirmation({ title: '두 일정의 날짜를 맞바꿀까요?', confirmLabel: '맞교환',
        description: <p>{plan.current.label} · {shortDate(plan.plannedDate)} → {shortDate(today)}</p>,
        onConfirm: async () => { if (await controls.move(period, plan.id, today, todayPlan.id)) setRestOverride(null) } })
    } }}
    temporary={{ dates: free && today > period.recommendedEndDate
      ? datesBetween(addDays(period.startDate, 3), period.maximumEndDate) : datesBetween(period.startDate, period.recommendedEndDate),
      choices: new Set(todayPlan && editable(todayPlan) ? todayOptions.map(plan => plan.id) : []),
      showStart: !!todayPlan && !frozen.has(todayPlan.id) && !!onStart,
      restDescription: period.currentMethod === 'REST' ? '완전 휴식 기간입니다.' : '오늘 배정된 임시 루틴이 없어요.',
      openDay, canOpenDay: canConfigure, todayUnassigned: free && !todayPlan && !restDates.has(today),
      calendar: date => {
        const plan = plans.find(value => value.plannedDate === date)
        const mark = weekdays[dayOfWeek(date) - 1]
        if (!plan) return { state: date < period.startDate || date > period.maximumEndDate
          ? { mark, label: '기간 외', kind: 'unknown' }
          : free && !restDates.has(date) ? { mark, label: '미정', kind: 'unknown' } : { mark: '–', label: '휴식', kind: 'rest' } }
        return { name: plan.current.label, tag: routines.get(plan.id)?.tag, state: { mark,
          label: frozen.has(plan.id) ? '회차 연결됨' : date < today ? '경과' : '예정', kind: 'planned' } }
      },
    }} />{dialog}</>
}
