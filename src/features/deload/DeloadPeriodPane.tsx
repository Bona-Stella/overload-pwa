import { useEffect, useState } from 'react'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { useScreenHistory, navigateBack } from '../../app/navigation.ts'
import { Button, Card, Field, StatusNotice } from '../../components/ui.tsx'
import { ConnectedDropdown } from '../../components/common-ui/ConnectedDropdown.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { ActionMenu } from '../../components/common-ui/ActionMenu.tsx'
import { iconGlyphs } from '../../components/icons/glyphs.ts'
import { HomeHeader, RoutinePlan } from '../home/HomePanel.tsx'
import { dayOfWeek, weekdays, weekDates } from '../home/model.ts'
import { boundaryError } from '../home/load.ts'
import { RoutineDetail } from '../workout-online/RoutineDetail.tsx'
import { RoutineForm } from '../workout-online/RoutineForm.tsx'
import type { WorkoutOnlineController } from '../workout-online/controller.ts'
import type { CardioActivity, Manufacturer, Session, StandardExercise } from '../workout-online/types.ts'
import type { Choice, Period, SavedPlan } from './api.ts'
import { DeloadChoices } from './DeloadDetail.tsx'
import { datesBetween, methodChoices, methodLabel, shortDate, temporaryRoutine } from './presentation.ts'
import type { DeloadControls } from './useDeloadControls.ts'
import styles from './Deload.module.css'
import home from '../home/Home.module.css'
import type { ReactNode } from 'react'

type PaneProps = {
  period: Period; today: string; tab: 'home' | 'routines'; header: ReactNode; serverActive: Session | null;
  revision: string; writable: boolean; controls: DeloadControls; inheritedLock: boolean
  exercises: StandardExercise[]; activities: CardioActivity[]; manufacturers: Manufacturer[]; controller: WorkoutOnlineController;
  onRoutines: () => void
}
type Route = { page: 'detail'; plan: string } | { page: 'edit' | 'move'; plan: string; version: string }
  | { page: 'method'; version: string } | null
export function DeloadPeriodPane({ period, today, tab, header, serverActive, revision, writable, inheritedLock,
  controls, exercises, activities, manufacturers, controller, onRoutines }: PaneProps) {
  const [route, setRoute] = useScreenHistory<Route>('deload-plan:' + period.userId + ':' + period.dataGeneration + ':' + period.id, null)
  const [sessionRead, setSessionRead] = useState<{ key: string; sessions?: Session[] } | null>(null)
  const [retry, setRetry] = useState(0)
  const [confirmation, dialog] = useConfirmation()
  const [chosenDay, selectDay] = useState<string | null>(null)
  const serverKey = [period.id, period.version, revision, serverActive?.id, serverActive?.status, retry].join(':')
  const active = period.status === 'ACTIVE'
  const api = controls.api
  const { id, userId, dataGeneration } = period
  useEffect(() => {
    if (!active) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => api.sessions({ userId, dataGeneration }, id, signal)).then(result => {
      if (!abort.signal.aborted) setSessionRead({ key: serverKey, sessions: result.sessions })
    }, error => {
      if (abort.signal.aborted) return
      if (boundaryError(error)) controller.invalidateScope(error)
      setSessionRead({ key: serverKey })
    })
    return () => abort.abort()
  }, [active, api, userId, dataGeneration, id, serverKey, controller])
  const sessions = sessionRead?.key === serverKey ? sessionRead.sessions : undefined
  const frozen = new Set(sessions?.flatMap(session => session.deloadPlanId ? [session.deloadPlanId] : []))
  if (serverActive?.deloadPlanId) frozen.add(serverActive.deloadPlanId)
  const periodWritable = active && writable && today >= period.startDate && today <= period.maximumEndDate && !!sessions
    && !controls.changeUncertain
  const busy = !!controls.busy || inheritedLock
  const editable = (plan: SavedPlan) => periodWritable && !frozen.has(plan.id)
  const plans = period.plans.filter(plan => plan.deletedAt === null).sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))
  const todayPlan = plans.find(plan => plan.plannedDate === today)
  const todayOptions = plans.filter(plan => plan.id !== todayPlan?.id && editable(plan))
  const target = route && 'plan' in route ? plans.find(plan => plan.id === route.plan) : undefined
  const stale = !!route && 'version' in route && route.version !== period.version
  const canChangeMethod = periodWritable && !serverActive && !period.hasActivity && !sessions?.length
  const issue = controls.issue && !['start', 'setting'].includes(controls.issue.action) ? controls.issue.text : null
  const root = () => setRoute(null, true)
  const back = () => navigateBack(root)
  const open = (plan: SavedPlan) => setRoute({ page: 'detail', plan: plan.id })
  const deletePlan = async (plan: SavedPlan) => {
    if (!editable(plan) || busy) return
    await confirmation({ title: '임시 루틴을 삭제할까요?', confirmLabel: '삭제', destructive: true,
      description: <p>{plan.current.label} · {shortDate(plan.plannedDate)} 일정이 휴식으로 바뀝니다.</p>,
      onConfirm: async () => { if (await controls.remove(period, plan.id)) root() } })
  }
  const message = <>
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    {stale && <StatusNotice error>기간이 변경됐어요. 이전 화면으로 돌아가 최신 계획을 다시 열어 주세요.</StatusNotice>}
    {controls.changeUncertain && <StatusNotice>임시 계획 저장 결과를 확인하지 못했어요.
      <Button loading={controls.busy === controls.changeUncertain} onClick={() => void controls.retryChange()}>저장 결과 확인</Button>
    </StatusNotice>}
    {active && sessionRead?.key === serverKey && !sessions && <StatusNotice>임시 루틴의 수행 상태를 확인하지 못했어요.
      <Button onClick={() => setRetry(value => value + 1)}>다시 확인</Button></StatusNotice>}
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
      managementBlocked={!editable(target)} managementPending={busy} showSchedule={false} memoActive={false} />
    {editable(target) && <div className="row">
      <Button pending={busy} onClick={() => setRoute({ page: 'move', plan: target.id, version: period.version })}>날짜 변경</Button>
      <ActionMenu label="임시 루틴 메뉴" icon={iconGlyphs.moreVertical}
        actions={[{ label: '삭제', danger: true, disabled: busy, run: () => void deletePlan(target) }]} />
    </div>}
    {dialog}
  </section>

  if (tab === 'routines') return <section className={styles.page} aria-label="디로딩 임시 루틴">
    <h1>디로딩 임시 루틴</h1>
    {message}
    {!plans.length && <Card><p>편성된 임시 루틴이 없어요.</p></Card>}
    {plans.map(plan => <Card key={plan.id} className={styles.listCard}>
      <div><h2>{plan.current.label}</h2><p className="muted small">{shortDate(plan.plannedDate)} · 웨이트 {plan.current.weights.length} · 유산소 {plan.current.cardio.length}{frozen.has(plan.id) ? ' · 수행 회차 연결됨' : ''}</p></div>
      <Button compact pending={busy} onClick={() => open(plan)}>상세</Button>
    </Card>)}
    {canChangeMethod && <Button pending={busy} onClick={() => setRoute({ page: 'method', version: period.version })}>방식 변경</Button>}
  </section>

  const selected = chosenDay && weekDates(today).includes(chosenDay) ? chosenDay : today
  const selectedPlan = plans.find(plan => plan.plannedDate === selected)
  return <section className={home.home} aria-label="디로딩 홈">
    <HomeHeader>{header}</HomeHeader>
    {message}
    <Card hero className={home.today} aria-label="오늘의 임시 루틴">
      <div className={home.kicker}><span>TODAY'S ROUTINE</span><time dateTime={today}>{shortDate(today)} {weekdays[dayOfWeek(today) - 1]}</time></div>
      <h2>{todayPlan?.current.label ?? '오늘은 쉬어가는 날'}</h2>
      {todayPlan && <RoutinePlan routine={temporaryRoutine(period, todayPlan)} />}
      {!todayPlan && <p className="muted small">{period.currentMethod === 'REST' ? '완전 휴식 기간입니다.' : '오늘 배정된 임시 루틴이 없어요.'}</p>}
    </Card>
    {todayPlan && todayOptions.length > 0 && editable(todayPlan) && period.currentMethod !== 'REST' &&
      <ConnectedDropdown label="오늘만 다른 임시 루틴 선택" disabled={busy}>{close =>
      <div className={styles.choices}>
        {todayOptions.map(plan => <Button key={plan.id} pending={busy} onClick={() => {
          if (busy) return
          close()
          void confirmation({ title: '두 일정의 날짜를 맞바꿀까요?', confirmLabel: '맞교환',
            description: <p>{plan.current.label} · {shortDate(plan.plannedDate)} → {shortDate(today)}</p>,
            onConfirm: async () => { await controls.move(period, plan.id, today, todayPlan.id) } })
        }}>{plan.current.label} · {shortDate(plan.plannedDate)}</Button>)}
      </div>}
    </ConnectedDropdown>}
    <Card className={home.week} aria-label="이번 주 디로딩 일정">
      <h2>이번 주 일정</h2>
      <div className={styles.week}>{weekDates(today).map((date, index) => {
        const plan = plans.find(x => x.plannedDate === date)
        const label = plan?.current.label ?? (date < period.startDate || date > period.maximumEndDate ? '기간 외' : date < today ? '경과' : '휴식')
        return <Button key={date} shape="control" className={styles.day} aria-current={date === today ? 'date' : undefined}
          aria-label={`${date} ${weekdays[index]} ${label}`} aria-pressed={selected === date} onClick={() => selectDay(date)}>
          <span>{weekdays[index]}</span><time dateTime={date}>{shortDate(date)}</time><small title={label}>{label}</small>
        </Button>
      })}</div>
      {selectedPlan && <Button compact pending={busy} onClick={() => open(selectedPlan)}>{selectedPlan.current.label} 상세</Button>}
    </Card>
    <Button onClick={onRoutines} pending={busy}>임시 루틴 목록</Button>
    {dialog}
  </section>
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
  const ready = options.some(x => x.available && x.method === choice.method && x.split === choice.split)
  const dates = datesBetween(today, period.recommendedEndDate)
  return <Card className="stack">
    <p>현재 · {methodLabel[period.currentMethod]}</p>
    <DeloadChoices options={options} choice={choice} dates={dates} disabled={!writable} pending={busy} setChoice={setChoice} />
    <Button variant="primary" loading={saving} pending={busy && !saving}
      disabled={!saving && (!writable || !ready || !choice.dates.every(date => dates.includes(date)))}
      onClick={() => void save(choice)}>방식 변경</Button>
  </Card>
}
