import assert from 'node:assert/strict'

// The full measurement follows two rotations. A short one is enough where the same control is only used again.
export const shortRefresh = { answerAfter: 1200, times: [550, 850] }

export async function auditRefreshMotion(evaluate, selector, reduced = false, minimumHeight = 44, times = [690, 1360, 2100, 2510]) {
  const samples = await evaluate(`(async () => {
    const button = [...document.querySelectorAll(${JSON.stringify(selector)})].find(node => node.getClientRects().length);
    const icon = button.querySelector('svg'), slot = icon.parentElement;
    const started = performance.now(), samples = [];
    const rect = node => {
      const {x, y, width, height} = node.getBoundingClientRect();
      return [x, y, width, height];
    };
    const sample = () => {
      const style = getComputedStyle(icon), buttonStyle = getComputedStyle(button), box = rect(icon);
      samples.push({
        elapsed: performance.now() - started, active: button.disabled && button.ariaBusy === 'true',
        label: button.innerText.trim(), opacity: buttonStyle.opacity,
        appearance: [buttonStyle.color, buttonStyle.backgroundColor, buttonStyle.border, buttonStyle.opacity],
        animation: style.animationName, duration: style.animationDuration, direction: style.animationDirection, matrix: style.transform,
        angle: style.transform === 'none' ? 0 : Math.round(Math.atan2(new DOMMatrixReadOnly(style.transform).b, new DOMMatrixReadOnly(style.transform).a) * 180 / Math.PI),
        center: [box[0] + box[2] / 2, box[1] + box[3] / 2], slot: rect(slot), button: rect(button),
        scroll: scrollY, alternative: getComputedStyle(slot, '::after').borderTopStyle,
        announcement: button.nextElementSibling?.textContent,
      });
    };
    sample();
    if (!${reduced}) {
      while (button.ariaBusy === 'true' && getComputedStyle(icon).animationName === 'none' && performance.now() - started < 1000) {
        await new Promise(requestAnimationFrame);
      }
      sample();
    }
    for (const time of ${JSON.stringify(times)}) {
      await new Promise(resolve => setTimeout(resolve, Math.max(0, started + time - performance.now())));
      sample();
    }
    return samples;
  })()`)
  const first = samples[0]
  assert.ok(samples.at(-1).elapsed >= times.at(-1) - 10)
  assert.ok(first.button[3] >= minimumHeight)
  const announcement = { '새로고침': '새로고침 중', '다시 시도': '다시 불러오는 중' }[first.label]
  assert.ok(announcement, first.label)
  for (const [index, sample] of samples.entries()) {
    assert.deepEqual([sample.active, sample.opacity, sample.label, sample.announcement], [true, '1', first.label, announcement])
    assert.deepEqual([sample.button, sample.slot, sample.scroll], [first.button, first.slot, first.scroll])
    assert.ok(sample.center.every((value, i) => Math.abs(value - first.center[i]) < 0.1))
    if (reduced) {
      assert.equal(sample.animation, 'none')
      assert.equal(sample.alternative, 'dashed')
    } else if (index > 0) {
      assert.notEqual(sample.animation, 'none', `refresh is locked but has no animation after ${Math.round(sample.elapsed)}ms: ${selector}`)
      assert.deepEqual([sample.duration, sample.direction], ['1.25s', 'normal'])
    }
  }
  if (!reduced) {
    const moving = samples.slice(1)
    assert.ok(new Set(moving.map(sample => sample.angle)).size >= times.length, 'rendered rotation changes across frames')
    const delta = ((moving[1].angle - moving[0].angle + 540) % 360) - 180
    assert.ok(delta > 0, 'the measured SVG moves clockwise')
  }
  return samples
}
