import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog } from '../../components/Dialog.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { navigateBack, useScreenHistory } from '../../app/navigation.ts'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { releaseHistory } from '../../pwa/release-notes.ts'
import { InquiryDialog } from '../support/InquiryDialog.tsx'
import { inquiries, inquiryReceived, useInquirySender } from '../support/inquiry.ts'
import type { InquiryKind, InquirySender } from '../support/inquiry.ts'
import { SupportAddress } from '../support/SupportAddress.tsx'
import { SettingsRow, SettingsRowContent } from './SettingsMain.tsx'
import { OpenSourceLicenses } from './OpenSourceLicenses.tsx'
import type { LicenseEntry } from './OpenSourceLicenses.tsx'
import { supportFaq, supportGuide } from './support-content.ts'
import settings from './SettingsMain.module.css'
import styles from './SupportSettings.module.css'

type SupportDocument = '자주 묻는 질문' | '사용법' | '업데이트 내역'

export function SupportSettings({ onBack, onNotices }: { onBack: () => void; onNotices?: React.MouseEventHandler<HTMLButtonElement> }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [documentTitle, setDocumentTitle] = useState<SupportDocument>()
  const sender = useInquirySender()
  const [inquiry, setInquiry] = useState<{ sender: InquirySender; kind: InquiryKind }>()
  const feedback = useSuccessToast('support')
  const [licensePage, setLicensePage] = useScreenHistory<{ selected?: number } | null>('support-licenses', null)
  const [licenses, setLicenses] = useState<LicenseEntry[] | null>(null)
  const [licenseFailed, setLicenseFailed] = useState(false)
  const licenseRead = useRef<AbortController | null>(null)
  const licenseButton = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (licensePage) return
    if (licenses) licenseButton.current?.focus()
    else heading.current?.focus({ preventScroll: true })
  }, [licensePage, licenses])
  useEffect(() => () => {
    licenseRead.current?.abort()
    licenseRead.current = null
  }, [])

  const loadLicenses = useCallback(async (open: boolean) => {
    if (licenseRead.current) return
    const abort = new AbortController()
    licenseRead.current = abort
    try {
      const response = await fetch('/licenses/catalog.json', { signal: abort.signal })
      if (!response.ok) throw new Error('License catalog not available')
      const entries: LicenseEntry[] = await response.json()
      if (abort.signal.aborted) return
      setLicenseFailed(false)
      setLicenses(entries)
      if (open) setLicensePage({})
    } catch {
      if (!abort.signal.aborted) setLicenseFailed(true)
    } finally {
      if (licenseRead.current === abort) licenseRead.current = null
    }
  }, [setLicensePage])
  useEffect(() => {
    if (!licensePage || licenses || licenseFailed) return
    let current = true
    queueMicrotask(() => { if (current) void loadLicenses(false) })
    return () => { current = false }
  }, [licensePage, licenses, licenseFailed, loadLicenses])
  if (licensePage) return <>
    <OpenSourceLicenses entries={licenses} selected={licensePage.selected} onOpen={selected => setLicensePage({ selected })}
      onBack={() => navigateBack(() => setLicensePage(licensePage.selected === undefined ? null : {}, true))} />
    {licenseFailed && <StatusNotice error>라이선스를 불러오지 못했어요. <Button onClick={() => void loadLicenses(false)}>다시 확인</Button></StatusNotice>}
  </>

  return <section aria-label="고객지원" className={settings.page}>
    <RecordSubpageHeader title="고객지원" onBack={onBack} backLabel="설정으로" headingRef={heading} />
    <section className={styles.group} aria-labelledby="support-contact-heading">
      <h2 id="support-contact-heading">문의하기</h2>
      <Card className={settings.rows}>
        {inquiries.map(({ kind, icon, title, description }) => <SettingsRow key={kind} icon={icon} title={title} description={description} wrapDescription
          onClick={() => sender ? setInquiry({ sender, kind }) : feedback.show('로그인한 회원만 앱에서 문의할 수 있어요.', 'info')} />)}
        <SupportAddress>{(address, copyButton) => <div className={`${settings.row} ${settings.itemLayout}`} data-wrap-description>
          <SettingsRowContent icon="email" title="고객지원 이메일" description={address} />{copyButton}
        </div>}</SupportAddress>
      </Card>
    </section>
    <section className={styles.group} aria-labelledby="support-help-heading">
      <h2 id="support-help-heading">도움말</h2>
      <Card className={settings.rows}>
        <SettingsRow icon="support" title="자주 묻는 질문" description="계정, 운동 기록과 동기화" onClick={() => setDocumentTitle('자주 묻는 질문')} wrapDescription />
        <SettingsRow icon="book" title="사용법" description="루틴 설정부터 운동 기록과 업데이트까지" onClick={() => setDocumentTitle('사용법')} wrapDescription />
      </Card>
    </section>
    <section className={styles.group} aria-labelledby="support-info-heading">
      <h2 id="support-info-heading">서비스 정보</h2>
      <Card className={settings.rows}>
        {onNotices && <SettingsRow icon="bell" title="공지사항" description="서비스 운영 안내" onClick={onNotices} wrapDescription />}
        <SettingsRow icon="book" title="오픈소스 라이선스" ref={licenseButton} description="서드파티 저작권 및 이용 조건"
          onClick={() => licenses ? setLicensePage({}) : void loadLicenses(true)} />
        {licenseFailed && <StatusNotice error>라이선스를 불러오지 못했어요.</StatusNotice>}
        <SettingsRow icon="info" title="업데이트 내역" description="버전별 변경사항" onClick={() => setDocumentTitle('업데이트 내역')} wrapDescription />
      </Card>
    </section>
    {inquiry && <InquiryDialog {...inquiry} onClose={() => setInquiry(undefined)}
      onReceived={() => { setInquiry(undefined); feedback.show(inquiryReceived) }} />}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} />
    {documentTitle && <Dialog title={documentTitle} onClose={() => setDocumentTitle(undefined)} className={styles.document}>
      <div className={styles.entries}>
        {documentTitle === '자주 묻는 질문' && supportFaq.map(entry => <details key={entry.title}>
          <summary>{entry.title}</summary>
          <p>{entry.text}</p>
        </details>)}
        {documentTitle === '사용법' && supportGuide.map(entry => <section key={entry.title}>
          <h3>{entry.title}</h3><p>{entry.text}</p>
        </section>)}
        {documentTitle === '업데이트 내역' && releaseHistory.map(release => <section key={release.version}>
          <h3>v{release.version} <time dateTime={release.date}>{release.date}</time></h3>
          {release.notes.map(note => <div className={styles.note} key={note.title}>
            <h4>{note.title}</h4>
            <ul>{note.items.map(item => <li key={item}>{item}</li>)}</ul>
          </div>)}
        </section>)}
      </div>
      <Button onClick={() => setDocumentTitle(undefined)}>닫기</Button>
    </Dialog>}
  </section>
}
