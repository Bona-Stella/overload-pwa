import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { copyText } from '../../components/common-ui/clipboard.ts'
import { successFeedbackDuration } from '../../components/common-ui/Toast.tsx'
import { feedbackIcons } from '../../components/icons/feedback.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { Button } from '../../components/ui.tsx'
import { supportAddressLink, supportRecipient } from './support-email.ts'
import settings from '../settings/SettingsMain.module.css'
import styles from './Support.module.css'

const supportEmail = supportRecipient(import.meta.env?.VITE_SUPPORT_EMAIL)

function useAddressCopy(address: string | undefined) {
  const [state, setState] = useState<'copied' | 'manual'>()
  useEffect(() => {
    if (state !== 'copied') return
    const timer = setTimeout(() => setState(undefined), successFeedbackDuration)
    return () => clearTimeout(timer)
  }, [state])
  return { state, copy: async () => { if (address) setState(await copyText(address) ? 'copied' : 'manual') } }
}
type AddressCopy = ReturnType<typeof useAddressCopy>

function AddressLink({ address }: { address: string }) {
  return <a className={styles.addressLink} href={supportAddressLink(address)} draggable={false}>{address}</a>
}
function CopyButton({ state, copy }: AddressCopy) {
  return <Button className={styles.copyButton} variant="quiet" shape="control"
    aria-label={state === 'copied' ? '이메일 주소 복사됨' : '이메일 주소 복사'} data-copied={state === 'copied' || undefined}
    onClick={() => void copy()}>
    <span className={`${settings.iconBox} ${styles.copyFace}`}>
      <Icon icon={state === 'copied' ? feedbackIcons.check : settingsIcons.copy} />
    </span>
  </Button>
}
function CopyStatus({ state }: AddressCopy) {
  return <p className={state === 'manual' ? `muted small ${styles.copyHint}` : 'sr-only'} role="status">
    {state === 'copied' ? '이메일 주소를 복사했어요.' : state === 'manual' ? '위 이메일 주소를 직접 선택해 복사해 주세요.' : ''}
  </p>
}

/** `children` places the address and its copy button in the surrounding layout. */
export function SupportAddress({ children }: { children: (address: ReactNode, copyButton: ReactNode) => ReactNode }) {
  const copy = useAddressCopy(supportEmail)
  if (!supportEmail) return children('고객지원 이메일을 준비 중이에요.', null)
  return <>{children(<AddressLink address={supportEmail} />, <CopyButton {...copy} />)}<CopyStatus {...copy} /></>
}

export function SupportAddressLine() {
  if (!supportEmail) return null
  return <SupportAddress>{(address, copyButton) => <div className={styles.addressLine}>{address}{copyButton}</div>}</SupportAddress>
}
