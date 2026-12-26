export const suspensionReasons = {
  POLICY_VIOLATION: '이용약관 위반',
  USER_REQUEST: '회원 요청',
  OPERATIONS: '서비스 운영상 필요한 조치',
} as const
export type SuspensionReason = keyof typeof suspensionReasons

/** The value can come from the address bar, so only known reasons are kept. */
export const suspensionReason = (value: unknown): SuspensionReason =>
  value === 'POLICY_VIOLATION' || value === 'USER_REQUEST' ? value : 'OPERATIONS'
