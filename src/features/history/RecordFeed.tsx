import { Fragment, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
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
import { SearchList } from '../../components/SearchList.tsx'
import { useScreenHistory } from '../../app/navigation.ts'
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
import { SearchScopePopover } from '../statistics/SearchScopePopover.tsx'

function RecordCardPlaceholder() {
  return <article className={`session-record-card ${styles.recentCard}`} aria-busy="true" aria-label="운동 기록을 확인하는 중입니다.">
   <div className={styles.recentCardHeading} aria-hidden="true"><time className={styles.recordPlaceholder}>00.00 · 월 · 00:00</time><span className={styles.recentStatus}><span className={styles.recordPlaceholder}>전체 완료</span></span><span>{iconGlyphs.next}</span></div>
   <h4 aria-hidden="true"><span className={styles.recordPlaceholder}>운동 루틴</span></h4>
   <div className={styles.recentFacts} aria-hidden="true"><span className={styles.recordPlaceholder}>웨이트 0/0종목 · 총 0:00</span></div>
  </article>
}

export function SessionRecordCard({ row, onOpen }: { row: ClosedSummary; onOpen: (id: string) => void }) {
  const achievement = row.achievement
  const status = achievementDisplay(achievement.displayStatus)
  const duration = compactDuration(row.timing.officialWorkoutMs)
  const stamp = recordTime(row.startedAt, row.displayTimeZone, row.workoutDate)
  const date = stamp.replace(/^\d{4}-(\d{2})-(\d{2}) · ([월화수목금토일])요일 · /, '$1.$2 · $3 · ')
  const counts = [
    achievement.weight.planned ? '웨이트 ' + achievementCount(achievement.weight) + '종목' : null,
    achievement.cardio.planned ? '유산소 ' + achievementCount(achievement.cardio) + '종목' + achievementUncertainty(achievement.cardio) : null,
  ].filter(Boolean).join(' · ')
  const label = status.kind === 'complete' ? '전체 완료' : status.kind === 'partial' ? '부분 완료' : status.label
  return <button type="button" className={`session-record-card ${styles.recentCard}`} data-session-id={row.id} data-session-version={row.version} onClick={() => onOpen(row.id)}>
    <div className={styles.recentCardHeading}>
      <div className={styles.recordDateGroup}><time dateTime={row.startedAt}>{date}</time>{row.recordCorrected && <StatusTag kind="corrected" label="수정됨" />}</div>
      <span className={`record-card-status ${styles.recentStatus}`} data-state={status.kind}><b aria-hidden="true">{status.mark}</b>{label}</span>
      <span aria-hidden="true">{iconGlyphs.next}</span>
    </div>
    <h4>{row.routineName}</h4>
    <div className={styles.recentFacts}>{counts}{counts && ' · '}<span className="record-durations">총 {duration}</span></div>
  </button>
}

export type RecordFeedPage = { key: string; revision: string; page: ClosedPage }
type Search = { scope: 'routine' | 'exercise'; query: string; selected: string }
const scopes = [{ id: 'routine', name: '루틴별' }, { id: 'exercise', name: '운동별' }]
const readIssue = '운동 기록을 불러오지 못했어요.'

export function RecordFeed({ api, scope, refreshKey, onOpen, onInvalid, recent = false, timeZone, cached, onPage,
  enabled = true, deletedRecords, onViewAll, refreshRef }: {
  api: WorkoutApi; scope: Scope; refreshKey: string; onOpen: (id: string) => void; onInvalid: (error: unknown) => void
  recent?: boolean; timeZone?: string | null; enabled?: boolean; onViewAll?: () => void; refreshRef?: Ref<() => Promise<void>>
  deletedRecords?: ReadonlySet<string>
  cached: RecordFeedPage | null; onPage: Dispatch<SetStateAction<RecordFeedPage | null>>
}) {
  const preview = useRecordPreview()
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = preview?.today ?? new Intl.DateTimeFormat('sv-SE', { timeZone: timeZone ?? browserZone }).format(new Date())
  const { userId, dataGeneration } = scope
  const identity = userId + ':' + dataGeneration
  const [period, setPeriod] = useScreenHistory<PeriodSelection>('history-month:' + identity, { mode: 'month', anchor: today })
  const [wholePeriod, setWholePeriod] = useScreenHistory('history-all:' + identity, false)
  const [search, setSearch] = useScreenHistory<Search>('history-search:' + identity, { scope: 'routine', query: '', selected: '' })
  const rawTerm = search.selected || search.query
  const term = !recent && rawTerm.trim() ? rawTerm : ''
  const searchBy = search.scope === 'exercise' ? 'EXERCISE' : 'ROUTINE'
  const exact = !!search.selected
  const month = period.anchor.slice(0, 7)
  const request = useMemo<ClosedQuery>(() => {
    if (recent) return { view: 'RECENT_7_DAYS', timeZone: browserZone }
    if (term) return { view: 'SEARCH', searchBy, q: term, match: exact ? 'EXACT' : 'CONTAINS' }
    return wholePeriod ? { view: 'ALL' } : { view: 'MONTH', month }
  }, [recent, browserZone, term, searchBy, exact, wholePeriod, month])
  const key = JSON.stringify([identity, request, recent ? today : null])
  const revision = refreshKey
  const matching = cached?.key === key ? cached : null
  const page = matching?.page
  const [failure, setFailure] = useState<{ key: string; revision: string; issue: string; cursor?: string } | null>(null)
  const issue = failure?.key === key && failure.revision === revision ? failure : null
  const [pending, setPending] = useState<{ key: string; cursor?: string } | null>(null)
  const loadingMore = pending?.key === key && !!pending.cursor
  const busy = enabled && (pending?.key === key || !issue && matching?.revision !== revision)
  const flight = useRef<AbortController | null>(null)
  const invalid = useRef(onInvalid)
  useEffect(() => { invalid.current = onInvalid }, [onInvalid])
  const load = useCallback(async (cursor?: string) => {
    if (!enabled || flight.current) return
    const abort = new AbortController()
    flight.current = abort
    const attempt = { key, cursor }
    setPending(attempt)
    try {
      const next = await readWithDeadline(abort.signal, signal => api.closed({ userId, dataGeneration }, { ...request, cursor }, signal))
      if (abort.signal.aborted) return
      onPage(old => ({ key, revision, page: mergeRecordPages(cursor && old?.key === key ? old.page : undefined, next) }))
      setFailure(null)
    } catch (error) {
      if (abort.signal.aborted) return
      const denied = boundaryError(error) || readAccessDenied(error)
      if (denied) onPage(null)
      setFailure({ key, revision, issue: readFailure(error, readIssue),
        cursor: denied || (error as {code?: string})?.code === 'INVALID_REQUEST' ? undefined : cursor })
      if (boundaryError(error)) invalid.current(error)
    } finally {
      if (flight.current === abort) flight.current = null
      setPending(current => current === attempt ? null : current)
    }
  }, [api, userId, dataGeneration, enabled, key, request, revision, onPage])
  const loadedRevision = matching?.revision
  useEffect(() => {
    const timer = enabled && loadedRevision !== revision
      ? window.setTimeout(() => void load(), request.view === 'SEARCH' ? 180 : 0)
      : undefined
    return () => {
      clearTimeout(timer)
      flight.current?.abort()
      flight.current = null
    }
  }, [enabled, load, loadedRevision, request.view, revision])
  useImperativeHandle(refreshRef, () => () => load(), [load])

  const searching = request.view === 'SEARCH'
  const options = page?.suggestions?.map(({ name }) => ({ id: name, name,
    description: searchBy === 'ROUTINE' ? '루틴명' : '실제 수행 운동' })) ?? []
  const rows = page?.sessions.filter(row => !deletedRecords?.has(row.id)) ?? []
  const hasVerifiedPage = page && (rows.length > 0 || page.sessions.length === 0)
  const feedback = useReadErrorToast(enabled && hasVerifiedPage && !busy ? issue?.issue : undefined)
  const retry = <RefreshButton disabled={!enabled} loading={busy} failure={issue?.issue} onRefresh={() => void load(issue?.cursor)} />
  const range = page?.range
  const clearSearch = () => {
    setWholePeriod(false, true)
    setSearch({ ...search, query: '', selected: '' }, true)
  }

  return <section className={`stack record-feed ${recent ? '' : activityStyles.page}`} aria-label={recent ? '최근 7일 운동 기록' : '전체 운동 이력'}>
    {recent && <div className={styles.recentHeading}><h2>최근 운동</h2>
      {range?.fromDate && range.toDateExclusive && <span className={styles.recentRange}>{range.fromDate.slice(2)} ~ {addDays(range.toDateExclusive, -1).slice(2)}</span>}
      {onViewAll && <Button compact variant="quiet" onClick={onViewAll}>전체 보기 {iconGlyphs.next}</Button>}
    </div>}
    {!recent && <Card className={activityStyles.trend}>
      <PeriodControls variant="activity" value={period} onChange={value => { setWholePeriod(false, true); setPeriod(value, true) }} monthOnly compact />
      <Button compact variant="quiet" aria-pressed={request.view === 'ALL'} onClick={() => {
        if (searching) setSearch({ ...search, query: '', selected: '' }, true)
        setWholePeriod(!wholePeriod || searching, true)
      }}>전체 기간</Button>
      <SearchList scopes={scopes} scope={search.scope} renderScope={control => <SearchScopePopover {...control} />}
        onScope={value => setSearch({ scope: value === 'exercise' ? 'exercise' : 'routine', query: '', selected: '' }, true)}
        query={search.query} onQuery={query => setSearch({ ...search, query, selected: query === search.selected ? search.selected : '' }, true)}
        keepQueryOnClose options={options} loading={searching && !page && !issue} resultsPending={searching && busy}
        emptyTitle={searching ? '검색 결과가 없어요' : '검색어를 입력해 주세요'} issue={searching ? issue?.issue : undefined}
        onSelect={name => setSearch({ ...search, query: name, selected: name }, true)} selected={search.selected} onClear={clearSearch} />
    </Card>}
    {searching && <p role="status" className="muted small">전체 과거 기간 검색 · 월 필터를 적용하지 않습니다.</p>}
    <div className="stack" aria-busy={busy || undefined}>
      {!hasVerifiedPage && (issue ? <ContentError title={readIssue} action={retry} /> : <RecordCardPlaceholder />)}
      {hasVerifiedPage && !rows.length && <EmptyState icon={<FeedbackIcon name={searching ? 'search' : 'record'} size={24} />}
        title={searching ? '검색 결과가 없어요' : recent ? '최근 7일간 운동 기록이 없어요' : wholePeriod ? '아직 운동 기록이 없어요' : '선택한 기간에 운동 기록이 없어요'} />}
      {rows.map((row, index) => {
        const week = recordWeek(row.recordDate)
        const header = !recent && (index === 0 || week.key !== recordWeek(rows[index - 1].recordDate).key)
        return <Fragment key={row.id}>{header && <div className="record-week"><b>{week.title}</b><hr /><span>{week.range}</span></div>}
          <SessionRecordCard row={row} onOpen={onOpen} />
        </Fragment>
      })}
    </div>
    {page?.nextCursor && <Button loading={loadingMore} disabled={!enabled || busy && !loadingMore || !!issue && !issue.cursor}
      onClick={() => void load(page.nextCursor!)}>이전 기록 더 불러오기</Button>}
    {issue && hasVerifiedPage && retry}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </section>
}
