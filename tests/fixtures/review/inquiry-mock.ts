import type { ContextType } from 'react'
import { AuthError } from '../../../src/features/auth/api.ts'
import type { AuthContext } from '../../../src/features/auth/context.ts'
import { scope } from './routine-samples.ts'

export type InquiryAnswer = 'sent' | 'sending' | 'retry' | 'soon' | 'daily' | 'open' | 'account'
const faults: Partial<Record<InquiryAnswer, { error: () => AuthError; once?: boolean }>> = {
  retry: { error: () => new AuthError('NETWORK', 0, 0, 'network'), once: true },
  soon: { error: () => new AuthError('INQUIRY_TOO_SOON', 429, 5), once: true },
  daily: { error: () => new AuthError('INQUIRY_DAILY_LIMIT', 429) },
  open: { error: () => new AuthError('INQUIRY_OPEN_LIMIT', 429) },
  account: { error: () => new AuthError('ACCOUNT_CHANGED', 409) },
}

/** A signed-in member whose inquiries get a chosen server answer without any request. */
export function inquiryMember(answer: InquiryAnswer) {
  const fault = faults[answer]
  let attempts = 0
  const submitInquiry = async () => {
    attempts++
    await new Promise(resolve => window.setTimeout(resolve, answer === 'sending' ? 2 ** 31 - 1 : 700))
    if (fault && !(fault.once && attempts > 1)) throw fault.error()
  }
  return { state: { status: 'authenticated', userId: scope.userId }, controller: { submitInquiry } } as unknown as ContextType<typeof AuthContext>
}
