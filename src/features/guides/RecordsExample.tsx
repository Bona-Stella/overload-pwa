import { lazy, Suspense, useMemo, useState } from 'react'
import { Card } from '../../components/ui.tsx'
import { SearchDetailContext } from '../../components/search-detail-context.ts'
import { SearchList } from '../../components/SearchList.tsx'
import { RecentWorkoutHeading } from '../../components/common-ui/RecentWorkoutHeading.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { SessionRecordCard } from '../history/RecordFeed.tsx'
import { initialActivitySearch } from '../statistics/useActivityTrend.ts'
import { StatisticsView } from '../statistics/StatisticsPanel.tsx'
import { MuscleAnalysisContent } from '../statistics/MuscleAnalysis.tsx'
import styles from '../statistics/RecordMain.module.css'
import { GuideLayer } from './GuideLayer.tsx'
import { ExamplePage } from './GuideRun.tsx'
import { ExampleSummary } from './ExampleSummary.tsx'
import type { ExampleProps } from './guide-run.ts'
import { recordExamples } from './record-examples.ts'
import { recordSteps } from './records.ts'

const GrowthGraph = lazy(async () => ({ default: (await import('../statistics/GrowthPanel.tsx')).GrowthGraph }))
const titles = { activity: '운동 현황', plan: '주간 근육 계획', muscles: '주간 근육 통계', growth: '성장 추적', history: '전체 운동 이력' }

export default function RecordsExample(run: ExampleProps) {
  const [{ cards, today, recent, overview, analysis, growth, exercises, trendFor }] = useState(recordExamples)
  const [activity, setActivity] = useState(initialActivitySearch)
  const steps = useMemo(() => recordSteps(recent[0].row.id), [recent])
  const [screen, open] = useState<'summary' | keyof typeof titles>('summary')
  const [id, select] = useState<string>()
  const [query, search] = useState('')
  const [filter, choose] = useState('')
  const [scope, setScope] = useState('routine')
  const [showAll, include] = useState(false)
  const [guide, save] = useState<{ enabled: boolean; mode: 'baseline' | 'focus' }>({ enabled: false, mode: 'baseline' })
  const [view, setView] = useState({ tab: 'groups', metric: 'sets' })
  const item = cards.find(entry => entry.row.id === id)
  const back = () => item ? select(undefined) : open('summary')
  const name = (entry: typeof cards[number]) => scope === 'routine' ? entry.row.routineName : entry.exercise
  const candidates = [...new Set(cards.map(name))].filter(text => text.includes(query.trim()))
  const list = (rows: typeof cards) => <div className="stack">{rows.map(({ row }) =>
    <SessionRecordCard key={row.id} row={row} onOpen={select} />)}</div>
  const history = () => open('history')
  const stats = <StatisticsView data={overview.statistics} planning={overview} screen={screen} today={today}
    activityReads={screen === 'activity' ? { search: activity, setSearch: setActivity, exercises,
      trend: trendFor(activity.selected), trendLabel: activity.selectedName } : undefined}
    onScreen={open} onOpen={select} onHistory={history} />
  if (item) return <ExamplePage key="detail" run={run} onBack={back}>
    <ExampleSummary date={item.row.workoutDate} name={item.row.routineName} exercise={item.exercise}
      results={item.results} detail onBack={back} />
  </ExamplePage>
  if (screen !== 'summary') return <ExamplePage key={screen} run={run} onBack={back}>
    <RecordSubpageHeader title={titles[screen]} onBack={back} />
    {screen === 'history' && <section className="stack record-feed" aria-label="전체 운동 이력">
      <Card>
        <SearchList label="운동 기록 검색" scopes={[{ id: 'routine', name: '루틴' }, { id: 'exercise', name: '운동' }]}
          scope={scope} onScope={next => { setScope(next); choose(''); search('') }}
          query={query} onQuery={search} selected={filter || undefined} onClear={() => { choose(''); search('') }}
          options={candidates.map(text => ({ id: text, name: text, description: scope === 'routine' ? '루틴' : '운동' }))}
          onSelect={value => { choose(value); search('') }} />
      </Card>
      {list(cards.filter(entry => !filter || name(entry) === filter))}
    </section>}
    {screen === 'activity' && <SearchDetailContext.Provider value={({ exerciseId }) => {
      const record = recent.find(entry => entry.standardId === exerciseId)
      if (record) select(record.row.id)
    }}>
      <div className="stack record-statistics-body">{stats}</div>
    </SearchDetailContext.Provider>}
    {screen === 'growth' && <Card><h2>벤치 프레스</h2><Suspense fallback={<p role="status">차트를 준비하고 있어요.</p>}>
      <GrowthGraph points={growth} zone="Asia/Seoul" />
    </Suspense></Card>}
    {(screen === 'plan' || screen === 'muscles') && <MuscleAnalysisContent data={screen === 'plan' ? { ...analysis, total: overview.statistics.summary.plannedSets } : analysis}
      plan={screen === 'plan'} presets={[{ id: 'week', name: '기본 주간 일정' }]} selected="week"
      view={view} setView={setView} showAll={showAll} setShowAll={include}
      growth={{ ...guide, save: (enabled, mode) => save({ enabled, mode }) }} />}
  </ExamplePage>
  return <GuideLayer run={run} steps={steps}>
    <section className={`stack statistics record-screen ${styles.main}`} aria-label="운동 기록·분석" data-tab-overview>
      <div className="stack record-statistics-body">
        {stats}
        <section className={`recent-records ${styles.recent}`}>
          <section className="stack record-feed" aria-label="최근 7일 운동 기록">
            <RecentWorkoutHeading onViewAll={history} />
            {list(recent)}
          </section>
        </section>
      </div>
    </section>
  </GuideLayer>
}
