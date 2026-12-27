import { useState } from 'react'
import { Button } from '../../components/ui.tsx'
import { localToday } from '../statistics/period-selection.ts'
import { WorkoutFrame, RestActions } from '../workout-flow/WorkoutFrame.tsx'
import { WeightFocus } from '../workout-flow/WeightFocus.tsx'
import { ConfirmWorkoutAction, WeightChange } from '../workout-flow/WorkoutDialogs.tsx'
import type { SetResult, WeightFocusData } from '../workout-flow/types.ts'
import { ExampleSummary } from './ExampleSummary.tsx'
import { GuideLayer } from './GuideLayer.tsx'
import { ExamplePage } from './GuideRun.tsx'
import type { ExampleProps } from './guide-run.ts'
import { resumedSteps, workoutSteps } from './workout.ts'

const ignore = () => {}

function initial(): WeightFocusData {
  return { id: 'example', standardId: 'bench', name: '벤치 프레스', min: 8, max: 12, working: '40',
    approved: '40', mode: 'approved', manufacturerId: null, loadType: 'PLATE',
    sets: [10, 8, 9].map((reps, index) => ({ id: index + 1, draft: { kg: '40', reps: String(reps) }, repsInitial: true })) }
}

function result(weight: WeightFocusData, reps: number): SetResult {
  return { at: 0, kg: weight.working, reps, manufacturerId: null, loadType: 'PLATE', mode: weight.mode, additionalKg: null }
}

export default function WorkoutExample(run: ExampleProps) {
  const [today] = useState(localToday)
  const [draft, setDraft] = useState(initial)
  const [direct, record] = useState<SetResult[]>([])
  // Frozen guide time. Only explicit user actions change it.
  const [remaining, rest] = useState(10)
  const [modal, open] = useState<'weight' | 'end'>()
  const [summary, show] = useState<'example' | 'direct'>()
  const [advance, advanceAfterInput] = useState(false)
  const { step } = run
  const resting = step === 5 && remaining > 0
  const resumed = step === 5 && !resting
  const final = step === 6
  const complete = direct.length === 3
  const demo = final && !complete
  const display = demo ? initial() : draft
  const finished = demo ? [11, 8, 9].map(reps => result(display, reps)) : direct
  const performed = resting && !direct.length ? [result(draft, Number(draft.sets[0].draft.reps))] : finished
  const weight = { ...display, sets: display.sets.map((set, i) =>
    ({ ...set, result: step >= 5 ? performed[i] : undefined })) }
  const move = (next: number) => {
    advanceAfterInput(false)
    if (next === 5 && (complete || !remaining)) rest(60)
    run.move(next)
  }
  const save = () => {
    if (advance || (complete && step !== 4)) return
    if (step === 4 && direct.length) { advanceAfterInput(true); return }
    const reps = Number(draft.sets[direct.length].draft.reps)
    const next = [...direct, result(draft, reps)]
    record(next)
    rest(60)
    if (step === 4 || next.length === 3) advanceAfterInput(true)
  }
  const end = () => {
    if (step === 6) show(demo ? 'example' : 'direct')
    else if (direct.length) open('end')
  }
  const close = () => show(undefined)
  if (summary) return <ExamplePage run={run} onBack={close}>
    <p className="muted small">{summary === 'example' ? '종료 예시' : complete ? '직접 체험' : '부분 종료'}</p>
    <ExampleSummary name="가슴·삼두" date={today} exercise={weight.name} results={summary === 'example' ? finished : direct} onBack={close} />
  </ExamplePage>
  const notice = step === 5 && !direct.length
    ? resting ? '예시 휴식이에요. 종료 후 1세트부터 직접 기록할 수 있어요.' : '예시 휴식이 끝났어요. 직접 체험은 1세트부터 시작해요.'
    : step === 4 && direct.length ? '1세트는 이미 기록했어요. 다시 눌러도 기록은 바뀌지 않아요.'
    : step === 5 && !complete ? <button type="button" onClick={end}>여기까지 운동 종료</button>
    : demo ? '종료 예시예요. 직접 기록한 세트는 그대로 유지돼요.' : undefined
  const actions = step === 1 ? <Button variant="primary" onClick={() => advanceAfterInput(true)}>운동 시작하기</Button>
    : final ? <Button variant="primary" onClick={end}>운동 종료 및 요약</Button>
    : resting ? <RestActions remaining={remaining} onEnd={() => complete ? move(6) : rest(0)}
        onExtend={() => rest(seconds => seconds + 30)} />
    : <Button variant="primary" onClick={save}>{resumed ? direct.length + 1 : 1}세트 완료</Button>
  return <GuideLayer run={{ ...run, move }} steps={resumed ? resumedSteps : workoutSteps} notice={notice} advance={advance}>
    <WorkoutFrame routine="가슴·삼두" deload={false} workoutMs={step === 1 ? 0 : final ? 720000 : 120000}
      position={1} count={1} navigation={{ onGo: ignore }} onHome={ignore} onEnd={end}
      timerHeading={resting ? '남은 휴식' : '휴식 시간'} timerLabel={final ? '모든 종목 완료' : '휴식 없음'}
      timer={resting ? remaining * 1000 : undefined} actions={actions}>
      <WeightFocus weight={weight} position={1} deload={false} preparing={step === 1} completionProtected={step === 1}
        description="원판 중량" manufacturers={[]} resting={resting} editing={false} memoContent={null} editTools={null}
        approvalNote="승인 요청 예시" onList={ignore} onEnd={end} onEdit={ignore}
        onWeight={() => open('weight')} onUndo={ignore} onExcludeSet={ignore} onAddSet={ignore} onComplete={save}
        onReps={(id, reps) => setDraft(value => ({ ...value, sets: value.sets.map(set =>
          set.id === id ? { ...set, draft: { ...set.draft, reps }, repsInitial: false } : set) }))} />
    </WorkoutFrame>
    {modal === 'weight' && <WeightChange weight={draft} progressionAllowed onClose={() => open(undefined)}
      progressionNote="승인 요청 예시이며 실제 루틴과 승인 중량은 바뀌지 않아요."
      onSave={(kg, mode) => { setDraft({ ...draft, working: kg, mode }); open(undefined) }} />}
    {modal === 'end' && <ConfirmWorkoutAction title="운동을 종료할까요?" action="운동 종료 및 요약"
      message="직접 기록한 세트만 예시 요약에 표시해요." onClose={() => open(undefined)}
      onConfirm={() => { open(undefined); show('direct') }} />}
  </GuideLayer>
}
