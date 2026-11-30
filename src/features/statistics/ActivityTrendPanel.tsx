import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useScreenHistory } from '../../app/navigation.ts'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { Button, Card } from '../../components/ui.tsx'
import { SearchList } from '../../components/SearchList.tsx'
import { ExerciseIcon } from '../../components/ExerciseIcon.tsx'
import { ContentError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { catalogGroups } from '../workout-online/catalog-browse.ts'
import type { RegionCode, Scope } from '../workout-online/types.ts'
import { regionCodes } from '../workout-online/validation.ts'
import { ActivityTrendChart } from './ActivityTrendChart.tsx'
import type { ActivityTrend, PerformedExercise, Statistics, StatisticsApi, TrendSelection } from './api.ts'
import { displayDecimal, sumDecimals } from './display-decimal.ts'
import { muscleGroups } from './muscle-analysis.ts'
import { SearchScopePopover } from './SearchScopePopover.tsx'
import segmented from '../../components/common-ui/SegmentedControl.module.css'
import styles from './Activity.module.css'

export type ActivityReads = { api: StatisticsApi; scope: Scope; revision: string; onInvalid: (error: unknown) => void }
export type TrendMetric = 'sets' | 'volume'
const scopes = [{ id: 'all', name: '전체' }, { id: 'exercise', name: '운동별' }, { id: 'group', name: '분류별' }, { id: 'muscle', name: '근육별' }]
const allTag = { id: 'ALL', name: '전체' }
const regionTags = regionCodes.map(code => ({ id: code, name: muscleGroups[code] }))
const selectionFor = (key: string): TrendSelection => {
  const [kind, target] = key.split(':')
  if (kind === 'exercise') return { dimension: 'EXERCISE', target }
  if (kind === 'muscle') return { dimension: 'MUSCLE', target }
  if (kind === 'group') return { dimension: 'REGION', target: target as RegionCode }
  return { dimension: 'ALL' }
}
const inaccessible = (error: unknown) => readAccessDenied(error) || boundaryError(error)

export function ActivityTrendPanel({ data, actualMuscles = [], reads, identity, overviewLoading, metric, onMetric }: {
  data: Statistics | null; actualMuscles?: import('./api.ts').ActualMuscle[]; reads?: ActivityReads; identity?: string; overviewLoading: boolean; metric: TrendMetric; onMetric: (metric: TrendMetric) => void
}) {
  const historyKey = identity ?? (data?.userId + ':' + data?.dataGeneration)
  const [search, setSearch] = useScreenHistory('trend:' + historyKey,
    { scope: 'exercise', query: '', selected: '', selectedName: '', tag: 'ALL' })
  const [open, setOpen] = useState(false)
  const [searchRetry, retrySearch] = useState(0)
  const [trendRetry, retryTrend] = useState(0)
  const [page, setPage] = useState<{ key: string; rows: PerformedExercise[]; next: string | null }>()
  const [searchFailure, setSearchFailure] = useState<{ key: string; message: string }>()
  const [more, setMore] = useState(false)
  const [series, setSeries] = useState<{ request: string; selection: string; trend: ActivityTrend }>()
  const [trendFailure, setTrendFailure] = useState<{ request: string; message: string }>()
  const pageFlight = useRef<AbortController | null>(null)
  const { api, scope, revision } = reads ?? {}
  const fromDate = data?.fromDate, toDateExclusive = data?.toDateExclusive
  const scopeKey = scope && scope.userId + ':' + scope.dataGeneration
  const tag = search.tag ?? 'ALL'
  const regionCode = search.scope === 'exercise' ? regionCodes.find(code => code === tag) : undefined
  const exerciseSearch = open && (search.scope === 'all' || search.scope === 'exercise')
  const term = search.query.trim()
  const searchKey = JSON.stringify([scopeKey, fromDate, toDateExclusive, term, regionCode, revision, searchRetry])
  const selectionKey = JSON.stringify([scopeKey, fromDate, toDateExclusive, search.selected])
  const request = JSON.stringify([selectionKey, revision, trendRetry])
  const invalid = useEffectEvent((error: unknown) => reads?.onInvalid(error))

  useEffect(() => {
    if (!api || !scope || !fromDate || !toDateExclusive || !exerciseSearch) return
    const abort = new AbortController()
    pageFlight.current = abort
    const timer = window.setTimeout(() => {
      void readWithDeadline(abort.signal, signal => api.performedExercises(scope, {
        period: { fromDate, toDateExclusive }, kind: 'WEIGHT', groupBy: 'EXERCISE', q: term, regionCode,
      }, signal)).then(result => {
        if (abort.signal.aborted) return
        setPage({ key: searchKey, rows: result.items, next: result.nextCursor })
        setMore(false)
        setSearchFailure(undefined)
      }).catch(error => {
        if (abort.signal.aborted) return
        if (inaccessible(error)) setPage(undefined)
        setMore(false)
        setSearchFailure({ key: searchKey, message: readFailure(error, '수행 운동을 불러오지 못했어요.') })
        invalid(error)
      })
    }, term ? 160 : 0)
    return () => { window.clearTimeout(timer); abort.abort(); pageFlight.current?.abort() }
  }, [api, scope, fromDate, toDateExclusive, exerciseSearch, term, regionCode, searchKey])

  useEffect(() => {
    if (!api || !scope || !fromDate || !toDateExclusive) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => api.trend(scope, { fromDate, toDateExclusive }, selectionFor(search.selected), signal))
      .then(trend => {
        if (abort.signal.aborted) return
        setSeries({ request, selection: selectionKey, trend })
        setTrendFailure(undefined)
      }).catch(error => {
        if (abort.signal.aborted) return
        if (inaccessible(error)) setSeries(undefined)
        setTrendFailure({ request, message: readFailure(error, '운동량 추이를 불러오지 못했어요.') })
        invalid(error)
      })
    return () => abort.abort()
  }, [api, scope, fromDate, toDateExclusive, search.selected, request, selectionKey])

  const current = exerciseSearch && page?.key === searchKey ? page : undefined
  const searchIssue = exerciseSearch && searchFailure?.key === searchKey ? searchFailure.message : undefined
  async function nextPage() {
    if (!current?.next || more || !api || !scope || !fromDate || !toDateExclusive) return
    const cursor = current.next
    const abort = new AbortController()
    pageFlight.current = abort
    setMore(true)
    try {
      const result = await readWithDeadline(abort.signal, signal => api.performedExercises(scope, {
        period: { fromDate, toDateExclusive }, kind: 'WEIGHT', groupBy: 'EXERCISE', q: term, regionCode, cursor,
      }, signal))
      if (abort.signal.aborted) return
      const rows = [...new Map([...current.rows, ...result.items].map(row => [row.key, row])).values()]
      setPage({ key: searchKey, rows, next: result.nextCursor })
      setSearchFailure(undefined)
    } catch (error) {
      if (abort.signal.aborted) return
      if (inaccessible(error)) setPage(undefined)
      setSearchFailure({ key: searchKey, message: readFailure(error, '운동을 더 불러오지 못했어요.') })
      reads?.onInvalid(error)
    } finally {
      if (!abort.signal.aborted) setMore(false)
    }
  }

  const muscles = actualMuscles.filter(row => row.participatingSets !== '0')
  const muscleTags = regionCodes.filter(code => muscles.some(row => row.groupCode === code)).map(code => ({ id: code, name: muscleGroups[code] }))
  const matches = (name: string) => name.toLocaleLowerCase().includes(term.toLocaleLowerCase())
  const options = [
    ...(current?.rows.flatMap(row => row.standardExerciseId ? [{
      id: 'exercise:' + row.standardExerciseId, exerciseId: row.standardExerciseId, name: row.name,
      description: row.aliases.join(' · ') || '완료 웨이트 수행 기록', icon: <ExerciseIcon kind={catalogGroups[row.regionCode ?? 'OTHER'].icon} />,
    }] : []) ?? []),
    ...(search.scope === 'all' || search.scope === 'group' ? regionTags.filter(row => matches(row.name)).map(row => ({
      id: 'group:' + row.id, name: row.name, description: '부위 분류', icon: <ExerciseIcon kind={catalogGroups[row.id].icon} />,
    })) : []),
    ...(search.scope === 'all' || search.scope === 'muscle' ? muscles.filter(row => (tag === 'ALL' || tag === row.groupCode) && matches(row.name)).map(row => ({
      id: 'muscle:' + row.muscleId, name: row.name, description: muscleGroups[row.groupCode] + ' · 세부 근육',
      icon: <ExerciseIcon kind={catalogGroups[row.groupCode as RegionCode].icon} />,
    })) : []),
  ]
  const selected = search.selected ? search.selectedName : ''
  const trend = series?.selection === selectionKey ? series.trend : undefined
  const trendIssue = trendFailure?.request === request ? trendFailure.message : undefined
  const trendPending = !!reads && (overviewLoading || !!data && series?.request !== request && !trendIssue)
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
  const searchPending = exerciseSearch && !!reads && (overviewLoading || !!data && !current && !searchIssue)
  return <Card className={styles.trend}>
    <div className={styles.sectionHeading}><h2>운동량 추이</h2><span>완료 기록 기준</span></div>
    <div className={segmented.segment} role="group" aria-label="운동량 지표">
      <Button aria-pressed={displayedMetric === 'sets'} onClick={() => onMetric('sets')}>세트</Button>
      {hasVolume !== false && <Button disabled={!trend} aria-pressed={displayedMetric === 'volume'} onClick={() => onMetric('volume')}>총중량</Button>}
    </div>
    <SearchList scopes={scopes} scope={search.scope} renderScope={control => <SearchScopePopover {...control} />}
      onScope={scope => setSearch({ ...search, scope, query: '', selected: '', selectedName: '', tag: 'ALL' }, true)}
      query={search.query} onQuery={query => setSearch({ ...search, query }, true)} onSearchOpenChange={setOpen}
      tags={tagOptions && { label: search.scope === 'muscle' ? '근육 분류' : '운동 부위', options: [allTag, ...tagOptions], selected: tag,
        onSelect: tag => setSearch({ ...search, tag, query: '' }, true) }}
      options={options} onSelect={id => setSearch({ ...search, selected: id, selectedName: options.find(option => option.id === id)?.name ?? '', query: '' }, true)}
      selected={selected || undefined} loading={searchPending} issue={searchIssue}
      resultsFooter={searchIssue ? <RefreshButton loading={more} failure={searchIssue} onRefresh={() => current ? void nextPage() : retrySearch(value => value + 1)} />
        : current?.next && <Button disabled={more} onClick={() => void nextPage()}>운동 더 보기</Button>}
      emptyTitle="선택 기간에 일치하는 수행 기록이 없어요" resultsLabel="선택 기간의 수행 기록 검색 결과"
      onClear={() => setSearch({ ...search, tag: 'ALL', query: '', selected: '', selectedName: '' }, true)} label="운동·분류·근육 검색" />
    <div className={`record-pair ${styles.chartHeading}`}><span>{selected || '전체 운동'} · 선택한 기간</span><b>{total != null && displayDecimal(total) + unit}</b></div>
    <div className={styles.chartContent} aria-busy={trendPending}>
      {trend && <ActivityTrendChart data={values.map((value, index) => ({ id: trend.days[monthly ? index * 7 : index].date, label: labels[index], value }))}
        unit={unit} label={(selected || '전체 운동') + ' ' + (displayedMetric === 'sets' ? '완료 세트' : '총중량') + ' 추이'} />}
      {trendIssue && <ContentError embedded title={trendIssue} action={<RefreshButton failure={trendIssue} onRefresh={() => retryTrend(value => value + 1)} />} />}
    </div>
    <p className="muted small">{displayedMetric === 'sets' ? '근육별 실제 참여 세트 · 전체·분류별 완료 세트' : '실제 중량 × 실제 반복 합계 · 기여 계수 미적용'}</p>
  </Card>
}
