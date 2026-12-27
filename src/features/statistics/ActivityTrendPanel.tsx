import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { Button, Card } from '../../components/ui.tsx'
import { SearchList } from '../../components/SearchList.tsx'
import { useSearchPages } from '../../components/useSearchPages.ts'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { ExerciseIcon } from '../../components/ExerciseIcon.tsx'
import { ContentError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { catalogGroups } from '../workout-online/catalog-browse.ts'
import type { RegionCode, Scope } from '../workout-online/types.ts'
import { regionCodes } from '../workout-online/validation.ts'
import { ActivityTrendChart } from './ActivityTrendChart.tsx'
import type { ActivityTrend, PerformedExercise, RecordSessionScope, Statistics, StatisticsApi } from './api.ts'
import { displayDecimal, sumDecimals } from './display-decimal.ts'
import { muscleGroups } from './muscle-analysis.ts'
import { SearchScopePopover } from './SearchScopePopover.tsx'
import { initialActivitySearch } from './useActivityTrend.ts'
import { recordExerciseOption } from './record-exercise-option.tsx'
import type { ActivitySearch } from './useActivityTrend.ts'
import segmented from '../../components/common-ui/SegmentedControl.module.css'
import styles from './Activity.module.css'

type TrendSource = {
  api: StatisticsApi; scope: Scope; revision: string; onInvalid: (error: unknown) => void
  exercises?: never
} | {
  exercises: PerformedExercise[]
  api?: never; scope?: never; revision?: never; onInvalid?: never
}
export type ActivityReads = TrendSource & {
  search: ActivitySearch; setSearch: (value: ActivitySearch, replace?: boolean) => void
  trend?: ActivityTrend; trendLabel?: string; trendPending?: boolean; trendIssue?: string; retryTrend?: () => void
  sessionScope?: RecordSessionScope
}
export type TrendMetric = 'sets' | 'volume'
const scopes = [{ id: 'all', name: '전체' }, { id: 'exercise', name: '운동별' }, { id: 'group', name: '분류별' }, { id: 'muscle', name: '근육별' }]
const allTag = { id: 'ALL', name: '전체' }
const regionTags = regionCodes.map(code => ({ id: code, name: muscleGroups[code] }))
const inaccessible = (error: unknown) => readAccessDenied(error) || boundaryError(error)
type CandidatePage = { key: string; scope: string; tag: string; term: string; rows: PerformedExercise[]; next: string | null }

export function ActivityTrendPanel({ data, actualMuscles = [], actualRegions, reads, overviewLoading, metric, onMetric }: {
  data: Statistics | null; actualMuscles?: import('./api.ts').ActualMuscle[]; actualRegions?: { code: string; completedSets: string }[]; reads?: ActivityReads; overviewLoading: boolean; metric: TrendMetric; onMetric: (metric: TrendMetric) => void
}) {
  const [localSearch, setLocalSearch] = useState(initialActivitySearch)
  const search = reads?.search ?? localSearch
  const setSearch = reads?.setSearch ?? setLocalSearch
  const [open, setOpen] = useState(false)
  const [searchRetry, retrySearch] = useState(0)
  const [searchFailure, setSearchFailure] = useState<{ key: string; message: string; cursor?: string }>()
  const [paging, setPaging] = useState<{ key: string; abort: AbortController }>()
  const pageFlight = useRef<AbortController | null>(null)
  const { api, scope, revision } = reads ?? {}
  const fromDate = data?.fromDate, toDateExclusive = data?.toDateExclusive
  const scopeKey = scope && scope.userId + ':' + scope.dataGeneration
  const tag = search.tag ?? 'ALL'
  const regionCode = search.scope === 'exercise' ? regionCodes.find(code => code === tag) : undefined
  const exercises = reads?.exercises
  const exerciseSearch = !!api && (search.scope === 'all' || search.scope === 'exercise')
  const term = search.query.trim()
  const context = JSON.stringify([scopeKey, reads?.sessionScope, fromDate, toDateExclusive])
  const searchKey = JSON.stringify([context, search.scope, tag, term, revision])
  const localPage = useMemo<CandidatePage | undefined>(() => exerciseSearch ? undefined
    : { key: searchKey, scope: search.scope, tag, term, rows: [], next: null }, [exerciseSearch, searchKey, search.scope, tag, term])
  const { retained, current, publishPage, clearPages } = useSearchPages(context, searchKey, localPage)
  const currentKey = current?.key
  const failure = exerciseSearch && searchFailure?.key === searchKey ? searchFailure : undefined
  const more = paging?.key === searchKey && !paging.abort.signal.aborted
  const sessionScope = reads?.sessionScope
  const invalid = useEffectEvent((error: unknown) => reads?.onInvalid?.(error))

  useLayoutEffect(() => {
    if (!open || !api || !scope || !fromDate || !toDateExclusive || !exerciseSearch) return
    if (currentKey) return () => pageFlight.current?.abort()
    const abort = new AbortController()
    pageFlight.current = abort
    void readWithDeadline(abort.signal, signal => api.performedExercises(scope, {
        period: { fromDate, toDateExclusive }, kind: 'WEIGHT', groupBy: 'EXERCISE', q: term, regionCode, sessionScope,
      }, signal)).then(result => {
        if (abort.signal.aborted) return
        publishPage({ key: searchKey, scope: search.scope, tag, term, rows: result.items, next: result.nextCursor })
        setSearchFailure(undefined)
      }).catch(error => {
        if (abort.signal.aborted) return
        if (inaccessible(error)) clearPages()
        setSearchFailure({ key: searchKey, message: readFailure(error, '수행 운동을 불러오지 못했어요.') })
        invalid(error)
      }).finally(() => { if (pageFlight.current === abort) pageFlight.current = null })
    return () => { abort.abort(); pageFlight.current?.abort() }
  }, [open, api, scope, fromDate, toDateExclusive, exerciseSearch, term, regionCode, search.scope, tag, searchKey, currentKey,
    searchRetry, sessionScope, publishPage, clearPages])

  const closeSearch = () => { pageFlight.current?.abort(); setOpen(false) }
  async function nextPage() {
    if (!current?.next || pageFlight.current && !pageFlight.current.signal.aborted || !api || !scope || !fromDate || !toDateExclusive) return
    const cursor = current.next
    const abort = new AbortController()
    pageFlight.current = abort
    const request = { key: searchKey, abort }
    setPaging(request)
    try {
      const result = await readWithDeadline(abort.signal, signal => api.performedExercises(scope, {
        period: { fromDate, toDateExclusive }, kind: 'WEIGHT', groupBy: 'EXERCISE', q: term, regionCode, sessionScope, cursor,
      }, signal))
      if (abort.signal.aborted) return
      const rows = [...new Map([...current.rows, ...result.items].map(row => [row.key, row])).values()]
      publishPage({ ...current, rows, next: result.nextCursor })
      setSearchFailure(undefined)
    } catch (error) {
      if (abort.signal.aborted) return
      if (inaccessible(error)) clearPages()
      setSearchFailure({ key: searchKey, message: readFailure(error, '운동을 더 불러오지 못했어요.'), cursor: inaccessible(error) ? undefined : cursor })
      reads?.onInvalid?.(error)
    } finally {
      if (pageFlight.current === abort) pageFlight.current = null
      setPaging(value => value === request ? undefined : value)
    }
  }

  const muscles = actualMuscles.filter(row => row.participatingSets !== '0')
  const muscleTags = regionCodes.filter(code => muscles.some(row => row.groupCode === code)).map(code => ({ id: code, name: muscleGroups[code] }))
  const shownTerm = retained?.term ?? term
  const shownScope = retained?.scope ?? search.scope
  const shownTag = retained?.tag ?? tag
  const matches = (name: string) => name.toLocaleLowerCase().includes(shownTerm.toLocaleLowerCase())
  const candidates = exercises
    ? exercises.filter(row => (shownScope === 'all' || shownScope === 'exercise') &&
        (!regionCode || row.regionCode === regionCode) && matches(row.name))
    : retained?.rows
  const options = exerciseSearch && !retained ? [] : [
    ...(candidates?.flatMap(row => row.standardExerciseId ? [{
      id: 'exercise:' + row.standardExerciseId, exerciseId: row.standardExerciseId, ...recordExerciseOption(row),
    }] : []) ?? []),
    ...(shownScope === 'all' || shownScope === 'group' ? regionTags.filter(row => matches(row.name) && (!data || data.summary.completedSets !== '0') &&
      (!actualRegions || actualRegions.some(item => item.code === row.id && item.completedSets !== '0'))).map(row => ({
      id: 'group:' + row.id, name: row.name, description: '부위 분류', icon: <ExerciseIcon kind={catalogGroups[row.id].icon} />,
    })) : []),
    ...(shownScope === 'all' || shownScope === 'muscle' ? muscles.filter(row => (shownTag === 'ALL' || shownTag === row.groupCode) && matches(row.name)).map(row => ({
      id: 'muscle:' + row.muscleId, name: row.name, description: muscleGroups[row.groupCode] + ' · 세부 근육',
      icon: <ExerciseIcon kind={catalogGroups[row.groupCode as RegionCode].icon} />,
    })) : []),
  ]
  const { trend, trendIssue, retryTrend } = reads ?? {}
  const selected = reads ? reads.trendLabel ?? '' : search.selectedName
  const trendPending = overviewLoading || !!reads?.trendPending
  const hasVolume = trend && trend.totals.volumeKg !== null
  const displayedMetric = metric === 'volume' && hasVolume !== false ? 'volume' : 'sets'
  const unit = displayedMetric === 'sets' ? '세트' : 'kg'
  const daily = trend?.days.map(day => displayedMetric === 'sets' ? day.completedSets : day.volumeKg) ?? []
  const monthly = daily.length > 7
  const values = monthly ? Array.from({ length: Math.ceil(daily.length / 7) }, (_, index) => {
    const week = daily.slice(index * 7, (index + 1) * 7)
    return week.every(value => value !== null) ? sumDecimals(week) : null
  }) : daily
  const labels = monthly ? values.map((_, i) => (i * 7 + 1) + '–' + Math.min((i + 1) * 7, daily.length) + '일') : ['월', '화', '수', '목', '금', '토', '일']
  const total = trend && (displayedMetric === 'sets' ? trend.totals.completedSets : trend.totals.volumeKg)
  const tagOptions = search.scope === 'exercise' ? regionTags : search.scope === 'muscle' ? muscleTags : undefined
  const feedback = useReadErrorToast(open && retained ? failure?.message : undefined)
  const searchRecovery = useReadRecoveryToast(open && exerciseSearch ? searchKey : null, more ? 'pending' : failure ? 'failed' : current ? 'ready' : 'pending')
  const trendRecovery = useReadRecoveryToast(scopeKey ? JSON.stringify([scopeKey, reads?.sessionScope, search.selected, displayedMetric, fromDate, toDateExclusive]) : null,
    trendPending ? 'pending' : trendIssue ? 'failed' : trend ? 'ready' : 'pending')
  return <Card className={styles.trend}>
    <div className={styles.sectionHeading}><h2>운동량 추이</h2><span>완료 기록 기준</span></div>
    <div className={segmented.segment} role="group" aria-label="운동량 지표">
      <Button aria-pressed={displayedMetric === 'sets'} onClick={() => onMetric('sets')}>세트</Button>
      {hasVolume !== false && <Button disabled={!trend && !trendPending} pending={!trend && trendPending} aria-pressed={displayedMetric === 'volume'} onClick={() => onMetric('volume')}>총중량</Button>}
    </div>
    <SearchList scopes={scopes} scope={search.scope} renderScope={control => <SearchScopePopover {...control} />}
      onScope={scope => setSearch({ ...search, scope, query: '', selected: '', selectedName: '', tag: 'ALL' }, true)}
      query={search.query} onQuery={query => setSearch({ ...search, query }, true)} onSearchOpenChange={setOpen} onCloseSearch={closeSearch}
      tags={tagOptions && { label: search.scope === 'muscle' ? '근육 분류' : '운동 부위', options: [allTag, ...tagOptions], selected: tag,
        onSelect: tag => setSearch({ ...search, tag, query: '' }, true) }}
      options={options} onSelect={id => {
        closeSearch()
        setSearch({ ...search, selected: id, selectedName: options.find(option => option.id === id)?.name ?? '', query: '' }, true)
      }}
      selected={search.selected ? selected || undefined : undefined} emptyConfirmed={!exerciseSearch || !!retained}
      loading={exerciseSearch && !retained && !failure && (overviewLoading || !!data)}
      resultsPending={exerciseSearch && !current && (overviewLoading || !!data)} issue={failure?.message}
      resultsFooter={failure ? <RefreshButton loading={more} failure={!retained ? failure.message : null} onRefresh={() => searchRecovery.retry(() => {
        if (failure.cursor && current) void nextPage()
        else { setSearchFailure(undefined); retrySearch(value => value + 1) }
      })} />
        : undefined}
      onEndReached={current?.next && !more && !failure ? () => void nextPage() : undefined}
      emptyTitle="선택 기간에 일치하는 수행 기록이 없어요" resultsLabel="선택 기간의 수행 기록 검색 결과"
      onClear={() => { closeSearch(); setSearch({ ...search, tag: 'ALL', query: '', selected: '', selectedName: '' }, true) }} label="운동·분류·근육 검색" />
    <Toast toast={feedback.toast ?? searchRecovery.toast ?? trendRecovery.toast} onDismiss={feedback.toast ? feedback.dismiss : searchRecovery.toast ? searchRecovery.dismiss : trendRecovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
    <div className={`record-pair ${styles.chartHeading}`}><span>{selected || '전체 운동'} · 선택한 기간</span><b>{total != null && displayDecimal(total) + unit}</b></div>
    <div className={styles.chartContent} aria-busy={trendPending}>
      {trend && <ActivityTrendChart data={values.map((value, index) => ({ id: trend.days[monthly ? index * 7 : index].date, label: labels[index], value,
      }))}
        unit={unit} label={(selected || '전체 운동') + ' ' + (displayedMetric === 'sets' ? '완료 세트' : '총중량') + ' 추이'} />}
      {trendIssue && <ContentError embedded title={trendIssue} action={<RefreshButton failure={trendIssue} onRefresh={() => trendRecovery.retry(() => retryTrend?.())} />} />}
    </div>
    <p className="muted small">{displayedMetric === 'sets' ? '근육별 실제 참여 세트 · 전체·분류별 완료 세트' : '실제 중량 × 실제 반복 합계 · 기여 계수 미적용'}</p>
  </Card>
}
