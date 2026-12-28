import type { ReactNode } from 'react'
import styles from './DotList.module.css'

/** Short points inside a notice or release note. */
export function DotList({ items }: { items: ReactNode[] }) {
  return <ul className={styles.list}>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
}
