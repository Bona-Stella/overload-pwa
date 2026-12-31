import { useEffect, useRef, useState } from 'react'
import { FeedbackIcon } from './FeedbackIcon.tsx'
import { NoticeButton } from './NoticeButton.tsx'
import { Toast } from './Toast.tsx'
import { useReadErrorToast } from './useReadErrorToast.ts'
import { useDelayedPending } from '../useDelayedPending.ts'
import { useRetryDelay } from '../useRetryDelay.ts'
import styles from './ContentFeedback.module.css'

export function RefreshButton({ onRefresh, appearance = 'refresh', loading = false, disabled = false, locked = false, className, failure, retryAt }: {
  onRefresh: () => void; appearance?: 'refresh' | 'retry'; loading?: boolean; disabled?: boolean; locked?: boolean; className?: string; failure?: string | null; retryAt?: number
}) {
  const guard = useRef(false)
  const frame = useRef<number>(0)
  const [attempt, setAttempt] = useState<'idle' | 'requested' | 'loading' | 'settled'>('idle')
  if (loading && attempt === 'requested') setAttempt('loading')
  if (!loading && attempt === 'loading') setAttempt('settled')
  const pending = loading || attempt === 'requested'
  const showProgress = useDelayedPending(pending)
  const feedback = useReadErrorToast(!pending && attempt === 'settled' ? failure : null)
  const waiting = useRetryDelay(retryAt)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const retry = appearance === 'retry'
  const refresh = () => {
    if (pending || disabled || locked || waiting || guard.current) return
    guard.current = true
    setAttempt('requested')
    onRefresh()
    frame.current = requestAnimationFrame(() => {
      guard.current = false
      setAttempt(value => value === 'requested' ? 'idle' : value)
    })
  }
  return <>
    {retry ? <NoticeButton className={className} data-refresh data-toast-clear data-appearance="retry" icon={!waiting} loading={pending} pending={locked}
      disabled={disabled || waiting} onClick={refresh}>{waiting ? '잠시 후 가능' : '다시 시도'}</NoticeButton>
      : <button type="button" className={`${styles.refresh} quiet ${className ?? ''}`} data-refresh data-appearance="refresh"
        disabled={pending || disabled || locked || waiting} data-button-pending={pending || (locked && !disabled) || undefined} aria-busy={pending || undefined}
        onClick={refresh}><span className={styles.refreshIcon}><FeedbackIcon name="syncing" size={18} spinning={showProgress} /></span><span>새로고침</span></button>}
    <span className="sr-only" role="status">{pending ? retry ? '다시 불러오는 중' : '새로고침 중' : ''}</span>
    {waiting && !retry && <span className="muted small">안내된 대기 시간이 지나면 다시 확인할 수 있어요.</span>}
    {failure && <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="var(--tabs-height, 56px)" />}
  </>
}
