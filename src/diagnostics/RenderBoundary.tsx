import { Component } from 'react'
import type { ReactNode } from 'react'
import { recordDiagnostic } from './client.ts'

export class RenderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { recordDiagnostic('client.render.failed', 'app', 'RENDER', undefined, error) }
  render() {
    if (this.state.failed) return <main role="alert" className="stack">
      <h1>앱 화면을 열지 못했어요</h1>
      <p>진행 중인 운동이 있다면 앱을 다시 열기 전에 지원을 요청해 주세요.</p>
    </main>
    return this.props.children
  }
}
