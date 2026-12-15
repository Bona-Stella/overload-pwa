export const publicDemoEmail = 'demo@overload.test'
export function isPublicDemoEmail(email: string) {
  const [local, domain, extra] = email.trim().split('@')
  return extra === undefined && local === 'demo' && domain?.toLowerCase() === 'overload.test'
}

/** Keep the display format in step with the server's ReauthenticationEmails.mask. */
export function maskEmail(email: string): string {
  const at = email.indexOf('@')
  const local = email.slice(0, at)
  const domain = email.slice(at + 1).toLowerCase()
  const dot = domain.lastIndexOf('.')
  const suffix = dot > 0 && /^[A-Za-z0-9-]+$/.test(domain.slice(dot + 1)) ? domain.slice(dot) : ''
  return `${[...local][0]}•••@${[...domain][0]}•••${suffix}`
}

export function isMaskedEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]•••@[^\s@]•••(?:\.[A-Za-z0-9-]+)?$/u.test(value)
}
