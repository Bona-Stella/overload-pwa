import { Icon } from '../../components/icons/Icon.tsx'
import { cardioEdit } from '../../components/icons/workout.tsx'
import type { ReactNode, Ref } from 'react'
import styles from './CardioFocus.module.css'

export function CardioValueRow({ label, value, editLabel, valueDescription, onEdit, expanded, controls, disabled, buttonRef }: {
  label: ReactNode; value: ReactNode; editLabel: string; onEdit?: () => void; expanded?: boolean; controls?: string
  disabled?: boolean; buttonRef?: Ref<HTMLButtonElement>; valueDescription?: string
}) {
  return <div className={styles.recordedTime}>
    <span>{label}</span>
    <strong>{value}</strong>
    <button ref={buttonRef} type="button" className={`quiet ${styles.editTime}`} aria-label={editLabel}
      aria-description={valueDescription} aria-expanded={expanded} aria-controls={controls} disabled={disabled} onClick={onEdit}>
      <Icon icon={cardioEdit} />
    </button>
  </div>
}

/** A measurement the app will offer after its official release. */
export function LaterCardioRow({ label }: { label: ReactNode }) {
  return <div className={`${styles.recordedTime} ${styles.laterRow}`}><span>{label}</span><span>정식 버전에서 제공</span></div>
}
