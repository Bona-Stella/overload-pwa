import { useCallback, useState } from 'react'

/** Share first-page cache and publication rules while callers own reads and their scope. */
export function useSearchPages<Page extends { key: string }>(context: string, key: string, localPage?: Page) {
  const [cache, setCache] = useState(() => ({ context, pages: new Map<string, Page>() }))
  const [displayed, setDisplayed] = useState<{ context: string; page: Page }>()
  const publishPage = useCallback((page: Page) => {
    setCache(previous => {
      const pages = new Map(previous.context === context ? previous.pages : undefined)
      pages.delete(page.key)
      pages.set(page.key, page)
      if (pages.size > 8) pages.delete(pages.keys().next().value!)
      return { context, pages }
    })
    setDisplayed({ context, page })
  }, [context])
  const clearPages = useCallback(() => {
    setCache({ context, pages: new Map() })
    setDisplayed(undefined)
  }, [context])
  const current = localPage ?? (cache.context === context ? cache.pages.get(key) : undefined)
  if (current && displayed?.page !== current) setDisplayed({ context, page: current })
  const retained = current ?? (displayed?.context === context ? displayed.page : undefined)
  return { current, retained, publishPage, clearPages }
}
