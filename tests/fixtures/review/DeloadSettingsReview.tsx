import { useState } from 'react'
import { DeloadAnalysisSettings } from '../../../src/features/deload/DeloadAnalysisSettings.tsx'
import type { Period } from '../../../src/features/deload/api.ts'
import { useDeloadControls } from '../../../src/features/deload/useDeloadControls.ts'
import type { RestExitGuard } from '../../../src/features/settings/RestSettings.tsx'
import type { TrainingSchedule } from '../../../src/features/workout-online/useTrainingSchedule.ts'
import type { AccountTier } from '../../../src/features/auth/api.ts'
import { createDeloadExample } from './deload-review.ts'
import type { PolicyReviewFault } from './deload-review.ts'
import { framed, previewOption } from './preview-mode.ts'
import { scope } from './routine-samples.ts'

const ignore = () => {}
const faults = { none: '정상', failure: '저장 실패', conflict: '다른 기기에서 변경', unconfirmed: '저장 응답 유실' } satisfies Record<PolicyReviewFault, string>

export function DeloadSettingsReview({ tier, open, onBack, onExitGuard, onReturn }: {
  tier: AccountTier; open: boolean; onBack: (guard?: RestExitGuard) => void
  onExitGuard?: (guard: RestExitGuard | null) => void; onReturn?: () => void
}) {
  const [fault, setFault] = useState(() => previewOption('policyFault', faults, 'none'))
  const [fixture] = useState(() => {
    const mode = new URLSearchParams(location.search).get('deloadSettings')
    const example = createDeloadExample(3, mode === 'completed' ? 'completed' : mode === 'active' ? 'active' : 'ineligible',
      tier, () => setFault('none'))
    example.setPolicyFault(fault)
    return example
  })
  const [analysis, setAnalysis] = useState(fixture.initialAnalysis)
  const [period, setPeriod] = useState(fixture.initialPeriod)
  const status = period?.status
  const training = {
    schedule: undefined, analysis, period: period && (status === 'ACTIVE' || status === 'COMPLETED') ? { ...period, status } : undefined,
    periodReadVersion: period?.version, publishAnalysis: setAnalysis, publishPeriod: (value: Period) => {
      setPeriod(value)
      if (value.returnedToGeneral) onReturn?.()
    },
    protection: period?.status === 'ACTIVE' ? 'ACTIVE' : period?.status === 'COMPLETED' && !period.returnedToGeneral ? 'COMPLETED' : null,
    completionRestDay: !!period?.returnedToGeneral, loading: false, schedulePending: false, analysisPending: false,
    canWrite: false, rotating: false, busy: false, hasPendingWrite: () => false, write: async () => null,
    refresh: ignore, recheckTimeZone: ignore, issue: undefined, clearWriteIssue: ignore, writeIssue: null, writeIssueTone: undefined,
  } satisfies TrainingSchedule
  const controls = useDeloadControls({ transport: fixture.transport, scope, enabled: open, training, revision: 'settings-preview',
    onInvalid: ignore, current: () => true, prepareTransition: async () => true, readActive: async () => null })
  if (!open) return null
  return <>
    <DeloadAnalysisSettings training={training} controls={controls} onBack={onBack} onExitGuard={onExitGuard} />
    {!framed && <div className="stack">
      <p className="muted small">검수용 예시 데이터입니다. 변경사항은 이 미리보기에서만 저장돼요.</p>
      <label>다음 수치 저장 응답 <select value={fault} onChange={event => {
        const value = event.target.value as PolicyReviewFault
        fixture.setPolicyFault(value)
        setFault(value)
      }}>
        {Object.entries(faults).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>}
  </>
}
