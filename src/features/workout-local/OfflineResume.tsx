import { SearchExerciseDetails } from '../../components/SearchExerciseDetails.tsx'
import { cachedWorkoutSettings } from '../workout-online/workout-settings.ts'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { navigateBack, useScreenHistory } from '../../app/navigation.ts'
import { useAuth } from '../auth/context.ts'
import { WorkoutApi } from '../workout-online/api.ts'
import { CombinationMemoProvider } from '../workout-online/CombinationMemo.tsx'
import { CombinationMemoSession } from '../workout-online/combination-memo-session.ts'
import type { ExitGuardRegistration } from './types.ts'
import type { OfflineSource } from './offline-access.ts'
import { OFFLINE_FENCE } from './offline-access.ts'
import { offlineAccess } from './offline.ts'
import { LocalWorkoutScreen } from './LocalWorkoutScreen.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { StatusNotice } from '../../components/ui.tsx'
import { recordDiagnostic } from '../../diagnostics/client.ts'

export function OfflineResume({ onExitGuard, onActiveChange, onReconnect }: { onExitGuard: ExitGuardRegistration; onActiveChange: (active: boolean | null) => void; onReconnect: () => void }) {
  const { state, controller } = useAuth()
  const [source, setSource] = useState<OfflineSource | null>()
  const [selected, setSelected] = useScreenHistory<string | null>('workout-view:' + source?.permit.userId + ':' + source?.permit.dataGeneration, null)
  const opened = useRef<string | null>(null)
  const [issue, setIssue] = useState(false)
  const [api] = useState(() => new WorkoutApi(controller))
  const choice = useRef(false)
  const exitGuard = useRef<(() => Promise<boolean>) | null>(null)
  const registerExit = useCallback<ExitGuardRegistration>(guard => { exitGuard.current = guard; onExitGuard(guard) }, [onExitGuard])
  const eligible = state.status === 'unavailable' && !!state.offlineNetworkFailure && !state.localWorkoutUserId
  const sessionId = source?.permit.sessionId
  const chosen = eligible && !!sessionId && selected === sessionId
  const readingSource = source === undefined
  useEffect(() => {
    if (!eligible || !sessionId || opened.current === sessionId) return
    opened.current = sessionId
    if (selected !== sessionId) setSelected(sessionId)
  }, [eligible, sessionId, selected, setSelected])
  useLayoutEffect(() => { choice.current = chosen }, [chosen])
  useLayoutEffect(() => {
    const checking = readingSource || !!sessionId && !chosen && opened.current !== sessionId
    onActiveChange(checking ? null : chosen)
    return () => onActiveChange(null)
  }, [readingSource, sessionId, chosen, onActiveChange])
  useEffect(() => {
    let current = true
    let sequence = 0
    const load = () => {
      const lookup = ++sequence
      void offlineAccess.source().then(value => {
        if (!current || lookup !== sequence) return
        setIssue(false)
        setSource(value)
        if (!value) choice.current = false
      }).catch(error => {
        if (current && lookup === sequence) {
          recordDiagnostic('client.storage.failed', 'workout', 'RESTORE', undefined, error)
          setIssue(true)
          setSource(null)
          choice.current = false
        }
      })
    }
    const changed = (event: StorageEvent) => { if (event.key === OFFLINE_FENCE || event.key === null) load() }
    const visible = () => { if (document.visibilityState === 'visible') load() }
    load(); window.addEventListener('storage', changed)
    document.addEventListener('visibilitychange', visible)
    return () => { current = false; choice.current = false; window.removeEventListener('storage', changed); document.removeEventListener('visibilitychange', visible) }
  }, [])
  const memoSession = useMemo(() => {
    if (!source) return null
    const allowed = () => {
      const a = controller.getSnapshot()
      return offlineAccess.matches(source.permit) && a.status === 'unavailable' && !!a.offlineNetworkFailure
        && a.pending !== 'logout' && !a.localWorkoutUserId
    }
    return new CombinationMemoSession(source.permit, api, allowed, () => false, () => {})
  }, [api, controller, source])
  if (!eligible) return null
  const authorized = () => {
    const a = controller.getSnapshot()
    return choice.current && !!source && offlineAccess.matches(source.permit) && a.status === 'unavailable' && !!a.offlineNetworkFailure && a.pending === null && !a.localWorkoutUserId
  }
  return <section className="stack" aria-label="오프라인 운동 이어가기">
    {issue && <StatusNotice error>이 기기의 운동을 불러오지 못했습니다. 연결 상태를 확인해 주세요.</StatusNotice>}
    {chosen && source && <CombinationMemoProvider session={memoSession} online={false}><SearchExerciseDetails userId={source.permit.userId} workout><LocalWorkoutScreen key={source.permit.sessionId + ':' + source.permit.writerEpoch} server={source.server} settings={cachedWorkoutSettings(source.workout) ?? undefined} definitions={[]} authorized={authorized} localOnly offlineRestart onExitGuard={registerExit}
      onHome={() => navigateBack(() => { void (async () => (await memoSession?.flushLocal()) !== false && await (exitGuard.current?.() ?? Promise.resolve(true)))().then(saved => { if (saved) setSelected(null, true) }) })}
      accountIssue={state.issue?.message} onReconnect={onReconnect} sync={{ api, online: () => false }} /></SearchExerciseDetails></CombinationMemoProvider>}
    {readingSource && <LoadingSkeleton layout="workout" label="이 기기에 저장된 운동을 확인하는 중입니다." />}
  </section>
}
