import type { AuthState } from './controller.ts'
import { StatusNotice } from '../../components/ui.tsx'
import { ErrorDetails } from '../../components/common-ui/ErrorDetails.tsx'
import { durationLabel } from '../../components/duration.ts'

function feedbackText(message: string, sentenceBreaks: boolean) {
  if (!sentenceBreaks) return message
  return message.split(/(?<=[.!?])\s+/).map((sentence, index) => <p key={index}>{sentence}</p>)
}

export function OtpRequestLimit({ seconds }: { seconds: number }) {
  if (seconds <= 0) return null
  return <StatusNotice error block>
    <p>지금은 더 요청할 수 없어요.</p>
    <p aria-live="off">{durationLabel(seconds * 1000)} 후 다시 시도해 주세요.</p>
  </StatusNotice>
}

export function OtpResendWait({ seconds }: { seconds: number }) {
  return seconds > 0 ? <p className="muted small" aria-live="off">인증코드 재전송은 {durationLabel(seconds * 1000)} 후 가능해요.</p> : null
}

export function AuthFeedback({ state, sentenceBreaks = false, requestLimitSeconds = 0 }: {
  state: Pick<AuthState, 'issue' | 'notice' | 'challenge'>; sentenceBreaks?: boolean
  requestLimitSeconds?: number
}) {
  return <div id="auth-feedback">
    {requestLimitSeconds > 0 && !state.issue?.message && <OtpRequestLimit seconds={requestLimitSeconds} />}
    {state.issue?.message && <StatusNotice error block>
      {feedbackText(state.issue.message, sentenceBreaks)}
      <ErrorDetails details={state.issue.details} />
    </StatusNotice>}
    {!state.issue && state.notice && !state.challenge &&
      <StatusNotice block={sentenceBreaks}>{feedbackText(state.notice, sentenceBreaks)}</StatusNotice>}
  </div>
}
