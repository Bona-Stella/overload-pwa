import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Card, Button } from '../../components/ui.tsx'
import { CircleCheck, CircleCheckMark } from '../../components/common-ui/CircleCheck.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { SearchList } from '../../components/SearchList.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { usePublicDemo } from '../auth/context.ts'
import { DemoReadOnlyNotice } from '../demo/DemoReadOnlyNotice.tsx'
import { normalizeSearch } from '../workout-online/catalog.ts'
import type { Manufacturer } from '../workout-online/types.ts'
import type { ManufacturerPreferences } from '../workout-online/manufacturer-preferences.ts'
import type { RestExitGuard } from './RestSettings.tsx'
import catalog from '../workout-online/PublicCatalog.module.css'
import editor from '../workout-online/RoutineEdit.module.css'
import filters from '../../components/common-ui/FilterTags.module.css'
import search from '../../components/SearchList.module.css'
import styles from './ManufacturerSettings.module.css'
import buttonStyles from '../../components/ui.module.css'

const tabs = [{ id: 'all', name: '전체' }, { id: 'DOMESTIC', name: '국내' }, { id: 'FOREIGN', name: '해외' }]
const collator = new Intl.Collator('ko', { numeric: true })
const title = '사용 제조사 설정'

function selectedSet(value: ManufacturerPreferences, makers: Manufacturer[]) {
  return new Set([...(value.useAll ? makers.map(m => m.id) : value.selectedIds), ...value.lockedIds])
}

export function ManufacturerSettings({ manufacturers, preferences, onSave, onRead, onBack, onExitGuard, onEditingChange, backLabel = '설정으로 돌아가기' }: {
  manufacturers: Manufacturer[]; preferences: ManufacturerPreferences
  onSave: (base: ManufacturerPreferences, useAll: boolean, ids: string[], signal: AbortSignal) => Promise<ManufacturerPreferences>
  onRead: (signal: AbortSignal) => Promise<ManufacturerPreferences>
  onBack: (guard?: RestExitGuard) => void
  onExitGuard?: (guard: RestExitGuard | null) => void
  onEditingChange: (editing: boolean) => void
  backLabel?: string
}) {
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState('all')
  const [edit, setEdit] = useState<{ base: ManufacturerPreferences; ids: Set<string>; priority: Set<string> }>()
  const [operation, setOperation] = useState<'saving' | 'reading'>()
  const [conflict, setConflict] = useState(false)
  const flight = useRef<AbortController | undefined>(undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  const [confirm, dialog] = useConfirmation()
  const feedback = useSuccessToast(preferences.userId)
  const priority = useMemo(() => selectedSet(preferences, manufacturers), [preferences, manufacturers])
  const sortPriority = edit?.priority ?? priority
  const sorted = useMemo(() => [...manufacturers].sort((a, b) =>
    Number(sortPriority.has(b.id)) - Number(sortPriority.has(a.id))
    || collator.compare(a.name, b.name) || a.id.localeCompare(b.id)), [manufacturers, sortPriority])
  const base = edit?.base ?? preferences
  const saved = selectedSet(base, manufacturers)
  const selected = edit?.ids ?? saved
  const locked = new Set(base.lockedIds)
  const term = normalizeSearch(query)
  const results = sorted.filter(m => (region === 'all' || m.originRegion === region)
    && (normalizeSearch(m.name).includes(term) || !!m.englishName && normalizeSearch(m.englishName).includes(term)))
  const selectable = results.filter(m => !locked.has(m.id))
  const allInResults = selectable.length > 0 && selectable.every(m => selected.has(m.id))
  const dirty = !!edit && (selected.size !== saved.size || [...selected].some(id => !saved.has(id)))
  const canLeave = useCallback<RestExitGuard>((duringTraversal = false) => !flight.current && (!dirty || confirm({
    title: '제조사 선택 변경을 버릴까요?', description: <p>이미 저장한 제조사 선택은 유지돼요.</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal,
  })), [confirm, dirty])
  const editing = !!edit
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  useLayoutEffect(() => {
    onEditingChange(editing)
    return () => onEditingChange(false)
  }, [editing, onEditingChange])
  useLayoutEffect(() => {
    if (!editing || !onExitGuard) return
    onExitGuard(canLeave)
    return () => onExitGuard(null)
  }, [canLeave, editing, onExitGuard])
  useEffect(() => () => flight.current?.abort(), [])

  function toggle(items: Manufacturer[], checked: boolean) {
    if (flight.current) return
    setEdit(current => {
      if (!current) return current
      const ids = new Set(current.ids)
      for (const item of items) {
        if (locked.has(item.id)) continue
        if (checked) ids.add(item.id)
        else ids.delete(item.id)
      }
      return { ...current, ids }
    })
  }

  async function apply() {
    if (!edit || flight.current || !dirty && !conflict) return
    const abort = new AbortController()
    flight.current = abort
    setOperation(conflict ? 'reading' : 'saving')
    feedback.clear()
    try {
      if (conflict) {
        const latest = await onRead(abort.signal)
        if (abort.signal.aborted) return
        const merged = selectedSet(latest, manufacturers)
        for (const id of saved) if (!selected.has(id) && !latest.lockedIds.includes(id)) merged.delete(id)
        for (const id of selected) if (!saved.has(id)) merged.add(id)
        setEdit({ ...edit, base: latest, ids: merged })
        setConflict(false)
        feedback.show('최신 선택과 루틴 사용 상태를 불러왔어요. 저장할 내용을 확인해 주세요.', 'info')
        return
      }
      const useAll = manufacturers.length > 0 && manufacturers.every(m => selected.has(m.id))
      await onSave(base, useAll, useAll ? [] : [...selected].sort(), abort.signal)
      if (abort.signal.aborted) return
      setEdit(undefined)
      feedback.show('사용 제조사를 저장했어요.')
    } catch (error) {
      if (abort.signal.aborted) return
      const code = (error as { code?: string } | null)?.code
      if (code === 'MANUFACTURER_IN_USE' || code === 'MANUFACTURER_PREFERENCES_CONFLICT') {
        setConflict(true)
        feedback.show('다른 곳에서 선택이나 루틴이 변경됐어요. 최신 상태를 확인해 주세요.', 'warning')
      } else feedback.show('제조사 설정을 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.', 'error')
    } finally {
      flight.current = undefined
      if (!abort.signal.aborted) setOperation(undefined)
    }
  }

  function stopEditing() {
    if (flight.current) return
    setEdit(undefined)
    setConflict(false)
    feedback.clear()
  }

  const demo = usePublicDemo()
  const options = results.map(m => ({ id: m.id, name: m.name, description: '' }))
  return <section className={catalog.screen + ' ' + catalog.catalogList + (editing ? ' ' + styles.editing : '')} aria-label={title}>
    <RecordSubpageHeader title={title} backLabel={backLabel} headingRef={heading} backDisabled={!!operation}
      onBack={() => onBack(editing ? canLeave : undefined)} />
    <DemoReadOnlyNotice>데모에서는 설정을 확인할 수만 있어요.</DemoReadOnlyNotice>
    <Card className={catalog.catalogCard}>
      <div className={catalog.sectionHeader}>
        <h2>장비 제조사</h2>
        {!editing && <Button compact disabled={demo} className={buttonStyles.cardAction} onClick={() => { feedback.clear(); setEdit({ base: preferences, ids: priority, priority }) }}>편집</Button>}
      </div>
      <div className="exercise-search">
        <SearchList persistent showQueryClear query={query} onQuery={setQuery} onClear={() => setQuery('')}
          label="제조사 검색 · 한글 또는 영문" options={options} onSelect={() => {}}
          tags={{ label: '제조사 구분', hideLabel: true, options: tabs, selected: region, onSelect: setRegion }}
          filterAction={editing && <button type="button" className={filters.chip + ' ' + styles.bulk}
            data-chip-tone={allInResults ? 'recovery' : 'done'} disabled={!selectable.length || !!operation}
            data-button-pending={!!operation && selectable.length > 0 || undefined}
            onClick={() => toggle(selectable, !allInResults)}><span>{allInResults ? '전체 해제' : '전체 선택'}</span></button>}
          renderResults={() => <ul role="list" aria-label="제조사 목록" className={catalog.results + ' ' + search.results + ' ' + styles.results}>
            {results.map(m => {
              const routineCount = base.routineCounts[m.id] ?? 0
              return <li key={m.id}>
                <span className={catalog.resultText}><strong>{m.name}</strong>{m.englishName && <small className="muted" lang="en">{m.englishName}</small>}</span>
                <small className={styles.usage + ' muted'}>{routineCount > 0 ? `루틴 ${routineCount}개` : null}</small>
                {editing ? <CircleCheck label={m.name + (locked.has(m.id) ? ' 루틴 사용 중' : '')} checked={selected.has(m.id)} disabled={locked.has(m.id)}
                  pending={!!operation} onCheckedChange={checked => toggle([m], checked)} />
                  : <span className={styles.readCheck} data-locked={locked.has(m.id) || undefined} role="img"
                    aria-label={selected.has(m.id) ? '선택됨' : '미선택'}><CircleCheckMark checked={selected.has(m.id)} /></span>}
              </li>
            })}
          </ul>} />
      </div>
    </Card>
    {editing && <footer className={editor.footer + ' ' + styles.footer}>
      <Button pending={!!operation} onClick={stopEditing}>취소</Button>
      <Button variant="primary" disabled={!dirty && !conflict && !operation} loading={!!operation} keepLabelDuringLoading onClick={() => void apply()}>
        {conflict ? '최신 상태 다시 확인' : '변경사항 저장'}
      </Button>
    </footer>}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance={editing ? '92px' : 'var(--tabs-height, 56px)'} />
    {dialog}
  </section>
}
