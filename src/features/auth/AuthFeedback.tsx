import { useEffect, useState } from 'react'
import type { AuthIssue, AuthState } from './controller.ts'
import { StatusNotice } from '../../components/ui.tsx'
import { ErrorDetails } from '../../components/common-ui/ErrorDetails.tsx'
import { durationLabel } from '../../components/duration.ts'
import { SupportAddressLine } from '../support/SupportAddress.tsx'
import { suspensionReasons } from './suspension.ts'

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

function RequestLimitUntil({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now())
  const waiting = until > now
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [waiting])
  return <OtpRequestLimit seconds={Math.ceil((until - now) / 1000)} />
}

function SuspensionNotice({ issue: { message, suspension } }: { issue: AuthIssue }) {
  return <StatusNotice error block>
    <p><strong>{message}</strong></p>
    <p>사유: {suspension && suspensionReasons[suspension]}</p>
    <p>이의가 있거나 자세한 내용이 궁금하면 고객지원 이메일로 문의해 주세요.</p>
    <SupportAddressLine />
  </StatusNotice>
}

export function AuthFeedback({ state, sentenceBreaks = false, requestLimitSeconds = 0 }: {
  state: Pick<AuthState, 'issue' | 'notice' | 'challenge'>; sentenceBreaks?: boolean
  requestLimitSeconds?: number
}) {
  return <div id="auth-feedback">
    {state.issue?.limitedUntil ? <RequestLimitUntil key={state.issue.limitedUntil} until={state.issue.limitedUntil} />
      : requestLimitSeconds > 0 && !state.issue?.message && <OtpRequestLimit seconds={requestLimitSeconds} />}
    {state.issue?.suspension ? <SuspensionNotice issue={state.issue} /> : state.issue?.message && <StatusNotice error block>
      {feedbackText(state.issue.message, sentenceBreaks)}
      <ErrorDetails details={state.issue.details} />
    </StatusNotice>}
    {!state.issue && state.notice && !state.challenge &&
      <StatusNotice block={sentenceBreaks}>{feedbackText(state.notice, sentenceBreaks)}</StatusNotice>}
  </div>
}
