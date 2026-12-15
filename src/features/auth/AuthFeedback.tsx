import type { AuthState } from './controller.ts'
import { StatusNotice } from '../../components/ui.tsx'
import { ErrorDetails } from '../../components/common-ui/ErrorDetails.tsx'

function feedbackText(message: string, sentenceBreaks: boolean) {
  if (!sentenceBreaks) return message
  return message.split(/(?<=[.!?])\s+/).map((sentence, index) => <p key={index}>{sentence}</p>)
}

export function OtpRequestLimit({ seconds }: { seconds: number }) {
  if (seconds <= 0) return null
  const minutes = Math.floor(seconds / 60), remaining = seconds % 60
  const time = minutes ? [minutes + '분', remaining && remaining + '초'].filter(Boolean).join(' ') : seconds + '초'
  return <StatusNotice error block>
    <p>지금은 더 요청할 수 없어요.</p>
    <p aria-live="off">{time} 후 다시 시도해 주세요.</p>
  </StatusNotice>
}

export function AuthFeedback({ state, showChallengeNotice = false, sentenceBreaks = false, requestLimitSeconds = 0 }: {
  state: Pick<AuthState, 'issue' | 'notice' | 'challenge'>; showChallengeNotice?: boolean; sentenceBreaks?: boolean
  requestLimitSeconds?: number
}) {
  return <div id="auth-feedback">
    <OtpRequestLimit seconds={requestLimitSeconds} />
    {state.issue?.message && !(requestLimitSeconds > 0 && state.issue.code === 'OTP_RATE_LIMITED') && <>
      <StatusNotice error block>{feedbackText(state.issue.message, sentenceBreaks)}</StatusNotice>
      <ErrorDetails details={state.issue.details} />
    </>}
    {state.notice && (!state.challenge || showChallengeNotice) &&
      <StatusNotice block={sentenceBreaks}>{feedbackText(state.notice, sentenceBreaks)}</StatusNotice>}
  </div>
}
