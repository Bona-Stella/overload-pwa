import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useAccountTier, usePublicDemo } from '../auth/context.ts'
import { DemoReadOnlyNotice } from '../demo/DemoReadOnlyNotice.tsx'
import { usePageRead } from '../../app/usePageRead.ts'
import { navigateBack, useNavigationGuard, useScreenHistory } from '../../app/navigation.ts'
import { newId } from '../../id.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { Icon } from '../../components/icons/Icon.tsx'
import { periodCalendar } from '../../components/icons/period.tsx'
import { recordIcons } from '../../components/icons/record.tsx'
import { restAlertIcons } from '../../components/icons/rest-alert.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { Switch } from '../../components/common-ui/Switch.tsx'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { addDays } from '../home/model.ts'
import { boundaryError } from '../home/load.ts'
import type { TrainingSchedule } from '../workout-online/useTrainingSchedule.ts'
import type { Scope, Session } from '../workout-online/types.ts'
import { presetNumber } from '../workout-online/preset-schedule.ts'
import { DeloadEndRetry, DeloadLifecycle, DeloadStartRetry } from './DeloadLifecycle.tsx'
import type { Choice, Eligibility, MethodOptions, MethodPreview, Options, Preview } from './api.ts'
import { choiceReady, completedTodayNotice, datesBetween, deloadProgress, deloadStatusLabel, issueLabel, weeksLabel } from './presentation.ts'
import { DeloadGauge } from './DeloadGauge.tsx'
import { DeloadPlanMethods, DeloadPlanPresets } from './DeloadPlanning.tsx'
import { DeloadPreview, DeloadStartNotes } from './DeloadPreview.tsx'
import { DeloadRoutineBrowse } from './DeloadRoutineBrowse.tsx'
import type { DeloadBrowseRoute, DeloadRoutineSource } from './DeloadRoutineBrowse.tsx'
import type { DeloadControls } from './useDeloadControls.ts'
import { deloadIssue } from './useDeloadControls.ts'
import styles from './Deload.module.css'
import previewStyles from './DeloadPreview.module.css'

const eligibilityChecks = [
  { field: 'recentActual', reason: 'RECENT_GENERAL_ACTIVITY_REQUIRED', title: '최근 7일 내 실제 일반 운동 수행', detail: '오늘을 제외한 최근 7일의 운동 기록을 확인해요.' },
  { field: 'afterPreviousCompletion', reason: 'POST_COMPLETION_ACTIVITY_REQUIRED', title: '이전 디로딩 완료 이후 일반 운동 기록', detail: '이전 디로딩 완료 이력이 없다면 적용되지 않아요.' },
  { field: 'todayClear', reason: 'TODAY_GENERAL_ACTIVITY', title: '오늘 실제 일반 운동 수행 기록 없음', detail: '오늘의 실제 일반 운동 기록을 확인해요.' },
  { field: 'activeSessionClear', reason: 'ACTIVE_GENERAL_SESSION', title: '진행 중인 일반 운동 없음', detail: '아직 기록이 없는 운동도 확인해요.' },
] as const

type PlanningRoute = { id: string; step: 'choice' | 'preview' }
type Flow = { id: string; options: Options; choice: Choice; preview?: Preview | MethodPreview; method?: MethodOptions }
export function DeloadDetail({ scope, controls, training, routineSource, onInvalid, active = null, periodDay, startHomeReady }: {
  scope: Scope; controls: DeloadControls; training: TrainingSchedule; onInvalid: (error: unknown) => void
  routineSource?: DeloadRoutineSource
  active?: Session | null
  periodDay?: { today: string; day: number }
  startHomeReady?: boolean
}) {
  const testAccount = useAccountTier() === 'TEST'
  const demo = usePublicDemo()
  const planningKey = `deload-planning:${scope.userId}:${scope.dataGeneration}`
  const [planningRoute, setPlanningRoute] = useScreenHistory<PlanningRoute | null>(planningKey, null)
  const [draft, setDraft] = useState<Flow | null>(null)
  const [browse, setBrowse] = useScreenHistory<DeloadBrowseRoute | null>(`deload-routine-browse:${scope.userId}:${scope.dataGeneration}`, null)
  const [request, setRequest] = useState<'options' | 'preview' | 'reorder' | null>(null)
  const [readIssue, setReadIssue] = useState<string | null>(null)
  const cache = useRef(new Map<string, Options>())
  const read = usePageRead(true)
  const write = controls.busy
  const period = training.period?.returnedToGeneral ? null : training.period
  const eligibilityView = controls.present
  const testRestart = testAccount && training.period?.status === 'COMPLETED'
  const activePeriod = period?.status === 'ACTIVE' || (!testRestart && (!!period || !!eligibilityView?.activePeriod))
  const completedToday = !testAccount && !!training.period?.returnedToGeneral
    || !!eligibilityView?.eligibility.reasons.includes('DELOAD_COMPLETED_TODAY')
  const flow = draft && draft.id === planningRoute?.id && (draft.method
    ? period?.status === 'ACTIVE' && period.id === draft.method.periodId : (!activePeriod || controls.preparingStartHome) && !completedToday) ? draft : null
  const preview = planningRoute?.step === 'preview' ? flow?.preview : undefined
  const step = preview ? 'preview' : flow ? 'choice' : null
  useLayoutEffect(() => {
    if (step) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [step])
  useLayoutEffect(() => {
    if (completedToday && planningRoute) setPlanningRoute(null, true)
  }, [completedToday, planningRoute, setPlanningRoute])
  useNavigationGuard(() => !write && !controls.startUncertain && (!controls.preparingStartHome || !!startHomeReady)
    && controls.changeUncertain !== 'method', planningKey)
  const latestEligibility = eligibilityView?.eligibility
  const awaitingTimeZone = latestEligibility?.reasons.includes('AWAITING_TIME_ZONE') ?? false
  const canPlan = (testRestart || latestEligibility?.eligible === true && !awaitingTimeZone)
    && !activePeriod && !completedToday && !controls.startUncertain
  const failRead = (error: unknown) => {
    if (boundaryError(error)) onInvalid(error)
    setReadIssue(deloadIssue(error, '디로딩 정보를 불러오지 못했어요.'))
  }
  const navigateRead = <T,>(action: NonNullable<typeof request>, load: (signal: AbortSignal) => Promise<T>, ready: (data: T) => void) => {
    if (request || write) return
    setReadIssue(null)
    setRequest(action)
    void read.read(load, ready, failRead).finally(() => setRequest(null))
  }
  const backToChoice = () => {
    if (!flow) return
    setReadIssue(null)
    navigateBack(() => setPlanningRoute({ id: flow.id, step: 'choice' }, true))
  }
  const backToDetail = () => {
    setReadIssue(null)
    navigateBack(() => setPlanningRoute(null, true))
  }
  const openOptions = (id?: string, preferred?: Choice) => {
    if (request || write) return
    const schedule = training.schedule
    const preset = schedule?.presets.find(x => x.id === (id ?? schedule.activeId))
    const key = [preset?.id, preset?.version, latestEligibility?.today, latestEligibility?.revision].join(':')
    const ready = (options: Options) => {
      const select = (choice: Choice) => {
        const id = flow?.id ?? newId()
        setDraft({ id, options, choice, preview: flow?.preview })
        if (!flow) setPlanningRoute({ id, step: 'choice' })
        else if (preview) backToChoice()
      }
      if (preferred && options.options.some(option => option.method === preferred.method)) {
        const option = options.options.find(item => item.method === preferred.method && item.split === preferred.split)
        select({ ...preferred, dates: option?.available ? option.suggestedDates : [] })
        return
      }
      const option = options.options.find(x => x.available && x.method !== 'REST' && x.method !== 'FREE') ?? options.options.find(x => x.available)
      if (!option) { setReadIssue('편성할 수 있는 방식이 없어요.'); return }
      select({ method: option.method, split: option.split, dates: option.suggestedDates })
    }
    if (testRestart && !flow) {
      navigateRead('options', async signal => {
        const eligibility = await controls.api.eligibility(scope, signal)
        signal.throwIfAborted()
        controls.rememberEligibility(eligibility)
        if (!eligibility.eligibility.eligible || eligibility.activePeriod) throw { code: 'DELOAD_NOT_ELIGIBLE' }
        return controls.api.options(scope, id, signal)
      }, ready)
      return
    }
    const previous = cache.current.get(key)
    if (previous) { setReadIssue(null); ready(previous); return }
    navigateRead('options', signal => controls.api.options(scope, id, signal), value => { cache.current.set(key, value); ready(value) })
  }
  const openMethod = () => {
    if (!period || period.status !== 'ACTIVE') return
    navigateRead('options', signal => controls.api.methodOptions(scope, period, signal), options => {
      const option = options.options.find(item => item.available && item.method === period.currentMethod && item.split === period.currentSplit)
        ?? options.options.find(item => item.available)
      if (!option) { setReadIssue('편성할 수 있는 방식이 없어요.'); return }
      const id = newId()
      setDraft({ id, options, method: options, choice: { method: option.method, split: option.split, dates: option.suggestedDates } })
      setPlanningRoute({ id, step: 'choice' })
    })
  }
  const dateOptions = flow?.method ? flow.method.availableDates
    : latestEligibility?.today ? datesBetween(latestEligibility.today, addDays(latestEligibility.today, 6)) : []
  const previewChoice = flow && choiceReady(flow.options.options, flow.choice, dateOptions)
    ? flow.choice : null
  const readPreview = (action: 'preview' | 'reorder', choice: Choice, onReady?: () => void) => {
    if (!flow) return
    const presetId = action === 'reorder' ? preview?.source.presetId : flow.options.sourcePresetId
    const input = { ...choice, dataGeneration: scope.dataGeneration, presetId }
    navigateRead<Preview | MethodPreview>(action, signal => flow.method && period
      ? controls.api.methodPreview(scope, { ...period, version: flow.method.periodVersion }, choice, signal)
      : controls.api.preview(scope, input, signal), result => {
      controls.clearStartIssue()
      if ('eligibility' in result && result.eligibility.reasons.includes('DELOAD_COMPLETED_TODAY')) {
        controls.rememberEligibility({ ...scope, eligibility: result.eligibility, activePeriod: false })
        setDraft(null)
        setPlanningRoute(null, true)
        return
      }
      const choice = action === 'preview' || flow.choice === preview?.choice ? result.choice : flow.choice
      setDraft({ ...flow, choice, preview: result })
      if (action === 'preview') setPlanningRoute({ id: flow.id, step: 'preview' })
      onReady?.()
    })
  }
  const applyMethod = async () => {
    if (!period || !flow?.method || !preview) return
    const applied = await (controls.changeUncertain === 'method' ? controls.retryChange()
      : controls.change({ ...period, version: flow.method.periodVersion }, preview.choice, preview.previewToken))
    if (applied) {
      setDraft(null)
      navigateBack(() => setPlanningRoute(null, true), 2)
    }
  }
  const reorderPreview = (dates: string[], onReady: () => void) => {
    if (!preview || controls.startUncertain) return
    readPreview('reorder', { ...preview.choice, dates }, onReady)
  }
  const loadEligibility = (signal: AbortSignal) => controls.api.eligibility(scope, signal)
  const restoreEligibility = useEffectEvent(() => {
    void read.read(loadEligibility, controls.rememberEligibility, failRead)
  })
  const timeZoneJustAvailable = awaitingTimeZone && !!training.analysis?.timeZone
  const needsEligibility = !period && !training.loading && (!latestEligibility || timeZoneJustAvailable)
  const eligibilityPending = !latestEligibility && (training.loading || needsEligibility && !readIssue)
  useEffect(() => {
    if (needsEligibility) restoreEligibility()
  }, [needsEligibility])
  const issue = readIssue ?? (controls.issue && controls.issue.code !== 'DELOAD_COMPLETED_TODAY'
    && ['setting', 'start', ...(flow?.method ? ['method'] : [])].includes(controls.issue.action) ? controls.issue.text : null)
  const startInvalid = controls.issue?.action === 'start' && ['DELOAD_PREVIEW_STALE', 'DELOAD_NOT_ELIGIBLE', 'DELOAD_SOURCE_CHANGED', 'DELOAD_SOURCE_PRESET_NOT_FOUND', 'DELOAD_ACTIVE_PERIOD'].includes(controls.issue.code)
  const previewStartIssue = !!preview && controls.issue?.action === 'start' && !controls.startUncertain && !readIssue
  const startFeedback = useReadErrorToast(previewStartIssue ? issue : undefined)
  const startRetry = <DeloadStartRetry controls={controls} onConfirmed={() => {
    setDraft(null)
    setPlanningRoute(null, true)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }} />
  const presets = training.schedule?.presets
  const sourceIndex = presets?.findIndex(preset => preset.id === preview?.source.presetId) ?? -1
  const sourceName = presets && sourceIndex >= 0 ? `${presetNumber(sourceIndex)}. ${presets[sourceIndex].name}` : undefined
  if (browse) return <DeloadRoutineBrowse scope={scope} training={training} source={routineSource} route={browse}
    setRoute={setBrowse} onInvalid={onInvalid} />
  return <section className={styles.page} aria-label="디로딩 상세" data-deload-entry={!flow && !period || undefined}>
    <RecordSubpageHeader title={preview ? '디로딩 일정 미리보기' : flow ? '디로딩 방식 선택' : '디로딩 상세'}
      onBack={preview ? backToChoice : flow ? backToDetail : controls.close}
      backLabel={preview ? '방식·요일 선택으로' : flow ? '디로딩 상세로' : '홈으로'}
      backDisabled={!!request || !!write || controls.startUncertain || controls.preparingStartHome || controls.changeUncertain === 'method'} />
    <DemoReadOnlyNotice>데모에서는 디로딩 분석과 추천을 확인할 수만 있어요.</DemoReadOnlyNotice>
    {issue && !controls.startUncertain && !previewStartIssue && <StatusNotice error>{issue}</StatusNotice>}
    {!preview && startRetry}
    {!period && <DeloadEndRetry controls={controls} />}
    {!flow && (period ? <DeloadLifecycle period={period} active={active} writable={!demo && !training.loading && training.protection === 'ACTIVE'}
      controls={controls} periodDay={periodDay} opening={request === 'options'} onMethod={openMethod}
      returnAction={<ReturnToGeneral training={training} controls={controls} onAutomatic={controls.returnHome} />} /> : <>
        <DeloadAnalysisCard training={training} controls={controls} entry />
        <Card>
          <h2>회복을 위한 기간</h2>
          <dl className={styles.recoveryDuration}>
            <div><dt>권장 기간</dt><dd><strong>7일</strong> 권장</dd></div>
            <div><dt>최대 기간</dt><dd><strong>10일</strong> 최대</dd></div>
          </dl>
          <ul className={styles.recoveryDetails}>
            <li><Icon icon={restAlertIcons.pause} size={16} /><p>운동량을 줄이거나 완전히 쉴 수 있어요.</p></li>
            <li><Icon icon={recordIcons.plan} size={16} /><p>계획된 운동을 반드시 완료할 필요는 없어요.</p></li>
          </ul>
          <p className={`${styles.recoveryNote} muted small`}>원본 루틴과 공식 승인 중량은 그대로 유지돼요.</p>
        </Card>
        <DeloadEligibilityCard eligibility={latestEligibility} loading={eligibilityPending} activePeriod={activePeriod}
          completedToday={completedToday} initializing={training.analysis?.calculationStatus === 'INITIAL'}
          timeZonePending={awaitingTimeZone && !activePeriod ? training.analysisPending || timeZoneJustAvailable : undefined}
          recheckTimeZone={training.recheckTimeZone} />
        <div className={styles.startPlan}>
          <Button variant="primary" disabled={demo || !canPlan} pending={!!write} loading={request === 'options'}
            keepLabelDuringLoading onClick={() => openOptions()}>디로딩 시작 계획</Button>
          <p className="muted small">방식·요일 선택 → 일정 미리보기 → 바로 시작</p>
        </div>
    </>)}
    {flow && !preview && <>
      {!flow.method && <DeloadPlanPresets presets={training.schedule?.presets} selected={flow.options.sourcePresetId}
        pending={!!request || !!write} onSelect={id => openOptions(id, flow.choice)}
        onDetails={() => setBrowse({ presetId: flow.options.sourcePresetId })} />}
      <DeloadPlanMethods key={flow.options.sourcePresetId} options={flow.options.options} choice={flow.choice} dates={dateOptions} pending={!!request || !!write}
        setChoice={choice => setDraft({ ...flow, choice })} />
      <Button variant="primary" disabled={!previewChoice} loading={request === 'preview'} pending={request === 'options' || !!write}
        onClick={() => { if (previewChoice) readPreview('preview', previewChoice) }}>이 일정으로 미리보기</Button>
    </>}
    {preview && <>
      <DeloadPreview preview={preview} sourceName={flow?.method ? undefined : sourceName}
        changePeriod={flow?.method && period ? period : undefined}
        locked={!!request || !!write || controls.startUncertain || controls.preparingStartHome || startInvalid || !!controls.changeUncertain}
        reordering={request === 'reorder'} onReorder={reorderPreview} />
      {flow?.method ? <div className={previewStyles.actions}>
        <Button pending={!!request || !!write || !!controls.changeUncertain} onClick={backToChoice}>뒤로 가기</Button>
        <Button variant="primary" disabled={!controls.changeUncertain && (!!preview.generated.issues.length
          || period?.version !== flow.method.periodVersion || periodDay?.today !== flow.method.today || !!active)}
          loading={write === 'method'} pending={!!request || !!write && write !== 'method'} keepLabelDuringLoading onClick={() => void applyMethod()}>
          {controls.changeUncertain ? '변경 결과 확인' : '변경 적용'}</Button>
      </div> : 'eligibility' in preview && startPreviewActions(preview)}
    </>}
    <Toast toast={startFeedback.toast} onDismiss={startFeedback.dismiss} />
  </section>

  function startPreviewActions(startPreview: Preview) {
    return <>
      {!startPreview.eligibility.eligible && !!startPreview.eligibility.reasons.length && <Card className="stack">
        <h2>디로딩 시작 자격</h2><ul className={styles.reasons}>{startPreview.eligibility.reasons.map(code => <li key={code}>{issueLabel(code)}</li>)}</ul>
      </Card>}
      <DeloadStartNotes />
      {controls.startUncertain ? startRetry : <div className={previewStyles.actions}>
        <Button pending={!!request || !!write || controls.preparingStartHome} onClick={backToChoice}>뒤로 가기</Button>
        <Button variant="primary" disabled={!startPreview.eligibility.eligible || startInvalid || !!startPreview.generated.issues.length}
          loading={write === 'start' || controls.preparingStartHome} pending={!!request || !!write && write !== 'start'} keepLabelDuringLoading onClick={() => void controls.start(startPreview)}>
          {startPreview.choice.method === 'FREE' ? '변경 적용' : '디로딩 시작'}</Button>
      </div>}
      {startInvalid && <Button pending={!!write || !!request} disabled={controls.startUncertain} onClick={() => {
        cache.current.clear()
        openOptions(startPreview.source.presetId, startPreview.choice)
      }}>최신 계획 다시 선택</Button>}
    </>
  }
}

function DeloadEligibilityCard({ eligibility, loading, activePeriod, completedToday, initializing, timeZonePending, recheckTimeZone }: {
  eligibility?: Eligibility; loading: boolean; activePeriod: boolean; completedToday: boolean
  initializing: boolean; timeZonePending?: boolean; recheckTimeZone: () => void
}) {
  const primaryReason = !activePeriod && eligibility?.eligible === false
    ? eligibility.reasons.find(code => eligibilityChecks.some(check => check.reason === code)) : undefined
  const noRecentWorkout = initializing && primaryReason === 'RECENT_GENERAL_ACTIVITY_REQUIRED'
  const [kind, label, message] = completedToday ? ['warning', '시작 불가', null] as const
    : activePeriod ? ['error', '시작 불가', '현재 디로딩 기간이 적용되어 있어요.'] as const
      : timeZonePending !== undefined ? ['neutral', timeZonePending ? '확인 중' : '확인 필요',
        timeZonePending ? '운동 날짜를 확인하고 있어요.' : '운동 날짜를 확인하지 못했어요. 기기 시간 설정과 연결을 확인해 주세요.'] as const
      : !eligibility ? ['neutral', loading ? '확인 중' : '확인 불가', loading ? '시작 자격을 확인하고 있어요.' : '시작 자격을 확인하지 못했어요.'] as const
        : eligibility.eligible ? ['success', '시작 가능', '오늘 디로딩을 시작할 수 있어요.'] as const
          : ['error', '시작 불가', noRecentWorkout ? '최근 일반 운동 기록이 없어요.'
            : primaryReason ? issueLabel(primaryReason) : '오늘은 디로딩을 시작할 수 없어요.'] as const
  const otherReasons = eligibility?.reasons.filter(code => code !== 'AWAITING_TIME_ZONE' && !eligibilityChecks.some(check => check.reason === code))
  return <Card aria-busy={(loading || timeZonePending) && !completedToday}>
    <div className={styles.entryHeading}>
      <h2>디로딩 시작 자격</h2><span role="status"><StatusTag kind={kind} label={label} /></span>
    </div>
    {completedToday ? <div className={styles.eligibilityNotice}>
      <span className={styles.eligibilityNoticeIcon}><Icon icon={periodCalendar} size={20} /></span>
      <div>
        <h3>{completedTodayNotice.title}</h3>
        <p className="muted small">{completedTodayNotice.description}</p>
      </div>
    </div> : timeZonePending !== undefined ? <>
      <p className={styles.eligibilityMessage}>{message}</p>
      {!timeZonePending && <NoticeButton icon onClick={recheckTimeZone}>운동 날짜 다시 확인</NoticeButton>}
    </> : <>
      <p className={styles.eligibilityMessage}>{message}</p>
      {noRecentWorkout && <p className="muted small">일반 운동을 시작하면 유효 훈련 주수가 자동으로 집계돼요.</p>}
      <p className="muted small">디로딩을 시작할 수 있는지는 분석을 켰는지, 몇 주를 쌓았는지와 관계없이 확인해요.</p>
      {!!otherReasons?.length && <p className="muted small">{otherReasons.map(issueLabel).join(' ')}</p>}
      <ul className={styles.checklist} aria-label="시작 자격 체크리스트">
        {eligibilityChecks.map(check => {
          const known = eligibility
          const evidence = known && eligibility[check.field]
          // The same positive response covers no previous completion and a satisfied check.
          const met = evidence && check.field !== 'afterPreviousCompletion'
          const unmet = known && !evidence && eligibility.reasons.includes(check.reason)
          const waived = known && !evidence && !unmet
          const detail = waived ? '이 조건은 시작을 제한하지 않아요.'
            : unmet && check.reason !== primaryReason ? issueLabel(check.reason) : check.detail
          return <li key={check.field} data-check-state={met ? 'met' : unmet ? 'unmet' : 'neutral'}>
            <FeedbackIcon name={met ? 'check' : unmet ? 'error' : 'info'} size={16} />
            <div>
              <strong>{check.title}</strong>
              <span className="sr-only">{met ? ' 충족. ' : unmet ? ' 미충족. ' : ''}</span>
              <p className="muted small">{detail}</p>
            </div>
          </li>
        })}
      </ul>
    </>}
  </Card>
}

function DeloadAnalysisCard({ training, controls, entry = false }: {
  training: TrainingSchedule; controls: DeloadControls; entry?: boolean
}) {
  const demo = usePublicDemo()
  const analysis = training.analysis
  const gauge = analysis?.enabled ? deloadProgress(analysis) : null
  const [accumulatedWeeks, targetWeeks] = gauge?.label?.split('/') ?? []
  return <Card hero={!entry} className={entry ? styles.entryAnalysis : 'stack'}>
    <div className={styles.analysisHeading}>{!entry && <DeloadMoon />}<h2>디로딩 분석</h2>
      {analysis && <Switch className={styles.analysisToggle} checked={analysis.enabled} aria-label="디로딩 분석" disabled={demo} pending={!!controls.busy}
        onClick={() => void controls.setting(analysis, !analysis.enabled)} />}
    </div>
    {entry && analysis && !analysis.enabled && <div className={styles.analysisOff}>
      <strong>분석이 꺼져 있어요.</strong>
      <p className="muted small">디로딩 시작 자격은 아래에서 확인할 수 있어요.</p>
    </div>}
    {entry && analysis?.enabled && <>
      <div className={`${styles.entryHeading} muted small`}>
        <span>훈련 주기 현황</span><span>기준 {weeksLabel(analysis.recommendationThreshold)} 유효 주</span>
      </div>
      {gauge?.label ? <>
        <p className={styles.analysisValue}><span style={{ color: gauge.color }}>{accumulatedWeeks}</span>{' / '}{targetWeeks}</p>
        <DeloadGauge {...gauge} />
      </> : analysis.calculationStatus !== 'AWAITING_TIME_ZONE' && <p className="muted small">{deloadStatusLabel[analysis.calculationStatus]}</p>}
      <p className="muted small">실제 일반 운동의 확정 기록을 기준으로 집계한 유효 훈련 주수예요.</p>
    </>}
    {!entry && analysis && gauge && <>
      <p>{deloadStatusLabel[analysis.calculationStatus]} · {gauge.label ?? '확정 누적 없음'}</p>
      <DeloadGauge {...gauge} />
      {analysis?.recommendationReady && <p className={styles.recommended}>디로딩을 추천해요.</p>}
    </>}
    {!analysis && <NoticeButton icon loading={training.analysisPending} onClick={training.recheckTimeZone}>분석 다시 확인</NoticeButton>}
  </Card>
}

export function ReturnToGeneral({ training, controls, onAutomatic }: { training: TrainingSchedule; controls: DeloadControls; onAutomatic?: () => void }) {
  const demo = usePublicDemo()
  const period = training.period
  if (period?.status !== 'COMPLETED' || period.returnedToGeneral) return null
  if (period.endReason === 'AUTOMATIC_COMPLETION' && onAutomatic) {
    return <Button variant="primary" onClick={() => { training.refresh(); onAutomatic() }}>일반 모드로 복귀</Button>
  }
  if (period.endReason !== 'MANUAL_COMPLETION') return null
  return <>
    {controls.issue?.action === 'return' && <StatusNotice error>{controls.issue.text}</StatusNotice>}
    <Button variant="primary" loading={controls.busy === 'return'} pending={training.loading || !!controls.busy && controls.busy !== 'return'}
      disabled={demo || !!controls.changeUncertain} onClick={() => void controls.returnToGeneral(period)}>일반 모드로 복귀</Button>
  </>
}
