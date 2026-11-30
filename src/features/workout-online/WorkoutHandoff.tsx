import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ActionDialog } from '../../components/common-ui/ActionDialog.tsx'
import { durationLabel, durationMinutesLabel } from '../../components/duration.ts'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Button, Card } from '../../components/ui.tsx'
import { AccountIcon } from '../auth/AccountDetailUi.tsx'
import { workoutExerciseName } from '../workout-local/flow-data.ts'
import { cardioMotionValue } from './cardio-measurement.ts'
import type { Session, StandardExercise } from './types.ts'
import { exerciseOrder } from '../workout-local/model.ts'
import styles from './WorkoutHandoff.module.css'
import detailStyles from './RoutineDetail.module.css'

function currentDevice() {
  const { userAgent = '', maxTouchPoints = 0, standalone } = (globalThis.navigator ?? {}) as Navigator & { standalone?: boolean }
  const ios = /iPhone|iPad|iPod/.test(userAgent) || /Macintosh/.test(userAgent) && maxTouchPoints > 1
  const android = /Android/.test(userAgent)
  const os = ios ? 'iOS' : android ? 'Android' : /Windows/.test(userAgent) ? 'Windows'
    : /Macintosh/.test(userAgent) ? 'macOS' : /CrOS/.test(userAgent) ? 'ChromeOS' : /Linux/.test(userAgent) ? 'Linux' : '기기 정보 미확인'
  const browser = standalone || globalThis.matchMedia?.('(display-mode: standalone)').matches ? '설치형 PWA'
    : /Edg[A-Za-z]*\//.test(userAgent) ? 'Edge' : /Firefox\/|FxiOS\//.test(userAgent) ? 'Firefox'
      : /SamsungBrowser\//.test(userAgent) ? 'Samsung Internet' : /Chrome\/|CriOS\//.test(userAgent) ? 'Chrome'
        : /Version\/.*Safari\//.test(userAgent) ? 'Safari' : '실행 환경 미확인'
  const kind = /iPad/.test(userAgent) || ios && /Macintosh/.test(userAgent) || android && !/Mobile/.test(userAgent) ? 'tablet'
    : ios || android ? 'phone' : os === '기기 정보 미확인' ? 'devices' : 'computer'
  return { os, browser, kind } as const
}

function Progress({ title, done, total }: { title: string; done: number; total: number }) {
  return <div className={styles.progress}>
    <span>{title}</span>
    <p><strong>{done} / {total}</strong> 종목</p>
    <div className={styles.track} aria-hidden="true"><span style={{ width: (total ? done / total * 100 : 0) + '%' }} /></div>
  </div>
}

function Device({ other = false, children }: { other?: boolean; children?: ReactNode }) {
  const local = other ? null : currentDevice()
  return <div className={styles.device} data-owner={other || undefined}>
    <div className={styles.deviceHeading}>
      <span className={styles.deviceIcon}><AccountIcon name={local?.kind ?? 'devices'} /></span>
      <div className={styles.deviceName}><strong>{local?.os ?? '기기 정보 미확인'}</strong>
        <small>{local?.browser ?? '연결 미확인'}</small></div>
      <div className={styles.deviceRole}>
        <span>{other ? '다른 기기' : '이 기기'}</span>
        <small data-active={other || undefined}>{other ? '편집 권한 보유' : '읽기 전용'}</small>
      </div>
    </div>
    {children}
  </div>
}

export function WorkoutHandoff({ session, saved, busy, definitions = [], onRefresh, onTakeover, onRoutine }: {
  session: Session; saved: boolean; busy: boolean; definitions?: StandardExercise[]
  onRefresh: () => void; onTakeover: () => Promise<string | undefined>; onRoutine?: () => void
}) {
  const [now, setNow] = useState(Date.now)
  const [issue, setIssue] = useState<string>()
  const [pending, setPending] = useState(false)
  const running = useRef(false)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const timer = window.setInterval(update, 1000 * 60)
    document.addEventListener('visibilitychange', update)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', update) }
  }, [])
  async function requestTakeover() {
    if (busy || running.current) return
    running.current = true
    setPending(true)
    try { setIssue(await onTakeover()) }
    finally { running.current = false; setPending(false) }
  }
  if (session.status !== 'ACTIVE' || session.deletedAt) return null
  const facts = session.snapshot.state, { weightExercises, cardioActivities } = facts.appliedPlan
  const sets = new Map<string, number>()
  for (const set of facts.performedSets) sets.set(set.sessionExerciseId, (sets.get(set.sessionExerciseId) ?? 0) + 1)
  const completedCardio = facts.cardioResults.filter(result => result.status === 'COMPLETED')
  type Last = { kind: 'weight'; at: string; record: (typeof facts.performedSets)[number] }
    | { kind: 'cardio'; at: string; record: (typeof completedCardio)[number] }
  const latest = [
    ...facts.performedSets.map(record => ({ kind: 'weight' as const, at: record.completedAt, record })),
    ...completedCardio.map(record => ({ kind: 'cardio' as const, at: record.occurredAt, record })),
  ].reduce<Last | null>((last, entry) => !last || Date.parse(entry.at) > Date.parse(last.at) ? entry : last, null)
  const lastWeight = latest?.kind === 'weight' ? latest.record : null
  const lastCardio = latest?.kind === 'cardio' ? latest.record : null
  const weightPlan = lastWeight && weightExercises.find(plan => plan.sessionExerciseId === lastWeight.sessionExerciseId)
  const cardioPlan = lastCardio && (cardioActivities.find(plan => plan.sessionActivityId === lastCardio.sessionActivityId)
    ?? session.initialPlan.cardioActivities.find(plan => plan.sessionActivityId === lastCardio.sessionActivityId))?.plan
  const weekday = new Intl.DateTimeFormat('ko-KR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(session.workoutDate + 'T00:00:00Z'))
  const lastExerciseId = lastWeight?.sessionExerciseId ?? lastCardio?.sessionActivityId
  const lastPosition = lastExerciseId ? exerciseOrder(facts).indexOf(lastExerciseId) + 1 : 0
  const elapsed = now - Date.parse(session.startedAt)
  const savedAt = new Intl.DateTimeFormat('ko-KR', { timeZone: session.startedTimeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(session.lastWorkoutSyncedAt))
  return <section className={styles.page} aria-label="운동 세션 상태">
    <Card className={styles.summary}>
      <div className={styles.meta}><time dateTime={session.workoutDate}>{session.workoutDate.replaceAll('-', '.')} {weekday}</time>
        <span data-active>진행 중</span></div>
      <h2>{session.initialPlan.routineName}</h2>
      <div className={styles.columns}>
        <Progress title="WEIGHT" total={weightExercises.length} done={weightExercises.filter(plan => (sets.get(plan.sessionExerciseId) ?? 0) >= plan.setCount).length} />
        <Progress title="CARDIO" total={cardioActivities.length} done={cardioActivities.filter(plan => completedCardio.some(result => result.sessionActivityId === plan.sessionActivityId)).length} />
      </div>
      <div className={styles.last}>
        <p>마지막으로 저장된 수행</p>
        {latest ? <div className={styles.lastRow}>
          <strong className={detailStyles.number} aria-label={lastPosition ? '운동 순번 ' + lastPosition : '운동 순번 확인 불가'}>
            {lastPosition ? String(lastPosition).padStart(2, '0') : '—'}
          </strong>
          <div>
            <strong>{lastWeight ? workoutExerciseName(lastWeight.sessionExerciseId, facts, session.initialPlan, definitions) : cardioPlan?.name ?? '유산소 운동'}</strong>
            {lastWeight && <p>{lastWeight.loadType === 'BODYWEIGHT'
              ? `추가 ${lastWeight.bodyweightLoad!.additionalWeightKg} kg · `
              : `${lastWeight.weightKg} kg · `}{lastWeight.reps}회</p>}
            {lastCardio && <p>{[durationLabel(lastCardio.result.activeMs),
              lastCardio.result.distanceKm !== null && cardioMotionValue(lastCardio.result.distanceKm) + '\u00a0km',
              lastCardio.result.measurement?.actualSpeedKmh != null && cardioMotionValue(lastCardio.result.measurement.actualSpeedKmh) + '\u00a0km/h',
              lastCardio.result.measurement?.actualInclinePercent != null && cardioMotionValue(lastCardio.result.measurement.actualInclinePercent) + '%',
              lastCardio.result.averageBpm !== null && lastCardio.result.averageBpm + '\u00a0BPM'].filter(Boolean).join(' · ')}</p>}
          </div>
          {lastWeight && weightPlan && <div className={styles.right}><strong>{sets.get(lastWeight.sessionExerciseId)} / {weightPlan.setCount}</strong><p>세트 완료</p></div>}
          {lastCardio && <div className={styles.right}>완료</div>}
        </div> : <p className={styles.empty}>아직 저장된 수행이 없습니다.</p>}
      </div>
    </Card>
    <h2 className={styles.permissionTitle}>운동 편집 권한</h2>
    <Card className={styles.permission}>
      <Device other>
        <dl className={styles.times}><div><dt>운동 시작 후</dt>
          <dd>{Number.isFinite(elapsed) && elapsed >= 0 ? durationMinutesLabel(elapsed) : '확인 불가'}</dd></div>
        <div><dt>마지막 서버 저장</dt><dd><time dateTime={session.lastWorkoutSyncedAt}>{savedAt}</time></dd></div></dl>
      </Device>
      <div className={styles.arrow} aria-hidden="true">↓</div>
      <Device />
      <p className={styles.help}>기기를 변경하면 이전 기기의 미동기화 기록은 삭제됩니다.</p>
      {saved ? <Button variant="primary" shape="control" loading={pending} disabled={busy && !pending}
        onClick={() => void requestTakeover()}>이 기기로 운동 가져오기</Button>
        : <Button loading={busy} onClick={onRefresh}>세션 상세 다시 확인</Button>}
    </Card>
    {onRoutine && <Card className={styles.routine}>
      <Button variant="quiet" className={styles.routineRow} onClick={onRoutine}><FeedbackIcon name="record" size={16} />루틴 상세 보기<AccountIcon name="forward" /></Button>
    </Card>}
    <ActionDialog kind="confirm" tone="error" open={!!issue} title="기기 변경 실패" description={<p>{issue}</p>}
      cancelLabel="취소" confirmLabel="다시 시도" pending={pending || busy}
      onDismiss={() => setIssue(undefined)} onConfirm={() => void requestTakeover()} />
  </section>
}
