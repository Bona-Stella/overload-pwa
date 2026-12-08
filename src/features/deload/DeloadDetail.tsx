import { useRef, useState } from 'react'
import { usePageRead } from '../../app/usePageRead.ts'
import { Button, Card, Field, StatusNotice } from '../../components/ui.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { CardioGoalRows } from '../workout-online/CardioGoalRows.tsx'
import { RoutinePlan } from '../home/HomePanel.tsx'
import { addDays, dayOfWeek, weekdays } from '../home/model.ts'
import { boundaryError } from '../home/load.ts'
import type { TrainingSchedule } from '../workout-online/useTrainingSchedule.ts'
import type { Scope, Session } from '../workout-online/types.ts'
import { DeloadEndRetry, DeloadLifecycle } from './DeloadLifecycle.tsx'
import type { Choice, Method, Option, Options, Preview } from './api.ts'
import { analysisWeeks, datesBetween, issueLabel, methodLabel, shortDate, splitLabel, weeksLabel } from './presentation.ts'
import type { DeloadControls } from './useDeloadControls.ts'
import { deloadIssue } from './useDeloadControls.ts'
import styles from './Deload.module.css'

const statusLabel = {
  DISABLED: '분석 꺼짐', AWAITING_TIME_ZONE: '시간대 미확정', INITIAL: '초기 누적',
  PAUSED: '누적 일시 정지', CONFIRMED: '누적 확정', AWAITING_REVIEW: '주간 판정 대기',
  PENDING: '누적 미확정', RECALCULATING: '다시 계산 중',
}

export function DeloadChoices({ options, choice, setChoice, dates, disabled, pending }: {
  options: Option[]; choice: Choice; setChoice: (choice: Choice) => void; dates: string[]; disabled?: boolean; pending?: boolean
}) {
  const alternative = (method: Method) => options.find(x => x.method === method && x.available) ?? options.find(x => x.method === method)
  const selected = options.filter(x => x.method === choice.method)
  const choose = (option: Option) => setChoice({ method: option.method, split: option.split, dates: [...option.suggestedDates] })
  return <fieldset className={styles.fields} disabled={disabled || pending}>
    <legend>디로딩 방식</legend>
    <div className={styles.choices}>{([...new Set(options.map(x => x.method))]).map(method => {
      const option = alternative(method)!
      return <Button key={method} pending={pending} aria-pressed={method === choice.method} onClick={() => choose(option)}>{methodLabel[method]}</Button>
    })}</div>
    {selected.length > 1 && <div className={styles.choices} role="group" aria-label="분할 방식">
      {selected.map(option => <Button key={option.split} disabled={!option.available} pending={pending}
        title={option.issues.map(x => issueLabel(x.code)).join(' ')} aria-pressed={option.split === choice.split}
        onClick={() => choose(option)}>{splitLabel[option.split]}</Button>)}
    </div>}
    {selected.flatMap(option => option.issues.map(entry => <p className="muted small" key={option.split + ':' + entry.code + ':' + entry.sourceId}>{splitLabel[option.split]} · {issueLabel(entry.code)}</p>))}
    {choice.dates.length > 0 && <div className={styles.dateChoices}>
      {choice.dates.map((date, index) => <Field key={index} label={`운동일 ${index + 1}`}>
        <select value={date} onChange={event => setChoice({ ...choice, dates: choice.dates.map((value, slot) => slot === index ? event.target.value : value) })}>
          {!dates.includes(date) && <option value={date} disabled>{shortDate(date)}</option>}
          {dates.map(value => <option key={value} value={value} disabled={value !== date && choice.dates.includes(value)}>{shortDate(value)} {weekdays[dayOfWeek(value) - 1]}</option>)}
        </select>
      </Field>)}
    </div>}
  </fieldset>
}

type Flow = { options: Options; choice: Choice; preview?: Preview }
export function DeloadDetail({ scope, controls, training, onInvalid, active = null, canAbandon = false, abandon }: {
  scope: Scope; controls: DeloadControls; training: TrainingSchedule; onInvalid: (error: unknown) => void
  active?: Session | null; canAbandon?: boolean; abandon: () => Promise<boolean>
}) {
  const [flow, setFlow] = useState<Flow | null>(null)
  const [eligibility, setEligibility] = useState(controls.present)
  const [request, setRequest] = useState<'options' | 'preview' | 'eligibility' | null>(null)
  const [readIssue, setReadIssue] = useState<string | null>(null)
  const cache = useRef(new Map<string, Options>())
  const read = usePageRead(true)
  const write = controls.busy
  const period = training.period
  const activePeriod = !!period || (controls.present ?? eligibility)?.activePeriod
  const latestEligibility = (controls.present ?? eligibility)?.eligibility
  const navigateRead = <T,>(action: NonNullable<typeof request>, load: (signal: AbortSignal) => Promise<T>, ready: (data: T) => void) => {
    if (request || write) return
    setReadIssue(null)
    setRequest(action)
    void read.read(load, ready, error => {
      if (boundaryError(error)) onInvalid(error)
      setReadIssue(deloadIssue(error, '디로딩 정보를 불러오지 못했어요.'))
    }).finally(() => setRequest(null))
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
  const refreshEligibility = () => navigateRead('eligibility', signal => controls.api.eligibility(scope, signal), value => {
    setEligibility(value)
    controls.rememberEligibility(value)
  })
  const issue = readIssue ?? (controls.issue && ['setting', 'start'].includes(controls.issue.action) ? controls.issue.text : null)
  const dateOptions = latestEligibility?.today ? datesBetween(latestEligibility.today, addDays(latestEligibility.today, 6)) : []
  const ready = flow?.options.options.some(option => option.available && option.method === flow.choice.method && option.split === flow.choice.split)
  const startInvalid = controls.issue?.action === 'start' && ['DELOAD_PREVIEW_STALE', 'DELOAD_NOT_ELIGIBLE', 'DELOAD_SOURCE_CHANGED', 'DELOAD_SOURCE_PRESET_NOT_FOUND', 'DELOAD_ACTIVE_PERIOD'].includes(controls.issue.code)
  return <section className={styles.page} aria-label="디로딩 상세">
    <RecordSubpageHeader title={flow?.preview ? '디로딩 미리보기' : flow ? '디로딩 시작 계획' : '디로딩'}
      onBack={controls.close} backLabel="홈으로" backDisabled={!!write || controls.startUncertain} />
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    {controls.startUncertain && !flow?.preview && <StatusNotice>디로딩 시작 결과를 확인하지 못했어요.
      <Button loading={write === 'start'} onClick={() => void controls.retryStart()}>시작 결과 확인</Button>
    </StatusNotice>}
    {!period && <DeloadEndRetry controls={controls} />}
    {!flow && <>
      <DeloadAnalysisCard training={training} controls={controls} />
      {period ? <DeloadLifecycle period={period} active={active} writable={!training.loading && training.protection === 'ACTIVE'}
        canAbandon={canAbandon} controls={controls} abandon={abandon} /> : <Card className="stack">
        <h2>디로딩 시작 자격</h2>
        <p>{activePeriod ? '현재 디로딩 기간이 적용되어 있어요.' : latestEligibility?.eligible ? '오늘 디로딩을 시작할 수 있어요.' : '현재 시작 조건을 충족하지 않았어요.'}</p>
        {!!latestEligibility?.reasons.length && <ul className={styles.reasons}>{latestEligibility.reasons.map(code => <li key={code}>{issueLabel(code)}</li>)}</ul>}
        <div className="row">
          <Button loading={request === 'eligibility'} pending={!!write || !!request && request !== 'eligibility'} onClick={refreshEligibility}>자격 다시 확인</Button>
          {!activePeriod && <Button variant={latestEligibility?.eligible ? 'primary' : 'secondary'} disabled={!latestEligibility?.today || controls.startUncertain}
            pending={!!write || !!request && request !== 'options'} loading={request === 'options'} onClick={() => openOptions()}>
            {latestEligibility?.eligible ? '디로딩 시작 계획' : '계획 미리보기'}</Button>}
        </div>
      </Card>}
      <ReturnToGeneral training={training} controls={controls} />
    </>}
    {flow && !flow.preview && <Card className="stack">
      <Field label="원본 주간 프리셋">
        <select value={flow.options.sourcePresetId} disabled={!!request || !!write}
          onChange={event => openOptions(event.target.value)}>
          {!training.schedule?.presets.some(preset => preset.id === flow.options.sourcePresetId) && <option value={flow.options.sourcePresetId}>현재 원본</option>}
          {training.schedule?.presets.map(preset => <option key={preset.id} value={preset.id}>{preset.name}{preset.id === training.schedule?.activeId ? ' · 활성' : ''}</option>)}
        </select>
      </Field>
      <DeloadChoices options={flow.options.options} choice={flow.choice} dates={dateOptions} pending={!!request || !!write}
        setChoice={choice => setFlow({ ...flow, choice })} />
      <Button variant="primary" disabled={!ready || !flow.choice.dates.every(date => dateOptions.includes(date))}
        loading={request === 'preview'} pending={request === 'options' || !!write} onClick={showPreview}>미리보기</Button>
      <Button pending={!!request || !!write} onClick={() => setFlow(null)}>시작 자격으로</Button>
    </Card>}
    {flow?.preview && <>
      <PreviewPlan preview={flow.preview} />
      <p className="muted small">원본 루틴과 공식 승인 중량은 그대로 유지됩니다.</p>
      <Button variant="primary" disabled={!controls.startUncertain && (activePeriod || !flow.preview.eligibility.eligible || startInvalid || !!flow.preview.generated.issues.length)}
        loading={write === 'start'} pending={!!write && write !== 'start'} onClick={() => void controls.start(flow.preview!)}>
        {controls.startUncertain ? '시작 결과 확인' : '디로딩 시작'}</Button>
      <Button pending={!!write || !!request} disabled={controls.startUncertain} onClick={() => {
        if (startInvalid) { cache.current.clear(); openOptions(flow.options.sourcePresetId, flow.choice) }
        else setFlow({ ...flow, preview: undefined })
      }}>계획 다시 선택</Button>
    </>}
  </section>
}

function DeloadAnalysisCard({ training, controls }: { training: TrainingSchedule; controls: DeloadControls }) {
  const analysis = training.analysis
  const weeks = analysisWeeks(analysis)
  return <Card hero className="stack">
    <div className={styles.heading}><DeloadMoon /><h2>디로딩 분석</h2></div>
    <p>{analysis ? statusLabel[analysis.calculationStatus] : '분석 상태 확인 필요'}
      {analysis?.enabled && (weeks ? ' · ' + weeksLabel(weeks) + '/' + weeksLabel(analysis.recommendationThreshold) + '주' : ' · 확정 누적 없음')}</p>
    {analysis?.recommendationReady && <p className={styles.recommended}>디로딩을 추천해요.</p>}
    {analysis ? <Button role="switch" aria-checked={analysis.enabled} aria-label="디로딩 분석" loading={controls.busy === 'setting'}
      pending={!!controls.busy && controls.busy !== 'setting'} onClick={() => void controls.setting(analysis, !analysis.enabled)}>{analysis.enabled ? '분석 ON' : '분석 OFF'}</Button>
      : <Button loading={training.analysisPending} onClick={training.refresh}>분석 다시 확인</Button>}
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

function PreviewPlan({ preview }: { preview: Preview }) {
  return <>
    <Card className="stack"><h2>원본 주간 계획</h2>
      {!preview.source.days.length && <p>배정된 운동일이 없어요.</p>}
      {preview.source.days.map(({ weekday, routine }) => <details key={weekday}>
        <summary>{weekdays[weekday - 1]} · {routine.name}</summary><RoutinePlan routine={routine} />
      </details>)}
    </Card>
    <Card className="stack"><h2>{methodLabel[preview.choice.method]} · {splitLabel[preview.choice.split]}</h2>
      {!preview.generated.plans.length && !preview.generated.issues.length && <p>편성된 운동이 없어요.</p>}
      {!!preview.generated.issues.length && <ul className={styles.reasons}>{preview.generated.issues.map(x => <li key={x.code + ':' + x.sourceId}>{issueLabel(x.code)}</li>)}</ul>}
      {preview.generated.plans.map(plan => <section key={plan.date} className={styles.comparison}>
        <h3>{shortDate(plan.date)} {weekdays[dayOfWeek(plan.date) - 1]} · {plan.label}</h3>
        {plan.weights.map((weight, index) => <div key={weight.original.id + ':' + index} className={styles.target}>
          <strong>{weight.original.exerciseName}</strong>
          <small>원본 · {weight.original.approvedWeightKg ?? weight.original.initialWeightKg}kg · {weight.original.setCount}세트 · {reps(weight.original)}회</small>
          <span>디로딩 · {weight.weightKg}kg · {weight.setCount}세트 · {reps(weight)}회</span>
        </div>)}
        {plan.cardio.map((cardio, index) => <div key={cardio.original.id + ':' + index} className={styles.target}><strong>{cardio.target.name}</strong>
          <div className={styles.goalPair}><div><small>원본</small><CardioGoalRows plan={cardio.original.plan} /></div>
            <div><small>디로딩</small><CardioGoalRows plan={cardio.target} /></div></div>
        </div>)}
      </section>)}
    </Card>
  </>
}
const reps = ({ minReps, maxReps }: { minReps: number; maxReps: number }) => minReps === maxReps ? minReps : `${minReps}~${maxReps}`
