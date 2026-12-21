import { useId, useRef, useState, useSyncExternalStore } from 'react'
import { Dialog } from '../Dialog.tsx'
import { Button } from '../ui.tsx'
import { ActionButton } from './ActionButton.tsx'
import { Toast } from './Toast.tsx'
import { useSuccessToast } from './useSuccessToast.ts'
import { copyText } from './clipboard.ts'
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
  const labelId = useId()
  const message = useRef<HTMLPreElement>(null)
  const receipt = details.diagnostic?.receipt
  const receivedId = useSyncExternalStore(receipt?.subscribe ?? idleSubscribe, receipt?.receivedId ?? noReceipt)
  const date = new Date(details.occurredAt)
  const time = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'medium' }).format(date)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const execution = details.execution === 'standalone' ? '설치 앱' : '브라우저'
  const rows = [
    ['오류 코드', details.diagnostic?.errorCode], ['이벤트', details.diagnostic?.event],
    ['발생 시각', time + ' (' + zone + ')'], ['기능', details.feature],
    ['앱 버전', details.buildVersion && 'v' + details.buildVersion + ' · ' + execution],
    ['HTTP 상태', details.status], ['릴리스', details.releaseId], ['요청 번호', details.requestId],
    ['연결 추적 번호', details.proxyRequestId], ['진단 번호', receivedId],
  ]
  const diagnosticText = rows.filter(([, value]) => value !== undefined && value !== '')
    .map(([label, value]) => label + ': ' + value).join('\n')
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
      <p className={styles.caption}>문의할 때 아래 정보를 복사해 전달해 주세요.</p>
    </div>
    <div className={styles.detail}>
      <span id={labelId} className={styles.caption}>오류 상세 메시지</span>
      <pre className={styles.message} ref={message} tabIndex={0} role="region" aria-labelledby={labelId}>{diagnosticText}</pre>
    </div>
    <span className="sr-only" role="status">{manual ? '오류 상세 메시지를 선택해 직접 복사해 주세요.' : ''}</span>
    <div className={styles.actions} data-dialog-actions={onClose ? true : undefined}>
      {onClose && <ActionButton size="modal" appearance="contrast-outline" onClick={onClose}>닫기</ActionButton>}
      <ActionButton size="modal" appearance="primary" onClick={() => void copyReport()}>문의 정보 복사</ActionButton>
    </div>
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} />
  </div>
}
