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
import { datesBetween, shortDate, temporaryRoutine, temporaryRoutineSummary } from './presentation.ts'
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
export type DeloadPlanRoute = { page: 'detail'; routine: string } | { page: 'edit'; routine: string; version: string }
  | { page: 'schedule' | 'create' | 'import'; version: string } | null

export function DeloadPeriodPane({ period, today, tab, header, serverActive, records, writable, inheritedLock,
  controls, exercises, activities, manufacturers, controller, generalRoutines, onRoutines, onStart, onRetryStart, action, startIssue, recentRecords,
  onOpen, onHistory, progress, sharedWorkoutBusy, onResume, onRefresh, route, setRoute, navigationKey }: PaneProps) {
  const [confirmation, dialog] = useConfirmation()
  const performed = new Set(period.performedDates)
  const active = period.status === 'ACTIVE'
  const periodWritable = active && writable && today >= period.startDate && today <= period.maximumEndDate && records.sessionsVerified
    && !controls.changeUncertain
  const busy = !!controls.busy || inheritedLock
  const plans = period.plans.filter(plan => plan.deletedAt === null)
  const byDate = new Map(plans.map(plan => [plan.plannedDate, plan]))
  const todayPlan = byDate.get(today)
  const routineList = new Map(period.routines.map(routine => [routine.id, routine]))
  const routines = new Map(period.routines.map(routine => [routine.id, temporaryRoutine(period, routine)]))
  const summaries = Array.from(routines.values(), temporaryRoutineSummary)
  const week = new Set(weekDates(today))
  const assignments = plans.flatMap(plan => week.has(plan.plannedDate) && plan.routineId
    ? [{ dayOfWeek: dayOfWeek(plan.plannedDate), routineId: plan.routineId }] : [])
  const target = route && 'routine' in route ? routineList.get(route.routine) : undefined
  const stale = !!route && 'version' in route && route.version !== period.version
  const issue = controls.issue && !['start', 'setting', 'time-zone'].includes(controls.issue.action) ? controls.issue.text : null
  const root = () => setRoute(null, true)
  const back = () => navigateBack(root)
  const open = (routine: string) => setRoute({ page: 'detail', routine })
  const edit = (routine: string) => setRoute({ page: 'edit', routine, version: period.version })
  const openSchedule = () => setRoute({ page: 'schedule', version: period.version })
  const lockedDate = (date: string) => date < today || performed.has(date) || !!serverActive
  const retention = (id: string) => {
    const routine = routineList.get(id)
    return routine && { retained: routine.retained, toggle: () => void controls.retain(period, id, !routine.retained) }
  }
  const deleteRoutine = (id: string) => {
    const routine = routineList.get(id)
    if (!routine || !periodWritable || busy) return
    void confirmation({ title: '임시 루틴을 삭제할까요?', confirmLabel: '삭제', destructive: true,
      description: <p>{routine.content.label}의 아직 시작하지 않은 일정은 휴식으로 바뀝니다.</p>,
      onConfirm: async () => { if (await controls.remove(period, id)) root() } })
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
    const slotAssignments = dates.flatMap((date, index) => {
      const plan = byDate.get(date)
      return plan ? [{ dayOfWeek: index + 1, routineId: lockedDate(date) ? plan.id : plan.routineId ?? plan.id }] : []
    })
    const historicalSummaries = plans.filter(plan => !plan.routineId || lockedDate(plan.plannedDate)).map(plan =>
      temporaryRoutineSummary(temporaryRoutine(period, { ...plan, content: plan.current })))
    return <section className={styles.page}>
      {message}<ScheduleEditor key={route.version} state={{ assignments: slotAssignments }}
        routines={summaries} lockedSummaries={historicalSummaries} busy={busy}
        readOnly={stale || !periodWritable || !!serverActive} navigationKey={navigationKey} onCancel={root}
        datedSlots={dates.map((date, index) => ({
          slot: index + 1, label: shortDate(date) + ' ' + weekdays[dayOfWeek(date) - 1] + '요일', locked: lockedDate(date),
        }))}
        onSave={next => {
          if (stale || busy || !periodWritable || serverActive) return Promise.resolve(false)
          const updates = dates.flatMap((date, index) => {
            const routineId = next.find(value => value.dayOfWeek === index + 1)?.routineId ?? null
            const previous = slotAssignments.find(value => value.dayOfWeek === index + 1)?.routineId ?? null
            return !lockedDate(date) && routineId !== previous ? [{ date, routineId }] : []
          })
          return updates.length ? controls.schedule(period, updates) : Promise.resolve(false)
        }} />
    </section>
  }
  if (route?.page === 'import') return <section className={styles.page}>
    <RecordSubpageHeader title="일반 루틴 불러오기" onBack={back} backLabel="임시 루틴 목록으로" backDisabled={busy} />
    {message}<Card>
      <SelectDropdown label="일반 루틴 선택" options={generalRoutines} disabled={stale || !periodWritable || busy || !generalRoutines.length}
        onChange={id => {
          const routine = generalRoutines.find(value => value.id === id)
          if (!routine) return
          void confirmation({ title: '디로딩 루틴으로 불러올까요?', confirmLabel: '불러오기',
            description: <p>{routine.name}의 운동량을 줄여 임시 루틴 목록에 추가합니다.</p>,
            onConfirm: async () => { if (await controls.createRoutine(period, { sourceRoutineId: id })) back() } })
        }} />
      {!generalRoutines.length && <p className="muted small">불러올 일반 루틴이 없어요.</p>}
    </Card>
    {dialog}
  </section>
  if (route && 'routine' in route && !target) return <section className={styles.page}>
    <RecordSubpageHeader title="임시 루틴" onBack={back} backLabel="임시 루틴 목록으로" />
    {message}<StatusNotice>현재 기간의 임시 루틴을 찾지 못했어요.</StatusNotice>
  </section>
  if (route?.page === 'create' || route?.page === 'edit' && target) return <section className={styles.page}>
    {message}<RoutineForm key={target?.id ?? 'new'} routine={target ? temporaryRoutine(period, target) : null}
      generation={period.dataGeneration} exercises={exercises} activities={activities} manufacturers={manufacturers}
      busy={busy} managementBlocked={stale || !periodWritable} controller={controller} onClose={back}
      navigationKey={navigationKey} backLabel={target ? '임시 루틴 상세로' : '임시 루틴 목록으로'}
      temporarySave={content => !periodWritable || stale ? Promise.resolve(false)
        : target ? controls.edit(period, target.id, content) : controls.createRoutine(period, content)} />
  </section>
  if (route?.page === 'detail' && target) return <section className={styles.page}>
    {message}<RoutineDetail routine={temporaryRoutine(period, target)} exercises={exercises} activities={activities} manufacturers={manufacturers}
      onBack={back} backLabel="이전으로" onEdit={periodWritable ? () => edit(target.id) : undefined}
      managementBlocked={!periodWritable} managementPending={busy} memoActive={false}
      retention={periodWritable ? retention(target.id) : undefined}
      onDelete={periodWritable ? () => deleteRoutine(target.id) : undefined}
      temporary scheduleEntries={[{ id: period.id, number: presetNumber(0),
        name: shortDate(period.startDate) + ' ~ ' + shortDate(period.maximumEndDate),
        days: [...new Set(plans.filter(plan => plan.routineId === target.id).map(plan => dayOfWeek(plan.plannedDate)))],
      }]} />
    {dialog}
  </section>

  if (tab === 'routines') return <section className={styles.page} aria-label="디로딩 임시 루틴">
    {message}
    <RoutineCards temporary summaries={summaries} week={{ assignments, version: period.version }} date={today} busy={busy}
      onSelect={open} onNew={periodWritable ? () => setRoute({ page: 'create', version: period.version }) : undefined}
      schedule={periodWritable && <div className="stack">
        <Button disabled={busy || !!serverActive} onClick={openSchedule}>주간 일정 편집</Button>
        <Button disabled={busy} onClick={() => setRoute({ page: 'import', version: period.version })}>일반 루틴 불러오기</Button>
      </div>}
      onEdit={edit} onDelete={deleteRoutine} retention={retention} canManage={() => periodWritable} />
    {dialog}
  </section>

  const todaySnapshot = todayPlan && temporaryRoutine(period, {
    id: todayPlan.routineId ?? todayPlan.id, version: todayPlan.version, content: todayPlan.current,
  })
  const homeRoutines = new Map(routines)
  if (todaySnapshot) homeRoutines.set(todaySnapshot.id, todaySnapshot)
  const homeSummaries = todaySnapshot && !routines.has(todaySnapshot.id)
    ? [...summaries, temporaryRoutineSummary(todaySnapshot)] : summaries
  const homeAssignments = todaySnapshot && !todayPlan?.routineId
    ? [...assignments, { dayOfWeek: dayOfWeek(today), routineId: todaySnapshot.id }] : assignments
  const todayLocked = lockedDate(today)
  const todayStarted = !!todayPlan && !!records.sessions?.some(session => session.deloadPlanId === todayPlan.id)
  return <HomeView today={today} header={header}
    headerActions={<>{message}{!serverActive && today >= addDays(period.recommendedEndDate, 2) &&
      <StatusNotice>권장 7일이 지났어요. 최대 기간이 끝나면 자동으로 완료돼요.</StatusNotice>}</>}
    active={serverActive} progress={progress}
    sharedWorkoutBusy={sharedWorkoutBusy} onResume={onResume} onRefresh={onRefresh} onOpen={onOpen} onHistory={onHistory}
    onNavigate={onRoutines} onStart={async () => { if (todayPlan) onStart?.(todayPlan) }} onRetry={() => onRetryStart?.()}
    recentRows={recentRecords} recentFailed={records.sessionFailed}
    issue={startIssue ?? null} action={action} attempt={!!onRetryStart} busy={busy}
    localReady={!!onStart || !!onRetryStart} canStart={periodWritable && !todayLocked && !!onStart}
    data={{ summaries: homeSummaries, routines: homeRoutines, schedule: { assignments: homeAssignments, version: period.version } }}
    protectedView={!periodWritable || todayLocked && !serverActive}
    todayNotice={performed.has(today) ? '오늘의 운동을 완료했어요' : undefined}
    selection={{ override: null, setOverride: selection => {
      if (!selection || !periodWritable || busy || todayLocked) return
      if (!todayStarted && selection.routineId === (todayPlan?.routineId ?? null)) return
      void controls.schedule(period, [{ date: today, routineId: selection.routineId }])
    } }}
    temporary={{ dates: today > period.recommendedEndDate
      ? datesBetween(addDays(period.recommendedEndDate, 1), period.maximumEndDate) : datesBetween(period.startDate, period.recommendedEndDate),
      choices: new Set(routines.keys()),
      showStart: !!todayPlan && !todayLocked && !todayStarted && !!onStart,
      restDescription: '오늘 배정된 임시 루틴이 없어요.',
      openDay: date => {
        const plan = byDate.get(date)
        if (plan?.routineId) open(plan.routineId)
      },
      canOpenDay: date => !!byDate.get(date)?.routineId,
      calendar: date => {
        const plan = byDate.get(date)
        const mark = weekdays[dayOfWeek(date) - 1]
        if (!plan) return { state: date < today ? { mark: '–', label: '경과', kind: 'past' } : { mark: '–', label: '휴식', kind: 'rest' } }
        return { name: plan.current.label, state: performed.has(date) ? { mark: '✓', label: '운동 완료', kind: 'complete' }
          : { mark, label: date < today ? '경과' : '예정', kind: 'planned' } }
      },
    }} />
}
