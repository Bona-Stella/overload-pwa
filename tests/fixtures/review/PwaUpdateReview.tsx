import { useState } from 'react'
import type { ComponentProps } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { useAccountTier } from '../../../src/features/auth/context.ts'
import { previewOption } from './preview-mode.ts'
import { SettingsMain } from '../../../src/features/settings/SettingsMain.tsx'
import { AppUpdateView } from '../../../src/pwa/AppUpdateBoundary.tsx'
import { PwaStatusView } from '../../../src/pwa/PwaStatus.tsx'
import { settingsActions } from './settings-actions.ts'
import { updateKind } from '../../../src/pwa/version-policy.ts'
import { errorDetails } from '../../../src/app/request-issue.ts'
import { previewReleaseNotes } from './pwa-update-notes.ts'

type State = ComponentProps<typeof AppUpdateView>['state']
const cases = {
  current: '최신 버전',
  checking: '버전 확인 중',
  policy: '버전 확인 실패',
  optional: '선택 업데이트',
  postponed: '나중에를 누른 뒤',
  blocked: '운동 중에 누름',
  required: '필수 업데이트',
  preparing: '다운로드 중',
  updating: '적용 중',
  download: '다운로드 실패',
  'required-download': '필수 업데이트 다운로드 실패',
  verification: '전환 후 검증 실패',
  activation: '적용 실패',
  'other-windows': '다른 창에서 사용 중',
  workout: '운동 진행 중',
  unsaved: '저장 대기 중',
  unknown: '저장 상태 확인 불가',
} as const
type Scenario = keyof typeof cases
const ignore = () => {}

export default function PwaUpdateReview() {
  return <UpdateFrame scenario={previewOption<Scenario>('updateFrame', cases, 'current')}
    next={new URLSearchParams(location.search).get('next') === '0.3.0' ? '0.3.0' : '0.2.2'} />
}

function initialState(scenario: Scenario, next: string): State {
  const noUpdate = scenario === 'current' || scenario === 'checking' || scenario === 'policy'
  const policy = { latestVersion: noUpdate ? '0.1.0' : next, minimumSupportedVersion: scenario.startsWith('required') ? next : '0.1.0' }
  const kind = updateKind('0.1.0', policy)
  const applying = scenario === 'preparing' || scenario === 'updating'
  const issue = scenario === 'current' || scenario === 'checking' || scenario === 'optional' || scenario === 'postponed' || scenario === 'blocked' || scenario === 'required' || scenario === 'preparing' || scenario === 'updating'
    ? undefined : scenario === 'required-download' ? 'download' : scenario
  const code = issue === 'policy' || issue === 'download' || issue === 'activation' || issue === 'verification' ? issue.toUpperCase() : undefined
  const occurredAt = '2026-12-18T06:20:30.000Z'
  const issueDetails = code ? errorDetails(issue === 'policy' ? '서버의 앱 버전 정보를 확인하지 못했어요.' : '업데이트를 완료하지 못했어요.',
    {}, 'pwa', { event: 'pwa.update.failed', errorCode: code, occurredAt }) : undefined
  return { policy, kind, prompt: kind === 'optional' && scenario !== 'postponed' && scenario !== 'blocked', applying, issue, issueDetails: issueDetails && { ...issueDetails, buildVersion: '0.1.0' }, notes: next === '0.2.2' ? previewReleaseNotes : undefined,
    version: scenario === 'current' ? 'unconfirmed' : scenario === 'checking' || scenario === 'preparing' || scenario === 'updating'
      ? scenario : issue ? 'failed' : 'waiting' }
}

function UpdateFrame({ scenario, next }: { scenario: Scenario; next: string }) {
  const tier = useAccountTier() ?? 'FREE'
  const [state, setState] = useState(() => initialState(scenario, next))
  const [current, setCurrent] = useState('0.1.0')
  const apply = async () => {
    setState(previous => ({ ...previous, version: 'updating', applying: true, issue: undefined }))
    await new Promise(resolve => window.setTimeout(resolve, 450))
    setCurrent(next)
    setState({ ...initialState('current', next), policy: { latestVersion: next, minimumSupportedVersion: next } })
  }
  const [postponed, setPostponed] = useState(scenario === 'postponed' || scenario === 'blocked')
  const dismiss = () => { setPostponed(true); setState(previous => ({ ...previous, prompt: false })) }
  const waiting = state.kind === 'optional' && postponed
  return <AppUpdateView state={state} currentVersion={current} onApply={apply} onDismiss={dismiss}>
    <AppShell authenticated tab="settings" updatePostponed={waiting} onNavigate={ignore}>
      <SettingsMain review tier={tier} account={{ email: 'r•••@e•••.test', loginMethod: 'email', deviceCount: 1 }} {...settingsActions}
        reviewPwa={<PwaStatusView version={state.version} release={'v' + current} postponed={waiting}
          nextRelease={state.kind === 'optional' ? 'v' + next : undefined}
          issueDetails={state.prompt || state.kind === 'required' ? undefined : state.issueDetails}
          updateAvailable={state.kind === 'optional'} onCheck={async () => {
            if (scenario === 'blocked') return { latest: false, blocked: 'workout' }
            if (state.kind === 'optional') {
              setState(previous => ({ ...previous, prompt: true }))
              return { latest: false }
            }
            setState(previous => ({ ...previous, version: 'checking', issue: undefined }))
            await new Promise(resolve => window.setTimeout(resolve, 650))
            setState(previous => ({ ...previous, version: 'current' }))
            return { latest: true }
          }} />} />
    </AppShell>
  </AppUpdateView>
}
