import { Component, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { recordDiagnostic } from './client.ts'
import { errorDetails } from '../app/request-issue.ts'
import type { ErrorDetailsData } from '../app/request-issue.ts'
import { ErrorDetailsDialog } from '../components/common-ui/ErrorDetails.tsx'
import { ReadError } from '../components/common-ui/ContentFeedback.tsx'
import { NoticeButton } from '../components/common-ui/NoticeButton.tsx'
import { offlineStore } from '../features/workout-local/offline.ts'
import { useStartupReveal } from '../app/useStartupReveal.ts'
import theme from '../app/theme.module.css'

const title = '앱 화면을 열지 못했어요'

function RenderFailure({ details }: { details?: ErrorDetailsData }) {
  useStartupReveal(true)
  // Offer to reopen only when this device is known to hold no unsent workout.
  const [canReopen, setCanReopen] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let current = true
    void offlineStore.hasProtectedUpdateData().then(held => { if (current) setCanReopen(!held) }, () => {})
    return () => { current = false }
  }, [])
  return <main className={`${theme.theme} app-main`} data-theme="normal">
    {canReopen ? <ReadError layout="page" title={title} details={details}
      action={<NoticeButton icon onClick={() => window.location.reload()}>앱 다시 열기</NoticeButton>} />
      : <ReadError layout="page" title={title} action={<NoticeButton onClick={() => setOpen(true)}>문의 정보 보기</NoticeButton>}>
        <p className="muted small">운동 중이었다면 이 창을 닫지 마세요.</p>
      </ReadError>}
    {open && details && <ErrorDetailsDialog details={details} onClose={() => setOpen(false)} />}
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
