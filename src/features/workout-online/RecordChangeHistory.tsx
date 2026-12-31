import { Glyph } from '../../components/icons/Glyph.tsx'
import type { Session } from './types.ts'
import { formatDuration } from '../../components/duration.ts'
import { compactRecordTime, recordTime } from '../../components/record-time.ts'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Card } from '../../components/ui.tsx'
import styles from '../workout-flow/WorkoutRecordDetail.module.css'
import { distanceSourceLabel } from './cardio-measurement.ts'
import { changedFields, recordValues } from './record-changes.ts'
import type { RecordChange, RecordField, recordChangeGroups } from './record-changes.ts'

const captions: Record<RecordField, string> = {
  weight: '실제 중량', additional: '추가 중량', reps: '반복 횟수', time: '실제 활동 시간',
  distance: '실제 거리', speed: '평균 속도', incline: '실제 경사도', bpm: '평균 심박수', distanceSource: '거리 출처',
}
const units: Record<RecordField, string> = { weight: 'kg', additional: 'kg', reps: '회', time: '', distance: ' km', speed: ' km/h', incline: '%', bpm: ' BPM', distanceSource: '' }

function formatValue(field: RecordField, value: string | number | null) {
  if (field === 'distanceSource') return distanceSourceLabel(value === 'MANUAL' || value === 'CALCULATED' ? value : null)
  if (value === null) return '미입력'
  return field === 'time' ? formatDuration(Number(value)) : value + units[field]
}

function ChangeDetails({ event, name, semantics }: { event: RecordChange; name: (id: string) => string; semantics: Session['loadSemanticsByExercise'] }) {
  const source = event.changeKind === 'DELETED' ? event.before : event.after
  const record = source ?? event.before
  const exercise = record?.sessionExerciseId ?? record?.sessionActivityId
  const assisted = typeof exercise === 'string' && semantics?.[exercise] === 'ASSISTANCE'
  const values = recordValues(event.recordKind, source)
  const changed = changedFields(event)
  const ordinal = typeof record?.ordinal === 'number' ? ' · ' + String(record.ordinal).padStart(2, '0') + '세트' : ''
  const deleted = event.changeKind === 'DELETED'
  const weight = values.weight != null ? (assisted ? '보조 중량 ' : '') + formatValue('weight', values.weight)
    : values.additional != null ? '추가 ' + formatValue('additional', values.additional) : record?.loadType === 'BODYWEIGHT' ? '맨몸' : null
  const performance = event.recordKind === 'SET'
    ? [weight, values.reps != null ? formatValue('reps', values.reps) : null].filter(Boolean).join(' × ')
    : (['time', 'distance', 'speed', 'incline', 'bpm', 'distanceSource'] as const).flatMap(field =>
      values[field] == null ? [] : [formatValue(field, values[field])]).join(' · ')
  return <div className={styles.changeDetails}>
    {typeof exercise === 'string' && <h4>{name(exercise)}{ordinal}</h4>}
    {event.changeKind === 'CORRECTED'
      ? changed.length > 0 && <dl>{changed.map(({ field, previous, current }) => <div key={field}>
        <dt>{assisted && field === 'weight' ? '실제 보조 중량' : captions[field]}</dt>
        <dd><span className="muted">{formatValue(field, previous)}</span> <span aria-hidden="true"><Glyph name="forward" /></span> <strong className={styles.changedValue}>{formatValue(field, current)}</strong></dd>
      </div>)}</dl>
      : <div className={styles.changeAction}>
        {deleted ? <del>{performance || (record?.status === 'SKIPPED' ? '건너뜀' : '')}</del> : <span>{performance}</span>}
        <span className={deleted ? styles.changeDeleted : styles.changeRecovered}>{deleted ? '수행 삭제' : '수행 복구'}</span>
      </div>}
  </div>
}

export function RecordChangeHistory({ groups, timeZone, name, semantics }: { groups: ReturnType<typeof recordChangeGroups>; timeZone: string; name: (id: string) => string; semantics?: Session['loadSemanticsByExercise'] }) {
  if (!groups.length) return null
  return <Card className={styles.history}>
    <div className={styles.historyHeading}><h2>기록 변경 이력</h2><span>{groups.length}건</span></div>
    {groups.map(({ id, entries, recordedAt }) => <details key={id}>
      <summary>
        <time dateTime={recordedAt}>{compactRecordTime(recordTime(recordedAt, timeZone, '')).replaceAll('/', '.')}</time>
        <FeedbackIcon name="chevron" size={16}/>
      </summary>
      {entries.map(event => <ChangeDetails key={event.id} event={event} name={name} semantics={semantics}/>)}
    </details>)}
  </Card>
}
