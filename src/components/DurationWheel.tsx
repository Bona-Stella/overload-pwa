import { NumberWheel } from './NumberWheel.tsx'
import { durationParts, durationSeconds } from './duration.ts'
import type { NumericValueState } from './wheel-options.ts'

export function DurationWheel({ seconds, onChange, disabled, label = '실제 활동', valueState }: {
  seconds: string; onChange: (seconds: string) => void; disabled?: boolean; label?: string; valueState?: NumericValueState
}) {
  const parts = durationParts(seconds || '0')
  const actual = label === '실제 활동'
  return <div className="duration-wheels" role="group" aria-label={actual ? '실제 활동 시간' : label}>
    {([['hours', '시간'], ['minutes', '분'], ['seconds', '초']] as const).map(([key, unit]) => {
      const validate = (value: string) => {
        if (!/^\d+$/.test(value)) throw Error(unit + ' 범위를 확인해 주세요.')
        durationSeconds({ ...parts, [key]: value })
        return value
      }
      return <div key={key}><span>{unit}</span><NumberWheel label={actual ? label + ' ' + unit : `${label} (${key === 'hours' ? '시' : unit})`} value={seconds ? parts[key] : ''}
        inputMode="numeric" disabled={disabled} unit={unit} start="0" hideSteps validate={validate} valueState={valueState}
        adjust={(value, direction) => {
          try { return validate(String(Number(value) + direction)) } catch { return null }
        }}
        onChange={value => onChange(durationSeconds({ ...parts, [key]: value }))} /></div>
    })}
  </div>
}
