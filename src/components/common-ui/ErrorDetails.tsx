import { useEffect, useState, useSyncExternalStore } from 'react'
import { Dialog } from '../Dialog.tsx'
import { Button } from '../ui.tsx'
import { copyText } from './clipboard.ts'
import type { ErrorDetailsData } from '../../app/request-issue.ts'
import styles from './ErrorDetails.module.css'

const idleSubscribe = () => () => {}
const noReceipt = () => undefined

export function ErrorDetails({ details, inline = false, triggerClassName }: {
  details?: ErrorDetailsData; inline?: boolean; triggerClassName?: string
}) {
  const [openFor, setOpenFor] = useState<ErrorDetailsData>()
  return <>
    {details && <Button shape="control" variant="quiet" className={triggerClassName} aria-expanded={!!openFor && (!inline || openFor === details)}
      onClick={() => setOpenFor(inline && openFor === details ? undefined : details)}>오류 상세</Button>}
    {inline ? details && openFor === details && <ErrorInformation details={details} />
      : openFor && <Dialog title="오류 상세" onClose={() => setOpenFor(undefined)}>
        <ErrorInformation details={openFor} onClose={() => setOpenFor(undefined)} />
      </Dialog>}
  </>
}

function ErrorInformation({ details, onClose }: { details: ErrorDetailsData; onClose?: () => void }) {
  const [copy, setCopy] = useState<'ready' | 'copied' | 'manual'>('ready')
  const receipt = useSyncExternalStore(details.diagnostic?.subscribe ?? idleSubscribe, details.diagnostic?.receivedId ?? noReceipt)
  useEffect(() => {
    if (copy !== 'copied') return
    const timer = setTimeout(() => setCopy('ready'), 4000)
    return () => clearTimeout(timer)
  }, [copy])
  const date = new Date(details.occurredAt)
  const time = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'medium' }).format(date)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const rows: [string, string | undefined][] = [
    ['발생 시각', `${time} (${zone})`], ['기능', details.feature], ['앱 버전', details.buildVersion],
    ['릴리스', details.releaseId], ['실행 유형', details.execution === 'standalone' ? '설치 앱' : '브라우저'],
    ['요청 번호', details.requestId], ['연결 추적 번호', details.proxyRequestId], ['진단 번호', receipt],
  ]
  const shown = rows.filter((row): row is [string, string] => !!row[1])
  const report = [details.title, ...shown.map(([label, value]) => `${label} · ${value}`)].join('\n')
  const copyReport = async () => setCopy(await copyText(report) ? 'copied' : 'manual')
  return <div className={styles.information}>
    <p>{details.title}</p>
    <dl>{shown.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="row">
      {onClose && <Button onClick={onClose}>닫기</Button>}
      <Button variant="primary" onClick={() => void copyReport()}>문의 정보 복사</Button>
    </div>
    <span role="status" className="muted">{copy === 'copied' ? '문의 정보를 복사했어요.' : ''}</span>
    {copy === 'manual' && <textarea aria-label="복사할 문의 정보" readOnly value={report} onFocus={event => event.target.select()} />}
  </div>
}
