import { useState } from 'react'
import { LoggedInDevices } from '../../../src/features/auth/LoggedInDevices.tsx'
import type { DevicesNavigation, DevicesState } from '../../../src/features/auth/LoggedInDevices.tsx'
import type { LoginDevice } from '../../../src/features/auth/api.ts'
import { framed, previewOption } from './preview-mode.ts'
import { useReviewRecovery } from './review-read.ts'

const userId = '60000000-0000-4000-8000-000000000000'
const observedAt = Date.parse('2026-11-17T10:22:20+09:00')
const sampleDevices: LoginDevice[] = [
  { deviceId: '60000000-0000-4000-8000-000000000001', current: true, status: 'SIGNED_IN', deviceType: 'MOBILE',
    os: 'iOS', browser: 'Safari', executionEnvironment: 'STANDALONE', loginStartedAt: '2026-11-17T10:21:00+09:00', lastAuthenticatedAt: '2026-11-17T10:22:00+09:00' },
  { deviceId: '60000000-0000-4000-8000-000000000002', current: false, status: 'SIGNED_IN', deviceType: 'TABLET',
    os: 'iPadOS', browser: 'Safari', executionEnvironment: null, loginStartedAt: '2026-11-17T09:34:00+09:00', lastAuthenticatedAt: '2026-11-17T10:20:00+09:00' },
  { deviceId: '60000000-0000-4000-8000-000000000003', current: false, status: 'SIGNED_IN', deviceType: 'DESKTOP',
    os: 'macOS', browser: 'Chrome', executionEnvironment: 'BROWSER', loginStartedAt: '2026-11-15T21:10:00+09:00', lastAuthenticatedAt: '2026-11-16T22:30:00+09:00' },
]
const scenarios = {
  idle: '운동 없음',
  here: '현재 기기에서 운동 진행 중',
  elsewhere: '다른 기기에서 운동 진행 중',
  only: '현재 기기만 로그인',
  unknown: '현재 기기 확인 불가',
  empty: '조회 결과 없음',
  loading: '조회 중',
  error: '조회 실패',
} as const
type Scenario = keyof typeof scenarios

function example(scenario: Scenario): DevicesState {
  if (scenario === 'loading' || scenario === 'error') return { status: scenario }
  const devices = scenario === 'empty' ? [] : scenario === 'only' ? [sampleDevices[0]]
    : scenario === 'unknown' ? [{ ...sampleDevices[0], current: false, os: null, browser: null, deviceType: null }, ...sampleDevices.slice(1)]
      : sampleDevices
  return { status: 'ready', observedAt, snapshot: { userId, devices, currentDeviceId: devices.find(device => device.current)?.deviceId ?? null } }
}

export function DevicesReview(navigation: DevicesNavigation) {
  const [scenario, setScenario] = useState(() => previewOption<Scenario>('devices', scenarios, 'idle'))
  const read = useReviewRecovery()
  const editor = scenario === 'here' ? sampleDevices[0].deviceId : scenario === 'elsewhere' ? sampleDevices[1].deviceId : null
  return <LoggedInDevices {...navigation} state={example(scenario)} localDeviceId={sampleDevices[0].deviceId} editorDeviceId={editor} refreshing={read.pending}
    onRetry={() => read.recover(() => setScenario('idle'))}
    previewControls={!framed && <label>기기 상태 예시<select value={scenario} onChange={event => { read.cancel(); setScenario(event.target.value as Scenario) }}>
      {Object.entries(scenarios).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>} />
}
