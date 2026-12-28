import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { ActionDialog } from '../../components/common-ui/ActionDialog.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { Button, StatusNotice } from '../../components/ui.tsx'
import type { AuthController } from '../auth/controller.ts'
import { WorkoutApi } from '../workout-online/api.ts'
import type { Scope } from '../workout-online/types.ts'
import { retiredWorkoutScope } from '../workout-online/workout-generation.ts'
import type { RestExitGuard } from './RestSettings.tsx'
import { DeletedDataCard, RoutineBackupCard } from './DataRemovalCards.tsx'
import styles from './WorkoutResetSettings.module.css'

const title = '회원 탈퇴'
const deletedData = [
  { icon: 'account', label: 'Overload 계정과 로그인 정보' },
  { icon: 'routine', label: '전체 루틴과 주간 일정' },
  { icon: 'history', label: '전체 운동 기록과 진행 중인 운동' },
  { icon: 'growth', label: '승인 중량과 성장 기록' },
  { icon: 'memo', label: '기구 세팅 메모와 개인 운동 설정' },
  { icon: 'pending', label: '아직 저장하지 않은 운동' },
] as const
const changed = '계정이나 운동 데이터가 바뀌었어요. 현재 상태에서 회원 탈퇴를 다시 시작해 주세요.'
const unconfirmed = '회원 탈퇴 요청의 결과를 확인하지 못했어요. 조회 시점에 같은 계정의 로그인이 확인됐어요.'

function rejection(code: string) {
  if (['ACCOUNT_MISMATCH', 'DATA_GENERATION_MISMATCH', 'SESSION_CHANGED', 'OWNER_MISMATCH', 'REQUEST_SUPERSEDED'].includes(code)) return changed
  if (['CSRF_INVALID', 'ACCESS_DENIED'].includes(code)) return '보안 확인에 실패했어요. 다시 처음부터 진행해 주세요.'
  if (['EMAIL_OWNERSHIP_PROOF_REQUIRED', 'REAUTH_EMAIL_REQUIRED'].includes(code)) return '로그인 이메일을 다시 확인한 뒤 회원 탈퇴를 선택해 주세요.'
  return '회원 탈퇴에 실패했어요. 이 기기의 운동 데이터는 보존했어요.'
}

export function AccountWithdrawalSettings({ userId, active, controller, proofReturn, onBack, onExport,
  onReauthenticate, onExitGuard }: {
  userId: string; active: boolean; controller: AuthController; proofReturn: Scope | null
  onBack: () => void; onExport: () => void; onReauthenticate: (scope: Scope) => void
  onExitGuard: (guard: RestExitGuard | null) => void
}) {
  const [api] = useState(() => new WorkoutApi(controller))
  const [pending, setPending] = useState<'prepare' | 'submit' | null>(null)
  const [confirmation, setConfirmation] = useState<Scope>()
  const [issue, setIssue] = useState<string>()
  const flight = useRef<AbortController | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => { if (active) heading.current?.focus({ preventScroll: true }) }, [active])
  useEffect(() => {
    if (!active) return
    onExitGuard(() => !flight.current)
    return () => onExitGuard(null)
  }, [active, onExitGuard])
  useEffect(() => () => flight.current?.abort(), [])

  const run = useCallback(async (kind: 'prepare' | 'submit', action: (signal: AbortSignal) => Promise<void>) => {
    const auth = controller.getSnapshot()
    if (!active || flight.current || auth.status !== 'authenticated' || auth.userId !== userId || auth.pending || auth.accountOpen) return
    const request = new AbortController()
    flight.current = request
    setPending(kind)
    setIssue(undefined)
    try { await action(request.signal) }
    catch (error) {
      if (!request.signal.aborted) {
        setConfirmation(undefined)
        const code = (error as { code?: string } | null)?.code
        setIssue(code ? rejection(code) : '현재 계정 상태를 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.')
      }
    } finally {
      if (flight.current === request) {
        flight.current = null
        if (!request.signal.aborted) setPending(null)
      }
    }
  }, [active, controller, userId])

  const prepare = useCallback((beforeProof?: Scope) => run('prepare', async signal => {
    const current = await api.readCurrentWorkoutSettings(userId, signal)
    const scope = { userId, dataGeneration: current.dataGeneration }
    if (signal.aborted) return
    if (beforeProof && (beforeProof.userId !== userId || beforeProof.dataGeneration !== scope.dataGeneration)) {
      setIssue(changed)
      return
    }
    const contact = await controller.readEmailOwnership(userId, signal)
    if (signal.aborted || retiredWorkoutScope(scope)) return
    if (contact.status !== 'VERIFIED' || contact.emailProof?.validUntil == null || contact.emailProof.validUntil < Date.now()) {
      onReauthenticate(scope)
    } else setConfirmation(scope)
  }), [api, controller, onReauthenticate, run, userId])

  const returned = useRef<Scope | null>(null)
  useEffect(() => {
    if (!active || !proofReturn || returned.current === proofReturn) return
    returned.current = proofReturn
    void Promise.resolve().then(() => prepare(proofReturn))
  }, [active, prepare, proofReturn])

  useEffect(() => {
    if (!confirmation) return
    const check = () => {
      if (!flight.current && retiredWorkoutScope(confirmation)) {
        setConfirmation(undefined)
        setIssue(changed)
      }
    }
    window.addEventListener('storage', check)
    return () => window.removeEventListener('storage', check)
  }, [confirmation])

  const submit = () => {
    const expected = confirmation
    if (!expected) return
    void run('submit', async signal => {
      const current = await api.readCurrentWorkoutSettings(userId, signal)
      if (signal.aborted) return
      if (current.dataGeneration !== expected.dataGeneration || retiredWorkoutScope(expected)) {
        setConfirmation(undefined)
        setIssue(changed)
        return
      }
      const result = await controller.withdrawAccount(expected)
      if (signal.aborted) return
      setConfirmation(undefined)
      if (result.kind === 'rejected') setIssue(rejection(result.code))
      if (result.kind === 'unconfirmed' && result.sameAccount) setIssue(unconfirmed)
    })
  }

  return <section className={styles.page} hidden={!active} aria-label={title}>
    <RecordSubpageHeader title={title} backLabel="설정으로" headingRef={heading} backDisabled={!!pending} onBack={onBack} />
    <DeletedDataCard icon={settingsIcons.withdraw} title="Overload 회원 탈퇴" description="계정과 운동 데이터가 모두 삭제돼요."
      items={deletedData} warning="모든 기기에서 로그아웃되며 삭제된 계정과 운동 기록은 복구할 수 없어요." />
    <RoutineBackupCard pending={!!pending} onExport={onExport} description="탈퇴 전에 루틴을 파일로 보관할 수 있어요."
      note={<><p>같은 이메일이나 Google로 다시 가입해도 새 계정이 만들어져요.</p>
        <p>새 계정에서는 루틴만 가져올 수 있으며, 기구 세팅 메모는 가져올 수 없어요.</p></>} />
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    <Button variant="destructive" pending={!!confirmation || pending === 'submit'} loading={pending === 'prepare'}
      keepLabelDuringLoading onClick={() => void prepare()}>{title}</Button>
    <ActionDialog kind="destructive" open={active && !!confirmation} title="회원 탈퇴할까요?"
      description={<><p>계정과 모든 개인 운동 데이터가 삭제돼요. 진행 중인 운동과 아직 저장하지 않은 운동도 모두 삭제돼요.</p>
        <p>모든 기기에서 로그아웃되며 계정을 복구할 수 없어요.</p></>}
      cancelLabel="취소" confirmLabel={title} pending={pending === 'submit'} pendingLabel="탈퇴 중…" onConfirm={submit} onDismiss={() => setConfirmation(undefined)} />
  </section>
}
