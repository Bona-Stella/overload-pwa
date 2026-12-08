# Overload UI v0.9 — 백엔드 연동 설계

**역할 · G6 PWA 연동 보조 지침.** 화면은 [UI/UX 적용 지점](../product/ui-ux.md), 도메인은 [디로딩 v1.8](../product/Overload_Deloading_Design_Specification_v1.8.md), HTTP는 서버 계약을 적용한다. 기존 G4/G5 서버와 홈 읽기 연결을 재사용한다. v1.8 보완·G6·통합 검수의 선행 조건과 완료 기준은 [PHASE 2 개발 계획](../../../overload-server/docs/plans/phase-2-deloading.md)에 있다.

## 확인한 계약과 적용 범위

**공통 하단 내비게이션(2026-11-19).** 기존 홈·루틴·기록·설정의 탐색을 유지하며 탭 상태와 선택 캡슐은 클라이언트에서 처리한다. 기존 인증·세션·운동 데이터 계약을 그대로 사용한다. [프런트엔드 구현 경계](frontend.md#공통-하단-내비게이션-리디자인-현황--2026-11-19)

**홈 운동 UI 현행 경계(2026-11-18).** 일반 운동의 진행·종료 요약 리디자인은 START·snapshot·FINISH, 유산소 실제 측정과 V36 종료 후 명시 승인의 기존 계약을 사용한다. 즉시 요약은 조건부 수정·승인을, 과거 상세는 당시 이력 조회와 기존 기록 관리를 제공한다. [PWA 구현 경로](frontend.md#홈-운동-프로세스-리디자인-현황--2026-11-18) · [세션 계약](../../../overload-server/docs/api/workout-sessions.md)

**기록과 운동의 현행 연결.** 검색·최근·월·전체 이력은 [종료 기록 계약](../../../overload-server/docs/api/workout-sessions.md#종료-운동-목록)에서 읽습니다. 선택 운동·분류·근육의 일별 추이, 실제 수행 후보, 선택 프리셋 계획과 Overview는 [통계 계약](../../../overload-server/docs/api/statistics.md)에 있습니다. 날짜 달성과 봉인 중량 평가의 근거는 셋업·실제 수행 및 각 공식 계산을 따릅니다.

**루틴 중량과 메모.** [루틴 저장 정책](../product/Overload_UI_Decision_Log_v0.9.md#10212-최근-실제-중량과-루틴-저장)에서 저장 전 원복과 저장 후 조합 교체를 구분합니다. 교체를 저장한 NEW 배치는 원배치의 승인 계보를 승계하지 않습니다. 최근 수행 숫자와 계정·세대·조합별 메모를 [세션 조회](../../../overload-server/docs/api/workout-sessions.md#조합별-최근-수행-조회), [운동 설정과 메모](../../../overload-server/docs/api/workout-online-write.md)에서 확인합니다.

| 영역 | 기존 구조 그대로 사용 가능 | 수정 또는 추가 검토 |
|---|---|---|
| 루틴·주간 일정 | [루틴 관리](../../../overload-server/docs/api/routine-management.md)와 [다중 프리셋 API](../../../overload-server/docs/api/weekly-schedule.md)가 현재 서버 계약이다. 과거 적용 근거는 내부 이력과 overview에서 읽는다. | T02의 계정 경로는 V30·V31 프리셋 계약을 사용한다. 디로딩 임시 일정·원본과 일반 일정은 분리한다. |
| 세션·기록 | `WorkoutSessionController`의 START, ACTIVE/상세/종료 목록, snapshot, FINISH, takeover, 종료 후 정정·논리 삭제·평가·변경 이력. 복구 전용 경로의 폐기 상태는 세션 API에 기록한다. `InitialPlan`과 `AppliedPlan`, 완료 세트 장비·부하 방식, 유산소 실제값을 제공한다. | 04-A에서 혼재 세션 검증 및 공통 로컬 처리, 04-C에서 디로딩 운동 START 및 기간별 기록을 연결했다. START는 서버 영수증과 봉인 계획의 기간·임시 계획·버전·시간대를 대조한다. |
| 볼륨·카탈로그 | V17 표준 운동 ID와 장비 원본, V18 `joint_type` 및 PRIMARY/SECONDARY 링크, V21 유산소 실제 측정과 V22 `bodyweightLoad`. 기존 세션 상세의 실제 수행값과 계획으로 일반 운동 요약·상세 볼륨 UI를 구성한다. | 공식 볼륨과 동일한 산식으로 파생한다. 일반 운동은 summary-data의 BigInt 소수 표시 계산을 사용하며, 별도 저장 볼륨 컬럼을 전제로 삼지 않는다. 6종 대표 아이콘 매핑과 운영 카탈로그 분류를 확인한다. |
| 통계·성장 | `StatisticsController`의 `/api/v1/statistics/overview`와 `/api/v1/statistics/growth/exercises` 및 표준 종목별 상세 조회. 전체·종목·대분류·세부 근육과 역할별 집계, 기간별 실제 수행 및 계획 근거, 승인 사건을 재사용한다. | 선택 날짜별 운동·분류·근육은 trend를 사용한다. 04-C에서 집계값을 유지한 채 해당 날짜의 디로딩 기간을 표시하고 기간별 기록을 분리했다. 일반 계획 달성·유효 주수 및 승인 경로는 기존 일반 근거를 사용한다. 제조사만의 독립 추이 계약은 별도다. |
| 설정 | `GET/PATCH /api/v1/workout-settings`로 가변 휴식 구간과 알림을 계정에서 조회한다. 휴식 설정은 전체 배열, 알림은 변경 필드를 버전과 함께 저장한다. 로그인 세션과 CSRF 계약을 유지한다. | 분석 설정과 추천 누적은 별도 API를 사용한다. 04-B에서 홈의 분석 조회, 디로딩 상세의 분석 설정 쓰기 및 기간 자격 조회를 연결했다. |

나머지 계약은 [세션](../../../overload-server/docs/api/workout-sessions.md)·[카탈로그](../../../overload-server/docs/api/standard-exercise-catalog.md)·[통계](../../../overload-server/docs/api/statistics.md)·[성장](../../../overload-server/docs/api/approved-weight-growth.md)·[휴식 설정](../../../overload-server/docs/api/workout-online-write.md)을 확인한다. 구현·DB 적용·실기기 경계는 [Frontend 8.7절](frontend.md#87-v09-적용-범위와-구현-상태)과 [Backend 12.4~12.5절](../../../overload-server/docs/engineering/backend.md#124-ui-v09와-디로딩-v17-연동)에 있다.

<a id="표준-운동-사용자-ui의-v35-연결-경계"></a>

## 표준 운동 사용자 UI 연결

- 설정의 일반 검색은 `/catalog` 목록을 소비한다. 웨이트·유산소 신규 선택은 각각 `/search-data`와 `/cardio-choices`를 소비한다. 신규 유산소 선택은 표준 운동 UUID와 기록 설정 `activityId`를 모두 유지한다. 기존 루틴·세션 재개는 저장된 참조를 사용한다.
- CATALOG-02는 인증 전송 허용 목록의 UUID 상세 GET을 사용한다. 선택 UUID와 응답을 검증하고, 정렬된 PRIMARY·SECONDARY와 `instructionSteps`를 표시한다. 일반 조회와 루틴 추가 가능 여부는 독립적이다.
- 운동 상세 정보와 별도로 조건을 충족한 하이 로우 시연만 ExerciseDB V2 MP4를 요청한다. 시연의 권한·한도·오류는 [영상 API](../../../overload-server/docs/api/standard-exercise-catalog.md#get-apiv1standard-exercisesdemo-video)를 적용한다.
- 근육 통계는 Overview의 `plannedGroups`·`actualGroups`와 해당 세부 근육 기여값을 소비한다. 현행 유산소 통계 화면은 `cardioByKind`를 사용하며, Backend의 `cardioByCategory`는 화면에 아직 연결하지 않았다. [표준 운동 인수인계](../../../overload-server/docs/engineering/standard-exercise-handoff.md#다음-작업인-사용자-ui-연결)

**2026-11-13 근육 집계 후속 개정 당시 기록.** 현재는 [통계 API](../../../overload-server/docs/api/statistics.md#수행-후보일별-추이선택-프리셋-계획)와 [Frontend 현황](frontend.md#87-v09-적용-범위와-구현-상태)을 적용한다. 당시 정책과 차이는 다음과 같다. [ST-24~31·4.3절](../../../overload-server/docs/product/Overload_Statistics_and_Tracking_Design_Specification_v1.4.md#4-근육별-세트-집계)의 전면/후면·PPL·부위는 검수된 운동 분류와 원본 세트에서 독립 계산하고, 세부 근육에만 계획/실제 각각 PRIMARY 1.0 / SECONDARY 0.5를 적용한다. 물리적 전체/참여 정수와 기여 소수를 구분하며 하위 합산으로 상위를 만들지 않는다. 위 현재 `contributionSets`는 실제 기여, `groupActuals`는 근육 매핑 부위별 실제 중복 제거 결과다. 계획 기여·운동 직접 분류·선택한 활성/비활성 프리셋의 월~일 현재 계획 분석은 [후속 HTTP 경계](../../../overload-server/docs/api/statistics.md#분류별-독립-집계와-선택-프리셋-계획--2026-11-13)를 따라 구현해야 한다. 과거 적용 계획·실제 수행·디로딩 임시 계획·공식 평가·G4를 변경하지 않는다. [Frontend 지침](frontend.md#근육별-독립-집계와-선택-프리셋-계획--2026-11-13)과 연결하며 2026-11-13 당시에는 요구사항·구현 경계만 반영했다. 이후 기록 탭 UI는 [10.24절](../product/Overload_UI_Decision_Log_v0.9.md#1024--기록-탭-최종-개편--2026-11-14), 중량 검토·공통 UX는 유지되는 10.23.5~7절을 적용한다. 계획/실제 독립 페이지와 전체/선택 승인은 HTML 합성 시연이며 실제 API 연결은 후속이다. 기록 정정·기존 PENDING 해결을 신규 승인으로 대체하지 않고 공유 메모·대체 슬롯·세션 단위 공식 제외의 계약과 iOS UX를 별도로 구현·검증한다.

<a id="t02-b-현재-api-소비"></a>

## HOME·ROUTINE의 현재 API 소비

[프리셋 API](../../../overload-server/docs/api/weekly-schedule.md)의 루트 GET은 쿼리 없이 전체 상태를 반환한다. 과거 적용 근거는 내부 이력과 통계 overview에서 읽는다. 시간대 쿼리·루트 PUT·공개 이력 GET은 T02-B 당시 단일 일정 경로다.

- [WeeklyScheduleApi](../../src/features/statistics/weekly-schedule.ts)는 `POST /presets`, `DELETE /presets/{id}`, `PUT /active`, `PUT /rotation`, `PUT /presets/{id}/assignments`, V31 `PUT /presets/{id}/name`을 공통 접두어 아래 호출한다. 순환 쓰기에 포함 여부와 전체 순서를 전달한다. 루틴 CRUD와 요일 배정은 독립 요청이다.
- 기존 인증 transport와 CSRF를 사용한다. 세대와 `expectedStateVersion`, 대상별 쓰기의 `expectedPresetVersion`을 확인한다. [useTrainingSchedule](../../src/features/workout-online/useTrainingSchedule.ts)은 서버가 확인한 스냅샷을 HOME·ROUTINE에 공유한다. 번호 조회와 편집 초안은 로컬 UI 상태다. 충돌이나 저장 결과 불확실 시 재조회하고, 편집 입력은 유지한다. 충돌한 쓰기를 자동 재전송하거나 병합하지 않는다.
- 디로딩 ACTIVE·완료 당일에는 일반 일정·루틴 변경과 새 일반 START를 차단하며, 보호 상태를 확인하지 못하면 쓰기를 열지 않는다. 기간 전이 전에 현재 ACTIVE와 미전송 수행·고정 ACK를 확인한다. 완료·취소와 자동 종료 이후에도 최신 기간·분석·일반 일정은 서버에서 다시 읽는다.
- 계정 앱은 인증된 서버 응답을 사용한다. 개발용 `/routine-preview`는 합성 데이터만 사용하고, 격리 실제 OTP 검토 경로와 분리한다. [검토·종료 기록](../../../overload-server/docs/engineering/test-environment.md#home-routine-검토-종료-기록)

### 루틴 관리 연동 — 2026-11-18

[루틴 관리 계약](../../../overload-server/docs/api/routine-management.md)과 [PWA API](../../src/features/workout-online/api.ts)를 기준으로 한다. 상세·생성·편집 리디자인은 기존 온라인 요청을 사용한다.

| 화면 동작 | 호출 및 처리 |
| --- | --- |
| 목록·상세 | `GET /api/v1/routines`와 `GET /api/v1/routines/{id}`. 상세 날짜는 응답의 `createdAt`을 사용한다. 현재 루틴 응답에 수정 일시는 없다. |
| 생성 | `POST /api/v1/routines`에 초안 UUID·`dataGeneration`·계획을 전송한다. 응답이 불명확할 때 controller는 같은 UUID로 조회하여 생성 여부를 확인한다. 성공 후 일정으로 바로 배정할지는 사용자가 결정한다. |
| 편집·복원 | `PUT /api/v1/routines/{id}`에 `expectedVersion`과 `EXISTING`·`NEW`·`RESTORE` 배치를 보낸다. 제거 후보는 `GET /api/v1/routines/{id}/removed-placements`에서 조회한다. 같은 WEIGHT 배치의 중량 변경은 명시 확인한 `weightApprovals`로 제출한다. 최종 조합이 같은 저장은 기존 배치 ID를 유지하는 것이 확정 정책이다. 다른 조합을 저장하면 기존 배치는 논리 제외하고 새 배치를 쓰며, 이후 이전 조합으로 돌아와 다시 저장해도 새 배치를 쓴다. [저장 전 원복의 소스 차이](../../../overload-server/docs/api/routine-management.md#2026-11-16-조합-왕복-편집의-추가-코드-확인--정책-3-4) |
| 삭제 | 확인 후 `DELETE /api/v1/routines/{id}`에 `dataGeneration`과 `expectedVersion`을 보낸다. 서버는 배정을 해제하고 과거 운동 기록을 보존한다. 성공 후 목록과 일정 조회를 갱신한다. |
| 온라인 운동 시작·일정 | 홈의 운동 시작은 기존 세션 START를 호출한다. 요일 배정은 [주간 일정 계약](../../../overload-server/docs/api/weekly-schedule.md)의 별도 요청이다. |

웨이트 신규 선택은 `search-data`, CARDIO는 `cardio-choices`를 쓴다. CARDIO 목표는 `cardioPlan`으로 제출하며 수행 실측은 세션 계약을 따른다. 기구 세팅 메모 초안은 이 요청에 실리지 않는다. 실패에서는 초안과 기존 쓰기 제한을 유지한다. [화면 흐름](../product/ui-ux.md#33-루틴-상세편집생성)

## 설정 메인과 계정 설정 연동

설정 요약은 세션의 `userId`만으로 로그인 이메일·현재 방식·기기 수를 표시할 수 없다. 연결된 제공자, 대표 재인증 이메일, 현재 로그인 방식은 각기 다른 정보다. 계정 상세의 조회·쓰기 계약은 [인증 연동](authentication.md#task-007-1d-2b-로그인-수단-관리)과 [서버 세션 규칙](../../../overload-server/docs/engineering/security-session.md)을 따른다.

| 동작 | 운영에서 사용하는 범위 |
| --- | --- |
| 계정 상세·연결 상태 확인 | 컨트롤러가 `GET /api/v1/auth/session`의 소유권을 확인하며 `GET /api/v1/auth/identities`(연결된 ID·제공자) 및 `GET /api/v1/auth/reauth/email/contact`(`VERIFIED/REQUIRED`, 마스킹 주소 또는 후보, 대표 이메일 연결 여부와 현재 세션 증명)를 다시 읽는다. |
| Email OTP와 Google | 이메일 로그인은 6자리 OTP 요청·확인이다. 대표 이메일의 로그인 연결은 `POST /api/v1/auth/identities/email/link`, Google 추가 연결은 CSRF를 포함한 `POST /oauth2/link/google` 폼과 복귀 후 재조회다. |
| 연결 해제 | 대상 확인과 최근 이메일 소유 증명 뒤 `POST /api/v1/auth/identities/{email,google}/unlink`로 대상 ID를 보낸다. 서버는 실제로 사용 가능한 마지막 수단의 해제를 차단하며, 성공 뒤 연결 목록을 읽어 확인한다. |
| 이메일 재인증 | `/api/v1/auth/reauth/email`의 요청·검증을 사용하며 후보 등록 흐름은 별도다. 현재 세션 증명은 기존 연락처 조회 응답으로 받는다. 검증·만료 시각과 서버 유효성만 표시한다. |
| 설정의 로그아웃 | 운동 초안 보호와 사용자 확인을 거쳐 `POST /api/v1/auth/logout`으로 현재 브라우저 세션을 종료한다. 기기 조회와 원격 종료는 다음 절을 따른다. |

앱 설치·오프라인 상태는 브라우저와 Service Worker의 기존 상태를 표시한다. [UI 구성](../product/ui-ux.md#설정-메인)

### 두 휴식 설정의 저장 경계

세트 사이 휴식과 시각·오디오 설정은 하나의 [버전이 있는 계정 설정 API](../../../overload-server/docs/api/workout-online-write.md#patch-apiv1workout-settings)를 사용합니다. 목표 반복 상한의 가변 구간 목록을 조회하며, 편집 저장은 순서가 있는 전체 배열을 교체합니다. 신규 가입과 전체 초기화의 기본값 및 기존 설정의 보존 범위는 [V61 설정 계약](../../../overload-server/docs/api/workout-online-write.md#patch-apiv1workout-settings)을 따릅니다. 생략한 알림 보존, 충돌 후 재조회, 계정·세대별 캐시 및 실제 타이머 선택은 [L-02 구현](frontend.md#l02-variable-rest-handoff)을 확인합니다. 활성 오디오와 가상 미리보기는 현재 기기 및 화면 상태입니다.

## 로그인된 기기 관리 연동 경계

계정·기기 목록과 원격 종료는 [V51·V59 세션 보안](../../../overload-server/docs/engineering/security-session.md#로그인-기기와-원격-종료)을 따릅니다. 앱은 인증 활동과 현재/다른 기기를 사용하며 실시간 접속 상태는 수집하지 않습니다. 현재 기기가 포함되는 종료에는 [로컬 운동 보호](authentication.md#로그인-기기와-미전송-보호)를 적용합니다. 운동 편집 여부는 유효한 운동의 편집 식별자와 기기 목록을 대조합니다. 인계는 해당 기기 정보 조회 성공 여부와 독립적으로 실행됩니다. V59 실행 환경은 현재 기기에서만 보고하고 원격 기기에는 마지막 관찰값을 표시합니다.

## 디로딩 구현 요구사항

도메인 정책은 [v1.8](../product/Overload_Deloading_Design_Specification_v1.8.md), 구현과 검증 범위는 [G4/G5 서버 현황](../../../overload-server/docs/engineering/backend.md#124-ui-v09와-디로딩-v17-연동)을 따른다. G0~G5-3 Backend와 G6 PWA 작업, 실제 DB 적용을 구분한다.

### 시작 자격과 누적 분석

- 시작 자격은 DL-15/80~84의 네 조건을 사용한다. 현재 계획2일 이상 조건은 폐기했으며 서버가 인증 사용자·현재 세대, 계정 시간대 기준 오늘 제외 직전 7일의 일반 실제 수행과 이전 완료 이후 신규 수행, 오늘 실제 수행 및 활성 세션을 확인한다. 웨이트 실제 1세트나 양의 실제 유산소 활동 1건이 증거가 된다. 미리보기는 조회이며 시작 요청에서 최신 근거와 원본·일정 변경을 재검사한다. 일반 START와 디로딩 시작이 경합할 때 한쪽만 성립하도록 상태 검사·전이를 함께 보호한다.
- 서버가 보유한 최신 상태와 클라이언트에 남은 미동기화 원본의 범위가 다르다. 오늘의 미전송 수행을 배제하고 시작을 확정하거나, 최근 실제 수행을 업로드 날짜로 판단하지 않는다. 서버 ACTIVE와 접속 기기가 아는 원본을 보호하며 타 기기 미지 상태용 전역 잠금을 도입하지 않는다.
- 유효 주수는 DL-05~14를 적용한다. 현재 주간 일정의 유효 버전과 일반 세션의 `InitialPlan`, 현재 유효한 완료 세트·실제 유산소 목표 증거를 비교한다. 일반 주간 일정의 현재 적용과 기록 근거는 [주간 일정 계약](../../../overload-server/docs/api/weekly-schedule.md)을 따른다. G4가 디로딩 추천 누적을 제공한다. 일반 일정에는 구 설계의 다음 월요일 예약 문구를 적용하지 않는다. 하루 최대 1일, 주 최대 1주, 월~일 실제 일반 수행/확정MISS 날짜의 E/N, E≤1 RESET·E>1 ADD, 다음 월요일04시 이후 검사 완료 확정, OFF/재활성화, 디로딩 중 정지, 완료 후 0·무수행 취소 시 누적 보존을 적용한다. 완료 후 분석의 평가 날짜와 해당 주 분모는 DL-13과 [분석 재개 계약](../../../overload-server/docs/api/deload-analysis.md#g5-3-완료와-취소-후-분석-재개)을 따른다.
- 현재 통계의 종목 완료 판정은 재사용하되 ST-17~23의 예정 루틴 후보와 G4의 예정 외·휴식일 일반 세션 후보는 분리한다. 추천 분석의 활성 기간과 초기화 이력, 디로딩 제외·재개는 별도로 적용한다. 동기화나 기록 정정·논리 삭제 등으로 서버 확정 수행이 바뀌면 수행일을 기준으로 재계산하며, 확인 불가한 유산소 목표나 과거 일정을 임의로 채우지 않는다.

### 기간·임시 루틴·세션 소속

- 서버가 시작일, 기간과 방식, 진행·완료·취소와 종료 사유·날짜를 관리한다. 권장 7일은 안내 기준이고 10일차 종료가 자동 완료 경계다. 직접 완료는 고정 시간대 기준 다음 날, 무수행 취소는 성공 즉시 복귀한다. 자동 완료가 지연되면 ACTIVE 보호를 유지하고 서버가 실제 종료 처리한 뒤 복귀한다. 완전 휴식 정상 완료도 기간 이력을 남긴다. [기간 종료 계약](../../../overload-server/docs/api/deload-periods.md#완료취소자동-종료--g5-3)
- 편성·감량·미수행 수정 규칙은 [디로딩 v1.8 4~8절](../product/Overload_Deloading_Design_Specification_v1.8.md#4-선택-가능한-디로딩-방식)을 적용한다. PWA는 서버 미리보기의 원본·목표와 선택 사유를 표시한다. 원본 유산소에 없는 목표는 표시하지 않으며 유지되는 심박·케이던스 등 선택 필드는 현행 UI에 연결한다. 완료한 날짜와 수행 원본은 고정하며, 8~10일차에는 기존 미수행 임시 루틴을 이동·수정할 수 있다. 전체 임시 루틴 삭제와 기간 취소는 별개다.
- 일반 보기의 선택값은 클라이언트의 탐색 상태다. 서버는 조회 탭과 관계없이 활성 디로딩 중 원본 루틴 및 일반 기록의 변경·삭제와 일반 운동 실행을 막아야 한다. 공통 계정·휴식 설정은 기존 권한에 따른다.
- 디로딩과 일반 운동에 하나의 활성 세션 제약을 공유한다. 수행 후 정정·논리 삭제가 일어나도 디로딩 취소·방식 변경을 막는 수행 사실을 보존한다. 활성 운동은 완료·취소·방식 변경이나 기간 경계에서 임의로 종료하지 않는다. 무수행 취소 정리의 서버 확인 전에는 유효한 진행 운동을 보호한다. 종료 또는 권한 상실 확인 이후는 [오프라인 보호 정책](../product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection)을 따른다.

### 기록·평가·동기화

- 세트의 당시 제조사·부하 방식과 최초 계획·봉인 계획을 보존한다. 실제 수행만 이력 및 근육 통계에 포함한다. 일반 기록은 전체 실적을 조회할 수 있고 디로딩 전용 조회는 해당 기간에 연결된 기록으로 제한한다. 동일 세트는 대분류 안에서 중복 집계하지 않으며 PRIMARY와 SECONDARY를 분리한다.
- 웨이트는 실제 완료 세트의 kg×반복, BODYWEIGHT는 명시적 추가 중량만 사용한다. 유산소는 실제 활동 시간과 [거리 출처](../../../overload-server/docs/api/cardio-actual-measurements.md)를 보존하고 종류별로 표시한다. [맨몸 추가 부하](../../../overload-server/docs/api/bodyweight-additional-load.md)와 같은 규칙을 상세 UI와 통계에 적용한다.
- 디로딩은 일반 증량·유지·감량 평가, 승인 요청/해결, 공식 성장 사건을 생성하지 않도록 서버에서 차단한다. 세션 시작·스냅샷·종료·종료 후 정정·논리 삭제·승인 해결 경로에서 소속을 검사한다. 일반 승인 사건의 배치와 불변 원본은 유지하고, 디로딩 실제 수행을 승인 사건이나 성장선의 점으로 사용하지 않는다. 성장 검색은 현행 공식 승인 사건이 있는 종목만 제공한다. 일반 최근 제안의 웨이트·유산소 API와 캐시는 일반 세션으로 제한하고, 디로딩 기본 목표는 임시 계획에서 읽는다. [최근 수행 API](../../../overload-server/docs/api/workout-sessions.md#조합별-최근-수행-조회)
- 기존 IndexedDB DB3/schema2의 고정 START/snapshot/FINISH, UUID, `writerEpoch`·revision·ACK, 종료 후 `expectedVersion`과 tombstone을 보호한다. 24시간 세션 AUTO_CLOSED와 10일차 기간 자동 완료는 별개의 전이다. 늦은 전송·takeover·자동 완료가 겹쳐도 동일 세션의 소속과 확정 기록을 바꾸지 않고 기존 기록 정정 경계를 유지한다.

## G6가 사용할 서버 계약

- [분석](../../../overload-server/docs/api/deload-analysis.md)은 GET과 설정 PUT을 제공한다. 추천과 미확정 상태는 서버 값으로 표시한다.
- [기간·임시 계획](../../../overload-server/docs/api/deload-periods.md)은 자격·옵션·미리보기·시작, 편집, 현재/이력, 완료·취소를 제공한다. [운동 세션](../../../overload-server/docs/api/workout-sessions.md#g5-2-디로딩-세션)은 디로딩 START와 기간별 조회, 공통 스냅샷·기록 보호를 제공한다.

### G6 실제 연동 선행조건

**04-A 구현.** 상세·ACTIVE 응답에서 일반 루틴 UUID를 확인하거나, schemaVersion 2의 `routineId=null`과 `deloadOrigin`을 함께 검증한다. 디로딩은 응답의 기간·계획 ID, 계획 버전·날짜·시간대와 봉인 목표가 일치해야 한다. 종료 목록은 nullable `routineId`를 소비하며 전체 출처는 상세에서 확인한다. 일반 START 응답은 요청한 일반 루틴에 속해야 한다. [세션 소속과 InitialPlan 계약](../../../overload-server/docs/api/workout-sessions.md#g5-2-디로딩-세션)

- 두 종류의 세션이 기존 IndexedDB DB3/schema2, 계정·운동 세대, 편집 기기·`writerEpoch`, 오프라인 허용, 고정 SNAPSHOT/FINISH와 ACK를 공유한다. 세션 소속이 바뀐 응답은 원본을 덮어쓰거나 ACK를 확정할 수 없다.
- 디로딩 입력은 임시 계획의 목표와 같은 회차의 수행값을 사용한다. 일반 최근값·증감 평가·공식 중량 승인 경로는 일반 세션에만 적용한다. 디로딩 FINISH의 `deload-record-only-v1`은 공통 요약에 사용한다.
- **04-B 구현.** 홈과 상세는 서버 분석값·추천·자격을 표시한다. 옵션, 미리보기 및 기간 시작은 선택한 원본과 정규화된 날짜를 사용한다. 유실된 시작·계획 쓰기는 같은 요청 ID와 본문으로 확인하며, 버전이나 미리보기 충돌에는 최신 조회가 필요하다. 임시 관리의 편집 가능 여부는 현재 기간과 소속 세션으로 제한하고, 저장 경합은 서버가 재검증한다. 방식 변경에는 시작 당시 봉인 원본을 사용한다. 변경 가능 분할과 새 목표의 최종 판단은 서버 변경 응답에 따른다.
- **04-C 연동 조건.** 홈의 오늘 계획 ID·버전과 기간 시간대로 디로딩 운동 START를 호출해 04-A 공통 세션으로 진입한다. 시작·완료·취소 전에 알려진 미전송 수행과 고정 요청을 확인한다. ACTIVE 세션 종료·무수행 정리와 기간 전이는 각각 서버 상태와 ACK를 확인한다. 공개 계정은 같은 흐름에서 현재 편집 로그인 제한을 따른다. [공개 세션 계약](../../../overload-server/docs/api/workout-sessions.md#공개-체험-계정의-운동-세션)

## 추가 결정과 검증

- **설계 출처.** 현재 화면은 [UI/UX 적용 지점](../product/ui-ux.md), 디로딩 정책과 수용 기준은 [v1.8](../product/Overload_Deloading_Design_Specification_v1.8.md)을 적용한다. HTML의 예시 날짜·샘플 수치는 시연 자료다.
- **입력 경계.** v0.9의 반복 입력은 0 미만을 막도록 명시하고, 현재 UI/세션 쓰기는 새 완료에 양의 정수를 요구한다. 0회 초안 허용 여부를 확정할 때 새 완료 검증과 기존 기록 읽기를 구분한다. HTML 예시의 완료 세트 수를 계획 세트 분모로 재사용하지 않는다.
- **성장 검색.** v0.8의 별칭 검색 요구는 유지된다. 서버 성장 검색은 현재 표준명·수행 당시명·승인 당시명을 사용하며 카탈로그 별칭은 성장 검색 쿼리에 연결되어 있지 않다. 별칭을 추가해도 실제 수행 또는 승인 근거가 있는 종목으로 검색 범위를 제한한다.
- **집계 입력.** UI의 필터별 시계열/제조사별 세트·볼륨은 제공 범위를 검토한다. 복수 일반 세션이 있는 날의 추천 계산에는 기존 달성률의 최고 단일 세션 규칙을 재사용할 수 있는지 확인한다. 근육 대분류 합계를 세부 행의 단순 합으로 만들지 않는다. 목표 유산소를 실제 기록으로 채우지 않고, 확인된 일부 볼륨과 근거 없음은 구분한다.
- **기술 경계.** CHECK-04/05의 정수화·반복 보정, CHECK-06의 운영 분류, CHECK-07/09 및 DL-84의 시간대·서버/로컬 전이, 타 기기 미전송·중복 시작·ACK 유실·10일차 활성 세션 처리와 8일차 안내의 1회 범위를 검증한다. 현재 일정의 고정 IANA 시간대와 세션 시작 당시 시간대가 다를 수 있으므로 계정 로컬 날짜 판정에 사용할 기준과 변환을 확정한다. 자정과 뒤늦은 동기화에서 원래 수행 증거 및 완료일/복귀일을 보호한다.
- **수용 시나리오.** [v1.8 수용 테스트](../product/Overload_Deloading_Design_Specification_v1.8.md#12-핵심-수용-테스트-예상-결과)에 더해 일반/디로딩 혼재 계정의 세션 소유권, 서버 직접 쓰기 제한, 승인 사건 미발생, 취소 후 누적 보존, 완전 휴식 종료 이력, 종료 확정 후 로컬 사본 폐기와 실제 기록 정정 후 통계를 통합 검증한다.

### 2026-11-07 디로딩 정책 표현 정정

초기 ON과 OFF→ON epoch, 시작 자격·누적 계산은 [제품 v1.8](../product/Overload_Deloading_Design_Specification_v1.8.md)과 [G4 분석 API](../../../overload-server/docs/api/deload-analysis.md)를 적용한다.

## 일반 운동 연결 마감 — 2026-11-13

이 절은 당시 연동 기록이다. 종료 후 누락 수행 복구의 현행 범위는 [복구 폐기와 FRONT 구현](frontend.md#workout-handoff-front-status)을 따른다.

일반 START·ACTIVE·Snapshot·FINISH와 종료 기록 일괄 정정·승인이 실제 계정 경로에 연결돼 있습니다. ACTIVE `progress-assessment`는 잠정 안내, `weight-review`는 봉인된 권고와 현재 승인 상태를 제공합니다. 과거 종료 단계의 선택 복구는 폐기됐습니다. 현재 조합 메모는 V49 서버 저장과 로컬 보호에 연결되어 있고, 디로딩 혼재 세션과 기간 쓰기는 G6 범위입니다. [현행 구현](frontend.md#87-v09-적용-범위와-구현-상태) · [세션 계약](../../../overload-server/docs/api/workout-sessions.md)
