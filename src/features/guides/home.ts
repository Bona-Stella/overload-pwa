import home from '../home/Home.module.css'

export const homeSteps = [
  { step: 1, label: 'STEP 1 첫 루틴 준비', target: '.' + home.setupActions,
    title: '첫 루틴을 준비해 볼까요?', body: '평소 하던 운동으로 루틴을 만들거나, 저장해 둔 루틴을 가져오세요.' },
  { step: 2, label: 'STEP 2 오늘 할 루틴 선택', target: '.' + home.setupChooser, panel: '[data-dropdown-panel]', example: true, radius: 11,
    title: '오늘 할 루틴을 선택하세요', body: '주간 일정을 설정하지 않아도 원하는 루틴으로 바로 운동할 수 있어요.' },
  { step: 3, label: 'STEP 3 운동 시작', target: '[data-click-action="start"]', example: true,
    title: '운동은 이렇게 시작해요', body: '운동 시작을 누르면 세트별 무게와 횟수를 기록할 수 있어요.' },
] as const
