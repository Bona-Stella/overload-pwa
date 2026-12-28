import type { RecordModel } from './record-guide.ts'
import { useMemo, useState } from 'react'
import type { ReviewRecord } from './workout-model.ts'
import { StatisticsPanel } from '../../../src/features/statistics/StatisticsPanel.tsx'
import { StatisticsApi } from '../../../src/features/statistics/api.ts'
import type { Period, PlannedDay, TrendSelection } from '../../../src/features/statistics/api.ts'
import { WorkoutApi } from '../../../src/features/workout-online/api.ts'
import type { WorkoutTransport } from '../../../src/features/workout-online/api.ts'
import type { RegionCode, Routine, Session } from '../../../src/features/workout-online/types.ts'
import type { PresetSchedule } from '../../../src/features/workout-online/preset-schedule.ts'
import { WorkoutSummary } from '../../../src/features/workout-flow/WorkoutSummary.tsx'
import { summaryData } from '../../../src/features/workout-online/summary-data.ts'
import { manufacturers, scope as reviewScope, reviewToday } from './routine-samples.ts'
import { RecordDisplayContext } from '../../../src/features/statistics/RecordDisplayContext.ts'
import { deloadReviewBands, recordPreviewData, reviewRecordSession } from './record-data.ts'
import { previewClosedPage, previewRoutineCandidates, previewExerciseKey } from './closed-records.ts'
import { framed, previewOption } from './preview-mode.ts'
import { reviewResponse } from './review-read.ts'
import theme from '../../../src/app/theme.module.css'
import './preview-tools.css'
import { activitySample } from './activity-sample.ts'

const reads = { normal: '정상', empty: '빈 기록', loading: '느린 조회', error: '조회 오류' }

export function RecordPreview({ guide, onReady, routines, schedule, sessions, days, records = [], selected, onOpen, onBack, backLabel, initialPreset, enabled = true }: { guide?: RecordModel; onReady?: (ready: boolean) => void; routines: Routine[]; schedule: PresetSchedule; sessions: Session[]; days: PlannedDay[]; records?: ReviewRecord[]; selected?: string; onOpen: (id: string) => void; onBack: () => void; backLabel?: string; initialPreset?: string; enabled?: boolean }) {
 const scope = guide?.scope ?? reviewScope
 const work03 = !!guide || new URLSearchParams(location.search).get('work03') === '1'
 const [deload, setDeload] = useState(() => guide?.deload ?? new URLSearchParams(location.search).get('mode') === 'deload')
 const [fault,setFault]=useState(() => new URLSearchParams(location.search).get('record-loading') === '1' ? 'loading' : guide ? 'normal' : previewOption('records', reads, 'normal'))
 const general = useMemo(() => guide?.fixture ?? recordPreviewData(routines, schedule, sessions, days, fault === 'empty', records.map(reviewRecordSession), false, work03), [guide, routines, schedule, sessions, days, fault, records, work03])
 const fixture = useMemo(() => !guide && deload ? recordPreviewData(routines, schedule, sessions, days, fault === 'empty', [], true) : general,
  [guide, deload, general, routines, schedule, sessions, days, fault])
 const preview = useMemo(() => {
  if (deload) return { ...fixture, growth: general.growth, growthCandidates: general.growthCandidates }
  if (!guide && fault === 'normal' && new URLSearchParams(window.location.search).get('activity-demo') === 'states')
   return { ...fixture, activity: activitySample(fixture, routines) }
  return fixture
 }, [guide, fixture, general, routines, fault, deload])
 const {statistics,workout}=useMemo(()=>{
  const transport:WorkoutTransport={workoutRequest:async(_user,path,method,_body,signal)=>{
   await new Promise<void>((resolve,reject)=>{const timer=setTimeout(resolve,guide?.id==='loading'?1000:fault==='loading'?framed?2**31-1:4000:30);signal?.addEventListener('abort',()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'))},{once:true})})
   if(fault==='error')throw Error('Synthetic read error')
   if(method!=='GET')throw Error('Review transport is read-only')
   const url=new URL(path,'http://review.invalid')
   const candidateRead = (window as Window & { __reviewCandidateRead?: (query: URLSearchParams) => Promise<void> }).__reviewCandidateRead
   if (url.pathname.endsWith('/closed/routine-candidates') || url.pathname.endsWith('/performed-exercises')) await candidateRead?.(url.searchParams)
   let data:unknown
   const range={fromDate:url.searchParams.get('fromDate')!,toDateExclusive:url.searchParams.get('toDateExclusive')!}
   if(url.pathname==='/api/v1/statistics/overview') {
    guide?.checkOverview()
    const readAudit = (window as Window & { __reviewCalendarRead?: (range: Period) => Promise<void> }).__reviewCalendarRead
    if (range.fromDate.endsWith('-01') && range.toDateExclusive.endsWith('-01')) await readAudit?.(range)
    data=fixture.overview(range)
   }
   else if(url.pathname==='/api/v1/statistics/deload-record-dates')data={...scope,dates:fixture.sessions.map(session=>session.workoutDate)}
   else if(url.pathname==='/api/v1/statistics/trend')data=fixture.trend(range,{dimension:url.searchParams.get('dimension'),target:url.searchParams.get('target') ?? undefined} as TrendSelection)
   else if(url.pathname==='/api/v1/statistics/performed-exercises') {
    const term = url.searchParams.get('q') ?? '', region = (url.searchParams.get('regionCode') ?? 'ALL') as RegionCode | 'ALL'
    const rows = fixture.performed(range.fromDate ? range : undefined, term, region)
    if (url.searchParams.get('kind') === 'ALL' && region === 'ALL') {
     for (const session of fixture.sessions.filter(session => session.status !== 'ACTIVE' && !session.deletedAt)) {
      for (const result of session.snapshot.state.cardioResults.filter(result => result.status === 'COMPLETED')) {
       const plan = session.snapshot.state.appliedPlan.cardioActivities.find(activity => activity.sessionActivityId === result.sessionActivityId)?.plan
       if (!plan?.name.toLowerCase().includes(term.toLowerCase())) continue
       const id = plan.standardExerciseId ?? plan.activityId
       if (!id) continue
       const key = previewExerciseKey(id)
       const index = rows.findIndex(row => row.key === key)
       const row = { key, name: plan.name, kind: 'CARDIO' as const, standardExerciseId: plan.standardExerciseId ?? null, aliases: [],
        manufacturerId: null, loadType: null, cardioActivityId: plan.activityId ?? null, regionCode: null, hasMuscleInfo: false, lastPerformedAt: result.occurredAt }
       if (index < 0) rows.push(row)
       else if (rows[index].lastPerformedAt < result.occurredAt) rows[index] = row
      }
     }
     rows.sort((a,b)=>b.lastPerformedAt.localeCompare(a.lastPerformedAt)||a.key.localeCompare(b.key))
    }
    const start=Number(url.searchParams.get('cursor') ?? 0), limit=20
    data={...scope,range:range.fromDate?range:{fromDate:null,toDateExclusive:null},items:rows.slice(start,start+limit),nextCursor:start+limit<rows.length?String(start+limit):null}
   }
   else if(url.pathname.endsWith('/closed/routine-candidates'))data=previewRoutineCandidates(scope,url.searchParams,fixture.sessions)
   else if(url.pathname.endsWith('/closed')) {
    const readAudit = (window as Window & { __reviewHistoryRead?: (query: URLSearchParams) => Promise<boolean | void> }).__reviewHistoryRead
    const page = previewClosedPage(scope,url.searchParams,fixture.today,'Asia/Seoul',fixture.sessions)
    data = await readAudit?.(url.searchParams) ? { ...page, sessions: [], nextCursor: null } : page
   }
   else data=routines.find(r=>r.id===url.pathname.split('/').at(-1))
   return reviewResponse(data,data?200:404)
  }}
  return {statistics:new StatisticsApi(transport),workout:new WorkoutApi(transport)}
 },[guide,scope,fixture,routines,fault])
 const record=fixture.sessions.find(s=>s.id===selected) ?? general.sessions.find(s=>s.id===selected) ?? fixture.evidence.find(s=>s.id===selected)
 return <RecordDisplayContext value={preview}><div className={work03?theme.theme:undefined} data-theme={work03?(deload?'deload':'normal'):undefined}>
  {record && <div data-detail-id={record.id} data-ended-at={record.endedAt}><WorkoutSummary {...summaryData(record,fixture.definitions)} detail manufacturers={manufacturers} onBack={onBack} backLabel={backLabel} /></div>}
  {(!record || guide) && <div hidden={!!record}>
  {!guide && <details className="record-preview-controls" data-preview-tools><summary>합성 데이터 시연 설정</summary><label>기록 조회 시연<select value={fault} onChange={e=>setFault(e.target.value as keyof typeof reads)}>{Object.entries(reads).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></details>}
  {work03 && !guide && <label data-preview-tools>기록 모드<select value={deload?'deload':'general'} onChange={event=>setDeload(event.target.value==='deload')}><option value="general">일반</option><option value="deload">디로딩</option></select></label>}
  <StatisticsPanel onNavigationReady={onReady} enabled={enabled} sessionScope={work03?(deload?'DELOAD':'GENERAL'):undefined}
    calendarBands={work03 ? { bands: deloadReviewBands, ready: true } : undefined}
    initialPreset={initialPreset} api={statistics} workoutApi={workout} scope={scope} schedule={{...schedule,timeZone:'Asia/Seoul',appliedVersion:'1',appliedAt:(guide?.today ?? reviewToday)+'T00:00:00Z',nextRotationAt:null,renameSupported:true}} refreshKey={fault} onOpen={onOpen} onInvalid={()=>{}} />
 </div>}</div></RecordDisplayContext>
}
