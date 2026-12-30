import { useLayoutEffect, useRef, useState } from 'react'
import { navigateBack } from '../../app/navigation.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import { Button, StatusNotice } from '../../components/ui.tsx'
import commonUi from '../../components/ui.module.css'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { useDetailReturn } from '../history/useRecordDetailHistory.ts'
import { HomeView } from '../home/HomePanel.tsx'
import type { ActiveWorkoutProgress } from '../home/active-workout.ts'
import { addDays, dateInZone, dayOfWeek, dayStatus, showsDayResult, weekdays } from '../home/model.ts'
import { ScheduleEditor } from '../statistics/WeeklySchedulePanel.tsx'
import { PresetMembership } from '../workout-online/PresetControls.tsx'
import { RoutineDetail } from '../workout-online/RoutineDetail.tsx'
import { RoutineForm } from '../workout-online/RoutineForm.tsx'
import { RoutineCards } from '../workout-online/RoutineCards.tsx'
import type { WorkoutOnlineController } from '../workout-online/controller.ts'
import type { CardioActivity, ClosedSummary, Manufacturer, Session, StandardExercise } from '../workout-online/types.ts'
import type { LiveSchedule } from '../statistics/weekly-schedule.ts'
import type { Period, SavedPlan } from './api.ts'
import { deloadScheduleDates, shortDate, temporaryRoutine, temporaryRoutineSummary } from './presentation.ts'
import { deloadIssue, type DeloadControls } from './useDeloadControls.ts'
import { boundaryError } from '../home/load.ts'
import type { DeloadRecordsState } from './useDeloadRecords.ts'
import type { DeloadRoutineSource } from './DeloadRoutineBrowse.tsx'
import { DeloadRoutineImport } from './DeloadRoutineImport.tsx'
import { DemoReadOnlyNotice } from '../demo/DemoReadOnlyNotice.tsx'
import styles from './Deload.module.css'
import type { ReactNode } from 'react'

type PaneProps = {
  period: Period; today: string; tab: 'home' | 'routines'; header: ReactNode; notice?: ReactNode; serverActive: Session | null;
  records: DeloadRecordsState; writable: boolean; writePending?: boolean; controls: DeloadControls; inheritedLock: boolean
  exercises: StandardExercise[]; activities: CardioActivity[]; manufacturers: Manufacturer[]; controller: WorkoutOnlineController;
  generalSource: DeloadRoutineSource; generalSchedule?: LiveSchedule; recordsRevision: number
  onRoutines: () => void; onStart?: (plan: SavedPlan) => void; onRetryStart?: () => void; onCancelStart?: () => void; cancellingStart?: boolean; action?: 'start' | 'retry' | 'resume' | null
  startIssue?: string | null; recentRecords?: ClosedSummary[]; onOpen: (id: string) => void; onHistory: () => void
  progress?: ActiveWorkoutProgress; onResume: () => void; onRefresh: () => void
  route: DeloadPlanRoute; setRoute: (route: DeloadPlanRoute, replace?: boolean) => void; navigationKey: string
  swapVisible?: boolean
  bulkMode?: { active: boolean; enter: () => void; exit: () => void }
  publishPeriod: (period: Period, refreshRelated?: boolean) => void; refreshPeriod: () => void
}
export type DeloadPlanRoute = { page: 'detail'; routine: string } | { page: 'edit'; routine: string; version: string }
  | { page: 'schedule'; version: string; firstDate: string } | { page: 'create'; version: string }
  | { page: 'import'; version: string; routineId?: string } | null

export function DeloadPeriodPane({ period, today, tab, header, notice, serverActive, records, writable, writePending = false, inheritedLock,
  controls, exercises, activities, manufacturers, controller, generalSource, generalSchedule, recordsRevision, onRoutines, onStart, onRetryStart, onCancelStart, cancellingStart, action, startIssue, recentRecords,
  onOpen, onHistory, progress, onResume, onRefresh, route, setRoute, navigationKey, publishPeriod, refreshPeriod, swapVisible, bulkMode }: PaneProps) {
  const [confirmation, dialog] = useConfirmation()
  const [savedForm, setSavedForm] = useState<{ route: DeloadPlanRoute; version: string }>()
  const [openingImport, setOpeningImport] = useState(false)
  const [importReadIssue, setImportReadIssue] = useState<string>()
  const importRead = usePageRead(tab === 'routines' && !route && writable)
  const currentRoute = useRef(route)
  useLayoutEffect(() => {
    currentRoute.current = route
    return () => { currentRoute.current = null }
  }, [route])
  const performed = new Set(period.performedDates)
  const active = period.status === 'ACTIVE'
  const periodEligible = active && today >= period.startDate && today <= period.maximumEndDate && records.sessionsVerified
    && !controls.changeUncertain
  const periodWritable = periodEligible && writable
  const periodControlsAvailable = periodEligible && (writable || writePending)
  const busy = !!controls.busy || inheritedLock || openingImport
  const plans = period.plans.filter(plan => plan.deletedAt === null)
  const byDate = new Map(plans.map(plan => [plan.plannedDate, plan]))
  const todayPlan = byDate.get(today)
  const routineList = new Map(period.routines.map(routine => [routine.id, routine]))
  const routines = new Map(period.routines.map(routine => [routine.id, temporaryRoutine(period, routine)]))
  const summaries = Array.from(routines.values(), temporaryRoutineSummary)
  const visibleDates = deloadScheduleDates(period, today)
  const swapIdentity = swapVisible && tab === 'routines' && !route
    ? [period.userId, period.dataGeneration, period.id, visibleDates[0]].join(':') : null
  const swapRevision = swapIdentity && swapIdentity + ':' + period.version
  const liveSwap = useRef<string | null>(null)
  useLayoutEffect(() => {
    liveSwap.current = periodWritable && !inheritedLock ? swapRevision : null
  }, [inheritedLock, periodWritable, swapRevision])
  const week = new Set(visibleDates)
  const assignments = plans.flatMap(plan => week.has(plan.plannedDate) && plan.routineId
    ? [{ dayOfWeek: dayOfWeek(plan.plannedDate), routineId: plan.routineId }] : [])
  const target = route && 'routine' in route ? routineList.get(route.routine) : undefined
  const rememberList = useDetailReturn(route?.page === 'detail' ? route.routine : undefined, navigationKey, { restoreScroll: bulkMode?.active })
  const formSaved = savedForm?.route === route && savedForm.version === period.version
  const stale = !!route && 'version' in route && route.version !== period.version && !formSaved
  const issue = controls.issue && !['start', 'setting'].includes(controls.issue.action) ? controls.issue.text : null
  const periodName = shortDate(period.startDate) + ' ~ ' + shortDate(period.maximumEndDate)
  const periodPreset = [{ id: period.id, name: periodName, version: period.version, included: false,
    assignments: plans.flatMap(plan => plan.routineId ? [{ dayOfWeek: dayOfWeek(plan.plannedDate), routineId: plan.routineId }] : []) }]
  const root = () => setRoute(null, true)
  const back = () => navigateBack(root)
  const open = (routine: string, trigger?: HTMLButtonElement) => {
    rememberList(trigger)
    setRoute({ page: 'detail', routine })
  }
  const edit = (routine: string) => setRoute({ page: 'edit', routine, version: period.version })
  const openSchedule = () => setRoute({ page: 'schedule', version: period.version, firstDate: visibleDates[0] })
  const openImport = () => {
    if (busy || !periodWritable) return
    setOpeningImport(true)
    setImportReadIssue(undefined)
    controls.clearIssue()
    void importRead.read(signal => controls.api.current(period, signal), ({ period: latest }) => {
      if (!latest || latest.id !== period.id || latest.status !== 'ACTIVE' || latest.returnedToGeneral) {
        refreshPeriod()
        setImportReadIssue('디로딩 기간이 변경됐어요. 최신 일정을 확인해 주세요.')
        return
      }
      publishPeriod(latest, false)
      setRoute({ page: 'import', version: latest.version })
    }, error => {
      if (boundaryError(error)) controller.invalidateScope(error)
      else setImportReadIssue(deloadIssue(error, '디로딩 기간을 확인하지 못했어요.'))
    }).finally(() => setOpeningImport(false))
  }
  const lockedDate = (date: string) => date < today || performed.has(date) || !!serverActive
  const retention = (id: string) => {
    const routine = routineList.get(id)
    return routine && { retained: routine.retained, toggle: () => void controls.retain(period, id, !routine.retained) }
  }
  const deleteRoutine = (id: string) => {
    const routine = routineList.get(id)
    if (!routine || !periodWritable || busy) return
    void confirmation({ title: '루틴을 삭제할까요?', confirmLabel: '삭제', destructive: true,
      description: <p>{routine.content.label}의 아직 시작하지 않은 일정은 휴식으로 바뀌어요.</p>,
      onConfirm: async () => { if (await controls.remove(period, id)) root() } })
  }
  const message = <>
    {tab === 'routines' && !route && <DemoReadOnlyNotice>데모에서는 루틴을 변경할 수 없어요.</DemoReadOnlyNotice>}
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    {stale && controls.issue?.code !== 'DELOAD_PERIOD_VERSION_CONFLICT' && <StatusNotice error>기간이 변경됐어요. 이전 화면으로 돌아가 최신 계획을 다시 열어 주세요.</StatusNotice>}
    {controls.changeUncertain && !['complete', 'cancel'].includes(controls.changeUncertain) && <StatusNotice><span>계획 저장을 확인하지 못했어요</span>
      <NoticeButton icon loading={controls.busy === controls.changeUncertain} onClick={async () => {
        if (await controls.retryChange() && controls.changeUncertain === 'bulk-delete' && bulkMode?.active) bulkMode.exit()
      }}>다시 확인</NoticeButton>
    </StatusNotice>}
    {active && records.sessionFailed && <StatusNotice><span>수행 상태를 확인하지 못했어요</span>
      <NoticeButton icon onClick={records.retrySessions}>다시 확인</NoticeButton></StatusNotice>}
  </>

  if (route?.page === 'schedule') {
    // An open draft never changes which dates its slots refer to at midnight.
    const windowChanged = route.firstDate !== visibleDates[0]
    const dates = windowChanged ? deloadScheduleDates(period, route.firstDate) : visibleDates
    const slotAssignments = dates.flatMap((date, index) => {
      const plan = byDate.get(date)
      return plan ? [{ dayOfWeek: index + 1, routineId: lockedDate(date) ? plan.id : plan.routineId ?? plan.id }] : []
    })
    const historicalSummaries = plans.filter(plan => !plan.routineId || lockedDate(plan.plannedDate)).map(plan =>
      temporaryRoutineSummary(temporaryRoutine(period, { ...plan, content: plan.current })))
    return <section className={styles.page}>
      {message}{windowChanged && <StatusNotice>편집할 기간이 바뀌었어요. 루틴 탭으로 돌아가 일정을 다시 열어 주세요.</StatusNotice>}
      <ScheduleEditor key={route.version} state={{ assignments: slotAssignments }}
        routines={summaries} lockedSummaries={historicalSummaries} busy={busy}
        readOnly={windowChanged || stale || !periodWritable || !!serverActive} navigationKey={navigationKey} onCancel={root}
        datedSlots={dates.map((date, index) => ({
          slot: index + 1, label: weekdays[dayOfWeek(date) - 1] + '요일', locked: lockedDate(date),
        }))}
        onSave={next => {
          if (windowChanged || stale || busy || !periodWritable || serverActive) return Promise.resolve(false)
          const updates = dates.flatMap((date, index) => {
            const routineId = next.find(value => value.dayOfWeek === index + 1)?.routineId ?? null
            const previous = slotAssignments.find(value => value.dayOfWeek === index + 1)?.routineId ?? null
            return !lockedDate(date) && routineId !== previous ? [{ date, routineId }] : []
          })
          return updates.length ? controls.schedule(period, updates) : Promise.resolve(false)
        }} />
    </section>
  }
  if (route?.page === 'import') return <DeloadRoutineImport scope={period} source={generalSource}
    presets={generalSchedule?.presets} timeZone={generalSchedule?.timeZone ?? undefined}
    activePreset={generalSchedule?.presets.find(preset => preset.id === generalSchedule.activeId)}
    navigationKey={navigationKey} routineId={route.routineId} busy={busy} blocked={stale || !periodWritable} message={message}
    onInvalid={controller.invalidateScope} onBack={back} onDetail={routineId => setRoute({ ...route, routineId })}
    onBackToList={() => navigateBack(() => setRoute({ page: 'import', version: route.version }, true))}
    onImport={sourceRoutineIds => {
      if (busy || stale || !periodWritable) return
      void controls.createRoutine(period, { sourceRoutineIds }, () => {
        const current = currentRoute.current
        if (current?.page !== 'import' || current.version !== route.version || current.routineId) return
        // Publish the tab with the write response before returning to its existing History entry.
        root()
        back()
      })
    }} />
  if (route && 'routine' in route && !target) return <section className={styles.page}>
    <RecordSubpageHeader title="루틴 상세" onBack={back} backLabel="루틴 목록으로" />
    {message}<StatusNotice>현재 기간의 루틴을 찾지 못했어요.</StatusNotice>
  </section>
  if (route?.page === 'create' || route?.page === 'edit' && target) {
    const onSaved = (result: Period) => setSavedForm({ route, version: result.version })
    return <section className={styles.page}>
      {message}<RoutineForm key={target?.id ?? 'new'} routine={target ? temporaryRoutine(period, target) : null} temporarySaved={formSaved}
        generation={period.dataGeneration} exercises={exercises} activities={activities} manufacturers={manufacturers}
        recentApi={periodWritable ? generalSource.api : undefined} recentScope={period} recordsRevision={recordsRevision}
        busy={busy} managementBlocked={stale || !periodWritable} controller={controller} onClose={back}
        navigationKey={navigationKey} backLabel={target ? '루틴 상세로' : '루틴 목록으로'}
        temporarySave={content => !periodWritable || stale ? Promise.resolve(false)
          : target ? controls.edit(period, target.id, content, onSaved) : controls.createRoutine(period, content, onSaved)} />
    </section>
  }
  const detail = route?.page === 'detail' && target && <section className={styles.page}>
    {message}<RoutineDetail routine={temporaryRoutine(period, target)} exercises={exercises} activities={activities} manufacturers={manufacturers}
      onBack={back} backLabel="이전으로" onEdit={periodWritable && !bulkMode?.active ? () => edit(target.id) : undefined}
      managementBlocked={!periodWritable} managementPending={busy} memoActive={false}
      retention={periodWritable && !bulkMode?.active ? retention(target.id) : undefined}
      onDelete={periodWritable && !bulkMode?.active ? () => deleteRoutine(target.id) : undefined}
      temporary presets={periodPreset} />
  </section>

  if (tab === 'routines' || detail) return <>
    {tab === 'routines' && <section className={styles.page} aria-label="디로딩 루틴" hidden={!!detail}>
    {message}
    {importReadIssue && <StatusNotice error>{importReadIssue}</StatusNotice>}
    <RoutineCards temporary summaries={summaries} week={{ assignments, version: period.version }}
      datedSchedule={{ dates: visibleDates, byDate }} date={today} busy={busy || writePending}
      bulkDelete={bulkMode ? {
        ...bulkMode, available: periodControlsAvailable, pending: writePending, revision: period.version + ':' + visibleDates[0],
        submit: targets => controls.bulkDelete(period, targets),
      } : undefined}
      swap={!bulkMode?.active && swapIdentity && swapRevision ? {
        identity: swapIdentity, revision: swapRevision, enabled: periodWritable && !busy,
        submit: (from, to) => {
          if (!visibleDates.includes(from) || !visibleDates.includes(to) || liveSwap.current !== swapRevision) return Promise.resolve(false)
          return controls.swapSchedule(period, [
            { date: from, routineId: byDate.get(to)?.routineId ?? null },
            { date: to, routineId: byDate.get(from)?.routineId ?? null },
          ], () => navigator.onLine && liveSwap.current === swapRevision
            && deloadScheduleDates(period, dateInZone(new Date(), period.timeZone))[0] === visibleDates[0])
        },
      } : undefined}
      managementPending={busy || writePending} presetAssignments={id => <PresetMembership presets={periodPreset} routineId={id} hideUnassigned temporary />}
      onSelect={open} onNew={periodControlsAvailable && !bulkMode?.active ? () => setRoute({ page: 'create', version: period.version }) : undefined}
      schedule={periodControlsAvailable && !bulkMode?.active && <div className={commonUi.actionPair}>
        <Button className={commonUi.cardAction} disabled={!!serverActive} pending={busy || writePending} onClick={openSchedule}>주간 일정 편집</Button>
        <Button className={commonUi.cardAction} pending={busy || writePending} onClick={openImport}>일반 루틴 불러오기</Button>
      </div>}
      onEdit={edit} onDelete={deleteRoutine} retention={retention} canManage={() => periodControlsAvailable} />
    </section>}
    {detail}
    {dialog}
  </>

  const todaySnapshot = todayPlan && temporaryRoutine(period, {
    id: todayPlan.routineId ?? todayPlan.id, version: todayPlan.version,
    content: { ...todayPlan.current, tag: todayPlan.routineId ? routineList.get(todayPlan.routineId)?.content.tag : todayPlan.current.tag },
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
    headerActions={<>{notice}{message}{!serverActive && today >= addDays(period.recommendedEndDate, 2) &&
      <StatusNotice>권장 7일이 지났어요. 최대 기간이 끝나면 자동으로 완료돼요.</StatusNotice>}</>}
    active={serverActive} progress={progress}
    onResume={onResume} onRefresh={onRefresh} onOpen={onOpen} onHistory={onHistory}
    onNavigate={onRoutines} onOpenRoutine={open}
    onStart={async () => { if (todayPlan) onStart?.(todayPlan) }} onRetry={() => onRetryStart?.()} onCancelStart={onCancelStart} cancellingStart={cancellingStart}
    recentRows={recentRecords} recentFailed={records.sessionFailed}
    overview={records.homeWeek} weekFailed={records.homeWeekFailed}
    issue={startIssue ?? null} action={action} attempt={!!onRetryStart} busy={busy}
    localReady={!!onStart || !!onRetryStart} canStart={periodWritable && !todayLocked && !!onStart}
    data={{ summaries: homeSummaries, routines: homeRoutines, schedule: { assignments: homeAssignments, version: period.version } }}
    protectedView={!periodWritable || todayLocked && !serverActive}
    todayCompleted={performed.has(today)}
    selection={{ override: null, setOverride: selection => {
      if (!selection || !periodWritable || busy || todayLocked) return
      if (!todayStarted && selection.routineId === (todayPlan?.routineId ?? null)) return
      void controls.schedule(period, [{ date: today, routineId: selection.routineId }])
    } }}
    temporary={{ dates: visibleDates,
      choices: new Set(routines.keys()),
      showStart: !!todayPlan && !todayLocked && !todayStarted && !!onStart,
      restDescription: '오늘 배정된 루틴이 없어요.',
      calendar: date => {
        const plan = byDate.get(date)
        const routineId = plan?.routineId && routineList.has(plan.routineId) ? plan.routineId : undefined
        const assessed = records.homeWeek?.plannedDays.find(day => day.date === date)
        const historical = date < today ? assessed?.achievement.performedRoutine ?? assessed?.plan : null
        const state = showsDayResult(assessed, date, today) ? dayStatus(assessed, date, today)
          : plan ? { mark: '', label: '예정', kind: 'planned' } : { mark: '–', label: '휴식', kind: 'rest' }
        return { routineId: historical && historical.id !== plan?.id ? undefined : routineId,
          name: historical?.name ?? plan?.current.label, tag: historical ? historical.tag : plan?.current.tag, state }
      },
    }} />
}
