import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { Button } from '../../components/ui.tsx'
import type { Fraction, HomeAnalysis, HomeProtection } from '../deload/api.ts'
import { analysisWeeks, weeksLabel } from '../deload/presentation.ts'
import styles from './Home.module.css'

function gaugeColor(weeks: Fraction, threshold: Fraction) {
  const n = BigInt(weeks.numerator), d = BigInt(weeks.denominator)
  if (n * BigInt(threshold.denominator) >= BigInt(threshold.numerator) * d) return '#C96763'
  if (n > 6n * d) return '#D98D55'
  if (n > 4n * d) return '#D6BC65'
  return 'var(--normal-accent)'
}
export function HomeTrainingHeader({ analysis, protection, day, generalView = false, onOpen, onToggle, opening, pending }: {
  analysis?: HomeAnalysis; protection?: HomeProtection; day?: number; generalView?: boolean
  onOpen?: () => void; onToggle?: () => void; opening?: boolean; pending?: boolean
}) {
  const weeks = analysisWeeks(analysis)
  const threshold = analysis?.recommendationThreshold
  const gauge = analysis?.enabled && threshold && !protection
  const fill = weeks && threshold ? BigInt(weeks.numerator) * BigInt(threshold.denominator) * 100n /
    (BigInt(weeks.denominator) * BigInt(threshold.numerator)) : 0n
  const label = protection ? protection === 'COMPLETED' ? '디로딩 완료 당일'
    : '디로딩 진행 중' + (day ? ' · ' + day + '일차' : '')
    : gauge ? weeks ? weeksLabel(weeks) + '/' + weeksLabel(threshold) + '주' : '누적 미확정' : null
  const recommended = gauge && analysis.recommendationReady
  const content = <>
    <span className={protection ? styles.activeMoon : undefined}><DeloadMoon /></span>
    {label && <b>{label}</b>}
    {recommended && <small className={styles.trainingRecommended}>추천</small>}
    {gauge && <span className={styles.gaugeTrack} aria-hidden="true">
      <i style={{ width: Math.min(100, Number(fill)) + '%', backgroundColor: weeks ? gaugeColor(weeks, threshold) : undefined }} />
    </span>}
  </>
  return <div className={gauge ? styles.trainingGauge : styles.trainingEntry}>
    {onOpen ? <Button variant="quiet" className={styles.trainingButton} loading={opening} pending={pending}
      aria-label={'디로딩 상세' + (label ? ' · ' + label : analysis?.enabled === false ? ' · 분석 꺼짐' : '') + (recommended ? ' · 추천' : '')}
      onClick={onOpen}>{content}</Button> : <span className={styles.trainingButton}>{content}</span>}
    {onToggle && <Button compact pending={pending || opening} onClick={onToggle}>{generalView ? '디로딩 복귀' : '일반 보기'}</Button>}
  </div>
}
