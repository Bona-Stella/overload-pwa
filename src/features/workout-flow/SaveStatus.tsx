import type { ReactNode } from 'react'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { accountIcons } from '../../components/icons/account.tsx'
import type { SaveLocation, SaveMessage } from '../workout-local/save-status.ts'
import styles from './SaveStatus.module.css'

const locations = {
  saved: { text: '저장됨', icon: 'check', tone: 'done' },
  saving: { text: '저장 중', icon: 'syncing', tone: 'progress' },
  recovering: { text: '동기화 중', icon: 'syncing', tone: 'progress' },
  queued: { text: '전송 대기', icon: 'offline', tone: 'progress' },
  unsent: { text: '전송 전', icon: 'info', tone: 'idle' },
  readonly: { text: '읽기 전용', icon: 'info', tone: 'idle' },
  disconnected: { text: '연결 안 됨', icon: 'offline', tone: 'warning' },
  other: { text: '다른 기기에서 기록 중', icon: 'info', tone: 'warning' },
  approval: { text: '중량 확인 필요', icon: 'warning', tone: 'warning' },
  check: { text: '확인 필요', icon: 'critical', tone: 'danger' },
  failed: { text: '저장 실패', icon: 'error', tone: 'danger' },
} as const

function LocationRow({ icon, name, status }: { icon: ReactNode; name: string; status: SaveLocation }) {
  const { text, icon: mark, tone } = locations[status]
  return <div><dt>{icon}{name}</dt>
    <dd data-tone={tone}><FeedbackIcon name={mark} size={15} spinning={status === 'saving' || status === 'recovering'} />{text}</dd></div>
}

export function SaveLocations({ device, server }: { device: SaveLocation; server: SaveLocation }) {
  return <dl className={styles.locations}>
    <LocationRow icon={<Icon icon={accountIcons.phone} size={18} />} name="이 기기" status={device} />
    <LocationRow icon={<FeedbackIcon name="cloud" />} name="서버" status={server} />
  </dl>
}

export function SaveNote({ title, reason, error }: SaveMessage) {
  return <div className={styles.note} role={error ? 'alert' : undefined}><strong>{title}</strong>{reason && <p>{reason}</p>}</div>
}

/** One quiet line below a form or a status. */
export function FootNote({ children }: { children: ReactNode }) {
  return <p className={styles.footNote}><FeedbackIcon name="info" size={14} />{children}</p>
}
