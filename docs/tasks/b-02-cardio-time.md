# B-02 · 유산소 실제 활동 시간과 정정 휠

2026-12-03 기준 구현 및 격리 검증 결과다. B-01은 기존 동작 확인에 사용했다.

## 저장소와 변경 범위

| 저장소 | 시작·종료 HEAD (main) | 작업 트리 |
|---|---|---|
| overload-pwa | `2a74921f1554b05c0938a7fdc95e59926bd9cf65` | 시작 시 깨끗함. 종료 시 기존 26개 수정, 혼합 기록 검증과 이 보고서 2개 추가 |
| overload-server | `0b36f5ca62c8176bebcec3ac6059acdf2e9988e4` | 시작 시 깨끗함. 종료 시 기존 16개 수정, V56 SQL 1개 추가 |

기존 추적 파일의 Git diff는 FRONT +288/−80줄, BACKEND +144/−17줄이다. 위 표의 추가 파일은 이 줄 수에서 제외했다. 양쪽 선행 커밋을 보존했다. 결과는 로컬 미커밋 상태다. 검증용 Spring과 PostgreSQL은 격리 환경에서 종료했다. 실제 사용자 DB, 공통 4175·4174 환경, 배포 및 B-03 작업은 수행하지 않았다.

## 완료와 정정

완료 검토와 저장은 일시정지 구간을 뺀 누적 `timerMs`를 사용한다. 기존 `roundedDurationMs` 함수가 500ms 이상을 다음 초로 올린다. 완료 버튼을 누른 시점에 실제 시간과 거리·속도 입력을 함께 확정해 비동기 저장에도 같은 값을 사용한다. 재개한 타이머는 다시 확인한다. 자동값이 0초면 완료할 수 없고, 다시 측정하거나 양의 정수 초를 직접 입력할 수 있다. 자동 시간은 반올림 전에도 24시간 상한을 검사한다.

시간 휠은 시·분·초를 표시한다. 정정 초안은 원래 밀리초를 별도로 보존한다. 같은 초 확인·취소·다른 필드 수정은 시간 변경을 만들지 않는다. 사용자가 다른 초를 적용하면 직접 정정으로 저장하고, 명시적 자동 원복은 양의 유효한 반올림값과 `corrected=false`를 적용한다. 이미 숫자가 같아도 정정 상태만 되돌릴 수 있다.

## 실제 데이터 흐름

표의 값은 ms다. 원본은 전 구간에서 유지된다. UI의 초 표시는 실제 시간을 반올림한 값이다.

| 타이머 원본 | 로컬 완료 / IndexedDB | 고정 Snapshot / FINISH의 실제 시간 | 서버 DB / 조회 | 정정 → 명시적 원복 | 확인 경로 |
|---:|---|---|---|---|---|
| 1124 | 자동 1000, IndexedDB 1000 | 1000 / 1000 | 1000, 기록 화면 0:01 | 2000 → 1000 | 실제 Chromium UI → IndexedDB → Spring → PostgreSQL → 기록 UI |
| 1500 | 자동 2000, 혼합 기록 IndexedDB 2000 | 2000 / 2000 | 2000 | 5000 → 2000 | 로컬 완료·고정 요청, 실제 IndexedDB 복원 및 독립 서버 통합 검사 |
| 59600 | 자동 60000 | 60000 / 60000 | 60000, 60초 목표 FULL | 5000 → 60000 | 로컬 완료·고정 요청 및 독립 서버 통합 검사 |
| 499 | 자동 완료 차단. 직접 2초 입력 시 2000, 정정 상태 | 자동 완료 결과 없음 | 자동 0 저장 거부 | 자동 0초 원복 차단 | 로컬 완료·원복 경계 및 서버·DB 유효성 검사 |
| 기존 자동 1124 | 기존 1124 복원 | 기존 요청 1124 / 1124 | 1124 | 같은 표시 초 확인·심박만 수정 시 1124 유지. 새 PWA에서 명시적 원복 시 1000 | 혼합 IndexedDB, 정정 초안 및 서버 통합 검사 |

실제 Chromium에서 원본 1124ms와 속도 8km/h로 자동 완료했을 때 거리는 0.002222km였다. 2초 직접 정정에서 0.004444km, 자동 원복에서 다시 0.002222km였다. 세 단계의 `corrected`는 차례로 false, true, false였다. 직접 입력 거리와 속도·경사도의 정밀도 및 거리 출처는 별도로 검증했다. 60초 목표에서 29600ms → 30000ms는 PARTIAL이었다. 통계가 최종 저장 시간을 읽고, 정정 전 종료 평가와 세션 전체 공식 시간이 보존되는지 조회했다. 자동 완료는 감사 이벤트를 만들지 않고, 이후의 명시적 변경은 기존 정책대로 남는다.

## 서버와 Flyway

- Snapshot·FINISH·기록 정정에서 자동값은 원본과 같은 밀리초 또는 유효한 정수 초 반올림값을 허용한다. 실제 시간의 양수·24시간 제한, 저장된 원본의 불변성, 건너뛴 결과의 NULL 조건을 유지했다. 부정합 자동값과 원본 변경 요청의 422를 확인했다.
- V56은 V13의 `cardio_results_check1`을 `cardio_results_completion_check`로 교체한다. 기존 행을 갱신하는 SQL은 없다. PostgreSQL 18.6의 빈 DB와 V55 합성 데이터 업그레이드에서 소수·정수 시간, 감사 이력, 저장된 종료 평가를 비교했다.
- 운영 적용 순서는 V56 및 새 서버 → 이전 버전 고정 요청 재전송 확인 → 새 PWA다. 신규 반올림 기록을 쓴 뒤 기존 서버나 V55 제약으로 되돌리면 해당 기록의 유효한 요청을 거부할 수 있다.
- **구버전 PWA 편집 제약.** 이전 HEAD에서 새 자동 기록(원본 1124, 실제 1000)을 열면 무변경 확인이나 심박만 수정하는 조작에도 `activeMs: 1124`를 만들 수 있었다. 서버에서는 이를 구버전의 명시적 원복과 구별할 수 없다. 배포 후 새 기록의 정정에는 업데이트된 PWA를 사용해야 한다. 구버전 편집 자체를 자동 차단해야 한다면 클라이언트 버전 처리 정책에 별도 결정이 필요하다.

## 검증 결과

| 항목 | 결과 |
|---|---|
| FRONT 전체 회귀, A-01~A-06 포함 | 861건 통과(828 + 33). 최초 전체 실행에서 브라우저 포트·시작 대기·모션 설정·캐시 접근 문제로 실패한 7개 스위트는 격리된 Chromium 실행 조건에서 다시 검증했다. |
| 정적 검사·프로덕션 빌드 | ESLint, TypeScript, Vite 빌드 통과. 빌드는 PostCSS의 `from` 옵션과 500kB 초과 청크 경고를 출력했다. |
| BACKEND 단위 | 427건 통과 |
| 실제 Spring·PostgreSQL 및 Flyway | 관련 통합 검사 334건 통과. 세션, 통계, 마이그레이션 포함. 원본 불변성·자동값 불일치 검사를 보강한 뒤 해당 경계 사례 5건 재통과. |
| 실제 Chromium 및 오프라인 | 프로덕션 PWA의 유산소 완료·정정·원복, 실제 IndexedDB의 기존·신규 혼합 기록, 고정 요청, ACK 유실 뒤 재전송 및 중복 처리 통과. 동기화 시나리오에서 브라우저 재시작과 서버·DB 결과도 확인했다. |
| iPhone Safari 및 설치형 PWA | 실기기 미실행 |

## 변경 파일

아래 경로는 각 저장소 루트를 기준으로 한다.

### FRONT

- 구현·마이그레이션
  - `src/components/DurationWheel.tsx`
  - `src/components/duration.ts`
  - `src/features/workout-flow/CardioFocus.tsx`
  - `src/features/workout-flow/CardioRecord.tsx`
  - `src/features/workout-flow/WorkoutSummary.tsx`
  - `src/features/workout-local/LocalWorkoutFlow.tsx`
  - `src/features/workout-local/completion-input.ts`
  - `src/features/workout-local/model.ts`
  - `src/features/workout-online/CardioTimeField.tsx`
  - `src/features/workout-online/RecordChangeHistory.tsx`
  - `src/features/workout-online/RecordCorrection.tsx`
  - `src/features/workout-online/record-changes.ts`
  - `src/features/workout-online/record-correction.ts`
- 테스트·검증 환경
  - `tests/cardio-measurement.test.mjs`
  - `tests/fixtures/check-mixed-cardio.mjs`
  - `tests/fixtures/v22-environment.mjs`
  - `tests/fixtures/verify-v22-pwa.mjs`
  - `tests/fixtures/workout-process-checks.mjs`
  - `tests/ninth-record-ui.test.mjs`
  - `tests/settings-reload.test.mjs`
  - `tests/v22-environment.test.mjs`
  - `tests/workout-feedback-ui.test.mjs`
  - `tests/workspace-boundary.test.mjs`
- 문서
  - `docs/engineering/frontend.md`
  - `docs/product/Overload_UI_Decision_Log_v0.9.md`
  - `docs/product/Overload_UI_Visual_Theme_Spec_v0.9.md`
  - `docs/product/ui-ux.md`
  - `docs/tasks/b-02-cardio-time.md`

### BACKEND

- 구현·마이그레이션
  - `src/main/java/com/overload/overload_server/workoutsession/CardioMeasurements.java`
  - `src/main/java/com/overload/overload_server/workoutsession/WorkoutRecordService.java`
  - `src/main/java/com/overload/overload_server/workoutsession/WorkoutSnapshotRequests.java`
  - `src/main/resources/db/migration/V56__allow_rounded_cardio_activity_time.sql`
- 테스트·검증 환경
  - `src/test/java/com/overload/overload_server/auth/email/EmailOtpIntegrationTests.java`
  - `src/test/java/com/overload/overload_server/catalog/CatalogIntegrationTests.java`
  - `src/test/java/com/overload/overload_server/catalog/ExerciseVideoQuotaIntegrationTests.java`
  - `src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java`
  - `src/test/java/com/overload/overload_server/persistence/JpaJdbcCompatibilityIntegrationTests.java`
  - `src/test/java/com/overload/overload_server/security/SecuritySessionIntegrationTests.java`
  - `src/test/java/com/overload/overload_server/workoutsession/CardioMeasurementsTests.java`
  - `src/test/java/com/overload/overload_server/workoutsession/WorkoutSessionIntegrationTests.java`
  - `src/test/java/com/overload/testfixture/V22BrowserEnvironment.java`
- 문서
  - `docs/api/cardio-actual-measurements.md`
  - `docs/api/workout-sessions.md`
  - `docs/database/schema.md`
  - `docs/engineering/backend.md`
