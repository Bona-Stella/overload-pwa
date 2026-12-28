import { useState } from 'react'
import { NumberWheel } from '../../components/NumberWheel.tsx'
import numeric from '../../components/NumberWheel.module.css'
import segmented from '../../components/common-ui/SegmentedControl.module.css'
import { Button, Help } from '../../components/ui.tsx'
import { averageBpmEnabled } from './average-bpm.ts'
import { CardioNumberField } from './CardioNumberField.tsx'
import { CardioTimeField } from './CardioTimeField.tsx'
import { LaterCardioRow } from '../workout-flow/CardioValueRow.tsx'
import { DisclosureSummary } from '../../components/common-ui/DisclosureSummary.tsx'
import { adjustCardioWheel, adjustPaceWheel, cardioCadenceUnit, cardioGoalRangeBounds, cardioPaceSeconds, cardioEntryValue, cardioResistanceValue, cardioWheelValue, parseGoalRange, missingCardioTime, paceDirectValue, paceFromSeconds, paceLabel, supportsCardioMotion, supportsCardioResistance } from './cardio-draft.ts'
import type { CardioDraft } from './cardio-draft.ts'
import { decimalDraft } from './validation.ts'
import styles from './CardioFields.module.css'

export function CardioPlanFields({ value, onChange }: {
  value: CardioDraft; onChange: (value: CardioDraft) => void
}) {
  const [expanded, setExpanded] = useState(Boolean(value.intensity || value.incline || value.resistance
    || value.cadence.min || value.cadence.max))
  const [unitError, setUnitError] = useState('')
  const patch = (changes: Partial<CardioDraft>) => onChange({ ...value, ...changes })
  const motion = supportsCardioMotion(value.kind)
  const seconds = value.seconds

  function changeUnit(mode: CardioDraft['intensityMode']) {
    try {
      const number = value.intensity.trim() ? Number(decimalDraft(value.intensity)) : null
      const converted = number === null ? null : Math.round(60 / number * 1e6) / 1e6
      if (converted !== null) cardioWheelValue(String(converted), mode === 'SPEED' ? 'speed' : 'pace')
      patch({ intensityMode: mode, intensity: converted === null ? '' : String(converted) })
      setUnitError('')
    } catch { setUnitError('현재 강도를 새 단위로 바꿀 수 없어요. 값을 확인해 주세요.') }
  }

  return <div className={`${styles.fields} ${styles.planFields}`}>
    <CardioTimeField label="목표 시간" wheelLabel="목표 시간" seconds={seconds} initial={!Number(seconds)} onChange={seconds => patch({ seconds })} />
    {motion && <CardioNumberField field="distance" label="목표 거리" value={value.distance} onChange={distance => patch({ distance })} />}
    {!Number(seconds) && <small className={styles.note}>{missingCardioTime}</small>}
    <details className={styles.extra} open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
      <DisclosureSummary>추가 목표 설정</DisclosureSummary>
      {expanded && <div className={styles.fields}>
        {motion && <div className={`${segmented.segment} ${styles.intensity}`} role="group" aria-label="강도 단위">
          <Button aria-pressed={value.intensityMode === 'SPEED'} onClick={() => { if (value.intensityMode !== 'SPEED') changeUnit('SPEED') }}>속도 (km/h)</Button>
          <Button aria-pressed={value.intensityMode === 'PACE'} onClick={() => { if (value.intensityMode !== 'PACE') changeUnit('PACE') }}>페이스 (분/km)</Button>
        </div>}
        <div className={styles.tiles}>
          {motion && (value.intensityMode === 'PACE'
            ? <PaceGoal value={value.intensity} onChange={intensity => { setUnitError(''); patch({ intensity }) }} />
            : <CardioNumberField field="speed" label="목표 속도" value={value.intensity} onChange={intensity => { setUnitError(''); patch({ intensity }) }} />)}
          {value.kind === 'TREADMILL' && <CardioNumberField field="incline" label="목표 경사도" value={value.incline} onChange={incline => patch({ incline })} />}
          {supportsCardioResistance(value) && <ResistanceGoal value={value.resistance} onChange={resistance => patch({ resistance })} />}
        </div>
        {unitError && <small className={styles.note} role="status">{unitError}</small>}
        {motion && <CadenceGoal unit={cardioCadenceUnit(value.kind)} value={value.cadence} onChange={cadence => patch({ cadence })} />}
        <LaterCardioRow label={<span className={styles.goalTitle}>목표 심박수{!averageBpmEnabled && <Help label="목표 심박수 도움말" inline>
          정식 버전 출시 전까지는 개인정보 보호를 위해 심박수 관련 기능을 비활성화하고 있어요.
        </Help>}</span>} />
      </div>}
    </details>
  </div>
}

function PaceGoal({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const seconds = cardioPaceSeconds(value)
  const seed = seconds ? Math.max(60, Math.round(seconds / 5) * 5) : 0
  return <div className={numeric.tile}>
    <span>목표 페이스 · 선택</span>
    <NumberWheel tile label="목표 페이스 (분/km)" value={value} unit="분/km" hideSteps showEmptyUnit valueState={value ? 'confirmed' : 'empty'}
      displayValue={paceLabel(seconds)} start="0" wheelSeed={String(seed)}
      formatOption={choice => paceLabel(Number(choice))} adjust={adjustPaceWheel} validateSelection={paceFromSeconds}
      inputMode="text" directHint="분:초 또는 소수 분을 입력해 주세요. 공란으로 두면 목표가 해제돼요."
      validate={paceDirectValue} onChange={onChange} />
  </div>
}

function ResistanceGoal({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const seed = cardioResistanceValue(value || '0')
  const validate = (next: string) => next.trim() === value ? value : cardioEntryValue(next, 'resistance')
  return <div className={numeric.tile}>
    <span>목표 저항 · 선택</span>
    <NumberWheel tile label="목표 저항" unit="" value={value} hideSteps showEmptyUnit valueState={value ? 'confirmed' : 'empty'}
      displayValue={seed} start="0" wheelSeed={seed} inputMode="decimal" validate={validate}
      validateSelection={next => next === '0' ? '' : validate(next)}
      adjust={(current, direction) => adjustCardioWheel(current, direction, 'resistance')} onChange={onChange} />
  </div>
}

function CadenceGoal({ unit, value, onChange }: { unit: string; value: CardioDraft['cadence']; onChange: (range: CardioDraft['cadence']) => void }) {
  const { min, max } = cardioGoalRangeBounds.cadence
  const adjust = (current: string, direction: -1 | 1) => {
    const number = Number(current)
    const next = number === 0 && direction === 1 ? min : number === min && direction === -1 ? 0 : number + direction
    return next >= 0 && next <= max ? String(next) : null
  }
  return <div className={styles.rangeRow} role="group" aria-label="목표 케이던스 범위">
    <span>목표 케이던스 · 선택</span>
    <div className={styles.rangeFields}>
      {(['min', 'max'] as const).map(bound => {
        const edge = bound === 'min' ? '최소' : '최대'
        const validate = (next: string) => String(parseGoalRange('cadence', { ...value, [bound]: next })?.[bound] ?? '')
        return <NumberWheel key={bound} label={edge + ' 케이던스'} value={value[bound]} unit={unit}
          start="0" hideSteps showEmptyUnit valueState={value[bound] ? 'confirmed' : 'empty'} adjust={adjust}
          validateSelection={next => next === '0' ? '' : validate(next)}
          validate={validate} onChange={next => onChange({ ...value, [bound]: next })} />
      })}
      <span className={styles.rangeSeparator} aria-hidden="true">~</span>
      <small aria-hidden="true">{unit}</small>
    </div>
  </div>
}
