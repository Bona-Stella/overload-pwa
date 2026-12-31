import { Glyph } from '../../components/icons/Glyph.tsx'
import type { RecordChartPoint } from './RecordChart.tsx'

export function RecordGauge({ data, unit, label, maximum, guide }: {
  data: RecordChartPoint[]; unit: string; label: string; maximum?: number; guide?: number
}) {
  // Keep the track visible at zero and avoid a resize observer for each row.
  return <div className="record-chart record-chart-compact" role="img" aria-label={label} data-chart-kind="horizontal">
    {data.map(point => {
      const max = Math.max(1, maximum ?? Number(point.value ?? 0))
      const percent = (value: number) => Math.max(0, Math.min(100, value / max * 100))
      return <div key={point.id} className="record-gauge" data-guide={guide !== undefined || undefined}
        title={point.label + ' · ' + (point.value === null ? '확인 불가' : point.value + unit)}>
        <div className="record-gauge-track">
          {guide !== undefined && <span className="record-gauge-range" style={{ left: percent(guide) + '%' }} />}
          <i className="record-gauge-fill" style={{ width: percent(Number(point.value ?? 0)) + '%' }} />
        </div>
        {guide !== undefined && <span aria-hidden="true" className="record-gauge-guide" style={{ left: percent(guide) + '%' }}><Glyph name="guide" /></span>}
      </div>
    })}
    <ul className="sr-only" aria-label={label + ' 수치'}>{data.map(point => <li key={point.id}>
      {point.label}: {point.value === null ? '확인 불가' : point.value + unit}{guide !== undefined ? ' · 권장 시작점 ' + guide + unit : ''}
    </li>)}</ul>
  </div>
}
