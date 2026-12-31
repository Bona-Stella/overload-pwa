import { useId } from 'react'
import type { ReactNode } from 'react'
import { Dialog } from '../Dialog.tsx'
import type { DialogTone } from '../Dialog.tsx'
import { ActionButton } from './ActionButton.tsx'
import type { ActionAppearance } from './ActionButton.tsx'
import styles from './ActionDialog.module.css'

type ActionDialogProps = {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel: string
  onDismiss: () => void
  onDismissed?: () => void
  tone?: DialogTone
  actionAppearance?: ActionAppearance
  headerLabel?: ReactNode
  secondaryContent?: ReactNode
} & (
  | { kind: 'alert' }
  | {
    kind: 'confirm' | 'destructive'
    cancelLabel?: string
    onConfirm: () => void
    confirmDisabled?: boolean
    confirmPending?: boolean
  } & ({ pending?: never; pendingLabel?: never } | {
    pending: boolean
    /** Replaces the button text beside the progress mark. */
    pendingLabel: string
  })
)

export function ActionDialog(props: ActionDialogProps) {
  const descriptionId = useId()
  if (!props.open) return null
  const pending = props.kind !== 'alert' && props.pending
  const tone = props.tone ?? (props.kind === 'destructive' ? 'destructive' : 'info')
  const closesResult = props.kind === 'alert' && (tone === 'success' || tone === 'error')
  const appearance = props.actionAppearance ?? (closesResult ? 'contrast-outline' : props.kind === 'destructive' ? 'danger-primary' : 'primary')

  return <Dialog
    title={props.title}
    tone={tone}
    headerLabel={props.headerLabel}
    onClose={props.onDismiss}
    onDismissed={props.onDismissed}
    dismissBlocked={pending}
    className={styles.dialog}
    descriptionId={descriptionId}
  >
    <div id={descriptionId} data-dialog-description className={styles.description}>{props.description}</div>
    {props.secondaryContent}
    <div className={styles.actions} data-dialog-actions>
      {props.kind !== 'alert' && props.cancelLabel && <ActionButton size="modal" appearance="contrast-outline" disabled={pending}
        onClick={props.onDismiss}>{props.cancelLabel}</ActionButton>}
      <ActionButton
        size="modal"
        appearance={appearance}
        onClick={props.kind === 'alert' ? props.onDismiss : props.onConfirm}
        loading={props.kind === 'alert' ? undefined : props.pending}
        pending={props.kind === 'alert' ? undefined : props.confirmPending}
        disabled={props.kind === 'alert' ? undefined : props.confirmDisabled}
        loadingLabel={props.kind === 'alert' ? undefined : props.pendingLabel}
      >{props.confirmLabel}</ActionButton>
    </div>
  </Dialog>
}
