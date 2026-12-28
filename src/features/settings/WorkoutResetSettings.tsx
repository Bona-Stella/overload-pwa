import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { ActionDialog } from '../../components/common-ui/ActionDialog.tsx'
import { DoneMessage, ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { WorkoutApi } from '../workout-online/api.ts'
import type { AuthController } from '../auth/controller.ts'
import type { Scope, WorkoutSettingsResponse } from '../workout-online/types.ts'
import type { RestExitGuard } from './RestSettings.tsx'
import { DataRemovalHeading, DeletedDataCard, RoutineBackupCard } from './DataRemovalCards.tsx'
import { intervalLabel, restClock } from './rest-labels.ts'
import styles from './WorkoutResetSettings.module.css'

const title = '전체 운동 데이터 초기화'
const deletedData = [
  { icon: 'routine', label: '루틴 및 주간 일정' },
  { icon: 'history', label: '전체 운동 기록과 진행 중인 운동' },
  { icon: 'growth', label: '승인 중량과 성장 기록' },
  { icon: 'memo', label: '기구 세팅 메모' },
  { icon: 'pending', label: '아직 저장하지 않은 운동과 그 밖의 데이터' },
] as const
const requestCode = (error: unknown) => (error as { code?: string } | null)?.code
const needsProof = (code?: string) => code === 'EMAIL_OWNERSHIP_PROOF_REQUIRED' || code === 'REAUTH_EMAIL_REQUIRED'
const uncertain = (code?: string) => !code || ['NETWORK', 'TIMEOUT', 'RESPONSE_INVALID', 'REQUEST_SUPERSEDED',
  'DATA_GENERATION_MISMATCH', 'WORKOUT_DATA_UNAVAILABLE', 'REQUEST_FAILED'].includes(code)

function resetIssue(code?: string) {
  switch (code) {
    case 'AUTHENTICATION_REQUIRED': case 'SESSION_CHANGED': case 'OWNER_MISMATCH':
      return '현재 로그인 계정을 확인하지 못했어요. 로그인 상태를 다시 확인해 주세요.'
    case 'CSRF_INVALID': case 'ACCESS_DENIED':
      return '보안 확인에 실패했어요. 페이지에서 다시 시도해 주세요.'
    case 'WRITE_CONFLICT':
      return '운동 데이터가 변경 중이에요. 잠시 뒤 다시 시도해 주세요.'
    default:
      return '초기화하지 못했어요. 기존 데이터를 보존했어요. 연결을 확인하고 다시 시도해 주세요.'
  }
}

type Outcome = { scope: Scope; acknowledged: boolean; cleaned: boolean; settings?: WorkoutSettingsResponse }
type Props = {
  userId: string; active: boolean; controller: AuthController; proofReturn: number
  onBack: () => void; onDone: () => void; onExport: () => void; onReauthenticate: () => void
  onExitGuard: (guard: RestExitGuard | null) => void
  switchGeneration: (scope: Scope) => Promise<{ cleaned: boolean; settings?: WorkoutSettingsResponse }>
}

export function WorkoutResetSettings({ userId, active, controller, proofReturn, onBack, onDone, onExport,
  onReauthenticate, onExitGuard, switchGeneration }: Props) {
  const [api] = useState(() => new WorkoutApi(controller))
  const [pending, setPending] = useState<'prepare' | 'submit' | 'check' | null>(null)
  const [confirmation, setConfirmation] = useState<Scope>()
  const [unconfirmed, setUnconfirmed] = useState<Scope>()
  const [outcome, setOutcome] = useState<Outcome>()
  const [issue, setIssue] = useState<string>()
  const flight = useRef<AbortController | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const resetTrigger = useRef<HTMLButtonElement>(null)
  const restoreFocusOnDismiss = useRef(false)

  const showingOutcome = !!outcome
  useLayoutEffect(() => { if (active) heading.current?.focus({ preventScroll: true }) }, [active, showingOutcome])
  useEffect(() => {
    if (!active) { restoreFocusOnDismiss.current = false; return }
    if (confirmation || pending || !restoreFocusOnDismiss.current) return
    restoreFocusOnDismiss.current = false
    // The trigger is disabled before Dialog opens. Restore it once React has unlocked it.
    if (document.activeElement !== document.body) return
    const trigger = resetTrigger.current
    if (trigger?.isConnected && !trigger.disabled) trigger.focus({ preventScroll: true })
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true })
  }, [active, confirmation, pending])
  useEffect(() => {
    if (!active) return
    onExitGuard(() => !flight.current)
    return () => onExitGuard(null)
  }, [active, onExitGuard])
  useEffect(() => () => flight.current?.abort(), [])

  const run = useCallback(async (kind: NonNullable<typeof pending>, action: (signal: AbortSignal) => Promise<void>) => {
    const sameAccount = () => {
      const auth = controller.getSnapshot()
      return auth.status === 'authenticated' && auth.userId === userId && auth.pending === null && !auth.accountOpen
    }
    if (!active || flight.current || !sameAccount()) return
    const request = new AbortController()
    flight.current = request
    setPending(kind)
    setIssue(undefined)
    try { await action(request.signal) }
    catch (error) { if (!request.signal.aborted) setIssue(resetIssue(requestCode(error))) }
    finally {
      if (flight.current === request) {
        flight.current = null
        if (!request.signal.aborted) setPending(null)
      }
    }
  }, [active, controller, userId])

  const prepare = useCallback(() => run('prepare', async signal => {
    const contact = await controller.readEmailOwnership(userId, signal)
    if (signal.aborted) return
    if (contact.status !== 'VERIFIED' || contact.emailProof?.validUntil == null || contact.emailProof.validUntil < Date.now()) {
      onReauthenticate()
      return
    }
    const current = await api.readCurrentWorkoutSettings(userId, signal)
    if (!signal.aborted) setConfirmation({ userId, dataGeneration: current.dataGeneration })
  }), [api, controller, onReauthenticate, run, userId])

  const returned = useRef(0)
  useEffect(() => {
    if (!active || proofReturn === returned.current) return
    returned.current = proofReturn
    void Promise.resolve().then(prepare)
  }, [active, prepare, proofReturn])

  async function finish(scope: Scope, acknowledged: boolean, signal: AbortSignal) {
    if (signal.aborted) return
    setUnconfirmed(undefined)
    const after = await switchGeneration(scope)
    setConfirmation(undefined)
    if (!signal.aborted && controller.getSnapshot().userId === userId) setOutcome({ scope, acknowledged, ...after })
  }

  async function reconcile(expected: Scope, signal: AbortSignal) {
    setUnconfirmed(expected)
    const current = await api.readBootstrapScope(userId, signal).then(result => result.scope).catch(() => null)
    if (signal.aborted) return
    if (current && BigInt(current.resetGeneration ?? current.dataGeneration) > BigInt(expected.dataGeneration)) {
      await finish(current, false, signal)
    } else {
      setIssue('초기화 결과를 확인하지 못했어요. 연결과 로그인 상태를 확인한 뒤 현재 운동 데이터를 다시 확인해 주세요.')
    }
  }

  const submit = () => {
    const expected = confirmation
    if (!expected) return
    void run('submit', async signal => {
      let next: Scope
      try { next = await api.resetWorkout(expected, signal) }
      catch (error) {
        if (signal.aborted) return
        setConfirmation(undefined)
        const code = requestCode(error)
        if (needsProof(code)) onReauthenticate()
        else if (uncertain(code)) await reconcile(expected, signal)
        else setIssue(resetIssue(code))
        return
      }
      await finish(next, true, signal)
    })
  }

  const recheck = outcome && <NoticeButton icon loading={pending === 'check'}
    onClick={() => void run('check', signal => finish(outcome.scope, outcome.acknowledged, signal))}>다시 시도</NoticeButton>

  return <section className={styles.page} hidden={!active} aria-label={title}>
    <RecordSubpageHeader title={outcome ? '운동 데이터 초기화' : title} backLabel="설정으로"
      backDisabled={!!pending} onBack={outcome ? onDone : onBack} headingRef={heading} />
    {outcome ? <>
      <Card className={styles.card}>
        <DoneMessage title={outcome.acknowledged ? '운동 데이터를 초기화했어요' : '운동 데이터가 이미 초기화됐어요'}>
          {!outcome.acknowledged && <p>이번 요청의 응답은 받지 못했지만, 서버에서 이전 운동 데이터가 교체된 것을 확인했어요.</p>}
          <p>계정과 로그인 상태는 그대로예요.</p>
        </DoneMessage>
        {!outcome.cleaned && <div className={styles.divided}>
          <ReadError title="기기를 정리하지 못했어요" description="이전 운동은 열리거나 전송되지 않아요." action={recheck} />
        </div>}
        {(outcome.settings || outcome.cleaned) && <div className={`${styles.divided} ${styles.rest}`}>
          <h3 id="reset-rest">세트 사이 휴식</h3>
          {outcome.settings ? <dl aria-labelledby="reset-rest">{outcome.settings.rest.map(interval => <div key={interval.minReps}>
            <dt>{intervalLabel(interval)}</dt><dd aria-label={`${interval.seconds}초`}>{restClock(interval.seconds)}</dd>
          </div>)}</dl> : <ReadError action={recheck} />}
        </div>}
      </Card>
      <Button variant="primary" pending={!!pending} onClick={onDone}>설정으로 돌아가기</Button>
    </> : <>
      <DeletedDataCard icon={settingsIcons.reset} title="운동 데이터 초기화" description="가입 초기 운동 상태로 돌아가요."
        items={deletedData} warning="삭제된 운동 기록은 복구할 수 없어요." />
      <Card className={styles.card}>
        <div className={styles.detailGroup}>
          <DataRemovalHeading icon={settingsIcons.sliders}>기본값으로 돌아가는 설정</DataRemovalHeading>
          <p className={styles.description}>세트 사이 휴식 · 휴식 타이머 알림 · 디로딩 설정</p>
        </div>
        <div className={`${styles.divided} ${styles.detailGroup}`}>
          <DataRemovalHeading icon={settingsIcons.shield} tone="protected">유지되는 정보</DataRemovalHeading>
          <p className={styles.description}>계정 · 로그인 수단 · 로그인된 기기 및 세션</p>
        </div>
      </Card>
      <RoutineBackupCard pending={!!pending} onExport={onExport}
        description="초기화 전에 루틴과 선택한 기구 세팅 메모를 파일로 보관할 수 있어요." />
      {issue && <StatusNotice error>{issue}</StatusNotice>}
      {unconfirmed ? <Button variant="primary" loading={pending === 'check'} keepLabelDuringLoading
        onClick={() => void run('check', signal => reconcile(unconfirmed, signal))}>현재 운동 데이터 다시 확인</Button>
        : <Button ref={resetTrigger} variant="destructive" pending={!!confirmation || pending === 'submit'} loading={pending === 'prepare'}
          keepLabelDuringLoading onClick={event => {
            event.currentTarget.focus({ preventScroll: true })
            void prepare()
          }}>{title}</Button>}
    </>}
    <ActionDialog kind="destructive" open={active && !!confirmation} title="전체 운동 데이터를 초기화할까요?"
      description={<><p>모든 개인 운동 데이터, 진행 중인 운동과 아직 저장하지 않은 운동이 삭제되고 운동 설정이 기본값으로 돌아가요.</p>
        <p>계정과 로그인 상태는 유지돼요. 삭제된 운동 기록은 복구할 수 없어요.</p></>}
      cancelLabel="취소" confirmLabel="초기화" pending={pending === 'submit'} pendingLabel="초기화 중…" onConfirm={submit} onDismiss={() => {
        restoreFocusOnDismiss.current = true
        setConfirmation(undefined)
      }} />
  </section>
}
