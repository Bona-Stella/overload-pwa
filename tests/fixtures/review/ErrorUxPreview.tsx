import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ComponentProps, ContextType } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { errorDetails, requestIssue } from '../../../src/app/request-issue.ts'
import { Button, Card, StatusNotice } from '../../../src/components/ui.tsx'
import { ConnectionBanner, ContentError } from '../../../src/components/common-ui/ContentFeedback.tsx'
import { ErrorDetails } from '../../../src/components/common-ui/ErrorDetails.tsx'
import { RefreshButton } from '../../../src/components/common-ui/RefreshButton.tsx'
import { RenderBoundary } from '../../../src/diagnostics/RenderBoundary.tsx'
import { AuthError } from '../../../src/features/auth/api.ts'
import { AuthContext } from '../../../src/features/auth/context.ts'
import { AuthSessionStatus } from '../../../src/features/auth/AuthSessionStatus.tsx'
import { HomeView } from '../../../src/features/home/HomePanel.tsx'
import { LocalWorkoutView } from '../../../src/features/workout-local/LocalWorkoutFlow.tsx'
import { CombinationMemoProvider } from '../../../src/features/workout-online/CombinationMemo.tsx'
import { WorkoutHandoff } from '../../../src/features/workout-online/WorkoutHandoff.tsx'
import { AppUpdateView } from '../../../src/pwa/AppUpdateBoundary.tsx'
import appDocument from '../../../index.html?raw'
import app from '../../../package.json'
import { usePreviewHref } from './preview-tier.ts'
import { createWorkoutExample } from './front18-workout.ts'
import { activities, exercises, manufacturers, reviewSample, routineSummary } from './routine-samples.ts'
import { reviewSettings } from './workout-model.ts'
import { Front18Record } from './Front18Records.tsx'
import styles from './CommonUiPreview.module.css'

const groups = {
  network: { label: '네트워크·서버', cases: {
    internet: '인터넷 연결 실패', server: '서버 연결 실패', timeout: '요청 Timeout',
    'http-500': 'HTTP 500', 'http-502': 'HTTP 502', 'http-503': 'HTTP 503', 'http-504': 'HTTP 504', 'http-429': 'HTTP 429',
  } },
  access: { label: '인증·권한', cases: {
    expired: '로그인 만료', forbidden: '권한 부족', editor: '편집권 충돌', conflict: '상태 충돌',
  } },
  workout: { label: '운동 저장·복구', cases: {
    start: '운동 시작 상태 미확인', snapshot: 'SNAPSHOT 저장 결과 미확인', finish: 'FINISH 저장 결과 미확인',
    readback: '저장 성공 후 조회 실패', indexeddb: 'IndexedDB 저장 실패',
  } },
  app: { label: '앱·PWA', cases: {
    startup: '앱 초기화 실패', render: 'React 렌더링 오류', update: 'Service Worker 업데이트 실패', deferred: '업데이트 적용 보류',
  } },
  details: { label: '오류 상세', cases: {
    received: '진단 수집 성공', unconfirmed: '진단 수집 미확인', 'no-request': '요청 번호가 없는 오류', copy: '문의 정보 복사',
  } },
  report: { label: '오류 제보', cases: {
    'report-sent': '접수 성공', 'report-retry': '전송 실패 후 재전송', 'report-soon': '1분 제한',
    'report-daily': '하루 5건 제한', 'report-open': '처리 중 3건 제한', 'report-account': '계정 변경', 'report-guest': '로그인 전·데모',
  } },
} as const

type Group = keyof typeof groups
type Scenario = { [Key in Group]: keyof typeof groups[Key]['cases'] }[Group]
type WorkoutScenario = 'snapshot' | 'finish' | 'readback' | 'indexeddb'
const scenarios = Object.fromEntries(Object.entries(groups).flatMap(([group, section]) =>
  Object.entries(section.cases).map(([id, label]) => [id, { label, group: group as Group }]),
)) as Record<Scenario, { label: string; group: Group }>
const scenarioFrom = (value: string | null) => value && Object.hasOwn(scenarios, value) ? value as Scenario : null
const noop = () => {}

const safeRequest = '10000000-1111-4222-8333-000000000101'
const safeProxy = '10000000-1111-4222-8333-000000000102'
const acceptedDiagnostic = '10000000-1111-4222-8333-000000000103'
const occurredAt = '2026-12-14T03:25:00.000Z'
const releaseId = '100000000000000000000104'
const acceptedReceipt = { receivedId: () => acceptedDiagnostic, subscribe: () => noop }

function fixtureDetails(title: string, component: Parameters<typeof errorDetails>[2] = 'workout',
  options: { noRequest?: boolean; received?: boolean; status?: number } = {}) {
  const diagnostic = component === 'pwa' ? { event: 'pwa.update.failed' as const, errorCode: 'DOWNLOAD' }
    : options.status && options.status >= 500 ? { event: 'client.http.failed' as const, errorCode: 'HTTP' } : undefined
  return { ...errorDetails(title, { occurredAt, status: options.status, requestId: options.noRequest ? undefined : safeRequest,
    proxyRequestId: options.noRequest ? undefined : safeProxy }, component,
  diagnostic && { ...diagnostic, occurredAt, receipt: options.received ? acceptedReceipt : undefined }),
    buildVersion: app.version, releaseId }
}

export default function ErrorUxPreview() {
  const query = new URLSearchParams(location.search)
  if (query.has('errorFrame')) {
    const scenario = scenarioFrom(query.get('errorFrame'))
    return scenario ? <ScenarioFrame scenario={scenario} /> : null
  }
  return <ErrorControls initial={scenarioFrom(query.get('error'))} />
}

function ErrorControls({ initial }: { initial: Scenario | null }) {
  const href = usePreviewHref()
  const [selection, setSelection] = useState(initial)
  const [group, setGroup] = useState<Group>(initial ? scenarios[initial].group : 'network')
  const select = (next: Scenario | null) => {
    setSelection(next)
    const url = new URL(location.href)
    if (next) url.searchParams.set('error', next)
    else url.searchParams.delete('error')
    history.replaceState(history.state, '', url)
  }
  return <AppShell authenticated={false} tab="settings" onNavigate={noop}>
    <header className={styles.intro}>
      <h1>오류 안내·복구</h1>
      <p>검토용 예시 데이터</p>
      <a href={href()}>공통 UI Preview</a>
    </header>
    <nav className={styles.controls} aria-label="오류 분류">
      {(Object.keys(groups) as Group[]).map(key => <Button shape="control" key={key} aria-pressed={group === key}
        onClick={() => setGroup(key)}>{groups[key].label}</Button>)}
    </nav>
    <section className={styles.section} aria-label={groups[group].label}>
      <div className={styles.controls} aria-label="오류 유형" role="group">
        {(Object.keys(groups[group].cases) as Scenario[]).map(id => <Button shape="control" key={id} aria-pressed={selection === id}
          onClick={() => select(id)}>{scenarios[id].label}</Button>)}
      </div>
      <div className={styles.controls}>
        <Button shape="control" disabled={!selection} onClick={() => { select(null); setGroup('network') }}>초기화</Button>
      </div>
    </section>
    {selection && <iframe key={selection} className={`${styles.updateFrame} ${styles.errorFrame}`} title={`${scenarios[selection].label} 검수`}
      src={href(`errorFrame=${selection}`)} allow="clipboard-write 'self'" />}
  </AppShell>
}

function ScenarioFrame({ scenario }: { scenario: Scenario }) {
  if (scenarios[scenario].group === 'details') return <DetailsExample scenario={scenario} />
  if (scenarios[scenario].group === 'report') return <ReportExample scenario={scenario} />
  switch (scenario) {
    case 'start': return <StartExample />
    case 'snapshot': case 'finish': case 'readback': case 'indexeddb':
      return <WorkoutExample scenario={scenario} />
    case 'editor': return <EditorExample />
    case 'startup': return <StartupExample />
    case 'render': return <RenderBoundary><RenderFailureExample /></RenderBoundary>
    case 'update': case 'deferred': return <UpdateExample deferred={scenario === 'deferred'} />
    default: return <RequestExample scenario={scenario} />
  }
}

function RequestExample({ scenario }: { scenario: Scenario }) {
  const [restored, setRestored] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const status = scenario.startsWith('http-') ? Number(scenario.slice(5)) : scenario === 'expired' ? 401 : scenario === 'forbidden' ? 403 : scenario === 'conflict' ? 409 : undefined
  const code = scenario === 'internet' || scenario === 'server' ? 'NETWORK' : scenario === 'timeout' ? 'TIMEOUT' : undefined
  const title = requestIssue({ status, code }, '현재 상태를 확인해 주세요.')
  const details = useMemo(() => fixtureDetails(title, scenario === 'expired' ? 'auth' : 'workout',
    { noRequest: status === undefined, status }), [title, scenario, status])
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const retry = () => {
    if (timer.current !== undefined) return
    setRefreshing(true)
    timer.current = window.setTimeout(() => { setRestored(true); setRefreshing(false) }, 350)
  }
  const [retryAt] = useState(() => status === 429 ? Date.now() + 5000 : undefined)
  const actions = <div className="stack">
    {scenario === 'forbidden' ? <Button onClick={retry}>돌아가기</Button> : <RefreshButton onRefresh={retry} loading={refreshing} retryAt={retryAt} />}
    <ErrorDetails details={details} />
  </div>
  return <AppShell tab="home" authenticated={false} onNavigate={noop}>
    {restored ? <StatusNotice>{scenario === 'expired' ? '로그인 상태를 확인했어요.' : '화면 정보를 확인했어요.'}</StatusNotice>
      : scenario === 'expired' ? <AuthSessionStatus checking={false} busy={refreshing} onRetry={retry} issue={{ code: 'AUTHENTICATION_REQUIRED', message: title, details }} />
        : scenario === 'internet' ? <><ConnectionBanner state="offline" title={title} description="현재 연결이 끊긴 것으로 표시돼요." />{actions}</>
          : <ContentError title={scenario === 'server' ? '홈을 불러오지 못했어요.' : title}
            description={scenario === 'server' ? title : undefined} action={actions} />}
  </AppShell>
}

const reportFaults: Partial<Record<Scenario, { error: () => AuthError; once?: boolean }>> = {
  'report-retry': { error: () => new AuthError('NETWORK', 0, 0, 'network'), once: true },
  'report-soon': { error: () => new AuthError('INQUIRY_TOO_SOON', 429, 5), once: true },
  'report-daily': { error: () => new AuthError('INQUIRY_DAILY_LIMIT', 429) },
  'report-open': { error: () => new AuthError('INQUIRY_OPEN_LIMIT', 429) },
  'report-account': { error: () => new AuthError('ACCOUNT_CHANGED', 409) },
}

/** The product error, details and inquiry dialog with only the server answer replaced. */
function ReportExample({ scenario }: { scenario: Scenario }) {
  const [member] = useState(() => {
    if (scenario === 'report-guest') return null
    const fault = reportFaults[scenario]
    let attempts = 0
    const submitInquiry = async () => {
      attempts++
      await new Promise(resolve => window.setTimeout(resolve, 700))
      if (fault && !(fault.once && attempts > 1)) throw fault.error()
    }
    return { state: { status: 'authenticated', userId: safeRequest }, controller: { submitInquiry } } as unknown as ContextType<typeof AuthContext>
  })
  return <AuthContext value={member}><RequestExample scenario="http-503" /></AuthContext>
}

function StartExample() {
  const [checked, setChecked] = useState(false)
  const [data] = useState(() => {
    const { routines, schedule } = reviewSample('normal')
    return { summaries: routines.map(routineSummary), routines: new Map(routines.map(routine => [routine.id, routine])),
      schedule: { version: schedule.version, assignments: schedule.presets[0].assignments } }
  })
  const title = '운동 시작 상태를 확인하지 못했어요.'
  const details = useMemo(() => fixtureDetails(title), [])
  return <AppShell tab="home" authenticated={false} onNavigate={noop}>
    {checked ? <StatusNotice>운동 시작 상태를 확인했어요.</StatusNotice>
      : <HomeView active={null} attempt busy={false} localReady issue={title} issueDetails={details} startUnconfirmed data={data}
        today="2026-12-14" canStart={false} onStart={async () => {}} onRetry={() => setChecked(true)}
        onResume={noop} onNavigate={noop} onOpen={noop} onRefresh={noop} />}
  </AppShell>
}

function EditorExample() {
  const [confirmed, setConfirmed] = useState(false)
  const [session] = useState(() => createWorkoutExample('done').initial)
  return <AppShell tab="home" authenticated={false} onNavigate={noop}>
    {confirmed ? <StatusNotice>운동 편집 권한을 확인했어요.</StatusNotice>
      : <WorkoutHandoff session={session} saved busy={false} definitions={exercises} onRefresh={noop}
        onTakeover={async () => { setConfirmed(true) }} />}
  </AppShell>
}

function WorkoutExample({ scenario }: { scenario: WorkoutScenario }) {
  const [fixture] = useState(() => createWorkoutExample(scenario === 'finish' ? 'done' : 'reps'))
  const { controller } = fixture
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
  const [ready, setReady] = useState(false)
  const view = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let current = true
    const prepare = async () => {
      await controller.open(fixture.initial, false)
      if (!current) return
      if (scenario === 'indexeddb') {
        fixture.failWrite()
        fixture.draft()
        await controller.settled()
      } else if (scenario === 'finish') {
        fixture.setFinishFault('lost')
        await controller.finish(Date.now())
        await controller.syncSettled()
        fixture.setFinishFault('none')
      } else {
        if (scenario === 'snapshot') fixture.loseSnapshotResponses()
        else fixture.failSnapshotReadback()
        await fixture.sync()
        await controller.syncSettled()
      }
      if (current) setReady(true)
    }
    void prepare()
    return () => { current = false; controller.stop() }
  }, [controller, fixture, scenario])
  useEffect(() => {
    // Use the same control available in the product to show the initial recovery details.
    if (ready && scenario !== 'finish') view.current?.querySelector<HTMLButtonElement>('[data-workout-save-status] ~ button[aria-haspopup="dialog"]')?.click()
  }, [ready, scenario])
  const workout = state.workout
  const summary = workout?.finish?.ack && fixture.remote()
  return <AppShell tab="home" authenticated={false} focused onNavigate={noop}>
    <div ref={view}>
      {!ready || !workout ? <p role="status">검수 항목을 준비하는 중입니다.</p>
        : summary ? <Front18Record session={summary} onBack={noop} />
          : <CombinationMemoProvider session={null} online={false}><LocalWorkoutView state={state} controller={controller}
            settings={{ ...reviewSettings, userId: workout.userId, dataGeneration: workout.dataGeneration }}
            definitions={exercises} manufacturers={manufacturers} activities={activities} timingVisible={false} /></CombinationMemoProvider>}
    </div>
  </AppShell>
}

function StartupExample() {
  // Reuse the shipped HTML and styles without running its bootstrap or importing its entry script.
  const style = appDocument.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? ''
  const startText = appDocument.match(/<main id="startup-error" hidden>\s*([\s\S]*?)<details>/)?.[1] ?? ''
  const details = useMemo(() => fixtureDetails('앱 화면을 열지 못했어요', 'app', { noRequest: true }), [])
  return <>
    <style>{style}</style>
    <main id="startup-error">
      <div dangerouslySetInnerHTML={{ __html: startText }} />
      <ErrorDetails details={details} />
    </main>
  </>
}

function RenderFailureExample(): never {
  throw new Error('Preview render failure')
}

type UpdateState = ComponentProps<typeof AppUpdateView>['state']
function UpdateExample({ deferred }: { deferred: boolean }) {
  const [state, setState] = useState<UpdateState>(() => ({ kind: 'optional', prompt: true, version: 'failed', applying: false,
    policy: { latestVersion: '0.9.3', minimumSupportedVersion: '0.4.1' }, issue: deferred ? 'other-windows' : 'download',
    issueDetails: deferred ? undefined : fixtureDetails('업데이트를 완료하지 못했어요.', 'pwa', { noRequest: true }) }))
  return <AppUpdateView currentVersion={app.version} state={state} onApply={() => setState(previous => ({ ...previous, prompt: false, version: 'current', issue: undefined }))}
    onDismiss={() => setState(previous => ({ ...previous, prompt: false }))}>
    <AppShell tab="settings" authenticated={false} onNavigate={noop}>
      <Card className="stack"><h2>앱 버전</h2><p>v{app.version}</p>
        <Button onClick={() => setState(previous => ({ ...previous, prompt: true, version: 'failed', issue: deferred ? 'other-windows' : 'download' }))}>업데이트 상태 보기</Button>
      </Card>
    </AppShell>
  </AppUpdateView>
}

function DetailsExample({ scenario }: { scenario: Scenario }) {
  const wrap = useRef<HTMLDivElement>(null)
  const details = useMemo(() => fixtureDetails(requestIssue({ status: 502 }, ''), 'workout',
    { received: scenario === 'received' || scenario === 'copy', noRequest: scenario === 'no-request', status: 502 }), [scenario])
  useEffect(() => { wrap.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.click() }, [])
  return <AppShell tab="settings" authenticated={false} onNavigate={noop}>
    <div ref={wrap}><ErrorDetails details={details} /></div>
  </AppShell>
}
