import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { usePageRead } from '../../app/usePageRead.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { WeekDateGrid } from '../../components/common-ui/WeekDateGrid.tsx'
import segmented from '../../components/common-ui/SegmentedControl.module.css'
import { Icon } from '../../components/icons/Icon.tsx'
import { recordIcons } from '../../components/icons/record.tsx'
import { restAlertIcons } from '../../components/icons/rest-alert.tsx'
import { approvalChevron } from '../../components/icons/workout.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { CardioGoalRows } from '../workout-online/CardioGoalRows.tsx'
import { ExerciseHeading } from '../workout-online/RoutineDetail.tsx'
import routineStyles from '../workout-online/Routine.module.css'
import { SwitchMark } from '../settings/RestAlertSettings.tsx'
import { addDays, dayOfWeek, weekdays } from '../home/model.ts'
import { boundaryError } from '../home/load.ts'
import type { TrainingSchedule } from '../workout-online/useTrainingSchedule.ts'
import type { Scope, Session } from '../workout-online/types.ts'
import { DeloadEndRetry, DeloadLifecycle } from './DeloadLifecycle.tsx'
import type { Choice, Eligibility, EligibilityView, Method, Option, Options, Preview, Split } from './api.ts'
import { choiceReady, datesBetween, deloadProgress, issueLabel, shortDate, splitLabel, weeksLabel } from './presentation.ts'
import { DeloadGauge } from './DeloadGauge.tsx'
import type { DeloadControls } from './useDeloadControls.ts'
import { deloadIssue } from './useDeloadControls.ts'
import type { DeloadRecordsState } from './useDeloadRecords.ts'
import styles from './Deload.module.css'

const statusLabel = {
  DISABLED: '분석 꺼짐', AWAITING_TIME_ZONE: '시간대 미확정', INITIAL: '초기 누적',
  PAUSED: '누적 일시 정지', CONFIRMED: '누적 확정', AWAITING_REVIEW: '주간 판정 대기',
  PENDING: '누적 미확정', RECALCULATING: '다시 계산 중',
}

const eligibilityChecks = [
  { field: 'recentActual', reason: 'RECENT_GENERAL_ACTIVITY_REQUIRED', title: '최근 7일 내 실제 일반 운동 수행', detail: '오늘을 제외한 최근 7일의 운동 기록을 확인해요.' },
  { field: 'afterPreviousCompletion', reason: 'POST_COMPLETION_ACTIVITY_REQUIRED', title: '이전 디로딩 완료 이후 일반 운동 기록', detail: '이전 디로딩 완료 이력이 없다면 적용되지 않아요.' },
  { field: 'todayClear', reason: 'TODAY_GENERAL_ACTIVITY', title: '오늘 실제 일반 운동 수행 기록 없음', detail: '오늘의 실제 일반 운동 기록을 확인해요.' },
  { field: 'activeSessionClear', reason: 'ACTIVE_GENERAL_SESSION', title: '진행 중인 일반 운동 세션 없음', detail: '아직 수행 기록이 없는 세션도 확인해요.' },
] as const

const methodTitle: Record<Method, string> = { KEEP: '기존 운동일 유지', THREE: '주 3일 운동', TWO: '주 2일 운동', REST: '완전 휴식' }
const methodDescription: Partial<Record<Method, string>> = { KEEP: '원본의 운동 요일과 분할을 유지해요.', REST: '7일간 운동 계획 없이 쉬어요.' }
const splitTitle: Partial<Record<Split, string>> = { PPL: 'PPL 방식', FRONT_BACK: '전면·후면 방식' }
const planSplitTitle: Partial<Record<Split, string>> = { PPL: 'PPL 분배', FRONT_BACK: '전면·후면' }
const dateLabel = (date: string) => `${shortDate(date)} ${weekdays[dayOfWeek(date) - 1]}`

export function DeloadChoices({ options, choice, setChoice, dates, disabled, pending, startPlanning = false }: {
  options: Option[]; choice: Choice; setChoice: (choice: Choice) => void; dates: string[]; disabled?: boolean; pending?: boolean
  startPlanning?: boolean
}) {
  const [collapsed, setCollapsed] = useState(false)
  const methods = [...new Set(options.map(option => option.method))]
  const choose = (option: Option) => {
    setCollapsed(false)
    setChoice({ method: option.method, split: option.split, dates: option.method === choice.method ? choice.dates : option.suggestedDates })
  }
  const reason = (option: Option) => [...new Set(option.issues.map(entry => issueLabel(entry.code)))].join(' ')
  const methodReason = (alternatives: Option[]) => [...new Set(alternatives.map(reason).filter(Boolean))].join(' ') || '남은 기간에 배치할 수 없어요.'
  const dayPicker = (limit: number) => <>
    <div className={styles.heading}><h3>운동 요일 선택</h3><span className="muted small">{choice.dates.length}/{limit}일</span></div>
    <WeekDateGrid label="운동 요일 선택" today={dates[0]} selectedDates={choice.dates} disabled={disabled || pending} checkSelection={startPlanning}
      days={dates.map(date => ({ date, label: dateLabel(date), weekday: weekdays[dayOfWeek(date) - 1] }))}
      onSelect={date => {
        if (choice.dates.includes(date)) setChoice({ ...choice, dates: choice.dates.filter(value => value !== date) })
        else if (choice.dates.length < limit) setChoice({ ...choice, dates: [...choice.dates, date].sort() })
      }} />
    <p className="muted small">{choice.dates.length === limit
      ? '요일을 바꾸려면 선택한 날짜를 먼저 해제해 주세요.' : `운동할 날짜를 ${limit - choice.dates.length}개 더 선택해 주세요.`}</p>
  </>
  if (startPlanning) {
    const selectedOptions = options.filter(option => option.method === choice.method)
    const selected = selectedOptions.find(option => option.split === choice.split)
    const splitChoices = choice.method === 'THREE' || choice.method === 'TWO'
    const splitButton = (split: Split) => {
      const option = selectedOptions.find(option => option.split === split)
      return <Button key={split} variant="quiet" pending={pending} disabled={!option?.available} aria-pressed={choice.split === split}
        onClick={() => { if (option?.available) choose(option) }}>{planSplitTitle[split] ?? splitLabel[split]}</Button>
    }
    return <Card className="stack">
      <h2>운동 횟수와 분할</h2>
      <fieldset className={styles.fields} disabled={disabled} aria-label="운동 횟수와 분할">
        <div className={segmented.segment} data-options={methods.length === 4 ? 'four' : methods.length === 3 ? 'three' : methods.length === 1 ? 'one' : undefined}
          role="group" aria-label="운동 횟수">
          {methods.map(method => {
            const option = options.find(option => option.method === method && option.available)
            return <Button key={method} variant="quiet" pending={pending} disabled={!option} aria-pressed={choice.method === method}
              onClick={() => { if (option && choice.method !== method) choose(option) }}>{methodTitle[method]}</Button>
          })}
        </div>
        {methods.filter(method => method !== choice.method && !options.some(option => option.method === method && option.available)).map(method =>
          <p key={method} className="muted small">{methodTitle[method]} · {methodReason(options.filter(option => option.method === method))}</p>)}
        {splitChoices && <div className={segmented.segment} data-options={choice.method === 'TWO' ? 'three' : undefined} role="group" aria-label="운동 분할 방식">
          {choice.method === 'THREE' ? splitButton('PPL') : <>
            {splitButton('FRONT_BACK')}
            <Button variant="quiet" aria-pressed={false} disabled>상체·하체</Button>
          </>}
          {splitButton('EQUAL')}
        </div>}
        {selectedOptions.filter(option => !option.available && option !== selected && !!option.issues.length).map(option =>
          <p className="muted small" key={option.split}>{planSplitTitle[option.split] ?? splitLabel[option.split]} · {reason(option)}</p>)}
        {!selected?.available ? <StatusNotice>{methodReason(selected ? [selected] : selectedOptions)}</StatusNotice>
          : splitChoices ? dayPicker(selected.suggestedDates.length)
            : <p className="muted small">{methodDescription[choice.method]}</p>}
      </fieldset>
    </Card>
  }
  return <fieldset className={styles.fields} disabled={disabled} data-button-pending={pending || undefined}>
    <legend>운동 횟수와 분할</legend>
    {methods.map(method => {
      const alternatives = options.filter(option => option.method === method)
      const available = alternatives.find(option => option.available)
      const selected = method === choice.method
      const adjustable = method === 'THREE' || method === 'TWO'
      const expanded = selected && adjustable && !collapsed
      const limit = available?.suggestedDates.length ?? 0
      return <Card key={method} className={styles.methodCard} data-selected={selected || undefined}>
        <Button variant="quiet" shape="control" className={styles.methodButton} pending={pending} disabled={!available}
          aria-pressed={selected} aria-expanded={adjustable ? expanded : undefined}
          onClick={() => { if (selected) setCollapsed(!collapsed); else if (available) choose(available) }}>
          {methodTitle[method]}{adjustable && <Icon icon={approvalChevron} />}
        </Button>
        {!adjustable && <p className="muted small">{methodDescription[method]}</p>}
        {!available && <p className="muted small">{alternatives[0]?.issues.map(entry => issueLabel(entry.code)).join(' ') || '남은 기간에 배치할 수 없어요.'}</p>}
        {expanded && <>
          <div className={styles.splitChoices} role="group" aria-label="운동 분할 방식">
            {alternatives.map(option => <div key={option.split} className="stack">
              <Button pending={pending} disabled={!option.available} aria-pressed={option.split === choice.split}
                onClick={() => choose(option)}>{splitTitle[option.split] ?? splitLabel[option.split]}</Button>
              {!!option.issues.length && <p className="muted small">{[...new Set(option.issues.map(entry => issueLabel(entry.code)))].join(' ')}</p>}
            </div>)}
          </div>
          {dayPicker(limit)}
        </>}
      </Card>
    })}
  </fieldset>
}

type Flow = { options: Options; choice: Choice; preview?: Preview }
export function DeloadDetail({ scope, controls, training, onInvalid, active = null, canAbandon = false, abandon, periodDay, records, onOpenRecord }: {
  scope: Scope; controls: DeloadControls; training: TrainingSchedule; onInvalid: (error: unknown) => void
  active?: Session | null; canAbandon?: boolean; abandon: () => Promise<boolean>
  periodDay?: { today: string; day: number }; records: DeloadRecordsState; onOpenRecord: (id: string) => void
}) {
  const [flow, setFlow] = useState<Flow | null>(null)
  const planning = !!flow
  useLayoutEffect(() => {
    if (planning) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [planning])
  const [eligibility, setEligibility] = useState(controls.present)
  const [request, setRequest] = useState<'options' | 'preview' | null>(null)
  const [readIssue, setReadIssue] = useState<string | null>(null)
  const cache = useRef(new Map<string, Options>())
  const read = usePageRead(true)
  const write = controls.busy
  const period = training.period
  const eligibilityView = controls.present ?? eligibility
  const activePeriod = !!period || !!eligibilityView?.activePeriod
  const latestEligibility = eligibilityView?.eligibility
  const awaitingTimeZone = latestEligibility?.reasons.includes('AWAITING_TIME_ZONE') ?? false
  const canPlan = latestEligibility?.eligible === true && !awaitingTimeZone && !activePeriod && !controls.startUncertain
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
  const openOptions = (id?: string, preferred?: Choice) => {
    const schedule = training.schedule
    const preset = schedule?.presets.find(x => x.id === (id ?? schedule.activeId))
    const key = [preset?.id, preset?.version, latestEligibility?.today, latestEligibility?.revision].join(':')
    const ready = (options: Options) => {
      const option = options.options.find(x => x.available && x.method === preferred?.method && x.split === preferred.split)
        ?? options.options.find(x => x.available && x.method !== 'REST') ?? options.options.find(x => x.available)
      if (!option) { setReadIssue('편성할 수 있는 방식이 없어요.'); return }
      setFlow({ options, choice: { method: option.method, split: option.split, dates: option.suggestedDates } })
    }
    const previous = cache.current.get(key)
    if (previous) { ready(previous); return }
    navigateRead('options', signal => controls.api.options(scope, id, signal), value => { cache.current.set(key, value); ready(value) })
  }
  const showPreview = () => {
    if (!flow) return
    navigateRead('preview', signal => controls.api.preview(scope, { ...flow.choice, dataGeneration: scope.dataGeneration, presetId: flow.options.sourcePresetId }, signal), preview => {
      controls.clearStartIssue()
      setFlow({ ...flow, choice: preview.choice, preview })
    })
  }
  const loadEligibility = (signal: AbortSignal) => controls.api.eligibility(scope, signal)
  const rememberEligibility = (value: EligibilityView) => {
    setEligibility(value)
    controls.rememberEligibility(value)
  }
  const restoreEligibility = useEffectEvent(() => {
    void read.read(loadEligibility, rememberEligibility, failRead)
  })
  const timeZoneJustAvailable = awaitingTimeZone && !!training.analysis?.timeZone
  const needsEligibility = !period && !training.loading && (!latestEligibility || timeZoneJustAvailable)
  const eligibilityPending = !latestEligibility && (training.loading || needsEligibility && !readIssue)
  useEffect(() => {
    if (needsEligibility) restoreEligibility()
  }, [needsEligibility])
  const issue = readIssue ?? (controls.issue && ['setting', 'start'].includes(controls.issue.action) ? controls.issue.text : null)
  const dateOptions = latestEligibility?.today ? datesBetween(latestEligibility.today, addDays(latestEligibility.today, 6)) : []
  const ready = flow && choiceReady(flow.options.options, flow.choice, dateOptions)
  const startInvalid = controls.issue?.action === 'start' && ['DELOAD_PREVIEW_STALE', 'DELOAD_NOT_ELIGIBLE', 'DELOAD_SOURCE_CHANGED', 'DELOAD_SOURCE_PRESET_NOT_FOUND', 'DELOAD_ACTIVE_PERIOD'].includes(controls.issue.code)
  return <section className={styles.page} aria-label="디로딩 상세" data-deload-entry={!flow && !period || undefined}>
    <RecordSubpageHeader title={flow?.preview ? '디로딩 일정 미리보기' : flow ? '디로딩 방식 선택' : period ? '디로딩' : '디로딩 상세'}
      onBack={flow?.preview ? () => setFlow({ ...flow, preview: undefined }) : flow ? () => setFlow(null) : controls.close}
      backLabel={flow?.preview ? '방식·요일 선택으로' : flow ? '디로딩 상세로' : '홈으로'}
      backDisabled={!!request || !!write || controls.startUncertain} />
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    {controls.startUncertain && !flow?.preview && <StatusNotice>디로딩 시작 결과를 확인하지 못했어요.
      <Button loading={write === 'start'} onClick={() => void controls.retryStart()}>시작 결과 확인</Button>
    </StatusNotice>}
    {!period && <DeloadEndRetry controls={controls} />}
    {!flow && <>
      <DeloadAnalysisCard training={training} controls={controls} entry={!period} />
      {period ? <DeloadLifecycle period={period} active={active} writable={!training.loading && training.protection === 'ACTIVE'}
        canAbandon={canAbandon} controls={controls} abandon={abandon} periodDay={periodDay} records={records} onOpenRecord={onOpenRecord} /> : <>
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
          <p className={`${styles.recoveryNote} muted small`}>원본 루틴과 공식 승인 중량은 그대로 유지됩니다.</p>
        </Card>
        <DeloadEligibilityCard eligibility={latestEligibility} loading={eligibilityPending}
          awaitingTimeZone={awaitingTimeZone} activePeriod={activePeriod} />
        <div className={styles.startPlan}>
          <Button variant="primary" disabled={!canPlan} pending={!!write} loading={request === 'options'}
            keepLabelDuringLoading onClick={() => openOptions()}>디로딩 시작 계획</Button>
          <p className="muted small">방식·요일 선택 → 일정 미리보기 → 바로 시작</p>
        </div>
      </>}
      <ReturnToGeneral training={training} controls={controls} />
    </>}
    {flow && !flow.preview && <>
      <section className="stack" aria-label="원본 주간 프리셋">
        <h2>원본 주간 프리셋</h2>
        <div className={routineStyles.cardList}>
          {(training.schedule?.presets ?? [{ id: flow.options.sourcePresetId, name: '현재 원본', assignments: [] }]).map(preset => {
            const selected = preset.id === flow.options.sourcePresetId
            const assignedDays = preset.assignments.filter(day => day.routineId).map(day => weekdays[day.dayOfWeek - 1])
            return <article key={preset.id} className={`${routineStyles.compactCard} ${selected ? routineStyles.assignedCard : ''}`}>
              <Button variant="quiet" shape="control" className={routineStyles.cardBody} aria-pressed={selected}
                pending={!!request || !!write} onClick={() => { if (!selected) openOptions(preset.id) }}>
                <span className={routineStyles.cardName}>{preset.name}</span>
                {!!assignedDays.length && <span className={routineStyles.cardDays}>{assignedDays.join(' · ')}</span>}
              </Button>
            </article>
          })}
        </div>
      </section>
      <DeloadChoices startPlanning options={flow.options.options} choice={flow.choice} dates={dateOptions} pending={!!request || !!write}
        setChoice={choice => setFlow({ ...flow, choice })} />
      <Button variant="primary" disabled={!ready} loading={request === 'preview'} pending={request === 'options' || !!write}
        onClick={showPreview}>이 일정으로 미리보기</Button>
    </>}
    {flow?.preview && <>
      <PreviewPlan key={flow.preview.previewToken} preview={flow.preview}
        sourceName={training.schedule?.presets.find(preset => preset.id === flow.preview?.source.presetId)?.name} />
      {!flow.preview.eligibility.eligible && !!flow.preview.eligibility.reasons.length && <Card className="stack">
        <h2>디로딩 시작 자격</h2><ul className={styles.reasons}>{flow.preview.eligibility.reasons.map(code => <li key={code}>{issueLabel(code)}</li>)}</ul>
      </Card>}
      <Card className="stack"><h2>시작 전 확인</h2><p className="muted small">원본 루틴과 공식 승인 중량은 그대로 유지돼요. 시작 후에는 미수행 임시 루틴을 편집하거나 이동·삭제할 수 있어요.</p></Card>
      <Button variant="primary" disabled={!controls.startUncertain && (activePeriod || !flow.preview.eligibility.eligible || startInvalid || !!flow.preview.generated.issues.length)}
        loading={write === 'start'} pending={!!request || !!write && write !== 'start'} onClick={() => void controls.start(flow.preview!)}>
        {controls.startUncertain ? '시작 결과 확인' : '이 일정으로 디로딩 시작'}</Button>
      {startInvalid && <Button pending={!!write || !!request} disabled={controls.startUncertain} onClick={() => {
        cache.current.clear()
        openOptions(flow.options.sourcePresetId, flow.choice)
      }}>최신 계획 다시 선택</Button>}
    </>}
  </section>
}

function DeloadEligibilityCard({ eligibility, loading, awaitingTimeZone, activePeriod }: {
  eligibility?: Eligibility; loading: boolean; awaitingTimeZone: boolean; activePeriod: boolean
}) {
  const primaryReason = !activePeriod && !awaitingTimeZone && eligibility?.eligible === false
    ? eligibility.reasons.find(code => eligibilityChecks.some(check => check.reason === code)) : undefined
  const [kind, label, message] = activePeriod ? ['error', '시작 불가', '현재 디로딩 기간이 적용되어 있어요.'] as const
    : awaitingTimeZone ? ['neutral', '시간대 미확정', issueLabel('AWAITING_TIME_ZONE')] as const
      : !eligibility ? ['neutral', loading ? '확인 중' : '확인 불가', loading ? '시작 자격을 확인하고 있어요.' : '시작 자격을 확인하지 못했어요.'] as const
        : eligibility.eligible ? ['success', '시작 가능', '오늘 디로딩을 시작할 수 있어요.'] as const
          : ['error', '시작 불가', primaryReason ? issueLabel(primaryReason) : '오늘은 디로딩을 시작할 수 없어요.'] as const
  const otherReasons = eligibility?.reasons.filter(code => code !== 'AWAITING_TIME_ZONE' && !eligibilityChecks.some(check => check.reason === code))
  return <Card aria-busy={loading}>
    <div className={styles.entryHeading}>
      <h2>디로딩 시작 자격</h2><span role="status"><StatusTag kind={kind} label={label} /></span>
    </div>
    <p className={styles.eligibilityMessage}>{message}</p>
    <p className="muted small">디로딩 시작 가능 여부는 분석 ON/OFF 및 누적 주수와 별개로 확인합니다.</p>
    {!!otherReasons?.length && <p className="muted small">{otherReasons.map(issueLabel).join(' ')}</p>}
    <ul className={styles.checklist} aria-label="시작 자격 체크리스트">
      {eligibilityChecks.map(check => {
        const known = eligibility && !awaitingTimeZone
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
  </Card>
}

function DeloadAnalysisCard({ training, controls, entry = false }: { training: TrainingSchedule; controls: DeloadControls; entry?: boolean }) {
  const analysis = training.analysis
  const gauge = analysis?.enabled ? deloadProgress(analysis) : null
  const [accumulatedWeeks, targetWeeks] = gauge?.label?.split('/') ?? []
  return <Card hero={!entry} className={entry ? styles.entryAnalysis : 'stack'}>
    <div className={styles.analysisHeading}>{!entry && <DeloadMoon />}<h2>디로딩 분석</h2>
      {analysis && <Button variant="quiet" className={styles.analysisToggle} role="switch" aria-checked={analysis.enabled}
        aria-label="디로딩 분석" pending={!!controls.busy} onClick={() => void controls.setting(analysis, !analysis.enabled)}>
        <SwitchMark on={analysis.enabled} />
      </Button>}
    </div>
    {entry && analysis && !analysis.enabled && <div className={styles.analysisOff}>
      <strong>분석이 꺼져 있습니다.</strong>
      <p className="muted small">디로딩 시작 자격은 아래에서 확인할 수 있어요.</p>
    </div>}
    {entry && analysis?.enabled && <>
      <div className={`${styles.entryHeading} muted small`}>
        <span>훈련 주기 현황</span><span>기준 {weeksLabel(analysis.recommendationThreshold)} 유효 주</span>
      </div>
      {gauge?.label ? <>
        <p className={styles.analysisValue}><span style={{ color: gauge.color }}>{accumulatedWeeks}</span>{' / '}{targetWeeks}</p>
        <DeloadGauge {...gauge} />
      </> : <p className="muted small">{statusLabel[analysis.calculationStatus]}</p>}
      <p className="muted small">실제 일반 운동의 확정 기록을 기준으로 집계한 유효 훈련 주수예요.</p>
    </>}
    {!entry && analysis && gauge && <>
      <p>{statusLabel[analysis.calculationStatus]} · {gauge.label ?? '확정 누적 없음'}</p>
      <DeloadGauge {...gauge} />
      {analysis?.recommendationReady && <p className={styles.recommended}>디로딩을 추천해요.</p>}
    </>}
    {!analysis && <Button loading={training.analysisPending} onClick={training.refresh}>분석 다시 확인</Button>}
  </Card>
}

export function DeloadAnalysisSettings({ training, controls, onBack }: { training: TrainingSchedule; controls: DeloadControls; onBack: () => void }) {
  return <section className={styles.page} aria-label="디로딩 설정">
    <RecordSubpageHeader title="디로딩 설정" onBack={onBack} backLabel="설정으로" backDisabled={!!controls.busy} />
    {controls.issue?.action === 'setting' && <StatusNotice error>{controls.issue.text}</StatusNotice>}
    <DeloadAnalysisCard training={training} controls={controls} />
    <ReturnToGeneral training={training} controls={controls} />
  </section>
}

function ReturnToGeneral({ training, controls }: { training: TrainingSchedule; controls: DeloadControls }) {
  const period = training.period
  if (period?.status !== 'COMPLETED' || period.endReason !== 'MANUAL_COMPLETION' || period.returnedToGeneral) return null
  return <>
    {controls.issue?.action === 'return' && <StatusNotice error>{controls.issue.text}</StatusNotice>}
    <Button variant="primary" loading={controls.busy === 'return'} pending={training.loading || !!controls.busy && controls.busy !== 'return'}
      disabled={!!controls.changeUncertain} onClick={() => void controls.returnToGeneral(period)}>일반 모드로 복귀</Button>
  </>
}

function PreviewPlan({ preview, sourceName }: { preview: Preview; sourceName?: string }) {
  const plans = preview.generated.plans.filter(plan => plan.weights.length || plan.cardio.length).sort((a, b) => a.date.localeCompare(b.date))
  const [expanded, setExpanded] = useState<string | undefined>(plans[0]?.date)
  return <>
    <Card className="stack"><h2>{methodTitle[preview.choice.method]} · {splitLabel[preview.choice.split]}</h2>
      {sourceName && <p className="muted small">원본 프리셋 · {sourceName}</p>}
      <p className="muted small">{dateLabel(preview.source.today)} ~ {dateLabel(addDays(preview.source.today, 6))} · 권장 7일</p>
      {!!preview.generated.issues.length && <ul className={styles.reasons}>{[...new Set(preview.generated.issues.map(entry => issueLabel(entry.code)))].map(issue => <li key={issue}>{issue}</li>)}</ul>}
      {!plans.length && !preview.generated.issues.length && <p>{preview.choice.method === 'REST'
        ? '7일간 완전 휴식해요. 운동 없이 디로딩을 완료할 수 있어요.' : '편성된 운동이 없어요.'}</p>}
    </Card>
    {plans.map(plan => <Card key={plan.date} className={styles.previewCard}>
      <h3><Button variant="quiet" shape="control" className={styles.previewButton} aria-expanded={expanded === plan.date}
        onClick={() => setExpanded(expanded === plan.date ? undefined : plan.date)}>
        <time dateTime={plan.date}>{dateLabel(plan.date)}</time><strong>{plan.label}</strong><Icon icon={approvalChevron} />
      </Button></h3>
      {expanded === plan.date && <div className={styles.comparison}>
        <div className={styles.goalPair}><b>원본 루틴</b><b>디로딩 추천</b></div>
        {plan.weights.map((weight, index) => <div key={weight.original.id + ':' + index} className={styles.target}>
          <ExerciseHeading as="h4" index={index} name={weight.original.exerciseName} />
          {weight.original.loadSemantics === 'ASSISTANCE' ? <small className="muted">보조 중량</small>
            : weight.original.loadType === 'BODYWEIGHT' && <small className="muted">추가 중량</small>}
          <div className={styles.goalPair}>
            <div className={styles.weightValue}><strong>{weight.original.approvedWeightKg ?? weight.original.initialWeightKg} <small>kg</small></strong>
              <span>{weight.original.setCount}세트 · {reps(weight.original)}회</span></div>
            <div className={styles.weightValue}><strong>{weight.weightKg} <small>kg</small></strong>
              <span>{weight.setCount}세트 · {reps(weight)}회</span></div>
          </div>
        </div>)}
        {plan.cardio.map((cardio, index) => <div key={cardio.original.id + ':' + index} className={styles.target}>
          <ExerciseHeading as="h4" index={plan.weights.length + index} name={cardio.target.name} />
          <div className={styles.goalPair}><CardioGoalRows plan={cardio.original.plan} stacked /><CardioGoalRows plan={cardio.target} stacked /></div>
        </div>)}
      </div>}
    </Card>)}
  </>
}
const reps = ({ minReps, maxReps }: { minReps: number; maxReps: number }) => minReps === maxReps ? minReps : `${minReps}~${maxReps}`
