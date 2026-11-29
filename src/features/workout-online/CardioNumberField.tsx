import styles from './CardioFields.module.css'
import ui from '../../components/ui.module.css'

export function CardioNumberField({ label, value, onChange, inputMode = 'decimal', tag, placeholder = '선택 입력' }: {
  label: string; value: string; onChange?: (value: string) => void; inputMode?: 'decimal' | 'numeric'; tag?: '추정' | '수정'; placeholder?: string
}) {
  const [, title, unit] = /^(.*) \(([^()]*)\)$/.exec(label) ?? []
  return <label className={styles.field}>
    <span className={styles.label}>{title ?? label}{tag && <small className={styles.tag} aria-hidden="true">{tag}</small>}</span>
    <span className={styles.value} data-unit={!!unit || undefined}>
      <input className={ui.input} aria-label={label} aria-description={tag} inputMode={inputMode} placeholder={placeholder} value={value} readOnly={!onChange}
        onChange={onChange && (event => onChange(event.target.value))} />
      {unit && <small aria-hidden="true">{unit}</small>}
    </span>
  </label>
}
