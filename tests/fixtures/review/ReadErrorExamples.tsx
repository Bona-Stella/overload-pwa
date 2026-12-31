import { useEffect, useRef, useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import type { ErrorDetailsData } from '../../../src/app/request-issue.ts'
import { RecordSubpageHeader } from '../../../src/components/RecordSubpageHeader.tsx'
import { Card } from '../../../src/components/ui.tsx'
import { ReadError } from '../../../src/components/common-ui/ContentFeedback.tsx'
import { RecentWorkoutHeading } from '../../../src/components/common-ui/RecentWorkoutHeading.tsx'
import { RefreshButton } from '../../../src/components/common-ui/RefreshButton.tsx'
import { Toast } from '../../../src/components/common-ui/Toast.tsx'
import { useReadRecoveryToast } from '../../../src/components/common-ui/useReadRecoveryToast.ts'
import homeStyles from '../../../src/features/home/Home.module.css'
import { reviewRead } from './review-read.ts'

type ReadErrorScreen = 'read-section' | 'read-section-loading' | 'read-section-failed' | 'read-section-wait'
  | 'read-page' | 'read-page-loading' | 'read-page-details'
const noop = () => {}

function useExampleRead(scenario: ReadErrorScreen) {
  const [ready, setReady] = useState(false)
  const [reading, setReading] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [retryAt] = useState(() => scenario === 'read-section-wait' ? Date.now() + 60_000 : undefined)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const loading = reading || scenario.endsWith('-loading')
  const recovery = useReadRecoveryToast('read-error', loading ? 'pending' : ready ? 'ready' : 'failed')
  const read = () => {
    const abort = request.current = new AbortController()
    setReading(true)
    setFailure(null)
    void reviewRead(abort.signal, () => { if (scenario === 'read-section-failed') throw new TypeError('Preview response unavailable') })
      .then(() => setReady(true), () => { if (!abort.signal.aborted) setFailure('연결할 수 없어요. 다시 시도해 주세요.') })
      .finally(() => { if (!abort.signal.aborted) setReading(false) })
  }
  return { ready, toast: <Toast toast={recovery.toast} onDismiss={recovery.dismiss} bottomClearance="var(--tabs-height, 56px)" />,
    retry: <RefreshButton appearance="retry" loading={loading} failure={failure} retryAt={retryAt} onRefresh={() => recovery.retry(read)} /> }
}

/** The shared read error in a section and on an empty screen, with each state of its button. */
export function ReadErrorExample({ scenario, details }: { scenario: ReadErrorScreen; details: ErrorDetailsData }) {
  return scenario.startsWith('read-section') ? <SectionExample scenario={scenario} />
    : <PageExample scenario={scenario} details={scenario === 'read-page-details' ? details : undefined} />
}

function SectionExample({ scenario }: { scenario: ReadErrorScreen }) {
  const week = useExampleRead(scenario)
  const recent = useExampleRead('read-section')
  return <AppShell tab="home" authenticated onNavigate={noop}>
    <section className={homeStyles.home} aria-label="홈">
      <Card aria-label="이번 주 일정">
        <div className={homeStyles.weekTitle}><h2>이번 주 일정</h2></div>
        {week.ready ? <p className="muted small">가슴·삼두 · 등·이두 · 하체</p> : <ReadError action={week.retry} />}
      </Card>
      <section aria-label="최근 운동" className={homeStyles.recent}>
        <RecentWorkoutHeading onViewAll={noop} />
        <Card>{recent.ready ? <p className="muted small">12.26 · 가슴·삼두</p> : <ReadError action={recent.retry} />}</Card>
      </section>
    </section>
    {week.toast}{recent.toast}
  </AppShell>
}

function PageExample({ scenario, details }: { scenario: ReadErrorScreen; details?: ErrorDetailsData }) {
  const guide = useExampleRead(scenario)
  return <AppShell tab="settings" authenticated focused onNavigate={noop}>
    <RecordSubpageHeader title="사용 가이드" backLabel="설정으로" onBack={noop} />
    {guide.ready ? <Card><h2>루틴 만들기</h2></Card>
      : <ReadError layout="page" title="가이드를 불러오지 못했어요" details={details} action={guide.retry} />}
    {guide.toast}
  </AppShell>
}
