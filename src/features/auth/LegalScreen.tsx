import { useLayoutEffect, useRef } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import type { LegalDocument } from './legal-document.ts'
import styles from './LegalScreen.module.css'

const titles = { terms: '이용약관', privacy: '개인정보 처리방침' }
export type LegalExample = { heading: string; text: string }[]

export function LegalScreen({ document, onBack, example }: {
  document: LegalDocument; onBack: () => void; example?: LegalExample
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [document])
  return <article className={styles.document}>
    <RecordSubpageHeader title={titles[document]} onBack={onBack} backLabel="로그인으로" headingRef={heading} />
    {example ? <>
      <p className={styles.meta}>검토용 예시 · 시행일 미정</p>
      {example.map(section => <section key={section.heading}>
        <h2>{section.heading}</h2>
        <p>{section.text}</p>
      </section>)}
    </> : <p className={styles.meta}>정식 서비스 전에 이 문서를 공개할 예정이에요.</p>}
  </article>
}
