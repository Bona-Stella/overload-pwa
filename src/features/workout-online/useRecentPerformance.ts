import { useEffect, useMemo, useState } from 'react'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { boundaryError } from '../home/load.ts'
import type { WorkoutApi } from './api.ts'
import type { CardioLookup, RecentCardio, RecentPerformance, Suggestions, WeightLookup } from './recent-performance.ts'
import type { Scope } from './types.ts'

type Read<Api, T, Result> = (api: Api, scope: Scope, items: T[], signal: AbortSignal) => Promise<{ items: Result[] }>

function useSuggestions<Api, T extends { key: string }, Result extends { key: string }>(
  api: Api | undefined, scope: Scope | null, items: T[], revision: number,
  read: Read<Api, T, Result>, onInvalid?: (error: unknown) => void,
): Suggestions<Result> {
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!api) return
    const reconnect = () => setAttempt(value => value + 1)
    window.addEventListener('online', reconnect)
    return () => window.removeEventListener('online', reconnect)
  }, [api])

  const userId = scope?.userId, dataGeneration = scope?.dataGeneration
  const payload = JSON.stringify([...items].sort((a, b) => a.key.localeCompare(b.key)))
  // Identity includes the lookup fields and attempt, even if a selection changes back to earlier values.
  const request = useMemo(() => ({ api, userId, dataGeneration, revision, attempt, items: JSON.parse(payload) as T[] }),
    [api, userId, dataGeneration, revision, attempt, payload])
  const [settled, setSettled] = useState<{ request: typeof request; values: Suggestions<Result> }>()

  useEffect(() => {
    if (!request.api || !request.userId || request.dataGeneration === undefined || !request.items.length) return
    const abort = new AbortController()
    const { api, userId, dataGeneration, items } = request
    const batches = Array.from({ length: Math.ceil(items.length / 50) }, (_, index) => items.slice(index * 50, (index + 1) * 50))
    void Promise.all(batches.map(batch => readWithDeadline(abort.signal, signal => read(api, { userId, dataGeneration }, batch, signal))))
      .then(results => {
        if (abort.signal.aborted) return
        setSettled({ request, values: new Map(results.flatMap(result => result.items).map(value => [value.key, { status: 'ready', value }])) })
      }, error => {
        if (abort.signal.aborted) return
        if (boundaryError(error)) onInvalid?.(error)
        setSettled({ request, values: new Map(items.map(item => [item.key, { status: 'failed' }])) })
      })
    return () => abort.abort()
  }, [request, read, onInvalid])

  return useMemo(() => {
    if (settled?.request === request) return settled.values
    return new Map(request.api ? request.items.map(item => [item.key, { status: 'pending' }]) : [])
  }, [request, settled])
}

type WeightApi = Pick<WorkoutApi, 'recentPerformance'>
type CardioApi = Pick<WorkoutApi, 'recentCardio'>
const readWeights: Read<WeightApi, WeightLookup, RecentPerformance> = (api, scope, items, signal) => api.recentPerformance(scope, items, signal)
const readCardio: Read<CardioApi, CardioLookup, RecentCardio> = (api, scope, items, signal) => api.recentCardio(scope, items, signal)

export function useRecentPerformance(api: WeightApi | undefined, scope: Scope | null, items: WeightLookup[],
  revision: number, onInvalid?: (error: unknown) => void) {
  return useSuggestions(api, scope, items, revision, readWeights, onInvalid)
}

export function useRecentCardio(api: CardioApi | undefined, scope: Scope | null, items: CardioLookup[],
  revision: number, onInvalid?: (error: unknown) => void) {
  return useSuggestions(api, scope, items, revision, readCardio, onInvalid)
}
