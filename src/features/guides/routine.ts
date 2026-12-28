export const dayGroup = 'form[aria-label="주간 일정 편집"] fieldset:last-of-type'
export const firstCard = '[data-general-list] article:has([data-routine-detail])'
export const save = 'form[aria-label="주간 일정 편집"] button[type="submit"]'
export const routineSteps = [
  { step: 1, label: 'STEP 1 새 루틴 만들기', target: '[data-general-list] > header button',
    title: '나만의 루틴을 만들어 보세요', body: '운동 종목과 세트, 목표 횟수를 설정해 자주 사용하는 루틴을 만들 수 있어요.' },
  { step: 2, label: 'STEP 2 저장된 루틴 관리', target: firstCard, panel: '[data-dropdown-panel]', radius: 18, example: true,
    title: '저장한 루틴을 관리해요', body: '루틴을 눌러 운동 구성을 확인하고, 더보기 메뉴에서 수정하거나 삭제할 수 있어요.' },
  { step: 3, label: 'STEP 3 주간 일정 편집', target: '[data-schedule-edit]', example: true,
    title: '매주 반복할 일정을 설정해 보세요', body: '요일별로 루틴을 배정하면 홈에서 오늘 할 운동을 바로 확인할 수 있어요.' },
  { step: 4, label: 'STEP 4 요일별 루틴 배정', group: dayGroup, panel: '[data-dropdown-panel]', radius: 12, example: true,
    target: dayGroup + ' > div[data-spot-target]',
    title: '운동할 요일을 선택하세요', body: '요일마다 원하는 루틴을 배정하고, 운동하지 않는 날은 휴식으로 설정하세요.' },
  { step: 5, label: 'STEP 5 일정 저장', target: save, example: true,
    title: '설정한 일정을 저장하세요', body: '진행 중인 주간 일정에 저장한 내용은 홈과 주간 일정에 반영돼요.' },
]
export const unchangedSteps = routineSteps.map(item => item.step === 5 ? {
  ...item, title: '저장할 변경 사항이 없어요',
  body: '모든 요일이 기존 일정과 같아요. 운동할 요일을 변경하려면 이전으로 돌아가세요.',
} : item)
