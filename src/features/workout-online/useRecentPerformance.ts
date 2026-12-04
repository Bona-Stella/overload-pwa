import { useEffect, useMemo, useState } from 'react'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { boundaryError } from '../home/load.ts'
import type { WorkoutApi } from './api.ts'
import type { CardioLookup, RecentCardio, RecentPerformance, Suggestions, WeightLookup } from './recent-performance.ts'
import type { Scope } from './types.ts'

type Read<Api, T, Result> = (api: Api, scope: Scope, items: T[], signal: AbortSignal) => Promise<{ items: Result[] }>

function transientLookupError(error: unknown) {
  const { code, status } = (error ?? {}) as { code?: string; status?: number }
  return code === 'NETWORK' || code === 'TIMEOUT' || status === 408 || status === 429 ||
    (status !== undefined && status >= 500) || (!code && status === undefined)
}

function useSuggestions<Api, T extends { key: string }, Result extends { key: string }>(
  api: Api | undefined, scope: Scope | null, items: T[], revision: number,
  read: Read<Api, T, Result>, onInvalid?: (error: unknown) => void, editorKey?: string, keepOnTransientFailure = true,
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
  const owner = useMemo(() => ({ api, userId, dataGeneration, editorKey }), [api, userId, dataGeneration, editorKey])
  const lookup = useMemo(() => {
    const items = JSON.parse(payload) as T[]
    return { items, conditions: new Map(items.map(item => [item.key, JSON.stringify(item)])) }
  }, [payload])
  const request = useMemo(() => ({ owner, lookup, revision, attempt }), [owner, lookup, revision, attempt])
  const [state, setState] = useState<{ request: typeof request; values: Suggestions<Result> }>()
  if (state?.request !== request) {
    // Drop obsolete rows before rendering, including a selection changed away and back.
    const values = new Map<string, { status: 'pending'; value?: Result }>()
    if (api && userId && dataGeneration !== undefined) {
      for (const [key, condition] of lookup.conditions) {
        const keep = editorKey && state?.request.owner === owner && state.request.lookup.conditions.get(key) === condition
        values.set(key, { status: 'pending', value: keep ? state.values.get(key)?.value : undefined })
      }
    }
    setState({ request, values })
  }

  useEffect(() => {
    const { api, userId, dataGeneration } = request.owner
    const { items } = request.lookup
    if (!api || !userId || dataGeneration === undefined || !items.length) return
    const abort = new AbortController()
    const batches = Array.from({ length: Math.ceil(items.length / 50) }, (_, index) => items.slice(index * 50, (index + 1) * 50))
    function failed(error: unknown) {
      if (abort.signal.aborted) return
      const invalid = boundaryError(error)
      if (invalid) onInvalid?.(error)
      const keep = keepOnTransientFailure && request.owner.editorKey && !invalid && transientLookupError(error)
      setState(current => current?.request === request ? {
        request, values: new Map(items.map(({ key }) => [key, { status: 'failed', value: keep ? current.values.get(key)?.value : undefined }])),
      } : current)
    }
    // A transient failure in one batch must not hide a later permission failure in another.
    void Promise.all(batches.map(batch => readWithDeadline(abort.signal, signal => read(api, { userId, dataGeneration }, batch, signal)).catch(failed)))
      .then(results => {
        if (abort.signal.aborted || !results.every(result => result !== undefined)) return
        const values: Suggestions<Result> = new Map(results.flatMap(result => result.items).map(value => [value.key, { status: 'ready', value }]))
        setState(current => current?.request === request ? { request, values } : current)
      })
    return () => abort.abort()
  }, [request, read, onInvalid, keepOnTransientFailure])

  return state?.request === request ? state.values : new Map()
}

type WeightApi = Pick<WorkoutApi, 'recentPerformance'>
type CardioApi = Pick<WorkoutApi, 'recentCardio'>
const readWeights: Read<WeightApi, WeightLookup, RecentPerformance> = (api, scope, items, signal) => api.recentPerformance(scope, items, signal)
const readCardio: Read<CardioApi, CardioLookup, RecentCardio> = (api, scope, items, signal) => api.recentCardio(scope, items, signal)

export function useRecentPerformance(api: WeightApi | undefined, scope: Scope | null, items: WeightLookup[],
  revision: number, onInvalid?: (error: unknown) => void, editorKey?: string, { keepOnTransientFailure }: { keepOnTransientFailure?: boolean } = {}) {
  return useSuggestions(api, scope, items, revision, readWeights, onInvalid, editorKey, keepOnTransientFailure)
}

export function useRecentCardio(api: CardioApi | undefined, scope: Scope | null, items: CardioLookup[],
  revision: number, onInvalid?: (error: unknown) => void, editorKey?: string) {
  return useSuggestions(api, scope, items, revision, readCardio, onInvalid, editorKey)
}
