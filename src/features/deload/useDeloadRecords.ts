import { useCallback, useEffect, useRef, useState } from 'react'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import type { Scope, Session } from '../workout-online/types.ts'
import type { DeloadApi, HistoryPeriod, Period } from './api.ts'
import type { Overview, StatisticsApi } from '../statistics/api.ts'
import { addDays } from '../home/model.ts'
import { deloadScheduleDates } from './presentation.ts'

type SessionRead = { scopeKey: string; key: string; sessions?: Session[]; failed?: boolean }
type HistoryRead = { key: string; periods?: HistoryPeriod[]; next: number | null; failed?: boolean; accessLost?: boolean }
export function useDeloadRecords(api: DeloadApi, statistics: StatisticsApi, scope: Scope | null, period: Period | null | undefined,
  periodReadVersion: string | undefined, revision: string, readPeriod: boolean, homeDate: string | undefined,
  readHistory: boolean, onInvalid: (error: unknown) => void) {
  const userId = scope?.userId, generation = scope?.dataGeneration, periodId = period?.id
  const owner = userId + ':' + generation
  const scopeKey = owner + ':' + periodId
  const [retry, setRetry] = useState(0)
  const sessionKey = [scopeKey, period?.status, periodReadVersion, revision, retry].join('|')
  const historyKey = owner + '|' + (period ? period.id + ':' + period.status : '')
  const [sessionRead, setSessionRead] = useState<SessionRead>()
  const [weekRead, setWeekRead] = useState<{ range: string; key: string; overview?: Overview; failed?: boolean }>()
  const dates = period && homeDate ? deloadScheduleDates(period, homeDate) : []
  const fromDate = dates[0], lastDate = dates.at(-1)
  const range = [scopeKey, fromDate, lastDate].join('|')
  const weekKey = [range, homeDate, period?.version, sessionKey].join('|')
  const homeWeek = weekRead?.range === range ? weekRead.overview : undefined
  const homeWeekFailed = weekRead?.key === weekKey && !!weekRead.failed
  const [historyRead, setHistoryRead] = useState<HistoryRead>()
  const [historyPendingKey, setHistoryPendingKey] = useState<string>()
  const historyFlight = useRef<AbortController | null>(null)
  const currentHistory = historyRead?.key === historyKey ? historyRead : undefined
  const currentSessions = sessionRead?.scopeKey === scopeKey ? sessionRead : undefined
  const sessionsVerified = currentSessions?.key === sessionKey && !currentSessions.failed && !!currentSessions.sessions
  const sessionFailed = currentSessions?.key === sessionKey && !!currentSessions.failed
  useEffect(() => {
    if (!readPeriod || !userId || generation === undefined || !periodId || sessionRead?.key === sessionKey) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => api.sessions({ userId, dataGeneration: generation }, periodId, signal)).then(result => {
      if (!abort.signal.aborted) setSessionRead({ scopeKey, key: sessionKey, sessions: result.sessions })
    }, error => {
      if (abort.signal.aborted) return
      if (boundaryError(error)) onInvalid(error)
      setSessionRead(previous => ({ scopeKey, key: sessionKey, failed: true,
        sessions: !readAccessDenied(error) && !boundaryError(error) && previous?.scopeKey === scopeKey ? previous.sessions : undefined }))
    })
    return () => abort.abort()
  }, [api, userId, generation, periodId, readPeriod, scopeKey, sessionKey, sessionRead?.key, onInvalid])

  useEffect(() => {
    if (!userId || generation === undefined || !fromDate || !lastDate || weekRead?.key === weekKey) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => statistics.overview({ userId, dataGeneration: generation },
      { fromDate, toDateExclusive: addDays(lastDate, 1) }, signal, undefined, 'DELOAD')).then(overview => {
      if (!abort.signal.aborted) setWeekRead({ range, key: weekKey, overview })
    }, error => {
      if (abort.signal.aborted) return
      const boundary = boundaryError(error)
      if (boundary) onInvalid(error)
      setWeekRead(previous => ({ range, key: weekKey, failed: true,
        overview: !boundary && !readAccessDenied(error) && previous?.range === range ? previous.overview : undefined }))
    })
    return () => abort.abort()
  }, [statistics, userId, generation, fromDate, lastDate, range, weekKey, weekRead?.key, onInvalid])

  const fetchHistory = useCallback((offset: number) => {
    if (!readHistory || !userId || generation === undefined || historyFlight.current) return
    const abort = new AbortController()
    historyFlight.current = abort
    setHistoryPendingKey(historyKey)
    void readWithDeadline(abort.signal, signal => api.history({ userId, dataGeneration: generation }, offset, signal)).then(result => {
      if (historyFlight.current !== abort || abort.signal.aborted) return
      historyFlight.current = null
      setHistoryPendingKey(undefined)
      setHistoryRead(previous => {
        const prior = offset && previous?.key === historyKey ? previous.periods ?? [] : []
        return { key: historyKey, periods: [...new Map([...prior, ...result.periods].map(row => [row.id, row])).values()], next: result.nextOffset }
      })
    }, error => {
      if (historyFlight.current !== abort || abort.signal.aborted) return
      historyFlight.current = null
      setHistoryPendingKey(undefined)
      const boundary = boundaryError(error)
      const accessLost = boundary || readAccessDenied(error)
      if (boundary) onInvalid(error)
      setHistoryRead(previous => ({ key: historyKey, failed: true, accessLost, next: accessLost ? null : offset || null,
        periods: !accessLost && previous?.key === historyKey ? previous.periods : undefined }))
    })
  }, [api, userId, generation, historyKey, readHistory, onInvalid])
  useEffect(() => () => {
    historyFlight.current?.abort()
    historyFlight.current = null
    setHistoryPendingKey(undefined)
  }, [historyKey, readHistory])
  const historyOffset = !currentHistory ? 0 : currentHistory.failed ? null : currentHistory.next
  useEffect(() => {
    if (readHistory && historyOffset !== null) fetchHistory(historyOffset)
  }, [historyOffset, fetchHistory, readHistory])

  const retrySessions = useCallback(() => setRetry(value => value + 1), [])
  const moreHistory = useCallback(() => {
    if (currentHistory?.next != null || currentHistory?.failed) fetchHistory(currentHistory.next ?? 0)
  }, [currentHistory, fetchHistory])
  return {
    sessions: currentSessions?.sessions, sessionsVerified, sessionFailed, retrySessions, homeWeek, homeWeekFailed,
    history: currentHistory?.periods, historyFailed: !!currentHistory?.failed, historyAccessLost: !!currentHistory?.accessLost,
    historyPending: readHistory && historyPendingKey === historyKey, hasMore: currentHistory?.next != null, moreHistory,
  }
}

export type DeloadRecordsState = ReturnType<typeof useDeloadRecords>
