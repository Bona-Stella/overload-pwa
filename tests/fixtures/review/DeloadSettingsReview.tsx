import { lazy, Suspense, useState } from 'react'
import { DeloadAnalysisSettings } from '../../../src/features/deload/DeloadAnalysisSettings.tsx'
import type { Period } from '../../../src/features/deload/api.ts'
import { useDeloadControls } from '../../../src/features/deload/useDeloadControls.ts'
import type { RestExitGuard } from '../../../src/features/settings/RestSettings.tsx'
import type { TrainingSchedule } from '../../../src/features/workout-online/useTrainingSchedule.ts'
import type { AccountTier } from '../../../src/features/auth/api.ts'
import { createDeloadExample } from './deload-review.ts'
import type { PolicyReviewFault } from './deload-review.ts'
import { scope } from './routine-samples.ts'

const ignore = () => {}
const Comparison = lazy(() => import('../../../src/features/deload/DeloadMotionComparison.tsx').then(module => ({ default: module.DeloadMotionComparison })))

export function DeloadSettingsReview({ tier, open, onBack, onExitGuard, onReturn }: {
  tier: AccountTier; open: boolean; onBack: (guard?: RestExitGuard) => void
  onExitGuard?: (guard: RestExitGuard | null) => void; onReturn?: () => void
}) {
  const [fault, setFault] = useState<PolicyReviewFault>('none')
  const comparing = new URLSearchParams(location.search).get('deloadMotion') === '1'
  const [fixture] = useState(() => {
    const mode = new URLSearchParams(location.search).get('deloadSettings')
    return createDeloadExample(3, mode === 'completed' ? 'completed' : mode === 'active' ? 'active' : 'ineligible',
      tier, () => setFault('none'))
  })
  const [analysis, setAnalysis] = useState(fixture.initialAnalysis)
  const [period, setPeriod] = useState(fixture.initialPeriod)
  const training = {
    analysis, period, publishAnalysis: setAnalysis, publishPeriod: (value: Period) => {
      setPeriod(value)
      if (value.returnedToGeneral) onReturn?.()
    },
    protection: period?.status === 'ACTIVE' ? 'ACTIVE' : period?.status === 'COMPLETED' && !period.returnedToGeneral ? 'COMPLETED' : null,
    completionRestDay: !!period?.returnedToGeneral, loading: false, schedulePending: false, analysisPending: false,
    canWrite: false, rotating: false, busy: false, hasPendingWrite: () => false, write: async () => null,
    refresh: ignore, clearWriteIssue: ignore, writeIssue: null,
  } satisfies TrainingSchedule
  const controls = useDeloadControls({ transport: fixture.transport, scope, enabled: open && !comparing, training, revision: 'settings-preview',
    onInvalid: ignore, current: () => true, prepareTransition: async () => true, readActive: async () => null })
  if (!open) return null
  if (comparing) return <Suspense fallback={<p role="status">비교 화면을 준비하고 있어요.</p>}>
    <Comparison onBack={onBack} onExitGuard={onExitGuard} />
  </Suspense>
  return <>
    <DeloadAnalysisSettings training={training} controls={controls} onBack={onBack} onExitGuard={onExitGuard} />
    <div className="stack">
      <p className="muted small">검수용 예시 데이터입니다. 변경사항은 이 미리보기에서만 저장돼요.</p>
      <label>다음 수치 저장 응답 <select value={fault} onChange={event => {
        const value = event.target.value as PolicyReviewFault
        fixture.setPolicyFault(value)
        setFault(value)
      }}>
        <option value="none">정상</option>
        <option value="failure">저장 실패</option>
        <option value="conflict">다른 기기에서 변경</option>
        <option value="unconfirmed">저장 응답 유실</option>
      </select></label>
    </div>
  </>
}
