import type { RoutineTag as Tag } from '../../features/home/tags.ts'
import styles from './RoutineTag.module.css'

export function RoutineTag({ tag, uniform = false }: { tag: Tag; uniform?: boolean }) {
  return <span className={styles.tag} data-uniform-width={uniform || undefined}>{uniform ? <span>{tag}</span> : tag}</span>
}
