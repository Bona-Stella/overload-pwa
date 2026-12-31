import { readWithDeadline } from '../../app/read-deadline.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { WorkoutTransport } from './api.ts'
import type { Scope } from './types.ts'
import type { ScheduleCommand } from './preset-schedule.ts'
import type { LiveSchedule } from '../statistics/weekly-schedule.ts'
import { WeeklyScheduleApi, scheduleIssue } from '../statistics/weekly-schedule.ts'
import { initializeAnalysisTimeZone, readHomeAnalysis, readHomeProtection } from '../statistics/deload-home.ts'
import type { HomeAnalysis, HomeProtection } from '../statistics/deload-home.ts'
import type { Current, Period } from '../deload/api.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
type Snapshot = {
  owner: string
  request: string
  schedule?: LiveSchedule
  scheduleRequest?: string
  protection?: HomeProtection
  period?: Current['period']
  // Routine writes do not change the performed sessions verified by the last read.
  periodReadVersion?: string
  issue?: string
  scheduleVerified: boolean
}
type TimeZoneAttempt = { abort: AbortController; result: Promise<HomeAnalysis>; settled: boolean }

export function useTrainingSchedule(transport: WorkoutTransport, scope: Scope | null, revision: string, onInvalid: (error: unknown) => void,
  enabled = true, accountOpen = false, autoTimeZone = true) {
  const [api] = useState(() => new WeeklyScheduleApi(transport))
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [analysis, setAnalysis] = useState<{ owner: string; request: string; value?: HomeAnalysis } | null>(null)
  const [reload, setReload] = useState(0)
  const [saving, setSaving] = useState<{ owner: string; abort: AbortController; type: ScheduleCommand['type'] } | null>(null)
  const [writeIssue, setWriteIssue] = useState<{ owner: string; text: string; tone: 'error' | 'warning' } | null>(null)
  const readFlight = useRef<AbortController | null>(null)
  const periodPublication = useRef(0)
  const writeFlight = useRef<AbortController | null>(null)
  const timeZoneAttempt = useRef<TimeZoneAttempt | null>(null)
  const refresh = useCallback(() => setReload(value => value + 1), [])
  const recheckTimeZone = useCallback(() => {
    if (timeZoneAttempt.current?.settled) timeZoneAttempt.current = null
    refresh()
  }, [refresh])
  const userId = scope?.userId, dataGeneration = scope?.dataGeneration
  const owner = userId && dataGeneration !== undefined ? userId + ':' + dataGeneration : null
  const request = [owner, revision, reload].join('|')
  const current = owner && snapshot?.owner === owner ? snapshot : null
  const loading = !!owner && current?.request !== request
  const schedulePending = loading && current?.scheduleRequest !== request
  const analysisPending = !!owner && analysis?.request !== request
  const busy = !!owner && saving?.owner === owner && !saving.abort.signal.aborted

  useEffect(() => () => {
    writeFlight.current?.abort()
    writeFlight.current = null
  }, [owner])
  useEffect(() => () => {
    timeZoneAttempt.current?.abort.abort()
    timeZoneAttempt.current = null
  }, [owner, enabled, autoTimeZone])
  useEffect(() => {
    if (!enabled || !owner || !userId || dataGeneration === undefined || busy) return
    const abort = new AbortController()
    readFlight.current = abort
    const publication = periodPublication.current
    const scope = { userId, dataGeneration }
    const scheduleRead = readWithDeadline(abort.signal, signal => api.read(scope, signal))
    void scheduleRead.then(schedule => {
      if (abort.signal.aborted) return
      setSnapshot(previous => previous?.owner === owner ? { ...previous, schedule, scheduleRequest: request }
        : { owner, request: '', schedule, scheduleRequest: request, scheduleVerified: false })
    }, () => {})
    void readWithDeadline(abort.signal, signal => readHomeAnalysis(transport, scope, signal)).then(async value => {
      if (autoTimeZone && value.timeZone === null) {
        const schedule = await scheduleRead.catch(() => undefined)
        if (abort.signal.aborted) return
        if (schedule) {
          if (!timeZoneAttempt.current) {
            const writeAbort = new AbortController()
            const attempt: TimeZoneAttempt = { abort: writeAbort, settled: false,
              result: initializeAnalysisTimeZone(transport, scope, value, schedule.timeZone, writeAbort.signal)
                .finally(() => { attempt.settled = true }) }
            timeZoneAttempt.current = attempt
          }
          try {
            const resolved = await timeZoneAttempt.current.result
            if (BigInt(resolved.version) > BigInt(value.version)) value = resolved
          } catch (error) {
            if (boundaryError(error) || readAccessDenied(error) || (error as { code?: string })?.code === 'REQUEST_SUPERSEDED') throw error
          }
        }
      }
      if (!abort.signal.aborted) setAnalysis({ owner, request, value })
    }).catch(error => {
      if (abort.signal.aborted || error?.code === 'REQUEST_SUPERSEDED') return
      if (boundaryError(error)) onInvalid(error)
      setAnalysis(previous => ({ owner, request, value: !readAccessDenied(error) && previous?.owner === owner ? previous.value : undefined }))
    })
    void Promise.allSettled([scheduleRead, readWithDeadline(abort.signal, signal => readHomeProtection(transport, scope, signal))]).then(([schedule, protection]) => {
      if (abort.signal.aborted) return
      for (const result of [schedule, protection]) {
        if (result.status !== 'rejected') continue
        if (result.reason?.code === 'REQUEST_SUPERSEDED') return
        if (boundaryError(result.reason)) { onInvalid(result.reason); return }
      }
      setSnapshot(previous => {
        const prior = previous?.owner === owner ? previous : undefined
        const received = protection.status === 'fulfilled' ? protection.value.period : undefined
        const superseded = publication !== periodPublication.current && !!prior &&
          (received ? received.id === prior.period?.id && BigInt(received.version) < BigInt(prior.period.version)
            : protection.status === 'fulfilled' || !readAccessDenied(protection.reason))
        const sameVersion = received && received.id === prior?.period?.id && received.version === prior.period.version
        const issue = schedule.status === 'rejected' ? '일정을 불러오지 못했어요.' : !superseded && protection.status === 'rejected'
          ? '디로딩 상태를 확인하지 못했어요. 다시 조회해 주세요.' : undefined
        return {
          owner, request, issue,
          scheduleVerified: schedule.status === 'fulfilled',
          schedule: schedule.status === 'fulfilled' ? schedule.value : !readAccessDenied(schedule.reason) ? prior?.schedule : undefined,
          protection: superseded ? prior.protection : protection.status === 'fulfilled' ? protection.value.status : undefined,
          period: superseded ? prior.period : protection.status === 'fulfilled' ? received : !readAccessDenied(protection.reason) ? prior?.period : undefined,
          periodReadVersion: superseded || sameVersion ? prior?.periodReadVersion : received?.version,
        }
      })
    })
    return () => abort.abort()
  // Account exit rotates the auth controller's read generation, even when the workout scope is unchanged.
  }, [owner, userId, dataGeneration, request, api, transport, onInvalid, busy, enabled, accountOpen, autoTimeZone])

  // Returning to the app can cross a server-side rotation or deload boundary.
  useEffect(() => {
    let frame = 0
    const resume = () => {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = 0; recheckTimeZone() })
    }
    const visible = () => { if (document.visibilityState === 'visible') resume() }
    // The first load also reports 'pageshow', often after the first reads have started.
    const restore = (event: PageTransitionEvent) => { if (event.persisted) resume() }
    window.addEventListener('pageshow', restore)
    document.addEventListener('visibilitychange', visible)
    if (autoTimeZone) window.addEventListener('online', resume)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pageshow', restore)
      document.removeEventListener('visibilitychange', visible)
      if (autoTimeZone) window.removeEventListener('online', resume)
    }
  }, [autoTimeZone, recheckTimeZone])

  const canWrite = enabled && !!current?.schedule && current.scheduleVerified && !loading && current.protection === null && !busy
  const completionRestDay = current?.period?.returnedToGeneral === true
  function publishPeriod(period: Period, refreshRelated = true) {
    if (period.userId + ':' + period.dataGeneration !== owner) return
    periodPublication.current++
    if (refreshRelated) readFlight.current?.abort()
    const returned = period.status === 'CANCELLED' ? null : { ...period, status: period.status }
    setSnapshot(previous => {
      if (previous?.owner !== owner) return previous
      if (!refreshRelated && (previous.period?.id !== period.id || BigInt(previous.period.version) > BigInt(period.version))) return previous
      return { ...previous, period: returned, protection: period.status === 'CANCELLED' || period.returnedToGeneral ? null : period.status }
    })
    if (refreshRelated) refresh()
  }
  function publishAnalysis(value: HomeAnalysis) {
    if (value.userId + ':' + value.dataGeneration !== owner) return
    readFlight.current?.abort()
    setAnalysis({ owner, request, value })
    refresh()
  }
  async function write(command: ScheduleCommand, base = current?.schedule) {
    if (!scope || !owner || !canWrite || !base || writeFlight.current) return null
    const abort = new AbortController()
    writeFlight.current = abort
    readFlight.current?.abort()
    setSaving({ owner, abort, type: command.type })
    try {
      const saved = await api.write(scope, base, command, abort.signal)
      if (abort.signal.aborted) return null
      setWriteIssue(null)
      setSnapshot(previous => previous?.owner === owner ? { ...previous, schedule: saved } : previous)
      return saved
    } catch (error) {
      if (abort.signal.aborted) return null
      if (boundaryError(error)) onInvalid(error)
      else {
        const { code, status = 0 } = (error ?? {}) as { code?: string; status?: number }
        const conflict = code === 'SCHEDULE_STATE_VERSION_CONFLICT' || code === 'PRESET_VERSION_CONFLICT'
          || code === 'SCHEDULE_TIME_ZONE_CONFLICT' || code === 'SCHEDULE_WEEK_CONFLICT'
        setWriteIssue({ owner, text: scheduleIssue(error), tone: conflict || !status || status >= 500 ? 'warning' : 'error' })
      }
      // Fetch current versions after a conflict or uncertain acknowledgement. Never replay the write.
      refresh()
      return null
    } finally {
      if (writeFlight.current === abort) {
        writeFlight.current = null
        setSaving(null)
      }
    }
  }
  return { schedule: current?.schedule, protection: current?.protection, period: current?.period,
    publishPeriod, publishAnalysis, periodReadVersion: current?.periodReadVersion, rotating: busy && saving?.type === 'rotate', analysis: analysis?.owner === owner ? analysis.value : undefined, loading, schedulePending, analysisPending, busy,
    canWrite, completionRestDay, hasPendingWrite: () => writeFlight.current !== null, issue: current?.issue, writeIssue: writeIssue?.owner === owner ? writeIssue.text : null,
    writeIssueTone: writeIssue?.owner === owner ? writeIssue.tone : undefined,
    clearWriteIssue: () => setWriteIssue(null), refresh, recheckTimeZone, write }
}
export type TrainingSchedule = ReturnType<typeof useTrainingSchedule>
