import { useEffect, useState } from 'react'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { newId } from '../../id.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { ActionDialog } from '../../components/common-ui/ActionDialog.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import type { Session } from '../workout-online/types.ts'
import type { Period } from './api.ts'
import { boundaryError } from '../home/load.ts'
import { dayOfWeek, weekdays } from '../home/model.ts'
import { datesBetween, deloadRecordRow, methodLabel, shortDate, splitLabel } from './presentation.ts'
import { DeloadSessionRecords } from './DeloadRecords.tsx'
import type { DeloadRecordsState } from './useDeloadRecords.ts'
import type { DeloadControls } from './useDeloadControls.ts'
import styles from './Deload.module.css'

const completionText = '운동 기록을 보존하고 임시 계획을 비활성화해요. 일반 운동은 서버가 복귀를 확인한 뒤 다시 시작할 수 있어요. 분석이 켜져 있으면 새 누적이 시작돼요.'
const cancellationText = '실제 수행이 없는 기간을 취소하면 일반 운동으로 돌아가고 기존 분석 누적이 유지돼요.'

export function DeloadOverdueNotice() {
  return <StatusNotice>권장 7일이 지났어요. 최대 기간이 끝나면 자동으로 완료돼요.</StatusNotice>
}

export function DeloadEndRetry({ controls }: { controls: DeloadControls }) {
  const action = controls.changeUncertain
  if (action !== 'complete' && action !== 'cancel') return null
  return <StatusNotice>디로딩 기간 종료 결과를 확인하지 못했어요.
    <Button loading={controls.busy === action} onClick={() => void controls.retryChange()}>기간 종료 결과 확인</Button>
  </StatusNotice>
}

export function DeloadLifecycle({ period, active, writable, canAbandon, controls, abandon, periodDay, records, onOpenRecord }: {
  period: Period; active: Session | null; writable: boolean; canAbandon: boolean; controls: DeloadControls; abandon: () => Promise<boolean>
  periodDay?: { today: string; day: number }; records: DeloadRecordsState; onOpenRecord: (id: string) => void
}) {
  const [confirm, dialog] = useConfirmation()
  const busy = !!controls.busy
  const uncertain = controls.changeUncertain
  const issue = controls.issue && ['complete', 'cancel', 'abandon'].includes(controls.issue.action) ? controls.issue.text : null
  const end = (action: 'complete' | 'cancel') => {
    if (active || busy || !writable || uncertain || action === 'cancel' && period.hasActivity) return
    const complete = action === 'complete'
    void confirm({ title: complete ? '디로딩을 완료할까요?' : '디로딩을 취소할까요?',
      description: <p>{complete ? completionText : cancellationText}</p>,
      confirmLabel: complete ? '완료하기' : '디로딩 취소', destructive: !complete,
      onConfirm: async () => { await controls.end(period, action) },
    })
  }
  const plans = new Map(period.plans.filter(plan => plan.deletedAt === null).map(plan => [plan.plannedDate, plan]))
  const performed = new Set(records.sessions?.filter(session => deloadRecordRow(session)).map(session => session.deloadPlanId))
  const schedule = datesBetween(period.startDate, period.closedDate ?? (periodDay && periodDay.day >= 8 ? period.maximumEndDate : period.recommendedEndDate))
  return <><Card className="stack">
    <h2>{period.status === 'COMPLETED' ? '디로딩 완료' : '디로딩 기간'}</h2>
    <dl className={styles.periodDates}>
      <div><dt>기간</dt><dd>시작 {shortDate(period.startDate)}
        {period.closedDate ? ' · 종료 ' + shortDate(period.closedDate) : ' · 권장 종료 ' + shortDate(period.recommendedEndDate)}</dd></div>
      <div><dt>운동 방식과 분할</dt><dd>{methodLabel[period.currentMethod]} · {splitLabel[period.currentSplit]}</dd></div>
      {period.status === 'ACTIVE' && periodDay && <div><dt>진행일</dt><dd>{periodDay.day}일차 · 최대 {shortDate(period.maximumEndDate)}</dd></div>}
      {period.status === 'COMPLETED' && <div><dt>완료 유형</dt><dd>{period.endReason === 'AUTOMATIC_COMPLETION' ? '자동 완료' : '직접 완료'}</dd></div>}
    </dl>
    {period.status === 'ACTIVE' && periodDay && periodDay.day >= 9 && <DeloadOverdueNotice />}
    {period.status === 'COMPLETED' && <p>완료 당일에는 일반 운동을 시작할 수 없어요.</p>}
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    <DeloadEndRetry controls={controls} />
    {period.status === 'ACTIVE' && <div className="row">
      <Button variant="primary" disabled={!!active || !writable || !!uncertain} pending={busy} onClick={() => end('complete')}>디로딩 완료</Button>
      {!period.hasActivity && <Button disabled={!!active || !writable || !!uncertain} pending={busy} onClick={() => end('cancel')}>디로딩 취소</Button>}
      {canAbandon && <Button pending={busy} onClick={() => void confirm({
        title: '수행하지 않은 운동을 정리할까요?', description: <p>이 운동 회차만 정리해요. 디로딩 기간은 계속 유지됩니다.</p>,
        confirmLabel: '무수행 회차 정리', onConfirm: async () => { await abandon() },
      })}>무수행 회차 정리</Button>}
    </div>}
    {active && <p className="muted small">진행 중인 운동을 정리한 뒤 기간을 종료할 수 있어요.</p>}
    {dialog}
  </Card>
  <Card className="stack"><h2>전체 일정</h2><ul className={styles.planDays}>
    {schedule.map(date => {
      const plan = plans.get(date)
      return <li key={date} aria-current={date === periodDay?.today ? 'date' : undefined}>
        <time dateTime={date}>{shortDate(date)} {weekdays[dayOfWeek(date) - 1]}</time>
        <span>{plan ? plan.current.label + (performed.has(plan.id) ? ' · 수행 기록 있음' : '') : '휴식'}</span>
      </li>
    })}
  </ul></Card>
  <Card className="stack"><DeloadSessionRecords records={records.sessions} failed={records.sessionFailed}
    retry={records.retrySessions} onOpen={onOpenRecord} /></Card></>
}

export function DeloadReminder({ period, controls, onInvalid }: { period: Period; controls: DeloadControls; onInvalid: (error: unknown) => void }) {
  const [requestId] = useState(newId)
  const [open, setOpen] = useState(false)
  const { id, userId, dataGeneration } = period
  const { api } = controls
  useEffect(() => {
    const abort = new AbortController()
    let retry: number | undefined
    const claim = (canRetry: boolean) => {
      void readWithDeadline(abort.signal, signal => api.completionNotice({ userId, dataGeneration }, id, requestId, signal))
        .then(reply => {
          if (!abort.signal.aborted && reply.show) setOpen(true)
        }, error => {
          if (abort.signal.aborted) return
          if (boundaryError(error)) onInvalid(error)
          else if (canRetry) retry = window.setTimeout(() => claim(false), 1500)
        })
    }
    claim(true)
    return () => { abort.abort(); window.clearTimeout(retry) }
  }, [api, userId, dataGeneration, id, requestId, onInvalid])
  return <ActionDialog kind="confirm" open={open} title="권장 디로딩 기간이 지났어요"
    description={<p>{completionText}</p>} confirmLabel="완료하기" cancelLabel="계속하기"
    pending={controls.busy === 'complete'} onDismiss={() => setOpen(false)}
    onConfirm={() => { void controls.end(period, 'complete').then(() => setOpen(false)) }} />
}
