import assert from 'node:assert/strict'
import { chooserRows, openHomeChooser } from '../home-chooser.mjs'

export async function checkHomeCompletion({ evaluate, waitFor, click, send, capture }) {
  const home = '[aria-label="홈"]'
  const today = '[aria-label="오늘의 루틴"]'
  const active = '[aria-label="진행 중인 운동"]'
  const recent = '[aria-label="최근 운동"]'
  const start = '[data-click-action="start"]'
  const chooser = '오늘만 다른 루틴 선택'
  const choice = '하체 집중 · 스쿼트와 보조 운동을 포함한 긴 루틴 이름'
  const done = '오늘의 운동을 완료했어요'
  const routine = '상체 푸시 + 러닝'
  const rest = '오늘은 쉬어가는 날'
  const text = selector => evaluate(`document.querySelector(${JSON.stringify(selector)})?.innerText`)
  const visible = selector => evaluate(`!!document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`)
  const update = patch => evaluate(`window.homeCompletion.update(${JSON.stringify(patch)})`)
  const release = async () => {
    await waitFor(() => evaluate('window.homeCompletion?.pending()'), 'Overview request')
    await evaluate('window.homeCompletion.release()')
  }
  const title = value => waitFor(() => evaluate(`document.querySelector(${JSON.stringify(today + ' h2')})?.textContent === ${JSON.stringify(value)}`), value)
  const expectDone = async () => {
    await title(done)
    assert.match(await text(today), /TODAY'S ROUTINE.*오늘의 운동을 완료했어요.*운동 기록은 기록 탭에서 확인할 수 있어요\./s)
    assert.equal(await visible(today + ' time'), true)
    assert.equal(await visible(today + ' ol'), false)
    assert.equal(await visible(start), false)
    assert.equal(await visible(home + ' [data-dropdown-label="' + chooser + '"]'), true)
  }
  const expectRoutine = async (name, canStart = true) => {
    await title(name)
    await waitFor(() => visible(today + ' ol'), 'routine plan')
    assert.equal(await visible(start + (canStart ? ':enabled' : ':disabled')), true)
  }
  const pickRoutine = async (name = choice) => {
    await openHomeChooser({ evaluate, wait: waitFor })
    await waitFor(() => evaluate(`(() => {
      const option = [...document.querySelectorAll(${JSON.stringify(chooserRows)})].find(row => row.querySelector('strong')?.textContent === ${JSON.stringify(name)});
      if (!option?.getClientRects().length || option.disabled) return false;
      option.click();
      return true;
    })()`), name + ' option')
  }
  const actionLayout = card => evaluate(`(() => {
    const card = document.querySelector(${JSON.stringify(card)})
    const button = card.nextElementSibling
    if (!button?.matches('button') || card.querySelector('button')) return null
    const bounds = button.getBoundingClientRect(), cardBounds = card.getBoundingClientRect()
    const css = getComputedStyle(button)
    return [bounds.left, bounds.width, bounds.height, bounds.top - cardBounds.bottom,
      css.borderRadius, css.borderWidth, css.borderColor, css.backgroundColor, css.color, css.fontSize, css.fontWeight, css.opacity]
  })()`)
  const openChooser = () => openHomeChooser({ evaluate, wait: waitFor })
  const restore = async () => { await openChooser(); await click('오늘의 원래 일정으로') }
  const startRequests = () => evaluate('window.homeCompletion.requests.filter(request => request.startsWith("start:"))')
  const compactSurface = () => evaluate(`(() => {
    const card = document.querySelector(${JSON.stringify(today)});
    const css = getComputedStyle(card);
    return [card.getBoundingClientRect().height, css.backgroundColor, css.borderColor, css.padding, css.minBlockSize];
  })()`)
  const dayLabel = () => evaluate('document.querySelector(\'[aria-label="이번 주 일정"] [aria-current="date"]\')?.ariaLabel')
  const refresh = async (result, extra) => {
    const previous = await evaluate('window.homeCompletion.overviewReads()')
    await update({ ...extra, result, revision: previous + 1 })
    await waitFor(() => evaluate(`window.homeCompletion.overviewReads() > ${previous}`), 'Overview refreshed')
  }

  await expectRoutine(routine)
  const startLayout = await actionLayout(today)
  assert.ok(startLayout)
  await capture('j01-start', today)
  assert.equal(await visible('[data-loading-skeleton="home-week"]'), true)
  await release()
  await expectDone()
  await waitFor(() => evaluate(`document.querySelectorAll(${JSON.stringify(recent + ' [data-session-id]')}).length === 3`), 'Home recent records')
  await capture('d02-recent-after', recent)
  const completedSurface = await compactSurface()
  const schedule = await evaluate('window.homeCompletion.schedule()')
  assert.match(await dayLabel(), /전체 달성/)
  await capture('d02-completion', today)
  const completionSurfaces = new Map()
  const viewport = async width => {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 768 })
    await waitFor(() => evaluate(`innerWidth === ${width}`), 'mobile viewport')
  }
  for (const width of [320, 393, 430, 1280]) {
    await viewport(width)
    completionSurfaces.set(width, await compactSurface())
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true)
    assert.equal(await evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(recent + ' [data-session-id]')})).every(row => row.scrollWidth <= row.clientWidth)`), true)
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
  const recentRows = await evaluate(`[...document.querySelectorAll(${JSON.stringify(recent + ' [data-session-id]')})].map(row =>
    [row.dataset.sessionId, row.querySelector('time').textContent, row.querySelector('[data-state]').dataset.state, row.title, row.innerText])`)
  assert.deepEqual(recentRows.map(row => row[0]), await evaluate('window.homeCompletion.rows.map(row => row.id)'))
  assert.deepEqual(recentRows.map(row => row[1].slice(-3)), ['10시', '09시', '08시'])
  assert.deepEqual(recentRows.map(row => row[2]), ['complete', 'missed', 'unknown'])
  for (const [, , , accessible, content] of recentRows) assert.doesNotMatch(accessible + content, /수정됨|전체 운동 시간|0:10|3:18|0:33/)
  await evaluate(`document.querySelector(${JSON.stringify(recent + ' [data-session-id]')}).click()`)
  assert.equal(await text('output'), recentRows[0][0])
  await click('기록', 'nav[aria-label="기본 탐색"] button')
  assert.match(await text('[aria-label="기록 카드 비교"]'), /10:05.*수정됨.*총 0:10/s)
  await click('홈', 'nav[aria-label="기본 탐색"] button')

  await pickRoutine()
  await expectRoutine(choice)
  await click('운동 시작', start)
  const alternateStart = 'start:' + await evaluate('window.homeCompletion.alternateId')
  const originalStart = 'start:' + await evaluate('window.homeCompletion.originalId')
  assert.deepEqual(await startRequests(), [alternateStart])
  await update({ denyStart: true })
  await waitFor(() => visible(start + ':disabled:not([data-button-pending])'), 'existing START write protection')
  await update({ denyStart: false })
  await refresh('PARTIAL', { visit: 1, officialUnknown: true })
  await release()
  await expectRoutine(choice)
  assert.match(await dayLabel(), /부분 달성/)
  await restore()
  await expectDone()
  await evaluate(`void (window.j01TodayCard = document.querySelector(${JSON.stringify(today)}))`)
  await pickRoutine(routine)
  await expectRoutine(routine)
  assert.equal(await visible(today + ' [data-loading-skeleton]'), false)
  assert.equal(await evaluate(`window.j01TodayCard === document.querySelector(${JSON.stringify(today)})`), true)
  assert.deepEqual(await startRequests(), [alternateStart])
  await capture('j01-same-routine-after', today)
  await refresh('FULL', { visit: 2 })
  await expectRoutine(routine)
  await release()
  await waitFor(async () => (await dayLabel()).includes('전체 달성'), 'refreshed default Overview')
  await expectRoutine(routine)
  await click('운동 시작', start)
  assert.deepEqual(await startRequests(), [alternateStart, originalStart])
  await restore()
  await expectDone()
  await openChooser()
  await click('휴식', '[aria-label="루틴 일정 필터"] button')
  await waitFor(() => evaluate(`document.querySelector(${JSON.stringify(chooserRows)})?.textContent.includes('휴식')`), 'temporary rest option')
  await evaluate(`document.querySelector(${JSON.stringify(chooserRows)}).click()`)
  await title(rest)
  for (const [width, [completedHeight, ...completedStyle]] of completionSurfaces) {
    await viewport(width)
    const [restHeight, ...restStyle] = await compactSurface()
    assert.ok(Math.abs(restHeight - completedHeight) < 0.5, `${width}px: rest and completion card height`)
    assert.deepEqual(restStyle, completedStyle, `${width}px: rest and completion card surface`)
  }
  await viewport(393)
  await restore()
  await expectDone()
  await update({ protectedView: true })
  await waitFor(async () => (await text('[aria-label="일반 보기 안내"]'))?.includes('루틴과 운동 기록을 조회만 할 수 있어요.'), 'deload protection notice')
  await openChooser()
  assert.equal(await evaluate(`[...document.querySelectorAll(${JSON.stringify(chooserRows)})].every(row => row.disabled)`), true)
  await update({ protectedView: false })

  await update({ active: true })
  await waitFor(() => visible(active), 'ACTIVE priority')
  const resume = active + ' + button'
  assert.deepEqual(await actionLayout(active), startLayout)
  await capture('j01-resume', active)
  assert.equal(await visible(today), false)
  assert.equal(await visible(start), false)
  await update({ busy: true, tabRefreshing: true })
  await waitFor(() => visible(resume + ':disabled[data-button-pending]'), 'resume temporarily locked during tab refresh')
  assert.deepEqual(await actionLayout(active), startLayout)
  await update({ busy: false, tabRefreshing: false })
  await click('운동 이어가기', resume)
  assert.equal(await evaluate('window.homeCompletion.requests.filter(request => request === "resume").length'), 1)
  await update({ active: false })
  await expectDone()

  for (const [display, label] of [['BELOW', '기준 미달'], ['MISSED', '미수행'], ['SCHEDULED', '오늘 예정'],
    ['PENDING', '운동 판정 대기'], ['UNVERIFIABLE', '확인 불가']]) {
    await refresh(display, { officialUnknown: false })
    if (display === 'BELOW') await expectDone()
    await release()
    await expectRoutine(routine)
    assert.ok((await dayLabel()).includes(label), display)
  }
  await refresh('FULL', { mismatch: true })
  await release()
  await waitFor(async () => (await dayLabel()).includes('전체 달성'), 'different plan Overview result')
  await expectRoutine(routine)
  await refresh('REST', { resting: true, mismatch: false })
  await release()
  await title(rest)
  assert.deepEqual(await compactSurface(), completedSurface)
  assert.equal(await visible(start), false)
  await refresh('SCHEDULED', { resting: false })
  await release()
  await expectRoutine(routine)

  await update({ visible: false, active: true })
  await waitFor(async () => !await visible(home), 'home hidden during workout')
  const beforeFinish = await evaluate('window.homeCompletion.overviewReads()')
  await update({ result: 'FULL', revision: beforeFinish + 1, acknowledged: true })
  await waitFor(() => evaluate(`!!document.querySelector(${JSON.stringify(today)})`), 'FINISH acknowledged while workout is hidden')
  assert.equal(await visible(today), false)
  assert.equal(await evaluate('window.homeCompletion.overviewReads()'), beforeFinish)
  await update({ visible: true })
  await waitFor(() => visible(today + ' [data-loading-skeleton]'), 'hold stale pre-FINISH plan during return')
  assert.equal(await visible(start), false)
  assert.equal(await visible(today + ' h2'), false)
  await update({ active: false, acknowledged: false, finish: 'default' })
  await release()
  await expectDone()
  await refresh('FULL', { fail: true, visit: 2 })
  await waitFor(async () => (await text('body')).includes('이번 주 일정을 새로 불러오지 못했어요.'), 'refresh failure feedback')
  await expectDone()
  await refresh('BELOW', { fail: false })
  await expectDone()
  await release()
  await expectRoutine(routine)
  await refresh('PARTIAL')
  await release()
  await expectDone()
  await refresh('SCHEDULED', { deleted: true })
  await release()
  await expectRoutine(routine)
  assert.equal(await visible(recent + ' [data-session-id="' + recentRows[0][0] + '"]'), false)
  await refresh('SCHEDULED', { finish: 'alternate' })
  await expectRoutine(routine)
  await release()
  assert.equal(await evaluate('window.homeCompletion.schedule()'), schedule)
  assert.ok((await evaluate('window.homeCompletion.requests')).every(request =>
    request.startsWith('start:') || request === 'resume' || request === '{"view":"RECENT_PERFORMED","limit":3}'))

  await refresh('FULL', { finish: null })
  await release()
  await expectDone()
  await pickRoutine(routine)
  await expectRoutine(routine)
  await restore()
  await expectDone()
  await pickRoutine(routine)
  await expectRoutine(routine)
  const documentStarted = await evaluate('performance.timeOrigin')
  await send('Page.reload')
  await waitFor(async () => (await evaluate('performance.timeOrigin')) !== documentStarted, 'new Home document')
  await release()
  await expectDone()
}
