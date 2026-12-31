import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import { ActionButton } from '../../components/common-ui/ActionButton.tsx'
import { errorReport } from '../../components/common-ui/error-report.ts'
import { Dialog } from '../../components/Dialog.tsx'
import { Button, StatusNotice } from '../../components/ui.tsx'
import { useRetryDelay } from '../../components/useRetryDelay.ts'
import { inquiries, inquiryBodyLimit, inquiryFailure, inquiryText, keepInquiryDraft, readInquiryDraft, sendInquiry } from './inquiry.ts'
import type { InquiryFailure, InquiryKind, InquirySender } from './inquiry.ts'
import { SupportAddressLine } from './SupportAddress.tsx'
import ui from '../../components/ui.module.css'
import error from '../../components/common-ui/ErrorDetails.module.css'
import styles from './Support.module.css'

/** `onReceived` closes the dialog and confirms the receipt on the screen behind it. */
export function InquiryDialog({ sender, kind, details, onReceived, onClose }: {
  sender: InquirySender; kind: InquiryKind; details?: ErrorDetailsData; onReceived: () => void; onClose: () => void
}) {
  const inquiry = inquiries.find(item => item.kind === kind)!
  const [body, setBody] = useState(() => readInquiryDraft(sender.userId, kind))
  const [attached, setAttached] = useState(!!details)
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<InquiryFailure>()
  const waiting = useRetryDelay(failure?.retryAt)
  const refused = useRef<HTMLDivElement>(null)
  const errorLabel = useId()
  useLayoutEffect(() => { if (failure) refused.current?.scrollIntoView({ block: 'nearest' }) }, [failure])
  const send = async () => {
    setSending(true)
    setFailure(undefined)
    try {
      await sendInquiry(sender, kind, attached ? details : undefined)
      onReceived()
    } catch (reason) {
      setFailure(inquiryFailure(reason))
      setSending(false)
    }
  }
  return <Dialog title={inquiry.title} dismissBlocked={sending} busy={sending} onClose={onClose}>
    <div className={styles.inquiry}>
      <label className={ui.field}><span>문의 내용</span>
        <textarea className={ui.input} rows={6} maxLength={inquiryBodyLimit} value={body} readOnly={sending} placeholder={inquiry.placeholder}
          onChange={event => { setBody(event.target.value); keepInquiryDraft(sender.userId, kind, event.target.value) }} />
      </label>
      <p className={styles.count}>{body.length.toLocaleString('ko-KR')} / {inquiryBodyLimit.toLocaleString('ko-KR')}자</p>
      {details && <div className={styles.attachment}>
        <div className={styles.attachmentHeading}>
          <span id={errorLabel} className={error.caption}>{attached ? '함께 보낼 오류 내용' : '오류 내용은 보내지 않아요.'}</span>
          <Button variant="quiet" shape="control" disabled={sending} onClick={() => setAttached(value => !value)}>{attached ? '빼기' : '오류 내용 첨부'}</Button>
        </div>
        {attached && <pre className={error.message} tabIndex={0} role="region" aria-labelledby={errorLabel}>
          {details.title + '\n' + errorReport(details, details.diagnostic?.receipt?.receivedId())}</pre>}
      </div>}
      <p className={error.caption}>앱 버전과 실행 환경도 함께 보내요. 답변이 필요한 경우 가입한 이메일로 보내드려요.</p>
      {failure && <div ref={refused}><StatusNotice error block>
        <p>{failure.message}</p>
        {failure.offerEmail && <><p>계속 보내지지 않으면 이메일로 문의해 주세요.</p><SupportAddressLine /></>}
      </StatusNotice></div>}
      <div className={error.actions} data-dialog-actions>
        <ActionButton size="modal" appearance="contrast-outline" pending={sending} onClick={onClose}>닫기</ActionButton>
        <ActionButton size="modal" appearance="primary" loading={sending} loadingLabel="보내는 중…"
          disabled={!sending && (waiting || !inquiryText(body))} onClick={() => void send()}>보내기</ActionButton>
      </div>
    </div>
  </Dialog>
}
