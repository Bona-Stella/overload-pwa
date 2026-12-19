import { useCallback, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import styles from './ContinuousSettingsRange.module.css'

type RangeProps = {
  label: string; valueText?: string; min: number; max: number; step: number; value: number; disabled?: boolean
  className?: string; onChange: (value: number) => void; onCommit?: (value: number) => void; onCancel?: () => void
}

/** Native stepped range for keyboard/AT, continuous pointer presentation with a stepped commit. */
export function ContinuousSettingsRange({ label, valueText, min, max, step, value, disabled, className, onChange, onCommit, onCancel }: RangeProps) {
  const surface = useRef<HTMLSpanElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const drag = useRef<{ pointer: number; value: number; x: number; y: number; intent?: 'drag' | 'scroll' } | null>(null)
  const keyboardDraft = useRef<number | null>(null)
  const fraction = (value - min) / (max - min)

  const clearDrag = useCallback(() => {
    const active = drag.current
    drag.current = null
    surface.current?.removeAttribute('data-range-dragging')
    surface.current?.style.removeProperty('--range-drag-position')
    if (active && input.current?.hasPointerCapture(active.pointer)) input.current.releasePointerCapture(active.pointer)
  }, [])

  useLayoutEffect(() => {
    if (disabled) {
      const active = drag.current !== null || keyboardDraft.current !== null
      keyboardDraft.current = null
      if (active) onCancel?.()
    }
    if (drag.current && (disabled || drag.current.value !== value)) clearDrag()
  }, [clearDrag, disabled, onCancel, value])

  function move(event: PointerEvent<HTMLInputElement>) {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId) return
    if (!active.intent) {
      const x = Math.abs(event.clientX - active.x), y = Math.abs(event.clientY - active.y)
      if (Math.max(x, y) < 4) return
      active.intent = y > x ? 'scroll' : 'drag'
    }
    if (active.intent === 'scroll') return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    // The visible 20px thumb stays inside the native input's bounds.
    const raw = Math.max(0, Math.min(1, (event.clientX - left - 10) / Math.max(1, width - 20)))
    const snapped = Math.max(min, Math.min(max, min + Math.round(raw * (max - min) / step) * step))
    if (surface.current) {
      surface.current.dataset.rangeDragging = ''
      surface.current.style.setProperty('--range-drag-position', String(raw))
    }
    if (snapped !== active.value) {
      active.value = snapped
      onChange(snapped)
    }
  }

  function begin(event: PointerEvent<HTMLInputElement>) {
    if (disabled || drag.current || !event.isPrimary || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    keyboardDraft.current = null
    const mouse = event.pointerType === 'mouse'
    drag.current = { pointer: event.pointerId, value, x: event.clientX, y: event.clientY, intent: mouse ? 'drag' : undefined }
    if (mouse) {
      event.currentTarget.focus({ preventScroll: true })
      move(event)
    }
  }

  function finish(event: PointerEvent<HTMLInputElement>, usePosition = false) {
    const active = drag.current
    if (active?.pointer !== event.pointerId) return
    if (usePosition && active.intent !== 'scroll') {
      active.intent = 'drag'
      move(event)
      event.currentTarget.focus({ preventScroll: true })
    }
    clearDrag()
    if (active.intent === 'drag') onCommit?.(active.value)
  }

  function commitKeyboard() {
    if (keyboardDraft.current === null) return
    const next = keyboardDraft.current
    keyboardDraft.current = null
    onCommit?.(next)
  }

  return <span ref={surface} className={[styles.range, className].filter(Boolean).join(' ')}
    style={{ '--range-position': fraction } as CSSProperties}>
    <span className={styles.track} aria-hidden="true"><span /></span>
    <span className={styles.thumb} aria-hidden="true" />
    <input ref={input} type="range" aria-label={label} aria-valuetext={valueText} min={min} max={max} step={step} value={value} disabled={disabled}
      onPointerDown={begin} onPointerMove={move} onPointerUp={event => finish(event, true)}
      onPointerCancel={event => finish(event)} onLostPointerCapture={event => finish(event)}
      onChange={event => {
        if (drag.current) return
        keyboardDraft.current = event.currentTarget.valueAsNumber
        onChange(keyboardDraft.current)
      }}
      onKeyUp={commitKeyboard} onBlur={commitKeyboard} />
  </span>
}
