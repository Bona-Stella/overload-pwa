import type { ComponentProps } from 'react'
import { Glyph } from '../icons/Glyph.tsx'
import { ConnectedDropdown } from './ConnectedDropdown.tsx'
import optionText from './RoutineOptionText.module.css'
import styles from './ConnectedDropdown.module.css'

export type DropdownOption = {
  id: string
  name: string
  description?: string
  starred?: boolean
  disabled?: boolean
}

export function SelectDropdown({ label, options, value, currentLabel, onChange, disabled, variant = 'value', className, onOpen, placeholder, selected, allowReselect, popover, footerAction }: {
  label: string
  options: DropdownOption[]
  value?: string
  currentLabel?: string
  onChange: (value: string) => void
  disabled?: boolean
  variant?: 'value' | 'filter' | 'scope'
  className?: string
  onOpen?: () => void
  placeholder?: string
  selected?: boolean
  allowReselect?: boolean
  popover?: boolean
  footerAction?: ComponentProps<typeof ConnectedDropdown>['footerAction']
}) {
  const current = options.find(option => option.id === value)
  return <ConnectedDropdown label={label} starred={current?.starred} value={current?.name ?? currentLabel ?? placeholder ?? label} disabled={disabled}
    variant={variant} selectedValue={value} className={className} onOpen={onOpen} selected={selected} popover={popover} footerAction={footerAction}>
    {close => <div className={styles.scroll} data-dropdown-scroll role="listbox" aria-label={label}>
      {options.map(option => <button key={option.id} type="button" role="option" className={styles.item} data-dropdown-item
        data-value={option.id} aria-selected={value === option.id} data-description={!!option.description || undefined} disabled={option.disabled}
        onClick={() => { close(); if (option.id !== value || allowReselect) onChange(option.id) }}>
        {option.description ? <><strong className={optionText.title}>{option.name}</strong><small className={optionText.description}>{option.description}</small></> : option.starred ? <span><Glyph name="star" /> {option.name}</span> : option.name}
      </button>)}
      {!options.length && <p className={styles.empty} role="status">선택할 항목이 없어요.</p>}
    </div>}
  </ConnectedDropdown>
}

export function DropdownField({ className, caption, ...props }: ComponentProps<typeof SelectDropdown> & { caption?: string }) {
  return <div className={[styles.field, className].filter(Boolean).join(' ')}>
    <span>{caption ?? props.label}</span>
    <SelectDropdown {...props} />
  </div>
}

