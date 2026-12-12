import styles from './DeloadMoon.module.css'

/** Original SVG alpha mask: only display size and color change; its path/stroke stay intact. */
export function DeloadMoon({ tone }: { tone?: 'deload' | 'normal' }) {
  return <span className={styles.moon} data-moon-tone={tone} role="img" aria-label="디로딩" />
}
