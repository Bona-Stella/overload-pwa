import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Toast } from '../../../src/components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../../src/components/common-ui/useSuccessToast.ts'
import { newId } from '../../../src/id.ts'
import { navigateTabRoot, useScreenHistory } from '../../../src/app/navigation.ts'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { Card, Button } from '../../../src/components/ui.tsx'
import { SessionRecordCard } from '../../../src/features/history/RecordFeed.tsx'
import type { Routine } from '../../../src/features/workout-online/types.ts'
import { reviewResumeProgress } from './workout-resume-progress.ts'
import { SearchExerciseDetails } from '../../../src/components/SearchExerciseDetails.tsx'
import { HomeView } from '../../../src/features/home/HomePanel.tsx'
import { HomeTrainingHeader } from '../../../src/features/home/HomeTrainingHeader.tsx'
import { addDays, weekDates } from '../../../src/features/home/model.ts'
import { defaultRestAlerts } from '../../../src/features/workout-flow/rest-alerts.ts'
import '../../../src/features/workout-online/online.css'
import { previewClosedSummary } from './closed-records.ts'
import { catalogSamples } from './catalog-samples.ts'
import { workoutReads } from './onboarding-data.ts'
import { useReviewVideo } from './preview-video.ts'
import { ReviewTools } from './ReviewTools.tsx'
import { routineSummary, scope } from './routine-samples.ts'
import { Spotlight, SpotlightReveal } from './SpotlightGuide.tsx'
import { SpotlightHome } from './SpotlightHome.tsx'
import type { Step } from './spotlight.ts'
import { useRestAudio } from './useRestAudio.ts'
import { completionSample, exercise, restSample, resumedSteps, workoutCases, workoutList, workoutSeed, workoutSteps, workoutUrl } from './workout-guide.ts'
import { captureReview, doneCount, nextPending, reviewClock, startReview, weightDone } from './workout-model.ts'
import type { ReviewRecord, ReviewSession } from './workout-model.ts'
import { WorkoutReview } from './WorkoutReview.tsx'
import { WorkoutRecordReview } from './WorkoutRecordReview.tsx'
import styles from './OnboardingPreview.module.css'

if (new URLSearchParams(location.search).get('fixture') === 'spotlight-workout' && history.state?.overloadNavigation) {
  const { overloadNavigation, ...state } = history.state
  history.replaceState({ ...state, overloadNavigation: { index: overloadNavigation.index, values: {} } }, '')
}

const ignore = () => {}
const alerts = { ...defaultRestAlerts, sound: false }
type Entry = typeof workoutCases[number]

type TourRecord = ReviewRecord & { source: '종료 예시' | '부분 종료' | '직접 체험' }

function captureTour(session: ReviewSession, at: number, date: string, example: boolean): TourRecord {
  const snapshot = example ? { ...session, id: newId() } : session
  return { ...captureReview(snapshot, at, date),
    source: example ? '종료 예시' : nextPending(session) ? '부분 종료' : '직접 체험' }
}

// Only the records fixture can supply this in-memory destination.
type RecordRoute = {
  mode: string
  open: (destination: 'summary' | 'history') => void
  render?: (data: ReturnType<typeof workoutSeed>['data']) => React.ReactNode
}

export function RecordPractice({ mode, renderRecords }: {
  mode: string
  renderRecords: (data: ReturnType<typeof workoutSeed>['data'], generation: number) => React.ReactNode
}) {
  const [generation] = useState(Date.now)
  const identity = scope.userId + ':' + generation
  const key = 'review-record-tab:' + identity
  const [viewRecords] = useScreenHistory(key, false)
  // Home → full history is one tab navigation. Back skips the record main page.
  const route: RecordRoute = {
    mode,
    open: destination => navigateTabRoot(key, true, { ['records:' + identity]: destination }),
    render: viewRecords ? data => renderRecords(data, generation) : undefined,
  }
  return <Tour entry={workoutCases.find(item => item.id === (mode === 'linked' ? 'practice' : 'preserve'))!} route={route} />
}

export default function WorkoutSpotlight() {
  const requested = new URLSearchParams(location.search).get('scenario')
  const entry = workoutCases.find(item => item.id === requested)
  if (entry) return <Tour entry={entry} />
  return <AppShell authenticated focused tab="home" onNavigate={ignore}>
    <section className={styles.catalog}>
      <a href="?">공통 UI Preview</a>
      <h1>운동 수행 스팟라이트 가이드</h1>
      <p>FREE · 가슴·삼두 · 벤치 프레스<br />예시 운동은 이 화면에서만 기록됩니다.</p>
      <nav aria-label="운동 가이드 검수 목록">{['전체 흐름과 단계별 안내', '중량·횟수 입력과 휴식', '종료·복원과 연결 체험'].map((label, i) =>
        <section key={label}><h2>{label}</h2><ul>{workoutCases.slice([0, 7, 17][i], [7, 17, workoutCases.length][i]).map(item =>
          <li key={item.id}><a href={workoutUrl(item.id)}><span>{item.number}</span>{item.title}</a></li>)}</ul></section>)}</nav>
      <a href="?fixture=spotlight">첫 운동 스팟라이트 가이드</a>
    </section>
  </AppShell>
}

// Open the product controls only on direct entry, never after dismissing or revisiting a step.
function useEntryDialog(id: string) {
  useEffect(() => {
    const label = id === 'weight' ? '중량 변경' : id === 'partial' ? '운동 종료' : ''
    const wheel = id === 'direct' || id === 'wheel'
    if (!label && !wheel) return
    const button = (text: string) => [...document.querySelectorAll('button')].find(node => node.textContent === text)
    let frame = requestAnimationFrame(() => {
      if (wheel) document.querySelector<HTMLButtonElement>('[data-set-input="1"] button[data-wheel-value]')?.click()
      else button(label)?.click()
      if (id === 'direct') frame = requestAnimationFrame(() => button('직접 입력')?.click())
    })
    return () => cancelAnimationFrame(frame)
  }, [id])
}

function Tour({ entry, route }: { entry: Entry; route?: RecordRoute }) {
  const practiceMode = route?.mode
  const protectedHome = !!practiceMode?.startsWith('active')
  const feedback = useSuccessToast(practiceMode ?? null)
  const { id } = entry
  const [seed] = useState(() => {
    const value = workoutSeed(id)
    if (practiceMode === 'active-deload') value.original.deload = true
    return value
  })
  const { data, original } = seed
  const [step, setStep] = useState(protectedHome ? null : entry.step)
  const [linked, setLinked] = useState<Step | null>(id === 'linked' ? 3 : null)
  const [draft, setDraft] = useState(seed.draft)
  const [free, setFree] = useState(entry.step || id === 'complete' || id === 'skip' ? original : seed.practice)
  const [performed, setPerformed] = useState<ReviewSession | null>(id === 'first-set' ? seed.practice : null)
  const [sample, setSample] = useState(() => entry.step === 5 && !performed ? restSample(draft, id) : null)
  const [resting, setResting] = useState(true)
  const [initialRecord] = useState(() => id === 'summary' ? captureTour(seed.full, reviewClock(), data.today, true) : null)
  const [summary, setSummary] = useState(initialRecord)
  const [records, setRecords] = useState<TourRecord[]>([])
  const [exampleRecord, setExampleRecord] = useState<TourRecord | null>(null)
  const [suspended, setSuspended] = useState<ReviewSession[]>([])
  const [home, setHome] = useState(protectedHome)
  const [paused, setPaused] = useState(protectedHome)
  const [detail, setDetail] = useState(false)
  const [history, setHistory] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [advance, setAdvance] = useState(false)
  const [result, setResult] = useState('')
  const [run, replay] = useState(0)
  const [dismissed, dismiss] = useState(new Set<string>())
  const root = useRef<HTMLDivElement>(null)
  const audio = useRestAudio(false, 0)
  const previewVideo = useReviewVideo()
  useEntryDialog(id)

  // Only a direct completion can populate performed. A finished sample reveals the untouched draft.
  const session = step === 1 ? exercise(draft, false)
    : step === 5 ? performed ?? (resting && sample ? sample : draft)
    : step === 6 ? completionSample(seed.full, draft) : step ? draft : free
  // The summary URL has an existing fixture record. Replaying step 6 never appends to history.
  const visibleRecords = useMemo(() => {
    if (initialRecord) return [...records, initialRecord]
    return !records.length && exampleRecord ? [exampleRecord] : records
  }, [records, initialRecord, exampleRecord])
  const reads = useMemo(() => workoutReads({ ...data, records: visibleRecords }), [data, visibleRecords])
  const directHistory = reads.sessions.filter(row => row.id !== initialRecord?.session.id && row.id !== exampleRecord?.session.id)
  const notice = step === 5 && !performed
    ? resting ? '예시 휴식이에요. 종료 후 1세트부터 직접 기록할 수 있어요.' : '예시 휴식이 끝났어요. 직접 체험은 1세트부터 시작해요.'
    : step === 4 && performed ? '1세트는 이미 기록했어요. 다시 눌러도 기록은 바뀌지 않아요.' : undefined
  useLayoutEffect(() => {
    if (result) {
      const button = root.current?.querySelector<HTMLElement>('[data-workout-phase-footer] button.primary')
        ?? root.current?.querySelector<HTMLElement>('button:not(:disabled)')
      button?.focus({ preventScroll: true })
    }
    if (summary || home || result) window.scrollTo(0, 0)
  }, [summary, home, result])

  const scroll = useRef(new Map<number, number>())
  const move = (next: number) => {
    if (step) scroll.current.set(step, window.scrollY)
    const previous = scroll.current.get(next)
    if (previous !== undefined) window.scrollTo({ top: previous, behavior: 'instant' })
    if (next === 5 && step !== 5) {
      setResting(true)
      if (!performed && !sample) setSample(restSample(draft, ''))
    }
    setAdvance(false)
    setStep(next)
  }
  const show = (next: number, restart = false) => {
    setResult(''); setHidden(false); setAdvance(false)
    replay(n => n + 1)
    if (step && !restart) { move(next); return }
    scroll.current.clear()
    const fresh = exercise(startReview(data.routines[0], false, reviewClock(), []), true)
    setDraft(fresh); setPerformed(null); setResting(true)
    setSample(next === 5 ? restSample(fresh, '') : null)
    setStep(next); window.scrollTo(0, 0)
  }
  const close = (reason: string) => {
    setStep(null); setResult(reason); setAdvance(false); setHidden(false)
    setPerformed(null); setSample(null); scroll.current.clear()
  }
  // Guide navigation leaves free untouched. Keep its immutable snapshot before actually leaving it.
  const suspendWorkout = () => {
    if (paused || (!home && !summary && !history && !linked && (free.warmup || free.weights.some(w => w.started || w.memo)))) {
      setSuspended(stack => [...stack, free])
    }
  }
  const restoreWorkout = () => {
    const saved = suspended.at(-1)
    if (!saved) return
    setSuspended(stack => stack.slice(0, -1))
    setFree(saved); setSummary(null); setHome(false); setHistory(false); setDetail(false); setPaused(false)
    setResult('restored')
  }
  const change = (next: ReviewSession) => {
    if (advance) return
    if (step === 1) {
      setDraft(next); setAdvance(true)
    } else if (step === 2 || step === 3) {
      setDraft(next)
      if (sample && !performed) {
        const updated = restSample(next, '')
        updated.weights[0].rest = sample.weights[0].rest
        setSample(updated)
      }
    } else if (step === 4) {
      setPerformed(next); setAdvance(true)
    } else if (step === 5) {
      if (!performed && resting) {
        setSample(next)
      } else if (doneCount(next.weights[0]) === 0) {
        setDraft(next)
      } else if (doneCount(next.weights[0]) === 1) {
        setPerformed(next); setSample(null)
      } else {
        suspendWorkout()
        setFree(next); setStep(null); setResult(''); setHome(false); setSummary(null)
        setHistory(false); setDetail(false); setPaused(false)
      }
    } else if (session.warmup && !next.warmup && id === 'linked' && !records.length) {
      setFree(next); setDraft(exercise(next, true)); setStep(1)
    } else {
      const index = next.weights.findIndex(w => w.id === next.currentId)
      const later = next.transition && next.weights.find((w, i) => i > index && !weightDone(w))
      setFree(later ? { ...next, currentId: later.id, transition: undefined } : next)
      setResult('')
    }
  }
  const finish = (at: number) => {
    const record = captureTour(session, at, data.today, step === 6)
    if (record.source === '종료 예시') {
      suspendWorkout()
      setExampleRecord(record)
    } else setRecords(rows => [record, ...rows])
    setSummary(record); setDetail(false); setHistory(false); setHome(false); setPaused(false)
    setStep(null); setResult('')
  }
  const openRecord = (key: string) => {
    const record = visibleRecords.find(row => row.session.id === key)
    if (record) { setSummary(record); setDetail(true); setHome(false); setHistory(false) }
  }
  const returnHome = () => { setHome(true); setHistory(false); setSummary(null); setDetail(false); setResult('') }
  const start = async (routine: Routine) => {
    setFree(startReview(routine, false, reviewClock(), directHistory))
    setSummary(null); setHome(false); setLinked(null); setPaused(false); setResult('')
  }
  const workout = <WorkoutReview training guided={!!step} onRestChange={step === 5 ? setResting : undefined}
    replayFirst={step === 4 && performed ? () => setAdvance(true) : undefined}
    session={session} onChange={change} onEnd={finish}
    onHome={() => { setPaused(true); returnHome() }} history={step ? [] : directHistory} alerts={alerts} shortRest={false} audio={audio}
    weightPreparation showReviewNote={false} hiddenRecommendations={dismissed}
    onDismissRecommendation={key => dismiss(keys => new Set(keys).add(key))} />
  const review = workoutCases.find(item => item.id === (step ? 'step-' + step : result)) ?? entry
  const canViewRecords = !!route && home && !step
  if (canViewRecords && !paused && route.render) return route.render({ ...data, records })
  const openRecords = (destination: 'summary' | 'history') => {
    if (!route) {
      setHistory(true)
      setHome(false)
    } else if (paused) {
      if (!feedback.toast) feedback.show('진행 중인 운동을 마치면 기록을 확인할 수 있습니다.', 'info')
    } else {
      route.open(destination)
    }
  }
  return <div ref={root} data-workout-guide={step ? 'step-' + step : home ? 'home' : summary ? 'summary' : linked ? 'linked' : result || 'practice'}
    data-session-id={step ? session.id : summary?.session.id ?? (home || history ? undefined : free.id)}
    data-record-source={!step ? summary?.source : undefined} data-record-ended={!step ? summary?.endedAt : undefined}
    data-origin-pending={free.id === seed.pending?.sessionId && !step && !summary ? seed.pending.slot : undefined}
    data-origin-rest={original.weights[0].rest?.ends} data-approved={session.weights[0]?.approved} data-rest-ends={session.weights[0]?.rest?.ends}>
    <AppShell authenticated tab="home" displayTheme={free.deload ? 'deload' : 'normal'} focused={!canViewRecords && (!!step || !linked)}
      onNavigate={tab => { if (canViewRecords && tab === 'history') openRecords('summary') }}>
      <SearchExerciseDetails preview={catalogSamples} previewVideo={previewVideo}>
        {step ? <Spotlight key={run} step={step} steps={step === 5 && !resting ? resumedSteps : workoutSteps}
            notice={notice} returnReady hidden={hidden} advance={advance} onStep={move} onClose={close}>{workout}</Spotlight>
          : home ? <ReturnHome data={data} reads={reads} active={paused ? free : null} open={openRecord}
            onHistory={() => openRecords('history')} resume={() => setHome(false)} start={start} />
          : history ? <Card aria-label="최근 운동 기록"><Button onClick={returnHome}>홈으로</Button>
            {reads.performedSessions.map(row => previewClosedSummary(row)).map(row => <SessionRecordCard key={row.id} row={row} onOpen={openRecord} />)}</Card>
          : summary ? <><p className="muted small">예시 운동 · {summary.source}</p>
            <WorkoutRecordReview record={summary} detail={detail} backLabel="홈으로" onBack={returnHome} /></>
          : linked ? <SpotlightHome today={data.today} hidden={hidden} returnReady step={linked} onStep={setLinked}
            onCreate={() => location.assign('?fixture=spotlight-routines&scenario=step-1')}
            onImport={() => location.assign('?fixture=spotlight-routines&scenario=step-2')} onClose={() => { setLinked(null); returnHome() }} onStart={start} />
          : workout}
        {result && <SpotlightReveal />}
      </SearchExerciseDetails>
      {practiceMode && <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />}
      <ReviewTools scenario={review} list={() => location.assign(workoutList)} reset={() => location.reload()}
        tierButtons={null} available={[]} onAction={ignore} guide={{ steps: workoutSteps, step, hidden, show, restart: () => show(1, true),
          restoreWorkout: !step && suspended.length ? restoreWorkout : undefined,
          address: step === entry.step && !result ? location.href : new URL(workoutUrl(review.id), location.href).href,
          compare: <><a href="?fixture=routine&review=weight">기존 일반 운동 Preview 비교</a>
            <a href={workoutUrl('rest-end')}>휴식 종료 임박 재현</a></>,
          toggle: () => step ? setHidden(!hidden) : show(1) }} />
    </AppShell>
  </div>
}

function ReturnHome({ data, reads, active, open, onHistory, resume, start }: {
  data: ReturnType<typeof workoutSeed>['data']; reads: ReturnType<typeof workoutReads>; active: ReviewSession | null
  open: (id: string) => void; onHistory: () => void; resume: () => void; start: (routine: Routine) => Promise<void>
}) {
  const { today, routines, schedule } = data
  const [fromDate] = weekDates(today)
  const recorded = reads.performedSessions.some(row => row.workoutDate === today)
  const schedulePreview = () => window.open('?fixture=spotlight-routines&scenario=step-4', '_blank', 'noopener')
  return <HomeView today={today} header={<HomeTrainingHeader />} active={active} localReady canStart
    progress={active ? reviewResumeProgress(active) : undefined}
    issue={null} busy={false} attempt={false} todayRecord={recorded ? 'recorded' : 'empty'} recentRows={reads.recent}
    overview={reads.statistics.overview({ fromDate, toDateExclusive: addDays(fromDate, 7) })}
    data={{ summaries: routines.map(routineSummary), routines: new Map(routines.map(item => [item.id, item])),
      schedule: { assignments: schedule.presets[0].assignments, version: schedule.appliedVersion ?? '0' },
      scheduleUnconfigured: !schedule.appliedVersion }}
    presetFilter={{ presets: schedule.presets, activeId: schedule.activeId, visit: 0 }}
    regularSetup={{ pending: false, blocked: false, create: schedulePreview, importFile: schedulePreview, schedule: schedulePreview }}
    onStart={start} onOpen={open} onHistory={onHistory} onNavigate={onHistory} onRetry={ignore} onResume={resume} onRefresh={ignore} />
}
