import { dayOfWeek, weekdays } from '../../../src/features/home/model.ts'
import type { OnboardingScenario } from './onboarding-scenarios.ts'

function waitFor<T>(lookup: () => T | undefined | null, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const deadline = performance.now() + 9000
    let frame = 0
    const abort = () => { cancelAnimationFrame(frame); reject(signal.reason) }
    const poll = () => {
      const value = lookup()
      if (!value && performance.now() < deadline) { frame = requestAnimationFrame(poll); return }
      signal.removeEventListener('abort', abort)
      if (value) resolve(value)
      else reject(new Error('검수 단계에 필요한 제품 조작을 찾지 못했어요.'))
    }
    if (signal.aborted) { abort(); return }
    signal.addEventListener('abort', abort, { once: true })
    frame = requestAnimationFrame(poll)
  })
}

function visible(element: HTMLElement) {
  return !element.closest('[hidden], [inert]') && element.getClientRects().length > 0
}

function button(root: ParentNode, label: string | RegExp, selector: string) {
  return Array.from(root.querySelectorAll<HTMLButtonElement>(selector)).find(element => {
    if (!visible(element) || element.disabled || element.getAttribute('aria-disabled') === 'true') return false
    const text = (element.dataset.dropdownLabel ?? element.getAttribute('aria-label') ?? element.textContent ?? '').trim()
    return typeof label === 'string' ? text === label : label.test(text)
  })
}

export function exampleFileInput(root: ParentNode, file: File) {
  const input = root.querySelector<HTMLInputElement>('input[type=file]')
  if (!input) return false
  const transfer = new DataTransfer()
  transfer.items.add(file)
  input.files = transfer.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}

export async function prepareOnboarding(root: HTMLElement, scenario: Pick<OnboardingScenario, 'action' | 'retry'>, today: string,
  signal: AbortSignal, attachFile: (mode: 'single' | 'multiple' | 'bad-file') => void) {
  const click = async (label: string | RegExp, selector = 'button') => {
    const target = await waitFor(() => button(root, label, selector) ?? button(document, label, 'dialog[open] ' + selector), signal)
    signal.throwIfAborted()
    target.click()
  }
  const fill = (input: HTMLInputElement, value: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const chooser = () => click(/^(오늘 할 루틴 선택|오늘만 다른 루틴 선택)$/)
  const option = (name: RegExp) => click(name, 'button[data-dropdown-item]')
  const untilText = (selector: string, text: string) => waitFor(() => Array.from(root.querySelectorAll(selector))
    .find(element => element.textContent?.includes(text)), signal)
  const choose = async (name: RegExp, all = false) => {
    await chooser()
    if (all) await click('전체')
    await option(name)
  }
  if (scenario.retry) {
    await click('새로고침', 'button[data-refresh]')
    await untilText('[aria-label="오늘의 루틴"] h2', '오늘 할 루틴을 선택하세요')
    return
  }
  switch (scenario.action) {
    case 'fill': case 'saving': {
      const name = await waitFor(() => root.querySelector<HTMLInputElement>('input[placeholder="나의 루틴"]'), signal)
      fill(name, '새 루틴 · 가슴·삼두')
      if (!root.querySelector('[aria-label="웨이트 1"]')) {
        await click(/웨이트 종목 추가/)
        await click(/^벤치 프레스/)
      }
      await click('설정 중량', 'button[data-wheel-value]')
      await click('직접 입력')
      const weight = await waitFor(() => root.querySelector<HTMLInputElement>('dialog[open] input'), signal)
      fill(weight, '40')
      await click('확인')
      await untilText('button[aria-label="설정 중량"]', '40')
      if (scenario.action === 'saving') await click('루틴 생성', 'button[type=submit]')
      break
    }
    case 'single': case 'multiple':
      attachFile(scenario.action)
      await untilText('[role="status"]', `overload-${scenario.action}.json`)
      break
    case 'bad-file':
      attachFile(scenario.action)
      await untilText('[role="alert"]', '지원하는 Overload 루틴 파일')
      break
    case 'import-ack':
      attachFile('single')
      await click('루틴 1개 가져오기')
      await untilText('[role="alert"], h2, h3', '루틴 목록을 갱신하지 못했어요.')
      break
    case 'chooser': await chooser(); break
    case 'unassigned': await chooser(); await click('미배정'); break
    case 'choose': case 'change':
      await choose(scenario.action === 'choose' ? /가슴·삼두|새 루틴/ : /등·이두/, true)
      await waitFor(() => button(root, '운동 시작', 'button'), signal)
      break
    case 'clear': await choose(/등·이두/, true); await chooser(); await click('오늘의 원래 일정으로'); await chooser(); break
    case 'rest': await chooser(); await click('휴식', 'button:not([data-rest-option])'); await click(/휴식/, 'button[data-rest-option]'); break
    case 'assign': case 'assigned-draft': {
      const weekday = weekdays[dayOfWeek(today) - 1]
      await click(`${weekday}요일 루틴`)
      if (scenario.action === 'assigned-draft') await click(/가슴·삼두/, '[role="option"], button[data-dropdown-item]')
      break
    }
    case 'end': await click('운동 종료'); break
  }
}
