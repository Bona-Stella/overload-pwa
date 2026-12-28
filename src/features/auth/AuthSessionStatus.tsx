import { useEffect, useEffectEvent } from 'react'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { HomeStartup } from '../home/HomePanel.tsx'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { useRetryDelay } from '../../components/useRetryDelay.ts'
import type { AuthIssue } from './controller.ts'

export function AuthSessionStatus({ checking, home, busy, issue, savedWorkoutFailed, onRetry, onExpired }: {
  checking: boolean; home?: boolean; busy: boolean; issue?: AuthIssue | null; savedWorkoutFailed?: boolean; onRetry: () => void | Promise<void>; onExpired?: () => void
}) {
  const waiting = useRetryDelay(issue?.retryAt)
  const expired = issue?.code === 'AUTHENTICATION_REQUIRED'
  const continueToLogin = useEffectEvent(() => onExpired?.())
  useEffect(() => { if (expired && !checking) continueToLogin() }, [expired, checking])
  if (checking) return home
    ? <HomeStartup label="로그인 상태를 확인하고 있어요." />
    : <LoadingSkeleton layout="auth" label="로그인 상태를 확인하고 있어요." />

  return <div className="auth-recovery">
    <ReadError layout="page" title={issue?.message || '로그인 상태를 확인하지 못했어요'} details={issue?.details}
      action={<NoticeButton icon={!waiting && !expired} disabled={busy || waiting} onClick={onRetry}>
        {busy ? '확인 중…' : waiting ? '잠시 후 가능' : expired ? '다시 로그인' : '다시 확인'}
      </NoticeButton>}>
      {savedWorkoutFailed && <p className="muted small">이 기기에 저장된 운동도 열지 못했어요.</p>}
    </ReadError>
  </div>
}
