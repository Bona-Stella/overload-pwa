# WORK 07-A 테스트 인벤토리와 느린 검사

[분석 보고서](WORK07-TEST-AUDIT.md) · PWA 610361b · 서버 011cf6a

## 1. PWA 전체 66개 파일

WORK 03 최종 로그의 실행 수다. 부모·하위는 실행 수에 모두 표시하고, 시간은 최상위만 합산했다. 테스트명, 소스 위치, 파일 출력 순서와 부모 위치로 연결했다. 방식은 한 파일에서 겹칠 수 있다. 분류가 섞인 파일은 본문 F절의 세부 판단을 적용한다.

| 파일 | 주 검증 | 소스 정의 | 최상위 + 하위 | 합계 초 | 방식 | 주 분류 |
|---|---|---:|---:|---:|---|---|
| [account-withdrawal.test.mjs](../../../tests/account-withdrawal.test.mjs) | 인증·계정·세션/신원 변경 | 5 | 5 + 0 | 0.033 | JS/Mock | KEEP |
| [account.test.mjs](../../../tests/account.test.mjs) | 인증·계정·세션/신원 변경 | 25 | 34 + 0 | 0.071 | JS/Mock | KEEP |
| [app-shell.test.mjs](../../../tests/app-shell.test.mjs) | 앱 프레임·공개 진입 | 4 | 4 + 0 | 0.037 | TS · SSR · 파일/자산 | KEEP |
| [auth-preview-ui.test.mjs](../../../tests/auth-preview-ui.test.mjs) | 인증·계정·세션/신원 변경 | 4 | 4 + 0 | 0.124 | TS · SSR · 파일/자산 | KEEP |
| [auth-preview.test.mjs](../../../tests/auth-preview.test.mjs) | 인증·계정·세션/신원 변경 | 17 | 17 + 0 | 0.017 | IndexedDB · 파일/자산 | KEEP |
| [auth-ui.test.mjs](../../../tests/auth-ui.test.mjs) | 인증·계정·세션/신원 변경 | 24 | 28 + 0 | 0.405 | TS · SSR · 파일/자산 | KEEP |
| [auth.test.mjs](../../../tests/auth.test.mjs) | 인증·계정·세션/신원 변경 | 32 | 32 + 0 | 0.079 | JS/Mock | KEEP |
| [bodyweight-load.test.mjs](../../../tests/bodyweight-load.test.mjs) | 운동 입력·실제값·정밀도 | 6 | 6 + 0 | 0.014 | JS/Mock | KEEP |
| [cardio-measurement.test.mjs](../../../tests/cardio-measurement.test.mjs) | 운동 입력·실제값·정밀도 | 15 | 15 + 0 | 0.024 | JS/Mock | KEEP |
| [catalog-detail.test.mjs](../../../tests/catalog-detail.test.mjs) | 표준 운동 검색·상세·선택 | 6 | 6 + 0 | 0.044 | JS/Mock | KEEP |
| [combination-memo.test.mjs](../../../tests/combination-memo.test.mjs) | 루틴·파일·메모·전송 | 6 | 6 + 0 | 0.207 | JS/Mock | KEEP |
| [common-ui-preview.test.mjs](../../../tests/common-ui-preview.test.mjs) | 공통 조작·완료·기록 모드·등급·영상 | 5 | 5 + 0 | 251.993 | Chromium/CDP · Vite/HTTP · IndexedDB · 파일/자산 | OPTIMIZE |
| [components.test.mjs](../../../tests/components.test.mjs) | 공통 제어·포인터·키보드 | 5 | 5 + 0 | 0.032 | TS · SSR · 파일/자산 | KEEP |
| [control-foundation.test.mjs](../../../tests/control-foundation.test.mjs) | 공통 제어·포인터·키보드 | 8 | 8 + 0 | 0.005 | JS/Mock | KEEP |
| [deload-frontend.test.mjs](../../../tests/deload-frontend.test.mjs) | 디로딩 계약·화면 상태 | 7 | 7 + 0 | 0.063 | JS/Mock | KEEP |
| [dropdown-foundation.test.mjs](../../../tests/dropdown-foundation.test.mjs) | 공통 제어·포인터·키보드 | 2 | 2 + 0 | 0.001 | JS/Mock | KEEP |
| [eighth-timing.test.mjs](../../../tests/eighth-timing.test.mjs) | 휴식 알림·오디오·운동 시간 | 5 | 5 + 0 | 0.030 | JS/Mock | KEEP |
| [fifth-ui.test.mjs](../../../tests/fifth-ui.test.mjs) | 운동 입력·승인/권고·화면 상태 | 3 | 3 + 0 | 0.020 | JS/Mock | KEEP |
| [fourth-ui.test.mjs](../../../tests/fourth-ui.test.mjs) | 운동 입력·승인/권고·화면 상태 | 5 | 5 + 0 | 0.027 | JS/Mock | KEEP |
| [growth.test.mjs](../../../tests/growth.test.mjs) | 기간·성장·통계·조회 경계 | 8 | 8 + 0 | 0.039 | TS · SSR · 파일/자산 | KEEP |
| [home-achievement.test.mjs](../../../tests/home-achievement.test.mjs) | 홈·달성·검수 접근 | 4 | 4 + 0 | 0.004 | JS/Mock | KEEP |
| [home-review-access.test.mjs](../../../tests/home-review-access.test.mjs) | 홈·달성·검수 접근 | 5 | 5 + 0 | 0.117 | Vite/HTTP | KEEP |
| [home.test.mjs](../../../tests/home.test.mjs) | 홈·달성·검수 접근 | 12 | 12 + 0 | 0.053 | TS · SSR · 파일/자산 | KEEP |
| [id.test.mjs](../../../tests/id.test.mjs) | 운동 입력·실제값·정밀도 | 2 | 2 + 0 | 0.004 | JS/Mock | KEEP |
| [identity-link-recovery.test.mjs](../../../tests/identity-link-recovery.test.mjs) | 인증·계정·세션/신원 변경 | 14 | 22 + 0 | 0.256 | JS/Mock | KEEP |
| [identity-management.test.mjs](../../../tests/identity-management.test.mjs) | 인증·계정·세션/신원 변경 | 24 | 36 + 0 | 0.069 | JS/Mock | KEEP |
| [ninth-record-ui.test.mjs](../../../tests/ninth-record-ui.test.mjs) | 운동 기록·통계 표시·정정·검색 | 21 | 21 + 0 | 0.121 | TS · SSR · 파일/자산 | KEEP |
| [preset-review.test.mjs](../../../tests/preset-review.test.mjs) | 프리셋·운동 조작·스크롤·등급 | 7 | 7 + 0 | 129.679 | Chromium/CDP · Vite/HTTP · IndexedDB · 파일/자산 | OPTIMIZE |
| [pwa-offline.test.mjs](../../../tests/pwa-offline.test.mjs) | 버전·워커·오프라인 보호 | 25 | 25 + 0 | 0.062 | IndexedDB · 파일/자산 | KEEP |
| [pwa-version.test.mjs](../../../tests/pwa-version.test.mjs) | 버전·워커·오프라인 보호 | 2 | 2 + 0 | 0.036 | JS/Mock | KEEP |
| [read-deadline.test.mjs](../../../tests/read-deadline.test.mjs) | 화면 조회·전환·입력 보존 | 2 | 2 + 0 | 0.014 | JS/Mock | KEEP |
| [recent-workout-input.test.mjs](../../../tests/recent-workout-input.test.mjs) | 화면 조회·전환·입력 보존 | 2 | 1 + 80 | 3.286 | Chromium/CDP · Vite/HTTP | OPTIMIZE |
| [record-data.test.mjs](../../../tests/record-data.test.mjs) | 운동 기록·통계 표시·정정·검색 | 3 | 3 + 0 | 0.008 | JS/Mock | KEEP |
| [record-detail-cache.test.mjs](../../../tests/record-detail-cache.test.mjs) | 기록 상세 조회 캐시·정정 | 2 | 1 + 49 | 2.327 | Chromium/CDP · Vite/HTTP | OPTIMIZE |
| [record-quality.test.mjs](../../../tests/record-quality.test.mjs) | 운동 기록·통계 표시·정정·검색 | 7 | 1 + 6 | 26.479 | Chromium/CDP · Vite/HTTP · IndexedDB · 파일/자산 | OPTIMIZE |
| [record-ui.test.mjs](../../../tests/record-ui.test.mjs) | 운동 기록·통계 표시·정정·검색 | 12 | 12 + 0 | 0.052 | TS · SSR · 파일/자산 | KEEP |
| [repeat-pointer.test.mjs](../../../tests/repeat-pointer.test.mjs) | 공통 제어·포인터·키보드 | 2 | 2 + 0 | 0.002 | JS/Mock | KEEP |
| [reps.test.mjs](../../../tests/reps.test.mjs) | 운동 입력·실제값·정밀도 | 3 | 3 + 0 | 0.001 | JS/Mock | KEEP |
| [rest-alerts.test.mjs](../../../tests/rest-alerts.test.mjs) | 휴식 알림·오디오·운동 시간 | 2 | 2 + 0 | 0.002 | JS/Mock | KEEP |
| [rest-audio.test.mjs](../../../tests/rest-audio.test.mjs) | 휴식 알림·오디오·운동 시간 | 2 | 2 + 0 | 1.208 | JS/Mock | KEEP |
| [review-workout-lock.test.mjs](../../../tests/review-workout-lock.test.mjs) | 검수 편집 잠금 | 3 | 3 + 0 | 0.002 | JS/Mock | KEEP |
| [routine-contract.test.mjs](../../../tests/routine-contract.test.mjs) | 루틴·파일·메모·전송 | 11 | 11 + 0 | 0.019 | JS/Mock | KEEP |
| [routine-file.test.mjs](../../../tests/routine-file.test.mjs) | 루틴·파일·메모·전송 | 4 | 4 + 0 | 0.082 | JS/Mock | KEEP |
| [routine-transport.test.mjs](../../../tests/routine-transport.test.mjs) | 루틴·파일·메모·전송 | 1 | 1 + 0 | 0.022 | JS/Mock | KEEP |
| [routine-ui.test.mjs](../../../tests/routine-ui.test.mjs) | 루틴·파일·메모·전송 | 5 | 5 + 0 | 61.851 | Chromium/CDP · Vite/HTTP · 파일/자산 | OPTIMIZE |
| [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs) | 재로드·업데이트·다중 창·디로딩 | 18 | 11 + 7 | 186.368 | Chromium/CDP · Vite/HTTP · IndexedDB · 파일/자산 | OPTIMIZE |
| [seventh-ui-data.test.mjs](../../../tests/seventh-ui-data.test.mjs) | 기간·성장·통계·조회 경계 | 1 | 1 + 0 | 0.020 | JS/Mock | KEEP |
| [sixth-ui-data.test.mjs](../../../tests/sixth-ui-data.test.mjs) | 기간·성장·통계·조회 경계 | 5 | 5 + 0 | 0.028 | JS/Mock | KEEP |
| [standard-catalog.test.mjs](../../../tests/standard-catalog.test.mjs) | 표준 운동 검색·상세·선택 | 11 | 11 + 0 | 0.035 | JS/Mock | KEEP |
| [statistics-periods.test.mjs](../../../tests/statistics-periods.test.mjs) | 기간·성장·통계·조회 경계 | 14 | 15 + 0 | 0.156 | TS · SSR · 파일/자산 | KEEP |
| [statistics-transport.test.mjs](../../../tests/statistics-transport.test.mjs) | 기간·성장·통계·조회 경계 | 19 | 21 + 0 | 0.122 | JS/Mock | KEEP |
| [statistics.test.mjs](../../../tests/statistics.test.mjs) | 기간·성장·통계·조회 경계 | 29 | 31 + 0 | 0.309 | TS · SSR · 파일/자산 | KEEP |
| [third-ui.test.mjs](../../../tests/third-ui.test.mjs) | 운동 입력·승인/권고·화면 상태 | 3 | 3 + 0 | 0.010 | JS/Mock | KEEP |
| [v22-environment.test.mjs](../../../tests/v22-environment.test.mjs) | 일회용 환경·로컬 장애 대역 | 7 | 7 + 0 | 0.314 | Vite/HTTP | KEEP |
| [v22-pwa-proxy.test.mjs](../../../tests/v22-pwa-proxy.test.mjs) | 일회용 환경·로컬 장애 대역 | 2 | 2 + 0 | 0.050 | Vite/HTTP | KEEP |
| [weight.test.mjs](../../../tests/weight.test.mjs) | 운동 입력·실제값·정밀도 | 4 | 4 + 0 | 0.002 | JS/Mock | KEEP |
| [workout-feedback-ui.test.mjs](../../../tests/workout-feedback-ui.test.mjs) | 운동 진행·조작·보호·타이머 | 17 | 1 + 16 | 61.165 | Chromium/CDP · Vite/HTTP · IndexedDB · 파일/자산 | OPTIMIZE |
| [workout-finish.test.mjs](../../../tests/workout-finish.test.mjs) | 운동 진행·세션/인계·저장·복구 | 40 | 40 + 0 | 0.188 | JS/Mock | KEEP |
| [workout-flow-api.test.mjs](../../../tests/workout-flow-api.test.mjs) | 운동 진행·세션/인계·저장·복구 | 17 | 17 + 0 | 0.046 | JS/Mock | KEEP |
| [workout-local.test.mjs](../../../tests/workout-local.test.mjs) | 운동 진행·세션/인계·저장·복구 | 46 | 46 + 0 | 0.087 | IndexedDB · 파일/자산 | KEEP |
| [workout-online-ui.test.mjs](../../../tests/workout-online-ui.test.mjs) | 운동 진행·세션/인계·저장·복구 | 27 | 27 + 0 | 0.342 | TS · SSR · 파일/자산 | KEEP |
| [workout-online.test.mjs](../../../tests/workout-online.test.mjs) | 운동 진행·세션/인계·저장·복구 | 61 | 57 + 14 | 1.636 | IndexedDB | KEEP |
| [workout-review.test.mjs](../../../tests/workout-review.test.mjs) | 운동 진행·세션/인계·저장·복구 | 7 | 7 + 0 | 0.008 | JS/Mock | KEEP |
| [workout-sync.test.mjs](../../../tests/workout-sync.test.mjs) | 운동 진행·세션/인계·저장·복구 | 34 | 34 + 0 | 0.102 | JS/Mock | KEEP |
| [workout-tab-refresh.test.mjs](../../../tests/workout-tab-refresh.test.mjs) | 화면 조회·전환·입력 보존 | 9 | 8 + 177 | 40.876 | Chromium/CDP · Vite/HTTP | OPTIMIZE |
| [workspace-boundary.test.mjs](../../../tests/workspace-boundary.test.mjs) | 운동 작업 공간·계정/모드 경계 | 7 | 2 + 5 | 15.196 | Chromium/CDP · Vite/HTTP · IndexedDB · 파일/자산 | OPTIMIZE |

## 2. 서버 전체 95개 테스트 클래스

정의는 소스 어노테이션이고, 실행 수는 JUnit XML 결과다. 클래스가 비-PostgreSQL과 PostgreSQL에 모두 있으면 두 범위에 각각 표시한다. KEEP 이외 후보는 본문 F절에서 지목한 메서드·준비 단계에 적용한다.

| 파일 | 주 검증 | 환경 | 정의(파라미터) | 기본 · PostgreSQL | 소스 초기화 단서 | 후보 |
|---|---|---|---:|---:|---|---|
| [OverloadServerApplicationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/OverloadServerApplicationTests.java) | 애플리케이션 기동 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · ActiveProfiles · SpringBootTest · Container · DynamicPropertySource | KEEP |
| [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java) | 계정 가입·보호 | PostgreSQL | 9 (1) | — · 14 | Testcontainers · Container · BeforeEach · AfterEach | OPTIMIZE |
| [AccountProvisioningServiceTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningServiceTests.java) | 계정 가입·보호 | JVM | 4 (0) | 4 · — | — | KEEP |
| [VerifiedIdentityTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/VerifiedIdentityTests.java) | 계정 가입·보호 | JVM | 3 (0) | 3 · — | — | KEEP |
| [AppVersionControllerTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/appversion/AppVersionControllerTests.java) | 업데이트 HTTP | Spring MVC slice | 3 (0) | 3 · — | WebMvcTest | KEEP |
| [EmailOtpIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/EmailOtpIntegrationTests.java) | 이메일 OTP·재인증·암호화 | PostgreSQL | 32 (1) | — · 34 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [EmailProtectionTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/EmailProtectionTests.java) | 이메일 OTP·재인증·암호화 | JVM | 3 (0) | 3 · — | — | KEEP |
| [EmailReauthenticationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/EmailReauthenticationIntegrationTests.java) | 이메일 OTP·재인증·암호화 | PostgreSQL | 30 (7) | — · 46 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [OtpClientAddressTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/OtpClientAddressTests.java) | 이메일 OTP·재인증·암호화 | JVM | 1 (0) | 1 · — | — | KEEP |
| [OtpCryptoTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/OtpCryptoTests.java) | 이메일 OTP·재인증·암호화 | JVM | 4 (0) | 4 · — | — | KEEP |
| [ResendOtpEmailSenderTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/ResendOtpEmailSenderTests.java) | 이메일 OTP·재인증·암호화 | JVM | 5 (3) | 22 · — | — | KEEP |
| [CommonReauthenticationEmailIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/CommonReauthenticationEmailIntegrationTests.java) | Google/연락처 OAuth와 계정 보호 | PostgreSQL | 23 (5) | — · 37 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [EmailIdentityIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/EmailIdentityIntegrationTests.java) | Google/연락처 OAuth와 계정 보호 | PostgreSQL | 24 (6) | — · 33 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [GoogleAuthenticationTimeTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleAuthenticationTimeTests.java) | Google/연락처 OAuth와 계정 보호 | JVM | 3 (0) | 3 · — | — | KEEP |
| [GoogleClientConfigurationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleClientConfigurationTests.java) | Google/연락처 OAuth와 계정 보호 | JVM | 5 (0) | 5 · — | — | KEEP |
| GoogleContactFrontendIntegrationTests.java (`../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleContactFrontendIntegrationTests.java`, 당시 파일·Git 이력) | Google/연락처 OAuth와 계정 보호 | PostgreSQL | 3 (1) | — · 8 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [GoogleFrontendReturnTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleFrontendReturnTests.java) | Google/연락처 OAuth와 계정 보호 | JVM | 8 (3) | 35 · — | — | KEEP |
| [GoogleIdentityIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleIdentityIntegrationTests.java) | Google/연락처 OAuth와 계정 보호 | PostgreSQL | 31 (11) | — · 64 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [GoogleLinkFrontendIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleLinkFrontendIntegrationTests.java) | Google/연락처 OAuth와 계정 보호 | PostgreSQL | 6 (1) | — · 11 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [GoogleLinkFrontendReturnTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleLinkFrontendReturnTests.java) | Google/연락처 OAuth와 계정 보호 | JVM | 5 (2) | 21 · — | — | KEEP |
| [GoogleOidcIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleOidcIntegrationTests.java) | Google/연락처 OAuth와 계정 보호 | PostgreSQL | 23 (1) | — · 41 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [GoogleReauthenticationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleReauthenticationIntegrationTests.java) | Google/연락처 OAuth와 계정 보호 | PostgreSQL | 26 (7) | — · 64 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [CatalogIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/CatalogIntegrationTests.java) | 카탈로그·영상·부하 | PostgreSQL | 32 (3) | — · 35 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [CatalogLoadIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/CatalogLoadIntegrationTests.java) | 카탈로그·영상·부하 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | INVESTIGATE |
| [ExerciseAliasTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/ExerciseAliasTests.java) | 카탈로그·영상·부하 | JVM | 2 (1) | 6 · — | — | KEEP |
| [ExerciseDbV1Tests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/ExerciseDbV1Tests.java) | 카탈로그·영상·부하 | JVM | 3 (0) | 3 · — | — | KEEP |
| [ExerciseDemoVideoTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/ExerciseDemoVideoTests.java) | 카탈로그·영상·부하 | JVM | 10 (1) | 16 · — | BeforeEach | KEEP |
| [ExerciseMuscleTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/ExerciseMuscleTests.java) | 카탈로그·영상·부하 | JVM | 1 (0) | 1 · — | — | KEEP |
| [ExerciseVideoQuotaIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/ExerciseVideoQuotaIntegrationTests.java) | 카탈로그·영상·부하 | PostgreSQL | 5 (1) | — · 7 | Testcontainers · Container · BeforeAll · BeforeEach | KEEP |
| [ExactFractionTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/completion/ExactFractionTests.java) | 달성 산식 | JVM | 3 (0) | 3 · — | — | KEEP |
| [InitialPlanCompletionTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/completion/InitialPlanCompletionTests.java) | 달성 산식 | JVM | 14 (1) | 15 · — | — | KEEP |
| [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 30 (0) | — · 30 | Testcontainers · Container | OPTIMIZE |
| [V10MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V10MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 3 (2) | — · 5 | Testcontainers · Container | OPTIMIZE |
| [V11MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V11MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 2 (0) | — · 2 | Testcontainers · Container | KEEP |
| [V12MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V12MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V13MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V13MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V14MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V14MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V15MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V15MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V16MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V16MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V17MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V17MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 2 (0) | — · 2 | Testcontainers · Container · BeforeEach | KEEP |
| [V18MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V18MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 2 (0) | — · 2 | Testcontainers · Container · BeforeEach | KEEP |
| [V19MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V19MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V20MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V20MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V21MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V21MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V22MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V22MigrationIntegrationTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [V9MigrationCompatibilityTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V9MigrationCompatibilityTests.java) | Flyway 이관·제약·체크섬 | PostgreSQL | 1 (0) | — · 1 | Testcontainers · Container | KEEP |
| [DeloadAnalysisIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadAnalysisIntegrationTests.java) | 디로딩 기간·실행·분석 | PostgreSQL | 13 (0) | — · 13 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [DeloadAnalysisQueryIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadAnalysisQueryIntegrationTests.java) | 디로딩 기간·실행·분석 | PostgreSQL | 19 (0) | — · 19 | Testcontainers · Container · BeforeAll · AfterAll · BeforeEach · AfterEach | KEEP |
| [DeloadAnalysisQueryTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadAnalysisQueryTests.java) | 디로딩 기간·실행·분석 | JVM | 7 (1) | 9 · — | — | KEEP |
| [DeloadAnalysisTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadAnalysisTests.java) | 디로딩 기간·실행·분석 | JVM | 5 (1) | 15 · — | — | KEEP |
| [DeloadCandidateCalculatorTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadCandidateCalculatorTests.java) | 디로딩 기간·실행·분석 | JVM | 21 (1) | 27 · — | — | KEEP |
| [DeloadHistoricalRecalculationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadHistoricalRecalculationIntegrationTests.java) | 디로딩 기간·실행·분석 | PostgreSQL | 16 (0) | — · 16 | Testcontainers · Container · BeforeAll · AfterAll · BeforeEach · AfterEach | KEEP |
| [DeloadPeriodIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPeriodIntegrationTests.java) | 디로딩 기간·실행·분석 | PostgreSQL | 43 (1) | — · 48 | Testcontainers · Container · BeforeAll · AfterAll · BeforeEach · AfterEach | KEEP |
| [DeloadPeriodLifecycleTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPeriodLifecycleTests.java) | 디로딩 기간·실행·분석 | JVM | 1 (1) | 2 · — | — | KEEP |
| [DeloadPeriodRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPeriodRequestsTests.java) | 디로딩 기간·실행·분석 | JVM | 4 (0) | 4 · — | — | KEEP |
| [DeloadPlanGeneratorTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPlanGeneratorTests.java) | 디로딩 기간·실행·분석 | JVM | 17 (0) | 17 · — | — | KEEP |
| [DeloadSessionIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadSessionIntegrationTests.java) | 디로딩 기간·실행·분석 | PostgreSQL | 32 (0) | — · 32 | Testcontainers · Container · BeforeAll · AfterAll · BeforeEach · AfterEach | KEEP |
| [DeloadWeeklyCandidatesIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadWeeklyCandidatesIntegrationTests.java) | 디로딩 기간·실행·분석 | PostgreSQL | 10 (0) | — · 10 | Testcontainers · Container · BeforeAll · AfterAll · BeforeEach | KEEP |
| [DeloadWeeklyFinalizationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadWeeklyFinalizationIntegrationTests.java) | 디로딩 기간·실행·분석 | PostgreSQL | 23 (0) | — · 23 | Testcontainers · Container · BeforeAll · AfterAll · BeforeEach · AfterEach | KEEP |
| [DeloadWeeklyPolicyTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadWeeklyPolicyTests.java) | 디로딩 기간·실행·분석 | JVM | 10 (2) | 18 · — | — | KEEP |
| [HealthControllerTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/health/HealthControllerTests.java) | 헬스 HTTP | Spring MVC slice | 2 (0) | 2 · — | WebMvcTest | KEEP |
| [RequestIdFilterTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/http/RequestIdFilterTests.java) | 격리 통합 | JVM | 10 (0) | 10 · — | BeforeEach · AfterEach | KEEP |
| [JpaJdbcCompatibilityIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/persistence/JpaJdbcCompatibilityIntegrationTests.java) | JPA/JDBC 무결성 | PostgreSQL | 15 (2) | — · 17 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | REWRITE |
| [TransactionExecutionTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/persistence/TransactionExecutionTests.java) | JPA/JDBC 무결성 | JVM | 8 (0) | 8 · — | — | KEEP |
| [RoutineRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/routine/RoutineRequestsTests.java) | 루틴·일정 | JVM | 7 (2) | 68 · — | — | KEEP |
| [WeeklyRotationWeeksTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/routine/WeeklyRotationWeeksTests.java) | 루틴·일정 | JVM | 2 (0) | 2 · — | — | KEEP |
| [WeeklyScheduleRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/routine/WeeklyScheduleRequestsTests.java) | 루틴·일정 | JVM | 4 (0) | 4 · — | — | KEEP |
| [SecuritySessionIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/security/SecuritySessionIntegrationTests.java) | 인증·세션·권한 | PostgreSQL | 15 (0) | — · 15 | Testcontainers · Container · BeforeAll · BeforeEach · AfterAll · AfterEach | OPTIMIZE |
| [SessionPolicyTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/security/SessionPolicyTests.java) | 인증·세션·권한 | JVM | 3 (0) | 3 · — | — | KEEP |
| [DailyTrainingReviewJobTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/DailyTrainingReviewJobTests.java) | 기록·통계·검색 | JVM | 1 (0) | 1 · — | — | KEEP |
| [DailyTrainingReviewTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/DailyTrainingReviewTests.java) | 기록·통계·검색 | JVM | 2 (0) | 2 · — | — | KEEP |
| [GrowthQueryTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/GrowthQueryTests.java) | 기록·통계·검색 | JVM | 3 (0) | 3 · — | — | KEEP |
| [PlanningCalculatorTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/PlanningCalculatorTests.java) | 기록·통계·검색 | JVM | 12 (0) | 12 · — | — | KEEP |
| [StatisticsCalculatorTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/StatisticsCalculatorTests.java) | 기록·통계·검색 | JVM | 7 (0) | 7 · — | — | KEEP |
| [StatisticsIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/StatisticsIntegrationTests.java) | 기록·통계·검색 | PostgreSQL | 39 (1) | — · 40 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | INVESTIGATE |
| [CombinationMemoRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workout/CombinationMemoRequestsTests.java) | 운동 읽기/쓰기·루틴 | JVM | 3 (0) | 3 · — | — | KEEP |
| [RoutineIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workout/RoutineIntegrationTests.java) | 운동 읽기/쓰기·루틴 | PostgreSQL | 35 (3) | — · 43 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | INVESTIGATE |
| [WorkoutReadIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workout/WorkoutReadIntegrationTests.java) | 운동 읽기/쓰기·루틴 | PostgreSQL | 14 (7) | — · 18 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | REWRITE |
| [WorkoutWriteIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workout/WorkoutWriteIntegrationTests.java) | 운동 읽기/쓰기·루틴 | PostgreSQL | 18 (2) | — · 60 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [WorkoutWriteRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workout/WorkoutWriteRequestsTests.java) | 운동 읽기/쓰기·루틴 | JVM | 3 (0) | 3 · — | — | KEEP |
| [BaselineTrainingPlanTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingPlanTests.java) | 세션·기록·계정/세대·동시성 | 혼합 | 4 (0) | 3 · 1 | BeforeAll | KEEP |
| [BodyweightLoadRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BodyweightLoadRequestsTests.java) | 세션·기록·계정/세대·동시성 | JVM | 4 (2) | 18 · — | — | KEEP |
| [CardioMeasurementsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/CardioMeasurementsTests.java) | 세션·기록·계정/세대·동시성 | JVM | 5 (0) | 5 · — | — | KEEP |
| [ClosedRecordQueryTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/ClosedRecordQueryTests.java) | 세션·기록·계정/세대·동시성 | JVM | 3 (0) | 3 · — | — | KEEP |
| [DeloadSessionDomainTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/DeloadSessionDomainTests.java) | 세션·기록·계정/세대·동시성 | JVM | 3 (0) | 3 · — | — | KEEP |
| [WorkoutAssessmentHistoryIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutAssessmentHistoryIntegrationTests.java) | 세션·기록·계정/세대·동시성 | PostgreSQL | 6 (0) | — · 6 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | KEEP |
| [WorkoutAssessmentTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutAssessmentTests.java) | 세션·기록·계정/세대·동시성 | JVM | 10 (3) | 27 · — | — | KEEP |
| [WorkoutRecordRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutRecordRequestsTests.java) | 세션·기록·계정/세대·동시성 | JVM | 3 (1) | 8 · — | — | KEEP |
| [WorkoutSessionIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutSessionIntegrationTests.java) | 세션·기록·계정/세대·동시성 | PostgreSQL | 142 (23) | — · 200 | Testcontainers · Container · BeforeAll · BeforeEach · AfterEach · AfterAll | OPTIMIZE |
| [WorkoutSessionRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutSessionRequestsTests.java) | 세션·기록·계정/세대·동시성 | JVM | 4 (0) | 4 · — | — | KEEP |
| [WorkoutSnapshotRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutSnapshotRequestsTests.java) | 세션·기록·계정/세대·동시성 | JVM | 7 (2) | 17 · — | — | KEEP |
| [ApprovedCatalogNormalizationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/testfixture/ApprovedCatalogNormalizationIntegrationTests.java) | 격리 환경·HTTP 경계 | PostgreSQL | 1 (0) | — · 1 | — | REWRITE |
| [RequestIdHttpTests.java](../../../../overload-server/src/test/java/com/overload/testfixture/RequestIdHttpTests.java) | 격리 환경·HTTP 경계 | PostgreSQL | 7 (0) | — · 7 | Testcontainers · SpringBootTest · Container · DynamicPropertySource · BeforeEach · AfterEach | REWRITE |
| [V22BrowserControlTests.java](../../../../overload-server/src/test/java/com/overload/testfixture/V22BrowserControlTests.java) | 격리 환경·HTTP 경계 | JVM | 4 (0) | 4 · — | — | KEEP |
| [V22BrowserEnvironmentIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/testfixture/V22BrowserEnvironmentIntegrationTests.java) | 격리 환경·HTTP 경계 | PostgreSQL | 2 (0) | — · 2 | — | REWRITE |

### 비테스트 Java 파일 32개

JUnit 케이스를 정의하지 않는 fixture·대역·런처·데이터 생성 도구다.

[BaselineAccountFixture.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/BaselineAccountFixture.java) · [DeveloperReviewLoginFixture.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/DeveloperReviewLoginFixture.java) · [BaselineCatalogFixture.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/BaselineCatalogFixture.java) · [ExerciseDbIntakeCommand.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/ExerciseDbIntakeCommand.java) · [DeloadScenarioClock.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadScenarioClock.java) · [BaselineScheduleFixture.java](../../../../overload-server/src/test/java/com/overload/overload_server/routine/BaselineScheduleFixture.java) · [BaselineStatisticsFixture.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/BaselineStatisticsFixture.java) · [BaselineCatalogDevApply.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineCatalogDevApply.java) · [BaselineDeveloperReview.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineDeveloperReview.java) · [BaselineTrainingCommand.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingCommand.java) · [BaselineTrainingPlan.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingPlan.java) · [BaselineTrainingReplay.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingReplay.java) · [ApprovedCatalogReviewSeed.java](../../../../overload-server/src/test/java/com/overload/testfixture/ApprovedCatalogReviewSeed.java) · [BrowserOtpFixture.java](../../../../overload-server/src/test/java/com/overload/testfixture/BrowserOtpFixture.java) · [CatalogFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/CatalogFixtures.java) · [CommonReviewEnvironment.java](../../../../overload-server/src/test/java/com/overload/testfixture/CommonReviewEnvironment.java) · [CommonReviewScenarios.java](../../../../overload-server/src/test/java/com/overload/testfixture/CommonReviewScenarios.java) · [EmailIdentityFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/EmailIdentityFixtures.java) · [EmailOtpFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/EmailOtpFixtures.java) · [GoogleOidcFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/GoogleOidcFixtures.java) · [GoogleReauthenticationFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/GoogleReauthenticationFixtures.java) · [HistoricalWorkoutFacts.java](../../../../overload-server/src/test/java/com/overload/testfixture/HistoricalWorkoutFacts.java) · [HomeReviewEnvironment.java](../../../../overload-server/src/test/java/com/overload/testfixture/HomeReviewEnvironment.java) · [HomeReviewResumeEnvironment.java](../../../../overload-server/src/test/java/com/overload/testfixture/HomeReviewResumeEnvironment.java) · [JpaCompatibilityFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/JpaCompatibilityFixtures.java) · [MixedPersistenceAssertions.java](../../../../overload-server/src/test/java/com/overload/testfixture/MixedPersistenceAssertions.java) · [ReauthenticationFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/ReauthenticationFixtures.java) · [SecurityFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/SecurityFixtures.java) · [V22BrowserControl.java](../../../../overload-server/src/test/java/com/overload/testfixture/V22BrowserControl.java) · [V22BrowserEnvironment.java](../../../../overload-server/src/test/java/com/overload/testfixture/V22BrowserEnvironment.java) · [WeeklyPresetFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/WeeklyPresetFixtures.java) · [WorkoutReadFixtures.java](../../../../overload-server/src/test/java/com/overload/testfixture/WorkoutReadFixtures.java)

## 3. PWA 느린 파일 20개

최상위 시간 합계 순이다. 파일 프로세스 시작·종료 및 모듈 로딩은 로그에서 별도 계측되지 않았다. 비용 열은 코드에서 확인한 후보이며 항목별 비용 배분을 뜻하지 않는다.

| 순위 | 파일 | 합계 초 | 실행 건수 | 목적 | 비용 단서 | 개선 후보 | 위험 |
|---:|---|---:|---:|---|---|---|---|
| 1 | [common-ui-preview.test.mjs](../../../tests/common-ui-preview.test.mjs) | 251.993 | 5 | 공통 조작·완료·기록 모드·등급·영상 | Vite·Chromium·모달/토스트·상태 대기 | 공유하는 계정 등급 표시 확인을 합치고 실제 조작 유지 | 중간 |
| 2 | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs) | 186.368 | 18 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 3 | [preset-review.test.mjs](../../../tests/preset-review.test.mjs) | 129.679 | 7 | 프리셋·운동 조작·스크롤·등급 | Chromium·레이아웃 전이·스크롤 확인 최대 12초 | 스크롤 전용 검사에서 너비·포커스 보존과 클램프를 검증 | 높음 |
| 4 | [routine-ui.test.mjs](../../../tests/routine-ui.test.mjs) | 61.851 | 5 | 루틴·파일·메모·전송 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 5 | [workout-feedback-ui.test.mjs](../../../tests/workout-feedback-ui.test.mjs) | 61.165 | 17 | 운동 진행·조작·보호·타이머 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 6 | [workout-tab-refresh.test.mjs](../../../tests/workout-tab-refresh.test.mjs) | 40.876 | 185 | 화면 조회·전환·입력 보존 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 7 | [record-quality.test.mjs](../../../tests/record-quality.test.mjs) | 26.479 | 7 | 운동 기록·통계 표시·정정·검색 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 8 | [workspace-boundary.test.mjs](../../../tests/workspace-boundary.test.mjs) | 15.196 | 7 | 운동 작업 공간·계정/모드 경계 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 9 | [recent-workout-input.test.mjs](../../../tests/recent-workout-input.test.mjs) | 3.286 | 81 | 화면 조회·전환·입력 보존 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 10 | [record-detail-cache.test.mjs](../../../tests/record-detail-cache.test.mjs) | 2.327 | 50 | 기록 상세 조회 캐시·정정 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 11 | [workout-online.test.mjs](../../../tests/workout-online.test.mjs) | 1.636 | 71 | 운동 진행·세션/인계·저장·복구 | JS 검사·Mock I/O | 현행 경계를 유지하고 사전 준비만 계측 | 낮음 |
| 12 | [rest-audio.test.mjs](../../../tests/rest-audio.test.mjs) | 1.208 | 2 | 휴식 알림·오디오·운동 시간 | 오디오 준비 제한 대기 | 순수 제한 시간에만 제어 시계 검토 | 중간 |
| 13 | [auth-ui.test.mjs](../../../tests/auth-ui.test.mjs) | 0.405 | 28 | 인증·계정·세션/신원 변경 | TS 로드·SSR | 파일 간 동일 컴파일 재사용 가능성 확인 | 낮음 |
| 14 | [workout-online-ui.test.mjs](../../../tests/workout-online-ui.test.mjs) | 0.342 | 27 | 운동 진행·세션/인계·저장·복구 | TS 로드·SSR | 파일 간 동일 컴파일 재사용 가능성 확인 | 낮음 |
| 15 | [v22-environment.test.mjs](../../../tests/v22-environment.test.mjs) | 0.314 | 7 | 일회용 환경·로컬 장애 대역 | JS 검사·Mock I/O | 현행 경계를 유지하고 사전 준비만 계측 | 낮음 |
| 16 | [statistics.test.mjs](../../../tests/statistics.test.mjs) | 0.309 | 31 | 기간·성장·통계·조회 경계 | TS 로드·SSR | 파일 간 동일 컴파일 재사용 가능성 확인 | 낮음 |
| 17 | [identity-link-recovery.test.mjs](../../../tests/identity-link-recovery.test.mjs) | 0.256 | 22 | 인증·계정·세션/신원 변경 | JS 검사·Mock I/O | 현행 경계를 유지하고 사전 준비만 계측 | 낮음 |
| 18 | [combination-memo.test.mjs](../../../tests/combination-memo.test.mjs) | 0.207 | 6 | 루틴·파일·메모·전송 | JS 검사·Mock I/O | 현행 경계를 유지하고 사전 준비만 계측 | 낮음 |
| 19 | [workout-finish.test.mjs](../../../tests/workout-finish.test.mjs) | 0.188 | 40 | 운동 진행·세션/인계·저장·복구 | JS 검사·Mock I/O | 현행 경계를 유지하고 사전 준비만 계측 | 낮음 |
| 20 | [statistics-periods.test.mjs](../../../tests/statistics-periods.test.mjs) | 0.156 | 15 | 기간·성장·통계·조회 경계 | TS 로드·SSR | 파일 간 동일 컴파일 재사용 가능성 확인 | 낮음 |

상위 5·10·20개는 최상위 합계 786.082초의 87.9% · 99.1% · 99.8%다. 총 경과 시간은 432.103초다.

## 4. PWA 느린 개별 테스트 30개

각 항목은 1회 실행했다. 하위는 상위 테스트 시간에 포함된다. 동적으로 이름을 붙인 하위 테스트는 필요한 경우 부모 선언에 연결했다.

| 순위 | 검사 | 소스 | 초 | 경계 | 비용 단서 | 개선 후보 | 위험 |
|---:|---|---|---:|---|---|---|---|
| 1 | independent common UI preview renders reusable controls and handles interaction | [common-ui-preview.test.mjs](../../../tests/common-ui-preview.test.mjs#L26) | 213.317 | 공통 조작·완료·기록 모드·등급·영상 | Vite·Chromium·모달/토스트·상태 대기 | 공유하는 계정 등급 표시 확인을 합치고 실제 조작 유지 | 중간 |
| 2 | isolated HOME, ROUTINE, SETTINGS, CATALOG and WORKOUT previews support their workflows | [preset-review.test.mjs](../../../tests/preset-review.test.mjs#L18) | 92.643 | 프리셋·운동 조작·스크롤·등급 | Chromium·레이아웃 전이·스크롤 확인 최대 12초 | 스크롤 전용 검사에서 너비·포커스 보존과 클램프를 검증 | 높음 |
| 3 | workout feedback keeps manual rest silent through queued writes and fits actual title widths | [workout-feedback-ui.test.mjs](../../../tests/workout-feedback-ui.test.mjs#L11) | 61.165 | 운동 진행·조작·보호·타이머 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 4 | Deload detail restores history and renders the server decisions at desktop and mobile widths | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L56) | 59.623 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 5 | routine UI preserves individual edits and supports weekly views, compact cards, independent filters and atomic schedule editing | [routine-ui.test.mjs](../../../tests/routine-ui.test.mjs#L51) | 51.027 | 루틴·파일·메모·전송 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 6 | update, deload and authentication previews use isolated service UI | [common-ui-preview.test.mjs](../../../tests/common-ui-preview.test.mjs#L28) | 29.263 | 공통 조작·완료·기록 모드·등급·영상 | Vite·Chromium·모달/토스트·상태 대기 | 공유하는 계정 등급 표시 확인을 합치고 실제 조작 유지 | 중간 |
| 7 | A-06 settings reload on the production shell in isolated Chromium | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L47) | 27.646 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 8 | record wireframe quality: navigation, complete isolated preview, responsive layout | [record-quality.test.mjs](../../../tests/record-quality.test.mjs#L18) | 26.479 | 운동 기록·통계 표시·정정·검색 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 9 | PWA app update switches a verified worker once and preserves mandatory blocking | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L48) | 24.189 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 10 | PWA recovery entry loads the new shell and safely replaces the old controller in the same profile | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L52) | 18.456 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 11 | T07–T08 · expiry, invalid and unavailable storage, ordinary navigation and a canceled reload (하위) | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L2982) | 16.107 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 12 | PWA applies an optional release without a manual reload | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L49) | 15.819 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 13 | real React reconciliation respects workout, settings, account, generation and late-response boundaries | [workspace-boundary.test.mjs](../../../tests/workspace-boundary.test.mjs#L10) | 14.154 | 운동 작업 공간·계정/모드 경계 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 14 | F-56 rest display, settings preview and alert playback | [preset-review.test.mjs](../../../tests/preset-review.test.mjs#L21) | 12.105 | 프리셋·운동 조작·스크롤·등급 | Chromium·레이아웃 전이·스크롤 확인 최대 12초 | 스크롤 전용 검사에서 너비·포커스 보존과 클램프를 검증 | 높음 |
| 15 | workout preview retains session transitions from START through summary | [preset-review.test.mjs](../../../tests/preset-review.test.mjs#L23) | 11.023 | 프리셋·운동 조작·스크롤·등급 | Chromium·레이아웃 전이·스크롤 확인 최대 12초 | 스크롤 전용 검사에서 너비·포커스 보존과 클램프를 검증 | 높음 |
| 16 | Deload preview confirms routine reorder and starts workout and rest plans in Chromium | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L57) | 10.918 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 17 | record navigation and period publication (하위) | [record-quality.test.mjs](../../../tests/record-quality.test.mjs#L458) | 9.838 | 운동 기록·통계 표시·정정·검색 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 18 | G-01 screen stability in 393px Chromium | [workout-tab-refresh.test.mjs](../../../tests/workout-tab-refresh.test.mjs#L68) | 8.883 | 화면 조회·전환·입력 보존 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 19 | active tab refresh in isolated Chromium | [workout-tab-refresh.test.mjs](../../../tests/workout-tab-refresh.test.mjs#L67) | 8.822 | 화면 조회·전환·입력 보존 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 20 | F-74 routine file settings preserve preview navigation and original import requests | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L53) | 6.841 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 21 | F-76 modal opening frames preserve ready content, scroll and focus | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L55) | 6.776 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 22 | F-75 deletion settings share a layout and keep independent export and confirmation flows | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L54) | 6.688 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 23 | E-01 workout clock and J-02 workout prep, edit footer, and plate layout | [preset-review.test.mjs](../../../tests/preset-review.test.mjs#L20) | 6.414 | 프리셋·운동 조작·스크롤·등급 | Chromium·레이아웃 전이·스크롤 확인 최대 12초 | 스크롤 전용 검사에서 너비·포커스 보존과 클램프를 검증 | 높음 |
| 24 | rest controls keep the original hit areas and guard all unintended set completions (하위) | [workout-feedback-ui.test.mjs](../../../tests/workout-feedback-ui.test.mjs#L1551) | 6.356 | 운동 진행·조작·보호·타이머 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 25 | F-63 keeps the Q-02 equipment selectors fixed while opening independent popovers | [routine-ui.test.mjs](../../../tests/routine-ui.test.mjs#L45) | 5.007 | 루틴·파일·메모·전송 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 26 | PHASE 2-04-C workout, period completion and records in desktop Chromium | [workout-tab-refresh.test.mjs](../../../tests/workout-tab-refresh.test.mjs#L73) | 4.927 | 화면 조회·전환·입력 보존 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 27 | PWA reconnects a disposable review scope on the same server generation with pending data protection | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L51) | 4.761 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 28 | F-60 and F-61 candidate publication in 393px Chromium | [workout-tab-refresh.test.mjs](../../../tests/workout-tab-refresh.test.mjs#L70) | 4.696 | 화면 조회·전환·입력 보존 | Chromium·번들·DOM 이벤트와 대기 | 고유 브라우저 계약을 보존하고 중복 준비를 계측 | 높음 |
| 29 | PWA reveals recoverable startup errors without clearing the workout generation fence | [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs#L50) | 4.650 | 재로드·업데이트·다중 창·디로딩 | 워커·재로드·격리 프로필/여러 창 | 같은 정적 산출물을 재사용하고 업데이트 안전 시나리오 유지 | 높음 |
| 30 | common preview switches account tier across settings, videos and deload at three widths | [common-ui-preview.test.mjs](../../../tests/common-ui-preview.test.mjs#L32) | 4.462 | 공통 조작·완료·기록 모드·등급·영상 | Vite·Chromium·모달/토스트·상태 대기 | 공유하는 계정 등급 표시 확인을 합치고 실제 조작 유지 | 중간 |

## 5. 서버 느린 PostgreSQL 클래스 20개

이번 HEAD 격리 실행의 JUnit suite time이다. 기동 지표는 컨테이너 시작 · Spring 시작 메시지 · Flyway 적용 · 풀 시작의 관찰 횟수다. 같은 클래스 내에서 중첩될 수 있다.

| 순위 | 클래스 | suite 초 | 실행 수 | 목적 | 비용 단서 | 개선 후보 | 위험 | 기동 지표 |
|---:|---|---:|---:|---|---|---|---|---|
| 1 | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java) | 169.431 | 30 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 | 25 · 12 · 49 · 12 |
| 2 | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java) | 81.025 | 14 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 | 14 · 14 · 14 · 14 |
| 3 | [WorkoutSessionIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutSessionIntegrationTests.java) | 59.838 | 200 | 세션·기록·계정/세대·동시성 | HTTP·JPA·fixture, 일부 교차 커밋/락 | 현행 제약 보호와 동시성 경계를 보존하며 중복 준비 조사 | 높음 | 0 · 0 · 0 · 0 |
| 4 | [DeloadPeriodIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadPeriodIntegrationTests.java) | 28.830 | 48 | 디로딩 기간·실행·분석 | HTTP·JPA·fixture, 일부 교차 커밋/락 | 현행 제약 보호와 동시성 경계를 보존하며 중복 준비 조사 | 높음 | 0 · 0 · 0 · 0 |
| 5 | [GoogleIdentityIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleIdentityIntegrationTests.java) | 28.250 | 64 | Google/연락처 OAuth와 계정 보호 | 실제 HTTP·대역·계정/DB 준비 | 로그인 방식별 고유 assert와 쿠키/세션/롤백 보호 유지 | 높음 | 0 · 0 · 0 · 0 |
| 6 | [V10MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V10MigrationIntegrationTests.java) | 27.168 | 5 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 | 1 · 0 · 3 · 0 |
| 7 | [RoutineIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workout/RoutineIntegrationTests.java) | 23.763 | 43 | 운동 읽기/쓰기·루틴 | HTTP·JPA·fixture, 일부 교차 커밋/락 | 현행 제약 보호와 동시성 경계를 보존하며 중복 준비 조사 | 높음 | 0 · 0 · 0 · 0 |
| 8 | [GoogleOidcIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleOidcIntegrationTests.java) | 20.784 | 41 | Google/연락처 OAuth와 계정 보호 | 실제 HTTP·대역·계정/DB 준비 | 로그인 방식별 고유 assert와 쿠키/세션/롤백 보호 유지 | 높음 | 0 · 0 · 0 · 0 |
| 9 | [DeloadSessionIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadSessionIntegrationTests.java) | 19.180 | 32 | 디로딩 기간·실행·분석 | HTTP·JPA·fixture, 일부 교차 커밋/락 | 현행 제약 보호와 동시성 경계를 보존하며 중복 준비 조사 | 높음 | 0 · 0 · 0 · 0 |
| 10 | [GoogleReauthenticationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleReauthenticationIntegrationTests.java) | 18.868 | 64 | Google/연락처 OAuth와 계정 보호 | 실제 HTTP·대역·계정/DB 준비 | 로그인 방식별 고유 assert와 쿠키/세션/롤백 보호 유지 | 높음 | 0 · 0 · 0 · 0 |
| 11 | [StatisticsIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/StatisticsIntegrationTests.java) | 18.014 | 40 | 기록·통계·검색 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 | 1 · 0 · 0 · 0 |
| 12 | [EmailIdentityIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/EmailIdentityIntegrationTests.java) | 17.787 | 33 | Google/연락처 OAuth와 계정 보호 | 실제 HTTP·대역·계정/DB 준비 | 로그인 방식별 고유 assert와 쿠키/세션/롤백 보호 유지 | 높음 | 0 · 0 · 0 · 0 |
| 13 | [BaselineTrainingPlanTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingPlanTests.java) | 14.944 | 1 | 세션·기록·계정/세대·동시성 | HTTP·JPA·fixture, 일부 교차 커밋/락 | 현행 제약 보호와 동시성 경계를 보존하며 중복 준비 조사 | 높음 | 0 · 0 · 0 · 0 |
| 14 | [EmailReauthenticationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/EmailReauthenticationIntegrationTests.java) | 14.731 | 46 | 이메일 OTP·재인증·암호화 | 실제 HTTP·대역·계정/DB 준비 | 로그인 방식별 고유 assert와 쿠키/세션/롤백 보호 유지 | 높음 | 1 · 0 · 0 · 0 |
| 15 | [OverloadServerApplicationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/OverloadServerApplicationTests.java) | 14.169 | 1 | 애플리케이션 기동 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 | 1 · 1 · 1 · 1 |
| 16 | [EmailOtpIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/EmailOtpIntegrationTests.java) | 13.768 | 34 | 이메일 OTP·재인증·암호화 | 실제 HTTP·대역·계정/DB 준비 | 로그인 방식별 고유 assert와 쿠키/세션/롤백 보호 유지 | 높음 | 1 · 3 · 1 · 3 |
| 17 | [CommonReauthenticationEmailIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/CommonReauthenticationEmailIntegrationTests.java) | 13.461 | 37 | Google/연락처 OAuth와 계정 보호 | 실제 HTTP·대역·계정/DB 준비 | 로그인 방식별 고유 assert와 쿠키/세션/롤백 보호 유지 | 높음 | 0 · 0 · 0 · 0 |
| 18 | [DeloadWeeklyFinalizationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadWeeklyFinalizationIntegrationTests.java) | 12.974 | 23 | 디로딩 기간·실행·분석 | HTTP·JPA·fixture, 일부 교차 커밋/락 | 현행 제약 보호와 동시성 경계를 보존하며 중복 준비 조사 | 높음 | 0 · 0 · 0 · 0 |
| 19 | [ExerciseVideoQuotaIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/ExerciseVideoQuotaIntegrationTests.java) | 12.538 | 7 | 카탈로그·영상·부하 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 | 0 · 0 · 0 · 0 |
| 20 | [CatalogIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/CatalogIntegrationTests.java) | 11.887 | 35 | 카탈로그·영상·부하 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 | 0 · 0 · 0 · 0 |

상위 5·10·20개는 suite 합계 819.716초의 44.8% · 58.2% · 75.8%다.

## 6. 서버 느린 개별 테스트 30개

JUnit XML의 개별 사례 시간이다. 각 사례 1회이며 파라미터 호출은 메서드명 또는 인덱스를 표시했다. 클래스 전체의 준비·정리 시간과 다를 수 있다.

| 순위 | 검사 | 클래스 | 초 | 목적 | 비용 단서 | 개선 후보 | 위험 |
|---:|---|---|---:|---|---|---|---|
| 1 | publicRestoreReplaysBaselineAndRemovesDeloadStateInThePriorGeneration() | [BaselineTrainingPlanTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingPlanTests.java#L29) | 14.931 | 세션·기록·계정/세대·동시성 | HTTP·JPA·fixture, 일부 교차 커밋/락 | 현행 제약 보호와 동시성 경계를 보존하며 중복 준비 조사 | 높음 |
| 2 | simultaneousPostWithSameFixedIdsCreatesOneAggregateOnly() | [RoutineIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workout/RoutineIntegrationTests.java#L363) | 10.085 | 운동 읽기/쓰기·루틴 | HTTP·JPA·fixture, 일부 교차 커밋/락 | 현행 제약 보호와 동시성 경계를 보존하며 중복 준비 조사 | 높음 |
| 3 | migratesEmptyDatabaseOnceAndPreservesUsersAcrossRestart() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L380) | 9.508 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 4 | v24ThroughV30PreservesWorkoutOriginsAndLeavesExistingAccountsUnadopted() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L612) | 8.949 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 5 | emptyV15UpgradeAddsOnlyFiveEmptyTablesAndPreservesExistingStructureAndHistory() | [V16MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V16MigrationIntegrationTests.java#L18) | 8.047 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 6 | v31PreservesExistingPresetDataAndStoresNamesAcrossRestart() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L777) | 6.792 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 7 | [1] start = "8" | [V10MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V10MigrationIntegrationTests.java) | 6.473 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 8 | [2] start = "9" | [V10MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V10MigrationIntegrationTests.java) | 6.408 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 9 | upgradesV1WithoutChangingExistingUsersOrApplyingSeedAtStartup() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L735) | 6.308 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 10 | v29PreservesV28OriginsVersionsAndMigrationChecksums() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L501) | 6.270 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 11 | permitsDuplicateDisplayNamesButRejectsForeignOwnerAndGenerationReferences() | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java#L223) | 6.068 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 12 | v8UpgradePreservesLegacyDataChecksumsAndJdbcProvisioning() | [V9MigrationCompatibilityTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V9MigrationCompatibilityTests.java#L33) | 6.043 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 13 | upgradesV2WithBothExistingMigrationChecksumsAndUserDataPreserved() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L762) | 6.039 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 14 | uniqueCredentialResolvesForcedConcurrentFirstProvisioningWithoutOrphans() | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java#L158) | 6.018 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 15 | upgradesV5BackfillingOnlyUnambiguousRetainedOtpProofWithoutChangingPriorData() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L1013) | 5.953 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 16 | upgradesV6WithoutRewritingExistingIdentityOtpOrSerializedSessionData() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L1055) | 5.947 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 17 | reentryPreservesExistingNamesSettingsAndRoutineIds() | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java#L101) | 5.944 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 18 | populatedV17UpgradePreservesEveryExistingRowConstraintIndexAndTrigger() | [V18MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V18MigrationIntegrationTests.java#L32) | 5.911 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 19 | v57ValidatesExistingRowsAndEnforcesWholeSecondTime() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L222) | 5.820 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 20 | databaseRejectsDuplicateCredentialsInvalidProvidersAndInvalidSettings() | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java#L253) | 5.817 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 21 | emptyDatabaseMigratesThroughV10AndBootsCurrentMappings() | [V10MigrationIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/V10MigrationIntegrationTests.java#L66) | 5.814 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 22 | [3] table = "user_workout_settings" | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java) | 5.812 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 23 | upgradesV7PreservingGoogleCandidateOtpAndSerializedEmailProofWithoutCascadingHistory() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L1080) | 5.802 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 24 | [2] table = "auth_identities" | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java) | 5.788 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 25 | [1] table = "users" | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java) | 5.769 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 26 | reentryReturnsTheCurrentGenerationWithoutReseedingAnExistingAccount() | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java#L122) | 5.765 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 27 | upgradesV3WithAllExistingChecksumsAndUserDataUnchanged() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L952) | 5.755 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |
| 28 | [4] table = "deload_analysis_versions" | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java) | 5.735 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 29 | [6] table = "weekly_schedule_state" | [AccountProvisioningIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningIntegrationTests.java) | 5.733 | 계정 가입·보호 | DB·Spring 또는 fixture 기동/정리 | 확인된 중복 준비만 비교 측정 | 중간 |
| 30 | enforcesMinimalUserSchemaAndRejectsInvalidWrites() | [PostgresMigrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java#L1130) | 5.713 | Flyway 이관·제약·체크섬 | PostgreSQL·단계별 Flyway·과거 체크섬 | 고유 업그레이드/데이터 보존 검사를 유지하며 준비 비용 조사 | 높음 |

## 7. 서버 기본 태스크 느린 클래스 10개

| 클래스 | suite 초 | 실행 수 |
|---|---:|---:|
| [AppVersionControllerTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/appversion/AppVersionControllerTests.java) | 3.031 | 3 |
| [AccountProvisioningServiceTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/account/AccountProvisioningServiceTests.java) | 1.040 | 4 |
| [HealthControllerTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/health/HealthControllerTests.java) | 0.812 | 2 |
| [ResendOtpEmailSenderTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/ResendOtpEmailSenderTests.java) | 0.552 | 22 |
| [ExerciseDemoVideoTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/ExerciseDemoVideoTests.java) | 0.451 | 16 |
| [DeloadCandidateCalculatorTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadCandidateCalculatorTests.java) | 0.282 | 27 |
| [DailyTrainingReviewJobTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/DailyTrainingReviewJobTests.java) | 0.187 | 1 |
| [BaselineTrainingPlanTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingPlanTests.java) | 0.184 | 3 |
| [DeloadSessionDomainTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/DeloadSessionDomainTests.java) | 0.126 | 3 |
| [RoutineRequestsTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/routine/RoutineRequestsTests.java) | 0.069 | 68 |

## 8. PostgreSQL 필터별 전체 클래스 대조

Gradle 이름 필터는 클래스명과 테스트명에 적용된다. 전체 XML과 WORK 02의 소스에서 일치하는 메서드를 확인했다.

| 범위 | 클래스 | 케이스 |
|---|---:|---:|
| 세션 클래스 | 1 | 200 |
| Deload / AppVersion 클래스 이름 | 7 | 161 |
| 클래스명 밖의 일치 메서드 | 2 | 3 |
| Deload / AppVersion 실제 집중 | 9 | 164 |
| 전체 | 48 | 1018 |

**Deload / AppVersion 클래스 이름 일치**

DeloadAnalysisIntegrationTests 13건 · DeloadAnalysisQueryIntegrationTests 19건 · DeloadHistoricalRecalculationIntegrationTests 16건 · DeloadPeriodIntegrationTests 48건 · DeloadSessionIntegrationTests 32건 · DeloadWeeklyCandidatesIntegrationTests 10건 · DeloadWeeklyFinalizationIntegrationTests 23건

**메서드 이름 일치**

- classifiedActualsIncludeDeloadAndKeepUnreviewedSetsInThePhysicalTotal() · [StatisticsIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/StatisticsIntegrationTests.java#L270)
- independentDeloadReadIncludesUnscheduledAndRestWorkWhileGeneralPlanStaysZero() · [StatisticsIntegrationTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/StatisticsIntegrationTests.java#L555)
- publicRestoreReplaysBaselineAndRemovesDeloadStateInThePriorGeneration() · [BaselineTrainingPlanTests.java](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingPlanTests.java#L29)

**Deload / AppVersion 미포함**

AccountProvisioningIntegrationTests 14건 · EmailOtpIntegrationTests 34건 · EmailReauthenticationIntegrationTests 46건 · CommonReauthenticationEmailIntegrationTests 37건 · EmailIdentityIntegrationTests 33건 · GoogleContactFrontendIntegrationTests 8건 · GoogleIdentityIntegrationTests 64건 · GoogleLinkFrontendIntegrationTests 11건 · GoogleOidcIntegrationTests 41건 · GoogleReauthenticationIntegrationTests 64건 · CatalogIntegrationTests 35건 · CatalogLoadIntegrationTests 1건 · ExerciseVideoQuotaIntegrationTests 7건 · PostgresMigrationTests 30건 · V10MigrationIntegrationTests 5건 · V11MigrationIntegrationTests 2건 · V12MigrationIntegrationTests 1건 · V13MigrationIntegrationTests 1건 · V14MigrationIntegrationTests 1건 · V15MigrationIntegrationTests 1건 · V16MigrationIntegrationTests 1건 · V17MigrationIntegrationTests 2건 · V18MigrationIntegrationTests 2건 · V19MigrationIntegrationTests 1건 · V20MigrationIntegrationTests 1건 · V21MigrationIntegrationTests 1건 · V22MigrationIntegrationTests 1건 · V9MigrationCompatibilityTests 1건 · OverloadServerApplicationTests 1건 · JpaJdbcCompatibilityIntegrationTests 17건 · SecuritySessionIntegrationTests 15건 · StatisticsIntegrationTests 38건 · RoutineIntegrationTests 43건 · WorkoutReadIntegrationTests 18건 · WorkoutWriteIntegrationTests 60건 · WorkoutAssessmentHistoryIntegrationTests 6건 · WorkoutSessionIntegrationTests 200건 · ApprovedCatalogNormalizationIntegrationTests 1건 · RequestIdHttpTests 7건 · V22BrowserEnvironmentIntegrationTests 2건

**세션 클래스 미포함**

AccountProvisioningIntegrationTests 14건 · EmailOtpIntegrationTests 34건 · EmailReauthenticationIntegrationTests 46건 · CommonReauthenticationEmailIntegrationTests 37건 · EmailIdentityIntegrationTests 33건 · GoogleContactFrontendIntegrationTests 8건 · GoogleIdentityIntegrationTests 64건 · GoogleLinkFrontendIntegrationTests 11건 · GoogleOidcIntegrationTests 41건 · GoogleReauthenticationIntegrationTests 64건 · CatalogIntegrationTests 35건 · CatalogLoadIntegrationTests 1건 · ExerciseVideoQuotaIntegrationTests 7건 · PostgresMigrationTests 30건 · V10MigrationIntegrationTests 5건 · V11MigrationIntegrationTests 2건 · V12MigrationIntegrationTests 1건 · V13MigrationIntegrationTests 1건 · V14MigrationIntegrationTests 1건 · V15MigrationIntegrationTests 1건 · V16MigrationIntegrationTests 1건 · V17MigrationIntegrationTests 2건 · V18MigrationIntegrationTests 2건 · V19MigrationIntegrationTests 1건 · V20MigrationIntegrationTests 1건 · V21MigrationIntegrationTests 1건 · V22MigrationIntegrationTests 1건 · V9MigrationCompatibilityTests 1건 · DeloadAnalysisIntegrationTests 13건 · DeloadAnalysisQueryIntegrationTests 19건 · DeloadHistoricalRecalculationIntegrationTests 16건 · DeloadPeriodIntegrationTests 48건 · DeloadSessionIntegrationTests 32건 · DeloadWeeklyCandidatesIntegrationTests 10건 · DeloadWeeklyFinalizationIntegrationTests 23건 · OverloadServerApplicationTests 1건 · JpaJdbcCompatibilityIntegrationTests 17건 · SecuritySessionIntegrationTests 15건 · StatisticsIntegrationTests 40건 · RoutineIntegrationTests 43건 · WorkoutReadIntegrationTests 18건 · WorkoutWriteIntegrationTests 60건 · BaselineTrainingPlanTests 1건 · WorkoutAssessmentHistoryIntegrationTests 6건 · ApprovedCatalogNormalizationIntegrationTests 1건 · RequestIdHttpTests 7건 · V22BrowserEnvironmentIntegrationTests 2건

## 9. PWA 테스트 지원 파일과 별도 브라우저 진입점

테스트 디렉터리의 141개 지원 파일은 기본 Node glob 밖에 있다. 아래 브라우저 진입점과 동작 helper, 합성 운동·루틴·인증·카탈로그 표본, JSX/TSX 페이지, UI 자산으로 구성된다. 기존 검증에 연결된 KEEP 자산이며 개별 프로필·서버 및 빌드의 중복은 본문 G절에서 다룬다.

| 실행 영역 | 대표 소스 | 필수 경계 |
|---|---|---|
| 직접 UI fixture | [홈](../../../tests/fixtures/run-home-review-browser.mjs) · [공통 UI](../../../tests/fixtures/run-t01-browser.mjs) · [로컬 운동](../../../tests/fixtures/run-workout-local-browser.mjs) | 격리 Chrome, 합성 데이터·실제 IndexedDB |
| Spring 및 운동 | [운동 흐름](../../../tests/fixtures/verify-workout-flow-api.mjs) · [저장·동기화](../../../tests/fixtures/verify-v22-pwa.mjs) · [통계 수명주기](../../../tests/fixtures/verify-v22-statistics-lifecycle.mjs) · [계정 경계](../../../tests/fixtures/verify-v22-account-boundary.mjs) | 문서의 일회용 Spring·DB 및 Chromium |
| 실제 사용자 도메인 | [성장](../../../tests/fixtures/verify-c02-growth.mjs) · [기록 검색](../../../tests/fixtures/verify-c03-record-search.mjs) · [승인 중량](../../../tests/fixtures/verify-k01-weight-review.mjs) · [휴식](../../../tests/fixtures/verify-l02-rest.mjs) | 기록·통계·루틴·오디오와 실제 응답 |
| 계정·파일·초기화 | [기기](../../../tests/fixtures/verify-m02-account-devices.mjs) · [루틴 파일](../../../tests/fixtures/verify-n03-routine-files.mjs) · [운동 초기화](../../../tests/fixtures/verify-n04-workout-reset.mjs) · [탈퇴](../../../tests/fixtures/verify-n05-account-withdrawal.mjs) | 합성 계정과 전용 DB. 공유 DB 작업은 별도 승인 경계 |
