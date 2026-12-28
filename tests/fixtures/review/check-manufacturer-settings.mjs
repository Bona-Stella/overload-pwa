import assert from 'node:assert/strict'
import { pageSettled } from '../page-settled.mjs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { scope, routine } from '../workout-online-data.mjs'

export function manufacturerFixture() {
  const manufacturers = ['가람', '나래', '다온', '라온', '마루', '바다', '사랑', '아라', '자람', '차오름'].map((name, index) => ({
    id: `81000000-1111-4222-8333-${String(index + 100).padStart(12, '0')}`,
    name, englishName: 'Maker ' + index, originRegion: index % 2 ? 'FOREIGN' : 'DOMESTIC',
  }))
  const ids = manufacturers.map(item => item.id)
  const review = {
    manufacturers, ids, writes: 0,
    preferences: { ...scope, version: '0', useAll: false, selectedIds: ids.slice(2), lockedIds: [ids[3]], routineCounts: { [ids[3]]: 2 } },
    save(body) {
      assert.equal(body.expectedVersion, review.preferences.version)
      assert.equal(body.dataGeneration, scope.dataGeneration)
      assert.ok(body.useAll || body.selectedIds.includes(ids[3]))
      review.writes++
      return review.preferences = { ...review.preferences, useAll: body.useAll, selectedIds: body.selectedIds, version: String(review.writes) }
    },
  }
  return review
}

export async function checkManufacturerSettings({ evaluate, until, send, evidence, deload, review }) {
  const button = (label, root = 'main') => `[...document.querySelectorAll(${JSON.stringify(root + ' button')})].find(b =>
    b.checkVisibility() && !b.disabled && !b.closest('[inert]') && [b.textContent.trim(), b.ariaLabel, b.querySelector('strong')?.textContent].includes(${JSON.stringify(label)}))`
  const click = (label, root) => until(() => evaluate(`(() => { const b = ${button(label, root)}; if (!b) return false; b.click(); return true })()`), label)
  const viewport = (width, height = 760) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true })
  const screenshot = async name => {
    if (!evidence) return
    await delay(250)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(evidence, name + '.png'), Buffer.from(data, 'base64'))
  }
  const tab = label => click(label, 'nav[aria-label="기본 탐색"]')
  const list = 'ul[aria-label="제조사 목록"]'
  const heading = title => until(() => evaluate(`[...document.querySelectorAll('main h1')].some(h => h.checkVisibility() && h.textContent === ${JSON.stringify(title)})`), title)
  const rows = () => evaluate(`[...document.querySelectorAll('${list} li')].map(row => row.querySelector('strong').textContent)`)
  const input = (selector, value) => evaluate(`(() => {
    const field = document.querySelector(${JSON.stringify(selector)})
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(value)})
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  const check = label => evaluate(`document.querySelector(${JSON.stringify(list + ' input[aria-label="' + label + '"]')}).click()`)
  await viewport(393)
  await tab('설정')
  await click('사용 제조사 설정')
  await heading('사용 제조사 설정')
  await evaluate('document.fonts.ready.then(() => true)')
  if (!deload) await screenshot('02-settings-after')
  const initial = ['다온', '라온', '마루', '바다', '사랑', '아라', '자람', '차오름', '가람', '나래']
  assert.deepEqual(await rows(), initial)
  assert.doesNotMatch(await evaluate(`document.querySelector('${list}').innerText`), /선택됨|미선택|루틴 사용 중/)
  assert.match(await evaluate(`document.querySelector('${list}').innerText`), /루틴 2개/)
  await click('편집')
  assert.equal(await evaluate(`!!document.querySelector('${list} input[aria-label="라온 루틴 사용 중"]:checked:disabled')`), true)
  await evaluate(`document.querySelector('${list}').scrollTop = 150`)
  const listTop = await evaluate(`document.querySelector('${list}').scrollTop`)
  await check('가람')
  await check('다온')
  assert.deepEqual(await rows(), initial)
  assert.equal(await evaluate(`document.querySelector('${list}').scrollTop`), listTop)
  await click('국내')
  assert.deepEqual(await rows(), ['다온', '마루', '사랑', '자람', '가람'])
  await input('input[placeholder*="제조사 검색"]', 'Maker 0')
  assert.deepEqual(await rows(), ['가람'])
  await click('해외')
  assert.deepEqual(await rows(), [])
  await click('취소')
  await input('input[placeholder*="제조사 검색"]', '')
  await click('전체')
  assert.deepEqual(await rows(), initial)
  await click('설정으로 돌아가기')
  await tab('루틴')
  const trigger = 'button[data-dropdown-label="제조사 · 선택"]'
  const openRoot = '[data-dropdown][data-open=true]:has(> button[data-dropdown-label="제조사 · 선택"])'
  const drop = openRoot + ' [data-dropdown-panel]'
  const editSettings = () => click('제조사 목록 수정', openRoot)
  const tapSettings = async () => {
    await evaluate(pageSettled)
    const point = await evaluate(`(() => {
      const {x, y, width, height} = (${button('제조사 목록 수정', openRoot)}).getBoundingClientRect()
      return {x: x + width/2, y: y + height/2}
    })()`)
    await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const routineInput = 'form[data-keyboard-editor] input[placeholder="나의 루틴"]'
  const formSelector = 'form.online-routine'
  for (const creating of [false, true]) {
    if (creating) {
      await click('+ 새 루틴')
      await heading('루틴 생성')
      await click('+ 웨이트 종목 추가')
      await input('[aria-label="웨이트 종목 추가 선택"] input', '벤치')
      await click('벤치프레스')
    } else {
      await click((deload ? '임시 상체' : routine.name) + ' 상세')
      await click('편집')
      await heading('루틴 편집')
    }
    await input(routineInput, '작성 중인 루틴')
    const activeTrigger = `[...document.querySelectorAll(${JSON.stringify(trigger)})].find(b => b.checkVisibility())`
    const openDropdown = () => evaluate(`(() => {
      const target = ${activeTrigger};
      target.scrollIntoView({block:'center',behavior:'instant'});
      if (target.ariaExpanded === 'false') target.click();
    })()`)
    const open = () => until(() => evaluate(`!!document.querySelector(${JSON.stringify(drop)})?.checkVisibility()`), 'visible manufacturer dropdown')
    const options = () => evaluate(`[...document.querySelectorAll(${JSON.stringify(drop + ' [role=option]')})].map(option => option.textContent.trim())`)
    const form = () => evaluate(`[...document.querySelectorAll('${formSelector} input,${formSelector} textarea,${formSelector} [data-dropdown-label]')]
      .filter(e => e.checkVisibility()).map(e => [e.value, e.dataset.value])`)
    const before = await form()
    await openDropdown()
    await open()
    if (!creating) {
      const sourceScroll = await evaluate('window.scrollY')
      await editSettings()
      await heading('사용 제조사 설정')
      await click('편집')
      await check('가람')
      await click('변경사항 저장')
      await until(() => evaluate(`!!(${button('편집', 'section[aria-label="사용 제조사 설정"]')})`), 'saved preferences')
      assert.deepEqual(await rows(), ['가람', ...initial.slice(0, 8), '나래'])
      await click('루틴 편집으로 돌아가기')
      await open()
      assert.ok((await options()).includes('가람'))
      assert.deepEqual(await form(), before)
      assert.equal(await evaluate('window.scrollY'), sourceScroll)
      await evaluate(`(${activeTrigger}).click()`)
      await click('루틴 상세로')
      await click('버리기')
      await heading('루틴 상세')
      await click(deload ? '이전으로' : '루틴 목록으로')
      continue
    }
    const sides = new Set()
    for (const width of [320, 360, 393, 430]) {
      await viewport(width)
      await openDropdown()
      await open()
      await evaluate(pageSettled)
      const geometry = await evaluate(`(() => {
        const panel = document.querySelector(${JSON.stringify(drop)})
        const list = panel.querySelector('[role=listbox]')
        const action = panel.querySelector('button:not([role])')
        const footer = document.querySelector('form.online-routine footer')
        const a = action.getBoundingClientRect(), p = panel.getBoundingClientRect()
        list.scrollTop = list.scrollHeight
        return { placement: panel.dataset.placement, scrollable: list.scrollTop > 0,
          fixed: Math.abs(a.top - action.getBoundingClientRect().top) < 1,
          fits: p.left >= 0 && p.right <= innerWidth && p.top >= 0 &&
            p.bottom <= Math.min(innerHeight, footer.getBoundingClientRect().top) && a.bottom <= p.bottom + 1 }
      })()`)
      sides.add(geometry.placement)
      assert.ok(geometry.scrollable && geometry.fixed && geometry.fits, JSON.stringify({ width, geometry }))
      if (width === 393) await screenshot(deload ? '04-deload-dropdown' : '03-general-dropdown')
    }
    assert.ok(sides.size > 0)
    // The open list follows its button when the phone turns or the visible height shrinks.
    for (const [width, height] of [[320, 480], [844, 390], [320, 360], [393, 760]]) {
      await viewport(width, height)
      await until(() => evaluate(`innerWidth === ${width} && innerHeight === ${height}`), 'resized viewport')
      await evaluate(pageSettled)
      const turned = await evaluate(`(() => {
        const rect = node => { const { top, bottom } = node.getBoundingClientRect(); return { top, bottom } }
        const panel = document.querySelector(${JSON.stringify(drop)})
        return { header: rect(document.querySelector('form.online-routine > header')).bottom, footer: rect(document.querySelector('form.online-routine footer')).top,
          button: rect(${activeTrigger}), panel: rect(panel), list: panel.querySelector('[role=listbox]').clientHeight }
      })()`)
      for (const part of [turned.button, turned.panel]) {
        assert.ok(part.top >= turned.header && part.bottom <= turned.footer, JSON.stringify({ width, height, turned }))
      }
      assert.ok(turned.list >= 40, JSON.stringify({ width, height, turned }))
    }
    const choice = deload ? '다온' : '가람'
    await click(choice, drop)
    const value = await until(() => evaluate(`(${activeTrigger}).dataset.value`), 'selected manufacturer')
    assert.equal(value, review.ids[deload ? 2 : 0])
    // An ordinary routine then reads the memo of the chosen manufacturer.
    if (!deload) await until(async () => (await form()).some(([text]) => text === '첫 화면 메모'), 'equipment memo')
    const chosenDraft = await form()
    await openDropdown()
    await open()
    await tapSettings()
    await heading('사용 제조사 설정')
    await click('편집')
    await check(choice)
    await click('변경사항 저장')
    await until(() => evaluate(`!!(${button('편집', 'section[aria-label="사용 제조사 설정"]')})`), 'saved exclusion')
    await evaluate('history.back()')
    await open()
    assert.equal(await evaluate(`(${activeTrigger}).dataset.value`), value)
    assert.match(await evaluate(`(${activeTrigger}).ariaLabel`), /목록에서 제외됨/)
    assert.ok(!(await options()).includes(choice))
    assert.deepEqual(await form(), chosenDraft)
    await editSettings()
    await heading('사용 제조사 설정')
    await click('편집')
    await check(choice)
    await click('취소')
    await evaluate('history.back()')
    await open()
    assert.ok(!(await options()).includes(choice))
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(routineInput)}).value`), '작성 중인 루틴')
    await editSettings()
    await heading('사용 제조사 설정')
    await click('편집')
    await check(choice)
    await evaluate('history.back()')
    await click('버리기')
    await open()
    assert.ok(!(await options()).includes(choice))
    assert.deepEqual(await form(), chosenDraft)

    review.preferences = { ...review.preferences, version: String(review.writes + 1), selectedIds: [], lockedIds: [], routineCounts: {} }
    await editSettings()
    await heading('사용 제조사 설정')
    await click('루틴 편집으로 돌아가기')
    await open()
    assert.deepEqual(await options(), ['미지정'])
    assert.ok(await evaluate(`!!(${button('제조사 목록 수정', openRoot)})`))
  }
}
