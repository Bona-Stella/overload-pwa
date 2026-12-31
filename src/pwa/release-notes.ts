export type ReleaseNote = { title: string; items: string[] }

/**
 * Newest first. The official history starts with v0.17.0.
 * The entry below only describes the review build of the same version. Replace it with the first official entry.
 */
export const releaseHistory: { version: string; date: string; notes: ReleaseNote[] }[] = [
  { version: '0.16.8', date: '2026-12-31', notes: [
    { title: '앱 안정성 개선', items: ['운동 중 입력과 화면 전환의 안정성을 개선했어요.', '일부 화면과 안내 문구를 정리했어요.'] },
  ] },
]
