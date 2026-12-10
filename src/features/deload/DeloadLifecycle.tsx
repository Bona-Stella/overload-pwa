import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { newId } from '../../id.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { ActionDialog } from '../../components/common-ui/ActionDialog.tsx'
import { InlineNotice } from '../../components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { ProgressSegments } from '../../components/common-ui/ProgressSegments.tsx'
import { StatusTag } from '../../components/common-ui/StatusIndicator.tsx'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import type { Session } from '../workout-online/types.ts'
import type { Period } from './api.ts'
import { boundaryError } from '../home/load.ts'
import { addDays } from '../home/model.ts'
import { SettingsRow } from '../settings/SettingsMain.tsx'
import { Metrics } from '../workout-online/RoutineDetail.tsx'
import { datesBetween, shortDate } from './presentation.ts'
import type { DeloadControls } from './useDeloadControls.ts'
import styles from './Deload.module.css'

const completionText = '디로딩 운동 기록은 그대로 보존됩니다. 오늘까지 휴식을 권장하며, 내일부터 일반 운동 모드로 자동 복귀합니다.'

export function DeloadEndRetry({ controls }: { controls: DeloadControls }) {
  const action = controls.changeUncertain
  if (action !== 'complete' && action !== 'cancel') return null
  return <StatusNotice>디로딩 기간 종료 결과를 확인하지 못했어요.
    <Button loading={controls.busy === action} onClick={() => void controls.retryChange()}>기간 종료 결과 확인</Button>
  </StatusNotice>
}

export function DeloadStartRetry({ controls, onConfirmed }: { controls: DeloadControls; onConfirmed?: () => void }) {
  if (!controls.startUncertain) return null
  return <StatusNotice>
    <strong>디로딩 시작을 확인하지 못했어요.</strong><br />
    <span>잠시 후 다시 확인해 주세요.</span>
    <Button loading={controls.busy === 'start'} onClick={async () => {
      if (await controls.retryStart()) onConfirmed?.()
    }}>다시 확인</Button>
  </StatusNotice>
}

export function DeloadLifecycle({ period, active, writable, controls, periodDay, opening, onMethod, returnAction }: {
  period: Period; active: Session | null; writable: boolean; controls: DeloadControls
  periodDay?: { today: string; day: number }; opening: boolean; onMethod: () => void; returnAction: ReactNode
}) {
  const [confirm, dialog] = useConfirmation()
  const completed = period.status === 'COMPLETED'
  const busy = !!controls.busy || opening
  const uncertain = controls.changeUncertain
  const issue = controls.issue && ['complete', 'cancel', 'method'].includes(controls.issue.action) ? controls.issue.text : null
  const blocked = !!active || !writable || !!uncertain
  const workoutReason = '진행 중인 운동을 먼저 종료해 주세요.'
  const end = (action: 'complete' | 'cancel') => {
    if (blocked || busy || action === 'cancel' && period.hasActivity) return
    const complete = action === 'complete'
    void confirm({ title: complete ? '디로딩을 완료하시겠어요?' : '디로딩을 취소하시겠어요?',
      description: complete ? <><p>디로딩 운동 기록은 그대로 보존됩니다.</p><p>오늘까지 휴식을 권장하며, 내일부터 일반 운동 모드로 자동 복귀합니다.</p></>
        : <><p>디로딩 임시 루틴이 제거되고 일반 운동 모드로 돌아갑니다.</p><p>기존 누적 훈련 주수는 유지됩니다.</p></>,
      cancelLabel: '돌아가기', confirmLabel: complete ? '완료' : '디로딩 취소', destructive: !complete,
      onConfirm: async () => { await controls.end(period, action) },
    })
  }
  const day = Math.min(10, Math.max(1, completed && period.closedDate
    ? datesBetween(period.startDate, period.closedDate).length : periodDay?.day ?? 1))
  const extended = !completed && day >= 8
  const message = day < 7 ? <>권장 기간까지 <strong>{7 - day}일</strong> 남았어요.</>
    : day === 7 ? '오늘은 권장 기간의 마지막 날이에요.'
    : day === 8 ? '권장 기간이 지났어요. 디로딩을 계속할 수 있어요.'
    : day === 9 ? <>최대 기간까지 <strong>1일</strong> 남았어요.</>
    : '오늘은 최대 기간의 마지막 날이에요. 오늘 종료 후 자동 완료됩니다.'
  return <><Card aria-label="디로딩 진행 현황">
    <div className={styles.lifecycleHeading}>
      <h2 className={styles.lifecycleTitle}>{completed ? <FeedbackIcon name="check" size={16} /> : <DeloadMoon />}
        {completed ? '디로딩 완료' : '디로딩 진행 중'}</h2>
      <StatusTag kind={extended ? 'warning' : 'success'} label={completed ? '완료' : extended ? '연장 기간' : '권장 기간'} />
    </div>
    <p className={`${styles.progressDay} muted small`} data-extended={extended || undefined}>
      <strong>{day}{completed ? '일' : '일차'}</strong> {completed ? '디로딩 기간' : '/ 최대 10일'}
    </p>
    <div className={styles.lifecycleGauge} role="img" aria-label={`10일 중 ${day}일`}>
      <ProgressSegments count={10} filled={day} extensionFrom={completed ? undefined : 7} />
      <div className={styles.lifecycleMarkers} aria-hidden="true">
        {Array.from({ length: 10 }, (_, index) => <span key={index} data-current={index + 1 === day || undefined}
          data-extended={index >= 7 && extended || undefined}>{index + 1}</span>)}
        {!completed && <><span className={styles.recommendedDays}>권장 기간</span><span className={styles.extensionDays}>연장 기간</span></>}
      </div>
    </div>
    {completed ? <p className={styles.lifecycleMessage}>디로딩이 완료되었어요.</p>
      : <InlineNotice icon={<Icon icon={settingsIcons.timer} size={16} />} tone={extended ? 'warning' : undefined}>{message}</InlineNotice>}
    <Metrics className={styles.lifecycleDates} values={completed ? [
      { label: '시작일', value: shortDate(period.startDate) },
      { label: '완료일', value: period.closedDate ? shortDate(period.closedDate) : null },
      { label: '자동 복귀일', value: period.closedDate ? shortDate(addDays(period.closedDate, 1)) : null },
    ] : [
      { label: '시작일', value: shortDate(period.startDate) },
      { label: '권장 종료일', value: shortDate(period.recommendedEndDate), highlighted: true },
      { label: '최대 종료일', value: shortDate(period.maximumEndDate) },
    ]} />
  </Card>
  <Card aria-label="디로딩 관리">
    <h2>디로딩 관리</h2>
    {completed ? <>
      <div className={styles.lifecycleInfo}><FeedbackIcon name="info" size={16} />
        <p className={styles.returnMessage}>오늘까지 휴식을 권장하며,<br />내일부터 일반 운동 모드로 자동 복귀합니다.</p></div>
      {returnAction}
    </> : <>
      <SettingsRow icon="refresh" title="운동 방식 다시 선택" wrapDescription
        description={active ? workoutReason : period.hasActivity ? '실제 운동을 수행한 이후에는 변경할 수 없어요.' : '다른 운동 방식으로 일정을 다시 구성할 수 있어요.'}
        busy={blocked || period.hasActivity} pending={busy} onClick={onMethod} />
      <div className={styles.lifecycleActions}>
        <InlineNotice icon={<FeedbackIcon name="info" size={16} />}>계획된 운동을 모두 수행하지 않아도 디로딩을 완료할 수 있어요.</InlineNotice>
        <div className="row">
          <Button variant="danger" className={`outline ${styles.lifecycleCancel}`} disabled={blocked || period.hasActivity} pending={busy} onClick={() => end('cancel')}>디로딩 취소</Button>
          <Button variant="primary" disabled={blocked} pending={busy} onClick={() => end('complete')}>디로딩 완료</Button>
        </div>
        {active ? <div className={styles.lifecycleInfo} data-tone="warning"><FeedbackIcon name="warning" size={16} /><p>{workoutReason}</p></div>
          : period.hasActivity && <p className={`${styles.cancelReason} muted small`}>실제 운동을 수행한 이후에는 취소할 수 없어요.</p>}
      </div>
      {issue && <StatusNotice error>{issue}</StatusNotice>}
      <DeloadEndRetry controls={controls} />
    </>}
    {dialog}
  </Card></>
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
