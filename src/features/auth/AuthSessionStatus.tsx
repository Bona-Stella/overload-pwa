import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { Button, Card } from '../../components/ui.tsx'
import { HomeStartup } from '../home/HomePanel.tsx'
import { ErrorDetails } from '../../components/common-ui/ErrorDetails.tsx'
import { useRetryDelay } from '../../components/useRetryDelay.ts'
import type { AuthIssue } from './controller.ts'

export function AuthSessionStatus({ checking, home, busy, issue, onRetry }: {
  checking: boolean; home?: boolean; busy: boolean; issue?: AuthIssue | null; onRetry: () => void | Promise<void>
}) {
  const waiting = useRetryDelay(issue?.retryAt)
  if (checking) return home
    ? <HomeStartup label="로그인 상태를 확인하고 있어요." />
    : <LoadingSkeleton layout="auth" label="로그인 상태를 확인하고 있어요." />

  return <Card className="auth-panel auth-recovery stack">
    <h1>{issue?.message || '로그인 상태를 확인하지 못했어요.'}</h1>
    {waiting && <p className="muted">안내된 대기 시간이 지나면 다시 확인할 수 있어요.</p>}
    <Button variant="primary" className="full" disabled={busy || waiting} onClick={onRetry}>
      {busy ? '확인 중…' : '로그인 상태 다시 확인'}
    </Button>
    <ErrorDetails details={issue?.details} />
  </Card>
}
