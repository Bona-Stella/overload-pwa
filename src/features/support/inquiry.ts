import { useContext } from 'react'
import { retryAt } from '../../app/request-issue.ts'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import { diagnosticContext } from '../../diagnostics/client.ts'
import { AuthContext } from '../auth/context.ts'

export type InquiryKind = 'BUG' | 'FEATURE' | 'GENERAL'
export type InquiryRequest = {
  requestId: string; expectedUserId: string; kind: InquiryKind; body: string
  appVersion?: string; execution?: 'browser' | 'standalone'
  error?: {
    title: string; occurredAt: string; feature?: string; status?: number; releaseId?: string
    requestId?: string; proxyRequestId?: string; errorCode?: string; event?: string; diagnosticId?: string
  }
}
export const inquiries = [
  { kind: 'BUG', icon: 'bug', title: '버그 신고', description: '오류가 발생한 상황을 알려 주세요.',
    placeholder: '어떤 화면에서 무엇을 했을 때 생겼는지, 원래 어떻게 되어야 하는지 적어 주세요.' },
  { kind: 'FEATURE', icon: 'lightbulb', title: '기능 건의', description: '사용 중 불편했던 점이나 필요한 기능을 알려 주세요.',
    placeholder: '불편했던 상황과 원하는 동작을 적어 주세요.' },
  { kind: 'GENERAL', icon: 'messageCircle', title: '일반 문의', description: '서비스 이용에 관해 궁금한 점을 알려 주세요.',
    placeholder: '궁금한 점을 적어 주세요.' },
] as const satisfies readonly { kind: InquiryKind; [text: string]: string }[]
export const inquiryBodyLimit = 2000
export const inquiryReceived = '문의를 접수했어요. 답변이 필요한 경우 가입한 이메일로 보내드려요.'

export type InquirySender = { userId: string; submit: (request: InquiryRequest) => Promise<void> }

/** The public demo is shared, so its visitors cannot be answered. */
export function useInquirySender(): InquirySender | null {
  const auth = useContext(AuthContext)
  if (!auth || auth.state.status !== 'authenticated' || !auth.state.userId || auth.state.publicDemoDeviceId) return null
  return { userId: auth.state.userId, submit: request => auth.controller.submitInquiry(request) }
}

type Draft = { body: string; sent?: { body: string; details?: ErrorDetailsData; request: InquiryRequest } }
let drafts: { userId: string; kinds: Partial<Record<InquiryKind, Draft>> } | undefined
function draftOf(userId: string, kind: InquiryKind) {
  if (drafts?.userId !== userId) drafts = { userId, kinds: {} }
  return drafts.kinds[kind] ??= { body: '' }
}
/** Memory only: closing the dialog or losing the connection keeps what the member wrote. */
export const readInquiryDraft = (userId: string, kind: InquiryKind) => draftOf(userId, kind).body
export function keepInquiryDraft(userId: string, kind: InquiryKind, body: string) { draftOf(userId, kind).body = body }

/** Characters the server cannot store would otherwise reject the whole inquiry. */
export const inquiryText = (value: string) => value.replace(/\r\n?/g, '\n').replace(/(?![\n\t])[\p{Cc}\p{Cs}]/gu, '').trim()

function inquiryError(details: ErrorDetailsData): InquiryRequest['error'] {
  const { title, occurredAt, feature, status, releaseId, requestId, proxyRequestId, diagnostic } = details
  return { title: inquiryText(title).slice(0, 200), occurredAt, feature, status, releaseId, requestId, proxyRequestId,
    errorCode: diagnostic?.errorCode, event: diagnostic?.event, diagnosticId: diagnostic?.receipt?.receivedId() }
}

/** An unanswered request is repeated unchanged, so the server never stores the same inquiry twice. */
export async function sendInquiry({ userId, submit }: InquirySender, kind: InquiryKind, details?: ErrorDetailsData) {
  const draft = draftOf(userId, kind), body = inquiryText(draft.body)
  if (draft.sent?.body !== body || draft.sent.details !== details) {
    const { buildVersion, execution } = diagnosticContext()
    draft.sent = { body, details, request: { requestId: crypto.randomUUID(), expectedUserId: userId, kind, body,
      appVersion: buildVersion, execution, error: details && inquiryError(details) } }
  }
  const { sent } = draft
  try { await submit(sent.request) }
  catch (error) {
    if ((error as { code?: string } | null)?.code !== 'REQUEST_CONFLICT') throw error
    sent.request = { ...sent.request, requestId: crypto.randomUUID() }
    await submit(sent.request)
  }
  draft.body = ''
  draft.sent = undefined
}

export type InquiryFailure = { message: string; retryAt?: number; offerEmail?: boolean }
export function inquiryFailure(error: unknown): InquiryFailure {
  switch ((error as { code?: string } | null)?.code) {
    case 'INQUIRY_TOO_SOON': return { message: '문의는 1분에 한 번 보낼 수 있어요. 보내기 버튼이 켜지면 다시 보내 주세요.', retryAt: retryAt(error) }
    case 'INQUIRY_DAILY_LIMIT': return { message: '오늘 보낼 수 있는 문의 5건을 모두 보냈어요. 내일 다시 보내 주세요.' }
    case 'INQUIRY_OPEN_LIMIT': return { message: '처리 중인 문의가 3건 있어요. 처리가 끝난 뒤 다시 보내 주세요.' }
    case 'ACCOUNT_CHANGED': return { message: '로그인한 계정이 바뀌었어요. 화면을 다시 열어 주세요.' }
  }
  return { message: '문의를 보내지 못했어요. 작성한 내용은 그대로 있어요.', offerEmail: true }
}
