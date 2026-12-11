export type ReleaseNote = { title: string; items: string[] }

export const releaseNotes: ReleaseNote[] = [
  { title: '앱 관리', items: ['짧은 버전 확인은 결과를 바로 표시하고, 긴 확인은 문구가 움직이지 않는 진행 점을 표시해요.'] },
  { title: '안정성 개선', items: ['Safari에서 최신 앱 문서를 열고 기존 서비스 워커를 안전하게 바꿀 수 있어요.', '전용 검수 계정에 브라우저의 검수 연결 복구를 제공해요.'] },
]
