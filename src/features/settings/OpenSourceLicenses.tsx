import { useLayoutEffect, useRef } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { Card, StatusNotice } from '../../components/ui.tsx'
import { SettingsRow } from './SettingsMain.tsx'
import settings from './SettingsMain.module.css'
import styles from './SupportSettings.module.css'

export type LicenseEntry = {
  name: string
  version: string | null
  license: string
  documents: { file: string; text: string }[]
}

export function OpenSourceLicenses({ entries, selected, onOpen, onBack, onRetry }: {
  entries: LicenseEntry[] | null; selected?: number; onOpen: (index: number) => void; onBack: () => void; onRetry?: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const rows = useRef(new Map<number, HTMLButtonElement>())
  const previous = useRef<number | undefined>(undefined)
  const entry = selected === undefined ? undefined : entries?.[selected]
  useLayoutEffect(() => {
    const row = previous.current === undefined ? undefined : rows.current.get(previous.current)
    previous.current = selected
    if (selected === undefined && row) row.focus()
    else {
      window.scrollTo(0, 0)
      heading.current?.focus({ preventScroll: true })
    }
  }, [selected])
  return <section className={settings.page}>
    <RecordSubpageHeader title={entry?.name ?? '오픈소스 라이선스'} onBack={onBack}
      backLabel={entry ? '오픈소스 라이선스로' : '고객지원으로'} headingRef={heading} />
    {entry ? <Card className={styles.licenseDocument}>
      <p className="muted small">{entry.license}{entry.version && ' · ' + entry.version}</p>
      {entry.documents.map(document => <section key={document.file}>
        {entry.documents.length > 1 && <h2>{document.file}</h2>}
        <pre>{document.text}</pre>
      </section>)}
    </Card> : <>
      <p className="muted small">OVERLOAD에서 사용하는 오픈소스의 저작권 및 이용 조건이에요.</p>
      {entries ? <Card className={settings.rows}>{entries.map(({ name, version, license }, index) =>
        <SettingsRow key={name + '@' + version} title={name} description={version ? license + ' · ' + version : license} wrapDescription
          ref={node => { if (node) rows.current.set(index, node); else rows.current.delete(index) }}
          onClick={() => onOpen(index)} />)}</Card>
        : onRetry ? <ReadError layout="page" title="라이선스를 불러오지 못했어요" action={<RefreshButton appearance="retry" onRefresh={onRetry} />} />
          : <StatusNotice>라이선스 목록을 불러오고 있어요.</StatusNotice>}
    </>}
  </section>
}
