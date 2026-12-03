import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export async function verifyWorkoutClockDisplay({ origin, send, evaluate, wait, click, directory }) {
  const frame = '[data-workout-frame]:not([hidden])'
  const clock = frame + ' [aria-label="운동 시간"]'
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
    const [secondary, label, primary] = left.children;
    return [label?.textContent, primary?.textContent, secondary?.firstElementChild?.textContent.trim(),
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
      return { dock: px(dock).height, topInset: parseFloat(getComputedStyle(dock).paddingTop),
        reservation: parseFloat(main.style.getPropertyValue('--workout-clock-height')),
        padding: parseFloat(getComputedStyle(main).paddingTop), widths: [...bar.children].map(cell => px(cell).width),
        primaryY: px(primary).y, primaryMid: px(primary).x + px(primary).width / 2, primaryHeight: px(primary).height,
        secondaryY: px(secondary).y, secondaryBottom: px(secondary).bottom, leftHeight: px(left).height,
        primarySize: parseFloat(getComputedStyle(primary).fontSize), secondarySize: parseFloat(getComputedStyle(secondary).fontSize),
        secondaryColor: getComputedStyle(secondary).color, labelColor: getComputedStyle(secondary.nextElementSibling).color,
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
    assert.ok(layout.secondaryBottom < layout.primaryY)
    assert.ok(layout.primarySize > layout.secondarySize)
    assert.equal(layout.secondarySize, 10)
    assert.equal(layout.secondaryColor, layout.labelColor)
    assert.deepEqual(layout.numerals, ['tabular-nums', 'tabular-nums'])
    assert.equal(layout.centerSize, '11px')
    assert.equal(layout.segmentation, 3)
    assert.ok(layout.fits && layout.rightFits)
    return [layout.dock, layout.leftHeight, layout.primaryY, layout.primaryMid, layout.primaryHeight, layout.secondaryY]
  }
  const widths = [320, 393, 430]
  const capture = async name => {
    if (!process.env.OVERLOAD_CAPTURE_E01) return
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(resolve(directory, 'e01-' + name + '.png'), Buffer.from(data, 'base64'))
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
  await action('준비운동 완료')
  await expectTime(6, 0, false, 1, '이동 시간', 0)
  await step(4)
  await expectTime(10, 0, false, 1, '이동 시간', 4)
  const before = new Map()
  for (const width of widths) before.set(width, await geometry(width))
  await action('운동 시작하기')
  await expectTime(10, 0, true, 1, '현재 세트 시간', 0)
  await step(8)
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
  assert.deepEqual(await geometry(320), long, '100-hour display keeps both positions when emphasis flips')
  await capture('long-320')
}
