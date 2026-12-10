import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { Button, Card } from '../../components/ui.tsx'
import { HomeStartup } from '../home/HomePanel.tsx'

export function AuthSessionStatus({ checking, home, busy, onRetry }: {
  checking: boolean; home?: boolean; busy: boolean; onRetry: () => void | Promise<void>
}) {
  if (checking) return home
    ? <HomeStartup label="로그인 상태를 확인하고 있어요." />
    : <LoadingSkeleton layout="auth" label="로그인 상태를 확인하고 있어요." />

  return <Card className="auth-panel auth-recovery stack">
    <p className="eyebrow">CONNECTION</p>
    <h1>연결을 확인해 주세요</h1>
    <p className="muted">현재 로그인 상태를 확인하지 못했습니다. 연결 문제만으로 로그아웃 처리하지 않습니다.</p>
    <Button variant="primary" className="full" disabled={busy} onClick={onRetry}>
      {busy ? '확인 중…' : '로그인 상태 다시 확인'}
    </Button>
  </Card>
}
