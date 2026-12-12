import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import styles from './DeloadAnalysisSettings.module.css'

type Gesture = { id: number; x: number; y: number; intent?: 'drag' | 'scroll' }

export function DeloadPolicyRange({ id, label, valueText, min, max, step, value, open, disabled, onChange, children }: {
  id: string; label: string; valueText?: string; min: number; max: number; step: number; value: number
  open: boolean; disabled: boolean; onChange: (value: number) => void; children: ReactNode
}) {
  const surface = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLSpanElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const gesture = useRef<Gesture | null>(null)

  useLayoutEffect(() => {
    if (open && !disabled) return
    const target = surface.current
    if (gesture.current && target?.hasPointerCapture(gesture.current.id)) target.releasePointerCapture(gesture.current.id)
    gesture.current = null
    target?.removeAttribute('data-dragging')
    target?.style.removeProperty('--range-drag-position')
  }, [open, disabled])

  function moveValue(event: PointerEvent<HTMLDivElement>, dragging = false) {
    const box = rail.current?.getBoundingClientRect()
    if (!box?.width) return
    const fraction = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width))
    if (dragging) {
      event.currentTarget.dataset.dragging = ''
      event.currentTarget.style.setProperty('--range-drag-position', fraction * 100 + '%')
    }
    onChange(min + Math.round(fraction * (max - min) / step) * step)
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!open || disabled || !event.isPrimary || event.button !== 0 || gesture.current) return
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
    if (event.pointerType === 'mouse') input.current?.focus({ preventScroll: true })
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.id !== event.pointerId) return
    if (!active.intent) {
      const x = Math.abs(event.clientX - active.x)
      const y = Math.abs(event.clientY - active.y)
      if (Math.max(x, y) < 4) return
      active.intent = event.pointerType !== 'mouse' && y > x ? 'scroll' : 'drag'
    }
    if (active.intent === 'drag') moveValue(event, true)
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.id !== event.pointerId) return
    if (event.type === 'pointerup' && active.intent !== 'scroll') {
      moveValue(event)
      input.current?.focus({ preventScroll: true })
    }
    gesture.current = null
    event.currentTarget.removeAttribute('data-dragging')
    event.currentTarget.style.removeProperty('--range-drag-position')
  }

  return <div id={id} className={styles.sliderPanel} data-open={open || undefined} inert={!open}>
    <div className={styles.slider}>
      <div ref={surface} className={styles.rangeSurface} data-disabled={disabled || undefined}
        style={{ '--range-position': (value - min) * 100 / (max - min) + '%' } as CSSProperties}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
        <span className={styles.rangeRail} ref={rail} aria-hidden="true">
          <span className={styles.rangeFill} /><span className={styles.rangeThumb} />
        </span>
        <input ref={input} type="range" aria-label={label} aria-valuetext={valueText}
          min={min} max={max} step={step} value={value} disabled={disabled || !open}
          onChange={event => onChange(event.currentTarget.valueAsNumber)} />
      </div>
      {children}
    </div>
  </div>
}
