import { Icon } from '../icons/Icon.tsx'
import { feedbackIcons } from '../icons/feedback.tsx'
import styles from './FeedbackIcon.module.css'

export function FeedbackIcon({ name, size = 18, spinning = false, strokeWidth = 1.8 }: { name: keyof typeof feedbackIcons; size?: number; spinning?: boolean; strokeWidth?: number }) {
  return <Icon icon={feedbackIcons[name]} size={size} strokeWidth={strokeWidth} data-feedback-icon={name} className={name === 'syncing' && spinning ? styles.spinning : undefined} />
}
