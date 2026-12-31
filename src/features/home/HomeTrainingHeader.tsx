import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { Button } from '../../components/ui.tsx'
import { StatusDot } from '../../components/common-ui/StatusIndicator.tsx'
import type { HomeAnalysis, HomeProtection } from '../deload/api.ts'
import { DeloadGauge } from '../deload/DeloadGauge.tsx'
import { deloadProgress, deloadStatusLabel, weeksLabel } from '../deload/presentation.ts'
import styles from './Home.module.css'

export function HomeTrainingHeader({ analysis, analysisPending, protection, day, generalView = false, onOpen, onToggle, onReturn, opening, pending }: {
  analysis?: HomeAnalysis; analysisPending?: boolean; protection?: HomeProtection; day?: number; generalView?: boolean
  onOpen?: () => void; onToggle?: () => void; onReturn?: () => void; opening?: boolean; pending?: boolean
}) {
  const gauge = analysis?.enabled && !protection
    ? deloadProgress(analysis) : null
  const statusLabel = protection ? protection === 'COMPLETED' ? '디로딩 완료'
    : '디로딩' + (day ? ' · ' + day + '일차' : '')
    : null
  const waitingForZone = analysis?.calculationStatus === 'AWAITING_TIME_ZONE'
  const gaugeLabel = analysis?.calculationStatus === 'INITIAL' && gauge?.label && !analysis.displayWeeks
    ? `누적 ${weeksLabel(analysis.epochInitialWeeks)}주`
    : gauge?.label ?? (waitingForZone ? null : gauge && analysis ? deloadStatusLabel[analysis.calculationStatus] : null)
  const analysisRunning = analysis?.enabled && analysis.calculationStatus !== 'PAUSED'
    && analysis.calculationStatus !== 'AWAITING_TIME_ZONE' && analysis.calculationStatus !== 'DISABLED'
  const recommended = !protection && gauge && analysis?.recommendationReady
  const label = [statusLabel, gaugeLabel].filter(Boolean).join(' · ')
  const track = gauge ?? (!analysis && analysisPending && !protection ? { fill: 0 } : null)
  const content = <>
    <span><DeloadMoon tone={protection || analysisRunning && gauge?.aboveHalf ? 'deload' : 'normal'} /></span>
    {label && <b>{label}</b>}
    {recommended && <small className={styles.trainingRecommended}>추천</small>}
    {track && <DeloadGauge {...track} />}
  </>
  return <div className={track ? styles.trainingGauge : styles.trainingEntry} data-training-protection={protection}>
    {onOpen ? <Button variant="quiet" className={styles.trainingButton} loading={opening} pending={pending}
      aria-label={'디로딩 상세' + (label ? ' · ' + label : analysis?.enabled === false ? ' · 분석 꺼짐' : '') + (recommended ? ' · 추천' : '')}
      onClick={onOpen}>{content}</Button> : <span className={styles.trainingButton}>{content}</span>}
    {onToggle && <Button compact className={styles.trainingToggle} data-theme-toggle aria-pressed={generalView} pending={pending || opening} onClick={onToggle}>
      <StatusDot kind={generalView ? 'deload' : 'neutral'} />보기 전환
    </Button>}
    {onReturn && <Button compact pending={pending || opening} onClick={onReturn}>일반 복귀</Button>}
  </div>
}
