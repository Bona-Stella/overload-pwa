import { useState } from 'react'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { useDelayedPending } from '../../components/useDelayedPending.ts'
import type { WorkoutSaveStatus } from '../workout-local/save-status.ts'
import styles from './WorkoutFlow.module.css'

const labels = {
  saved: { text: '저장 완료', icon: 'check' },
  saving: { text: '저장 중', icon: 'syncing' },
  waiting: { text: '전송 대기', icon: 'offline' },
  recovering: { text: '동기화 중', icon: 'syncing' },
  check: { text: '저장 확인 필요', icon: 'critical' },
  failed: { text: '저장 실패', icon: 'error' },
  readonly: { text: '읽기 전용', icon: 'info' },
} as const

export function WorkoutSaveLabel({ status, syncing = false, expanded = false, onDetails }: { status: WorkoutSaveStatus; syncing?: boolean; expanded?: boolean; onDetails?: () => void }) {
  const [showSaving, setShowSaving] = useState(false)
  const settled = useDelayedPending(status === 'saved' && showSaving)
  if (status !== 'saved' && showSaving !== (status === 'saving')) setShowSaving(status === 'saving')
  if (settled && showSaving) setShowSaving(false)

  const displayed = status === 'saved' && showSaving ? 'saving' : status
  const label = labels[displayed]
  const text = label.text
  return <>
    <small className={styles.saveLabel} data-workout-save-status={displayed}>
      <FeedbackIcon name={label.icon} size={10} spinning={status === 'recovering' || status === 'saving' && syncing} />{text}
    </small>
    <span className="sr-only" role="status">{status !== 'saving' && status !== 'saved' ? text : ''}</span>
    {onDetails && <button type="button" className={styles.saveDetails} aria-label={`${text} · 데이터 상태 확인`}
      aria-expanded={expanded} onClick={onDetails} />}
  </>
}
