# WORK 07 테스트 코드 전수조사 및 검증 체계 최적화

PHASE A 분석 보고서 · 2026-12-12 KST · PWA `610361b` · 서버 `011cf6a`

H절의 검증 정책은 PHASE A 제안이다. 현행 기준은 [WORK 07 최종 승인](WORK07-TEST-OPTIMIZATION.md#2026-12-12-최종-승인)을 적용한다.

[전체 파일·클래스 인벤토리, 분류, 느린 테스트 순위](WORK07-TEST-AUDIT-INVENTORY.md)

## A. 요약

- **PWA 병목은 소수 브라우저 시나리오에 집중된다.** WORK 03 전체 회귀는 432.103초였다. 최상위 검사 누적 786.082초 중 상위 5개 파일이 87.9%를 사용했다. 가장 큰 3개 파일은 공통 UI 251.993초, 설정·재로드 186.368초, 프리셋·운동 Preview 129.679초였다. 1,098건 중 354건은 부모가 수집해 하위 사례로 보고한 결과다. 파일별 준비 경과가 없는 로그라 누적값을 전체 경과에서 그대로 빼면 안 된다.
- **서버 검증 수의 차이는 주로 태스크 필터다.** 200건은 운동 세션 클래스, 164건은 디로딩·앱 버전 집중 범위, 1,018건은 전체 `postgres` 태그다. 별도 비-`postgres` 검증 460건과 케이스 중복은 0건이다. 두 태스크를 합치면 1,478건이다.
- **서버 시간은 실제 DB·스키마와 애플리케이션 준비 방식의 영향을 크게 받는다.** 격리 HEAD의 전체 `test integrationTest`는 890.343초였고 `integrationTest`만 848.450초였다. 상위 두 클래스는 250.456초로, 주로 반복 PostgreSQL·Flyway·Spring 기동이 관찰됐다. 테스트 삭제량을 개선 지표로 삼을 근거는 없다.
- **우선순위는 검증이 중간에서 끊기는 보호 경계를 복구하는 것이다.** 루틴 동시 생성 500 두 건은 제품 결함 가능성이 열려 있다. 계정 격리·인증·트랜잭션 검증 일부는 오래된 fixture 또는 기대값에서 먼저 멈춘다. 운동 스크롤은 Preview에서 종목 전환까지 성공한 뒤 127px 차이로 실패한 사례가 있다. 원인은 미확정이다.
- **PATCH 검수는 영향 범위로 선택하고, WORK 마감에서 양쪽 전체 회귀를 확인하는 방안**을 제안한다. 공통 저장·인증·Migration·업데이트 변경은 PATCH에서도 등급을 높인다. 실제 검수 환경은 현재 v0.4.1과 WORK 03 사용자 검수 보류 상태를 기준으로 유지한다.

## B. 테스트 인벤토리와 명령

### PWA

`npm run test`는 Node 24의 `node:test`로 `tests/*.test.mjs` 66개를 실행한다. 파일별 프로세스 격리와 `--test-concurrency=2`를 사용한다. 747개 소스 호출은 최상위 `test` 706개와 `t.test` 41개다. 반복문과 브라우저 수집 배열이 실행 수를 744개 최상위와 354개 하위로 확장했다. WORK 03 최종 로그에는 스킵·취소·todo가 0건이다. 한 테스트 안에서 반복하는 뷰포트와 동작은 Node 사례로 등록될 때만 실행 수에 포함한다. `tests/`에서 추적하는 나머지 141개 파일은 fixture와 별도 브라우저 실행기다.

| 유형 | 파일 / 실행 건수 | 범위 |
|---|---:|---|
| Node 테스트 전체 | 66 / 1,098 | 순수 유틸리티, 응답·수치 파싱, Hook 상태, 픽스처 관리, SSR, Chromium 포함 |
| TS 로드 및 React SSR | 11 / 167 | 공통 부품, 홈·기록·성장·인증·운동 화면을 작은 표본으로 렌더링 |
| Chromium/CDP | 10 / 382 | 공통/프리셋 Preview, 루틴·기록·작업 공간·조회 전환·실제 워커·IndexedDB |
| Vite/HTTP 직접 사용 또는 실행기 참조 | 13 / 396 | 격리 번들·HTTP 및 환경/프록시 경계 |
| IndexedDB를 직접 참조하는 파일 | 10 / 220 | 로컬 저장소와 스냅샷, 기기/계정·세대 변경, 오프라인과 재전송 |
| 파일·정적 자산 읽기 | 21 / 321 | 문서/정적 자산/worker와 fixture 포함 |
| COMMON-UI-PREVIEW 대표 파일 | 1 / 5 | 공통 상호작용, 홈 완료, 확장·기록·등급 |

교차 유형 수치는 대표 파일의 전체 사례 수다. 같은 파일이 여러 유형에 속한다. Hook과 캐시는 `statistics-periods`, `record-detail-cache`, `workout-tab-refresh`의 논리 그룹을 확인했다. 운동 시작·저장·인계는 `workout-local`, `workout-online`, `workout-sync`, `workout-finish`와 브라우저 그룹이 각각 다른 계층을 보호한다. Vitest, Jest, jsdom, Playwright, React Testing Library는 현재 설정에 없다. 실제 브라우저는 Chrome 실행 파일과 CDP의 격리 프로필을 사용한다. [npm 설정](../../../package.json) · [Frontend 테스트 지침](../frontend.md#16-테스트-규칙) · [화면 전환 검증](../screen-transitions.md)

### 서버

| 범위 | 클래스 | 실제 사례 |
|---|---:|---:|
| 전체 Java 테스트 소스 | 127개 파일 | 95개 JUnit 클래스, 지원 파일 32개 |
| JUnit 테스트 정의 | 95 | 1,001개 메서드, 그중 파라미터 113개 |
| Gradle `test` | 48 | 460건, 두 MVC slice와 DB 없는 계산·서비스·DTO·입력 검증 포함 |
| Gradle `integrationTest` | 48 | 1,018건, `postgres` 태그와 Testcontainers·Spring·HTTP 포함 |
| 두 태스크 합집합 | 95 | 1,478건. `BaselineTrainingPlanTests`만 클래스 공유, 메서드는 서로 다른 태그 범위 |

소스 기준 `@WebMvcTest` 2클래스, `@SpringBootTest` 2클래스, `@Testcontainers`와 `@Container`를 직접 선언한 테스트 클래스는 각각 45개다. 그 밖의 Spring 서버는 `SpringApplicationBuilder` 등으로 수동 기동한다. `@DynamicPropertySource` 2클래스, `@DirtiesContext`, `@DataJpaTest`와 테스트 선언부의 `@Transactional`은 0개다. Repository·DB·Flyway는 PostgreSQL 그룹 내 실제 SQL과 HTTP를, Service는 순수 계산과 전체 트랜잭션 양쪽을 검사한다. 인증·계정·개인정보, 데이터 세대, 세션·정정과 승인, 동시성·멱등성, 카탈로그와 fixture는 부록에서 클래스별로 표시했다. 같은 정책도 UI, 전송, 실제 HTTP, DB 커밋이 잡는 실패 유형은 다르다. [빌드 설정](../../../../overload-server/build.gradle) · [Backend 현재 상태](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황) · [테스트 환경](../../../../overload-server/docs/engineering/test-environment.md)

### 주요 현행 명령

| 명령 | 목적·현재 사용처 | 실행 범위와 환경 | 중복과 소요 시간 |
|---|---|---|---|
| `npm run test` | PWA 전체 회귀 | 66개 파일·1,098건, Node·Chrome, 격리 HTTP·브라우저 프로필 | 대상 파일/이름 집중 검사를 포함. WORK 03 432.103초 |
| `node --test tests/preset-review.test.mjs` 또는 `node --test --test-name-pattern='isolated HOME' tests/preset-review.test.mjs` | 브라우저/스크롤 집중 | 파일은 7개 상위, 이름 제한 시 1개. 격리 Chrome·Preview | 전체의 부분집합. WORK 02/03 단일 검사 83.183~84.204초 |
| `node --test --test-name-pattern='<시나리오>' tests/common-ui-preview.test.mjs tests/settings-reload.test.mjs` | 특정 공통 UI·업데이트 | 이름과 파일에 따른 부분집합. `OVERLOAD_COMMON_UI_REVIEW_URL`과 `OVERLOAD_UPDATE_BASELINE`/`OVERLOAD_UPDATE_TARGET` 등은 별도 배포 산출물의 검증 환경 선택 | 합성 실행과 실제 배포 확인은 같은 케이스가 일부 겹치지만 파일·worker·서버 정책 경계가 다름. WORK 03 배포 게이트 24건 28.210초 |
| `npm run lint` · `node node_modules/typescript/bin/tsc -b` · `npm run build` | 정적 분석·타입·산출물 | `eslint .`, TS 프로젝트 참조, 프로덕션 `tsc -b && vite build` | 테스트 케이스 0. 같은 입력·같은 작업에서 build 안의 `tsc -b`와 별도 타입 검사의 중복 여부 확인 |
| `npm run review:lan` · `npm run review:common -- status/check/start/stop` | LAN UI 또는 PC 4175·LAN HTTPS 4176 사용자 검수 | 실제 검수 계정과 게이트웨이/Spring/전용 PostgreSQL. Health·버전·파일 해시는 검수 단계에서 별도 확인 | 테스트 명령과 역할이 다름. WORK 03 산출물 34개 확인, 배포·재시작·해시 자체의 순수 시간 자료 없음 |
| `.\gradlew.bat test` | 서버 기본 회귀 | JDK 25, 비-`postgres` 460건/48클래스 | `integrationTest`와 케이스 중복 없음. `check`와 `build`가 포함 |
| `.\gradlew.bat integrationTest` | 전체 PostgreSQL 회귀 | JDK 25, Gradle 9.8.2, Docker, PostgreSQL 18.6 격리 인스턴스, 1,018건 | WORK 02 변경 전 15분, 변경 후 `test integrationTest` 7분 45초 |
| `.\gradlew.bat integrationTest --tests '*Deload*' --tests '*AppVersion*'` | 앱 버전·디로딩 집중 | PostgreSQL 164건. 이름 일치 클래스 161건과 그 밖의 메서드 3건 | 전체 통합의 부분집합. WORK 02 시간은 공식 로그에서 분리 확인 불가 |
| `.\gradlew.bat integrationTest --tests '*WorkoutSessionIntegrationTests'` | 운동 START/DRAFT/FINISH·기록·인계 | 전체 PostgreSQL 중 200건 | WORK 04 운동 세션 범위와 일치. 원래 필터는 로그에서 확인 불가. WORK 04 실행 로그 121초 및 117초 |
| `.\gradlew.bat check` · `.\gradlew.bat build` | 서버 전체 검증 / 전체 검증과 산출물 | `check`에 두 Test 태스크, `build`에 `check`와 패키징 | 동일 리비전·환경의 두 태스크를 앞서 수행했으면 실행 중복 또는 Gradle UP-TO-DATE |
| `.\gradlew.bat -I scripts/home-review.gradle homeReviewClasspath` → 문서의 격리 Java 실행기 → `node tests/fixtures/verify-v22-pwa.mjs <run-id> sync 3000` | 실제 Spring+OTP 대역+격리 DB+Chromium | 별도 브라우저 흐름. 동반 `verify-*` 스크립트는 성장·검색·계정·인계·루틴 파일·초기화·탈퇴 등 | 위 1,098건/1,018건과 별도 시나리오. 1회 격리 기동에서 호환하는 검사를 묶을 수 있음 |
| `.\gradlew.bat exerciseDbIntake` / `catalogLoad` / `baselineTraining` | 카탈로그·기준 데이터 검증/계획 및 명시적 적용 | 확인 가능한 검증·plan 모드와 격리 실행 옵션을 문서대로 사용. DB 적용 모드는 별도 작업 | JavaExec 도구로 JUnit 카운트 0. 소요 시간은 데이터·옵션에 따름 |

macOS/Linux의 서버 명령은 `sh gradlew`를 쓴다. 현재 CI 자동 검증 워크플로는 없다. [AGENTS 검증 및 CI](../../../AGENTS.md#13-testing-and-verification) · [표준 격리 브라우저](../../../../overload-server/docs/engineering/test-environment.md#v62-자동-테스트와-일회용-브라우저-fixture) · [검수 런처](../../../scripts/review/COMMON-REVIEW.md)

### 200 → 164 → 1,018 비교

| 회차 | 확인된 범위 및 결과 | 전체 PostgreSQL 대비 해당 실행에서 빠진 범위 |
|---|---|---|
| WORK 04 v0.2.2 | 보존 문서에서 `WorkoutSessionIntegrationTests` 200건 통과. Gradle 로그는 `integrationTest`와 성공 시간만 기록 | 운동 세션 외 47클래스·818건. 날짜 계획·통계·인증·Migration·알림 설정 등 |
| WORK 02 v0.3.2 | `*Deload*`, `*AppVersion*` 필터, 161/164. 비-`postgres` 460건 별도 통과 | 집중 클래스 외 854건. 전체 운동 세션, 루틴 쓰기, 일반 통계, 계정·스키마 등. 대상 목록은 부록 §8 |
| WORK 02-R01의 변경 전 `907ac01` | `integrationTest` 1,018건 중 1,003 통과. 이전 집중에서 실패한 3건과 그 밖의 12건 드러남 | 해당 태그 전체 실행 |
| WORK 03 v0.4.1 | 전체 `integrationTest` 1,005/1,018. 기본 `test` 460/460. WORK 03 서버 집중 2건은 전체 통합에 다시 포함 | 태그 밖의 실제 사용자 검수와 별도 Chromium 중심 통합은 별도 |

클래스 이름만 집계하면 161건이다. Gradle의 와일드카드는 클래스와 메서드 이름에 적용되므로 `StatisticsIntegrationTests` 두 메서드와 `BaselineTrainingPlanTests` 한 메서드가 추가된다. 세 메서드는 `907ac01`과 현재 HEAD에 모두 있다. 서버 `907ac01`부터 `011cf6a`까지 `build.gradle`의 태그/필터에는 변경이 없었다. 테스트 소스의 수정은 있었지만 1,018건 총수는 유지됐다. WORK 04와 WORK 02에서 `integrationTest`라는 이름을 공통으로 써도 실제 선택 집합은 달랐다. 별도 리포트 디렉터리는 필터가 아니지만 카탈로그와 V22 fixture의 실행 결과에 영향을 줬다. PWA는 v0.2.2 최종 1,096건과 v0.4.1 최종 1,098건을 서로 다른 버전 결과로 취급했다. 보존된 다른 WORK 04 실행에는 1,094건도 있다. v0.3.3→v0.4.1에서 증가한 두 사례는 공통 Preview의 기록 모드 전환과 `settings-reload`의 홈/기록 요청 범위 격리 하위 사례다. [Frontend 8.7](../frontend.md#87-v09-적용-범위와-구현-상태) · [WORK 04 문서](../../bug-reports/WORK04-BUG-01-safari-data-generation.md)

## C. 성능 기준값

| 검증 단계 | 실행 개수 | 실제 경과 시간 | 주요 비용 | 측정 조건 |
|---|---:|---:|---|---|
| PWA WORK 04 v0.2.2 전체 | 1,096 | 400.512초 | Node, Chrome·격리 번들 | `work04-r-full.log`, 2 워커, 캐시·부하 미기록 |
| PWA WORK 02 전/후속 전체 | 1,096 | 406.864 / 413.107초 | 전체 Chromium 포함 | v0.3.2 한 건 실패, v0.3.3 전부 통과 |
| PWA WORK 03 최종 전체 | 1,098 | 432.103초 | 브라우저 비중 집중 | `work03-pwa-final.log`, 2 워커, 캐시·부하 미기록 |
| WORK 03 실제 산출물 Chromium 게이트 | 24 | 28.210초 | 구/신 worker·재로드 보호, 기록·디로딩 | `work03-publish-gate.log` |
| WORK 03 Preview Vite 번들 | — | 1.84초 | Vite가 기록한 번들 단계 | `work03-review-build.log`, TS·프로세스 시작·공개 포함 전부의 시간이 아님 |
| WORK 02-R01 변경 전 서버 PostgreSQL | 1,018 | 15분 | 격리 PostgreSQL 전체, 실패 15 | `work02-r01-backend-baseline.log`, 작업 종료 문구 |
| WORK 02-R01 `test integrationTest` | 1,478 | 7분 45초 | PostgreSQL·기본 태스크, 실패 13 | `work02-r01-backend-verified.log`, 컴파일/리소스 up-to-date |
| WORK 02-R01 집중 교차 확인 | 3 | 47초 | 디로딩과 기준 복원 3건 | 두 PostgreSQL 클래스, 전부 통과 |
| WORK 02-R01 카탈로그·V22 깨끗한 실행 | 3 | 31초 | 격리 Spring·PostgreSQL | 카탈로그 통과, V22 2건 실패 |
| WORK 04 서버 기록 | 집중 | 121초 / 117초 / 11초 | 통합 태스크 실행 2회, 11초 실행은 UP-TO-DATE | 서버의 `work04-server-final`, `work04-r-server-final`, `work04-r-server` |
| 서버 HEAD `test integrationTest` 전체 | 1,478 | **890.343초** | Gradle 프로파일 889.940초, 컴파일 포함, PostgreSQL 13건 실패 | 새 소스 복사본, 기존 Wrapper/JDK/의존성/이미지, 1 Test 포크 |
| 서버 `integrationTest` 태스크 | 1,018 | **848.450초** | 파일 준비부터 회수 포함. XML suite 합계 819.716초, 케이스 합계 656.903초 | 48클래스, 1,005 통과. 실패 중 archive Git 결여 1건 별도 해결 |
| 서버 `test` 태스크 | 460 | 10.394초 | 기본 테스트와 MVC slice, suite 합계 7.348초, 케이스 합계 2.379초 | 48클래스, 전부 통과 |
| 서버 컴파일·리소스 | — | 22.605초 / 0.578초 | `compileJava` 10.873초 + `compileTestJava` 11.732초, 리소스 0.547초 + 0.031초 | 프로젝트 빌드 캐시가 비어 있는 첫 컴파일 |
| Gradle 시작·구성 | — | 시작 4.181초, 설정 0.059초, 프로젝트 로드 0.110초, 구성 1.289초 | Gradle profiler 구간 | Wrapper·의존성은 기존 cache 사용, `--offline --no-daemon` |
| 카탈로그 로더 집중 재실행 | 1 | 20.285초 | 이미 컴파일된 클래스와 표준 빌드 경로, 일회용 PostgreSQL | Git 메타데이터를 읽기 전용으로 연결, 1건 통과 |
| PWA 개발 집중 | 4 | 0.260초 | Node 인자 처리 및 테스트, runner 자체 0.160초 | 격리 HEAD, 버전·조회 제한 두 파일 통과 |
| TypeScript `tsc -b` | — | 8.945초 / 8.576초 | 입력 및 타입 검사 | 독립 복사본 첫 실행/즉시 반복, 둘 다 통과 |
| ESLint | — | 31.650초 | `eslint .` 스캔·규칙 실행 | 격리 HEAD 최초 실행, 통과 |

새 측정은 Windows 11 Pro, Ryzen 5 5600X 6코어/12스레드, RAM 약 31.9GiB에서 수행했다. Node는 24.13.0, JDK는 Temurin 25.0.5+8, Gradle 9.8.2, Spring Boot 4.1.2, Docker Engine 29.10.1이며 Docker Linux 환경에 12 CPU/약 15.6GiB가 보였다. PostgreSQL 이미지는 기존 `postgres:18.6-alpine`을 사용했다. Chromium은 보존 기록을 분석했으며 설치된 Chrome은 158.0.8127.108이다. 이전 실행 당시 Chrome 버전은 미확인이다. 프로젝트 출력과 캐시는 첫 복사본에서 비어 있었고 Wrapper·의존성·Docker 이미지는 기존 캐시를 사용했다. 서버 전체·PWA 집중·카탈로그 재검증은 순차로 수행했다. 기존 실행 컨테이너 6개를 관찰했고 호스트의 다른 부하를 수치로 계측하지 않았다. 실제 검수 DB는 사용하지 않았다.

PostgreSQL 태스크 848.450초 중 개별 JUnit 사례 합계는 656.903초(77.4%)다. 사례 밖 suite 차이는 162.813초(19.2%), suite 밖 태스크 차이는 28.734초(3.4%)다. 클래스 준비·정리와 runner 비용은 차이에 포함될 수 있고, `@BeforeEach`와 실제 테스트가 일으키는 DB/컨텍스트 비용 일부는 개별 사례 시간에 이미 포함된다. 로그에는 PostgreSQL 시작 45회·합계 118.705초, Flyway 적용 70회·실행 합계 44.681초, Spring 시작 메시지 35회·합계 85.237초, Hikari 시작 35회가 남았다. 기본 태스크의 두 MVC 시작 메시지는 2.441초·0.709초였다. `WARN` 설정의 클래스는 시작 로그를 생략하므로 이 수치는 관찰 하한이다. Spring 시작 시간 안에 Flyway와 풀 시작이 포함될 수 있다. 전체 준비/정리, fixture 데이터 생성·삭제, Docker 데몬 시작, 순수 assertion, Spring 캐시 적중/미스는 이번 로그만으로 분리할 수 없다.

기존 v0.4.1 검수 기록은 앱 문서·릴리스 ID·worker·34개 파일 해시 결과를 제공한다. 타입 검사, ESLint, 정적 해시, 배포 및 재시작, 이전 HEAD 복사, 실패 조사에 걸린 과거 별도 시간은 확보하지 못했다. 로그 수정 시각의 차이는 작업 시간으로 사용하지 않았다. 전체 작업에서 실제 테스트가 차지하는 비율은 PWA 실행·서버 실행이 서로 겹쳤는지 확인할 자료가 없어 확정할 수 없다. WORK 03에서 설정을 바꾼 전체 PWA 로그도 262.851초·757건과 430.155초·1,082건이 남아 있다. 둘 다 실패·발견 수가 달라 독립 베이스라인으로 쓰지 않았다. 757건 로그에 Chrome의 `DevToolsActivePort` 파일 준비 실패가 반복된다. 브라우저 부모가 시작에서 실패하면 브라우저 안에서 수집하는 하위 사례 수까지 줄어들 수 있다.
## D. 느린 테스트와 병목 집중도

전체 순위는 부록 §3~7에서 PWA 파일 20개·개별 30개, 서버 PostgreSQL 클래스 20개·개별 30개와 기본 태스크 상위 10개를 제공한다. 목적, 가용한 코드상 비용 단서, 개선 후보와 위험도를 함께 표시했다.

- PWA 상위 5·10·20개 파일은 최상위 테스트 합계의 각각 **87.9%·99.1%·99.8%**다. 공통 Preview의 `independent common UI preview renders reusable controls and handles interaction` 한 건이 213.317초를 사용했다. `preset-review`의 스크롤 실패 시나리오는 92.643초이며 단독 통과는 83.515초 전체 경과였다. 각각 UI 전체 조작 묶음과 브라우저·비동기 상태를 포함한다.
- PWA의 대표 고정 대기는 스크롤 시나리오의 150ms·130ms·1,100ms, 설정 검사 420ms, 토스트 만료와 CDP 폴링이다. 스크롤 실패의 해당 폴링 한도는 12초다. 제품 시간 계약을 검증하는 경과 대기는 유지해야 한다. 전체 고정 대기·재시도 합계는 원본 이벤트 타임라인이 없어 미계측이다. [스크롤 검사](../../../tests/fixtures/workout-swipe-checks.mjs) · [공통 UI](../../../tests/common-ui-preview.test.mjs) · [설정 브라우저 테스트](../../../tests/settings-reload.test.mjs)
- PostgreSQL 상위 5·10·20개는 suite 시간의 **44.8%·58.2%·75.8%**다. `PostgresMigrationTests` 169.431초/30건과 `AccountProvisioningIntegrationTests` 81.025초/14건에서 PostgreSQL 시작이 각각 25·14회 로그에 남았다. 계정 검증은 Flyway·Spring도 각각 14회 기록됐다. 반면 `WorkoutSessionIntegrationTests` 200건의 suite 시간은 59.838초다. 사례 수보다 준비 단위가 시간에 큰 영향을 주는 직접 비교다.

## E. 기존 실패 검토

### E1. PWA 운동 종목 전환 스크롤

실패한 `preset-review.test.mjs`의 `isolated HOME, ROUTINE, SETTINGS, CATALOG and WORKOUT previews support their workflows`는 실제 Chromium으로 버튼·스와이프 전환, 휴식·세트·메모·타이머를 보존하는지 검사한다. 320/375/393/430px에서 이전 위치 또는 새 문서 최대값으로 클램프돼야 한다. WORK 03 로그는 배너를 숨긴 루프 뒤로 스와이프한 시점이며 종목 표시까지 성공했다. 이전 309px, 새 문서 최대 622px, 관측 182px, 뷰포트 320×852였다. 따라서 기대는 309px였다. 50ms 단위 폴링이 12초 안에 이 상태를 관측하지 못했다. WORK 02 v0.3.2도 같은 조건에서 실패했다. v0.3.3 전체와 제한 단독 두 회는 통과했고 WORK 03 제한 단독도 통과했다. 문서의 7건 파일 단독과 보존된 1건 이름 제한 실행은 별개다.

이 검사는 실제 timer·RAF·DOM·CDP 터치 이벤트를 사용한다. jsdom, fake timer, 스크롤 API mock은 이 경로에 없다. 프로필과 HTTP 포트는 실행마다 격리되고 소유한 브라우저·서버는 `finally`에서 닫힌다. 파일 내 기본 Vite 번들은 캐시한다. 주요 교차 가능성은 두 파일 프로세스의 Chrome/CPU 부하, 같은 시나리오 안의 포커스와 viewport 변경·앞선 스크롤, RAF/애니메이션 종료와 `WorkoutFrame` `useLayoutEffect`의 측정 시점이다. 기록된 `active: null`은 `aria-label` 조회 결과여서 브라우저 포커스가 없었다고 확정할 수 없다. 제품과 Preview가 `WorkoutFrame`을 공유하므로 실제 운동에서의 회귀 가능성이 남는다. 일회용 브라우저로 문제의 320px 버튼→스와이프만 반복하며 이전 위치 캡처부터 렌더·복원·최종 paint를 기록하는 방법을 제안한다. 현재 한도와 클램프 단언은 유지한다. [테스트 본체](../../../tests/preset-review.test.mjs#L18) · [실패 위치](../../../tests/fixtures/workout-swipe-checks.mjs#L286) · [복원 효과](../../../src/features/workout-flow/WorkoutFrame.tsx#L97) · [스와이프 전이](../../../src/features/workout-flow/ExerciseSwipe.tsx#L99)

### E2. PostgreSQL 기존 12건

아래 최초 확인은 확보한 비교 자료의 가장 이른 실패다. `907ac01` 변경 전 전체 로그에서 12건 모두 확인된다. WORK 03 HEAD 비교와 깨끗한 V22 보강 검사로 교차 확인했다. 새 실행은 이전 HEAD 비교를 다시 수행하지 않았다. 실행 순서가 원인이라는 증거는 없다. 실패가 뒤쪽 보호 단언을 건너뛰게 하는 경우를 별도로 적었다.

| 검사 | 기대 → 실제 | 현재 근거·판정 | 후속 검증과 위험 |
|---|---|---|---|
| `JpaJdbcCompatibilityIntegrationTests.tx02JdbcSeedIsReadableThroughJpaWithoutChangingIdsSettingsOrSchema` | 재시작 전후 행·이력 유지, 이력 69개 → 73개 | V73은 현행. 고정 수치가 이전값, 앞선 행/체크섬 등 보존 책임은 유효 | 비교용 시점/마이그레이션 집합에서 검증, 재시작 불변성 유지. 중간 |
| `StatisticsIntegrationTests.readsAreReadOnlyRepeatableAndHaveFixedQueryCountWithoutWorkoutActivityUpdates(false)` | SELECT 12 → 13 | 계정·세대·read-only REPEATABLE READ와 고정 조회량 보호는 유효. 추가 조회 발생은 확인, 최신 집계에서 필수인지 미확정 | SQL 유형을 대조해 정확한 한도와 N+1/무쓰기 보존. 중간 |
| 같은 메서드 `(true)` | SELECT 13 → 14 | 일정 적용 표본에도 동일하게 1개 늘어남. 제품 성능 회귀 가능 | 일정 유무 두 경계를 둘 다 유지. 중간 |
| `RoutineIntegrationTests.simultaneousPostWithSameFixedIdsCreatesOneAggregateOnly` | 201 + 409 → 500 + 500 | 실 DB 동시 커밋/중복 보호. 서비스가 동일 계정의 `FOR UPDATE`를 먼저 얻는데 fixture는 락 뒤 중복 조회에서 두 요청이 동시에 도착해야 진행됨. 이 위치에서 테스트가 만든 대기는 구조적으로 충돌 | 계정 잠금 전에 시작을 동기화하고 201/409·DB 최종 행 수 검증을 복구. 실제 제품 결함 여부는 그 결과로 판단. 높음 |
| `RoutineIntegrationTests.foreignResourcesStaleGenerationDeletedExerciseAndInactiveRestoreAreRejected` | 두 번째 계정 OTP 202 → 400 | 로그인에 `auth_identities.subject`의 저장값을 다시 전달하는 fixture 경로. `subject`는 이메일 HMAC 조회값이고 OTP 로그인은 합성 이메일 원문을 요구 | 합성 원문을 소유한 fixture에서 OTP 진행 후 404·409·무변경까지 확인. 높음 |
| `WorkoutReadIntegrationTests.generationAndDataShareOneReadOnlyRepeatableReadSnapshot` | 기본 첫 구간 180초 → 210초 | 현행 신규 계정 기본이 210초. 스냅샷 세대 확인 후 여기서 멈춰 트랜잭션·쿼리 및 최신 읽기 단언을 건너뜀 | 서로 다른 값을 명시 시드하고 실제 독립 커밋·트랜잭션 경계 유지. 높음 |
| `WorkoutReadIntegrationTests.twoAccountsSettingsAreIsolated` | 소유자 180초 → 210초 | 기본값 차이. 두 번째 계정 99초 단언 이전에 종료 | 두 계정에 구별되는 값을 명시 시드하고 응답의 계정/값 둘 다 확인. 높음 |
| `WorkoutReadIntegrationTests.actualSqlMappingFailureIs500WithoutSqlLeakage` | 스키마 복구 후 180초 → 210초 | 500 코드와 응답의 SQL 미노출 확인 뒤 기본값에서 실패 | 복구 후 정상 읽기는 유지하고 기본값 의존을 줄임. 중간 |
| `RequestIdHttpTests.csrfSession204Rotation403AndLogoutKeepAuthenticationContracts` | `userId`만 포함한 JSON → 등급 필드가 포함된 응답 | 계정 등급 포함은 현행. 전체 문자열 비교가 세션 200·보안 헤더·기존 CSRF 거절·로그아웃 확인을 막음 | JSON의 필요한 필드와 정확한 계정 등급, 기존 쿠키/CSRF/종료 단언 유지. 높음 |
| `RequestIdHttpTests.existingOtp202AndAdvice400BodiesRemainUnwrapped` | OTP 요청 202 → 500 | fixture가 `otp.request`를 스텁하나 현재 컨트롤러는 `requestLogin`과 반환 객체를 사용. 500은 오래된 mock과 일치 | 현행 mock 반환과 202/400 본문·추적 헤더 유지. 실제 OTP 통합 경로도 별도 보호. 높음 |
| `V22BrowserEnvironmentIntegrationTests.currentSchemaCatalogAndRealOtpSmokeUseOnlyFreshDatabaseAndCloseIt` | 이력 62 → 깨끗한 실행 73 | 현행 fixture는 V73으로 기동. 별도 경로에서는 그 전에 overlay 검사에서 실패하기도 함 | 최신 migration 집합과 실제 OTP·격리 컨테이너 종료 유지. 중간 |
| `V22BrowserEnvironmentIntegrationTests.failureAfterMigrationAndHttpPreparationClosesApplicationAndOnlyItsOwnContainer` | 실패 결과의 이력 62 → 깨끗한 실행 73 | 별도 경로의 `result.json` 없음은 더 앞선 preflight 실패에 부합. 표준 환경에서 강제 실패 후 정리까지 보호해야 함 | 실패 단계와 결과 파일·컨테이너 종료를 따로 확인. 높음 |

[서버 현재 상태](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황) · [세션·등급 계약](../../../../overload-server/docs/engineering/security-session.md) · [휴식 기본값](../../../../overload-server/docs/api/workout-online-write.md) · [통계](../../../../overload-server/docs/api/statistics.md) · [루틴](../../../../overload-server/docs/api/routine-management.md) · [V22 테스트](../../../../overload-server/src/test/java/com/overload/testfixture/V22BrowserEnvironmentIntegrationTests.java)
### E3. 두 카탈로그 테스트의 실행 경계

`ApprovedCatalogNormalizationIntegrationTests.normalizedSeedUsesOneShoulderExerciseAndIndependentEquipmentInBothRoutinePlacements`는 `V22BrowserEnvironment.start`를 호출하므로 `application-v22-browser.properties`가 클래스패스의 `/build/resources/test/` 아래에 있다는 문자열 검사를 먼저 통과해야 한다. Gradle의 표준 `processTestResources` 경로에서는 통과한다. `buildDirectory`를 바꾼 이전 실행에서는 클래스패스에 테스트 리소스가 있어도 문자열에 맞지 않는다. `OVERLOAD_` 등 금지 환경 이름을 남기면 별도의 `Clean child environment required` 검사에 걸린다. 또한 이 테스트는 문서 fixture를 저장소 루트 상대 경로로 읽는다. 이전 비교의 `CatalogLoadIntegrationTests` 실패는 다른 케이스이므로 승인 카탈로그 정상화 검사와 합산하지 않았다. 보호 기능 자체는 테스트 프로필이 실제 서비스에서 기동되지 않도록 하는 점이다. 테스트 리소스의 명시적 표식과 표준 격리 작업 디렉터리로 로컬 경로 조각 의존을 개선하고, 금지 환경·실제 경계는 그대로 검증하는 방안을 제안한다. 제품 카탈로그 로더의 경로 문제로 이어진 근거는 없다. [테스트 fixture guard](../../../../overload-server/src/test/java/com/overload/testfixture/V22BrowserEnvironment.java#L75) · [정상화 검사](../../../../overload-server/src/test/java/com/overload/testfixture/ApprovedCatalogNormalizationIntegrationTests.java#L19)

**이번 계측의 카탈로그 교차 확인.** 전체는 1,005/1,018이었다. `ApprovedCatalogNormalizationIntegrationTests`는 표준 리소스 경로에서 통과했고 위 12건은 모두 재현됐다. 나머지 한 건인 `CatalogLoadIntegrationTests.validatesPlansRollsBackReplaysAndProtectsCatalogVersions`는 `git archive` 복사본에 `.git`이 없어서 `Run the loader from the Backend Git checkout`에서 실패했다. 동일 산출물·파일에서 Git 메타데이터를 읽기 전용으로 지정한 20.285초 집중 재실행은 1/1 통과했다. 이 한정 재실행 결과는 전체 실행의 원래 1,005/1,018 기록과 별도로 남긴다. [카탈로그 revision 확인](../../../../overload-server/src/main/java/com/overload/overload_server/catalog/CatalogLoadCommand.java#L273) · [카탈로그 로더 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/catalog/CatalogLoadIntegrationTests.java#L31)

## F. 유효성 분류

부록의 모든 66개 PWA 파일과 95개 서버 테스트 클래스에 기본 판단을 붙였다. 아래 수치는 파일·클래스의 기본 행과 선별한 논리 그룹을 구분해서 기록한다. 판정은 현재 소스와 유지 계약을 기반으로 한다. KEEP은 작성한 회귀 경계를 보존한다는 평가다.

| 분류 | 후보 규모 | 근거 |
|---|---:|---|
| KEEP | 기본 행 56 PWA + 82 서버 | 순수 수치·승인·계정/세대·세션·실제 DB·SW 등 현재 보호를 유지. 아래 후보 파일의 나머지 보호 사례도 포함 |
| STRENGTHEN | 2 논리 그룹 | 루틴 동시 쓰기는 실제 락과 결과 행·응답 코드, 스크롤은 Preview와 서명된 앱의 같은 전이에서 viewport·포커스·복원 진단 |
| MERGE | 1 논리 그룹, 2 브라우저 사례 일부 | TEST/FREE/PLUS 계정 등급 표시와 비-PLUS 시연 접근의 같은 단언 후보. 각 페이지의 독립 조작과 권한 검증을 유지 |
| REWRITE | 서버 5클래스 내 대상 메서드/fixture | `JpaJdbcCompatibilityIntegrationTests`, `WorkoutReadIntegrationTests`, `RequestIdHttpTests`, `V22BrowserEnvironmentIntegrationTests`, `ApprovedCatalogNormalizationIntegrationTests` |
| OPTIMIZE | PWA 10파일 + 서버 5클래스 | Chromium/SSR·DB 기동 반복의 측정·fixture 개선 대상. 고유 계약과 계층 유지 |
| REMOVE | 0 승인 후보 | 전체 파일 또는 케이스가 폐기된 규격만 검증한다고 입증한 대상이 없음. 오래된 숫자와 fixture는 해당 단언/준비의 REWRITE |
| INVESTIGATE | 서버 3클래스 내 대상 그룹 + PWA 스크롤 세부 | 통계 SELECT 증가, 루틴 동시 쓰기/외부 계정 fixture, 카탈로그 로드의 과거 부수 실패, 스크롤의 실제 원인 |

- **MERGE 범위.** `common-ui-preview.test.mjs`의 `common preview switches account tier across settings, videos and deload at three widths`와 `preset-review.test.mjs`의 `account tier and exercise demo layout follow the authenticated tier at narrow widths`는 실제 DOM의 공통 등급 표기 및 영상 잠금 단언을 반복한다. 한 Chromium fixture에서 동일 상태의 재검증을 줄이는 후보로만 남긴다. 공통 Preview의 디로딩 자격·경로 이동, 프리셋 fixture의 public 상태·세로/가로 영상 배치, 서버의 TEST/FREE/PLUS 판정과 요금·영상 API 권한은 고유 경계다. 대체 브라우저 검증에 이 상태를 매핑한 뒤에만 통합한다. [공통 Preview 등급](../../../tests/common-ui-preview.test.mjs#L32) · [계정 등급과 영상 레이아웃](../../../tests/preset-review.test.mjs#L25)
- **혼재 파일.** `WorkoutReadIntegrationTests`는 E2 세 메서드의 오래된 기본값 의존만 재작성 후보이고, 나머지 읽기 오류·계정/세대·버전·독립 트랜잭션은 유지한다. `StatisticsIntegrationTests`는 두 SELECT 수 사례만 조사하고 WORK 03의 기록 분리·실제 집계를 유지한다. `RoutineIntegrationTests`는 E2의 두 메서드만 진단한다. `preset-review`는 스크롤 시간초과를 안정화하고 다른 프리셋·메모·기기별 너비 검증은 유지한다.
- **단순화 후보.** `WorkoutReadIntegrationTests`에서 `@ValueSource(strings={SETTINGS})`만 남은 여섯 개 선언은 여러 엔드포인트로 실행되던 형태의 흔적이다. 예를 들어 `arbitraryQueriesAndGetBodiesAreRejectedWithoutWorkoutSql`와 `securityExceptionsStillReachExistingSecurityHandlers`는 단일 `@Test`로 표현할 수 있지만 보호 동작과 실제 실행 수는 유지된다. 낮은 효과이므로 주요 최적화 뒤로 둔다. [읽기 검사](../../../../overload-server/src/test/java/com/overload/overload_server/workout/WorkoutReadIntegrationTests.java)
- **중복처럼 보이는 보호.** `pwa-offline`과 `settings-reload`의 START/업데이트 차단은 각각 함수·저장소 계약과 브라우저 워커·다중 창 전이를 보호한다. `workout-sync`와 서버 세션 테스트는 각각 미확정 요청의 원본 보존과 서버의 재전송·락을 보호한다. `statistics`와 서버 계산/통계 통합도 표시와 실제 집계의 경계가 다르다. 파라미터 행의 입력과 의미가 다른 V10 업그레이드, OTP 실패, 고정밀 수치 및 계정/세대 검증도 함께 유지한다.
- **같은 값의 계약 검증은 정렬한다.** WORK 03 기록 탐색에서는 SSR에서 API 변환·문구·정밀도를, 브라우저에서 달력 이동·포커스·탭 결과 게시를, PostgreSQL에서 실제 날짜와 디로딩 귀속·집계를 보호한다. 중량 승인, 순수 BODYWEIGHT 부하, 실제 유산소 측정, 조회/쓰기 경계, 논리 삭제와 복구, 다중 창 워커 전이는 고유 실패 조건이 있는 한 최적화 전후 모두 실행한다.

## G. 실행 구조와 개선안

### 서버

Gradle 두 태스크의 동작은 현재 순차이며 각 Test 태스크의 Gradle 테스트 포크 기본값은 1이다. JUnit 병렬 활성 설정은 확인되지 않았다. `@SpringBootTest`/`@WebMvcTest`는 Spring Test의 캐시를 사용할 수 있지만, 두 slice 설정은 다르고 일부 통합 테스트는 `SpringApplicationBuilder`를 직접 호출해 같은 TestContext 캐시를 사용하지 않는다. `@DirtiesContext`가 없으므로 강제 캐시 폐기 최적화를 가정할 이유가 없다. 캐시 적중·미스 수는 기록되지 않았다. 인스턴스 `@Container` 선언은 메서드 호출 단위, 정적 선언은 클래스 단위로 PostgreSQL을 준비한다. 수동 격리 환경이 자체 컨테이너를 만들기도 한다. `@BeforeEach` 32클래스·`@BeforeAll` 27클래스가 확인되며 계정, 인증, fixture 생성과 DDL 초기화 범위는 클래스별로 다르다. V22의 별도 일회용 경계 외에 공통 재사용 컨테이너 설정은 발견하지 못했다.

클래스 공유 전에 `WorkoutReadFixtures.observer`, 정적 clock·대역, 데이터 소유자와 계정별 잠금, 같은 포트·프로필의 전역 상태를 확인해야 한다. 읽기/순수 DTO는 작은 fixture 또는 Spring slice 검증과 분리할 여지가 있다. 동시성·멱등성·락·커밋·마이그레이션·세션 보안·재시작 지속성은 별도 실제 DB 커밋과 연결이 필요하다. 공통 롤백 정책을 일괄 도입하면 다른 연결의 가시성과 종료 후 지속성을 검증하기 어렵다. [서버 테스트 지침](../../../../overload-server/docs/engineering/backend.md#13-테스트-규칙) · [검수 환경](../../../../overload-server/docs/engineering/test-environment.md#환경-선택)

### PWA와 검수

Vite의 `review-server.mjs`는 파일 프로세스 안에서 같은 엔트리 번들을 Map에 캐시한다. 별도 Node 파일이나 실행 사이에는 공유되지 않는다. 각 브라우저 목적에 맞는 프로필과 HTTP 서버가 있으며 Chrome 종료와 프로필 회수 비용이 있다. `settings-reload`는 업데이트 경계와 같은 사용자 표본을 쓰더라도 Service Worker 등록, 구버전→신버전, 복수 창의 역할을 유지해야 한다. 폴링은 상태 확인을 위한 경우와 폰트·레이아웃·이벤트를 기다리는 경우로 나뉜다. 외부 서비스 대신 loopback fixture/API 대역이 주로 쓰이고, `verify-*`가 실제 Spring과 DB 경계를 검증한다. SSR과 브라우저가 같은 표시를 확인하더라도 실제 조작·포커스·저장·클램프는 브라우저로 유지한다. [Preview 번들 캐시](../../../tests/fixtures/review-server.mjs#L26) · [PWA 배포 정책](../pwa-updates.md)
| ID | 개선 대상 | 확인된 문제 | 개선 방법 | 예상 효과 | 위험도 | 우선순위 |
|---|---|---|---|---|---|---|
| 01 | POST 루틴 동시성·인증·격리 | 실패와 조기 종료로 커밋·소유권·로그아웃 일부 보호가 확인되지 않음 | 현재 계정 락과 결과의 경계에서 동시성 fixture 복구, OTP 및 기대값 수정 | 품질 우선. 현재 배리어 대기 절약 가능, 개선 시간 미측정 | 높음 | 1 |
| 02 | 스크롤 Chromium | 같은 스크롤 조건으로 전체에서 두 회 실패. WORK 03 최종 한 건 92.643초 | 문제 루틴과 viewport를 작은 격리 검증으로 분리, paint·포커스·클램프 기록 | 실패 분석 범위 축소, 시간 절약은 미측정 | 높음 | 1 |
| 03 | 반복 PostgreSQL·Flyway·Spring | **PostgreSQL 시작 45회·118.705초, Flyway 적용 70회·44.681초, Spring 시작 35회·85.237초 관찰** | 비파괴적인 공유 후보부터 비용을 비교. Migration·실제 커밋·락은 격리 유지 | 아래 계측값은 개선 상한 추정에 필요한 관찰치. 중첩 비용은 중복 합산하지 않음 | 높음 | 2 |
| 04 | Vite/Chromium 준비 | 상위 5개 파일 누적 87.9%, 프로세스 간 번들 캐시 중복 가능 | 동일 엔트리·빌드 경계의 산출물을 재사용하고 파일별 compile/launch/ready를 계측 | 가장 큰 브라우저 비용에 집중. 절약 초는 미측정 | 중간 | 2 |
| 05 | Preview 등급과 레이아웃 중복 | 동일 계정 등급·시연 잠금 단언이 두 경로에서 반복 | F절의 동등 단언 통합. 고유 뷰포트, 권한, 세로/가로 영상은 유지 | 잠재 기동/조작 감소. 정확한 절약 시간 미측정 | 중간 | 3 |
| 06 | 격리 경로와 test report | 리포트 저장과 `buildDirectory` 변경이 섞여 overlay를 깨뜨림 | 리포트 이동이 필요하면 출력만 분리. 표준 classpath 구조 또는 리소스 표식 사용 | 카탈로그/V22 환경 오탐 및 불필요 재실행 감소 | 중간 | 1 |
| 07 | PATCH 검수 단계 | 좁은 조정에도 전체·HEAD 비교를 반복하면 같은 테스트를 다시 수행 | 변경 파일/계약의 영향도와 검증 증거로 Level 선택. 동일 산출물 재사용 | 실행 하나를 피할 때에만 PWA 최대 한 회 432초, 서버는 실측 한 회 분량. 총 개선 예측은 별도 측정 | 중간 | 2 |
| 08 | 배포·재시작·해시 | 테스트·실제 배포·저장소 epoch 검증을 문서에서 한 결과로 쓰기 쉬움 | 번들/worker/릴리스 ID 고정, 정적 파일 검사 1회와 도메인별 브라우저, 필요한 서버만 교체 | 동일 산출물 반복 제거, 기존 검수 데이터·배포 보호 유지. 절약 초 미측정 | 중간 | 3 |

단순 UI 피드백 때 PostgreSQL 전체를 반복할 필요는 코드 변경의 계약 의존으로 판단한다. 변경 없는 서버를 다시 조립·기동하거나 동일 DB를 초기화하는 단계는 런처에서 실제 변경 여부를 확인한 뒤 대상으로 고른다. 이전 HEAD 격리 비교는 동일 실패의 보존 증거가 없고 변경 관련성을 판정해야 할 때 가치가 크다. 폭 320·393·1280 같은 경계는 공통 부품에서 검증하되, 실제 화면의 고유 줄바꿈·터치·키보드·Safari safe-area 변화는 브라우저에서 확인한다. 사용자가 확인하는 PC/LAN과 일회용 검증 프로필의 결과는 검증 보고에 각각 표기한다.

## H. 검증 정책 제안

| Level | 시점 | 범위 및 비용 기준 |
|---|---|---|
| 1 | 개발 중 | 직접 변경 경계의 선택한 Node 파일/Gradle `--tests`, 필요한 타입·lint. PWA 집중 4건은 0.260초, 타입 검사 8.6~8.9초, 전체 ESLint 31.650초였다. 파일 지정 lint는 변경 범위 확인에 사용할 수 있으며 시간은 미측정이다. |
| 2 | PATCH 검수본 | Level 1과 영향을 받는 화면·공통 부품·도메인, 계약에 필요한 PostgreSQL, 프로덕션 번들·worker·해시·도달 경로. 변경 관련 Chromium은 WORK 03 24건 28.210초나 기능별 측정값을 기준으로 삼음 |
| 3 | WORK 마감 | PWA 전체 1,098, 서버 `test integrationTest` 1,478, 주요 도메인 간 흐름과 실제 검수 경계. WORK 03 PWA 432초 및 서버 격리 기준값 기준 |
| 4 | 정식 출시 | Level 3, 새/기존 DB Migration·백업/복구, 실제 환경·인증/보안·데이터 보호, 지원 브라우저/iPhone Safari와 설치형 PWA, 선택/필수 업데이트 및 오프라인·다중 창·실제 사용자 흐름. 실기기·운영 체크 시간 미측정 |

### 변경 유형과 승격

| 변경 유형 | 시작 등급 | 테스트/승격 | 비용 기준 |
|---|---:|---|---|
| 사용자 문구 | 1→2 | 문구 조건/로컬 컴포넌트, 검수 번들은 해당 화면·공개 문서 | 정적·작은 파일과 배포 파일 확인 |
| CSS·레이아웃 | 1→2 | 대표 뷰포트와 조작. 공통 프레임/키보드·운동 조작은 3 검토 | 관련 Chrome 시나리오 |
| 개별 컴포넌트 | 1→2 | 해당 화면 SSR/조작, 오류·로딩 경계 | 해당 파일 + 짧은 Chromium |
| 공통 UI | 2→3 | 공통 부품과 사용처, 포커스·터치·키보드·정정 보존 | 공통 Preview 묶음, 파일 누적 252초 사례 |
| 화면 조회·상태 | 2→3 | 캐시·취소·전환, 이전 화면·선택 유지. 공통 계정/세대나 진행 운동이면 3 | 조회 브라우저 파일, `workout-tab-refresh` 합계 41초 |
| 검색·필터 | 2 | 실제 API·범위·접근 권한 계약 변경 시 3 | 화면+대상 통합 |
| 통계 계산 | 2→3 | 계산 단위·집계 SQL·실제 정상/디로딩 데이터. 공통 집계·승인·데이터 귀속은 3 | 대상 서비스 단위와 PostgreSQL |
| API 계약 | 2→3 | 서버 HTTP/DB 및 PWA 전송+UI. 여러 기능 공통 또는 호환성 변화는 3, 운영 전환은 4 | 양쪽·대상 DB |
| DB 구조 | 3→4 | 업그레이드와 새 DB, 무결성·롤백·복구. 운영 이관·호환성은 4 | Flyway 전체·양쪽 회귀·실제 복구 |
| 인증·권한 | 3→4 | 세션과 OAuth/OTP, 요청/CSRF, 계정 격리 및 실제 브라우저. 출시/운영 계약은 4 | 서버·PWA와 실기기 |
| 운동 기록 저장 | 3 | 일반·디로딩, 정확한 승인, 실제 커밋·락·멱등성, 로컬 복구. 데이터 이동은 4 검토 | 세션 통합 200건 범위를 포함하고 관련 E2E 추가 |
| 오프라인·캐시 | 2→3 | 일반 조회 캐시 2, IndexedDB·세대·미전송 보호·재생은 3 | 단위+실제 IndexedDB/오프라인 브라우저 |
| PWA 업데이트 | 3→4 | 정적 증명, 이전/다음 worker, 필수/선택, 저장소·다중 창·Safari. 출시·사용자 강제 전환은 4 | 업데이트 브라우저와 실제 릴리스 검증 |
| 테스트 코드 | 1→3 | 수정한 파일/태스크 확인. 태그 분류·공통 fixture·캐시/작업자 변경은 양쪽 대상 전체의 발견 수 비교 및 3 | 변경 테스트부터 전체까지 |
| 문서 | 1 | diff·링크·필수 지침·현행 CLI 대조 | 소스 변경에 따른 회귀 비용 없음 |

**검증 결과 재사용.** HEAD와 작업 트리에서 검증한 입력, 저장소 양쪽 리비전, lockfile·JDK·Node·Chrome, 실행 명령·필터·태그·워커, DB 이미지·schema/fixture·테스트 프로필, 배포 해시·릴리스 ID를 남긴다. 전체 검증을 통과했고 해당 범위의 입력이 같을 때 그 검증 결과를 재사용한다. 변경된 경계는 영향을 다시 판단해 실행한다. `UP-TO-DATE`, 집중 검사 통과, 실패가 드러난 전체 실행, 실기기 대기는 각각 실제 상태로 보고한다. 알려진 기존 실패를 새 마감의 통과로 처리하지 않는다.

### 기존 명령의 표준 사용과 양쪽 AGENTS 반영 초안

새 래퍼 없이 현재 실행기를 사용한다. 아래 명령 조합은 이 보고서의 제안이며 명령 자체는 현행 실행기에 있다. Gradle 측정에서만 `--profile --console=plain`과 PowerShell `Measure-Command`를 함께 사용한다. 기록 목적의 격리 복사본에 리포트를 작성하고 cache·Docker 조건을 남긴다.

```powershell
# Level 1 PWA · 변경 경계의 파일과 빠른 검증
node --test tests/pwa-version.test.mjs tests/read-deadline.test.mjs
node node_modules/typescript/bin/tsc -b
npm run lint
# Level 1 서버 · 비-postgres 도메인 예
.\gradlew.bat test --tests '*DeloadWeeklyPolicyTests'
# Level 2 서버 · PostgreSQL 도메인 예
.\gradlew.bat integrationTest --tests '*Deload*' --tests '*AppVersion*'
# Level 2 PWA · 배포 앱 확인 명령은 별도 환경을 지정
node --test --test-name-pattern='PWA app update' tests/settings-reload.test.mjs
# Level 3 · 각 저장소에서 실행
npm run test
.\gradlew.bat test integrationTest
# 시간 계측 · 워커·타임아웃 설정은 표준과 동일
Measure-Command { npm run test }
.\gradlew.bat --profile --console=plain test integrationTest
```

> 공통 AGENTS 제13절 초안. 작업마다 변경된 경계의 Level을 보고한다. PATCH 검수 전 Level 2를 기본으로 적용하고 저장·인증·계정·스키마·서비스 워커 활동과 공통 핵심 변경의 영향에 맞춰 Level 3 또는 4로 올린다. WORK 마감은 전체 회귀를 수행하거나 동일 검증 입력으로 확보한 통과 증거를 재사용한다. 테스트 태스크의 실제 태그·필터·클래스·발견·실행 수와 경과 시간, 캐시/환경, 기존 실패, 버전/정적 배포 증거와 실기기 상태를 보고한다. 현행 데이터 보호 및 격리 환경과 사용자 데이터 보호를 유지한다. 저장소별 구체 테스트 명령은 해당 기술 문서와 실제 실행 설정을 따른다.

양쪽 AGENTS는 바이트 동일 사본을 유지하고, frontend/backend 테스트 규칙에만 기술별 예시를 둔다. `build`, `check`, `test integrationTest`의 중복 여부와 필터 명칭은 위 표를 기준으로 기술한다. [공통 AGENTS](../../../AGENTS.md#13-testing-and-verification)

## I. 후속 구현 순서

1. **보호 검증 복구.** 루틴 동시 충돌부터 E2 결과를 분리 재현하고 HTTP·저장 원본 보존을 확인한다. 다음으로 인증 mock, 계정 fixture, 기본값, V22·카탈로그 overlay 정리. 인증·커밋·동시성 위험이 높아 보호 조건을 먼저 확정한다.
2. **스크롤 불안정 해결.** 해당 조작을 좁혀 진단하며 네 너비와 포커스·클램프를 유지한다. 원인이 제품 쪽으로 확인되면 테스트와 제품 수정의 결과를 각각 검증한다.
3. **측정 가능한 실행 구조 개선.** 서버의 인스턴스 DB/Spring 기동과 PWA 공통 Preview·설정 테스트를 우선 비교한다. 라이프사이클 지표와 이전 기준값을 기록한다. 병렬화는 공유 상태를 안전하게 격리할 근거를 갖춘 뒤 평가한다.
4. **유효성 정리.** E2의 앞선 단언 및 단일 파라미터 정리와 공통 UI 동등 단언 통합을 작은 변경으로 검증한다. REMOVE는 추후 현재 계약의 대체 검증을 입증한 경우만 검토한다.
5. **명령·문서와 전후 비교.** 영향도 매트릭스와 증거 재사용 기준을 확정하고 양쪽 문서에 반영한다. 동일 환경·동일 보호 경계로 전후 경과·초기화·실패·발견 수를 측정한다. 검수 주기, 필수 승격, 남은 실패의 마감 기준은 후속 범위 승인 시 결정한다.

## J. 근거, 실행과 최종 상태

- PWA의 `logs/work04-r-full.log`, `work02-v032-pwa-tests.log`, `work02-r01-pwa.log`, `work02-r01-swipe-*.log`, `work03-pwa-final.log`, `work03-preset-review-recheck.log`, `work03-publish-gate.log`, `work03-review-build.log`, `work03-server-{head,final}-comparison.json`, `work03-server-focused.json`을 사용했다. 서버의 `logs/work04-*-server*.log`, `work04-server-final.log`, `work02-r01-backend-{baseline,verified,focused,clean,v22}.log`, `work02-r01-test-summary.log`, 기본·집중 XML을 대조했다. 과거 V31 전체 XML은 현행 집합과 수치가 달라 현재 순위에 합치지 않았다.
- 새 서버 측정은 HEAD를 `git archive`로 저장소 외부에 풀어 `.\gradlew.bat --offline --no-daemon --console=plain --profile --init-script <임시계측> test integrationTest`로 수행했다. 임시 스크립트는 XML 출력 캡처에서 테스트 stdout/stderr를 제외하고 Spring/Flyway/PostgreSQL 기동 로그의 수치만 수집했다. 암호·토큰·사용자 및 운동 원본은 보고서에 포함하지 않았다.
- 새 PWA 측정은 별도 HEAD 복사본에서 `node --test tests/pwa-version.test.mjs tests/read-deadline.test.mjs`, `node node_modules/typescript/bin/tsc -b` 2회 및 `node node_modules/eslint/bin/eslint.js .`를 실행했다. 4건과 정적 검사가 모두 통과했다. 전체 PWA·실기기·서비스 배포는 보존 결과만 사용했다.
- 시작 시 양쪽 `main`이 `origin/main`보다 2개 커밋 앞에 있었다. 종료 확인 시 PWA `610361b`와 서버 `011cf6a`의 HEAD는 그대로였고 추적 원격 참조가 같은 커밋을 가리켰다. PWA의 변경은 이 보고서와 부록 2개, 서버 작업 트리는 깨끗하다. 제품 코드·테스트 코드·실행 정책·AGENTS·앱 버전은 조사 시작 시점과 같다. 두 AGENTS의 SHA-256이 동일하다. 기존 `package.json`·lockfile·정적 `release.json`과 worker의 v0.4.1 및 worker 해시 34개가 일치했다. 서버 최신·최소 지원 버전은 마지막 WORK 03 검수 기록에서 각각 v0.4.1이다. 이번 로컬 4175에 연결할 수 없어 해당 검수 서비스의 라이브 버전은 재확인하지 않았다. WORK 03 사용자 검수 보류를 유지했다.
- PHASE A 임시 복사본·계측 스크립트·원시 로그를 외부 임시 폴더에서 정리했다. 확인한 실행 세션과 본 작업에서 시작한 일회용 컨테이너는 종료 상태다. 기존 검수 환경과 볼륨은 그대로 유지했다.
- 원인 미확정 항목은 스크롤 경쟁 시점과 통계 추가 SELECT의 필요성이다. 루틴 동시성은 코드의 계정 락과 테스트 배리어가 서로 대기하는 경로를 확인했으며 실제 사용 조건의 최종 201/409·집계 단언을 복구해야 한다. 검증 등급과 후보 적용은 사용자 검토 뒤 별도 PHASE에 속한다.
