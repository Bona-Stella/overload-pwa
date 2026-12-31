import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { withdrawnWorkoutAccount } from '../features/workout-online/workout-generation.ts'
import { uuid } from '../features/workout-online/validation.ts'

type Entry = { index: number; values: Record<string, unknown>; tabStart?: number }
type Guard = () => boolean | Promise<boolean>
const listeners = new Set<() => void>()
const guards = new Map<Guard, string | undefined>()
const tabKeys = new Set<string>()
let current: Entry | null = null
let currentPath = ''
let pageMotion = { revision: 0, animated: false }
let rollback: { index: number; dialog?: string; scrollTop?: number } | null = null
let checking = false
let requested: Entry | null = null
let requestedFromApp = false
let backRequested = false
let closeOnly = false
const deferredNavigation: (() => void)[] = []
/** A closing dialog leaves the screen history first. */
export const afterDialogClose = (action: () => void) => { if (closeOnly) deferredNavigation.push(action); else action() }
const layers: { id: string; close: () => void; canClose: () => boolean }[] = []
let traversalDialog: { close: () => void } | null = null
function stripRetiredAccount(entry: Entry): Entry {
  const keys = Object.keys(entry.values).filter(key => {
    const owner = key.split(':').find(uuid)
    return owner && withdrawnWorkoutAccount(owner)
  })
  if (!keys.length) return entry
  const values = { ...entry.values }
  for (const key of keys) delete values[key]
  return { ...entry, values }
}
const read = (): Entry => stripRetiredAccount(window.history.state?.overloadNavigation ?? { index: 0, values: {} })
const publish = () => listeners.forEach(listener => listener())
export const screenPathname = () => current ? currentPath : window.location.pathname
const generalChild = /^(exercise-detail:|manufacturer-settings:|records:|record-detail:|routine-plan:|routine-editor:|routine-schedule:|routine-export-preview:|account-devices:|support-licenses$|workout-return$|review-settings$|review-record$)/
// Routine selection has its own Back entry, but the visible list is still the same screen.
const isRoutineSelection = (key: string) => key.startsWith('routine-selection:')

function screenValue(key: string, value: unknown) {
  if (key.startsWith('app:')) {
    const selection = value as { tab: string; settingsView?: string } | null | undefined
    return [selection?.tab ?? 'home', selection?.settingsView ?? 'main']
  }
  if (key.startsWith('records:')) return value ?? (key.includes(':preset:') ? 'plan' : 'summary')
  if (key.startsWith('record-detail:') || key === 'review-record') {
    const route = value as { id: string; summary?: boolean } | null | undefined
    return route ? [route.id, route.summary === true] : null
  }
  if (key.startsWith('exercise-detail:') && value && typeof value === 'object' && 'id' in value) return value.id
  if (key.startsWith('deload-plan:') && value) {
    const route = value as { page: string; routine?: string; routineId?: string }
    return [route.page, route.routine ?? route.routineId]
  }
  return value || null
}

const isWorkoutView = (key: string) => key.startsWith('workout-view:')
const isFinishSummary = (key: string, value: unknown) =>
  key.startsWith('record-detail:') && (value as { summary?: boolean } | null)?.summary === true

function keepsWorkoutScroll(entry: Entry) {
  return Object.entries(entry.values).some(([key, value]) => isWorkoutView(key) && !!value || isFinishSummary(key, value))
}

function traversesWorkoutExerciseDetail(target: Entry | null) {
  if (!target || !current || window.location.pathname !== currentPath || !keepsWorkoutScroll(current)) return false
  const before = current.values, after = target.values
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(key => JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null))
  const [key] = changed
  return changed.length === 1 && key.startsWith('exercise-detail:')
    && ((before[key] ?? after[key]) as { source?: string })?.source === 'workout'
    && (!before[key] || !after[key])
}

function activate(next: Entry, animate = true) {
  const path = window.location.pathname
  const previousEntry = current!
  const previous = previousEntry.values
  const keys = [...new Set([...Object.keys(previous), ...Object.keys(next.values)])]
  const changed = path !== currentPath || keys.some(key =>
    (generalChild.test(key) || isWorkoutView(key) || key.startsWith('deload-plan:') || key.startsWith('deload-detail:') || key.startsWith('app:') || tabKeys.has(key)) &&
    JSON.stringify(screenValue(key, previous[key])) !== JSON.stringify(screenValue(key, next.values[key]))) || (() => {
      const before = previous['auth-entry'] as { visit?: string; revision?: number; screen?: string } | undefined
      const after = next.values['auth-entry'] as typeof before
      return !!before && !!after && before.visit === after.visit && before.revision === after.revision && before.screen !== after.screen
    })()
  const changedNotice = keys.some(key => key.startsWith('app:') &&
    (previous[key] as { noticeId?: string } | null)?.noticeId !== (next.values[key] as { noticeId?: string } | null)?.noticeId)
  const keepsScroll = keepsWorkoutScroll(next)
  if (changed || changedNotice) pageMotion = {
    revision: pageMotion.revision + 1,
    animated: animate && !keepsScroll && !keepsWorkoutScroll(previousEntry),
  }
  current = next
  currentPath = path
  if (changed && !keepsScroll) window.scrollTo({ top: 0, behavior: 'instant' })
}

function setScrollRestoration(entry: Entry) {
  // The browser can restore a stored offset after popstate while an exit guard is still pending.
  window.history.scrollRestoration = keepsWorkoutScroll(entry) ? 'auto' : 'manual'
}

function write(values: Entry['values'], replace: boolean, url?: string, tabRoot = false) {
  const index = current!.index + (replace ? 0 : 1)
  const next = { index, values, tabStart: tabRoot ? index : current!.tabStart }
  window.history[replace ? 'replaceState' : 'pushState']({ ...window.history.state, overloadNavigation: next }, '', url)
  setScrollRestoration(next)
  activate(next)
  publish()
}

export function discardRetiredAccountNavigation() {
  initialize()
  afterDialogClose(() => {
    if (!checking && !rollback && current) {
      const entry = stripRetiredAccount(current)
      if (entry !== current) write(entry.values, true)
    }
  })
}

export function navigateBack(fallback: () => void, distance = 1) {
  traverseToParent(distance, fallback)
}

export function navigateToCurrentTabRoot(fallback: () => void) {
  initialize()
  const start = current!.tabStart ?? 0
  traverseToParent(current!.index - start, fallback)
}

function traverseToParent(distance: number, fallback: () => void) {
  initialize()
  if (closeOnly) { deferredNavigation.push(() => traverseToParent(distance, fallback)); return }
  if (backRequested || checking || rollback) return
  if (!distance || current!.index < distance) { fallback(); return }
  backRequested = true
  window.history.go(-distance)
}

export function observeNavigation(listener: () => void) {
  initialize()
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** A tab was chosen before the previous destination opened. The earlier choice must not replace it. */
export function supersedePendingDestination() {
  initialize()
  publish()
}

/** The visual effect observes publication in the same React batch as the screen state. */
export function usePageMotion() {
  const [motion, setMotion] = useState(pageMotion)
  useLayoutEffect(() => observeNavigation(() => setMotion(pageMotion)), [])
  return motion
}

export function changeScreenPath(url: string, replace = false) {
  initialize()
  afterDialogClose(() => {
    if (!checking && !rollback) write(current!.values, replace, url)
  })
}

/** Reset the destination's children while preserving the entry the user is leaving. */
export function navigateTabRoot(key: string, value: unknown, children: Record<string, unknown> = {}, url?: string, replace = false) {
  initialize()
  tabKeys.add(key)
  afterDialogClose(() => {
    if (checking || rollback) return
    const values = { ...current!.values }
    for (const name of Object.keys(values)) {
      if (generalChild.test(name) || isRoutineSelection(name) || isWorkoutView(name) || name === '__dialog') delete values[name]
    }
    Object.assign(values, children)
    values[key] = value
    if (replace && url === undefined && JSON.stringify(values) === JSON.stringify(current!.values)) return
    write(values, replace, url, true)
  })
}

async function settleTraversal() {
  checking = true
  const scrollTop = keepsWorkoutScroll(current!) ? undefined : window.scrollY
  try {
    let allowed = true
    const accepted = new Set<Guard>()
    let target: Entry | null
    // The latest destination wins while a draft is being checked.
    do {
      target = requested
      // The same workout editor and its drafts stay mounted under its read-only detail.
      if (traversesWorkoutExerciseDetail(target)) break
      for (const [guard, key] of [...guards]) {
        if (accepted.has(guard) || !guards.has(guard)) continue
        if (key && JSON.stringify(current!.values[key]) === JSON.stringify(target?.values[key])) continue
        try { allowed = await guard() } catch { allowed = false }
        if (!allowed) break
        accepted.add(guard)
      }
    } while (allowed && target !== requested)
    const next = requested
    const animate = requestedFromApp
    requested = null
    if (!next) return
    if (!allowed) {
      const delta = current!.index - next.index
      if (delta) { rollback = { index: current!.index, scrollTop }; window.history.go(delta) }
      return
    }
    activate(next, animate)
    const layer = layers.at(-1)
    if (layer && next.values.__dialog !== layer.id) layer.close()
    checking = false
    publish()
  } finally { checking = false }
}

// A transient surface owns one Back entry. Its child dialogs dismiss in memory.
// Returning to the very same host entry needs no account rehydration or tab publication.
export const TransientSurface = createContext(false)
let surface: { index: number; id: string; back?: () => boolean } | undefined

export function useTransientSurface(id: string, back: () => boolean, fail: () => void) {
  useEffect(() => {
    let disposed = false
    initialize()
    queueMicrotask(() => {
      if (disposed) return
      if (surface?.back) return fail()
      try {
        if (!surface) window.history.pushState({ ...window.history.state, transientSurface: id }, '')
        surface = { index: current!.index, id, back }
      } catch { fail() }
    })
    return () => {
      disposed = true
      if (surface?.id !== id) return
      if (window.history.state?.transientSurface === id) {
        surface.back = undefined
        window.history.back()
      } else surface = undefined
    }
  }, [id, back, fail])
}

function initialize() {
  if (current || typeof window === 'undefined') return
  current = read()
  currentPath = window.location.pathname
  window.history.replaceState({ ...window.history.state, overloadNavigation: current }, '')
  setScrollRestoration(current)
  // A reload or Forward can land on an entry whose in-memory surface has gone away.
  // Return to its host without replaying it or leaving a duplicate Back stop.
  if (window.history.state?.transientSurface) window.history.back()
  window.addEventListener('popstate', () => {
    if (!surface && window.history.state?.transientSurface) {
      window.history.back()
      return
    }
    if (surface) {
      const active = surface
      surface = undefined
      const entry = window.history.state
      if (entry?.overloadNavigation?.index === active.index && !entry.transientSurface) {
        if (active.back?.()) {
          surface = active
          window.history.pushState({ ...entry, transientSurface: active.id }, '')
        }
        return
      }
    }
    const next = read(), previous = current!
    if (window.history.state?.overloadNavigation && next !== window.history.state.overloadNavigation) {
      window.history.replaceState({ ...window.history.state, overloadNavigation: next }, '')
    }
    const fromApp = backRequested
    backRequested = false
    setScrollRestoration(next)
    if (rollback) {
      if (next.index === rollback.index) {
        const { dialog, scrollTop } = rollback
        rollback = null
        if (scrollTop !== undefined && window.scrollY !== scrollTop) window.scrollTo({ top: scrollTop, behavior: 'instant' })
        // A request can settle and close its dialog while Forward restores its entry.
        if (dialog && !layers.some(layer => layer.id === dialog)) {
          closeOnly = true
          window.history.back()
        }
        return
      }
      window.history.go(rollback.index - next.index)
      return
    }
    if (closeOnly) {
      closeOnly = false
      activate(next, false)
      for (const action of deferredNavigation.splice(0)) action()
      publish()
      return
    }
    if (checking && traversalDialog) {
      requested = next
      requestedFromApp = fromApp
      traversalDialog.close()
      return
    }
    const layer = layers.at(-1)
    if (layer && previous.values.__dialog === layer.id && next.values.__dialog !== layer.id && next.index === previous.index - 1) {
      if (!layer.canClose()) {
        rollback = { index: previous.index, dialog: layer.id }
        window.history.forward()
      } else {
        activate(next, false)
        layer.close()
        publish()
      }
      return
    }
    requested = next
    requestedFromApp = fromApp
    if (!checking) void settleTraversal()
  })
}

/** Browser-native history; only navigation context belongs here, never workout facts. */
export function useScreenHistory<T>(key: string, initial: T): [T, (next: T | ((value: T) => T), replace?: boolean | 'dialog') => void] {
  const initialJson = JSON.stringify(initial)
  const fallback = useMemo(() => JSON.parse(initialJson) as T, [initialJson])
  const fromEntry = useCallback((entry: Entry) => Object.hasOwn(entry.values, key) ? entry.values[key] as T : fallback, [key, fallback])
  const [stored, setStored] = useState(() => ({ key, value: typeof window === 'undefined' ? fallback : fromEntry(current ?? read()) }))
  const value = stored.key === key ? stored.value : typeof window === 'undefined' ? fallback : fromEntry(current ?? read())
  useLayoutEffect(() => {
    initialize()
    const update = () => setStored({ key, value: fromEntry(current!) })
    listeners.add(update); update()
    return () => { listeners.delete(update) }
  }, [key, fromEntry])
  const change = useCallback((next: T | ((value: T) => T), replace: boolean | 'dialog' = false) => {
    initialize()
    afterDialogClose(() => {
      if (checking || rollback) return
      const old = fromEntry(current!)
      const result = typeof next === 'function' ? (next as (value: T) => T)(old) : next
      if (JSON.stringify(result) === JSON.stringify(old)) return
      const values = { ...current!.values, [key]: result }
      delete values.__dialog
      write(values, replace === 'dialog' ? !!current!.values.__dialog : replace)
    })
  }, [key, fromEntry])
  return [value, change]
}

export function useNavigationGuard(guard: Guard, key?: string) {
  // A parent can begin a prepared History traversal in its layout effect.
  // Publish the guard for the committed screen before that traversal starts.
  useLayoutEffect(() => { guards.set(guard, key); return () => { guards.delete(guard) } }, [guard, key])
}

export function useDialogHistory(id: string, close: () => void, canClose: () => boolean, duringTraversal = false, onDismissed?: () => void) {
  const transient = useContext(TransientSurface)
  useEffect(() => {
    if (transient) return () => onDismissed?.()
    let cancelled = false, pushedIndex: number | null = null
    const layer = { id, close, canClose }
    void Promise.resolve().then(() => {
      if (cancelled) return
      initialize()
      afterDialogClose(() => {
        if (cancelled || rollback) return
        if (checking) {
          // A traversal guard still owns the pending destination. Do not rewrite browser history.
          if (duringTraversal) traversalDialog = layer
          return
        }
        layers.push(layer)
        current = { ...current!, index: current!.index + 1, values: { ...current!.values, __dialog: id } }
        window.history.pushState({ ...window.history.state, overloadNavigation: current }, '')
        pushedIndex = current.index
      })
    })
    return () => {
      cancelled = true
      if (traversalDialog === layer) traversalDialog = null
      const index = layers.indexOf(layer); if (index >= 0) layers.splice(index,1)
      if (rollback?.dialog === id) {
        if (onDismissed) deferredNavigation.push(onDismissed)
      } else if (pushedIndex !== null && read().index === pushedIndex && read().values.__dialog === id) {
        if (onDismissed) deferredNavigation.push(onDismissed)
        closeOnly = true
        window.history.back()
      } else onDismissed?.()
    }
  }, [id, close, canClose, duringTraversal, onDismissed, transient])
}
