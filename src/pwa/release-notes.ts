export type ReleaseNote = { title: string; items: string[] }

export const releaseNotes: ReleaseNote[] = [
  { title: '홈', items: ['일반·디로딩 홈에서 같은 크기의 로고를 사용하고, 진행 일차를 “디로딩 · 1일차” 형식으로 표시해요.', '운동 완료와 휴식 안내가 같은 카드 규격을 사용해요.'] },
  { title: '디로딩', items: ['방식 선택에서 남은 날짜를 가운데에 표시해요.', '완료 상세는 완료 정보와 일반 모드 복귀를 보여줘요.', '화면의 루틴 용어를 통일했어요.'] },
]
