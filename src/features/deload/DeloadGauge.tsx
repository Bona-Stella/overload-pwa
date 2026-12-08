import styles from './Deload.module.css'

export function DeloadGauge({ fill, color }: { fill: number; color?: string }) {
  return <span className={styles.gaugeTrack} data-deload-gauge aria-hidden="true">
    <i style={{ width: fill + '%', backgroundColor: color }} />
  </span>
}
