import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { EmptyState, ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { NoticeButton, NoticeLink } from '../../components/common-ui/NoticeButton.tsx'
import { Card, StatusNotice } from '../../components/ui.tsx'
import { NoticeBody } from '../auth/LegalScreen.tsx'
import { legalPaths } from '../auth/legal-document.ts'
import type { LegalDocument } from '../auth/legal-document.ts'
import { SettingsRow } from '../settings/SettingsMain.tsx'
import { dateInZone } from '../home/model.ts'
import { isUnreadImportantNotice, noticeTypes } from './contract.ts'
import type { Notice, NoticeDetail } from './contract.ts'
import settings from '../settings/SettingsMain.module.css'
import legal from '../auth/LegalScreen.module.css'

const publishDate = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul',
})

function Metadata({ notice }: { notice: Notice }) {
  return <>{noticeTypes[notice.type]} · <time dateTime={notice.publishedAt}>{publishDate.format(Date.parse(notice.publishedAt))}</time></>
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
  return <section className={settings.page} aria-busy={loading}>
    <RecordSubpageHeader title="공지사항" onBack={onBack} backLabel={backLabel} headingRef={heading} />
    {items && issue && <StatusNotice error>{issue}</StatusNotice>}
    {!items ? (loading && !issue ? <StatusNotice>공지사항을 불러오고 있어요.</StatusNotice>
      : <ReadError layout="page" title="공지사항을 불러오지 못했어요" action={<RefreshButton appearance="retry" loading={loading} failure={issue} onRefresh={onRetry} />} />)
      : !items.length ? <EmptyState icon={<Icon icon={settingsIcons.megaphone} />} title="등록된 공지사항이 없어요" />
        : <Card className={settings.rows}>
          {items.map(notice => <SettingsRow key={notice.id} title={notice.title} description={<Metadata notice={notice} />}
            titleTag={notice.importance === 'IMPORTANT' ? <StatusTag kind="error" label="중요" /> : <StatusTag kind="neutral" label="일반" />}
            unread={isUnreadImportantNotice(notice)}
            ref={node => { if (node) rows.current.set(notice.id, node); else rows.current.delete(notice.id) }}
            onClick={() => onOpen(notice.id)} />)}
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
  return <article className={legal.document} aria-busy={loading}>
    <RecordSubpageHeader title={notice?.title ?? '공지사항'} onBack={onBack} backLabel="공지사항 목록으로" headingRef={heading} />
    {notice && detail ? <div className={legal.notice}>
      <div className={legal.noticeMeta}><StatusTag kind="activity" label={noticeTypes[notice.type]} />
        <time dateTime={notice.publishedAt}>{dateInZone(new Date(notice.publishedAt), 'Asia/Seoul').replaceAll('-', '.')}</time></div>
      <NoticeBody source={detail.body} />
      {(notice.termsVersion || notice.privacyVersion) && <div className={legal.noticeLinks}>
        {notice.termsVersion && <LegalLink document="terms" onOpen={onLegal}>이용약관</LegalLink>}
        {notice.privacyVersion && <LegalLink document="privacy" onOpen={onLegal}>개인정보 처리방침</LegalLink>}
      </div>}
      {readError === notice && <ReadError title="읽음 상태를 확인하지 못했어요" action={<NoticeButton icon onClick={onRetry}>다시 확인</NoticeButton>} />}
    </div> : loading ? <StatusNotice>공지 내용을 불러오고 있어요.</StatusNotice>
      : <ReadError layout="page" title={issue} action={<RefreshButton appearance="retry" onRefresh={onRetry} />} />}
  </article>
}

function LegalLink({ document, onOpen, children }: { document: LegalDocument; onOpen: (document: LegalDocument) => void; children: string }) {
  return <NoticeLink href={legalPaths[document]} onClick={event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    onOpen(document)
  }}>{children}</NoticeLink>
}
