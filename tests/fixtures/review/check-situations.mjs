import assert from 'node:assert/strict'

const watch = `
  window.previewProblems = []
  addEventListener('error', event => previewProblems.push(event.message))
  addEventListener('unhandledrejection', event => previewProblems.push(String(event.reason)))
  const refuse = (name, expected = () => false) => key => {
    if (expected(key)) return previewProblems.push(name + (window.top.previewTrace ? new Error().stack : '')); throw new Error('Unexpected Preview IO: ' + name) }
  IDBFactory.prototype.open = refuse('IndexedDB open')
  IDBFactory.prototype.deleteDatabase = refuse('IndexedDB delete')
  if (window.ServiceWorkerContainer) ServiceWorkerContainer.prototype.register = refuse('Service Worker')
  // The product caches settings per account, and only the sample account may appear here.
  Storage.prototype.setItem = refuse('storage write', key => String(key).includes('10000000-1111-4222-8333-000000000001'))
  Storage.prototype.removeItem = refuse('storage removal')
`

/** Opens every catalog situation and returns the ones that do not reach their screen. */
export async function checkSituations({ evaluate, send, waitFor, url, only, width = 320, columns = 6, onShown }) {
  const height = 852
  await send('Page.enable')
  await send('Page.addScriptToEvaluateOnNewDocument', { source: watch })
  await send('Emulation.setDeviceMetricsOverride', { width: width * columns, height, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url })
  await waitFor(() => evaluate('!!window.previewSituations'), 'situation list')
  const all = await evaluate('window.previewSituations')
  assert.equal(new Set(all.map(item => item.id)).size, all.length, 'situation ids are unique')
  const waiting = all.filter(item => !only || only.includes(item.id))
  const retries = []
  const failures = []
  const count = waiting.length
  await evaluate(`document.body.innerHTML = '<div style="position:fixed;inset:0;display:flex"></div>'`)
  // Several phone-sized frames share one page so the whole catalog stays quick to check.
  const open = (item, column) => evaluate(`new Promise(resolve => {
    document.getElementById('column-${column}')?.remove()
    const frame = Object.assign(document.createElement('iframe'), { id: 'column-${column}', src: '?frame=${item.id}&${item.query}' })
    frame.style.cssText = 'position:absolute;border:0;top:0;left:${column * width}px;width:${width}px;height:${height}px'
    document.body.firstChild.append(frame)
    const deadline = Date.now() + 16000
    const timer = setInterval(() => {
      const page = frame.contentDocument?.documentElement, state = page?.dataset.situation
      if (state !== 'ready' && state !== 'failed' && Date.now() < deadline) return
      clearInterval(timer)
      const problems = [...frame.contentWindow.previewProblems ?? []]
      if (state !== 'ready') problems.push(page?.querySelector('[data-situation-failure]')?.textContent ?? 'not ready')
      if (page && page.scrollWidth > ${width}) problems.push('wider than ' + page.clientWidth + ': ' + page.scrollWidth)
      resolve(problems)
    }, 50)
  })`)
  await Promise.all(Array.from({ length: columns }, async (_, column) => {
    for (let item = waiting.shift(); item; item = waiting.shift()) {
      const problems = await open(item, column)
      if (problems.length) retries.push(item)
      else await onShown?.(item.id, column, problems)
    }
  }))
  // Frames share the page's Back history, so a screen that goes back is judged again on its own.
  await evaluate('document.body.firstChild.replaceChildren()')
  for (const item of retries) {
    const problems = await open(item, 0)
    if (problems.length) failures.push({ id: item.id, problems })
    await onShown?.(item.id, 0, problems)
  }
  return { count, failures }
}

/** Walks the list the way a reviewer does: pick a group, open a situation, step through, go back. */
export async function checkCatalog({ evaluate, send, waitFor, click, url }) {
  await send('Page.enable')
  const shown = label => waitFor(() => evaluate(`(() => {
    const frame = document.querySelector('iframe')
    return frame?.title === ${JSON.stringify(label)} && frame.contentDocument?.documentElement?.dataset.situation === 'ready'
  })()`), label)
  const listed = () => evaluate("document.querySelector('nav[aria-label=\"화면 분류\"]').getClientRects().length > 0")
  for (const width of [320, 393, 1280]) {
    const phone = width < 960
    await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: phone })
    await send('Page.navigate', { url })
    await click('설정', 'nav[aria-label="화면 분류"] button')
    await click('공지 없음')
    await shown('공지 없음')
    assert.equal(await listed(), !phone)
    await click('다음')
    await shown('불러오는 중')
    await click('이전')
    await shown('공지 없음')
    await click('다시 보기')
    await shown('공지 없음')
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, width + 'px')
    if (phone) await click('목록')
    else await evaluate('history.back()')
    await waitFor(() => evaluate("!document.querySelector('iframe') && !new URLSearchParams(location.search).has('view')"), 'list again')
    assert.equal(await listed(), true)
    assert.equal(await evaluate("document.querySelector('nav[aria-label=\"화면 분류\"] button[aria-pressed=true]').innerText"), '설정')
  }
  await send('Page.navigate', { url: url + '?view=dialog-delete' })
  await shown('삭제 확인')
  const reopened = situation => evaluate(`document.documentElement.dataset.situation === ${JSON.stringify(situation)}`)
  await send('Page.navigate', { url: url + '?frame=statistics-activity&records=normal' })
  await waitFor(() => reopened('ready'), 'situation in its own tab')
  await evaluate("document.documentElement.dataset.situation = 'old'")
  await send('Page.reload')
  await waitFor(() => reopened('ready'), 'the same situation after a reload')
}
