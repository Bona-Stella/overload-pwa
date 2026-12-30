import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { navigateBack, useScreenHistory } from '../../app/navigation.ts'
import type { AppTab } from '../../app/types.ts'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { useAuth } from '../auth/context.ts'
import type { LocalWorkout } from '../workout-local/types.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { OnlineState } from '../workout-online/controller.ts'
import type { CardioActivity, Routine, Session } from '../workout-online/types.ts'
import { startTrial, trialResult } from './demo-workout.ts'
import type { Trial } from './demo-workout.ts'

type Current = { deviceId: string; trial: Trial; workout: LocalWorkout | null; result: Session | null }
type Source = { data: NonNullable<OnlineState['data']>; activities: CardioActivity[] }
const balanced = { textWrap: 'balance' } as const

/**
 * The trial workout of the public demo. It exists only here, so it ends with this login, a reload or its result screen.
 * A connection loss does not touch it. The daily renewal of the sample closes the login, and the trial goes with it.
 */
export function useDemoWorkout({ api, tab, data, activities, onNavigate, onCancelled }: {
  api: Pick<WorkoutApi, 'combinationMemo'>; tab: AppTab; data: OnlineState['data']; activities: CardioActivity[]
  onNavigate?: (tab: AppTab, replace?: boolean) => Promise<boolean>; onCancelled: () => void
}) {
  const { state: auth, controller: authentication } = useAuth()
  const deviceId = auth.publicDemoDeviceId
  const [current, setCurrent] = useState<Current | null>(null)
  const [source, setSource] = useState<Source | null>(null)
  const [view, setView] = useScreenHistory<'workout' | 'result' | null>('workout-view:demo:' + auth.userId, null)
  const [entered, setEntered] = useState(0)
  const [confirm, confirmation] = useConfirmation()
  if (current && (current.deviceId !== deviceId || current.result && view === null)) setCurrent(null)
  // The workout keeps the catalog it was started with while the app has no connection.
  if (deviceId && data && (data !== source?.data || activities.length > 0 && activities !== source.activities)) {
    setSource({ data, activities: activities.length ? activities : source?.activities ?? [] })
  }
  const result = current?.result ?? null
  const running = current && !result ? current.trial.server : null
  const open = view !== null && !!current?.workout

  /** Checked for every entry, because the screen can notice the limit late after the device was asleep. */
  const withinTime = () => {
    const { publicDemoDeviceId, demoDeadline } = authentication.getSnapshot()
    return publicDemoDeviceId === deviceId && (!demoDeadline || Date.now() < demoDeadline)
  }
  const isRunning = !!running
  useEffect(() => {
    authentication.setDemoWorkout(isRunning)
    return () => authentication.setDemoWorkout(false)
  }, [authentication, isRunning])
  // The dialog that finished or cancelled the workout leaves the screen history first. These changes wait for it.
  const stale = !!deviceId && view !== null && (!current || view === 'result' && !result)
  useEffect(() => {
    if (!stale) return
    setView(null, true)
    if (tab !== 'home') void onNavigate?.('home', true)
  }, [onNavigate, setView, stale, tab])
  const finished = view === 'workout' && !!result
  useEffect(() => { if (finished) setView('result', true) }, [finished, setView])
  useLayoutEffect(() => { if (entered) window.scrollTo({ top: 0, behavior: 'instant' }) }, [entered])
  const resultOpen = open && !!result
  useLayoutEffect(() => {
    if (!resultOpen) return
    const top = () => window.scrollTo({ top: 0, behavior: 'instant' })
    top()
    // Leaving the finish dialog restores the scroll position of the workout.
    const frame = requestAnimationFrame(top)
    return () => cancelAnimationFrame(frame)
  }, [resultOpen, view])

  const onWorkoutChange = useCallback((workout: LocalWorkout) => setCurrent(value =>
    !value || value.result || value.trial.server.id !== workout.sessionId ? value
      : { ...value, workout, result: workout.finish ? trialResult(value.trial.server, workout) : null }), [])
  const resume = () => { setView('workout'); setEntered(value => value + 1) }
  return {
    running, workout: current?.workout ?? null, result, trial: current?.trial ?? null, open, source, confirmation, onWorkoutChange, resume,
    confirmStart: () => confirm({ title: '체험 운동을 시작할까요?', confirmLabel: '확인', description: <>
      <p style={balanced}>실제 운동과 동일한 방식으로 운동을 진행할 수 있어요.</p>
      <p style={balanced}>체험 중 입력한 내용은 저장되지 않으며, 새로고침하거나 앱을 종료하면 진행 내용이 사라져요.</p></> }),
    /** Does nothing once the time limit of this login has passed. Home then shows why. */
    start: (routine: Routine) => {
      if (!withinTime() || !deviceId || running) return
      const trial = startTrial(routine, deviceId, api, () => {
        setCurrent(value => value?.trial === trial ? null : value)
        onCancelled()
      }, withinTime)
      setCurrent({ deviceId, trial, workout: null, result: null })
      resume()
    },
    close: () => navigateBack(() => setView(null, true)),
  }
}
