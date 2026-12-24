import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import type { AppTab } from '../../../src/app/types.ts'
import { changeScreenPath, observeNavigation, useScreenHistory } from '../../../src/app/navigation.ts'
import type { AccountTier } from '../../../src/features/auth/api.ts'
import { Dialog } from '../../../src/components/Dialog.tsx'
import { Button, Card } from '../../../src/components/ui.tsx'
import { useConfirmation } from '../../../src/components/useConfirmation.tsx'
import { SessionRecordCard } from '../../../src/features/history/RecordFeed.tsx'
import { HomePanel } from '../../../src/features/home/HomePanel.tsx'
import { RoutineImportSettings } from '../../../src/features/settings/RoutineFileSettings.tsx'
import type { Period, PerformedQuery, StatisticsApi } from '../../../src/features/statistics/api.ts'
import { PresetAssignmentEditor } from '../../../src/features/statistics/WeeklySchedulePanel.tsx'
import type { Assignment } from '../../../src/features/statistics/weekly-schedule.ts'
import { defaultRestAlerts } from '../../../src/features/workout-flow/rest-alerts.ts'
import { useWorkoutSummaryEntry } from '../../../src/features/workout-flow/useWorkoutSummaryEntry.ts'
import { useWorkoutMotion } from '../../../src/features/workout-flow/workoutMotion.ts'
import type { WorkoutApi } from '../../../src/features/workout-online/api.ts'
import { RoutineCreatedDialog } from '../../../src/features/workout-online/PresetControls.tsx'
import type { RoutineAssignmentOffer } from '../../../src/features/workout-online/PresetControls.tsx'
import { RoutineCards } from '../../../src/features/workout-online/RoutineCards.tsx'
import { RoutineDetail } from '../../../src/features/workout-online/RoutineDetail.tsx'
import { RoutineForm } from '../../../src/features/workout-online/RoutineForm.tsx'
import type { Routine } from '../../../src/features/workout-online/types.ts'
import { WorkoutRecordReview } from './WorkoutRecordReview.tsx'
import { WorkoutReview } from './WorkoutReview.tsx'
import { SettingsReview, settingsReviewRouteKey } from './SettingsReview.tsx'
import type { SettingsReviewView } from './SettingsReview.tsx'
import { exampleFileInput, prepareOnboarding } from './onboarding-actions.ts'
import { changeRemoteRecord, exampleFile, exampleRecord, importRoutines, initialOnboardingData, performed, workoutReads } from './onboarding-data.ts'
import { onboardingGroups, onboardingScenarios } from './onboarding-scenarios.ts'
import { SpotlightHome } from './SpotlightHome.tsx'
import { SpotlightReveal } from './SpotlightGuide.tsx'
import { guideCases, guideSteps } from './spotlight.ts'
import type { GuideCase, Step } from './spotlight.ts'
import type { OnboardingScenario, Screen } from './onboarding-scenarios.ts'
import { reviewTiers } from './preview-tier.ts'
import { mockScheduleWrite, unassignRoutine } from './preset-mock.ts'
import { mockSaveRoutine } from './routine-mock.ts'
import { activities, exercises, manufacturers, routineSummary, scope } from './routine-samples.ts'
import { useRestAudio } from './useRestAudio.ts'
import { captureReview, startReview } from './workout-model.ts'
import type { ReviewRecord, ReviewSession } from './workout-model.ts'
import { reviewResumeProgress } from './workout-resume-progress.ts'
import styles from './OnboardingPreview.module.css'
import '../../../src/features/workout-online/online.css'

const title = '첫 운동 및 홈 상태'
const actions = {
  fill: '예시 루틴 입력', single: '단일 루틴 예시 파일 선택', multiple: '복수 루틴 예시 파일 선택',
  save: '대기 중인 조회 응답 반영', week: '주간 조회 응답 반영', finish: '다른 기기 운동 종료 반영', correct: '다른 기기 기록 정정 반영',
  delete: '다른 기기 기록 삭제 반영', addRecord: '같은 날 다른 유효 운동 추가',
}
type ToolAction = keyof typeof actions

function scenarioUrl(id?: string) {
  const url = new URL(location.href)
  url.searchParams.set('fixture', 'onboarding')
  if (id) url.searchParams.set('scenario', id)
  else url.searchParams.delete('scenario')
  return url
}

function readScenario() {
  return new URLSearchParams(location.search).get('scenario')
}

export default function OnboardingPreview({ tier, onTier, description, spotlight }: { tier: AccountTier; onTier: (tier: AccountTier) => void; description: string; spotlight: boolean }) {
  const [requested, setRequested] = useState(readScenario)
  const locationScenario = useRef(requested)
  const [selected, setSelected] = useState(requested)
  const [generation, setGeneration] = useState(0)
  const [replay, setReplay] = useState(false)
  const scenarios = spotlight ? guideCases : onboardingScenarios
  const current = scenarios.find(scenario => scenario.id === requested)
  const index = current ? scenarios.indexOf(current) : -1
  const visit = useCallback((id: string | null) => {
    locationScenario.current = id
    if (id) setSelected(id)
    setRequested(id)
    setReplay(false)
    setGeneration(value => value + 1)
    window.scrollTo(0, 0)
  }, [])
  useEffect(() => {
    return observeNavigation(() => {
      const id = readScenario()
      if (locationScenario.current !== id) visit(id)
    })
  }, [visit])

  const navigate = (id?: string) => changeScreenPath(spotlight ? `?fixture=spotlight${id ? '&scenario=' + id : ''}` : scenarioUrl(id).href)
  const follow = (event: MouseEvent<HTMLAnchorElement>, id?: string) => {
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    navigate(id)
  }
  const reset = (motion: boolean) => {
    setReplay(motion)
    setGeneration(value => value + 1)
    window.scrollTo(0, 0)
  }
  const tierButtons = <div role="group" aria-label="검수 계정 등급" className={styles.tiers}>
    {reviewTiers.map(value => <Button key={value} aria-pressed={tier === value} onClick={() => onTier(value)}>{value}</Button>)}
  </div>
  if (spotlight && !current) return <AppShell authenticated focused tab="home" onNavigate={() => {}}>
    <section className={styles.catalog}>
      <a href="?">공통 UI Preview</a>
      <h1>첫 운동 스팟라이트 가이드</h1>
      <p>FREE 회원의 첫 홈에서 시작합니다. 가장자리의 검수 버튼으로 단계를 다시 보거나 가이드를 숨길 수 있어요.</p>
      <nav aria-label="가이드 검수 목록"><ul>{guideCases.map(item => <li key={item.id}>
        <a href={`?fixture=spotlight&scenario=${item.id}`} onClick={event => follow(event, item.id)}>
          <span>{item.number}</span> {item.title}
        </a>
      </li>)}</ul></nav>
      <a href="?fixture=onboarding">{title}</a>
    </section>
  </AppShell>
  if (!current) return <AppShell authenticated focused tab="home" onNavigate={() => {}}>
    <section className={styles.catalog} aria-label={title}>
      <a href={`/common-ui-preview.html?tier=${tier}`}>공통 UI Preview</a>
      <h1>{title}</h1><p>{description}</p>
      <a href="?fixture=spotlight">첫 운동 스팟라이트 가이드</a>
      {tierButtons}
      {requested && <p role="status">해당 시나리오를 찾지 못했어요. 아래 목록에서 선택해 주세요.</p>}
      <nav aria-label="시나리오 목록">
        {onboardingGroups.map(group => <details key={group.number} open={selected ? group.scenarios.some(item => item.id === selected) : group.number === '01'}>
          <summary>{group.number}. {group.title}</summary>
          <ul>{group.scenarios.map(item => <li key={item.id}>
            <a href={scenarioUrl(item.id).href} onClick={event => follow(event, item.id)} aria-current={selected === item.id ? 'true' : undefined}>
              <span>{item.number}</span> {item.title}
            </a>
          </li>)}</ul>
        </details>)}
      </nav>
    </section>
  </AppShell>
  return <OnboardingExperience key={`${current.id}:${generation}`} scenario={current} replay={replay}
    guide={spotlight ? guideCases[index] : undefined} tierButtons={spotlight ? null : tierButtons} reset={reset}
    next={scenarios[index + 1] && (() => navigate(scenarios[index + 1].id))}
    previous={scenarios[index - 1] && (() => navigate(scenarios[index - 1].id))} list={() => navigate()} />
}

function ReviewTools({ scenario, reset, list, previous, next, available, onAction, tierButtons, guide }: {
  scenario: OnboardingScenario; reset: (motion: boolean) => void; list: () => void; previous?: () => void; next?: () => void
  available: ToolAction[]; onAction: (action: ToolAction) => void; tierButtons: ReactNode
  guide?: { step: Step | null; hidden: boolean; show: (step: Step) => void; toggle: () => void }
}) {
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [copy, setCopy] = useState<'none' | 'copied' | 'manual'>('none')
  const afterClose = useRef<(() => void) | null>(null)
  const dismiss = useCallback(() => {
    const action = afterClose.current
    afterClose.current = null
    action?.()
  }, [])
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.altKey && event.shiftKey && event.code === 'KeyP') {
        event.preventDefault(); setHidden(false); setOpen(value => !value)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const run = (action: () => void) => { afterClose.current = action; setOpen(false) }
  const address = guide ? new URL('?fixture=spotlight&scenario=' + scenario.id, location.href).href : location.href
  return <>
    <button className={styles.handle} data-guide={!!guide || undefined} data-compact={hidden || undefined} type="button" aria-keyshortcuts="Alt+Shift+P"
      aria-label={hidden ? '검수 도구 다시 표시' : '검수 도구 열기'} title="검수 도구 (Alt+Shift+P)"
      onClick={() => { setHidden(false); setOpen(true) }}><span>{hidden ? '‹' : '검수'}</span></button>
    {open && <Dialog title="Preview 검수 도구" onClose={() => setOpen(false)} onDismissed={dismiss}>
      <p><strong>{scenario.number} {scenario.title}</strong></p>
      {scenario.note && <p>{scenario.note}</p>}
      {tierButtons}
      <div className={styles.tools}>
        <Button onClick={() => run(list)}>시나리오 목록</Button>
        {guide ? <>
          <Button onClick={() => run(() => guide.show(1))}>처음부터 다시 보기</Button>
          {guideSteps.map(item => <Button key={item.step} onClick={() => run(() => guide.show(item.step))}>{item.label}</Button>)}
          <Button onClick={() => run(() => guide.show(guide.step ?? 1))}>현재 단계 다시 보기</Button>
          <Button onClick={() => run(() => guide.show(guide.step ?? 1))}>애니메이션 다시 재생</Button>
          <Button onClick={() => run(guide.toggle)}>{guide.step && !guide.hidden ? '가이드 숨기기' : '가이드 표시'}</Button>
          <Button onClick={() => run(() => reset(false))}>초기 상태로 복원</Button>
          <a href="?fixture=onboarding&scenario=empty-home-settled">기존 홈 화면과 비교</a>
        </> : <>
          <Button disabled={!previous} onClick={() => previous && run(previous)}>이전 단계</Button>
          <Button disabled={!next} onClick={() => next && run(next)}>다음 단계</Button>
          <Button onClick={() => run(() => reset(false))}>현재 단계 다시 보기</Button>
          <Button onClick={() => run(() => reset(false))}>초기 상태로 복원</Button>
          <Button onClick={() => run(() => reset(true))}>애니메이션 다시 재생</Button>
          <a href="?fixture=spotlight">첫 운동 스팟라이트 가이드</a>
        </>}
        {available.map(action => <Button key={action} onClick={() => run(() => onAction(action))}>{actions[action]}</Button>)}
        <Button onClick={async () => {
          try { await navigator.clipboard.writeText(address); setCopy('copied') }
          catch { setCopy('manual') }
        }}>현재 시나리오 주소 복사</Button>
        <Button onClick={() => { setOpen(false); setHidden(true) }}>검수 도구 숨기기</Button>
      </div>
      {copy === 'copied' && <p role="status">주소를 복사했어요.</p>}
      {copy === 'manual' && <input aria-label="현재 시나리오 주소" value={address} readOnly onFocus={event => event.currentTarget.select()} />}
    </Dialog>}
  </>
}

function OnboardingExperience({ scenario, replay, guide, ...tools }: {
  guide?: GuideCase
  scenario: OnboardingScenario; replay: boolean; reset: (motion: boolean) => void; list: () => void
  previous?: () => void; next?: () => void; tierButtons: ReactNode
}) {
  const root = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(guide?.step ?? null)
  const [exitCase, setExitCase] = useState<string>()
  const [returnReady, setReturnReady] = useState(false)
  const [reveal, setReveal] = useState(false)
  useLayoutEffect(() => {
    if (!exitCase) return
    window.scrollTo(0, 0)
    root.current?.querySelector<HTMLElement>('[data-home-setup-target="create"]')?.focus({ preventScroll: true })
  }, [exitCase])
  const [hidden, setHidden] = useState(false)
  const [run, setRun] = useState(0)
  const [data, setData] = useState(() => initialOnboardingData(scenario))
  const [remoteTarget] = useState(() => scenario.remote === 'record-change' ? data.records[0].session.id : null)
  const [screen, setScreen] = useState<Screen>(scenario.screen ?? 'home')
  const settingsRoute = useScreenHistory<SettingsReviewView>(settingsReviewRouteKey, null)
  const [fault, setFault] = useState(scenario.fault)
  const [registered, setRegistered] = useState<string | undefined>(scenario.registered ? 'initial-registration' : undefined)
  const [offer, setOffer] = useState<RoutineAssignmentOffer | null>(() => scenario.offer ? {
    id: data.routines[0].id, name: data.routines[0].name, presetId: data.schedule.activeId, presetName: data.schedule.presets[0].name,
  } : null)
  const [visit, setVisit] = useState(0)
  const [recordsRevision, setRecordsRevision] = useState(0)
  const [preparingHome, setPreparingHome] = useState(false)
  const homeReady = useRef<(() => void) | null>(null)
  const [ready, setReady] = useState(!scenario.action && !scenario.retry)
  const [setupIssue, setSetupIssue] = useState('')
  const [editing, setEditing] = useState<Routine | null>(null)
  const [scheduleId, setScheduleId] = useState(data.schedule.activeId)
  const [priority, setPriority] = useState(scenario.registered ? data.routines[0]?.id : undefined)
  const savedRoutine = useRef<Routine | null>(null)
  const [createOrigin, setCreateOrigin] = useState<AppTab>('home')
  const [held, setHeld] = useState(scenario.action === 'saving')
  const heldWrite = useRef<(() => void) | null>(null)
  const [confirmation, confirmDialog] = useConfirmation()
  const reads = useMemo(() => workoutReads(data), [data])
  // The acknowledged routine exists on the server even while Home still has its older list.
  const routinesStale = fault === 'create-failed' || fault === 'import-failed'
  const summaries = useMemo(() => routinesStale ? [] : data.routines.map(routineSummary), [data.routines, routinesStale])
  const [workout, setWorkout] = useState<ReviewSession | null>(() => {
    if (!scenario.workout) return null
    const now = Date.now()
    const started = startReview(data.routines[0], false, now - 120000, [])
    if (scenario.workout === 'performed') return performed(started, now - 60000, 1)
    return scenario.workout === 'performing' ? { ...started, warmup: false } : started
  })
  const [opened, setOpened] = useState<ReviewRecord | null>(scenario.screen === 'summary' ? data.records[0] : null)
  const [recordOrigin, setRecordOrigin] = useState<'home' | 'history' | null>(null)
  const [lastFinish, setLastFinish] = useState<string>()
  const summaryContent = useRef<HTMLDivElement>(null)
  const { markSummaryEntry, takeInitialScroll } = useWorkoutSummaryEntry(opened?.session.id)
  useWorkoutMotion(summaryContent, screen === 'summary' ? opened?.session.id ?? null : null, '[data-workout-summary-arrival]', 'arrival')
  const audio = useRestAudio(defaultRestAlerts.sound || defaultRestAlerts.middle, defaultRestAlerts.volume)
  const [hiddenAdvice, setHiddenAdvice] = useState<ReadonlySet<string>>(() => new Set())
  const [remoteApplied, setRemoteApplied] = useState(false)
  const [extraRecordAdded, setExtraRecordAdded] = useState(false)
  const [refreshDelayReleased, setRefreshDelayReleased] = useState(false)
  const readDelay = fault === 'week-delay' && !refreshDelayReleased
  const hasWrite = !!workout
  const tab: AppTab = screen === 'routines' || screen === 'detail' ? 'routines' : screen === 'history' || screen === 'summary' ? 'history' : screen === 'settings' ? 'settings' : 'home'

  const go = (destination: Screen) => {
    if (destination === 'home') setVisit(value => value + 1)
    setScreen(destination)
    window.scrollTo(0, 0)
  }
  const clearFault = useCallback(() => { setFault(undefined); setVisit(value => value + 1) }, [])
  const prepareHome = () => new Promise<void>(resolve => {
    homeReady.current = resolve
    setPreparingHome(true)
    setVisit(value => value + 1)
  })
  const finishHomeRead = useCallback((ready: boolean) => {
    if (guide) setReturnReady(ready)
    if (ready) { const resolve = homeReady.current; homeReady.current = null; resolve?.() }
  }, [guide])
  const attachFile = useCallback((mode: 'single' | 'multiple' | 'bad-file') => {
    if (root.current) exampleFileInput(root.current, exampleFile(mode, data.publishedAssignments.length > 0 && data.routines.length === 0))
  }, [data.publishedAssignments.length, data.routines.length])
  useEffect(() => {
    if (!root.current || !scenario.action && !scenario.retry) return
    const abort = new AbortController()
    void prepareOnboarding(root.current, scenario, data.today, abort.signal, attachFile).then(() => setReady(true), error => {
      if (!abort.signal.aborted) { setSetupIssue(error.message); setReady(true) }
    })
    return () => abort.abort()
    // These actions prepare the initial fixture once. Interactive updates must not repeat them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario])
  useEffect(() => () => { heldWrite.current?.(); homeReady.current?.() }, [])

  const api = useMemo(() => ({
    routine: async (_scope: unknown, id: string) => {
      const routine = data.routines.find(item => item.id === id)
      if (!routine) throw Error('검수 루틴을 찾지 못했어요.')
      return routine
    },
    closed: async () => {
      if (fault === 'recent-failed') throw Error('최근 기록 조회 실패')
      return { sessions: reads.recent }
    },
  }) as unknown as WorkoutApi, [data.routines, fault, reads.recent])
  const statistics = useMemo(() => ({
    overview: async (_scope: unknown, period: Period, signal: AbortSignal) => {
      if (fault === 'week-failed') throw Error('주간 조회 실패')
      if (readDelay) await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
      return reads.statistics.overview(period)
    },
    performedExercises: async (_scope: unknown, query: PerformedQuery) => {
      if (fault === 'today-failed') throw Error('오늘 운동 기록 조회 실패')
      return { ...scope, range: query.period ?? { fromDate: null, toDateExclusive: null },
        items: reads.statistics.performed(query.period, query.q ?? '', 'ALL').slice(0, query.limit), nextCursor: null }
    },
  }) as unknown as StatisticsApi, [fault, readDelay, reads])

  const started = useMemo(() => workout ? { id: workout.id, initialPlan: workout.initialPlan, workoutDate: data.today } as Parameters<typeof HomePanel>[0]['active'] : null, [data.today, workout])
  const recentFinish = lastFinish && reads.performedSessions.find(session => session.id === lastFinish)
  const preset = data.schedule.presets.find(item => item.id === scheduleId) ?? data.schedule.presets[0]
  const first = data.routines[0]
  const openCreate = (origin: AppTab) => { setEditing(null); setCreateOrigin(origin); go('create') }
  const openSchedule = (id = data.schedule.activeId, routine?: string) => { setScheduleId(id); setPriority(routine); setOffer(null); go('schedule') }
  const openRecord = (id: string) => {
    const record = data.records.find(item => item.session.id === id)
    if (record) { setOpened(record); setRecordOrigin(screen === 'history' ? 'history' : 'home'); go('summary') }
  }
  const navigate = (target: AppTab) => {
    if (screen === 'settings' && target !== 'settings' && settingsRoute[0]) settingsRoute[1](null, true)
    go(target)
  }
  const publishRoutine = (routine: Routine) => setData(previous => ({ ...previous, routines: [...previous.routines.filter(item => item.id !== routine.id), routine] }))
  const deleteRoutine = async (id: string) => {
    const target = data.routines.find(item => item.id === id)
    if (!target) return
    if (await confirmation({ title: '루틴을 삭제할까요?', confirmLabel: '삭제', destructive: true,
      description: <p>“{target.name}”의 주간 일정 배정이 모두 해제돼요.<br />기존 운동 기록은 유지돼요.</p>,
    })) {
      setData(previous => ({ ...previous, routines: previous.routines.filter(item => item.id !== id),
        schedule: { ...previous.schedule, ...unassignRoutine(previous.schedule, id) } }))
      setRegistered(undefined); go('home')
    }
  }
  const release = () => { setHeld(false); heldWrite.current?.(); heldWrite.current = null }
  const available: ToolAction[] = []
  if (screen === 'create' && !editing && !held) available.push('fill')
  if (screen === 'import') available.push('single', 'multiple')
  if (held) available.push('save')
  if (readDelay) available.push('week')
  if (!remoteApplied && first && scenario.remote === 'finish') available.push('finish')
  if (!remoteApplied && remoteTarget) {
    available.push('delete', 'correct')
    if (!extraRecordAdded) available.push('addRecord')
  }
  const refreshRecords = () => { setRecordsRevision(value => value + 1); setVisit(value => value + 1) }
  const runTool = (action: ToolAction) => {
    if (action === 'fill' && root.current) {
      void prepareOnboarding(root.current, { action: 'fill' }, data.today, AbortSignal.timeout(10000), attachFile).catch(error => setSetupIssue(error.message))
    }
    if (action === 'single' || action === 'multiple') attachFile(action)
    if (action === 'save') release()
    if (action === 'week') { setRefreshDelayReleased(true); setVisit(value => value + 1) }
    if ((action === 'finish' || action === 'addRecord') && first) {
      const record = exampleRecord(first, data.today, undefined, action === 'addRecord' ? '10' : '08')
      setData(previous => ({ ...previous, records: [record, ...previous.records] }))
      if (action === 'addRecord') setExtraRecordAdded(true)
      else setRemoteApplied(true)
      refreshRecords()
    }
    if ((action === 'delete' || action === 'correct') && remoteTarget) {
      setData(previous => ({ ...previous, records: changeRemoteRecord(previous.records, remoteTarget, action) }))
      setRemoteApplied(true)
      refreshRecords()
    }
  }
  const saveSchedule = async (assignments: Assignment[]) => {
    const old = data.schedule
    const version = String(Number(old.appliedVersion ?? '0') + 1)
    const updated = mockScheduleWrite(old, old.version, { type: 'assign', id: preset.id, version: preset.version, assignments }, false)
    const publishedAssignments = preset.id === old.activeId ? assignments : data.publishedAssignments
    setData(previous => ({ ...previous, schedule: { ...updated, appliedVersion: version, timeZone: old.timeZone },
      publishedAssignments, publishedRoutines: [...previous.publishedRoutines, ...previous.routines] }))
    await prepareHome()
    setPreparingHome(false)
    go('home')
    return true
  }
  const trainings = useMemo(() => ({ loading: false, canWrite: true, schedule: data.schedule, refresh: clearFault }) as Parameters<typeof HomePanel>[0]['training'],
    [clearFault, data.schedule])
  const show = (next: Step) => {
    if (screen !== 'home' || data.routines.length || data.records.length || workout || offer) {
      if (scenario.id === 'step-' + next) tools.reset(false)
      else changeScreenPath(`?fixture=spotlight&scenario=step-${next}`)
      return
    }
    setExitCase(undefined); setReveal(false); setStep(next); setHidden(false); setRun(value => value + 1)
    window.scrollTo(0, 0)
  }
  const start = async (routine: Routine) => { setWorkout(startReview(routine, false, Date.now(), reads.sessions)); go('workout') }
  return <div ref={root} className={ready ? undefined : styles.preparing} data-onboarding-scenario={scenario.id} data-onboarding-screen={screen} data-onboarding-ready={ready}>
    {!ready && <p className={styles.preparingStatus} role="status">검수 상태를 준비하고 있어요.</p>}
    <AppShell authenticated tab={tab} onNavigate={navigate} focused={screen !== tab} routineEditor={screen === 'create'}>
      {reveal && <SpotlightReveal />}
      {step && <SpotlightHome key={run} step={step} hidden={hidden} returnReady={returnReady} today={data.today} onStep={setStep}
        onCreate={() => { setStep(null); openCreate('home') }} onImport={() => { setStep(null); go('import') }}
        onStart={async routine => { setStep(null); publishRoutine(routine); await start(routine) }}
        onClose={result => {
          setReveal(step !== 1 && !hidden)
          setExitCase(result)
          setStep(null)
        }} />}
      <div hidden={screen !== 'home' || !!step}>
        <HomePanel scope={scope} routines={summaries} api={api} statistics={statistics} training={trainings} visible={screen === 'home' || screen === 'summary' || preparingHome}
          homeVisit={visit} visit={visit} refreshKey={String(visit)} localReady issue={null} busy={false} attempt={false}
          active={started} progress={workout ? reviewResumeProgress(workout) : undefined} recentSessionScope="GENERAL" recordsRevision={recordsRevision}
          startupHome={ready && (!scenario.settled || replay)} routinesStale={routinesStale}
          scheduleRecheck={fault === 'schedule-failed' ? 'failed' : undefined}
          onNavigationReady={finishHomeRead} onRefreshRoutines={clearFault} recentFinish={recentFinish ? { id: recentFinish.id, routineId: recentFinish.initialPlan.routineId,
            workoutDate: recentFinish.workoutDate, performed: true, recordsRevision } : undefined}
          regularSetup={{ registered, blocked: hasWrite || !!offer || screen !== 'home', pending: false, create: () => openCreate('home'),
            importFile: () => go('import'), schedule: () => openSchedule() }}
          onStart={start}
          onResume={() => go('workout')} onRetry={clearFault} onNavigate={navigate} onOpen={openRecord} onInvalid={() => {}}
          onOpenRoutine={id => { setEditing(data.routines.find(routine => routine.id === id) ?? null); go('detail') }} />
      </div>
      {screen === 'routines' && <RoutineCards summaries={summaries} busy={false} week={preset}
        onNew={() => openCreate('routines')} onSelect={id => { setEditing(data.routines.find(routine => routine.id === id) ?? null); go('detail') }}
        onEdit={id => { setEditing(data.routines.find(routine => routine.id === id) ?? null); setCreateOrigin('routines'); go('create') }} onDelete={id => void deleteRoutine(id)}
        schedule={<Button onClick={() => openSchedule()}>주간 일정 편집</Button>} />}
      {screen === 'detail' && editing && <RoutineDetail routine={editing} exercises={exercises} activities={activities} manufacturers={manufacturers}
        presets={data.schedule.presets} managementBlocked={hasWrite} onBack={() => go('routines')}
        onEdit={() => { setCreateOrigin('routines'); go('create') }} onDelete={() => void deleteRoutine(editing.id)} />}
      {screen === 'create' && <RoutineForm routine={editing} generation={scope.dataGeneration} exercises={exercises} manufacturers={manufacturers} activities={activities}
        busy={false} homeCreation={createOrigin === 'home'} backLabel={createOrigin === 'home' ? '홈으로' : undefined}
        controller={{ saveRoutine: async (body, id) => {
          const saved = mockSaveRoutine(body, data.routines.find(item => item.id === id))
          if (held && fault !== 'create-delay') await new Promise<void>(resolve => { heldWrite.current = resolve })
          savedRoutine.current = saved
          return true
        }, removedRoutine: async () => null, invalidateScope: () => {} }}
        onSaved={async (id, name, signal) => {
          if (fault === 'create-delay' && held) await new Promise<void>(resolve => { heldWrite.current = resolve })
          if (signal.aborted) return false
          if (savedRoutine.current && createOrigin === 'home') {
            publishRoutine(savedRoutine.current); savedRoutine.current = null
            await prepareHome()
            if (signal.aborted) return false
          }
          if (!editing) { setRegistered(id); setOffer({ id, name, presetId: preset.id, presetName: preset.name }) }
          return true
        }} onClose={() => {
          if (savedRoutine.current) { publishRoutine(savedRoutine.current); savedRoutine.current = null }
          setPreparingHome(false)
          go(createOrigin === 'home' ? 'home' : 'routines')
        }} />}
      {screen === 'home' && <RoutineCreatedDialog offer={offer} presets={data.schedule.presets} open={!!offer}
        blocked={!data.schedule.presets.some(item => item.id === offer?.presetId)} pending={false} scheduleOptional
        onDismiss={() => { setRegistered(offer?.id); setOffer(null) }} onAssign={(id, routine) => openSchedule(id, routine)} />}
      {screen === 'settings' && <SettingsReview route={settingsRoute} />}
      {screen === 'import' && <RoutineImportSettings fromHome generation={scope.dataGeneration} active ready busy={false} current={() => true}
        retryLoad={clearFault} onBack={() => go('home')} onGenerationChange={() => {}}
        importFile={async (body, _count, signal) => {
          signal.throwIfAborted()
          const incoming = importRoutines(body)
          setData(previous => ({ ...previous, routines: [...previous.routines, ...incoming] }))
          return { routineIds: incoming.map(item => item.id), memoStatus: 'NOT_INCLUDED', restoredMemoCount: 0, preservedMemoCount: 0 }
        }} refreshRoutines={async () => { if (fault === 'import-failed') { setFault('create-failed'); throw Error('목록 조회 실패') } else clearFault() }}
        onImported={result => setRegistered(result.routineIds.join(','))} />}
      {screen === 'schedule' && <PresetAssignmentEditor base={data.schedule} current={data.schedule} id={preset.id} priorityId={priority}
        routines={summaries} busy={preparingHome} savedReturning={preparingHome} readOnly={false} initialApply={!data.schedule.appliedVersion} backLabel="홈으로"
        onSelect={setScheduleId} onReload={clearFault} onSave={saveSchedule} onClose={() => go('home')} />}
      {screen === 'workout' && workout && <WorkoutReview session={workout} onChange={setWorkout} history={reads.sessions} records={data.records} showReviewNote={false}
        alerts={defaultRestAlerts} shortRest={false} audio={audio} hiddenRecommendations={hiddenAdvice}
        onDismissRecommendation={id => setHiddenAdvice(previous => new Set(previous).add(id))} onHome={() => go('home')}
        onEnd={endedAt => {
          const record = captureReview(workout, endedAt, data.today)
          markSummaryEntry(workout.id)
          setOpened(record); setRecordOrigin(null); setLastFinish(workout.id); setWorkout(null); setRecordsRevision(value => value + 1)
          setData(previous => ({ ...previous, records: [record, ...previous.records] })); go('summary')
        }} />}
      {screen === 'summary' && opened && <div ref={summaryContent}>
        <WorkoutRecordReview record={opened} detail={!!recordOrigin} onBack={() => go(recordOrigin ?? 'home')}
          backLabel={recordOrigin === 'history' ? '기록으로' : '홈으로'} takeInitialScroll={takeInitialScroll} />
      </div>}
      {screen === 'history' && <Card aria-label="최근 운동 기록">{reads.recent.map(row => <SessionRecordCard key={row.id} row={row} onOpen={openRecord} />)}</Card>}
      {confirmDialog}
      {setupIssue && <p role="alert" data-onboarding-error className={styles.fixtureIssue}>{setupIssue}</p>}
      <ReviewTools scenario={guideCases.find(item => item.id === (step ? 'step-' + step : exitCase)) ?? scenario}
        available={available} onAction={runTool} {...tools}
        guide={guide && { step, hidden, show, toggle: () => step ? setHidden(!hidden) : show(guide.step ?? 1) }} />
    </AppShell>
  </div>
}
