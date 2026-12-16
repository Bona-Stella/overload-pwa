import styles from './UnreadDot.module.css'

export function UnreadDot() {
  return <><span className={styles.dot} aria-hidden="true" /><span className="sr-only">미확인 공지</span></>
}
