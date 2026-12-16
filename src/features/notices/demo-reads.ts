import type { Notice } from './contract.ts'

export const demoNoticePrefix = 'overload.demo-notice-read.v1:'

export function demoNoticeRead(notice: Pick<Notice, 'id' | 'revision'>, storage?: Pick<Storage, 'getItem'>) {
  try {
    const revision = Number((storage ?? localStorage).getItem(demoNoticePrefix + notice.id))
    return Number.isSafeInteger(revision) && revision >= notice.revision
  } catch {
    return false
  }
}

export function markDemoNoticeRead(notice: Pick<Notice, 'id' | 'revision'>, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
  if (!demoNoticeRead(notice, storage)) storage.setItem(demoNoticePrefix + notice.id, String(notice.revision))
}
