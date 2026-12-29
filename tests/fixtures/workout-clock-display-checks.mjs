import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export async function verifyWorkoutClockDisplay({ origin, send, evaluate, wait, click, directory }) {
  const frame = '[data-workout-frame]:not([hidden])'
  const clock = frame + ' [aria-label="운동 시간"]'
  const footer = frame + ' > footer'
  const plateCard = frame + ' [aria-label="진행 중량"]'
  const total = '전체 운동 시간'
  const weight = '누적 웨이트 수행 시간'
  const action = label => click(label, 'textContent', frame + ' footer button')
  const step = seconds => evaluate(`void (window.workoutClockNow += ${seconds * 1000})`)
  const format = seconds => [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':')
  const clocks = () => evaluate(`(() => {
    const bar = document.querySelector(${JSON.stringify(clock)});
    if (!bar) return null;
    const [left, center, right] = bar.children;
    const [secondary, primary] = left.children;
    return [primary?.firstElementChild?.textContent.trim(), primary?.lastChild?.textContent.trim(), secondary?.firstElementChild?.textContent.trim(),
      secondary?.lastChild?.textContent.trim(), center.querySelector('strong')?.textContent,
      right.querySelector('small')?.textContent, right.querySelector('strong')?.textContent];
  })()`)
  const expectTime = async (totalSeconds, weightSeconds, emphasizeWeight, position, rightLabel, rightValue) => {
    const expected = [emphasizeWeight ? weight : total, format(emphasizeWeight ? weightSeconds : totalSeconds),
      emphasizeWeight ? total : weight, format(emphasizeWeight ? totalSeconds : weightSeconds),
      position ? `현재 ${position} / 3종목` : '준비운동', rightLabel,
      typeof rightValue === 'number' ? format(rightValue) : rightValue]
    await wait(async () => JSON.stringify(await clocks()) === JSON.stringify(expected), expected.join(' | '))
  }
  const resize = width => send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
  const geometry = async width => {
    await resize(width)
    await wait(() => evaluate(`innerWidth === ${width}`), 'viewport ' + width)
    await evaluate('document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))')
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true)
    const layout = await evaluate(`(() => {
      const bar = document.querySelector(${JSON.stringify(clock)});
      const [left, center, right] = bar.children;
      const primary = left.querySelector('strong'), secondary = left.querySelector('small');
      const dock = bar.parentElement, main = dock.closest('[data-workout-frame]');
      const px = element => element.getBoundingClientRect();
      const times = [secondary, primary];
      const numericLines = times.map(time => {
        const range = document.createRange();
        range.selectNode(time.lastChild);
        return range.getClientRects().length;
      });
      return { dock: px(dock).height, topInset: parseFloat(getComputedStyle(dock).paddingTop),
        reservation: parseFloat(main.style.getPropertyValue('--workout-clock-height')),
        padding: parseFloat(getComputedStyle(main).paddingTop), widths: [...bar.children].map(cell => px(cell).width),
        visibleRows: [...left.children].map(time => time.tagName), numericLines,
        hiddenLabels: times.every(time => getComputedStyle(time.firstElementChild).position === 'absolute' &&
          getComputedStyle(time.firstElementChild).clip !== 'auto'),
        primaryY: px(primary).y, primaryMid: px(primary).x + px(primary).width / 2, primaryHeight: px(primary).height,
        secondaryY: px(secondary).y, secondaryBottom: px(secondary).bottom, leftHeight: px(left).height,
        rowGap: parseFloat(getComputedStyle(left).rowGap),
        primarySize: parseFloat(getComputedStyle(primary).fontSize), secondarySize: parseFloat(getComputedStyle(secondary).fontSize),
        numerals: [getComputedStyle(primary).fontVariantNumeric, getComputedStyle(secondary).fontVariantNumeric],
        centerSize: getComputedStyle(center.querySelector('strong')).fontSize,
        segmentation: [...center.querySelectorAll('[aria-hidden=true] > span')].length,
        rightFits: right.scrollWidth <= right.clientWidth,
        fits: left.scrollWidth <= left.clientWidth &&
          [primary, secondary].every(time => px(time).left >= px(left).left && px(time).right <= px(left).right)
      };
    })()`)
    assert.equal(layout.widths.length, 3)
    assert.ok(Math.max(...layout.widths) - Math.min(...layout.widths) <= 1)
    assert.equal(layout.topInset, 24)
    assert.equal(layout.dock, layout.reservation)
    assert.ok(Math.abs(layout.padding - layout.dock - 12) < 0.02)
    assert.deepEqual(layout.visibleRows, ['SMALL', 'STRONG'])
    assert.deepEqual(layout.numericLines, [1, 1])
    assert.equal(layout.hiddenLabels, true)
    assert.equal(layout.primaryY - layout.secondaryBottom, layout.rowGap)
    assert.ok(layout.primarySize > layout.secondarySize)
    assert.equal(layout.secondarySize, 10)
    assert.deepEqual(layout.numerals, ['tabular-nums', 'tabular-nums'])
    assert.equal(layout.centerSize, '11px')
    assert.equal(layout.segmentation, 3)
    assert.ok(layout.fits && layout.rightFits)
    return [layout.dock, layout.leftHeight, layout.primaryY, layout.primaryMid, layout.primaryHeight, layout.secondaryY]
  }
  const widths = [320, 393, 430]
  const buttonVisuals = `button => {
    const { x, y, width, height } = button.getBoundingClientRect();
    const { backgroundColor, color, opacity, borderRadius, borderTopWidth, fontSize, fontWeight, filter } = getComputedStyle(button);
    return { x, y, width, height, backgroundColor, color, opacity, borderRadius, borderTopWidth, fontSize, fontWeight, filter };
  }`
  const footerButton = async label => {
    await wait(() => evaluate(`(() => {
      const button = document.querySelector('${footer} > button');
      return button?.textContent === ${JSON.stringify(label)} && getComputedStyle(button.parentElement).position === 'fixed' &&
        !button.getAnimations().some(animation => animation instanceof CSSTransition || animation.id === 'workout-phase');
    })()`), label + ' in fixed footer')
    return evaluate(`(${buttonVisuals})(document.querySelector('${footer} > button'))`)
  }
  const checkStartBorder = async () => {
    const motion = await evaluate(`(() => {
      const button = document.querySelector('${footer} > button');
      const [animation] = button.getAnimations();
      const { duration, iterations } = animation.effect.getTiming();
      animation.pause();
      const samples = [0, 625, 1250, 1875, 2500].map(time => {
        animation.currentTime = time;
        return [getComputedStyle(button).borderTopColor, (${buttonVisuals})(button)];
      });
      return { duration, loops: iterations === Infinity, samples, pageBackground: getComputedStyle(button.closest('.app-shell')).backgroundColor };
    })()`)
    const [bright, dimming, dim, brightening, cycleEnd] = motion.samples.map(([border]) => border)
    assert.equal(motion.duration, 2500)
    assert.equal(motion.loops, true)
    assert.equal(bright, cycleEnd)
    assert.equal(dimming, brightening)
    assert.equal(new Set([bright, dimming, dim]).size, 3)
    const startVisuals = motion.samples[0][1]
    assert.equal(startVisuals.backgroundColor, motion.pageBackground)
    assert.equal(startVisuals.color, bright)
    assert.equal(startVisuals.opacity, '1')
    for (const [, visuals] of motion.samples) assert.deepEqual(visuals, startVisuals)
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    const reduced = await evaluate(`(() => {
      const button = document.querySelector('${footer} > button');
      return [button.getAnimations().length, getComputedStyle(button).borderTopColor, (${buttonVisuals})(button)];
    })()`)
    assert.deepEqual(reduced, [0, bright, startVisuals])
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    return startVisuals
  }
  const measurePlate = async (width, long = false) => {
    await resize(width)
    const layout = await evaluate(`(() => {
      const original = document.querySelector('${plateCard}');
      const card = ${long} ? original.cloneNode(true) : original;
      const [working, plate] = card.querySelectorAll('strong');
      const [workingLabel, plateLabel] = card.firstElementChild.children;
      const approved = card.querySelector('p');
      const equipment = card.querySelector('[aria-label="현재 장비"]');
      const change = card.querySelector('button');
      if (${long}) {
        working.firstChild.textContent = '999.999999';
        plate.firstChild.textContent = '499.9999995';
        approved.textContent = '승인 999.999999kg · 오늘만';
        equipment.firstChild.textContent = '테크노짐아주긴장비이름플레이트로드웨이트제조사무거운운동';
        original.hidden = true;
        original.after(card);
      }
      try {
        const tracks = [workingLabel, plateLabel, equipment].map(element => element.getBoundingClientRect());
        const rect = card.getBoundingClientRect();
        const mid = box => (box.left + box.right) / 2;
        const textRects = element => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return [...range.getClientRects()];
        };
        const within = (element, first, last = first) => textRects(element).every(box =>
          box.left >= tracks[first].left - 1 && box.right <= tracks[last].right + 1);
        const platePieces = [...plate.children].map(element => element.getBoundingClientRect());
        return { card: rect.width, widths: tracks.map(box => box.width), center: mid(rect), trackCenter: mid(tracks[1]),
          labelCenter: mid(textRects(plateLabel)[0]), valueCenter: (platePieces[0].left + platePieces[1].right) / 2,
          plate: plate.textContent, pageFits: document.documentElement.scrollWidth === document.documentElement.clientWidth,
          elementsFit: [within(working, 0), within(approved, 0, 1), within(plate, 1), within(change, 2), within(equipment, 2)],
        };
      } finally {
        if (${long}) { card.remove(); original.hidden = false; }
      }
    })()`)
    assert.ok(layout.pageFits && layout.elementsFit.every(Boolean), JSON.stringify({ width, long, ...layout }))
    assert.ok(Math.max(...layout.widths) - Math.min(...layout.widths) < 0.1)
    for (const center of [layout.trackCenter, layout.labelCenter, layout.valueCenter]) assert.ok(Math.abs(center - layout.center) < 0.1)
    if (long) assert.equal(layout.plate, '499.9999995kg')
    return layout
  }
  const capture = async name => {
    if (process.env.OVERLOAD_CAPTURE_J02) {
      const directory = resolve(process.env.OVERLOAD_CAPTURE_J02)
      await mkdir(directory, { recursive: true })
      const { data } = await send('Page.captureScreenshot', { format: 'png' })
      await writeFile(resolve(directory, 'after-' + name + '.png'), Buffer.from(data, 'base64'))
    }
    if (!process.env.OVERLOAD_CAPTURE_E01) return
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(resolve(directory, 'e01-' + name + '.png'), Buffer.from(data, 'base64'))
  }
  // Two links meet at the middle of the screen; the second of three sits there.
  const exitLinks = async (width, labels) => {
    await resize(width)
    const read = () => evaluate(`(() => {
      const links = [...[...document.querySelectorAll('${frame} button')].find(button => button.textContent === '운동 취소').parentElement.children];
      const boxes = links.map(link => link.getBoundingClientRect());
      return { labels: links.map(link => link.textContent), middle: boxes.length === 2 ? boxes[1].left : boxes[1].left + boxes[1].width / 2, screen: innerWidth / 2,
        fits: boxes[0].left >= 0 && boxes.at(-1).right <= innerWidth, heights: boxes.every(box => box.height >= 44) };
    })()`)
    // The screen may still be sliding in, so read until it rests.
    await wait(async () => { const row = await read(); return Math.abs(row.middle - row.screen) < 0.1 }, `centred links ${labels.join(' | ')} at ${width}`)
    const row = await read()
    assert.deepEqual([row.labels, row.fits, row.heights], [labels, true, true])
  }
  const start = async sample => {
    const url = origin + '/rest-audio-preview?process=1&clock=' + sample
    await send('Page.navigate', { url })
    await wait(() => evaluate(`location.href === ${JSON.stringify(url)} && Boolean(window.workoutClockNow)`), 'workout process preview')
    await click('운동 시작')
  }

  await send('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const BrowserDate = Date;
    window.workoutClockNow = Date.parse('2026-11-11T03:00:00Z');
    window.Date = class extends BrowserDate {
      constructor(...parts) { super(...(parts.length ? parts : [window.workoutClockNow])) }
      static now() { return window.workoutClockNow }
    };
  }` })
  await resize(393)
  await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 24 } })
  await start('mixed')
  await expectTime(0, 0, false, 0, '운동 상태', '준비 중')
  await step(6)
  await expectTime(6, 0, false, 0, '운동 상태', '준비 중')
  for (const width of [...widths, 393]) await exitLinks(width, ['설정', '운동 취소'])
  await action('준비운동 완료')
  await expectTime(6, 0, false, 1, '이동 시간', 0)
  for (const width of [...widths, 393]) await exitLinks(width, ['설정', '운동 취소', '운동 종료'])
  await step(4)
  await expectTime(10, 0, false, 1, '이동 시간', 4)
  const before = new Map()
  for (const width of widths) before.set(width, await geometry(width))
  const plateLayouts = []
  for (const width of widths) {
    plateLayouts.push({ width, normal: await measurePlate(width), long: await measurePlate(width, true) })
  }
  await geometry(393)
  await footerButton('운동 시작하기')
  const startVisuals = await checkStartBorder()
  await capture('ready-393')
  await click('운동·세트 편집')
  const editVisuals = await footerButton('편집 닫기')
  assert.equal(await evaluate(`document.querySelector('${footer} > button').getAnimations().length`), 0)
  await capture('edit-393')
  await action('편집 닫기')
  await footerButton('운동 시작하기')
  await action('운동 시작하기')
  const setVisuals = await footerButton('1세트 완료')
  assert.deepEqual(editVisuals, setVisuals)
  assert.deepEqual(Object.keys(setVisuals).filter(key => setVisuals[key] !== startVisuals[key]), ['backgroundColor', 'color', 'borderTopWidth'])
  assert.equal(startVisuals.borderTopWidth, '3px')
  assert.equal(setVisuals.backgroundColor, startVisuals.color)
  assert.equal(await evaluate(`document.querySelector('${footer} > button').getAnimations().length`), 0)
  assert.equal(await evaluate(`document.querySelector('${plateCard}').textContent.includes('한쪽 원판')`), false)
  if (process.env.OVERLOAD_CAPTURE_J02) {
    await writeFile(resolve(process.env.OVERLOAD_CAPTURE_J02, 'plate-layout.json'), JSON.stringify(plateLayouts, null, 2) + '\n')
  }
  await expectTime(10, 0, true, 1, '현재 세트 시간', 0)
  await step(8)
  await expectTime(18, 8, true, 1, '현재 세트 시간', 8)
  const { nodes } = await send('Accessibility.getFullAXTree')
  for (const label of [total, weight]) {
    assert.ok(nodes.some(node => !node.ignored && node.name?.value?.trim() === label), label + ' remains available to assistive technology')
  }
  await click('운동·세트 편집')
  assert.deepEqual(await footerButton('편집 닫기'), setVisuals)
  await action('편집 닫기')
  assert.deepEqual(await footerButton('1세트 완료'), setVisuals)
  await expectTime(18, 8, true, 1, '현재 세트 시간', 8)
  for (const width of widths) assert.deepEqual(await geometry(width), before.get(width), 'weight positions at ' + width)
  await geometry(393)
  await capture('weight-393')

  await action('1세트 완료')
  await expectTime(18, 8, false, 1, '휴식 시간', 10)
  await step(3)
  await expectTime(21, 8, false, 1, '휴식 시간', 7)
  for (const width of widths) assert.deepEqual(await geometry(width), before.get(width), 'rest positions at ' + width)
  await geometry(393)
  await capture('rest-393')
  await evaluate('history.back()')
  await click('운동 이어가기')
  await expectTime(21, 8, false, 1, '휴식 시간', 7)
  await action('휴식 종료')
  await expectTime(21, 8, true, 1, '현재 세트 시간', 0)
  await step(5)
  await expectTime(26, 13, true, 1, '현재 세트 시간', 5)
  await action('2세트 완료')
  await expectTime(26, 13, false, 1, '휴식 시간', 10)
  await step(10)
  await expectTime(36, 13, true, 1, '현재 세트 시간', 0)
  await step(4)
  await expectTime(40, 17, true, 1, '현재 세트 시간', 4)
  await action('3세트 완료')
  await expectTime(40, 17, false, 2, '이동 시간', 0)
  await step(2)
  await expectTime(42, 17, false, 2, '이동 시간', 2)
  await action('운동 시작하기')
  await expectTime(42, 17, true, 2, '현재 세트 시간', 0)
  await step(6)
  await expectTime(48, 23, true, 2, '현재 세트 시간', 6)
  await action('1세트 완료')
  await expectTime(48, 23, false, 2, '이동 시간', 0)
  await step(3)
  await action('다음 종목으로')
  await expectTime(51, 23, false, 3, '종목 준비', 3)
  await footerButton('운동 시작하기')
  await checkStartBorder()
  await action('운동 시작하기')
  await expectTime(51, 23, false, 3, '유산소 시간', 0)
  await step(7)
  await expectTime(58, 23, false, 3, '유산소 시간', 7)
  await action('일시정지')
  await wait(() => evaluate(`[...document.querySelectorAll('${frame} footer button')].some(button => button.textContent === '재개')`), 'cardio paused')
  await step(3)
  await expectTime(61, 23, false, 3, '유산소 시간', 7)
  await action('재개')
  await expectTime(61, 23, false, 3, '유산소 시간', 7)
  await step(3)
  await expectTime(64, 23, false, 3, '유산소 시간', 10)
  await action('유산소 완료')
  await action('유산소 기록 확정')
  await expectTime(64, 23, false, 3, '운동 상태', '모든 종목 완료')
  await step(11)
  await expectTime(64, 23, false, 3, '운동 상태', '모든 종목 완료')
  assert.deepEqual(await geometry(393), before.get(393))

  await resize(320)
  await start('long')
  await expectTime(0, 0, false, 0, '운동 상태', '준비 중')
  await step(100 * 3600 + 2)
  await expectTime(360002, 0, false, 0, '운동 상태', '준비 중')
  const long = await geometry(320)
  await action('준비운동 완료')
  await action('운동 시작하기')
  await expectTime(360002, 0, true, 1, '현재 세트 시간', 0)
  await step(3)
  await expectTime(360005, 3, true, 1, '현재 세트 시간', 3)
  const emphasized = await geometry(320)
  assert.ok(emphasized.every((position, index) => Math.abs(position - long[index]) <= 0.02),
    '100-hour display keeps both positions when emphasis flips, within Chromium layout precision')
  await capture('long-320')
}
