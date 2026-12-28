import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { DropdownField } from '../../components/common-ui/SelectDropdown.tsx'
import { Switch } from '../../components/common-ui/Switch.tsx'
import { RecordGauge } from './RecordGauge.tsx'
import { displayDecimal } from './display-decimal.ts'
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { Button, Card } from '../../components/ui.tsx'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { Scope } from '../workout-online/types.ts'
import type { LiveSchedule } from './weekly-schedule.ts'
import { actualAnalysis, muscleGroups, weeklyPlanDisplay, muscleSubtotal, deloadPlanDisplay, weeklySetAchievement } from './muscle-analysis.ts'
import type { AnalysisData, AnalysisRow } from './muscle-analysis.ts'
import type { Overview } from './api.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import { useScreenHistory } from '../../app/navigation.ts'
import { useGrowthGuide, useIncludeZeroSets } from './weekly-muscle-preferences.ts'
import { useRecordPreview } from './RecordDisplayContext.ts'
import './statistics.css'
import planStyles from './WeeklyMusclePlan.module.css'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { ReadError, EmptyLine, EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import statisticsStyles from './WeeklyMuscleStatistics.module.css'

function PlanSubtotal({ total }: { total?: string }) {
  return <span className="analysis-subtotal">{total && '합계 ' + displayDecimal(total) + '세트'}</span>
}

function NoRows({ zeroSwitch = false }: { zeroSwitch?: boolean }) {
  return <EmptyLine icon={<FeedbackIcon name="record" size={20} />} title="표시할 항목이 없어요" description={zeroSwitch && '0세트 포함을 켜면 모든 항목이 보여요.'} />
}

function AnalysisRows({ rows, plan, metric, showAll, recommendation }: {
  rows: AnalysisRow[]; plan: boolean; metric: string; showAll: boolean; recommendation?: 'baseline' | 'focus'
}) {
  const visible = rows.filter(row => plan ? showAll || row.planned !== '0' : row.actual !== '0' || row.planned !== null)
  const max = Math.max(1, ...visible.flatMap(row => plan ? [Number(row.planned)] : metric === 'volume' ? [Number(row.volume)] : [Number(row.actual),Number(row.planned)]))
  return <>{visible.map(row => {
    const value = plan ? row.planned : metric === 'volume' ? row.volume : row.actual
    const guide = recommendation ? row.growthGuide?.[recommendation] : undefined
    const maximum = guide?.max ?? max
    const plannedLabel = value === null ? '확인 필요' : guide ? value + ' / ' + maximum + '세트' : value + '세트'
    return <div className="statistics-row analysis-row" key={row.id}>
      <div><strong>{row.name}</strong><span title={metric === 'sets' && value !== null && row.participatingSets !== undefined ? `참여 ${row.participatingSets}세트` : undefined}>
        {plan ? plannedLabel : <>{value===null?'확인 필요':metric==='volume'?displayDecimal(value)+'kg':value}{metric==='sets'?row.planned!==null?' / '+row.planned+'세트':row.planState==='none'?' / —세트':' / 당시 계획 확인 필요':''}</>}
      </span></div>
      <RecordGauge data={[{id:row.id,label:row.name,value}]} unit={!plan&&metric==='volume'?'kg':'세트'} label={row.name+' '+(plan?'계획':'실제')} maximum={maximum} guide={guide?.min} />
      {guide && <p className={planStyles.range}>권장 {guide.min}~{guide.max}세트</p>}
      {recommendation && row.recommendationBasis === 'EXCLUDED' && <p className={planStyles.range}>기능·안정성 관리 · 추천 제외</p>}
    </div>
  })}{!visible.length && <NoRows />}</>
}

type AnalysisProps = { data: AnalysisData | null; plan: boolean; presets?: { id: string; name: string }[]; selected?: string; onSelect?: (id: string) => void; stateKey?: string; loading?: boolean; failure?: ReactNode; userId?: string; deload?: boolean }

export function MuscleAnalysisView({ stateKey = 'isolated', userId, ...props }: AnalysisProps) {
  const [view, setView] = useScreenHistory('muscle-view:' + stateKey, { tab:'groups', metric:'sets' })
  const [showAll, setShowAll] = useIncludeZeroSets(props.plan ? userId : undefined)
  const growth = useGrowthGuide(userId)
  return <MuscleAnalysisContent {...props} view={view} setView={setView} showAll={showAll} setShowAll={setShowAll} growth={growth} />
}

export function MuscleAnalysisContent({ data, plan, presets = [], selected, onSelect, loading = false, failure, deload = false,
  view, setView, showAll, setShowAll, growth: { enabled, mode, save } }: Omit<AnalysisProps, 'userId' | 'stateKey'> & {
    view: { tab: string; metric: string }
    setView: (view: { tab: string; metric: string }, replace: boolean) => void
    showAll: boolean; setShowAll: (value: boolean) => void; growth: ReturnType<typeof useGrowthGuide>
  }) {
  const { tab, metric } = view
  const showRecommendations = !deload && tab === 'muscles' && enabled
  if (plan) return <section className={`stack muscle-analysis ${planStyles.page}`} aria-label="주간 근육 계획">
    <Card className={planStyles.controls}>
      {!deload && <DropdownField label="분석 대상 프리셋" value={selected} options={presets} onChange={id => onSelect?.(id)} />}
      <div className={planStyles.segment} aria-label="계획 보기">
        <Button aria-pressed={tab==='groups'} onClick={()=>setView({...view,tab:'groups'},true)}>분류별</Button>
        <Button aria-pressed={tab==='muscles'} onClick={()=>setView({...view,tab:'muscles'},true)}>근육별</Button>
      </div>
    </Card>
    <Card className={planStyles.summary} aria-label="주간 계획 요약" aria-busy={loading}>
      <div><span>계획 세트</span><strong>{data ? data.total==='—'?'미확인':<>{displayDecimal(data.total)}<small>세트</small></> : failure && '—'}</strong></div>
      <div><span>운동 예정일</span><strong>{data?.plannedWorkoutDays !== undefined ? <>{data.plannedWorkoutDays}<small>일</small></> : failure && '—'}</strong></div>
    </Card>
    {!deload && tab === 'muscles' && <Card className={planStyles.recommendation}>
      <label className={planStyles.toggle}>근성장 추천<Switch aria-label="근성장 추천" checked={enabled} onClick={() => save(!enabled, mode)} /></label>
      {enabled && <div className={planStyles.segment} role="group" aria-label="성장 모드">
        <Button aria-pressed={mode === 'baseline'} onClick={() => save(true, 'baseline')}>기본 성장</Button>
        <Button aria-pressed={mode === 'focus'} onClick={() => save(true, 'focus')}>집중 성장</Button>
      </div>}
    </Card>}
    <div className={planStyles.distributionHeading}>
      <h2>계획 세트 분포</h2>
      <label className={planStyles.toggle}>0세트 포함<Switch aria-label="0세트 포함" checked={showAll} onClick={() => setShowAll(!showAll)} /></label>
    </div>
    <Card className={planStyles.distribution} aria-label="계획 세트 분포" aria-busy={loading}>
      {failure}
      {data && (tab === 'muscles' ? !data.muscles.some(row => showAll || row.planned !== '0') : !showAll && data.total === '0') && <NoRows zeroSwitch={!showAll} />}
      {data && (tab==='groups'?([[data.frontBack,'전면 / 후면'],[data.ppl,'PPL'],[data.groups,'신체 부위']] as const).filter(([rows]) => showAll || rows.some(row => row.planned !== '0')).map(([rows,title])=><section className={planStyles.group} key={title}>
        <div className={`analysis-group ${planStyles.groupHeading}`}><h2>{title}</h2><hr /><PlanSubtotal total={data.total === '—' ? undefined : data.total} /></div>
        <AnalysisRows rows={rows} plan metric={metric} showAll={showAll} />
      </section>):Object.entries(muscleGroups).filter(([code])=>data.muscles.some(m=>m.group===code&&(showAll||m.planned!=='0'))).map(([code,label])=><section className={planStyles.group} key={code}>
        <div className={`analysis-group ${planStyles.groupHeading}`}><h2>{label}</h2><hr /><PlanSubtotal total={data.muscleGroupSubtotals?.[code]} /></div>
        <AnalysisRows rows={data.muscles.filter(m=>m.group===code)} plan metric={metric} showAll={showAll} recommendation={showRecommendations ? mode : undefined} />
      </section>))}
    </Card>
    <div className={planStyles.notes}>
      <p>{tab==='groups'?'전면/후면, PPL, 신체 부위는 같은 계획의 서로 다른 분류예요. 그룹끼리 세트를 더하지 않아요.':showRecommendations
        ? (mode === 'baseline' ? '기본 성장을 시작하기 좋은 세트 수예요.' : '집중 성장을 위한 참고 범위예요.') + ' 막대는 근육별 최대 권장량 대비 계획한 세트 수예요. 권장량이 모두에게 딱 맞는 양은 아니에요.'
        : '막대는 계획 세트가 가장 많은 근육을 기준으로 비교해요.'}</p>
      {!!data?.issues.length&&<p role="status">{data.issues.join(' ')}</p>}
    </div>
  </section>
  if (!data) return null
  const achievement = weeklySetAchievement(data)
  const hasRows = (tab === 'groups' ? [...data.frontBack, ...data.ppl, ...data.groups] : data.muscles).some(row => row.actual !== '0' || row.planned !== null)
  return <section className={`stack muscle-analysis ${planStyles.page} ${statisticsStyles.page}`} aria-label="주간 근육 통계">
    <Card className={statisticsStyles.controls}>
      <div><span className={statisticsStyles.controlLabel}>분석 기준</span><div className={planStyles.segment} aria-label="분석 기준"><Button aria-pressed={tab === 'groups'} onClick={() => setView({ ...view, tab:'groups' }, true)}>분류별</Button><Button aria-pressed={tab === 'muscles'} onClick={() => setView({ ...view, tab:'muscles' }, true)}>근육별</Button></div></div>
      <div><span className={statisticsStyles.controlLabel}>측정 지표</span><div className={planStyles.segment} aria-label="측정 지표"><Button aria-pressed={metric === 'sets'} onClick={() => setView({ ...view, metric:'sets' }, true)}>세트</Button><Button aria-pressed={metric === 'volume'} onClick={() => setView({ ...view, metric:'volume' }, true)}>총중량</Button></div></div>
    </Card>
    <Card className={statisticsStyles.achievement} aria-label="주간 세트 달성">
      <div><h2>주간 세트 달성</h2><strong data-known={achievement.percent !== undefined}>{achievement.label}</strong></div>
      <div><span className={statisticsStyles.track} role="progressbar" aria-label="주간 세트 달성률" aria-valuemin={0} aria-valuemax={100} aria-valuenow={achievement.percent} aria-valuetext={achievement.label}><span style={{ width: (achievement.percent ?? 0) + '%' }} /></span><span>{data.total==='—'?'미확인':displayDecimal(data.total)} / {data.plannedTotal == null ? '미확인' : displayDecimal(data.plannedTotal)} 세트</span></div>
    </Card>
    <div className={planStyles.distributionHeading}><h2>{tab==='groups'?'분류별':'근육별'} 달성 현황</h2></div>
    <Card className={planStyles.distribution} aria-label={tab==='groups'?'분류별 달성 현황':'근육별 달성 현황'}>
      {!hasRows ? <NoRows /> : tab==='groups'?([[data.frontBack,'전면 / 후면'],[data.ppl,'PPL'],[data.groups,'신체 부위']] as const).map(([rows,title])=><section className={planStyles.group} key={title}>
        <div className={`analysis-group ${planStyles.groupHeading}`}><h2>{title}</h2><hr />{metric==='sets'&&<span className="analysis-subtotal">합계 {muscleSubtotal(rows)}</span>}</div>
        <AnalysisRows rows={rows} plan={false} metric={metric} showAll={showAll} />
      </section>):Object.entries(muscleGroups).filter(([code])=>data.muscles.some(m=>m.group===code&&(m.actual !== '0' || m.planned !== null))).map(([code,label])=><section className={planStyles.group} key={code}>
        <div className={`analysis-group ${planStyles.groupHeading}`}><h2>{label}</h2><hr />{metric==='sets'&&<span className="analysis-subtotal">합계 {muscleSubtotal(data.muscles.filter(m=>m.group===code))}</span>}</div>
        <AnalysisRows rows={data.muscles.filter(m=>m.group===code)} plan={false} metric={metric} showAll={showAll} />
      </section>)}
    </Card>
    <div className={planStyles.notes}>
      {data.plannedTotal == null && <p role="status">그 주에 계획한 전체 세트 수를 확인할 수 없어요.</p>}
      {data.issues.map(issue=><p role="status" key={issue}>{issue}</p>)}
    </div>
  </section>
}


type SchedulePreset = LiveSchedule['presets'][number]
type PlanSource = { key: string; identity: string; presetId: string; data: AnalysisData }

export function WeeklyMusclePlan({ api, scope, schedule, initialPreset, refreshKey, onInvalid, active = true, onReadSettled, deload = false }: { api: WorkoutApi; scope: Scope; schedule: LiveSchedule | null | undefined; initialPreset?: string; refreshKey: string; onInvalid: (error: unknown) => void; active?: boolean; onReadSettled?: (ready: boolean, failure?: string) => void; deload?: boolean }) {
  const preview = useRecordPreview()
  const { userId, dataGeneration } = scope
  const stateKey = userId + ':' + dataGeneration + ':plan:' + (initialPreset ?? 'records')
  const [selected, setSelected] = useScreenHistory(stateKey, initialPreset ?? schedule?.activeId ?? '')
  const presets = schedule?.presets ?? []
  const preset = presets.find(p => p.id === selected) ?? presets.find(p => p.id === schedule?.activeId)
  const presetId = preset?.id
  const [loaded, setLoaded] = useState<PlanSource | null>(null)
  const [issue, setIssue] = useState<{ key: string; reload: number; message: string } | null>(null)
  const [reload, setReload] = useState(0)
  const sourceIdentity = (value?: SchedulePreset) => JSON.stringify([stateKey, value?.id, value?.version])
  const identity = sourceIdentity(preset)
  const key = JSON.stringify([identity, schedule?.version, schedule?.appliedVersion, refreshKey])
  const confirmed = loaded?.key === key ? loaded : null
  const hasFailure = issue?.key === key
  const failed = hasFailure && issue.reload === reload
  const ready = !!schedule && (!!preview || !preset || !!confirmed || failed)

  useLayoutEffect(() => {
    if (active) onReadSettled?.(ready, !confirmed && failed ? issue.message : undefined)
  }, [active, onReadSettled, ready, confirmed, failed, issue])
  useEffect(() => {
    if (!active || preview || !presetId) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => api.weeklyMusclePlan({ userId, dataGeneration }, presetId, signal))
      .then(weeklyPlanDisplay).then(data => {
      if (abort.signal.aborted) return
      setLoaded({ key, identity, presetId, data })
      setIssue(null)
    }).catch(error => {
      if (abort.signal.aborted) return
      const invalidClassification = error instanceof Error && 'code' in error && error.code === 'PLAN_CLASSIFICATION_INCOMPLETE'
      setIssue({ key, reload, message: invalidClassification ? '계획에 분류 정보가 누락된 운동이 있어요.' : readFailure(error, '주간 근육 계획을 불러오지 못했어요.') })
      if (invalidClassification || readAccessDenied(error) || boundaryError(error)) setLoaded(null)
      if (boundaryError(error)) onInvalid(error)
    })
    return () => abort.abort()
  }, [active, api, userId, dataGeneration, key, identity, onInvalid, preview, presetId, reload])

  const previous = presets.find(p => p.id === loaded?.presetId)
  const retained = previous && loaded?.identity === sourceIdentity(previous) ? loaded : null
  const displayed = preview || confirmed || !retained ? preset : previous
  const data = displayed && preview ? preview.plan(displayed.id) : (confirmed ?? retained)?.data ?? null
  const feedback = useReadErrorToast(active && data && failed ? issue.message : null)
  const recovery = useReadRecoveryToast(active ? key : null, failed ? 'failed' : hasFailure || !ready ? 'pending' : 'ready')
  if (!schedule) return null
  if (!displayed) return <EmptyState icon={<FeedbackIcon name="routine" size={24} />} title="분석할 주간 일정이 없어요" />
  const retry = <RefreshButton appearance={data ? 'refresh' : 'retry'} loading={hasFailure && !failed} failure={!data && hasFailure ? issue.message : null} onRefresh={() => recovery.retry(() => setReload(n => n + 1))} />
  return <>
    {(data || hasFailure) && <MuscleAnalysisView userId={userId} stateKey={stateKey} data={data} plan presets={presets} selected={displayed.id} loading={!ready && !hasFailure} failure={hasFailure && !data && <ReadError action={retry} />} onSelect={id => setSelected(id,true)} deload={deload} />}
    {hasFailure && data && retry}
    {active && !ready && !data && !hasFailure && <LoadingSkeleton layout="detail" label="주간 근육 계획을 불러오고 있어요." />}
    <Toast toast={feedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </>
}

export function DeloadMusclePlan({ data, userId }: { data: Overview | null; userId: string }) {
  return <MuscleAnalysisView data={data && deloadPlanDisplay(data)} plan deload userId={userId} stateKey={userId + ':deload-plan'} loading={!data} />
}

export function WeeklyMuscleStatistics({ data, deload }: { data: Overview; deload?: boolean }) {
  const { statistics } = data
  return <MuscleAnalysisView stateKey={statistics.userId + ':' + statistics.dataGeneration + ':actual:' + !!deload}
    data={actualAnalysis(data)} plan={false} deload={deload} />
}
