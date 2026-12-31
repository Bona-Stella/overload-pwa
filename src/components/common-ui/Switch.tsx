import type { ComponentPropsWithRef } from 'react'
import { Button } from '../ui.tsx'
import styles from './Switch.module.css'

/** The ON/OFF mark on its own, for a larger control that already acts as the switch. */
export function SwitchMark({ on }: { on: boolean }) {
  return <span className={styles.mark} data-on={on || undefined} aria-hidden="true"><span /><b>{on ? 'ON' : 'OFF'}</b></span>
}

export function Switch({ checked, className = '', ...props }: Omit<ComponentPropsWithRef<typeof Button>, 'children' | 'variant' | 'shape' | 'role' | 'aria-checked'> & { checked: boolean }) {
  return <Button {...props} variant="quiet" shape="control" role="switch" aria-checked={checked} className={`${styles.switch} ${className}`}><SwitchMark on={checked} /></Button>
}
