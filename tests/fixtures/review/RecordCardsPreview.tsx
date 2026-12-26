import { useState } from 'react'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { Button, Field } from '../../../src/components/ui.tsx'
import { ContentError, EmptyState } from '../../../src/components/common-ui/ContentFeedback.tsx'
import { FeedbackIcon } from '../../../src/components/common-ui/FeedbackIcon.tsx'
import { RefreshButton } from '../../../src/components/common-ui/RefreshButton.tsx'
import { AccountIcon } from '../../../src/features/auth/AccountDetailUi.tsx'
import type { Overview } from '../../../src/features/statistics/api.ts'
import { selectedPeriod } from '../../../src/features/statistics/period-selection.ts'
import { WeeklySummaryCard } from '../../../src/features/statistics/StatisticsPanel.tsx'
import recordStyles from '../../../src/features/statistics/RecordMain.module.css'
import { emptyOverviewGroups } from './overview-groups.ts'
import { usePreviewHref } from './preview-tier.ts'
import { reviewToday, scope } from './routine-samples.ts'
import { framed, previewOption } from './preview-mode.ts'
import styles from './CommonUiPreview.module.css'

const scenarios = {
  first: '완료 이력 없음',
  past: '과거 기록만 있음 · 이번 주 계획 없음',
  zero: '이번 주 계획 있음 · 완료 없음',
  trained: '이번 주 계획과 완료 기록 있음',
  free: '이번 주 자유 운동만 완료',
  unknown: '일정 이력 일부 누락',
  loading: '첫 조회 중',
  failure: '첫 조회 실패',
} as const
type Scenario = keyof typeof scenarios

const week = selectedPeriod({ mode: 'week', anchor: reviewToday })

function sampleOverview(state: Scenario): Overview | null {
  if (state === 'loading' || state === 'failure') return null
  const hasWorkoutThisWeek = state === 'trained' || state === 'free'
  const noPlannedWorkouts = state === 'past' || state === 'free'
  const missingPlan = state === 'unknown'
  return {
    ...emptyOverviewGroups(), hasCompletedWorkout: state !== 'first',
    completedSessions: state === 'free' ? 2 : state === 'trained' ? 1 : 0,
    noPlannedWorkouts, effectiveWorkoutDays: missingPlan ? null : state === 'trained' ? '1' : '0',
    unknownPlanDays: missingPlan ? 1 : 0, unverifiableDays: 0, plannedDays: [], cardioByKind: [],
    plannedCardioMs: missingPlan ? null : '0',
    statistics: {
      ...scope, ...week, planCoverage: missingPlan ? 'PARTIAL_SCHEDULE_HISTORY' : 'FULL_SCHEDULE_HISTORY',
      plannedWorkoutDays: missingPlan ? null : noPlannedWorkouts ? 0 : 3,
      routineAchievementPercent: missingPlan || noPlannedWorkouts ? null : state === 'trained' ? '33.333333' : '0',
      summary: { plannedSets: noPlannedWorkouts || missingPlan ? '0' : '24', completedSets: hasWorkoutThisWeek ? '12' : '0',
        reps: hasWorkoutThisWeek ? '120' : '0', volumeLoadKg: hasWorkoutThisWeek ? '2400' : null, setsWithoutVolume: '0' },
      officialWorkoutMs: hasWorkoutThisWeek ? '1800000' : '0', cardioActiveMs: hasWorkoutThisWeek ? '305000' : '0',
      cardioWorkoutDays: hasWorkoutThisWeek ? '1' : '0', days: [], exercises: [], cardio: [],
    },
  }
}

export default function RecordCardsPreview() {
  const href = usePreviewHref()
  const [scenario, setScenario] = useState(() => previewOption<Scenario>('state', scenarios, 'first'))
  const query = new URLSearchParams(location.search)
  const [deload, setDeload] = useState(query.get('theme') === 'deload')
  const emptyCards = query.has('emptyCards')
  return <AppShell tab="history" onNavigate={() => {}} authenticated focused displayTheme={deload ? 'deload' : 'normal'}>
    <header className={styles.intro} data-preview-tools>
      <a href={href()}>공통 UI 프리뷰</a>
      <h1>주간 요약·빈 카드</h1>
      <p>검수용 예시 데이터</p>
    </header>
    {!(framed && emptyCards) && <div className={styles.section}>
      <div data-preview-tools className="stack"><div role="group" aria-label="운동 모드" className={styles.controls}>
        <Button aria-pressed={!deload} onClick={() => setDeload(false)}>일반</Button>
        <Button aria-pressed={deload} onClick={() => setDeload(true)}>디로딩</Button>
      </div>
      <Field label="요약 상태">
        <select value={scenario} onChange={event => setScenario(event.target.value as Scenario)}>
          {Object.entries(scenarios).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </Field></div>
      <section className={`statistics record-screen ${recordStyles.main}`} aria-label="주간 요약 카드 프리뷰">
        <WeeklySummaryCard week={week} planning={sampleOverview(scenario)} issue={scenario === 'failure'
          ? <ContentError embedded title="운동 통계를 불러오지 못했어요." action={<RefreshButton onRefresh={() => setScenario('trained')} />} />
          : undefined} />
      </section>
      {scenario === 'first' && <div data-preview-tools><Button variant="secondary" onClick={() => setScenario('trained')}>첫 운동 완료 예시</Button></div>}
    </div>}
    {(!framed || emptyCards) && <section className={styles.section} aria-label="공통 빈 카드 프리뷰">
      <h2 data-preview-tools>공통 빈 카드</h2>
      <EmptyState icon={<FeedbackIcon name="routine" size={24} />} title="등록된 루틴이 없어요" description="첫 번째 루틴을 만들어 보세요." />
      <EmptyState icon={<FeedbackIcon name="record" size={24} />} title="아직 운동 기록이 없어요" />
      <EmptyState icon={<FeedbackIcon name="routine" size={24} />} title="분석할 주간 일정이 없어요" />
      <EmptyState icon={<AccountIcon name="devices" />} title="다른 기기에 로그인되어 있지 않아요" />
    </section>}
  </AppShell>
}
