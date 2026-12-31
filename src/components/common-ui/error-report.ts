import type { ErrorDetailsData } from '../../app/request-issue.ts'

/** The same text is shown in the details, copied, and previewed before an inquiry is sent. */
export function errorReport(details: ErrorDetailsData, receivedId?: string) {
  const date = new Date(details.occurredAt)
  const time = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'medium' }).format(date)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const execution = details.execution === 'standalone' ? '설치 앱' : '브라우저'
  const rows = [
    ['오류 코드', details.diagnostic?.errorCode], ['이벤트', details.diagnostic?.event],
    ['발생 시각', time + ' (' + zone + ')'], ['기능', details.feature],
    ['앱 버전', details.buildVersion && 'v' + details.buildVersion + ' · ' + execution],
    ['HTTP 상태', details.status], ['릴리스', details.releaseId], ['요청 번호', details.requestId],
    ['연결 추적 번호', details.proxyRequestId], ['진단 번호', receivedId],
  ]
  return rows.filter(([, value]) => value !== undefined && value !== '')
    .map(([label, value]) => label + ': ' + value).join('\n')
}
