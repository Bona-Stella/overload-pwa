import type { Contact, Identity, LinkForm } from './api.ts'

export type AccountChallenge = { id: string; candidateId?: string; changeEmail?: string; expiresAt: number; localCode?: boolean }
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
  linkForm: LinkForm | null
}
export const emptyAccount = (): AccountState => ({ identities: [], contact: null, loaded: false, challenge: null, resendAt: 0, changeResendAt: 0, verifyAt: 0, unlink: null, linkForm: null })
