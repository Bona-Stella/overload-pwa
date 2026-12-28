import { DropdownField, SelectDropdown } from '../../components/common-ui/SelectDropdown.tsx'
import filterTags from '../../components/common-ui/FilterTags.module.css'
import { Button } from '../../components/ui.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { presetNumber } from '../workout-online/preset-schedule.ts'
import type { PresetSchedule } from '../workout-online/preset-schedule.ts'
import type { ReactNode } from 'react'
import { Dialog } from '../../components/Dialog.tsx'
import { DayChangeRows } from '../../components/common-ui/ValueRows.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { sameAssignments } from '../workout-online/routine-schedule.ts'
import { useEffect, useRef, useState } from 'react'
import { navigateBack, useNavigationGuard } from '../../app/navigation.ts'
import type { RoutineList } from '../workout-online/types.ts'
import type { Assignment } from './weekly-schedule.ts'

import { routineTags } from '../home/tags.ts'
import styles from '../workout-online/Routine.module.css'

const weekdays = ['월', '화', '수', '목', '금', '토', '일']
type ScheduleSlot = { slot: number; label: string; locked?: boolean; emptyLabel?: string }
const weekSlots: ScheduleSlot[] = weekdays.map((name, index) => ({ slot: index + 1, label: `${name}요일` }))

export function ScheduleEditor({ state, routines, busy, savedReturning, readOnly = false, readRetry, onSave, onCancel, preset, navigationKey, datedSlots, lockedSummaries = [], backLabel = '루틴으로' }: {
  state: { assignments: Assignment[] }; routines: RoutineList['routines']; busy: boolean; readOnly?: boolean; readRetry?: ReactNode
  onSave: (assignments: Assignment[]) => void | Promise<boolean>; onCancel: () => void; navigationKey?: string
  preset?: { controls: (leave: (action: () => void) => void) => ReactNode; onReload?: () => void; priorityId?: string; stale: boolean; initialApply?: boolean }
  datedSlots?: ScheduleSlot[]
  lockedSummaries?: RoutineList['routines']
  backLabel?: string
  savedReturning?: boolean
}) {
  const [draft, setDraft] = useState<Assignment[]>(() => state.assignments.map(a => ({ ...a })))
  const [filter, setFilter] = useState('all')
  const tags = routineTags.filter(tag => routines.some(r => r.tag === tag))
  const assignedIds = new Set(state.assignments.map(a => a.routineId))
  const priority = preset?.priorityId ? routines.find(r => r.id === preset.priorityId) : undefined
  const candidates = routines.filter(r => r.id !== priority?.id).filter(r => filter === 'all' || (filter === 'assigned' ? assignedIds.has(r.id) : filter === 'unassigned' ? !assignedIds.has(r.id) : r.tag === filter.slice(4)))
  const [confirm, setConfirm] = useState(false)
  const dirty = !sameAssignments(state.assignments, draft)
  const saved = useRef(false)
  const [ask, confirmation] = useConfirmation()
  const confirmChanges = !!preset || !!datedSlots
  const canLeave = (duringTraversal = false) => savedReturning || !confirmChanges || !dirty || ask({ title: '일정 배정 변경을 버릴까요?',
    description: <p>이미 저장한 요일 배정은 유지돼요.</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal,
  })
  useNavigationGuard(() => !navigationKey || saved.current || savedReturning || !busy && canLeave(true), navigationKey)
  const leave = async (action: () => void) => { if (await canLeave()) action() }
  const close = () => {
    if (navigationKey) navigateBack(() => leave(onCancel))
    else leave(onCancel)
  }
  const filters = useRef<HTMLFieldSetElement>(null)
  useEffect(() => { filters.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus() }, [])
  const assignmentFilter = filter === 'assigned' || filter === 'unassigned'
  const tagFilter = filter.startsWith('tag:')
  const canSave = !readOnly && !preset?.stale
    && (datedSlots ? dirty : !preset || dirty || preset.initialApply)
  const canSubmit = !busy && canSave
  const slots = datedSlots ?? weekSlots
  const changeAssignment = (slot: number, routineId: string) => {
    setDraft(values => [...values.filter(assignment => assignment.dayOfWeek !== slot), ...(routineId ? [{ dayOfWeek: slot, routineId }] : [])]
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek))
  }
  return <form className={styles.scheduleEditor} aria-label="주간 일정 편집" onSubmit={e => { e.preventDefault(); if (canSubmit) { if (confirmChanges) setConfirm(true); else onSave(draft) } }}>
    <RecordSubpageHeader title="주간 일정 편집" onBack={close} backLabel={backLabel} backDisabled={busy && !savedReturning} />
    {preset?.controls(leave)}
    <fieldset ref={filters} className={styles.candidateFilters} aria-label="루틴 후보 필터" disabled={readOnly} inert={busy}>
      <SelectDropdown label="배정 유무" variant="filter" value={assignmentFilter ? filter : undefined} selected={assignmentFilter}
        disabled={readOnly} options={[{ id: 'assigned', name: '배정 완료' }, { id: 'unassigned', name: '배정 미완료' }]} onChange={setFilter} />
      <SelectDropdown label="태그" variant="filter" value={tagFilter ? filter : undefined} selected={tagFilter}
        disabled={readOnly || !tags.length} options={tags.map(tag => ({ id: `tag:${tag}`, name: tag }))} onChange={setFilter} />
      <button type="button" className={filterTags.chip} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}><span>전체 보기</span></button>
    </fieldset>
    <fieldset className={styles.scheduleDays} disabled={readOnly} inert={busy}>{slots.map(({ slot, label, locked, emptyLabel = '휴식' }) => {
      const assigned = draft.find(a => a.dayOfWeek === slot)?.routineId ?? ''
      const shown = candidates
      const options = [
        ...(priority ? [{ id: priority.id, name: `새 루틴 · ${priority.name}`, starred: true }] : []),
        { id: '', name: emptyLabel },
        ...(assigned && assigned !== priority?.id && !shown.some(r => r.id === assigned)
          ? [{ id: assigned, name: (routines.find(r => r.id === assigned) ?? lockedSummaries.find(r => r.id === assigned))?.name ?? '사용할 수 없는 루틴 · 변경 필요' }] : []),
        ...shown,
      ]
      return <div className={styles.scheduleDay} key={slot}>
        <span>{label}</span>
        <SelectDropdown label={`${label} 루틴`} value={assigned} options={options} disabled={readOnly || locked}
          onChange={routineId => changeAssignment(slot, routineId)} />
      </div>
    })}</fieldset>{readRetry || (preset?.onReload
      ? <Button type="button" variant="primary" data-toast-clear pending={busy} onClick={() => { if (preset.onReload) void leave(preset.onReload) }}>최신 일정 확인</Button>
      : <Button type="submit" variant="primary" data-toast-clear disabled={!canSave} pending={busy}>일정 저장</Button>)}
    {confirm && canSubmit && <Dialog title="주간 일정 변경 확인" tone="info" onClose={() => setConfirm(false)}>
      {!dirty && <p>모든 요일을 휴식으로 적용해요.</p>}<DayChangeRows rows={slots.flatMap(({ slot, label, emptyLabel = '휴식' }) => {
      const before = state.assignments.find(a => a.dayOfWeek === slot)?.routineId
      const after = draft.find(a => a.dayOfWeek === slot)?.routineId
      const nameFor = (id?: string) => id ? (routines.find(r => r.id === id) ?? lockedSummaries.find(r => r.id === id))?.name ?? '사용할 수 없는 루틴' : emptyLabel
      return before === after ? [] : [{ id: String(slot), day: label, before: nameFor(before), after: nameFor(after) }]
    })} /><div className="row"><Button type="button" variant="neutral" onClick={() => setConfirm(false)}>취소</Button><Button type="button" variant="primary" onClick={async () => {
      setConfirm(false)
      if (await onSave(draft) && navigationKey) { saved.current = true; navigateBack(onCancel) }
    }}>저장</Button></div></Dialog>}
    {confirmation}
  </form>
}
export function PresetAssignmentEditor({ base, current, id, priorityId, routines, busy, savedReturning, readOnly, readRetry, initialApply, onSelect, onReload, onSave, onClose, navigationKey, backLabel }: {
  base: PresetSchedule; current: PresetSchedule | undefined; id: string; priorityId?: string; routines: RoutineList['routines']
  busy: boolean; readOnly: boolean; readRetry?: ReactNode; initialApply?: boolean; onSelect: (id: string) => void; onReload: () => void; onSave: (assignments: Assignment[]) => void | Promise<boolean>; onClose: () => void; navigationKey?: string
  backLabel?: string
  savedReturning?: boolean
}) {
  const preset = base.presets.find(p => p.id === id)!
  const latest = current?.presets.find(p => p.id === id)
  const stale = base.version !== current?.version || preset.version !== latest?.version
  const options = current?.presets ?? base.presets
  return <ScheduleEditor key={id + ':' + base.version + ':' + preset.version} state={preset} routines={routines} busy={busy} savedReturning={savedReturning} readOnly={readOnly} readRetry={readRetry} navigationKey={navigationKey}
    preset={{ priorityId, stale, initialApply, onReload: stale && current ? onReload : undefined, controls: leave => <div inert={busy}>
      <DropdownField label="편집할 주간 일정" value={id} disabled={!current || !!readRetry}
        options={[
          ...(!options.some(p => p.id === id) ? [{ id, name: '삭제된 일정', disabled: true }] : []),
          ...options.map((p, index) => ({ id: p.id, name: `${presetNumber(index)} · ${p.name}` })),
        ]} onChange={next => { void leave(() => onSelect(next)) }} />
    </div> }}
    onSave={onSave} onCancel={onClose} backLabel={backLabel} />
}
