import { useEffect, useEffectEvent, useState } from 'react'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import type { RegionCode, Scope } from '../workout-online/types.ts'
import type { ActivityTrend, Period, RecordSessionScope, StatisticsApi, TrendSelection } from './api.ts'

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
  displayedSearch: ActivitySearch, { selected, selectedName }: ActivitySearch, revision: string, active: boolean, onInvalid: (error: unknown) => void, sessionScope?: RecordSessionScope) {
  const { userId, dataGeneration } = scope
  const prefix = JSON.stringify([userId, dataGeneration, zone, sessionScope])
  const displayedPeriod = JSON.stringify([prefix, displayed.fromDate, displayed.toDateExclusive])
  const displayedKey = JSON.stringify([displayedPeriod, displayedSearch.selected])
  const { fromDate, toDateExclusive } = target
  const targetPeriod = JSON.stringify([prefix, fromDate, toDateExclusive])
  const targetKey = JSON.stringify([targetPeriod, selected])
  const [attempt, retry] = useState(0)
  const request = JSON.stringify([targetKey, revision, attempt])
  const [series, setSeries] = useState<{ key: string; period: string; request: string; data: ActivityTrend; label: string }[]>([])
  const [failure, setFailure] = useState<{ request: string; key: string; revision: string; message: string }>()
  const settled = series.some(item => item.request === request)
  const report = useEffectEvent(onInvalid)
  const visible = series.find(item => item.key === displayedKey) ?? series.find(item => item.period === displayedPeriod)
  const retain = useEffectEvent((data: ActivityTrend, key: string, period: string, request: string, label: string) => {
    setSeries(previous => {
      const committed = visible?.key !== key ? visible : undefined
      return [{ key, period, request, data, label }, ...(committed ? [committed] : []),
        ...previous.filter(item => item.key !== key && item.key !== committed?.key)].slice(0, 4)
    })
  })
  useEffect(() => {
    if (!active || settled) return
    const abort = new AbortController()
    void readWithDeadline(abort.signal, signal => api.trend({ userId, dataGeneration }, { fromDate, toDateExclusive }, selectionFor(selected), signal, sessionScope))
      .then(data => {
        if (abort.signal.aborted) return
        retain(data, targetKey, targetPeriod, request, selectedName)
        setFailure(undefined)
      }).catch(error => {
        if (abort.signal.aborted) return
        if (readAccessDenied(error) || boundaryError(error)) setSeries([])
        setFailure({ request, key: targetKey, revision, message: readFailure(error, '운동량 추이를 불러오지 못했어요.') })
        if (boundaryError(error)) report(error)
      })
    return () => abort.abort()
  }, [active, api, sessionScope, userId, dataGeneration, fromDate, toDateExclusive, selected, selectedName, targetKey, targetPeriod, request, revision, settled])
  const issue = failure?.request === request ? failure.message : undefined
  return {
    data: visible?.data,
    label: visible?.label,
    ready: series.some(item => item.key === targetKey),
    pending: active && !settled && !issue,
    issue,
    retrying: !settled && !issue && failure?.key === targetKey && failure.revision === revision,
    retry: () => retry(value => value + 1),
  }
}
