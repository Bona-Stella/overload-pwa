import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, PointerEvent, RefObject } from 'react'

export type WeekSwap = {
  identity: string
  revision: string
  enabled?: boolean
  submit: (from: string, to: string) => Promise<boolean>
}

type Slot = { date: string; label: string; swapValue?: string | null }
type Press = {
  id: number
  date: string
  button: HTMLButtonElement
  x: number
  y: number
  timer: number
  active: boolean
}

const holdMs = 400
const pressSlop = 8

export function useWeekSwap(grid: RefObject<HTMLDivElement | null>, swap: WeekSwap | undefined, days: readonly Slot[],
  vertical: boolean | undefined, enabled: boolean) {
  const press = useRef<Press | null>(null)
  const suppressClick = useRef(false)
  const writing = useRef(false)
  const [drag, setDrag] = useState<{ from: string; to: string | null } | null>(null)
  const [choice, setChoice] = useState<{ from: string | null } | null>(null)
  const [pending, setPending] = useState(false)
  const [settled, setSettled] = useState<readonly string[]>([])
  const [message, setMessage] = useState('')
  const [showNotice, setShowNotice] = useState(false)
  const identity = swap?.identity
  const currentIdentity = useRef(identity)
  const context = enabled && swap ? JSON.stringify([swap.identity, swap.revision, vertical, days.map(day => day.date)]) : undefined
  const [previousContext, setPreviousContext] = useState(context)
  if (context !== previousContext) {
    setPreviousContext(context)
    setDrag(null)
    setChoice(null)
  }
  const allowed = (from: string, to: string) => {
    const source = days.find(day => day.date === from)?.swapValue
    const target = days.find(day => day.date === to)?.swapValue
    return source !== undefined && target !== undefined && source !== target
  }

  const endPress = useCallback((publish = true) => {
    const value = press.current
    if (!value) return
    press.current = null
    window.clearTimeout(value.timer)
    value.button.style.removeProperty('--week-drag-x')
    value.button.style.removeProperty('--week-drag-y')
    if (value.button.hasPointerCapture(value.id)) value.button.releasePointerCapture(value.id)
    if (publish) setDrag(null)
  }, [])

  useLayoutEffect(() => { currentIdentity.current = identity }, [identity])
  useLayoutEffect(() => () => endPress(false), [context, endPress])

  useEffect(() => {
    const root = grid.current
    if (!enabled || !root) return
    const followTouch = (event: TouchEvent) => {
      if (event.touches.length > 1) endPress()
      else if (press.current?.active && event.cancelable) event.preventDefault()
    }
    const cancel = () => { endPress(); setChoice(null) }
    const secondTouch = (event: TouchEvent) => { if (event.touches.length > 1) cancel() }
    const visibility = () => { if (document.hidden) cancel() }
    // Before a hold activates, the browser owns ordinary scrolling. Cancel only the active drag's touch moves.
    root.addEventListener('touchmove', followTouch, { passive: false })
    window.addEventListener('touchstart', secondTouch, { capture: true, passive: true })
    window.addEventListener('blur', cancel)
    window.addEventListener('offline', cancel)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      root.removeEventListener('touchmove', followTouch)
      window.removeEventListener('touchstart', secondTouch, true)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('offline', cancel)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [enabled, endPress, grid])

  async function submit(from: string, to: string) {
    if (!enabled || !swap || writing.current || !allowed(from, to)) return
    setChoice(null)
    setSettled([])
    setShowNotice(false)
    if (!navigator.onLine) {
      setMessage('연결을 확인한 뒤 일정을 바꿔 주세요.')
      setShowNotice(true)
      return
    }
    writing.current = true
    setPending(true)
    setMessage('일정을 저장하는 중이에요.')
    try {
      const saved = await swap.submit(from, to)
      if (currentIdentity.current !== swap.identity) return
      if (saved) setSettled([from, to])
      setMessage(saved ? '일정을 바꿨어요.' : '최신 일정에서 변경 결과를 확인해 주세요.')
      setShowNotice(!saved)
    } catch {
      setMessage('일정 변경을 확인하지 못했어요.')
      setShowNotice(true)
    } finally {
      writing.current = false
      setPending(false)
    }
  }

  function start(event: PointerEvent<HTMLButtonElement>, date: string) {
    if (!event.isPrimary) { endPress(); return }
    suppressClick.current = false
    if (!enabled || !swap || choice || event.button !== 0 || writing.current || press.current || !navigator.onLine
      || !days.some(day => allowed(date, day.date))) return
    const button = event.currentTarget
    const value: Press = {
      id: event.pointerId, date, button, x: event.clientX, y: event.clientY, timer: 0, active: false,
    }
    value.timer = window.setTimeout(() => {
      if (press.current !== value || !button.isConnected) return
      try { button.setPointerCapture(value.id) } catch { endPress(); return }
      value.active = true
      suppressClick.current = true
      setSettled([])
      setDrag({ from: date, to: null })
      setMessage('일정을 잡았어요. 다른 날짜에 놓아 주세요.')
    }, holdMs)
    press.current = value
  }

  function targetAt(x: number, y: number, from: string) {
    for (const button of grid.current?.querySelectorAll<HTMLButtonElement>('button[data-week-day]') ?? []) {
      const to = button.dataset.weekDay
      if (!to || !allowed(from, to)) continue
      const bounds = button.getBoundingClientRect()
      if (x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) return to
    }
    return null
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const value = press.current
    if (!value || value.id !== event.pointerId) return
    const x = event.clientX - value.x, y = event.clientY - value.y
    if (!value.active) {
      if (Math.hypot(x, y) > pressSlop) endPress()
      return
    }
    const to = targetAt(event.clientX, event.clientY, value.date)
    value.button.style.setProperty('--week-drag-x', x + 'px')
    value.button.style.setProperty('--week-drag-y', y + 'px')
    setDrag(previous => previous?.to === to ? previous : { from: value.date, to })
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const value = press.current
    if (!value || value.id !== event.pointerId) return
    const to = value.active ? targetAt(event.clientX, event.clientY, value.date) : null
    endPress()
    if (to) void submit(value.date, to)
    else if (value.active) setMessage('일정 교환을 취소했어요.')
  }

  function cancelPointer(event: PointerEvent<HTMLDivElement>) {
    if (press.current?.id !== event.pointerId) return
    if (press.current.active) setMessage('일정 교환을 취소했어요.')
    endPress()
  }

  return {
    drag, choice, pending, settled, message, showNotice, allowed,
    start, move, finish, cancelPointer,
    leave: () => { if (!press.current?.active) endPress() },
    toggleChoice: () => {
      if (pending) return
      endPress()
      setShowNotice(false)
      setChoice(choice ? null : { from: null })
      setMessage(choice ? '일정 교환을 취소했어요.' : '교환할 첫 날짜를 선택해 주세요.')
      if (!choice) {
        Array.from(grid.current?.querySelectorAll<HTMLButtonElement>('button[data-week-day]') ?? [])
          .find(button => days.some(day => allowed(button.dataset.weekDay ?? '', day.date)))?.focus()
      }
    },
    click: (event: MouseEvent<HTMLButtonElement>, date: string, select: () => void) => {
      if (suppressClick.current && event.detail > 0) {
        suppressClick.current = false
        return
      }
      if (writing.current) return
      if (!choice) { select(); return }
      if (choice.from === date) {
        setChoice({ from: null })
        setMessage('교환할 첫 날짜를 선택해 주세요.')
      } else if (!choice.from && days.some(day => allowed(date, day.date))) {
        setChoice({ from: date })
        setMessage((days.find(day => day.date === date)?.label ?? date) + ' 선택. 교환할 날짜를 선택해 주세요.')
      } else if (choice.from) {
        void submit(choice.from, date)
      }
    },
    contextMenu: (event: MouseEvent<HTMLDivElement>) => { if (press.current) event.preventDefault() },
    keyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'Escape' || (!press.current && !choice)) return
      event.preventDefault()
      event.stopPropagation()
      endPress()
      setChoice(null)
      setMessage('일정 교환을 취소했어요.')
    },
  }
}
