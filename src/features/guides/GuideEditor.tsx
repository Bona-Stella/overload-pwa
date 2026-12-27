import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { PresetAssignmentEditor } from '../statistics/WeeklySchedulePanel.tsx'
import type { Assignment } from '../statistics/weekly-schedule.ts'
import type { Routine } from '../workout-online/types.ts'
import type { PresetSchedule } from '../workout-online/preset-schedule.ts'
import { dayGroup } from './routine.ts'
import { summary } from './routines.ts'

export type DayPosition = { index: number; width: number; height: number; scroll: number }

// The product editor snapshots its draft on mount. Then restore the real comparison
// base before paint, keeping the same preset ID/version and the editor's own draft.
export function GuideEditor({ data, initialApply, initial, position, onPick, onSave, onBack }: {
  data: { schedule: PresetSchedule; routines: Routine[] }
  initialApply?: boolean; initial: Assignment[]; position?: DayPosition
  onPick: (index: number, id: string) => void
  onSave: (values: Assignment[]) => void; onBack: () => void
}) {
  const { schedule, routines } = data
  const container = useRef<HTMLDivElement>(null)
  const [base, setBase] = useState(() => ({ ...schedule, presets: [{ ...schedule.presets[0], assignments: initial }] }))
  const mounted = useCallback((element: HTMLDivElement | null) => {
    container.current = element
    if (!element) return
    setBase(schedule)
    const rows = element.querySelectorAll(dayGroup + ' > div')
    const index = position?.index ?? 0
    rows[index]?.setAttribute('data-spot-target', '')
    // Restore a matching viewport before the layer measures and clamps the row.
    const sameSize = position?.width === innerWidth && position.height === innerHeight
    window.scrollTo({ top: sameSize ? position.scroll : 0, behavior: 'instant' })
  }, [position, schedule])
  useLayoutEffect(() => {
    const follow = () => {
      const group = container.current?.querySelector(dayGroup)
      const card = container.current?.closest('[data-guide-step="4"]')?.querySelector<HTMLElement>('[role=dialog]')
      if (!group || !card || !card.offsetHeight || group.querySelector('[data-open=true]')) return
      const rows = [...group.children]
      const firstVisible = scrollY <= 0 ? rows[0] : rows.find(row => row.getBoundingClientRect().top >= card.offsetHeight + 26)
      const current = group.querySelector('[data-spot-target]')
      if (!current || !firstVisible || firstVisible === current) return
      const rect = current.getBoundingClientRect()
      if (rect.top >= card.offsetHeight + 26 && rect.bottom <= innerHeight - 15) return
      current.removeAttribute('data-spot-target')
      firstVisible.setAttribute('data-spot-target', '')
    }
    window.addEventListener('scroll', follow)
    return () => window.removeEventListener('scroll', follow)
  }, [])
  const day = (target: EventTarget) => target instanceof Element ? target.closest(dayGroup + ' > div') : null
  const mark = (target: EventTarget) => {
    const row = day(target)
    if (!row || row.hasAttribute('data-spot-target')) return
    row.parentElement?.querySelector('[data-spot-target]')?.removeAttribute('data-spot-target')
    row.setAttribute('data-spot-target', '')
  }
  return <div ref={mounted} onFocusCapture={event => mark(event.target)} onClickCapture={event => {
    mark(event.target)
    const row = day(event.target)
    const option = event.target instanceof Element && event.target.closest<HTMLElement>('[role=option][data-value]')
    if (row?.parentElement && option) onPick([...row.parentElement.children].indexOf(row), option.dataset.value!)
  }}>
    <PresetAssignmentEditor base={base} current={schedule} id={schedule.activeId} routines={routines.map(summary)}
      busy={false} readOnly={false}
      initialApply={initialApply} onSelect={() => {}} onReload={() => {}}
      onClose={onBack} onSave={async values => { onSave(values); return true }} />
  </div>
}
