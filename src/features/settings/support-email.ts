const recipientFormat = /^[A-Z0-9_+-]+(?:\.[A-Z0-9_+-]+)*@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i

export function supportRecipient(value: string | undefined) {
  const address = value?.trim()
  return address && recipientFormat.test(address) ? address : undefined
}

export const supportInquiries = [
  { icon: 'bug', title: '버그 신고', description: '오류가 발생한 상황을 알려 주세요.',
    situation: '발생 상황 (화면, 직전 조작, 예상한 동작과 실제 동작):',
    extra: '문의 정보 (선택): 오류 상세에서 복사한 내용을 필요한 경우 여기에 붙여 넣어 주세요.' },
  { icon: 'lightbulb', title: '기능 건의', description: '사용 중 불편했던 점이나 필요한 기능을 알려 주세요.',
    situation: '발생 상황 (불편했던 화면이나 사용 상황):', extra: '원하는 동작:' },
  { icon: 'messageCircle', title: '일반 문의', description: '서비스 이용에 관해 궁금한 점을 알려 주세요.',
    situation: '발생 상황 (해당하는 경우 관련 화면이나 상황):' },
] as const

type Inquiry = typeof supportInquiries[number]

export function supportAddressLink(address: string) {
  const [name, domain] = address.split('@')
  return `mailto:${encodeURIComponent(name)}@${domain}`
}

export function supportMailto(address: string | undefined, inquiry: Inquiry, version: string | undefined) {
  if (!address) return undefined
  const subject = encodeURIComponent(`[OVERLOAD] ${inquiry.title}`)
  const body = encodeURIComponent([
    '문의 내용:', '', inquiry.situation, '',
    ...('extra' in inquiry ? [inquiry.extra, ''] : []),
    '사용 기기 및 브라우저 (직접 입력):', `앱 버전: ${version ?? ''}`,
  ].join('\r\n'))
  return `${supportAddressLink(address)}?subject=${subject}&body=${body}`
}
