import type { RoutineTag } from '../home/tags.ts'
// Wire types follow the Backend V17 contract. Counters/decimals never pass through Number.
export type UUID = string
export type Counter = string
export type Decimal = string
export type Instant = string
export type Scope = { userId: UUID; dataGeneration: Counter; resetGeneration?: Counter }
export type RestInterval = Readonly<{ minReps: number; maxReps: number | null; seconds: number }>
export type RestPolicy = readonly RestInterval[]
/** Which stored rest time the timer uses. The other one is kept. */
export type RestMode = 'UNIFORM' | 'INTERVALS'
export type AccountRestAlerts = { visual: 'OFF' | 'DIM' | 'FLASH'; top: boolean; bottom: boolean; thresholdSeconds: 3 | 5 | 10
  endSound: boolean; middleSound: boolean; middleAtSeconds: 20 | 30 | 60; volume: number }
export type WorkoutSettingsResponse = Scope & { version: Counter; rest: RestPolicy; restMode: RestMode; uniformRestSeconds: number; alerts: AccountRestAlerts }
export type WorkoutSettingsChanges = { rest?: RestPolicy; restMode?: RestMode; uniformRestSeconds?: number; alerts?: Partial<AccountRestAlerts> }
export type WorkoutSettingsPatch = WorkoutSettingsChanges & { dataGeneration: Counter; expectedVersion: Counter }
export type FrontBackSplit = 'FRONT' | 'BACK'
export type PplSplit = 'PUSH' | 'PULL' | 'LEGS'
export type RegionCode = 'CHEST' | 'BACK' | 'SHOULDERS' | 'ARMS' | 'LEGS' | 'CORE'
export type GrowthRange = { min: number; max: number }
export type GrowthGuide = { baseline: GrowthRange; focus: GrowthRange; grade: 'A' | 'B' | 'C' | null }
export type RecommendationBasis = 'SOURCE' | 'PRODUCT' | 'EXCLUDED' | 'MISSING'
export type ExerciseClassification = {
  frontBackSplit: FrontBackSplit | null; pplSplit: PplSplit | null
  reviewedRegionCode: RegionCode | null; firstPrimaryMuscleId: UUID | null
}
export type CatalogExercise = StandardExercise & {
  exerciseType: 'WEIGHT' | 'CARDIO' | 'STATIC_HOLD' | 'STRETCH' | 'OTHER';
  recordMethod: 'SETS_REPS' | 'CARDIO' | 'HOLD_DURATION' | 'UNSPECIFIED';
  instructionsKo: string | null; equipmentDescription: string | null; cardioKind?: CardioPlan['kind'] | null;
}
export type StandardExerciseDetail = Pick<CatalogExercise, 'id' | 'name' | 'aliases' | 'exerciseType' | 'recordMethod' | 'equipmentDescription' | 'loadSemantics'> & {
  jointType: 'COMPOUND' | 'ISOLATION' | 'OTHER' | null;
  primaryMuscles: { id: UUID; groupCode: string; name: string; primaryOrder: number }[];
  secondaryMuscles: { id: UUID; groupCode: string; name: string }[];
  instructionSteps: string[]; selectableForRoutine: boolean;
} & ExerciseClassification
export type WeeklyMusclePlanData = Scope & {
  presetId: UUID; presetVersion: Counter; scheduleVersion: Counter
  routineVersions: { routineId: UUID; version: Counter }[]
  plannedSets: Counter; plannedWorkoutDays: number
  byDimension: {
    frontBack: { code: FrontBackSplit; plannedSets: Counter }[]
    ppl: { code: PplSplit; plannedSets: Counter }[]
    region: { code: RegionCode; plannedSets: Counter }[]
    muscles: { muscleId: UUID; groupCode: RegionCode; name: string; recommendationBasis: RecommendationBasis; recommendationSource: string | null; growthGuide: GrowthGuide | null; participatingSets: Counter; contributionSets: Decimal }[]
  }
  muscleGroupSubtotals: Partial<Record<RegionCode, Decimal>>
}
export type CardioActivity = { id: UUID; activityId: UUID; aliases: string[]; category: 'RUNNING'|'WALKING'|'CYCLING'|'OTHER'; name:string; kind:CardioPlan['kind'] }
export type CardioGoalRange = { min: number | null; max: number | null }
export type CardioPlan = { activityId?:UUID; standardExerciseId?:UUID; kind: 'TREADMILL' | 'BIKE' | 'OUTDOOR' | 'STAIRS' | 'OTHER'; name: string; targetSeconds: number;
  targetDistanceKm: Decimal | null; intensity: { mode: 'SPEED' | 'PACE'; value: Decimal } | null; inclinePercent: Decimal | null; resistance: Decimal | null;
  heartRateBpm?: CardioGoalRange; cadence?: CardioGoalRange }
export type LoadType = 'PLATE' | 'STACK' | 'DUMBBELL' | 'BODYWEIGHT'
export type LoadSemantics = 'RESISTANCE' | 'ASSISTANCE'
export type Equipment = { manufacturerId: UUID | null; loadType: LoadType | null }
export type StandardExercise = { id: UUID; name: string; aliases: string[]; loadSemantics?: LoadSemantics | null; muscles?: {id:UUID;groupCode:string;name:string;role:'PRIMARY'|'SECONDARY'}[] } & Partial<ExerciseClassification>
export type Manufacturer = { id: UUID; name: string; originRegion?: 'DOMESTIC' | 'FOREIGN' | null; englishName?: string | null }
export type WeightNew = Equipment & { id: UUID; standardExerciseId: UUID; setCount: number; minReps: number; maxReps: number; initialWeightKg: Decimal }
export type WeightPlacement = WeightNew & { exerciseName: string; approvedWeightKg: Decimal; deletedAt: Instant | null; loadSemantics?: LoadSemantics }
export type CardioPlacement = { id: UUID; plan: CardioPlan; deletedAt: Instant | null }
export type RoutineMeta = { tag?: RoutineTag | null; createdAt?: Instant | null }
export type Routine = Scope & RoutineMeta & { id: UUID; version: Counter; name: string; weightPlacements: WeightPlacement[]; cardioPlacements: CardioPlacement[] }
export type PlannedRoutine = Omit<Routine, 'weightPlacements'> & {
  weightPlacements: (Omit<WeightPlacement, 'approvedWeightKg'> & { approvedWeightKg: Decimal | null })[]
}
export type RoutineSummary = RoutineMeta & { id: UUID; name: string; version: Counter; firstCardioExerciseName: string | null;
  scheduleSummary: { weightExerciseCount: number; cardioExerciseCount: number; plannedWeightSets: Counter; representativeExerciseNames: string[] } }
export type RoutineList = Scope & { routines: RoutineSummary[] }
export type CreateRoutine = { tag?:RoutineTag|null; id: UUID; dataGeneration: Counter; name: string; weightPlacements: WeightNew[]; cardioPlacements: { id: UUID; plan: CardioPlan }[] }
export type UpdateRoutine = { tag?:RoutineTag|null; dataGeneration: Counter; expectedVersion: Counter; name: string;
  weightPlacements: ((WeightNew & { mode: 'NEW' }) | (Equipment & { mode: 'EXISTING' | 'RESTORE'; id: UUID; setCount: number; minReps: number; maxReps: number }))[];
  cardioPlacements: { mode: 'NEW' | 'EXISTING' | 'RESTORE'; id: UUID; plan: CardioPlan }[];
  weightApprovals: { placementId: UUID; nextApprovedWeightKg: Decimal; occurredAt: Instant }[] }
export type Start = { id: UUID; dataGeneration: Counter; routineId: UUID; editorDeviceId: UUID; startedAt: Instant; workoutDate: string; startedTimeZone: string }
export type DeloadStart = Omit<Start, 'routineId'> & { planId: UUID; expectedPlanVersion: Counter }
export type StartRequest = Start | DeloadStart
export type WorkoutCancel = { dataGeneration: Counter; expectedVersion: Counter; editorDeviceId: UUID;
  writerEpoch: Counter; localRevision: Counter; confirm: true }
type PlannedWeight = Equipment & { standardExerciseId: UUID; exerciseName: string; setCount: number; minReps: number; maxReps: number; initialWeightKg: Decimal }
type InitialWeight<Approved> = PlannedWeight & { sessionExerciseId: UUID; sourcePlacementId: UUID; approvedWeightKg: Approved }
type OriginWeight = PlannedWeight & { id: UUID; approvedWeightKg: Decimal | null; deletedAt: Instant | null; loadSemantics?: LoadSemantics }
type OriginCardio = { id: UUID; plan: CardioPlan; deletedAt: Instant | null }
type SourcePlacement = { sourceWeekday: number; sourceRoutineId: UUID; sourceVersion: Counter }
  | { sourceWeekday: null; sourceRoutineId: null; sourceVersion: null }
export type DeloadOrigin = { periodId: UUID; planId: UUID; version: Counter; date: string; timeZone: string;
  content: { label: string; weights: OriginWeight[]; cardio: OriginCardio[] };
  initialSource: { label: string; date: string;
    weights: (SourcePlacement & { original: OriginWeight; weightKg: Decimal; setCount: number; minReps: number; maxReps: number })[];
    cardio: (SourcePlacement & { original: OriginCardio; target: CardioPlan })[] } }
export type InitialPlan = { schemaVersion: 2; routineName: string; routineVersion: Counter;
  cardioActivities: { sessionActivityId: UUID; sourcePlacementId: UUID; plan: CardioPlan }[] } & (
  { routineId: UUID; deloadOrigin?: never; weightExercises: InitialWeight<Decimal>[] }
  | { routineId: null; deloadOrigin: DeloadOrigin; weightExercises: InitialWeight<null>[] })
export type ActiveWeightContext = { kind: 'INITIAL_APPROVED' | 'TODAY_ONLY'; requestId: null } | { kind: 'APPROVAL_REQUEST'; requestId: UUID }
export type WeightContext = ActiveWeightContext | { kind: 'UNVERIFIED'; requestId: null }
export type BodyweightLoad = { additionalWeightKg: Decimal }
export type PerformedSet = Equipment & { id: UUID; sessionExerciseId: UUID; ordinal: number; weightKg: Decimal; reps: number; completedAt: Instant; weightContext: WeightContext; bodyweightLoad?: BodyweightLoad }
export type CardioMeasurement = { actualSpeedKmh: Decimal | null; distanceSource: 'MANUAL' | 'CALCULATED' | null; actualInclinePercent?: Decimal | null }
export type CardioResult = { id: UUID; sessionActivityId: UUID; occurredAt: Instant } & (
  { status: 'COMPLETED'; startedAt: Instant; result: { timerMs: number; activeMs: number; corrected: boolean; distanceKm: Decimal | null; averageBpm: number | null; measurement?: CardioMeasurement } }
  | { status: 'SKIPPED'; startedAt: Instant | null; result: null })
export type ApprovalRequest = { id: UUID; sessionExerciseId: UUID; sequence: Counter; previousRequestId: UUID | null; expectedRoutineVersion: Counter;
  previousApprovedWeightKg: Decimal; nextApprovedWeightKg: Decimal; occurredAt: Instant }
export type ApprovalResult = { id: UUID; sessionExerciseId: UUID; sequence: Counter; status: 'APPLIED' | 'PENDING' | 'NOT_APPLIED'; reason: string | null;
  approvalEventId: UUID | null; routineVersionBefore: Counter | null; routineVersionAfter: Counter | null; resolvedAt: Instant | null; resolvedByRequestId: UUID | null }
export type WorkoutPhase = 'PREPARE_OR_MOVE' | 'WEIGHT' | 'REST' | 'CARDIO' | 'COMPLETED_WAIT'
export type WorkoutInterval = { phase: WorkoutPhase; startedAt: Instant; endedAt: Instant; sessionExerciseId: UUID | null }
export type WorkoutTimeline = { schemaVersion: 1; throughAt: Instant; complete: boolean; phases: WorkoutInterval[] }
export type WeightAttempt = { sessionExerciseId: UUID; setOrdinal: number; attemptId: UUID }
export type WeightTiming = { schemaVersion: 1; complete: boolean; intervals: (WeightAttempt & { startedAt: Instant; endedAt: Instant })[] }
export type WorkoutTiming = { officialWorkoutMs: Counter; knownWorkoutMs: Counter | null; timingStatus: 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
  observedWeightMs: Counter | null; cardioActiveMs: Counter; nonPerformingMs?: Counter | null }
export type Snapshot = {originalCombinationChanged?: boolean; weightTiming?: WeightTiming; timeline?: WorkoutTimeline; sessionExercises: { id: UUID; kind: 'WEIGHT' | 'CARDIO'; standardExerciseId: UUID | null; replacesInitialExerciseId?: UUID }[];
  appliedPlan: { schemaVersion: 2; weightExercises: (Equipment & { sessionExerciseId: UUID; setCount: number; minReps: number; maxReps: number })[]; cardioActivities: { sessionActivityId: UUID; plan: CardioPlan }[] };
  performedSets: PerformedSet[]; cardioResults: CardioResult[]; deletedPerformedSetIds: UUID[]; deletedCardioResultIds: UUID[]; approvalRequests: ApprovalRequest[] }
export type Advice = 'INCREASE' | 'DECREASE' | 'MAINTAIN' | 'UNAVAILABLE'
export type ComparisonContext = { routineId: UUID; sourcePlacementId: UUID; standardExerciseId: UUID; manufacturerId: UUID | null; loadType: LoadType | null; plannedSetCount: number; minReps: number; maxReps: number; approvedWeightKg: Decimal; unit: 'KG' }
export type BenchmarkEvidence = { sessionId: UUID; sessionVersion: Counter; endedAt: Instant; performedSetIds: UUID[]; reps: number[]; repsSum: Counter; ruleVersion: string }
export type SessionBenchmarks = Scope & { sessionId: UUID; version: Counter; writerEpoch: Counter; items: {
  sessionExerciseId: UUID; context: ComparisonContext | null; reasonCode: string | null; benchmark: BenchmarkEvidence | null
}[] }
export type PendingApproval = { sessionExerciseId: UUID; requestIds: UUID[]; sourcePlacementId: UUID;
  combination: Equipment & { standardExerciseId: UUID }; approvalEventId: UUID | null }
export type CompletionAssessment = { schemaVersion: 2; ruleVersion: 'task009-completion-v1' | 'task009-completion-v2' | 'deload-record-only-v1'; pendingApprovals?: PendingApproval[]; sessionVersion: Counter; assessedAt: Instant;
  overallWeightPlanComplete: boolean | null; exercises: { sessionExerciseId: UUID; eligible: boolean; reasonCodes: string[]; comparisonContext: ComparisonContext | null;
    evaluatedPerformedSetIds: UUID[]; evaluatedReps: number[]; repsSum: Counter; benchmarkEvidence: BenchmarkEvidence | null; advice: Advice; adviceReason: string }[] }
export type AchievementStatus = 'FULL' | 'PARTIAL' | 'BELOW' | 'UNVERIFIABLE'
export type AchievementCounts = { planned: number; completed: number; unknown: number }
export type Achievement = {
  plannedExercises: Counter; completedExercises: Counter; unverifiableExercises: Counter; performedExercises: Counter
  displayStatus: AchievementStatus; weight: AchievementCounts; cardio: AchievementCounts
}
export type AchievementDetail = {
  sessionExerciseId: UUID; initialSlotId: UUID; kind: 'WEIGHT' | 'CARDIO'; status: AchievementStatus; reasonCodes: string[]
}
export type Session = Scope & { id: UUID; status: 'ACTIVE' | 'FINISHED' | 'AUTO_CLOSED'; version: Counter; startedAt: Instant; workoutDate: string; startedTimeZone: string;
  deloadPeriodId?: UUID; deloadPlanId?: UUID;
  timingEditorStartedAt: Instant | null; timing: WorkoutTiming; recordCorrected?: boolean;
  editorDeviceId: UUID; writerEpoch: Counter; localRevision: Counter; lastWorkoutSyncedAt: Instant; initialPlan: InitialPlan; lastSnapshotSavedAt: Instant | null;
  loadSemanticsByExercise?: Record<UUID, LoadSemantics>;
  snapshot: { state: Snapshot; approvalResults: ApprovalResult[]; recordedContexts: { setId: UUID; approvalStateAtRecording: string; approvedWeightKgAtRecording: Decimal | null }[] };
  endedAt: Instant | null; closedAt: Instant | null; completionAssessment: CompletionAssessment | null; achievement: Achievement | null; achievementDetails: AchievementDetail[]; deletedAt: Instant | null }
export type ActivePerformedSet = Omit<PerformedSet, 'weightContext'> & { weightContext: ActiveWeightContext }
export type SnapshotRequest = { dataGeneration: Counter; editorDeviceId: UUID; writerEpoch: Counter; localRevision: Counter;
  snapshot: Omit<Snapshot, 'performedSets'> & { performedSets: ActivePerformedSet[] } }
export type SnapshotAck = Scope & { sessionId: UUID; writerEpoch: Counter; acceptedLocalRevision: Counter; version: Counter; snapshotSavedAt: Instant; lastWorkoutSyncedAt: Instant; duplicate: boolean; approvalResults: ApprovalResult[] }
export type FinishRequest = SnapshotRequest & { endedAt: Instant }
export type Resolution = { dataGeneration: Counter; sessionExerciseId: UUID; pendingRequestIds: UUID[]; occurredAt: Instant } & (
  { decision: 'KEEP_CURRENT'; newApprovalRequest: null } | { decision: 'REAPPROVE'; newApprovalRequest: { id: UUID; sequence: Counter; expectedRoutineVersion: Counter; previousApprovedWeightKg: Decimal; nextApprovedWeightKg: Decimal } })
export type ActiveResolution = Resolution & { editorDeviceId: UUID; writerEpoch: Counter; expectedSessionVersion: Counter; expectedLocalRevision: Counter }
export type ClosedResolution = Resolution & { expectedVersion: Counter; expectedApprovalEventId: UUID | null }
export type CardioCorrection = { id: UUID; activeMs?: number; corrected?: boolean; distanceKm?: Decimal | null;
  averageBpm?: number | null; measurement?: Partial<CardioMeasurement> | null }
export type RecordEdit = { dataGeneration: Counter; expectedVersion: Counter; setCorrections: { id: UUID; weightKg: Decimal; reps: number; bodyweightLoad?: BodyweightLoad }[];
  cardioCorrections: CardioCorrection[]; deletedPerformedSetIds: UUID[]; deletedCardioResultIds: UUID[] }
export type RecordAck = Scope & { sessionId: UUID; status: Session['status']; version: Counter; changed: boolean; changeEventIds: UUID[]; achievement: Achievement | null; deletedAt: Instant | null }
export type FinishAck = SnapshotAck & { status: 'FINISHED'; currentVersion: Counter; deletedAt: Instant | null; endedAt: Instant; closedAt: Instant; completionAssessment: CompletionAssessment; achievement: Achievement | null }
export type ResolutionAck = Scope & { sessionId: UUID; writerEpoch: Counter; localRevision: Counter; version: Counter; lastWorkoutSyncedAt: Instant; approvalResults: ApprovalResult[] }
export type ClosedResolutionAck = Scope & { sessionId: UUID; status: Session['status']; version: Counter; changed: boolean; approvalResults: ApprovalResult[] }
export type WeightReview = { schemaVersion: 1; ruleVersion: 'workout-weight-review-v1'; sessionVersion: Counter; assessedAt: Instant;
  exercises: { sessionExerciseId: UUID; advice: Advice; reasonCodes: string[]; referenceWeightKg: Decimal | null; plannedSetCount: number;
    completedSetCount: number; minReps: number; maxReps: number; incomplete: boolean;
    sets: { performedSetId: UUID; ordinal: number; reps: number; contributes: boolean }[] }[] }
export type ChangeEvents = Scope & { sessionId: UUID; version: Counter; events: { id: UUID; recordKind: 'SET' | 'CARDIO' | 'SESSION'; recordId: UUID;
  changeKind: 'CORRECTED' | 'DELETED' | 'RECOVERED'; before: Record<string, unknown> | null; after: Record<string, unknown> | null; changeContext: Record<string, unknown> | null; recordedAt: Instant }[] }
export type ClosedQuery = ({ view: 'MONTH'; month: string } | { view: 'RECENT_7_DAYS'; timeZone: string }
  | { view: 'ALL' | 'RECENT_PERFORMED' } | { view: 'SEARCH'; searchBy: 'ROUTINE' | 'EXERCISE'; target: string })
  & { cursor?: string; limit?: number; sessionScope?: import('../statistics/api.ts').RecordSessionScope }
export type ProgressAssessment = Scope & { sessionId: UUID; status: 'ACTIVE'; version: Counter; writerEpoch: Counter; localRevision: Counter;
  kind: 'PROVISIONAL'; reasonCodes: string[]; evaluation: CompletionAssessment | null }
export type ClosedSummary = { id: UUID; version: Counter; routineId: UUID | null; routineName: string; status: 'FINISHED' | 'AUTO_CLOSED'
  startedAt: Instant; endedAt: Instant | null; closedAt: Instant; workoutDate: string; recordDate: string; displayTimeZone: string
  timing: WorkoutTiming; recordCorrected: boolean; achievement: Achievement }
export type ClosedRange = { fromDate: string | null; toDateExclusive: string | null
  dateBasis: 'WORKOUT_DATE' | 'RECORD_END_DATE' | null; timeZone: string | null }
export type ClosedPage = Scope & { range: ClosedRange; sessions: ClosedSummary[]; nextCursor: string | null }

export type ClosedRoutineCandidate = { key: string; name: string; lastClosedAt: Instant }
export type ClosedRoutineCandidates = Scope & { items: ClosedRoutineCandidate[]; nextCursor: string | null }
export type RoutineDeleteTarget = { id: string; expectedVersion: string }
