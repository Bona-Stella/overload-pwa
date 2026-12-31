export const USER='10000000-1111-4222-8333-000000000001', OTHER='10000000-1111-4222-8333-000000000002'
export const DEVICE='20000000-1111-4222-8333-000000000001', ROUTINE='30000000-1111-4222-8333-000000000001'
export const EXERCISE='40000000-1111-4222-8333-000000000001', PLACEMENT='50000000-1111-4222-8333-000000000001'
export const SESSION='60000000-1111-4222-8333-000000000001', SESSION_EXERCISE='70000000-1111-4222-8333-000000000001'
export const scope={userId:USER,dataGeneration:'9007199254740993'}
export const routine={...scope,id:ROUTINE,version:'9007199254740994',name:'실제 계정 루틴 Ω',weightPlacements:[{manufacturerId:null,loadType:null,id:PLACEMENT,standardExerciseId:EXERCISE,exerciseName:'벤치프레스',setCount:3,minReps:6,maxReps:10,initialWeightKg:'0',approvedWeightKg:'999.999999',deletedAt:null}],cardioPlacements:[]}
export const start={id:SESSION,dataGeneration:scope.dataGeneration,routineId:ROUTINE,editorDeviceId:DEVICE,startedAt:'2026-10-31T12:00:00.000Z',workoutDate:'2026-10-31',startedTimeZone:'Asia/Seoul'}
export const missingTiming = { officialWorkoutMs:'0', knownWorkoutMs:null, timingStatus:'UNAVAILABLE', observedWeightMs:null, cardioActiveMs:'0', nonPerformingMs:null }
export function session(overrides={}) {return {...scope,id:SESSION,status:'ACTIVE',version:'0',startedAt:start.startedAt,workoutDate:start.workoutDate,startedTimeZone:start.startedTimeZone,
  editorDeviceId:DEVICE,writerEpoch:'0',localRevision:'0',lastWorkoutSyncedAt:'2026-10-31T12:00:00.123456Z',lastSnapshotSavedAt:null,timingEditorStartedAt:null,recordCorrected:false,timing:{...missingTiming},
  initialPlan:{schemaVersion:2,routineId:ROUTINE,routineName:routine.name,routineVersion:routine.version,weightExercises:[{manufacturerId:null,loadType:null,sessionExerciseId:SESSION_EXERCISE,sourcePlacementId:PLACEMENT,standardExerciseId:EXERCISE,exerciseName:'벤치프레스',setCount:3,minReps:6,maxReps:10,initialWeightKg:'0',approvedWeightKg:'999.999999'}],cardioActivities:[]},
  snapshot:{state:{sessionExercises:[{id:SESSION_EXERCISE,kind:'WEIGHT',standardExerciseId:EXERCISE}],appliedPlan:{schemaVersion:2,weightExercises:[{manufacturerId:null,loadType:null,sessionExerciseId:SESSION_EXERCISE,setCount:3,minReps:6,maxReps:10}],cardioActivities:[]},performedSets:[],cardioResults:[],deletedPerformedSetIds:[],deletedCardioResultIds:[],approvalRequests:[]},approvalResults:[],recordedContexts:[]},endedAt:null,closedAt:null,completionAssessment:null,achievement:null,achievementDetails:[],deletedAt:null,...overrides}}
export function deloadSession(overrides = {}) {
  const value = session({
    id: '60000000-1111-4222-8333-000000000002',
    deloadPeriodId: '80000000-1111-4222-8333-000000000001',
    deloadPlanId: '80000000-1111-4222-8333-000000000002',
    ...overrides,
  })
  const label = '디로딩 임시 계획'
  const source = { ...routine.weightPlacements[0], initialWeightKg: '60', approvedWeightKg: '60' }
  const weight = { ...source, initialWeightKg: '50', approvedWeightKg: null }
  value.initialPlan = { ...value.initialPlan, routineId: null, routineName: label, routineVersion: '2',
    weightExercises: [{ ...value.initialPlan.weightExercises[0], initialWeightKg: '50', approvedWeightKg: null }],
    deloadOrigin: { periodId: value.deloadPeriodId, planId: value.deloadPlanId, version: '2',
      date: value.workoutDate, timeZone: value.startedTimeZone,
      content: { label, weights: [weight], cardio: [] },
      initialSource: { label: '최초 추천 계획', date: '2026-10-30',
        weights: [{ sourceWeekday: 5, sourceRoutineId: ROUTINE, sourceVersion: routine.version, original: source,
          weightKg: '50', setCount: 3, minReps: 6, maxReps: 10 }], cardio: [] } } }
  return value
}
export const bootstrap={scope,manufacturers:[],exercises:[{id:EXERCISE,name:'벤치프레스',aliases:['Bench Press'],frontBackSplit:null,pplSplit:null,reviewedRegionCode:null,firstPrimaryMuscleId:null,muscles:[]}],settings:{...scope,version:'0',rest:[{minReps:1,maxReps:5,seconds:210},{minReps:6,maxReps:10,seconds:180},{minReps:11,maxReps:15,seconds:120},{minReps:16,maxReps:null,seconds:90}],
  restMode:'INTERVALS',uniformRestSeconds:120,alerts:{visual:'FLASH',top:true,bottom:true,thresholdSeconds:5,endSound:true,middleSound:false,middleAtSeconds:30,volume:70}},routines:[{id:ROUTINE,name:routine.name,version:routine.version,
  firstCardioExerciseName:null,scheduleSummary:{weightExerciseCount:1,cardioExerciseCount:0,plannedWeightSets:'3',representativeExerciseNames:[routine.weightPlacements[0].exerciseName]}}]}
