import styles from './LoginScreens.module.css'

/** One sentence per line, so a short notice is not cut in the middle of a sentence. */
export function PublicDemoNotice({ id, compact = false }: { id: string; compact?: boolean }) {
  return <p id={id} className={`${compact ? styles.demoNoticeCompact : styles.eligibility} ${styles.lines}`}>
    {!compact && <span>미리 준비된 루틴과 운동 기록으로 OVERLOAD를 체험해 보세요.</span>}
    <span>{compact ? '예시 데이터는 조회만 되고, 운동은 저장되지 않아요.' : '예시 데이터는 조회만 할 수 있고, 체험한 운동은 저장되지 않아요.'}</span>
    <span>최대 2시간 이용할 수 있어요.</span>
  </p>
}
