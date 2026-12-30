import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { AppTab } from '../../app/types.ts'
import { pwaSnapshot, subscribePwa } from '../../pwa/registration.ts'
import { useAuth } from '../auth/context.ts'
import { useGuideSettings } from '../settings/useGuideSettings.tsx'
import type { OnlineState } from '../workout-online/controller.ts'
import type { Routine } from '../workout-online/types.ts'
import { retiredWorkoutScope } from '../workout-online/workout-generation.ts'
import { dateInZone } from '../home/model.ts'
import { GuideRun } from './GuideRun.tsx'
import { ReplayHint } from './ReplayHint.tsx'
import { GuideAccountSession } from './guide-account.ts'
import { hostObstructed, preparedGuide, prepareGuide } from './guide-run.ts'
import type { Example, GuideKind, GuideResult } from './guide-run.ts'
import { guideAccess } from './manual-guide.ts'
import { decideWorkout } from './workout-decision.ts'

type Inputs = {
  tab: AppTab
  state: OnlineState
  snapshot: () => OnlineState
  blocked: boolean
  normal: boolean
  root: boolean
  historyBlocked: boolean
  schedule: unknown
  pending: () => Promise<boolean>
  guarded: boolean
  exitGuard: () => boolean
}
type Plan = { routine: Routine; key: string; day: string; zone: string }
type Run = { session: GuideAccountSession; guide: GuideKind; screen: Example; tab: AppTab
  generation: string; abort: AbortController; plan?: Plan; caller?: HTMLElement }
type Entry = { guide: GuideKind; session: GuideAccountSession; origin: unknown; tab: AppTab
  screen?: Example; approved?: boolean; answer?: Promise<void>; release?: () => void; committed?: boolean; generation?: string; caller?: HTMLElement }
export type GuideControls = {
  running?: boolean
  row?: ReactNode
  page?: ReactNode
  overlay?: ReactNode
  prepare: (tab: AppTab, commit?: boolean) => (() => void) | undefined
  settle: (tab: AppTab) => Promise<void> | undefined
  homeReady: (healthy: boolean) => void
  plan: (plan: Plan | null) => void
  cue?: string
  start: (routine: Routine, start: () => Promise<void>) => void
}

function obstacle() {
  return document.hidden || !navigator.onLine ||
    document.activeElement?.matches('input,textarea,select,[contenteditable=true]') ||
    hostObstructed()
}

function load(session: GuideAccountSession, kind: GuideKind) {
  return prepareGuide(kind).catch(error => {
    if (!session.closed) session.failed.add(kind)
    throw error
  })
}

// A tab opens from memory, faster than any request. Its guide must already be here when it is pressed.
function preloadTabs(session: GuideAccountSession) {
  for (const kind of ['routine', 'records'] as const) {
    // Losing an early download is not a failed guide. Opening it tries again.
    if (session.unseen(kind)) void prepareGuide(kind).catch(() => {})
  }
}

const currentEntry = () => history.state?.overloadNavigation
function initialHome() {
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  const values = currentEntry()?.values ?? {}
  return navigation?.type === 'navigate' && location.pathname === '/' && !location.search && !location.hash &&
    !history.state?.transientSurface && !Object.keys(values).some(key => values[key] && !key.startsWith('anonymous'))
}

export function useGuides(input: Inputs): GuideControls {
  const { state: auth, controller } = useAuth()
  const { tab, state, blocked, normal, root, historyBlocked, schedule, snapshot, pending, exitGuard } = input
  const update = useSyncExternalStore(subscribePwa, pwaSnapshot, pwaSnapshot)
  const owner = auth.status === 'authenticated' && !auth.publicDemoDeviceId &&
    auth.pending !== 'logout' && auth.pending !== 'restore' ? auth.userId : null
  const rejectedOwner = useRef<string | null>(null)
  const session = useMemo(() => owner ? new GuideAccountSession(owner, () => {
    if (controller.getSnapshot().userId !== owner) return
    void controller.resume()
  }) : null, [owner, controller])
  const [run, setRun] = useState<Run>()
  const [hint, setHint] = useState<{ run: Run; response: NonNullable<ReturnType<GuideAccountSession['finish']>>; returned: boolean }>()
  const dismiss = useCallback(() => setHint(undefined), [])
  const [cue, setCue] = useState<string>()
  const opportunity = useRef<Entry | null>(null)
  const plan = useRef<Plan | null>(null)
  const click = useRef<(() => void) | null>(null)
  const eligibleLogin = useRef(false)
  const [clear, setClear] = useState<{ session: GuideAccountSession; scope: OnlineState['scope']; blocked: boolean }>()
  const scope = state.scope
  const generation = scope?.dataGeneration
  const protection = session?.closed || blocked || !!state.issue || !state.data || !!auth.pending || auth.accountOpen ||
    update.kind === 'required' || !!update.prompt || update.applying || !!update.cooperating
  const safety = { ...state, pendingWrite: protection, exitGuard: input.guarded,
    block: state.active || state.detail?.status === 'ACTIVE' ? 'workout' as const
      : state.attempt || state.startUnconfirmed ? 'unsaved' as const
      : clear?.session !== session || clear?.scope !== scope ? 'unknown' as const
      : clear.blocked ? 'unsaved' as const : null }
  const safe = !!session && !session.closed && guideAccess(auth, safety)?.reason === null
  const active = run && safe && normal && root && run.session === session && run.tab === tab && run.generation === generation
  if (run && !active) setRun(undefined)
  const hintValid = hint && safe && normal && root && hint.run.session === session && hint.run.tab === tab &&
    hint.run.generation === generation && (hint.returned ? !run : active && run === hint.run)
  if (hint && !hintValid) setHint(undefined)
  const latest = useRef(input)
  useLayoutEffect(() => { latest.current = input })
  // Check durable protection during bootstrap, independently of rendering the real destination.
  useLayoutEffect(() => {
    if (!session || !scope || state.active || state.attempt || state.busy || blocked) return
    let live = true
    void pending().then(value => {
      if (live) setClear({ session, scope, blocked: value })
    }, () => { if (live) setClear(undefined) })
    return () => { live = false }
  }, [session, scope, state.active, state.attempt, state.busy, blocked, pending])

  if (clear && (clear.session !== session || clear.scope !== scope || state.active || state.attempt || state.busy || blocked)) {
    setClear(undefined)
  }
  const cancel = useCallback(() => {
    document.getElementById('root')?.removeAttribute('data-guide-opening')
    opportunity.current?.release?.()
    opportunity.current = null
    click.current?.()
    click.current = null
  }, [])
  const begin = useCallback((account: GuideAccountSession, next: AppTab, initial = false, caller?: HTMLElement) => {
    const guide = next === 'history' ? 'records' : next === 'routines' ? 'routine' : 'home'
    if (next === 'settings' || account.suppressed(guide) || document.hidden) return
    const entry: Entry = { guide, session: account, tab: next, origin: currentEntry(), caller, screen: preparedGuide(guide),
      generation: initial ? undefined : latest.current.state.scope?.dataGeneration, committed: initial }
    opportunity.current = entry
    entry.answer = new Promise(resolve => { entry.release = resolve })
    if (!initial) setTimeout(entry.release!, 250)
    if (initial && document.getElementById('startup-splash')) {
      document.getElementById('root')?.setAttribute('data-guide-opening', '')
    }
    void account.read(guide).then(ok => {
      entry.approved = ok
      entry.release?.()
      if (!ok && initial && opportunity.current === entry) document.getElementById('root')?.removeAttribute('data-guide-opening')
      if (initial) preloadTabs(account)
    })
    if (!entry.screen) void load(account, guide).then(screen => { entry.screen = screen }, () => {})
  }, [])
  useLayoutEffect(() => {
    if (auth.status === 'anonymous') {
      eligibleLogin.current = true
      rejectedOwner.current = null
    }
  }, [auth.status])
  const firstDocument = useRef(true)
  useLayoutEffect(() => {
    if (!session) return
    session.listen()
    const home = latest.current.tab === 'home' && !controller.getSnapshot().accountOpen &&
      (eligibleLogin.current && location.pathname === '/' && !location.search || firstDocument.current && initialHome())
    firstDocument.current = false
    eligibleLogin.current = false
    if (home) begin(session, 'home', true)
    // If auth itself is still valid after a rejected guide request, wait for a new opportunity.
    if (!opportunity.current && rejectedOwner.current !== session.owner) void session.refresh().then(() => preloadTabs(session))
    const marker = (event: StorageEvent) => {
      try {
        if (event.storageArea === localStorage) session.observeMarker(event.key, event.newValue)
      } catch { /* Storage may be disabled while a tab remains open. */ }
    }
    window.addEventListener('storage', marker)
    const hide = () => { cancel(); setRun(undefined) }
    const interrupt = (event: Event) => {
      if (event.type === 'visibilitychange' && !document.hidden) return
      const target = event.target instanceof Element ? event.target : null
      const activation = event.type === 'pointerdown' || event instanceof KeyboardEvent &&
        !event.isComposing && (event.key === 'Enter' || event.key === ' ')
      // Keep the native click and focus behavior. start() already owns the pending decision.
      if (activation && click.current && target?.closest('#root button[data-home-start]:enabled')) return
      const button = target?.closest<HTMLButtonElement>('#root button[data-tab]:not([aria-current]):not([aria-expanded=false])')
      const next = button?.dataset.tab as AppTab | undefined
      if (activation && next && opportunity.current?.tab === next && opportunity.current.origin === currentEntry() &&
        (button?.disabled || event instanceof KeyboardEvent && event.repeat)) return
      cancel()
      if (next && activation && !button?.disabled && next !== latest.current.tab && !latest.current.blocked && !latest.current.state.active &&
        !latest.current.state.attempt && !controller.getSnapshot().pending && !session.closed &&
        !(next === 'history' && latest.current.historyBlocked)) begin(session, next, false, button ?? undefined)
    }
    // Navigation scrolls to the top programmatically. Only actual user gestures interrupt preparation.
    const events = ['keydown', 'pointerdown', 'wheel', 'touchmove', 'popstate', 'offline', 'visibilitychange']
    for (const event of events) window.addEventListener(event, interrupt, true)
    window.addEventListener('pagehide', hide)
    return () => {
      for (const event of events) window.removeEventListener(event, interrupt, true)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('storage', marker)
      cancel()
      if (session.closed) rejectedOwner.current = session.owner
      session.close()
    }
  }, [session, begin, controller, cancel])

  const proof = auth.account.contact?.emailProof?.validUntil
  useLayoutEffect(() => {
    if (!session) return
    // Controller snapshots and the home action guard can change before the next React commit.
    const eligible = () => {
      const account = controller.getSnapshot(), current = snapshot(), pwa = pwaSnapshot()
      const workspace = latest.current
      return !document.hidden && navigator.onLine && account.userId === session.owner &&
        !account.accountOpen && !!scope && current.scope === scope && !retiredWorkoutScope(scope) && !current.issue && !!current.data &&
        pwa.kind !== 'required' && !pwa.prompt && !pwa.applying && !pwa.cooperating &&
        guideAccess(account, { ...current, pendingWrite: workspace.blocked, exitGuard: workspace.guarded || exitGuard(),
          block: null })?.reason === null
    }
    const resume = () => {
      const available = safe && !document.hidden && navigator.onLine && !exitGuard()
      session.allowRecovery(available && rejectedOwner.current !== session.owner, eligible)
    }
    const wake = () => {
      if (!document.hidden && navigator.onLine) {
        rejectedOwner.current = null
        session.wake()
      }
      resume()
    }
    resume()
    window.addEventListener('online', wake)
    window.addEventListener('offline', resume)
    document.addEventListener('visibilitychange', wake)
    return () => {
      session.allowRecovery(false)
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', resume)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [session, safe, exitGuard, controller, snapshot, scope])
  useLayoutEffect(() => { if (proof) session?.wake() }, [session, proof])

  const prepare = (next: AppTab, commit = false) => {
    const entry = opportunity.current
    if (!session || !safe || next === tab || entry && (entry.session !== session ||
      entry.generation !== generation || entry.origin !== currentEntry())) {
      opportunity.current = null
      return
    }
    if (commit && entry && entry.tab !== next) {
      // An earlier tab can publish between the new press and its native click.
      // Carry only this preparation across that specific, verified History write.
      return () => {
        const origin = currentEntry()
        if (opportunity.current === entry && origin?.values?.['app:' + session.owner]?.tab === next) {
          entry.origin = origin
        }
      }
    }
    if (next === 'settings' || next === 'history' && historyBlocked) {
      opportunity.current = null
    } else if (entry?.tab === next) entry.committed = commit
    else if (!commit) begin(session, next)
  }
  // Only a tab whose guide is about to open waits, so a guide just closed on another device stays closed.
  const settle = (next: AppTab) => {
    const entry = opportunity.current
    return entry?.tab === next && entry.screen && entry.session.unseen(entry.guide) ? entry.answer : undefined
  }
  const reveal = useCallback((healthy: boolean) => {
    const entry = opportunity.current
    if (!entry?.committed || entry.tab !== tab) return
    document.getElementById('root')?.removeAttribute('data-guide-opening')
    opportunity.current = null
    if (entry.generation === undefined && entry.origin !== currentEntry()) return
    if (!healthy || !session || entry.session !== session || !generation || !normal || !safe || !root ||
      entry.generation && entry.generation !== generation || !entry.screen ||
      !(entry.approved ?? session.unseen(entry.guide)) || session.suppressed(entry.guide) || obstacle() || exitGuard()) return
    setRun({ session, guide: entry.guide, tab, screen: entry.screen, generation, abort: new AbortController(), caller: entry.caller })
  }, [session, tab, generation, normal, safe, root, exitGuard])
  useLayoutEffect(() => {
    if (tab !== 'home') reveal(true)
    if (!safe || tab !== 'home' || !normal || !root) { click.current?.(); click.current = null }
  }, [tab, reveal, safe, normal, root])
  const record = useCallback((result: GuideResult) => {
    const response = session?.finish(result)
    if (response && run && result.source === 'AUTO') setHint({ run, response, returned: false })
  }, [session, run])
  const settings = useGuideSettings({ account: auth, workout: safety, onIntent: record,
    onResult: result => { if (result.reason === 'failure') record(result) } })
  const open = !!settings.page && safe
  useLayoutEffect(() => { if (open) void session?.refresh() }, [open, session])

  const select = useCallback((choice: Plan | null) => {
    if (choice?.key !== plan.current?.key) { click.current?.(); click.current = null; setCue(undefined) }
    plan.current = choice
    if (choice && session && safe && normal && root && tab === 'home' && !session.suppressed('workout')) {
      void prepareGuide('workout').catch(() => {})
    }
  }, [session, safe, normal, root, tab])
  const start = (routine: Routine, proceed: () => Promise<void>) => {
    const started = performance.now()
    dismiss()
    const chosen = plan.current
    if (click.current || run) return
    if (!session || !safe || !normal || !root || !chosen || !generation ||
      chosen.routine !== routine || obstacle() || exitGuard() || session.suppressed('workout')) { void proceed(); return }
    const origin = currentEntry()
    const valid = () => {
      const current = snapshot(), account = controller.getSnapshot()
      return !session.closed && currentEntry() === origin && plan.current === chosen && latest.current.schedule === schedule &&
        account.status === 'authenticated' && account.userId === session.owner && !account.pending && !account.publicDemoDeviceId &&
        current.scope === scope && !!scope && !retiredWorkoutScope(scope) && current.status === 'ready' && !current.busy &&
        !current.revalidatingScope && current.localReady && !current.attempt && !current.startUnconfirmed &&
        !current.active && !current.routineRefreshes.has(routine.id) && !latest.current.blocked && !exitGuard() &&
        !obstacle() && dateInZone(new Date(), chosen.zone) === chosen.day
    }
    if (!valid()) return
    const release = () => { click.current = null }
    click.current = decideWorkout({
      now: () => performance.now(), started, valid, release, suppressed: () => session.suppressed('workout'),
      read: signal => session.read('workout', signal), module: () => load(session, 'workout'),
      show: screen => {
        setRun({ session, guide: 'workout', tab, screen, generation, abort: new AbortController(), plan: chosen })
      },
      start: () => { void proceed() },
    })
  }
  return {
    ...settings, running: !!active, prepare, settle, homeReady: reveal, plan: select, cue: active ? undefined : cue, start,
    overlay: <>{hintValid && <ReplayHint response={hint.response} returned={hint.returned} dismiss={dismiss} />}
    {active && <GuideRun source="AUTO" guide={run.guide} signal={run.abort.signal} prepared={run.screen} caller={run.caller}
      onIntent={record} onExit={result => {
        if (result.reason === 'failure') record(result)
        setHint(current => current?.run === run ? { ...current, returned: true } : undefined)
        if (run.plan && run.plan.key === plan.current?.key && result.reason !== 'failure' && result.reason !== 'cancel' &&
          dateInZone(new Date(), run.plan.zone) === run.plan.day) setCue(run.plan.key)
        setRun(undefined)
      }} />}</>,
  }
}
