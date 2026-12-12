export type ReleaseNote = { title: string; items: string[] }

export const releaseNotes: ReleaseNote[] = [
  { title: '기록과 통계', items: ['일반 운동과 디로딩 기록을 각 모드에서 확인할 수 있어요.', '운동량 추이 검색에서 실제 수행한 운동의 부위와 대표 근육을 보여줘요.', '측정되지 않은 전체 운동 시간은 0:00으로 표시해요.'] },
  { title: '디로딩 이력', items: ['공통 달력에서 디로딩 기간과 해당 월의 운동 기록을 확인할 수 있어요.'] },
]
