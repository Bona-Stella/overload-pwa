import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CatalogDetail } from '../features/workout-online/PublicCatalog.tsx'
import { catalogDetailView } from '../features/workout-online/catalog-browse.ts'
import type { CatalogBrowseExercise } from '../features/workout-online/catalog-browse.ts'
import type { ExerciseDemoLoader, WorkoutApi } from '../features/workout-online/api.ts'
import { useAccountTier } from '../features/auth/context.ts'
import { boundaryError } from '../features/home/load.ts'
import { useDetailReturn } from '../features/history/useRecordDetailHistory.ts'
import { navigateBack, useScreenHistory } from '../app/navigation.ts'
import { usePageRead } from '../app/usePageRead.ts'
import { readFailure } from '../app/read-deadline.ts'
import { useSuccessToast } from './common-ui/useSuccessToast.ts'
import { Toast } from './common-ui/Toast.tsx'
import { SearchDetailContext as Context } from './search-detail-context.ts'

/** Prepare the existing catalog detail while keeping the underlying search visible. */
export function SearchExerciseDetails({ children, api, userId, preview = [], previewVideo, enabled = true, onInvalid, workout = false }: {
  children: ReactNode; api?: WorkoutApi; userId?: string; preview?: CatalogBrowseExercise[]; previewVideo?: ExerciseDemoLoader
  enabled?: boolean; onInvalid?: (error: unknown) => void; workout?: boolean
}) {
  const tier = useAccountTier()
  const owner = userId ?? 'preview'
  const [stored, setSelected] = useScreenHistory<{ id: string; name: string; source?: 'routine' | 'workout' } | null>('exercise-detail:' + owner, null)
  const [cache, setCache] = useState(() => ({ owner, details: new Map<string, CatalogBrowseExercise>() }))
  if (cache.owner !== owner) setCache({ owner, details: new Map() })
  const details = cache.details
  const selected = enabled && (!stored?.source || api && userId || details.has(stored.id) || preview.some(item => item.id === stored.id)) ? stored : null
  const [prepared, setPrepared] = useState<{ owner: string; detail: CatalogBrowseExercise }>()
  const heading = useRef<HTMLHeadingElement>(null)
  const remember = useDetailReturn(selected?.id, owner, { workout, restoreScroll: true })
  const pageRead = usePageRead(enabled && !selected)
  const feedback = useSuccessToast(enabled && !selected ? owner : null)
  useLayoutEffect(() => {
    if (selected) heading.current?.focus({ preventScroll: true })
  }, [selected])
  const loadDetail = useCallback(async (id: string, signal: AbortSignal) => {
    try { return catalogDetailView(await api!.exerciseDetail(userId!, id, signal)) }
    catch (error) {
      if (!signal.aborted && boundaryError(error)) onInvalid?.(error)
      throw error
    }
  }, [api, userId, onInvalid])
  const loadVideo = useCallback((id: string, signal: AbortSignal) => api!.exerciseDemoVideo(userId!, id, signal), [api, userId])
  const videoLoader = api && userId ? loadVideo : previewVideo
  const sample = selected ? preview.find(item => item.id === selected.id || !selected.source && item.name === selected.name) : undefined
  const seed: CatalogBrowseExercise = sample ?? {
    id: selected?.id ?? '', name: selected?.name ?? '', aliases: [], exerciseType: 'WEIGHT',
    recordMethod: 'SETS_REPS', instructionsKo: null, equipmentDescription: null,
  }
  const detail = prepared?.owner === owner && prepared.detail.id === selected?.id ? prepared.detail : undefined
  const backLabel = selected?.source === 'routine' ? '루틴 상세로 돌아가기' : selected?.source === 'workout' ? '운동 진행으로 돌아가기' : undefined
  return <Context value={(option, trigger, source) => {
    const id = option.exerciseId
    if (!id || !enabled || selected) return
    pageRead.cancel()
    feedback.clear()
    if (!source) remember(trigger)
    const route = { id, name: option.name, source }
    const show = () => {
      if (source) remember(trigger)
      setSelected(route)
    }
    if (!api || !userId || details.has(id)) {
      if ((!api || !userId) && source && !details.has(id) && !preview.some(item => item.id === id)) {
        feedback.show(readFailure(undefined, '운동 정보를 불러오지 못했어요.'), 'error')
        return
      }
      setPrepared(undefined)
      show()
      return
    }
    const sourceCurrent = () => !source || trigger.isConnected && !trigger.closest('[hidden], [inert], [data-swiping], [data-swipe-settling]')
      && !document.querySelector('dialog[open]')
    void pageRead.read(signal => loadDetail(id, signal), result => {
      details.set(id, result)
      if (!sourceCurrent()) return
      setPrepared({ owner, detail: result })
      show()
    }, error => { if (sourceCurrent()) feedback.show(readFailure(error, '운동 정보를 불러오지 못했어요.'), 'error') })
  }}>
    <div data-exercise-detail-source hidden={!!selected} inert={!!selected} style={selected ? undefined : { display: 'contents' }}>{children}</div>
    {selected && <CatalogDetail key={owner} exercise={!api || !userId ? details.get(selected.id) ?? seed : seed} headingRef={heading} backLabel={backLabel} onBack={() => navigateBack(() => setSelected(null, true))}
      loadDetail={api && userId ? loadDetail : undefined} loadVideo={tier === 'PLUS' ? videoLoader : undefined} detailCache={details} prepared={detail} />}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />
  </Context>
}
