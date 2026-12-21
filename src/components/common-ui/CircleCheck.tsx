import { Glyph } from '../icons/Glyph.tsx'
import type { ReactNode } from 'react'
import { Button } from '../ui.tsx'
import styles from './CircleCheck.module.css'

export function CircleCheckMark({ checked, animated }: { checked: boolean; animated?: boolean }) {
  return <span className={styles.mark} data-checked={checked || undefined} data-animated={animated || undefined} aria-hidden="true">
    {animated ? <span><Glyph name="check" /></span> : checked ? <Glyph name="check" /> : ''}
  </span>
}

export function CircleCheck({ label, checked, disabled, pending, onClick, onCheckedChange, children, className, animated }: {
  label: string
  checked: boolean
  disabled?: boolean
  pending?: boolean
  onClick?: () => void
  onCheckedChange?: (checked: boolean) => void
  children?: ReactNode
  className?: string
  animated?: boolean
}) {
  const mark = <CircleCheckMark checked={checked} animated={animated} />

  if (onCheckedChange) {
    return <label className={`${styles.control} ${styles.choice} ${className ?? ''}`} data-done={checked || undefined}>
      <input type="checkbox" aria-label={label} checked={checked} disabled={disabled || pending} data-button-pending={pending && !disabled || undefined}
        onChange={event => onCheckedChange(event.target.checked)} />
      {mark}
      {children}
    </label>
  }

  return <Button shape="control" variant="quiet" className={styles.control} aria-label={label}
    disabled={disabled} pending={pending} data-done={checked || undefined} onClick={onClick}>{mark}</Button>
}
