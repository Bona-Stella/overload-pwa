import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { DotList } from '../../components/common-ui/DotList.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { legalEffectiveDate, signupDocuments, type LegalDocument } from './legal-document.ts'
import terms from '../../../docs/product/legal/OVERLOAD-TERMS-v1.0.md?raw'
import privacy from '../../../docs/product/legal/OVERLOAD-PRIVACY-v1.0.md?raw'
import styles from './LegalScreen.module.css'

const titles = { terms: '이용약관', privacy: '개인정보 처리방침' }
export type LegalExample = { heading: string; text: string }[]

export function LegalScreen({ document, onBack, example, backLabel = "로그인으로" }: {
  document: LegalDocument; onBack: () => void; example?: LegalExample; backLabel?: string
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [document])
  return <article className={styles.document}>
    <RecordSubpageHeader title={titles[document]} onBack={onBack} backLabel={backLabel} headingRef={heading} />
    {example ? <>
      <p className={styles.meta}>검토용 예시 · 시행일 미정</p>
      {example.map(section => <section key={section.heading}>
        <h2>{section.heading}</h2>
        <p>{section.text}</p>
      </section>)}
    </> : <>
      <p className={styles.meta}>버전 {document === "terms" ? signupDocuments.termsVersion : signupDocuments.privacyNoticeVersion} · 시행 예정일 {legalEffectiveDate}</p>
      <LegalBody source={document === "terms" ? terms : privacy} />
    </>}
  </article>
}

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\x60[^\x60]+\x60|https:\/\/[^\s]+|bona\.stella\.91@gmail\.com)/g).map((part, index) => {
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith("\x60")) return <code key={index}>{part.slice(1, -1)}</code>
    if (part.startsWith("https://")) return <a key={index} href={part}>{part}</a>
    if (part === "bona.stella.91@gmail.com") return <a key={index} href={"mailto:" + part}>{part}</a>
    return part
  })
}

const textBlocks = (source: string) => source.trim().split(/\r?\n\s*\r?\n/)

export function LegalBody({ source }: { source: string }) {
  return textBlocks(source).slice(2).map((block, index) => <LegalBlock key={index} block={block} />)
}

/** An operator's notice: each numbered heading stays close to its own text. */
export function NoticeBody({ source }: { source: string }) {
  const sections: ReactNode[][] = [[]]
  textBlocks(source).forEach((block, index) => {
    const title = block.startsWith('## ') ? block.slice(3) : block === '적용 문서' || /^\d+\. \S.*$/.test(block) ? block : null
    if (title !== null && sections.at(-1)!.length) sections.push([])
    sections.at(-1)!.push(title !== null ? <h2 key={index}>{inline(title)}</h2> : <LegalBlock key={index} block={block} notice />)
  })
  return sections.map((content, index) => <section key={index}>{content}</section>)
}

function LegalBlock({ block, notice = false }: { block: string; notice?: boolean }) {
  const lines = block.split(/\r?\n/)
  if (block.startsWith("## ")) return <h2>{block.slice(3)}</h2>
  if (block.startsWith("### ")) return <h3>{block.slice(4)}</h3>
  if (lines.every(line => line.startsWith("- "))) {
    return notice ? <DotList items={lines.map(line => inline(line.slice(2)))} />
      : <ul>{lines.map(line => <li key={line}>{inline(line.slice(2))}</li>)}</ul>
  }
  if (lines[0].startsWith("|") && lines[1]?.startsWith("| ---")) {
    const cells = (line: string) => line.split("|").slice(1, -1).map(cell => cell.trim())
    const [name, value, ...others] = cells(lines[0])
    return <div className={styles.items}>
      <p>{name} · {value}</p>
      <dl>{lines.slice(2).map((line, row) => {
        const [title, text, ...more] = cells(line)
        return <div key={row}><dt>{inline(title)}</dt><dd>{inline(text)}</dd>{more.map((cell, column) => <dd key={column}><small>{others[column]}: {inline(cell)}</small></dd>)}</div>
      })}</dl>
    </div>
  }
  return <p>{inline(lines.join(" "))}</p>
}
