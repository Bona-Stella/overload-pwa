import { useLayoutEffect, useRef, useState } from 'react'
import { navigateBack } from '../../../src/app/navigation.ts'
import { Dialog } from '../../../src/components/Dialog.tsx'
import { Button } from '../../../src/components/ui.tsx'
import { AccountSettings } from '../../../src/features/auth/AccountSettings.tsx'
import { emptyAccount } from '../../../src/features/auth/account.ts'
import { maskEmail } from '../../../src/features/auth/email-display.ts'
import type { AuthState } from '../../../src/features/auth/controller.ts'
import { RestSettings } from '../../../src/features/settings/RestSettings.tsx'
import type { RestExitGuard } from '../../../src/features/settings/RestSettings.tsx'
import { RestAlertSettings } from '../../../src/features/settings/RestAlertSettings.tsx'
import { useAccountTier } from '../../../src/features/auth/context.ts'
import { useReviewVideo } from './preview-video.ts'
import { CatalogView } from '../../../src/features/workout-online/PublicCatalog.tsx'
import { ConvenienceSettings } from '../../../src/features/settings/ConvenienceSettings.tsx'
import { SettingsMain } from '../../../src/features/settings/SettingsMain.tsx'
import { catalogInstructionNotes, catalogSamples } from './catalog-samples.ts'
import type { RestAlerts } from '../../../src/features/workout-flow/rest-alerts.ts'
import { framed, previewOption } from './preview-mode.ts'
import { reviewSettings } from './workout-model.ts'
import { DevicesReview } from './DevicesReview.tsx'
import { DeloadSettingsReview } from './DeloadSettingsReview.tsx'

export type SettingsReviewView = 'account' | 'rest' | 'catalog' | 'alerts' | 'deload' | 'convenience' | null
export const settingsReviewRouteKey = 'review-settings'
export const reviewUserId = 'review'
const reviewNote = framed ? undefined : 'UI 검토용 예시 데이터예요.'
const accountProviders = { email: ['email'], both: ['email', 'google'] } as const

function accountExample(example: keyof typeof accountProviders): AuthState {
  return {
    status: 'authenticated', userId: null, pending: null, challenge: null, resendAt: 0, verifyAt: 0,
    issue: null, notice: '', updatedAt: 0, accountOpen: true,
    account: {
      ...emptyAccount(), loaded: true,
      identities: accountProviders[example].map(provider => ({ provider, id: provider })),
      contact: { status: 'VERIFIED', maskedEmail: 'r•••@e•••.test', emailProof: null },
    },
  }
}

export function SettingsReview({ route, onReturnToWorkout, alerts, onAlerts, onRestExitGuard, takeRestSaveFailure, onDeloadReturn }: {
  route: [SettingsReviewView, (next: SettingsReviewView, replace?: boolean) => void]
  onReturnToWorkout?: () => void
  alerts?: RestAlerts; onAlerts?: (value: RestAlerts) => void; onRestExitGuard?: (guard: RestExitGuard | null) => void
  takeRestSaveFailure?: () => boolean
  onDeloadReturn?: () => void
}) {
  const tier = useAccountTier() ?? 'FREE'
  const loadVideo = useReviewVideo()
  const [view, setView] = route
  const [accountMode, setAccountMode] = useState(() => previewOption('login', accountProviders, 'email'))
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [rest, setRest] = useState(reviewSettings)
  const trigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const back = (canLeave?: RestExitGuard) => navigateBack(async () => {
    if (!canLeave || await canLeave()) setView(null, true)
  })

  useLayoutEffect(() => {
    if (!view && trigger.current) {
      trigger.current.focus({ preventScroll: true })
    } else if (view === 'account') {
      heading.current?.focus({ preventScroll: true })
    }
  }, [view])

  const open = (next: NonNullable<SettingsReviewView>, button: HTMLButtonElement) => {
    trigger.current = button
    setView(next)
  }

  return <>
    <SettingsMain hidden={view !== null} review tier={tier} onReturnToWorkout={onReturnToWorkout} account={{ email: maskEmail('review@example.test'), loginMethod: 'email', deviceCount: 2 }}
      onAccount={event => open('account', event.currentTarget)} onRest={event => open('rest', event.currentTarget)}
      onRestAlerts={alerts && onAlerts ? event => open('alerts', event.currentTarget) : undefined}
      onConvenience={event => open('convenience', event.currentTarget)}
      onDeload={event => open('deload', event.currentTarget)}
      onCatalog={event => open('catalog', event.currentTarget)} onLogout={() => setLogoutOpen(true)} />
    {!view && reviewNote && <p className="muted small">{reviewNote}</p>}
    {view === 'catalog' && <CatalogView items={catalogSamples} reviewNote={reviewNote} instructionNotes={catalogInstructionNotes} loadVideo={loadVideo} onBack={back} />}
    {view === 'account' && <AccountSettings state={accountExample(accountMode)} now={0} headingRef={heading} onBack={back} DevicesPage={DevicesReview}>
      {!framed && <><label>로그인 수단 예시<select value={accountMode} onChange={event => setAccountMode(event.target.value as keyof typeof accountProviders)}>
        <option value="email">이메일만 연결</option>
        <option value="both">이메일과 Google 연결</option>
      </select></label>
      <p className="muted small">{reviewNote} 인증과 계정 변경은 실제 앱에서 진행해요.</p></>}
    </AccountSettings>}
    {view === 'rest' && <RestSettings settings={rest} onBack={back} onExitGuard={onRestExitGuard} review onRequest={async values => {
      if (takeRestSaveFailure?.()) return { message: '연결을 확인하지 못했어요. 입력을 유지하고 다시 시도해 주세요.' }
      if (values) setRest(current => ({ ...current, rest: values.rest ?? current.rest, restMode: values.restMode ?? current.restMode,
        uniformRestSeconds: values.uniformRestSeconds ?? current.uniformRestSeconds }))
      return null
    }} />}
    {view === 'convenience' && <ConvenienceSettings userId={reviewUserId} onBack={back} />}
    {view === 'alerts' && alerts && onAlerts && <RestAlertSettings alerts={alerts} onChange={onAlerts} onBack={back} canTestRest={tier === 'TEST'} review />}
    <DeloadSettingsReview key={tier} tier={tier} open={view === 'deload'} onBack={back}
      onExitGuard={onRestExitGuard} onReturn={onDeloadReturn} />
    {logoutOpen && <Dialog title="로그아웃할까요?" tone="warning" onClose={() => setLogoutOpen(false)}>
      <div className="stack">
        <p>검수용 화면이며 실제 로그인 상태는 유지돼요.</p>
        <Button variant="warning" disabled>로그아웃</Button>
        <Button variant="neutral" onClick={() => setLogoutOpen(false)}>취소</Button>
      </div>
    </Dialog>}
  </>
}
