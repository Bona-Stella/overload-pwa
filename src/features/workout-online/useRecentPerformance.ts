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
  read: Read<Api, T, Result>, onInvalid?: (error: unknown) => void, editorKey?: string, keepOnTransientFailure = true, independentBatches = false,
  keepLookupOnRemoval = false, retryRevision = 0,
): Suggestions<Result> {
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!api) return
    const reconnect = () => setAttempt(value => value + 1)
    window.addEventListener('online', reconnect)
    return () => window.removeEventListener('online', reconnect)
  }, [api])

  const [retriedRevision, setRetriedRevision] = useState(retryRevision)
  const userId = scope?.userId, dataGeneration = scope?.dataGeneration
  const payload = JSON.stringify([...items].sort((a, b) => a.key.localeCompare(b.key)))
  const owner = useMemo(() => ({ api, userId, dataGeneration, editorKey }), [api, userId, dataGeneration, editorKey])
  const lookup = useMemo(() => {
    const items = JSON.parse(payload) as T[]
    return { items, conditions: new Map(items.map(item => [item.key, JSON.stringify(item)])) }
  }, [payload])
  const desired = useMemo(() => ({ owner, lookup, revision, attempt }), [owner, lookup, revision, attempt])
  const [selection, setSelection] = useState({ desired, request: desired })
  let { request } = selection
  if (selection.desired !== desired) {
    const previous = selection.desired
    // Removing a row must not restart the reads of the rows still using that batch.
    const removedOnly = keepLookupOnRemoval && lookup.items.length > 0 && lookup.items.length < previous.lookup.items.length
      && owner === previous.owner && revision === previous.revision && attempt === previous.attempt
      && [...lookup.conditions].every(([key, condition]) => previous.lookup.conditions.get(key) === condition)
    if (!removedOnly) request = desired
    setSelection({ desired, request })
  }
  const [stored, setState] = useState<{ request: typeof request; values: Suggestions<Result> }>()
  let state = stored
  if (state?.request !== request) {
    // Drop obsolete rows before rendering, including a selection changed away and back.
    const values = new Map<string, { status: 'pending'; value?: Result }>()
    const previous = editorKey && stored?.request.owner === owner ? stored : undefined
    if (api && userId && dataGeneration !== undefined) {
      for (const [key, condition] of lookup.conditions) {
        const value = previous?.request.lookup.conditions.get(key) === condition ? previous?.values.get(key)?.value : undefined
        values.set(key, { status: 'pending', value })
      }
    }
    state = { request, values }
    setState(state)
  }

  // A saved set proves the connection works. Past records did not change, so only repeat a failed read.
  if (retriedRevision !== retryRevision) {
    setRetriedRevision(retryRevision)
    if ([...state.values.values()].some(item => item.status === 'failed')) setAttempt(value => value + 1)
  }

  useEffect(() => {
    const { api, userId, dataGeneration } = request.owner
    const { items } = request.lookup
    if (!api || !userId || dataGeneration === undefined || !items.length) return
    const abort = new AbortController()
    const batches = Array.from({ length: Math.ceil(items.length / 50) }, (_, index) => items.slice(index * 50, (index + 1) * 50))
    const replace = (update: (current: Suggestions<Result>) => Suggestions<Result>) =>
      setState(current => current?.request === request ? { request, values: update(current.values) } : current)
    let denied = false
    function failed(error: unknown, batch = items) {
      if (abort.signal.aborted) return
      const invalid = boundaryError(error)
      if (invalid) onInvalid?.(error)
      const transient = !invalid && transientLookupError(error)
      denied ||= !transient
      const keep = keepOnTransientFailure && request.owner.editorKey && transient
      replace(current => {
        const values = new Map(current)
        for (const { key } of denied ? items : batch) {
          values.set(key, { status: 'failed', value: keep && !denied ? current.get(key)?.value : undefined })
        }
        return values
      })
    }
    const fetchBatch = (batch: T[]) => readWithDeadline(abort.signal, signal => read(api, { userId, dataGeneration }, batch, signal))
    if (independentBatches) {
      for (const batch of batches) void fetchBatch(batch).then(({ items }) => {
        if (abort.signal.aborted || denied) return
        replace(current => {
          const values = new Map(current)
          for (const value of items) values.set(value.key, { status: 'ready', value })
          return values
        })
      }, error => failed(error, batch))
      return () => abort.abort()
    }
    // A transient failure in one batch must not hide a later permission failure in another.
    void Promise.all(batches.map(batch => fetchBatch(batch).catch(error => failed(error))))
      .then(results => {
        if (abort.signal.aborted || !results.every(result => result !== undefined)) return
        const values: Suggestions<Result> = new Map(results.flatMap(result => result.items).map(value => [value.key, { status: 'ready', value }]))
        setState(current => current?.request === request ? { request, values } : current)
      })
    return () => abort.abort()
  }, [request, read, onInvalid, keepOnTransientFailure, independentBatches])

  return request === desired ? state.values : new Map([...state.values].filter(([key]) => lookup.conditions.has(key)))
}

type WeightApi = Pick<WorkoutApi, 'recentPerformance'>
type CardioApi = Pick<WorkoutApi, 'recentCardio'>
const readWeights: Read<WeightApi, WeightLookup, RecentPerformance> = (api, scope, items, signal) => api.recentPerformance(scope, items, signal)
const readCardio: Read<CardioApi, CardioLookup, RecentCardio> = (api, scope, items, signal) => api.recentCardio(scope, items, signal)

export function useRecentPerformance(api: WeightApi | undefined, scope: Scope | null, items: WeightLookup[],
  revision: number, onInvalid?: (error: unknown) => void, editorKey?: string, { keepOnTransientFailure, independentBatches, keepLookupOnRemoval, retryRevision }: {
    keepOnTransientFailure?: boolean; independentBatches?: boolean; keepLookupOnRemoval?: boolean; retryRevision?: number
  } = {}) {
  return useSuggestions(api, scope, items, revision, readWeights, onInvalid, editorKey, keepOnTransientFailure, independentBatches, keepLookupOnRemoval, retryRevision)
}

export function useRecentCardio(api: CardioApi | undefined, scope: Scope | null, items: CardioLookup[],
  revision: number, onInvalid?: (error: unknown) => void, editorKey?: string, retryRevision?: number) {
  return useSuggestions(api, scope, items, revision, readCardio, onInvalid, editorKey, true, true, false, retryRevision)
}
