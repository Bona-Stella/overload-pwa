import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { AuthController } from './controller.ts'
import { returnFlow } from './controller.ts'
import type { ReturnFlow } from './controller.ts'
import { AuthContext } from './context.ts'
import { offlineAccess } from '../workout-local/offline.ts'
import { changeScreenPath, discardRetiredAccountNavigation, observeNavigation } from '../../app/navigation.ts'
import { currentExecutionEnvironment } from './device-environment.ts'
import type { ExecutionEnvironment } from './api.ts'
import { uuid } from '../workout-online/validation.ts'
import { workoutWithdrawalEvent } from '../workout-online/workout-generation.ts'
import { accountCleanupChanged, accountWithdrawalConfirmed, retryAccountWorkoutCleanup } from '../workout-online/account-workout-cleanup.ts'

export function AuthProvider({ children, flow = 'none' }: { children: ReactNode; flow?: ReturnFlow }) {
  const [controller] = useState(() => new AuthController(undefined, undefined, undefined, changeScreenPath, offlineAccess))
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
  const environmentOwner = state.status === 'authenticated' && !state.publicDemoDeviceId ? state.userId : null
  const observed = useRef<{ userId: string; environment: ExecutionEnvironment } | null>(null)
  useEffect(() => {
    void controller.start(flow)
    if (flow !== 'none' && flow !== 'account') changeScreenPath(flow.startsWith('link-') ? '/account' : '/', true)
    const restore = (event: PageTransitionEvent) => { if (event.persisted) controller.resume(returnFlow(window.location.pathname)) }
    const stop = observeNavigation(() => {
      const route = returnFlow(window.location.pathname)
      const accountOpen = controller.getSnapshot().accountOpen
      if (route === 'account' && !accountOpen) void controller.openAccount(false)
      if (route !== 'account' && accountOpen) controller.closeAccount(false)
    })
    window.addEventListener('pageshow', restore)
    return () => { window.removeEventListener('pageshow', restore); stop() }
  }, [controller, flow])
  const demoDevice = state.status === 'authenticated' ? state.publicDemoDeviceId : undefined
  useEffect(() => {
    if (!demoDevice) return
    let activityTimer: ReturnType<typeof setTimeout> | undefined
    let lastSent = -Infinity
    let inFlight = false
    let queued = false
    const visible = () => document.visibilityState === 'visible'
    const send = async (activity: boolean) => {
      if (inFlight || !visible() || !navigator.onLine) return
      inFlight = true
      if (activity) { lastSent = Date.now(); queued = false }
      try { await controller.checkDemo(activity) }
      finally { inFlight = false; if (queued) schedule() }
    }
    const schedule = () => {
      clearTimeout(activityTimer)
      if (!queued || !visible() || !navigator.onLine) return
      activityTimer = setTimeout(() => {
        if (!inFlight) void send(true)
      }, Math.max(0, lastSent + 20_000 - Date.now()))
    }
    const interact = (event: Event) => {
      if (!event.isTrusted || !visible() || event instanceof KeyboardEvent && event.repeat) return
      queued = true
      schedule()
    }
    const returned = () => {
      // A stale queued gesture must not extend a session upon background recovery.
      queued = false
      clearTimeout(activityTimer)
      if (visible()) void send(false)
    }
    const events = ['pointerdown', 'click', 'input', 'keydown', 'wheel', 'popstate'] as const
    events.forEach(event => window.addEventListener(event, interact, { capture: true, passive: true }))
    document.addEventListener('visibilitychange', returned)
    window.addEventListener('online', returned)
    return () => {
      queued = false
      clearTimeout(activityTimer)
      events.forEach(event => window.removeEventListener(event, interact, true))
      document.removeEventListener('visibilitychange', returned)
      window.removeEventListener('online', returned)
    }
  }, [controller, demoDevice])
  useEffect(() => {
    if (!demoDevice || !state.demoAbsoluteDeadline || !state.demoIdleDeadline) return
    const deadline = Math.min(state.demoIdleDeadline, state.demoAbsoluteDeadline)
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void controller.checkDemo()
    }
    const timer = setTimeout(check, Math.max(1000, deadline - Date.now()))
    return () => clearTimeout(timer)
  }, [controller, demoDevice, state.demoIdleDeadline, state.demoAbsoluteDeadline])
  useEffect(() => {
    if (!environmentOwner) { observed.current = null; return }
    const abort = new AbortController()
    const standalone = window.matchMedia('(display-mode: standalone)')
    let allowBrowser = flow === 'none' || flow === 'account'
    let inFlight = false
    const report = () => {
      if (abort.signal.aborted || document.visibilityState !== 'visible' || !navigator.onLine) return
      const environment = currentExecutionEnvironment(standalone)
      // A browser opened for an OAuth return must not replace the installed app's observation.
      if (environment === 'STANDALONE') allowBrowser = true
      if (!environment || !allowBrowser || inFlight ||
          observed.current?.userId === environmentOwner && observed.current.environment === environment) return
      inFlight = true
      void controller.observeDeviceEnvironment(environmentOwner, environment, abort.signal).then(() => {
        if (!abort.signal.aborted) observed.current = { userId: environmentOwner, environment }
      }).catch(() => {
        // Display metadata can be observed again on an actual return or network recovery.
      }).finally(() => {
        inFlight = false
        if (currentExecutionEnvironment(standalone) !== environment) report()
      })
    }
    report()
    standalone.addEventListener('change', report)
    document.addEventListener('visibilitychange', report)
    window.addEventListener('online', report)
    return () => {
      abort.abort()
      standalone.removeEventListener('change', report)
      document.removeEventListener('visibilitychange', report)
      window.removeEventListener('online', report)
    }
  }, [controller, environmentOwner, flow])
  useEffect(() => {
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('overload.auth.boundary')
    let loggedOut = false
    const unsubscribe = controller.subscribe(() => {
      const { pending, status } = controller.getSnapshot()
      const confirmed = pending === 'logout' && status === 'anonymous'
      if (confirmed && !loggedOut) channel?.postMessage({ kind: 'logout' })
      loggedOut = confirmed
    })
    const receive = (owner: string) => {
      controller.receiveAccountWithdrawal(owner)
      discardRetiredAccountNavigation()
      window.dispatchEvent(new Event(accountCleanupChanged))
    }
    const storage = (event: StorageEvent) => {
      const owner = workoutWithdrawalEvent(event)
      if (owner) receive(owner)
    }
    const confirmed = (event: Event) => {
      const owner = (event as CustomEvent<unknown>).detail
      if (uuid(owner)) channel?.postMessage({ kind: 'withdrawal', owner })
      discardRetiredAccountNavigation()
      window.dispatchEvent(new Event(accountCleanupChanged))
    }
    if (channel) channel.onmessage = event => {
      if (event.data?.kind === 'logout') controller.invalidateLocalWorkoutAccess()
      if (event.data?.kind === 'withdrawal' && uuid(event.data.owner)) receive(event.data.owner)
    }
    window.addEventListener('storage', storage)
    window.addEventListener(accountWithdrawalConfirmed, confirmed)
    void retryAccountWorkoutCleanup()
    return () => {
      unsubscribe()
      channel?.close()
      window.removeEventListener('storage', storage)
      window.removeEventListener(accountWithdrawalConfirmed, confirmed)
    }
  }, [controller])
  return <AuthContext value={{ state, controller }}>{children}</AuthContext>
}
