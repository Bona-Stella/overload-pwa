export type ReleaseNote = { title: string; items: string[] }

export const releaseNotes: ReleaseNote[] = [
  { title: '검색·디로딩·루틴 검수 완료', items: [
    '검색 결과를 갱신하는 동안 직전 목록을 유지해요.',
    '디로딩을 시작하면 홈을 최상단에서 열어요.',
    '루틴 웨이트 카드의 제조사·부하 방식과 세트·반복 입력을 열 중앙에 정렬했어요.',
  ] },
]
