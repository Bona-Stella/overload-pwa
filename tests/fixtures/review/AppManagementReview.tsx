import { useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { Button } from '../../../src/components/ui.tsx'
import { Toast } from '../../../src/components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../../src/components/common-ui/useSuccessToast.ts'
import { useAccountTier } from '../../../src/features/auth/context.ts'
import { SettingsMain } from '../../../src/features/settings/SettingsMain.tsx'
import { PwaStatusView } from '../../../src/pwa/PwaStatus.tsx'
import { AppUpdateView } from '../../../src/pwa/AppUpdateBoundary.tsx'
import type { PwaVersion, UpdateBlock } from '../../../src/pwa/registration.ts'
import { previewOption } from './preview-mode.ts'
import { settingsActions } from './settings-actions.ts'
import { previewReleaseNotes } from './pwa-update-notes.ts'
import controls from './CommonUiPreview.module.css'
import styles from './AppManagementReview.module.css'

const ignore = () => {}

const versionCases = {
  unconfirmed: '버전 미확인', checking: '확인 중', current: '최신 버전', preparing: '다운로드 및 검증 중',
  waiting: '업데이트 가능', workout: '운동 진행 중', unsaved: '미저장·미전송', updating: '업데이트 적용 중', failed: '확인 실패',
} as const
type VersionCase = keyof typeof versionCases

const platforms = { ios: 'iOS Safari', native: '네이티브 설치를 지원하는 브라우저', unsupported: '설치 이벤트가 없는 브라우저', standalone: '설치형 PWA' }

export function PwaStatusReview({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState(() => previewOption<VersionCase>('version', versionCases, 'unconfirmed'))
  const [platform, setPlatform] = useState(() => previewOption('platform', platforms, 'ios'))
  const [prompt, setPrompt] = useState(false)
  const feedback = useSuccessToast('pwa-install-review')
  const updateBlock: UpdateBlock | undefined = mode === 'workout' || mode === 'unsaved' ? mode : undefined
  const version: PwaVersion = mode === 'workout' || mode === 'unsaved' ? 'waiting' : mode
  return <>
    <details open data-preview-tools>
      <summary>앱 관리 상태 선택 · Mock</summary>
      <div className={controls.controls}>
        <label>실행 환경 <select value={platform} onChange={event => setPlatform(event.target.value as keyof typeof platforms)}>
          {Object.entries(platforms).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>앱 버전 상태 <select value={mode} onChange={event => { setPrompt(false); setMode(event.target.value as VersionCase) }}>
          {Object.entries(versionCases).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <Button onClick={onBack}>검토 메뉴</Button>
      </div>
    </details>
    <AppUpdateView currentVersion="0.1.0" state={{ version, prompt, applying: version === 'updating',
      kind: 'optional', issue: updateBlock, notes: previewReleaseNotes,
      policy: { latestVersion: '0.2.2', minimumSupportedVersion: '0.1.0' } }}
      onDismiss={() => setPrompt(false)} onApply={() => { if (!updateBlock) setMode('updating') }}>
      <PwaStatusView version={version} release="v0.1.0" ios={platform === 'ios'} standalone={platform === 'standalone'}
        nextRelease={version === 'waiting' ? 'v0.2.2' : undefined} updateAvailable={version === 'waiting'} onCheck={async () => {
          if (version === 'waiting') { setPrompt(true); return { latest: false } }
          setMode('checking')
          await new Promise(resolve => window.setTimeout(resolve, 650))
          setMode('current')
          return { latest: true }
        }}
        onInstall={platform === 'native' ? async () => feedback.show('실제 앱에서는 브라우저 설치 창이 열려요.', 'info') : undefined} />
    </AppUpdateView>
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} />
  </>
}

const screens = { settings: '앱 관리', email: '인증 이메일', icons: '앱 아이콘' }

/** App installation and version rows inside the settings screen, plus assets shown outside the app. */
export default function AppManagementReview() {
  const tier = useAccountTier() ?? 'FREE'
  const screen = previewOption('app', screens, 'settings')
  if (screen === 'email') return <iframe className={styles.emailFrame} src="./otp-login-preview.html" title="인증 이메일" sandbox="allow-same-origin" />
  return <AppShell authenticated focused={screen === 'icons'} tab="settings" onNavigate={ignore}>
    {screen === 'icons' ? <AppIcons /> : <SettingsMain review tier={tier}
      account={{ email: 'r•••@e•••.test', loginMethod: 'email', deviceCount: 1 }} {...settingsActions}
      reviewPwa={<PwaStatusReview onBack={ignore} />} />}
  </AppShell>
}

function AppIcons() {
  const standard = new URL('../../../public/icons/official-v1/icon-512.png', import.meta.url).href
  const maskable = new URL('../../../public/icons/official-v1/icon-maskable-512.png', import.meta.url).href
  const apple = new URL('../../../public/icons/official-v1/apple-touch-icon.png', import.meta.url).href
  return <div className={styles.icons}>
    <figure><img src={standard} width="104" height="104" alt="검은 바탕의 파란색 O 심벌" /><figcaption>기본 192 · 512px</figcaption></figure>
    <figure><img src={maskable} width="104" height="104" alt="마스크 안전 영역에 배치한 O 심벌" /><figcaption>Maskable 192 · 512px</figcaption></figure>
    <figure><img src={apple} width="104" height="104" alt="iPhone용 O 심벌" /><figcaption>Apple Touch 180px</figcaption></figure>
  </div>
}
