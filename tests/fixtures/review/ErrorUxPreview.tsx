import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { errorDetails, requestIssue } from '../../../src/app/request-issue.ts'
import { StatusNotice } from '../../../src/components/ui.tsx'
import { ReadError } from '../../../src/components/common-ui/ContentFeedback.tsx'
import { ErrorDetails } from '../../../src/components/common-ui/ErrorDetails.tsx'
import { RefreshButton } from '../../../src/components/common-ui/RefreshButton.tsx'
import { NoticeButton } from '../../../src/components/common-ui/NoticeButton.tsx'
import { RenderBoundary } from '../../../src/diagnostics/RenderBoundary.tsx'
import { AuthContext } from '../../../src/features/auth/context.ts'
import { AuthSessionStatus } from '../../../src/features/auth/AuthSessionStatus.tsx'
import { LocalWorkoutView } from '../../../src/features/workout-local/LocalWorkoutFlow.tsx'
import { CombinationMemoProvider } from '../../../src/features/workout-online/CombinationMemo.tsx'
import { WorkoutHandoff } from '../../../src/features/workout-online/WorkoutHandoff.tsx'
import appDocument from '../../../index.html?raw'
import app from '../../../package.json'
import { inquiryMember } from './inquiry-mock.ts'
import { createWorkoutExample } from './front18-workout.ts'
import { activities, exercises, manufacturers } from './routine-samples.ts'
import { reviewSettings } from './workout-model.ts'
import { Front18Record } from './Front18Records.tsx'
import { ReadErrorExample } from './ReadErrorExamples.tsx'
import { DemoEndExample, KeptExample, RestoredExample, StartExample } from './RecoveryExamples.tsx'
import { offlineStore } from '../../../src/features/workout-local/offline.ts'

const reportAnswers = { 'report-sent': 'sent', 'report-retry': 'retry', 'report-soon': 'soon',
  'report-daily': 'daily', 'report-open': 'open', 'report-account': 'account' } as const
const screens = ['internet', 'server', 'timeout', 'http-500', 'http-502', 'http-503', 'http-504', 'http-429', 'expired', 'forbidden', 'conflict',
  'editor', 'start', 'snapshot', 'finish', 'readback', 'indexeddb', 'startup', 'render', 'received', 'unconfirmed', 'no-request', 'report-guest',
  'start-started', 'start-check-failed', 'start-expired', 'finish-refused', 'finish-refused-clock',
  'kept', 'kept-failed', 'restored', 'restored-failed', 'render-reopen', 'demo-closed', 'demo-expired', 'demo-limited',
  'read-section', 'read-section-loading', 'read-section-failed', 'read-section-wait', 'read-page', 'read-page-loading', 'read-page-details',
  ...Object.keys(reportAnswers) as (keyof typeof reportAnswers)[]] as const
type Scenario = typeof screens[number]
type WorkoutScenario = 'snapshot' | 'finish' | 'finish-refused' | 'finish-refused-clock' | 'readback' | 'indexeddb'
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

// The real check reads IndexedDB. The app may be opened again only while nothing is unsent.
const renderFrame = new URLSearchParams(location.search).get('errorFrame')
if (renderFrame?.startsWith('render')) offlineStore.hasProtectedUpdateData = async () => renderFrame === 'render'

const startTitle = '운동 시작 상태를 확인하지 못했어요.'
const startDetails = fixtureDetails(startTitle)

/** Shows the product screen for one error. The catalog lists every address. */
export default function ErrorUxPreview() {
  const requested = new URLSearchParams(location.search).get('errorFrame')
  const scenario = screens.find(value => value === requested)
  switch (scenario) {
    case undefined: return null
    case 'start': case 'start-started': case 'start-check-failed': case 'start-expired':
      return <StartExample scenario={scenario} title={startTitle} details={startDetails} />
    case 'kept': case 'kept-failed': return <KeptExample failed={scenario === 'kept-failed'} />
    case 'restored': case 'restored-failed': return <RestoredExample failed={scenario === 'restored-failed'} />
    case 'demo-closed': case 'demo-expired': case 'demo-limited': return <DemoEndExample scenario={scenario} />
    case 'read-section': case 'read-section-loading': case 'read-section-failed': case 'read-section-wait':
    case 'read-page': case 'read-page-loading': case 'read-page-details':
      return <ReadErrorExample scenario={scenario} details={startDetails} />
    case 'snapshot': case 'finish': case 'finish-refused': case 'finish-refused-clock': case 'readback': case 'indexeddb':
      return <WorkoutExample scenario={scenario} />
    case 'editor': return <EditorExample />
    case 'startup': return <StartupExample />
    case 'render': case 'render-reopen': return <RenderBoundary><RenderFailureExample /></RenderBoundary>
    case 'received': case 'unconfirmed': case 'no-request': return <DetailsExample scenario={scenario} />
    default: return scenario.startsWith('report-') ? <ReportExample scenario={scenario} /> : <RequestExample scenario={scenario} />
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
  return <AppShell tab="home" authenticated={false} onNavigate={noop}>
    {restored ? <StatusNotice>{scenario === 'expired' ? '로그인 상태를 확인했어요.' : '화면 정보를 확인했어요.'}</StatusNotice>
      : scenario === 'expired' ? <AuthSessionStatus checking={false} busy={refreshing} onRetry={retry} issue={{ code: 'AUTHENTICATION_REQUIRED', message: title, details }} />
        : <ReadError layout="page" title={scenario === 'server' ? '홈을 불러오지 못했어요' : title} details={details} action={scenario === 'forbidden'
          ? <NoticeButton onClick={retry}>돌아가기</NoticeButton> : <RefreshButton appearance="retry" onRefresh={retry} loading={refreshing} retryAt={retryAt} />} />}
  </AppShell>
}

/** The product error, details and inquiry dialog with only the server answer replaced. */
function ReportExample({ scenario }: { scenario: Scenario }) {
  const [member] = useState(() => scenario in reportAnswers
    ? inquiryMember(reportAnswers[scenario as keyof typeof reportAnswers]) : null)
  return <AuthContext value={member}><RequestExample scenario="http-503" /></AuthContext>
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
  const [fixture] = useState(() => createWorkoutExample(scenario.startsWith('finish') ? 'done' : 'reps'))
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
      } else if (scenario === 'finish-refused' || scenario === 'finish-refused-clock') {
        // The reviewer presses the product's own finish button, so the screen reacts as it does in the app.
        fixture.setFinishFault(scenario === 'finish-refused' ? 'reject-record' : 'reject')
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
    if (ready && !scenario.startsWith('finish')) view.current?.querySelector<HTMLButtonElement>('button[aria-label$="데이터 상태 확인"]')?.click()
  }, [ready, scenario])
  const workout = state.workout
  const summary = workout?.finish?.ack && fixture.remote()
  return <AppShell tab="home" authenticated={false} focused onNavigate={noop}>
    <div ref={view}>
      {!ready || !workout ? <p role="status">검수 항목을 준비하고 있어요.</p>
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
  const content = (appDocument.match(/<main id="startup-error" hidden>([\s\S]*?)<\/main>/)?.[1] ?? '')
    .replace('<p id="startup-error-information">앱 화면을 열지 못했어요', `<p id="startup-error-information" style="white-space: pre-line">${[
      '앱 화면을 열지 못했어요', '오류 코드 · ASSET', '이벤트 · client.boot.failed', '발생 시각 · 2026. 12. 30. 오후 10:02:46 (Asia/Seoul)',
      '기능 · 앱 화면', '앱 버전 · v0.16.1', '실행 유형 · 설치 앱', '파일 · index-a1b2c3d4.js', '연결 · 응답 없음'].join('\n')}`)
  return <>
    <style>{style}</style>
    <main id="startup-error" dangerouslySetInnerHTML={{ __html: content }} />
  </>
}

function RenderFailureExample(): never {
  throw new Error('Preview render failure')
}

function DetailsExample({ scenario }: { scenario: Scenario }) {
  const wrap = useRef<HTMLDivElement>(null)
  const details = useMemo(() => fixtureDetails(requestIssue({ status: 502 }, ''), 'workout',
    { received: scenario === 'received', noRequest: scenario === 'no-request', status: 502 }), [scenario])
  useEffect(() => { wrap.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')?.click() }, [])
  return <AppShell tab="settings" authenticated={false} onNavigate={noop}>
    <div ref={wrap}><ErrorDetails details={details} /></div>
  </AppShell>
}
