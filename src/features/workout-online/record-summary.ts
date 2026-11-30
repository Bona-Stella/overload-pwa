import type {PerformedSet, Session} from './types.ts'
import {sessionAchievement} from '../home/achievement.ts'
import {sessionDisplayStatus} from '../statistics/display-achievement.ts'
import {actualSetWeight} from './bodyweight-load.ts'

const scaled = (value:string) => {const [a,b='']=value.split('.');return BigInt(a)*1000000n+BigInt(b.padEnd(6,'0'))}
const decimal = (value:bigint) => {const fraction=String(value%1000000n).padStart(6,'0').replace(/0+$/,'');return String(value/1000000n)+(fraction?'.'+fraction:'')}
export function setVolume(set:PerformedSet):string {
 return decimal(scaled(actualSetWeight(set))*BigInt(set.reps))
}
export function recordSummary(session:Session) {
 const facts=session.snapshot.state, plan=session.initialPlan, achievement=sessionAchievement(session)
 const volumes=facts.performedSets.map(setVolume)
 const cardio=facts.cardioResults.filter(c=>c.status==='COMPLETED')
 const distances=cardio.flatMap(c=>c.result.distanceKm===null?[]:[c.result.distanceKm])
 const { officialWorkoutMs, observedWeightMs, cardioActiveMs, nonPerformingMs } = session.timing
 const totalMs = officialWorkoutMs === null ? null : Number(officialWorkoutMs)
 const weightMs = observedWeightMs === null ? null : Number(observedWeightMs)
 const cardioMs = Number(cardioActiveMs)
 const hasWeight=plan.weightExercises.length>0,hasCardio=plan.cardioActivities.length>0
 const inactiveMs = nonPerformingMs == null ? null : Number(nonPerformingMs)
 return {sessionId:session.id,version:session.version,routineName:plan.routineName,startedAt:session.startedAt,endedAt:session.endedAt,
  hasWeight,hasCardio,achievement,status:sessionDisplayStatus(session),totalMs,weightMs,cardioMs,inactiveMs,
  recordCorrected: session.recordCorrected,
  completedSets:facts.performedSets.length,plannedSets:plan.weightExercises.reduce((n,p)=>n+p.setCount,0),
  volumeKg:decimal(volumes.reduce((n,v)=>n+scaled(v),0n)),
  distanceKm:distances.length?decimal(distances.reduce((n,v)=>n+scaled(v),0n)):null,unknownDistance:cardio.length-distances.length}
}
export type RecordSummary=ReturnType<typeof recordSummary>
export function recordKg(kg:string|null){if(kg===null)return '미확인';const [whole,fraction]=kg.split('.');return BigInt(whole).toLocaleString('ko-KR')+(fraction?'.'+fraction:'')+'kg'}
