import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { navigateBack, useNavigationGuard, useScreenHistory } from '../../../src/app/navigation.ts'
import { initialActivitySearch } from '../../../src/features/statistics/useActivityTrend.ts'
import type { PeriodSelection } from '../../../src/features/statistics/period-selection.ts'
import { addDays } from '../../../src/features/home/model.ts'
import type { HistorySearch } from '../../../src/features/history/RecordSearch.tsx'
import type { OnboardingData } from './onboarding-data.ts'
import { previewExerciseKey } from './closed-records.ts'
import { analysis, exampleModel, guideSteps, pages, recordCases, recordList, recordModel, recordUrl } from './record-guide.ts'
import type { RecordModel } from './record-guide.ts'
import { RecordPreview } from './RecordPreview.tsx'
import { ReviewTools } from './ReviewTools.tsx'
import { Spotlight, SpotlightReveal } from './SpotlightGuide.tsx'
import { RecordPractice } from './WorkoutSpotlight.tsx'
import styles from './OnboardingPreview.module.css'

type Entry = typeof recordCases[number]
const ignore = () => {}

export default function RecordSpotlight() {
  const entry = recordCases.find(row => row.id === new URLSearchParams(location.search).get('scenario'))
  if (entry?.id === 'linked' || entry?.id.startsWith('active')) return <RecordPractice mode={entry.id}
    renderRecords={(data, generation) => <Records entry={entry} direct={data} generation={generation} />} />
  if (entry) return <Records entry={entry} />
  return <AppShell authenticated focused tab="history" onNavigate={ignore}>
    <section className={styles.catalog}>
      <a href="?">공통 UI Preview</a>
      <h1>기록 탭 스팟라이트 가이드</h1>
      <p>예시 기록으로 분석과 이력을 살펴보세요. 검수 도구에서 언제든 가이드를 다시 볼 수 있어요.</p>
      <nav aria-label="기록 가이드 검수 목록">{['네 단계 안내', '분석과 기록 탐색', '기록과 조회 상태', '복원과 직접 수행'].map((label, i) =>
        <section key={label}><h2>{label}</h2><ul>{recordCases.slice([0,5,16,27][i], [5,16,27,recordCases.length][i]).map(row =>
          <li key={row.id}><a href={recordUrl(row.id)}><span>{row.number}</span>{row.title}</a></li>)}</ul></section>)}</nav>
    </section>
  </AppShell>
}

function Records({ entry, direct, generation: initialGeneration }: { entry: Entry; direct?: OnboardingData; generation?: number }) {
  const [original] = useState(() => recordModel(entry.step || ['complete', 'skip'].includes(entry.id) ? 'empty' : entry.id, initialGeneration ?? Date.now(), direct))
  const [demo, setDemo] = useState(() => entry.step ? exampleModel(entry.id, Number(original.scope.dataGeneration) + 1) : null)
  const [step, setStep] = useState(entry.step ?? 1)
  const [hidden, setHidden] = useState(false)
  const [result, setResult] = useState('')
  const [ready, setReady] = useState(false)
  const [replay, setReplay] = useState(0)
  const [jump, setJump] = useState<number>()
  const originScroll = useRef(0)
  const generation = useRef(Number(original.scope.dataGeneration) + 1)
  const reveal = useCallback((settled: boolean) => { if (settled) setReady(true) }, [])
  const show = (next: number) => {
    setHidden(false)
    setResult('')
    if (!demo) {
      originScroll.current = window.scrollY
      setDemo(exampleModel('start', ++generation.current))
    } else setJump(next)
    setStep(next)
    setReplay(n => n + 1)
  }
  const close = (exit: string) => {
    setResult(exit)
    setDemo(null)
    setReady(false)
    setJump(undefined)
  }
  useLayoutEffect(() => {
    if (!result) return
    window.scrollTo({ top: originScroll.current, behavior: 'instant' })
    document.querySelector<HTMLElement>('[data-guide]')?.focus({ preventScroll: true })
  }, [result])
  const steps = guideSteps(demo?.sessions[0]?.id ?? '', demo?.id === 'missing')
  return <AppShell authenticated tab="history" displayTheme={!ready && original.deload ? 'deload' : 'normal'} onNavigate={ignore}>
    <div data-record-guide={demo ? 'step-' + step : result || entry.id}>
      <div hidden={ready || !!entry.step && !!demo}>
        <Panel model={original} visible={!demo} />
      </div>
      {demo && <Panel key={demo.scope.dataGeneration} visible={ready} model={demo} onReady={reveal}
        guide={{ step, steps, hidden, replay, jump, moved: () => setJump(undefined), move: setStep, close }} />}
      {result && <SpotlightReveal />}
    </div>
    <ReviewTools scenario={entry} list={() => location.assign(recordList)} reset={() => location.reload()}
      tierButtons={null} available={[]} onAction={ignore} guide={{ steps, step: demo ? step : null, hidden, show,
        toggle: () => demo ? setHidden(!hidden) : show(1),
        address: demo ? new URL(recordUrl('step-' + step), location.href).href : location.href,
        compare: <a href="?fixture=routine&tab=history&work03=1">기존 기록 화면과 비교</a> }} />
  </AppShell>
}

type Guide = {
  step: number; steps: ReturnType<typeof guideSteps>; hidden: boolean; replay: number; jump?: number
  moved: () => void; move: (step: number) => void; close: (result: string) => void
}

// Use the same history keys as StatisticsPanel and RecordFeed. The original stays mounted
// under its own scope, including the selected detail and the last confirmed feed.
function Panel({ model, visible, guide, onReady }: {
  model: RecordModel; visible: boolean; guide?: Guide; onReady?: (ready: boolean) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const { id, scope, today, deload, sessions } = model
  const identity = scope.userId + ':' + scope.dataGeneration
  const query = identity + (deload ? ':DELOAD' : ':GENERAL')
  const [screen] = useScreenHistory('records:' + identity, 'summary')
  const [detail, select] = useScreenHistory<{ id: string } | null>('record-detail:' + identity, null)
  const [month, changeMonth] = useScreenHistory('history-month:' + query, { mode: 'month', anchor: today })
  const [search, changeSearch] = useScreenHistory<HistorySearch>('history-candidates:' + query,
    { scope: 'ROUTINE', query: '', selected: null, region: 'ALL' })
  const [activity, setActivity] = useScreenHistory<PeriodSelection>('activity-period:' + query, { mode: 'week', anchor: today })
  const [muscles, setMuscles] = useScreenHistory<PeriodSelection>('muscle-period:' + query, { mode: 'week', anchor: today })
  const [trend, setTrend] = useScreenHistory('trend:' + query, initialActivitySearch)
  const lastQuery = useRef({ month, search, activity, muscles, trend })
  const fromDetail = useRef({ y: 0, trigger: null as HTMLElement | null })
  const fromMain = useRef(0)
  const main = screen === 'summary' && !detail
  const back = () => navigateBack(() => select(null, true))
  const open = (key: string) => {
    if (detail) return
    fromDetail.current = { y: scrollY, trigger: document.activeElement as HTMLElement }
    select({ id: key })
  }
  const closeSearch = useCallback(() => {
    if (!visible || detail || document.querySelector('dialog[open]')) return false
    const list = root.current?.querySelector<HTMLElement>('.record-search:not([data-persistent]) .search-disclosure[aria-expanded=true]')
    if (!list?.getClientRects().length) return false
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    return true
  }, [detail, visible])
  useLayoutEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && closeSearch()) event.preventDefault()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [closeSearch])
  useNavigationGuard(useCallback(() => !closeSearch(), [closeSearch]), 'records:' + identity)
  const [prepared, setPrepared] = useState(false)
  const ready = useCallback((value: boolean) => {
    if (value) setPrepared(true)
    onReady?.(value)
  }, [onReady])
  const previous = useRef({ screen, detail })
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = { screen, detail }
    if (screen !== 'summary') lastQuery.current = { month, search, activity, muscles, trend }
    if (!visible) return
    if (before.detail && !detail) {
      window.scrollTo({ top: fromDetail.current.y, behavior: 'instant' })
      fromDetail.current.trigger?.focus({ preventScroll: true })
    } else if (screen === 'summary' && before.screen !== screen) {
      window.scrollTo({ top: fromMain.current, behavior: 'instant' })
      if (guide) {
        changeMonth(lastQuery.current.month, true)
        changeSearch(lastQuery.current.search, true)
        setActivity(lastQuery.current.activity, true)
        setMuscles(lastQuery.current.muscles, true)
        setTrend(lastQuery.current.trend, true)
      }
    }
  }, [screen, detail, visible, month, search, guide, changeMonth, changeSearch, activity, muscles, trend, setActivity, setMuscles, setTrend])

  // Direct links enter via the product controls once the initial reads have settled.
  const [entry, setEntry] = useState(id)
  if (!main && entry === 'opening') setEntry('')
  const enteringPage = pages.includes(entry) || ['history','calendar','previous','routine','exercise','search-detail','preserve','deload',
    'initial-history','open-result','open-calendar','detail','opening'].includes(entry)
  useLayoutEffect(() => {
    if (!visible || !prepared || !entry || !root.current) return
    const frame = requestAnimationFrame(() => {
      const button = (selector: string) => root.current?.querySelector<HTMLButtonElement>(selector)
      if (entry === 'opening') return
      if (entry === 'open-calendar' || entry === 'open-result') {
        if (screen !== 'history') return
        button(entry === 'open-calendar' ? '.record-calendar-trigger' : '.record-feed [data-session-id]')?.click()
        setEntry('')
        return
      }
      if (entry === 'initial-history') {
        button('[aria-label="최근 7일 운동 기록"] > div:first-child button')?.click()
        setEntry(id === 'calendar' ? 'open-calendar' : id === 'search-detail' ? 'open-result' : 'opening')
        return
      }
      if (['history','calendar','previous','routine','exercise','search-detail','preserve','deload'].includes(entry)) {
        if (['previous','preserve','deload'].includes(entry)) changeMonth({ mode: 'month', anchor: addDays(today.slice(0, 7) + '-01', -1) }, true)
        if (['routine','exercise','search-detail','preserve'].includes(entry)) {
          const plan = sessions[0].initialPlan
          const exercise = plan.weightExercises[0]
          const routine = entry === 'routine'
          changeSearch({ scope: routine ? 'ROUTINE' : 'EXERCISE', query: '', region: entry === 'preserve' ? 'CHEST' : 'ALL',
            selected: routine ? { id: plan.routineId!, name: plan.routineName } :
              { id: previewExerciseKey(exercise.standardExerciseId), name: exercise.exerciseName } }, true)
        }
        setEntry('initial-history')
        return
      }
      if (pages.includes(entry)) {
        button('button[aria-label="' + analysis[pages.indexOf(entry)] + '"]')?.click()
        setEntry('opening')
        return
      }
      if (entry === 'detail') button('.record-feed [data-session-id]')?.click()
      setEntry('')
    })
    return () => cancelAnimationFrame(frame)
  }, [entry, prepared, visible, screen, main, id, sessions, today, changeMonth, changeSearch])

  useLayoutEffect(() => {
    if (!guide?.jump) return
    if (!main) navigateBack(guide.moved, detail && screen !== 'summary' ? 2 : 1)
    else guide.moved()
  }, [guide, main, detail, screen])
  const panel = <RecordPreview {...model} guide={model} onReady={ready} onOpen={open} selected={detail?.id}
    onBack={back} backLabel={screen === 'history' ? '전체 운동 이력으로' : '기록으로'} />
  return <div ref={root} data-record-source={guide ? 'sample' : 'original'} data-screen={detail ? 'detail' : screen}
    style={enteringPage && main ? { visibility: 'hidden' } : undefined}
    hidden={!visible} onClickCapture={event => {
      if (main) fromMain.current = scrollY
      if (event.target instanceof Element && event.target.closest('button[aria-label="기록으로"]') && closeSearch()) event.stopPropagation()
    }}>
    {guide ? <Spotlight step={guide.step} steps={guide.steps} suspended={!main || !prepared || !visible || !!entry}
      hidden={guide.hidden} returnReady onStep={guide.move} onClose={guide.close} replay={guide.replay}>{panel}</Spotlight> : panel}
  </div>
}
