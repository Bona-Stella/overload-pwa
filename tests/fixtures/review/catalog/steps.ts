import type { Situation } from './situations.ts'

/** What a situation does before it is shown. Every step uses a control that is already on the screen. */
export type Step =
  | { kind: 'press'; label: string; within?: string }
  | { kind: 'tap'; selector: string }
  | { kind: 'tool'; label: string }
  | { kind: 'enter'; selector: string; value: string }
  | { kind: 'file'; name: string; text: string }
  | { kind: 'see'; text: string }

export const press = (label: string, within?: string): Step => ({ kind: 'press', label, within })
export const tap = (selector: string): Step => ({ kind: 'tap', selector })
export const tool = (label: string): Step => ({ kind: 'tool', label })
export const enter = (selector: string, value: string): Step => ({ kind: 'enter', selector, value })
export const file = (name: string, text: string): Step => ({ kind: 'file', name, text })
export const see = (text: string): Step => ({ kind: 'see', text })

const controls = 'button, a, summary, [role=button], [role=option], [role=menuitem], [role=radio]'
const plain = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim()
const usable = (element: HTMLElement) => element.getClientRects().length > 0 && !element.closest('[inert]')
  && !element.matches(':disabled') && element.ariaDisabled !== 'true' && element.ariaBusy !== 'true'

function root() {
  return [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body
}

function target(step: Step): HTMLElement | undefined {
  if (step.kind === 'tool') {
    return [...document.querySelectorAll<HTMLButtonElement>('[data-preview-tools] button')]
      .find(button => plain(button.textContent) === step.label && !button.disabled)
  }
  if (step.kind === 'press') {
    const scope = step.within ? document.querySelectorAll<HTMLElement>(step.within) : [root()]
    const names = [...scope].flatMap(element => [...element.querySelectorAll<HTMLElement>(controls)]).filter(usable)
      .map(element => ({ element, name: plain(element.ariaLabel || element.innerText), text: plain(element.innerText) }))
    // Menu rows add a description after their label.
    return (names.find(item => item.name === step.label || item.text === step.label)
      ?? names.find(item => item.text.startsWith(step.label + ' ')))?.element
  }
  if (step.kind === 'tap' || step.kind === 'enter') {
    return [...document.querySelectorAll<HTMLElement>(step.selector)].find(usable)
  }
}

export function shows(text: string) {
  return plain(document.body.innerText).includes(plain(text))
    || [...document.querySelectorAll<HTMLElement>('[aria-label]')].some(element =>
      plain(element.ariaLabel).includes(text) && element.getClientRects().length > 0 && !element.closest('[data-preview-tools]'))
}

/** A loading placeholder means the screen is not there yet, unless the placeholder itself was asked for. */
function settled(text: string) {
  const loading = [...document.querySelectorAll<HTMLElement>('[data-loading-skeleton]')].filter(element => element.getClientRects().length > 0)
  return shows(text) && (!loading.length || loading.some(element => plain(element.textContent).includes(text)))
}

function enterValue(element: HTMLElement, value: string) {
  const field = element as HTMLInputElement
  const type = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
  Object.getOwnPropertyDescriptor(type.prototype, 'value')!.set!.call(field, value)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

function chooseFile(input: HTMLInputElement, name: string, text: string) {
  const files = new DataTransfer()
  files.items.add(new File([text], name, { type: 'application/json' }))
  input.files = files.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

async function until<T>(find: () => T | undefined | false, signal: AbortSignal, failure: string): Promise<T> {
  const deadline = Date.now() + 10_000
  for (;;) {
    signal.throwIfAborted()
    const found = find()
    if (found) return found
    if (Date.now() > deadline) throw new Error(failure)
    await new Promise(resolve => window.setTimeout(resolve, 40))
  }
}

/** Runs the steps and waits until the requested screen is up. */
export async function prepare({ steps = [], shows: text, loading }: Situation, signal: AbortSignal) {
  await runSteps(steps, signal)
  await until(() => loading ? shows(text) : settled(text), signal, `‘${text}’가 보이지 않아요.`)
}

async function runSteps(steps: readonly Step[], signal: AbortSignal) {
  for (const step of steps) {
    if (step.kind === 'see') {
      await until(() => shows(step.text), signal, `‘${step.text}’가 보이지 않아요.`)
      continue
    }
    if (step.kind === 'file') {
      chooseFile(await until(() => document.querySelector<HTMLInputElement>('input[type=file]') ?? undefined, signal, '파일 입력을 찾지 못했어요.'), step.name, step.text)
      continue
    }
    const label = 'label' in step ? step.label : step.selector
    const element = await until(() => target(step), signal, `‘${label}’을 찾지 못했어요.`)
    if (step.kind === 'enter') enterValue(element, step.value)
    else element.click()
    // Let the screen react before the next control is looked up.
    await new Promise(resolve => window.setTimeout(resolve, 60))
  }
}
