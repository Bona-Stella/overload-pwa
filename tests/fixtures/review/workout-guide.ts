import flow from '../../../src/features/workout-flow/WorkoutFlow.module.css'
import { initialOnboardingData, performed } from './onboarding-data.ts'
import { restSeconds } from '../../../src/features/workout-local/model.ts'
import { defaultRestAlerts } from '../../../src/features/workout-flow/rest-alerts.ts'
import { changeWeight, reviewSettings, startReview } from './workout-model.ts'
import type { ReviewSession } from './workout-model.ts'

const action = '[data-workout-phase-footer] > button.primary'
const reps = '[data-set-input="1"]'
export const workoutSteps = [
  { target: action, label: '운동 시작하기', title: '운동을 시작해 보세요',
    body: '운동 준비가 끝나면 운동 시작하기를 눌러 세트 기록을 시작하세요.' },
  { target: '[aria-label="진행 중량"]', label: '진행 중량', title: '운동할 무게를 확인하세요',
    body: '중량 변경을 누르면 오늘 사용할 무게를 조절할 수 있어요.' },
  { target: reps, label: '횟수 입력', title: '실제 수행한 횟수를 입력하세요',
    body: '−와 + 버튼으로 횟수를 조절하거나 숫자를 눌러 직접 입력할 수 있어요.' },
  { target: action, label: '세트 완료', title: '세트 기록을 저장하세요',
    body: '세트 완료를 누르면 입력한 무게와 횟수가 기록되고 휴식이 시작돼요.' },
  { target: '[data-workout-phase-footer] > div:has(> button.primary)', includePrevious: '.' + flow.prepare, label: '휴식 타이머', title: '세트 사이에 휴식하세요',
    body: '휴식 시간을 30초씩 늘리거나 준비가 끝나면 바로 휴식을 종료할 수 있어요.' },
  { target: action, label: '운동 종료 및 요약', title: '운동을 마무리하세요',
    body: '모든 운동을 마치면 운동 종료 및 요약을 눌러 오늘의 운동 결과를 확인하세요.' },
].map((item, i) => ({ ...item, step: i + 1, label: 'STEP ' + (i + 1) + ' ' + item.label,
  example: true, radius: 11, fixed: i !== 1 && i !== 2 }))
export const resumedSteps = workoutSteps.map(item => item.step === 5 ? { ...item, target: '[data-active] [data-set-input]', fixed: false, secondary: action,
  title: '다음 세트를 기록하세요', body: '실제 수행한 횟수를 입력한 뒤 세트 완료를 눌러 주세요.' } : item)

const cases: [string, string, number | null][] = [
  ['start', '운동 수행 가이드 처음부터', 1],
  ...workoutSteps.map(({ step, label }): [string, string, number] => ['step-' + step, label, step]),
  ['weight', '중량 변경 화면', 2], ['today', '오늘만 중량 변경 후', 2],
  ['wheel', '횟수 입력 휠', 3], ['direct', '횟수 직접 입력', 3],
  ['first-set', '첫 세트 직접 완료 후', 5], ['rest-10', '휴식 10초 전', 5],
  ['rest-end', '휴식 종료 직전', 5], ['extended', '30초 연장 후', 5],
  ['manual', '수동 휴식 종료 후', 5], ['expired', '자연 만료 후', 5],
  ['last', '마지막 세트 완료 후', 6], ['partial', '미완료 종목 종료 확인', null],
  ['summary', '정상 종료 후 요약', null], ['complete', '완료 후 원본', null],
  ['skip', '건너뛰기 후 원본', null], ['preserve', '진행 운동과 입력 초안 보존', 1],
  ['linked', '홈 가이드부터 체험', null], ['last-ready', '마지막 세트 기록 직전', null],
  ['multiple', '두 번째 웨이트 종목 자동 이동', null], ['practice', '가이드 없이 예시 운동 수행', null],
]
export const workoutCases = cases.map(([id, title, step], i) => ({ id, title, step, number: String(i + 1).padStart(2, '0') }))
export const workoutList = '?fixture=spotlight-workout'
export const workoutUrl = (id: string) => workoutList + '&scenario=' + id

export function exercise(session: ReviewSession, started: boolean) {
  return { ...session, warmup: false, weights: session.weights.map((w, i) => i ? w : { ...w, started }) }
}

// Navigation never calls finishSet or mutates the live session. This is a detached example.
export function restSample(input: ReviewSession, id: string) {
  const now = Date.now()
  const session = performed(input, now - 1000, 1)
  const w = session.weights[0]
  const set = w.sets[0]
  if (set.result) set.result = { ...set.result, kg: w.working, reps: Number(set.draft.reps), mode: w.mode }
  const duration = restSeconds(reviewSettings.rest, w.max)
  const left = id === 'rest-end' ? 2 : id === 'rest-11' ? 11 : id === 'rest-10' ? 10 : id === 'expired' ? 0 : id === 'extended' ? duration + 30 : duration
  w.rest = id === 'manual' ? undefined : { slot: set.id, ends: now + left * 1000, middleAt: defaultRestAlerts.middleAt }
  return session
}

// Keep the chosen working weight visible without copying any completed practice rows.
export function completionSample(full: ReviewSession, draft: ReviewSession) {
  const { working, mode } = draft.weights[0]
  return { ...full, weights: full.weights.map(weight => ({ ...weight, working, mode,
    sets: weight.sets.map(set => ({ ...set, draft: { ...set.draft, kg: working },
      result: set.result && { ...set.result, kg: working, mode } })),
  })) }
}

export function workoutSeed(id: string) {
  const query = new URLSearchParams(location.search)
  const plan = query.get('plan')
  const data = initialOnboardingData({ ...workoutCases[0], count: 2,
    plan: plan === 'assigned' || plan === 'rest' ? plan : 'none' })
  const [routine, other] = data.routines
  const now = Date.now()
  const fresh = () => exercise(startReview(routine, false, now - 60000, []), false)
  const original = id === 'preserve' ? restSample(fresh(), '') : fresh()
  if (id === 'preserve') {
    const w = original.weights[0]
    w.working = '42.5'
    w.mode = 'today'
    w.memo = '기존 운동 초안'
    w.sets[1].draft = { kg: '42.5', reps: '14' }
  }
  const first = fresh()
  const full = performed(fresh(), now - 1000)
  const draft = exercise(first, true)
  let practice = draft
  if (id === 'today') practice.weights[0] = changeWeight(practice.weights[0], '42.5', 'today')
  if (id === 'first-set') practice = restSample(practice, query.get('remaining') === '11' ? 'rest-11' : id)
  if (id === 'last') practice = full
  if (id === 'partial') practice = performed(practice, now - 1000, 1)
  if (id === 'last-ready' || id === 'multiple') {
    const multi = { ...routine, weightPlacements: [...routine.weightPlacements, ...other.weightPlacements] }
    practice = performed(startReview(id === 'multiple' ? multi : routine, false, now - 60000, []), now - 1000, 2)
    if (id === 'multiple') practice.weights[1] = startUnfinished(practice.weights[1])
  }
  const pending = id === 'preserve' ? { sessionId: original.id, slot: 1, result: original.weights[0].sets[0].result } : null
  return { data, original, pending, draft, practice, full }
}

function startUnfinished(weight: ReviewSession['weights'][number]) {
  return { ...weight, started: false, sets: weight.sets.map(set => ({ ...set, result: undefined })) }
}
