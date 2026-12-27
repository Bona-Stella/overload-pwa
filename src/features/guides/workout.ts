import flow from '../workout-flow/WorkoutFlow.module.css'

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
