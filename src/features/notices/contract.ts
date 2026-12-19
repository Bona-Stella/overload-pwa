import { instant, object, uuid } from '../workout-online/validation.ts'

export const noticeTypes = { GENERAL: '일반 공지', UPDATE: '업데이트', POLICY: '정책 안내', GUIDE: '이용 안내' } as const
export type Notice = {
  id: string
  title: string
  type: keyof typeof noticeTypes
  importance: 'NORMAL' | 'IMPORTANT'
  publishedAt: string
  updatedAt: string
  effectiveOn: string | null
  termsVersion: string | null
  privacyVersion: string | null
  revision: number
  read: boolean
}

export type NoticeDetail = { userId: string; notice: Notice; body: string }

type NoticePayload = Omit<Notice, 'importance'> & { importance?: Notice['importance'] | null }

export const normalizeNotice = (notice: NoticePayload): Notice => ({ ...notice, importance: notice.importance ?? 'NORMAL' })
export const isUnreadImportantNotice = (notice: Notice) => notice.importance === 'IMPORTANT' && !notice.read

const optionalText = (value: unknown) => value === null || typeof value === 'string'
const validNotice = (value: unknown): value is NoticePayload => object(value) && uuid(value.id)
  && typeof value.title === 'string' && typeof value.type === 'string' && Object.hasOwn(noticeTypes, value.type)
  && (value.importance == null || value.importance === 'NORMAL' || value.importance === 'IMPORTANT')
  && instant(value.publishedAt) && instant(value.updatedAt)
  && optionalText(value.effectiveOn) && optionalText(value.termsVersion) && optionalText(value.privacyVersion)
  && typeof value.revision === 'number' && Number.isSafeInteger(value.revision) && value.revision > 0
  && typeof value.read === 'boolean'

export const validNoticeList = (value: unknown, owner: string): value is { userId: string; items: NoticePayload[] } =>
  object(value) && value.userId === owner && Array.isArray(value.items) && value.items.every(validNotice)

export const validNoticeDetail = (value: unknown, owner: string, id: string): value is Omit<NoticeDetail, 'notice'> & { notice: NoticePayload } =>
  object(value) && value.userId === owner && validNotice(value.notice) && value.notice.id === id && typeof value.body === 'string'
