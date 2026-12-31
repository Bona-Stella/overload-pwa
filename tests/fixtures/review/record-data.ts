import { emptyOverviewGroups } from './overview-groups.ts'
import type { ReviewRecord } from './workout-model.ts'
import type { AchievementCounts, FrontBackSplit, InitialPlan, PplSplit, RegionCode, Routine, Session, StandardExercise } from '../../../src/features/workout-online/types.ts'
import type { PresetSchedule } from '../../../src/features/workout-online/preset-schedule.ts'
import type { ActivityTrend, Period, PerformedExercise, PlannedDay, TrendSelection, WeightStats } from '../../../src/features/statistics/api.ts'
import type { AnalysisData, AnalysisRow } from '../../../src/features/statistics/muscle-analysis.ts'
import type { RecordPreviewData } from '../../../src/features/statistics/RecordDisplayContext.ts'
import { muscleGroups } from '../../../src/features/statistics/muscle-analysis.ts'
import { addDays } from '../../../src/features/home/model.ts'
import { reviewToday, scope as reviewScope } from './routine-samples.ts'
import type { DeloadBand } from '../../../src/features/deload/presentation.ts'
import { browseExercises } from '../../../src/features/workout-online/catalog-browse.ts'
import { setVolume } from '../../../src/features/workout-online/record-summary.ts'
import { sumDecimals } from '../../../src/features/statistics/display-decimal.ts'

const uid = (n: number) => '20000000-0000-4000-8000-' + String(n).padStart(12,'0')
function sampleMonth(offset: number) {
 const date = new Date(reviewToday.slice(0, 7) + '-01T12:00:00Z')
 date.setUTCMonth(date.getUTCMonth() + offset)
 return date.toISOString().slice(0, 7)
}

/** The plan the server seals into a deload workout: no routine, no approved weight, and the copied plan it came from. */
function deloadPlan({ initialPlan, startedTimeZone }: Session, routineName: string, periodId: string, planId: string, date: string): InitialPlan {
 const { schemaVersion, routineVersion, cardioActivities } = initialPlan
 const weightExercises = initialPlan.weightExercises.map(exercise => ({ ...exercise, approvedWeightKg: null }))
 return { schemaVersion, routineVersion, cardioActivities, weightExercises, routineId: null, routineName, deloadOrigin: {
  periodId, planId, version: routineVersion, date, timeZone: startedTimeZone,
  content: { label: routineName, weights: weightExercises.map(exercise => ({ ...exercise, id: exercise.sourcePlacementId, deletedAt: null })),
   cardio: cardioActivities.map(({ sourcePlacementId, plan }) => ({ id: sourcePlacementId, plan, deletedAt: null })) },
  initialSource: { label: routineName, date, weights: [], cardio: [] },
 } }
}

export const deloadReviewBands: DeloadBand[] = [
 { id: uid(9100), from: sampleMonth(-1) + '-08', through: sampleMonth(-1) + '-08' },
 { id: uid(9101), from: sampleMonth(-1) + '-26', through: sampleMonth(0) + '-02' },
 { id: uid(9102), from: sampleMonth(-3) + '-10', through: sampleMonth(-3) + '-16' },
 { id: uid(9103), from: sampleMonth(-4) + '-27', through: sampleMonth(-3) + '-02' },
]

const muscleNames = [
 [2,'대흉근 중부','CHEST'],[5,'광배근','BACK'],[8,'중부승모근','BACK'],
 [12,'전면삼각근','SHOULDERS'],[13,'측면삼각근','SHOULDERS'],[14,'후면삼각근','SHOULDERS'],
 [20,'이두근','ARMS'],[23,'삼두근','ARMS'],[28,'대퇴사두근','LEGS'],[29,'햄스트링','LEGS'],
 [30,'대둔근','LEGS'],[38,'복직근','CORE'],
] as const
const muscles = muscleNames.map(([id,name,groupCode]) => ({id:'d3200000-0000-4000-8000-'+String(id).padStart(12,'0'),name,groupCode}))
const specs: [string,RegionCode,FrontBackSplit,PplSplit,number[],number[]][] = [
 ['벤치 프레스','CHEST','FRONT','PUSH',[0],[3,7]],
 ['바벨 스쿼트','LEGS','FRONT','LEGS',[8],[9,10]],
 ['랫 풀다운','BACK','BACK','PULL',[1],[6]],
 ['인클라인 덤벨 프레스','CHEST','FRONT','PUSH',[0],[3,7]],
 ['시티드 케이블 로우','BACK','BACK','PULL',[1,2],[6,5]],
 ['숄더 프레스','SHOULDERS','FRONT','PUSH',[3],[4,7]],
 ['사이드 레터럴 레이즈','SHOULDERS','FRONT','PUSH',[4],[]],
 ['덤벨 컬','ARMS','FRONT','PULL',[6],[]],
 ['케이블 푸시다운','ARMS','FRONT','PUSH',[7],[]],
 ['레그 컬','LEGS','BACK','LEGS',[9],[]],
 ['레그 프레스','LEGS','FRONT','LEGS',[8],[10]],
 ['크런치','CORE','FRONT','PUSH',[11],[]],
]
function withPreviewAchievement(session: Session): Session {
 const { performedSets, cardioResults } = session.snapshot.state
 const details: Session['achievementDetails'] = []
 const weight: AchievementCounts = { planned:session.initialPlan.weightExercises.length, completed:0, unknown:0 }
 const cardio: AchievementCounts = { planned:session.initialPlan.cardioActivities.length, completed:0, unknown:0 }
 for (const exercise of session.initialPlan.weightExercises) {
   const done = performedSets.filter(set => set.sessionExerciseId === exercise.sessionExerciseId).length >= exercise.setCount
   if (done) weight.completed++
   details.push({sessionExerciseId:exercise.sessionExerciseId,initialSlotId:exercise.sessionExerciseId,
     kind:'WEIGHT',status:done?'FULL':'BELOW',reasonCodes:done?[]:['SETS_NOT_PERFORMED']})
 }
 const measured = cardioResults.filter(result => result.status === 'COMPLETED')
 for (const activity of session.initialPlan.cardioActivities) {
   const result = measured.find(item => item.sessionActivityId === activity.sessionActivityId)?.result
   const done = !!result && result.activeMs >= activity.plan.targetSeconds*1000
     && (activity.plan.targetDistanceKm === null || Number(result.distanceKm) >= Number(activity.plan.targetDistanceKm))
   if (done) cardio.completed++
   details.push({sessionExerciseId:activity.sessionActivityId,initialSlotId:activity.sessionActivityId,
     kind:'CARDIO',status:done?'FULL':'BELOW',reasonCodes:[]})
 }
 const planned = weight.planned + cardio.planned, completed = weight.completed + cardio.completed
 const performed = new Set(performedSets.map(set => set.sessionExerciseId)).size + measured.length
 return { ...session, achievementDetails: details, achievement: {
   displayStatus: !planned ? 'UNVERIFIABLE' : completed === planned ? 'FULL' : completed > 0 ? 'PARTIAL' : 'BELOW',
   plannedExercises:String(planned), completedExercises:String(completed), unverifiableExercises:'0',
   performedExercises:String(performed), weight, cardio,
 }}
}

export function recordPreviewData(routines: Routine[], schedule: PresetSchedule, seeds: Session[], days: PlannedDay[], empty = false, extraSessions:Session[]=[], deload = false, archive = false, guide?: { today: string; scope: typeof reviewScope }): RecordPreviewData & {
 trend: (range: Period, selection: TrendSelection) => ActivityTrend
 performed: (range: Period | undefined, query: string, region: RegionCode | 'ALL') => PerformedExercise[]
} {
 const scope = guide?.scope ?? reviewScope
 const definitions: StandardExercise[] = specs.map(([name,reviewedRegionCode,frontBackSplit,pplSplit,primary,secondary],i) => ({
   id:i<3?routines.flatMap(r=>r.weightPlacements).find(p=>p.exerciseName===name)?.standardExerciseId??uid(i+1):uid(i+1),
   name,aliases:[['bench press','squat','lat pulldown'][i]??name],reviewedRegionCode,frontBackSplit,pplSplit,
   firstPrimaryMuscleId:muscles[primary[0]].id,
   muscles:[...primary.map(index=>({...muscles[index],role:'PRIMARY' as const})),...secondary.map(index=>({...muscles[index],role:'SECONDARY' as const}))],
 }))

 const split = [[0,5,8],[1,9,10],[2,4,7],[3,6,11]]
 const offsets=[0,0,-1,-3,-6,-7,-12,-34,-65,...(archive ? [-140] : [])]
 const sessions: Session[] = empty || !seeds.length ? [] : offsets.map((offset,i) => {
   const base=structuredClone(seeds[0]), type=i===1?3:i>=7?0:i%3, routine=routines[type]??routines[0], date=addDays(reviewToday,offset), cardioOnly=i===1
   const chosen=cardioOnly?[]:split[type].map(n=>definitions[n])
   const start=date+(i===1?'T00:00:00Z':'T10:00:00Z'), end=date+(i===1?'T00:30:00Z':'T10:42:20Z')
   const weightExercises=chosen.map((e,j)=>({sessionExerciseId:uid(1000+i*10+j),sourcePlacementId:uid(2000+i*10+j),standardExerciseId:e.id,exerciseName:e.name,setCount:3,minReps:8,maxReps:12,initialWeightKg:String([25,20,12][j]-(i>=7?(i===7?5:10):0)),approvedWeightKg:String([25,20,12][j]-(i>=7?(i===7?5:10):0)),manufacturerId:null,loadType:'PLATE' as const}))
   const plan=routines.flatMap(r=>r.cardioPlacements)[0]?.plan
   const cardioActivities=(i%2===0||cardioOnly)&&plan?[{sessionActivityId:uid(3000+i),sourcePlacementId:uid(3100+i),plan:{...plan,kind:cardioOnly?'BIKE' as const:plan.kind,name:cardioOnly?'실내 자전거':plan.name,targetSeconds:1800,targetDistanceKm:cardioOnly?'7.5':'4',intensity:cardioOnly?null:plan.intensity}}]:[]
   const state={...base.snapshot.state,sessionExercises:[...weightExercises.map(e=>({id:e.sessionExerciseId,kind:'WEIGHT' as const,standardExerciseId:e.standardExerciseId})),...cardioActivities.map(e=>({id:e.sessionActivityId,kind:'CARDIO' as const,standardExerciseId:null}))],appliedPlan:{schemaVersion:2 as const,weightExercises,cardioActivities},
    performedSets:weightExercises.flatMap((e,j)=>Array.from({length:i===2?(j===2?0:3):3},(_,k)=>({id:uid(4000+i*100+j*10+k),sessionExerciseId:e.sessionExerciseId,ordinal:k+1,weightKg:e.approvedWeightKg,reps:12-k,completedAt:end,manufacturerId:e.manufacturerId,loadType:e.loadType,weightContext:{kind:'INITIAL_APPROVED' as const,requestId:null}}))),
    cardioResults:cardioActivities.map(e=>({id:uid(6000+i),sessionActivityId:e.sessionActivityId,status:'COMPLETED' as const,startedAt:start,occurredAt:end,result:{activeMs:1800000,timerMs:1800000,corrected:false,distanceKm:e.plan.targetDistanceKm,averageBpm:132,measurement:{actualSpeedKmh:cardioOnly?null:'8',distanceSource:cardioOnly?'MANUAL' as const:'CALCULATED' as const}}})),approvalRequests:[],deletedPerformedSetIds:[],deletedCardioResultIds:[]}
   return withPreviewAchievement({...base,id:uid(7000+i),timing:{...base.timing,cardioActiveMs:cardioOnly?'1800000':'0'},workoutDate:date,startedAt:start,endedAt:end,closedAt:end,initialPlan:{schemaVersion:2,routineId:routine.id,routineName:cardioOnly?'아침 유산소':routine.name,routineVersion:routine.version,weightExercises,cardioActivities},snapshot:{...base.snapshot,state,approvalResults:[],recordedContexts:[]}})
 })
 if(!empty)for(const seed of seeds)if(days.some(d=>d.achievement.selectedSessionId===seed.id)&&!sessions.some(s=>s.id===seed.id))sessions.push(structuredClone(seed))
 if(!empty)for(const extra of extraSessions){const at=sessions.findIndex(s=>s.id===extra.id);if(at>=0)sessions.splice(at,1);sessions.push(extra)}
 if (deload) {
  const samples = [sessions[1], sessions[2], sessions[4]]
  sessions.splice(0)
  samples.forEach((source, index) => {
   if (!source) return
   const band = deloadReviewBands[index], date = band.from
   const end = date + (guide ? 'T10:30:00Z' : 'T10:25:00Z')
   const timed = guide ? '1800000' : '1500000'
   sessions.push({
    ...source, ...scope, id: uid(9200 + index), workoutDate: date, startedAt: date + 'T10:00:00Z', endedAt: end, closedAt: end,
    deloadPeriodId: band.id, deloadPlanId: uid(9300 + index),
    timing: index === 0 ? { officialWorkoutMs: '0', knownWorkoutMs: null, timingStatus: 'UNAVAILABLE',
      observedWeightMs: null, nonPerformingMs: null, cardioActiveMs: source.timing.cardioActiveMs }
      : { ...source.timing, officialWorkoutMs: timed, knownWorkoutMs: timed, cardioActiveMs: guide ? '1800000' : source.timing.cardioActiveMs, timingStatus: 'COMPLETE' },
    initialPlan: deloadPlan(source, '디로딩 루틴 ' + (index + 1), band.id, uid(9300 + index), date),
    snapshot: { ...source.snapshot, state: { ...source.snapshot.state,
      performedSets: source.snapshot.state.performedSets.map(set => ({ ...set, completedAt: end })),
      cardioResults: source.snapshot.state.cardioResults.map(result => ({ ...result, startedAt: date + 'T10:00:00Z', occurredAt: end })),
    } },
   })
  })
 }
 const facts = sessions.flatMap(session => session.initialPlan.weightExercises.map(exercise => {
  const rows = session.snapshot.state.performedSets.filter(set => set.sessionExerciseId === exercise.sessionExerciseId)
  const semantics = session.loadSemanticsByExercise?.[exercise.sessionExerciseId]
  return { id: exercise.standardExerciseId, date: session.workoutDate,
   lastPerformedAt: rows.map(set => set.completedAt).sort().at(-1), actual: rows.length, planned: exercise.setCount,
   reps: rows.reduce((count, set) => count + set.reps, 0), volume: sumDecimals(rows.map(set => setVolume(set, semantics))) }
 }))
 const aggregate=(rows:typeof facts,plan=false):AnalysisData=>{
  const row=(id:string,name:string,group=''):AnalysisRow=>({id,name,group,actual:'0',planned:'0',volume:'0'})
  const frontBack=[row('FRONT','전면'),row('BACK','후면')],ppl=['PUSH','PULL','LEGS'].map(n=>row(n,n)),groups=Object.entries(muscleGroups).map(([id,name])=>row(id,name)),muscleRows=muscles.map(m=>({...row(m.id,m.name,m.groupCode),...(plan?{growthGuide:{baseline:{min:4,max:12},focus:{min:8,max:16},grade:null}}:{})}))
  for(const f of rows){const index=definitions.findIndex(d=>d.id===f.id);if(index<0)continue;const spec=specs[index];const targets=[frontBack.find(r=>r.id===spec[2])!,ppl.find(r=>r.id===spec[3])!,groups.find(r=>r.id===spec[1])!]
   for(const r of targets){r.actual=String(Number(r.actual)+f.actual);r.planned=String(Number(r.planned)+f.planned);r.volume=sumDecimals([r.volume ?? '0',f.volume])}
   for(const m of definitions[index].muscles??[]){const r=muscleRows.find(r=>r.id===m.id)!;const factor=m.role==='PRIMARY'?1:.5;r.actual=String(Number(r.actual)+f.actual*factor);r.planned=String(Number(r.planned)+f.planned*factor);if(m.role==='PRIMARY')r.volume=sumDecimals([r.volume ?? '0',f.volume])}
  }
  const muscleGroupSubtotals=Object.fromEntries(Object.keys(muscleGroups).map(group=>[group,String(muscleRows.filter(row=>row.group===group).reduce((total,row)=>total+Number(row.planned),0))]))
  return {frontBack,ppl,groups,muscles:muscleRows,muscleGroupSubtotals,total:String(rows.reduce((n,r)=>n+(plan?r.planned:r.actual),0)),issues:['합성 시연 데이터 · 상위 분류는 검수된 운동 분류로 독립 집계. 세부 근육만 PRIMARY 1.0 / SECONDARY 0.5.'+(plan?' ▼ 시작 4 · 최대 12세트는 UI 검토용 합성 가이드입니다.':'')]}
 }
 const inRange=(date:string,range:Period)=>date>=range.fromDate&&date<range.toDateExclusive
 const weightStats=(rows:typeof facts):WeightStats=>({plannedSets:String(rows.reduce((n,r)=>n+r.planned,0)),completedSets:String(rows.reduce((n,r)=>n+r.actual,0)),reps:String(rows.reduce((n,r)=>n+r.reps,0)),volumeLoadKg:rows.some(row => row.actual > 0) ? sumDecimals(rows.map(row => row.volume)) : null,setsWithoutVolume:'0'})
 const growth = guide ? [] : definitions.slice(0,5).flatMap((e,i)=>{
   if(i===2)return []
   const records=sessions.filter(s=>s.initialPlan.weightExercises.some(w=>w.standardExerciseId===e.id)).toSorted((a,b)=>a.workoutDate.localeCompare(b.workoutDate))
   let previous:string|null=null
   return records.flatMap(s=>{const kg=s.initialPlan.weightExercises.find(w=>w.standardExerciseId===e.id)!.approvedWeightKg;if(kg===null)return [];const previousKg=previous;previous=kg;if(previousKg===null||previousKg===kg)return [];return [{exerciseId:e.id,sessionId:s.id,date:s.workoutDate,kg,previousKg}]})
  })
 return {source:'synthetic-preview',today:guide?.today ?? reviewToday,sessions,evidence:seeds,definitions,
  overview:range=>{const performed=facts.filter(f=>inRange(f.date,range)), dates:string[]=[];for(let d=range.fromDate;d<range.toDateExclusive;d=addDays(d,1))dates.push(d)
   const knownDays = dates.map(date => {
    if (!deload) return days.find(day => day.date === date)
    const session = sessions.find(item => item.workoutDate === date)
    if (!session) return { date, status: 'REST', scheduleVersion: null, plan: null, reviewStatus: null, reviewRevision: null,
     achievement: { plannedExercises: 0, completedExercises: 0, selectedSessionId: null, displayStatus: 'REST', performedRoutine: null, officialFraction: null } } satisfies PlannedDay
    const planned = session.achievement!
    const routine = routines[0]
    return { date, status: 'PLANNED', scheduleVersion: null,
     plan: { ...routine, ...scope, id: session.deloadPlanId!, name: session.initialPlan.routineName,
      weightPlacements: session.initialPlan.weightExercises.map(weight => ({ ...weight, id: weight.sourcePlacementId, approvedWeightKg: null, deletedAt: null })),
      cardioPlacements: session.initialPlan.cardioActivities.map(cardio => ({ id: cardio.sourcePlacementId, plan: cardio.plan, deletedAt: null })) },
     reviewStatus: null, reviewRevision: null,
     achievement: { plannedExercises: Number(planned.plannedExercises), completedExercises: Number(planned.completedExercises),
      selectedSessionId: session.id, displayStatus: planned.displayStatus,
      performedRoutine: null, officialFraction: { numerator: planned.completedExercises, denominator: planned.plannedExercises } } } satisfies PlannedDay
   })
   const unknown=knownDays.filter(d=>!d||d.status==='UNKNOWN'||d.status==='UNVERIFIABLE').length
   const rows = [...performed.map(row => ({ ...row, planned: 0 })), ...knownDays.flatMap(day => (day?.plan?.weightPlacements ?? []).filter(placement => !placement.deletedAt).map(placement => ({
    id: placement.standardExerciseId, date: day!.date, lastPerformedAt: undefined, actual: 0, planned: placement.setCount, reps: 0, volume: '0',
   })))]
   const plannedDays=unknown?null:knownDays.filter(d=>d?.status==='PLANNED').length
   const effective=unknown?null:String(knownDays.reduce((n,d)=>n+(d?.achievement.officialFraction ? Number(d.achievement.officialFraction.numerator) / Number(d.achievement.officialFraction.denominator) : 0),0))
   const percent=plannedDays&&effective!==null?(Number(effective)/plannedDays*100).toFixed(6).replace(/\.?0+$/,''):null
   const cardios=sessions.filter(s=>inRange(s.workoutDate,range)).flatMap(s=>s.snapshot.state.cardioResults.filter(c=>c.status==='COMPLETED').map(c=>({...c,kind:s.initialPlan.cardioActivities.find(a=>a.sessionActivityId===c.sessionActivityId)?.plan.kind??'OTHER'})))
   const cardioMs=cardios.reduce((n,c)=>n+(c.status==='COMPLETED'?c.result.activeMs:0),0)
   const groups = emptyOverviewGroups()
   const analysis = aggregate(rows)
   for (const dimension of ['frontBack', 'ppl', 'region'] as const) {
    const source = analysis[dimension === 'region' ? 'groups' : dimension]
    groups.plannedGroups.byDimension[dimension] = groups.plannedGroups.byDimension[dimension].map(bucket => ({
     ...bucket, plannedSets: source.find(row => row.id === bucket.code)?.planned ?? '0',
    }))
    groups.actualGroups.byDimension[dimension] = groups.actualGroups.byDimension[dimension].map(bucket => {
     const row = source.find(row => row.id === bucket.code)
     return { ...bucket, completedSets: row?.actual ?? '0', volumeKg: row?.volume ?? null }
    })
   }
   const muscleRows = analysis.muscles.flatMap(row => {
    const groupCode = muscles.find(muscle => muscle.id === row.id)?.groupCode
    if (!groupCode) return []
    const counts = weightStats(rows.filter(item => definitions.find(exercise => exercise.id === item.id)?.muscles?.some(muscle => muscle.id === row.id)))
    return [{ row, groupCode, counts }]
   })
   groups.plannedGroups.byDimension.muscles = muscleRows.map(({row, counts}) => ({
    muscleId: row.id, participatingSets: counts.plannedSets, contributionSets: row.planned ?? '0',
   }))
   groups.actualGroups.byDimension.muscles = muscleRows.map(({row, groupCode, counts}) => ({
    muscleId: row.id, name: row.name, groupCode, participatingSets: counts.completedSets, contributionSets: row.actual ?? '0', volumeKg: row.volume,
   }))
   const periodSessions = sessions.filter(s => inRange(s.workoutDate, range))
   const officialWorkoutMs = String(periodSessions.reduce((sum, session) => sum + Number(session.timing.officialWorkoutMs), 0))
   return {statistics:{...scope,...range,planCoverage:unknown?'PARTIAL_SCHEDULE_HISTORY':'FULL_SCHEDULE_HISTORY',plannedWorkoutDays:plannedDays,routineAchievementPercent:percent,summary:weightStats(rows),cardioActiveMs:String(cardioMs),cardioWorkoutDays:String(new Set(periodSessions.filter(session => session.snapshot.state.cardioResults.some(item => item.status === 'COMPLETED')).map(session => session.workoutDate)).size),days:dates.map(date=>({date,weights:weightStats(rows.filter(r=>r.date===date)),cardioActiveMs:'0'})),exercises:definitions.map(e=>({standardExerciseId:e.id,name:e.name,weights:weightStats(rows.filter(r=>r.id===e.id))})),officialWorkoutMs,cardio:[]},hasCompletedWorkout:sessions.length>0,completedSessions:periodSessions.length,noPlannedWorkouts:plannedDays===0,effectiveWorkoutDays:effective,unknownPlanDays:unknown,unverifiableDays:0,plannedDays:dates.map((date,index)=>knownDays[index]??{date,status:'UNKNOWN',scheduleVersion:null,plan:null,reviewStatus:null,reviewRevision:null,achievement:{plannedExercises:null,completedExercises:null,selectedSessionId:null,displayStatus:'UNVERIFIABLE',performedRoutine: null, officialFraction:null}}),
    ...groups, plannedCardioMs: unknown ? null : String(knownDays.reduce((total, day) => total
     + (day?.plan?.cardioPlacements ?? []).reduce((sum, item) => sum + item.plan.targetSeconds * 1000, 0), 0)),
    cardioByKind:[...new Set(cardios.map(c=>c.kind))].map(kind=>{
     const records=cardios.filter(c=>c.kind===kind),source=(value:string|null)=>records.filter(c=>(c.result.measurement?.distanceSource??null)===value),distance=(rows:typeof records)=>{const values=rows.flatMap(c=>c.result.distanceKm!==null?[c.result.distanceKm]:[]);return values.length?String(values.reduce((n,v)=>n+Number(v),0)):null}
     return {kind,activeMs:String(records.reduce((n,c)=>n+c.result.activeMs,0)),distanceKm:distance(records),manualDistanceKm:distance(source('MANUAL')),calculatedDistanceKm:distance(source('CALCULATED')),unknownSourceDistanceKm:distance(source(null)),manualRecords:String(source('MANUAL').length),calculatedRecords:String(source('CALCULATED').length),unknownSourceRecords:String(source(null).length),recordsWithoutDistance:String(records.filter(c=>c.result.distanceKm===null).length)}
    })}
  },
  plan:preset=>{const p=schedule.presets.find(p=>p.id===preset);const rows=(p?.assignments??[]).flatMap(a=>{const r=routines.find(r=>r.id===a.routineId);return (r?.weightPlacements.filter(p=>!p.deletedAt)??[]).flatMap(e=>{const at=definitions.findIndex(d=>d.id===e.standardExerciseId);return at<0?[]:[{id:definitions[at].id,date:reviewToday,lastPerformedAt:undefined,actual:0,planned:e.setCount,reps:0,volume:'0'}]})});const plannedWorkoutDays=(p?.assignments??[]).filter(a=>routines.some(r=>r.id===a.routineId&&
    [...r.weightPlacements,...r.cardioPlacements].some(placement=>!placement.deletedAt))).length
   return {...aggregate(rows,true),plannedWorkoutDays}},
  performed:(range, query, region)=>browseExercises(definitions, query, region).flatMap((definition):PerformedExercise[]=>{
   const latest = facts.filter(row => row.id === definition.id && (!range || inRange(row.date, range))).flatMap(row => row.lastPerformedAt ?? []).sort().at(-1)
   return latest ? [{key:definition.id.replaceAll('-', '').padStart(64, '0'),kind:'WEIGHT',standardExerciseId:definition.id,
    name:definition.name,aliases:definition.aliases,manufacturerId:null,loadType:null,cardioActivityId:null,
    regionCode:definition.reviewedRegionCode ?? null,hasMuscleInfo:!!definition.muscles?.length,primaryMuscleName:definition.muscles?.find(muscle=>muscle.id===definition.firstPrimaryMuscleId)?.name??null,lastPerformedAt:latest}] : []
  }).sort((a,b)=>b.lastPerformedAt.localeCompare(a.lastPerformedAt)||a.key.localeCompare(b.key)),
  trend:(range, selection)=>{
   const filtered = facts.filter(row => row.actual && inRange(row.date, range) && (()=>{
    const definition = definitions.find(item => item.id === row.id)
    switch (selection.dimension) {
     case 'ALL': return true
     case 'EXERCISE': return row.id === selection.target
     case 'REGION': return definition?.reviewedRegionCode === selection.target
     case 'FRONT_BACK': return definition?.frontBackSplit === selection.target
     case 'PPL': return definition?.pplSplit === selection.target
     case 'MUSCLE': return definition?.muscles?.some(muscle => muscle.id === selection.target)
    }
   })())
   const total = (rows:typeof facts)=>({completedSets:String(rows.reduce((sum,row)=>sum+row.actual,0)),
    volumeKg:filtered.length?sumDecimals(rows.map(row=>row.volume)):null})
   const days:ActivityTrend['days']=[]
   for(let date=range.fromDate;date<range.toDateExclusive;date=addDays(date,1)) days.push({date,...total(filtered.filter(row=>row.date===date))})
   return {...scope, range, dimension:selection.dimension,target:selection.target ?? null,days,totals:total(filtered)}
  },
  growthCandidates:(period,query,tag)=>{
   const from=new Date(reviewToday+'T12:00:00Z'), day=from.getUTCDate()
   from.setUTCDate(1)
   from.setUTCMonth(from.getUTCMonth()-Number(period === 'all' ? 0 : period))
   from.setUTCDate(Math.min(day,new Date(Date.UTC(from.getUTCFullYear(),from.getUTCMonth()+1,0)).getUTCDate()))
   const start=period === 'all' ? '' : from.toISOString().slice(0,10)
   const latest = new Map(growth.filter(row=>row.date>=start).map(row=>[row.exerciseId,row.date]))
   return browseExercises(definitions,query,tag).filter(row=>latest.has(row.id))
     .sort((a,b)=>latest.get(b.id)!.localeCompare(latest.get(a.id)!) || a.id.localeCompare(b.id))
  },
  growth
 }
}

/** Isolated preview display mapping. Never sent to an API or persisted as a real session. */
export function reviewRecordSession(record:ReviewRecord):Session{
 const {session:s,endedAt}=record,at=new Date(endedAt).toISOString()
 const weights=s.weights.map(w=>({sessionExerciseId:w.id,setCount:w.sets.length,minReps:w.min,maxReps:w.max,manufacturerId:w.manufacturerId,loadType:w.loadType}))
 const cardio=s.cardio.map(c=>({sessionActivityId:c.id,plan:structuredClone(c.plan)}))
 return withPreviewAchievement({...reviewScope,id:s.id,status:'FINISHED',version:'0',timingEditorStartedAt:null,recordCorrected:false,
 timing:{officialWorkoutMs:String(endedAt-s.startedAt),knownWorkoutMs:String(endedAt-s.startedAt),timingStatus:'COMPLETE',observedWeightMs:null,nonPerformingMs:null,
 cardioActiveMs:String(s.cardio.reduce((ms,c)=>ms+(c.result?.activeMs??0),0))},startedAt:new Date(s.startedAt).toISOString(),workoutDate:record.workoutDate??new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s.startedAt)),startedTimeZone:'Asia/Seoul',editorDeviceId:s.id,writerEpoch:'0',localRevision:'0',lastWorkoutSyncedAt:at,lastSnapshotSavedAt:at,initialPlan:structuredClone(s.initialPlan),endedAt:at,closedAt:at,deletedAt:null,completionAssessment:null,achievement:null,achievementDetails:[],
 snapshot:{state:{sessionExercises:[...s.weights.map(w=>({id:w.id,kind:'WEIGHT' as const,standardExerciseId:w.standardId})),...s.cardio.map(c=>({id:c.id,kind:'CARDIO' as const,standardExerciseId:null}))],appliedPlan:{schemaVersion:2,weightExercises:weights,cardioActivities:cardio},
 performedSets:s.weights.flatMap(w=>w.sets.flatMap(row=>row.result?[{id:s.id+':'+w.id+':'+row.id,sessionExerciseId:w.id,ordinal:row.id,weightKg:row.result.kg,reps:row.result.reps,completedAt:new Date(row.result.at).toISOString(),manufacturerId:row.result.manufacturerId,loadType:row.result.loadType,weightContext:{kind:row.result.mode==='approved'?'INITIAL_APPROVED' as const:'UNVERIFIED' as const,requestId:null},...(row.result.additionalKg!==null?{bodyweightLoad:{additionalWeightKg:row.result.additionalKg}}:{})}]:[])),
 cardioResults:s.cardio.flatMap<Session['snapshot']['state']['cardioResults'][number]>(c=>c.phase==='completed'&&c.result?[{id:s.id+':'+c.id,sessionActivityId:c.id,status:'COMPLETED' as const,startedAt:new Date(s.startedAt).toISOString(),occurredAt:at,result:structuredClone(c.result)}]:c.phase==='skipped'?[{id:s.id+':'+c.id,sessionActivityId:c.id,status:'SKIPPED' as const,startedAt:null,result:null,occurredAt:at}]:[]),approvalRequests:[],deletedPerformedSetIds:[],deletedCardioResultIds:[]},approvalResults:[],recordedContexts:[]}})
}
