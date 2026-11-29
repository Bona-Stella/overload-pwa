import styles from './ProgressText.module.css'

export function ProgressText({ label }: { label: string }) {
  return <span>{label}<span className={styles.dots} aria-hidden="true">.<span>.</span><span>.</span></span></span>
}
