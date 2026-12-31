import assert from 'node:assert/strict'
import { pageSettled } from '../page-settled.mjs'

const portrait = [320, 568], landscape = [844, 390]
const box = selector => `(() => {
  const { top, bottom, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
  return { top, bottom, height }
})()`
const notices = `[...document.querySelectorAll('[data-screen-fixed][data-tone]')].filter(pill => pill.checkVisibility())
  .map(pill => pill.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })).sort((a, b) => a.top - b.top)`

/** Notices, dropdowns and the save panel must stay apart on the smallest phone and on a phone held sideways. */
export async function checkSmallScreens({ evaluate, send, waitFor, url }) {
  await send('Page.enable')
  const resize = async ([width, height]) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true })
    await waitFor(() => evaluate(`innerWidth === ${width} && innerHeight === ${height}`), width + 'x' + height)
    await evaluate(pageSettled)
  }
  await send('Page.navigate', { url })
  await waitFor(() => evaluate('!!window.previewSituations'), 'situation list')
  const situations = await evaluate('window.previewSituations')
  const show = async id => {
    const { query } = situations.find(item => item.id === id)
    await send('Page.navigate', { url: `${url}?frame=${id}&${query}` })
    await waitFor(() => evaluate(`document.documentElement.dataset.situation === 'ready' && location.search.includes('frame=${id}&')`), id)
    await evaluate(pageSettled)
  }

  for (const size of [portrait, landscape]) {
    await resize(size)
    await show('start-check-failed')
    const [older, newer, ...more] = await evaluate(notices)
    assert.ok(older && newer && !more.length, 'two notices at ' + size)
    assert.ok(older.bottom < newer.top && older.top > 0 && newer.bottom <= size[1], JSON.stringify({ size, older, newer }))

    for (const id of ['schedule-conflict', 'schedule-save-unknown', 'schedule-save-failed']) {
      await show(id)
      await evaluate("window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })")
      // The notice follows once the page has come to rest.
      await waitFor(async () => {
        await evaluate(pageSettled)
        const [notice] = await evaluate(notices)
        const action = await evaluate(box('form[aria-label="주간 일정 편집"] > [data-toast-clear]'))
        return notice && notice.bottom < action.top && action.bottom <= size[1]
      }, `${id} action stays uncovered at ${size}`)
    }
  }

  for (const [size, id] of [[landscape, 'finish-rejected'], [[568, 320], 'finish-rejected'], [[568, 320], 'save-failed'], [portrait, 'finish-rejected']]) {
    await resize(size)
    await show(id)
    const panel = await evaluate(box('[data-keyboard-header]'))
    const footer = await evaluate(box('[data-workout-frame] > footer'))
    assert.ok(panel.height > 100 && panel.bottom < footer.top, JSON.stringify({ size, id, panel, footer }))
  }

  await resize([320, 760])
  await show('routine-edit')
  const trigger = '[data-dropdown-label="부하 방식 · 선택"]'
  await evaluate(`(() => {
    const button = document.querySelector('${trigger}')
    button.scrollIntoView({ block: 'end', behavior: 'instant' })
    window.scrollBy({ top: 200, behavior: 'instant' })
    button.click()
  })()`)
  for (const size of [[320, 480], [568, 320], [320, 360], landscape, portrait]) {
    await resize(size)
    const shown = await evaluate(`(() => {
      const rect = node => { const { top, bottom } = node.getBoundingClientRect(); return { top, bottom } }
      const button = document.querySelector('${trigger}')
      return { open: button.ariaExpanded, header: rect(document.querySelector('form.online-routine > header')).bottom,
        footer: rect(document.querySelector('form.online-routine footer')).top, button: rect(button), panel: rect(document.getElementById(button.getAttribute('aria-controls'))) }
    })()`)
    assert.equal(shown.open, 'true')
    for (const part of [shown.button, shown.panel]) {
      assert.ok(part.top >= shown.header && part.bottom <= shown.footer && part.bottom - part.top >= 48, JSON.stringify({ size, shown }))
    }
  }
}
