import { useEffect, useState } from 'react'
import { Icon } from '../../components/icons/Icon.tsx'
import { chevronLeft, chevronRight } from '../../components/icons/common.tsx'
import { periodCalendar } from '../../components/icons/period.tsx'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { Button, Card } from '../../components/ui.tsx'
import { addDays, dayOfWeek, weekdays, dayStatus } from '../home/model.ts'
import type { DeloadBand } from '../deload/presentation.ts'
import type { Period, PlannedDay } from './api.ts'
import { localToday, monthMove, navigationTarget, selectedPeriod } from './period-selection.ts'
import type { PeriodSelection } from './period-selection.ts'
import { useRecordPreview } from './RecordDisplayContext.ts'
import segmented from '../../components/common-ui/SegmentedControl.module.css'

export type CalendarRead = (period: Period, signal: AbortSignal) => Promise<PlannedDay[]>

const monthLabel = (anchor: string) => anchor.slice(0, 4) + '년 ' + Number(anchor.slice(5, 7)) + '월'
const covered = (bands: readonly DeloadBand[], day: string) => bands.some(band => band.from <= day && day <= band.through)

export function PeriodControls({ value, onChange, monthOnly = false, compact = false, days, variant, pendingMode, pendingValue,
  today: accountToday, navigationDates, deloadBands, readCalendar }: {
  value: PeriodSelection; onChange: (value: PeriodSelection) => void; today?: string; monthOnly?: boolean; compact?: boolean
  days?: PlannedDay[]; variant?: 'activity'; pendingMode?: PeriodSelection['mode']; pendingValue?: PeriodSelection
  navigationDates?: readonly string[]; deloadBands?: readonly DeloadBand[]; readCalendar?: CalendarRead
}) {
  const preview = useRecordPreview()
  const today = preview?.today ?? accountToday ?? localToday()
  const [calendar, setCalendar] = useState<string | null>(null)
  const [monthData, setMonthData] = useState<{ month: string; reader: CalendarRead; days?: PlannedDay[] }>()
  const [attempt, retry] = useState(0)
  const range = selectedPeriod(value)
  const first = calendar ? monthMove(calendar, 0) : undefined
  const nextMonth = first ? monthMove(first, 1) : undefined
  const monthRange = first && nextMonth ? { fromDate: first, toDateExclusive: nextMonth } : null
  const coversMonth = !!first && !!nextMonth && days?.[0]?.date === first && days.at(-1)?.date === addDays(nextMonth, -1)
  const loaded = monthData && monthData.month === first && monthData.reader === readCalendar ? monthData : undefined
  useEffect(() => {
    if (!first || !nextMonth || !readCalendar || preview || deloadBands || coversMonth) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => readCalendar({ fromDate: first, toDateExclusive: nextMonth }, signal))
      .then(result => { if (!abort.signal.aborted) setMonthData({ month: first, reader: readCalendar, days: result }) })
      .catch(() => { if (!abort.signal.aborted) setMonthData({ month: first, reader: readCalendar }) })
    return () => abort.abort()
  }, [first, nextMonth, readCalendar, preview, deloadBands, coversMonth, attempt])
  const monthDays = monthRange && preview ? preview.overview(monthRange).plannedDays : coversMonth ? days : loaded?.days ?? days
  const monthReadNeeded = !!calendar && !!readCalendar && !coversMonth && !preview && !deloadBands
  const monthFailed = monthReadNeeded && !!loaded && !loaded.days
  const target = (direction: number) => navigationDates
    ? navigationTarget(value, today, navigationDates, direction)
    : value.mode === 'week' ? addDays(range.fromDate, direction * 7) : monthMove(value.anchor, direction)
  const previous = target(-1), next = target(1)
  const move = (anchor?: string) => { if (anchor && !pendingValue) onChange({ ...value, anchor }) }
  const periodLabel = value.mode === 'month'
    ? variant === 'activity' ? value.anchor.slice(0, 7).replace('-', '/') : monthLabel(value.anchor)
    : range.fromDate.slice(5).replace('-', '/') + ' ~ ' + addDays(range.toDateExclusive, -1).slice(5).replace('-', '/')
  const count = nextMonth ? Number(addDays(nextMonth, -1).slice(8)) : 0
  const Container = compact ? 'section' : Card
  return <Container className="record-period" data-layout={variant} aria-label={monthOnly ? '조회 월' : '조회 기간'}>
    {!monthOnly && <>{variant !== 'activity' && <h2>조회 기간</h2>}<div className={`record-tabs ${segmented.segment}`} data-period-tabs>
      {(['week', 'month'] as const).map(mode => <Button key={mode} aria-pressed={value.mode === mode}
        loading={pendingMode === mode} keepLabelDuringLoading
        onClick={() => { if (pendingValue || value.mode !== mode) onChange({ ...value, mode }) }}>
        {mode === 'week' ? '주간' : '월간'}
      </Button>)}
    </div></>}
    <div className="record-period-row">
      <Button variant="secondary" aria-label="이전 기간" disabled={!previous} pending={!!pendingValue} onClick={() => move(previous)}><Icon icon={chevronLeft} /></Button>
      <b>{periodLabel}</b>
      <Button variant="secondary" aria-label="다음 기간" disabled={!next} pending={!!pendingValue} onClick={() => move(next)}><Icon icon={chevronRight} /></Button>
      <Button variant="secondary" className="record-calendar-trigger" aria-label="달력 열기" aria-expanded={!!calendar}
        onClick={() => setCalendar(calendar ? null : value.anchor)}><Icon icon={periodCalendar} /></Button>
    </div>
    {calendar && first && <section className="record-calendar" aria-label="조회 기간 선택" aria-busy={monthReadNeeded && !loaded || undefined}>
      <div className="section-heading">
        <button className="quiet" aria-label="달력 이전 달" onClick={() => setCalendar(monthMove(calendar, -1))}><Icon icon={chevronLeft} /></button>
        <b>{monthLabel(calendar)}</b>
        <button className="quiet" aria-label="달력 다음 달" onClick={() => setCalendar(monthMove(calendar, 1))}><Icon icon={chevronRight} /></button>
        <button data-close-text className="quiet" onClick={() => setCalendar(null)}>닫기</button>
      </div>
      {monthFailed && <div role="status">날짜 상태를 불러오지 못했어요. <button className="quiet" onClick={() => { setMonthData(undefined); retry(value => value + 1) }}>다시 확인</button></div>}
      <div className="record-calendar-grid">
        {weekdays.map(day => <span key={day}>{day}</span>)}
        {Array.from({ length: dayOfWeek(first) - 1 }, (_, index) => <span key={index} />)}
        {Array.from({ length: count }, (_, index) => {
          const day = addDays(first, index)
          const weekday = dayOfWeek(day)
          const planned = monthDays?.find(item => item.date === day)
          const status = planned && dayStatus(planned, day, today)
          const mark = !planned || planned.status === 'BEFORE_REGISTRATION' ? undefined
            : status?.kind === 'planned' || planned.status === 'PENDING' ? '·' : status?.kind === 'unknown' ? '?' : status?.mark
          const inDeload = deloadBands && covered(deloadBands, day)
          const start = inDeload && (weekday === 1 || index === 0 || !covered(deloadBands, addDays(day, -1)))
          const end = inDeload && (weekday === 7 || index === count - 1 || !covered(deloadBands, addDays(day, 1)))
          const boundary = deloadBands?.some(band => band.from === day || !band.ongoing && band.through === day)
          return <button className="quiet" key={day} aria-label={day} aria-current={day === today ? 'date' : undefined}
            aria-pressed={day === value.anchor} data-deload-day={inDeload || undefined}
            data-deload-start={start || undefined} data-deload-end={end || undefined}
            onClick={() => { onChange({ ...value, anchor: day }); setCalendar(null) }} title={inDeload ? '디로딩' : deloadBands ? undefined : status?.label}>
            <span>{index + 1}</span>
            <small aria-hidden="true" data-state={deloadBands ? undefined : status?.kind}>{deloadBands ? boundary && <DeloadMoon /> : mark}</small>
          </button>
        })}
      </div>
    </section>}
  </Container>
}
