import { useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import type { CatalogExercise, StandardExercise } from './types.ts'
import { browseExercises, catalogGroups, catalogRowGroup } from './catalog-browse.ts'
import type { CatalogGroup } from './catalog-browse.ts'
import { ExerciseIcon } from '../../components/ExerciseIcon.tsx'
import {useExerciseDetails} from '../../components/search-detail-context.ts'
import { SearchList } from '../../components/SearchList.tsx'
import '../statistics/statistics.css'

type SearchExercise = StandardExercise & Partial<Pick<CatalogExercise, 'exerciseType' | 'cardioKind'>>

/** Catalog matching and icons stay domain-specific; all search controls and rows are shared. */
export function ExerciseSearch<T extends SearchExercise>({ exercises, onSelect, disabled = false, autoFocus = false, onCancel, loading = false, failed = false, resetOnSelect = true, defaultOpen = false, showQueryClear = false, selectionPending = false, openDetailAfterClose }: {
  exercises: T[]; onSelect: (exercise: T, event: MouseEvent<HTMLButtonElement>) => void; disabled?: boolean; autoFocus?: boolean; onCancel?: () => void
  loading?: boolean; failed?: boolean; resetOnSelect?: boolean; defaultOpen?: boolean; showQueryClear?: boolean
  selectionPending?: boolean; openDetailAfterClose?: (open: (trigger: HTMLButtonElement) => void) => void
}) {
  const detail=useExerciseDetails()
  const [query,setQuery]=useState(''),[filter,setFilter]=useState<CatalogGroup|'ALL'>('ALL')
  const results=useMemo(()=>browseExercises(exercises,query,filter),[exercises,query,filter])
  return <div className="exercise-search" onKeyDown={e=>{if(e.key==='Escape'&&!e.nativeEvent.isComposing)onCancel?.()}}>
    <SearchList defaultOpen={defaultOpen} showQueryClear={showQueryClear} tags={{label:'운동 부위',options:[{id:'ALL',name:'전체'},...Object.entries(catalogGroups).map(([id,g])=>({id,name:g.label}))],selected:filter,onSelect:id=>setFilter(id as CatalogGroup|'ALL')}}
      onDetail={(id, event) => {
        const exercise = results.find(e => e.id === id)
        if (!exercise) return
        const open = (trigger: HTMLButtonElement) => detail?.({ id, exerciseId: id, name: exercise.name, description: '' }, trigger)
        if (openDetailAfterClose) { if (detail) openDetailAfterClose(open) }
        else if (!resetOnSelect) onSelect(exercise, event)
        else { onCancel?.(); open(event.currentTarget) }
      }}
      resultsLabel="표준 운동 목록" closeOnSelect={resetOnSelect && !openDetailAfterClose} closeOnOutside={!openDetailAfterClose}
      resultsPending={selectionPending} query={query} onQuery={setQuery} onClear={()=>{setQuery('');setFilter('ALL')}} disabled={disabled} autoFocus={autoFocus}
      label="표준 운동 검색 · 이름 또는 별칭" loading={loading} issue={failed?'운동 목록을 불러오지 못했어요.':undefined}
      emptyTitle={exercises.length ? '검색 결과가 없어요' : '등록된 표준 운동이 없어요'}
      options={results.map(exercise=>{const first=exercise.muscles?.find(muscle=>muscle.id===exercise.firstPrimaryMuscleId),code=catalogRowGroup(exercise),group=catalogGroups[code];return{id:exercise.id,exerciseId:exercise.id,name:exercise.name,description:(code==='OTHER'?'부위 미분류':group.label)+' · '+(first?.name??'등록 정보 없음'),icon:<ExerciseIcon kind={exercise.cardioKind === 'STAIRS' ? 'stairs' : group.icon}/>}})}
      onSelect={(id,event)=>{const exercise=results.find(e=>e.id===id);if(exercise)onSelect(exercise,event);if(resetOnSelect&&!openDetailAfterClose)setQuery('')}} />
  </div>
}
