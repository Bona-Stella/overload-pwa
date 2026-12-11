import { useCallback, useEffect, useRef, useState } from 'react'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import type { Scope, Session } from '../workout-online/types.ts'
import type { DeloadApi, HistoryPeriod, Period } from './api.ts'

type SessionRead = { scopeKey: string; key: string; sessions?: Session[]; failed?: boolean }
type HistoryRead = { key: string; periods?: HistoryPeriod[]; next: number | null; failed?: boolean }
export function useDeloadRecords(api: DeloadApi, scope: Scope | null, period: Period | null | undefined,
  periodReadVersion: string | undefined, revision: string, readPeriod: boolean, readHistory: boolean, onInvalid: (error: unknown) => void) {
  const userId = scope?.userId, generation = scope?.dataGeneration, periodId = period?.id
  const owner = userId + ':' + generation
  const scopeKey = owner + ':' + periodId
  const [retry, setRetry] = useState(0)
  const sessionKey = [scopeKey, period?.status, periodReadVersion, revision, retry].join('|')
  const historyKey = owner + '|' + (period ? period.id + ':' + period.status : '')
  const [sessionRead, setSessionRead] = useState<SessionRead>()
  const [historyRead, setHistoryRead] = useState<HistoryRead>()
  const [historyLoading, setHistoryLoading] = useState<string>()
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

  const fetchHistory = useCallback(async (offset: number) => {
    if (!readHistory || !userId || generation === undefined || historyFlight.current) return
    const abort = new AbortController()
    historyFlight.current = abort
    setHistoryLoading(historyKey)
    try {
      const result = await readWithDeadline(abort.signal, signal => api.history({ userId, dataGeneration: generation }, offset, signal))
      if (!abort.signal.aborted) setHistoryRead(previous => {
        const prior = offset && previous?.key === historyKey ? previous.periods ?? [] : []
        return { key: historyKey, periods: [...new Map([...prior, ...result.periods].map(row => [row.id, row])).values()], next: result.nextOffset }
      })
    } catch (error) {
      if (abort.signal.aborted) return
      if (boundaryError(error)) onInvalid(error)
      setHistoryRead(previous => ({ key: historyKey, failed: true, next: offset || null,
        periods: !readAccessDenied(error) && !boundaryError(error) && previous?.key === historyKey ? previous.periods : undefined }))
    } finally {
      if (historyFlight.current === abort) {
        historyFlight.current = null
        setHistoryLoading(undefined)
      }
    }
  }, [api, userId, generation, historyKey, readHistory, onInvalid])
  useEffect(() => () => {
    historyFlight.current?.abort()
    historyFlight.current = null
  }, [historyKey, readHistory])
  useEffect(() => {
    if (readHistory && !currentHistory) void fetchHistory(0)
  }, [currentHistory, fetchHistory, readHistory])

  const retrySessions = useCallback(() => setRetry(value => value + 1), [])
  const moreHistory = useCallback(() => {
    if (currentHistory?.next != null || currentHistory?.failed) void fetchHistory(currentHistory.next ?? 0)
  }, [currentHistory, fetchHistory])
  const coverHistory = useCallback((fromDate: string) => {
    const last = currentHistory?.periods?.at(-1)
    if (last && currentHistory?.next != null && !currentHistory.failed && (last.closedDate ?? last.startDate) >= fromDate) void fetchHistory(currentHistory.next)
  }, [currentHistory, fetchHistory])
  return {
    sessions: currentSessions?.sessions, sessionsVerified, sessionFailed, retrySessions,
    history: currentHistory?.periods, historyFailed: !!currentHistory?.failed,
    historyLoading: readHistory && (!currentHistory || (historyLoading === historyKey && !!historyFlight.current)),
    hasMore: currentHistory?.next != null, moreHistory, coverHistory,
  }
}

export type DeloadRecordsState = ReturnType<typeof useDeloadRecords>
