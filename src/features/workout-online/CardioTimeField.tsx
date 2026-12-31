import { useId, useRef, useState } from 'react'
import { DurationWheel } from '../../components/DurationWheel.tsx'
import { Button } from '../../components/ui.tsx'
import { numericStateDescription } from '../../components/wheel-options.ts'
import { formatDuration } from '../../components/duration.ts'
import { CardioValueRow } from '../workout-flow/CardioValueRow.tsx'
import { automaticCardioMs } from './validation.ts'
import styles from './CardioFields.module.css'

export function CardioTimeField({ label, seconds, onChange, wheelLabel, disabled, modified, initial, automatic, applyOnChange }: {
  label: string; seconds: string; onChange: (seconds: string) => void
  wheelLabel?: string; disabled?: boolean; modified?: boolean; initial?: boolean
  automatic?: { timerMs: number; adjusted: boolean; onRestore: (activeMs: number) => void }; applyOnChange?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const editor = useId()
  const expanded = !disabled && draft !== null
  const status = initial ? 'initial' : modified ? 'modified' : 'confirmed'
  const displayed = formatDuration(Number(seconds) * 1000)
  const restoreMs = automatic ? automaticCardioMs(automatic.timerMs) : null
  const close = () => { setDraft(null); button.current?.focus() }
  return <div className={styles.goalTime}>
    <CardioValueRow label={label + ' · 필수'} value={<span data-numeric-value={status}>{displayed}</span>}
      valueDescription={`${displayed} ${numericStateDescription[status]}`}
      editLabel={label + (applyOnChange ? ' 편집' : ' 수정')} expanded={expanded} controls={expanded ? editor : undefined} buttonRef={button}
      disabled={disabled} onEdit={() => { if (expanded) close(); else setDraft(seconds || '0') }} />
    {expanded && <div id={editor} className={styles.goalTime}>
      <DurationWheel label={wheelLabel} seconds={applyOnChange ? seconds : draft} onChange={applyOnChange ? onChange : setDraft}
        valueState={initial && draft === '0' ? 'initial' : 'confirmed'} />
      {automatic && <div className={styles.automaticTime}>
        <small>자동으로 잰 시간 {formatDuration(automatic.timerMs)}</small>
        {automatic.adjusted && <Button variant="quiet" disabled={restoreMs === null} onClick={() => {
          if (restoreMs === null) return
          automatic.onRestore(restoreMs)
          if (applyOnChange) button.current?.focus()
          else close()
        }}>자동 기록으로 복원</Button>}
        {automatic.adjusted && restoreMs === null && <small>되돌릴 활동 시간은 1초~24시간이어야 해요.</small>}
      </div>}
      {!applyOnChange && <div className={styles.timeActions}>
        <Button onClick={close}>시간 수정 취소</Button>
        <Button variant="primary" onClick={() => { if (draft !== (seconds || '0') || Number(draft) > 0) onChange(draft); close() }}>시간 적용</Button>
      </div>}
    </div>}
  </div>
}
