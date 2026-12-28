import main from '../statistics/RecordMain.module.css'

const recent = '[aria-label="최근 7일 운동 기록"]'
export function recordSteps(id: string) {
  return [
    { label: '이번 주 요약', target: '.' + main.weeklySummary + '[aria-busy=false]',
      title: '이번 주 운동을 확인하세요', body: '이번 주 운동 달성률과 운동 시간, 웨이트 세트 수, 유산소 시간을 한눈에 확인할 수 있어요.' },
    { label: '운동 분석', target: '[aria-label="운동 분석 메뉴"]',
      title: '운동의 변화를 살펴보세요', body: '운동량과 중량의 변화부터 근육별 운동 계획과 실제 운동량까지 확인할 수 있어요.' },
    { label: '최근 운동 상세', target: recent + ' button[data-session-id="' + CSS.escape(id) + '"]',
      title: '운동 기록을 자세히 확인하세요', body: '최근 운동을 누르면 운동별로 수행한 중량과 횟수, 세트별 기록을 확인할 수 있어요.' },
    { label: '전체 보기', target: recent + ' > div:first-child button',
      title: '지난 운동 기록도 찾아보세요', body: '전체 보기에서 날짜별 운동 기록을 확인하거나 루틴과 운동 이름으로 검색할 수 있어요.' },
  ].map((item, i) => ({ ...item, step: i + 1, label: 'STEP ' + (i + 1) + ' ' + item.label,
    example: true, scrollTarget: i < 2, radius: 12 }))
}
