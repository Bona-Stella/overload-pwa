import { averageBpmEnabled } from "./average-bpm.ts"
import type { ReactNode } from 'react'
import { CardioNumberField } from './CardioNumberField.tsx'
import { LaterCardioRow } from '../workout-flow/CardioValueRow.tsx'
import { NumberWheel } from '../../components/NumberWheel.tsx'
import numeric from '../../components/NumberWheel.module.css'
import { actualAverageBpm, averageBpmBounds, calculatedSpeed, cardioMeasurementDraft, displayedCardioDistance, editCardioSpeed } from './cardio-measurement.ts'
import type { CardioMeasurementDraft } from './cardio-measurement.ts'
import type { ActualCardio } from '../workout-flow/types.ts'
import styles from './CardioFields.module.css'

export function CardioActualFields({ time, draft, bpm, bpmConfirmed, initial, activeMs, motion, incline, original, autoEstimate = false, disabled, onChange, onBpm }: {
  time?: ReactNode; draft: CardioMeasurementDraft; bpm: string; activeMs: number; motion: boolean; incline: boolean
  bpmConfirmed?: boolean; initial?: { distance?: string; speed?: string; bpm?: string }
  original?: ActualCardio; autoEstimate?: boolean; disabled?: boolean
  onChange?: (value: Partial<CardioMeasurementDraft>) => void; onBpm?: (bpm: string) => void
}) {
  const savedCalculation = draft.distanceSource === 'derived' && activeMs === original?.activeMs
    && draft.speed === original.measurement?.actualSpeedKmh
  const realDistance = savedCalculation ? original.distanceKm ?? '' : displayedCardioDistance(draft, activeMs, autoEstimate)
  const provisionalDistance = !!realDistance && !draft.distance && !savedCalculation
  const calculated = !original && motion && !draft.speed && draft.speedSource !== 'manual' ? calculatedSpeed(realDistance, activeMs) : ''
  const distanceCandidate = (!realDistance && draft.distanceSource !== 'manual' && initial?.distance) || ''
  const speedCandidate = (!draft.speed && draft.speedSource !== 'manual' && (calculated || initial?.speed)) || ''
  const bpmCandidate = (!bpm && !bpmConfirmed && initial?.bpm) || ''
  const distance = realDistance || distanceCandidate
  const speed = draft.speed || speedCandidate
  const shownBpm = bpm || bpmCandidate
  // A value entered while recording is the record itself; only a saved record can be modified.
  const distanceModified = !!original && draft.distanceSource === 'manual' && draft.distance === realDistance && draft.distance !== (original.distanceKm ?? '')
  const speedModified = !!original && draft.speed !== (original.measurement?.actualSpeedKmh ?? '')
  const bpmModified = !!original && bpm !== (original.averageBpm == null ? '' : String(original.averageBpm))

  const inclineValue = draft.incline ?? ''
  const inclineModified = !!original && inclineValue !== (original.measurement?.actualInclinePercent ?? '')

  return <div className={`${styles.fields} ${styles.planFields}`}>
    {time}
    {motion && <CardioNumberField field="distance" label="실제 거리" value={distance} actual
      valueState={distanceCandidate || provisionalDistance && !original ? 'initial' : distanceModified ? 'modified' : distance ? 'confirmed' : 'empty'}
      onChange={!disabled && onChange ? next => {
        const canRestoreSource = original?.measurement?.distanceSource !== 'CALCULATED' ||
          displayedCardioDistance({ ...draft, distanceSource: 'derived' }, activeMs, true) === next
        if (original && canRestoreSource && (next || !realDistance) && next === (original.distanceKm ?? '')) {
          const saved = cardioMeasurementDraft(original)
          onChange({ distance: saved.distance, distanceSource: saved.distanceSource })
        } else if (next !== realDistance || distanceCandidate || !next) {
          onChange({ distance: next, distanceSource: 'manual' })
        }
      } : undefined} />}
    <div className={styles.tiles}>
      {motion && <CardioNumberField field="speed" label="실제 평균 속도" actual value={speed}
        valueState={speedCandidate ? 'initial' : speedModified ? 'modified' : speed ? 'confirmed' : 'empty'}
        onChange={!disabled && onChange ? next => {
          const edit = editCardioSpeed(draft, next)
          onChange(original && next === (original.measurement?.actualSpeedKmh ?? '') ? { ...edit, speedSource: undefined } : edit)
        } : undefined} />}
      {incline && <CardioNumberField field="incline" label="실제 경사도" value={inclineValue} actual
        valueState={inclineModified ? 'modified' : inclineValue ? 'confirmed' : 'empty'}
        onChange={!disabled && onChange ? incline => onChange({ incline }) : undefined} />}
      {averageBpmEnabled && <div className={numeric.tile}>
        <span>평균 심박수 · 선택</span>
        <NumberWheel tile label="평균 심박수 (BPM)" value={shownBpm} unit="BPM" start={String(averageBpmBounds.min)} hideSteps showEmptyUnit
          displayValue={shownBpm || '—'} valueState={bpmCandidate ? 'initial' : bpmModified ? 'modified' : shownBpm ? 'confirmed' : 'empty'}
          preview={disabled || !onBpm} disabled={disabled || !onBpm}
          wheelSeed={String(Math.min(averageBpmBounds.max, Math.max(averageBpmBounds.min, Number(shownBpm) || 0)))}
          adjust={(current, direction) => {
            const next = Number(current) + direction
            return next >= averageBpmBounds.min && next <= averageBpmBounds.max ? String(next) : null
          }} validate={next => String(actualAverageBpm(next) ?? '')} onChange={next => onBpm?.(next)} />
      </div>}
    </div>
    {!averageBpmEnabled && <LaterCardioRow label="평균 심박수" />}
    {calculated && <small className={styles.note}>평균 속도는 거리와 시간으로 자동 계산해요.</small>}
  </div>
}
