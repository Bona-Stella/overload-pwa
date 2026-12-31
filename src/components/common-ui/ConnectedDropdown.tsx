import { Glyph } from '../icons/Glyph.tsx'
import { Icon } from '../icons/Icon.tsx'
import { dropdownChevron } from '../icons/controls.tsx'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { placeDropdown, revealDropdownItem } from './dropdown-placement.ts'
import { Button } from '../ui.tsx'
import styles from './ConnectedDropdown.module.css'

type Props = {
  label: string
  value?: string
  vertical?: boolean
  starred?: boolean
  selectedValue?: string
  variant?: 'value' | 'filter' | 'content' | 'scope' | 'action'
  className?: string
  disabled?: boolean
  selected?: boolean
  popover?: boolean
  onOpen?: () => void
  footerAction?: {
    label: string
    icon?: ReactNode
    onClick: (trigger: HTMLButtonElement, close: () => void) => void
  }
  children: (close: () => void) => ReactNode
}

const openedEvent = 'overload-dropdown-open'

export function ConnectedDropdown({ label, value, vertical, starred, selectedValue, variant = 'content', className, disabled, selected, popover = false, onOpen, footerAction, children }: Props) {
  const id = useId()
  const triggerId = `${id}-trigger`
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const pressingInside = useRef(false)
  const [requested, setOpen] = useState(false)
  if (disabled && requested) setOpen(false)
  const open = requested && !disabled
  const hasFooterAction = !!footerAction
  const role = variant === 'action' ? 'menu' : variant === 'content' ? undefined : 'listbox'
  const connected = !popover && (variant === 'value' || variant === 'content')
  const close = () => {
    setOpen(false)
    document.getElementById(triggerId)?.focus({ preventScroll: true })
  }
  const options = () => [...(panel.current?.querySelectorAll<HTMLButtonElement>('[data-dropdown-item]:not(:disabled)') ?? [])]
    .filter(item => item.closest('[data-dropdown-panel]') === panel.current && (!popover || trigger.current?.ariaExpanded === 'true'))
  const focusOption = (item?: HTMLButtonElement) => {
    if (!item) return
    item.focus({ preventScroll: popover })
    const list = popover && item.closest<HTMLElement>('[data-dropdown-scroll]')
    if (list) revealDropdownItem(list, item)
  }
  const show = () => {
    trigger.current?.focus({ preventScroll: true })
    root.current?.dispatchEvent(new Event(openedEvent, { bubbles: true }))
    setOpen(true)
    onOpen?.()
  }

  useLayoutEffect(() => {
    const region = root.current, button = trigger.current, content = panel.current
    if (!open || !region || !button || !content) return
    const stop = placeDropdown(region, button, content, connected, variant === 'content', variant === 'action', popover, hasFooterAction)
    const dismiss = (event: Event) => {
      const inside = event.target instanceof Node && region.contains(event.target)
      if (event.type === 'pointerdown') pressingInside.current = inside
      if (!inside) setOpen(false)
    }
    const cancelPress = () => { pressingInside.current = false }
    const navigate = () => setOpen(false)
    const visibility = new ResizeObserver(() => {
      if (!button.getClientRects().length || button.matches(':disabled')) setOpen(false)
    })
    visibility.observe(region)
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('pointercancel', cancelPress, true)
    document.addEventListener(openedEvent, dismiss)
    window.addEventListener('popstate', navigate)
    return () => {
      stop()
      visibility.disconnect()
      cancelPress()
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('pointercancel', cancelPress, true)
      document.removeEventListener(openedEvent, dismiss)
      window.removeEventListener('popstate', navigate)
      delete region.dataset.placement
    }
  }, [open, connected, variant, popover, hasFooterAction])

  return <div ref={root} className={[styles.root, className].filter(Boolean).join(' ')} data-dropdown={variant} data-open={open} data-dropdown-popover={popover || undefined}
    onBlur={event => {
      // A touch can move focus before its click reaches the option. Outside pointerdown already dismisses.
      if (!pressingInside.current && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onClickCapture={() => { pressingInside.current = false }} onKeyDown={event => {
      pressingInside.current = false
      if (event.defaultPrevented || event.nativeEvent.isComposing) return
      if (open && event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close()
        return
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || trigger.current?.matches(':disabled')) return
      const fromTrigger = event.target === trigger.current
      const items = options()
      const focused = items.indexOf(document.activeElement as HTMLButtonElement)
      const active = fromTrigger && variant === 'scope' ? items.findIndex(item => item.ariaSelected === 'true') : focused
      if (!fromTrigger && active < 0) return
      event.preventDefault()
      event.stopPropagation()
      const last = event.key === 'End' || event.key === 'ArrowUp'
      if (!open) {
        show()
        requestAnimationFrame(() => { const items = options(); focusOption(items[last ? items.length - 1 : 0]) })
        return
      }
      const index = event.key === 'Home' ? 0 : event.key === 'End' || active < 0 && last ? items.length - 1
        : (active + (last ? -1 : 1) + items.length) % items.length
      focusOption(items[index])
    }}>
    <button id={triggerId} ref={trigger} type="button" className={styles.trigger} disabled={disabled} aria-expanded={open}
      aria-label={variant === 'action' || value === undefined || value === label ? label : `${label}: ${value}`}
      aria-haspopup={role} aria-pressed={selected} aria-controls={open ? id : undefined} data-dropdown-label={label} data-value={selectedValue} data-selected={selected}
      onClick={() => { if (open) close(); else show() }}>
      <span className={styles.surface}>
        {variant === 'action' ? <span aria-hidden="true"><Glyph name={vertical ? 'moreVertical' : 'more'} /></span> : <>
          <span className={styles.value} title={value}>{starred && <Glyph name="star" />}{value ?? label}</span>
          <Icon icon={dropdownChevron} className={styles.indicator} />
        </>}
      </span>
    </button>
    {(open || popover || variant === 'action') && <div id={id} ref={panel} className={styles.panel} data-dropdown-panel hidden={!open && !popover} inert={!open && !popover}
      aria-hidden={popover && !open || undefined}
      role={variant === 'action' ? 'menu' : variant === 'content' ? 'region' : undefined} aria-labelledby={triggerId}>
      {popover ? <div className={styles.popoverOptions} inert={!open}>{children(close)}</div> : children(close)}
      {footerAction && open && <div className={styles.footerAction}>
        <Button variant="quiet" onClick={() => { if (trigger.current) footerAction.onClick(trigger.current, close) }}>
          {footerAction.icon}{footerAction.label}
        </Button>
      </div>}
    </div>}
  </div>
}
