import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chooseDropdown } from './dropdown-driver.mjs'

const evidence = resolve('logs/routine-q02')
const viewport = (send, width = 393) => send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 2, mobile: width < 500 })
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
  const card = '[aria-label="웨이트 1"]'
  const maker = card + ' [data-dropdown-label="제조사 · 선택"]'
  const load = card + ' [data-dropdown-label="부하 방식 · 선택"]'
  const brand = 'd3200000-0000-4000-8000-000000000100'
  const fields = selector => evaluate(`(() => {
    const trigger = ${dom(selector)}, surface = trigger.firstElementChild, value = surface.firstElementChild;
    const exercise = trigger.closest('section[aria-label]');
    const indicator = surface.lastElementChild, caption = trigger.parentElement.previousElementSibling;
    const box = node => node.getBoundingClientRect();
    const center = node => box(node).x + box(node).width / 2;
    const surfaceStyle = getComputedStyle(surface), valueStyle = getComputedStyle(value);
    const weight = getComputedStyle(exercise.querySelector('[aria-label="설정 중량"] [data-wheel-value]'));
    const targets = ['본세트', '최소 반복', '최대 반복'].map(label => exercise.querySelector('button[data-wheel-value][aria-label="' + label + '"]'));
    const prefix = document.createRange();
    prefix.setStart(value.firstChild, 0);
    prefix.setEnd(value.firstChild, Math.min(value.textContent.length, '검수 플레이트'.length));
    const ellipsis = document.createElement('canvas').getContext('2d');
    ellipsis.font = valueStyle.fontWeight + ' ' + valueStyle.fontSize + ' ' + valueStyle.fontFamily;
    const rect = node => { const { x, y, width, height } = box(node); return [x,y,width,height]; };
    const stablePixel = value => Math.round(value * 1000) / 1000;
    return { height: box(trigger).height, width: box(trigger).width, border: surfaceStyle.borderTopWidth,
      background: surfaceStyle.backgroundColor, borderCard: getComputedStyle(exercise).borderTopWidth,
      geometry: [trigger, surface, value, exercise, ...exercise.querySelectorAll('input, textarea, [data-wheel-value]')].map(rect),
      scrollY, color: valueStyle.color, padding: surfaceStyle.padding, text: value.textContent,
      alignment: [getComputedStyle(caption).textAlign, surfaceStyle.justifyContent],
      fieldCenter: center(trigger), valueCenter: center(value), arrowWidth: stablePixel(box(indicator).width),
      gap: stablePixel(box(indicator).left - box(value).right),
      targetCenters: targets.map(center),
      targetAlign: targets.map(node => getComputedStyle(node).textAlign),
      fonts: [getComputedStyle(caption).fontSize, ...targets.map(node => getComputedStyle(node.parentElement.previousElementSibling).fontSize)],
      targetValueFonts: targets.map(node => getComputedStyle(node.firstElementChild).fontSize),
      available: value.clientWidth, prefixWithEllipsis: prefix.getBoundingClientRect().width + ellipsis.measureText('…').width,
      fits: document.documentElement.scrollWidth <= innerWidth,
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
    for (const width of [320, 375, 393, 430, 1280]) {
      await viewport(send, width)
      await settle(evaluate)
      await evaluate(`Promise.all([${dom(maker)}, ${dom(load)}]
        .flatMap(trigger => trigger.getAnimations({ subtree: true })).map(animation => animation.finished.catch(() => {})))`)
      const [left, right] = await Promise.all([fields(maker), fields(load)])
      for (const field of [left, right]) {
        assert.equal(field.height, 48)
        assert.equal(field.gap, 4)
        assert.equal(field.fits, true, `${kind} at ${width}px`)
        assert.deepEqual(field.fonts, ['12px', '12px', '12px', '12px'])
        assert.deepEqual(field.targetValueFonts, Array(3).fill(field.valueFont[0]))
        assert.deepEqual(field.targetAlign, ['center', 'center', 'center'])
        assert.ok(Math.abs(field.fieldCenter - field.valueCenter) < 1)
      }
      const [first, middle, last] = left.targetCenters
      assert.ok(Math.abs(left.width - right.width) < 1)
      assert.ok(Math.abs(middle - (first + last) / 2) < 1)
      assert.ok(Math.abs(middle - (left.fieldCenter + right.fieldCenter) / 2) < 1)
      if (width === 393) assert.ok(left.available >= left.prefixWithEllipsis, JSON.stringify({ kind, width, available: left.available, needed: left.prefixWithEllipsis }))
    }
    await viewport(send)
    await show(card)
    const observations = []
    for (const trigger of [maker, load]) {
      const name = trigger === maker ? 'manufacturer' : 'load'
      const closed = await fields(trigger)
      assert.equal(closed.height, 48)
      assert.equal(closed.borderCard, '1px')
      assert.equal(closed.arrowWidth, 14)
      assert.equal(closed.border, '0px')
      assert.equal(closed.background, 'rgba(0, 0, 0, 0)')
      assert.deepEqual(closed.alignment, ['center', 'center'])
      assert.ok(parseFloat(closed.valueFont[0]) < parseFloat(closed.weightFont[0]))
      assert.deepEqual(closed.valueFont.slice(1), closed.weightFont.slice(1))
      if (trigger === maker) {
        assert.equal(closed.overflow, true)
        assert.equal(closed.ellipsis, 'ellipsis')
        assert.match(closed.title, /대한민국 프리미엄/)
      }
      await capture(send, `f63-${kind}-${name}-closed`)
      await touch(trigger)
      await wait(() => evaluate(`parseFloat(getComputedStyle(document.getElementById(${dom(trigger)}.getAttribute('aria-controls'))).opacity)===1`).catch(() => false))
      const open = await wait(() => evaluate(`(() => {
        const trigger = ${dom(trigger)}, panel = document.getElementById(trigger.getAttribute('aria-controls'));
        if (!panel || !panel.dataset.placement) return null;
        const style = getComputedStyle(panel), list = panel.querySelector('[role=listbox]');
        const option = list.querySelector('[aria-selected=true]');
        const bounds = panel.getBoundingClientRect(), control = trigger.getBoundingClientRect();
        return { width: bounds.width, height: bounds.height, placement: panel.dataset.placement, left: bounds.left, right: bounds.right,
          gap: panel.dataset.placement==='above' ? control.top-bounds.bottom : bounds.top-control.bottom,
          footerClearance: document.querySelector('form footer').getBoundingClientRect().top-bounds.bottom,
          background: style.backgroundColor, borders: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth],
          scroll: getComputedStyle(list).overflowY, selected: option?.textContent, optionBackground: getComputedStyle(option).backgroundColor,
          options: [...list.children].map(item => [item.textContent, item.getBoundingClientRect().height, getComputedStyle(item).textAlign]) };
      })()`))
      assert.deepEqual(await fields(trigger), closed, 'trigger, card, fields and scroll remain unchanged')
      assert.equal(open.gap, 6)
      assert.ok(open.left >= 8 && open.right <= 385 && open.footerClearance >= 8)
      if (trigger === maker) assert.ok(open.width > closed.width)
      else assert.ok(Math.abs((open.left + open.right) / 2 - (closed.geometry[0][0] + closed.width / 2)) < 0.1)
      assert.notEqual(open.background, 'rgba(0, 0, 0, 0)')
      assert.notEqual(open.optionBackground, 'rgba(0, 0, 0, 0)')
      assert.deepEqual(open.borders, ['1px', '1px', '1px', '1px'])
      assert.ok(open.options.every(([,height, alignment]) => height >= 48 && alignment === 'center'))
      assert.equal(open.scroll, 'auto')
      observations.push({ closed, open })
      await capture(send, `f63-${kind}-${name}-open`)
      const transition = await evaluate(`(() => {
        const panel = document.getElementById(${dom(trigger)}.getAttribute('aria-controls'));
        const style = getComputedStyle(panel);
        return [style.transitionProperty, style.transitionDuration, style.transitionTimingFunction];
      })()`)
      assert.deepEqual(transition, ['opacity, transform, display', '0.15s, 0.15s, 0.15s', 'ease-out, ease-out, ease'])
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      await wait(() => evaluate(dom(trigger) + '.ariaExpanded === "false"'))
      assert.equal(await evaluate('document.activeElement === ' + dom(trigger)), true)
      await wait(() => evaluate('!Array.from(document.querySelectorAll("[data-dropdown-popover] [data-dropdown-panel]")).some(p=>p.checkVisibility())'))
    }
    return observations
  }
  await viewport(send)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  await wait(() => evaluate('!!' + dom(maker)))
  const edit = await inspect('edit')
  assert.equal(await evaluate('window.equipmentReads.length'), 0, 'opening and closing does not change equipment')
  await show(card)
  await touch(maker)
  await wait(() => evaluate(dom(maker) + '.ariaExpanded === "true"'))
  await touch(load)
  assert.equal(await evaluate('document.querySelectorAll("[data-dropdown-popover][data-open=true]").length'), 1)
  assert.equal(await evaluate(dom(load) + '.ariaExpanded === "true"'), true)
  assert.equal(await evaluate('Array.from(document.querySelectorAll("[data-dropdown-popover] [data-dropdown-panel]")).filter(p=>p.checkVisibility()).length'), 1)
  await touch(load)
  await touch(load)
  await touch(load)
  await wait(() => evaluate(dom(load) + '.ariaExpanded === "false"'))
  await touch(maker)
  await touch(card + ' h3')
  await wait(() => evaluate(dom(maker) + '.ariaExpanded === "false"'))
  const keyboardScroll = await evaluate('scrollY')
  await evaluate(dom(maker) + '.focus({preventScroll:true})')
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 })
  await wait(() => evaluate('document.activeElement.matches("[data-dropdown-item]")'))
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'End', code: 'End', windowsVirtualKeyCode: 35 })
  const keyboard = await evaluate(`(() => {
    const item = document.activeElement, list = item.closest('[role=listbox]');
    const rect = item.getBoundingClientRect(), area = list.getBoundingClientRect();
    return [item === list.lastElementChild, rect.top >= area.top - 1, rect.bottom <= area.bottom + 1, scrollY];
  })()`)
  assert.deepEqual(keyboard, [true, true, true, keyboardScroll])
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await viewport(send, 320)
  await send('Page.navigate', { url: origin + '/?equipment=edit&longManufacturer=1&popoverStress=1&narrow=1' })
  const lower = maker.replace('웨이트 1', '웨이트 2')
  await wait(() => evaluate('!!' + dom(lower)))
  await settle(evaluate)
  await evaluate(`window.scrollBy({top: ${dom(lower)}.getBoundingClientRect().bottom-document.querySelector('form footer').getBoundingClientRect().top+18, behavior: 'instant'})`)
  await settle(evaluate)
  const anchor = await evaluate(`(() => {
    const { top, bottom } = ${dom(lower)}.getBoundingClientRect();
    return { top, bottom, footerTop: document.querySelector('form footer').getBoundingClientRect().top,
      scrollY, height: document.scrollingElement.scrollHeight, viewport: innerHeight };
  })()`)
  assert.ok(anchor.bottom <= anchor.footerTop && anchor.bottom > anchor.footerTop - 48, JSON.stringify(anchor))
  const lowerBefore = await fields(lower)
  await touch(lower)
  await wait(() => evaluate(`getComputedStyle(document.getElementById(${dom(lower)}.getAttribute('aria-controls'))).opacity==='1'`).catch(() => false))
  assert.deepEqual(await fields(lower), lowerBefore)
  const narrow = await evaluate(`(() => {
    const panel = document.getElementById(${dom(lower)}.getAttribute('aria-controls')), rect = panel.getBoundingClientRect();
    const list = panel.querySelector('[role=listbox]'), option = list.children[4];
    const footerTop = document.querySelector('form footer').getBoundingClientRect().top;
    return { checks: [panel.dataset.placement, rect.left >= 8, rect.right <= 312, rect.bottom <= footerTop,
      list.scrollHeight > list.clientHeight, option.getBoundingClientRect().height > 48, document.documentElement.scrollWidth <= 320],
      footerTop, panelBottom: rect.bottom, triggerTop: ${dom(lower)}.getBoundingClientRect().top,
      scroll: scrollY, scale: visualViewport.scale, height: document.scrollingElement.scrollHeight };
  })()`)
  assert.deepEqual(narrow.checks, ['above', true, true, true, true, true, true], JSON.stringify(narrow))
  await capture(send, 'f63-narrow-above')
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await touch(lower)
  assert.equal(await evaluate('!Array.from(document.querySelectorAll("[data-dropdown-popover] [data-dropdown-panel]")).some(p=>p.checkVisibility())'), true)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
  await viewport(send)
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
  await wait(() => evaluate(dom(load) + '.dataset.value === "PLATE"'))
  assert.equal(await evaluate('window.equipmentReads.length'), 2)
  assert.match(await evaluate(dom(card) + '.textContent'), /32\.5 kg/)
  const create = await inspect('create')
  assert.deepEqual(browserErrors, [])
  if (process.env.OVERLOAD_Q02_EVIDENCE) {
    await writeFile(resolve(evidence, 'f63.json'), JSON.stringify({ edit, create, narrow }, null, 2))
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
    await evaluate('window.loadRoutineList()')
    await wait(() => evaluate(`!${dom(day(1))}?.disabled && !!${dom(day(7))}`))
    await settle(evaluate)
  }
  await viewport(send)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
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
  const toVertical = 'button[aria-label="세로 일정 보기"]'
  const toHorizontal = 'button[aria-label="가로 일정 보기"]'
  const toggle = selector => evaluate(`(() => {
    const button = ${dom(selector)}, svg = button.querySelector('svg');
    const { x, y, width, height } = button.getBoundingClientRect();
    const style = getComputedStyle(button);
    return { box: [x, y, width, height], focus: [style.outlineStyle, style.outlineWidth],
      svg: ['width', 'height', 'viewBox', 'stroke-width'].map(key => svg.getAttribute(key)),
      shapes: [...svg.querySelectorAll('rect')].map(rect => ['x', 'y', 'width', 'height', 'rx'].map(key => Number(rect.getAttribute(key)))) };
  })()`)
  for (const width of [320, 375, 393, 430, 1280]) {
    await viewport(send, width)
    const original = await read()
    assert.ok(original.items.some(item => item.info !== '휴식' && item.info))
    assert.ok(original.items.every(item => item.box[2] > 0 && item.box[0] + item.box[2] <= width))
    assert.ok(await evaluate(`[...${dom(horizontal)}.querySelectorAll('[data-state="rest"]')].every(info => {
      const tile = info.parentElement, box = tile.getBoundingClientRect();
      const weekday = info.previousElementSibling.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(info);
      const text = range.getBoundingClientRect(), padding = parseFloat(getComputedStyle(tile).paddingBottom);
      return Math.abs(text.left + text.width / 2 - (box.left + box.width / 2)) < 1 &&
        Math.abs(text.top + text.height / 2 - (weekday.bottom + box.bottom - padding - 1) / 2) < 1 &&
        text.left >= box.left && text.right <= box.right && info.clientWidth >= info.scrollWidth;
    }) && !!${dom(horizontal)}.querySelector('[data-state="rest"]')`), `rest label at ${width}px`)
    await tap(day(4))
    await wait(() => evaluate(dom(day(4)) + '.ariaPressed === "true"'))
    assert.deepEqual(metrics(await read()), metrics(original))
    assert.deepEqual((await read()).card, original.card, 'the schedule card does not grow when a day is selected')
    assert.equal(await evaluate('!!document.querySelector(\'[aria-label="요일 필터 해제"]\')'), false)
    await tap(day(2))
    await wait(() => evaluate(dom(day(2)) + '.ariaPressed === "true"'))
    assert.deepEqual(glyphs(await read()), ['30', 'dot', '02', '03', '04', '05', '06'])
    await tap(day(2))
    await wait(() => evaluate(dom(day(2)) + '.ariaPressed === "false"'))
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    await evaluate(dom(toVertical) + '.focus()')
    assert.ok(await evaluate(dom(toVertical) + '.matches(":focus-visible")'))
    const before = await toggle(toVertical)
    for (const type of ['rawKeyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
    }
    await wait(() => evaluate('!!' + dom(vertical)))
    const visualDates = () => evaluate(`[...${dom(vertical)}.children].map(row => {
      const slot = row.firstElementChild, text = slot.firstElementChild;
      return [slot.hasAttribute('data-week-dot') ? 'dot' : slot.textContent, text ? getComputedStyle(text).fontSize : null,
        slot.getBoundingClientRect().width, row.getBoundingClientRect().height];
    })`)
    assert.deepEqual(await visualDates(), original.items.map(item => [item.glyph, item.glyph === 'dot' ? null : item.font, 20, 44]))
    assert.ok(await evaluate(`(() => {
      const tiles = [...${dom(vertical)}.children];
      const rest = tiles.filter(tile => tile.querySelector('[data-state="rest"]'));
      const routine = tiles.filter(tile => !tile.querySelector('[data-state="rest"]'));
      const textBox = node => { const range = document.createRange(); range.selectNodeContents(node); return range.getBoundingClientRect(); };
      return rest.length && routine.length && rest.every(tile => {
        const info = tile.querySelector('[data-week-info]'), weekday = info.previousElementSibling.getBoundingClientRect();
        const icon = tile.querySelector('[data-rest-icon]')?.getBoundingClientRect();
        const text = textBox(info), style = getComputedStyle(tile);
        const start = weekday.right + parseFloat(style.columnGap);
        const end = tile.getBoundingClientRect().right - parseFloat(style.paddingInlineEnd) - parseFloat(style.borderInlineEndWidth);
        return Math.abs(text.left - start) < 1 && icon?.width === 18 && icon.height === 18 &&
          Math.abs(icon.right - end) < 1 && info.textContent === '휴식' && !!tile.querySelector('[data-rest-icon] svg');
      }) && routine.every(tile => {
        const info = tile.querySelector('[data-week-info]');
        return getComputedStyle(info).textAlign === 'start' && getComputedStyle(info).gridColumn === 'auto';
      });
    })()`), `rest starts at the routine label and keeps one badge at the end at ${width}px`)
    assert.ok(await evaluate(dom(toHorizontal) + '.matches(":focus-visible")'))
    const listHeading = () => evaluate(`document.querySelector('strong:has(+ [data-dropdown-label="저장된 루틴 필터"]), [data-general-list] [data-preset] > strong')?.textContent`)
    const defaultHeading = await listHeading()
    const cardHeight = await evaluate(`Math.min(...[...document.querySelectorAll('[data-general-list] article')].map(card => card.getBoundingClientRect().height))`)
    const scheduleHeight = () => evaluate(`document.querySelector('[aria-label="루틴 주간 일정"]').getBoundingClientRect().height`)
    const verticalHeight = await scheduleHeight()
    await evaluate(`${dom(vertical)}.children[3].click()`)
    await wait(() => evaluate(`${dom(vertical)}.children[3].ariaPressed === 'true'`))
    assert.equal(await listHeading(), '목요일 선택됨')
    assert.equal(await scheduleHeight(), verticalHeight)
    assert.equal(await evaluate('!!document.querySelector(\'[aria-label="요일 필터 해제"]\')'), false)
    assert.equal((await visualDates())[3][0], 'dot')
    const emptyHeight = await evaluate(`document.querySelector('[data-general-list] [data-content-state="empty"]').getBoundingClientRect().height`)
    assert.ok(Math.abs(emptyHeight - cardHeight) <= 1, `empty ${emptyHeight}px matches routine ${cardHeight}px at ${width}px`)
    if (width === 320) {
      assert.ok(await evaluate(`(() => { const card = document.querySelector('[data-general-list] [data-content-state="empty"]');
        const title = card.querySelector('h2'); title.style.fontSize = '28px';
        const fits = card.scrollHeight <= card.clientHeight && card.scrollWidth <= card.clientWidth;
        title.style.removeProperty('font-size'); return fits; })()`), 'enlarged empty-card text stays within its growing container')
    }
    await evaluate(`${dom(vertical)}.children[0].click()`)
    assert.equal(await listHeading(), '월요일 선택됨')
    assert.equal(await scheduleHeight(), verticalHeight)
    await evaluate(`${dom(vertical)}.children[0].click()`)
    assert.equal(await listHeading(), defaultHeading)
    const after = await toggle(toHorizontal)
    assert.deepEqual(after.box, before.box)
    assert.deepEqual(after.focus, before.focus)
    assert.deepEqual(after.svg, ['20', '20', '0 0 24 24', '1.7'])
    assert.deepEqual(after.shapes, [[3, 4, 4, 16, 1], [10, 4, 4, 16, 1], [17, 4, 4, 16, 1]])
    await tap(toHorizontal)
    await wait(() => evaluate('!!' + dom(horizontal)))
    assert.deepEqual(metrics(await read()), metrics(original))
  }
  await viewport(send)
  await settle(evaluate)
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
  assert.deepEqual(selected.card, baseline.card)
  assert.equal(await evaluate('!!document.querySelector(\'[aria-label="요일 필터 해제"]\')'), false)
  assert.equal(await evaluate(dom('[data-dropdown-label="저장된 루틴 필터"]') + '.disabled'), true)
  await capture(send, 'f58-selected-thursday')
  await tap(day(2))
  await wait(() => evaluate(dom(day(2)) + '.ariaPressed === "true"'))
  assert.deepEqual((await read()).card, selected.card)
  await tap(day(2))
  await wait(() => evaluate(dom(day(2)) + '.ariaPressed === "false"'))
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
  assert.deepEqual(await evaluate(`[...${dom(vertical)}.children].map(tile => [tile.firstElementChild.hasAttribute('data-week-dot') ? 'dot' : tile.firstElementChild.textContent, tile.children[1].textContent, Math.round(tile.firstElementChild.getBoundingClientRect().width * 100) / 100])`),
    baseline.items.map(item => [item.glyph, item.label, 20]))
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
