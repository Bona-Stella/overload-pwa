import { Icon } from './icons/Icon.tsx'
import { restCoffee } from './icons/routine.tsx'
import styles from './AchievementIcon.module.css'

// Official user-supplied weight badge; keep both source assets unchanged.
const weight = new URL('../../docs/product/assets/exercise-icons/Overload_Weight_Badge_OnePlate.svg', import.meta.url).href
const running = new URL('../../docs/product/assets/exercise-icons/running.png', import.meta.url).href
export function AchievementIcon({ kind }: { kind: 'weight' | 'cardio' | 'rest' }) {
  if (kind === 'rest') return <span className={styles.rest} data-rest-icon aria-hidden="true"><Icon icon={restCoffee} /></span>
  return <img src={kind === 'weight' ? weight : running} width="18" height="18" alt="" aria-hidden="true" />
}
