import type { ComponentPropsWithoutRef } from 'react'
import { useDelayedPending } from '../useDelayedPending.ts'
import styles from './ActionButton.module.css'

export type ActionAppearance = 'primary' | 'secondary' | 'danger-outline' | 'danger-primary' | 'contrast-outline' | 'warning' | 'recovery'
type ActionButtonProps = ComponentPropsWithoutRef<'button'> & {
  appearance?: ActionAppearance
  size?: 'regular' | 'modal' | 'small'
  loading?: boolean
  pending?: boolean
  loadingLabel?: string
  keepLabelDuringLoading?: boolean
}

export function ActionButton({
  appearance = 'secondary', size = 'regular', loading, pending, loadingLabel, keepLabelDuringLoading = false,
  disabled, type = 'button', className, children, ...props
}: ActionButtonProps) {
  const hasLoadingState = loading !== undefined || loadingLabel !== undefined
  const locked = (!!loading || !!pending) && !disabled
  const showSpinner = useDelayedPending(!!loading && !disabled)
  return <button
    {...props}
    type={type}
    className={className ? `${styles.button} ${className}` : styles.button}
    data-appearance={appearance}
    data-size={size}
    data-button-pending={locked || undefined}
    disabled={disabled || loading || pending}
    aria-busy={loading || pending || undefined}
  >
    <span className={styles.content} data-progress-hidden={showSpinner && !loadingLabel && !keepLabelDuringLoading || undefined} aria-hidden={showSpinner && !!loadingLabel || undefined}>{children}</span>
    {hasLoadingState && <span className={styles.content} data-progress-visible={showSpinner ? true : undefined} data-progress-with-label={keepLabelDuringLoading || undefined} aria-hidden={!showSpinner || !loadingLabel || undefined}>
      <span className={styles.spinner} data-button-spinner={showSpinner || undefined} aria-hidden="true" />
      {loadingLabel}
    </span>}
  </button>
}
