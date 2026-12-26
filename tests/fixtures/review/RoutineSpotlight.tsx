import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { PresetAssignmentEditor } from '../../../src/features/statistics/WeeklySchedulePanel.tsx'
import type { Assignment } from '../../../src/features/statistics/weekly-schedule.ts'
import { sameAssignments } from '../../../src/features/workout-online/routine-schedule.ts'
import { initialOnboardingData } from './onboarding-data.ts'
import { mockScheduleWrite } from './preset-mock.ts'
import { reviewSample, routineSummary } from './routine-samples.ts'
import type { ReviewData } from './routine-samples.ts'
import { ReviewTools } from './ReviewTools.tsx'
import RoutinePreview from './RoutinePreview.tsx'
import { Spotlight, SpotlightReveal } from './SpotlightGuide.tsx'
import styles from './OnboardingPreview.module.css'

// A new document reconstructs its scenario from the URL. A previous editor route
// cannot be restored without the corresponding in-memory sample.
if (history.state?.overloadNavigation) {
  const { overloadNavigation, ...state } = history.state
  history.replaceState({ ...state, overloadNavigation: { index: overloadNavigation.index, values: {} } }, '')
}

const listUrl = '?fixture=spotlight-routines'
const url = (id: string) => listUrl + '&scenario=' + id
const weekdays = ['월', '화', '수', '목', '금', '토', '일']
const dayGroup = 'form[aria-label="주간 일정 편집"] fieldset:last-of-type'
const firstCard = '[data-general-list] article:has([data-routine-detail])'
const save = 'form[aria-label="주간 일정 편집"] button[type="submit"]'
const steps = [
  { step: 1, label: 'STEP 1 새 루틴 만들기', target: '[data-general-list] > header button',
    title: '나만의 루틴을 만들어 보세요', body: '운동 종목과 세트, 목표 횟수를 설정해 자주 사용하는 루틴을 만들 수 있어요.' },
  { step: 2, label: 'STEP 2 저장된 루틴 관리', target: firstCard, panel: '[data-dropdown-panel]', radius: 18, example: true,
    title: '저장한 루틴을 관리해요', body: '루틴을 눌러 운동 구성을 확인하고, 더보기 메뉴에서 수정하거나 삭제할 수 있어요.' },
  { step: 3, label: 'STEP 3 주간 일정 편집', target: '[data-schedule-edit]', example: true,
    title: '매주 반복할 일정을 설정해 보세요', body: '요일별로 루틴을 배정하면 홈에서 오늘 할 운동을 바로 확인할 수 있어요.' },
  { step: 4, label: 'STEP 4 요일별 루틴 배정', group: dayGroup, panel: '[data-dropdown-panel]', radius: 12, example: true,
    target: dayGroup + ' > div[data-spot-target]',
    title: '운동할 요일을 선택하세요', body: '요일마다 원하는 루틴을 배정하고, 운동하지 않는 날은 휴식으로 설정하세요.' },
  { step: 5, label: 'STEP 5 일정 저장', target: save, example: true,
    title: '설정한 일정을 저장하세요', body: '진행 중인 주간 일정에 저장한 내용은 홈과 주간 일정에 반영돼요.' },
]
const unchangedSteps = steps.map(item => item.step === 5 ? {
  ...item, title: '저장할 변경 사항이 없어요',
  body: '모든 요일이 기존 일정과 같아요. 운동할 요일을 변경하려면 이전으로 돌아가세요.',
} : item)

const entries = [
  { id: 'start', title: '전체 가이드 처음부터 실행', step: 1 },
  ...steps.map(({ step, label }) => ({ id: 'step-' + step, title: label, step })),
  { id: 'detail', title: '루틴 상세 화면', step: 2 },
  { id: 'menu', title: '루틴 더보기 메뉴', step: 2 },
  { id: 'choices', title: '요일별 루틴 선택 목록', step: 4 },
  { id: 'confirm', title: '주간 일정 저장 확인 모달', step: 5 },
  { id: 'saved', title: '일정 저장 후 루틴 탭', step: null },
  { id: 'home', title: '일정 저장 후 홈 반영 화면', step: null },
  { id: 'complete', title: '가이드 완료 후 원래 루틴 탭', step: null },
  { id: 'skip', title: '가이드 건너뛰기 후 원래 루틴 탭', step: null },
  { id: 'one', title: '진입 전 루틴 1개', step: 1 },
  { id: 'many', title: '진입 전 여러 루틴', step: 1 },
  { id: 'planned', title: '진입 전 주간 일정 배정됨', step: 1 },
].map((entry, i) => ({ ...entry, number: String(i + 1).padStart(2, '0') }))

function original(id: string) {
  if (id === 'planned') return reviewSample('normal')
  const data = reviewSample(id === 'one' || id === 'many' ? 'unassigned' : 'empty')
  if (id !== 'one' && id !== 'many') data.schedule.presets[0].name = '기본 주간 일정'
  if (id === 'one') data.routines = data.routines.slice(0, 1)
  return data
}

function samples() {
  const { routines, schedule } = initialOnboardingData({ ...entries[0], count: 3, plan: 'rest' })
  return { ...reviewSample('empty'), schedule, routines, applied: true }
}

function publish(data: ReviewData, assignments: Assignment[]) {
  const base = data.schedule
  const preset = base.presets[0]
  const schedule = mockScheduleWrite(base, base.version, { type: 'assign', id: preset.id, version: preset.version, assignments }, false)
  return { ...data, schedule, applied: true }
}

function firstApplication({ schedule }: ReturnType<typeof samples>) {
  return schedule.appliedVersion === null && schedule.presets[0].id === schedule.activeId
}

type Draft = Partial<Record<number, string>>
function assignments(data: ReviewData, draft: Draft, fill: boolean) {
  return weekdays.flatMap((_, index) => {
    // An explicit rest is an empty ID. Only untouched days get an example.
    const routineId = draft[index] ?? (fill && index % 2 === 0 ? data.routines[index / 2]?.id : undefined)
    return routineId ? [{ dayOfWeek: index + 1, routineId }] : []
  })
}

type DayPosition = { index: number; width: number; height: number; scroll: number }

// The product editor snapshots its draft on mount. Then restore the real comparison
// base before paint, keeping the same preset ID/version and the editor's own draft.
function GuideEditor({ data, initial, position, onPick, onSave, onBack }: {
  data: ReturnType<typeof samples>; initial: Assignment[]; position?: DayPosition; onPick: (index: number, id: string) => void
  onSave: (values: Assignment[]) => void; onBack: () => void
}) {
  const { schedule, routines } = data
  const [base, setBase] = useState(() => ({ ...schedule, presets: [{ ...schedule.presets[0], assignments: initial }] }))
  const mounted = useCallback((element: HTMLDivElement | null) => {
    if (!element) return
    setBase(schedule)
    const rows = element.querySelectorAll(dayGroup + ' > div')
    const index = position?.index ?? 0
    rows[index]?.setAttribute('data-spot-target', '')
    // Restore a matching viewport before the layer measures and clamps the row.
    const sameSize = position?.width === innerWidth && position.height === innerHeight
    window.scrollTo({ top: sameSize ? position.scroll : 0, behavior: 'instant' })
  }, [position, schedule])
  useLayoutEffect(() => {
    const follow = () => {
      const group = document.querySelector(dayGroup)
      const card = document.querySelector<HTMLElement>('[data-guide-step="4"] [role=dialog]')
      if (!group || !card || !card.offsetHeight || group.querySelector('[data-open=true]')) return
      const rows = [...group.children]
      const firstVisible = scrollY <= 0 ? rows[0] : rows.find(row => row.getBoundingClientRect().top >= card.offsetHeight + 26)
      const current = group.querySelector('[data-spot-target]')
      if (!current || !firstVisible || firstVisible === current) return
      const rect = current.getBoundingClientRect()
      if (rect.top >= card.offsetHeight + 26 && rect.bottom <= innerHeight - 15) return
      current.removeAttribute('data-spot-target')
      firstVisible.setAttribute('data-spot-target', '')
    }
    window.addEventListener('scroll', follow)
    return () => window.removeEventListener('scroll', follow)
  }, [])
  const day = (target: EventTarget) => target instanceof Element ? target.closest(dayGroup + ' > div') : null
  const mark = (target: EventTarget) => {
    const row = day(target)
    if (!row || row.hasAttribute('data-spot-target')) return
    row.parentElement?.querySelector('[data-spot-target]')?.removeAttribute('data-spot-target')
    row.setAttribute('data-spot-target', '')
  }
  return <div ref={mounted} onFocusCapture={event => mark(event.target)} onClickCapture={event => {
    mark(event.target)
    const row = day(event.target)
    const option = event.target instanceof Element && event.target.closest<HTMLElement>('[role=option][data-value]')
    if (row?.parentElement && option) onPick([...row.parentElement.children].indexOf(row), option.dataset.value!)
  }}>
    <PresetAssignmentEditor base={base} current={schedule} id={schedule.activeId} routines={routines.map(routineSummary)}
      busy={false} readOnly={false}
      initialApply={firstApplication(data)} onSelect={() => {}} onReload={() => {}}
      onClose={onBack} onSave={async values => { onSave(values); return true }} />
  </div>
}

export default function RoutineSpotlight() {
  const requested = new URLSearchParams(location.search).get('scenario')
  const entry = entries.find(item => item.id === requested)
  if (entry) return <Tour entry={entry} />
  return <AppShell authenticated focused tab="routines" onNavigate={() => {}}>
    <section className={styles.catalog}>
      <a href="?">공통 UI Preview</a>
      <h1>루틴 및 주간 일정 스팟라이트 가이드</h1>
      <p>FREE 회원의 루틴 탭에서 시작합니다. 예시 일정은 이 화면에서만 변경됩니다.</p>
      <nav aria-label="루틴 가이드 검수 목록">{['가이드와 직접 조작', '진입 전 상태 복원'].map((label, index) =>
        <section key={label}><h2>{label}</h2><ul>{(index ? entries.slice(14) : entries.slice(0, 14)).map(item =>
          <li key={item.id}><a href={url(item.id)}><span>{item.number}</span>{item.title}</a></li>)}</ul></section>)}</nav>
      <a href="?fixture=spotlight">첫 운동 스팟라이트 가이드</a>
    </section>
  </AppShell>
}

function Tour({ entry }: { entry: typeof entries[number] }) {
  const demo = useMemo(() => samples(), [])
  const seed = useMemo(() => entry.id === 'saved' || entry.id === 'home'
    ? publish(demo, assignments(demo, {}, true)) : original(entry.id), [demo, entry])
  const [step, setStep] = useState(entry.step)
  const empty = useMemo(() => ({ ...demo, routines: [], applied: false }), [demo])
  const [draft, setDraft] = useState<Draft>({})
  const [filled, setFilled] = useState(entry.step === 5)
  const [hidden, setHidden] = useState(false)
  const [advance, setAdvance] = useState(false)
  const [run, setRun] = useState(0)
  const [result, setResult] = useState('')
  const [reveal, setReveal] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<DayPosition>()
  const initial = assignments(demo, draft, filled)
  const active = demo.schedule.presets[0]
  const unchanged = step === 5 && !firstApplication(demo) && sameAssignments(active.assignments, initial)
  const go = (next: number) => {
    if (step === 4) {
      const row = root.current?.querySelector(dayGroup + ' > [data-spot-target]')
      if (row?.parentElement) setPosition({ index: [...row.parentElement.children].indexOf(row),
        width: innerWidth, height: innerHeight, scroll: scrollY })
    }
    if (next === 5) setFilled(true)
    setAdvance(false)
    setStep(next)
  }
  const show = (next: number) => {
    if (!step) { location.assign(url('step-' + next)); return }
    setHidden(false)
    setRun(value => value + 1)
    go(next)
    if (next === 1) {
      setPosition(undefined)
      setDraft({})
      setFilled(false)
    }
  }
  useLayoutEffect(() => {
    if (!result) return
    window.scrollTo(0, 0)
    root.current?.querySelector<HTMLElement>(steps[0].target)?.focus({ preventScroll: true })
  }, [result])
  useLayoutEffect(() => {
    const selector = new Map([
      ['menu', firstCard + ' [data-dropdown="action"] > button'], ['detail', firstCard + ' [data-routine-detail]'],
      ['choices', dayGroup + ' [data-dropdown-label]'], ['confirm', save],
    ]).get(entry.id)
    if (!selector) return
    const frame = requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(selector)?.click())
    return () => cancelAnimationFrame(frame)
  }, [entry])
  const review = entries.find(item => item.id === (step ? 'step-' + step : result)) ?? entry
  const tools = <ReviewTools scenario={review} list={() => location.assign(listUrl)} reset={() => location.reload()}
    tierButtons={null} available={[]} onAction={() => {}} guide={{ steps, step, hidden, show,
      address: new URL(url(step === entry.step && !run ? entry.id : review.id), location.href).href,
      compare: <a href="?fixture=routine">기존 루틴 화면과 비교</a>,
      toggle: () => step ? setHidden(!hidden) : show(1) }} />
  return <div ref={root} data-routine-guide={result || (step ? 'step-' + step : entry.id)}>
    <RoutinePreview defaultScenario="empty" defaultTab={entry.id === 'home' ? 'home' : 'routines'} tour={{
      seed, tools: <>{reveal && <SpotlightReveal />}{tools}</>, editing: !!step && step >= 4,
      example: step ? step === 1 ? empty : demo : undefined,
      explore: () => setStep(null), schedule: () => setAdvance(true),
      render: (list, commit) => <Spotlight key={run} steps={unchanged ? unchangedSteps : steps} step={step!} hidden={hidden} advance={advance}
        returnReady onStep={go} onClose={reason => { setReveal(step !== 1 && !hidden); setResult(reason); setStep(null); setDraft({}); setFilled(false) }}>
        <section className="stack workout-online" aria-label="루틴" data-tab-overview={step! <= 3 || undefined}>
          {step! <= 3 ? list : <GuideEditor key={step} data={demo} position={step === 4 ? position : undefined} initial={initial}
            onPick={(index, id) => setDraft(previous => ({ ...previous, [index]: id }))}
            onBack={() => go(3)} onSave={values => {
              commit(publish(demo, values))
              setStep(null)
              setResult('saved')
            }} />}
        </section>
      </Spotlight>,
    }} />
  </div>
}
