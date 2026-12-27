import { StrictMode, useState, useEffect, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import '../../../src/index.css'
import '../../../src/App.css'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { navigateTabRoot } from '../../../src/app/navigation.ts'
import { SettingsMain } from '../../../src/features/settings/SettingsMain.tsx'
import { useGuideSettings } from '../../../src/features/settings/useGuideSettings.tsx'
import { prepareGuide } from '../../../src/features/guides/guide-run.ts'
import type { ExampleProps, GuideKind, GuideResult } from '../../../src/features/guides/guide-run.ts'
import { guideStateAfter } from '../../../src/features/guides/manual-guide.ts'
import type { GuideAccount, GuideSafety, GuideState } from '../../../src/features/guides/manual-guide.ts'

const host = '00000000-1111-4000-8000-123456789abc'
const ignore = () => {}
const settings = (userId: string) => navigateTabRoot('app:' + userId, { userId, tab: 'settings', settingsView: 'main' }, {}, '/', true)
if (!history.state?.overloadNavigation?.values?.['app:' + host]) settings(host)

const states: Record<string, GuideState> = {}
const results: GuideResult[] = []
const loads: GuideKind[] = []
let release: (() => void) | undefined
let fault = ''
async function prepare(kind: GuideKind) {
  loads.push(kind)
  const next = fault
  fault = ''
  if (next === 'delay') await new Promise<void>(resolve => { release = resolve })
  if (next === 'module') throw Error('Fixture module failure')
  const Screen = await prepareGuide(kind)
  if (next !== 'render' && next !== 'target') return Screen
  return function Fault(props: ExampleProps) {
    const [broken, setBroken] = useState(false)
    useEffect(() => {
      const id = setTimeout(() => setBroken(true), 450)
      return () => clearTimeout(id)
    }, [])
    if (broken && next === 'render') throw Error('Fixture render failure')
    return <>
      {broken && <style>{'[data-example] [class*="setupActions"] { display: none !important }'}</style>}
      <Screen {...props} />
    </>
  }
}

export function Review() {
  const [mode, change] = useState('ready')
  const [account, choose] = useState('free')
  const [generation, bump] = useState(1)
  const [enabled, enable] = useState(true)
  const [estimate, setEstimate] = useState(false)
  const userId = account === 'other' ? host.replace('1111', '2222') : host
  const auth: GuideAccount = {
    status: account === 'anonymous' ? 'anonymous' : account === 'expired' ? 'unavailable' : 'authenticated',
    userId, pending: mode === 'logout' ? 'logout' : null,
    publicDemoDeviceId: account === 'demo' ? 'review-device' : undefined,
  }
  const scope = { userId, dataGeneration: String(generation) }
  const workout: GuideSafety = {
    scope, status: mode === 'restore' ? 'loading' : 'ready',
    busy: ['finish', 'save'].includes(mode), localReady: mode !== 'copy', revalidatingScope: mode === 'handoff',
    active: mode === 'active' || mode === 'deload' ? { status: 'ACTIVE' } : null,
    detail: mode === 'detail' ? { status: 'ACTIVE' } : null,
    attempt: mode === 'retry' ? scope : null, startUnconfirmed: mode === 'start',
    exitGuard: mode === 'guard', pendingWrite: mode === 'correction',
    block: mode === 'unsent' ? 'unsaved' : mode === 'unknown' ? 'unknown' : null,
  }
  const { row, page } = useGuideSettings({ account: auth, workout, prepare, onResult(result) {
    const key = userId + ':' + result.guide
    states[key] = guideStateAfter(states[key] ?? 'UNSEEN', result)
    results.push(result)
  } })
  useEffect(() => {
    const control = (command: string) => {
      if (command === 'resolve') { release?.(); release = undefined }
      else if (['delay', 'module', 'render', 'target'].includes(command)) fault = command
      else if (command === 'generation') bump(value => value + 1)
      else if (command === 'leave') enable(false)
      else if (command === 'return') { settings(userId); enable(true) }
      else if (['free', 'plus', 'developer', 'other', 'demo', 'anonymous', 'expired'].includes(command)) {
        choose(command)
      } else change(command)
    }
    Object.assign(window, { guideReview: { control, states, results, loads } })
    const keys = (e: KeyboardEvent) => {
      if (!e.altKey) return
      const actions: Record<string, string> = { KeyP: mode === 'ready' ? 'active' : 'ready', KeyD: 'delay',
        KeyR: 'resolve', KeyF: 'module', KeyE: 'render', KeyT: 'target', KeyL: enabled ? 'leave' : 'return' }
      if (actions[e.code]) { e.preventDefault(); control(actions[e.code]) }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [enabled, mode, userId])

  const showingList = !!page && enabled
  useLayoutEffect(() => {
    if (!showingList && document.activeElement === document.body) {
      const screen = document.querySelector<HTMLElement>('#root main, #root > p')
      if (screen) {
        screen.tabIndex = -1
        screen.focus({ preventScroll: true })
      }
    }
  }, [showingList, account])
  if (auth.status !== 'authenticated') return <p>검수용 비로그인 상태</p>
  const demo = !!auth.publicDemoDeviceId
  return <AppShell authenticated tab="settings" focused={showingList} onNavigate={ignore}>
    <SettingsMain review account={{ email: 'review@example.invalid', loginMethod: 'email', deviceCount: 1 }}
      publicDemo={demo} tier={demo || account === 'developer' ? 'TEST' : account === 'plus' ? 'PLUS' : 'FREE'}
      hidden={showingList} guideRow={enabled && row}
      reviewEstimate={{ value: estimate, onChange: setEstimate }} onAccount={ignore} onRest={ignore}
      onRestAlerts={ignore} onCatalog={ignore} onManufacturers={ignore} onDeload={ignore}
      onRoutineImport={ignore} onRoutineExport={ignore} onNotices={ignore} onSupport={ignore}
      onTerms={ignore} onPrivacy={ignore} onWorkoutReset={ignore} onWithdraw={ignore} onLogout={ignore} onReload={ignore} />
    {enabled && page}
  </AppShell>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Review /></StrictMode>)
