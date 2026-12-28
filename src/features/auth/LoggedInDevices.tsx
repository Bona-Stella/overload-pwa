import { useEffect, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useReadRecoveryToast } from '../../components/common-ui/useReadRecoveryToast.ts'
import { ReadError, EmptyState } from '../../components/common-ui/ContentFeedback.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { Dialog } from '../../components/Dialog.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { AccountIcon, AccountNote } from './AccountDetailUi.tsx'
import { deviceKinds, executionEnvironmentLabel } from './device-environment.ts'
import type { DeviceLogout, LoginDevice, LoginDevices } from './api.ts'
import type { AuthController, AuthState } from './controller.ts'
import styles from './LoggedInDevices.module.css'

export type DevicesState =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; snapshot: LoginDevices; observedAt: number }

export type DevicesNavigation = { onBack: () => void; headingRef?: Ref<HTMLHeadingElement> }
type Target = { request: DeviceLogout; label: string; current: boolean }
const countLabel = (count: number | null) => count === null ? '—' : count + '대'
const deviceName = (device: LoginDevice) => [device.os ?? 'OS 미확인', device.deviceType && deviceKinds[device.deviceType].label].filter(Boolean).join(' · ')

function DeviceTime({ value, observedAt, relative = false }: { value: string; observedAt: number; relative?: boolean }) {
  const time = Date.parse(value)
  if (!Number.isFinite(time)) return <>—</>
  const parts = new Intl.DateTimeFormat('ko-KR', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(time)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value
  const absolute = `${part('month')}.${part('day')} ${part('hour')}:${part('minute')}`
  const elapsed = observedAt - time
  const label = relative && elapsed >= 0 && elapsed < 3_600_000
    ? elapsed < 60_000 ? '방금' : Math.floor(elapsed / 60_000) + '분 전'
    : absolute
  return <time dateTime={value} title={absolute}>{label}</time>
}

function WorkoutDeviceStatus({ editing, unlinked = false }: { editing: boolean; unlinked?: boolean }) {
  return <div className={styles.workout} data-read-only={!editing || undefined}>
    <AccountIcon name={editing ? 'workout' : 'eye'} />
    <div><strong>{editing ? '이 기기에서 운동 진행 중' : '현재 운동은 읽기 전용'}</strong>
      <p>{editing ? '운동 기록을 이 기기에서 조작할 수 있어요.'
        : unlinked ? '운동 화면에서 편집 기기와 인계 방법을 확인할 수 있어요.' : '다른 기기에서 운동이 진행 중이에요.'}</p></div>
  </div>
}

function DeviceCard({ device, current, observedAt, editor, enabled, locked, onLogout }: {
  device: LoginDevice; current: boolean; observedAt: number; editor: string | null; enabled: boolean; locked: boolean; onLogout: () => void
}) {
  const isEditor = editor === device.deviceId
  return <Card aria-label={current ? '현재 로그인한 기기' : deviceName(device)}>
    <div className={styles.deviceHeading}>
      <span className={styles.deviceIcon}><AccountIcon name={device.deviceType ? deviceKinds[device.deviceType].icon : 'devices'} /></span>
      <div className={styles.deviceName}><h3>{deviceName(device)}</h3>
        <p>{device.browser ?? '브라우저 미확인'} · {executionEnvironmentLabel(device.executionEnvironment)}</p>
      </div>
      {current && <span className={styles.thisDevice}>이 기기</span>}
    </div>
    {!current && isEditor && <p className={styles.workout}><AccountIcon name="workout" />운동 진행 중</p>}
    <dl className={styles.times}>
      <div><dt>로그인 일시</dt><dd><DeviceTime value={device.loginStartedAt} observedAt={observedAt} /></dd></div>
      <div><dt>최근 인증 활동</dt><dd><DeviceTime value={device.lastAuthenticatedAt} observedAt={observedAt} relative /></dd></div>
    </dl>
    {current && editor !== null && <WorkoutDeviceStatus editing={isEditor} />}
    <Button className={styles.action} disabled={!enabled} pending={locked} onClick={onLogout}
      aria-label={deviceName(device) + ' · 이 기기 로그아웃'}><AccountIcon name="logout" />이 기기 로그아웃</Button>
  </Card>
}

export function LoggedInDevices({ onBack, headingRef, state, localDeviceId = null, editorDeviceId, previewControls, onRetry, onCurrentLogout, onRemoteLogout, refreshing, busy, issue, refreshFailed }: DevicesNavigation & {
  state: DevicesState; localDeviceId?: string | null; editorDeviceId?: string | null; previewControls?: ReactNode; onRetry: () => void
  onCurrentLogout?: (request: DeviceLogout) => void; onRemoteLogout?: (request: DeviceLogout, currentId: string) => Promise<boolean>
  refreshing?: boolean; busy?: boolean; issue?: string; refreshFailed?: boolean
}) {
  const [target, setTarget] = useState<Target | null>(null)
  const recovery = useReadRecoveryToast('devices', refreshing || state.status === 'loading' ? 'pending' : refreshFailed || state.status === 'error' ? 'failed' : 'ready')
  const snapshot = state.status === 'ready' ? state.snapshot : null
  const observedAt = state.status === 'ready' ? state.observedAt : 0
  const devices = snapshot?.devices ?? []
  const sessionDevice = devices.find(device => device.current)
  const current = sessionDevice?.deviceId === localDeviceId ? sessionDevice : undefined
  const others = devices.filter(device => device !== current)
  const enabled = !!sessionDevice && !refreshFailed
  const locked = !!refreshing || !!busy
  const editor = editorDeviceId ?? null
  const localWorkout = !!localDeviceId && editor !== null
  const editingHere = localWorkout && editor === localDeviceId
  const rowEditor = !current && editingHere ? null : editor
  const request = target?.request
  const affected = request?.scope === 'DEVICE' ? devices.filter(device => device.deviceId === request.deviceId)
    : request?.scope === 'OTHERS' ? devices.filter(device => !device.current) : devices
  const targetEnabled = enabled && !(request?.scope === 'OTHERS' && !current)
  const choose = (next: Target) => {
    if (next.current && onCurrentLogout) onCurrentLogout(next.request)
    else setTarget(next)
  }
  const card = (device: LoginDevice) => <DeviceCard key={device.deviceId} device={device} current={device === current} observedAt={observedAt}
    enabled={enabled} locked={locked} editor={rowEditor} onLogout={() => choose({ request: { scope: 'DEVICE', deviceId: device.deviceId }, label: deviceName(device), current: device.current })} />
  return <section className={styles.page} aria-label="로그인된 기기" aria-busy={busy || refreshing}>
    <RecordSubpageHeader title="로그인된 기기" backLabel="계정 설정으로" headingRef={headingRef} backDisabled={busy} onBack={onBack} />
    {previewControls && <><p className={styles.preview}>검토용 예시 · 실제 로그인 세션과 별개예요.</p>{previewControls}</>}
    <Card className={styles.summary}>
      <div className={styles.row}><h2>로그인 현황</h2><AccountIcon name="devices" /></div>
      <dl className={styles.metrics}>
        <div><dt>로그인된 기기</dt><dd>{countLabel(snapshot ? devices.length : null)}</dd></div>
        <div><dt>다른 기기</dt><dd>{countLabel(current ? others.length : null)}</dd></div>
      </dl>
    </Card>
    {issue && <StatusNotice error>{issue}</StatusNotice>}
    {snapshot && refreshFailed && <RefreshButton onRefresh={() => recovery.retry(onRetry)} loading={refreshing} disabled={busy} failure="기기 상태를 다시 확인해 주세요." />}
    {state.status === 'loading' ? <LoadingSkeleton layout="settings" label="로그인된 기기를 확인하고 있어요." />
      : state.status === 'error' ? <Card><h2>로그인 기기 목록</h2>
        <ReadError action={<RefreshButton appearance="retry" onRefresh={() => recovery.retry(onRetry)} loading={refreshing} disabled={busy} />} /></Card>
      : snapshot && <>
        {current && card(current)}
        {devices.length > 0 && !current && <AccountNote>현재 기기를 확인할 수 없어요.</AccountNote>}
        {!current && localWorkout && <WorkoutDeviceStatus editing={editingHere} unlinked />}
        <div className={styles.row}><h2>{current ? '다른 기기' : '로그인 기기 목록'}</h2>{current && <span>{countLabel(others.length)}</span>}</div>
        {others.length ? <div className={styles.deviceList}>{others.map(card)}</div>
          : <EmptyState icon={<AccountIcon name="devices" />} title={current ? '다른 기기에 로그인되어 있지 않아요' : '로그인된 기기가 없어요'} />}
      </>}
    <div className={styles.footer}>
      <Button className={`${styles.action} ${styles.warningAction}`} disabled={!enabled || !current || !others.length} pending={locked} onClick={() => choose({ request: { scope: 'OTHERS' }, label: '다른 기기 모두', current: false })}>
        <AccountIcon name="screenOff" />다른 기기 모두 로그아웃
      </Button>
      <Button className={`${styles.action} ${styles.danger}`} disabled={!enabled} pending={locked} onClick={() => choose({ request: { scope: 'ALL' }, label: '모든 기기', current: true })}>
        <AccountIcon name="logout" />모든 기기에서 로그아웃
      </Button>
      <AccountNote>다른 기기의 실행 환경은 마지막으로 확인한 정보예요.</AccountNote>
      {current && <AccountNote>다른 기기를 로그아웃해도 이 기기의 로그인 상태는 유지돼요.<br />모든 기기 로그아웃에는 이 기기도 포함돼요.</AccountNote>}
    </div>
    <Toast toast={recovery.toast} onDismiss={recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />
    {target && <Dialog title="로그아웃 확인" tone="warning" dismissBlocked={busy} onClose={() => setTarget(null)}>
      <div className="stack">
        <p>{target.label}</p>
        <p>{target.current ? '이 기기도 로그아웃 대상에 포함돼요.' : '이 기기의 로그인 상태는 유지돼요.'}</p>
        {editor !== null && affected.some(device => device.deviceId === editor) &&
          <p className={styles.warning}>운동 진행 중인 기기가 포함되어 있어요.<br />운동 기록 보존과 편집 권한을 확인해 주세요.</p>}
        <Button variant="neutral" disabled={busy} onClick={() => setTarget(null)}>취소</Button>
        <Button variant="warning" disabled={!targetEnabled} pending={locked} onClick={async () => {
          if (sessionDevice && onRemoteLogout) await onRemoteLogout(target.request, sessionDevice.deviceId)
          setTarget(null)
        }}>{previewControls ? '시안 확인' : '로그아웃'}</Button>
      </div>
    </Dialog>}
  </section>
}

export function AccountDevices({ state, controller, localDeviceId, activeEditor, onCurrentLogout, prepared = false, ...navigation }: DevicesNavigation & {
  state: AuthState; controller: Pick<AuthController, 'cachedDevices' | 'readDevices' | 'logoutOtherDevices'>; localDeviceId?: string | null; activeEditor?: string | null; onCurrentLogout?: (request: DeviceLogout) => void; prepared?: boolean
}) {
  const [sequence, setSequence] = useState(0)
  const expected = state.status === 'authenticated' ? state.userId : null
  const [read, setRead] = useState<{ sequence: number; userId: string; failed: boolean } | null>(
    () => prepared && expected ? { sequence: 0, userId: expected, failed: false } : null)
  const cached = expected ? controller.cachedDevices(expected) : null
  const skipPrepared = prepared && sequence === 0 && !!cached
  useEffect(() => {
    if (!expected || state.pending !== null) return
    const abort = new AbortController()
    if (!skipPrepared) void readWithDeadline(abort.signal, signal => controller.readDevices(expected, signal)).then(() => {
      if (!abort.signal.aborted) setRead({ sequence, userId: expected, failed: false })
    }).catch(() => {
      if (!abort.signal.aborted) setRead({ sequence, userId: expected, failed: true })
    })
    const refreshOnReturn = (event: PageTransitionEvent) => { if (event.persisted) setSequence(value => value + 1) }
    window.addEventListener('pageshow', refreshOnReturn)
    return () => { abort.abort(); window.removeEventListener('pageshow', refreshOnReturn) }
  }, [controller, expected, sequence, skipPrepared, state.pending])
  const refresh = () => setSequence(value => value + 1)
  const latest = expected && read?.userId === expected ? read : null
  return <LoggedInDevices {...navigation} state={cached ? { status: 'ready', ...cached } : { status: latest?.failed ? 'error' : 'loading' }}
    localDeviceId={localDeviceId} editorDeviceId={activeEditor} refreshing={!latest || latest.sequence !== sequence} busy={state.pending !== null}
    refreshFailed={latest?.failed}
    issue={state.pending === null ? state.issue?.message : undefined} onRetry={refresh} onCurrentLogout={onCurrentLogout}
    onRemoteLogout={async (request, current) => {
      const result = await controller.logoutOtherDevices(request, current)
      refresh()
      return result
    }} />
}
