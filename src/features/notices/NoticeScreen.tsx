import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { UnreadDot } from '../../components/common-ui/UnreadDot.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { legalPaths } from '../auth/legal-document.ts'
import type { LegalDocument } from '../auth/legal-document.ts'
import { noticeTypes } from './contract.ts'
import type { Notice, NoticeDetail } from './contract.ts'
import settings from '../settings/SettingsMain.module.css'
import styles from './NoticeScreen.module.css'

const publishDate = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul',
})

function Metadata({ notice }: { notice: Notice }) {
  return <span className={styles.meta}>
    <span>{noticeTypes[notice.type]}</span><time dateTime={notice.publishedAt}>{publishDate.format(Date.parse(notice.publishedAt))}</time>
  </span>
}

export function NoticeListScreen({ items, loading, issue, onBack, onOpen, onRetry, backLabel, returnId }: {
  items: Notice[] | null; loading: boolean; issue: string; onBack: () => void; backLabel: string; returnId: string | null;
  onOpen: (id: string) => void; onRetry: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const rows = useRef(new Map<string, HTMLButtonElement>())
  useLayoutEffect(() => {
    const selected = returnId ? rows.current.get(returnId) : null
    if (selected) selected.focus()
    else {
      window.scrollTo(0, 0)
      heading.current?.focus({ preventScroll: true })
    }
  }, [returnId])
  return <section className={styles.screen} aria-busy={loading}>
    <RecordSubpageHeader title="공지사항" onBack={onBack} backLabel={backLabel} headingRef={heading} />
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    {!items ? (loading ? <StatusNotice>공지사항을 불러오고 있어요.</StatusNotice>
      : <Button variant="secondary" shape="control" onClick={onRetry}>다시 확인</Button>)
      : !items.length ? <StatusNotice>등록된 공지사항이 없어요.</StatusNotice>
        : <Card className={settings.rows + ' ' + styles.list}>
          {items.map(notice => <button key={notice.id} type="button" className={settings.row + ' ' + settings.itemLayout}
            ref={node => { if (node) rows.current.set(notice.id, node); else rows.current.delete(notice.id) }}
            onClick={() => onOpen(notice.id)}>
            <span className={styles.summary}><span className={styles.heading}><strong>{notice.title}</strong>{!notice.read && <UnreadDot />}</span>
              <Metadata notice={notice} /></span>
            <Icon icon={settingsIcons.forward} size={18} />
          </button>)}
        </Card>}
  </section>
}

export function NoticeDetailScreen({ detail, issue, loading, onBack, onRetry, onLegal, markRead }: {
  detail: NoticeDetail | null; issue: string; loading: boolean; onBack: () => void; onRetry: () => void;
  onLegal: (document: LegalDocument) => void; markRead: (notice: Notice, signal: AbortSignal) => Promise<void>
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [readError, setReadError] = useState<Notice | null>(null)
  const notice = detail?.notice
  useLayoutEffect(() => {
    if (!notice) return
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [notice])
  useEffect(() => {
    if (!notice || notice.read) return
    const abort = new AbortController()
    void markRead(notice, abort.signal).catch(() => { if (!abort.signal.aborted) setReadError(notice) })
    return () => abort.abort()
  }, [markRead, notice])
  return <article className={styles.screen} aria-busy={loading}>
    <RecordSubpageHeader title={notice?.title ?? '공지사항'} onBack={onBack} backLabel="공지사항 목록으로" headingRef={heading} />
    {notice && detail ? <Card className={styles.detail}>
      <Metadata notice={notice} />
      <p className={styles.body}>{detail.body}</p>
      {(notice.termsVersion || notice.privacyVersion) && <div className={styles.links}>
        {notice.termsVersion && <LegalLink document="terms" onOpen={onLegal}>이용약관</LegalLink>}
        {notice.privacyVersion && <LegalLink document="privacy" onOpen={onLegal}>개인정보 처리방침</LegalLink>}
      </div>}
      {readError === notice && <><StatusNotice error>읽음 상태를 확인하지 못했어요.</StatusNotice>
        <Button shape="control" variant="secondary" onClick={onRetry}>공지 다시 확인</Button></>}
    </Card> : loading ? <StatusNotice>공지 내용을 불러오고 있어요.</StatusNotice>
      : <><StatusNotice error>{issue}</StatusNotice>
        <Button shape="control" variant="secondary" onClick={onRetry}>다시 확인</Button></>}
  </article>
}

function LegalLink({ document, onOpen, children }: { document: LegalDocument; onOpen: (document: LegalDocument) => void; children: string }) {
  return <a href={legalPaths[document]} onClick={event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    onOpen(document)
  }}>{children}</a>
}
