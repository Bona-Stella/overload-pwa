# WORK 09 Phase A · 디로딩 설정 및 계산 로직 결합도 조사

2026-12-12 KST · PWA v0.8.0 · 제품 소스와 확정 계약 조사

**판단.** 추천 주기는 이미 서버가 독립된 기준으로 내려 주므로 누적 계산을 수정하지 않고 바꿀 수 있다. 웨이트 중량과 유산소 속도는 각각의 비율로 분리해 기존 계산을 재사용할 수 있다. 유산소 시간도 분리할 수 있지만 반올림과 거리 목표에 영향을 준다. 웨이트 세트·반복은 50%를 산식과 홀짝 분기에 직접 사용한다. 권장 7일·최대 10일은 DB 생성 컬럼부터 편성, 종료, 복귀 화면까지 연결돼 있다. 설정 화면을 먼저 개선한다면 **안 1**이 적합하다. 수치 조정이 이번 WORK의 목표에 포함되면 **안 2**가 범위를 가장 잘 제한한다. 선택과 세부 정책은 사용자 승인 사항이다.

## A. 현재 설정 페이지

| 조사 항목 | 제품 코드에서 확인한 동작 |
|---|---|
| 진입과 화면 공유 | 인증된 사용자의 **설정 → 운동 관련 카드 → 디로딩 설정**. 운동 카드에는 세트 사이 휴식, 휴식 타이머 알림, 유산소 거리 자동 추정, 운동 종목 보기, 사용 제조사 설정, 디로딩 설정 순으로 표시한다. 디로딩 행의 설명은 `추천 분석 설정 · 적용률 안내`다. `AuthApp`의 `settingsView: 'deload'`와 뒤로가기·초점 복원 경로를 사용한다. `WorkoutWorkspace`의 `DeloadAnalysisSettings`를 일반/디로딩 모드가 공유하고, 앱의 표시 테마가 따라온다. 활성 디로딩에서 일반 운동 쓰기가 잠겨 있어도 분석 설정은 자체 인증·세대·쓰기 잠금으로 동작한다. |
| 보이는 구성 | 공통 하위 페이지 헤더, 초승달과 `디로딩 분석` 카드, 서버 응답이 있을 때 분석 스위치. ON이면 분석 상태, 누적/목표 주수와 게이지, 추천 조건 충족 문구를 표시한다. 분석 응답이 없으면 `분석 다시 확인`을 표시한다. OFF이면 설정 카드의 게이지와 해당 안내가 숨겨진다. 홈에서 여는 디로딩 시작 상세는 같은 카드의 `entry` 변형을 사용하고, OFF 안내와 시작 자격 설명을 별도로 제공한다. |
| 가변·고정 안내 | 사용자가 저장하는 정책값은 분석 ON/OFF다. ON 카드의 목표 분모 `8주`는 서버 응답이다. 결정 로그가 승인한 **85% 중량·50% 세트 안내는 메뉴 설명에만 예고되어 있고 실제 설정 카드에는 없다.** 유산소 수치, 압축 상한, 권장·최대 기간도 설정 카드에는 없다. 7일/10일은 홈에서 여는 디로딩 상세·미리보기·진행 화면에 있고, 미리보기는 선택한 계획의 감량 전후 값을 표시한다. 개별 비율·기간 편집과 기본값 복원은 현행 범위 밖이다. |
| 완료 후 일반 복귀 | 설정의 `ReturnToGeneral`은 현재 기간이 직접 완료(`MANUAL_COMPLETION`)됐고 미복귀일 때 이미 `일반 모드로 복귀`를 제공한다. 홈/완료 상세에서도 지원한다. 직접 완료의 버튼은 기간의 `return-to-general` 요청으로 그날 일반 모드를 연다. 자동 완료는 서버가 일반 접근을 복원한다. 자동 완료 상태가 상세에 표시될 경우 상세의 복귀 버튼은 재조회·닫기를 실행한다. 설정에서는 자동 완료 버튼을 표시하지 않는다. 토글로 복귀 방식이나 날짜를 제어하는 기능은 없다. |
| 조회와 저장 | `useTrainingSchedule` → `readHomeAnalysis` → `DeloadApi.analysis` → `GET /api/v1/deload-analysis`. `DeloadAnalysisCard` → `useDeloadControls.setting` → `PUT /api/v1/deload-analysis/settings`. 현재 분석 시간대, 일정 시간대, 기기 IANA 시간대 순으로 시간대를 잡는다. 성공 응답을 현재 계정·세대에 즉시 반영하고 재조회한다. 실패 시 오류 안내와 재조회로 최신 상태를 확인한다. |
| 캐시와 다른 기기 | 서버 `no-store`, Service Worker의 `/api/` 캐시 제외. `useTrainingSchedule`이 계정·운동 세대별 마지막 분석 응답을 React 메모리에 유지하고, 새 조회가 실패해도 권한 오류가 아니면 기존 값을 보존한다. 작업 revision, 명시적 새로고침, `pageshow`, 화면이 다시 보이는 `visibilitychange`에 재조회한다. 설정 행을 누르는 동작은 별도 GET을 강제하지 않는다. 같은 화면을 계속 열어 둔 기기에 서버 변경을 푸시하거나 주기 조회하는 경로는 없다. 오래된 `expectedVersion`은 409를 받고 다시 조회한다. 다음 조회에서 타 기기 변경이 반영된다. |

근거는 [SettingsMain](../../../src/features/settings/SettingsMain.tsx#L73), [AuthApp](../../../src/features/auth/AuthApp.tsx#L278), [WorkoutWorkspace](../../../src/features/workout-online/WorkoutWorkspace.tsx#L1025), [DeloadDetail](../../../src/features/deload/DeloadDetail.tsx#L352), [useTrainingSchedule](../../../src/features/workout-online/useTrainingSchedule.ts#L25), [useDeloadControls](../../../src/features/deload/useDeloadControls.ts#L165), [Worker](../../../src/pwa/worker.js#L4)다.

### COMMON-UI-PREVIEW 대조

- 기본 설정 탭의 `SettingsReview`는 같은 `SettingsMain`을 쓰지만 `onDeload`를 연결하지 않는다. 행의 외형은 확인할 수 있고, 실제 설정 하위 페이지로 들어가거나 저장하는 흐름은 여기서 시연할 수 없다. 별도 Foundation 표본의 `디로딩 분석 / 꺼짐`은 읽기용 예다. [SettingsReview](../../../tests/fixtures/review/SettingsReview.tsx#L67) · [CommonUiPreview](../../../tests/fixtures/review/CommonUiPreview.tsx#L382)
- `?deload=1`은 제품의 상세·홈·루틴 부품을 합성 `AppShell`에 연결한다. 날짜 1~10일, TEST/FREE/PLUS, 완료·복귀, 시작·재선택·연장·배정을 합성 상태로 시연한다. GET/PUT 경로와 분석 버전은 `deload-review.ts`의 메모리 대역이다. 임시 루틴·유산소 수치의 DB 저장, epoch, 실제 감량 공식과 다른 기기 반영에 대한 증거로 사용할 수 없다. [DeloadReview](../../../tests/fixtures/review/DeloadReview.tsx#L119) · [deload-review](../../../tests/fixtures/review/deload-review.ts#L86) · [공통 검수 조작](../../../scripts/review/COMMON-REVIEW.md)
- `?work03=1&tab=home`은 제품 `HomeTrainingHeader`에 합성 2/8·4/8·5/8·8/8주를 준다. 스위치를 다시 켰을 때 합성 진행률이 복원되는 동작은 시연 기능이다. 실제 OFF→ON은 신규 epoch를 연다. FRONT 18의 별도 Mock도 목적에 맞춘 개별 응답을 사용한다. [RoutinePreview](../../../tests/fixtures/review/RoutinePreview.tsx#L254) · [FRONT 18 Fixture](../../../tests/fixtures/review/front18-pages.ts#L128)

## B. 핵심 결합도 분석표

결합도는 현재 수치가 영향을 주는 경로의 구조를 기준으로, 규모는 실제 변경이 필요한 코드·계약·검증 범위를 기준으로 매겼다. 아래의 계정별 규모는 기능 하나의 영향이다. 설정 API와 UI를 공유하면 항목별 규모를 단순 합산할 필요가 없다. `①`은 기존 계수만 변경, `②`는 비율 인자화로 기존 계산 재사용, `③`은 수치를 전제로 한 산식·분기·모델 변경을 뜻한다.

| 항목 | 현재 값 | 실제 코드 위치 | 선언 방식 | 코드 결합도 | 전역 변경 난이도 | 사용자 설정 난이도 | DB/API 변경 | 주요 영향 범위 |
|---|---|---|---|---|---|---|---|---|
| 추천 분석 | 신규·초기화 기본 ON | `DeloadAnalysisRepository.initialize`, `DeloadAnalysisState.change`, V25·V61 | 초기 INSERT와 DB 트리거가 ON을 강제. 이후 버전 행에 `enabled` 저장 | MEDIUM | MEDIUM · 기본 변경 시 초기화·DB 보호 동시 수정 | **구현됨** | 기존 GET/PUT 사용. 초기 기본 변경은 신규 migration 검토 | 가입·초기화, 시간대 바인딩, OFF→ON epoch, 홈·설정 |
| 권장 유효 주수 | 8유효주 | `DeloadAnalysisQuery.THRESHOLD/project`, `DeloadAnalysisService.View`, `presentation.deloadProgress` | 정확 분수 서버 상수, 같은 값을 DTO에 전달. PWA는 응답 사용. Fixture 별도 8 | LOW · ①/② | SMALL · 기준과 검증 표본 | MEDIUM · 계정 저장·조회·색 경계 검증 | 전역은 DB/응답 구조 변경 없음. 계정별은 설정 저장·쓰기 계약 필요. 기존 `recommendationThreshold` 재사용 | 추천 판정·홈/상세/설정의 분모·채움·초승달, TEST 표시 |
| 게이지 색과 초승달 | 파랑 ≤4, 노랑 >4, 주황 >6, 빨강 ≥목표. 홈 초승달은 목표의 절반 초과 | `presentation.deloadProgress`, `HomeTrainingHeader` | 4/6은 PWA 절대값, 빨강과 절반은 응답 기준의 분수 계산 | MEDIUM · ② | SMALL · 목표를 함께 바꾸면 색 경계 정책 확인 | MEDIUM · 목표 설정에 포함될 경우. 별도 색 설정 가치 낮음 | 분수 기준 재사용 시 추가 DB/API 없음 | 목표 6·10에서 진행 막대와 초승달 전환 차이, 정확 경계 회귀 |
| 웨이트 중량 적용률 | 85% | `DeloadPlanGenerator.WEIGHT_AND_SPEED_FACTOR`, `reduce` L145–151 | 유산소 속도와 공유하는 십진 상수. 장비별 단위는 별도 분기 | LOW · ② | SMALL · 웨이트만 바꾸려면 상수 분리 | MEDIUM · 계정 비율 및 생성 문맥 전달 | 전역은 DB/응답 구조 변경 없음. 계정별 저장·API 및 시작 토큰 보강 | 승인·최초 중량, 장비별 내림, 맨몸·보조·0 방지, 신규 자동 생성 |
| 웨이트 세트 적용률 | 50%, HALF_UP·최소 1 | `DeloadPlanGenerator.reduce` L152–154 | 상수 없이 `n/2 + n%2`. 같은 함수의 반복 분기와 연결 | HIGH · ③ | MEDIUM · 일반 반올림과 반복 의미 정의·검증 | LARGE · 반복과 함께 허용 범위·계정 설정·편성 회귀 | 전역은 계산·표시, 계정별은 저장·API·토큰 확장 | KEEP·압축·불러오기와 방식 재선택, 최소 세트, 압축 상한 |
| 웨이트 반복 보정 | 홀수에서 총 반복 약 50%, 짝수는 원 반복 | `DeloadPlanGenerator.reduce/reps` L152–156, 압축 후처리 L97–102 | 홀짝 분기와 `2 × 감량 세트`가 50%를 별도로 내장. min/max 독립 | HIGH · ③ | MEDIUM · 총 반복 목표와 세트 비율의 관계 재정의 | LARGE · 운동량 의미·정수 오차·압축 규칙과 함께 검증 | 운동량 비율을 설정하는 경우 단일 값의 계약으로 구성 가능. min/max 계산값은 설정 컬럼 불필요 | 1세트, 홀·짝, 반복 범위, 세트 상한 이후 실제 운동량 |
| 압축형 세트 상한 | `max(1, floor(원본 하루 평균 세트 × 0.70))` | `DeloadPlanGenerator.generate` L46–48, 85–102 | `totalSets*7/(10*원본 일수)` 인라인 정수식 | MEDIUM · ①/② | SMALL · 산식과 압축 테스트 변경 | MEDIUM · 독립값 허용 시 저장·토큰·검증. 안 3에서는 고정 | 계정별로 열 때만 정책 필드 추가 | 후보 수 제한과 후단 절삭 양쪽, 보조/후순위 웨이트 제외 가능성 |
| 압축형 종목 상한 | 3일형 `min(floor(평균)+1,6)`, 2일형 `min(floor(평균)+2,7)` | `DeloadPlanGenerator.generate/select/slotFor` L85–87, 199–250 | 인라인 분기. 초기 슬롯은 세트 상한과 `min` | MEDIUM · ② | SMALL · 상한만 변경하는 경우 | MEDIUM · 계정별 상한을 연다면 편성·저장·충돌 검증. 안 3에서는 고정 | 전역은 DB/API 구조 변경 없음. 계정별 설정 시 확장 | 2/3일형, 분할 대표성, 후보 우선순위·빈 루틴 |
| 유산소 시간 적용률 | 50%, 정수 분 HALF_UP | `DeloadPlanGenerator.reduceCardio` L157–170 | 원본 초를 120으로 나눠 반올림 후 ×60. 거리만 목표 분기와 상수 공유 없음 | LOW · ② | SMALL · 분 단위·0분·거리 회귀 | MEDIUM · 계정 비율·거리 일관성·API 및 토큰 | 계정별만 저장·계약. 목표 초는 기존 응답 | 원본 유지·압축·불러오기, 유효 범위와 목표 거리 |
| 유산소 속도 적용률 | 85%, SPEED 소수 1자리 HALF_UP | `DeloadPlanGenerator.reducedIntensity` L176–182 | 웨이트와 공유한 0.85를 SPEED에 곱하고 PACE는 나눔 | LOW · ② | SMALL · 독립 상수·전환·정밀도 검증 | MEDIUM · 계정 비율·토큰·PACE/거리 회귀 | 계정별만 저장·계약. 결과는 기존 응답 | SPEED·PACE·거리, 최소 속도·최대 페이스 등 입력 범위 |
| 거리만 별도 적용률 | 50% | `DeloadPlanGenerator.reducedDistance` L185–190 | `intensity == null` 분기에서 `BigDecimal.TWO`로 나눔 | LOW · ② | SMALL · 독립 또는 시간과 공유 선택 시 경계 검증 | MEDIUM · 별도 설정 시 저장·검증. 시간과 연동하면 필드 추가 불필요 | 독립 설정 도입 시만 필드. 거리 결과 DTO 재사용 | 속도·페이스 없는 거리 목표는 반올림된 시간과 독립 |
| 유산소 거리 및 페이스 | 거리 = 원거리 × 실변환 시간비 × 실변환 속도비. PACE는 속도 비율의 역수 변환 | `DeloadPlanGenerator.reducedIntensity/reducedDistance` L176–196 | PACE 6자리, 거리 6자리. 변환된 값에서 계산하며 거리 없음은 null | MEDIUM · ② | SMALL · 시간/속도 인자화 시 기존 파생 계산 유지 | **파생** · 독립 개입을 제공하면 HIGH/LARGE와 정책 변경 | 기존 목표 DTO 재사용. 독립 필드 불필요 | 표시 반올림과 내부 정밀도, 미설정 보존, 수치 범위 |
| 권장 기간 | 시작 포함 7일, `start_date+6` | V27, `DeloadPlanGenerator.dates`, `DeloadTemporaryPlans.scheduleEnd`, `DeloadDetail`, `DeloadPreview`, `DeloadLifecycle` | DB 생성 컬럼, 서버 +6과 7일 주간 편성, PWA 문구·그리드 중복 | HIGH · ③ | LARGE · 기간 정의·표시·DB/경계 전환 동시 검증 | LARGE · 기간별 값 봉인, 편성 및 7열 UI 재검토 | 신규 migration. 계정별 설정·기간의 확정값과 API/DTO 필요 | 최초 계획, 배정·재선택, 연장 안내, 완료 경계 |
| 최대 기간 | 시작 포함 10일, `start_date+9` | V27·V70·V71·V73, `DeloadTemporaryPlans`, `DeloadPeriodLifecycle`, `presentation`, `DeloadLifecycle` | DB 생성 컬럼·position 0~9, 서버 +9·날짜 검증, PWA 10일 제한·문구 | HIGH · ③ | LARGE · DB·자동 종료·편집·일정·이력 검증 | LARGE · 기간별 날짜·종료 보호·이행 설계 | 신규 migration. 계정별 설정·기간 확정값과 API/DTO 필요 | 연장, ACTIVE/미전송 보호, 자동 완료·복귀, 프리셋, 달력 |

주요 구현은 [DeloadPlanGenerator](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPlanGenerator.java), [DeloadAnalysisQuery](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadAnalysisQuery.java#L14), [DeloadAnalysisService](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadAnalysisService.java#L76), [표시 계산](../../../src/features/deload/presentation.ts)이다.

## C. 실제 의존 관계와 변경 경계

### C1. 웨이트 중량·세트·반복

**중량.** `RoutineRepository`가 감량 원본에 최초·승인 중량과 카탈로그 부하 의미를 포함한다. `reduce`는 승인 중량이 `null`이면 최초 중량을 선택한다. `ASSISTANCE`는 승인/최초 보조 중량을 그대로 쓴다. 그 외에는 `floor(원본 × 비율 ÷ 단위) × 단위`를 적용한다. PLATE·STACK은 5kg, DUMBBELL은 2kg, `null`과 BODYWEIGHT는 1kg이다. 맨몸 0kg은 0kg이고 양의 추가 부하만 계산에 들어간다. 계산 결과가 0이면 원중량으로 복귀하므로 기준값이 장비 1스텝보다 작으면 요청한 만큼 줄어들지 않을 수 있다. 예를 들어 원본 23kg PLATE에 가상 70%·80%·90%를 적용하면 15·15·20kg이다. 원본 4kg PLATE는 세 비율에서 4kg을 유지한다. 이 계산·예외는 독립된 양의 적용률을 넘겨도 재사용 가능하다. 현재 공유 `WEIGHT_AND_SPEED_FACTOR`만 바꾸면 유산소 SPEED/PACE 및 거리도 함께 달라진다. [원본 DTO](../../../../overload-server/src/main/java/com/overload/overload_server/routine/RoutineResponses.java#L16) · [계산](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPlanGenerator.java#L145)

**세트와 반복.** 원 세트 수 `n`에서 정수 `n/2 + n%2`를 쓴다. 유효한 원본은 1세트 이상이므로 결과도 최소 1세트다. 짝수에서 각각의 원 반복 하한·상한을 유지한다. 홀수에서 하한·상한 각각에 대해 `max(1, HALF_UP(n × 원 반복 ÷ (2 × 감량 세트)))`를 쓴다. `50%` 상수가 두 곳에 공유되는 구조가 아니다. 세트에만 일반 반올림을 붙이면 홀수는 여전히 총 50%를 맞추며, 짝수는 반올림으로 달라진 총 반복을 그대로 내보낸다. 예를 들어 5×10에 가상 40%·60%·70%를 적용하고 기존 홀수 공식을 유지하면 2×13·3×8·4×6이다. 4×10은 2×10·2×10·3×10이 된다. [세트·반복 구현](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPlanGenerator.java#L152) · [범위·큰 세트 수 검사](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPlanGeneratorTests.java#L77)

| 개념 | 사용자가 정하는 것 | 기존 방식 일반화 시 영향 |
|---|---|---|
| 세트 수 적용률 | 목표 세트 수의 비율. 예를 들어 4세트의 60%는 정수 반올림으로 2세트 | 반복을 그대로 두면 목표 총 반복 비율은 계단식으로 변한다. 반올림 차이를 기존 홀짝 분기로 보정할 수 없어 반복 보존 또는 별도 보정 규칙을 정해야 한다. |
| 총 반복 운동량 적용률 | `세트 × 반복`의 목표 비율. 하한과 상한을 각각 계산 | 세트 배분과 반복을 함께 결정해야 한다. 이는 kg를 곱한 총중량과 별개의 지표다. 결과는 최소 세트·최소 반복·정수 반올림·압축 상한의 영향을 받는다. |

총 반복 목표와 세트 초안에 같은 가상 비율 `p`를 쓰는 경우, `s=max(1, HALF_UP(n×p))`를 정하고 각 반복 경계에 `max(1, HALF_UP(n×원 반복×p/s))`를 적용할 수 있다. 중간 값을 반올림하지 않는 정확한 산식에서 `p=0.5`인 짝수는 원 반복으로 약분되고 홀수는 현행 산식과 같다. 따라서 **현행 50%를 정확히 유지하면서 임의 비율의 계산을 지원할 수 있다.** 단, 기존 압축 후처리 순서와 반복값을 그대로 유지하고, 허용 범위·반올림·예외를 계약으로 정해야 한다. 아래는 상한을 적용하기 전의 가상 결과다.

| 원본 | 40% | 50% | 60% | 70% |
|---|---|---|---|---|
| 3×10 | 1×12 · 40% | 2×8 · 약 53% | 2×9 · 60% | 2×11 · 약 73% |
| 4×10 | 2×8 · 40% | 2×10 · 50% | 2×12 · 60% | 3×9 · 약 68% |
| 5×10 | 2×10 · 40% | 3×8 · 48% | 3×10 · 60% | 4×9 · 72% |

정수 세트 배분 때문에 3×10의 40%나 4×10의 60%는 세트당 반복이 원본보다 커진다. 이를 허용하는지에 따라 세트 정수화, 반복 상한 또는 목표 오차 처리 방식이 달라진다. 원본 1×1은 현행 최소 규칙을 유지하는 동안 더 줄일 수 없다. 표는 가상 계산값이며 50% 동치 여부는 아래 검증의 정수 모델로 대조했다. 현행 DL-41에 중복 감량을 피하라는 설명이 있지만, `reduce`에는 장비 스텝 때문에 생긴 실중량 감소폭을 읽어 세트·반복을 추가 조절하는 분기가 없다.

**압축형 순서와 우선권.** `generate`는 KEEP에서 원본의 날짜별 루틴과 순서를 따르고 모든 웨이트·유산소를 줄인다. 압축형은 원본 3~7일에서 TWO, 4~7일에서 THREE를 연다. 원본 전체 웨이트 배치·세트로 평균을 내며, 같은 표준 운동의 중복은 후보에서 제거해 원본 순서의 첫 항목을 쓴다. PPL은 Push/Pull/Legs가 있고 원본의 첫 웨이트 등장 순서로 세 분할을 확정할 수 있어야 한다. 전후면은 Front/Back을, 균등은 A/B(/C)와 남는 슬롯 기준 배분을 사용한다. 주동근 미포함→부분 중복→필요한 대표성 보완 순으로 후보를 선별한다. 같은 우선순위에서는 원본 순서를 따르고, 편성 결과는 다관절→단관절→그 외 및 원본 우선순위로 정렬한다. 분류 누락은 압축 옵션을 보류한다. [편성](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPlanGenerator.java#L32) · [후보 선정](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPlanGenerator.java#L199)

후보 슬롯에는 종목 상한과 세트 상한 중 작은 쪽을 사용한다. 따라서 각 종목을 한 세트까지 줄이면 현행 구조에서는 상한 안에 들어온다. 감량 후 합이 세트 상한을 넘으면 정렬 전 선택 순서의 뒤쪽부터 종목당 1세트까지 줄이는 후처리가 있고, 그래도 초과하면 뒤쪽 종목을 제외하는 방어 분기가 있다. 이때 반복을 다시 보정하거나 비워진 후보를 채우지 않는다. 현재 충돌에서 **압축 상한이 감량 목표보다 우선**한다. 적용률을 높여도 최종 세트 총합과 총 반복이 그대로이거나 다른 방향으로 달라질 수 있다. KEEP와 일반 루틴 불러오기는 압축 상한을 사용하지 않는다. [상한과 후처리](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPlanGenerator.java#L85) · [압축 고정값 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPlanGeneratorTests.java#L172)

### C2. 유산소 목표와 실제 정밀도

| 목표 | 실제 계산 및 결합 |
|---|---|
| 시간 | `HALF_UP(원본 초 ÷ 120) × 60`. `HALF_UP(원본 초 × 시간 비율 ÷ 60) × 60`으로 바꾸면 50%에서 동일하다. 0분이면 `CARDIO_TIME_ROUNDS_TO_ZERO`로 해당 편성의 확정을 보류한다. |
| SPEED | `원속도 × 0.85`를 소수 첫째 자리로 HALF_UP. 시간과 독립이다. |
| PACE | `원 페이스 ÷ 0.85`, 소수 여섯째 자리 HALF_UP. SPEED와 같은 속도 비율의 역수 관계이며 속도 비율이 양수여야 한다. |
| 원본 거리와 강도가 있음 | `원거리 × (반올림된 감량 초 ÷ 원본 초) × 속도비`. SPEED는 `반올림된 속도 ÷ 원속도`, PACE는 `원 페이스 ÷ 반올림된 새 페이스`다. 거리 최종값은 소수 여섯째 자리 HALF_UP. 거리 산식에는 별도 0.5·0.85가 없다. 예를 들어 35분·10km/h·원거리 7km는 18분·8.5km/h·3.06km다. 원거리와 목표 시간/속도의 관계를 그대로 환산하는 산식이다. |
| 강도 없이 원본 거리 있음 | 시간 목표는 유산소 계획의 필수 입력이다. 이 분기는 거리와 시간에 비해 SPEED/PACE가 없다는 의미다. 원거리를 `BigDecimal.TWO`로 나누어 소수 여섯째 자리까지 계산하며 반올림된 감량 시간은 사용하지 않는다. 시간 설정과 **같은 명목 비율**을 쓰도록 공통화해도 50%에서는 동일하다. 시간의 **실제 반올림 비율**을 쓰면 35분→18분 같은 기존 결과가 달라지므로 별도 정책 결정이 필요하다. |
| 그대로 유지 | 경사도·저항·목표 심박수·케이던스와 활동 식별자. 거리와 강도가 각각 미설정이면 `null`을 유지한다. 경사도 등 허용된 명시적 0값도 보존한다. 거리나 속도를 새로 보간하지 않는다. |

변환 결과를 `RoutineRequests.canonicalCardioPlan`에 다시 넣어 운동 종류·필수 시간·선택 목표·소수 정밀도와 값 범위를 확인한다. 가능한 원본이 변환 후 입력 범위를 벗어나면 `CARDIO_TARGET_OUT_OF_RANGE`로 보류한다. KEEP와 일반 루틴 불러오기는 모든 배치를 변환한다. 압축형은 유산소 있는 원본 일수에 따라 최대 2개 슬롯을 열고, PPL의 LEGS를 피하며, 첫 유산소 원본 날짜의 첫 배치를 각 선택 슬롯에 사용한다. 시간과 속도를 서버의 독립 설정값으로 넘겨도 `reducedDistance`의 강도 있는 경로를 재사용할 수 있다. PACE와 강도 있는 거리의 독립 조정은 현재 목표 일관성을 바꾸므로 안 2·3에는 넣지 않았다. [유산소 변환](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPlanGenerator.java#L157) · [공통 검증](../../../../overload-server/src/main/java/com/overload/overload_server/routine/RoutineRequests.java#L190) · [기존 유산소 검증 사례](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPlanGeneratorTests.java#L196)

### C3. 권장 유효 주수·추천·표시

서버는 현재 계정·세대·분석 epoch의 실제 **일반 운동** `InitialPlan`과 수행·G3 평가를 근거로 날짜별 최상 단일 세션의 기여도를 합해 `E`, 수행 후보와 확정 MISS의 서로 다른 날짜 수를 `N`으로 정한다. `DeloadWeeklyFinalization`은 다음 월요일 04시 이후 검토가 준비된 주의 결과를 고정한다. `DeloadWeeklyPolicy`는 `E≤1`을 RESET 0, `E>1`을 `min(1,E/N)` ADD로 처리한다. 디로딩 보호만으로 RESET이 불가한 조건은 EXCLUDED, 미확정·dirty는 보류한다. `deload_weekly_assessments`의 PK는 `(user_id,data_generation,epoch,week_start)`다. 입력 증거·E/N·정확 분수 기여도·상태·규칙 버전·revision을 저장하고, 누적값은 `fold`가 최초 gap/보류/dirty 앞까지 순서대로 읽어 계산한다. 추천 목표나 계정별 총 누적 컬럼은 없다. ACTIVE 디로딩의 `PAUSED`와 조회 불확실성도 구분한다. [분석 API](../../../../overload-server/docs/api/deload-analysis.md) · [주간 계산](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadWeeklyPolicy.java#L30) · [주간 확정](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadWeeklyFinalization.java#L75) · [스키마](../../../../overload-server/docs/database/schema.md#deload_weekly_assessments)

`DeloadAnalysisQuery.project`가 전체 due 범위가 확정됐을 때 비교하는 `THRESHOLD=8/1`을 `DeloadAnalysisService.View.recommendationThreshold`로도 보낸다. `confirmedWeeks`, `epochInitialWeeks`, `calculationStatus`, `recommendationReady`, `analysisResumesOn`과 표시용 `displayWeeks`가 응답에 있다. 누적의 표시 소수나 clamp를 추천 판정에 쓰지 않는다. 설정을 끄면 추천을 멈추고 같은 epoch의 이력은 보존한다. OFF→ON은 새 epoch를 열고 과거를 소급하지 않는다. 직접·자동 완료에서 ON은 새 0 epoch를 열고, OFF는 유지한다. 무수행 취소는 기존 epoch를 유지하며 영향 주간 평가 경계만 재확인한다. [추천 쿼리](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadAnalysisQuery.java#L49) · [DTO](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadAnalysisService.java#L15) · [완료와 취소](../../../../overload-server/docs/api/deload-analysis.md#g5-3-완료와-취소-후-분석-재개)

PWA의 `deloadProgress`는 `displayWeeks ?? analysisWeeks`를 분자로 하고 서버 `recommendationThreshold`를 분모로 쓴다. 채움은 100% 상한, 숫자는 누적/기준 주수다. 색은 빨강 조건을 먼저 검사하고, 그 전에는 `>6` 주황, `>4` 노랑, 그 외 파랑이다. 4주는 정확히 포함되는 **절대값**이다. 홈의 초승달은 동일 분수의 **목표 대비 절반 초과**에서 Mint Sage로 바뀐다. 진행 중 보호 화면·기록 달력의 초승달은 별도의 모드/기간 표시다. 홈과 시작 상세, 설정의 진행률은 같은 계산을 사용하되, 스위치가 OFF인 경우 설정/시작 상세는 분석 게이지를 숨긴다. TEST에 대한 홈의 표시는 `HomeTrainingHeader`의 분석 활성 조건을 따른다. [진행률과 색](../../../src/features/deload/presentation.ts#L31) · [홈 헤더](../../../src/features/home/HomeTrainingHeader.tsx) · [상세와 설정](../../../src/features/deload/DeloadDetail.tsx#L352)

6주·10주로 목표를 바꿔도 기존 epoch/주간 분수/확정 prefix를 그대로 판정에 사용할 수 있다. 저장된 주간 결과를 재계산할 필요가 없다. 같은 서버 기준으로 `recommendationReady`와 게이지 분모·채움을 함께 바꿀 수 있다. 현재 방식이면 6주에서 주황 구간이 사라지고 초승달은 3주 초과로 바뀌며, 10주에서는 노랑이 4주 초과, 초승달이 5주 초과, 주황이 6주 초과다. 색 전환을 목표에 비례시킬지는 별도 결정이다. 두 TEST 예약 계정의 `displayWeeks=6/1`은 고정된 **표시 분수**다. 유지하면 목표 6의 TEST는 100% 빨강, 목표 10에서는 60% 노랑이다. 서버 추천은 실제 확정 분수로 계산하므로 표시가 100%여도 자동 추천을 의미하지 않는다. 수동 시작은 기간·시간대·최근 실제 일반 운동·이전 완료 이후 수행·당일 수행·ACTIVE 경계가 관할하며 TEST의 기존 자격 예외와도 별개다. 최근 실제 수행의 7일 조회창은 권장 유효 주수 및 디로딩 기간과 독립이다. [자격 계산](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodRepository.java#L39) · [TEST 표시 API](../../../../overload-server/docs/api/deload-analysis.md) · [v1.8 시작 자격](../../product/Overload_Deloading_Design_Specification_v1.8.md#102-v17--시작-자격-v15-식별자-유지)

### C4. 권장 7일·최대 10일의 생명주기

| 경계 | 현재 의존 관계와 예상 변경 |
|---|---|
| 시작 계획과 날짜 | `DeloadPlanGenerator.dates`의 KEEP는 요일 차이를 mod 7로 시작일부터 매핑한다. THREE는 +0/+2/+4, TWO는 +0/+3이다. 날짜 수·중복 검사와 마지막 날짜 `today+6`이 결합돼 있다. REST/FREE는 초기 자동 배정이 없다. PWA `DeloadDetail`은 자격의 `today`부터 +6을 만들어 날짜 선택에 주고, `DeloadPreview`도 초기 +6과 `권장 7일` 문구를 사용한다. 주기를 줄이면 원본 7개 요일과 2/3일형 간격을 어떻게 배치할지, 늘리면 반복 요일을 생성할지부터 정해야 한다. 원본 프리셋은 월~일 구조를 갖는다. |
| 저장과 API | V27 `deload_periods`의 `recommended_end_date=start_date+6`, `maximum_end_date=start_date+9`는 **STORED 생성 컬럼**이다. `DeloadPeriodRepository.Stored`가 둘을 응답에 전달한다. V70의 `position` 0~9와 V71의 `guard_deload_initial_plan`이 날짜 상한을 강제한다. `position`은 시작일과 배정일의 일수 차이다. `DeloadPeriodRequests`는 `dates` 배열 최대 7, 배정 요청 최대 10을 검증한다. 계정별 기간을 적용한다면 이미 시작·종료한 기간의 실제 경계를 보존하는 별도 신규 migration과 기간별 확정값을 검토해야 한다. |
| 일정 표현 | `deloadScheduleDates`는 `startDate..recommendedEndDate` 또는 `recommendedEndDate+1..maximumEndDate`를 선택한다. `datesBetween`은 최대 10개, `localPeriodDay`도 최대 10일로 제한한다. `DeloadPeriodPane`의 홈·루틴·편집은 날짜를 공유한다. 가로는 `WeekDateGrid`의 7열과 빈 칸 보정, 세로는 날짜 행과 공통 `ScheduleEditor`를 사용한다. 일반 모드 주간 배열은 7일이므로 기간 가변화가 필요해도 공통 부품의 일반 주간 조작은 별도 보호해야 한다. |
| 연장·안내 | 1~7일차에는 권장 종료일까지, 8~10일차에는 최대 종료일까지 미래/오늘 배정 가능하다. 7일차의 8일 이후 선배정은 거절하며 연장 첫 진입은 배정이 없는 휴식이다. `scheduleEnd`는 서버에 +6/+9를 직접 사용한다. `WorkoutWorkspace`가 8일차 이후 마감 전 `DeloadReminder`를 열고, `DeloadPeriodRepository.claimCompletionNotice`는 DB 종료일 범위와 계정·기간·진행 운동을 확인해 한 번만 표시를 예약한다. `DeloadLifecycle`/`DeloadPeriodPane`의 진행 문구에도 일차 경계가 있다. |
| 권한·버전 | 배정은 지난 날짜와 영속 수행 날짜, ACTIVE 운동을 보호한다. 편집과 배정의 쓰기 조건은 각각 다르며 `lock`, `forStart`, `methodSource`가 기간의 ACTIVE·시간대·마감을 검사한다. 재선택은 원본과 남은 날짜 수를 함께 검사한다. 기간 버전과 요청 ID·해시가 편집/배정/재선택을 보호하고, 배정에도 별도 버전이 있다. 안내 예약과 직접 완료 당일 복귀는 기간 버전을 올리지 않는 별도 전이다. |
| 종료·복귀·순환 | `Lifecycle.deadline()`은 최대일 다음 현지 날짜의 첫 시각이다. 마감이 지나면 `DeloadPeriodLifecycle.completeDuePeriods`가 ACTIVE 운동이 끝날 때까지 완료를 보류한다. 유효 종료는 최대일의 마지막 마이크로초, `processedAt`은 실제 처리 시각이다. 이전 마감 후 실제 접근까지 잠긴 날짜와 일반 START를 보호한다. 직접 완료는 즉시 휴식 상태가 되며 당일 명시 복귀 또는 다음 날짜에 일반 운동을 연다. 무수행 취소는 즉시 복귀한다. 자동 완료는 실제 일반 접근이 열린 날짜부터 복귀한다. 원래 활성 프리셋 A를 재사용하며, 자동 순환 ON은 복귀일보다 뒤의 첫 월요일로 기준을 재설정한다. 완료·주간 영향·epoch·순환 복원은 같은 트랜잭션이다. |
| 기록 달력 | `useDeloadRecords`와 `presentation.deloadBands`는 완료 기간의 `startDate..closedDate`, 진행 중인 경우 `startDate..min(오늘,최대일)`을 표시한다. 취소 기간은 이 밴드에서 제외한다. 연장·자동 처리 지연이 발생해도 과거 캘린더는 저장된 실제 기간을 기준으로 그린다. 기록 세션의 실제 디로딩 기간·배정 FK와 세션 봉인은 유지해야 한다. |

7일은 10일보다 뜻이 넓다. 권장일 변경은 편성 날짜 의미와 연장 진입을 바꾼다. 최대일 변경은 DB·권한·자동 완료·복귀와 과거 날짜 보호까지 바꾼다. 두 값 모두 기간별 과거 데이터와 새 날짜를 함께 다루는 **별도 규모의 기능**에 해당한다. 기존 적용 migration을 수정하는 방식은 현행 데이터 보존 규칙을 위반한다. [기간 요청](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodRequests.java#L71) · [편집/재선택](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadTemporaryPlans.java#L197) · [기간 종료](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodLifecycle.java#L90) · [V27](../../../../overload-server/src/main/resources/db/migration/V27__create_deload_periods_and_temporary_plans.sql) · [V70](../../../../overload-server/src/main/resources/db/migration/V70__add_free_deload_scheduling.sql) · [V71](../../../../overload-server/src/main/resources/db/migration/V71__separate_deload_routines_and_assignments.sql) · [V73](../../../../overload-server/src/main/resources/db/migration/V73__preserve_delayed_deload_cancellation_protection.sql) · [일정 공통 부품](../../../src/features/statistics/WeeklySchedulePanel.tsx) · [WeekDateGrid](../../../src/components/common-ui/WeekDateGrid.tsx) · [기록 밴드](../../../src/features/deload/presentation.ts#L7)

### C5. 자동 감량과 기존 값 사용 경로

| 실행 경로 | 서버 계산과 저장 경계 |
|---|---|
| 원본 유지형 추천·2/3일 압축형 추천 | `DeloadPeriodService.options` → `DeloadPlanGenerator.options/generate`. KEEP와 압축에서 동일 `reduce`/`reduceCardio`가 실행된다. 옵션 응답은 가능 여부·이슈·날짜의 근거이며 이 시점에는 저장하지 않는다. |
| 최초 시작 미리보기 | `DeloadPeriodService.preview`가 프리셋·원본 루틴·분류·자격을 읽고 `generate`의 원본/감량 목표와 토큰을 돌려준다. PWA는 이 결과를 표시한다. |
| 실제 디로딩 시작 | `start`가 계정 잠금과 세대, 기존 요청 증거를 확인한 뒤 원본과 자격을 잠금 아래 재검증하고 같은 `generate`를 호출한다. 미리보기 토큰을 확인한 계산 결과로 기간, 루틴 정의, 날짜별 최초 계획을 저장한다. 프리셋 원본에는 쓰지 않는다. |
| 진행 중 방식 재선택 | `DeloadTemporaryPlans.methodOptions/methodPreview/change`가 기간의 불변 `source_snapshot`에서 새 추천을 생성한다. KEEP는 가능 날짜에 해당하는 원본 요일만 사용한다. 새 정의는 새 ID의 미보관 루틴이고 기존 정의는 유지한다. 변경 가능한 날짜만 재배정한다. 잠금·수행·일차·버전·토큰을 적용한다. |
| 일반 루틴 불러오기 | `DeloadRoutineImport`의 `sourceRoutineIds` → `DeloadTemporaryPlans.create` → 원본별 `DeloadPlanGenerator.reducedRoutine`. 같은 두 감량 함수를 쓰고 압축 편성은 수행하지 않는다. 일괄 저장은 계정·세대·기간 보호 아래 원자적이며 날짜를 자동으로 바꾸지 않는다. |
| 보관 루틴 사용·날짜 지정 | `DeloadTemporaryPlans.schedule`은 지정한 디로딩 `routine.content`의 세트·중량·목표를 그대로 새 날짜의 스냅샷에 복사한다. `retain`은 보관 상태만 바꾼다. 새 기간 시작 성공 시 이전 미보관 정의를 정리하고 보관 정의는 ID·값을 유지한다. 이전 날짜 배정이나 저장된 운동이 재감량되지 않는다. |
| 직접 생성·편집·당일 운동 START | `requestedContent`로 사용자의 값을 검증·저장한다. 편집은 미시작 오늘 이후 배정의 `current_plan`까지만 바꿀 수 있다. 이미 시작한 배정과 `initial_plan`은 보호한다. `forStart`는 저장된 배정의 현재 값과 봉인된 최초 계획을 넘긴다. 어느 경로에도 자동 감량을 적용하면 안 된다. |

감량 산식의 제품 구현은 한 생성기에 있다. 자동 생성과 불러오기에서 `reduce` 호출을 조립하는 코드는 각각 있지만 변환 수학은 공유한다. PWA의 Preview 대역은 독립된 합성 응답으로 화면을 지원한다. 계정 정책은 서버에서 한 번 읽은 유효 입력을 이 생성기의 해당 경로에 전달할 수 있다. 진행 운동의 실제 수행, 세션 `InitialPlan`, 일반 승인 중량과 원본 루틴은 설정 변경의 쓰기 대상에서 제외한다. [기간 시작 서비스](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodService.java#L52) · [편집·불러오기·배정](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadTemporaryPlans.java#L57) · [루틴 저장과 스냅샷](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodRepository.java#L228) · [기간 API](../../../../overload-server/docs/api/deload-periods.md#디로딩-루틴과-일정-관리--g5-2)

### C6. 계정별 설정 저장 후보

현재 분석 설정은 `deload_analysis_versions`에 있다. PK는 `(user_id,data_generation,version)`이며 `enabled`, `epoch`, `recorded_at`, `epoch_started_at`, `time_zone`, `reason`, 완료 기간 참조를 기록한다. `deload_analysis_contexts` 뷰는 완료에서 시작한 epoch의 `resume_date`를 제공한다. 현재 행은 `version DESC LIMIT 1`이다. V25/V29/V61의 DB 트리거가 최초 ON·초기 버전/epoch와 후속 변경 근거 및 시간대 불변성을 확인한다. `AccountRepository`의 세대 초기화가 가입과 초기화 때 `version=0`, `epoch=0`, `enabled=true`, `time_zone=NULL`을 원자 생성한다. 전체 운동 데이터 초기화는 `WorkoutResetService` → `WorkoutDataDeletion`에서 이전 디로딩 기간·버전·주간 행 등을 정리하고 세대를 올려 새 기본값을 만든다. 로그인 자체는 설정을 다시 만들지 않는다. [분석 저장소](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadAnalysisRepository.java) · [계정 초기화](../../../../overload-server/src/main/java/com/overload/overload_server/account/AccountRepository.java#L90) · [운동 데이터 세대](../../../../overload-server/src/main/java/com/overload/overload_server/account/WorkoutDataDeletion.java) · [V61](../../../../overload-server/src/main/resources/db/migration/V61__initialize_workout_generations.sql)

조회는 읽기 전용 REPEATABLE READ다. 저장 DTO `DeloadAnalysisRequests.Save`는 `dataGeneration`, `expectedVersion`, `enabled`, `timeZone` 네 필드를 엄격 검사한다. 계정 ID는 세션에서 받고 PUT은 CSRF를 검사한다. `DeloadAnalysisService.save`는 사용자 행 `FOR UPDATE` 아래 세대→최신 버전→고정 시간대→실제 변경 순으로 검사한다. 동일 값은 버전 검사 후 no-op, ON/OFF 등 유효한 전이는 새 행이다. 응답은 GET과 동일한 `View`이며 UI는 수신한 새 버전을 사용한다. 타 기기와 충돌하거나 ACK를 잃고 옛 버전으로 다시 보내면 409 후 GET으로 수렴한다. 해당 PUT에 비율 필드를 그대로 추가하면 기존 엄격 요청 호환성과 변경 사유·트리거를 함께 검토해야 한다. [분석 요청](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadAnalysisRequests.java) · [쓰기·응답](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadAnalysisService.java#L25) · [API 전이 계약](../../../../overload-server/docs/api/deload-analysis.md#put-apiv1deload-analysissettings)

| 저장 방안 | 재사용할 수 있는 것 | 변경 비용과 영향 |
|---|---|---|
| 분석 버전 테이블 확장 | 계정·세대·사용자 잠금, 기존 조회와 설정 낙관적 버전 | 새 migration, 기본값·범위 제약, 현재 분석 행 매핑과 초기화·시간대 확정·ON/OFF·완료로 새 행을 쓰는 모든 경로의 값 계승이 필요하다. 비율만 바꾸는 전이는 같은 epoch에서 허용할 새 사유와 트리거 처리가 필요하다. 추천 주수 하나도 이력을 분석 버전에 넣을 근거가 있어야 한다. 감량 비율 변경이 분석 이력을 불필요하게 늘리고 상호 버전 충돌을 만든다. |
| `user_workout_settings` 확장 | 이미 존재하는 계정·세대 행, `@Version`, 초기화와 `GET/PATCH /api/v1/workout-settings`의 동시성 구조 | 신규 컬럼·기본값·제약 또는 명시 필드, `UserWorkoutSettings`, `WorkoutSettingsResponse`, `WorkoutWriteRequests/Service`와 PWA 계약을 확장한다. 분석 Query와 계획 생성기도 같은 설정을 읽도록 연결해야 한다. 휴식·알림과 하나의 버전을 쓸 때는 동시에 저장하면 불필요한 충돌이 생긴다. 적은 필드를 기존 행에 담을 수 있지만 사용처가 다른 화면의 계약과 연결된다. |
| 좁은 계정별 디로딩 정책 행 | 기존 workout transaction, owner 잠금, `dataGeneration`, CAS 및 scoped 응답 패턴 | 새 테이블/필드와 신규 migration, 설정 요청/응답·검증·초기값·초기화/삭제를 명시한다. 분석의 `recommendationThreshold`는 이 값을 읽어 그대로 전달할 수 있다. 감량 생성기는 명시적인 정책 입력만 사용한다. 별도 revision으로 분석 toggle/휴식과 경합을 줄이고 계획에 영향을 주는 값만 미리보기 증거에 포함할 수 있다. 초기화·회원 탈퇴의 모든 세대 정리 경로를 함께 확인해야 한다. |

안 1은 저장 구조를 추가할 이유가 없다. 안 2·3에서 감량 비율을 저장한다면 기존 owner·세대·version 패턴을 재사용하는 **한 개의 디로딩 전용 정책 행**이 분석 epoch를 분리하는 데 적합하다. 저장소를 따로 두더라도 UI 읽기는 기존 분석 응답을 확장하거나 필요한 설정 응답을 함께 준비할 수 있다. 분석 토글과 정책값을 같은 화면에서 일괄 저장하게 한다면 원자적 갱신 계약이 추가된다. GET 요약과 PUT/PATCH의 값·revision이 준비됐을 때 표시를 전환하고, 다른 기기 변경을 재조회하며 이전 응답이 신규 저장 결과를 덮지 않도록 기존 scope/요청 중단 규칙을 적용할 수 있다. 범용 키-값 설정 프레임워크는 필요하지 않다. [기존 운동 설정 모델](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsettings/UserWorkoutSettings.java) · [운동 설정 쓰기](../../../../overload-server/src/main/java/com/overload/overload_server/workout/WorkoutWriteService.java) · [세대 및 스키마](../../../../overload-server/docs/database/schema.md) · [화면 전환](../screen-transitions.md)

### C7. 설정 적용 시점과 요청 보호

- **최초 시작의 현행 보호.** `DeloadPeriodService.preview`의 토큰은 `[PREVIEW_TOKEN_VERSION(3), source, eligibility.revision, normalizedChoice]`의 SHA-256이다. 원본에는 사용자·세대, 시간대·날짜·프리셋/일정·루틴 버전과 원본 내용·분류가 있고, 자격 revision은 실제 수행·ACTIVE·일별 평가·완료 근거를 포함한다. `start`는 같은 요청 ID와 본문 해시를 먼저 복구하고, 새 요청은 계정 잠금·시작 차단 검사·원본/자격 재검사·토큰 대조 후 생성한다. 현재 토큰에는 감량 설정/정책 버전이나 생성 결과가 없다. 계산 상수 변경을 배포하거나 계정별 비율을 읽게 하면 같은 원본·자격/선택에서 결과가 달라질 수 있으므로 현행 토큰만으로는 부족하다. [최초 미리보기와 시작](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodService.java#L52) · [원본/자격 증거](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodRepository.java#L39)
- **재선택의 현행 보호.** `previewMethod`는 `[periodId, periodVersion, today, availableDates, normalizedChoice, generated]`를 해시한다. `change`는 계정/세대/기간 잠금 아래 동일 요청을 먼저 판별하고, 생성 결과가 토큰과 다르면 `DELOAD_PREVIEW_STALE`을 반환한다. 저장 비율을 최신값으로 사용하는 정책을 택할 경우 결과 비교는 이미 작동할 수 있다. 입력 값 변경 자체를 새 확인 대상으로 삼으려면 정책 revision·생성 버전을 토큰에도 포함해야 한다. 최초 시작과 같은 값 읽기/잠금 규칙을 쓰면 두 경로의 일관성을 검증하기 쉽다. [방식 토큰과 apply](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadTemporaryPlans.java#L254)
- **향후 증거 연결.** 서버는 각 미리보기와 새 쓰기에서 같은 유효 정책을 계정·운동 세대 기준으로 읽고, 자동 생성에 영향을 주는 설정값 또는 해당 revision과 생성 규칙 버전을 토큰의 해시 입력에 넣을 수 있다. 새 쓰기가 시작하기 전 타 기기에서 다른 버전이 적용됐다면 `DELOAD_PREVIEW_STALE`로 다시 미리보게 한다. 추천 목표처럼 감량 결과에 영향을 주지 않는 값의 편집이 시작을 불필요하게 무효화할지는 별도 설계할 수 있다. 설정/기간 쓰기를 같은 owner 잠금으로 직렬화하고, 재시도에서 기존에 커밋한 요청 판별을 정책 재조회보다 앞에 유지해야 한다. 최초 시작의 성공 요청은 상태가 바뀌어도 같은 기간을 돌려준다. 기간 변경의 현행 재확인은 마지막 변경 ID·해시에 한정된다. 이미 반영한 요청을 최신 설정으로 새로 실행하거나, 확정 응답 없이 다른 요청을 만드는 흐름은 데이터 보호에 어긋난다.
- **사용자 조작 적용 범위.** 신규 추천은 시작 시점에 승인된 감량 정책으로 저장하고, 일반 루틴 불러오기는 계정 잠금 아래 일괄 작업에서 동일 정책을 읽을 수 있다. 이미 진행 중인 기간의 *새로운* 방식 재선택·불러오기에 최신값을 쓸지, 기간 시작값을 유지할지는 정해야 한다. 시작값을 쓰는 경우 기존 원본 `source_snapshot`과 구별되는 기간별 정책 증거가 필요하다. 어느 선택이든 보관/기존 루틴 값, 이미 확정한 날짜 배정, 실제 기록 및 `InitialPlan`은 자동으로 재감량하지 않는다. 직접 편집이나 명시적 재배정은 현재 권한과 버전 규칙을 사용한다.
- **PWA 복구.** `useDeloadControls.start/planChange`가 요청 ID·본문을 첫 쓰기 전에 현재 컨트롤러의 메모리에 고정하고, 응답이 불확실하면 같은 요청을 다시 확인한다. 이는 컴포넌트 내 기간 제어 흐름이며, 실제 운동 세션 START·진행 스냅샷의 내구 저장은 기존 별도 경로를 사용한다. 설정 추가를 위해 요청 ID·작성 토큰·`writerEpoch`를 바꾸거나 IndexedDB/미전송 운동을 지울 이유가 없다. `prepareDeloadTransition`의 현재 계정·세대, 로컬 쓰기/동기화 보호와 서버 ACTIVE·소유권 검사를 계속 적용한다. [PWA 기간 제어](../../../src/features/deload/useDeloadControls.ts#L179) · [화면 전환 보호](../../../src/features/workout-online/WorkoutWorkspace.tsx#L923) · [진행 운동 보존](../frontend.md#12-진행-운동의-로컬-보호-및-복원)

## D. 구현 방안 비교

| 방안 | 제품 코드·DB/API | 알고리즘·기존 데이터 보호 | 규모·향후 검증 | 사용자 가치와 단점 |
|---|---|---|---|---|
| **안 1 · 현행 정책 유지** | `DeloadAnalysisSettings` 안에 승인된 읽기 전용 항목과 설명을 구성한다. `SettingsMain`과 Preview 연결을 필요한 만큼 수정한다. 기존 GET/PUT과 DB를 사용한다. 목표 주수는 DTO에서 표시할 수 있다. 85%/50% 등 고정 안내는 서버 정책 변경 시 문구와 맞는지 검증한다. | 생성기·epoch·기간 계약을 건드리지 않아 기존 루틴과 기록에 대한 영향이 작다. 기존 수동 복귀와 조회 스위치를 재사용한다. | **SMALL.** 양쪽 모드의 진입·복귀와 목록 초점, 스위치 ON/OFF·재조회·충돌, 모바일 화면과 합성 Preview의 정보 일치. API 계산 재검증은 기존 근거를 활용할 수 있다. | 적용 기준을 한곳에서 바로 확인한다. 수치 조정은 제공하지 않는다. 상세 정보량이 많으면 설명의 우선순위가 필요하다. |
| **안 2 · 제한적 계정 설정** | 후보는 권장 유효 주수와 웨이트 중량, 유산소 시간·속도다. 필요 항목만 선택해 기존 설정 UI를 확장하고, 계정·세대별 명시 필드의 migration·설정 조회/쓰기 DTO·revision을 추가한다. `DeloadAnalysisQuery/Service`는 저장된 추천 목표를 사용한다. `DeloadPlanGenerator`의 비율 분리와 `DeloadPeriodService`/`DeloadTemporaryPlans`의 증거 연결이 필요하다. | 중량의 장비별 예외, 유산소 PACE/거리의 파생 계산, 50% 세트·반복과 압축·기간 규칙을 재사용한다. 기본값에서 기존 결과와 일치시킨다. 비율이 쓰이는 새 자동 계산에만 적용할 수 있다. 기존 보관/배정과 기록은 그대로 읽는다. | **MEDIUM.** 마이그레이션 기본값·초기화, 두 기기의 revision 및 stale 미리보기/재시도, 홈 표시와 추천의 exact 경계, 장비·유산소 정밀도와 허용 범위, 시작·재선택·불러오기. 항목을 나눠 단계적으로 열 수 있다. | 부담과 회복 계획의 일부를 조정할 수 있다. 시간 변경에 거리만 있는 경우가 따라올지 설명이 필요하고, 목표 주수를 조정하면 색·TEST 표시가 달라질 수 있다. 세트·반복 총량 조정은 제공하지 않는다. |
| **안 3 · 주요 비율과 주기 설정** | 안 2에 웨이트 총 반복 운동량 비율을 추가한다. 설정 필드는 권장 유효 주수·웨이트 중량·웨이트 운동량·유산소 시간·유산소 속도다. 추천·최대 기간, 자동 분할·상한은 고정한다. 비율 협의·DB/요청 범위·설명·대상 엔진 검증을 확장한다. | 홀짝 전용 반복 보정을 일반화하고 기본값 50%의 기존 결과를 유지한다. 압축 후처리에서 상한과 목표의 관계를 유지/변경하는 선택이 구현을 좌우한다. 개별 비율에 따른 이상치·최소값·반올림과 이미 봉인된 원본/계획/기록을 함께 보호한다. | **LARGE.** 안 2의 검증에 모든 홀짝·최소/최대 범위, PPL·전후면·균등, 압축 모드의 선정·절삭, 50% 결과의 완전 대조, 허용한 운동량 범위 및 현재 기간 정책을 더한다. 일반화한 운동량 모델로 나중에 항목 확장이 가능하다. | 사용자에게 가장 넓은 조정 권한을 준다. 세트당 반복이 늘거나 상한 때문에 설정값과 실제 총량이 다를 수 있어 설명·정책이 복잡해진다. |

**권장안은 안 1이다.** WORK 09의 화면 개선 목적을 달성하는 데 필요한 제품 변경이 가장 작고, 기존 승인과 제품 간의 알려진 차이인 적용률 안내 누락을 해결한다. 계정별 수치 조정이 필요하다고 결정하면 **안 2**에서 추천 주수와 장비별 로직을 재사용하는 웨이트 중량부터 검토하고, 유산소 시간·속도는 범위와 거리 관계를 함께 정한 뒤 포함할 수 있다. 총 반복 운동량 수치의 조정이 사용자 요구라면 안 3의 독립 검증 범위를 배정할 가치가 있다. 7일/10일과 압축 구조는 세 옵션의 범위를 벗어난 별도 정책이다.

## E. 사용자 결정 필요 항목

1. **제공 범위와 화면 구성.** 안 1·2·3 중 선택한다. 수치 설정을 제공할 경우 편집 항목과 각 항목의 최소·최대, 단위(유효주 및 비율 단위), 기본값 복원 조작의 필요 여부를 정한다. 분석 스위치·추천 목표·감량/편성/기간 안내와 기존 일반 모드 복귀를 한 화면에 어느 순서로 둘지도 정한다.
2. **운동량 의미.** 안 3인 경우 사용자가 바꾸는 값이 세트 수인지, 총 반복 목표인지 결정한다. 총 반복 목표라면 세트 배분, 원본보다 높은 세트당 반복의 허용 여부, 최소 1세트·1회와 정수 오차 표시를 함께 정한다. 압축형 상한이 목표를 낮출 수 있다는 점을 표시할지, 상한과 적용률의 관계 자체를 바꿀지는 별도 선택이다.
3. **적용 시점.** 새 추천 루틴과 일반 루틴 불러오기에서 어느 시점의 값을 쓸지, 진행 중 새 재선택/불러오기에서 시작 시 값 또는 최신 값을 쓸지 결정한다. 이미 저장된 루틴·보관 정의·운동 기록의 소급 감량 금지와 기존 쓰기 보호는 확정 경계다.
4. **권장 주기 표시.** 주기 편집을 제공하면 누적 분수 그대로 새 목표에 적용하는 방안이 기존 G4·epoch 구조와 맞는다. 이 동작을 제품 정책으로 확인하고, 노랑/주황의 절대값 또는 비례 경계와 TEST 표시 6주 유지 여부를 정한다. 기존 수동 시작과 완료/취소·OFF→ON 기준은 별도 결정할 필요가 없다.
5. **강도 없는 거리 목표.** 시간 비율을 편집 가능하게 할 때 이 거리의 기존 독립 50%를 유지할지, 시간의 명목 설정값을 그대로 공유할지 정한다. SPEED/PACE가 있는 거리의 파생 계산과 미설정값 유지는 기존 계약을 적용한다.

## F. 근거와 검증 기록

### 적용 문서와 이력

- 양쪽 `AGENTS.md`의 SHA-256이 같음을 확인했다. [PWA AGENTS](../../../AGENTS.md) · [서버 AGENTS](../../../../overload-server/AGENTS.md) · [Frontend 현황](../frontend.md#87-v09-적용-범위와-구현-상태) · [Backend 현황](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황)
- 결정 로그 §7.3은 분석 ON/OFF와 85%/50%의 읽기 전용 안내를 승인한 출발점이다. 당시 맨몸 중량 설명은 v1.8의 추가 부하 감량·보조 중량 유지로 갱신됐다. `requirements.md`의 G6 후속 문구와 `ui-ux.md`의 G6 이전 비활성 설명은 제품에 적용된 현재 진입 상태보다 이르다. v1.8의 §11 CHECK-02에 남은 8~10일차 신규 루틴 생성 불가 문구도 현행 WORK 01 계약보다 이르다. 현재 서버는 ACTIVE 기간의 최대일까지 새 루틴 정의를 저장할 수 있고 연장 날짜 배정은 8일차부터 허용한다. [결정 7.3](../../product/Overload_UI_Decision_Log_v0.9.md#73-디로딩-설정--구조-합의) · [v1.8](../../product/Overload_Deloading_Design_Specification_v1.8.md) · [요구사항](../../product/requirements.md) · [UI/UX](../../product/ui-ux.md) · [현행 기간 계약](../../../../overload-server/docs/api/deload-periods.md)
- WORK 01은 불러오기·독립 정의·보관·연장 배정과 공통 일정 편집, WORK 02는 홈/상세·완료/복귀·일차 및 날짜 선택 표현을 개선했다. WORK 02의 최종 UI 승인 기록은 확인되지 않았다. WORK 03은 일반/디로딩 기록 범위·달력 기간 밴드·홈 게이지와 초승달을 수정했다. WORK 04는 Safari 데이터 세대 복구와 선택 업데이트, WORK 05는 일반 보기 조회, 디로딩 목적지 첫 표시 및 검색 전환 안정화를 다뤘다. WORK 01·03·04·05의 승인/마감 이력과 WORK 02의 검수 이력을 각각 대조했다. [WORK 01~07 승인 현황](WORK05-PHASE-A-SCREEN-TRANSITIONS.md#work01-07-approvals) · [Safari 복구](../../bug-reports/WORK04-BUG-01-safari-data-generation.md) · [전환과 날짜 조회](../screen-transitions.md)
- WORK 07의 영향 범위 검증과 WORK 08의 전용 합성 계정·일회용 DB·정상 로그아웃·종료 실패 시 프로필/세션 보존 규칙을 사용했다. 이번에는 인증 검수를 열지 않았다. 기존 `DeloadPlanGeneratorTests`의 장비·홀짝·상한·유산소 정밀도, `DeloadAnalysisQueryTests`/`DeloadWeeklyPolicyTests`의 분석 경계, `DeloadPeriodIntegrationTests`/`DeloadPeriodLifecycleTests`의 기간·동시성·보존 사례와 WORK 01의 연장 검증 기록을 조사 근거로 활용했다. 과거 실행 결과를 이번 실행으로 집계하지 않았다. [WORK 07 검증 정책](WORK07-TEST-OPTIMIZATION.md#2026-12-12-최종-승인) · [WORK 08 격리 세션](../../../../overload-server/docs/engineering/test-environment.md#work08-isolated-sessions) · [ERD](../../../../overload-server/docs/database/erd.md) · [스키마](../../../../overload-server/docs/database/schema.md)

### 이번에 확인한 결과

| 상태 | 확인 범위와 결과 |
|---|---|
| PASS | `node --test tests/deload-frontend.test.mjs` 7/7, Node 보고 시간 0.572초, 명령 계측 0.950초. 합성 transport의 분석 DTO·불확실 상태·게이지, 정확한 요청 본문, 범위 격리 및 봉인된 계획·START·종료 응답 경계를 검사했다. |
| PASS | 일회성 정수 계산 모델을 Node로 실행해 1~50세트 × 1~100회, 총 5,000개 가상 입력에서 50% 일반식과 현행 홀짝 산식을 대조했다. 가상 40%·60%·70% 예시도 산출했다. 0.325초. Java 제품 엔진이나 DB를 실행한 결과와 구별한다. |
| PASS | 기존 로컬 `dist/release.json`, `dist/index.html`, `dist/sw.js`의 v0.8.0과 로컬 릴리스 ID `99d8aa96a778fc3b7a098365`를 대조했다. WORK 08의 문서에 있는 동일 로컬 릴리스 근거와 일치한다. 정적 파일 해시 전수 검증은 WORK 08 결과를 참조했다. |
| PASS | 보고서의 내부 링크 90개, Markdown 표 10개와 A~F 구성을 검사했다. 양쪽 작업 트리와 `git diff --check`도 확인했다. |
| UNVERIFIED | 공통 PC 4175에 공개 Health·서버 버전·릴리스 GET만 시도했다. PowerShell에서 세 호출이 각각 시간 초과됐고 전체 9.793초였으며, Node 병렬 재확인도 `ETIMEDOUT`으로 종료됐다(0.799초). 서버 최신 v0.8.0·최소 v0.4.1, 배포 실행 번들/worker `41d8a5bc0774f96429d0061d`, V73은 WORK 08 마감의 확인값이다. 이번 조사의 실시간 PC/LAN 응답·DB 적용·실기기와 실계정 화면은 미확인이다. |
| DEFERRED | FAST 전체, PWA/브라우저/서버 전체 검사, PostgreSQL 통합 실행, 프로덕션 빌드·재배포, 실제 로그인/로그아웃을 사용한 검수는 Phase A 범위 밖이다. |

### 버전과 Git 상태

- **WORK 08 승인·마감.** v0.7.1 최종 검수 승인 이후 v0.8.0으로 마감했다. 패키지와 잠금 파일 최상위·루트 버전은 이번 조사 시작과 종료 모두 v0.8.0이다. 기존 검수 정책은 최소 v0.4.1의 선택 업데이트이며 로컬 초기화가 필요 없다. [WORK 08 마감·배포 증거](WORK08-PHASE-A-SESSION-AUDIT.md#work08-closeout)
- **조사 시작.** PWA `main` `bae8ca6`에 WORK 08 마감 파일 6건(`frontend.md`, WORK 08 보고서, `package.json`, `package-lock.json`, `COMMON-REVIEW.md`, `release-notes.ts`)이 수정 상태였다. 서버 `main` `cc2e1f7`에는 `backend.md` 마감 변경이 있었다. 조사 도중 그 변경이 PWA `98f1942`와 서버 `592a8fc`에 반영됐음을 Git 내용으로 확인했다. 이 조사에서 Git 쓰기 명령을 사용하지 않았다.
- **조사 종료.** PWA `main` `98f1942`의 작업 트리에 이 보고서 1건만 새 파일로 남았다. 서버 `main` `592a8fc`는 작업 트리가 깨끗하고 로컬 추적 기준 `origin/main`보다 1개 앞선다. Phase A의 승인 요청 및 제품·데이터·버전 변경은 없다.
