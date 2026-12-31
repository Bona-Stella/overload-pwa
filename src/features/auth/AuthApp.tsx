import { AccountWithdrawalSettings } from '../settings/AccountWithdrawalSettings.tsx'
import { accountCleanupChanged, accountProofReturnKey, retryAccountWorkoutCleanup } from '../workout-online/account-workout-cleanup.ts'
import { pendingAccountCleanups } from '../workout-online/workout-generation.ts'
import { counter, uuid } from '../workout-online/validation.ts'
import { WorkoutResetSettings } from '../settings/WorkoutResetSettings.tsx'
import type { Scope } from '../workout-online/types.ts'
import type { RoutineFileMode } from '../settings/RoutineFileSettings.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePageRead } from '../../app/usePageRead.ts'
import { useNotices } from '../notices/useNotices.ts'
import { NoticeDetailScreen, NoticeListScreen } from '../notices/NoticeScreen.tsx'
import type { NoticeDetail } from '../notices/contract.ts'
import { afterDialogClose, changeScreenPath, observeNavigation, screenPathname, supersedePendingDestination, useScreenHistory, useNavigationGuard, navigateBack, navigateTabRoot, navigateToCurrentTabRoot } from '../../app/navigation.ts'
import { Dialog } from '../../components/Dialog'
import { Button, StatusNotice } from '../../components/ui.tsx'
import type { DeviceLogout } from './api.ts'
import type { LogoutMode } from '../workout-online/logout-protection.ts'
import { useAuth } from './context.ts'
import { LoginScreens } from './LoginScreens'
import { WelcomeScreen } from './WelcomeScreen.tsx'
import { PublicDemoNotice } from './PublicDemoNotice.tsx'
import { useAnonymousEntry } from './useAnonymousEntry.ts'
import { LegalScreen } from './LegalScreen.tsx'
import { legalPaths } from './legal-document.ts'
import { AccountSettings } from './AccountSettings'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { AuthFeedback } from './AuthFeedback.tsx'
import { AuthSessionStatus } from './AuthSessionStatus.tsx'
import { WorkoutWorkspace } from '../workout-online/WorkoutWorkspace'
import type { WorkspaceActions } from '../workout-online/WorkoutWorkspace'
import type { ExitGuardRegistration } from '../workout-local/types.ts'
import { OfflineResume } from '../workout-local/OfflineResume.tsx'
import { SettingsMain } from '../settings/SettingsMain.tsx'
import { ConvenienceSettings } from '../settings/ConvenienceSettings.tsx'
import { SupportSettings } from '../settings/SupportSettings.tsx'
import type { RestExitGuard } from '../settings/RestSettings.tsx'
import { AppShell } from '../../app/AppShell.tsx'
import { useStartupReveal } from '../../app/useStartupReveal.ts'
import { reloadSettingsDocument, waitForReloadPaint } from '../../app/settingsReload.ts'
import type { AppTab } from '../../app/types.ts'
import { loginSummary } from './controller.ts'
import type { AuthController } from './controller.ts'
import { AppUpdateBoundary } from '../../pwa/AppUpdateBoundary.tsx'
import { checkUpdate, pwaSnapshot, subscribePwa, updatePostponed as readUpdatePostponed } from '../../pwa/registration.ts'
import { offlineStore } from '../workout-local/offline.ts'
import '../../App.css'
import './auth.css'

type RiskView = 'workout-reset' | 'account-withdrawal'
type TabRequest = { tab: AppTab; userId: string; origin: unknown; guarded: boolean; accountOpen: boolean; fromWorkout: boolean }
/** Marks a Settings visit whose previous History entry is the running workout. */
const workoutReturnKey = 'workout-return'
function sameTabOrigin(request: TabRequest) {
  const entry = window.history.state?.overloadNavigation
  return request.guarded ? JSON.stringify(entry) === JSON.stringify(request.origin) : entry === request.origin
}
type ProofReturn = { userId: string; view: 'workout-reset' } | (Scope & { view: 'account-withdrawal' })
function readProofReturn(): ProofReturn | null {
  try {
    const proof = JSON.parse(sessionStorage.getItem(accountProofReturnKey) ?? 'null')
    if (uuid(proof?.userId) && (proof.view === 'workout-reset' ||
      proof.view === 'account-withdrawal' && counter(proof.dataGeneration))) return proof
  } catch { /* The current document can still use the in-memory return route. */ }
  return null
}
function storeProofReturn(proof: ProofReturn | null) {
  try {
    if (proof) sessionStorage.setItem(accountProofReturnKey, JSON.stringify(proof))
    else sessionStorage.removeItem(accountProofReturnKey)
  } catch { /* The current document still holds the return route. */ }
}
function subscribeAccountCleanup(listener: () => void) {
  window.addEventListener(accountCleanupChanged, listener)
  return () => window.removeEventListener(accountCleanupChanged, listener)
}

function legalDocument() {
  const path = screenPathname()
  return path === legalPaths.terms ? 'terms' : path === legalPaths.privacy ? 'privacy' : null
}

export function AuthApp() {
  const { state, controller } = useAuth()
  const entry = useAnonymousEntry(state, controller)
  const [clock, setClock] = useState(() => Date.now())
  const now = Math.max(clock, state.updatedAt)
  const [logout, setLogout] = useState<{ request?: DeviceLogout; pendingData: boolean | null; issue?: string } | null>(null)
  const logoutCheck = useRef<typeof logout>(null)
  const [logoutPending, setLogoutPending] = useState(false)
  const processingLogout = useRef(false)
  const legal = useSyncExternalStore(observeNavigation, legalDocument, () => null)
  const [localExitIssue, setLocalExitIssue] = useState(false)
  const [offlineWorkoutOpen, setOfflineWorkoutOpen] = useState<boolean | null>(null)
  const [offlineWorkoutFailed, setOfflineWorkoutFailed] = useState(false)
  const [selection, setSelection] = useScreenHistory<{ userId: string; tab: AppTab; settingsView?: 'main' | 'guides' | 'rest' | 'catalog' | 'manufacturers' | 'alerts' | 'deload' | 'convenience' | 'support' | 'notices' | RiskView | RoutineFileMode; exportFrom?: RiskView; supportReturnScroll?: number; noticeId?: string } | null>('app:' + state.userId, null)
  const [riskProofFor, setRiskProofFor] = useState(readProofReturn)
  const [proofReturn, setProofReturn] = useState(0)
  const [withdrawalProofReturn, setWithdrawalProofReturn] = useState<Scope | null>(null)
  const updatePostponed = useSyncExternalStore(subscribePwa, readUpdatePostponed, () => false)
  const cleanupPending = useSyncExternalStore(subscribeAccountCleanup, () => pendingAccountCleanups().size > 0, () => false)
  const [checkingCleanup, setCheckingCleanup] = useState(false)
  const cleanupCheck = useRef(false)
  const retryCleanup = async () => {
    if (cleanupCheck.current) return
    cleanupCheck.current = true
    setCheckingCleanup(true)
    try { await retryAccountWorkoutCleanup() }
    finally { cleanupCheck.current = false; setCheckingCleanup(false) }
  }
  const [navigating, setNavigating] = useState(false)
  const [enteringAccount, setEnteringAccount] = useState(false)
  const [settingsFromWorkout] = useScreenHistory(workoutReturnKey, false)
  const [returningToWorkout, setReturningToWorkout] = useState(false)
  const accountEntry = useRef(false)
  const [reloadPending, setReloadPending] = useState(false)
  const [reloadAsked, setReloadAsked] = useState(false)
  const reloading = useRef(false)
  const workspaceActions = useRef<WorkspaceActions>(null)
  const [settingsAccount, setSettingsAccount] = useState<{ userId: string; data: Awaited<ReturnType<AuthController['readSettingsAccount']>> | null; failed?: boolean; request: number; message?: string } | null>(null)
  if (settingsAccount && (state.status !== 'authenticated' || state.userId !== settingsAccount.userId || state.pending === 'logout')) setSettingsAccount(null)
  const [settingsAccountRetry, setSettingsAccountRetry] = useState(0)
  const [tabRequest, setTabRequest] = useState<TabRequest | null>(null)
  const latestTabRequest = useRef<TabRequest | null>(null)
  const tabReadiness = useRef<{ request: TabRequest; verify: () => boolean } | null>(null)
  const publishingTab = useRef<Promise<void> | null>(null)
  const navigationPending = useRef(false)
  const localExitGuard = useRef<(() => Promise<boolean>) | null>(null)
  const restExitGuard = useRef<RestExitGuard | null>(null)
  const cancelTabRequest = useCallback(() => {
    if (!latestTabRequest.current) return
    latestTabRequest.current = null
    tabReadiness.current = null
    setTabRequest(null)
  }, [])
  useLayoutEffect(() => {
    const cancelOnNavigation = () => {
      const check = logoutCheck.current
      if (check) {
        logoutCheck.current = null
        setLogout(current => current === check ? null : current)
      }
      // A rest draft confirmation owns a temporary dialog History entry. The exit guard still verifies the origin.
      if (navigationPending.current && latestTabRequest.current?.guarded) return
      cancelTabRequest()
    }
    const unsubscribe = observeNavigation(cancelOnNavigation)
    window.addEventListener('popstate', cancelOnNavigation)
    return () => { unsubscribe(); window.removeEventListener('popstate', cancelOnNavigation) }
  }, [cancelTabRequest])
  const settingsTrigger = useRef<HTMLButtonElement | null>(null)
  const homeImportTrigger = useRef<HTMLButtonElement | null>(null)
  const supportReturn = useRef<{ userId: string; top: number } | null>(null)
  const registerExitGuard = useCallback<ExitGuardRegistration>(guard => { localExitGuard.current = guard }, [])
  const registerRestExit = useCallback((guard: RestExitGuard | null) => { restExitGuard.current = guard }, [])
  const tab = state.accountOpen ? 'settings' : selection?.userId === state.userId ? selection!.tab : 'home'
  // History traversal may revisit Settings before its revalidation has finished.
  // Keep the last verified summary for this owner and mark it for a fresh read.
  if (tab !== 'settings' && settingsAccount && tabRequest?.tab !== 'settings') {
    if (!settingsAccount.data) setSettingsAccount(null)
    else if (settingsAccount.request === settingsAccountRetry) setSettingsAccountRetry(value => value + 1)
  }
  // Account details can change the summary. Show what they last confirmed on return, then read it again.
  if (state.accountOpen && settingsAccount) {
    if (!settingsAccount.data) setSettingsAccount(null)
    else {
      const data = state.account.loaded ? { ...settingsAccount.data, ...loginSummary(state.account) } : settingsAccount.data
      if (JSON.stringify(data) !== JSON.stringify(settingsAccount.data)) setSettingsAccount({ ...settingsAccount, data })
      if (settingsAccount.request === settingsAccountRetry) setSettingsAccountRetry(value => value + 1)
    }
  }
  const preparingTab = state.status === 'authenticated' && state.pending === null && !legal
    && tabRequest?.userId === state.userId && tabRequest.accountOpen === state.accountOpen ? tabRequest : null
  useLayoutEffect(() => {
    if (tabRequest && !preparingTab) cancelTabRequest()
  }, [tabRequest, preparingTab, cancelTabRequest])
  const checkingSession = state.status === 'checking' || state.pending === 'restore'
  const anonymousEntry = state.status === 'anonymous' && !checkingSession
  const welcomeVisible = anonymousEntry && entry.screen === 'welcome' && !legal
  const onDemo = () => { void controller.loginPublicDemo() }
  const checkingHome = checkingSession && tab === 'home' && typeof window !== 'undefined' && window.location.pathname === '/' &&
    !Object.entries(window.history.state?.overloadNavigation?.values ?? {}).some(([key, value]) =>
      key.startsWith('app:') && value && typeof value === 'object' && 'tab' in value && value.tab !== 'home')
  const navigateFromTabs = (next: AppTab, fromWorkout = false) => {
    if (next !== tab) {
      if (!state.userId || latestTabRequest.current?.tab === next) return
      supersedePendingDestination()
      const request = { tab: next, userId: state.userId, origin: window.history.state?.overloadNavigation,
        guarded: !!restExitGuard.current, accountOpen: state.accountOpen, fromWorkout }
      if (next === 'home') workspaceActions.current?.retryDeloadHome()
      workspaceActions.current?.prepareGuideTab?.(next)
      latestTabRequest.current = request
      setTabRequest(request)
      if (next === 'settings') setSettingsAccountRetry(value => value + 1)
      return
    }
    cancelTabRequest()
    navigateToCurrentTabRoot(() => {
      if (next !== 'home' || selection) void navigate(next, true)
    })
  }
  const navigate = useCallback(async (next: AppTab, replace = false, children: Record<string, unknown> = {}, canPublish?: () => boolean) => {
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
      if (!saved || latest.status !== 'authenticated' || latest.pending !== null || latest.userId !== before.userId || localExitGuard.current !== guard || !sameEntry || canPublish && !canPublish()) return false
      if (latest.accountOpen) controller.closeAccount(false)
      const afterPublish = canPublish ? workspaceActions.current?.prepareGuideTab?.(next, true) : undefined
      navigateTabRoot('app:' + before.userId, { userId: before.userId, tab: next }, children, latest.accountOpen ? '/' : undefined, replace)
      afterPublish?.()
      return true
    } finally { navigationPending.current = false; if (guard) setNavigating(false) }
  }, [controller, tab])
  const publishTab = useCallback((ready: boolean, verify: () => boolean, failed = false) => {
    if (!preparingTab || latestTabRequest.current !== preparingTab) return
    if (failed) { cancelTabRequest(); return }
    tabReadiness.current = ready ? { request: preparingTab, verify } : null
    if (!ready) return
    const requested = () => latestTabRequest.current === preparingTab
    const current = () => requested() && sameTabOrigin(preparingTab) && controller.getSnapshot().accountOpen === preparingTab.accountOpen
    const isReady = () => tabReadiness.current?.request === preparingTab && tabReadiness.current.verify()
    const publish = async () => {
      if (!current() || !isReady()) return
      const guide = workspaceActions.current?.settleGuideTab?.(preparingTab.tab)
      if (guide) await guide
      try { await navigate(preparingTab.tab, false, preparingTab.fromWorkout ? { [workoutReturnKey]: true } : {}, () => current() && isReady()) }
      catch { if (current()) setLocalExitIssue(true) }
      finally { if (requested() && (!sameTabOrigin(preparingTab) || isReady())) cancelTabRequest() }
    }
    const commit = (publishingTab.current ?? Promise.resolve()).then(publish)
    publishingTab.current = commit
    void commit.finally(() => { if (publishingTab.current === commit) publishingTab.current = null })
  }, [preparingTab, controller, navigate, cancelTabRequest])
  useNavigationGuard(useCallback(async () => {
    const before = controller.getSnapshot(), guard = localExitGuard.current
    if (before.pending !== null || navigationPending.current || processingLogout.current || (await restExitGuard.current?.(true)) === false) return false
    const saved = (await workspaceActions.current?.flushMemos()) !== false && await (guard?.() ?? Promise.resolve(true))
    setLocalExitIssue(!saved)
    return saved && controller.getSnapshot().userId === before.userId && localExitGuard.current === guard
  }, [controller]))
  const expiredCheck = useRef(0)
  const flushLocal = async () => { const saved = (await workspaceActions.current?.flushMemos()) !== false && await (localExitGuard.current?.() ?? Promise.resolve(true)); setLocalExitIssue(!saved); return saved }
  const openLogout = (request?: DeviceLogout) => {
    const origin = controller.getSnapshot()
    if (logout || logoutCheck.current || origin.status !== 'authenticated' || origin.pending !== null) return
    const target = { request, pendingData: null }
    logoutCheck.current = target
    setLogout(target)
    const publishLogout = (pendingData: boolean) => {
      if (logoutCheck.current !== target) return
      logoutCheck.current = null
      const latest = controller.getSnapshot()
      const sameAccount = latest.status === 'authenticated' && latest.pending === null
        && latest.userId === origin.userId && latest.accountOpen === origin.accountOpen
      setLogout(current => current === target ? sameAccount ? { ...target, pendingData } : null : current)
    }
    void (workspaceActions.current?.hasPendingLogout() ?? Promise.resolve(true)).then(publishLogout, () => publishLogout(true))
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
          ? '운동 기록이 저장됐는지 확인하지 못해 로그아웃하지 않았어요. 기록은 그대로 있어요.'
          : '이 기기의 운동 저장 상태를 확인하지 못했어요. 운동을 편집 중인 다른 탭이 있는지 확인해 주세요.' })
    } catch {
      setLogout(current => current && { ...current, pendingData: true, issue: '운동 기록이나 서버 연결을 확인하지 못해 로그아웃하지 않았어요. 기록은 그대로 있어요.' })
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
      if (checking || a.pending !== null || a.status !== 'unavailable' || !a.offlineNetworkFailure || !navigator.onLine ||
        (a.issue?.retryAt ?? 0) > Date.now()) return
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
  const manufacturerOpen = settingsVisible && selection?.settingsView === 'manufacturers'
  const catalogOpen = settingsVisible && selection?.settingsView === 'catalog'
  const restAlertsOpen = tab === 'settings' && !state.accountOpen && (authenticated || state.offlineNetworkFailure) && selection?.settingsView === 'alerts'
  const restOpen = tab === 'settings' && !state.accountOpen && (authenticated || state.offlineNetworkFailure) && selection?.settingsView === 'rest'
  const homeImportOpen = authenticated && !state.accountOpen && !state.publicDemoDeviceId && tab === 'home'
    && selection?.userId === state.userId && selection.settingsView === 'routine-import'
  useLayoutEffect(() => {
    if (homeImportOpen) return
    const trigger = homeImportTrigger.current
    homeImportTrigger.current = null
    if (trigger?.isConnected && trigger.getClientRects().length) trigger.focus({ preventScroll: true })
  }, [homeImportOpen])
  const routineFileMode = homeImportOpen ? 'routine-import' : settingsVisible && (selection?.settingsView === 'routine-import' || selection?.settingsView === 'routine-export')
    ? selection.settingsView : undefined
  const selectedRisk = !state.publicDemoDeviceId && tab === 'settings' && selection?.userId === state.userId &&
    (selection?.settingsView === 'workout-reset' || selection?.settingsView === 'account-withdrawal') ? selection.settingsView : undefined
  const riskProofOpen = authenticated && state.accountOpen && !!state.userId && riskProofFor?.userId === state.userId
  const visibleRisk = settingsVisible ? selectedRisk : undefined
  const riskInFlow = selectedRisk || (riskProofOpen && riskProofFor?.view) ||
    (routineFileMode === 'routine-export' && selection?.exportFrom)
  const deloadSettingsOpen = settingsVisible && selection?.settingsView === 'deload'
  const convenienceOpen = settingsVisible && selection?.settingsView === 'convenience'
  const supportOpen = settingsVisible && selection?.settingsView === 'support'
  const guidesOpen = settingsVisible && !state.publicDemoDeviceId && selection?.settingsView === 'guides'
  const noticesOpen = settingsVisible && selection?.settingsView === 'notices'
  const noticeId = noticesOpen ? selection?.noticeId : undefined
  const { items: noticeItems, load: loadNotices, publish: publishNotices, refresh: refreshNotices,
    unread: unreadNotices, detail: readNotice, markRead: markNoticeRead } = useNotices(authenticated ? state.userId : null, !!state.publicDemoDeviceId)
  const pageNotice = usePageRead(settingsVisible && !legal)
  const [noticeDetail, setNoticeDetail] = useState<NoticeDetail | null>(null)
  const [noticeIssue, setNoticeIssue] = useState('')
  const [noticeLoading, setNoticeLoading] = useState(false)
  const [noticeReturnId, setNoticeReturnId] = useState<string | null>(null)
  const displayedNotice = noticeId && noticeDetail?.userId === state.userId && noticeDetail.notice.id === noticeId
    ? noticeDetail : null
  useEffect(() => {
    if (!noticeId || displayedNotice || noticeIssue || legal) return
    const abort = new AbortController()
    void readNotice(noticeId, abort.signal).then(value => {
      if (!abort.signal.aborted) setNoticeDetail(value)
    }).catch(error => {
      if (!abort.signal.aborted) setNoticeIssue(readFailure(error, '공지 내용을 불러오지 못했어요.'))
    }).finally(() => { if (!abort.signal.aborted) setNoticeLoading(false) })
    return () => abort.abort()
  }, [displayedNotice, legal, noticeId, noticeIssue, readNotice])
  const settingsMain = settingsVisible && !catalogOpen && !manufacturerOpen && !restOpen && !restAlertsOpen && !routineFileMode && !visibleRisk && !deloadSettingsOpen && !convenienceOpen && !supportOpen && !noticesOpen && !guidesOpen
  const supportReturnScroll = selection?.supportReturnScroll
  const coldOffline = state.status === 'unavailable' && !!state.offlineNetworkFailure && !state.localWorkoutUserId
  const checkingOffline = coldOffline && offlineWorkoutOpen === null
  // An open document hides Home and the saved-workout check, so neither can report ready behind it.
  const nonHomeReady = !checkingSession && (!!legal || !checkingOffline && (!authenticated || tab !== 'home' || state.accountOpen))
  useStartupReveal(nonHomeReady, nonHomeReady && !settingsMain)
  const reloadFeedback = useSuccessToast(settingsMain ? 'reload:' + state.userId : null)
  const noticeFeedback = useReadErrorToast(settingsVisible && !noticesOpen ? noticeIssue || null : null)
  function openNotices(button: HTMLButtonElement) {
    rememberSettings(button)
    setNoticeIssue('')
    setNoticeReturnId(null)
    setNoticeLoading(false)
    const show = () => setSelection(current => current && {
      ...current, settingsView: 'notices', noticeId: undefined,
    })
    if (noticeItems) {
      show()
      refreshNotices()
    } else {
      void pageNotice.read(loadNotices, items => { publishNotices(items); show() }, error => {
        setNoticeIssue(readFailure(error, '공지사항을 불러오지 못했어요.'))
        setNoticeLoading(false)
        show()
      })
    }
  }
  function retryNotices() {
    setNoticeLoading(true)
    void pageNotice.read(loadNotices, items => {
      setNoticeIssue('')
      publishNotices(items)
      setNoticeLoading(false)
    }, error => {
      setNoticeIssue(readFailure(error, '공지사항을 불러오지 못했어요.'))
      setNoticeLoading(false)
    })
  }
  function openNotice(id: string, retry = false) {
    setNoticeIssue('')
    void pageNotice.read(signal => readNotice(id, signal), detail => {
      setNoticeDetail(detail)
      setNoticeLoading(false)
      setNoticeReturnId(id)
      if (!retry) setSelection(current => current && { ...current, noticeId: id })
    }, error => {
      if (retry) setNoticeDetail(null)
      setNoticeIssue(readFailure(error, '공지 내용을 불러오지 못했어요.'))
    })
  }
  const settingsFeedback = useReadErrorToast(settingsMain && !busy ? state.issue?.message : null)
  const settingsOwner = (settingsMain && !busy || preparingTab?.tab === 'settings') ? state.userId : null
  const settingsUser = settingsAccount?.userId === settingsOwner && settingsAccount.request === settingsAccountRetry ? null : settingsOwner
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
      if (import.meta.env.PROD) {
        await checkUpdate(true)
        if (pwaSnapshot().kind === 'required') {
          reloading.current = false
          setReloadPending(false)
          return
        }
      }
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
    if (preparingTab?.tab === 'settings' && settingsSummary?.request === settingsAccountRetry) {
      publishTab(true, () => true)
    }
  }, [preparingTab, settingsSummary, settingsAccountRetry, publishTab])
  useLayoutEffect(() => {
    if (supportOpen) {
      supportReturn.current = state.userId && typeof supportReturnScroll === 'number' && Number.isFinite(supportReturnScroll)
        ? { userId: state.userId, top: supportReturnScroll } : null
      return
    }
    const previousSupport = supportReturn.current
    supportReturn.current = null
    if (settingsMain && previousSupport && previousSupport.userId === state.userId) {
      window.scrollTo({ top: previousSupport.top, behavior: 'instant' })
    }
    if (settingsMain && settingsTrigger.current?.isConnected) {
      settingsTrigger.current.focus({ preventScroll: true })
    }
  }, [settingsMain, supportOpen, supportReturnScroll, state.userId])
  const rememberSettings = (button: HTMLButtonElement) => { settingsTrigger.current = button }
  const returnToWorkout = async () => {
    if (returningToWorkout) return
    setReturningToWorkout(true)
    const resume = async () => { await workspaceActions.current?.resumeWorkout() }
    try { if (settingsFromWorkout) navigateBack(() => void resume()); else await resume() }
    finally { setReturningToWorkout(false) }
  }
  const settingsBack = (canLeave?: RestExitGuard) => navigateBack(async () => {
    if (!canLeave || await canLeave()) setSelection(current => current && { ...current,
      settingsView: current.exportFrom ?? 'main', exportFrom: undefined, supportReturnScroll: undefined }, true)
  })
  const openHomeImport = (trigger: HTMLButtonElement) => {
    const account = controller.getSnapshot()
    if (tab === 'home' && account.status === 'authenticated' && account.userId && account.pending === null
      && !account.accountOpen && !account.publicDemoDeviceId) {
      homeImportTrigger.current = trigger
      setSelection({ userId: account.userId, tab: 'home', settingsView: 'routine-import' })
    }
  }
  const openRiskProof = useCallback((proof: ProofReturn) => {
    const account = controller.getSnapshot()
    if (account.status !== 'authenticated' || account.userId !== proof.userId || account.accountOpen || account.pending) return
    storeProofReturn(proof)
    setRiskProofFor(proof)
    void controller.openAccount().then(() => {
      if (!controller.getSnapshot().accountOpen) {
        storeProofReturn(null)
        setRiskProofFor(null)
      }
    })
  }, [controller])
  const resetProof = useCallback(() => {
    const userId = controller.getSnapshot().userId
    if (userId) openRiskProof({ userId, view: 'workout-reset' })
  }, [controller, openRiskProof])
  const withdrawalProof = useCallback((scope: Scope) => openRiskProof({ ...scope, view: 'account-withdrawal' }), [openRiskProof])
  const returnFromRiskProof = useCallback((verified: boolean) => {
    const account = controller.getSnapshot()
    if (!riskProofFor || account.userId !== riskProofFor.userId || account.pending) return
    storeProofReturn(null)
    setRiskProofFor(null)
    controller.closeAccount(false)
    navigateTabRoot('app:' + riskProofFor.userId, { userId: riskProofFor.userId, tab: 'settings', settingsView: riskProofFor.view }, {}, '/', true)
    if (riskProofFor.view === 'account-withdrawal') setWithdrawalProofReturn(verified ? riskProofFor : null)
    else if (verified) setProofReturn(value => value + 1)
  }, [controller, riskProofFor])
  useEffect(() => {
    const contact = state.account.contact
    if (riskProofOpen && !state.pending && state.accountSuccess
      && contact?.status === 'VERIFIED' && contact.emailProof?.validUntil != null) {
      void Promise.resolve().then(() => returnFromRiskProof(true))
    }
  }, [riskProofOpen, returnFromRiskProof, state.account.contact, state.accountSuccess, state.pending])
  useEffect(() => {
    if (!riskProofFor || state.pending || state.status === 'checking' || state.accountOpen && state.userId === riskProofFor.userId) return
    void Promise.resolve().then(() => {
      if (!controller.getSnapshot().accountOpen || controller.getSnapshot().userId !== riskProofFor.userId) {
        storeProofReturn(null)
        setRiskProofFor(null)
      }
    })
  }, [controller, riskProofFor, state.accountOpen, state.pending, state.status, state.userId])
  const switchWorkoutGeneration = useCallback((scope: Scope) => workspaceActions.current?.switchWorkoutGeneration(scope)
    ?? Promise.resolve({ cleaned: false }), [])
  const accountBack = () => navigateBack(() => {
    controller.closeAccount(false)
    navigateTabRoot('app:' + state.userId, { userId: state.userId, tab: 'settings' }, {}, '/', true)
  })
  return <WorkoutWorkspace actionsRef={workspaceActions} onExitGuard={registerExitGuard} tab={tab} onNavigate={navigate}
    guideBlocked={!!legal || !!logout || logoutPending || localExitIssue || navigating || enteringAccount || reloadPending || cleanupPending || !!state.issue}
    preparingTab={preparingTab?.tab} onTabPrepared={publishTab} onWorkoutSettings={() => navigateFromTabs('settings', true)}
    settingsReloadReady={settingsMain && !!settingsSummary && settingsSummary.request === settingsAccountRetry}
    catalogOpen={catalogOpen} manufacturerOpen={manufacturerOpen} routineFileMode={routineFileMode} homeImportOpen={homeImportOpen} onHomeImport={openHomeImport}
    restOpen={restOpen} restAlertsOpen={restAlertsOpen} deloadSettingsOpen={deloadSettingsOpen} onSettingsBack={settingsBack} onRestExitGuard={registerRestExit}
    renderShell={(workspace, focused, routineEditor, prepareCatalog, checkUpdateBlock, activeEditor, prepareManufacturers, displayTheme, deloadPending, localDeviceId, subScreen, guides) => {
      const editingHere = !!activeEditor && activeEditor === localDeviceId
      const demoWorkoutRunning = !!state.publicDemoDeviceId && editingHere
      const showingOfflineEditor = state.status === 'unavailable' && (offlineWorkoutOpen || focused && !!state.localWorkoutUserId)
      return <AppUpdateBoundary recovery={async () => {
        const before = controller.getSnapshot()
        if (pwaSnapshot().kind !== 'required' || before.status !== 'authenticated' || before.pending || processingLogout.current
          || navigationPending.current || restExitGuard.current || reloading.current || routineEditor
          || document.querySelector('dialog[open]:not(:has([data-app-update]))')) return null
        return await workspaceActions.current?.updateRecovery() ?? null
      }} checkSafety={async (cooperative, resume) => {
        const before = controller.getSnapshot()
        const sameAuthScope = () => {
          const current = controller.getSnapshot()
          return resume ? current.status === before.status && current.userId === before.userId && current.pending === null
            && current.accountOpen === before.accountOpen && current.publicDemoDeviceId === before.publicDemoDeviceId : current === before
        }
        const clear = () => sameAuthScope() && !before.pending
          && (!before.accountOpen || !cooperative && pwaSnapshot().kind === 'required') && !processingLogout.current
          && !navigationPending.current && (resume || !localExitGuard.current) && !restExitGuard.current && !reloading.current && !routineEditor
          // An open guide is not saved until it closes, so an optional release waits for it.
          && (!cooperative || !focused && !before.challenge && !document.querySelector('[data-example]')
            && !Array.from(document.querySelectorAll<HTMLInputElement>('#auth-email, #auth-code')).some(input => input.value))
          && !document.querySelector('dialog[open]:not(:has([data-app-update]))')
        try {
          if (!resume && before.status === 'authenticated' && before.pending === null) {
            const block = await checkUpdateBlock()
            if (block) return block
          }
          if (!clear()) return 'unknown'
          if (resume) {
            if (before.status !== 'authenticated' || pwaSnapshot().kind !== 'required') return 'unknown'
            const ready = await workspaceActions.current?.prepareRequiredUpdate(resume)
            return ready && clear() ? undefined : 'unknown'
          }
          const locks = await navigator.locks?.query?.()
          if (locks?.held?.some(lock => lock.name?.startsWith('overload.workout.editor:'))) return 'workout'
          if (before.status === 'authenticated') {
            if (!await workspaceActions.current?.canReload(async () => clear(), 'update')) return 'unknown'
          // A failed session check at launch has no open account. Refusing here would keep a broken version in place.
          } else if (before.status !== 'anonymous' && (before.status !== 'unavailable' || before.userId || before.localWorkoutUserId)) return 'unknown'
          else if (await offlineStore.hasProtectedUpdateData()) return 'unsaved'
          return clear() ? undefined : 'unknown'
        } catch {
          // Storage or safety evidence could not be read. Leave the current Worker and data in place.
          return 'unknown'
        }
      }}><AppShell authenticated={authenticated} unreadNotices={unreadNotices} updatePostponed={updatePostponed} tab={tab} displayTheme={displayTheme} pendingTab={preparingTab?.tab} onNavigate={next => navigateFromTabs(next)} onRetap={() => {
        cancelTabRequest()
        if (tab === 'settings') {
          if (settingsSummary?.request !== settingsAccountRetry) return
          setSettingsAccountRetry(value => settingsSummary.request === value ? value + 1 : value)
        }
        workspaceActions.current?.refreshTab()
      }}
      focused={!!legal || focused || subScreen || (tab === 'settings' ? !settingsMain : state.accountOpen || homeImportOpen)} routineEditor={routineEditor} busy={busy || navigating || enteringAccount}
      welcome={welcomeVisible} anonymousEntry={anonymousEntry && !legal}>
    {state.status === 'anonymous' && <WelcomeScreen embedded hidden={!welcomeVisible} busy={busy} onStart={entry.start} onDemo={onDemo}
      onTerms={() => changeScreenPath(legalPaths.terms)} onPrivacy={() => changeScreenPath(legalPaths.privacy)}
      demoNotice={<PublicDemoNotice id="welcome-demo-notice" compact />}
      feedback={welcomeVisible && <AuthFeedback state={state} sentenceBreaks />}/>}
    {state.status === 'anonymous' && entry.screen === 'login' && <LoginScreens hidden={!!legal || checkingSession} state={state} controller={controller} now={now}
      onBack={entry.back} onCancel={entry.cancelStep} onDemo={onDemo} onLegal={document => changeScreenPath(legalPaths[document])} />}
    {!legal && cleanupPending && <StatusNotice error={!(busy && state.pending === 'withdrawal')}><span>탈퇴한 계정의 데이터가 남아 있어요</span>
      <NoticeButton icon loading={checkingCleanup} onClick={() => void retryCleanup()}>다시 정리</NoticeButton>
    </StatusNotice>}
    {legal ? <LegalScreen document={legal} backLabel={noticesOpen ? '공지사항으로' : authenticated ? tab === 'home' ? '홈으로' : '설정으로' : entry.screen === 'welcome' ? '시작 화면으로' : '로그인으로'} onBack={() => navigateBack(() => changeScreenPath('/', true))} /> : <>
    {state.status === 'authenticated' && !showingOfflineEditor && !state.accountOpen && <AuthFeedback state={settingsMain ? { ...state, issue: null } : state} />}
    {(checkingSession && !authenticated) || state.status === 'unavailable' ? !showingOfflineEditor && !checkingOffline &&
      <AuthSessionStatus checking={checkingSession} home={checkingHome} busy={busy} issue={state.issue} savedWorkoutFailed={offlineWorkoutFailed}
        onRetry={async () => { if (await flushLocal()) void controller.restore() }}
        onExpired={async () => {
          // A server that keeps refusing a readable session must leave the card for a manual retry.
          if (Date.now() - expiredCheck.current < 30_000) return
          expiredCheck.current = Date.now()
          if (await flushLocal()) void controller.restore()
        }} />
      : authenticated && state.accountOpen ? <AccountSettings key={'account:' + state.userId} state={state} controller={controller} now={now} proofOnly={riskProofOpen} proofBackLabel={riskProofFor?.view === 'account-withdrawal' ? '회원 탈퇴 화면으로' : undefined} onBack={riskProofOpen ? () => returnFromRiskProof(false) : accountBack}
        localDeviceId={localDeviceId} activeEditor={activeEditor} onCurrentLogout={openLogout} /> : null}
    {guidesOpen && !focused && guides.page}
    {authenticated && tab === 'settings' && <SettingsMain guideRow={guides.row} userId={state.userId} tier={state.tier} publicDemo={!!state.publicDemoDeviceId} hidden={!settingsMain || focused} busy={busy || enteringAccount} account={settingsSummary?.data ?? undefined} accountLoading={!settingsSummary || settingsSummary.request !== settingsAccountRetry} accountIssue={settingsSummary?.message}
      onRetryAccount={settingsSummary?.failed ? () => setSettingsAccountRetry(value => value + 1) : undefined}
      onReturnToWorkout={editingHere ? returnToWorkout : undefined} returningToWorkout={returningToWorkout}
      onAccount={async event => {
        if (accountEntry.current || state.publicDemoDeviceId) return
        accountEntry.current = true
        setEnteringAccount(true)
        rememberSettings(event.currentTarget)
        const origin = window.history.state?.overloadNavigation
        try {
          if (await flushLocal() && window.history.state?.overloadNavigation === origin &&
            controller.getSnapshot().userId === state.userId) await controller.openAccount()
        } finally {
          accountEntry.current = false
          setEnteringAccount(false)
        }
      }}
      onRest={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'rest' }) }}
      onRestAlerts={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'alerts' }) }}
      onConvenience={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'convenience' }) }}
      onCatalog={event => { rememberSettings(event.currentTarget); prepareCatalog(() => setSelection(current => current && { ...current, settingsView: 'catalog' })) }}
      onManufacturers={event => { rememberSettings(event.currentTarget); prepareManufacturers(() => setSelection(current => current && { ...current, settingsView: 'manufacturers' })) }}
      deloadPending={deloadPending} onDeload={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'deload' }) }}
      onRoutineImport={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'routine-import' }) }}
      onRoutineExport={event => { rememberSettings(event.currentTarget); setSelection(current => current && { ...current, settingsView: 'routine-export' }) }}
      onTerms={event => { rememberSettings(event.currentTarget); changeScreenPath(legalPaths.terms) }}
      onPrivacy={event => { rememberSettings(event.currentTarget); changeScreenPath(legalPaths.privacy) }}
      unreadNotices={unreadNotices} onNotices={event => openNotices(event.currentTarget)}
      onSupport={event => {
        rememberSettings(event.currentTarget)
        const top = window.scrollY
        setSelection(current => current && { ...current, settingsView: 'support', supportReturnScroll: top })
      }}
      onWorkoutReset={event => {
        rememberSettings(event.currentTarget)
        setProofReturn(0)
        setSelection(current => current && { ...current, settingsView: 'workout-reset' })
      }}
      onWithdraw={event => {
        rememberSettings(event.currentTarget)
        setWithdrawalProofReturn(null)
        setSelection(current => current && { ...current, settingsView: 'account-withdrawal' })
      }}
      onReload={() => { if (demoWorkoutRunning) setReloadAsked(true); else void reloadApp() }} reloadPending={reloadPending} logoutChecking={logout?.pendingData === null} onLogout={() => openLogout()} />}
    {convenienceOpen && !focused && state.userId && <ConvenienceSettings userId={state.userId} onBack={settingsBack} />}
    {supportOpen && !focused && <SupportSettings onBack={settingsBack} />}
    {noticesOpen && !focused && (noticeId
      ? <NoticeDetailScreen key={noticeId} detail={displayedNotice} loading={noticeLoading || !displayedNotice && !noticeIssue} issue={noticeIssue}
          onBack={() => { setNoticeIssue(''); setNoticeLoading(false); navigateBack(() => setSelection(current => current && { ...current, noticeId: undefined }, true)) }}
          onRetry={() => displayedNotice ? openNotice(noticeId, true) : setNoticeIssue('')} markRead={markNoticeRead} onLegal={document => changeScreenPath(legalPaths[document])} />
      : <NoticeListScreen items={noticeItems} loading={noticeLoading} issue={noticeIssue} returnId={noticeReturnId}
          backLabel="설정으로"
          onBack={() => { setNoticeIssue(''); setNoticeLoading(false); settingsBack() }}
          onOpen={openNotice} onRetry={retryNotices} />)}
    <Toast toast={noticeFeedback.toast} onDismiss={noticeFeedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
    {workspace}
    {riskInFlow === 'workout-reset' && state.userId && <WorkoutResetSettings key={'workout-reset:' + state.userId} userId={state.userId} active={visibleRisk === 'workout-reset' && !focused}
      controller={controller} proofReturn={proofReturn} onBack={settingsBack} onExitGuard={registerRestExit}
      onDone={() => {
        setProofReturn(0)
        navigateTabRoot('app:' + state.userId, { userId: state.userId, tab: 'settings', settingsView: 'main' }, {}, '/', true)
      }}
      onExport={() => setSelection(current => current && { ...current, settingsView: 'routine-export', exportFrom: 'workout-reset' })}
      onReauthenticate={resetProof} switchGeneration={switchWorkoutGeneration} />}
    {riskInFlow === 'account-withdrawal' && state.userId && <AccountWithdrawalSettings key={'account-withdrawal:' + state.userId}
      userId={state.userId} active={visibleRisk === 'account-withdrawal' && !focused} controller={controller}
      proofReturn={withdrawalProofReturn} onBack={settingsBack} onExitGuard={registerRestExit}
      onExport={() => setSelection(current => current && { ...current, settingsView: 'routine-export', exportFrom: 'account-withdrawal' })}
      onReauthenticate={withdrawalProof} />}
    <Toast toast={reloadFeedback.toast ?? settingsFeedback.toast} onDismiss={reloadFeedback.toast ? reloadFeedback.dismiss : settingsFeedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
    {coldOffline && <OfflineResume onExitGuard={registerExitGuard}
      onActiveChange={setOfflineWorkoutOpen} onIssueChange={setOfflineWorkoutFailed} onReconnect={async () => { if (await flushLocal()) void controller.restore() }} />}
    {localExitIssue && !showingOfflineEditor && <StatusNotice error>입력하던 내용을 이 기기에 저장하지 못해 화면을 그대로 두었어요. 브라우저의 저장 공간 설정을 확인한 뒤 다시 시도해 주세요.</StatusNotice>}
    {logout && logout.pendingData !== null && authenticated && <Dialog tone="warning" title="로그아웃할까요?"
      dismissBlocked={busy || logoutPending} onClose={() => setLogout(null)}>
      <div className="stack">
        {logout.request?.scope === 'ALL' && <p>이 기기를 포함한 모든 기기에서 로그아웃해요.</p>}
        {logout.request?.scope === 'DEVICE' && <p>이 기기의 모든 로그인 세션에서 로그아웃해요.</p>}
        {state.publicDemoDeviceId ? <p>{demoWorkoutRunning ? '진행 중인 체험 운동은 저장되지 않고 사라져요.' : '데모는 언제든 다시 시작할 수 있어요.'}</p>
          : logout.pendingData ? <p>아직 저장하지 않은 기록을 서버에 저장하거나 이 기기에 남겨둘 수 있어요.<br />남겨둔 기록은 같은 계정으로 다시 로그인하면 볼 수 있어요.</p>
          : <p>입력하던 내용과 운동은 이 기기에 남겨둬요.</p>}
        {(localExitIssue || logout.issue) && <StatusNotice error>{logout.issue ?? '입력하던 내용을 저장하지 못해 로그아웃하지 않았어요.'}</StatusNotice>}
        {logout.pendingData && !state.publicDemoDeviceId && <Button variant="primary" disabled={busy || logoutPending} onClick={() => void confirmLogout('sync')}>저장하고 로그아웃</Button>}
        <Button variant="warning" disabled={busy || logoutPending} onClick={() => void confirmLogout('keep')}>
          {logout.pendingData && !state.publicDemoDeviceId ? '로컬 유지 후 로그아웃' : '로그아웃'}
        </Button>
        <Button variant="neutral" disabled={busy || logoutPending} onClick={() => setLogout(null)}>취소</Button>
      </div>
    </Dialog>}
    {reloadAsked && demoWorkoutRunning && <Dialog tone="warning" title="앱을 새로고침할까요?" onClose={() => setReloadAsked(false)}>
      <div className="stack">
        <p>진행 중인 체험 운동은 저장되지 않고 사라져요.</p>
        <Button variant="warning" onClick={() => { setReloadAsked(false); setTimeout(() => afterDialogClose(() => void reloadApp())) }}>새로고침</Button>
        <Button variant="neutral" onClick={() => setReloadAsked(false)}>취소</Button>
      </div>
    </Dialog>}
    </>}
  </AppShell></AppUpdateBoundary> }} />
}
