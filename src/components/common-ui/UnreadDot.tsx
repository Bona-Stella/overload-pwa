import styles from './UnreadDot.module.css'

export function UnreadDot({ label = '미확인 공지' }: { label?: string }) {
  return <><span className={styles.dot} aria-hidden="true" /><span className="sr-only">{label}</span></>
}
