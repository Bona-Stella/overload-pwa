import { CardioNumberField } from './CardioNumberField.tsx'
import { NumberWheel } from '../../components/NumberWheel.tsx'
import numeric from '../../components/NumberWheel.module.css'
import { actualAverageBpm, averageBpmBounds, calculatedDistance, calculatedSpeed, editCardioSpeed } from './cardio-measurement.ts'
import type { CardioMeasurementDraft } from './cardio-measurement.ts'
import styles from './CardioFields.module.css'

export function CardioActualFields({ draft, bpm, activeMs, motion, incline, onChange, onBpm, recordCorrection = false }: {
  draft: CardioMeasurementDraft; bpm: string; activeMs: number; motion: boolean; incline: boolean; recordCorrection?: boolean
  onChange?: (value: Partial<CardioMeasurementDraft>) => void; onBpm?: (bpm: string) => void
}) {
  const calculated = !recordCorrection && motion && !draft.speed && draft.speedSource !== 'manual' ? calculatedSpeed(draft.distance, activeMs) : ''
  const tag = !draft.distance.trim() ? undefined : draft.distanceSource === 'estimated' || draft.distanceSource === 'derived'
    ? '추정' : draft.distanceSource === 'manual' ? '수정' : undefined
  const distance = recordCorrection && draft.distanceSource === 'derived' ? '' : draft.distance
  let derivedDistance: string | null = null
  if (recordCorrection && motion && !distance.trim() && draft.speed.trim()) {
    try { derivedDistance = calculatedDistance(draft.speed, activeMs) } catch { /* Correction validation reports the invalid draft. */ }
  }
  return <div className={styles.fields}>
    {motion && <>
      <CardioNumberField label="실제 거리 (km)" value={distance} tag={recordCorrection ? undefined : tag} placeholder={derivedDistance === null ? undefined : derivedDistance}
        onChange={onChange && (distance => onChange({ distance, distanceSource: 'manual' }))} />
      <CardioNumberField label="실제 평균 속도 (km/h)" value={draft.speed || calculated}
        onChange={onChange && (speed => onChange(recordCorrection ? { speed, speedSource: 'manual' } : editCardioSpeed(draft, speed, activeMs)))} />
    </>}
    <div className={numeric.field}>
      <span>평균 심박수</span>
      <NumberWheel label="평균 심박수 (BPM)" value={bpm} unit="BPM" start={String(averageBpmBounds.min)} hideSteps describeBlank
        displayValue={bpm || '0'} preview={!onBpm} wheelSeed={String(Math.min(averageBpmBounds.max, Math.max(averageBpmBounds.min, Number(bpm) || 0)))}
        adjust={(current, direction) => {
          const next = Number(current) + direction
          return next >= averageBpmBounds.min && next <= averageBpmBounds.max ? String(next) : null
        }} validate={next => String(actualAverageBpm(next) ?? '')} onChange={next => onBpm?.(next)} />
    </div>
    {recordCorrection && incline && <CardioNumberField label="실제 경사도 (%)" value="" placeholder="저장 미지원"/>}
    {derivedDistance !== null && <small className={styles.note}>직접 입력한 거리가 없으면 실제 속도와 활동 시간으로 거리를 계산합니다.</small>}
    {!recordCorrection && incline && <small className={styles.note}>실제 경사도는 현재 저장할 수 없습니다.</small>}
    {motion && draft.distanceSource === 'estimated' && <small className={styles.note}>목표 거리에서 가져온 추정값입니다. 거리를 직접 입력하면 기록에 저장할 수 있습니다.</small>}
    {calculated && <small className={styles.note}>자동 계산한 평균 속도는 확인용으로 표시됩니다.</small>}
    {!recordCorrection && motion && draft.speedSource === 'manual' && draft.speed.trim() && !draft.distance.trim() &&
      <small className={styles.note}>평균 속도를 저장하려면 실제 거리를 입력해 주세요.</small>}
  </div>
}
