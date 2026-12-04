import type { ExecutionEnvironment, LoginDevice } from './api.ts'

export function currentExecutionEnvironment(standalone = globalThis.matchMedia?.('(display-mode: standalone)')): ExecutionEnvironment | null {
  const safari = (globalThis.navigator as (Navigator & { standalone?: boolean }) | undefined)?.standalone
  if (safari === true || standalone?.matches) return 'STANDALONE'
  return safari === false || globalThis.matchMedia?.('(display-mode: browser)').matches ? 'BROWSER' : null
}

export const executionEnvironmentLabel = (value: ExecutionEnvironment | null | undefined) =>
  value === 'STANDALONE' ? '설치형 PWA' : value === 'BROWSER' ? '일반 브라우저' : '실행 환경 미확인'

export const deviceKinds = {
  DESKTOP: { label: '컴퓨터', icon: 'computer' },
  MOBILE: { label: '휴대전화', icon: 'phone' },
  TABLET: { label: '태블릿', icon: 'tablet' },
} as const satisfies Record<NonNullable<LoginDevice['deviceType']>, { label: string; icon: string }>
