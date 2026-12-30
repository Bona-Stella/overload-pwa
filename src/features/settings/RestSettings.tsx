import { AddLabel } from '../../components/icons/Glyph.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { restBandDelete, restBandInfo, settingsIcons } from '../../components/icons/settings.tsx'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { NumberWheel } from '../../components/NumberWheel.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { Button, Card } from '../../components/ui.tsx'
import { SettingsReveal } from '../../components/common-ui/SettingsReveal.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { usePublicDemo } from '../auth/context.ts'
import { DemoReadOnlyNotice } from '../demo/DemoReadOnlyNotice.tsx'
import type { RestInterval, RestPolicy, WorkoutSettingsChanges, WorkoutSettingsPatch, WorkoutSettingsResponse } from '../workout-online/types.ts'
import type { WorkoutSettingsIssue } from '../workout-online/controller.ts'
import { matchesWorkoutSettings, restPolicy, sameRestPolicy } from '../workout-online/workout-settings.ts'
import { MAX_COUNT, MAX_REST_SECONDS } from '../workout-online/validation.ts'
import { ToggleSection } from './RestAlertSettings.tsx'
import { intervalLabel, restClock } from './rest-labels.ts'
import styles from './RestSettings.module.css'
import buttonStyles from '../../components/ui.module.css'
import workoutStyles from '../workout-flow/WorkoutFlow.module.css'

export type RestExitGuard = (duringTraversal?: boolean) => boolean | Promise<boolean>

/** A familiar rep target whose upper end falls in the interval, such as 10~12 for the band ending at 12. */
function exampleTarget({ minReps, maxReps }: RestInterval) {
  const upper = maxReps ?? Math.ceil((minReps + 1) / 5) * 5
  const lower = Math.max(1, upper - (upper >= 20 ? 5 : upper >= 15 ? 3 : 2))
  return { upper, target: lower === upper ? `${upper}회` : `${lower}~${upper}회` }
}
function restLabel(seconds: number) {
  if (!seconds) return '자동 휴식 없음'
  const minutes = Math.floor(seconds / 60), rest = seconds % 60
  return [minutes && `${minutes}분`, rest && `${rest}초`].filter(Boolean).join(' ') + ' 휴식'
}
function RestGuide({ rest }: { rest: RestPolicy }) {
  return <div className={styles.guide}>
    <p>운동에 설정한 목표 반복의 <strong>최대 횟수</strong>가 속한 구간의 시간만큼 쉬어요. 세트에서 실제로 한 횟수는 영향을 주지 않아요.</p>
    <ul aria-label="구간별 적용 예시">{rest.map(interval => {
      const { upper, target } = exampleTarget(interval)
      return <li key={interval.minReps}><span>목표 {target}</span><span>최대 {upper}회</span><strong>{restLabel(interval.seconds)}</strong></li>
    })}</ul>
  </div>
}

export function RestTimeColumns({ rest, label = '반복 구간별 휴식' }: {
  rest: RestPolicy; label?: string
}) {
  return <dl className={`${workoutStyles.recordColumns} ${styles.times}`} aria-label={label}
    style={{ '--record-columns': Math.min(4, rest.length) } as CSSProperties}>
    {rest.map(interval => <div key={interval.minReps} className={styles.readRow}>
      <dt>{intervalLabel(interval)}</dt><dd><strong aria-label={`${interval.seconds}초`}>{restClock(interval.seconds)}</strong></dd>
    </div>)}
  </dl>
}

function RestValueWheel({ label, field, value, min, max, unit, locked, saving, onChange }: {
  label: string; field: 'end' | 'seconds' | 'uniform'; value: number; min: number; max: number; unit: '회' | '초'
  locked: boolean; saving: boolean; onChange: (value: number) => void
}) {
  return <NumberWheel label={label} value={String(value)} unit={unit} start={String(min)} disabled={locked} inputMode="numeric"
    validate={input => {
      const number = Number(input)
      if (!/^\d+$/.test(input.trim()) || !Number.isInteger(number) || number < min || number > max) {
        throw new Error(`${min}~${max}${unit} 사이의 정수를 입력해 주세요.`)
      }
      return String(number)
    }}
    adjust={(input, direction) => {
      // Times move between multiples of 5 seconds; a time typed in between keeps its own row.
      const step = unit === '초' ? 5 : 1, position = Number(input) / step
      const next = (direction > 0 ? Math.floor(position) + 1 : Math.ceil(position) - 1) * step
      return next < min || next > max ? null : String(next)
    }}
    onChange={input => onChange(Number(input))}
    renderTrigger={open => <Button shape="control" variant="quiet" className={styles.number} aria-label={label}
      aria-description={`${value}${unit}`} aria-haspopup="dialog" data-rest-field={field} disabled={locked && !saving}
      pending={saving} onClick={open}>{value}{field === 'uniform' && unit}</Button>} />
}

export function RestSettings({ settings: saved, onBack, onRequest, onExitGuard, busy = false, hidden = false, review = false, loadIssue, onRetry }: {
  settings?: WorkoutSettingsResponse
  onBack: (canLeave?: RestExitGuard) => void
  onRequest: (patch: WorkoutSettingsPatch | null) => Promise<WorkoutSettingsIssue | WorkoutSettingsResponse | null>
  onExitGuard?: (guard: RestExitGuard | null) => void
  busy?: boolean
  hidden?: boolean
  review?: boolean
  loadIssue?: string | null
  onRetry?: () => void
}) {
  const settings = saved?.rest
  const uniform = saved?.restMode === 'UNIFORM'
  const demo = usePublicDemo()
  const heading = useRef<HTMLHeadingElement>(null)
  const pending = useRef(false)
  const hint = useId()
  const [base, setBase] = useState<WorkoutSettingsResponse>()
  const [draft, setDraft] = useState<RestPolicy | null>(null)
  const feedback = useSuccessToast(hidden ? null : 'rest-settings')
  const recovery = useReadRecoveryToast(hidden ? null : 'rest-settings', busy ? 'pending' : loadIssue ? 'failed' : saved ? 'ready' : 'pending')
  const [reviewRequest, setReviewRequest] = useState<{ unconfirmed?: WorkoutSettingsPatch }>()
  const [refreshed, setRefreshed] = useState<WorkoutSettingsResponse>()
  const [saving, setSaving] = useState(false)
  const locked = saving || busy
  const dirty = !!draft && !!base && !sameRestPolicy(draft, refreshed?.rest ?? base.rest)
  const canSave = !!reviewRequest || dirty && restPolicy(draft)
  const splitEnd = draft ? draft[draft.length - 1].minReps + 2 : MAX_COUNT
  const [confirm, confirmation] = useConfirmation()
  const canLeave = useCallback<RestExitGuard>((duringTraversal = false) => !pending.current && (!dirty || confirm({
    title: '휴식 시간 변경을 버릴까요?', description: <p>이미 저장한 휴식 시간은 유지돼요.</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal,
  })), [confirm, dirty])

  useLayoutEffect(() => {
    if (!hidden) heading.current?.focus({ preventScroll: true })
  }, [hidden])
  useEffect(() => {
    if (hidden || !draft || !onExitGuard) return
    onExitGuard(canLeave)
    return () => onExitGuard(null)
  }, [hidden, draft, canLeave, onExitGuard])

  const startEdit = (value?: WorkoutSettingsResponse) => {
    setBase(value)
    setDraft(value?.rest ?? null)
    feedback.clear()
    setReviewRequest(undefined)
    setRefreshed(undefined)
  }
  const toggleEdit = async () => {
    if (draft && !await canLeave()) return
    startEdit(draft ? undefined : saved)
  }

  const save = async (changes: WorkoutSettingsChanges, message?: string) => {
    if (!saved || locked || pending.current) return
    feedback.clear()
    pending.current = true
    setSaving(true)
    try {
      const result = await onRequest({ dataGeneration: saved.dataGeneration, expectedVersion: saved.version, ...changes })
      const conflict = !!result && 'message' in result && result.conflict
      const latest = conflict ? await onRequest(null) : null
      if (latest && !('message' in latest) && !matchesWorkoutSettings(latest, changes)) {
        feedback.show('다른 곳에서 바뀐 설정을 불러왔어요. 다시 선택해 주세요.', 'warning')
      } else if (result && 'message' in result && (!latest || 'message' in latest)) {
        feedback.show(result.message, result.tone ?? (result.conflict ? 'warning' : 'error'))
      } else if (message) feedback.show(message)
    } finally {
      pending.current = false
      setSaving(false)
    }
  }
  // One of the two is always on, so either switch moves to the other one.
  const switchMode = async () => {
    if (draft) {
      if (!await canLeave()) return
      startEdit()
    }
    await save({ restMode: uniform ? 'INTERVALS' : 'UNIFORM' })
  }

  const changeEnd = (index: number, maxReps: number) => {
    setDraft(current => current?.map((interval, row) => row === index ? { ...interval, maxReps }
      : row === index + 1 ? { ...interval, minReps: maxReps + 1 } : interval) ?? null)
  }
  const addInterval = () => {
    if (!draft || splitEnd >= MAX_COUNT) return
    const last = draft[draft.length - 1]
    setDraft([...draft.slice(0, -1), { ...last, maxReps: splitEnd }, { ...last, minReps: splitEnd + 1 }])
  }
  const removeInterval = (index: number) => {
    if (!draft || draft.length < 2) return
    const next = draft.slice()
    const [removed] = next.splice(index, 1)
    if (index === 0) next[0] = { ...next[0], minReps: 1 }
    else next[index - 1] = { ...next[index - 1], maxReps: removed.maxReps }
    setDraft(next)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft || !base || locked || pending.current || !canSave) return
    const patch = reviewRequest ? null : { dataGeneration: base.dataGeneration, expectedVersion: refreshed?.version ?? base.version, rest: draft }
    feedback.clear()
    pending.current = true
    setSaving(true)
    try {
      const result = await onRequest(patch)
      if (result && 'message' in result) {
        feedback.show(result.message, result.tone ?? (result.conflict ? 'warning' : 'error'))
        if (result.conflict || result.unconfirmed) {
          setReviewRequest({ unconfirmed: result.unconfirmed ? patch ?? reviewRequest?.unconfirmed : undefined })
          setRefreshed(undefined)
        }
      } else if (reviewRequest && result) {
        setReviewRequest(undefined)
        const unconfirmed = reviewRequest.unconfirmed
        if (unconfirmed?.rest && sameRestPolicy(draft, unconfirmed.rest) && matchesWorkoutSettings(result, unconfirmed)) {
          setDraft(null)
          feedback.show('휴식 시간을 저장했어요.')
        } else {
          setRefreshed(result)
          feedback.show('최신 설정을 불러왔어요. 입력한 값과 비교해 주세요.', 'info')
        }
      } else if (!reviewRequest) { setDraft(null); feedback.show('휴식 시간을 저장했어요.') }
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return <section className={styles.page} hidden={hidden} aria-label="세트 사이 휴식">
    <RecordSubpageHeader title="세트 사이 휴식" backLabel="설정으로" headingRef={heading} backDisabled={saving}
      onBack={async () => { if (onExitGuard) onBack(canLeave); else if (await canLeave()) onBack() }} />
    <DemoReadOnlyNotice>데모에서는 설정을 확인할 수만 있어요.</DemoReadOnlyNotice>
    {saved && settings ? <form className={styles.form} onSubmit={event => void submit(event)} aria-busy={saving}>
      <Card className={styles.card}>
        <ToggleSection title="한 번에 적용" icon={<Icon icon={settingsIcons.timer} />} checked={uniform} locked={demo || busy && !saving}
          pending={saving} onToggle={() => void switchMode()}>
          <SettingsReveal open={!uniform} className={styles.fold}><p className={styles.stored}>저장된 시간 {saved.uniformRestSeconds}초</p></SettingsReveal>
          <SettingsReveal open={uniform}>
            <div className={styles.uniform}>
              <span>모든 운동</span>
              <RestValueWheel label="모든 운동 휴식 (초)" field="uniform" value={saved.uniformRestSeconds} min={0} max={MAX_REST_SECONDS} unit="초"
                locked={demo || locked} saving={saving} onChange={value => {
                  if (value !== saved.uniformRestSeconds) void save({ uniformRestSeconds: value }, '휴식 시간을 저장했어요.')
                }} />
            </div>
          </SettingsReveal>
        </ToggleSection>
        <ToggleSection title="구간별 적용" icon={<Icon icon={settingsIcons.sliders} />} checked={!uniform} locked={demo || busy && !saving}
          pending={saving} onToggle={() => void switchMode()}
          action={(!uniform || !!draft) && <Button compact className={buttonStyles.cardAction} disabled={demo || busy && !saving} pending={saving} onClick={toggleEdit}>{draft ? '취소' : '편집'}</Button>}>
          <SettingsReveal open={uniform && !draft} className={styles.fold}><p className={styles.stored}>저장된 시간 {settings.map(({ seconds }) => seconds).join(' · ')}초</p></SettingsReveal>
          <SettingsReveal open={!uniform || !!draft} className={styles.intervals}>
            {draft ? <>
              {refreshed && <div className={styles.latest}>
                <strong>최신 저장값</strong>
                <RestTimeColumns rest={refreshed.rest} label="최신 저장값" />
              </div>}
              <div className={`${styles.columns} ${styles.labels}`} aria-hidden="true"><span>시작 반복</span><span>끝 반복</span><span>휴식 (초)</span></div>
              {draft.map((interval, index) => {
                const { minReps, maxReps, seconds } = interval
                const label = intervalLabel(interval)
                const endLimit = (draft[index + 1]?.maxReps ?? MAX_COUNT) - 1
                return <div key={minReps} className={`${styles.columns} ${styles.editRow}`} data-rest-row>
                  <span className={styles.number} aria-label={`${label} 시작 반복`} data-rest-field="start">{minReps}</span>
                  {maxReps === null ? <span className={styles.unbounded} data-rest-field="end">이상</span>
                    : <RestValueWheel label={`${label} 끝 반복`} field="end" value={maxReps} min={minReps} max={endLimit} unit="회"
                      locked={locked} saving={saving} onChange={value => changeEnd(index, value)} />}
                  <RestValueWheel label={`${label} 휴식 (초)`} field="seconds" value={seconds} min={0} max={MAX_REST_SECONDS} unit="초"
                    locked={locked} saving={saving} onChange={value => setDraft(current => current?.map((item, row) =>
                      row === index ? { ...item, seconds: value } : item) ?? null)} />
                  <Button shape="control" variant="danger" className={styles.remove} aria-label={`${label} 구간 삭제`} aria-describedby={hint}
                    disabled={draft.length === 1 || busy && !saving} pending={saving} onClick={() => removeInterval(index)}>
                    <Icon icon={restBandDelete} />
                  </Button>
                </div>
              })}
              <Button className={styles.add} aria-describedby={hint} disabled={splitEnd >= MAX_COUNT || busy && !saving}
                pending={saving} onClick={addInterval}><AddLabel>구간 추가</AddLabel></Button>
              <p className={styles.hint} id={hint}>
                <Icon icon={restBandInfo} />
                <span>구간은 1회부터 이어져요.</span>
              </p>
            </> : <RestTimeColumns rest={settings} />}
            <RestGuide rest={draft ?? settings} />
          </SettingsReveal>
        </ToggleSection>
        <p className={styles.notice}>자동 휴식을 끄려면 0초로 설정해 주세요.</p>
      </Card>
      {draft && <Button type="submit" className={styles.save} variant={canSave ? 'primary' : 'secondary'}
        disabled={busy && !saving || !canSave} loading={saving} keepLabelDuringLoading>
        {reviewRequest ? '최신 설정 확인' : '변경 사항 저장'}
      </Button>}
    </form> : loadIssue ? <ReadError layout="page" title="휴식 설정을 불러오지 못했어요" action={onRetry && <RefreshButton appearance="retry" loading={busy} onRefresh={() => recovery.retry(onRetry)} failure={loadIssue} />} /> : <LoadingSkeleton layout="settings" label="휴식 설정을 불러오고 있어요." />}
    {review && <p className="muted small">검토용 예시 휴식 시간이에요.</p>}
    {confirmation}
    <Toast toast={feedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </section>
}
