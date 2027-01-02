export type ReleaseNote = { title: string; items: string[] }

/** Newest first. The official history starts with v0.17.0, the close of the second development round. */
export const releaseHistory: { version: string; date: string; notes: ReleaseNote[] }[] = [
  { version: '0.17.1', date: '2027-01-02', notes: [
    { title: '첫 주 달성 인정과 사용 가이드', items: [
      '첫 일정을 등록한 주에도 배정한 루틴을 수행하면 달성으로 인정해요.',
      '홈과 기록의 날짜 표시와 범례를 알아보기 쉽게 정리했어요.',
      '설정의 사용 가이드에서 웹의 상세 사용 가이드를 열 수 있어요.',
    ] },
  ] },
  { version: '0.17.0', date: '2026-12-31', notes: [
    { title: 'OVERLOAD 첫 번째 테스트 버전', items: [
      '나만의 운동 루틴과 주간 일정을 관리할 수 있어요.',
      '운동 중 세트와 휴식 시간을 기록할 수 있어요.',
      '운동 기록과 통계를 통해 성장 과정을 확인할 수 있어요.',
      '증량 추천과 디로딩 분석을 활용할 수 있어요.',
      '데모를 통해 주요 기능을 직접 체험할 수 있어요.',
    ] },
  ] },
]
