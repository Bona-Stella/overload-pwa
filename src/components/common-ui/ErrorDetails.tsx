import { useId, useRef, useState, useSyncExternalStore } from 'react'
import { Dialog } from '../Dialog.tsx'
import { Button } from '../ui.tsx'
import { ActionButton } from './ActionButton.tsx'
import { Toast } from './Toast.tsx'
import { useSuccessToast } from './useSuccessToast.ts'
import { copyText } from './clipboard.ts'
import { errorReport } from './error-report.ts'
import { InquiryDialog } from '../../features/support/InquiryDialog.tsx'
import { inquiryReceived, useInquirySender } from '../../features/support/inquiry.ts'
import type { InquirySender } from '../../features/support/inquiry.ts'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import styles from './ErrorDetails.module.css'

const idleSubscribe = () => () => {}
const noReceipt = () => undefined

export function ErrorDetails({ details, triggerClassName }: {
  details?: ErrorDetailsData; triggerClassName?: string
}) {
  const [openFor, setOpenFor] = useState<ErrorDetailsData>()
  const trigger = useRef<HTMLButtonElement>(null)
  const summaryId = useId()
  const close = () => setOpenFor(undefined)
  return <>
    {details && <Button ref={trigger} shape="control" variant="quiet" aria-haspopup="dialog"
      className={[styles.trigger, triggerClassName].filter(Boolean).join(' ')}
      onClick={() => setOpenFor(details)}>오류 상세</Button>}
    {openFor && <Dialog title="오류 상세" className={styles.dialog} descriptionId={summaryId} restoreFocus={trigger} onClose={close}>
      <ErrorInformation details={openFor} summaryId={summaryId} onClose={close} />
    </Dialog>}
  </>
}

export function ErrorInformation({ details, summaryId, onClose }: {
  details: ErrorDetailsData; summaryId?: string; onClose?: () => void
}) {
  const feedback = useSuccessToast('error-details')
  const [manual, setManual] = useState(false)
  const sender = useInquirySender()
  const [inquiry, setInquiry] = useState<InquirySender>()
  const labelId = useId()
  const message = useRef<HTMLPreElement>(null)
  const receipt = details.diagnostic?.receipt
  const receivedId = useSyncExternalStore(receipt?.subscribe ?? idleSubscribe, receipt?.receivedId ?? noReceipt)
  const diagnosticText = errorReport(details, receivedId)
  const copyReport = async () => {
    const copied = await copyText(details.title + '\n' + diagnosticText)
    setManual(!copied)
    if (copied) feedback.show('문의 정보를 복사했어요.')
    else {
      feedback.clear()
      message.current?.focus()
    }
  }
  return <div className={styles.information}>
    <div className={styles.intro}>
      <p id={summaryId} className={styles.summary}>{details.title}</p>
      <p className={styles.caption}>{sender ? '문의하면 아래 정보를 함께 보낼 수 있어요.' : '문의할 때 아래 정보를 복사해 전달해 주세요.'}</p>
    </div>
    <div className={styles.detail}>
      <span id={labelId} className={styles.caption}>오류 상세 메시지</span>
      <pre className={styles.message} ref={message} tabIndex={0} role="region" aria-labelledby={labelId}>{diagnosticText}</pre>
    </div>
    <span className="sr-only" role="status">{manual ? '오류 상세 메시지를 선택해 직접 복사해 주세요.' : ''}</span>
    <div className={styles.actions} data-dialog-actions={onClose ? true : undefined}>
      {onClose && <ActionButton size="modal" appearance="contrast-outline" onClick={onClose}>닫기</ActionButton>}
      {sender ? <ActionButton size="modal" appearance="primary" aria-haspopup="dialog" onClick={() => setInquiry(sender)}>문의하기</ActionButton>
        : <ActionButton size="modal" appearance="primary" onClick={() => void copyReport()}>문의 정보 복사</ActionButton>}
    </div>
    {inquiry && <InquiryDialog sender={inquiry} kind="BUG" details={details} onClose={() => setInquiry(undefined)}
      onReceived={() => { setInquiry(undefined); feedback.show(inquiryReceived) }} />}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} />
  </div>
}
