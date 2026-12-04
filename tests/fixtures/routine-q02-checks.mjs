import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chooseDropdown } from './dropdown-driver.mjs'

const evidence = resolve('logs/routine-q02')
const viewport = (send, width = 393) => send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 2, mobile: true })
const settle = evaluate => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
const dom = selector => 'document.querySelector(' + JSON.stringify(selector) + ')'
const click = (evaluate, selector) => evaluate(dom(selector) + '.click()')
const capture = async (send, name) => {
  if (!process.env.OVERLOAD_Q02_EVIDENCE) return
  await mkdir(evidence, { recursive: true })
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  await writeFile(resolve(evidence, name + '.png'), Buffer.from(data, 'base64'))
}

export async function verifyRoutineEquipmentAppearance({ send, evaluate, wait, origin, browserErrors }) {
  const before = process.env.OVERLOAD_Q02_EVIDENCE === 'before'
  const card = '[aria-label="웨이트 1"]'
  const maker = card + ' [data-dropdown-label="제조사 · 선택"]'
  const load = card + ' [data-dropdown-label="부하 방식 · 선택"]'
  const brand = 'd3200000-0000-4000-8000-000000000100'
  const fields = selector => evaluate(`(() => {
    const trigger = ${dom(selector)}, surface = trigger.firstElementChild, value = surface.firstElementChild;
    const indicator = surface.lastElementChild, caption = trigger.parentElement.previousElementSibling;
    const box = node => node.getBoundingClientRect();
    const center = node => box(node).x + box(node).width / 2;
    const surfaceStyle = getComputedStyle(surface), valueStyle = getComputedStyle(value);
    const weight = getComputedStyle(${dom(card + ' [aria-label="설정 중량"] [data-wheel-value]')});
    return { height: box(trigger).height, width: box(trigger).width, border: surfaceStyle.borderTopWidth,
      background: surfaceStyle.backgroundColor, borderCard: getComputedStyle(${dom(card)}).borderTopWidth,
      alignment: [getComputedStyle(caption).textAlign, valueStyle.textAlign],
      valueOffset: center(value) - center(trigger), arrowOffset: center(indicator) - center(trigger), arrowWidth: box(indicator).width,
      overflow: value.scrollWidth > value.clientWidth, ellipsis: valueStyle.textOverflow, title: value.title,
      weightFont: [weight.fontSize, weight.fontFamily, weight.fontWeight],
      valueFont: [valueStyle.fontSize, valueStyle.fontFamily, valueStyle.fontWeight] };
  })()`)
  const touch = async selector => {
    const { x, y } = await evaluate(`(() => { const r = ${dom(selector)}.getBoundingClientRect(); return { x: r.right - 12, y: r.y + r.height / 2 }; })()`)
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const show = async selector => {
    await evaluate(`window.scrollBy(0, ${dom(selector)}.getBoundingClientRect().top - 92)`)
    await settle(evaluate)
  }
  const inspect = async kind => {
    await show(card)
    await capture(send, `f57-${kind}-${before ? 'before' : 'after'}`)
    const observations = []
    for (const trigger of [maker, load]) {
      const closed = await fields(trigger)
      assert.equal(closed.height, 48)
      assert.equal(closed.borderCard, '1px')
      assert.equal(closed.arrowWidth, 14)
      assert.ok(closed.arrowOffset > 0)
      if (before) {
        assert.equal(closed.border, '1px')
        assert.notEqual(closed.background, 'rgba(0, 0, 0, 0)')
      } else {
        assert.equal(closed.border, '0px')
        assert.equal(closed.background, 'rgba(0, 0, 0, 0)')
        assert.deepEqual(closed.alignment, ['center', 'center'])
        assert.ok(Math.abs(closed.valueOffset) < 0.1)
        assert.ok(parseFloat(closed.valueFont[0]) < parseFloat(closed.weightFont[0]))
        assert.deepEqual(closed.valueFont.slice(1), closed.weightFont.slice(1))
      }
      if (trigger === maker) {
        assert.equal(closed.overflow, true)
        assert.equal(closed.ellipsis, 'ellipsis')
        assert.match(closed.title, /대한민국 프리미엄/)
      }
      await touch(trigger)
      const open = await wait(() => evaluate(`(() => {
        const trigger = ${dom(trigger)}, panel = document.getElementById(trigger.getAttribute('aria-controls'));
        if (!panel || !panel.dataset.placement) return null;
        const style = getComputedStyle(panel), list = panel.querySelector('[role=listbox]');
        const option = list.querySelector('[aria-selected=true]');
        return { width: panel.getBoundingClientRect().width, height: panel.getBoundingClientRect().height, placement: panel.dataset.placement,
          background: style.backgroundColor, borders: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth],
          scroll: getComputedStyle(list).overflowY, selected: option?.textContent, optionBackground: getComputedStyle(option).backgroundColor,
          options: [...list.children].map(item => [item.textContent, item.getBoundingClientRect().height]) };
      })()`))
      assert.equal(open.width, closed.width)
      assert.notEqual(open.background, 'rgba(0, 0, 0, 0)')
      assert.notEqual(open.optionBackground, 'rgba(0, 0, 0, 0)')
      assert.ok(open.borders.includes('1px'))
      assert.equal(open.scroll, 'auto')
      observations.push({ closed, open })
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      await wait(() => evaluate(dom(trigger) + '.ariaExpanded === "false"'))
    }
    return observations
  }
  await viewport(send)
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  await wait(() => evaluate('!!' + dom(maker)))
  const edit = await inspect('edit')
  await send('Page.navigate', { url: origin + '/?equipment=create&longManufacturer=1' })
  await wait(() => evaluate('!!' + dom('form[aria-label="루틴 생성"]')))
  await evaluate('[...document.querySelectorAll("form button")].find(button => button.textContent.trim() === "+ 웨이트 종목 추가").click()')
  const search = '[aria-label="표준 운동 목록"] li > button:first-child'
  await wait(() => evaluate('!!' + dom(search)))
  await click(evaluate, search)
  await wait(() => evaluate('!!window.equipmentReads[0]'))
  await evaluate('window.equipmentReads[0].resolve("25")')
  await wait(() => evaluate(dom(card) + '?.textContent.includes("25 kg")'))
  await chooseDropdown(evaluate, maker, brand)
  await wait(() => evaluate('!!window.equipmentReads[1]'))
  await evaluate('window.equipmentReads[1].resolve("32.5")')
  await wait(() => evaluate(dom(maker) + '.dataset.value === ' + JSON.stringify(brand)))
  await chooseDropdown(evaluate, load, 'PLATE')
  await wait(() => evaluate('!!window.equipmentReads[2]'))
  await evaluate('window.equipmentReads[2].resolve("55")')
  await wait(() => evaluate(dom(load) + '.dataset.value === "PLATE"'))
  const create = await inspect('create')
  assert.deepEqual(browserErrors, [])
  if (process.env.OVERLOAD_Q02_EVIDENCE) {
    await writeFile(resolve(evidence, `f57-${before ? 'before' : 'after'}.json`), JSON.stringify({ edit, create }, null, 2))
  }
}

export async function verifyRoutineWeekDates({ send, evaluate, wait, origin, browserErrors }) {
  const horizontal = '[aria-label="가로 주간 일정"]'
  const vertical = '[aria-label="세로 주간 일정"]'
  const day = index => horizontal + ` > button:nth-child(${index})`
  const preset = index => `[aria-label="${index}번 프리셋 보기"]`
  const homeDays = '[aria-label="이번 주 일정"] button[aria-pressed]'
  const read = () => evaluate(`(() => {
    const grid = ${dom(horizontal)}, card = grid.closest('[aria-label="루틴 주간 일정"]');
    const box = node => { const { x, y, width, height } = node.getBoundingClientRect(); return [x, y, width, height]; };
    const items = [...grid.children].map(tile => {
      const [slot, weekday, info] = tile.children;
      const border = getComputedStyle(tile, '::after');
      return { date: tile.dataset.weekDay, today: tile.ariaCurrent === 'date', selected: tile.ariaPressed === 'true',
        glyph: slot.hasAttribute('data-week-dot') ? 'dot' : slot.textContent, label: weekday.textContent, info: info.textContent,
        dotSize: getComputedStyle(slot, '::before').width, font: getComputedStyle(slot.firstElementChild ?? slot).fontSize,
        outline: [border.borderTopWidth, border.borderTopColor], box: box(tile), weekdayBox: box(weekday), slotHeight: box(slot)[3] };
    });
    return { items, grid: box(grid), card: box(card) };
  })()`)
  const metrics = ({ items, grid }) => [grid, items.map(item => [item.box, item.weekdayBox, item.slotHeight])]
  const glyphs = value => value.items.map(item => item.glyph)
  const dateGlyph = value => value.map((n, index) => index === 5 ? 'dot' : n)
  const tap = async selector => {
    const p = await evaluate(`(() => { const r = ${dom(selector)}.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`)
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const goToWeek = async fixed => {
    await send('Page.navigate', { url: origin + '/?q02Date=' + fixed })
    await wait(() => evaluate('!!window.ui'))
    await evaluate('import("/tests/fixtures/routine-list-ui.jsx")')
    await wait(() => evaluate(`!${dom(day(1))}?.disabled && !!${dom(day(7))}`))
    await settle(evaluate)
  }
  await viewport(send)
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const OriginalDate = Date, fixed = new URLSearchParams(location.search).get('q02Date');
    if (fixed) window.Date = class extends OriginalDate {
      constructor(...args) { super(...(args.length ? args : [fixed])); }
      static now() { return OriginalDate.parse(fixed); }
    };
  }` })
  await goToWeek('2026-12-04T16:00:00Z')
  const dates = ['30', '01', '02', '03', '04', '05', '06']
  const baseline = await read()
  assert.deepEqual(glyphs(baseline), dateGlyph(dates))
  assert.deepEqual(baseline.items.map(item => item.label), ['월', '화', '수', '목', '금', '토', '일'])
  assert.equal(baseline.items[5].date, '2026-12-05')
  assert.equal(baseline.items[5].today, true)
  assert.equal(baseline.items[5].dotSize, '6px')
  assert.equal(baseline.items[5].outline[0], '1px')
  assert.equal(baseline.items[0].outline[1], 'rgba(0, 0, 0, 0)')
  assert.ok(baseline.items.every(item => item.slotHeight === 14 && (item.glyph === 'dot' || item.font === '11px')))
  await capture(send, 'f58-default')

  await tap(day(4))
  await wait(() => evaluate(dom(day(4)) + '.ariaPressed === "true"'))
  const selected = await read()
  assert.deepEqual(glyphs(selected), ['30', '01', '02', 'dot', '04', '05', '06'])
  assert.deepEqual(metrics(selected), metrics(baseline))
  assert.deepEqual(selected.items[5].outline, baseline.items[5].outline)
  assert.equal(selected.items[3].outline[0], '2px')
  assert.match(await evaluate(dom('p:has(> button[aria-label="요일 필터 해제"])') + '.textContent'), /목요일.*휴식/)
  assert.equal(await evaluate(dom('[data-dropdown-label="저장된 루틴 필터"]') + '.disabled'), true)
  await capture(send, 'f58-selected-thursday')
  await tap(day(2))
  await wait(() => evaluate(dom(day(2)) + '.ariaPressed === "true"'))
  assert.deepEqual((await read()).card, selected.card)
  await click(evaluate, '[aria-label="요일 필터 해제"]')
  await wait(() => evaluate(`!${dom('p:has(> button[aria-label="요일 필터 해제"])')}`))
  assert.deepEqual(await read(), baseline)
  assert.equal(await evaluate(dom('[data-dropdown-label="저장된 루틴 필터"]') + '.dataset.value'), 'all')

  await evaluate('window.listUi.presetSamples = true; window.listUi.refresh()')
  await wait(() => evaluate('!!' + dom(preset(2))))
  await click(evaluate, preset(2))
  await wait(() => evaluate(dom(preset(2)) + '.ariaPressed === "true"'))
  const secondPreset = await read()
  assert.deepEqual(glyphs(secondPreset), glyphs(baseline))
  assert.notDeepEqual(secondPreset.items.map(item => item.info), baseline.items.map(item => item.info))
  await click(evaluate, day(3))
  assert.equal((await read()).items[2].glyph, 'dot')
  await click(evaluate, day(3))
  assert.deepEqual(glyphs(await read()), glyphs(baseline))
  assert.equal(await evaluate(dom('button[aria-label="세로 일정 보기"]') + '.disabled'), false)
  assert.equal(await evaluate('[...document.querySelectorAll("button")].find(button => button.textContent === "주간 일정 편집").disabled'), false)
  await click(evaluate, 'button[aria-label="세로 일정 보기"]')
  await wait(() => evaluate('!!' + dom(vertical)))
  assert.deepEqual(await evaluate(`[...${dom(vertical)}.children].map(tile => [tile.firstElementChild.tagName, tile.firstElementChild.textContent, tile.querySelector('[data-week-dot], time')])`),
    baseline.items.map(item => ['STRONG', item.label, null]))
  await evaluate('window.listUi.showHome()')
  await wait(() => evaluate(`document.querySelectorAll(${JSON.stringify(homeDays)}).length === 7`))
  assert.deepEqual(await evaluate(`[...document.querySelectorAll(${JSON.stringify(homeDays)})].map(tile => tile.firstElementChild.textContent)`), dates)
  assert.equal(await evaluate(`!!document.querySelector('[aria-label="이번 주 일정"] [data-week-dot]')`), false)
  assert.deepEqual(await evaluate('window.listUi.requests.filter(request => request.method !== "GET")'), [])

  await goToWeek('2026-12-31T16:00:00Z')
  const newYear = await read()
  assert.deepEqual(newYear.items.map(item => item.date), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
  assert.deepEqual(glyphs(newYear), ['28', '29', '30', '31', 'dot', '02', '03'])
  await click(evaluate, day(4))
  assert.deepEqual(glyphs(await read()), ['28', '29', '30', 'dot', '01', '02', '03'])
  assert.deepEqual(browserErrors, [])
}
