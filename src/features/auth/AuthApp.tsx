import { WorkoutResetSettings } from '../settings/WorkoutResetSettings.tsx'
import type { Scope } from '../workout-online/types.ts'
import type { RoutineFileMode } from '../settings/RoutineFileSettings.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { changeScreenPath, observeNavigation, useScreenHistory, useNavigationGuard, navigateBack, navigateTabRoot, navigateToCurrentTabRoot } from '../../app/navigation.ts'
import { Dialog } from '../../components/Dialog'
import { Button, Card } from '../../components/ui.tsx'
import type { DeviceLogout } from './api.ts'
import type { LogoutMode } from '../workout-online/logout-protection.ts'
import { useAuth } from './context.ts'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { LoginScreens } from './LoginScreens'
import { LegalScreen } from './LegalScreen.tsx'
import { legalPaths } from './legal-document.ts'
import { AccountSettings } from './AccountSettings'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { AuthFeedback } from './AuthFeedback.tsx'
import { WorkoutWorkspace } from '../workout-online/WorkoutWorkspace'
import type { WorkspaceActions } from '../workout-online/WorkoutWorkspace'
import { HomeStartup } from '../home/HomePanel.tsx'
import type { ExitGuardRegistration } from '../workout-local/types.ts'
import { OfflineResume } from '../workout-local/OfflineResume.tsx'
import { SettingsMain } from '../settings/SettingsMain.tsx'
import type { RestExitGuard } from '../settings/RestSettings.tsx'
import { AppShell } from '../../app/AppShell.tsx'
import { useStartupReveal } from '../../app/useStartupReveal.ts'
import { reloadSettingsDocument, waitForReloadPaint } from '../../app/settingsReload.ts'
import type { AppTab } from '../../app/types.ts'
import type { AuthController } from './controller.ts'
import '../../App.css'
import './auth.css'

const resetProofReturnKey = 'overload.workout-reset-proof-return.v1'
function resetProofOwner() {
  try { return sessionStorage.getItem(resetProofReturnKey) } catch { return null }
}
function storeResetProofOwner(owner: string | null) {
  try {
    if (owner) sessionStorage.setItem(resetProofReturnKey, owner)
    else sessionStorage.removeItem(resetProofReturnKey)
  } catch { /* The current document still holds the return route. */ }
}

function legalDocument() {
  const path = window.location.pathname
  return path === legalPaths.terms ? 'terms' : path === legalPaths.privacy ? 'privacy' : null
}

export function AuthApp() {
  const { state, controller } = useAuth()
  const [clock, setClock] = useState(() => Date.now())
  const now = Math.max(clock, state.updatedAt)
  const [logout, setLogout] = useState<{ request?: DeviceLogout; pendingData: boolean | null; issue?: string } | null>(null)
  const [logoutPending, setLogoutPending] = useState(false)
  const processingLogout = useRef(false)
  const legal = useSyncExternalStore(observeNavigation, legalDocument, () => null)
  const [localExitIssue, setLocalExitIssue] = useState(false)
  const [offlineWorkoutOpen, setOfflineWorkoutOpen] = useState(false)
  const [selection, setSelection] = useScreenHistory<{ userId: string; tab: AppTab; settingsView?: 'main' | 'rest' | 'catalog' | 'alerts' | 'workout-reset' | RoutineFileMode; exportFromReset?: boolean } | null>('app:' + state.userId, null)
  const [resetProofFor, setResetProofFor] = useState(resetProofOwner)
  const [proofReturn, setProofReturn] = useState(0)
  const [navigating, setNavigating] = useState(false)
  const [reloadPending, setReloadPending] = useState(false)
  const reloading = useRef(false)
  const workspaceActions = useRef<WorkspaceActions>(null)
  const [settingsAccount, setSettingsAccount] = useState<{ userId: string; data: Awaited<ReturnType<AuthController['readSettingsAccount']>> | null; failed?: boolean; request: number; message?: string } | null>(null)
  if (settingsAccount && (state.status !== 'authenticated' || state.userId !== settingsAccount.userId || state.pending === 'logout')) setSettingsAccount(null)
  const [settingsAccountRetry, setSettingsAccountRetry] = useState(0)
  const navigationPending = useRef(false)
  const localExitGuard = useRef<(() => Promise<boolean>) | null>(null)
  const restExitGuard = useRef<RestExitGuard | null>(null)
  const settingsTrigger = useRef<HTMLButtonElement | null>(null)
  const registerExitGuard = useCallback<ExitGuardRegistration>(guard => { localExitGuard.current = guard }, [])
  const registerRestExit = useCallback((guard: RestExitGuard | null) => { restExitGuard.current = guard }, [])
  const tab = state.accountOpen ? 'settings' : selection?.userId === state.userId ? selection!.tab : 'home'
  const checkingHome = state.status === 'checking' && tab === 'home' && typeof window !== 'undefined' && window.location.pathname === '/' &&
    !Object.entries(window.history.state?.overloadNavigation?.values ?? {}).some(([key, value]) =>
      key.startsWith('app:') && value && typeof value === 'object' && 'tab' in value && value.tab !== 'home')
  const navigateFromTabs = (next: AppTab) => {
    if (next !== tab) { void navigate(next); return }
    navigateToCurrentTabRoot(() => {
      if (next !== 'home' || selection) void navigate(next, true)
    })
  }
  const navigate = useCallback(async (next: AppTab, replace = false, children: Record<string, unknown> = {}) => {
    if (next === tab && !replace) return false
    const before = controller.getSnapshot(), guard = localExitGuard.current, origin = window.history.state?.overloadNavigation
    const restGuard = restExitGuard.current
    if (navigationPending.current || processingLogout.current || before.status !== 'authenticated' || before.pending !== null || !before.userId) return false
    navigationPending.current = true
    if (guard) setNavigating(true)
    try {
      if (restGuard && !await restGuard()) return false
      const saved = (await workspaceActions.current?.flushMemos()) !== false && (guard ? await guard() : true)
      setLocalExitIssue(!saved)
      const latest = controller.getSnapshot()
      const entry = window.history.state?.overloadNavigation
      const sameEntry = restGuard ? JSON.stringify(entry) === JSON.stringify(origin) : entry === origin
      if (!saved || latest.status !== 'authenticated' || latest.pending !== null || latest.userId !== before.userId || localExitGuard.current !== guard || !sameEntry) return false
      if (latest.accountOpen) controller.closeAccount(false)
      navigateTabRoot('app:' + before.userId, { userId: before.userId, tab: next }, children, latest.accountOpen ? '/' : undefined, replace)
      return true
    } finally { navigationPending.current = false; if (guard) setNavigating(false) }
  }, [controller, tab])
  useNavigationGuard(useCallback(async () => {
    const before = controller.getSnapshot(), guard = localExitGuard.current
    if (before.pending !== null || navigationPending.current || processingLogout.current || (await restExitGuard.current?.(true)) === false) return false
    const saved = (await workspaceActions.current?.flushMemos()) !== false && await (guard?.() ?? Promise.resolve(true))
    setLocalExitIssue(!saved)
    return saved && controller.getSnapshot().userId === before.userId && localExitGuard.current === guard
  }, [controller]))
  const flushLocal = async () => { const saved = (await workspaceActions.current?.flushMemos()) !== false && await (localExitGuard.current?.() ?? Promise.resolve(true)); setLocalExitIssue(!saved); return saved }
  const openLogout = (request?: DeviceLogout) => {
    const target = { request, pendingData: null }
    setLogout(target)
    void (workspaceActions.current?.hasPendingLogout() ?? Promise.resolve(true)).then(pendingData => {
      setLogout(current => current === target ? { ...target, pendingData } : current)
    }, () => setLogout(current => current === target ? { ...target, pendingData: true } : current))
  }
  const confirmLogout = async (mode: LogoutMode) => {
    if (!logout || processingLogout.current) return
    processingLogout.current = true
    setLogoutPending(true)
    setLogout(current => current && { ...current, issue: undefined })
    try {
      if (!await flushLocal()) return
      const actions = workspaceActions.current
      let submitted = false, needsChoice = false
      const completed = await actions?.protectLogout(mode, async () => {
        if (logout.pendingData === false && await actions.hasPendingLogout()) {
          needsChoice = true
          return false
        }
        submitted = true
        return controller.logout(logout.request)
      })
      const account = controller.getSnapshot()
      if (completed) {
        navigateTabRoot('app:' + state.userId, null, {}, '/', true)
        setLogout(null)
      } else if (account.status !== 'authenticated') setLogout(null)
      else if (needsChoice) setLogout(current => current && { ...current, pendingData: true })
      else setLogout(current => current && { ...current, pendingData: true,
        issue: submitted && account.issue ? account.issue.message : mode === 'sync'
          ? '최신 운동 기록의 저장과 편집 권한을 확인하지 못했어요. 기록을 보존했고 로그아웃을 보류했어요.'
          : '이 기기의 운동 저장 상태를 확인하지 못했어요. 운동을 편집 중인 다른 탭이 있는지 확인해 주세요.' })
    } catch {
      setLogout(current => current && { ...current, pendingData: true, issue: '운동 기록 또는 서버 연결을 확인하지 못했어요. 기록을 보존했고 로그아웃을 보류했어요.' })
    } finally { processingLogout.current = false; setLogoutPending(false) }
  }
  const showAuthTimer = !!state.challenge || state.accountOpen || state.status === 'anonymous' && state.resendAt > now
  useEffect(() => {
    if (!showAuthTimer) return
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [showAuthTimer])
  useEffect(() => {
    let checking = false
    const reconnect = async () => {
      const a = controller.getSnapshot()
      if (checking || a.pending !== null || a.status !== 'unavailable' || !a.offlineNetworkFailure || !navigator.onLine) return
      checking = true
      try { if (await (localExitGuard.current?.() ?? Promise.resolve(true))) await controller.restore() }
      finally { checking = false }
    }
    const visible = () => { if (document.visibilityState === 'visible') void reconnect() }
    const offline = () => controller.networkUnavailable()
    window.addEventListener('online', reconnect); window.addEventListener('offline', offline); document.addEventListener('visibilitychange', visible)
    return () => { window.removeEventListener('online', reconnect); window.removeEventListener('offline', offline); document.removeEventListener('visibilitychange', visible) }
  }, [controller])
  const busy = state.pending !== null
  const authenticated = state.status === 'authenticated'
  const settingsVisible = authenticated && tab === 'settings' && !state.accountOpen
  const catalogOpen = settingsVisible && selection?.settingsView === 'catalog'
  const restAlertsOpen = tab === 'settings' && !state.accountOpen && (authenticated || state.offlineNetworkFailure) && selection?.settingsView === 'alerts'
  const restOpen = tab === 'settings' && !state.accountOpen && (authenticated || state.offlineNetworkFailure) && selection?.settingsView === 'rest'
  const routineFileMode = settingsVisible && (selection?.settingsView === 'routine-import' || selection?.settingsView === 'routine-export')
    ? selection.settingsView : undefined
  const resetSelected = tab === 'settings' && selection?.userId === state.userId && selection?.settingsView === 'workout-reset'
  const resetProofOpen = authenticated && state.accountOpen && !!state.userId && resetProofFor === state.userId
  const resetVisible = settingsVisible && resetSelected
  const resetInFlow = resetSelected || resetProofOpen || routineFileMode === 'routine-export' && !!selection?.exportFromReset
  const settingsMain = settingsVisible && !catalogOpen && !restOpen && !restAlertsOpen && !routineFileMode && !resetVisible
  const nonHomeReady = state.status !== 'checking' && (!authenticated || tab !== 'home' || state.accountOpen)
  useStartupReveal(nonHomeReady, nonHomeReady && !settingsMain)
  const reloadFeedback = useSuccessToast(settingsMain ? 'reload:' + state.userId : null)
  const settingsFeedback = useReadErrorToast(settingsMain && !busy ? state.issue?.message : null)
  const settingsUser = settingsMain && !busy ? state.userId : null
  useEffect(() => {
    if (!settingsUser) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => controller.readSettingsAccount(settingsUser, signal)).then(data => {
      if (!abort.signal.aborted) setSettingsAccount({ userId: settingsUser, data, request: settingsAccountRetry })
    }).catch(error => {
      if (abort.signal.aborted) return
      const denied = ['AUTHENTICATION_REQUIRED', 'SESSION_CHANGED'].includes(error?.code) || error?.status === 401 || error?.status === 403
      setSettingsAccount(previous => ({ userId: settingsUser, data: !denied && previous?.userId === settingsUser ? previous.data : null, failed: true, request: settingsAccountRetry, message: readFailure(error, '계정 정보를 불러오지 못했어요.') }))
    })
    return () => abort.abort()
  }, [controller, settingsUser, settingsAccountRetry])
  async function reloadApp() {
    if (reloading.current) return
    const before = controller.getSnapshot(), origin = window.history.state?.overloadNavigation
    const root = document.getElementById('root')
    const overlay = document.getElementById('settings-reload')
    const focused = document.activeElement
    const canLeave = () => {
      const current = controller.getSnapshot()
      return current.status === 'authenticated' && current.userId === before.userId && current.pending === null
        && !current.accountOpen && !processingLogout.current && !navigationPending.current && !restExitGuard.current && !localExitGuard.current
        && window.history.state?.overloadNavigation === origin
    }
    const paint = async () => {
      if (overlay && root) {
        overlay.setAttribute('data-pending', '')
        root.inert = true
        if (!await waitForReloadPaint()) return false
      }
      return canLeave()
    }
    reloading.current = true
    setReloadPending(true)
    try {
      if (canLeave() && await workspaceActions.current?.canReload(paint) && canLeave() && await reloadSettingsDocument()) return
    } catch { /* An unreadable local store cannot confirm that reloading is safe. */ }
    if (overlay?.hasAttribute('data-pending')) {
      overlay.removeAttribute('data-pending')
      if (root) root.inert = false
      // The pending row must be enabled again before it can receive focus.
      requestAnimationFrame(() => { if (focused instanceof HTMLElement && focused.isConnected) focused.focus({ preventScroll: true }) })
    }
    reloading.current = false
    setReloadPending(false)
    if (controller.getSnapshot().userId === before.userId && window.history.state?.overloadNavigation === origin) {
      reloadFeedback.show('진행 중인 운동이나 저장 상태를 확인한 뒤 앱을 새로고침해 주세요.', 'warning')
    }
  }
  const settingsSummary = settingsAccount?.userId === state.userId ? settingsAccount : null
  useLayoutEffect(() => {
    if (settingsMain && settingsTrigger.current?.isConnected) {
      settingsTrigger.current.focus({ preventScroll: true })
    }
  }, [settingsMain])
  const rememberSettings = (button: HTMLButtonElement) => { settingsTrigger.current = button }
  const settingsBack = (canLeave?: RestExitGuard) => navigateBack(async () => {
    if (!canLeave || await canLeave()) setSelection(current => current && { ...current,
      settingsView: current.exportFromReset ? 'workout-reset' : 'main', exportFromReset: undefined }, true)
  })
  const resetProof = useCallback(() => {
    const account = controller.getSnapshot()
    if (account.status !== 'authenticated' || !account.userId || account.accountOpen || account.pending) return
    storeResetProofOwner(account.userId)
    setResetProofFor(account.userId)
    void controller.openAccount().then(() => {
      if (!controller.getSnapshot().accountOpen) {
        storeResetProofOwner(null)
        setResetProofFor(null)
      }
    })
  }, [controller])
  const returnFromResetProof = useCallback((verified: boolean) => {
    const account = controller.getSnapshot()
    if (!account.userId || account.userId !== resetProofFor || account.pending) return
    storeResetProofOwner(null)
    setResetProofFor(null)
    controller.closeAccount(false)
    navigateTabRoot('app:' + account.userId, { userId: account.userId, tab: 'settings', settingsView: 'workout-reset' }, {}, '/', true)
    if (verified) setProofReturn(value => value + 1)
  }, [controller, resetProofFor])
  useEffect(() => {
    const contact = state.account.contact
    if (resetProofOpen && !state.pending && state.accountSuccess
      && contact?.status === 'VERIFIED' && contact.emailProof?.validUntil != null) {
      void Promise.resolve().then(() => returnFromResetProof(true))
    }
  }, [resetProofOpen, returnFromResetProof, state.account.contact, state.accountSuccess, state.pending])
  useEffect(() => {
    if (!resetProofFor || state.pending || state.status !== 'authenticated' || state.accountOpen && state.userId === resetProofFor) return
    void Promise.resolve().then(() => {
      if (!controller.getSnapshot().accountOpen || controller.getSnapshot().userId !== resetProofFor) {
        storeResetProofOwner(null)
        setResetProofFor(null)
      }
    })
  }, [controller, resetProofFor, state.accountOpen, state.pending, state.status, state.userId])
  const switchWorkoutGeneration = useCallback((scope: Scope) => workspaceActions.current?.switchWorkoutGeneration(scope)
    ?? Promise.resolve({ cleaned: false }), [])
  const accountBack = () => navigateBack(() => {
    controller.closeAccount(false)
    navigateTabRoot('app:' + state.userId, { userId: state.userId, tab: 'settings' }, {}, '/', true)
  })
  return <WorkoutWorkspace actionsRef={workspaceActions} onExitGuard={registerExitGuard} tab={tab} onNavigate={navigate}
    settingsReloadReady={settingsMain && !!settingsSummary && settingsSummary.request === settingsAccountRetry}
    catalogOpen={catalogOpen} routineFileMode={routineFileMode} restOpen={restOpen} restAlertsOpen={restAlertsOpen} onSettingsBack={settingsBack} onRestExitGuard={registerRestExit}
    renderShell={(workspace, focused, routineEditor, prepareCatalog, checkUpdateBlock, activeEditor) => {
      const showingOfflineEditor = state.status === 'unavailable' && (offlineWorkoutOpen || focused && !!state.localWorkoutUserId)
      return <AppShell authenticated={authenticated} tab={tab} onNavigate={navigateFromTabs} onRetap={() => {
        if (tab === 'settings') {
          if (settingsSummary?.request !== settingsAccountRetry) return
          setSettingsAccountRetry(value => settingsSummary.request === value ? value + 1 : value)
        }
        workspaceActions.current?.refreshTab()
      }}
      focused={!!legal || focused && !state.accountOpen} routineEditor={routineEditor} busy={busy || navigating}>
    {state.status === 'anonymous' && <LoginScreens hidden={!!legal} state={state} controller={controller} now={now}
      onLegal={document => changeScreenPath(legalPaths[document])} />}
    {legal ? <LegalScreen document={legal} onBack={() => navigateBack(() => changeScreenPath('/', true))} /> : <>
    {state.status !== 'anonymous' && !showingOfflineEditor && !state.accountOpen && <AuthFeedback state={settingsMain ? { ...state, issue: null } : state} />}
    {state.status === 'checking' ? checkingHome
      ? <HomeStartup label="로그인 상태를 확인하고 있어요." /> : <LoadingSkeleton layout="auth" label="로그인 상태를 확인하고 있어요." />
      : state.status === 'unavailable' ? !showingOfflineEditor && <Card className="auth-panel auth-recovery stack"><p className="eyebrow">CONNECTION</p><h1>연결을 확인해 주세요</h1><p className="muted">현재 로그인 상태를 확인하지 못했습니다. 연결 문제만으로 로그아웃 처리하지 않습니다.</p><Button variant="primary" className="full" disabled={busy} onClick={async () => { if (await flushLocal()) void controller.restore() }}>{busy ? '확인 중…' : '로그인 상태 다시 확인'}</Button></Card>
      : authenticated && state.accountOpen ? <AccountSettings key={state.userId} state={state} controller={controller} now={now} proofOnly={resetProofOpen} onBack={resetProofOpen ? () => returnFromResetProof(false) : accountBack}
        activeEditor={activeEditor} onCurrentLogout={openLogout} /> : null}
    {authenticated && tab === 'settings' && <SettingsMain userId={state.userId} hidden={!settingsMain || focused} busy={busy} checkUpdateBlock={checkUpdateBlock} account={settingsSummary?.data ?? undefined} accountLoading={!settingsSummary || settingsSummary.request !== settingsAccountRetry} accountIssue={settingsSummary?.message}
      onRetryAccount={settingsSummary?.failed ? () => setSettingsAccountRetry(value => value + 1) : undefined}
      onAccount={async event => { rememberSettings(event.currentTarget); if (await flushLocal()) void controller.openAccount() }}
      onRest={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'rest' }) }}
      onRestAlerts={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'alerts' }) }}
      onCatalog={event => { rememberSettings(event.currentTarget); prepareCatalog(() => setSelection(current => current && { ...current, settingsView: 'catalog' })) }}
      onRoutineImport={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'routine-import' }) }}
      onRoutineExport={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'routine-export' }) }}
      onWorkoutReset={event => {
        rememberSettings(event.currentTarget)
        setProofReturn(0)
        setSelection(current => current && { ...current, settingsView: 'workout-reset' })
      }}
      onReload={() => void reloadApp()} reloadPending={reloadPending} onLogout={() => openLogout()} />}
    {workspace}
    {resetInFlow && state.userId && <WorkoutResetSettings key={state.userId} userId={state.userId} active={resetVisible && !focused}
      controller={controller} proofReturn={proofReturn} onBack={settingsBack} onExitGuard={registerRestExit}
      onDone={() => {
        setProofReturn(0)
        navigateTabRoot('app:' + state.userId, { userId: state.userId, tab: 'settings', settingsView: 'main' }, {}, '/', true)
      }}
      onExport={() => setSelection(current => current && { ...current, settingsView: 'routine-export', exportFromReset: true })}
      onReauthenticate={resetProof} switchGeneration={switchWorkoutGeneration} />}
    <Toast toast={reloadFeedback.toast ?? settingsFeedback.toast} onDismiss={reloadFeedback.toast ? reloadFeedback.dismiss : settingsFeedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
    {state.status === 'unavailable' && state.offlineNetworkFailure && !state.localWorkoutUserId && <OfflineResume onExitGuard={registerExitGuard}
      onActiveChange={setOfflineWorkoutOpen} onReconnect={async () => { if (await flushLocal()) void controller.restore() }} />}
    {localExitIssue && !showingOfflineEditor && <p className="notice error" role="alert">입력 초안을 이 기기에 저장하지 못해 화면을 유지했습니다. 로컬 저장 오류를 해결한 뒤 다시 시도해 주세요.</p>}
    {logout && authenticated && <Dialog tone="warning" title="로그아웃할까요?"
      dismissBlocked={busy || logoutPending} onClose={() => setLogout(null)}>
      <div className="stack">
        {logout.request?.scope === 'ALL' && <p>이 기기를 포함한 모든 기기에서 로그아웃해요.</p>}
        {logout.request?.scope === 'DEVICE' && <p>이 기기의 모든 로그인 세션에서 로그아웃해요.</p>}
        {logout.pendingData === null ? <p role="status">이 기기의 운동 저장 상태를 확인하고 있어요.</p>
          : logout.pendingData ? <p>미전송 기록을 서버에 저장하거나 이 기기에 보존할 수 있어요.<br />로컬 기록은 같은 계정으로 다시 로그인한 뒤 확인할 수 있어요.</p>
          : <p>입력 초안과 운동 사본은 이 기기에 보존해요.</p>}
        {(localExitIssue || logout.issue) && <p className="notice error" role="alert">{logout.issue ?? '초안을 저장하지 못해 로그아웃을 보류했어요.'}</p>}
        {logout.pendingData && <Button variant="primary" disabled={busy || logoutPending} onClick={() => void confirmLogout('sync')}>동기화 후 로그아웃</Button>}
        {logout.pendingData !== null && <Button variant="warning" disabled={busy || logoutPending} onClick={() => void confirmLogout('keep')}>
          {logout.pendingData ? '로컬 유지 후 로그아웃' : '로그아웃'}
        </Button>}
        <Button variant="neutral" disabled={busy || logoutPending} onClick={() => setLogout(null)}>취소</Button>
      </div>
    </Dialog>}
    </>}
  </AppShell> }} />
}
