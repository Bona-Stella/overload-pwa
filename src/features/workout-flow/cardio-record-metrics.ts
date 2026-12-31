import { averageBpmEnabled } from "../workout-online/average-bpm.ts"
import { compactDuration } from '../../components/duration.ts'
import { supportsCardioMotion } from '../workout-online/cardio-draft.ts'
import { cardioMotionValue, cardioRecordedValue } from '../workout-online/cardio-measurement.ts'
import type { RecordField } from '../workout-online/record-changes.ts'
import type { CardioPlan } from '../workout-online/types.ts'
import type { ActualCardio } from './types.ts'

export type CardioRecordMetric = {
  label: string
  value: string | number | null
  unit?: string
  modified?: boolean
}

export function cardioRecordMetrics(result: ActualCardio, kind?: CardioPlan['kind'], corrected?: ReadonlySet<RecordField>) {
  const { measurement, distanceKm, averageBpm } = result
  const speed = measurement?.actualSpeedKmh
  const incline = measurement?.actualInclinePercent
  const metrics: CardioRecordMetric[] = [
    { label: '실제 활동 시간', value: compactDuration(result.activeMs), modified: corrected?.has('time') },
  ]
  if (kind !== undefined && supportsCardioMotion(kind)) {
    metrics.push(
      { label: '실제 거리', value: distanceKm === null ? null : cardioRecordedValue(distanceKm), unit: 'km',
        modified: measurement?.distanceSource !== 'CALCULATED' && corrected?.has('distance') },
      { label: '평균 속도', value: speed == null ? null : cardioMotionValue(speed), unit: 'km/h', modified: corrected?.has('speed') },
    )
  }
  if (averageBpmEnabled) metrics.push({ label: '평균 심박수', value: averageBpm, unit: 'BPM', modified: corrected?.has('bpm') })
  if (kind === 'TREADMILL') {
    metrics.push({ label: '실제 경사도', value: incline == null ? null : cardioMotionValue(incline), unit: '%', modified: corrected?.has('incline') })
  }
  return metrics
}
