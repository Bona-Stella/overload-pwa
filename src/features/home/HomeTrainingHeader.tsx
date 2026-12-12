import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { Button } from '../../components/ui.tsx'
import { StatusDot } from '../../components/common-ui/StatusIndicator.tsx'
import type { HomeAnalysis, HomeProtection } from '../deload/api.ts'
import { DeloadGauge } from '../deload/DeloadGauge.tsx'
import { deloadProgress } from '../deload/presentation.ts'
import styles from './Home.module.css'

export function HomeTrainingHeader({ analysis, protection, day, generalView = false, onOpen, onToggle, onReturn, opening, pending }: {
  analysis?: HomeAnalysis; protection?: HomeProtection; day?: number; generalView?: boolean
  onOpen?: () => void; onToggle?: () => void; onReturn?: () => void; opening?: boolean; pending?: boolean
}) {
  const gauge = analysis?.enabled && !protection
    ? deloadProgress(analysis) : null
  const statusLabel = protection ? protection === 'COMPLETED' ? '디로딩 완료'
    : '디로딩' + (day ? ' · ' + day + '일차' : '')
    : null
  const gaugeLabel = gauge ? gauge.label ?? '누적 미확정' : null
  const analysisRunning = analysis?.enabled && analysis.calculationStatus !== 'PAUSED'
    && analysis.calculationStatus !== 'AWAITING_TIME_ZONE' && analysis.calculationStatus !== 'DISABLED'
  const recommended = !protection && gauge && analysis?.recommendationReady
  const label = [statusLabel, gaugeLabel].filter(Boolean).join(' · ')
  const content = <>
    <span><DeloadMoon tone={protection || analysisRunning && gauge?.aboveHalf ? 'deload' : 'normal'} /></span>
    {label && <b>{label}</b>}
    {recommended && <small className={styles.trainingRecommended}>추천</small>}
    {gauge && <DeloadGauge {...gauge} />}
  </>
  return <div className={gauge ? styles.trainingGauge : styles.trainingEntry} data-training-protection={protection}>
    {onOpen ? <Button variant="quiet" className={styles.trainingButton} loading={opening} pending={pending}
      aria-label={'디로딩 상세' + (label ? ' · ' + label : analysis?.enabled === false ? ' · 분석 꺼짐' : '') + (recommended ? ' · 추천' : '')}
      onClick={onOpen}>{content}</Button> : <span className={styles.trainingButton}>{content}</span>}
    {onToggle && <Button compact className={styles.trainingToggle} aria-pressed={generalView} pending={pending || opening} onClick={onToggle}>
      <StatusDot kind={generalView ? 'deload' : 'neutral'} />보기 전환
    </Button>}
    {onReturn && <Button compact pending={pending || opening} onClick={onReturn}>일반 복귀</Button>}
  </div>
}
