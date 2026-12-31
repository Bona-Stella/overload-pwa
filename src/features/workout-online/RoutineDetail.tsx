import { Icon } from '../../components/icons/Icon.tsx'
import { chevronRight, routineDelete } from '../../components/icons/common.tsx'
import { useExerciseDetails } from '../../components/search-detail-context.ts'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { removeRetention } from '../../components/icons/routine.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { RoutineTag } from '../../components/common-ui/RoutineTag.tsx'
import type { ReactNode } from 'react'
import { Button, Card } from '../../components/ui.tsx'
import { activeCardio, activeWeights, dateInZone } from '../home/model.ts'
import { cardioDescription, exerciseDescription } from './catalog-label.ts'
import { CardioGoalRows } from './CardioGoalRows.tsx'
import { CombinationMemo } from './CombinationMemo.tsx'
import { LOAD_LABELS } from './equipment.ts'
import { routinePresetEntries } from './preset-schedule.ts'
import type { SchedulePreset } from './preset-schedule.ts'
import { dayNames } from './routine-schedule.ts'
import type { CardioActivity, Manufacturer, Routine, StandardExercise } from './types.ts'
import styles from './RoutineDetail.module.css'
import commonUi from '../../components/ui.module.css'

type Metric = { label: string; value: string | number | null; unit?: string; highlighted?: boolean }

export function Metrics({ values, className }: { values: Metric[]; className?: string }) {
  return <dl className={className ? `${styles.metrics} ${className}` : styles.metrics} style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }}>
    {values.map(({ label, value, unit, highlighted }) => <div key={label}>
      <dt>{label}</dt>
      <dd data-highlighted={highlighted || undefined} data-missing={value == null || undefined}>{value ?? '—'}{value != null && unit && <> <small>{unit}</small></>}</dd>
    </div>)}
  </dl>
}

export function ExerciseHeading({ index, name, as: Heading = 'h3' }: { index: number; name: string; as?: 'h3' | 'h4' }) {
  return <Heading className={styles.exerciseHeading}>
    <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span>
    <span className={styles.truncate} title={name}>{name}</span>
  </Heading>
}

function RoutineExerciseHeading({ index, name, exerciseId }: { index: number; name: string; exerciseId?: string }) {
  const open = useExerciseDetails()
  return <div className={styles.exerciseTitleRow}>
    <ExerciseHeading index={index} name={name} />
    {exerciseId && open && <Button type="button" variant="quiet" shape="control" className={`${commonUi.detailAction} ${styles.exerciseDetailAction}`}
      aria-label={`${name} 상세보기`} onClick={event => open({ exerciseId, name }, event.currentTarget, 'routine')}>
      상세보기<Icon icon={chevronRight} />
    </Button>}
  </div>
}

type RoutineScheduleEntry = { id: string; name: string; number: string; days: number[] }

export function RoutineDetail({ routine, exercises, activities, manufacturers, presets, scheduleEntries, scheduleLoading, timeZone, managementBlocked, managementPending = false, deleting, memoActive = true, memosPrepared = false, onBack, backLabel = '루틴 목록으로', onEdit, onDelete, onDuplicate, retention, retry, showSchedule = true, temporary = false }: {
  routine: Routine; exercises: StandardExercise[]; activities: CardioActivity[]; manufacturers: Manufacturer[]; presets?: SchedulePreset[]
  scheduleLoading?: boolean; timeZone?: string; managementBlocked: boolean; managementPending?: boolean; memoActive?: boolean; memosPrepared?: boolean
  onBack: () => void; backLabel?: string; onEdit?: () => void; onDelete?: () => void; onDuplicate?: () => void; deleting?: boolean; retry?: ReactNode; showSchedule?: boolean
  retention?: { retained: boolean; toggle: () => void };
  temporary?: boolean; scheduleEntries?: RoutineScheduleEntry[]
}) {
  const weights = activeWeights(routine)
  const cardio = activeCardio(routine)
  const entries = scheduleEntries ?? (presets && routinePresetEntries(presets, routine.id, temporary)
    .map(({ preset, number, days }) => ({ id: preset.id, name: preset.name, number, days })))
  const created = routine.createdAt ? new Date(routine.createdAt) : null
  const editAction = onEdit && <Button compact className={styles.edit} disabled={managementBlocked && !managementPending}
    pending={managementPending} onClick={onEdit}>편집</Button>
  const deleteAction = onDelete && <Button variant="danger" className={styles.delete}
    disabled={managementBlocked && !deleting && !managementPending} pending={managementPending} loading={deleting} onClick={onDelete}>
    <Icon icon={routineDelete} size={16} />
    루틴 삭제
  </Button>
  const retentionAction = retention && <Button variant={retention.retained ? 'neutral' : 'secondary'} className={styles.retention}
    data-retained={retention.retained || undefined} disabled={managementBlocked && !managementPending}
    pending={managementPending} onClick={retention.toggle}>
    <span className={styles.retentionIcon}><Icon icon={settingsIcons.folder} size={16} />
      {retention.retained && <Icon icon={removeRetention} className={styles.retentionCross} />}
    </span>
    {retention.retained ? '보관 취소' : '보관'}
  </Button>
  const duplicateAction = onDuplicate && <Button variant="secondary" className={styles.duplicate}
    disabled={managementBlocked && !managementPending} pending={managementPending} onClick={onDuplicate}>
    <Icon icon={settingsIcons.copy} size={16} />
    루틴 복제
  </Button>
  const besideDelete = retentionAction ?? duplicateAction
  return <section className={styles.detail} aria-label="루틴 상세">
    <RecordSubpageHeader title="루틴 상세" onBack={onBack} backLabel={backLabel} action={editAction} />
    <Card hero className={styles.summary}>
      <div className={styles.identity}>
        <div className={styles.routineTitle}>
          {routine.tag && <RoutineTag tag={routine.tag} />}
          <h2 title={routine.name}>{routine.name}</h2>
        </div>
        {created && Number.isFinite(created.getTime()) && <p className={styles.date}>
          생성 · <time dateTime={routine.createdAt!}>{dateInZone(created, timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone).replaceAll('-', '.')}</time>
        </p>}
      </div>
      <Metrics values={[
        { label: '웨이트', value: weights.length, unit: '종목' },
        { label: '총 본세트', value: weights.reduce((sum, placement) => sum + placement.setCount, 0), unit: '세트' },
        { label: '유산소', value: cardio.length, unit: '종목' },
      ]} />
    </Card>
    <section className={styles.group} aria-label="WEIGHT">
      <div className={styles.groupHeading}><h2>WEIGHT</h2><span>총 {weights.length}종목</span></div>
      {!weights.length && <p className={styles.empty}>등록된 웨이트 종목 없음</p>}
      {weights.map((placement, index) => {
        const definition = exercises.find(exercise => exercise.id === placement.standardExerciseId)
        const muscle = definition ? exerciseDescription(definition) : '부위·근육 미분류'
        const manufacturer = placement.manufacturerId && (manufacturers.find(item => item.id === placement.manufacturerId)?.name ?? '현재 목록에 없는 제조사')
        const equipment = [placement.loadType && LOAD_LABELS[placement.loadType], manufacturer].filter(Boolean).join(' · ')
        return <Card key={placement.id} className={styles.exercise} aria-label={`웨이트 ${index + 1}`}>
          <RoutineExerciseHeading index={index} name={placement.exerciseName} exerciseId={placement.standardExerciseId} />
          <div className={styles.metadata}>
            <span title={muscle}>{muscle}</span>
            {equipment && <span title={equipment}>{equipment}</span>}
          </div>
          <Metrics values={[
            { label: (temporary ? '목표' : '승인') + (placement.loadSemantics === 'ASSISTANCE' ? ' 보조 중량' : ' 중량'),
              value: temporary ? placement.initialWeightKg : placement.approvedWeightKg, unit: 'kg' },
            { label: '본세트', value: placement.setCount },
            { label: '최소 반복', value: placement.minReps },
            { label: '최대 반복', value: placement.maxReps },
          ]} />
          <CombinationMemo exerciseId={placement.standardExerciseId} equipment={placement} active={memoActive} prepared={memosPrepared} readOnly className={styles.memo} />
        </Card>
      })}
    </section>
    <section className={styles.group} aria-label="CARDIO">
      <div className={styles.groupHeading}><h2>CARDIO</h2><span>총 {cardio.length}종목</span></div>
      {!cardio.length && <p className={styles.empty}>등록된 유산소 계획 없음</p>}
      {cardio.map(({ id, plan }, index) => {
        const description = cardioDescription(plan, activities)
        return <Card key={id} className={styles.exercise} aria-label={`유산소 ${index + 1}`}>
          <RoutineExerciseHeading index={index} name={plan.name} exerciseId={plan.standardExerciseId} />
          <div className={styles.metadata}><span title={description}>{description}</span></div>
          <CardioGoalRows plan={plan} className={styles.cardioGoals} />
        </Card>
      })}
    </section>
    {showSchedule && <section className={styles.group} aria-label="주간 일정 배정">
      <div className={styles.groupHeading}><h2>WEEKLY SCHEDULE</h2>{entries && <span>총 {entries.length}개 일정</span>}</div>
      {entries?.length ? <Card className={styles.schedule}>
        <ol>{entries.map(({ id, name, number, days }) => <li key={id}>
          <span className={styles.number}>{number}</span>
          <span className={styles.truncate} title={name}>{name}</span>
          <span className={styles.weekdays} aria-label="배정 요일">
            {days.toSorted((a, b) => a - b).map(day => <span key={day}>{dayNames[day - 1]}</span>)}
          </span>
        </li>)}</ol>
      </Card> : <p className={styles.empty} aria-busy={!entries && scheduleLoading}>{entries ? '배정된 주간 일정 없음' : scheduleLoading ? '' : '주간 일정을 확인하지 못했어요.'}</p>}
    </section>}
    {(retry || deleteAction || besideDelete) && <div className={styles.actions}>
      {retry}
      {deleteAction && besideDelete ? <div className={styles.actionPair}>{deleteAction}{besideDelete}</div>
        : deleteAction ?? besideDelete}
    </div>}
  </section>
}
