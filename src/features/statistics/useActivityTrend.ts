import { useEffect, useEffectEvent, useState } from 'react'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import type { RegionCode, Scope } from '../workout-online/types.ts'
import type { ActivityTrend, Period, StatisticsApi, TrendSelection } from './api.ts'

export const initialActivitySearch = { scope: 'exercise', query: '', selected: '', selectedName: '', tag: 'ALL' }
export type ActivitySearch = typeof initialActivitySearch

function selectionFor(key: string): TrendSelection {
  const [kind, target] = key.split(':')
  if (kind === 'exercise') return { dimension: 'EXERCISE', target }
  if (kind === 'muscle') return { dimension: 'MUSCLE', target }
  if (kind === 'group') return { dimension: 'REGION', target: target as RegionCode }
  return { dimension: 'ALL' }
}

export function useActivityTrend(api: StatisticsApi, scope: Scope, zone: string, displayed: Period, target: Period,
  selection: string, revision: string, active: boolean, onInvalid: (error: unknown) => void) {
  const { userId, dataGeneration } = scope
  const prefix = JSON.stringify([userId, dataGeneration, zone, selection])
  const displayedKey = JSON.stringify([prefix, displayed.fromDate, displayed.toDateExclusive])
  const { fromDate, toDateExclusive } = target
  const targetKey = JSON.stringify([prefix, fromDate, toDateExclusive])
  const [attempt, retry] = useState(0)
  const request = JSON.stringify([targetKey, revision, attempt])
  const [series, setSeries] = useState<{ key: string; request: string; data: ActivityTrend }[]>([])
  const [failure, setFailure] = useState<{ request: string; key: string; revision: string; message: string }>()
  const settled = series.some(item => item.request === request)
  const report = useEffectEvent(onInvalid)
  const retain = useEffectEvent((data: ActivityTrend, key: string, request: string) => {
    setSeries(previous => {
      const committed = previous.find(item => item.key === displayedKey && item.key !== key)
      return [{ key, request, data }, ...(committed ? [committed] : []),
        ...previous.filter(item => item.key !== key && item.key !== displayedKey)].slice(0, 4)
    })
  })
  useEffect(() => {
    if (!active || settled) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => api.trend({ userId, dataGeneration }, { fromDate, toDateExclusive }, selectionFor(selection), signal))
      .then(data => {
        if (abort.signal.aborted) return
        retain(data, targetKey, request)
        setFailure(undefined)
      }).catch(error => {
        if (abort.signal.aborted) return
        if (readAccessDenied(error) || boundaryError(error)) setSeries([])
        setFailure({ request, key: targetKey, revision, message: readFailure(error, '운동량 추이를 불러오지 못했어요.') })
        report(error)
      })
    return () => abort.abort()
  }, [active, api, userId, dataGeneration, fromDate, toDateExclusive, selection, targetKey, request, revision, settled])
  const issue = failure?.request === request ? failure.message : undefined
  return {
    data: series.find(item => item.key === displayedKey)?.data,
    ready: series.some(item => item.key === targetKey),
    pending: active && !settled && !issue,
    issue,
    retrying: !settled && !issue && failure?.key === targetKey && failure.revision === revision,
    retry: () => retry(value => value + 1),
  }
}
