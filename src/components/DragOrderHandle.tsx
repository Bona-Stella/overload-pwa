import type { ComponentProps } from 'react'
import styles from './DragOrder.module.css'

export function DragOrderHandle(props: ComponentProps<'button'>) {
  return <button {...props} className={styles.handle} type="button"><span aria-hidden="true">⠿</span></button>
}
