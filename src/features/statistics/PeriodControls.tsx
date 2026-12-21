import { StatusMark } from '../../components/icons/Glyph.tsx'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../../components/icons/Icon.tsx'
import { chevronLeft, chevronRight } from '../../components/icons/common.tsx'
import { periodCalendar } from '../../components/icons/period.tsx'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { Dialog } from '../../components/Dialog.tsx'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { Button, Card } from '../../components/ui.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { useDelayedPending } from '../../components/useDelayedPending.ts'
import { addDays, dayOfWeek, weekdays, dayStatus } from '../home/model.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import type { DeloadBand } from '../deload/presentation.ts'
import type { Overview, Period } from './api.ts'
import { boundRecordPeriod, localToday, monthMove, navigationTarget, selectedPeriod } from './period-selection.ts'
import type { PeriodSelection } from './period-selection.ts'
import { achievementDisplay } from './display-achievement.ts'
import segmented from '../../components/common-ui/SegmentedControl.module.css'
import activityStyles from './Activity.module.css'

export type CalendarRead = (period: Period, signal: AbortSignal) => Promise<Overview>
export type CalendarBands = {
  bands: readonly DeloadBand[]
  ready: boolean
  issue?: boolean
  pending?: boolean
  accessLost?: boolean
  retry?: () => void
}

const monthLabel = (anchor: string) => anchor.slice(0, 4) + '년 ' + Number(anchor.slice(5, 7)) + '월'
const covered = (bands: readonly DeloadBand[], day: string) => bands.some(band => band.from <= day && day <= band.through)
const emptyBands: readonly DeloadBand[] = []
const monthIssue = '날짜 상태를 불러오지 못했어요.'
type CalendarMonth = { scope: string; first: string; overview: Overview | null; bands: readonly DeloadBand[] }

function CalendarGrid({ month, today, maxDate, anchor, deload, onSelect }: {
  month: CalendarMonth; today: string; maxDate?: string; anchor: string; deload: boolean; onSelect: (day: string) => void
}) {
  const { first, overview, bands } = month
  const count = Number(addDays(monthMove(first, 1), -1).slice(8))
  const byDate = new Map(overview?.plannedDays.map(day => [day.date, day]))
  const actualByDate = new Map(overview?.statistics.days.map(day => [day.date, day]))
  return <div className="record-calendar-grid">
    {weekdays.map(day => <span key={day}>{day}</span>)}
    {Array.from({ length: dayOfWeek(first) - 1 }, (_, index) => <span key={index} />)}
    {Array.from({ length: count }, (_, index) => {
      const day = addDays(first, index)
      const disabled = !!maxDate && day > maxDate
      const weekday = dayOfWeek(day)
      const inDeload = day <= today && !disabled && covered(bands, day)
      const actual = actualByDate.get(day)
      const planned = byDate.get(day)
      const performed = actual && (actual.weights.completedSets !== '0' || actual.cardioActiveMs !== '0')
      const assessed = planned && dayStatus(planned, day, today)
      const status = disabled || deload || inDeload ? undefined : performed
        ? assessed && ['complete', 'partial', 'missed'].includes(assessed.kind) ? assessed : { ...achievementDisplay('FULL'), label: '운동 기록 있음' }
        : assessed?.kind === 'rest' ? assessed : actual ? { mark: '·', label: '운동 기록 없음', kind: 'empty' } : undefined
      const capsule = deload && inDeload
      const start = capsule && (weekday === 1 || index === 0 || !covered(bands, addDays(day, -1)))
      const end = capsule && (weekday === 7 || index === count - 1 || day === today || !covered(bands, addDays(day, 1)))
      const moon = inDeload && (!deload || bands.some(band => band.from === day || !band.ongoing && band.through === day))
      return <button type="button" className="quiet" key={day} aria-label={day} aria-current={day === today ? 'date' : undefined}
        aria-pressed={day === anchor} disabled={disabled} data-deload-day={capsule || undefined}
        data-deload-start={start || undefined} data-deload-end={end || undefined}
        onClick={() => onSelect(day)} title={inDeload ? '디로딩' : status?.label}>
        <span>{index + 1}</span>
        <small aria-hidden={!moon} data-state={status?.kind}>{moon ? <DeloadMoon tone="deload" /> : <StatusMark mark={status?.mark} />}</small>
      </button>
    })}
  </div>
}

export function PeriodControls({ value: selection, onChange, monthOnly = false, weekOnly = false, compact = false, overview, variant, pendingMode, pendingValue,
  today = localToday(), maxDate, navigationDates, calendarBands, readCalendar, deload = false, calendarScope = '', active = true,
  entireHistory = false, changingHistory = false }: {
  value: PeriodSelection; onChange: (value: PeriodSelection) => void; today?: string; monthOnly?: boolean; weekOnly?: boolean; compact?: boolean
  maxDate?: string
  overview?: Overview; variant?: 'activity'; pendingMode?: PeriodSelection['mode']; pendingValue?: PeriodSelection
  navigationDates?: readonly string[]; calendarBands?: CalendarBands; readCalendar?: CalendarRead
  deload?: boolean; calendarScope?: string; active?: boolean
  entireHistory?: boolean; changingHistory?: boolean
}) {
  const value = maxDate ? boundRecordPeriod(selection, maxDate) : selection
  const range = selectedPeriod(value)
  const latestMonth = maxDate && monthMove(maxDate, 0)
  const trigger = useRef<HTMLButtonElement>(null)
  const dismiss = useRef<HTMLButtonElement>(null)
  const calendarBody = useRef<HTMLDivElement>(null)
  const chooseAfterClose = useRef<() => void>(undefined)
  const selectionFrame = useRef<number>(0)
  const finishSelection = useCallback(() => {
    const choose = chooseAfterClose.current
    chooseAfterClose.current = undefined
    // Native popstate listeners can still cancel old reads after the dialog's dismissal callback.
    if (choose) selectionFrame.current = requestAnimationFrame(choose)
  }, [])
  useEffect(() => () => cancelAnimationFrame(selectionFrame.current), [])
  const [wanted, setWanted] = useState<{ first: string; scope: string }>()
  const [published, publish] = useState<CalendarMonth>()
  const [cache, setCache] = useState<{ reader: CalendarRead; day: string; months: Map<string, Overview> }>()
  const [failure, setFailure] = useState<{ first: string; reader: CalendarRead; day: string; message: string; denied: boolean }>()
  const close = useCallback(() => { setWanted(undefined); publish(undefined); setFailure(undefined) }, [setWanted, publish, setFailure])
  const first = active && wanted?.scope === calendarScope && (!latestMonth || wanted.first <= latestMonth) ? wanted.first : undefined
  if (wanted && !first) {
    setWanted(undefined)
    publish(undefined)
    setFailure(undefined)
  }
  const nextMonth = first && monthMove(first, 1)
  const coversMonth = !!first && !!nextMonth && overview?.statistics.fromDate === first && overview.statistics.toDateExclusive === nextMonth
  const useRead = !deload && !!readCalendar
  const currentCache = cache?.reader === readCalendar && cache?.day === today ? cache : undefined
  const readyMonth = !useRead ? null : first ? (coversMonth ? overview : currentCache?.months.get(first)) : undefined
  const issue = failure && failure.first === first && failure.reader === readCalendar && failure.day === today ? failure : undefined
  useEffect(() => {
    if (!first || !nextMonth || !useRead || !readCalendar || readyMonth || issue) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => readCalendar({ fromDate: first, toDateExclusive: nextMonth }, signal))
      .then(result => {
        if (abort.signal.aborted) return
        setCache(previous => {
          const months = new Map(previous?.reader === readCalendar && previous.day === today ? previous.months : undefined)
          months.set(first, result)
          if (months.size > 12) months.delete(months.keys().next().value!)
          return { reader: readCalendar, day: today, months }
        })
      })
      .catch(error => {
        if (abort.signal.aborted) return
        const denied = boundaryError(error) || readAccessDenied(error)
        if (denied) { setCache(undefined); publish(undefined) }
        setFailure({ first, reader: readCalendar, day: today, message: readFailure(error, monthIssue), denied })
      })
    return () => abort.abort()
  }, [first, nextMonth, useRead, readCalendar, readyMonth, issue, today])

  const bandsReady = calendarBands?.ready ?? true
  const bands = calendarBands?.bands ?? emptyBands
  if (first && readyMonth !== undefined && bandsReady && (published?.first !== first || published.scope !== calendarScope
    || published.overview !== readyMonth || published.bands !== bands)) {
    publish({ scope: calendarScope, first, overview: readyMonth, bands })
  }
  const calendar = published?.scope === calendarScope && !issue?.denied && !calendarBands?.accessLost ? published : undefined
  useLayoutEffect(() => {
    if (calendarBody.current) calendarBody.current.scrollTop = 0
  }, [calendar?.first])
  const bandIssue = calendarBands?.issue
  const loading = !!first && !bandIssue && !issue && (readyMonth === undefined || !bandsReady)
  const recovery = useReadRecoveryToast(first ? calendarScope + ':' + first : null, loading || calendarBands?.pending ? 'pending' : issue || bandIssue ? 'failed' : calendar ? 'ready' : 'pending')
  const showLoading = useDelayedPending(loading && !calendar)
  const stepMonth = (direction: number) => {
    if (!first) return
    const target = monthMove(first, direction)
    if (latestMonth && target > latestMonth) return
    setFailure(undefined)
    setWanted({ first: target, scope: calendarScope })
  }
  const previous = navigationTarget(value, today, navigationDates, -1, maxDate ?? null)
  const next = navigationTarget(value, today, navigationDates, 1, maxDate ?? null)
  const move = (anchor?: string) => { if (anchor && !pendingValue) onChange({ ...value, anchor }) }
  const periodLabel = value.mode === 'month'
    ? variant === 'activity' ? value.anchor.slice(0, 7).replace('-', '/') : monthLabel(value.anchor)
    : range.fromDate.slice(5).replace('-', '/') + ' ~ ' + addDays(range.toDateExclusive, -1).slice(5).replace('-', '/')
  const Container = compact ? 'section' : Card
  return <Container className={`record-period${variant === 'activity' ? ' ' + activityStyles.period : ''}`} data-layout={variant} aria-label={monthOnly ? '조회 월' : '조회 기간'}>
    {!monthOnly && !weekOnly && <>{variant !== 'activity' && <h2>조회 기간</h2>}<div className={'record-tabs ' + segmented.segment} data-period-tabs>
      {(['week', 'month'] as const).map(mode => <Button key={mode} aria-pressed={value.mode === mode}
        loading={pendingMode === mode} keepLabelDuringLoading
        onClick={() => { if (pendingValue || value.mode !== mode) onChange({ ...value, mode }) }}>
        {mode === 'week' ? '주간' : '월간'}
      </Button>)}
    </div></>}
    <div className="record-period-row">
      <Button variant="secondary" aria-label="이전 기간" disabled={!previous || entireHistory} pending={!!pendingValue || changingHistory} onClick={() => move(previous)}><Icon icon={chevronLeft} /></Button>
      <b>{entireHistory ? '전체기간 조회' : periodLabel}</b>
      <Button variant="secondary" aria-label="다음 기간" disabled={!next || entireHistory} pending={!!pendingValue || changingHistory} onClick={() => move(next)}><Icon icon={chevronRight} /></Button>
      <Button ref={trigger} variant="secondary" className="record-calendar-trigger" aria-label="달력 열기" aria-haspopup="dialog" aria-expanded={!!first}
        disabled={entireHistory} pending={changingHistory || !!pendingValue}
        onClick={() => setWanted({ first: monthMove(value.anchor, 0), scope: calendarScope })}><Icon icon={periodCalendar} /></Button>
    </div>
    {first && <Dialog surface="calendar" title={calendar ? monthLabel(calendar.first) : '조회 기간 선택'}
      className="record-calendar" busy={loading} onClose={close} onDismissed={finishSelection} dismissOnBackdrop
      initialFocus={dismiss} restoreFocus={trigger} renderHeading={title => <div className="section-heading">
          <button type="button" className="quiet" aria-label="달력 이전 달" disabled={!calendar} onClick={() => stepMonth(-1)}><Icon icon={chevronLeft} /></button>
          <b id={title}>{calendar ? monthLabel(calendar.first) : '조회 기간 선택'}</b>
          <button type="button" className="quiet" aria-label="달력 다음 달" disabled={!calendar || !!latestMonth && calendar.first >= latestMonth} onClick={() => stepMonth(1)}><Icon icon={chevronRight} /></button>
          <button type="button" ref={dismiss} data-calendar-dismiss data-close-text className="quiet" onClick={close}>닫기</button>
        </div>}>
      <div className="record-calendar-body" ref={calendarBody}>
        {calendar && <CalendarGrid month={calendar} today={today} maxDate={maxDate} anchor={value.anchor} deload={deload}
          onSelect={day => {
            if (maxDate && day > maxDate || chooseAfterClose.current) return
            chooseAfterClose.current = () => onChange({ ...value, anchor: day })
            close()
          }} />}
        {showLoading && <p role="status">날짜 상태를 확인하는 중입니다.</p>}
        {(issue || bandIssue) && <div className="calendar-read-issue">
          <p role="status">{issue?.message ?? '디로딩 기간을 불러오지 못했어요.'}</p>
          <RefreshButton failure={issue?.message} onRefresh={() => recovery.retry(() => {
            if (bandIssue) calendarBands?.retry?.()
            if (issue) setFailure(undefined)
          })} />
        </div>}
      </div>
      <Toast toast={recovery.toast} onDismiss={recovery.dismiss} />
    </Dialog>}
  </Container>
}
