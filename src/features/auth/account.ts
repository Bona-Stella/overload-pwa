import type { Contact, Identity } from './api.ts'

export type AccountChallenge = { id: string; changeEmail?: string; expiresAt: number; localCode?: boolean; verificationUnavailable?: boolean }
export type AccountState = {
  identities: Identity[]
  contact: Contact | null
  loaded: boolean
  challenge: AccountChallenge | null
  resendAt: number
  resendLimited?: boolean
  changeResendAt: number
  changeResendLimited?: boolean
  verifyAt: number
  unlink: { userId: string; identity: Identity } | null
  action?: 'change' | 'link' | 'unlink'
}
export const emptyAccount = (): AccountState => ({ identities: [], contact: null, loaded: false, challenge: null, resendAt: 0, changeResendAt: 0, verifyAt: 0, unlink: null })
