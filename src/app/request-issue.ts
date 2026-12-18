import { diagnosticContext } from '../diagnostics/client.ts'
import type { DiagnosticReference, HttpEvidence, HttpStage } from '../diagnostics/client.ts'

type RequestFailure = {
  code?: string; status?: number; stage?: HttpStage; retryAfter?: number; occurredAt?: string
  requestId?: string; proxyRequestId?: string; component?: HttpEvidence['component']; diagnostic?: DiagnosticReference
}

export function requestIssue(error: unknown, fallback: string, permissionMessage = '이 기능을 사용할 권한이 없어요.') {
  const { code, status, stage } = (error ?? {}) as RequestFailure
  if (stage === 'cancelled' || code === 'REQUEST_SUPERSEDED' || (error as Error | null)?.name === 'AbortError') return ''
  switch (status) {
    case 400: case 422: return '입력 내용을 확인해 주세요.'
    case 401: return '로그인 상태를 다시 확인해 주세요.'
    case 403: return code === 'CSRF_INVALID' ? '보안 확인이 필요해요. 로그인 상태를 다시 확인해 주세요.'
      : code === 'EMAIL_OWNERSHIP_PROOF_REQUIRED' ? '이메일 소유 확인이 필요해요.' : permissionMessage
    case 404: return '항목을 찾을 수 없어요.'
    case 409: return code === 'EDITOR_OWNERSHIP_LOST' ? '운동 편집 권한을 확인해 주세요.' : '최신 상태를 확인해 주세요.'
    case 429: return '지금은 더 요청할 수 없어요.'
    case 500: return '서비스가 요청을 처리하지 못했어요.'
    case 502: return '서비스 응답을 받아오지 못했어요.'
    case 503: return '서비스를 지금 이용하기 어려워요.'
    case 504: return '서비스 응답이 늦어졌어요.'
  }
  if (code === 'TIMEOUT' || stage === 'timeout') return '응답을 기다리는 시간이 길어졌어요.'
  if (code === 'NETWORK' || stage === 'network' || error instanceof TypeError) return '인터넷 연결을 확인해 주세요.'
  if (code === 'RESPONSE_INVALID') return '정보를 끝까지 받지 못했어요.'
  return fallback
}

const componentNames: Record<HttpEvidence['component'], string> = {
  app: '앱 화면', auth: '로그인 및 계정', workout: '운동', routines: '루틴 및 일정',
  catalog: '운동 종목', statistics: '통계', deload: '디로딩', settings: '설정', pwa: '앱 업데이트',
}
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

export function errorDetails(title: string, error?: unknown, component: HttpEvidence['component'] = 'app', diagnostic?: DiagnosticReference) {
  const failure = (error ?? {}) as RequestFailure
  const incident = failure.diagnostic ?? diagnostic
  const occurredAt = failure.occurredAt ?? incident?.occurredAt ?? new Date().toISOString()
  const { status } = failure
  return { ...diagnosticContext(), title, occurredAt, feature: componentNames[failure.component ?? component],
    status: typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined,
    requestId: failure.requestId && uuid.test(failure.requestId) ? failure.requestId : undefined,
    proxyRequestId: failure.proxyRequestId && uuid.test(failure.proxyRequestId) ? failure.proxyRequestId : undefined,
    diagnostic: incident }
}

export type ErrorDetailsData = ReturnType<typeof errorDetails>

export function retryAt(error: unknown) {
  const { retryAfter, occurredAt, status } = (error ?? {}) as RequestFailure
  if ((status === 429 || status === 503) && typeof retryAfter === 'number' && retryAfter > 0) {
    return (occurredAt ? Date.parse(occurredAt) : Date.now()) + retryAfter * 1000
  }
}
