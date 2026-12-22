import ui from '../../components/ui.module.css'

export function OtpInput({ id, code, onChange, disabled, fieldClass = '', inputClass = '' }: {
  id: string; code: string; onChange: (value: string) => void; disabled: boolean; fieldClass?: string; inputClass?: string
}) {
  return <label className={ui.field + ' ' + fieldClass} htmlFor={id}>6자리 인증코드
    <input className={ui.input + ' ' + inputClass} id={id} type="text" inputMode="numeric"
      autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} enterKeyHint="done" placeholder="000000"
      value={code} disabled={disabled} aria-describedby={id + '-hint auth-feedback'}
      onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))} />
  </label>
}
