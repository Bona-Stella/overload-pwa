import { supportAddressLink, supportRecipient } from '../settings/support-email.ts'
import styles from './LoginScreens.module.css'

const demoSupport = supportRecipient(import.meta.env?.VITE_SUPPORT_EMAIL)

export function PublicDemoNotice({ id, compact = false }: { id: string; compact?: boolean }) {
  return <p id={id} className={compact ? styles.demoNoticeCompact : styles.eligibility}>
    {compact ? '공동 데모의 입력 내용은 다른 이용자에게 보일 수 있어요. 개인정보와 민감정보를 입력하지 마세요.' : '공동으로 이용하는 데모입니다. 입력한 내용은 다른 데모 이용자에게 보일 수 있으니 본인이나 타인의 개인정보와 민감정보를 입력하지 마세요.'}
    {demoSupport && <> 노출을 발견하면 <a href={supportAddressLink(demoSupport)}>고객지원 이메일</a>로 알려 주세요.</>}
  </p>
}
