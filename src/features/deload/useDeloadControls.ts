import { useEffect, useRef, useState } from 'react'
import { useScreenHistory, navigateBack } from '../../app/navigation.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import { newId } from '../../id.ts'
import { boundaryError } from '../home/load.ts'
import type { WorkoutTransport } from '../workout-online/api.ts'
import type { Scope } from '../workout-online/types.ts'
import type { Session } from '../workout-online/types.ts'
import type { TrainingSchedule } from '../workout-online/useTrainingSchedule.ts'
import { DeloadApi } from './api.ts'
import type { Change, Choice, EligibilityView, FreePlanInput, HomeAnalysis, Period, PlanContent, Preview, StartInput } from './api.ts'
import { localPeriodDay } from './presentation.ts'

export function usePeriodDay(period?: Period | null) {
  const [now, setNow] = useState(() => new Date())
  const active = !!period
  useEffect(() => {
    if (!active) return
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, 30000)
    window.addEventListener('pageshow', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pageshow', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [active])
  return period ? localPeriodDay(period, now) : null
}

const messages: Record<string, string> = {
  DELOAD_PREVIEW_STALE: '원본 또는 자격이 변경됐어요. 새 미리보기를 확인해 주세요.',
  DELOAD_SOURCE_CHANGED: '원본 프리셋이 변경됐어요. 새 미리보기를 확인해 주세요.',
  DELOAD_SOURCE_PRESET_NOT_FOUND: '선택한 원본 프리셋을 사용할 수 없어요.',
  DELOAD_ACTIVE_PERIOD: '이미 디로딩 기간이 적용되어 있어요.',
  DELOAD_NOT_ELIGIBLE: '시작 자격이 변경됐어요. 최신 자격을 확인해 주세요.',
  DELOAD_VERSION_CONFLICT: '분석 설정이 변경됐어요. 최신 설정을 확인해 주세요.',
  DELOAD_PERIOD_VERSION_CONFLICT: '기간이 변경됐어요. 최신 계획을 확인한 뒤 다시 선택해 주세요.',
  DELOAD_PLAN_FROZEN: '이미 시작한 임시 루틴은 변경할 수 없어요.',
  DELOAD_PLAN_DELETED: '이미 삭제된 임시 루틴이에요.',
  DELOAD_DATE_OCCUPIED: '선택한 날짜의 배정이 변경됐어요. 최신 일정을 확인해 주세요.',
  DELOAD_DATE_CONFLICT: '선택할 수 없는 날짜예요.',
  DELOAD_FREE_REQUIRED: '자율 구성으로 진행 중인 기간에서 일정을 직접 구성할 수 있어요.',
  DELOAD_SOURCE_ROUTINE_NOT_AVAILABLE: '선택한 루틴을 사용할 수 없어요. 루틴 목록을 다시 확인해 주세요.',
  DELOAD_METHOD_FROZEN: '이미 시작한 운동이 있어 방식을 변경할 수 없어요.',
  DELOAD_INSUFFICIENT_DATES: '남은 첫 7일 안에 선택한 운동 날짜가 들어와야 해요.',
  DELOAD_GENERATION_WINDOW_CLOSED: '첫 7일이 지나 새 계획을 편성할 수 없어요.',
  DELOAD_PERIOD_NOT_ACTIVE: '이 기간은 현재 편집할 수 없어요.',
  DELOAD_RETURN_UNAVAILABLE: '직접 완료한 날에만 일반 모드로 복귀할 수 있어요.',
  DELOAD_PERIOD_WINDOW_CLOSED: '임시 계획을 편집할 수 있는 기간이 지났어요.',
  DELOAD_PLAN_REQUIRES_POLICY: '선택한 방식으로 편성할 수 없어요. 다른 분할 또는 방식을 선택해 주세요.',
  DELOAD_EXERCISE_UNAVAILABLE: '선택한 종목 또는 장비를 이 계획에 저장할 수 없어요.',
  AWAITING_TIME_ZONE: '시간대가 확정된 뒤 계획을 확인할 수 있어요.',
  KNOWN_UNSAVED: '이 기기의 미전송 운동과 저장 결과를 먼저 확인해 주세요.',
  ACTIVE_SESSION_EXISTS: '진행 중인 운동을 먼저 종료하거나 무수행 회차를 정리해 주세요.',
  DELOAD_ACTIVITY_RECORDED: '실제 운동을 한 기간은 취소할 수 없어요. 디로딩 완료를 선택해 주세요.',
  DELOAD_AUTO_COMPLETION_DUE: '자동 완료 시점에 도달했어요. 서버의 종료 상태를 다시 확인해 주세요.',
  EDITOR_OWNERSHIP_LOST: '현재 편집 기기에서만 무수행 회차를 정리할 수 있어요.',
}
export const errorCode = (error: unknown) => (error as { code?: string } | null)?.code ?? ''
export function deloadIssue(error: unknown, fallback = '디로딩을 처리하지 못했어요. 다시 확인해 주세요.') {
  return messages[errorCode(error)] ?? fallback
}
function uncertain(error: unknown) {
  const status = (error as { status?: number } | null)?.status ?? 0
  return ['RESPONSE_INVALID', 'NETWORK', 'TIMEOUT', 'READ_TIMEOUT'].includes(errorCode(error)) || status >= 500 || !(status || errorCode(error))
}

type Props = {
  transport: WorkoutTransport; scope: Scope | null; enabled: boolean; training: TrainingSchedule; revision: string
  onInvalid: (error: unknown) => void; current: (scope: Scope) => boolean; prepareTransition: (scope: Scope) => Promise<boolean>
  readActive: (scope: Scope, signal: AbortSignal) => Promise<Session | null>
}
type Detail = { owner: string; key: string; value: EligibilityView }
type FixedChange = { key: string; body: Change }
type FixedStart = { key: string; body: StartInput }
export function useDeloadControls({ transport, scope, enabled, training, revision, onInvalid, current, prepareTransition, readActive }: Props) {
  const [api] = useState(() => new DeloadApi(transport))
  const owner = scope ? scope.userId + ':' + scope.dataGeneration : ''
  const [detailOpen, setDetail] = useScreenHistory('deload-detail:' + owner, false)
  const [details, setDetails] = useState<Detail | null>(null)
  const [destination, setDestination] = useState<{ key: string; open: boolean } | null>(null)
  const [readIssue, setReadIssue] = useState<{ owner: string; message: string } | null>(null)
  const [busy, setBusy] = useState<{ owner: string; action: string } | null>(null)
  const [issue, setIssue] = useState<{ owner: string; action: string; text: string; code: string } | null>(null)
  const [startUncertain, setStartUncertain] = useState(false)
  const [changeUncertain, setChangeUncertain] = useState<string | null>(null)
  const writeFlight = useRef<AbortController | null>(null)
  const fixedStart = useRef<FixedStart | null>(null)
  const retryStart = useRef<(() => Promise<boolean>) | null>(null)
  const fixedChange = useRef<FixedChange | null>(null)
  const retryChange = useRef<(() => Promise<boolean>) | null>(null)
  const period = training.period
  const key = [owner, revision, period?.id, period?.version, training.analysis?.version].join('|')
  const read = usePageRead(enabled && !!scope)
  const opening = destination?.key === key && destination.open
  useEffect(() => () => {
    writeFlight.current?.abort()
    writeFlight.current = null
    fixedStart.current = null
    retryStart.current = null
    fixedChange.current = null
    retryChange.current = null
  }, [owner])
  const present = details?.owner === owner ? details.value : undefined
  function open() {
    if (!enabled || !scope || opening) return
    if (period && !period.returnedToGeneral) { setReadIssue(null); setDetail(true); return }
    if (present && details?.key === key) { setDetail(true); return }
    setDestination({ key, open: true })
    setReadIssue(null)
    void read.read(signal => api.eligibility(scope, signal), value => {
      setDetails({ owner, key, value })
      setDetail(true)
      setDestination(null)
    }, error => {
      if (boundaryError(error)) onInvalid(error)
      setReadIssue({ owner, message: deloadIssue(error, '디로딩 상세를 불러오지 못했어요.') })
      setDestination(null)
    }).finally(() => setDestination(previous => previous?.key === key ? null : previous))
  }
  function close() { navigateBack(() => setDetail(false, true)) }
  async function run<T>(action: string, task: (scope: Scope, signal: AbortSignal) => Promise<T>,
    publish: (result: T) => void, fail?: (error: unknown) => void): Promise<boolean> {
    if (!scope || !enabled || writeFlight.current || !current(scope)) return false
    const abort = new AbortController()
    writeFlight.current = abort
    setIssue(null)
    setBusy({ owner, action })
    try {
      const result = await task(scope, abort.signal)
      if (abort.signal.aborted) return false
      if (!current(scope)) {
        fail?.({ code: 'NETWORK' })
        return false
      }
      publish(result)
      return true
    } catch (error) {
      if (abort.signal.aborted) return false
      fail?.(error)
      if (!current(scope)) return false
      if (boundaryError(error)) onInvalid(error)
      setIssue({ owner, action, text: deloadIssue(error), code: errorCode(error) })
      return false
    } finally {
      if (writeFlight.current === abort) {
        writeFlight.current = null
        setBusy(null)
      }
    }
  }
  function setting(value: HomeAnalysis, enabled: boolean) {
    return run('setting', (scope, signal) => api.setting(scope, value, enabled,
      value.timeZone ?? training.schedule?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, signal),
      result => training.publishAnalysis(result), () => training.refresh())
  }
  function setTimeZone(value: HomeAnalysis | undefined) {
    return run('time-zone', async (scope, signal) => {
      const analysis = value ?? await api.analysis(scope, signal)
      if (analysis.timeZone) return analysis
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
      return api.setting(scope, analysis, analysis.enabled, timeZone, signal)
    }, result => training.publishAnalysis(result), () => training.refresh())
  }
  function start(preview: Preview) {
    const options = { ...preview.choice, dataGeneration: preview.dataGeneration, presetId: preview.source.presetId, previewToken: preview.previewToken }
    const selectionKey = JSON.stringify(options)
    const rechecking = !!fixedStart.current
    return run('start', async (scope, signal) => {
      if (fixedStart.current && fixedStart.current.key !== selectionKey) throw { code: 'KNOWN_UNSAVED' }
      if (!await prepareTransition(scope) || signal.aborted || !current(scope)) throw { code: 'KNOWN_UNSAVED' }
      if (!fixedStart.current) {
        const latest = await api.eligibility(scope, signal)
        setDetails({ owner, key, value: latest })
        if (latest.activePeriod) throw { code: 'DELOAD_ACTIVE_PERIOD' }
        if (!latest.eligibility.eligible) throw { code: 'DELOAD_NOT_ELIGIBLE' }
        if (latest.eligibility.revision !== preview.eligibility.revision || latest.eligibility.today !== preview.eligibility.today) throw { code: 'DELOAD_PREVIEW_STALE' }
        if (!await prepareTransition(scope) || signal.aborted || !current(scope)) throw { code: 'KNOWN_UNSAVED' }
        fixedStart.current = { key: selectionKey, body: { ...options, requestId: newId() } }
        retryStart.current = () => start(preview)
      }
      return api.start(scope, fixedStart.current.body, signal)
    }, ({ period }) => {
      fixedStart.current = null
      retryStart.current = null
      setStartUncertain(false)
      training.publishPeriod(period)
      setDetail(rechecking && period.status !== 'CANCELLED', true)
    }, error => {
      const unconfirmed = !!fixedStart.current && (uncertain(error) || errorCode(error) === 'KNOWN_UNSAVED')
      if (!unconfirmed) { fixedStart.current = null; retryStart.current = null }
      setStartUncertain(unconfirmed)
      if (!unconfirmed && !['KNOWN_UNSAVED'].includes(errorCode(error))) training.refresh()
    })
  }
  function planChange(action: string, period: Period, fields: object, task: (scope: Scope, body: Change, signal: AbortSignal) => Promise<{ period: Period }>,
    before?: (scope: Scope, signal: AbortSignal) => Promise<void>) {
    const key = JSON.stringify([period.id, action, fields])
    return run(action, async (scope, signal) => {
      if (fixedChange.current && fixedChange.current.key !== key) throw { code: 'KNOWN_UNSAVED' }
      if (!await prepareTransition(scope) || signal.aborted || !current(scope)) throw { code: 'KNOWN_UNSAVED' }
      if (!fixedChange.current && before) {
        await before(scope, signal)
        if (!await prepareTransition(scope) || signal.aborted || !current(scope)) throw { code: 'KNOWN_UNSAVED' }
      }
      fixedChange.current ??= { key, body: { dataGeneration: scope.dataGeneration, expectedVersion: period.version, requestId: newId() } }
      retryChange.current = () => planChange(action, period, fields, task, before)
      return task(scope, fixedChange.current.body, signal)
    }, result => {
      fixedChange.current = null
      retryChange.current = null
      setChangeUncertain(null)
      training.publishPeriod(result.period)
      if (action === 'cancel') setDetail(false, true)
    }, error => {
      const unconfirmed = !!fixedChange.current && (uncertain(error) || errorCode(error) === 'KNOWN_UNSAVED')
      if (!unconfirmed) { fixedChange.current = null; retryChange.current = null }
      setChangeUncertain(unconfirmed ? action : null)
      if (!unconfirmed && errorCode(error) !== 'KNOWN_UNSAVED') training.refresh()
    })
  }
  return { api, open, close, detailOpen, opening, present, readIssue: readIssue?.owner === owner ? readIssue.message : undefined,
    busy: busy?.owner === owner ? busy.action : null, issue: issue?.owner === owner ? issue : null,
    startUncertain: startUncertain && !!fixedStart.current, changeUncertain: fixedChange.current ? changeUncertain : null,
    setting, setTimeZone, start, retryStart: () => retryStart.current?.(), rememberEligibility: (value: EligibilityView) => setDetails({ owner, key, value }),
    returnToGeneral: (period: Period) => run('return', async (scope, signal) => {
      if (!await prepareTransition(scope) || signal.aborted || !current(scope)) throw { code: 'KNOWN_UNSAVED' }
      return api.returnToGeneral(scope, period.id, signal)
    }, ({ period }) => { training.publishPeriod(period); setDetail(false, true) }, () => training.refresh()),
    retryChange: () => retryChange.current?.(),
    end: (period: Period, action: 'complete' | 'cancel') => planChange(action, period, {},
      (scope, change, signal) => api.end(scope, period.id, action, change, signal), async (scope, signal) => {
        if (await readActive(scope, signal)) throw { code: 'ACTIVE_SESSION_EXISTS' }
      }),
    clearStartIssue: () => setIssue(previous => previous?.owner === owner && previous.action === 'start' ? null : previous),
    createPlan: (period: Period, input: FreePlanInput) => planChange('create:' + input.date, period, input,
      (scope, change, signal) => api.createPlan(scope, period.id, { ...change, ...input }, signal)),
    restDay: (period: Period, date: string, rest: boolean) => planChange('rest:' + date, period, { date, rest },
      (scope, change, signal) => api.restDay(scope, period.id, date, { ...change, rest }, signal)),
    edit: (period: Period, plan: string, content: PlanContent) => planChange('edit:' + plan, period, content,
      (scope, change, signal) => api.edit(scope, period.id, plan, { ...change, ...content }, signal)),
    move: (period: Period, plan: string, date: string, swapPlanId: string | null) => planChange('move:' + plan, period, { date, swapPlanId },
      (scope, change, signal) => api.move(scope, period.id, plan, { ...change, date, swapPlanId }, signal)),
    remove: (period: Period, plan: string) => planChange('remove:' + plan, period, {},
      (scope, change, signal) => api.remove(scope, period.id, plan, change, signal)),
    change: (period: Period, choice: Choice, previewToken: string) => planChange('method', period, { choice, previewToken },
      (scope, change, signal) => api.change(scope, period.id, { ...change, ...choice, previewToken }, signal)),
  }
}
export type DeloadControls = ReturnType<typeof useDeloadControls>
