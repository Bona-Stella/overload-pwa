import { Fragment, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, Ref, SetStateAction } from 'react'
import { iconGlyphs } from '../../components/icons/glyphs.ts'
import { compactDuration } from '../../components/duration.ts'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { achievementDisplay } from '../statistics/display-achievement.ts'
import { achievementCount, achievementUncertainty } from '../home/achievement.ts'
import { recordTime } from '../../components/record-time.ts'
import { Button, Card } from '../../components/ui.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { ContentError, EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useScreenHistory } from '../../app/navigation.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { ClosedPage, ClosedQuery, ClosedSummary, Scope } from '../workout-online/types.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { addDays } from '../home/model.ts'
import { PeriodControls } from '../statistics/PeriodControls.tsx'
import type { PeriodSelection } from '../statistics/period-selection.ts'
import { recordWeek, mergeRecordPages } from './record-feed.ts'
import { useRecordPreview } from '../statistics/RecordDisplayContext.ts'
import styles from '../statistics/RecordMain.module.css'
import activityStyles from '../statistics/Activity.module.css'
import type { StatisticsApi } from '../statistics/api.ts'
import { RecordSearch } from './RecordSearch.tsx'
import type { HistorySearch, ScopedRecordCandidate } from './RecordSearch.tsx'

function RecordCardPlaceholder() {
  return <article className={`session-record-card ${styles.recentCard}`} aria-busy="true" aria-label="운동 기록을 확인하는 중입니다.">
   <div className={styles.recentCardHeading} aria-hidden="true"><span className={styles.recordPlaceholder} style={{width:'9em'}} /><span className={styles.recentStatus}><span className={styles.recordPlaceholder} style={{width:'3em'}} /></span><span>{iconGlyphs.next}</span></div>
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
        {!deload && <b aria-hidden="true">{status.mark}</b>}{deload ? '디로딩' : label}</span>
      <span aria-hidden="true">{iconGlyphs.next}</span>
    </div>
    <h4>{row.routineName}</h4>
    <div className={styles.recentFacts}>{counts}{counts && ' · '}<span className="record-durations">총 {duration}</span></div>
  </button>
}

export type RecordFeedPage = { key: string; revision: string; page: ClosedPage }
export type ScopedRecordFeed = {
  id: string; from: string; through: string; rows?: ClosedSummary[]; candidates: ScopedRecordCandidate[]
  failed: boolean; retry: () => void
}
const readIssue = '운동 기록을 불러오지 못했어요.'

export function RecordFeed({ api, scope, refreshKey, onOpen, onInvalid, recent = false, timeZone, cached, onPage,
  enabled = true, deletedRecords, onViewAll, refreshRef, statistics, searchCache, onReadSettled, generalOnly = false, scoped }: {
  api: WorkoutApi; scope: Scope; refreshKey: string; onOpen: (id: string) => void; onInvalid: (error: unknown) => void
  recent?: boolean; timeZone?: string | null; enabled?: boolean; onViewAll?: () => void; refreshRef?: Ref<() => Promise<void>>
  deletedRecords?: ReadonlySet<string>; statistics?: StatisticsApi
  searchCache?: { page: RecordFeedPage | null; setPage: Dispatch<SetStateAction<RecordFeedPage | null>> }
  cached: RecordFeedPage | null; onPage: Dispatch<SetStateAction<RecordFeedPage | null>>
  onReadSettled?: (settled: boolean) => void
  generalOnly?: boolean
  scoped?: ScopedRecordFeed
}) {
  const preview = useRecordPreview()
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = preview?.today ?? new Intl.DateTimeFormat('sv-SE', { timeZone: timeZone ?? browserZone }).format(new Date())
  const { userId, dataGeneration } = scope
  const identity = userId + ':' + dataGeneration
  const [period, setPeriod] = useScreenHistory<PeriodSelection>('history-month:' + identity + (scoped ? ':period:' + scoped.id : ''), { mode: 'month', anchor: scoped?.through ?? today })
  const [search, setSearch] = useScreenHistory<HistorySearch>('history-candidates:' + identity + (scoped ? ':period:' + scoped.id : generalOnly ? ':general' : ''),
    { scope: 'ROUTINE', query: '', selected: null, region: 'ALL' })
  const [open, setOpen] = useState(false)
  const editing = !recent && open
  const [monthTransition, setMonthTransition] = useState<{ period: PeriodSelection; origin: PeriodSelection } | null>(null)
  const [monthIssue, setMonthIssue] = useState<string | null>(null)
  const target = !recent ? search.selected?.id : undefined
  const visiblePeriod = scoped && (period.anchor.slice(0, 7) < scoped.from.slice(0, 7) || period.anchor.slice(0, 7) > scoped.through.slice(0, 7))
    ? { ...period, anchor: scoped.through } : period
  const month = visiblePeriod.anchor.slice(0, 7)
  const request = useMemo<ClosedQuery>(() => {
    if (recent) return { view: 'RECENT_7_DAYS', timeZone: browserZone }
    if (target) return { view: 'SEARCH', searchBy: search.scope, target }
    return { view: 'MONTH', month }
  }, [recent, browserZone, search.scope, target, month])
  const searching = request.view === 'SEARCH'
  const setPage = searching && searchCache ? searchCache.setPage : onPage
  const pageCache = searching && searchCache ? searchCache.page : cached
  const canRead = enabled && !editing && !scoped
  const key = JSON.stringify([identity, request, recent ? today : null])
  const revision = refreshKey
  const monthRead = usePageRead(canRead && !recent && !searching)
  const queuedMonth = canRead && !searching && monthTransition?.origin === period ? monthTransition.period : undefined
  if (monthTransition && !queuedMonth) setMonthTransition(null)
  const matching = pageCache?.key === key ? pageCache : null
  const page = matching?.page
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
      setPage(old => ({ key, revision, page: mergeRecordPages(cursor && old?.key === key ? old.page : undefined, next) }))
      setFailure(null)
    } catch (error) {
      if (abort.signal.aborted) return
      const denied = boundaryError(error) || readAccessDenied(error)
      if (denied) setPage(null)
      setFailure({ key, revision, issue: readFailure(error, readIssue),
        cursor: denied || (error as {code?: string})?.code === 'INVALID_REQUEST' ? undefined : cursor })
      if (boundaryError(error)) invalid.current(error)
    } finally {
      if (flight.current === abort) flight.current = null
      setPending(current => current === attempt ? null : current)
    }
  }, [api, userId, dataGeneration, canRead, key, request, revision, setPage])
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
  const scopedRetry = scoped?.retry
  useImperativeHandle(refreshRef, () => async () => { if (scopedRetry) scopedRetry(); else await load() }, [scopedRetry, load])

  function changeMonth(next: PeriodSelection) {
    setMonthIssue(null)
    if (scoped) {
      if (next.anchor.slice(0, 7) >= scoped.from.slice(0, 7) && next.anchor.slice(0, 7) <= scoped.through.slice(0, 7)) setPeriod(next, true)
      return
    }
    if (next.anchor.slice(0, 7) === month) {
      monthRead.cancel()
      setMonthTransition(null)
      setPeriod(next, true)
      return
    }
    setMonthTransition({ period: next, origin: period })
    const target: ClosedQuery = { view: 'MONTH', month: next.anchor.slice(0, 7) }
    void monthRead.read(signal => api.closed(scope, target, signal), result => {
      flight.current?.abort()
      setPage({ key: JSON.stringify([identity, target, null]), revision, page: result })
      setMonthTransition(null)
      setPeriod(next, true)
    }, error => {
      setMonthTransition(null)
      if (boundaryError(error) || readAccessDenied(error)) setPage(null)
      if (boundaryError(error)) invalid.current(error)
      setMonthIssue(readFailure(error, readIssue))
    })
  }

  const matchedIds = searching && scoped ? scoped.candidates.find(item => item.id === target)?.records ?? [] : null
  const firstRecentDate = scoped && scoped.from > addDays(scoped.through, -6) ? scoped.from : scoped && addDays(scoped.through, -6)
  const rows = (scoped ? scoped.rows : page?.sessions)?.filter(row => !deletedRecords?.has(row.id)
    && (!generalOnly || row.routineId !== null) && (!matchedIds || matchedIds.includes(row.id))
    && (!scoped || recent || searching || row.recordDate.slice(0, 7) === month)
    && (!recent || !firstRecentDate || row.recordDate >= firstRecentDate)) ?? []
  const hasVerifiedPage = scoped ? !!scoped.rows : page && (generalOnly || rows.length > 0 || page.sessions.length === 0)
  const settled = enabled && !editing && !busy && (!!hasVerifiedPage || !!issue || !!scoped?.failed)
  useLayoutEffect(() => { onReadSettled?.(settled) }, [onReadSettled, settled])
  const feedback = useReadErrorToast(enabled ? monthIssue ?? (hasVerifiedPage && !busy ? issue?.issue : undefined) : undefined)
  const retry = <RefreshButton disabled={!enabled} loading={busy} failure={issue?.issue} onRefresh={() => scoped ? scoped.retry() : void load(issue?.cursor)} />
  const range = scoped ? { fromDate: firstRecentDate, toDateExclusive: addDays(scoped.through, 1) } : page?.range
  return <section className={`stack record-feed ${recent ? '' : activityStyles.page}`} aria-label={recent ? '최근 7일 운동 기록' : '전체 운동 이력'}>
    {recent && <div className={styles.recentHeading}><h2>최근 운동</h2>
      {range?.fromDate && range.toDateExclusive && <span className={styles.recentRange}>{range.fromDate.slice(2)} ~ {addDays(range.toDateExclusive, -1).slice(2)}</span>}
      {onViewAll && <Button compact variant="quiet" onClick={onViewAll}>전체 보기 {iconGlyphs.next}</Button>}
    </div>}
    {!recent && <Card className={activityStyles.trend}>
      {!editing && !searching && <PeriodControls variant="activity" value={visiblePeriod} pendingValue={queuedMonth} onChange={changeMonth}
        monthBounds={scoped} monthOnly compact />}
      {statistics && <RecordSearch api={api} statistics={statistics} scope={scope} timeZone={timeZone ?? browserZone}
        revision={revision} enabled={enabled && (!scoped || !!scoped.rows)} open={open} onOpen={setOpen} search={search} generalOnly={generalOnly} scopedCandidates={scoped?.candidates}
        onChange={value => setSearch(value, true)} onInvalid={onInvalid} />}
    </Card>}
    {!editing && <>
      <div className="stack" aria-busy={busy || !!queuedMonth || undefined}>
        {!hasVerifiedPage && (issue || scoped?.failed ? <ContentError title={readIssue} action={retry} /> : <RecordCardPlaceholder />)}
        {hasVerifiedPage && !rows.length && <EmptyState icon={<FeedbackIcon name={searching ? 'search' : 'record'} size={24} />}
          title={generalOnly && page?.nextCursor ? '이 페이지에 일반 운동 기록이 없어요' : searching ? '검색 결과가 없어요' : recent ? '최근 7일간 운동 기록이 없어요' : '선택한 기간에 운동 기록이 없어요'} />}
        {rows.map((row, index) => {
          const week = recordWeek(row.recordDate)
          const header = !recent && (index === 0 || week.key !== recordWeek(rows[index - 1].recordDate).key)
          return <Fragment key={row.id}>{header && <div className="record-week"><b>{week.title}</b><hr /><span>{week.range}</span></div>}
            <SessionRecordCard row={row} onOpen={onOpen} />
          </Fragment>
        })}
      </div>
      {page?.nextCursor && <Button loading={loadingMore} pending={!!queuedMonth || busy && !loadingMore} disabled={!enabled || !!issue && !issue.cursor}
        onClick={() => void load(page.nextCursor!)}>이전 기록 더 불러오기</Button>}
      {issue && hasVerifiedPage && retry}
    </>}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </section>
}
