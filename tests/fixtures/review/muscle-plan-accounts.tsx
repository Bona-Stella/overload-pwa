import { createRoot } from 'react-dom/client'
import { MuscleAnalysisView } from '../../../src/features/statistics/MuscleAnalysis.tsx'
import { scope } from './routine-samples.ts'

export function mountMusclePlanAccountSwitch(container: HTMLElement) {
  const root = createRoot(container)
  const users = { A: scope.userId, B: '10000000-0000-4000-8000-000000000002' }
  return {
    show(account: keyof typeof users) {
      const userId = users[account]
      root.render(<MuscleAnalysisView plan data={null} userId={userId} stateKey={userId + ':plan-account-test'} />)
    },
    close: () => root.unmount(),
  }
}
