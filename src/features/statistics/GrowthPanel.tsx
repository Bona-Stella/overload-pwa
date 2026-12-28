import { Glyph } from '../../components/icons/Glyph.tsx'
import segmented from '../../components/common-ui/SegmentedControl.module.css'
import { Icon } from '../../components/icons/Icon.tsx'
import { weightHistory } from '../../components/icons/record.tsx'
import {catalogGroups} from '../workout-online/catalog-browse.ts'
import type {CatalogGroup} from '../workout-online/catalog-browse.ts'
import { growthChartData, growthPointGroups } from './growth-chart.ts'
import { growthWeight } from './growth.ts'
import type { ReactNode } from 'react'
import { RecordChart } from './RecordChart.tsx'
import { useRecordPreview } from './RecordDisplayContext.ts'
import type { RecordPreviewData } from './RecordDisplayContext.ts'
import { SearchList } from '../../components/SearchList.tsx'
import { useSearchPages } from '../../components/useSearchPages.ts'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { ReadError, EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { recordExerciseOption } from './record-exercise-option.tsx'
import { Card, Button } from '../../components/ui.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { Scope } from '../workout-online/types.ts'
import type { GrowthApi, GrowthExercise, GrowthPeriod, GrowthPoint } from './growth.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { dateInZone } from '../home/model.ts'
import { StatisticsWait } from './StatisticsWait.tsx'
import styles from './Growth.module.css'
import catalog from '../workout-online/PublicCatalog.module.css'

type Context = { api: GrowthApi; scope: Scope; period: GrowthPeriod; zone: string; today: string; refreshKey: string; onInvalid: (error: unknown) => void; onOpen: (id: string) => void }
const amount = (text: string) => { const [whole, part = ''] = text.split('.'); return BigInt(whole) * 1000000n + BigInt(part.padEnd(6, '0')) }
const periods = ['1', '3', '6', 'all'] as const

function GrowthPeriods({ period, pending, onChange }: { period: GrowthPeriod; pending?: GrowthPeriod; onChange: (value: GrowthPeriod) => void }) {
  return <div className={segmented.segment} data-options="four" data-period={period} role="group" aria-label="성장 추적 기간">
    {periods.map(value=><Button aria-pressed={period===value} key={value} loading={pending===value} keepLabelDuringLoading onClick={()=>onChange(value)}>{value==='all'?'전체':value+'개월'}</Button>)}
  </div>
}

function GrowthDelta({ point, comparison = false }: { point: GrowthPoint; comparison?: boolean }) {
  if (point.source === 'FIRST_WORKOUT') return null
  const delta = amount(point.approvedWeightKg) - amount(point.previousWeightKg)
  if (delta === 0n) return null
  const increase = delta > 0n
  const assisted = point.loadSemantics === 'ASSISTANCE'
  const improved = increase !== assisted
  const magnitude = increase ? delta : -delta
  const part = (magnitude % 1000000n).toString().padStart(6, '0').replace(/0+$/, '')
  const label = `${increase?'+':'−'}${magnitude/1000000n}${part?'.'+part:''}kg`
  return <span className={`${styles.delta} ${comparison?styles.comparison:''}`} data-direction={improved?'increase':'decrease'}>
    <strong>{label}</strong>{(comparison || assisted) && <small>{assisted ? (improved ? '난이도 향상' : '난이도 완화') : '직전 대비'}</small>}
  </span>
}

function GrowthCount({ count, partial = false }: { count?: number; partial?: boolean }) {
  return <span>{count===undefined?'':`${partial?'불러온 ':''}${count}건`}</span>
}

function GrowthAnalysis({ controls, points, partial, zone, children }: {
  controls?: ReactNode; points?: GrowthPoint[]; partial?: boolean; zone: string; children: ReactNode
}) {
  const approvals = points?.filter(point => point.source !== 'FIRST_WORKOUT')
  const latest = approvals?.[0] ?? points?.[0]
  const load = latest?.loadSemantics === 'ASSISTANCE' ? '보조 중량' : '중량'
  const first = latest?.source === 'FIRST_WORKOUT'
  return <Card>
    <div className={styles.heading}><h2>성장 분석</h2><span>첫 기록 · 승인 중량</span></div>
    {controls}
    <div className={styles.summary}>
      <div className={styles.latestRow}>
        <div className={styles.latest}>
          <span>{first ? '첫 운동 기록' : '최신 공식 승인'} {load}</span>
          <strong className="growth-latest">{latest?<>{growthWeight(latest)}<small>kg</small></>:points && '기록 없음'}</strong>
          {latest&&<time dateTime={latest.occurredAt}>{first ? '첫 운동' : '최근 승인'} · {new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',timeZone:zone}).format(new Date(latest.occurredAt))}</time>}
        </div>
        {latest&&<GrowthDelta point={latest} comparison />}
      </div>
      <div className={styles.countRow}>
        <span><Icon icon={weightHistory} />승인 중량 변경</span>
        <GrowthCount count={approvals?.length} partial={partial} />
      </div>
    </div>
    {children}
    <p className="muted small">루틴별 첫 기록은 그 운동을 처음 한 날 완료한 가장 무거운 중량(보조 중량은 가장 적은 값)이에요. 그다음부터는 승인한 중량만 성장 그래프에 표시하고, 일반 세트와 디로딩 중량은 넣지 않아요.</p>
  </Card>
}

function GrowthChartSection({ points, zone }: { points: GrowthPoint[]; zone: string }) {
  const weightLabel = points[0]?.loadSemantics === 'ASSISTANCE' ? '보조 중량' : '중량'
  return <section className={styles.chart} aria-label={weightLabel + ' 변화 그래프'}>
    <div className={styles.heading}><h3>{weightLabel} 변화 그래프</h3>{points.length>0&&<span className={styles.legends}>
      {points.some(point => point.source === 'FIRST_WORKOUT') && <span className={styles.legend} data-start>첫 기록</span>}
      <span className={styles.legend}>승인 {weightLabel}</span></span>}</div>
    <p className="muted small">첫 운동 기록과 공식 승인 기준 · kg</p>
    <GrowthGraph points={points} zone={zone} />
  </section>
}

function GrowthHistoryCard({ points, name, zone, onOpen, partial = false }: {
  points: GrowthPoint[]; name: string; zone: string; onOpen: (id: string) => void; partial?: boolean
}) {
  return <Card className={styles.historyCard}>
    <div className={styles.heading}><h2>중량 변화 이력</h2><GrowthCount count={points.length} partial={partial} /></div>
    {points.length>0&&<ul className={styles.historyList}>{points.toReversed().map(p=><li key={p.id}><GrowthEvent point={p} name={name} zone={zone} onOpen={onOpen} /></li>)}</ul>}
  </Card>
}

export function GrowthGraph({ points, zone }: { points: GrowthPoint[]; zone: string }) {
  const [selection, select] = useState<string>()
  const data = growthChartData(points, zone)
  const groups = growthPointGroups(data)
  const selected = points.find(point => point.id === selection)
  const group = selected && groups.get(selected.id)
  const index = group && selected ? group.indexOf(selected.id) : 0
  return <>
    <div className={`growth-graph ${styles.plot}`}>
      {points.length ? <RecordChart data={data} kind="line" unit="kg" label={points[0]?.loadSemantics === 'ASSISTANCE' ? '승인 보조 중량 변화' : '승인 중량 변화'} timeZone={zone}
        selectedId={selected?.id} onPointSelect={select} onPointPreview={id => {
          if (!selection || !groups.get(id)?.includes(selection)) select(id)
        }} /> : <EmptyState embedded icon={<FeedbackIcon name="record" size={24} />} title="이 기간에는 승인 중량 변경 기록이 없어요" description="다른 기간을 선택해 보세요." />}
    </div>
    {selected && <div className={styles.chartSelection} aria-label="선택한 승인 기록">
      <div className={styles.selectionFacts} aria-live="polite">
        <time dateTime={selected.occurredAt}>{eventTime(selected.occurredAt, zone)}</time>
        <span className={styles.routineName} title={selected.routineName}>{selected.routineName}</span>
        <span className={styles.eventValues}><GrowthWeights point={selected} /><GrowthDelta point={selected} /></span>
      </div>
      {group && group.length > 1 && <div className={styles.overlapControls} aria-label="같은 위치의 승인 기록">
        <Button compact variant="quiet" aria-label="이전 승인점" onClick={() => select(group[(index + group.length - 1) % group.length])}><Glyph name="previous" /></Button>
        <span>{index + 1}/{group.length}</span>
        <Button compact variant="quiet" aria-label="다음 승인점" onClick={() => select(group[(index + 1) % group.length])}><Glyph name="next" /></Button>
      </div>}
    </div>}
  </>
}
/** Any period: the period is chosen after the exercise, so the list must not hide older ones. */
function SearchResults({ query, onQuery, selected, onClear, onSelect, searchOpen, setSearchOpen, ...context }: Omit<Context, 'period'> & { searchOpen: boolean; setSearchOpen: (open: boolean) => void; query: string; onQuery:(value:string)=>void; selected?:string; onClear:()=>void; onSelect: (value: GrowthExercise) => void }) {
  const { api, scope, zone, today, onInvalid, refreshKey } = context
  const { userId, dataGeneration } = scope
  const [tag, setTag] = useState('ALL')
  const [retry, retrySearch] = useState(0)
  const [retrying, setRetrying] = useState<{ key: string; attempt: number }>()
  const term = query.trim()
  const searchContext = JSON.stringify([userId, dataGeneration, zone, today])
  const queryKey = JSON.stringify([searchContext, refreshKey, term, tag])
  const { retained, current, publishPage, clearPages } = useSearchPages<{ key: string; rows: GrowthExercise[]; next: number | null }>(searchContext, queryKey)
  const [failure, setFailure] = useState<{ key: string; message: string; offset?: number }>()
  const [paging, setPaging] = useState<{ key: string; abort: AbortController }>()
  const flight = useRef<AbortController | null>(null)
  const currentKey = current?.key
  const issue = failure?.key === queryKey ? failure : undefined
  const retryBusy = retrying?.key === queryKey
  const moreBusy = paging?.key === queryKey && !paging.abort.signal.aborted
  const reportInvalid = useEffectEvent(onInvalid)
  useLayoutEffect(() => {
    if (!searchOpen) return
    if (currentKey) return () => flight.current?.abort()
    const abort = new AbortController()
    flight.current = abort
    void readWithDeadline(abort.signal, signal => api.search({ userId, dataGeneration }, 'all', zone, term, 0, signal, tag))
      .then(result => {
        if (abort.signal.aborted) return
        publishPage({ key: queryKey, rows: result.exercises, next: result.nextOffset })
        setFailure(undefined)
      }).catch((error: unknown) => {
        if (abort.signal.aborted) return
        if (readAccessDenied(error) || boundaryError(error)) clearPages()
        if (boundaryError(error)) reportInvalid(error)
        setFailure({ key: queryKey, message: readFailure(error, '과거 운동을 불러오지 못했어요.') })
      }).finally(() => {
        if (flight.current === abort) flight.current = null
        setRetrying(value => value?.key === queryKey && value.attempt === retry ? undefined : value)
      })
    return () => { abort.abort(); flight.current?.abort() }
  }, [api, userId, dataGeneration, zone, term, searchOpen, tag, queryKey, currentKey, retry, publishPage, clearPages])

  const closeSearch = () => { flight.current?.abort(); setSearchOpen(false) }
  async function more() {
    if (!current || current.next === null || flight.current && !flight.current.signal.aborted) return
    const offset = current.next
    const abort = new AbortController()
    const request = { key: queryKey, abort }
    flight.current = abort
    setPaging(request)
    try {
      const result = await readWithDeadline(abort.signal, signal => api.search(scope, 'all', zone, term, offset, signal, tag))
      if (abort.signal.aborted) return
      const rows = [...new Map([...current.rows, ...result.exercises].map(row => [row.standardExerciseId, row])).values()]
      publishPage({ ...current, rows, next: result.nextOffset })
      setFailure(undefined)
    } catch (error) {
      if (abort.signal.aborted) return
      const denied = readAccessDenied(error) || boundaryError(error)
      if (denied) clearPages()
      if (boundaryError(error)) onInvalid(error)
      setFailure({ key: queryKey, message: readFailure(error, '운동을 더 불러오지 못했어요.'), offset: denied ? undefined : offset })
    } finally {
      if (flight.current === abort) flight.current = null
      setPaging(value => value === request ? undefined : value)
    }
  }
  const rows = retained?.rows ?? []
  const feedback = useReadErrorToast(searchOpen && retained && !retryBusy && !moreBusy ? issue?.message : null)
  const recovery = useReadRecoveryToast(searchOpen ? queryKey : null, retryBusy || moreBusy ? 'pending' : issue ? 'failed' : current ? 'ready' : 'pending')
  return <div className="stack"><SearchList tags={{label:'운동 부위',options:[{id:'ALL',name:'전체'},...Object.entries(catalogGroups).map(([id,g])=>({id,name:g.label}))],selected:tag,onSelect:setTag}}
    defaultOpen onSearchOpenChange={setSearchOpen} onCloseSearch={closeSearch} query={query} onQuery={onQuery} selected={selected}
    onClear={() => { closeSearch(); onClear() }} label="과거 운동 검색" issue={issue?.message}
    emptyConfirmed={!!retained} loading={!retained && !issue} resultsPending={!current}
    options={rows.map(exercise => ({ id: exercise.standardExerciseId, exerciseId: exercise.standardExerciseId, ...recordExerciseOption(exercise) }))}
    emptyTitle={term || tag !== 'ALL' ? undefined : '아직 기록이 있는 운동이 없어요'}
    onSelect={id=>{const row=current?.rows.find(e=>e.standardExerciseId===id);if(row){closeSearch();onSelect(row)}}}
    resultsFooter={issue
      ? <RefreshButton appearance={rows.length ? 'refresh' : 'retry'} loading={retryBusy || moreBusy} failure={!rows.length ? issue.message : null} onRefresh={() => recovery.retry(() => {
        if (issue.offset !== undefined && current) void more()
        else {
          setRetrying({ key: queryKey, attempt: retry + 1 })
          retrySearch(retry + 1)
        }
      })} />
      : retained?.next != null && <Button pending={moreBusy || !current} onClick={() => void more()}>운동 더 보기</Button>} />
    <Toast toast={feedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </div>
}

type GrowthSelection = { points: GrowthPoint[]; next: string | null }

function Selected({ exercise, api, scope, period, zone, today, refreshKey, onInvalid, onOpen, onPeriod }: Context & {
  exercise: GrowthExercise; onPeriod: (value: GrowthPeriod) => void
}) {
  const [view, setView] = useState<GrowthSelection | null>(null)
  const [queuedPeriod, setQueuedPeriod] = useState<GrowthPeriod>()
  const [failure, setFailure] = useState<{ period: GrowthPeriod; message: string }>()
  const [retry, setRetry] = useState(0)
  const [retrying, setRetrying] = useState(false)
  const [moreBusy, setMoreBusy] = useState(false)
  const [moreIssue, setMoreIssue] = useState('')
  const flight = useRef<AbortController | null>(null)
  const { userId, dataGeneration } = scope
  const standardId = exercise.standardExerciseId
  const reportInvalid = useEffectEvent(onInvalid)
  const commitPeriod = useEffectEvent(onPeriod)
  const requestPeriod = queuedPeriod ?? period
  const failureMessage = failure?.period === requestPeriod ? failure.message : undefined

  useEffect(() => {
    const abort = new AbortController()
    flight.current = abort
    void readWithDeadline(abort.signal, signal => api.history({ userId, dataGeneration }, standardId, requestPeriod, zone, null, signal))
      .then(page => {
        if (!abort.signal.aborted) {
          setView({ points: page.points, next: page.nextCursor })
          setFailure(undefined)
          setMoreIssue('')
          commitPeriod(requestPeriod)
          setQueuedPeriod(undefined)
        }
      })
      .catch(error => {
        if (abort.signal.aborted) return
        if (readAccessDenied(error) || boundaryError(error)) setView(null)
        if (boundaryError(error)) reportInvalid(error)
        setFailure({ period: requestPeriod, message: readFailure(error, '승인 이력을 불러오지 못했어요.') })
      }).finally(() => {
        if (flight.current === abort) flight.current = null
        if (!abort.signal.aborted) setRetrying(false)
      })
    return () => { abort.abort(); flight.current?.abort() }
  }, [api, userId, dataGeneration, standardId, requestPeriod, zone, today, refreshKey, retry])

  function reload() {
    if (retrying) return
    flight.current?.abort()
    setRetrying(true)
    setMoreBusy(false)
    setMoreIssue('')
    setRetry(value => value + 1)
  }

  function changePeriod(value: GrowthPeriod) {
    if (value === requestPeriod) {
      if (failureMessage) reload()
      return
    }
    flight.current?.abort()
    setMoreBusy(false)
    setRetrying(false)
    setFailure(undefined)
    setMoreIssue('')
    setQueuedPeriod(value === period ? undefined : value)
  }

  async function more() {
    if (!view?.next || flight.current || queuedPeriod) return
    const abort = new AbortController()
    flight.current = abort
    setMoreBusy(true)
    try {
      const page = await readWithDeadline(abort.signal, signal => api.history(scope, standardId, period, zone, view.next, signal))
      if (!abort.signal.aborted) {
        const points = new Map(view.points.map(point => [point.id, point]))
        for (const point of page.points) if (!points.has(point.id)) points.set(point.id, point)
        setView({ points: [...points.values()], next: page.nextCursor })
        setMoreIssue('')
      }
    } catch (error) {
      if (abort.signal.aborted) return
      if (readAccessDenied(error) || boundaryError(error)) {
        setView(null)
        setFailure({ period, message: readFailure(error, '승인 이력을 불러오지 못했어요.') })
      } else if ((error as { code?: string })?.code === 'INVALID_REQUEST') {
        reload()
      } else {
        setMoreIssue('이전 승인 이력을 불러오지 못했어요.')
      }
      if (boundaryError(error)) onInvalid(error)
    } finally {
      if (flight.current === abort) flight.current = null
      if (!abort.signal.aborted) setMoreBusy(false)
    }
  }

  const feedback = useReadErrorToast(view && !retrying ? failureMessage ?? moreIssue : null)
  const recovery = useReadRecoveryToast([userId, dataGeneration, standardId, requestPeriod, refreshKey].join(':'), retrying || moreBusy ? 'pending' : failureMessage || moreIssue ? 'failed' : view ? 'ready' : 'pending')
  const pendingPeriod = !failureMessage || retrying ? queuedPeriod : undefined
  return <>
    <GrowthAnalysis controls={<GrowthPeriods period={period} pending={pendingPeriod} onChange={changePeriod} />}
      points={view?.points} partial={view?.next != null} zone={zone}>
      {view && <GrowthChartSection points={view.points} zone={zone} />}
      {!view && failureMessage && <ReadError action={<RefreshButton appearance="retry" loading={retrying} failure={failureMessage} onRefresh={() => recovery.retry(reload)} />} />}
      {view?.next && <><p className="muted small">최근 승인 이력이에요. 이전 이력을 더 불러올 수 있어요.</p>
        {moreIssue ? <RefreshButton locked={!!queuedPeriod} loading={moreBusy} onRefresh={() => recovery.retry(() => void more())} />
          : <Button pending={!!queuedPeriod} loading={moreBusy} onClick={() => void more()}>이전 승인 더 보기</Button>}</>}
    </GrowthAnalysis>
    {view && <GrowthHistoryCard points={view.points} name={exercise.name} zone={zone} onOpen={onOpen} partial={view.next !== null} />}
    {view && failureMessage && <RefreshButton loading={retrying} onRefresh={() => recovery.retry(reload)} />}
    <StatisticsWait pending={!view && !failureMessage} label="승인 이력을 불러오고 있어요." />
    <Toast toast={feedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </>
}
type GrowthScreen = { onBack?: () => void; backLabel?: string }

export function GrowthPanel({ onOpen, ...props }: Omit<Context, 'period' | 'zone' | 'today'> & GrowthScreen & { clock?: Date }) {
  const preview = useRecordPreview()
  return preview ? <PreviewGrowth data={preview} onOpen={onOpen} onBack={props.onBack} backLabel={props.backLabel} /> : <ServerGrowth {...props} onOpen={onOpen} />
}

/** The list opens with the screen and fills it until an exercise is chosen. Closing it without a choice leaves the empty card. */
function GrowthFrame({ searchOpen, chosen, search, onBack, backLabel, children }: GrowthScreen & { searchOpen: boolean; chosen: boolean; search: ReactNode; children: ReactNode }) {
  const choosing = searchOpen && !chosen
  return <div className={`stack growth-screen ${styles.screen}${choosing ? ' ' + catalog.catalogList : ''}`}>
    <RecordSubpageHeader title="성장 추적" onBack={onBack} backLabel={backLabel} />
    <Card className={choosing ? `${styles.searchCard} ${catalog.catalogCard}` : styles.searchCard}><h2>분석할 운동</h2>{search}</Card>
    {chosen ? children : !searchOpen && <EmptyState icon={<FeedbackIcon name="search" size={24} />} title="분석할 운동을 선택해 주세요" description="첫 기록과 승인한 중량의 변화를 보여드려요." />}
  </div>
}

function ServerGrowth({ api, scope, refreshKey, onInvalid, onOpen, onBack, backLabel, clock = new Date() }: Omit<Context, 'period' | 'zone' | 'today'> & GrowthScreen & { clock?: Date }) {
  const [period, setPeriod] = useState<GrowthPeriod>('3'), [query, setQuery] = useState(''), [selected, setSelected] = useState<GrowthExercise | null>(null)
  const [searchOpen, setSearchOpen] = useState(true)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const context = { api, scope, period, zone, today: dateInZone(clock, zone), onInvalid, onOpen, refreshKey }
  const key = [scope.userId, scope.dataGeneration].join(':')
  return <GrowthFrame searchOpen={searchOpen} chosen={!!selected} onBack={onBack} backLabel={backLabel}
    search={<SearchResults key={key} {...context} searchOpen={searchOpen} setSearchOpen={setSearchOpen} query={query} onQuery={setQuery} selected={selected?.name}
      onClear={()=>{setSelected(null);setQuery('')}} onSelect={value=>{setSelected(value);setQuery('')}} />}>
    {selected && <Selected key={JSON.stringify([key, selected.standardExerciseId, zone])} {...context} exercise={selected} onPeriod={setPeriod} />}
  </GrowthFrame>
}

function PreviewGrowth({ data, onOpen, ...screen }: GrowthScreen & { data:RecordPreviewData; onOpen:(id:string)=>void }) {
 const [tag,setTag]=useState('ALL')
 const [period,setPeriod]=useState<GrowthPeriod>('3'),[query,setQuery]=useState('')
 const from=(()=>{
  if(period==='all')return '0000-01-01'
  const d=new Date(data.today+'T12:00:00Z'),day=d.getUTCDate()
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-Number(period))
  d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()))
  return d.toISOString().slice(0,10)
 })()
 const [selected,setSelected]=useState(''),[searchOpen,setSearchOpen]=useState(true)
 const exercise=data.definitions.find(e=>e.id===selected)
 const rows=data.growth.filter(p=>p.exerciseId===selected&&p.date>=from)
 const points: GrowthPoint[] = rows.toReversed().map(p => ({
   id: p.exerciseId + ':' + p.date, placementId: p.exerciseId,
   routineName: data.sessions.find(session => session.id === p.sessionId)?.initialPlan.routineName ?? '운동 루틴',
   approvedWeightKg: p.kg, previousWeightKg: p.previousKg, occurredAt: p.date + 'T10:00:00Z',
   recordedAt: p.date + 'T10:00:00Z', source: 'WORKOUT', sessionId: p.sessionId,
 }))
 const candidates=data.growthCandidates('all',query,tag as CatalogGroup|'ALL')
 return <GrowthFrame {...screen} searchOpen={searchOpen} chosen={!!exercise}
  search={<SearchList tags={{label:'운동 부위',options:[{id:'ALL',name:'전체'},...Object.entries(catalogGroups).map(([id,g])=>({id,name:g.label}))],selected:tag,onSelect:setTag}} defaultOpen onSearchOpenChange={setSearchOpen} query={query} onQuery={setQuery} selected={exercise?.name} label="과거 운동 검색" options={candidates.map(exercise => ({ id: exercise.id, exerciseId: exercise.id, ...recordExerciseOption({
      name: exercise.name, regionCode: exercise.reviewedRegionCode,
      primaryMuscleName: exercise.muscles?.find(muscle => muscle.id === exercise.firstPrimaryMuscleId)?.name,
    }) }))} onSelect={id=>{setSelected(id);setQuery('')}} onClear={()=>{setQuery('');setSelected('')}} />}>
  <GrowthAnalysis controls={<GrowthPeriods period={period} onChange={setPeriod} />} points={points} zone="Asia/Seoul">
    <GrowthChartSection key={selected} points={points} zone="Asia/Seoul" />
  </GrowthAnalysis>
  <GrowthHistoryCard points={points} name={exercise?.name ?? ''} zone="Asia/Seoul" onOpen={onOpen} />
  <p className="muted small">UI 검토 · 합성 승인 이력 · 실제 API와 영구 저장에 연결하지 않아요.</p>
 </GrowthFrame>
}

function eventTime(occurredAt: string, zone: string, hoursOnly = false) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23', timeZone: zone,
  }).formatToParts(new Date(occurredAt))
  const part = (type: string) => parts.find(value => value.type === type)?.value
  const date = part('year') + '.' + part('month') + '.' + part('day')
  const time = hoursOnly ? part('hour') + '시' : part('hour') + ':' + part('minute') + ':' + part('second')
  return date + ' · ' + time
}

function GrowthWeights({ point }: { point: GrowthPoint }) {
  if (point.source === 'FIRST_WORKOUT') return <span className={styles.weights}>첫 기록 <b>{point.performedWeightKg}kg</b></span>
  return <span className={styles.weights}>{point.loadSemantics === 'ASSISTANCE' && '보조 중량 '}{point.previousWeightKg}kg → <b>{point.approvedWeightKg}kg</b></span>
}

function GrowthEvent({ point, name, zone, onOpen }: { point: GrowthPoint; name: string; zone: string; onOpen: (id: string) => void }) {
  const { sessionId } = point
  const Tag = sessionId ? 'button' : 'div'
  return <Tag {...(sessionId ? { type: 'button' as const, onClick: () => onOpen(sessionId) } : {})} className={`growth-event ${styles.event}`}
    title={point.routineName + ' · ' + name + ' · 서버 기록 ' + point.recordedAt}>
    <span className={styles.eventBody}>
      <span className={styles.eventOrigin}>
        <time dateTime={point.occurredAt}>{eventTime(point.occurredAt, zone, true)}</time>
        <span className={styles.routineName}>{point.routineName}</span>
      </span>
      <span className={styles.eventValues}><GrowthWeights point={point} /><GrowthDelta point={point} /></span>
    </span>
    <span className={styles.detail} aria-label={sessionId ? '운동 기록 상세' : '연결 운동 기록 없음'}>{sessionId ? <Glyph name="next" /> : '–'}</span>
  </Tag>
}
