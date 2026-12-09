import { useState } from 'react'
import { navigateBack } from '../../app/navigation.ts'
import { Button, Card, Field, StatusNotice } from '../../components/ui.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { HomeView } from '../home/HomePanel.tsx'
import type { ActiveWorkoutProgress } from '../home/active-workout.ts'
import { addDays, dayOfWeek, weekdays, weekDates } from '../home/model.ts'
import { RoutineDetail } from '../workout-online/RoutineDetail.tsx'
import { RoutineForm } from '../workout-online/RoutineForm.tsx'
import { RoutineCards } from '../workout-online/RoutineCards.tsx'
import type { WorkoutOnlineController } from '../workout-online/controller.ts'
import type { CardioActivity, ClosedSummary, Manufacturer, Session, StandardExercise } from '../workout-online/types.ts'
import type { Choice, Period, SavedPlan } from './api.ts'
import { DeloadChoices } from './DeloadDetail.tsx'
import { DeloadOverdueNotice } from './DeloadLifecycle.tsx'
import { choiceReady, datesBetween, methodChoices, methodLabel, shortDate, temporaryRoutine, temporaryRoutineSummary } from './presentation.ts'
import type { DeloadControls } from './useDeloadControls.ts'
import type { DeloadRecordsState } from './useDeloadRecords.ts'
import styles from './Deload.module.css'
import type { ReactNode } from 'react'

type PaneProps = {
  period: Period; today: string; tab: 'home' | 'routines'; header: ReactNode; serverActive: Session | null;
  records: DeloadRecordsState; writable: boolean; controls: DeloadControls; inheritedLock: boolean
  exercises: StandardExercise[]; activities: CardioActivity[]; manufacturers: Manufacturer[]; controller: WorkoutOnlineController;
  onRoutines: () => void; onBackHome: () => void; onStart?: (plan: SavedPlan) => void; onRetryStart?: () => void; action?: 'start' | 'retry' | 'resume' | null
  startIssue?: string | null; recentRecords?: ClosedSummary[]; onOpen: (id: string) => void; onHistory: () => void
  progress?: ActiveWorkoutProgress; sharedWorkoutBusy: boolean; onResume: () => void; onRefresh: () => void
  route: DeloadPlanRoute; setRoute: (route: DeloadPlanRoute, replace?: boolean) => void
}
export type DeloadPlanRoute = { page: 'detail'; plan: string } | { page: 'edit' | 'move'; plan: string; version: string }
  | { page: 'method'; version: string } | null
export function DeloadPeriodPane({ period, today, tab, header, serverActive, records, writable, inheritedLock,
  controls, exercises, activities, manufacturers, controller, onRoutines, onBackHome, onStart, onRetryStart, action, startIssue, recentRecords,
  onOpen, onHistory, progress, sharedWorkoutBusy, onResume, onRefresh, route, setRoute }: PaneProps) {
  const [confirmation, dialog] = useConfirmation()
  const active = period.status === 'ACTIVE'
  const { sessions } = records
  const frozen = new Set(sessions?.flatMap(session => session.deloadPlanId ? [session.deloadPlanId] : []))
  if (serverActive?.deloadPlanId) frozen.add(serverActive.deloadPlanId)
  const periodWritable = active && writable && today >= period.startDate && today <= period.maximumEndDate && records.sessionsVerified
    && !controls.changeUncertain
  const busy = !!controls.busy || inheritedLock
  const editable = (plan: SavedPlan) => periodWritable && !frozen.has(plan.id)
  const plans = period.plans.filter(plan => plan.deletedAt === null).sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
  const todayPlan = plans.find(plan => plan.plannedDate === today)
  const todayOptions = plans.filter(plan => plan.id !== todayPlan?.id && editable(plan))
  const week = new Set(weekDates(today))
  const assignments = plans.filter(plan => week.has(plan.plannedDate)).map(plan => ({ dayOfWeek: dayOfWeek(plan.plannedDate), routineId: plan.id }))
  const routines = new Map(plans.map(plan => [plan.id, temporaryRoutine(period, plan)]))
  const summaries = Array.from(routines.values(), temporaryRoutineSummary)
  const target = route && 'plan' in route ? plans.find(plan => plan.id === route.plan) : undefined
  const stale = !!route && 'version' in route && route.version !== period.version
  const canChangeMethod = periodWritable && !serverActive && !period.hasActivity && !sessions?.length
  const issue = controls.issue && !['start', 'setting'].includes(controls.issue.action) ? controls.issue.text : null
  const root = () => setRoute(null, true)
  const back = () => navigateBack(root)
  const open = (plan: SavedPlan) => setRoute({ page: 'detail', plan: plan.id })
  const move = (id: string) => setRoute({ page: 'move', plan: id, version: period.version })
  const deletePlan = async (plan: SavedPlan) => {
    if (!editable(plan) || busy) return
    await confirmation({ title: '임시 루틴을 삭제할까요?', confirmLabel: '삭제', destructive: true,
      description: <p>{plan.current.label} · {shortDate(plan.plannedDate)} 일정이 휴식으로 바뀝니다.</p>,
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
  if (route && !target && route.page !== 'method') return <section className={styles.page}>
    <RecordSubpageHeader title="임시 루틴" onBack={back} backLabel="임시 루틴 목록으로" />
    {message}<StatusNotice>현재 기간의 임시 루틴을 찾지 못했어요.</StatusNotice>
  </section>
  if (route?.page === 'edit' && target) return <section className={styles.page}>
    {message}<RoutineForm key={target.id} routine={temporaryRoutine(period, target)} generation={period.dataGeneration} exercises={exercises}
      activities={activities} manufacturers={manufacturers} busy={inheritedLock} managementBlocked={stale || !editable(target)}
      controller={controller} onClose={back} backLabel="임시 루틴 상세로" temporarySave={content => controls.edit(period, target.id, content)} />
  </section>
  if (route?.page === 'move' && target) return <section className={styles.page}>
    <RecordSubpageHeader title="임시 루틴 날짜 변경" onBack={back} backDisabled={busy} backLabel="임시 루틴 상세로" />
    {message}<MovePlan key={target.id} plan={target} plans={plans} allowed={datesBetween(today, period.maximumEndDate)}
      editable={plan => !stale && editable(plan)} busy={busy} saving={controls.busy === 'move:' + target.id} save={async (date, swap) => {
        if (await controls.move(period, target.id, date, swap)) back()
      }} /></section>
  if (route?.page === 'method') return <section className={styles.page}>
    <RecordSubpageHeader title="디로딩 방식 변경" onBack={back} backDisabled={busy} backLabel="임시 루틴 목록으로" />
    {message}<ChangeMethod key={period.id} period={period} today={today} writable={!stale && canChangeMethod} busy={busy} saving={controls.busy === 'method'}
      save={async choice => { if (await controls.change(period, choice)) back() }} /></section>
  if (route?.page === 'detail' && target) return <section className={styles.page}>
    {message}<RoutineDetail routine={temporaryRoutine(period, target)} exercises={exercises} activities={activities} manufacturers={manufacturers}
      onBack={back} backLabel="이전으로" onEdit={editable(target) ? () => { if (!busy) setRoute({ page: 'edit', plan: target.id, version: period.version }) } : undefined}
      managementBlocked={!editable(target)} managementPending={busy} memoActive={false}
      onDelete={editable(target) ? () => void deletePlan(target) : undefined}
      temporaryPlan={{ date: target.plannedDate, onMove: editable(target) ? () => move(target.id) : undefined }} />
    {dialog}
  </section>

  if (tab === 'routines') return <section className={styles.page} aria-label="디로딩 임시 루틴">
    {message}
    <RoutineCards temporary summaries={summaries} week={{ assignments, version: period.version }} date={today} busy={busy}
      heading={<RecordSubpageHeader title="디로딩 임시 루틴" onBack={onBackHome} backLabel="디로딩 홈으로" />}
      onSelect={id => { const plan = plans.find(value => value.id === id); if (plan) open(plan) }}
      onEdit={id => setRoute({ page: 'edit', plan: id, version: period.version })} onMove={move}
      onDelete={id => { const plan = plans.find(value => value.id === id); if (plan) void deletePlan(plan) }}
      canManage={id => plans.some(plan => plan.id === id && editable(plan))}
      schedule={canChangeMethod && <button type="button" className="outline full action-pill" disabled={busy} data-button-pending={busy || undefined}
        onClick={() => setRoute({ page: 'method', version: period.version })}>방식 변경</button>} />
    {dialog}
  </section>

  return <><HomeView today={today} header={header}
    headerActions={<>{message}{active && !serverActive && today >= addDays(period.recommendedEndDate, 2) && <DeloadOverdueNotice />}
      <Button onClick={onRoutines}>임시 루틴 보기</Button></>}
    active={serverActive} progress={progress}
    sharedWorkoutBusy={sharedWorkoutBusy} onResume={onResume} onRefresh={onRefresh} onOpen={onOpen} onHistory={onHistory}
    onNavigate={onRoutines} onStart={async () => { if (todayPlan) onStart?.(todayPlan) }} onRetry={() => onRetryStart?.()}
    recentRows={recentRecords} recentFailed={records.sessionFailed}
    issue={startIssue ?? null} action={action} attempt={!!onRetryStart} busy={busy}
    localReady={!!onStart || !!onRetryStart} canStart={periodWritable && !!onStart}
    data={{ summaries, routines, schedule: { assignments, version: period.version } }}
    hideChooser={!todayPlan || !editable(todayPlan) || !todayOptions.length || period.currentMethod === 'REST'}
    selection={{ override: null, setOverride: selection => {
      const plan = todayOptions.find(option => option.id === selection?.routineId)
      if (busy || !todayPlan || !editable(todayPlan) || !plan) return
      void confirmation({ title: '두 일정의 날짜를 맞바꿀까요?', confirmLabel: '맞교환',
        description: <p>{plan.current.label} · {shortDate(plan.plannedDate)} → {shortDate(today)}</p>,
        onConfirm: async () => { await controls.move(period, plan.id, today, todayPlan.id) } })
    } }}
    temporary={{ choices: new Set(todayOptions.map(plan => plan.id)), showStart: !!todayPlan && !frozen.has(todayPlan.id) && !!onStart,
      restDescription: period.currentMethod === 'REST' ? '완전 휴식 기간입니다.' : '오늘 배정된 임시 루틴이 없어요.',
      openDay: date => { const plan = plans.find(value => value.plannedDate === date); if (plan) open(plan) },
      calendar: date => {
        const plan = plans.find(value => value.plannedDate === date)
        const mark = weekdays[dayOfWeek(date) - 1]
        if (!plan) return { state: date < period.startDate || date > period.maximumEndDate
          ? { mark, label: '기간 외', kind: 'unknown' } : { mark: '–', label: '휴식', kind: 'rest' } }
        return { name: plan.current.label, tag: routines.get(plan.id)?.tag, state: { mark,
          label: frozen.has(plan.id) ? '회차 연결됨' : date < today ? '경과' : '예정', kind: 'planned' } }
      },
    }} />{dialog}</>
}


function MovePlan({ plan, plans, allowed, editable, busy, saving, save }: {
  plan: SavedPlan; plans: SavedPlan[]; allowed: string[]; editable: (plan: SavedPlan) => boolean; busy: boolean; saving: boolean
  save: (date: string, swap: string | null) => Promise<void>
}) {
  const [date, setDate] = useState(plan.plannedDate)
  const target = plans.find(row => row.id !== plan.id && row.plannedDate === date)
  return <Card className="stack">
    <h2>{plan.current.label}</h2>
    <Field label="이동할 날짜"><select value={date} disabled={busy} onChange={event => setDate(event.target.value)}>
      {!allowed.includes(plan.plannedDate) && <option value={plan.plannedDate}>{shortDate(plan.plannedDate)} · 현재</option>}
      {allowed.map(day => {
        const resident = plans.find(row => row.id !== plan.id && row.plannedDate === day)
        return <option key={day} value={day} disabled={!!resident && !editable(resident)}>
          {shortDate(day)} {weekdays[dayOfWeek(day) - 1]}{resident ? ' · ' + resident.current.label : ''}
        </option>
      })}
    </select></Field>
    {target && <p>{target.current.label}과 날짜를 맞바꿉니다.</p>}
    <Button variant="primary" loading={saving} pending={busy && !saving}
      disabled={!saving && (!editable(plan) || !allowed.includes(date) || date === plan.plannedDate || !!target && !editable(target))}
      onClick={() => void save(date, target?.id ?? null)}>{target ? '날짜 맞교환' : '날짜 이동'}</Button>
  </Card>
}

function ChangeMethod({ period, today, writable, busy, saving, save }: {
  period: Period; today: string; writable: boolean; busy: boolean; saving: boolean; save: (choice: Choice) => Promise<void>
}) {
  const options = methodChoices(period, today)
  const [choice, setChoice] = useState<Choice>(() => {
    const current = options.find(x => x.method === period.currentMethod && x.split === period.currentSplit && x.available)
      ?? options.find(x => x.available)!
    return { method: current.method, split: current.split, dates: current.suggestedDates }
  })
  const dates = datesBetween(today, period.recommendedEndDate)
  return <Card className="stack">
    <p>현재 · {methodLabel[period.currentMethod]}</p>
    <DeloadChoices options={options} choice={choice} dates={dates} disabled={!writable} pending={busy} setChoice={setChoice} />
    <Button variant="primary" loading={saving} pending={busy && !saving}
      disabled={!saving && (!writable || !choiceReady(options, choice, dates))}
      onClick={() => void save(choice)}>방식 변경</Button>
  </Card>
}
