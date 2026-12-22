import { useCallback, useLayoutEffect, useState } from 'react'
import { navigateBack, useNavigationGuard, useScreenHistory } from '../../app/navigation.ts'
import type { AuthController, AuthState } from './controller.ts'
import type { AnonymousScreen } from './welcomeEntry.ts'

type Stage = 'signup' | 'otp' | null
type EntryRoute = {
  visit: string
  revision: number
  screen: AnonymousScreen
  stage: Stage
  welcomeIndex?: number
  otpParent?: boolean
}
const historyKey = 'auth-entry'
const historyIndex = () => window.history.state?.overloadNavigation?.index ?? 0

/** History stores only the presentation route; challenges stay in AuthController. */
export function useAnonymousEntry(state: AuthState, controller: AuthController) {
  const [visit] = useState(() => Date.now().toString(36) + Math.random().toString(36).slice(2))
  const [stored, setStored] = useScreenHistory<EntryRoute | null>(historyKey, null)
  const revision = state.anonymousEntry?.revision ?? 0
  const base = state.anonymousEntry?.screen ?? 'login'
  const route = stored?.visit === visit && stored.revision === revision ? stored : null
  const stage: Stage = state.challenge ? 'otp' : state.signup ? 'signup' : null
  const screen = stage ? 'login' : route?.screen ?? base

  useLayoutEffect(() => {
    if (state.status !== 'anonymous') return
    if (!route) {
      setStored({ visit, revision, screen, stage }, true)
    } else if (stage !== route.stage) {
      if (stage === 'otp') {
        setStored({ ...route, screen: 'login', stage, otpParent: true })
      } else setStored({ ...route, screen: 'login', stage, otpParent: undefined }, true)
    }
  }, [state.status, route, stage, screen, visit, revision, setStored])

  // Native Back from an OTP entry cancels that challenge using the existing
  // auth cleanup rules. Opening a legal document leaves this History key intact.
  useNavigationGuard(useCallback(async () => {
    const current = controller.getSnapshot()
    if (current.status !== 'anonymous') return true
    if (current.pending) return false
    const destination = window.history.state?.overloadNavigation?.values?.[historyKey] as EntryRoute | undefined
    const nextStage = destination?.visit === visit && destination.revision === revision ? destination.stage : null
    if (current.challenge && nextStage !== 'otp' || current.signup && !current.challenge && nextStage !== 'signup') await controller.cancelOtp()
    return true
  }, [controller, revision, visit]), historyKey)

  function start() {
    if (controller.getSnapshot().pending) return
    setStored({ visit, revision, screen: 'login', stage: null, welcomeIndex: historyIndex() })
  }

  function back() {
    if (controller.getSnapshot().pending) return
    const showWelcome = () => setStored({ visit, revision, screen: 'welcome', stage: null }, true)
    const distance = route?.welcomeIndex === undefined ? 0 : historyIndex() - route.welcomeIndex
    if (distance > 0) navigateBack(showWelcome, distance)
    else showWelcome()
  }

  function cancelStep() {
    if (controller.getSnapshot().pending) return
    if (route?.stage === 'otp' && route.otpParent) navigateBack(() => void controller.cancelOtp())
    else void controller.cancelOtp()
  }

  return { screen, start, back, cancelStep }
}
