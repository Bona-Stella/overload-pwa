import { useCallback, useEffect, useRef, useState } from 'react'
import { readFailure, readWithDeadline } from '../../app/read-deadline.ts'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { ExerciseIcon } from '../../components/ExerciseIcon.tsx'
import { SearchList } from '../../components/SearchList.tsx'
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
  selected: { id: string; name: string } | null
  region: string
}

export type ScopedRecordCandidate = {
  id: string; name: string; scope: HistorySearch['scope']; records: string[]
  kind?: 'WEIGHT' | 'CARDIO'; aliases?: string[]; region?: string
}

const scopes = [{ id: 'ROUTINE', name: '루틴별' }, { id: 'EXERCISE', name: '운동별' }]
const regions = [{ id: 'ALL', name: '전체' }, ...regionCodes.map(id => ({ id, name: catalogGroups[id].label }))]
const loadIssue = '검색 목록을 불러오지 못했어요.'
type CandidatePage = { key: string; options: SearchOption[]; nextCursor: string | null }

export function RecordSearch({ api, statistics, scope, revision, timeZone, enabled, open, onOpen, search, onChange, onInvalid, generalOnly = false, scopedCandidates }: {
  api: WorkoutApi; statistics: StatisticsApi; scope: Scope; revision: string; timeZone: string; enabled: boolean; open: boolean
  onOpen: (value: boolean) => void; search: HistorySearch; onChange: (value: HistorySearch) => void; onInvalid: (error: unknown) => void
  generalOnly?: boolean
  scopedCandidates?: ScopedRecordCandidate[]
}) {
  const { userId, dataGeneration } = scope
  const exercise = search.scope === 'EXERCISE'
  const term = search.query.trim()
  const regionCode = exercise ? regionCodes.find(code => code === search.region) : undefined
  const key = JSON.stringify([userId, dataGeneration, revision, search.scope, term, regionCode, timeZone, generalOnly])
  const active = enabled && open
  const [page, setPage] = useState<CandidatePage>()
  const [error, setError] = useState<{ key: string; issue: string; cursor?: string }>()
  const [pending, setPending] = useState<{ key: string; cursor?: string }>()
  const flight = useRef<AbortController | null>(null)
  const current = active && page?.key === key ? page : undefined
  const failure = active && error?.key === key ? error : undefined
  const busy = active && (pending?.key === key || !current && !failure)
  const invalid = useRef(onInvalid)
  useEffect(() => { invalid.current = onInvalid }, [onInvalid])

  const load = useCallback(async (cursor?: string) => {
    if (!active || flight.current) return
    const abort = new AbortController()
    const attempt = { key, cursor }
    flight.current = abort
    setPending(attempt)
    try {
      const next = await readWithDeadline(abort.signal, async signal => {
        if (scopedCandidates) {
          const needle = term.normalize('NFC').toLocaleLowerCase()
          const matches = scopedCandidates.filter(item => item.scope === search.scope && (!regionCode || item.region === regionCode)
            && [item.name, ...(item.aliases ?? [])].some(name => name.normalize('NFC').toLocaleLowerCase().includes(needle)))
          return { nextCursor: null, options: matches.map(item => ({
            id: item.id, name: item.name, description: item.aliases?.join(' · ') ?? '',
            icon: item.kind && <ExerciseIcon kind={catalogGroups[regionCodes.find(code => code === item.region) ?? (item.kind === 'CARDIO' ? 'CARDIO' : 'OTHER')].icon} />,
          })) }
        }
        if (exercise) {
          const result = await statistics.performedExercises({ userId, dataGeneration },
            { kind: 'ALL', groupBy: 'EXERCISE', q: term, regionCode, cursor, sessionScope: generalOnly ? 'GENERAL' : undefined }, signal)
          return { nextCursor: result.nextCursor, options: result.items.map(item => {
            const group = catalogGroups[item.regionCode ?? (item.kind === 'CARDIO' ? 'CARDIO' : 'OTHER')]
            return { id: item.key, name: item.name, description: item.aliases.join(' · ') || group.label,
              icon: <ExerciseIcon kind={group.icon} /> }
          }) }
        }
        const result = await api.closedRoutineCandidates({ userId, dataGeneration }, { q: term, cursor }, signal)
        return { nextCursor: result.nextCursor, options: result.items.filter(item => !generalOnly || !item.key.startsWith('deload:')).map(item => ({
          id: item.key, name: item.name,
          description: (item.key.startsWith('deload:') ? '디로딩 · ' : '') + dateInZone(new Date(item.lastClosedAt), timeZone),
        })) }
      })
      if (abort.signal.aborted) return
      setPage(old => {
        const rows = new Map((cursor && old?.key === key ? old.options : []).map(option => [option.id, option]))
        next.options.forEach(option => rows.set(option.id, option))
        return { key, options: [...rows.values()], nextCursor: next.nextCursor }
      })
      setError(undefined)
    } catch (error) {
      if (abort.signal.aborted) return
      const denied = boundaryError(error) || readAccessDenied(error)
      if (denied) setPage(undefined)
      setError({ key, issue: readFailure(error, loadIssue),
        cursor: denied || (error as { code?: string })?.code === 'INVALID_REQUEST' ? undefined : cursor })
      if (boundaryError(error)) invalid.current(error)
    } finally {
      if (flight.current === abort) flight.current = null
      setPending(value => value === attempt ? undefined : value)
    }
  }, [active, api, dataGeneration, exercise, key, regionCode, statistics, term, timeZone, userId, generalOnly, scopedCandidates, search.scope])

  useEffect(() => {
    if (!active) return
    const timer = window.setTimeout(() => void load(), term ? 160 : 0)
    return () => {
      window.clearTimeout(timer)
      flight.current?.abort()
      flight.current = null
    }
  }, [active, load, term])

  return <SearchList scopes={scopes} scope={search.scope} renderScope={control => <SearchScopePopover {...control} />}
    onScope={value => onChange({ ...search, scope: value === 'EXERCISE' ? 'EXERCISE' : 'ROUTINE', query: '', selected: null })}
    tags={exercise ? { label: '운동 부위', options: regions, selected: search.region,
      onSelect: region => onChange({ ...search, region, selected: null }) } : undefined}
    query={search.query} onQuery={query => onChange({ ...search, query, selected: query === search.selected?.name ? search.selected : null })}
    onSearchOpenChange={onOpen} clearClosesSearch options={current?.options ?? []} loading={busy && !current}
    resultsPending={busy && !!current && !pending?.cursor} issue={failure?.issue} disabled={!enabled}
    onSelect={id => {
      const option = current?.options.find(row => row.id === id)
      if (option) onChange({ ...search, query: '', selected: { id, name: option.name } })
    }}
    selected={search.selected?.name} onClear={() => onChange({ ...search, query: '', selected: null })}
    resultsFooter={failure ? <RefreshButton loading={busy} failure={failure.issue} onRefresh={() => void load(failure.cursor)} />
      : current?.nextCursor && <Button loading={busy && !!pending?.cursor} disabled={busy && !pending?.cursor}
        onClick={() => void load(current.nextCursor!)}>후보 더 불러오기</Button>} />
}
