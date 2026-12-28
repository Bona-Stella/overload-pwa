import { Glyph, StatusMark } from '../../components/icons/Glyph.tsx'
import { Fragment, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, Ref, SetStateAction } from 'react'
import { compactDuration } from '../../components/duration.ts'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { achievementDisplay } from '../statistics/display-achievement.ts'
import { achievementCount, achievementUncertainty } from '../home/achievement.ts'
import { recordTime } from '../../components/record-time.ts'
import { Button, Card } from '../../components/ui.tsx'
import { RecentWorkoutHeading } from '../../components/common-ui/RecentWorkoutHeading.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { ReadError, EmptyLine, EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { useScreenHistory } from '../../app/navigation.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { ClosedPage, ClosedQuery, ClosedSummary, Scope } from '../workout-online/types.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { addDays, dateInZone } from '../home/model.ts'
import { PeriodControls } from '../statistics/PeriodControls.tsx'
import type { CalendarBands, CalendarRead } from '../statistics/PeriodControls.tsx'
import type { PeriodSelection } from '../statistics/period-selection.ts'
import { recordWeek, mergeRecordPages } from './record-feed.ts'
import { useRecordPreview } from '../statistics/RecordDisplayContext.ts'
import styles from '../statistics/RecordMain.module.css'
import activityStyles from '../statistics/Activity.module.css'
import { boundRecordPeriod, deloadMonths } from '../statistics/period-selection.ts'
import type { StatisticsApi } from '../statistics/api.ts'
import { RecordSearch } from './RecordSearch.tsx'
import type { HistorySearch } from './RecordSearch.tsx'

function RecordCardPlaceholder() {
  return <article className={`session-record-card ${styles.recentCard}`} aria-busy="true" aria-label="운동 기록을 확인하고 있어요.">
   <div className={styles.recentCardHeading} aria-hidden="true"><span className={styles.recordPlaceholder} style={{width:'9em'}} /><span className={styles.recentStatus}><span className={styles.recordPlaceholder} style={{width:'3em'}} /></span><span><Glyph name="next" /></span></div>
   <h4 aria-hidden="true"><span className={styles.recordPlaceholder} style={{width:'4em'}} /></h4>
   <div className={styles.recentFacts} aria-hidden="true"><span className={styles.recordPlaceholder} style={{width:'10em'}} /></div>
  </article>
}

export function SessionRecordCard({ row, onOpen }: { row: ClosedSummary; onOpen: (id: string) => void }) {
  const achievement = row.achievement
  const deload = row.routineId === null
  const status = achievementDisplay(achievement.displayStatus)
  const duration = compactDuration(row.timing.officialWorkoutMs)
  const stamp = recordTime(row.startedAt, row.displayTimeZone, row.workoutDate)
  const date = stamp.replace(/^\d{4}-(\d{2})-(\d{2}) · ([월화수목금토일])요일 · /, '$1.$2 · $3 · ')
  const counts = deload ? [
    achievement.weight.completed ? '웨이트 ' + achievement.weight.completed + '종목' : null,
    achievement.cardio.completed ? '유산소 ' + achievement.cardio.completed + '종목' : null,
  ].filter(Boolean).join(' · ') : [
    achievement.weight.planned ? '웨이트 ' + achievementCount(achievement.weight) + '종목' : null,
    achievement.cardio.planned ? '유산소 ' + achievementCount(achievement.cardio) + '종목' + achievementUncertainty(achievement.cardio) : null,
  ].filter(Boolean).join(' · ')
  const label = status.kind === 'complete' ? '전체 완료' : status.kind === 'partial' ? '부분 완료' : status.label
  return <button type="button" className={`session-record-card ${styles.recentCard}`} data-session-id={row.id} data-session-version={row.version} onClick={() => onOpen(row.id)}>
    <div className={styles.recentCardHeading}>
      <div className={styles.recordDateGroup}><time dateTime={row.startedAt}>{date}</time>{row.recordCorrected && <StatusTag kind="corrected" label="수정됨" />}</div>
      <span className={`record-card-status ${styles.recentStatus}`} data-state={deload ? undefined : status.kind}>
        {!deload && <b aria-hidden="true"><StatusMark mark={status.mark} /></b>}{deload ? '디로딩' : label}</span>
      <span aria-hidden="true"><Glyph name="next" /></span>
    </div>
    <h4>{row.routineName}</h4>
    <div className={styles.recentFacts}>{counts}{counts && ' · '}<span className="record-durations">총 {duration}</span></div>
  </button>
}

export type RecordFeedPage = { key: string; context: string; revision: string; searching: boolean; page: ClosedPage }
const readIssue = '운동 기록을 불러오지 못했어요.'

export function RecordFeed({ api, scope, refreshKey, onOpen, onInvalid, recent = false, timeZone, today: accountToday, cached, onPage,
  enabled = true, feedbackVisible = true, deletedRecords, onViewAll, refreshRef, statistics, searchCache, onReadSettled, sessionScope, calendarBands, readCalendar }: {
  api: WorkoutApi; scope: Scope; refreshKey: string; onOpen: (id: string) => void; onInvalid: (error: unknown) => void
  recent?: boolean; timeZone?: string | null; today?: string; enabled?: boolean; feedbackVisible?: boolean; onViewAll?: () => void; refreshRef?: Ref<() => Promise<void>>
  deletedRecords?: ReadonlySet<string>; statistics?: StatisticsApi
  searchCache?: { page: RecordFeedPage | null; setPage: Dispatch<SetStateAction<RecordFeedPage | null>> }
  cached: RecordFeedPage | null; onPage: Dispatch<SetStateAction<RecordFeedPage | null>>
  onReadSettled?: (settled: boolean) => void
  sessionScope?: import('../statistics/api.ts').RecordSessionScope
  calendarBands?: CalendarBands
  readCalendar?: CalendarRead
}) {
  const preview = useRecordPreview()
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = preview?.today ?? accountToday ?? dateInZone(new Date(), timeZone ?? browserZone)
  const { userId, dataGeneration } = scope
  const identity = userId + ':' + dataGeneration
  const [period, setPeriod] = useScreenHistory<PeriodSelection>('history-month:' + identity + ':' + sessionScope, { mode: 'month', anchor: today })
  const [search, setSearch] = useScreenHistory<HistorySearch>('history-candidates:' + identity + ':' + sessionScope,
    { scope: 'ROUTINE', query: '', selected: null, region: 'ALL' })
  const [open, setOpen] = useState(false)
  const [monthTransition, setMonthTransition] = useState<{ period: PeriodSelection; origin: PeriodSelection } | null>(null)
  const [monthIssue, setMonthIssue] = useState<string | null>(null)
  const target = !recent ? search.selected?.id : undefined
  const searchBy = search.selected?.searchBy ?? search.scope
  const visiblePeriod = boundRecordPeriod(period, today)
  useLayoutEffect(() => {
    if (enabled && !recent && period.anchor > today) setPeriod(value => boundRecordPeriod(value, today), true)
  }, [enabled, recent, period.anchor, today, setPeriod])
  const month = visiblePeriod.anchor.slice(0, 7)
  const request = useMemo<ClosedQuery>(() => {
    if (recent) return { view: 'RECENT_7_DAYS', timeZone: browserZone, sessionScope }
    if (target) return { view: 'SEARCH', searchBy, target, sessionScope }
    return { view: 'MONTH', month, sessionScope }
  }, [recent, browserZone, searchBy, target, month, sessionScope])
  const searching = request.view === 'SEARCH'
  const setSearchPage = searchCache?.setPage
  const setPage = searching && setSearchPage ? setSearchPage : onPage
  const pageCache = searching && searchCache ? searchCache.page : cached
  const canRead = enabled
  const context = JSON.stringify([identity, sessionScope, timeZone ?? browserZone, recent ? today : null])
  const key = JSON.stringify([context, request])
  const revision = refreshKey
  const monthRead = usePageRead(canRead && !recent && !searching)
  const cancelMonthRead = monthRead.cancel
  useLayoutEffect(() => cancelMonthRead, [sessionScope, cancelMonthRead])
  const queuedMonth = canRead && !searching && monthTransition?.origin === period && monthTransition.period.anchor <= today
    ? monthTransition.period : undefined
  if (monthTransition && !queuedMonth) setMonthTransition(null)
  const matching = pageCache?.key === key ? pageCache : null
  const [published, setPublished] = useState<RecordFeedPage | null>(null)
  const ready = matching?.revision === revision ? matching : null
  if (ready && ready !== published) setPublished(ready)
  const displayed = ready ?? (published?.context === context ? published : matching)
  const page = displayed?.page
  const displayedSearch = displayed?.searching ?? false
  const displayedMonth = !displayedSearch && page?.range.fromDate
  const periodShown = displayedMonth && displayedMonth.slice(0, 7) !== month
    ? { ...visiblePeriod, anchor: displayedMonth }
    : visiblePeriod
  const [failure, setFailure] = useState<{ key: string; revision: string; issue: string; cursor?: string } | null>(null)
  const issue = failure?.key === key && failure.revision === revision ? failure : null
  const [pending, setPending] = useState<{ key: string; cursor?: string } | null>(null)
  const loadingMore = pending?.key === key && !!pending.cursor
  const busy = canRead && (pending?.key === key || !issue && matching?.revision !== revision)
  const flight = useRef<AbortController | null>(null)
  const invalid = useRef(onInvalid)
  useEffect(() => { invalid.current = onInvalid }, [onInvalid])
  const load = useCallback(async (cursor?: string) => {
    if (!canRead || flight.current) return
    const abort = new AbortController()
    flight.current = abort
    const attempt = { key, cursor }
    setPending(attempt)
    try {
      const next = await readWithDeadline(abort.signal, signal => api.closed({ userId, dataGeneration }, { ...request, cursor }, signal))
      if (abort.signal.aborted) return
      setPage(old => ({ key, context, revision, searching, page: mergeRecordPages(cursor && old?.key === key ? old.page : undefined, next) }))
      setFailure(null)
    } catch (error) {
      if (abort.signal.aborted) return
      const denied = boundaryError(error) || readAccessDenied(error)
      if (denied) {
        onPage(null)
        setSearchPage?.(null)
        setPublished(null)
      }
      setFailure({ key, revision, issue: readFailure(error, readIssue),
        cursor: denied || (error as {code?: string})?.code === 'INVALID_REQUEST' ? undefined : cursor })
      if (boundaryError(error)) invalid.current(error)
    } finally {
      if (flight.current === abort) flight.current = null
      setPending(current => current === attempt ? null : current)
    }
  }, [api, userId, dataGeneration, canRead, key, context, request, revision, searching, setPage, onPage, setSearchPage])
  const loadedRevision = matching?.revision
  useEffect(() => {
    const timer = canRead && loadedRevision !== revision
      ? window.setTimeout(() => void load(), 0)
      : undefined
    return () => {
      clearTimeout(timer)
      flight.current?.abort()
      flight.current = null
    }
  }, [canRead, load, loadedRevision, revision])
  useImperativeHandle(refreshRef, () => load, [load])

  function changeMonth(next: PeriodSelection) {
    if (next.anchor > today || searching || displayedSearch) return
    setMonthIssue(null)
    if (queuedMonth) return
    if (next.anchor.slice(0, 7) === month) {
      monthRead.cancel()
      setMonthTransition(null)
      setPeriod(next, true)
      return
    }
    setMonthTransition({ period: next, origin: period })
    const target: ClosedQuery = { view: 'MONTH', month: next.anchor.slice(0, 7), sessionScope }
    void monthRead.read(signal => api.closed(scope, target, signal), result => {
      flight.current?.abort()
      onPage({ key: JSON.stringify([context, target]), context, revision, searching: false, page: result })
      setMonthTransition(null)
      setPeriod(next, true)
    }, error => {
      setMonthTransition(null)
      if (boundaryError(error) || readAccessDenied(error)) {
        onPage(null)
        setSearchPage?.(null)
        setPublished(null)
      }
      if (boundaryError(error)) invalid.current(error)
      setMonthIssue(readFailure(error, readIssue))
    })
  }

  const rows = page?.sessions.filter(row => !deletedRecords?.has(row.id)) ?? []
  const hasVerifiedPage = !!page
  const settled = enabled && !busy && (!!hasVerifiedPage || !!issue)
  useLayoutEffect(() => { onReadSettled?.(settled) }, [onReadSettled, settled])
  const feedback = useReadErrorToast(enabled ? monthIssue ?? (hasVerifiedPage && !busy ? issue?.issue : undefined) : undefined)
  const recovery = useReadRecoveryToast(enabled && feedbackVisible ? key + ':' + revision : null, busy ? 'pending' : issue ? 'failed' : hasVerifiedPage ? 'ready' : 'pending', '운동 기록을 불러왔어요.')
  const retry = <RefreshButton appearance={hasVerifiedPage ? 'refresh' : 'retry'} disabled={!enabled} loading={busy} failure={!hasVerifiedPage ? issue?.issue : null} onRefresh={() => recovery.retry(() => void load(issue?.cursor))} />
  const range = page?.range
  return <section className={`stack record-feed ${recent ? '' : activityStyles.page}`} aria-label={recent ? '최근 7일 운동 기록' : '전체 운동 이력'}>
    {recent && <RecentWorkoutHeading range={range?.fromDate && range.toDateExclusive ? `${range.fromDate.slice(2)} ~ ${addDays(range.toDateExclusive, -1).slice(2)}` : undefined} onViewAll={onViewAll} />}
    {!recent && <Card className={activityStyles.trend}>
      <PeriodControls variant="activity" value={periodShown} pendingValue={queuedMonth} onChange={changeMonth}
        entireHistory={displayedSearch} changingHistory={searching !== displayedSearch || periodShown !== visiblePeriod}
        today={today} maxDate={today} active={enabled} calendarScope={JSON.stringify([identity, sessionScope, timeZone ?? browserZone])}
        calendarBands={calendarBands} deload={sessionScope === 'DELOAD'}
        navigationDates={sessionScope === 'DELOAD' ? deloadMonths(calendarBands?.bands ?? []) : undefined} readCalendar={readCalendar} monthOnly compact />
      {statistics && <RecordSearch api={api} statistics={statistics} scope={scope} timeZone={timeZone ?? browserZone}
        revision={revision} enabled={enabled} feedbackVisible={feedbackVisible} open={open} onOpen={setOpen} search={search} sessionScope={sessionScope}
        onChange={value => setSearch(value, true)} onInvalid={onInvalid} />}
    </Card>}
    <div className="stack" aria-busy={busy || !!queuedMonth || undefined}>
      {!hasVerifiedPage && (issue ? recent ? <Card><ReadError action={retry} /></Card> : <ReadError layout="page" title="운동 기록을 불러오지 못했어요" action={retry} /> : <RecordCardPlaceholder />)}
      {hasVerifiedPage && !rows.length && (recent ? <Card><EmptyLine icon={<FeedbackIcon name="record" size={20} />} title="최근 7일간 운동 기록이 없어요" /></Card>
        : <EmptyState compact={!!displayedSearch} icon={<FeedbackIcon name={displayedSearch ? 'search' : 'record'} size={24} />}
          title={displayedSearch ? '검색 결과가 없어요' : '선택한 기간에 운동 기록이 없어요'} />)}
      {rows.map((row, index) => {
        const week = recordWeek(row.recordDate)
        const header = !recent && (index === 0 || week.key !== recordWeek(rows[index - 1].recordDate).key)
        return <Fragment key={row.id}>{header && <div className="record-week"><b>{week.title}</b><hr /><span>{week.range}</span></div>}
          <SessionRecordCard row={row} onOpen={onOpen} />
        </Fragment>
      })}
    </div>
    {page?.nextCursor && <Button loading={loadingMore} pending={!!queuedMonth || displayed?.key !== key || busy && !loadingMore} disabled={!enabled || !!issue && !issue.cursor}
      onClick={() => void load(page.nextCursor!)}>이전 기록 더 불러오기</Button>}
    {issue && hasVerifiedPage && retry}
    <Toast toast={feedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </section>
}
