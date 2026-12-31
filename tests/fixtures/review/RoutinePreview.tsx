import {SearchExerciseDetails} from '../../../src/components/SearchExerciseDetails.tsx'
import { useReviewVideo } from './preview-video.ts'
import {catalogSamples} from './catalog-samples.ts'
import { CombinationMemoProvider } from '../../../src/features/workout-online/CombinationMemo.tsx'
import { reviewRecordSession } from './record-data.ts'
import { previewClosedSummary } from './closed-records.ts'
import { RecordPreview } from './RecordPreview.tsx'
import { useRecordScreen } from './record-screen.ts'
import { useScreenHistory, useNavigationGuard, navigateBack, navigateTabRoot, navigateToCurrentTabRoot } from '../../../src/app/navigation.ts'
import { useRecordDetailHistory } from '../../../src/features/history/useRecordDetailHistory.ts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import type { AppTab } from '../../../src/app/types.ts'
import { Dialog } from '../../../src/components/Dialog.tsx'
import { Button } from '../../../src/components/ui.tsx'
import { HomeView } from '../../../src/features/home/HomePanel.tsx'
import { HomeTrainingHeader } from '../../../src/features/home/HomeTrainingHeader.tsx'
import { activeCardio, activeWeights, dayOfWeek } from '../../../src/features/home/model.ts'
import { PresetAssignmentEditor } from '../../../src/features/statistics/WeeklySchedulePanel.tsx'
import { PresetHeader, PresetMembership, PresetNavigation, RoutineCreatedDialog } from '../../../src/features/workout-online/PresetControls.tsx'
import { usePresetMotion } from '../../../src/features/workout-online/usePresetMotion.ts'
import type { RoutineAssignmentOffer } from '../../../src/features/workout-online/PresetControls.tsx'
import { PresetOrderEditor } from '../../../src/features/workout-online/PresetOrderEditor.tsx'
import { RoutineCards } from '../../../src/features/workout-online/RoutineCards.tsx'
import { RoutineDetail } from '../../../src/features/workout-online/RoutineDetail.tsx'
import { RoutineForm } from '../../../src/features/workout-online/RoutineForm.tsx'
import type { Routine } from '../../../src/features/workout-online/types.ts'
import { defaultRestAlerts } from '../../../src/features/workout-flow/rest-alerts.ts'
import { newId } from '../../../src/id.ts'
import { changedSchedule, mockScheduleWrite, unassignRoutine } from './preset-mock.ts'
import type { ScheduleCommand } from './preset-mock.ts'
import { mockSaveRoutine } from './routine-mock.ts'
import { copyRequest, copyRoutine } from '../../../src/features/workout-online/routine-copy.ts'
import type { PlacedCopy, RoutineCopy } from '../../../src/features/workout-online/routine-copy.ts'
import { activities, exercises, manufacturers, recoveryRoutine, reviewHome, reviewSample, reviewToday, routineSummary, scenarios, scope } from './routine-samples.ts'
import type { ReviewData, Scenario } from './routine-samples.ts'
import { ReviewHeader } from './ReviewHeader.tsx'
import { useAutoStart, useCardioEstimate, useWeightGuide } from '../../../src/features/settings/convenience.ts'
import { reviewUserId, SettingsReview, settingsReviewRouteKey } from './SettingsReview.tsx'
import type { SettingsReviewView } from './SettingsReview.tsx'
import { defaultDeloadPolicy } from '../../../src/features/deload/policy.ts'
import { WorkoutReview } from './WorkoutReview.tsx'
import { WorkoutRecordReview } from './WorkoutRecordReview.tsx'
import { useSummaryEntry } from './useSummaryEntry.ts'
import { reviewResumeProgress } from './workout-resume-progress.ts'
import { useRestAudio } from './useRestAudio.ts'
import { captureReview, guideCombinationMemos, reviewCombinationMemos, startReview } from './workout-model.ts'
import type { ReviewRecord, ReviewSession } from './workout-model.ts'
import { completedReview, editedSession, workoutSample, workoutScenarios } from './workout-samples.ts'
import type { WorkoutScenario } from './workout-samples.ts'
import styles from './Review.module.css'
import './preview-tools.css'
import '../../../src/features/workout-online/online.css'

type Editor =
  | { type: 'new'; copy?: RoutineCopy }
  | { type: 'edit' | 'detail'; routine: Routine }
  | { type: 'schedule'; id: string; base: ReviewData['schedule']; priorityId?: string }
  | { type: 'order'; base: ReviewData['schedule'] }
type Modal = { type: 'rename' | 'deletePreset' | 'deleteRoutine'; id: string }
type Fault = 'none' | 'network' | 'conflict'
type ReviewScenario = Scenario | WorkoutScenario
const isWorkoutScenario = (scenario: ReviewScenario): scenario is WorkoutScenario => Object.hasOwn(workoutScenarios, scenario)
const workoutReviewScenarios = new Map<string, WorkoutScenario>([
  ['approval', 'workout-complete'], ['workout', 'workout-mixed'], ['weight', 'workout-weight'],
])

type Tour = {
  seed: ReviewData
  tools: React.ReactNode
  example?: ReviewData
  editing: boolean
  render: (list: React.ReactNode, publish: (data: ReviewData) => void) => React.ReactNode
  explore: () => void
  schedule: () => void
}

export default function RoutinePreview({ tour, defaultScenario = 'normal', defaultTab = 'routines' }: {
  tour?: Tour; defaultScenario?: ReviewScenario; defaultTab?: AppTab
} = {}) {
  const review = new URLSearchParams(location.search).get('review') ?? ''
  const [scenario, setScenario] = useState<ReviewScenario>(() => workoutReviewScenarios.get(review) ?? defaultScenario)
  const [initialTab] = useState<AppTab>(() => {
    const requested = new URLSearchParams(location.search).get('tab')
    return requested === 'home' || requested === 'settings' || requested === 'history' || requested === 'routines' ? requested : defaultTab
  })
  const [tab] = useScreenHistory<AppTab>('review-tab', initialTab)
  const [epoch, setEpoch] = useState(0)
  const createMemos = tour ? guideCombinationMemos : reviewCombinationMemos
  const [memos, setMemos] = useState(createMemos)
  return <CombinationMemoProvider key={epoch} session={memos} online={false}><Review tour={tour} key={epoch} scenario={scenario} tab={tab} weightPreparation={review === 'weight'} reset={next => { setScenario(next); setMemos(createMemos); setEpoch(value => value + 1) }} /></CombinationMemoProvider>
}

function ReviewShell({children,...props}:React.ComponentProps<typeof AppShell>){
  const previewVideo = useReviewVideo()
  return <AppShell {...props}><SearchExerciseDetails preview={catalogSamples} previewVideo={previewVideo}>{children}</SearchExerciseDetails></AppShell>
}

function Review({ tour, scenario, tab, reset, weightPreparation }: { tour?: Tour; scenario: ReviewScenario; tab: AppTab; reset: (scenario: ReviewScenario) => void; weightPreparation: boolean }) {
  const work03 = new URLSearchParams(location.search).get('work03') === '1'
  const [sampleWeeks, setSampleWeeks] = useState('4')
  const [sampleAnalysisEnabled, setSampleAnalysisEnabled] = useState(false)
  const [stored, setData] = useState(() => tour?.seed ?? (isWorkoutScenario(scenario) ? workoutSample(scenario, weightPreparation) : reviewSample(scenario)))
  const data = tour?.example ?? stored
  const { schedule, routines } = data
  const [viewedId, setViewedId] = useState(schedule.activeId)
  const [planPreset] = useScreenHistory<string|null>('routine-plan:review',null)
  const recordScreen = useRecordScreen()
  const [editorRoute,setEditorRoute]=useScreenHistory<{type:Editor['type'];id?:string;fromDetail?:boolean}|null>('routine-editor:review',null)
  const [editorData,setEditorData]=useState<Editor|null>(null)
  const editor:Editor|null=(()=>{
    if(!editorRoute)return null
    const id=editorData&&('routine' in editorData?editorData.routine.id:'id' in editorData?editorData.id:undefined)
    if(editorData?.type===editorRoute.type&&id===editorRoute.id)return editorData
    if(editorRoute.type==='new')return {type:'new'}
    if(editorRoute.type==='order')return {type:'order',base:schedule}
    if(editorRoute.type==='schedule')return {type:'schedule',id:editorRoute.id??schedule.activeId,base:schedule}
    const routine=routines.find(r=>r.id===editorRoute.id)
    return routine?{type:editorRoute.type,routine}:null
  })()
  const setEditor=(next:Editor|null, replace: boolean | 'dialog' = next === null)=>{
    setEditorData(next)
    setEditorRoute(next?{type:next.type,...('routine' in next?{id:next.routine.id}:'id' in next?{id:next.id}:{}),
      ...((next.type === 'edit' || next.type === 'new') && editorRoute?.type === 'detail' ? { fromDetail: true } : {})}:null,replace)
  }
  const [modal, setModal] = useState<Modal | null>(null)
  const [created, setCreated] = useState<RoutineAssignmentOffer | null>(null)
  const [copies, setCopies] = useState<PlacedCopy[]>([])
  if (copies.length && (editorRoute || tab !== 'routines')) setCopies([])
  const routineCopy = (routine: Routine) => copyRoutine(routine, { names: routines.map(item => item.name), exercises, manufacturers, activities, newId })
  const [fault, setFault] = useState<Fault>('none')
  const [issue, setIssue] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [normalView, setNormalView] = useState(false)
  const [homeReady, setHomeReady] = useState(scenario !== 'loading' && scenario !== 'read-error')
  const [homeVisit, setHomeVisit] = useState(0)
  const [session, setSession] = useState<ReviewSession | null>(() => scenario === 'workout-edited' ? editedSession(data) : null)
  const [workoutId, setWorkoutId] = useScreenHistory<string | null>('workout-view:review', null)
  const [hiddenRecommendations,setHiddenRecommendations]=useState<Set<string>>(()=>new Set())
  const [records, setRecords] = useState<ReviewRecord[]>(()=>scenario==='workout-complete'?[completedReview(data)]:[])
  const [initialSummary] = useState(() => records[0]?.session.id ?? null)
  const [summaryId] = useScreenHistory<string | null>('review-record-summary', initialSummary)
  const { route: recordRoute, open: openRecord, back: backFromRecord } = useRecordDetailHistory('review-record', tab)
  const [alerts, setAlerts] = useState(defaultRestAlerts)
  const [estimate] = useCardioEstimate(reviewUserId)
  const [autoStart] = useAutoStart(reviewUserId)
  const [weightGuide] = useWeightGuide(reviewUserId)
  const settingsRoute = useScreenHistory<SettingsReviewView>(settingsReviewRouteKey, null)
  const [deloadSettingsTheme, setDeloadSettingsTheme] = useState(() => {
    const mode = new URLSearchParams(location.search).get('deloadSettings')
    return mode === 'active' || mode === 'completed'
  })
  const audio = useRestAudio(alerts.sound || alerts.middle, alerts.volume)
  const [shortRest, setShortRest] = useState(() => isWorkoutScenario(scenario) || scenario === 'active')
  const inFlight = useRef(false)
  const restExit = useRef<import('../../../src/features/settings/RestSettings.tsx').RestExitGuard | null>(null)
  const registerRestExit = useCallback((guard: import('../../../src/features/settings/RestSettings.tsx').RestExitGuard | null) => { restExit.current = guard }, [])
  useNavigationGuard(useCallback(() => restExit.current?.(true) ?? true, []))
  const protectedView = scenario === 'active' || scenario === 'completed'
  const deloadView = scenario === 'active' && !normalView
  const viewed = schedule.presets.find(preset => preset.id === viewedId) ?? schedule.presets.find(preset => preset.id === schedule.activeId)!
  const listRoot = useRef<HTMLDivElement>(null)
  const presetMotion = usePresetMotion(listRoot, viewed.id, tab === 'routines' && !editor, setViewedId, schedule.presets.map(preset => preset.id))
  const details = new Map(routines.map(r => [r.id, { ...r, weightPlacements: activeWeights(r), cardioPlacements: activeCardio(r) }]))
  const home = useMemo(() => {
    const base = reviewHome(data)
    if (!records.length) return base
    const extra=records.map(reviewRecordSession),details=new Map([...base.recent,...extra.map(s=>[s.id,s] as const)])
    const rows=[...new Map([...base.recentRows,...extra.map(s=>previewClosedSummary(s))].map(r=>[r.id,r])).values()]
      .filter(r=>Number(r.achievement.performedExercises))
      .toSorted((a,b)=>(b.endedAt??b.closedAt).localeCompare(a.endedAt??a.closedAt)||b.id.localeCompare(a.id)).slice(0,3)
    return { ...base, recentRows: rows, recent: new Map(rows.flatMap(r=>details.has(r.id)?[[r.id,details.get(r.id)!] as const]:[])) }
  }, [data, records])
  const recoveryHome = deloadView ? reviewHome({ ...data, sessions: [], pastPreset: null, routines: [recoveryRoutine],
    schedule: { ...schedule, presets: [{ ...viewed, id: schedule.activeId, assignments: [{ dayOfWeek: dayOfWeek(reviewToday), routineId: recoveryRoutine.id }] }] },
  }) : null
  const routineName = (id: string) => details.get(id)?.name ?? '루틴 확인 필요'
  useEffect(() => {
    if (scenario !== 'loading') return
    const timer = window.setTimeout(() => setHomeReady(true), 1600)
    return () => window.clearTimeout(timer)
  }, [scenario])

  async function write(change: () => ReviewData) {
    if (inFlight.current || protectedView) return false
    inFlight.current = true
    setBusy(true); setIssue(null)
    try {
      await new Promise(resolve => window.setTimeout(resolve, 200))
      setFault('none')
      if (fault === 'network') throw Error('연결이 끊겼어요. 변경 초안을 유지했어요. 다시 시도해 주세요.')
      if (fault === 'conflict') {
        setData({ ...data, schedule: changedSchedule(schedule) })
        throw Error('다른 변경으로 일정 버전이 달라졌어요. 최신 상태를 확인한 뒤 다시 시도해 주세요.')
      }
      setData(change())
      return true
    } catch (error) {
      setIssue(error instanceof Error ? error.message : '변경을 저장하지 못했어요.')
      return false
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  async function scheduleWrite(command: ScheduleCommand, base = schedule) {
    return write(() => {
      const next = mockScheduleWrite(schedule, base.version, command, protectedView)
      const applied = data.applied || command.type === 'activate' || command.type === 'rotate' && command.enabled ||
        command.type === 'assign' && command.id === schedule.activeId
      return { ...data, schedule: !data.applied && applied && next.version === schedule.version ? changedSchedule(next) : next, applied }
    })
  }

  useEffect(() => { if (!tour?.example) window.scrollTo(0, 0) }, [editor?.type, tour?.example])

  const closeEditor = () => { setEditor(null); setIssue(null) }
  const backFromEditor = () => navigateBack(closeEditor)
  const navigate = async (next: AppTab, target?:'history') => {
    if (next === tab) {
      navigateToCurrentTabRoot(async () => {
        if ((await restExit.current?.()) !== false) navigateTabRoot('review-tab', next, { 'review-record-summary': null }, undefined, true)
      })
      return
    }
    if ((await restExit.current?.()) === false) return
    if (next === 'home' && tab !== 'home') setHomeVisit(visit => visit + 1)
    setIssue(null); navigateTabRoot('review-tab', next, { 'review-record-summary': null, ...(target ? { ['records:'+scope.userId+':'+scope.dataGeneration]:target } : {}) })
    window.scrollTo(0, 0)
  }
  const openSchedule = (id = viewed.id, priorityId?: string) => {
    setCreated(null); setIssue(null)
    setEditor({ type: 'schedule', id, base: schedule, priorityId }, priorityId ? 'dialog' : false)
  }
  const membership = (id: string) => <PresetMembership presets={schedule.presets} routineId={id} />
  const editPreset = editor?.type === 'schedule' ? editor.base.presets.find(p => p.id === editor.id) : undefined
  const modalPreset = modal?.type === 'rename' || modal?.type === 'deletePreset' ? schedule.presets.find(p => p.id === modal.id) : undefined
  const reviewRecord = records.find(record => record.session.id === (recordRoute?.id ?? summaryId))
  const markSummaryEntry = useSummaryEntry(reviewRecord?.session.id)
  const homeRecordOpen = tab === 'home' && !!recordRoute && home.recent.has(recordRoute.id)
  const showRecords = tab === 'history' || homeRecordOpen
  const [visitedRecords, setVisitedRecords] = useState(false)
  if (showRecords && !visitedRecords) setVisitedRecords(true)
  const backLabel = homeRecordOpen ? '홈으로' : undefined

  const start = async (routine: Routine) => {
    try {
      const next = startReview(routine, deloadView, Date.now(), data.sessions)
      setSession(next)
      audio.unlock()
      setWorkoutId(next.id); setIssue(null); window.scrollTo(0, 0)
    } catch (error) { setIssue(error instanceof Error ? error.message : '검토용 운동을 시작할 수 없어요.') }
  }

  if (session && workoutId === session.id) return <ReviewShell authenticated tab={tab} focused displayTheme={session.deload ? 'deload' : 'normal'} onNavigate={navigate}>
    <WorkoutReview estimate={estimate} weightGuide={weightGuide} autoStartMinutes={autoStart.on ? autoStart.minutes : undefined} hiddenRecommendations={hiddenRecommendations} onDismissRecommendation={key=>setHiddenRecommendations(ids=>new Set(ids).add(key))} records={records} session={session} onChange={setSession} history={data.sessions} alerts={alerts} shortRest={shortRest} audio={audio} weightPreparation={weightPreparation}
      onHome={() => navigateBack(() => setWorkoutId(null, true))} onSettings={() => navigate('settings')}
      onEnd={endedAt => {
        markSummaryEntry(session.id)
        setRecords(previous => [captureReview(session,endedAt,reviewToday), ...previous]); setSession(null)
        navigateTabRoot('review-tab', 'history', { 'review-record-summary': session.id }, undefined, true)
      }} />
  </ReviewShell>

  if ((tab === 'history' || homeRecordOpen) && reviewRecord) return <ReviewShell authenticated tab={tab} onNavigate={navigate} focused
    displayTheme={reviewRecord.session.deload ? 'deload' : 'normal'}>
    <WorkoutRecordReview onPreviewApprove={async choices=>{setRecords(previous=>previous.map(r=>r.session.id!==reviewRecord.session.id?r:{...r,judgments:r.judgments?.map(w=>{const choice=choices.find(c=>c.id===w.id);return choice&&w.review?{...w,review:{...w.review,previewApproval:{nextWeightKg:choice.nextKg,occurredAt:new Date().toISOString()}}}:w})}));return true}} detail={!!recordRoute} record={reviewRecord} backLabel={backLabel} onBack={recordRoute ? backFromRecord : () => navigateBack(() => navigate('home'))} />
  </ReviewShell>

  const explore = () => {
    if (!tour?.example) return
    setData(tour.example)
    tour.explore()
  }
  const routineList = <div ref={listRoot} hidden={!!editor}>
        <RoutineCards summaries={routines.map(routineSummary)} busy={busy || presetMotion.selecting} managementBlocked={protectedView} presetSelecting={presetMotion.selecting}
          week={{ assignments: viewed.assignments, version: viewed.version }}
          presetHeader={viewToggle => <PresetHeader schedule={schedule} viewed={viewed} busy={busy || presetMotion.selecting} visible={!editor} readOnly={protectedView} viewToggle={viewToggle}
            onPlan={() => { navigateTabRoot('review-tab','history',{'routine-plan:review':viewed.id}); window.scrollTo(0,0) }}
            onActivate={() => scheduleWrite({ type: 'activate', id: viewed.id })}
            onToggle={() => void scheduleWrite({ type: 'rotate', enabled: !schedule.autoEnabled, entries: schedule.presets })}
            onRename={() => setModal({ type: 'rename', id: viewed.id })}
            onOrganize={() => { setIssue(null); setEditor({ type: 'order', base: schedule }) }}
            onDelete={() => setModal({ type: 'deletePreset', id: viewed.id })} />}
          schedule={<button type="button" className={tour ? 'outline full action-pill' : 'outline full'} data-schedule-edit={tour ? true : undefined} disabled={busy || protectedView || presetMotion.selecting} data-button-pending={presetMotion.selecting || undefined} onClick={() => tour?.example ? tour.schedule() : openSchedule()}>주간 일정 편집</button>}
          presetNavigation={<PresetNavigation schedule={schedule} viewed={viewed} busy={busy} readOnly={protectedView}
            onView={id => { presetMotion.select(id, Math.sign(schedule.presets.findIndex(p => p.id === id) - schedule.presets.findIndex(p => p.id === viewed.id))); setIssue(null) }}
            onAdd={async () => { const id = newId(), intent = presetMotion.intent.current; if (await scheduleWrite({ type: 'add', id }) && intent === presetMotion.intent.current) presetMotion.select(id, 1) }} />}
          presetAssignments={membership}
          onNew={() => { explore(); setCreated(null); setIssue(null); setEditor({ type: 'new' }) }}
          onSelect={id => { explore(); setIssue(null); setEditor({ type: 'detail', routine: details.get(id)! }) }}
          onEdit={id => { explore(); setIssue(null); setEditor({ type: 'edit', routine: details.get(id)! }) }}
          copies={copies} onReorder={() => setCopies([])}
          onDuplicate={tour ? undefined : id => {
            const body = copyRequest(routineCopy(details.get(id)!), scope.dataGeneration, newId)
            setCopies(previous => [...previous, { id: body.id, after: id }])
            void write(() => ({ ...data, routines: [...routines, mockSaveRoutine(body)] }))
          }}
          onDelete={id => { explore(); setModal({ type: 'deleteRoutine', id }) }} />
      </div>
  if (tour?.example) return <ReviewShell authenticated tab="routines" focused={tour.editing} onNavigate={() => {}}>
    {tour.render(routineList, setData)}
    {tour.tools}
  </ReviewShell>

  return <ReviewShell authenticated tab={tab} focused={!!editor || homeRecordOpen || tab === 'settings' && !!settingsRoute[0]
      || tab === 'routines' && !!planPreset || tab === 'history' && recordScreen !== 'summary'}
    displayTheme={(tab === 'settings' ? deloadSettingsTheme : deloadView) ? 'deload' : 'normal'} onNavigate={navigate}>
    {tour?.tools}
    {!tour && tab !== 'settings' && !homeRecordOpen && <aside className={styles.controls + (tab === 'history' ? ' record-review-banner' : '')} aria-label="Mock 검토 설정">
      <b>UI 검토 · 합성 데이터</b>
      <small>이 화면의 변경은 탭을 새로고침하면 초기화돼요. 시연 날짜는 {reviewToday}입니다.</small>
      <label>검토 상태<select value={scenario} disabled={busy || !!editor || !!modal} onChange={e => reset(e.target.value as ReviewScenario)}>
        <optgroup label="운동하기">{Object.entries(workoutScenarios).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</optgroup>
        <optgroup label="홈·루틴">{Object.entries(scenarios).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</optgroup>
      </select></label>
      <label>다음 저장 테스트<select value={fault} disabled={busy || protectedView || !!modal} onChange={e => setFault(e.target.value as Fault)}>
        <option value="none">정상</option><option value="network">연결 실패</option><option value="conflict">일정 버전 충돌</option>
      </select></label>
      {tab === 'home' && <label>휴식 검토<select value={shortRest ? 'short' : 'actual'} onChange={event => setShortRest(event.target.value === 'short')}>
        <option value="short">12초 · 종료 알림 시연</option><option value="actual">반복 목표별 180 / 120 / 90초</option>
      </select></label>}
      {tab === 'home' && <Button disabled={busy || !!modal} onClick={() => reset(scenario)}>검토 초기화</Button>}
      {work03 && tab === 'home' && <>
        <Button compact role="switch" aria-label="디로딩 분석" aria-checked={sampleAnalysisEnabled}
          onClick={() => setSampleAnalysisEnabled(value => !value)}>
          {sampleAnalysisEnabled ? '분석 진행 중' : '분석 미진행'}
        </Button>
        <label>디로딩 분석 진행률<select aria-label="디로딩 분석 진행률" value={sampleWeeks} onChange={event => setSampleWeeks(event.target.value)}>
          {[0, 2, 4, 5, 6, 7, 8].map(weeks => <option key={weeks} value={weeks}>{weeks}/8주</option>)}
        </select></label>
      </>}
    </aside>}
    {issue && <p className="notice error" role="alert">{issue}</p>}
    {busy && <p className="notice" role="status">Mock 응답을 확인하고 있습니다…</p>}
    <div hidden={tab !== 'home' || !!editor || homeRecordOpen}>
      <HomeView data={homeReady ? recoveryHome ?? home : null} today={reviewToday} loading={scenario === 'loading' && !homeReady}
        header={work03 ? <HomeTrainingHeader analysis={{ ...scope, enabled: sampleAnalysisEnabled, version: '0',
          timeZone: 'Asia/Seoul', calculationStatus: sampleAnalysisEnabled ? 'CONFIRMED' : 'DISABLED',
          epochInitialWeeks: { numerator: '0', denominator: '1' },
          confirmedWeeks: { numerator: sampleWeeks, denominator: '1' },
          recommendationThreshold: { numerator: '8', denominator: '1' }, recommendationReady: false,
          policy: { version: '0', ...defaultDeloadPolicy } }} />
          : scenario === 'active' ? <ReviewHeader period="active" /> : scenario === 'completed' ? <ReviewHeader period="completed" /> : <ReviewHeader
          analysisOn={scenario !== 'analysis-off'} initial={scenario === 'empty' || scenario === 'unassigned'}
          unconfirmed={homeReady ? undefined : scenario === 'loading' ? '분석 확인 중' : '분석 미확인'} />}
        headerActions={scenario === 'active' && <button type="button" className="outline full" onClick={() => setNormalView(value => !value)}>{normalView ? '디로딩 복귀' : '일반 보기'}</button>}
        appliedScheduleName={data.applied ? schedule.presets.find(preset => preset.id === schedule.activeId)?.name : undefined}
        presetFilter={{ presets: schedule.presets, activeId: schedule.activeId, visit: homeVisit }}
        busy={busy} active={session} attempt={false} localReady canStart protectedView={protectedView && !deloadView}
        progress={session ? reviewResumeProgress(session) : undefined}
        hideChooser={deloadView || scenario === 'completed'}
        issue={scenario === 'completed' ? '디로딩 완료 당일 · 일반 운동은 다음 날부터 시작할 수 있어요.'
          : scenario === 'active' ? normalView ? '일반 보기 · 디로딩 기간은 계속 진행 중이에요.' : '회복 주간 · 3일차' : null}
        onRefresh={() => setHomeReady(true)} onHistory={()=>navigate('history','history')} onNavigate={navigate} onStart={start}
        onOpen={id => openRecord(id)} onResume={() => { if (session) { audio.unlock(); setWorkoutId(session.id); window.scrollTo(0, 0) } }} onRetry={() => {}} />
    </div>
    {tab === 'routines' && <>
      {protectedView && <p className="notice" role="status">{scenario === 'completed' ? '디로딩 완료 당일' : '디로딩 진행 중'} · 일반 루틴과 주간 일정은 조회 전용이에요.</p>}
      {routineList}
      {editor?.type === 'schedule' && editPreset && <PresetAssignmentEditor base={editor.base} current={schedule} id={editor.id}
        priorityId={editor.priorityId} routines={routines.map(routineSummary)} busy={busy} readOnly={protectedView}
        navigationKey="routine-editor:review" onSelect={id => { setIssue(null); setEditor({ ...editor, id, base: schedule }, true) }}
        onReload={() => { setIssue(null); setEditor({ ...editor, base: schedule }, true) }}
        onClose={closeEditor} onSave={async assignments => {
          if (!await scheduleWrite({ type: 'assign', id: editor.id, version: editPreset.version, assignments }, editor.base)) return false
          setViewedId(editor.id)
          return true
        }} />}
      {editor?.type === 'order' && <PresetOrderEditor key={editor.base.version} schedule={editor.base} stale={editor.base.version !== schedule.version}
        busy={busy} readOnly={protectedView} routineName={routineName} onClose={closeEditor} navigationKey="routine-editor:review"
        onReload={() => { setIssue(null); setEditor({ type: 'order', base: schedule }, true) }}
        onSave={entries => scheduleWrite({ type: 'rotate', enabled: schedule.autoEnabled, entries }, editor.base)} />}
      {editor?.type === 'detail' && <RoutineDetail routine={editor.routine} exercises={exercises} activities={activities} manufacturers={manufacturers}
        presets={schedule.presets} managementBlocked={busy || protectedView} onBack={backFromEditor}
        onEdit={() => setEditor({ ...editor, type: 'edit' })}
        onDuplicate={() => setEditor({ type: 'new', copy: routineCopy(editor.routine) })}
        onDelete={() => setModal({ type: 'deleteRoutine', id: editor.routine.id })} />}
      {editor && (editor.type === 'new' || editor.type === 'edit') && <RoutineForm
        key={editor.type} routine={editor.type === 'new' ? null : editor.routine}
        copy={editor.type === 'new' ? editor.copy : undefined} savedDistance={editor.type === 'new' && editorRoute?.fromDetail ? 2 : 1}
        generation={scope.dataGeneration} exercises={exercises} manufacturers={manufacturers} activities={activities} busy={busy}
        managementBlocked={protectedView}
        controller={{
          saveRoutine: (body, id) => write(() => {
            const saved = mockSaveRoutine(body, routines.find(r => r.id === id))
            return { ...data, routines: [...routines.filter(r => r.id !== saved.id), saved] }
          }),
          removedRoutine: async () => {
            if (editor.type !== 'edit') return null
            const saved = routines.find(r => r.id === editor.routine.id)
            return saved ? { ...saved, weightPlacements: saved.weightPlacements.filter(p => p.deletedAt), cardioPlacements: saved.cardioPlacements.filter(p => p.deletedAt) } : null
          },
          invalidateScope: () => {},
        }}
        onClose={closeEditor} navigationKey="routine-editor:review" backLabel={editorRoute?.fromDetail ? '루틴 상세로' : undefined}
        onSaved={editor.type === 'new' ? (id, name) => setCreated({ id, name, presetId: viewed.id, presetName: viewed.name }) : undefined} />}
      <RoutineCreatedDialog offer={created} presets={schedule.presets} open={!editor && !busy} blocked={protectedView} pending={busy}
        onDismiss={() => setCreated(null)} onAssign={openSchedule} />
    </>}
    {visitedRecords && <div hidden={!showRecords}><RecordPreview enabled={showRecords} days={home.overview.plannedDays} initialPreset={planPreset??undefined}
      routines={routines} schedule={schedule} sessions={data.sessions} records={records} selected={recordRoute?.id}
      onOpen={id => openRecord(id)} onBack={backFromRecord} backLabel={backLabel} /></div>}
    {tab === 'settings' && <SettingsReview route={settingsRoute} onReturnToWorkout={session ? () => setWorkoutId(session.id) : undefined} alerts={alerts} onAlerts={setAlerts}
      onRestExitGuard={registerRestExit} onDeloadReturn={() => setDeloadSettingsTheme(false)} takeRestSaveFailure={() => {
      if (fault !== 'network') return false
      setFault('none')
      return true
    }} />}
    {modal?.type === 'rename' && modalPreset && <Dialog title="주간 일정 이름 변경" onClose={() => !busy && setModal(null)}>
      <form className="stack" onSubmit={async event => {
        event.preventDefault()
        const name = String(new FormData(event.currentTarget).get('name')).trim()
        if (!name) { setIssue('주간 일정 이름을 입력해 주세요.'); return }
        if (await scheduleWrite({ type: 'rename', id: modal.id, name })) setModal(null)
      }}><label>일정 이름<input name="name" defaultValue={modalPreset.name} required maxLength={80} disabled={busy} /></label>
        {issue && <p role="alert">{issue}</p>}<button className="primary" disabled={busy}>이름 저장</button>
      </form>
    </Dialog>}
    {modal?.type === 'deletePreset' && modalPreset && <Dialog title="주간 일정 삭제" tone="destructive" dismissBlocked={busy} onClose={() => setModal(null)}>
      <p>“{modalPreset.name}”에 저장된 요일 배정이 사라져요.</p>
      {issue && <p role="alert">{issue}</p>}
      <div className="row"><Button variant="neutral" pending={busy} onClick={() => setModal(null)}>취소</Button>
        <Button variant="destructive" pending={busy} onClick={async () => {
          if (await scheduleWrite({ type: 'delete', id: modal.id })) setModal(null)
        }}>삭제</Button></div>
    </Dialog>}
    {modal?.type === 'deleteRoutine' && <Dialog title="루틴을 삭제할까요?" tone="destructive" dismissBlocked={busy} onClose={() => setModal(null)}>
      <p>“{routineName(modal.id)}”의 주간 일정 배정이 모두 해제돼요.<br />과거 운동 기록과 당시 계획은 유지돼요.</p>
      {issue && <p role="alert">{issue}</p>}
      <div className="row"><Button variant="neutral" pending={busy} onClick={() => setModal(null)}>취소</Button>
        <Button variant="destructive" disabled={protectedView} pending={busy} onClick={async () => {
          if (await write(() => ({ ...data, routines: routines.filter(r => r.id !== modal.id), schedule: unassignRoutine(schedule, modal.id) }))) {
            if (created?.id === modal.id) setCreated(null)
            setModal(null); closeEditor()
          }
        }}>삭제</Button></div>
    </Dialog>}
  </ReviewShell>
}
