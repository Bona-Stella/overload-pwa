import { Glyph } from '../../components/icons/Glyph.tsx'
import { averageBpmEnabled } from "./average-bpm.ts"
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ActionDialog } from '../../components/common-ui/ActionDialog.tsx'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { durationLabel, durationMinutesLabel } from '../../components/duration.ts'
import { Button, Card } from '../../components/ui.tsx'
import { AccountIcon } from '../auth/AccountDetailUi.tsx'
import type { LoginDevice, LoginDevices } from '../auth/api.ts'
import { currentExecutionEnvironment, deviceKinds, executionEnvironmentLabel } from '../auth/device-environment.ts'
import { workoutExerciseName } from '../workout-local/flow-data.ts'
import { cardioMotionValue } from './cardio-measurement.ts'
import type { Session, StandardExercise } from './types.ts'
import { exerciseOrder } from '../workout-local/model.ts'
import styles from './WorkoutHandoff.module.css'
import detailStyles from './RoutineDetail.module.css'

type DeviceInfo = Pick<LoginDevice, 'os' | 'browser' | 'deviceType' | 'executionEnvironment'>

function currentDevice(): DeviceInfo {
  const { userAgent = '', maxTouchPoints = 0 } = globalThis.navigator ?? {}
  const ios = /iPhone|iPad|iPod/.test(userAgent) || /Macintosh/.test(userAgent) && maxTouchPoints > 1
  const android = /Android/.test(userAgent)
  const os = ios ? 'iOS' : android ? 'Android' : /Windows/.test(userAgent) ? 'Windows'
    : /Macintosh/.test(userAgent) ? 'macOS' : /CrOS/.test(userAgent) ? 'ChromeOS' : /Linux/.test(userAgent) ? 'Linux' : null
  const browser = /Edg[A-Za-z]*\//.test(userAgent) ? 'Edge' : /Firefox\/|FxiOS\//.test(userAgent) ? 'Firefox'
      : /SamsungBrowser\//.test(userAgent) ? 'Samsung Internet' : /Chrome\/|CriOS\//.test(userAgent) ? 'Chrome'
        : /Version\/.*Safari\//.test(userAgent) ? 'Safari' : null
  const deviceType = /iPad/.test(userAgent) || ios && /Macintosh/.test(userAgent) || android && !/Mobile/.test(userAgent) ? 'TABLET'
    : ios || android ? 'MOBILE' : os ? 'DESKTOP' : null
  return { os, browser, deviceType, executionEnvironment: currentExecutionEnvironment() }
}

function Progress({ title, done, total }: { title: string; done: number; total: number }) {
  return <div className={styles.progress}>
    <span>{title}</span>
    <p><strong>{done} / {total}</strong> 종목</p>
    <div className={styles.track} aria-hidden="true"><span style={{ width: (total ? done / total * 100 : 0) + '%' }} /></div>
  </div>
}

function Device({ other = false, info, children }: { other?: boolean; info?: DeviceInfo; children?: ReactNode }) {
  const kind = info?.deviceType ? deviceKinds[info.deviceType] : null
  const details = info && [kind?.label, info.browser, info.executionEnvironment && executionEnvironmentLabel(info.executionEnvironment)].filter(Boolean).join(' · ')
  return <div className={styles.device} data-current={!other || undefined}>
    <div className={styles.deviceHeading}>
      <span className={styles.deviceIcon}><AccountIcon name={kind?.icon ?? 'devices'} /></span>
      <div className={styles.deviceName}><strong>{info?.os ?? (other ? '이전 기기' : '현재 기기')}</strong>
        <small>{details || '기기 정보 미확인'}</small></div>
      <div className={styles.deviceRole}>
        <span>{other ? '다른 기기' : '이 기기'}</span>
        <small data-active={other || undefined}>{other ? '편집 권한 보유' : '읽기 전용'}</small>
      </div>
    </div>
    {children}
  </div>
}

export function WorkoutHandoff({ session, saved, busy, definitions = [], readDevices, onRefresh, onTakeover, onRoutine }: {
  session: Session; saved: boolean; busy: boolean; definitions?: StandardExercise[]
  readDevices?: (signal: AbortSignal) => Promise<LoginDevices>
  onRefresh: () => void; onTakeover: () => Promise<string | undefined>; onRoutine?: () => void
}) {
  const [now, setNow] = useState(Date.now)
  const [issue, setIssue] = useState<string>()
  const [pending, setPending] = useState(false)
  const running = useRef(false)
  const [editorInfo, setEditorInfo] = useState<{ editorId: string; info?: LoginDevice }>()
  const editorId = session.editorDeviceId
  useEffect(() => {
    if (!readDevices) return
    let pendingRead: AbortController | undefined
    const load = () => {
      if (document.visibilityState !== 'visible') return
      pendingRead?.abort()
      const abort = new AbortController()
      pendingRead = abort
      void readDevices(abort.signal).then(list => {
        if (!abort.signal.aborted) setEditorInfo({ editorId, info: list.devices.find(device => device.deviceId === editorId) })
      }).catch(() => {
        if (!abort.signal.aborted) setEditorInfo({ editorId })
      })
    }
    load()
    document.addEventListener('visibilitychange', load)
    window.addEventListener('online', load)
    return () => {
      pendingRead?.abort()
      document.removeEventListener('visibilitychange', load)
      window.removeEventListener('online', load)
    }
  }, [editorId, readDevices])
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
              : `${session.loadSemanticsByExercise?.[lastWeight.sessionExerciseId] === 'ASSISTANCE' ? '보조 중량 ' : ''}${lastWeight.weightKg} kg · `}{lastWeight.reps}회</p>}
            {lastCardio && <p>{[durationLabel(lastCardio.result.activeMs),
              lastCardio.result.distanceKm !== null && cardioMotionValue(lastCardio.result.distanceKm) + '\u00a0km',
              lastCardio.result.measurement?.actualSpeedKmh != null && cardioMotionValue(lastCardio.result.measurement.actualSpeedKmh) + '\u00a0km/h',
              lastCardio.result.measurement?.actualInclinePercent != null && cardioMotionValue(lastCardio.result.measurement.actualInclinePercent) + '%',
              averageBpmEnabled && lastCardio.result.averageBpm !== null && lastCardio.result.averageBpm + '\u00a0BPM'].filter(Boolean).join(' · ')}</p>}
          </div>
          {lastWeight && weightPlan && <div className={styles.right}><strong>{sets.get(lastWeight.sessionExerciseId)} / {weightPlan.setCount}</strong><p>세트 완료</p></div>}
          {lastCardio && <div className={styles.right}>완료</div>}
        </div> : <p className={styles.empty}>아직 저장한 세트가 없어요.</p>}
      </div>
    </Card>
    <h2 className={styles.permissionTitle}>운동 편집 권한</h2>
    <Card className={styles.permission}>
      <Device other info={readDevices && editorInfo?.editorId === editorId ? editorInfo.info : undefined}>
        <dl className={styles.times}><div><dt>운동 시작 후</dt>
          <dd>{Number.isFinite(elapsed) && elapsed >= 0 ? durationMinutesLabel(elapsed) : '확인 불가'}</dd></div>
        <div><dt>마지막 서버 저장</dt><dd><time dateTime={session.lastWorkoutSyncedAt}>{savedAt}</time></dd></div></dl>
      </Device>
      <div className={styles.arrow} aria-hidden="true"><Glyph name="down" /></div>
      <Device info={currentDevice()} />
      <p className={styles.help}>이전 기기에 남은 미저장 기록은 옮겨지지 않아요.</p>
      {saved ? <Button variant="primary" loading={pending} disabled={busy && !pending}
        onClick={() => void requestTakeover()}>이 기기로 운동 가져오기</Button>
        : <NoticeButton icon centered loading={busy} onClick={onRefresh}>운동 정보 다시 확인</NoticeButton>}
    </Card>
    {onRoutine && <Card className={styles.routine}>
      <Button variant="quiet" shape="control" className={styles.routineRow} onClick={onRoutine}><span>루틴 상세 보기</span><AccountIcon name="forward" /></Button>
    </Card>}
    <ActionDialog kind="confirm" tone="error" open={!!issue} title="기기 변경 실패" description={<p>{issue}</p>}
      cancelLabel="취소" confirmLabel="다시 시도" pending={pending || busy} pendingLabel="확인 중…"
      onDismiss={() => setIssue(undefined)} onConfirm={() => void requestTakeover()} />
  </section>
}
