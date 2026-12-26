const recipientFormat = /^[A-Z0-9_+-]+(?:\.[A-Z0-9_+-]+)*@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i

export function supportRecipient(value: string | undefined) {
  const address = value?.trim()
  return address && recipientFormat.test(address) ? address : undefined
}

export function supportAddressLink(address: string) {
  const [name, domain] = address.split('@')
  return `mailto:${encodeURIComponent(name)}@${domain}`
}
