import assert from 'node:assert/strict'

export async function checkCompletedEligibility(evaluate, viewport) {
  const card = await evaluate(`(() => {
    const entry = document.querySelector('[data-deload-entry]');
    const heading = [...entry.querySelectorAll('h2')].find(node => node.textContent === '디로딩 시작 자격');
    const card = heading.closest('section');
    const tag = heading.parentElement.querySelector('[data-kind]');
    const title = card.querySelector('h3');
    const explanation = title.nextElementSibling;
    const row = title.parentElement.parentElement;
    const icon = row.querySelector('svg');
    const divider = getComputedStyle(row);
    const plan = [...entry.querySelectorAll('button')].find(button => button.textContent.trim() === '디로딩 시작 계획');
    return {
      label: tag.textContent, tone: tag.dataset.kind, title: title.textContent, explanation: explanation.textContent,
      aligned: Math.abs(heading.parentElement.getBoundingClientRect().right - tag.getBoundingClientRect().right) < 1
        && icon.getBoundingClientRect().right < title.getBoundingClientRect().left
        && title.getBoundingClientRect().left === explanation.getBoundingClientRect().left,
      divider: divider.borderTopWidth === '1px' && divider.borderTopStyle === 'solid',
      calendar: !!icon.querySelector('rect') && !!icon.querySelector('path') && icon.getAttribute('aria-hidden') === 'true',
      colors: getComputedStyle(icon).color === getComputedStyle(tag).color
        && getComputedStyle(icon.parentElement).backgroundColor === getComputedStyle(tag).backgroundColor
        && getComputedStyle(title).color === getComputedStyle(heading).color
        && getComputedStyle(explanation).color !== getComputedStyle(title).color,
      fits: document.documentElement.scrollWidth <= ${viewport} && explanation.scrollWidth <= explanation.clientWidth
        && getComputedStyle(explanation).wordBreak === 'keep-all' && getComputedStyle(explanation).textWrapStyle === 'balance',
      noExtras: !card.querySelector('ul, button, a'),
      disabled: plan.disabled,
    };
  })()`)
  assert.deepEqual(card, {
    label: '시작 불가', tone: 'warning', title: '오늘 디로딩을 완료했어요.',
    explanation: '완료 당일에는 새 디로딩을 시작할 수 없어요.',
    aligned: true, divider: true, calendar: true, colors: true, fits: true, noExtras: true, disabled: true,
  })
}
