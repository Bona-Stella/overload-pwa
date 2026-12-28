import styles from './ValueRows.module.css'

/** Name and value pairs inside a card or a dialog. */
export function ValueRows({ rows }: { rows: { id: string; label: string; value: string }[] }) {
  return <ul className={styles.rows}>{rows.map(row => <li key={row.id}><span>{row.label}</span> <strong>{row.value}</strong></li>)}</ul>
}

/** What each weekday changes to. */
export function DayChangeRows({ rows }: { rows: { id: string; day: string; before: string; after: string }[] }) {
  return <ul className={`${styles.rows} ${styles.days}`}>{rows.map(row => <li key={row.id}>
    <b>{row.day[0]}<i className="sr-only">{row.day.slice(1)}</i></b><span>{row.before}</span> <strong>→ {row.after}</strong>
  </li>)}</ul>
}
