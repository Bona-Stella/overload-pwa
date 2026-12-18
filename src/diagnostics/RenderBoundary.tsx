import { Component } from 'react'
import type { ReactNode } from 'react'
import { recordDiagnostic } from './client.ts'
import { errorDetails } from '../app/request-issue.ts'
import type { ErrorDetailsData } from '../app/request-issue.ts'
import { ErrorDetails } from '../components/common-ui/ErrorDetails.tsx'
import { Card } from '../components/ui.tsx'
import { useStartupReveal } from '../app/useStartupReveal.ts'
import theme from '../app/theme.module.css'

const title = '앱 화면을 열지 못했어요'

function RenderFailure({ details }: { details?: ErrorDetailsData }) {
  useStartupReveal(true)
  return <main className={`${theme.theme} app-main`} data-theme="normal">
    <Card className="stack">
      <h1 role="alert">{title}</h1>
      <p>진행 중인 운동이 있다면 현재 창을 열어 둔 채 문의 정보를 확인해 주세요.</p>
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
