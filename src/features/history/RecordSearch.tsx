import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { recordExerciseOption } from '../statistics/record-exercise-option.tsx'
import { SearchList } from '../../components/SearchList.tsx'
import { useSearchPages } from '../../components/useSearchPages.ts'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadErrorToast } from '../../components/common-ui/useReadErrorToast.ts'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import type { SearchOption } from '../../components/SearchList.tsx'
import { Button } from '../../components/ui.tsx'
import { dateInZone } from '../home/model.ts'
import { boundaryError, readAccessDenied } from '../home/load.ts'
import type { StatisticsApi } from '../statistics/api.ts'
import { SearchScopePopover } from '../statistics/SearchScopePopover.tsx'
import type { WorkoutApi } from '../workout-online/api.ts'
import { catalogGroups } from '../workout-online/catalog-browse.ts'
import type { Scope } from '../workout-online/types.ts'
import { regionCodes } from '../workout-online/validation.ts'

export type HistorySearch = {
  scope: 'ROUTINE' | 'EXERCISE'
  query: string
  selected: { id: string; name: string; searchBy?: HistorySearch['scope'] } | null
  region: string
}

const scopes = [{ id: 'ROUTINE', name: '루틴별' }, { id: 'EXERCISE', name: '운동별' }]
const regions = [{ id: 'ALL', name: '전체' }, ...regionCodes.map(id => ({ id, name: catalogGroups[id].label }))]
const loadIssue = '검색 목록을 불러오지 못했어요.'
type CandidatePage = { key: string; options: SearchOption[]; nextCursor: string | null }

export function RecordSearch({ api, statistics, scope, revision, timeZone, enabled, feedbackVisible = true, open, onOpen, search, onChange, onInvalid, sessionScope }: {
  api: WorkoutApi; statistics: StatisticsApi; scope: Scope; revision: string; timeZone: string; enabled: boolean; open: boolean
  feedbackVisible?: boolean; onOpen: (value: boolean) => void; search: HistorySearch; onChange: (value: HistorySearch) => void; onInvalid: (error: unknown) => void
  sessionScope?: import('../statistics/api.ts').RecordSessionScope
}) {
  const { userId, dataGeneration } = scope
  const exercise = search.scope === 'EXERCISE'
  const term = search.query.trim()
  const regionCode = exercise ? regionCodes.find(code => code === search.region) : undefined
  const context = JSON.stringify([userId, dataGeneration, timeZone, sessionScope])
  const key = JSON.stringify([context, revision, search.scope, term, regionCode])
  const active = enabled && open
  const { current, retained, publishPage, clearPages } = useSearchPages<CandidatePage>(context, key)
  const [error, setError] = useState<{ key: string; issue: string; cursor?: string }>()
  const [pending, setPending] = useState<{ key: string; cursor?: string }>()
  const flight = useRef<AbortController | null>(null)
  const failure = active && error?.key === key ? error : undefined
  const busy = active && (pending?.key === key || !current && !failure)
  const invalid = useRef(onInvalid)
  useEffect(() => { invalid.current = onInvalid }, [onInvalid])

  const load = useCallback((cursor?: string) => {
    if (!active || flight.current) return Promise.resolve()
    const abort = new AbortController()
    flight.current = abort
    return readWithDeadline(abort.signal, async signal => {
      if (exercise) {
        const result = await statistics.performedExercises({ userId, dataGeneration },
          { kind: 'ALL', groupBy: 'EXERCISE', q: term, regionCode, cursor, sessionScope }, signal)
        return { nextCursor: result.nextCursor, options: result.items.map(item => ({ id: item.key, ...recordExerciseOption(item) })) }
      }
      const result = await api.closedRoutineCandidates({ userId, dataGeneration }, { q: term, cursor, sessionScope }, signal)
      return { nextCursor: result.nextCursor, options: result.items.map(item => ({
        id: item.key, name: item.name,
        description: (item.key.startsWith('deload:') ? '디로딩 · ' : '') + dateInZone(new Date(item.lastClosedAt), timeZone),
      })) }
    }).then(next => {
      if (abort.signal.aborted) return
      const rows = new Map((cursor ? current?.options ?? [] : []).map(option => [option.id, option]))
      next.options.forEach(option => rows.set(option.id, option))
      publishPage({ key, options: [...rows.values()], nextCursor: next.nextCursor })
      setError(undefined)
    }).catch(error => {
      if (abort.signal.aborted) return
      const denied = boundaryError(error) || readAccessDenied(error)
      if (denied) clearPages()
      setError({ key, issue: readFailure(error, loadIssue),
        cursor: denied || (error as { code?: string })?.code === 'INVALID_REQUEST' ? undefined : cursor })
      if (boundaryError(error)) invalid.current(error)
    }).finally(() => {
      if (flight.current === abort) flight.current = null
    })
  }, [active, api, clearPages, current, dataGeneration, exercise, key, publishPage, regionCode, statistics, term, timeZone, userId, sessionScope])

  const loadFirst = useEffectEvent(() => { void load() })
  useLayoutEffect(() => {
    if (!active) return
    if (!current) loadFirst()
    return () => {
      flight.current?.abort()
      flight.current = null
    }
  }, [active, api, current, key, statistics])
  const request = (cursor?: string) => {
    if (flight.current) return
    const attempt = { key, cursor }
    setPending(attempt)
    void load(cursor).finally(() => setPending(value => value === attempt ? undefined : value))
  }

  const feedback = useReadErrorToast(active && retained && !busy ? failure?.issue : undefined)
  const recovery = useReadRecoveryToast(active && feedbackVisible ? key : null, busy ? 'pending' : failure ? 'failed' : current ? 'ready' : 'pending')
  return <><SearchList scopes={scopes} scope={search.scope} renderScope={control => <SearchScopePopover {...control} />}
    onScope={value => onChange({ ...search, scope: value === 'EXERCISE' ? 'EXERCISE' : 'ROUTINE', query: '',
      selected: search.selected && { ...search.selected, searchBy: search.selected.searchBy ?? search.scope } })}
    tags={exercise ? { label: '운동 부위', options: regions, selected: search.region,
      onSelect: region => onChange({ ...search, region }) } : undefined}
    query={search.query} onQuery={query => onChange({ ...search, query })}
    onSearchOpenChange={onOpen} clearClosesSearch options={retained?.options ?? []} loading={busy && !retained}
    emptyConfirmed={!!retained} resultsPending={!current} issue={failure?.issue} disabled={!enabled}
    onSelect={id => {
      const option = current?.options.find(row => row.id === id)
      if (option) onChange({ ...search, query: '', selected: { id, name: option.name, searchBy: search.scope } })
    }}
    selected={search.selected?.name} onClear={() => onChange({ ...search, query: '', selected: null })}
    resultsFooter={failure ? <RefreshButton appearance={retained?.options.length ? 'refresh' : 'retry'} loading={busy} failure={!retained ? failure.issue : null} onRefresh={() => recovery.retry(() => request(failure.cursor))} />
      : retained?.nextCursor && <Button loading={busy && !!pending?.cursor} pending={!current}
        onClick={() => { if (current?.nextCursor) request(current.nextCursor) }}>후보 더 불러오기</Button>} />
    <Toast toast={feedback.toast ?? recovery.toast} onDismiss={feedback.toast ? feedback.dismiss : recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </>
}
