import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { navigateBack, useNavigationGuard } from '../../app/navigation.ts'
import { moveOrderItem, useDragOrder } from '../../components/useDragOrder.ts'
import { DragOrderHandle } from '../../components/DragOrderHandle.tsx'
import dragOrder from '../../components/DragOrder.module.css'
import { Button, Card } from '../../components/ui.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { InlineNotice } from '../../components/common-ui/ContentFeedback.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { dayNames } from './routine-schedule.ts'
import { presetLimit, presetNumber } from './preset-schedule.ts'
import { PresetNumberBadge } from './PresetControls.tsx'
import type { PresetSchedule, SchedulePreset } from './preset-schedule.ts'
import styles from './Presets.module.css'
import filterTags from '../../components/common-ui/FilterTags.module.css'

type Entry = Pick<SchedulePreset, 'id' | 'included'>
export function PresetOrderEditor({ schedule, busy, readOnly, locked = readOnly, readRetry, stale, routineName, onSave, onClose, onReload, navigationKey }: {
  schedule: PresetSchedule; busy: boolean; readOnly: boolean; stale: boolean
  locked?: boolean; readRetry?: ReactNode;
  routineName: (id: string) => string; onSave: (entries: Entry[]) => void | Promise<boolean>; onClose: () => void; onReload: () => void; navigationKey?: string
}) {
  const [draft, setDraft] = useState(() => schedule.presets.map(({ id, included }) => ({ id, included })))
  const sortingState = useDragOrder<boolean>(move)
  const { drag } = sortingState
  const [moveNotice, setMoveNotice] = useState('')
  const ordered = [...draft.filter(p => p.included), ...draft.filter(p => !p.included)]
  const changed = draft.some((p, index) => p.id !== schedule.presets[index].id || p.included !== schedule.presets[index].included)
  const tooFew = schedule.autoEnabled && draft.filter(p => p.included).length < 2
  const saved = useRef(false)
  const [confirm, confirmation] = useConfirmation()
  const canLeave = (duringTraversal = false) => saved.current || !changed || confirm({ title: '순환 설정 변경을 버릴까요?',
    description: <p>이미 저장한 일정 순서와 순환 대상은 유지돼요.</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal,
  })
  useNavigationGuard(() => !navigationKey || saved.current || !busy && canLeave(true), navigationKey)
  const leave = async (action: () => void) => { if (await canLeave()) action() }
  const close = () => {
    if (navigationKey) navigateBack(() => leave(onClose))
    else leave(onClose)
  }
  function move(group: boolean, id: string, targetId: string, handle: HTMLButtonElement) {
    const from = ordered.findIndex(entry => entry.id === id), to = ordered.findIndex(entry => entry.id === targetId)
    if (busy || locked || from < 0 || to < 0 || from === to || ordered[from].included !== group || ordered[to].included !== group) return
    setDraft(moveOrderItem(ordered, from, to))
    setMoveNotice(presetNumber(from) + '번 일정이 ' + presetNumber(to) + '번으로 이동했습니다.')
    requestAnimationFrame(() => handle.focus({ preventScroll: true }))
  }
  function changeGroup(entry: Entry) {
    const remaining = ordered.filter(p => p.id !== entry.id)
    const moved = { ...entry, included: !entry.included }
    setDraft([...remaining.filter(p => p.included), ...(moved.included ? [moved] : []),
      ...remaining.filter(p => !p.included), ...(!moved.included ? [moved] : [])])
  }
  return <section className={styles.orderEditor} aria-label="주간 일정 전체 편집">
    <RecordSubpageHeader title="주간 일정 전체 편집" onBack={close} backLabel="루틴으로" backDisabled={busy} action={<span className={styles.orderCount}>{draft.length} / {presetLimit}</span>} />
    <div className={styles.rotationExplanation}>
      <p>자동 순환은 여러 주간 일정을 한 주씩 번갈아 사용하는 기능이에요. 원하는 일정을 2개 이상 추가하고 자동 순환을 켜면, 현재 적용 중인 일정과 관계없이 <strong>항상 1번 일정부터 시작</strong>해요. 매주 월요일을 기준으로 다음 일정이 자동 적용되며, 마지막 일정이 끝나면 다시 1번으로 돌아가요.</p>
      <p className={styles.rotationExample}>이번 주 1번 → 다음 주 2번 → 그다음 주 3번 → 다시 1번</p>
    </div>
    <p className="sr-only" role="status">{moveNotice}</p>
    {[true, false].map(included => {
      const entries = ordered.filter(entry => entry.included === included)
      const sorting = drag?.group === included ? drag : null
      return <Card data-order-group data-sorting={!!sorting} key={String(included)}><h3>자동 순환 {included ? '포함' : '제외'} <small>{entries.length}개</small></h3>
        {!entries.length && <p className="muted">프리셋 없음</p>}
        {entries.map((entry, index) => {
          const preset = schedule.presets.find(p => p.id === entry.id)!
          const number = presetNumber(ordered.indexOf(entry))
          const summary = preset.assignments.map(a => dayNames[a.dayOfWeek - 1] + ' ' + routineName(a.routineId)).join(' · ') || '배정 없음'
          return <div className={`${styles.orderRow} ${dragOrder.row}`} data-preset-row={entry.id} data-order-row={entry.id} data-dragging={sorting?.from === index}
            style={sortingState.rowStyle(included, index)} key={entry.id}>
            <PresetNumberBadge number={number} /><span className={styles.orderInfo}><strong title={preset.name}>{preset.name}</strong><small title={summary}>{summary}</small></span>
            {!readOnly && <div className={styles.orderActions}>
              <button type="button" className={filterTags.chip} disabled={busy || locked || !!drag} aria-label={preset.name + (included ? ' 제외' : ' 추가')} onClick={() => changeGroup(entry)}><span>{included ? '제외' : '추가'}</span></button>
              <DragOrderHandle disabled={busy || locked || entries.length < 2}
                aria-label={preset.name + ' 순서 이동'} aria-describedby="preset-order-help"
                {...sortingState.handleProps(included, entry.id, entries.map(p => p.id), index)} />
            </div>}
          </div>
        })}
      </Card>
    })}
    {tooFew && <p role="status">자동 순환에는 포함 프리셋이 최소 2개 필요합니다.</p>}
    <div id="preset-order-help"><InlineNotice icon={<FeedbackIcon name="info" size={16} />}>{readOnly ? '디로딩 보호 중 · 순환 목록 조회 전용' : '핸들을 드래그하거나 위·아래 방향키로 같은 그룹 안에서 순서를 바꿀 수 있습니다.'}</InlineNotice></div>
    <div className="row"><Button data-close-text={readOnly||undefined} type="button" disabled={busy} onClick={close}>{readOnly ? '닫기' : '취소'}</Button>
      {readRetry || (stale ? <Button type="button" variant="primary" disabled={busy} onClick={() => leave(onReload)}>최신 일정 확인</Button>
        : !readOnly && <Button type="button" variant="primary" disabled={busy || locked || !!drag || tooFew || !changed} onClick={async () => {
        if (await onSave(ordered) && navigationKey) { saved.current = true; navigateBack(onClose) }
      }}>변경사항 저장</Button>)}</div>
    {confirmation}
  </section>
}
