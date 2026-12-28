export function candidateStability({ performed, growth, hold, release, response, check, until, visible, button, flush, requests }) {
  const root = '.record-search'
  const tap = async label => (await until(() => button(label), label)).click()
  const readFrame = () => {
    const search = document.querySelector(root)
    const selection = search.querySelector('[aria-label="운동 부위 필터"] [aria-pressed="true"]')
    const result = search.querySelector('ul')
    const rows = [...(result?.querySelectorAll('li > button:first-child') ?? [])]
    const empty = search.querySelector('[data-content-state="empty"]')
    return {
      open: search.dataset.searchState === 'EDITING', tag: selection?.textContent, rows: rows.map(node => node.innerText),
      height: (result ?? empty)?.getBoundingClientRect().height,
      empty: !!empty, skeleton: !!search.querySelector('[data-loading-skeleton]'),
      busy: search.getAttribute('aria-busy') === 'true',
      colors: rows.map(node => [getComputedStyle(node).opacity, getComputedStyle(node).color]),
      locked: !!rows.length && rows.every(node => node.disabled),
    }
  }
  const textInput = () => document.querySelector(root + ' input[type="search"]')
  const type = value => {
    const input = textInput()
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const confirmed = (tag, size) => until(() => {
    const frame = readFrame()
    return frame.tag === tag && !frame.busy && frame.rows.length === size && (size > 0 || frame.empty)
  }, tag + ' results ' + size)
  const display = ({ tag, rows, height, empty, colors }) => [tag, rows, height ?? null, empty, colors]
  const resultDisplay = frame => display(frame).slice(1)
  async function sample(task) {
    const frames = [readFrame()]
    let frame = requestAnimationFrame(function record() {
      frames.push(readFrame())
      frame = requestAnimationFrame(record)
    })
    try { await task(); await flush(); return frames }
    finally { cancelAnimationFrame(frame) }
  }
  const candidateReads = (from, path) => requests.slice(from).filter(request => request.path === path).map(row => new URLSearchParams(row.query))

  async function verify(name, path, updatedName, open) {
    const first = hold(path)
    const start = requests.length
    const cold = await sample(async () => {
      await open()
      await until(() => first.length === 1, 'first candidate read')
      await flush()
      check(name + ' pending first read has no fake result', [readFrame().busy, readFrame().empty], [true, false])
      release(path)
      await confirmed('전체', 3)
    })
    check(name + ' initial search with no cache', [cold.some(frame => frame.skeleton), candidateReads(start, path).length], [false, 1])
    const from = requests.length
    await tap('검색 닫기')
    await tap('검색 목록 열기')
    await confirmed('전체', 3)
    check(name + ' same criteria reuse only the valid page', candidateReads(from, path).length, 0)
    const firstList = document.querySelector(root + ' ul')
    const firstScroll = firstList.scrollTop
    textInput().focus({ preventScroll: true })
    document.querySelector('body').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    textInput().blur()
    await flush()
    check(name + ' focus and outside pointer preserve the same list and offset', [
      document.querySelector(root + ' ul') === firstList, firstList.scrollTop, readFrame().open, candidateReads(from, path).length,
    ], [true, firstScroll, true, 0])

    async function switchTag(tag, count) {
      const previous = readFrame()
      const held = hold(path)
      const frames = await sample(async () => {
        await tap(tag)
        await until(() => held.length === 1, 'tag candidate read')
        await flush()
        release(path)
        await confirmed(tag, count)
      })
      const pending = frames.filter(frame => frame.tag === tag && frame.busy)
      check(name + ' ' + previous.tag + ' to ' + tag + ' publishes controls and verified rows independently', [
        frames.every(frame => !frame.skeleton),
        pending.length > 0 && pending.every(frame => JSON.stringify(resultDisplay(frame)) === JSON.stringify(resultDisplay(previous))),
        !previous.rows.length || pending.some(frame => frame.locked),
      ], [true, true, true])
    }
    await switchTag('팔', 0)
    await switchTag('등', 1)
    if (path === performed) {
      check(name + ' pages through the scrollable results without an extra action', !!button('운동 더 보기'), false)
      document.querySelector(root + ' ul').dispatchEvent(new Event('scroll'))
    } else await tap('운동 더 보기')
    await confirmed('등', 2)
    const tagField = path === growth ? 'groupCode' : 'regionCode'
    check(name + ' keeps server pagination and tag filters', candidateReads(from, path).map(query =>
      [query.get(tagField), query.get('cursor') ?? query.get('offset')]), [
      ['ARMS', path === growth ? '0' : null], ['BACK', path === growth ? '0' : null], ['BACK', path === growth ? '50' : 'next_page'],
    ])

    const older = hold(path)
    await tap('가슴')
    await until(() => older.length === 1, 'earlier tag request')
    await tap('팔')
    await confirmed('팔', 0)
    release(path)
    await flush()
    check(name + ' cached zero cancels a superseded tag without another request', [older.length, older[0].signal.aborted, readFrame().tag], [1, true, '팔'])

    const beforeCached = requests.length
    await tap('전체')
    await confirmed('전체', 3)
    check(name + ' cached initial criteria are restored without another read', candidateReads(beforeCached, path).length, 0)
    const queryStart = requests.length
    const pendingQuery = hold(path)
    const frames = await sample(async () => {
      type('없는이름')
      await until(() => pendingQuery.length === 1, 'earlier query')
      check(name + ' preserves typed text and focus during a read', [textInput().value, textInput() === document.activeElement, readFrame().locked], ['없는이름', true, true])
      type('로우')
      await until(() => pendingQuery.length === 2, 'latest query')
      pendingQuery[1].resolve(pendingQuery[1].reply)
      await confirmed('전체', 1)
      release(path)
    })
    check(name + ' query uses the server and ignores late empty replies', [
      pendingQuery[0].signal.aborted, frames.some(frame => frame.skeleton || frame.empty),
      readFrame().rows[0].startsWith('시티드로우'), candidateReads(queryStart, path).map(query => query.get('q')),
    ], [true, false, true, ['없는이름', '로우']])
    await tap('검색어 지우기')
    await confirmed('전체', 3)
    check(name + ' X keeps the input and restores cached results', [
      textInput() === document.activeElement, textInput().value, candidateReads(queryStart, path).length,
    ], [true, '', 2])

    const failing = hold(path)
    await tap('가슴')
    await until(() => failing.length === 1, 'failing tag request')
    release(path, 'GET', response({ code: 'WORKOUT_DATA_READ_FAILED' }, 503))
    await until(() => visible(root + ' [data-refresh]'), 'candidate retry')
    check(name + ' failure keeps the previous confirmed rows', [readFrame().tag, readFrame().rows.length, readFrame().locked, readFrame().busy], ['가슴', 3, true, false])
    if (path === growth) {
      const retrySelector = root + ' [data-refresh]'
      const retryButton = visible(retrySelector)
      const previous = display(readFrame())
      const repeatedFailure = hold(path)
      retryButton.click()
      retryButton.click()
      await until(() => repeatedFailure.length && retryButton.ariaBusy === 'true', 'growth retry is pending')
      await flush()
      check(name + ' a retry locks the same button and preserves the confirmed results', [
        visible(retrySelector) === retryButton, retryButton.disabled, display(readFrame()), repeatedFailure.length,
      ], [true, true, previous, 1])
      release(path, 'GET', response({ code: 'WORKOUT_DATA_READ_FAILED' }, 503))
      await until(() => visible(retrySelector) === retryButton && !retryButton.disabled, 'failed growth retry is actionable again')
      check(name + ' retry failure leaves the same results and ends progress', [display(readFrame()), retryButton.ariaBusy], [previous, null])
    }
    await tap('새로고침')
    await confirmed('가슴', 1)
    check(name + ' successful retry removes the error action', !!visible(root + ' [data-refresh]'), false)

    const invalidated = hold(path)
    const original = readFrame()
    await tap('기록 변경 표본 적용')
    await until(() => invalidated.length === 1, 'invalidated request')
    check(name + ' invalidation preserves the visible candidate until ready', display(readFrame()), display(original))
    release(path)
    await until(() => readFrame().rows[0]?.startsWith(updatedName), updatedName)

    const closing = hold(path)
    await tap('등')
    await until(() => closing.length === 1, 'candidate before close')
    textInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await until(() => closing[0].signal.aborted, 'closing cancels the request')
    release(path)
    await flush()
    check(name + ' late result cannot reopen search', readFrame().open, false)
  }

  return [
    () => verify('F-60', performed, '1차 벤치프레스', () => tap('검색 목록 열기')),
    // The growth screen opens its list by itself.
    () => verify('F-61', growth, '2차 벤치프레스', () => tap('성장 후보 검증')),
  ]
}
