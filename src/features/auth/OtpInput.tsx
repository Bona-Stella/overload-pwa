import ui from '../../components/ui.module.css'
import { Button } from '../../components/ui.tsx'
import { durationLabel } from '../../components/duration.ts'
import { Icon } from '../../components/icons/Icon.tsx'
import { recordIcons } from '../../components/icons/record.tsx'
import styles from './AuthControls.module.css'

export function OtpInput({ id, code, onChange, disabled }: {
  id: string; code: string; onChange: (value: string) => void; disabled: boolean
}) {
  return <label className={ui.field + ' ' + styles.codeField} htmlFor={id}>6자리 인증코드
    <input className={ui.input + ' ' + styles.code} id={id} type="text" inputMode="numeric"
      autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} enterKeyHint="done" placeholder="000000"
      value={code} disabled={disabled} aria-describedby={id + '-hint auth-feedback'}
      onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))} />
  </label>
}

export function OtpTiming({ id, remaining, verificationUnavailable = false, label = '남은 시간' }: {
  id: string; remaining: number; verificationUnavailable?: boolean; label?: string
}) {
  const time = String(Math.floor(remaining / 60)).padStart(2, '0') + ':' + String(remaining % 60).padStart(2, '0')
  return <div id={id} className={styles.timing}>
    <span className={styles.remaining} data-expired={remaining === 0 || undefined}>
      <Icon icon={recordIcons.clock} size={14} />
      {verificationUnavailable ? '새 코드 요청 필요' : remaining > 0 ? <>{label} <strong>{time}</strong></> : '코드가 만료됐어요'}
    </span>
    <span>최대 5회 입력</span>
  </div>
}

export function OtpResend({ seconds, pending, localCode = false, onRequest }: {
  seconds: number; pending: boolean; localCode?: boolean; onRequest: () => void
}) {
  return <div className={styles.resend} role="group" aria-label="인증코드 재전송">
    {seconds > 0 ? <span aria-live="off">{durationLabel(seconds * 1000)} 후 재전송 가능</span> :
      <Button variant="quiet" shape="control" pending={pending} onClick={onRequest}>
        {localCode ? '코드 다시 요청' : '인증코드 재전송'}
      </Button>}
  </div>
}
