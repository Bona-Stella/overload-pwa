import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import theme from '../../app/theme.module.css'
import wordmark from '../../assets/OVERLOAD_white_transparent_4x.png'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { ActionButton } from '../../components/common-ui/ActionButton.tsx'
import { CircleCheckMark } from '../../components/common-ui/CircleCheck.tsx'
import { ProgressSegments } from '../../components/common-ui/ProgressSegments.tsx'
import { WeekDateGrid } from '../../components/common-ui/WeekDateGrid.tsx'
import { Glyph } from '../../components/icons/Glyph.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { recordIcons } from '../../components/icons/record.tsx'
import { restAlertIcons } from '../../components/icons/rest-alert.tsx'
import { Card } from '../../components/ui.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { useWelcomePlayback, welcomeGrowthDuration, welcomeGrowthPoints, welcomeGrowthStart, welcomeSlideDuration } from './useWelcomePlayback.ts'
import styles from './WelcomeScreen.module.css'

type WelcomeActions = {
  onStart: () => void
  onDemo?: () => void
  onTerms: () => void
  onPrivacy: () => void
  embedded?: boolean
  hidden?: boolean
  busy?: boolean
  demoNotice?: ReactNode
  feedback?: ReactNode
}

function MiniatureHeading({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return <div className={styles.heading}>
    <span className={styles.headingIcon}>{icon}</span><strong>{title}</strong>{children}
  </div>
}

const weeks = [
  ['PUSH', 'PULL', 'LEGS', '휴식', 'PUSH', 'PULL', '휴식'],
  ['상체', '하체', '휴식', '상체', '하체', '휴식', '휴식'],
].map((plans, week) => ({
  name: `${week + 1}주차 일정`,
  days: plans.map((plan, index) => ({
    date: `2026-12-${String(7 + week * 7 + index).padStart(2, '0')}`,
    weekday: '월화수목금토일'[index],
    label: `${'월화수목금토일'[index]}요일 ${plan}`,
    info: plan,
  })),
}))

type MiniatureProps = { elapsed: number; animate: boolean }

function RoutineMiniature({ elapsed }: MiniatureProps) {
  const week = elapsed >= 1750 ? 1 : 0
  const phase = elapsed >= 2650 ? 'complete' : elapsed >= 2000 ? 'highlight'
    : elapsed >= 1500 ? 'rotate' : elapsed >= 1200 ? 'cue' : 'initial'
  return <Card className={styles.card} data-miniature="routine" data-miniature-phase={phase}>
    <div className={styles.routineHeader}>
      <MiniatureHeading icon={<Icon icon={recordIcons.plan} size={22} />} title="주간 루틴" />
      <span className={styles.cycle} role="img" aria-label="주간 일정 자동 순환">
        <FeedbackIcon name="syncing" size={19} />
      </span>
      <strong className={styles.weekName}>{weeks[week].name}</strong>
    </div>
    <div className={styles.calendar}>
      {weeks.map(({ name, days }, index) => (
        <div key={name} aria-hidden={index !== week} data-week-start={days[0].date}>
          <WeekDateGrid days={days} today={days[0].date} label={name} />
        </div>
      ))}
    </div>
    <div className={styles.detail}><span>월요일</span><strong>벤치 프레스</strong><span>60kg · 3세트</span></div>
  </Card>
}

const repetitions = [[10, 12], [10, 11], [8, 10]]

function WorkoutMiniature({ elapsed, animate }: MiniatureProps) {
  const reps = elapsed >= 1500 ? 10 : elapsed >= 850 ? 9 : 8
  const done = elapsed >= 1870
  const filled = elapsed >= 2110 ? 3 : 2
  return <Card className={styles.card} data-miniature="workout" data-miniature-phase={elapsed >= 2770 ? 'complete' : elapsed >= 850 ? 'progress' : 'initial'}>
    <MiniatureHeading icon={<Icon icon={recordIcons.weight} size={22} />} title="벤치 프레스">
      <strong>60 <small>kg</small></strong>
    </MiniatureHeading>
    <ProgressSegments count={repetitions.length} filled={filled} className={styles.progress} />
    <table className={styles.sets}>
      <thead><tr><th>세트</th><th>이전 기록</th><th>이번 기록</th><th>완료</th></tr></thead>
      <tbody>{repetitions.map(([before, current], index) => {
        const last = index === repetitions.length - 1
        const checked = !last || done
        return <tr key={index} data-last-completed={last && done || undefined}>
          <th scope="row">0{index + 1}</th><td>{before}회</td><td>
            <span key={last ? reps : current} className={styles.count}>
              {last && reps !== 8 && animate && <span data-previous-count aria-hidden="true">{reps - 1}회</span>}
              <span>{last ? reps : current}회</span>
            </span>
          </td>
          <td><CircleCheckMark checked={checked} animated={last && animate} /><span className="sr-only">{checked ? '완료' : '미완료'}</span></td>
        </tr>
      })}</tbody>
    </table>
  </Card>
}

const chartY = (kg: number) => 86 - (kg - 50) * 7.2
const growthLine = welcomeGrowthPoints.map(({ x, kg }, index) => `${index ? 'L' : 'M'}${x} ${chartY(kg)}`).join(' ')
const revealAt = (x: number) => `inset(0 ${100 - x / 3}% 0 0)`

function GrowthMiniature({ elapsed, animate }: MiniatureProps) {
  const progress = Math.max(0, Math.min(1, (elapsed - welcomeGrowthStart) / welcomeGrowthDuration))
  const x = 5 + 290 * progress
  const endIndex = Math.max(1, welcomeGrowthPoints.findIndex(point => point.x >= x))
  const start = welcomeGrowthPoints[endIndex - 1], end = welcomeGrowthPoints[endIndex]
  const kg = start.kg + (end.kg - start.kg) * (x - start.x) / (end.x - start.x)
  const currentKg = Math.round(kg * 2) / 2
  const complete = elapsed >= 2900
  const drawing = animate && elapsed >= welcomeGrowthStart && !complete
  const plot = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const line = plot.current?.querySelector('[data-growth-line]')
    const point = plot.current?.querySelector('[data-growth-point]')
    if (!drawing || !line || !point || typeof line.animate !== 'function' || typeof point.animate !== 'function') return
    const options = { duration: welcomeGrowthDuration, easing: 'linear', fill: 'both' } as const
    const current = [
      line.animate([{ clipPath: revealAt(5) }, { clipPath: revealAt(295) }], options),
      point.animate(welcomeGrowthPoints.map(({ x, kg }) => ({ offset: (x - 5) / 290, left: `${x / 3}%`, top: `${chartY(kg)}%` })), options),
    ]
    return () => { current.forEach(animation => animation.cancel()) }
  }, [drawing])

  return <Card className={styles.card} data-miniature="growth" data-miniature-phase={complete ? 'complete' : elapsed > 500 ? 'progress' : 'initial'}>
    <MiniatureHeading icon={<Icon icon={recordIcons.growth} size={22} />} title="벤치 프레스">
      <span className={styles.growthWeight}><strong>{currentKg}<small> kg</small></strong><span className={styles.tag} data-visible={complete || undefined} aria-hidden={!complete}>+10kg</span></span>
    </MiniatureHeading>
    <div className={styles.chart}>
      <div ref={plot} className={styles.plot} role="img" aria-label={`벤치 프레스 중량 ${currentKg}kg`}>
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 14H300 M0 50H300 M0 86H300" stroke="var(--border-subtle)" strokeDasharray="4 4" />
          <g data-growth-line style={{ clipPath: revealAt(x) }}>
            <path d={`${growthLine} V100 H5Z`} fill="var(--accent-soft)" />
            <path d={growthLine} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        <span data-growth-point className={styles.graphPoint} style={{ left: `${x / 3}%`, top: `${chartY(kg)}%` }} aria-hidden="true" />
      </div>
      <div className={styles.axis}><span>1주차</span><span>4주차</span><strong>8주차</strong></div>
    </div>
  </Card>
}

const comparisonRows = [
  { before: 60, after: 50, unit: 'kg', at: 1420 },
  { before: 3, after: 2, unit: '세트', at: 1780 },
  { before: 10, after: 8, unit: '회', at: 2140 },
]

function DeloadMiniature({ elapsed }: MiniatureProps) {
  const mint = elapsed >= 720
  const comparison = elapsed >= 1210
  return <Card hero className={`${theme.theme} ${styles.card} ${styles.deloadCard}`} data-theme={mint ? 'deload' : undefined}
    data-miniature="deload" data-miniature-phase={elapsed >= 2650 ? 'complete' : mint ? 'progress' : 'initial'}>
    <MiniatureHeading icon={<span className={styles.deloadIcon}><DeloadMoon tone={mint ? 'deload' : 'normal'} /></span>}
      title={elapsed >= 1000 ? '디로딩 주간' : '일반 운동'}>
      <span className={styles.tag}>벤치 프레스</span>
    </MiniatureHeading>
    <div className={styles.comparison}>
      <div className={styles.pair}>
        <span>일반</span><i aria-hidden="true" />
        <strong data-reveal data-visible={comparison || undefined} aria-hidden={!comparison}>디로딩 추천</strong>
      </div>
      {comparisonRows.map(({ before, after, unit, at }) => (
        <div key={unit} className={styles.pair}>
          <b>{before}<small> {unit}</small></b>
          <span data-reveal data-visible={elapsed >= at || undefined} aria-hidden="true"><Glyph name="forward" /></span>
          <b data-reveal data-visible={elapsed >= at || undefined} aria-hidden={elapsed < at}>
            {after}<small> {unit}</small>
          </b>
        </div>
      ))}
    </div>
  </Card>
}

const slides = [
  { name: '루틴 관리', title: '나만의 루틴을 계획하세요', text: '여러 일정을 만들어 매주 자동으로 바꿔 보세요.', Miniature: RoutineMiniature },
  { name: '운동 기록', title: '운동에만 집중하세요', text: '이전 기록을 확인하며 세트별로 기록하세요.', Miniature: WorkoutMiniature },
  { name: '성장 분석', title: '얼마나 성장했는지 확인하세요', text: '운동별 중량 변화를 한눈에 확인할 수 있어요.', Miniature: GrowthMiniature },
  { name: '디로딩', title: '회복까지 계획하세요', text: '운동 기록을 바탕으로 회복 시점을 추천해요.', Miniature: DeloadMiniature },
]

export function WelcomeScreen({ onStart, onDemo, onTerms, onPrivacy, embedded = false, hidden = false, busy = false, demoNotice, feedback }: WelcomeActions) {
  const {
    deck, view, moving, reduced, automatic, paused, togglePause,
    select, interruptScroll, onScroll, onTouchStart, onTouchEnd,
  } = useWelcomePlayback(!hidden && !busy)
  const active = view.index
  const dots = useRef<HTMLDivElement>(null)

  const Container = embedded ? 'section' : 'main'
  return <Container className={`${theme.theme} ${styles.screen}`} hidden={hidden} aria-busy={busy || undefined} aria-label="OVERLOAD 시작">
    <header className={styles.brand}>
      <img src={wordmark} width="3624" height="428" alt="OVERLOAD" />
      <p>기록하고, 더 강해지다.</p>
    </header>
    <section className={styles.showcase} aria-label="주요 기능" aria-roledescription="슬라이드 모음" data-automatic={automatic} data-paused={paused}>
      <div className={styles.deck} ref={deck} data-welcome-deck data-moving={moving || undefined}
        onScroll={onScroll} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}
        onWheel={event => { if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) interruptScroll() }}>
        {slides.map(({ name, title, text, Miniature }, index) => <div key={name} className={styles.slide}
          role="group" aria-label={name} aria-hidden={index !== active} data-playing={index === active && !reduced || undefined}>
          <Miniature elapsed={reduced ? welcomeSlideDuration : index === active ? view.elapsed : 0}
            animate={index === active && !reduced} />
          <h2>{title}</h2><p>{text}</p>
        </div>)}
      </div>
      <div className={styles.indicators}>
        <div className={styles.dots} ref={dots} role="group" aria-label="기능 선택" onKeyDown={event => {
          const move = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
          if (!move) return
          const controls = Array.from(dots.current?.querySelectorAll('button') ?? [])
          const current = controls.findIndex(button => button === event.target)
          if (current < 0) return
          event.preventDefault()
          const index = Math.max(0, Math.min(slides.length - 1, current + move))
          controls[index]?.focus({ preventScroll: true })
          select(index)
        }}>
          {slides.map(({ name }, index) => <button key={name} type="button" aria-label={name}
            aria-current={index === active ? 'step' : undefined} onClick={() => select(index)} />)}
        </div>
        {automatic && <button className={styles.pause} type="button" onClick={togglePause}
          aria-label={paused ? '자동 슬라이드 계속 재생' : '자동 슬라이드 멈추기'}>
          <Icon icon={paused ? restAlertIcons.play : restAlertIcons.pause} size={18} />
        </button>}
      </div>
      <span className="sr-only" role="status">{active + 1} / {slides.length} · {slides[active].name}</span>
    </section>
    <div className={styles.actions}>
      {feedback}
      <ActionButton appearance="primary" disabled={busy} onClick={onStart}>시작하기</ActionButton>
      {onDemo && <ActionButton onClick={onDemo} loading={busy} loadingLabel="데모 시작 중…" aria-describedby={demoNotice ? 'welcome-demo-notice' : undefined}>데모 체험하기</ActionButton>}
      {onDemo && demoNotice}
    </div>
    <footer className={styles.legal}>
      <button type="button" disabled={busy} onClick={onTerms}>이용약관</button><span aria-hidden="true">·</span>
      <button type="button" disabled={busy} onClick={onPrivacy}>개인정보 처리방침</button>
    </footer>
  </Container>
}
