import { Glyph } from '../../components/icons/Glyph.tsx'
import { ProgressSegments } from '../../components/common-ui/ProgressSegments.tsx'

import { suggestedApproval } from '../workout-online/approval-weight.ts'
import type { LoadSemantics, LoadType } from '../workout-online/types.ts'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { Button, Card } from '../../components/ui.tsx'
import type { RepeatPointerGuard } from '../../components/repeatPointerGuard.ts'
import { formatDuration } from '../../components/duration.ts'
import { ExerciseSwipe } from './ExerciseSwipe.tsx'
import type { ExerciseSwipeOptions } from './ExerciseSwipe.tsx'
import { WorkoutSaveLabel } from './WorkoutSaveLabel.tsx'
import type { WorkoutSaveStatus } from '../workout-local/save-status.ts'
import type { StartCountdown } from './useStartCountdown.ts'
import { useWorkoutMotion } from './workoutMotion.ts'
import styles from './WorkoutFlow.module.css'

type Step = { id: string; name: string }
type Navigation = { previous?: Step; next?: Step; onGo: (id: string) => void; pending?: boolean }
type RestScreen = { exerciseId: string; intervalId: string; seconds: number }
export type ExerciseScrollPosition = { exerciseId: string; top: number }

const workoutTimeLabel = '전체 운동 시간'
const weightTimeLabel = '누적 웨이트 수행 시간'

function measureWorkoutFrame(frame: HTMLElement, clock: HTMLElement | null, footer: HTMLElement | null) {
  const clockHeight = clock?.getBoundingClientRect().height
  const footerHeight = footer?.getBoundingClientRect().height
  if (clockHeight && frame.style.getPropertyValue('--workout-clock-height') !== clockHeight + 'px') {
    frame.style.setProperty('--workout-clock-height', clockHeight + 'px')
  }
  // Keep the last reservation while the keyboard temporarily hides the footer.
  if (footerHeight || !footer) {
    const height = (footerHeight ?? 0) + 'px'
    if (frame.style.getPropertyValue('--workout-footer-height') !== height) frame.style.setProperty('--workout-footer-height', height)
  }
}

export function WorkoutFrame({ routine, deload, workoutMs, weightTime, position, count, timerHeading = '휴식 시간', timerLabel, timer, flash, restScreen, children, actions, actionsBlocked, footerGuard, onHome, backLabel = '홈', onEnd, paused = false, onRestInteraction, clockRef, navigation, swipe, reviewNote, hidden, cardioFocus, exerciseScroll, feedback, statusMessage, dataStatus, syncing, saveDetails, onDataStatusDetails, phase, swipeDestination }: {
  routine: string; deload: boolean; workoutMs: number; weightTime?: { accumulatedMs: number; emphasized: boolean }; position: number; count: number
  timerHeading?: string; timerLabel: string; timer?: number; flash?: boolean; restScreen?: RestScreen; children: ReactNode; actions?: ReactNode; actionsBlocked?: boolean
  footerGuard?: RepeatPointerGuard
  feedback?: ReactNode
  onHome: () => void; backLabel?: string; onEnd: () => void; onRestInteraction?: () => void
  /** Moving on and finishing wait. The way back stays open. */
  paused?: boolean
  clockRef?: RefObject<HTMLDivElement | null>
  navigation?: Navigation; swipe?: ExerciseSwipeOptions; reviewNote?: ReactNode; hidden?: boolean; cardioFocus?: boolean
  statusMessage?: string; dataStatus?: WorkoutSaveStatus; syncing?: boolean; saveDetails?: ReactNode; onDataStatusDetails?: () => void
  exerciseScroll?: ExerciseScrollPosition | null
  phase?: string
  swipeDestination?: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const ownClock = useRef<HTMLDivElement>(null)
  const footer = useRef<HTMLElement>(null)
  const mouseHover = useRef<{ button: Element; action: string } | null>(null)
  const appliedScroll = useRef<ExerciseScrollPosition | null>(null)
  const restSurface = useRef<HTMLDivElement>(null)
  const restToggle = useRef<HTMLButtonElement>(null)
  const restSurfaceId = useId()
  const [minimizedRests, setMinimizedRests] = useState<Record<string, string | null>>({})
  const [collapsingRest, setCollapsingRest] = useState<string | null>(null)
  const restMinimized = !!restScreen && minimizedRests[restScreen.exerciseId] === restScreen.intervalId
  const restCollapsing = restMinimized && collapsingRest === restScreen.intervalId
  const restInputBlocked = !hidden && !!restScreen && (!restMinimized || restCollapsing)
  const hasActions = !!actions
  useLayoutEffect(() => {
    if (!restCollapsing) return
    // Keep the hit area locked until the visual collapse finishes, even outside the shrinking circle.
    const animation = restSurface.current?.getAnimations()[0]
    let active = true
    const unlockInput = () => { if (active) setCollapsingRest(null) }
    void (animation?.finished ?? Promise.resolve()).then(unlockInput, unlockInput)
    return () => { active = false }
  }, [restCollapsing])
  useLayoutEffect(() => {
    const hovered = mouseHover.current
    if (hovered && (!footer.current?.contains(hovered.button) || hovered.button.textContent !== hovered.action)) {
      hovered.button.removeAttribute('data-mouse-hover')
      mouseHover.current = null
    }
  }, [actions])
  const timeBar = clockRef ?? ownClock
  const currentExercise = swipe?.currentId
  const elapsedHeading = weightTime?.emphasized ? weightTimeLabel : workoutTimeLabel
  const elapsedText = formatDuration(weightTime?.emphasized ? weightTime.accumulatedMs : workoutMs)
  const timerText = timer === undefined ? timerLabel : formatDuration(timer)
  useWorkoutMotion(root, hidden ? null : position, '[data-swipe-current]', 'warmup')
  useWorkoutMotion(root, hidden || phase === undefined ? null : phase, '[data-workout-phase-label], [data-workout-phase-footer] > :not([data-flash])', 'phase')
  useLayoutEffect(() => {
    const frame = root.current, dock = timeBar.current, actionBar = footer.current
    if (!frame || !dock) return
    const observer = new ResizeObserver(() => measureWorkoutFrame(frame, dock, actionBar))
    observer.observe(dock)
    if (actionBar) observer.observe(actionBar)
    return () => observer.disconnect()
  }, [timeBar, hasActions])
  // Read the committed rows before paint and before restoring the next exercise's scroll position.
  useLayoutEffect(() => {
    if (root.current) measureWorkoutFrame(root.current, timeBar.current, footer.current)
  }, [timeBar, actions, cardioFocus, hidden, statusMessage])
  useLayoutEffect(() => {
    root.current?.style.removeProperty('--workout-reveal-min-height')
  }, [currentExercise, hidden])
  useLayoutEffect(() => {
    if (!exerciseScroll || exerciseScroll.exerciseId !== currentExercise || appliedScroll.current === exerciseScroll) return
    appliedScroll.current = exerciseScroll
    const frame = root.current, page = document.scrollingElement
    if (!frame?.getClientRects().length || !page || frame.closest('[data-keyboard-open]') ||
      document.activeElement?.matches('input, textarea, select, [contenteditable]')) return
    // The browser can follow the old bottom edge when the new exercise is taller.
    const limit = Math.max(0, page.scrollHeight - page.clientHeight)
    const target = Math.max(0, Math.min(exerciseScroll.top, limit))
    if (Math.abs(page.scrollTop - target) >= 1) page.scrollTo({ top: target, behavior: 'instant' })
  }, [currentExercise, exerciseScroll])

  return <div className={styles.flow} ref={root} hidden={hidden} data-workout-frame data-fixed-actions={hasActions || undefined}
    data-rest-input-blocked={restInputBlocked || undefined} onClickCapture={event => {
      const target = event.target instanceof Node ? event.target : null
      if (restInputBlocked && !restToggle.current?.contains(target) && !footer.current?.contains(target)) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      onRestInteraction?.()
    }}
    data-weight-focus={!!navigation || undefined} data-cardio-focus={cardioFocus || undefined}>
    <div className={styles.clockDock} ref={timeBar} data-keyboard-header inert={restInputBlocked}>
      <div className={`${styles.clock} ${styles.restFlash}`} data-flash={flash || undefined} aria-label="운동 시간">
        <div>
          {weightTime && <small className={styles.secondaryTime}>
            <span className="sr-only">{weightTime.emphasized ? workoutTimeLabel : weightTimeLabel} </span>
            {formatDuration(weightTime.emphasized ? workoutMs : weightTime.accumulatedMs)}
          </small>}
          <strong data-long-time={elapsedText.length > 8 || undefined}>
            <span className="sr-only">{elapsedHeading} </span>{elapsedText}
          </strong>
        </div>
        <div className={styles.clockProgress}>{dataStatus ? <WorkoutSaveLabel status={dataStatus} syncing={syncing} expanded={!!saveDetails} onDetails={onDataStatusDetails} /> : <small>운동 진행</small>}
          <strong>{position ? `현재 ${position} / ${count}종목` : '준비운동'}</strong>
          <ProgressSegments className={styles.segments} count={count} filled={position} />
        </div>
        <div><small data-workout-phase-label>{timerHeading}</small><strong data-time={timer !== undefined || undefined}
          data-long-time={timer !== undefined && timerText.length > 8 || undefined}>{timerText}</strong></div>
      </div>
      {statusMessage && <p className={styles.statusMessage} role="status">{statusMessage}</p>}
      {saveDetails && <div className={styles.savePanel} data-workout-save-details>{saveDetails}</div>}
    </div>
    <header className={styles.topNav} data-exercise-navigation={!!navigation || undefined} aria-label={navigation ? '운동 종목 이동' : undefined} inert={restInputBlocked}>
      {navigation ? <Button shape="control" variant="quiet" aria-label={navigation.previous ? '이전 운동 · ' + navigation.previous.name : '이전 운동'} disabled={paused || !navigation.previous} pending={navigation.pending} onClick={() => navigation.previous && navigation.onGo(navigation.previous.id)}>
        <Glyph name="previous" /> 이전<small title={navigation.previous?.name}>{navigation.previous?.name ?? '첫 종목'}</small>
      </Button> : <Button shape="control" variant="quiet" onClick={onHome}><Glyph name="previous" /> {backLabel}</Button>}
      <strong title={routine} aria-label={routine}>{deload && <small className={styles.eyebrow}>DELOAD</small>}<span>{routine}</span></strong>
      {navigation ? <Button shape="control" variant="quiet" aria-label={navigation.next ? '다음 운동 · ' + navigation.next.name : '다음 운동'} disabled={paused || !navigation.next} pending={navigation.pending} onClick={() => navigation.next && navigation.onGo(navigation.next.id)}>
        다음 <Glyph name="next" /><small title={navigation.next?.name}>{navigation.next?.name ?? '마지막 종목'}</small>
      </Button> : <Button shape="control" variant="quiet" className={styles.endNavigation} disabled={paused} onClick={onEnd}>종료</Button>}
    </header>
    <div className={styles.controls} inert={restInputBlocked}>
      {reviewNote}
      {swipe ? <ExerciseSwipe options={{ ...swipe, disabled: swipe.disabled || restInputBlocked }} cardio={cardioFocus}
        position={position} skipSlide={!!hidden || restInputBlocked || swipeDestination === currentExercise}>{children}</ExerciseSwipe> : children}
    </div>
    {restScreen && <div className={styles.restDimmer} key={restScreen.intervalId} data-rest-screen data-minimized={restMinimized || undefined}>
      <div id={restSurfaceId} ref={restSurface} className={styles.restSurface} aria-hidden={restMinimized}>
        <RestCountdown seconds={restScreen.seconds} />
      </div>
      <button type="button" ref={restToggle} className={styles.restToggle} aria-controls={restSurfaceId} aria-expanded={!restMinimized}
        aria-label={restMinimized ? '휴식 화면 확장' : '휴식 화면 최소화'} onClick={event => {
          // Safari can leave the workout memo focused after tapping the button.
          event.currentTarget.focus({ preventScroll: true })
          setCollapsingRest(restMinimized ? null : restScreen.intervalId)
          setMinimizedRests(current => ({
            ...current,
            [restScreen.exerciseId]: current[restScreen.exerciseId] === restScreen.intervalId ? null : restScreen.intervalId,
          }))
        }}>
        <span aria-hidden="true" />
      </button>
    </div>}
    {hasActions && <footer className={styles.footer} ref={footer} inert={actionsBlocked} data-workout-phase-footer
      onPointerMove={event => {
        if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return
        const button = event.target.closest('button')
        if (!button || mouseHover.current?.button === button) return
        button.setAttribute('data-mouse-hover', '')
        mouseHover.current = { button, action: button.textContent ?? '' }
      }}
      onPointerOut={event => {
        if (!(event.target instanceof Element)) return
        const button = event.target.closest('button[data-mouse-hover]')
        if (button && !(event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) {
          button.removeAttribute('data-mouse-hover')
          mouseHover.current = null
        }
      }}
      onPointerDownCapture={footerGuard?.pointerDown} onPointerCancelCapture={footerGuard?.pointerCancel}
      onClickCapture={footerGuard?.blocksClick}>{actions}</footer>}
    {feedback && <div className={styles.controls} inert={restInputBlocked}>{feedback}</div>}
  </div>
}

export function Warmup({ next }: { next: { name: string; target: string; equipment?: string } }) {
  return <>
    <Card hero className={styles.warmup} data-workout-warmup>
      <span aria-hidden="true" className={styles.warmupMark}><Glyph name="diagonal" /></span>
      <p className={styles.eyebrow}>준비운동</p>
      <h1>몸을 깨우는 시간.</h1>
      <p className="muted">스트레칭과 워밍업으로<br />자유롭게 준비하세요.</p>
    </Card>
    <Card data-workout-warmup>
      <p className={styles.eyebrow}>다음 운동</p><strong>{next.name}</strong>
      <p className="muted">{next.target}</p>
      {next.equipment && <p className="muted small">{next.equipment}</p>}
    </Card>
  </>
}

export function ExerciseNavigation({ previous, next, onList, onGo, preview = false }: {
  previous?: Step; next?: Step; onList: () => void; onGo: (id: string) => void; preview?: boolean
}) {
  return <nav className={styles.exerciseNav} aria-label="운동 종목 이동">
    <Button shape="control" variant="quiet" disabled={!previous} onClick={preview ? undefined : () => previous && onGo(previous.id)}><Glyph name="previous" /> 이전{previous && <small title={previous.name}>{previous.name}</small>}</Button>
    <Button compact onClick={preview ? undefined : onList}>종목 목록</Button>
    <Button shape="control" variant="quiet" disabled={!next} onClick={preview ? undefined : () => next && onGo(next.id)}>다음 <Glyph name="next" />{next && <small title={next.name}>{next.name}</small>}</Button>
  </nav>
}

export function WeightRecommendation({ direction, kg, provisional = false, loadType = null, loadSemantics, source = 'current', onDismiss }: {
  direction: 'increase' | 'decrease'; kg?: string; provisional?: boolean; loadType?: LoadType | null; loadSemantics?: LoadSemantics; source?: 'current' | 'benchmark'; onDismiss?: () => void
}) {
  const proposal = kg ? suggestedApproval(kg, direction, loadType, loadSemantics) : null
  if (kg && proposal === null) return null
  const assisted = loadSemantics === 'ASSISTANCE'
  const label = assisted ? (direction === 'increase' ? '보조 중량 감소' : '보조 중량 증가')
    : direction === 'increase' ? '증량 가능' : '감량 검토'
  return <div className={styles.recommendation} data-direction={direction} role="status" aria-label={provisional ? '진행 중 잠정 중량 검토' : undefined}
    title={provisional ? '지금까지 저장한 세트를 기준으로 한 안내예요. 최종 평가는 운동을 마친 뒤 전체 계획으로 다시 계산해요.' : undefined}>
    <div><b>{label}{kg && ` · ${kg}kg → ${proposal}kg`}</b>
    <small>{source === 'benchmark' ? '이전 기준 기록' : assisted ? '운동 난이도에 맞춰 보조량을 조절해 보세요.' : direction === 'increase' ? '중량 증가를 고려해 보세요.' : '중량 감소를 고려해 보세요.'}</small></div>
    {onDismiss && <Button shape="control" variant="quiet" aria-label="중량 안내 숨기기" onClick={onDismiss}><Glyph name="close" /></Button>}
  </div>
}

export function RestCountdown({ seconds }: { seconds: number }) {
  return <div className={styles.restCountdown} data-rest-countdown data-warning={seconds <= 10 || undefined}>
    <span>남은 휴식 시간</span><strong>{seconds}<small>초</small></strong>
  </div>
}

/** `onStart` returns undefined when another action is still running. */
export function StartActions({ countdown, onStart, clickAction }: {
  countdown?: StartCountdown; onStart: () => Promise<boolean> | undefined; clickAction?: string
}) {
  useEffect(() => {
    if (!countdown?.due || document.visibilityState !== 'visible') return
    void onStart()?.then(saved => { if (!saved) countdown.stop() })
  })
  const start = <Button variant="primary" className={`${styles.startExercise} ${styles.mainAction}`} data-click-action={clickAction} onClick={() => void onStart()}>
    운동 시작하기{countdown && <span className={styles.startCountdown}><span className="sr-only"> · 자동 시작까지 </span>{Math.floor(countdown.seconds / 60)}:{String(countdown.seconds % 60).padStart(2, '0')}</span>}
  </Button>
  return countdown ? <div className={styles.actions}>
    <Button aria-label="자동 시작 30초 미루기" onClick={countdown.extend}>+30초</Button>
    {start}
  </div> : start
}

export function RestActions({ remaining, flash, onEnd, onExtend, disabled }: {
  remaining: number; flash?: boolean; onEnd: () => void; onExtend: () => void; disabled?: boolean
}) {
  return <>
    {remaining > 0 && remaining <= 10 && <div className={`${styles.prepare} ${styles.restFlashBar}`} data-flash={flash || undefined}>
      <b>다음 세트 준비</b><strong>{remaining}초</strong>
    </div>}
    <div className={styles.actions}>
      <Button shape="control" pending={disabled} onClick={onExtend}>+30초</Button>
      <Button shape="control" variant="primary" className={styles.mainAction} pending={disabled} onClick={onEnd}>휴식 종료</Button>
    </div>
  </>
}
