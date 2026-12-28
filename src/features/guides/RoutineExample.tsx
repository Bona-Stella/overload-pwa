import { useRef, useState } from 'react'
import { Button } from '../../components/ui.tsx'
import { Dialog } from '../../components/Dialog.tsx'
import { PresetHeader, PresetNavigation } from '../workout-online/PresetControls.tsx'
import { RoutineCards } from '../workout-online/RoutineCards.tsx'
import { RoutineDetail } from '../workout-online/RoutineDetail.tsx'
import { sameAssignments } from '../workout-online/routine-schedule.ts'
import { GuideEditor } from './GuideEditor.tsx'
import type { DayPosition } from './GuideEditor.tsx'
import { GuideLayer } from './GuideLayer.tsx'
import { ExamplePage } from './GuideRun.tsx'
import type { ExampleProps } from './guide-run.ts'
import { dayGroup, firstCard, routineSteps, unchangedSteps } from './routine.ts'
import { assignments, exampleRoutines, exampleSchedule, summary, suggestedDays, type Draft } from './routines.ts'

const ignore = () => {}
// Keep the active menu inside the cutout, regardless of the card that opened it.
const steps = routineSteps.map(item => item.step === 2 ? {
  ...item, interactiveGroup: 'div:has(> article [data-routine-detail])',
  target: firstCard + ':not(:has(~ article [data-open=true]))',
} : item)

export default function RoutineExample(run: ExampleProps) {
  const { step } = run
  const [routines, setRoutines] = useState(exampleRoutines)
  const [defaults] = useState(() => suggestedDays(routines))
  const [schedule, setSchedule] = useState(exampleSchedule)
  const [draft, setDraft] = useState<Draft>({})
  const [filled, setFilled] = useState(step === 5)
  const [position, setPosition] = useState<DayPosition>()
  const [detail, select] = useState<string>()
  const [edit, change] = useState<{ id: string; name: string; remove?: boolean }>()
  const [notice, setNotice] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const viewed = schedule.presets[0]
  const data = { routines, schedule }
  const initial = assignments(routines, draft, filled ? defaults : undefined)
  const unchanged = step === 5 && sameAssignments(viewed.assignments, initial)
  const move = (next: number) => {
    if (step === 4) {
      const row = root.current?.querySelector(dayGroup + ' > [data-spot-target]')
      if (row?.parentElement) setPosition({ index: [...row.parentElement.children].indexOf(row),
        width: innerWidth, height: innerHeight, scroll: scrollY })
    }
    if (next === 5) setFilled(true)
    setNotice('')
    run.move(next)
  }
  const current = routines.find(row => row.id === detail)
  const manage = (id: string, remove = false) => {
    const row = routines.find(item => item.id === id)
    if (row) change({ id, name: row.name, remove })
  }
  const apply = () => {
    if (!edit) return
    if (edit.remove) {
      setRoutines(rows => rows.filter(row => row.id !== edit.id))
      const remaining = viewed.assignments.filter(row => row.routineId !== edit.id)
      setSchedule({ ...schedule, presets: [{ ...viewed, assignments: remaining }] })
    } else setRoutines(rows => rows.map(row => row.id === edit.id ? { ...row, name: edit.name.trim() } : row))
    change(undefined)
  }
  if (current) return <ExamplePage run={run} onBack={() => select(undefined)}>
    <RoutineDetail routine={current} exercises={[]} activities={[]} manufacturers={[]} memoActive={false}
      presets={schedule.presets} managementBlocked onBack={() => select(undefined)} />
  </ExamplePage>
  return <div ref={root}>
    <GuideLayer run={{ ...run, move }} steps={unchanged ? unchangedSteps : steps} notice={notice}>
      <section className="stack workout-online" aria-label="루틴" data-tab-overview={step <= 3 || undefined}>
        {step <= 3 ? <RoutineCards summaries={step === 1 ? [] : routines.map(summary)} busy={false}
          week={viewed} onSelect={select} onNew={() => move(2)} onEdit={id => manage(id)}
          onDelete={routines.length > 1 ? id => manage(id, true) : undefined}
          presetHeader={viewToggle => <PresetHeader schedule={schedule} viewed={viewed} busy={false} readOnly={false}
            viewToggle={viewToggle} />}
          presetNavigation={<PresetNavigation schedule={schedule} viewed={viewed} busy={false} readOnly onView={ignore} onAdd={ignore} />}
          schedule={<button type="button" className="outline full action-pill" data-schedule-edit onClick={() => move(4)}>주간 일정 편집</button>} />
          : <GuideEditor key={step} data={data} initial={initial} position={step === 4 ? position : undefined}
            onPick={(index, id) => setDraft(values => ({ ...values, [index]: id }))}
            onBack={() => move(3)} onSave={values => {
              setSchedule({ ...schedule, presets: [{ ...viewed, assignments: values }] })
              setNotice('예시 일정에 저장했어요. 실제 일정은 바뀌지 않아요.')
            }} />}
      </section>
      {edit && <Dialog title={edit.remove ? '루틴을 삭제할까요?' : '루틴 수정'} onClose={() => change(undefined)}>
        <div className="stack">
          {edit.remove ? <p>{edit.name} 루틴을 예시 목록에서 삭제해요.</p> :
            <label>루틴 이름<input maxLength={30} value={edit.name} onChange={event => change({ ...edit, name: event.target.value })} /></label>}
          <Button variant="primary" onClick={apply} disabled={!edit.name.trim()}>{edit.remove ? '삭제' : '저장'}</Button>
        </div>
      </Dialog>}
    </GuideLayer>
  </div>
}
