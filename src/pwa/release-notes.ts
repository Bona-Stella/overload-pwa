export type ReleaseNote = { title: string; items: string[] }

export const releaseNotes: ReleaseNote[] = [
  { title: '로그인 기기와 운동 상태 확인', items: [
    '브라우저 저장소를 잃은 뒤에도 로그인 기기와 현재 운동의 편집 상태를 각각 확인할 수 있어요.',
    '기존 운동 기록과 로그인 상태를 유지한 채 업데이트할 수 있어요.',
  ] },
]
