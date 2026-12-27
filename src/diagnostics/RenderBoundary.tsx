import { Component, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { recordDiagnostic } from './client.ts'
import { errorDetails } from '../app/request-issue.ts'
import type { ErrorDetailsData } from '../app/request-issue.ts'
import { ErrorDetails } from '../components/common-ui/ErrorDetails.tsx'
import { Button, Card } from '../components/ui.tsx'
import { offlineStore } from '../features/workout-local/offline.ts'
import { useStartupReveal } from '../app/useStartupReveal.ts'
import theme from '../app/theme.module.css'

const title = '앱 화면을 열지 못했어요'

function RenderFailure({ details }: { details?: ErrorDetailsData }) {
  useStartupReveal(true)
  // Offer to reopen only when this device is known to hold no unsent workout.
  const [canReopen, setCanReopen] = useState(false)
  useEffect(() => {
    let current = true
    void offlineStore.hasProtectedUpdateData().then(held => { if (current) setCanReopen(!held) }, () => {})
    return () => { current = false }
  }, [])
  return <main className={`${theme.theme} app-main`} data-theme="normal">
    <Card className="stack">
      <h1 role="alert">{title}</h1>
      <p>{canReopen ? '일시적인 문제일 수 있어요. 앱을 다시 열어 주세요.'
        : '진행 중인 운동이 있다면 현재 창을 열어 둔 채 문의 정보를 확인해 주세요.'}</p>
      {canReopen && <Button variant="primary" className="full" onClick={() => window.location.reload()}>앱 다시 열기</Button>}
      <ErrorDetails details={details} />
    </Card>
  </main>
}

export class RenderBoundary extends Component<{ children: ReactNode }, { failed: boolean; details?: ErrorDetailsData }> {
  state: { failed: boolean; details?: ErrorDetailsData } = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) {
    const diagnostic = recordDiagnostic('client.render.failed', 'app', 'RENDER', undefined, error)
    this.setState({ details: errorDetails(title, undefined, 'app', diagnostic) })
  }
  render() {
    if (this.state.failed) return <RenderFailure details={this.state.details} />
    return this.props.children
  }
}
