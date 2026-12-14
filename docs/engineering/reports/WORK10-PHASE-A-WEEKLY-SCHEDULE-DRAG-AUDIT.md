# WORK 10 Phase A · 주간 일정 드래그 및 날짜 교환 조사

2026-12-14 · **조사 완료 / 사용자 검토 대기**

## 1. 결론과 검토 항목

| 질문 | 조사 결론 |
| --- | --- |
| 일정 저장 구조 | 일반은 프리셋 하나의 월~일 반복 배정과 별도 적용 이력이다. 디로딩은 기간 안의 실제 날짜별 임시 배정과 별도의 디로딩 루틴 정의다. |
| 기존 API로 교환할 수 있는가 | 가능하다. 일반은 변경하지 않은 요일을 포함한 프리셋 전체를 한 번 PUT한다. 디로딩은 두 날짜를 한 번 PUT한다. 두 경로 모두 사용자 잠금과 트랜잭션을 사용한다. |
| 두 모드 모두 지원할 수 있는가 | 공통 루틴 주간 그리드에서 같은 조작을 제공하고 각 모드의 저장 경로를 사용한다. 일반 교환은 앞으로 반복 적용된다. 디로딩 교환은 현재 기간의 두 날짜에만 적용된다. |
| 기존 운동을 보호할 수 있는가 | 일반 실제 적용과 디로딩 배정은 진행 세션을 서버에서 보호한다. 일반은 확정 START·최초 MISS·세션 원본을 보존하며, 디로딩은 영속 수행 날짜를 잠근다. 디로딩의 닫힌 무수행 회차는 기존 일정 API의 정리 대상이 될 수 있다. |
| 드래그 라이브러리가 필요한가 | 현재 범위에는 새 의존성 없이 구현할 것을 권장한다. 그리드 전용 길게 누르기·대상 판정과 기존 Pointer Events 패턴을 사용하고, 터치 스크롤은 실기기 검증을 통과해야 한다. |
| 가장 큰 위험은 무엇인가 | 일반 프리셋의 반복 변경을 이번 주 두 날짜만의 이동으로 받아들이는 경우, 그리고 START 경합·응답 유실 후 같은 교환을 다시 계산해서 전송하는 경우다. |
| 최소 구현 범위 | 현재 루틴 탭의 한 프리셋 또는 한 디로딩 날짜 창에서 운동일↔운동일·운동일→휴식을 지원한다. 두 기존 PUT과 서버 확인형 화면 반영을 사용한다. 이 범위에 새 엔드포인트와 Migration은 필요하지 않다. |

**Phase B 승인 항목.** 일반 모드의 반복 적용 범위를 노출하고, 드래그의 시작·대상을 표시된 주의 오늘 이후로 제한할 것을 제안한다. 일반 모드에서 종료 세션이 확인된 오늘은 드래그 대상에서 제외한다. 디로딩에서도 실제 수행이 확인된 날짜를 제외하고, 닫힌 무수행 회차가 조회되는 오늘은 드래그에서 제외하는 보수적 범위를 제안한다. 후자는 기존 수동 일정 편집의 무수행 정리 정책을 바꾸지 않는다. 한 주만 바꾸는 일반 날짜 예외와 서버가 실제 날짜·종료 세션 차단까지 반드시 보장해야 하는 범위는 5절의 추가 계약 검토 대상이다.

조사 기준은 PWA `fac7116`(`package.json` 0.9.2), Backend `534ab07`의 로컬 작업 트리다. 양쪽 `AGENTS.md`는 SHA-256이 일치했다. 서버 주간 일정·디로딩 API 문서 등의 기존 미커밋 변경을 읽고 핵심 계약을 Controller·Service와 대조했다. 문서에 적힌 이전 검수 결과와 이번 읽기 전용 조사를 구분한다. [공통 규칙](../../../AGENTS.md) · [Backend 공통 규칙](../../../../overload-server/AGENTS.md) · [Frontend 현황](../frontend.md#87-v09-적용-범위와-구현-상태) · [Backend 현황](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황) · [최신 제품 결정](../../product/Overload_UI_Decision_Log_v0.9.md#1025--2026-11-16-최신-정책-확정과-구현-경계)

## 2. Frontend 데이터와 화면

| 단계 | 일반 모드 | 디로딩 모드 |
| --- | --- | --- |
| 조회·권한 | `WorkoutWorkspace` → `useTrainingSchedule` → `WeeklyScheduleApi.read`. 계정·세대별 상태에서 `viewedId` 또는 활성 ID로 화면 프리셋을 정한다. 관리 준비·진행 운동·미확인 START·디로딩 보호·조회/저장 상태가 편집 진입을 제한한다. 조회 프리셋과 적용 프리셋은 다를 수 있다. | `useTrainingSchedule`이 보호 상태와 `current`의 `Period`를 조합한다. `DeloadPeriodPane`은 `period.routines`, 살아 있는 `period.plans`의 날짜 맵, `performedDates`를 사용한다. 기간 확인, `records.sessionsVerified`, `changeUncertain`, `serverActive`와 기간 시간대의 일차를 적용한다. ACTIVE 중 일반 보기는 읽기 전용이다. |
| 렌더링 | `RoutineCards` → `WeekDateGrid`. 일반 프리셋 `assignments: {dayOfWeek, routineId}[]`를 계정 달력의 월~일 날짜에 투영한다. 미확정 시간대만 브라우저 IANA 시간대로 표시한다. 가로 7칸과 세로 목록이 같은 모델을 쓰고 짧은 탭은 해당 날짜의 루틴 목록을 필터링한다. | 같은 `RoutineCards`와 `WeekDateGrid`에 `datedSchedule.dates/byDate`를 공급한다. 날짜 키는 `YYYY-MM-DD`다. 1~7일차에는 시작일~권장 종료일, 8~10일차에는 연장 3일을 표시한다. 요일 배열은 카드 등에 쓰는 표시용 표현이며 날짜 변경의 식별자는 실제 날짜다. |
| 기존 편집 | 주간 일정 편집 → `PresetAssignmentEditor` → `ScheduleEditor`의 요일별 루틴/휴식 선택 → 확인 후 `training.write({type: 'assign'}, base)`. 화면은 편집 시작본과 최신 상태·프리셋 버전을 비교한다. | 주간 일정 편집 → 동일 `ScheduleEditor`에 날짜 슬롯과 잠금 요약을 전달 → 변경 날짜만 `controls.schedule(period, updates)`. 열린 초안의 첫 날짜가 자정에 바뀌면 기존 슬롯을 고정하고 저장을 막는다. |
| 게시·재조회 | `useTrainingSchedule.write`가 한 건만 전송하고 진행 중 조회를 중단한다. 응답 검증 후 전체 `LiveSchedule`을 게시한다. 실패·충돌은 재조회하며 쓰기를 자동 재전송하지 않는다. 홈·Overview의 활성 ID/프리셋 버전/적용 버전 키가 바뀌면 관련 데이터를 다시 준비한다. 비활성 편집 결과는 해당 루틴 탭과 선택 프리셋 계획에 나타난다. | `useDeloadControls.planChange`가 `prepareDeloadTransition`에서 계정·세대, 로컬 편집·START 시도·미전송 쓰기를 확인한다. 성공은 최신 기간을 게시하고 관련 조회를 갱신한다. 응답 미확인은 메모리에 고정한 본문과 `requestId`로 사용자 재확인을 제공한다. 확정 오류는 기존 갱신 경로를 사용한다. |

[Workspace](../../../src/features/workout-online/WorkoutWorkspace.tsx) · [루틴 카드](../../../src/features/workout-online/RoutineCards.tsx) · [공통 날짜 그리드](../../../src/components/common-ui/WeekDateGrid.tsx) · [일정 편집기](../../../src/features/statistics/WeeklySchedulePanel.tsx) · [일정 상태 훅](../../../src/features/workout-online/useTrainingSchedule.ts) · [일반 API 클라이언트](../../../src/features/statistics/weekly-schedule.ts) · [디로딩 기간 화면](../../../src/features/deload/DeloadPeriodPane.tsx) · [디로딩 조작 훅](../../../src/features/deload/useDeloadControls.ts) · [디로딩 API 타입·클라이언트](../../../src/features/deload/api.ts)

일정 조회·저장은 온라인 경로다. 일반 일정의 확인 상태는 계정·세대별 React 스냅샷에 보관되고, `pageshow`·탭 가시성 복귀·재조회로 새 서버 상태를 받는다. 별도의 일정 변경 푸시나 오프라인 편집 큐는 없다. Service Worker는 허용된 정적 자산과 셸을 처리한다. IndexedDB의 `startAttempts`, `localWorkouts`, `sessionCopies`, `meta`의 `closedWrite`는 운동 기록의 복원과 확정 쓰기 보호에 사용한다. 일반 일정 편집은 `state.attempt`와 관리 잠금을 사용하지만 `prepareDeloadTransition`처럼 펜딩 운동 쓰기 전체를 직접 조회하는 경로는 아니다. 새 드래그의 드롭 직전에는 양쪽에서 기존 계정·세대별 로컬 보호 확인을 재사용하고, 읽기 실패도 교환 가능으로 간주하지 않는다. [오프라인 보호](../frontend.md#12-진행-운동의-로컬-보호-및-복원) · [WorkoutStore](../../../src/features/workout-online/storage.ts) · [Service Worker](../../../src/pwa/worker.js) · [화면 전환 기준](../screen-transitions.md)

## 3. Backend 구조와 현재 API

### 일반 프리셋

- `WeeklyScheduleController`의 `GET /api/v1/weekly-schedule`은 `WeeklyScheduleService.read`를 호출한다. `WeeklySchedule.View`는 `dataGeneration`, `stateVersion`, 활성 ID, 순환 상태·다음 전환, 시간대, 현재 적용 버전/시각과 프리셋 목록을 반환한다. `WeeklyScheduleStore`는 JDBC로 `weekly_schedule_presets`(사용자·세대·ID, 표시 순번·이름·버전·순환 포함, JSONB 배정)와 `weekly_schedule_state`(사용자·세대, 활성 ID·상태 버전·순환)를 읽고 쓴다. `weekly_schedule_versions`는 별도의 불변 적용 스냅샷이며 `routine_plan_history`는 당시 루틴 내용을 보존한다. 주간 모델은 Java record/JDBC로 구현되어 있다. [Controller](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WeeklyScheduleController.java) · [DTO](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WeeklySchedule.java) · [Store](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WeeklyScheduleStore.java) · [스키마](../../../../overload-server/docs/database/schema.md#weekly_schedule_presets)
- `PUT /api/v1/weekly-schedule/presets/{id}/assignments`는 `{dataGeneration, expectedStateVersion, expectedPresetVersion, assignments, timeZone?}`를 받는다. `assignments`는 **전체 교체**다. 월=1~일=7로 같은 요일은 최대 한 번, 배열 최대 7개, 휴식은 요일 생략, UUID는 같은 계정·세대의 사용 가능한 루틴이어야 한다. 같은 루틴을 여러 요일에 배정할 수 있다. 요청 파서는 요일 순으로 정규화한다. `/active`·`/rotation`은 활성 전환·순환 설정이며 교환 저장에는 호출할 필요가 없다. [API 계약](../../../../overload-server/docs/api/weekly-schedule.md#api-계약) · [요청 파서](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WeeklyScheduleRequests.java)
- `WeeklyScheduleService.edit`는 `workoutTransactionManager`의 쓰기 트랜잭션에서 `users FOR UPDATE` → 세대·일반 쓰기 가능 여부 → 상태·프리셋 버전 확인 순으로 진행한다. 활성 배정이 바뀌면 `AppliedWeeklySchedule.apply`가 ACTIVE 세션·달력 마감·시간 역행을 검증하고 서버 시각과 계정 날짜의 새 버전 및 루틴 계획 이력을 기록한다. 최초 적용만 달력 기준을 등록한다. 적용 실패 시 앞선 프리셋 수정도 롤백된다. 비활성 편집은 루틴 유효성을 확인하고 해당 프리셋만 변경한다. 코드상 비활성 편집 분기에는 일반 ACTIVE 조회/차단이 없으며 일반 제품 UI의 관리 잠금과 구별해야 한다. 정상 적용은 활성 ID·자동 순환 위치를 유지한다. [Service](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WeeklyScheduleService.java) · [실제 적용](../../../../overload-server/src/main/java/com/overload/overload_server/routine/AppliedWeeklySchedule.java) · [루틴 계획 이력](../../../../overload-server/src/main/java/com/overload/overload_server/routine/RoutinePlanHistory.java)
- 일반 START는 같은 사용자 잠금 아래 `InitialPlan`과 `scheduleVersionAtStart`, 날짜를 고정한다. 첫 예정 START 또는 최초 MISS가 날짜 판정의 근거가 된다. 두 근거가 없는 당일은 이후 적용 이력의 영향을 받을 수 있다. 일반 START는 선택 루틴 ID를 받아 기록을 만들고 시작 시각의 유효 적용 이력을 참조한다. 일정과 START가 경합해도 기존 세션을 옮기지는 않으며, 준비해 둔 일반 START가 최신 프리셋과 다른 루틴으로 기록될 수 있다. 예정 외 루틴으로 이미 종료한 당일의 실제 수행은 보존되지만, 예정 START가 고정되지 않았다면 해당 날짜의 계획 표시는 달라질 수 있다. 지난 날짜의 당시 배정·이력과 최초 START/MISS는 보존한다. G3/G4는 기존 근거로 계산하고 아직 확정되지 않은 이후 계획·판정에는 정상적인 일정 변경 효과가 생길 수 있다. [START Service](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSessionService.java) · [달력 근거](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WorkoutCalendarRepository.java) · [계획 계산](../../../../overload-server/src/main/java/com/overload/overload_server/statistics/PlanningCalculator.java)

### 디로딩 기간의 날짜 배정

- `DeloadPeriodController`의 `GET /api/v1/deload-periods/current` 및 `GET /api/v1/deload-periods/{period}`는 `DeloadPeriodService`를 통해 기간을 조회한다. Repository의 `Stored`, `SavedRoutine`, `SavedPlan` record가 기간과 현재 루틴·날짜별 스냅샷을 표현한다. JDBC의 `deload_periods`는 소유자·세대·버전·고정 시간대·기간 경계·불변 편성 원본 및 마지막 변경 ID/해시를, `deload_routines`는 운동 종목과 목표, 태그·보관 여부를 저장한다. `deload_temporary_plans`는 날짜·기간 내 위치·배정 ID/버전·초기/현재 계획 JSON·논리 삭제 및 선택적 `routine_id`를 저장한다. 살아 있는 날짜와 위치는 기간당 하나씩이며 빈 날짜는 휴식이다. 이미 생성된 운동 세션은 배정 ID와 자체 최초 계획을 참조한다. [Controller](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodController.java) · [조회 Service](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodService.java) · [Repository·응답 record](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodRepository.java) · [DB 설계](../../../../overload-server/docs/database/schema.md#v71-디로딩-루틴과-날짜별-배정-분리) · [ERD](../../../../overload-server/docs/database/erd.md)
- `PUT /api/v1/deload-periods/{period}/schedule`은 `{dataGeneration, expectedVersion, requestId, assignments: [{date, routineId}]}`로 지정 날짜만 저장한다. 휴식은 `routineId: null`이다. 파서는 1~10개, 유효하고 중복 없는 날짜, UUID/NULL을 검증한다. `DeloadTemporaryPlans.schedule`은 사용자 잠금 아래 세대와 ACTIVE 기간, 마감, 요청/기간 버전, 진행 세션, 각 날짜와 영속 수행 여부를 검사한다. 오늘부터 기간 1~7일차에는 권장 종료일, 8~10일차에는 최대 종료일까지 가능하다. 대표 거절은 `ACTIVE_SESSION_EXISTS`, `DELOAD_DATE_CONFLICT`, `DELOAD_PLAN_FROZEN`, `DELOAD_PERIOD_VERSION_CONFLICT`다. 두 번째 날짜가 실패하면 첫 번째 날짜의 변경과 회차 정리도 함께 롤백된다. [임시 계획 계약](../../../../overload-server/docs/api/deload-periods.md#디로딩-루틴과-일정-관리--g5-2) · [요청 파서](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodRequests.java) · [일정 쓰기 Service](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadTemporaryPlans.java)
- 배정 교체는 기존 행을 논리 삭제하고 **현재 루틴 정의에서** 대상 날짜의 새 스냅샷을 만든다. 원래 행의 날짜와 초기 계획은 V71 트리거가 보호한다. 따라서 운동 구성·순서·현재 목표를 옮기는 데는 기존 API가 적합하다. 기존 배정의 ID·버전·당시 원본 JSON이나 자동 생성 출처 메타까지 이동 계약에 포함하면 현재 API로는 보장할 수 없다. 과거 또는 `routineId=null`인 보존 스냅샷을 이동 후보로 삼지 않는다. 디로딩 START는 새 배정 ID·버전·기간 시간대를 재검증하여 삭제된 배정으로의 START를 거절한다. [V71 불변 배정](../../../../overload-server/src/main/resources/db/migration/V71__separate_deload_routines_and_assignments.sql) · [세션 API](../../../../overload-server/docs/api/workout-sessions.md#g5-2-디로딩-세션)
- 자동 편성은 선택한 일반 프리셋·루틴 원본과 WORK 09의 적용률로 새 임시 루틴과 배정을 만든다. 수동 일정 PUT은 저장된 루틴 정의를 재사용하며 재감량·재편성·기간 갱신을 수행하지 않는다. 이후 사용자가 별도로 방식을 재선택하면 기존 규칙에 따라 변경 가능한 날짜가 새 추천으로 재배정될 수 있다. 영속 수행 날짜와 불변 일반 원본은 보호된다. 권장 **유효 주수** 설정과 실제 기간 권장 7일/최대 10일은 별개다. 교환으로 8일차 안내·10일차 종료·수동 복귀·무수행 취소·원래 활성 프리셋 및 순환 복구의 기준을 바꾸지 않는다. [WORK 09 승인 정책](../../product/Overload_Deloading_Design_Specification_v1.8.md#work09-deload-policy) · [기간 종료·복귀 계약](../../../../overload-server/docs/api/deload-periods.md#완료취소자동-종료--g5-3) · [기간 종료 Service](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodLifecycle.java)

두 쓰기는 기존 세션 인증과 CSRF를 사용한다. 일반 읽기는 읽기 전용 REPEATABLE READ이고 두 일정 쓰기는 READ COMMITTED와 동일 계정의 선행 행 잠금을 사용한다. 잠금은 START 및 기간·순환 전이와의 순서를 정하고 버전은 오래된 화면의 덮어쓰기를 막는다. [일반 적용 이력과 트랜잭션](../../../../overload-server/docs/api/weekly-schedule.md#적용-이력과-트랜잭션) · [디로딩 인증·쓰기](../../../../overload-server/docs/api/deload-periods.md#인증읽기쓰기)

## 4. Phase B 교환 범위와 운동 상태

| 상황 | 지원 범위 및 제안 |
| --- | --- |
| 운동일 ↔ 운동일 | 같은 화면의 두 슬롯에서 루틴 참조를 맞바꾼다. 동일 날짜나 동일 루틴끼리는 변경 없이 종료한다. |
| 운동일 ↔ 휴식 또는 미배정 | 허용한다. 운동일을 시작점으로 휴식일에 놓으면 원래 자리가 휴식이 된다. 일반은 배열에서 원래 요일을 빼고 새 요일을 추가한다. 디로딩은 원래 날짜에 `null`, 목적 날짜에 루틴 ID를 명시한다. 비어 있는 칸에서는 드래그를 시작하지 않는다. |
| 여러 운동 / 여러 루틴 | 한 슬롯은 루틴 하나며 루틴의 웨이트·유산소·세트·목표·순서를 한 단위로 유지한다. 하루에 여러 루틴을 배정하거나 두 루틴을 합칠 수 없다. 동일 루틴의 다른 날짜 배정은 유지한다. 실제로 같은 날 수행한 여러 세션은 별개 기록이다. |
| 과거·다른 화면·경계 | 일반 프리셋 내 교환만 제공하고 화면상의 과거 날짜는 드래그에서 잠그는 안을 권장한다. 이전 기록의 당시 계획은 기존 조회 경로로 본다. 디로딩은 활성 기간의 현재 창 중 오늘 이후·상한 안의 날짜만 허용한다. 프리셋 간, 요일 창 변경 중, 일반·디로딩 간 이동은 범위 밖이다. |

| 운동·저장 상태 | 현재 코드의 보호 | Phase B 동작 제안 |
| --- | --- | --- |
| START 전 / 확인된 예정 일정 | 저장 가능. 슬롯의 루틴이나 배정이 운동 기록 생성을 의미하지 않는다. | 준비된 계정·세대와 날짜 창에서만 활성화한다. |
| 진행 중 또는 다른 기기에서 서버 ACTIVE | 일반 활성 실제 적용과 디로딩 배정을 서버에서 거절한다. 일반 비활성 편집 분기는 적용 이력을 쓰지 않는다. 공용 계정 UI에는 다른 로그인 ACTIVE와 자기 편집기를 구분하는 예외가 있다. | 드래그는 관측한 ACTIVE 동안 양쪽과 비활성 프리셋 모두 보수적으로 잠근다. 권한 인계·자동 종료·세션 편집에 개입하지 않는다. 조회 후 시작한 상대 기기의 운동은 실제 적용/배정 경로에서 사용자 잠금으로 경합을 해결한다. |
| 종료 및 실제 수행 | 일반 운동의 날짜·최초 계획·실제 수행은 그대로다. 첫 예정 START 또는 최초 MISS는 고정되며, 다른 루틴으로 수행한 오늘의 계획까지 모두 고정하는 API는 아니다. 디로딩은 최초 영속 수행 표식이 있는 날짜를 차단하며 표시용 기록 삭제 후에도 보호한다. | 지난 날짜 및 확인된 종료 세션이 있는 오늘을 교환 후보에서 제외한다. 영속 수행일은 종료 원본과 현재 배정 모두 보존한다. |
| 디로딩 종료 회차에 영속 수행이 없음 | 해당 날짜가 편집 가능 창이면 기존 API는 FINISHED/AUTO_CLOSED 회차의 원본·종료 상태·FINISH 근거를 보존하면서 `abandonedAt/deletedAt`·버전을 기록할 수 있다. | 이 경우는 드래그에서 제외하는 범위를 제안한다. 프리뷰에서 확인 가능한 회차 목록을 사용한다. 이 차단이 모든 기기·경합에서 필수라면 서버 검증이 추가로 필요하다. |
| START·FINISH·기록 쓰기 결과 미확인 또는 서버 전송 대기 | 현 기기의 보호 데이터는 IndexedDB, 서버의 권위는 ACTIVE·실제 수행·세대·버전이다. 타 기기에서 서버에 도달한 적 없는 로컬 기록은 서버 일정 조회로 확인할 수 없다. | 현 기기의 미확인 START·스냅샷·FINISH·기록 쓰기를 확정하기 전 교환을 차단한다. 드래그 때문에 동기화하거나 권한을 가져오지 않는다. 기존 편집권·epoch 정책을 적용한다. |
| 다른 기기의 일정 편집, 순환, 기간/계정 변경 | 일반 상태/프리셋 버전, 디로딩 기간 버전, 양쪽 데이터 세대를 검사한다. 일반 순환이 먼저 상태 버전을 올리거나 디로딩 기간이 먼저 끝나면 해당 화면의 오래된 쓰기를 적용할 수 없다. | 경쟁에서 실패하면 최신 일정만 게시하고 다시 선택하게 한다. 새 버전으로 재계산하거나 두 프리셋의 데이터를 합치지 않는다. |

[일반 프리셋 결정](../../product/Overload_UI_Decision_Log_v0.9.md#1016--다중-주간-루틴-일정과-자동-순환) · [진행 운동 보호 정책](../../product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection) · [닫힌 무수행 회차 처리](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSessionRepository.java)

## 5. 원자성·저장 복구와 API 변경 판단

1. **드래그는 한 화면의 확인본에서 시작한다.** 계정·세대, 모드, 조회 프리셋 ID와 상태/프리셋 버전 또는 기간 ID/버전, 날짜 창과 시작 날짜를 고정한다. 실제 드롭 좌표로 대상 날짜를 확인한 뒤 현재 스냅샷·권한·미전송 상태를 다시 확인한다. 프리셋 전환·회전·기간 변경이나 자정이 감지되면 오래된 조작은 취소한다.
2. **일반은 완성된 요일 배열 하나를 저장한다.** 월 A, 목 B를 교환하면 월 B, 목 A와 변경 없는 요일 모두를 같은 본문에 넣는다. 상태·프리셋 버전과 적용 기록이 원자적이다. 별도 `requestId`가 없고 버전 검사가 무변경 검사보다 앞선다. 성공 응답이 유실되어도 같은 변경을 다시 실행하거나 최신 버전으로 재전송하지 않는다. 현재 프리셋을 재조회하고 보냈던 최종 배열과 비교한다. 일치하면 현재 결과를 보여주되 동일 요청이 커밋되었다는 증거로 단정하지 않는다. 불일치하면 최신값을 보여주고 재선택을 받는다.
3. **디로딩은 두 날짜를 같은 PUT에 보낸다.** `expectedVersion`과 `requestId`, 배열 순서와 값까지 고정한다. 직전 변경의 동일 ID·본문만 무변경 ACK를 받는다. 같은 ID의 다른 본문은 `DELOAD_REQUEST_CONFLICT`이며 이후 변경이나 기간 종료·마감이 앞서면 이전 쓰기가 재실행되지 않는다. 응답을 잃으면 기존 `저장 결과 확인` 경로로 재확인하거나 최신 기간을 조회한다. 전체 새로고침으로 메모리의 고정 요청을 잃었으면 먼저 조회한다.
4. **서버 확인형 표시를 사용한다.** 저장 중에는 두 날짜에 처리 중임을 표시하고 마지막 확인 배정과 화면 스크롤·선택을 유지한다. 성공 응답으로 두 슬롯을 함께 갱신한다. 확정 거절이면 임시 강조를 지우고 마지막 확인본으로 돌아간 뒤 필요 시 재조회한다. 응답 유실·타임아웃·서버 오류와 같이 커밋 여부가 모호하면 원복 저장을 보내지 않고 확인을 진행한다. 확인 전에 새 드래그·중복 PUT을 잠근다. 처리 중 계정·세대 변경 후에는 이전 응답을 게시하지 않는다.
5. **온라인에서만 저장한다.** 오프라인이나 조회 미검증이면 표시 가능한 확인본과 기존 짧은 탭을 제공하고 드래그 저장은 막는다. 드래그 뒤 연결이 끊기면 확정 실패와 응답 미확인을 구분한다. 복귀·재조회로 같은 계정의 최신 상태를 반영하며 저장을 예약하지 않는다.

**API·DB 권장 범위.** 일반 프리셋 반복 편집과 디로딩 루틴 재배정을 그대로 쓰는 경우 새 API·DB·로컬 저장 형식이 필요하지 않다. 일반 PUT은 실제 달력 날짜와 선택 시점의 날짜를 받지 않는다. 따라서 화면 잠금만으로는 PUT이 자정이나 다른 기기의 당일 종료와 경합할 때까지 같은 날짜 정책을 강제할 수 없다. 서버 보장이 승인되면 기존 쓰기 Service의 사용자 잠금 안에서 날짜·관련 회차를 검사하고, 일반 요청에는 이를 판정할 최소 날짜 전제의 확장을 먼저 검토한다. 디로딩 `/schedule`에는 이미 실제 날짜가 있으므로 특별한 회차 보호가 필요하면 그 Service의 검증 범위부터 결정한다. 기존 수동 일정 편집의 허용 동작도 영향 평가 대상이다. 일반 **이번 주만**의 날짜 교환이 승인되면 요일 배열 인코딩으로 대체할 수 없다. 두 날짜의 적용·우선순위·START/MISS/G3/G4·순환과 공존하는 날짜 예외를 설계하고 API와 저장 변경을 별도 승인해야 한다. 홈의 `오늘만 다른 루틴 선택`은 화면의 당일 선택 경로이므로 두 날짜 서버 저장 수단으로 사용할 수 없다. [일반 쓰기 계약](../../../../overload-server/docs/api/weekly-schedule.md#api-계약) · [디로딩 쓰기 계약](../../../../overload-server/docs/api/deload-periods.md#디로딩-루틴과-일정-관리--g5-2) · [홈의 오늘 선택](../../../src/features/home/HomePanel.tsx)

**날짜 검증.** 일반은 `schedule.timeZone`, 디로딩은 `period.timeZone`을 사용한다. `dateInZone`으로 오늘을 얻고 `weekDates/addDays/dayOfWeek`로 date-only 달력 값을 계산한다. 표시 인덱스·기기 시각의 UTC 날짜·24시간 밀리초 가산을 서버 배정의 키로 쓰지 않는다. 월·연도 변경, 월요일 순환, 디로딩 7→8일차 날짜 창, 10→11일차 종료, 시각대 변경·DST를 검증한다. 00시는 날짜 전환이며 일반 04시는 이전 날짜 판정 기준이다. 일반 PUT의 실제 효력은 서버 잠금 이후 시각에서 발생한다. 이번 주 보기를 고정한 드래그도 드롭 시 버전과 날짜를 다시 검증한다. [공통 날짜 계산](../../../src/features/home/model.ts) · [디로딩 날짜 창](../../../src/features/deload/presentation.ts) · [04시 판정](../../../../overload-server/docs/api/weekly-schedule.md#04시-판정과-재검사)

## 6. 드래그 방식과 UI 제안

| 방식 | iOS 터치·스크롤 | 접근성·유지보수·번들 |
| --- | --- | --- |
| 기존 Pointer Events 패턴 활용 | PC 마우스·펜과 터치의 입력 수명주기를 공유할 수 있다. 주간 그리드용 누르기 지연·이동 허용 범위·좌표 판정·취소가 필요하다. 터치 스크롤과 길게 누르기의 공존은 실기기에서 검증한다. | 기존 DOM과 스타일을 활용해 추가 의존성 0. `useDragOrder`는 즉시 capture·세로 Y 좌표·삽입 재정렬·핸들의 `touch-action: none`·↑/↓ 키를 사용한다. 프리셋 순번, 운동 종목, 디로딩 미리보기 순서에 쓰이며 날짜 칸 맞교환에는 이벤트 처리 패턴만 적합하다. |
| HTML Drag and Drop | 데스크톱 지원이 넓고 WebKit의 iPhone 구현도 존재한다. 브라우저의 네이티브 제스처·드래그 미리보기 제어에 의존하므로 동일한 길게 누르기·스크롤·취소 경험을 검증해야 한다. | 추가 의존성 0. 터치 활성화와 키보드/단일 탭 대안, 드래그 중 커스텀 강조는 별도 작업이다. 현재 그리드의 조작 계약에는 우선순위가 낮다. |
| 이미 설치된 드래그 라이브러리 | `package.json`과 잠금 파일에서 재사용할 전용 드래그 패키지를 확인하지 못했다. | WORK 09의 비교용 Motion 의존성은 제거되었다. 제품에는 자체 FLIP이 적용되어 있으며 주간 일정 입력과 독립이다. |
| 외부 라이브러리 예시 dnd kit | PointerSensor의 지연·허용 범위와 자동 스크롤 선택지가 있다. 실제 iPhone Safari/설치형 PWA의 스크롤·핀치·취소 검증은 여전히 필요하다. | 키보드 센서가 있어도 드래그 없는 터치 대안과 도메인 검증은 구현해야 한다. 패키지 및 번들 증가량은 설치·빌드 전 미측정이다. 여러 컨테이너나 복잡한 자동 스크롤이 필요한 경우에 재평가한다. |

[기존 포인터 정렬 훅](../../../src/components/useDragOrder.ts) · [정렬 핸들 CSS](../../../src/components/DragOrder.module.css) · [현재 의존성](../../../package.json) · [WORK 09 마감](WORK09-CLOSEOUT.md) · [Safari Pointer Events](https://webkit.org/blog/9674/new-webkit-features-in-safari-13/) · [WebKit iPhone Drag and Drop 구현](https://bugs.webkit.org/show_bug.cgi?id=223596) · [dnd kit 센서](https://dndkit.com/react/guides/sensors/) · [dnd kit 변경이력](https://dndkit.com/changelog/)

- **대기·활성화.** 짧은 탭은 기존 날짜 선택과 루틴 목록 필터다. 주 입력의 길게 누르기와 작은 이동 허용 범위를 검수에서 조정한다. 활성화 전 세로 이동, 브라우저 `pointercancel`이나 멀티터치가 발생하면 예정 드래그를 취소한다. 그리드 전체에 `touch-action: none`을 적용하면 해당 위치에서 시작한 평소 스크롤도 막힌다. 반대로 길게 누른 뒤 CSS를 바꾸는 방식은 이미 시작된 터치의 스크롤 판정을 바꿀 수 없다. 항목에서 이동이 먼저 발생하면 스크롤을 허용하고, 홀드가 성립한 뒤 해당 터치의 취소 가능한 이동만 처리하는 제한된 Touch Events 경로를 함께 검증한다. 검수에서 일관되게 성립하지 않으면 드래그 손잡이 또는 명시적 교환 모드의 터치 영역을 사용자와 확인한다. [W3C Pointer Events 8.2](https://www.w3.org/TR/pointerevents3/#determining-supported-direct-manipulation-behavior) · [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action)
- **이동·강조.** 눌린 시작 날짜, 교환 가능한 날짜, 포인터 아래의 현재 대상, 잠긴 날짜를 구분한다. 기존 Onyx 표면과 일반/디로딩 강조색, 테두리와 접근성 상태를 활용한다. 가로/세로 모두 날짜 키로 판단하고 포인터 capture 중에도 좌표로 대상 셀을 찾는다. 페이지 스크롤로 칸의 위치가 바뀌면 최신 좌표로 판정한다. 한 날짜 창에서 모두 접근할 수 있는지 먼저 확인하고, 작은 화면의 세로 보기에서 필요하면 실제 스크롤 영역 가장자리에서 드래그 중에만 제한된 자동 스크롤을 검토한다. [현행 테마](../../product/Overload_UI_Visual_Theme_Spec_v0.9.md) · [공통 그리드 스타일](../../../src/components/common-ui/WeekDateGrid.module.css) · [MDN Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events)
- **종료·취소.** 유효한 다른 날짜에서 놓을 때만 저장한다. 같은 칸·영역 밖·잠긴 칸, Escape, capture 상실, 스크롤 인계, 보기 변경·앱 백그라운드에서는 저장 없이 원위치로 돌아온다. 실제 제스처 뒤에 생성되는 클릭만 억제하고 단순 탭과 키보드 클릭을 유지한다. 저장 중·성공·실패·확인 필요는 기존 버튼·안내·피드백을 활용한다. 날짜 선택·포커스는 달력 칸을 기준으로 유지하고, 처리 상태를 접근성 알림으로 제공한다.
- **드래그 없는 교환.** 루틴 탭의 기존 일정 조작 영역에서 `일정 교환`을 실행하고 두 날짜를 차례로 선택하는 방식을 제안한다. 키보드와 단일 탭이 같은 검증·저장 경로를 호출하도록 하고, 잠긴 날짜는 이유를 확인할 수 있게 한다. 기존 수동 편집도 유지한다. [W3C WCAG 2.2 드래그 대안](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)

## 7. Phase B 순서와 검증 계획

1. **범위 승인.** 일반 반복 적용 문구와 과거·오늘 종료·무수행 회차의 교환 차단 범위를 확정한다. ACTIVE/다른 기기·미확인 처리, 디로딩 재배정으로 달라지는 배정 ID와 보존할 운동 기록을 계약에 명시한다.
2. **격리 Preview.** 루틴 탭 실제 `RoutineCards`·`WeekDateGrid`에 선택적 드래그 동작을 붙인다. `RoutinePreview/preset-mock`과 `DeloadReview/deload-review`의 메모리 fixture를 사용해 시작·취소·교환·저장 중·실패·응답 유실·경합을 양쪽에서 시연한다. 기존 홈/통계/디로딩 편성의 `WeekDateGrid` 호출과 탭 필터·History·스크롤을 회귀 확인한다. [일반 Preview](../../../tests/fixtures/review/RoutinePreview.tsx) · [일반 mock](../../../tests/fixtures/review/preset-mock.ts) · [디로딩 Preview](../../../tests/fixtures/review/DeloadReview.tsx) · [디로딩 mock](../../../tests/fixtures/review/deload-review.ts)
3. **입력 집중 검증과 UI 승인.** Chromium에서 마우스·키보드·합성 터치, Android Chrome 및 iPhone Safari·설치형 PWA에서 실제 손가락 입력을 확인한다. 가로/세로·좁은 화면, 빠른 세로 스크롤·손가락 떼기, 길게 누른 뒤 세로 이동, 두 손가락, 시스템 컨텍스트 메뉴·텍스트 선택, 화면 모서리 스크롤, 포커스·읽기·모션 감소를 검사한다. 기존 Preview의 격리 진입점과 합성 인증을 재사용한다. [프리셋 Chromium](../../../tests/preset-review.test.mjs) · [공통 UI Preview](../../../tests/common-ui-preview.test.mjs) · [Frontend 검수 절차](../frontend.md#181-기본-ui-개발-절차)
4. **기존 API 연결과 PWA 집중 검증.** 일반 배열 전체 보존/빈 요일 이동과 디로딩 두 날짜/NULL 본문을 검사한다. 한 요청만 전송, 서버 ACK 이후 동시 게시, 짧은 탭, 오래된 응답·계정 전환, 네트워크 유실·재조회·고정 재확인, 오프라인 재진입, 미확인 START·FINISH·정정 보호를 시나리오로 확인한다. `deload-frontend.test.mjs`는 기존 스코프·정확한 쓰기 본문, `statistics.test.mjs`는 월~일 날짜와 공통 편집기, `preset-review.test.mjs`는 네트워크/충돌의 재조회 상호작용을 제공한다. [디로딩 클라이언트 검사](../../../tests/deload-frontend.test.mjs) · [통계·편집기 검사](../../../tests/statistics.test.mjs)
5. **격리 PostgreSQL·두 로그인 경합 검증.** 일반은 두 요일 교환·나머지 유지·적용 이력 1건·비활성 편집·버전 충돌·START와 순환 양쪽 순서·기존 최초 START/MISS와 기록 보존을 확인한다. 디로딩은 두 운동일/휴식, 두 번째 날짜가 보호·잘못된 루틴일 때 전부 롤백, 복수 날짜 동일 루틴, 닫힌 무수행 회차 정책, 같은 요청 ACK 및 이후 변경 충돌, 오래된 START, 7→8·10→11일차 및 수동/자동 복귀 경합을 검증한다. WORK 09 설정을 바꿔도 교환 자체가 재감량하거나 공식 기록을 갱신하지 않는지 확인한다. 두 번째 로그인은 같은 계정·세대에서 먼저 저장한 쪽만 유지되고 패자가 재조회하는지 본다. [일반 요일 파서 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/routine/WeeklyScheduleRequestsTests.java) · [일반 START·일정 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutSessionIntegrationTests.java) · [디로딩 배정·START 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadSessionIntegrationTests.java) · [기간·순환 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPeriodIntegrationTests.java) · [격리 환경 기준](../../../../overload-server/docs/engineering/test-environment.md#환경-선택)

기존 Backend 테스트에는 `startAndManualActivationSerializeWithOneScheduleOrigin`, `firstScheduledStartKeepsOriginalPlanAfterFinishAndImmediateReassignment`, `scheduleReplacesDatesAtomicallyWithoutRemovingSharedRoutine`, `onlyTheActuallyPerformedDateIsProtectedAfterFinish`, `assignmentReplayDoesNotOverwriteLaterChanges`가 있다. 신규 회귀는 사용자 드래그로 만들어진 정확한 2슬롯 본문과 유실·부분 실패·달력 경계처럼 기존 테스트의 단건 시나리오에서 확인하기 어려운 경계에 집중한다.

## 8. Phase A 검증 상태

실제 소스·계약·Migration 정의 및 기존 테스트 본문을 대조한 정적 조사다. 이번 단계의 산출물은 이 보고서 한 파일이다. 제품 실행, 테스트, 브라우저/실기기, 실제 DB 적용은 미실행이며 완료 판정에 포함하지 않았다. 제품 소스·API·Migration·앱 버전·의존성과 실제 데이터·공통 검수 환경은 변경하지 않았다. 착수 후 외부에서 기존 작업이 PWA `1170fbb`와 Backend `36eecb0`로 커밋되었다. 종료 리비전의 변경 범위를 확인했다. 주간 일정·디로딩 저장 소스는 조사 기준과 같으며, 관련 계약 문서의 변경은 착수 시 읽은 내용이다. 종료 상태는 PWA에 이 보고서만 미추적이며 Backend는 깨끗하다. 이 조사에서는 Git stage·commit·push를 수행하지 않았다.
