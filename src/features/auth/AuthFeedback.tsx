import type { AuthState } from './controller.ts'
import { ErrorDetails } from '../../components/common-ui/ErrorDetails.tsx'

function feedbackText(message: string, sentenceBreaks: boolean) {
  if (!sentenceBreaks) return message
  return message.split(/(?<=[.!?])\s+/).map((sentence, index) => <p key={index}>{sentence}</p>)
}

export function AuthFeedback({ state, showChallengeNotice = false, sentenceBreaks = false }: {
  state: Pick<AuthState, 'issue' | 'notice' | 'challenge'>; showChallengeNotice?: boolean; sentenceBreaks?: boolean
}) {
  return <div id="auth-feedback">
    {state.issue?.message && <>
      <div className="notice error" role="alert">{feedbackText(state.issue.message, sentenceBreaks)}</div>
      <ErrorDetails details={state.issue.details} />
    </>}
    {state.notice && (!state.challenge || showChallengeNotice) && (sentenceBreaks
      ? <div className="notice" role="status">{feedbackText(state.notice, true)}</div>
      : <p className="notice" role="status">{state.notice}</p>)}
  </div>
}
