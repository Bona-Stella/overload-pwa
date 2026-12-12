# WORK 07 테스트 실행 체계 개선

PHASE B~G · 2026-12-12 KST · PWA 기준 `610361b` · 서버 기준 `011cf6a`

[PHASE A 분석](WORK07-TEST-AUDIT.md) · [이전 인벤토리](WORK07-TEST-AUDIT-INVENTORY.md) · [공통 정책](../../../AGENTS.md#13-testing-and-verification)

## A. 기존 실패 복구

| PostgreSQL의 이전 실패 | 적용한 변경과 유지한 검증 | 새 결과 |
|---|---|---|
| `RoutineIntegrationTests.simultaneousPostWithSameFixedIdsCreatesOneAggregateOnly` | 2인 배리어를 동일 계정 `FOR UPDATE` 실행 직전으로 이동했다. 두 HTTP 요청의 실제 경쟁, 201/409 `ROUTINE_ID_CONFLICT`, 단일 루틴·두 배치 행, 승인 사건 미생성을 확인한다. | 집중 PASS |
| `RoutineIntegrationTests.foreignResourcesStaleGenerationDeletedExerciseAndInactiveRestoreAreRejected` | HMAC 조회값 대신 합성 이메일 원문으로 OTP를 요청한다. 외부 GET·PUT·DELETE 404, 오래된 세대와 잘못된 복원/종목 차단을 확인한다. | 집중 PASS |
| `RequestIdHttpTests.csrfSession204Rotation403AndLogoutKeepAuthenticationContracts` | `userId`와 `tier=FREE`를 확인한다. 쿠키 회전, `Secure/HttpOnly/SameSite`, CSRF 거절, 요청 ID와 로그아웃 확인을 계속한다. | 집중 PASS |
| `RequestIdHttpTests.existingOtp202AndAdvice400BodiesRemainUnwrapped` | 현행 `requestLogin` 응답 객체를 반환하는 mock을 사용한다. 202와 오류 400의 본문·헤더 규격을 유지한다. | 집중 PASS |
| `WorkoutReadIntegrationTests.twoAccountsSettingsAreIsolated` | 첫 계정 81초와 둘째 계정 99초를 명시해 계정별 응답을 모두 검증한다. | 집중 PASS |
| `WorkoutReadIntegrationTests.generationAndDataShareOneReadOnlyRepeatableReadSnapshot` | 직전 세대를 84초로 준비하고 독립 연결의 커밋 이후에도 원래 스냅샷을 보호한다. 새 읽기 77초, 한 트랜잭션, SELECT 수·무쓰기·요청 ID를 확인한다. | 집중 PASS |
| `WorkoutReadIntegrationTests.actualSqlMappingFailureIs500WithoutSqlLeakage` | 87초를 저장한 뒤 실제 SQL 매핑 장애 500, 내부 SQL 미노출, 스키마 복구 후 원래 값 조회를 확인한다. | 집중 PASS |
| `StatisticsIntegrationTests.readsAreReadOnlyRepeatableAndHaveFixedQueryCountWithoutWorkoutActivityUpdates(false)` | 수동 복귀 디로딩 기간의 REST 날짜를 읽는 기간 단위 조회가 1회 추가됐다. 해당 SQL의 1회 호출과 전체 SELECT 13회, 읽기 전용 REPEATABLE READ·무쓰기·N+1 방지를 함께 확인한다. | 집중 PASS |
| 같은 통계 검사 `(true)` | 일정이 있는 경우 같은 쿼리는 1회, 전체 SELECT는 14회다. | 집중 PASS |
| `JpaJdbcCompatibilityIntegrationTests.tx02JdbcSeedIsReadableThroughJpaWithoutChangingIdsSettingsOrSchema` | 고정 69개 대신 실제 Flyway 이력의 버전·체크섬·성공 여부 전체 전후 일치와 `validate()`를 확인한다. 저장된 계정·정밀도·설정의 재시작 보존을 유지한다. | 집중 PASS |
| `V22BrowserEnvironmentIntegrationTests.currentSchemaCatalogAndRealOtpSmokeUseOnlyFreshDatabaseAndCloseIt` | 실제 적용 이력과 현재 Flyway 검증을 일치시키고 깨끗한 DB, 실제 OTP, 프로필/연결 격리와 종료를 확인한다. | 집중 PASS |
| `V22BrowserEnvironmentIntegrationTests.failureAfterMigrationAndHttpPreparationClosesApplicationAndOnlyItsOwnContainer` | 강제 실패 후 이력·스키마 및 OTP 준비 결과, `ready.json` 제거, 자기 애플리케이션/컨테이너 종료를 확인한다. | 집중 PASS |

통계 증가의 근거는 `a725134`의 `PlanningRepository.read`가 일반 주간 Overview에 수동 복귀 REST 날짜를 반영하기 위해 `returnedRestDates`를 읽기 시작한 변경이다. 새 조회는 계정·세대와 기간으로 제한된다. [일반 Overview의 복귀 계약](../../../../overload-server/docs/api/deload-periods.md) · [SQL 출처](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriods.java) · [수정한 조회 수 검사](../../../../overload-server/src/test/java/com/overload/overload_server/statistics/StatisticsIntegrationTests.java)

카탈로그 정상화·V22 런처는 테스트 리소스 표식과 로컬 설정의 리소스 루트를 비교한다. 기존 운영 환경 변수 차단, loopback, 무작위 포트·자격증명, 데이터소스 일치, fail-cleanup 보호는 유지했다. `CatalogLoadIntegrationTests`의 DB 검증은 합성 리비전을 같은 내부 로직에 제공한다. CLI는 계속 실제 Git 검증을 수행하며 DB·원본·판본 확인, 확인 토큰과 롤백은 같은 경계를 사용한다. PWA의 V22·승인 카탈로그 진입점도 준비 파일의 적용 이력을 서버 체크아웃의 마이그레이션 목록과 대조한다. 과거 V72의 누락, 중복·순서 변경 및 추가 버전은 거절한다. 두 카탈로그 검사와 V22는 `.git` 없는 복사본의 `isolated-gradle-output`에서 통과했다. CLI의 읽기 전용 `validate`는 Git 없는 실행을 거절했고, 읽기 전용 Git 정보를 연결하면 `SOURCE_VALID`를 반환했다. [테스트 런처](../../../../overload-server/src/test/java/com/overload/testfixture/V22BrowserEnvironment.java) · [로더](../../../../overload-server/src/main/java/com/overload/overload_server/catalog/CatalogLoadCommand.java)

### 운동 종목 스크롤

기존 80~90초의 워크플로에서 4개 폭의 스크롤 경계를 `exercise switch preserves scroll by button and swipe at four widths`로 분리했다. 현재 집중 검사는 긴 운동 카드에서 메모·세트 완료·휴식 종료를 먼저 구성하고, 정확한 viewport와 초기 위치를 정한 다음 실제 버튼·CDP 스와이프를 수행한다. 320px에서 버튼 앞 250px, 스와이프 앞 300px, 전환 뒤 300px를 관찰했다. 네 폭 모두 1px 이내의 기존 위치/최대값 클램프, 메모와 완료 세트의 보존을 확인했다. 실패하면 복원 요청과 종목·스크롤·문서 높이·포커스·렌더링 프레임 변화를 기록한다.

과거 `309→182` 이동이 발생한 단일 원인은 확정되지 않았다. 당시 대형 시나리오가 이전 제스처·메모·viewport 상태를 전제로 했고, 이전 실패 기록만으로 capture, 임시 클램프, 복원 시점의 순서를 판단할 수 없다. 새 검사에서는 격리 전환과 레이아웃 준비를 명시했으며 고정 대기·허용 오차·실제 제품 스크롤 로직의 확대는 필요하지 않았다. 장→단 카드의 클램프, 스와이프 취소·입력 포커스·휴식 보호는 기존 통합 검사에도 남겼다. 최종 집중 확인 경과는 4.901초다. [집중 검사](../../../tests/preset-review.test.mjs) · [전환 검사 및 진단](../../../tests/fixtures/workout-swipe-checks.mjs)

## B. 새 실행 범위와 명령

| 경로 | 실행 범위 | 명령 |
|---|---|---|
| PWA FAST | 파일 55개 / 714건. 단위·파싱·저장/계정 Mock, 작은 SSR. | `npm run test:fast` |
| PWA BROWSER | 파일 10개 / 395건. Chromium·CDP·Preview·실제 DOM, RELEASE의 worker와 여러 창 포함. | `npm run test:browser` |
| PWA heavy | 파일 11개 / 397건. BROWSER와 실시간 `rest-audio.test.mjs`. | `npm run test:heavy` |
| PWA 파일/시나리오 선택 | 선택된 파일과 등록한 이름. | `node --test --test-name-pattern='exercise switch preserves scroll' tests/preset-review.test.mjs` |
| PWA 전체 | 66개 파일, 기존 glob과 워커 2. FAST/무거운 파일을 한 번씩 실행. | `npm test` |
| 서버 FAST | 비-`postgres` 460건. 도메인 선택은 `--tests`. | `sh gradlew test` |
| 서버 INTEGRATION | 실제 Spring/HTTP/DB. 변경 도메인 범위. | `sh gradlew integrationTest --tests '*StatisticsIntegrationTests'` |
| 서버 MIGRATION | 관련 마이그레이션과 영향 도메인. | `sh gradlew integrationTest --tests '*Migration*'` |
| 서버 전체/시간 계측 | 기본과 PostgreSQL. 패키징 필요 시 `build` 한 번, PowerShell은 `Measure-Command`와 내부 프로파일을 구분. | `sh gradlew --profile test integrationTest` |

FAST와 heavy는 파일 목록의 겹침이 0이고 합집합이 전체 glob이다. `-- --list`는 실제 파일 목록을 출력한다. 서버의 `test`와 `integrationTest`는 서로 배타적인 JUnit 태그를 사용한다. 200건 운동 세션과 Flyway·PostgreSQL 보호도 전체 범위에 남아 있다. [PWA 실행기](../../../scripts/test-scope.mjs) · [서버 태스크](../../../../overload-server/build.gradle)

## C. 검증 구조 최적화

- **공통 UI와 프리셋.** `common-ui-preview`의 한 대형 검사를 내비게이션·모달 레이아웃, 다이얼로그·피드백, 헤더·새로고침, 검색·태그, FRONT 18, 수치·타이머의 여섯 영역으로 나눴다. FRONT 18은 운동 진행·기록 정정·인증·루틴·통계/검색·휴식 설정·홈·업데이트 8개 이름으로 각각 실행할 수 있다. 전체 실행은 공통 제어 그룹에서 하나의 Chrome과 HTTP 서버를 공유한다. 각 시나리오의 페이지 상태는 다시 준비한다. 스크롤과 프리셋 전체 사용자 흐름도 한 프로필을 순서대로 사용하며 독립 선택을 지원한다. 앱 버전·세대·worker 검사는 별도 프로필과 origin을 유지한다.
- **번들과 대기.** `settings-reload`는 같은 입력의 현재·갱신 판본 번들을 파일 단위로 공유한다. 검수 전용 세대 복구 플래그는 자체 번들이다. Chrome 프로필·서버·IDB/worker는 각 시나리오 전용이다. 루틴 상세 GET을 보류한 420ms 고정 대기는 실제 대기 화면의 paint 확인으로 바꿨다. 토스트·실제 타이머·전환·업데이트의 시간 보호는 그대로 검사한다.
- **등급과 영상.** 공통 Preview가 FREE/TEST의 실제 모달·카탈로그 내 영상 미노출을 확인한다. 프리셋 Preview는 같은 등급의 영상 미노출 문구 중복을 줄이고 미요청, 공개 계정 라벨·등급 색·가로/세로 영상 비율을 유지한다. 디로딩 자격과 서버 권한·비용 한도 검사는 기존 경계를 사용한다.
- **서버 기동.** Migration은 클래스 내부의 단일 Testcontainers 인스턴스에서 사례마다 새 빈 DB를 사용한다. 스키마·체크섬·마이그레이션 전후와 재시작을 같은 사례 DB 안에서 검증한다. 가입 테스트는 클래스에서 Flyway를 한 번 적용한 격리 템플릿을 사례마다 복사하고 개별 Spring 앱을 유지한다. 트리거·동시 가입·커밋·롤백과 계정 분리를 보존한 뒤 각 DB를 정리한다.
- **검토 후 유지한 항목.** 단일 `@ValueSource(SETTINGS)`는 표현을 단순화할 수 있지만 실행 수와 비용이 같아 이번 범위를 넓히지 않았다. 카탈로그·OTP·Flyway와 진행 운동의 실제 경계를 단위 대역으로 치환하지 않았다. 워커 수는 현행 2로 유지했다. 브라우저 전용 테스트를 삭제한 사례는 0이다.

## D. 대표 PATCH 계측

동일 PWA FAST 결과 15.409초를 표의 PWA 변경 유형에 적용했다. 선택 경과에는 각 Node/Chrome·격리 준비를 포함한다. 기존 비교 가능한 PATCH 기준값은 없다. 코드 변경을 만드는 대신 실제 명령을 현재 작업 복사본에서 실행했다. 앱 배포·릴리스 서버·실기기는 이 계측 범위 밖이다.

| 표본 | 실제 선택 범위 | FAST 초 | 선택 경과 초 | 검증 명령 경과 합계 | 무거운 검증 경계와 승격 |
|---|---|---:|---:|---:|---|
| A 홈 헤더/문구 | 공통 헤더·상태 및 `D-02 Home completion` | 15.409 | 13.789 | 29.198 | 홈·헤더 외의 Chrome, PostgreSQL 미실행. 단순 화면의 LEVEL 2 |
| B 루틴 UI | `P-02B`, `F-52` 루틴 편집/중량·메모 | 15.409 | 4.160 | 19.569 | 서버 계약 영향 없는 UI 표본. 무관한 DB·Chrome 미실행 |
| C 기록 그래프/검색 | `WORK 03 common preview`, `common search, filters` | 15.409 | 4.637 | 20.047 | 관련 기록 UI와 검색. 실제 집계가 바뀌는 경우 D 범위로 확대 |
| D 통계 API | `StatisticsIntegrationTests`와 C의 기록 UI | 25.477 | 53.464 | 78.941 | 양쪽 읽기 계약 검증. 공통 집계/세대 영향을 받으면 LEVEL 3 |
| E 업데이트 | 현재 앱에서 필수·선택·복구 세 경로, 보호 중인 앱 창 | 15.409 | 51.502 | 66.911 | 테스트 번들 2개 2.503초 관찰. 실제 배포/필수 업데이트 변경은 LEVEL 3/4 검토 |

대표 A/B/C는 Chrome·Vite 준비 시간을 각 실행 경과에 포함했다. A와 C의 공통 제어 suite에서는 파일의 `before`를 포함한 출력이 있으나 브라우저 launch와 Vite를 따로 계측하지 않았다. 서버 D는 `--tests '*StatisticsIntegrationTests'`로 40건이 통과했다. Gradle 프로파일의 시작 3.206초, Java/테스트 컴파일 10.911초, 통합 태스크 31.092초가 외부 경과 48.827초에 포함된다. D의 합계는 같은 변경 입력으로 계측한 FAST 증거와 선택 검사의 합이다. 사용자가 받는 검수본에는 변경에 필요한 타입·정적 검사 및 배포 산출물의 일관성 확인이 추가된다. 별도로 실행한 PWA 전체 ESLint 경과는 32.683초다. 후속 변경 JS만 다시 검사한 ESLint는 3.174초였다. PWA TypeScript 대상 앱 소스와 lockfile이 동일해 PHASE A의 타입 검사 통과를 재사용했다.

## E. 전체 회귀와 성능

| 항목 | PHASE A | 개선 후 | 경과 차이 | 변화율 |
|---|---:|---:|---:|---:|
| PWA FAST | 미측정 | 15.409초 · 최신 npm 실행 16.117초 | — | — |
| PWA 브라우저 전체 단독 | 미측정 | 375.583초 | — | — |
| PWA 전체 | 432.103초 | 387.459초 | 44.644초 감소 | 10.3% 감소 |
| 서버 기본 | 10.394초 | 10.068초 | 0.326초 감소 | 3.1% 감소 |
| PostgreSQL 전체 | 848.450초 | 734.340초 | 114.110초 감소 | 13.5% 감소 |
| 서버 전체 명령 | 890.343초 | 768.932초 | 121.411초 감소 | 13.6% 감소 |
| 대표 UI PATCH | 미측정 | 19.569~29.198초 | — | — |
| 대표 기능 PATCH | 미측정 | 통계 API 78.941초 · 업데이트 66.911초 | — | — |

서버 `PostgresMigrationTests`의 XML suite time은 169.431초→73.175초(30건), `AccountProvisioningIntegrationTests`는 81.025초→18.613초(14건)였다. 두 클래스의 구조상 PostgreSQL 기동은 각각 30→1회, 14→1회이며 새 DB의 독립성은 사례 단위다. 가입용 Flyway 실제 적용 횟수는 14→1회, Spring은 14회로 유지했다. PostgreSQL 전체 실행의 로그 관찰 하한은 PostgreSQL 시작 45→7회, Flyway 적용 70→57회, Spring 시작 35→35회다. WARN 수준 fixture와 클래스 초기화 위치에 따라 로그에 찍히는 횟수가 달라진다. 시간 및 기동·마이그레이션 항목은 중첩될 수 있다. 다음 PWA 병목은 FRONT 18의 루틴·일정(70.919초)과 기록·카탈로그·성장(53.802초)이다. 동일 사용자 흐름의 실제 조작과 애니메이션을 포함하지만 변경 영향 분리로 필요할 때만 선택할 수 있다.

최종 `settings-reload` 기록에는 현재·다음 릴리스·세대 복구 번들 각 1개만 생성됐다. 같은 11개 시나리오에서 이전 빌드 호출 구조는 기본 11개와 업데이트 판본 3개였다. 최종 전체에서 관측한 fixture Vite 빌드 세 건의 누적은 4.033초였다. `next-0.4.2`는 테스트용 격리 번들이며 배포 버전이 아니다. 공통 UI와 프리셋 묶음의 Chrome은 각각 한 번 시작하며 시나리오마다 진입을 새로 준비한다.
환경은 PHASE A와 같은 Windows 11 개발 호스트, Ryzen 5 5600X, RAM 약 31.9GiB, Node 24.13.0, JDK 25.0.5/Gradle 9.8.2, PostgreSQL 18.6-alpine이다. 서버 전체 양쪽 모두 새 프로젝트 출력에서 컴파일했고 Wrapper·의존성과 Docker 이미지는 저장된 것을 사용했다. 서버 계측은 다른 PWA 집중/전체 실행과 일부 겹쳤다. 최종 PWA 전체 때는 서버 통합이 끝났으며 읽기 전용 카탈로그 CLI 검증과 최신 JS 정적 확인 일부만 겹쳤다. 이전 PWA 전체의 시간대별 호스트 부하는 알려지지 않았다. 실행 구조 비교는 관찰값으로 해석하며 Node/Gradle 경과, XML/파일 누적과 각 초기화 단계는 더하지 않는다.

서버의 `test`는 **460/460**, `integrationTest`는 **1,018/1,018**로 실패·스킵 없이 통과했다. 기존 실패 12건과 200건의 운동 세션 클래스가 포함된다. 비표준 빌드 경로와 격리 준비물을 포함한 집중 검증은 36/36이었다.

PWA 최종 전체 실행은 **1,111/1,111**로 실패·취소·스킵 0건이었다. 기존 66개 파일의 실행 범위를 유지했다. 공통 UI 한 건을 13건으로 분리해 12건, 프리셋의 스크롤 분리로 1건이 늘었다. 전체 로그에서 FAST 714건, BROWSER 395건, TIMING 2건을 확인했다. heavy는 397건이다.

전체 통과 뒤 마지막으로 수정한 V22 실행기는 `npm run test:fast` 714/714로 다시 확인했다. 실제 PostgreSQL·Spring 격리 런처에서 V73까지 적용한 73개 이력과 두 HTTP 채널의 소유권을 PWA가 확인했다. 실제 OTP 대역의 상태 확인과 런처 정상 종료 뒤 Spring·자체 컨테이너 종료도 확인했다. 이 변경에 영향받지 않는 브라우저·TIMING과 서버 회귀의 기존 통과 근거를 재사용했다.

브라우저 전용 `npm run test:browser`를 따로 실행했다. 10개 파일의 395/395건이 통과했고 npm 프로세스를 포함한 실제 경과는 375.583초였다. Node 실행기는 374.795초를 기록했다. heavy 명령은 `--list`로 파일 선택을 확인했다. 오디오 Timing 2건은 전체 실행에 포함됐다.

첫 전체 검증에서는 큰 FRONT 18 시나리오가 시간 초과했고 깊은 Windows 경로에서 Chromium `CacheStorage` 오류가 발생했다. FRONT 18을 도메인별로 분리하고, 서로 다른 URL에서 새 History 문서가 시작됨을 기다렸다. Workout Workspace 프로필을 체크아웃 깊이와 무관한 OS 임시 디렉터리로 옮겼다. 새 설정의 집중 8/8 통과 뒤 위 전체 통과 증거를 얻었다.

## F. 적용 정책과 상태

PHASE B~G에서 양쪽 AGENTS를 바이트 동일하게 맞추고 FAST와 선택 실행을 적용했다. 당시에는 LEVEL 3 WORK 마감에 전체 회귀를 포함하는 정책을 기록했다. 위 테스트 결과와 실측은 해당 구현을 검증한 이력이다.

### 2026-12-12 최종 승인

사용자가 PHASE B~G 구현 및 검증 결과를 승인했다. WORK 마감마다 전체 회귀를 요구하던 정책은 폐기하고, 다음 검증 등급을 공식 적용한다.

| 등급 | 확정 범위 |
|---|---|
| LEVEL 1 | 개발 중 빠른 집중 검증 |
| LEVEL 2 | FAST 전체와 변경 영향 범위의 무거운 검사 |
| LEVEL 3 | 주요 변경 및 WORK 마감에서 관련 의존성·공통 계약·도메인 간 검증까지 확대. 전체 회귀는 영향과 위험에 따라 선택 |
| LEVEL 4 | V1 출시 전 전체 회귀 및 실환경·실기기 검증 |

변경되지 않은 기능의 무거운 검사는 일상 작업에서 반복하지 않는다. 여러 WORK의 검증을 통합해 V1 출시 후보 및 최종 출시의 전체 회귀를 1~2회 수행하는 것을 기본 목표로 삼는다. 실제 결함 또는 중요 변경은 필요한 검증을 추가하고, 인증·권한·데이터 무결성·계정 격리·운동 기록 저장·DB Migration·Service Worker 등 핵심 보호 계약의 변경에는 관련 검증을 즉시 수행한다. 영향이 넓거나 보호 경계가 불명확하면 전체 검증으로 승격한다.

PASS, REUSED, DEFERRED, FAIL, UNVERIFIED와 기존 증거 재사용 조건을 유지한다. DEFERRED 범위는 출시 전 전체 검증 대상으로 추적하고 미실행을 통과로 기록하지 않는다. [공통 정책](../../../AGENTS.md#13-testing-and-verification) · [PWA 적용 범위](../frontend.md#172-검증-명령) · [서버 적용 범위](../../../../overload-server/docs/engineering/backend.md#141-gradle-wrapper)

최종 마감은 정책 문서와 두 AGENTS의 바이트 일치 확인으로 완료했다. 이번 마감에서 자동 테스트·빌드·배포를 재실행하지 않았다. 서비스는 v0.4.1이며 WORK 03 사용자 검수는 계속 보류한다.

PWA 앱 코드는 초기 상태와 같다. 서버 `src/main`의 변경은 개발용 카탈로그 CLI의 리비전 조회 주입 한 건이다. CLI의 실제 Git 확인과 카탈로그 판본·DB 검증을 유지했다. 서버 HTTP 기능과 배포 계약은 같다. [카탈로그 CLI](../../../../overload-server/src/main/java/com/overload/overload_server/catalog/CatalogLoadCommand.java)

양쪽 `main` HEAD는 PWA `610361b`, 서버 `011cf6a`이며 이번 변경은 작업 트리에 남겼다. 두 PHASE A 보고서는 기존 미추적 문서 상태를 유지한다. Stage·Commit·Push는 수행하지 않았다. 로컬 앱·lockfile·기존 로컬 배포 산출물의 v0.4.1과 worker·릴리스 ID 및 정적 파일 34개 해시를 확인했다. 앱 재배포와 검수 DB 초기화는 수행하지 않았다. WORK 03 사용자 검수는 보류 상태이며 실기기와 공통 검수 환경은 이번 결과에서 UNVERIFIED다.

## G. 실행 근거

- 기존 기준값과 실패 비교는 PHASE A 보고서와 이전 실행 로그를 재사용했다. 두 저장소의 소스 복사본을 저장소 밖에서 준비하고 Wrapper·의존성·Docker 이미지를 사용했다. 브라우저는 추가 앱 배포 없이 Chrome 격리 프로필과 테스트 산출물로 실행했다.
- 집중 PostgreSQL 36/36. `integrationTest`의 `--tests`로 대상 클래스·메서드를 지정했고 빌드 폴더를 `isolated-gradle-output`으로 바꿔 카탈로그·V22 환경을 함께 확인했다. 서버 전체와 PWA 전체에는 표준 범위를 적용했다. 서버는 `--profile` 및 출력에서 PostgreSQL/Flyway/Spring 준비 표식만 수집했고 PWA에서는 spec와 per-file `test:summary`를 기록했다.
- 계측용 복사본과 원시 로그를 외부 임시 폴더에서 정리했다. 새 검증용 Spring·Node·Chrome 세션과 일회용 Docker 컨테이너는 종료를 확인했다. 실제 검수 환경과 기존 DB 볼륨은 사용하지 않았다.
