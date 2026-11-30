import { Icon } from '../../components/icons/Icon.tsx'
import { restBandDelete, restBandInfo } from '../../components/icons/settings.tsx'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { CSSProperties } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { Button, Card } from '../../components/ui.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { ContentError } from '../../components/common-ui/ContentFeedback.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import type { RestPolicy, WorkoutSettingsPatch, WorkoutSettingsResponse } from '../workout-online/types.ts'
import type { WorkoutSettingsIssue } from '../workout-online/controller.ts'
import { matchesWorkoutSettings } from '../workout-online/workout-settings.ts'
import { restDuration, MAX_REST_SECONDS } from '../workout-online/validation.ts'
import styles from './RestSettings.module.css'
import workoutStyles from '../workout-flow/WorkoutFlow.module.css'

type Band = keyof RestPolicy
type Draft = Record<Band, string>
export type RestExitGuard = (duringTraversal?: boolean) => boolean | Promise<boolean>

const bands = [
  { field: 'reps1To5Seconds', start: 1, end: 5, label: '1~5회' },
  { field: 'reps6To10Seconds', start: 6, end: 10, label: '6~10회' },
  { field: 'reps11To12Seconds', start: 11, end: 12, label: '11~12회' },
  { field: 'reps13PlusSeconds', start: 13, end: '이상', label: '13회 이상' },
] as const

export function RestTimeColumns({ entries }: { entries: readonly { label: string; seconds: number }[] }) {
  return <dl className={`${workoutStyles.recordColumns} ${styles.times}`} aria-label="반복 구간별 휴식"
    style={{ '--record-columns': entries.length } as CSSProperties}>
    {entries.map(({ label, seconds }) => <div key={label} className={styles.readRow}>
      <dt>{label}</dt><dd><strong aria-label={`${seconds}초`}>{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</strong></dd>
    </div>)}
  </dl>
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
  const heading = useRef<HTMLHeadingElement>(null)
  const pending = useRef(false)
  const hint = useId()
  const [base, setBase] = useState<WorkoutSettingsResponse>()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [invalid, setInvalid] = useState<Band | null>(null)
  const feedback = useSuccessToast(hidden ? null : 'rest-settings')
  const [reviewRequest, setReviewRequest] = useState<{ unconfirmed?: WorkoutSettingsPatch }>()
  const [refreshed, setRefreshed] = useState<WorkoutSettingsResponse>()
  const [saving, setSaving] = useState(false)
  const dirty = !!draft && !!base && bands.some(({ field }) => draft[field] !== String(base.rest[field]))
  const [confirm, confirmation] = useConfirmation()
  const canLeave = useCallback<RestExitGuard>((duringTraversal = false) => !pending.current && (!dirty || confirm({
    title: '휴식 시간 변경을 버릴까요?', description: <p>이미 저장한 휴식 시간은 유지돼요.</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal,
  })), [confirm, dirty])

  useLayoutEffect(() => {
    if (!hidden) { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0) }
  }, [hidden])
  useEffect(() => {
    if (hidden || !draft || !onExitGuard) return
    onExitGuard(canLeave)
    return () => onExitGuard(null)
  }, [hidden, draft, canLeave, onExitGuard])

  const toggleEdit = async () => {
    if (draft && !await canLeave()) return
    setBase(draft ? undefined : saved)
    setDraft(!draft && settings ? {
      reps1To5Seconds: String(settings.reps1To5Seconds),
      reps6To10Seconds: String(settings.reps6To10Seconds),
      reps11To12Seconds: String(settings.reps11To12Seconds),
      reps13PlusSeconds: String(settings.reps13PlusSeconds),
    } : null)
    feedback.clear()
    setInvalid(null)
    setReviewRequest(undefined)
    setRefreshed(undefined)
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft || !base || busy || pending.current) return
    let patch: WorkoutSettingsPatch | null = null
    if (!reviewRequest) {
      const rest: Partial<RestPolicy> = {}
      for (const { field, label } of bands) {
        // Untouched fields keep the latest server value after an explicit conflict review.
        if (draft[field] === String(base.rest[field])) continue
        const value = draft[field].trim()
        const seconds = Number(value)
        if (!/^\d+$/.test(value) || !restDuration(seconds)) {
          setInvalid(field)
          feedback.show(`${label} 휴식 시간을 0~${MAX_REST_SECONDS}초로 입력해 주세요.`, 'warning')
          event.currentTarget.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus()
          return
        }
        rest[field] = seconds
      }
      if (!Object.keys(rest).length || !saved) return
      patch = { dataGeneration: base.dataGeneration, expectedVersion: refreshed?.version ?? base.version, rest }
    }
    setInvalid(null)
    feedback.clear()
    pending.current = true
    setSaving(true)
    try {
      const failure = await onRequest(patch)
      if (failure && 'message' in failure) {
        feedback.show(failure.message, failure.tone ?? (failure.conflict ? 'warning' : 'error'))
        if (failure.conflict || failure.unconfirmed) {
          setReviewRequest({ unconfirmed: failure.unconfirmed ? patch ?? reviewRequest?.unconfirmed : undefined })
          setRefreshed(undefined)
        }
      } else if (reviewRequest && failure) {
        setReviewRequest(undefined)
        if (reviewRequest.unconfirmed && matchesWorkoutSettings(failure, reviewRequest.unconfirmed)
          && bands.every(({ field }) => draft[field] === String(base.rest[field])
            || Number(draft[field]) === failure.rest[field])) {
          setDraft(null)
          feedback.show('휴식 시간을 저장했어요.')
        } else {
          setRefreshed(failure)
          feedback.show('최신 설정을 불러왔어요. 입력한 값을 확인해 주세요.', 'info')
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
    {settings ? <form className={styles.form} onSubmit={event => void submit(event)} aria-busy={saving}>
      <Card className={styles.card}>
        <div className={styles.cardHeading}>
          <div className={styles.cardTitle}>
            <h2>반복 구간별 휴식 시간</h2>
            <p>{refreshed ? `최신 저장값은 ${bands.map(({ field }) => `${refreshed.rest[field]}초`).join(' · ')}예요.` : draft ? '구간별 휴식 시간을 수정할 수 있어요.' : '목표 반복 횟수에 따른 휴식 기준'}</p>
          </div>
          <Button compact className={styles.cardAction} disabled={busy && !saving} pending={saving} onClick={toggleEdit}>{draft ? '취소' : '편집'}</Button>
        </div>
        {draft ? <>
          <div className={`${styles.columns} ${styles.labels}`} aria-hidden="true"><span>시작 세트</span><span>끝 세트</span><span>휴식 (초)</span></div>
          {bands.map(({ field, start, end, label }) => <div key={field} className={`${styles.columns} ${styles.editRow}`}>
            <input aria-label={`${label} 시작 세트`} value={start} readOnly tabIndex={-1} />
            {end === '이상' ? <span className={styles.unbounded}>{end}</span>
              : <input aria-label={`${label} 끝 세트`} value={end} readOnly tabIndex={-1} />}
            <input aria-label={`${label} 휴식 (초)`} aria-describedby={hint} aria-invalid={invalid === field || undefined}
              name={field} inputMode="numeric" autoComplete="off" value={draft[field]} readOnly={saving}
              onChange={event => {
                setDraft({ ...draft, [field]: event.target.value })
                if (invalid === field) { setInvalid(null); feedback.clear() }
              }} />
            <Button shape="control" variant="quiet" className={styles.remove} aria-label={`${label} 구간 삭제`} aria-describedby={hint} disabled>
              <Icon icon={restBandDelete} />
            </Button>
          </div>)}
          <Button className={styles.add} aria-describedby={hint} disabled>+ 구간 추가</Button>
          <p className={styles.hint} id={hint}>
            <Icon icon={restBandInfo} />
            <span>반복 구간은 1회부터 이어지며, 마지막은 ‘이상’으로 표시돼요. 각 구간의 휴식 시간만 수정할 수 있어요.</span>
          </p>
        </> : <RestTimeColumns entries={bands.map(({ field, label }) => ({ label, seconds: settings[field] }))} />}
      </Card>
      {draft && <>
        <Button type="submit" className={styles.save} disabled={busy && !saving || !dirty && !reviewRequest} loading={saving}>
          {reviewRequest ? '최신 설정 확인' : '변경 사항 저장'}
        </Button>
      </>}
    </form> : loadIssue ? <ContentError title="휴식 설정을 불러오지 못했어요." action={onRetry && <RefreshButton loading={busy} onRefresh={onRetry} failure={loadIssue} />} /> : <LoadingSkeleton layout="settings" label="휴식 설정을 불러오고 있어요." />}
    {review && <p className="muted small">검토용 예시 휴식 시간입니다.</p>}
    {confirmation}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </section>
}
