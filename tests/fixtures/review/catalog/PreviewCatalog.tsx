import { useEffect, useState } from 'react'
import theme from '../../../../src/app/theme.module.css'
import { Button } from '../../../../src/components/ui.tsx'
import { categories, findSituation, situations } from './situations.ts'
import styles from './PreviewCatalog.module.css'

const viewed = () => findSituation(new URLSearchParams(location.search).get('view'))
const categoryOf = (id?: string) => categories.find(category => category.groups.some(group => group.situations.some(item => item.id === id)))
const frameUrl = (id: string, query: string) => `?frame=${id}&${query}`

// The automatic check opens the same list the reviewer sees.
Object.defineProperty(window, 'previewSituations', { value: situations, configurable: true })

/** Lists ready-made situations. Choosing one shows the product screen already in that state. */
export default function PreviewCatalog() {
  const [situation, setSituation] = useState(viewed)
  const [categoryId, setCategoryId] = useState(() => categoryOf(situation?.id)?.id ?? categories[0].id)
  const [attempt, setAttempt] = useState(0)
  const category = categories.find(item => item.id === categoryId)!
  useEffect(() => {
    const follow = () => {
      const next = viewed()
      setSituation(next)
      if (next) setCategoryId(categoryOf(next.id)!.id)
    }
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [])

  const open = (id: string) => {
    const url = new URL(location.href)
    url.searchParams.set('view', id)
    // Moving between situations keeps one history entry, so Back returns to the list.
    if (situation) history.replaceState(history.state, '', url)
    else history.pushState({ previewList: true }, '', url)
    setSituation(findSituation(id))
    setCategoryId(categoryOf(id)!.id)
    setAttempt(value => value + 1)
  }
  const close = () => {
    if (history.state?.previewList) { history.back(); return }
    const url = new URL(location.href)
    url.searchParams.delete('view')
    history.replaceState(null, '', url)
    setSituation(undefined)
  }
  const index = situation ? situations.indexOf(situation) : -1
  const previous = situations[index - 1], next = situations[index + 1]

  return <main className={`${theme.theme} ${styles.page}`} data-theme="normal" data-viewing={!!situation || undefined}>
    <div className={styles.browse}>
      <header>
        <h1>화면 Preview</h1>
        <p>상황을 누르면 예시 데이터로 준비된 실제 화면이 열려요.</p>
      </header>
      <nav aria-label="화면 분류" className={styles.categories}>
        {categories.map(item => <Button key={item.id} shape="control" aria-pressed={item.id === categoryId}
          onClick={() => setCategoryId(item.id)}>{item.title}</Button>)}
      </nav>
      {category.groups.map(group => <section key={group.title} aria-label={group.title} className={styles.group}>
        <h2>{group.title}</h2>
        <div className={styles.situations}>
          {group.situations.map(item => <Button key={item.id} shape="control" aria-pressed={item === situation}
            onClick={() => open(item.id)}>{item.label}</Button>)}
        </div>
      </section>)}
    </div>
    <section className={styles.viewer} aria-label="선택한 화면">
      {situation ? <>
        <div className={styles.bar}>
          <strong>{situation.label}</strong>
          <div className={styles.actions}>
            <Button shape="control" className={styles.close} onClick={close}>목록</Button>
            <Button shape="control" disabled={!previous} onClick={() => open(previous.id)}>이전</Button>
            <Button shape="control" disabled={!next} onClick={() => open(next.id)}>다음</Button>
            <Button shape="control" onClick={() => setAttempt(value => value + 1)}>다시 보기</Button>
            <a href={frameUrl(situation.id, situation.query)} target="_blank" rel="noreferrer">새 탭</a>
          </div>
        </div>
        <iframe key={situation.id + attempt} title={situation.label} src={frameUrl(situation.id, situation.query)} allow="clipboard-write 'self'" />
      </> : <p className={styles.empty}>확인할 상황을 선택해 주세요.</p>}
    </section>
  </main>
}
