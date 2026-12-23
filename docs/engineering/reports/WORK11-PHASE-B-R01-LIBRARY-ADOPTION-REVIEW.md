# OVERLOAD WORK 11 Phase B-R01 — 오픈소스 및 라이브러리 도입 검토

검토 기준일 2026-12-13 KST · PWA v0.9.1 · PostgreSQL 18.6 / Flyway V74

## A. 요약과 권고

**안 2를 권고한다. Backend 내부 Health·메트릭을 Spring Boot Actuator와 Micrometer로 이전하고, PWA 진단과 서버의 로그 정제·제품 이벤트를 유지한다.** 라이브러리로 위임할 대상은 JVM·Hikari·HTTP의 수집과 등록, 관리용 Health·메트릭 응답이다. 기존 Boot 4.1.2는 Actuator 보안 권고의 영향 범위에 들어간다. R02에서 먼저 4.1.3 이상인 최신 4.1 패치를 적용하고 BOM이 관리하는 Micrometer를 사용한다. 현재 확인한 조합은 Boot 4.1.3과 Micrometer 1.17.3이다. [Spring 보안 권고](https://spring.io/security/cve-2026-59413) · [4.1.3 릴리스](https://github.com/spring-projects/spring-boot/releases/tag/v4.1.3)

운동 START·SNAPSHOT·FINISH의 커밋과 재확인, ACK 미확인, 편집권·세대 보호, 디로딩·인증·공급자 실패 분류, 운영자 로그의 민감정보 허용 목록과 서버 발급 Request ID는 Overload가 계속 소유한다. Spring Boot와 Logback은 이미 JSON 인코딩, 파일 회전, 압축, 비동기 큐를 담당한다. 현재 JSON 포맷의 추가 축소는 출력 보안과 기존 계약의 동등성이 확인되는 범위로 한정한다.

Sentry 브라우저 SDK는 React 렌더·전역 오류·Promise rejection을 격리 환경에서 포착했다. 안전한 전송을 위해 명시적 허용 목록이 필요했고, HTTP 503에서는 이 PoC의 오프라인 전송이 보관을 시작하지 않았다. 현행 코드의 제한된 큐와 출처별 제품 진단을 바꿀 만큼의 운영 이득은 아직 확인되지 않았다. Prometheus Registry·중앙 로그·분산 추적·전문 오류 플랫폼은 각각 수집기 도입, 로그 검색 부담, 여러 서비스 간 추적, 오류 그룹화 및 소스맵 수요가 확인될 때 재검토한다.

| 전체 개선안 | 지금 얻는 것 | 비용과 판단 |
|---|---|---|
| 1. 현행 유지 및 일부 정리 | 초기 운영 의존성과 변경 비용이 작다. 기존 로그·큐 사용 가능 | 자체 JVM·HTTP·Hikari·관리 JSON과 검증을 계속 유지한다. 표준화 효과가 가장 큰 영역이 남는다. |
| **2. Backend 표준화와 PWA 현행 유지** | 공개 Health와 PWA 계약을 유지하며 내부 운영 계측의 대부분을 위임한다. | 관리 포트와 계측 의미를 함께 검증해야 한다. 신규 플랫폼 없이 적용할 수 있다. **권고** |
| 3. 전문 Frontend 도구까지 도입 | 그룹화·release별 소스맵·이슈 화면을 활용할 수 있다. | 초기 번들, 저장 서버 또는 SaaS, 운영 인가, 필드 정제, PWA 실기기·오프라인 정책과 소스맵 운영이 추가된다. 오류 분류 비용이 실제로 커질 때 재검토한다. |

## B. 자체 구현 인벤토리

Git HEAD 대비 작업 트리의 물리 줄 수 차이다. 수정 파일은 추가·삭제를 상계했고 새 파일은 전체 길이를 더했다. 공백·주석을 포함한다. 기존 미추적 Phase A 보고서와 이번 R01 보고서는 제외했다. 릴리스 노트와 진단 플래그는 각각 제품 런타임·실행 설정에 포함했다. 변경량은 유지보수 적정성을 판단하는 여러 근거 중 하나다.

| 저장소·기준 | 수정 / 추가 | 제품 런타임 순증 | 실행 도구 순증 | 테스트 순증 | 문서·설정 순증 |
|---|---:|---:|---:|---:|---:|
| PWA `21c6084` | 25 / 8 | 15파일 +377 | 7파일 +557 | 3파일 +199 | 8파일 +209 |
| Backend `298f751` | 34 / 9 | 35파일 +974 | 2파일 +2 | 3파일 +119 | 3파일 +48 |
| 합계 | 59 / 17 | +1,351 | +559 | +318 | +257 |

A는 제품 고유 정책, B는 범용 라이브러리와 제품의 통합, C는 자체 범용 구현, D는 Windows 검수 전용이다. 각 행은 함께 변경되는 파일을 묶었다. B와 I의 위치를 기준으로 정리·검증 대상을 결정한다.

### Backend

| 위치와 Phase B 규모 | 분류 | 실제 구현과 유지 책임 |
|---|---|---|
| [OperationalJson](../../../../overload-server/src/main/java/com/overload/overload_server/observability/OperationalJson.java) 65줄, [Logback](../../../../overload-server/src/main/resources/logback-spring.xml) 56줄 | B | Boot 확장점에서 framework 로그와 업무 키-값을 허용 목록으로 정제한다. UTC, 상관 ID, 크기 상한과 로거·레벨을 유지한다. Logback이 async·압축·회전을 맡는다. |
| [OperationalLog](../../../../overload-server/src/main/java/com/overload/overload_server/observability/OperationalLog.java) 115줄 및 `*Errors` 6개 파일 | A·B | 실패 유형, SQLState 분류, 제한된 원인 타입과 앱 프레임을 출력한다. 예외 원문·DB detail·공급자 로그의 입력값은 보관하지 않는다. 오류 응답과 상태는 현재 업무 계약이 소유한다. |
| OperationsEndpoints (`../../../../overload-server/src/main/java/com/overload/overload_server/observability/OperationsEndpoints.java`, 당시 파일·Git 이력) 187줄 | B·C | `operationalPoolTracker`, 직접 MXBean/Hikari 조회, 내부 JSON 응답·인가·Health 요청 라우팅, 비동기 DB 확인, 세션 전 진단 등록. 상태·SQL 확인·접근 경계는 제품에서 검증한다. |
| OperationalMetrics (`../../../../overload-server/src/main/java/com/overload/overload_server/observability/OperationalMetrics.java`, 당시 파일·Git 이력) 57줄 | B·C | 최대 1,024키의 대표 HTTP 집계와 작업·수집·정제 카운터 및 스냅샷. 자체 HTTP 시계열 구현과 스냅샷을 교체 대상으로 본다. |
| [JobObservability](../../../../overload-server/src/main/java/com/overload/overload_server/observability/JobObservability.java) 98줄. `TemporaryAuthCleanupJob`, `DeloadPeriodLifecycle`, `DeloadWeeklyFinalization`, `WeeklyScheduleRotation`, `DailyTrainingReviewJob/Service`, `WorkoutExpiryJob` | A·B | 스케줄 실행에 업무 실패·부분 롤백을 연결하고 반복 로그를 줄이며 복구를 기록한다. 스케줄 실행 시간과 업무 결과가 서로 다른 신호다. |
| [ClientDiagnostics](../../../../overload-server/src/main/java/com/overload/overload_server/observability/ClientDiagnostics.java) 179줄 | A·B·C | 세션을 거치지 않는 익명 수신, Origin·내용무결성, 8건·8 KiB, 전역 24요청/분·동시 4건, 24시간·최대 4,096키 중복 제거. 집계 구현을 바꿔도 수집 승인·검증·한도를 유지한다. |
| [RequestIdFilter](../../../../overload-server/src/main/java/com/overload/overload_server/http/RequestIdFilter.java) 111→208줄, `RequestIdConfiguration` 24→26줄 | A·B·C | 서버 발급 UUID와 허용된 검수 프록시 증거, REQUEST/ERROR, async 종료 및 MDC 복구. 정규화 경로·응답/실패·종결 로그와 HTTP 집계 호출을 구분한다. |
| [TransactionExecution](../../../../overload-server/src/main/java/com/overload/overload_server/persistence/TransactionExecution.java) 24→60줄, `WorkoutSessionService`, `WorkoutSnapshotService`, `WorkoutRecordService`, `WorkoutResetService`, `AccountWithdrawalService/Controller` | A | Spring transaction synchronization에 실제 commit/rollback을 연결한다. 기존 처리 결과의 확인, 저장 응답 유실 가능성과 데이터 보호 원인을 각각 기록한다. |
| `ResendOtpEmailSender`, `GoogleOidcSecurity`, `GoogleBoundOidcSecurity`, `AbsoluteExpiryCookieSerializer`, `ExerciseDemoVideoController/Service` | A·B | OTP·OAuth 단계, 쿠키 상태와 외부 공급자 실패를 좁은 이유·분류 코드로 기록한다. 토큰·주소·응답 본문은 보존 대상에서 제외한다. |

신규 테스트 `ObservabilityTests.java` 106줄과 `RequestIdHttpTests.java`, `CommonReviewEnvironment.java` 변경 순증 13줄을 확인했다. 기존 API·세션·운동 통합 테스트는 새로 도입한 로그와 계측 경계에도 적용된다. [서버 관측성 소스와 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/observability/ObservabilityTests.java)

### PWA

| 위치와 Phase B 규모 | 분류 | 실제 구현과 유지 책임 |
|---|---|---|
| [diagnostics/client.ts](../../../src/diagnostics/client.ts) 229줄, `src/main.tsx` +8, [RenderBoundary](../../../src/diagnostics/RenderBoundary.tsx) 16줄 | A·B·C | 허용 이벤트·버전·진단 ID·서버/프록시 Request ID, 전역 error/unhandledrejection, 렌더 오류, 전송 및 수집 플래그. 공통 브라우저 포착과 업무 이벤트는 서로 다른 유지 범위다. |
| `diagnosticQueue`와 `startDiagnostics` | A·B·C | 탭 범위 sessionStorage, TTL 24h, 100건·128 KiB, 배치 8건, 최대 5회, 타임아웃 5초, 지수 지연 및 제한된 Retry-After, 30초 중복 완화. 같은 출처, 자격증명 생략, 런타임 기본 비활성. 여러 탭에서 하나의 큐를 공유하지 않는다. |
| [인증 API](../../../src/features/auth/api.ts) +22, [운동 API](../../../src/features/workout-online/api.ts) +9, 인증 controller·deload·statistics·growth | A·B | await·연결·HTTP·JSON/DTO 등 오류 단계, 안전한 상태/라우트 분류와 정상·오류 응답의 상관 ID. 인증서/네트워크·본문 오류와 업무 실패 분류는 호출부에서 의미가 정해진다. |
| [동기화](../../../src/features/workout-local/sync.ts) +20, `OfflineResume.tsx` +8, [저장](../../../src/features/workout-online/storage.ts) +6 | A | IndexedDB·로컬 보호·복구·운동 동기화 진단. 보호용 IndexedDB 저장과 진단 세션 큐를 독립적으로 운용한다. |
| [registration.ts](../../../src/pwa/registration.ts) +38, [worker.js](../../../src/pwa/worker.js) +20, release-notes·pwa-build·Vite 플래그 | A·B | worker 메시지, 등록·설치·활성·정적 산출물 검증·업데이트 단계와 빌드 식별자를 연결한다. 페이지 수신자가 없는 worker 사건과 JS 진입점 이전 실패에는 공백이 있다. |

신규 `tests/observability.test.mjs` 167줄과 `tests/settings-reload.test.mjs` 및 `tests/fixtures/v22-environment.mjs` 변경 순증 32줄을 확인했다. [PWA 진단 테스트](../../../tests/observability.test.mjs)

### 실행 환경

| 위치와 Phase B 규모 | 분류 | 실제 구현과 유지 책임 |
|---|---|---|
| [common-review.mjs](../../../scripts/common-review.mjs) 441→624줄, `home-review-access.mjs` 93→107줄 | D·B | Node 게이트웨이에서 Java 자식, 포트·PID·instanceId, 종료 코드, 교체와 DB 유지, 종료 증거 공백을 처리한다. |
| [operational-log.mjs](../../../scripts/review/operational-log.mjs) 144줄, [diagnose.mjs](../../../scripts/review/diagnose.mjs) 58줄 | D·C | 큐 512, 정제, 보존 및 gzip 파일 회전, 제한된 조회. 검수 방식에 종속된 파일 유지 책임이 있다. 운영에서는 표준 수집·회전을 쓴다. |
| [http-evidence.mjs](../../../scripts/review/http-evidence.mjs) 118줄, [catalog-review-tls.mjs](../../../scripts/catalog-review-tls.mjs) +39, [catalog-review-trace.ts](../../../scripts/catalog-review-trace.ts) 기존 파일 | D·B | TLS와 프록시별 응답 단계·시간·ID의 증거. 기존 리뷰 trace는 Vite preview에서 여전히 호출된다. 출처가 다른 증거의 목적과 범위는 F 및 I에 반영했다. |
| [common-review-db.mjs](../../../../overload-server/scripts/common-review-db.mjs) +1, `scripts/home-review.gradle` +1 | D·B | Docker DB의 소유·볼륨·로그 기준과 별도 JVM stdout/파일 형식을 유지한다. DB 시작·종료의 소유 경계는 프로세스 관리자만으로 위임할 수 없다. |

## C. Backend 로깅

현재 Boot 4.1.2, SLF4J 2.0.20, Logback 1.5.38 조합이다. `logback-spring.xml`의 `StructuredLogEncoder`가 Boot의 `StructuredLogFormatter<ILoggingEvent>` 확장점을 호출한다. `OperationalJson`은 포맷의 스키마와 출력으로 들어갈 필드를 고른 뒤 Jackson에 직렬화를 맡긴다. `OperationalLog`는 위반·실패를 업무 분류와 연결하고 원인 타입 최대 8개, 앱 프레임 최대 4개를 남긴다. 포맷 상한은 줄당 4,096 Java 문자다. 파일 프로필에서는 Logback의 2 MB 세그먼트, UTC 6일 이력과 44 MB 아카이브 상한, gzip 및 시작 시 정리를 쓴다. AsyncAppender는 큐 1,024, 비차단, 최대 종료 flush 1,500ms다. 생산률이 쓰기 속도를 넘으면 큐가 차서 드롭이 가능하며 포맷 드롭 카운터는 그 유실을 포함하지 않는다. 일반 프로필 출력은 stdout이다. [현재 Logback 설정](../../../../overload-server/src/main/resources/logback-spring.xml) · [Logback appender](https://logback.qos.ch/manual/appenders.html)

| 로깅 안 | 장점과 남는 정책 | 제거 전망과 판단 |
|---|---|---|
| **A. 현행 Boot 확장 유지** | UTC·버전·업무 필드, 일정한 framework 경고 스키마, 검증된 Request ID만 출력. 원본 예외나 raw MDC에 접근하는 경로가 좁다. | 기존 포맷·정제 회귀를 유지한다. 신규 의존성 0. R02 기본값. |
| B. Boot 내장 ECS/GELF/Logstash에 필요한 정제 확장 | 설정으로 JSON의 include/exclude/rename/add가 가능하고 `StructuredLoggingJsonMembersCustomizer`로 추가 조정할 수 있다. 각 형식은 메시지·문맥의 형태와 기본 필드가 다르다. MDC와 SLF4J key-value를 반영한다. `root`, `max-length`, `max-throwable-depth`, 줄 정책은 출력량을 제어한다. | 길이 제약은 원문 삭제를 보장하지 않는다. A의 고정 포맷과 framework fallback, 허용 MDC, 정제된 원인 및 프레임, 크기 상한을 만족하려면 별도 코드가 남는다. 회귀로 동등성이 입증될 때 65줄 포맷 중 일부를 축소하는 후보. |
| C. logstash-logback-encoder 9.0 | JSON Provider 조합, MDC 허용 목록, stack converter, JSON 필드 구성, async 전송 운용 선택지. Java 17+·Jackson 3·Logback 호환 요구가 현재 Java 25와 맞는다. | 운영상 필요한 증분 가치가 작다. 포맷과 민감정보 책임 및 회전 설정은 이동한다. Boot/Jackson/Logback과 독립적인 버전 검증 비용으로 현 범위에서 REJECT. |

내장 형식으로 갈 경우 합성 OTP·메일·쿠키·OAuth·SQL/DETAIL·본문·원본 exception과 MDC/SLF4J 임의 키가 모든 appender에서 전송되지 않는지 확인한다. 허용 목록을 준수한 Request ID와 원인 타입·핵심 앱 프레임, JSON 한 줄·크기·기존 진단 조회도 회귀 범위다. 현재 RollingFileAppender와 AsyncAppender에는 교체 근거가 없다. [Boot 구조화 로그](https://docs.spring.io/spring-boot/reference/features/logging.html#features.logging.structured) · [외부 인코더 9.0](https://github.com/logfellow/logstash-logback-encoder/releases/tag/logstash-logback-encoder-9.0)

## D. Actuator·Micrometer와 Request ID

| 선택 | 기능·유지 비용 | 결론 |
|---|---|---|
| A. 현재 구현 | 공개 Health와 내부 `/_ops` 분리, 직접 MXBean·Hikari·HTTP, 보호된 조회 자체 유지 | 현재 영향이 작지만 수집·포맷·계측 정책을 반복 유지한다. |
| **B. Actuator + Micrometer** | BOM이 관리하는 Starter 한 개, 내부 endpoint 및 MeterRegistry, 별도 관리 포트. 외부 수집 서비스 없이 현재값 조회 | **즉시 R02 권고.** PoC에서 요청/풀/JVM 등록을 확인했다. |
| C. B + Prometheus Registry | `/actuator/prometheus`를 제공하는 포맷 및 레지스트리. 레지스트리 자체는 시계열 저장소나 수집 서버가 아니다. | 수집기 채택 시 DEFER. 수집 없는 현재 검수에는 추가 효과가 작다. |

| 영역 | 기존과 표준의 의미 | 제품에서 남길 사항 |
|---|---|---|
| JVM / OS | 직접 heap/GC/스레드/uptime/CPU 스냅샷 → `jvm.memory.*`의 heap·nonheap, `jvm.gc.*`, `jvm.threads.*`, `jvm.classes.*`, `process.cpu.*`, `process.uptime`, `system.cpu.*`. MXBean GC 누계와 pause timer의 대상·단위가 다르다. | JVM 태그는 표준 사용. 실효 메모리 기준은 H의 프로세스 측정과 구분한다. |
| Hikari | 직접 acquire count/sum 및 pool snapshot → `hikaricp.connections.{active,idle,pending,max,acquire,timeout,usage,creation}`. acquire는 Timer, timeout은 Counter, pool 상태는 Gauge. `jdbc.connections.*`와 pool 이름을 확인한다. | 수동 `IMetricsTracker` 제거와 자동 tracker를 같은 변경으로 적용한다. 기존 pool 설정 및 트랜잭션 동작을 유지한다. |
| HTTP | 자체 대표 dispatch 수와 정수 ms 누계 → `http.server.requests` Timer와 `http.server.requests.active`, MVC route 템플릿, method/status/outcome 등. business 404와 최종 응답 도달 여부는 HTTP 완료와 정보 범위가 다르다. 4xx/5xx율은 일정 구간의 카운터 변화로 계산한다. | `OperationalMetrics.http`와 bespoke 누계 제거. Request ID 종결·프록시 중단 로그 유지. 인증·세션 전의 short-circuit, async/error 재디스패치, MVC에서 처리된 예외와 관리 traffic에 대해 관측 범위를 확인한다. |
| Health | 공개 `/api/v1/health`는 현재의 Spring 계약. Actuator `health/liveness`는 프로세스, `health/readiness`는 서빙 상태와 선택한 indicator. `DataSourceHealthIndicator`는 접속과 SQL 확인의 기본값을 제공한다. | Liveness에 DB를 넣지 않는다. Readiness의 성공한 Flyway 행, stale 15초, 하나만 진행되는 비동기 probe, SQL timeout 1초·2초 이내 결과, 요청에 DB 지연 미전파는 현재 정책이다. 기본 DB indicator의 동기 연결 검사를 도입 전에 격리 장애로 대조한다. 필요한 작은 custom contributor만 남긴다. |
| 작업/진단/로그 정제 | Spring scheduling observation의 `tasks.scheduled.execution`은 실행 시간/예외 계측. 업무 실패 또는 내부에서 처리한 rollback은 자동 집계에서 보장되지 않는다. | MeterRegistry의 Counter로 수신/제한/중복·롤백·포맷 드롭, 필요 시 fixed-key Gauge로 최근 성공·연속 실패, Timer로 업무 처리 시간. `JobObservability`의 recovery·부분 롤백·로그 제한 유지. 이름과 태그 카탈로그는 제품 소유. |

태그는 등록된 route 템플릿과 작은 enum 집합으로 제한한다. Request ID, 계정/세션/기기 ID, query, 실제 URL, 운동 식별자, 예외 메시지를 태그로 사용하지 않는다. 기본 fallback route와 MVC 밖에서 처리하는 수집·보안 경로는 실제 값으로 확인하고 `MeterFilter`로 `uri` 수와 불필요한 계측을 제한한다. 히스토그램 버킷을 일괄 활성화하기 전에 수집기 쿼리와 cardinality를 검토한다. [Boot 메트릭](https://docs.spring.io/spring-boot/reference/actuator/metrics.html) · [Micrometer MeterFilter](https://docs.micrometer.io/micrometer/reference/concepts/meter-filters.html) · [Spring 예약 실행 observation](https://docs.spring.io/spring-framework/reference/integration/observability.html)

관리 서버는 다른 포트와 loopback, 기본 접근 `none`, 허용한 GET endpoint와 상세 미노출을 적용한다. 공통 런처는 기존 키 정책과 비교해 루프백 제한과 독립 인가를 유지하고 브라우저 인증·쿠키와 분리한다. 게이트웨이·TLS 릴레이·운영 reverse proxy에서 `/actuator` 및 하위, 기존 `/_ops`를 명시 차단한다. 현재 4175/4176은 `/actuator/health`가 SPA HTML 200으로 폴백하므로 차단 회귀는 상태와 콘텐츠를 모두 확인한다. `env`, `configprops`, `heapdump`, `threaddump`, `logfile`, `loggers`, shutdown을 노출 목록에 추가할 이유가 없다. Spring Security의 커스텀 SecurityFilterChain이 있을 때 Actuator용 체인을 명시하고 운영 프로필 기본 비활성 및 key 없을 때 차단을 검증한다. [Actuator Endpoints](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html) · [Actuator HTTP 관리](https://docs.spring.io/spring-boot/reference/actuator/monitoring.html)

### 격리 검증

Temurin 25.0.5·Boot 4.1.2·Gradle 9.8.2, WebMVC/Security/JDBC 및 메모리 H2를 세 구성에 공통 적용했다. B/C에서 public Health 200과 관리 포트를 공존시켰다. 관리 Health의 미인증은 401, 메인 포트의 관리 메트릭은 인가를 넣어도 403, 비허용 관리 경로 7개는 인가 후 403이었다. 인증한 readiness/liveness는 200 UP. `/api/sample/{id}`에 서로 다른 합성 경로를 호출했을 때 `http.server.requests`의 COUNT가 준비 100회+측정 200회인 300으로 모였고, 실제 ID는 태그 대신 route 템플릿으로 수렴했다. JVM/프로세스/시스템 CPU 메트릭과 Hikari active·idle·pending·max·acquire·timeout 이름을 확인했다. Hikari 사용 후 active=0 snapshot을 확인했다. Registry가 있는 C에서만 exporter 200과 HTTP/Hikari time series를 확인했다. 이 수치는 호환성 검증이며 4.1.2 관리 endpoint의 제품 채택 근거로 쓰지 않는다. PostgreSQL 단절·Hikari 고갈·flyway 행 부재와 제품 보안 체인의 조합은 R02에서 시행한다.

### Request ID와 분산 추적

`RequestIdFilter`로 단일 Backend의 요청·응답·프록시·업무 로그를 연결할 수 있다. 서버가 만든 `X-Request-ID`의 신뢰 경계와 MDC 복원, REQUEST/ERROR dispatch·async 완료, 프록시별 ID의 출처 확인이 유지 대상이다. 정규화 메트릭 코드와 겹치는 부분은 집계 호출만 제거한다. Boot Observation 및 Micrometer Observation은 수명·태그·타이머를 제공한다. Micrometer Tracing과 OTel Java Agent는 span, 표준 전파 및 분산 추적 저장을 제공하며 서버 발급 응답 ID·오류 계약을 대체할 수 없다. W3C `traceparent`·`tracestate`가 필요한 서비스가 늘 때 traceId·spanId를 별도 필드로 추가한다. 비동기 문맥은 Span이 필요한 executor 경계에만 적용하고 정확한 종료 로그가 필요한 현재 업무 경계는 유지한다. 단일 서비스에는 Agent와 Collector 채택을 보류한다. [Boot 추적](https://docs.spring.io/spring-boot/reference/actuator/tracing.html) · [Micrometer Observation](https://docs.micrometer.io/micrometer/reference/observation/introduction.html) · [OTel Java Agent](https://opentelemetry.io/docs/zero-code/java/agent/) · [W3C Trace Context](https://www.w3.org/TR/trace-context/)

## E. PWA 오류 추적

Web SDK의 캡처 능력과 수신·심볼화·저장 서비스의 기능을 구별한다. 모든 SDK에서 실행 전 진입 실패, 구형 HTML과 청크 불일치, Service Worker 자체 실패, IndexedDB 문제의 업무 영향, 운동 재전송 ACK, 업데이트 상태의 해석에는 PWA 통합이 남는다.

| 후보 | 수집·분석, PWA 적합성 | 전송 및 보안 검토 | 판단 |
|---|---|---|---|
| **A. 현행 제한 진단** | React·전역·Promise·API/DTO·Release·Request ID·SW/IDB/운동 진단. 명시적 합성 코드 검색, 이슈 그룹화나 소스맵 없음. | sessionStorage, 제한된 배치·TTL·재시도·탭 중복 완화와 서버 dedupe. 탭 종료·강제 종료·권한/저장 제한에서 손실 가능. 프로세스 재기동 시 서버 dedupe 초기화. 별도 서비스 없이 수신과 로그 보존. | KEEP. 운영 활성화 여부와 제한 정책의 소유권을 명확히 둔다. |
| B. Sentry React SDK | ErrorBoundary와 전역 handlers, Promise rejection. release, 플랫폼의 그룹화·수집 서버의 업로드된 소스맵. Request ID는 의도적으로 태그/필드에 매핑. SW에는 별도의 browser/worker 초기화와 검증 필요. | 기본 Browser Fetch에 영속 큐가 자동 활성화되지 않는다. 선택형 offline transport는 별도 IndexedDB, 기본 30개 envelope, 기본 backoff와 online flush. 현행 24h·128 KiB·최대 시도·중복 보장은 확인되지 않았다. 503은 합성 시험에서 큐를 만들지 않았고 연결 실패는 만들었다. 수신 서비스·정제·인입 제한 필요. | DEFER. 사전 조건은 그룹화·소스맵의 운영 필요, 실제 전체 번들 재검증, Safari/설치형 PWA와 보호 정책 동등성. [SDK 오류 경계](https://docs.sentry.io/platforms/javascript/guides/react/features/error-boundary/) · [전송](https://docs.sentry.io/platforms/javascript/guides/react/configuration/transports/) |
| C. Grafana Faro | JS exception·이벤트·로그·Web Vitals 및 선택형 trace. React 패키지/업무 연동 별도. Alloy의 `faro.receiver`와 Loki, trace는 선택형 backend 연계. 에러/스택 매핑·release 운영을 확인해야 한다. | instrumentation·metadata와 사용자 추적을 허용된 것만 초기화하고 이벤트 transform을 적용한다. 상태/배치형 전송은 durable TTL·중복 보장과 구분한다. 별도 Worker·iOS 확인. Alloy의 소스맵 원격 다운로드는 기본 설정을 변경하거나 검증된 출처로 제한하고 의도된 망 외 접근을 막는다. | DEFER. Grafana 운영 스택을 실제 선택할 때 다음 후보. 현재 도입 이득이 작은 이유로 PoC 생략. [Faro 구성](https://grafana.com/docs/grafana-cloud/monitor-applications/frontend-observability/instrument/configure/) · [Alloy receiver](https://grafana.com/docs/alloy/latest/reference/components/faro/faro.receiver/) |
| D. GlitchTip | 독립 브라우저 SDK 대신 Sentry SDK와 함께 사용. 이슈 그룹과 소스맵·release 지원. v7에서 터널 envelope, 심볼화와 차단 정책 개선. 모든 프로토콜·SaaS 이슈 기능의 동등성은 확인하지 않았다. | SDK의 오프라인 동작을 그대로 사용하며 자체 PostgreSQL 및 배포/업데이트/백업이 필요. 7.0 릴리스 기준 PG 15+; 일부 일반 설치 문서의 14+ 표기보다 버전별 릴리스 조건을 적용한다. Valkey 선택. | DEFER. 자체 호스팅 오류 추적 1순위 추가 검토 후보. 11.27 React SDK와 실제 envelope·소스맵 처리의 호환은 운영 결정 시 PoC. [GlitchTip 7.0](https://glitchtip.com/blog/2026-11-09-glitchtip-7-0-release/) · [설치](https://glitchtip.com/documentation/install/) |
| E. OTel Browser | WebTracerProvider, document-load/fetch 같은 별도 instrumentation 및 span/event. 에러 그룹화·React Boundary·소스맵·SW·앱 버전은 자체 통합 또는 후단 도구 몫. 브라우저 계측 지원 범위는 패키지마다 다르다. | BatchSpanProcessor는 메모리 배치. SDK만으로 브라우저 오프라인 durability·중복·이슈 저장을 제공하지 않는다. OTLP 수신에 대한 CORS·CSP·신뢰 경계 필요. | REJECT 현재 오류 수집 대체. 실제 여러 서비스 trace 필요가 생기면 DEFER 등급으로 재평가. [OTel 브라우저 계측](https://opentelemetry.io/docs/languages/js/getting-started/browser/) · [JS 상태](https://opentelemetry.io/docs/languages/js/) |

Sentry SDK 채택 시 `sendDefaultPii:false`에 더해 기본 integrations를 검토하여 console/click/navigation/fetch/XHR breadcrumb, 기본 URL·query·referrer·User-Agent·기기 식별·사용자·세션, replay, 네트워크 추적을 기본 수집에서 닫는다. SDK 전송 허용 목록은 version/release, 분류코드, 검증된 ID, 승인된 앱 frame으로 새 payload를 만든다. frame 파일명과 위치, sourcemap 또는 source context, 헤더·본문·쿠키·인증, 사용자 입력·메모·운동 payload를 각각 검토한다. `beforeSend`와 서버 수신단 검증을 함께 적용하고, replay/trace/session 등 예외 이벤트와 독립적인 envelope도 차단 또는 승인한다. 앱이 payload에 IP를 싣지 않아도 인입 연결에서 IP와 User-Agent가 관측될 수 있으므로 프록시와 플랫폼 수집·저장 정책을 별도 확인한다. SaaS의 데이터 지역, 보존·삭제, 접근·수신 과금, 사전 동의 정책을 실제 설정으로 확인한 뒤 전송 범위를 결정한다. 소스맵은 private 업로드와 release hash 매칭을 검토한다. [Sentry 데이터 수집](https://docs.sentry.io/platforms/javascript/guides/react/data-management/data-collected/) · [Sentry 필터링](https://docs.sentry.io/platforms/javascript/guides/react/configuration/filtering/) · [Sentry 소스맵](https://docs.sentry.io/platforms/javascript/guides/react/sourcemaps/)

현재와 SDK 모두 tab 종료 송신 및 재전송을 보장할 근거가 없다. Fetch keepalive나 `sendBeacon`은 세션 저장소 삭제·iOS 백그라운드 종료·갱신 중 SW 제어권 변화·오프라인 상태에서 제품 계약을 대신하지 못한다. 시험에는 실제 네트워크 전환, 연속 429/503, 브라우저/탭 닫기, 여러 탭, 큐/HTTP byte 상한, Safari 저장소 정책, 오래된 root/worker와 첫 JS 진입을 포함한다. SDK를 채택하는 경우 제품 이벤트 형태·Request ID·익명 제한·정제·운영 플래그 및 필수 재시도 의미를 유지하며 포착·전송 엔진은 하나로 전환한다.

| 구조 | 앱/서버에 남는 범위, 운영 결과 |
|---|---|
| 1. 현재 전체 | 229줄 diagnostics, 16줄 경계, 179줄 검증기와 호출부. 제품과 함께 배포, 별도 저장 비용 없음. |
| 2. SDK 포착·전송만 | 경계와 전역 포착의 일부를 제거할 수 있다. envelope 처리 또는 출처 제한용 gateway를 붙이면 순감소가 작을 수 있다. 제품 진단·서버 validation·bounds는 남는다. |
| 3. SDK + 자체 호스팅 | 이슈 조회와 소스맵을 도구에 위임한다. 격리 DB·업그레이드·디스크/백업·개인정보·수신 접근 제어가 새 책임이다. |
| 4. SDK + SaaS | 서버 운영 일부를 위임한다. 전송 승인, 지역·보존·접근, 월간 플랜/쿼터, source map/배포 자격증명이 추가된다. |
| 5. 최소 수집 + 운영 로그 | 일반 오류 일부를 줄일 수 있다. JS 미기동·worker와 DB/동기화 문제는 Backend 로그에 흔적이 없을 수 있어 현재 범위에서 REJECT. |
| **6. 현행 유지 후 필요 시 전문 도구** | **권고.** 현행 신호와 비용을 활용한다. 반복 이슈의 그룹화·release별 스택 복원이 실제 병목이 되면 3, 승인된 SaaS 조건에서는 4를 평가한다. |

### 브라우저 격리 결과

React 19.3.1, Vite 8.3.5, `@sentry/react` 11.27.0, 헤드리스 Chromium에서 최소 합성 앱만 빌드했다. SDK는 기본 integrations를 끄고 전역 핸들러와 Sentry React 경계, `beforeSend` 허용 목록, 합성 release, 선택형 offline transport를 사용했다. 외부 주소를 쓰지 않았으며 콘텐츠 보안 정책과 루프백 수신 대역에서 캡처했다. render/global/rejection 및 업무 샘플 4종이 모두 도착했고, 버전은 모두 포함됐다. Request ID는 의도적으로 추가한 업무 건에만 존재했다. 렌더/전역/rejection 메시지와 합성 사용자·입력값 표식이 본문에 없음을 확인했다. 이러한 정제 상태에서 서버 그룹화 품질이나 소스맵은 시험하지 않았다. 비교 기준의 최소 앱은 이벤트 종류에 따라 70–73 B, SDK envelope는 588–624 B였다. 이는 실제 Overload의 배치·payload 수치가 아니다.

같은 합성 전송에서 HTTP 503 후 IndexedDB가 생기지 않았다. 연결을 끊은 요청 후 `sentry-offline`이 생성됐고 회복 후 `online` 이벤트에서 624 B envelope가 다시 도착했다. 그 사이 전송 시도도 관찰됐다. Sentry 11.27.0 설치 소스의 `makeBrowserOfflineTransport`는 별도 opt-in이고, `flushAtStartup` 설정, `shouldStore` 판정, 최대 항목 수를 제공한다. 발행된 503을 일반 네트워크 실패와 동일하게 처리한다고 가정할 수 없다. 브라우저 완전 종료, 여러 탭·크기 상한·실제 작업 부하와 iOS는 미검증이다.

## F. 프로세스 관리와 운영 도구

### Windows 공통 검수

`common-review.mjs`와 TLS 릴레이는 Node·Java 자식의 PID/instanceId, 소유권, 파일 잠금·포트·stdout/stderr, 정상 종료·코드, 검수 빌드 선택, 계정/DB 볼륨 유지와 종료 증거 공백을 관리한다. 한 번의 종료로 이들 중 무엇이 바뀌는지 기록해야 한다. Launcher 비정상 종료·OS 중단 시 child exit를 항상 관측할 수 없으므로 종료 공백 표시는 유지한다. WinSW는 Windows 서비스 등록과 서비스 수명 관리, PM2는 Node supervise/restart·로그 관리에 쓰일 수 있다. 둘 다 Overload 검수 런처의 소유권과 릴리스 교체, DB 유지 책임을 대체하기 어렵다. 현재 검수에서는 KEEP, 상시 서비스 등록은 DEFER, PM2 추가는 REJECT다. Vite preview의 `catalog-review-trace.ts`는 기존 사용처가 확인됐다. 공통 게이트웨이의 새 writer와 소스가 비슷해도 유지하고, preview 종료 또는 통합 승인 때 중복 제거 범위를 다시 확인한다. [공통 실행 안내](../../../scripts/review/COMMON-REVIEW.md) · [WinSW](https://github.com/winsw/winsw) · [PM2](https://www.npmjs.com/package/pm2)

### 단일 운영 호스트

| 도구 | 운영 단계의 역할과 판단 |
|---|---|
| Docker/Compose 또는 OS 서비스 관리자 | 컨테이너 restart policy, Health Check, SIGTERM grace, PID 1와 신호, inspect의 OOMKilled/ExitCode, lifecycle events로 기본 프로세스 수명 관리. Compose의 unhealthy 상태만으로 컨테이너가 자동 재시작한다고 가정하지 않는다. 외부 uptime 검사는 DNS/TLS/Cloudflare/Caddy와 실제 서비스 도달을 확인한다. 제품 실행에 검수 Windows supervisor를 복제하는 안은 REJECT. [Docker restart](https://docs.docker.com/engine/containers/start-containers-automatically/) · [Compose healthcheck](https://docs.docker.com/reference/compose-file/services/#healthcheck) · [Docker events](https://docs.docker.com/reference/cli/docker/system/events/) |
| Docker logging driver | stdout JSON을 호스트에서 보관하고 정적 크기·압축을 이용한다. `local` 기본 20 MB×5 및 압축. 일수 기반 보존과 로컬 접근·권한은 별도로 정한다. 현재 단일 호스트 운영 시작 후보. `local` 내부 파일을 직접 tail하기보다 `docker logs` 또는 승인된 Docker API를 사용한다. [Docker local driver](https://docs.docker.com/engine/logging/drivers/local/) |
| Caddy·PostgreSQL native | Caddy access/runtime 구조화 로그와 허용 목록, 자격증명·URL/query·청크·upstream 오류의 출처를 점검한다. 상관 ID는 서비스별 의도를 유지한다. PostgreSQL의 connection/SQL/parameter 로그는 원본 데이터 보호 설정과 결합하며 상세 query는 기본 수집으로 활성화하지 않는다. 운영에서 두 도구를 활용한다. [Caddy 로그](https://caddyserver.com/docs/caddyfile/directives/log) · [PostgreSQL 로그](https://www.postgresql.org/docs/current/runtime-config-logging.html) |
| Alloy + Loki + Grafana | stdout/검수 JSON을 읽고 parse할 수 있다. 낮은 cardinality의 서비스·환경·레벨만 인덱스 label, Request ID·오류 코드는 JSON/structured metadata로 조회한다. 초기에는 로컬 보관과 수동 질의가 단순하다. 여러 서비스/호스트 로그를 합칠 때 Alloy→Loki, 인증된 Grafana UI를 도입한다. 수집기의 checkpoint와 buffer, Loki retention/compactor, Grafana 권한·백업의 작업이 생긴다. [Alloy Docker](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.docker/) · [Loki labels](https://grafana.com/docs/loki/latest/get-started/labels/) |
| Prometheus / node_exporter / cAdvisor | 임계값이나 장기 변화가 필요할 때 내부 Registry를 scrape하고 필요 시 호스트와 컨테이너 지표를 추가한다. 간단한 초기 운영은 Docker stats·OS 도구·외부 HTTP 확인으로 시작할 수 있다. cAdvisor/Alloy Docker API 접근은 호스트 권한과 범위를 제한한다. Prometheus TSDB와 알림 정책을 별도 유지한다. [Prometheus 저장](https://prometheus.io/docs/prometheus/latest/storage/) · [node_exporter](https://github.com/prometheus/node_exporter) · [cAdvisor](https://github.com/google/cadvisor) |
| 경량 접근 | 기존 구조화 stdout과 운영자용 `docker logs`·`journalctl`, 짧은 보존/검색으로 운영한다. 로컬 Windows에서는 기존 `diagnose.mjs`를 사용한다. 운영 제품에 저장·검색·웹 UI·시계열·대시보드·경보 엔진을 추가할 이유가 없다. |

## G. 후보 버전·라이선스·공급망

2026-12-13 KST 기준 공식 프로젝트 릴리스/태그, 문서, 패키지 메타데이터를 대조했다. 제품의 두 빌드 파일과 런타임/lock 기준은 Boot 4.1.2·Gradle 9.8.2·Java 25.0.5·SLF4J 2.0.20·Logback 1.5.38·Hikari 7.0.2·Tomcat 11.0.27·Micrometer commons/observation 1.17.2, PWA React 19.3.1·Vite 8.3.5·Node 24.13.0·PG 18.6/Flyway V74다. `micrometer-core`와 Actuator는 현재 제품 런타임에 없다.

| 후보 | 당시 안정/제품 적용 기준 | 주요 의존성과 운영·라이선스 조건 |
|---|---|---|
| Spring Boot / Actuator | 4.2.0, 현재 라인의 4.1.3을 R02 적용 기준으로 확인. | Apache-2.0. Starter·health·autoconfigure 및 Boot BOM, 기존 Micrometer observation에 core/binder 추가. 상업 사용·자체 운영 가능, 재배포 시 LICENSE/NOTICE와 수정 고지 요건 적용. Spring 관리 버전으로 업그레이드한다. [4.2.0](https://github.com/spring-projects/spring-boot/releases/tag/v4.2.0) · [4.1.3](https://github.com/spring-projects/spring-boot/releases/tag/v4.1.3) · [Spring 지원 정책](https://spring.io/support-policy) |
| Micrometer + Prometheus Registry | Micrometer 1.18.0, 4.1.3에서 1.17.3. Registry도 동일 BOM 사용. | Apache-2.0. Micrometer core/commons/observation, Latency histogram 및 Registry 선택 시 Prometheus Java client, format·text exporter. Boot와 독립 버전 override는 피한다. [Micrometer 릴리스](https://github.com/micrometer-metrics/micrometer/releases/tag/v1.18.0) |
| Trace | Micrometer Tracing 1.8.0, Boot 4.1.3 BOM은 1.7.3. Java Agent 2.34.0. OTel 웹 trace SDK 2.12.0, JS 저장소의 latest 단일 태그는 해당 npm 패키지 버전을 대표하지 않는다. | Apache-2.0. OTel API/SDK·bridge/exporter/collector 및 저장소는 선택. 브라우저 패키지 peer `@opentelemetry/api` 범위와 instrumentation의 각 버전 정책을 따로 확인한다. [Micrometer Tracing](https://github.com/micrometer-metrics/tracing/releases) · [Java Agent](https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/tag/v2.34.0) · [OTel 웹 SDK](https://www.npmjs.com/package/@opentelemetry/sdk-trace-web) |
| Logback / SLF4J / 외부 JSON encoder | 현행 Logback 1.5.38 / SLF4J 2.0.20 / 선택 후보 9.0. | Logback EPL-1.0 또는 LGPL-2.1, SLF4J MIT, 외부 encoder Apache-2.0. encoder는 Jackson 3/Logback, 자바 17 이상 요구. 배포 시 적용 라이선스와 고지를 확인한다. [Logback 라이선스](https://logback.qos.ch/license.html) · [SLF4J 라이선스](https://www.slf4j.org/license.html) · [Encoder 9.0](https://github.com/logfellow/logstash-logback-encoder/releases/tag/logstash-logback-encoder-9.0) |
| Sentry React SDK | 11.27.0, React peer 17/18/19. 격리 lock의 React 19.3.1/Vite 8.3.5 성공. | MIT. `@sentry/browser`, `@sentry/core`, browser utils 및 offline transport의 IndexedDB helper. SDK를 사용한 상업 앱과 자체 수신 서버가 가능하다. 배포 고지와 npm 전이 의존성 확인. [릴리스](https://github.com/getsentry/sentry-javascript/releases/tag/11.27.0) · [React 패키지](https://www.npmjs.com/package/@sentry/react) |
| Sentry 수신 플랫폼 | self-hosted 26.11.0. SaaS는 SDK와 별도 사용 약관·플랜. | Sentry 본체 FSL-1.1-Apache-2.0 소스 공개형. 내부 자체 운영 가능, 경쟁 사용 제한과 지정 기간 후 Apache-2.0 전환 조건 적용. Relay·DB·ClickHouse·메시지/캐시 등 Compose 멀티서비스 운영. SaaS는 무료 Developer 및 유료 플랜과 한도, 보존과 기능 표를 실제 계약 때 확인. [Self-hosted 26.11.0](https://github.com/getsentry/self-hosted/releases/tag/26.11.0) · [Sentry 라이선스](https://open.sentry.io/licensing/) · [SaaS 플랜](https://sentry.io/pricing/) |
| Faro | `@grafana/faro-web-sdk` 2.16.0. React 통합 필요 시 대응 패키지의 peer 검증. | Apache-2.0. web SDK/core, instrumentation별 패키지, 수신기는 Alloy 또는 Grafana Cloud. SaaS 사용 시 자체 수집기와 라이선스·지역·제한 조건이 다르다. [SDK 2.16.0](https://github.com/grafana/faro-web-sdk/releases/tag/v2.16.0) |
| GlitchTip | 최신 안정 7.0.1, 7.0 계열 보안 지원은 2027-12까지 안내. | Backend MIT, 자체 운영·상업 사용 가능. PG 15+와 앱 서비스, 분리 worker 및 Valkey는 구성 선택. Hosted 무료/유료는 사용량 플랜에 종속. [7.0.1 릴리스](https://gitlab.com/glitchtip/glitchtip-backend/-/releases/v7.0.1) · [7.0 지원 정책](https://glitchtip.com/blog/2026-11-09-glitchtip-7-0-release/) · [Backend MIT](https://gitlab.com/glitchtip/glitchtip-backend/-/raw/master/LICENSE) · [플랜](https://glitchtip.com/pricing/) |
| 운영 로그·메트릭 도구 | Alloy 1.22.1, Loki 3.7.11, Grafana 13.4.0, Prometheus 3.17.0, node_exporter 1.13.1, cAdvisor 0.61.1. | Alloy·Prometheus/exporter·cAdvisor Apache-2.0, Loki·Grafana OSS AGPL-3.0. 상업적 자체 운영 가능. 수정한 AGPL 프로그램을 네트워크로 쓰게 하는 경우 해당 버전의 사용자에게 소스 제공 조건이 적용된다. Enterprise 및 Cloud 배포는 별도 약관. 저장 서비스는 로컬/객체 스토리지·백업과 운영 업그레이드 필요. [Alloy](https://github.com/grafana/alloy/releases/tag/v1.22.1) · [Loki](https://github.com/grafana/loki/releases/tag/v3.7.11) · [Grafana](https://github.com/grafana/grafana/releases/tag/v13.4.0) · [Grafana 라이선스](https://grafana.com/licensing/) · [Prometheus](https://github.com/prometheus/prometheus/releases/tag/v3.17.0) · [node_exporter](https://github.com/prometheus/node_exporter/releases/tag/v1.13.1) · [cAdvisor](https://github.com/google/cadvisor/releases/tag/v0.61.1) |
| 운영 런타임·검수 대안 | Caddy 2.11.9, Docker Engine 29.10.2, Compose 5.8.1, PostgreSQL 검수 18.6. WinSW 2.15.0, PM2 7.1.4. | Caddy·Moby/Engine·Compose Apache-2.0, Desktop은 별도 구독 조건. PostgreSQL PostgreSQL License. WinSW MIT, PM2 AGPL-3.0. 서비스 관리자 설치 시 권한, supervise 정책·수명·업그레이드를 운영에서 소유한다. [Caddy](https://github.com/caddyserver/caddy/releases/tag/v2.11.9) · [Docker Engine](https://docs.docker.com/engine/release-notes/29/) · [Compose](https://github.com/docker/compose/releases/tag/v5.8.1) · [Docker Desktop](https://docs.docker.com/subscription/desktop-license/) · [PostgreSQL](https://www.postgresql.org/support/versioning/) · [WinSW](https://github.com/winsw/winsw/releases/tag/v2.15.0) · [PM2](https://www.npmjs.com/package/pm2) |

우선 확인한 위험은 Actuator health selector 권고(CVE-2026-59413, Boot 4.1.0~4.1.2), Faro receiver의 외부 소스맵 다운로드 경계, 그리고 Docker/API·오류 수집기의 권한과 데이터 보존이다. 첫 항목은 정식 도입 전에 Spring 패치를 적용한다. GlitchTip을 검토할 때는 수집 데이터 정제 수정이 포함된 7.0.1 이상을 기준으로 삼는다. Sentry SDK 공개 권고 중 확인한 Next.js 터널 권고는 이번 React-only PoC와 다른 패키지의 이슈다. Faro는 필요 시 원격 다운로드 비활성·로컬 소스맵 우선 및 제한된 egress를 검토한다. Logback/Jackson·Node SDK·컨테이너의 보고된 위험은 선택한 버전의 SBOM과 실제 경로에서 확인해야 한다. 공개 보안 권고는 확인했으며 전체 후보의 전이 취약점 스캔과 라이선스 감사까지 시행한 범위는 아니다. 선택 시 버전·이미지 digest를 고정하고 의존성/라이선스·security release와 업그레이드 이력을 검증한다. Boot/Micrometer는 관리 버전과 지원 라인이 명확하다. Sentry/Faro는 지속 릴리스 중이다. GlitchTip은 지원 기한은 명시되어 있으나 이식 가능성을 실제 envelope와 source map export로 확인한다. WinSW 2.x의 릴리스·유지보수 속도와 운영 플랫폼별 지원은 도입 전 별도 평가한다. [Spring 권고](https://spring.io/security/cve-2026-59413) · [Sentry SDK 보안 권고](https://github.com/getsentry/sentry-javascript/security/advisories) · [Next.js 터널 권고](https://github.com/advisories/GHSA-mchm-gjx6-7h55) · [GlitchTip 정제 수정](https://gitlab.com/glitchtip/glitchtip-backend/-/releases/v7.0.1) · [Grafana 보안 공지](https://grafana.com/security/security-advisories/)

## H. 성능과 비용

### Backend 격리 측정

Windows에서 동일 JVM 옵션 `-Xms64m -Xmx256m -XX:ActiveProcessorCount=4`로 구성당 3회, 순서를 바꿔 새 프로세스로 실행했다. 기동은 프로세스 시작부터 public Health 200까지다. 실제 JDBC `SELECT 1` 100회 warm-up 뒤 루프백 순차 200회 응답을 계측했다. CPU는 200회 전후 프로세스 사용자+커널 누적 시간의 차이, 메모리는 200회 직후의 Working Set/Private Bytes다. 표는 실행별 값의 중앙값이다. 기준 앱 A는 동일 스택의 Actuator 없는 격리 앱이며 현재 제품의 자체 운영 코드를 포함하지 않는다.

| 격리 구성 | JAR bytes / 런타임 JAR | 최초 200 ms | WS / Private MiB | 순차 RTT p50 / p95 ms | CPU 초 / 200회 |
|---|---:|---:|---:|---:|---:|
| A. 기본 앱 | 27,811,852 / 54 | 2,263 | 198.9 / 235.1 | 0.914 / 1.367 | 0.422 |
| B. + Actuator | 29,889,991 / 64 | 2,693 | 223.3 / 253.5 | 1.311 / 2.084 | 0.938 |
| C. + Prometheus Registry | 32,336,196 / 71 | 2,767 | 226.4 / 255.0 | 1.293 / 2.037 | 0.922 |

B는 A 대비 JAR +2,078,139 B/+10, C는 B 대비 +2,446,205 B/+7이다. B의 기동은 2,578–3,169ms, C의 WS는 217.4–234.1 MiB였다. C의 지연/CPU 중앙값이 B보다 낮은 관찰을 성능 개선으로 해석할 수 없다. B/C의 별도 Tomcat 관리 런타임과 보안/계측이 함께 증가분에 포함된다. 실서비스 PostgreSQL, JPA/Session, 동시 사용, 워크로드 믹스, cold start 변동·장기 CPU/GC·scrape 부하는 측정하지 않았다. `micrometer-core/jakarta9`, Boot health/metrics/observation 모듈, HdrHistogram 등이 B에서 늘었고, C에서 Registry와 Prometheus Java client 1.7.0의 core·exposition·config 등이 늘었다.

### PWA 격리 측정

같은 Vite build와 React로 두 앱을 빌드했다. 기준 앱은 최소 오류 경계/전역 hook/전송 예시다. 전문 SDK 구성은 E의 허용 목록과 선택형 영속 transport를 동일 엔트리에 넣었다. 각 JS의 raw byte, gzip level 9, Brotli Node 기본 압축 결과다.

| 격리 JS | Raw B | gzip B | Brotli B |
|---|---:|---:|---:|
| 최소 기준 앱 | 220,468 | 68,184 | 58,796 |
| Sentry React | 320,073 | 101,753 | 88,525 |
| 차이 | +99,605 | +33,569 | +29,729 |

초기 로딩과 파싱, PWA worker precache·업데이트 파일 크기에 영향을 줄 수 있다. 동적 import를 적용하면 초기 청크를 줄일 수 있고 수집 초기화 이전 오류 포착 범위가 줄어든다. 전체 Overload 번들 분할 전략, SW 자산 목록, 저사양 iOS 메모리/CPU, event cost, 네트워크 반복량은 측정하지 않았다. SDK를 재검토할 때 실제 사용자가 받는 초기 코드·업데이트 바이트를 함께 측정한다. H의 크기와 E의 합성 이벤트당 네트워크 수치는 운영 용량 산정의 기준값으로 그대로 쓰지 않는다.

### 제거량과 운영 비용

- **R02:** `OperationsEndpoints` 187줄 중 관리·수동 binder·probe가 상당 부분이고, `OperationalMetrics` 57줄 전량과 `RequestIdFilter` 집계 호출 1곳을 정리 대상으로 본다. 현재 구현 기준 직접 범용 코드 약 170–220줄을 걷어낼 여지가 있다. 현행 probe 경계가 custom contributor로 남으면 순감소는 작아진다. 인가·관리 설정과 업무 계측은 별도 코드량을 갖는다. 내부 JSON 조립과 수동 binder 테스트는 줄일 수 있다. 현재 `ObservabilityTests.java` 106줄은 정제·수신·업무 검사가 섞여 있어 통째 삭제 대상이 아니다. 정규화 계측과 관리 노출의 집중 검증을 추가한다.
- **Frontend:** 고립된 16줄 경계 및 JS 핸들러·전송/큐 일부가 전문 SDK로 이전 가능한 상한의 시작점이다. 개인정보 allowlist, API/업무/worker 진단, 서버 수신의 유효성·DoS/중복 제한은 이전 후에도 필요하다. R02의 코드·테스트 순감소 기대치는 0이다. 적용을 검토할 때 실제 endpoint와 기존 큐를 제거한 전체 diff로 산정한다.
- **외부 저장 비용:** Sentry 자체 호스팅 공식 최소 안내는 4 CPU 코어, RAM 16 GB + swap 16 GB, 디스크 20 GB다. Compose 다중 서비스와 장기 저장의 디스크·백업·복구·마이그레이션이 필요하다. GlitchTip 공식 설치 가이드는 메모리 최소 256 MB·권장 512 MB 수준을 안내하며 실제 PostgreSQL·worker·retain/백업 비용은 배포 구성에 따라 산정한다. 최신 7.0 설치는 PG 15+ 확인이 선행한다. Overload 사용자 DB와 저장 수명/접근이 다른 별도 DB 또는 별도 운영 인스턴스 비용을 비교한다. [Sentry 자체 호스팅 요구](https://github.com/getsentry/sentry-docs/blob/master/develop-docs/self-hosted/index.mdx) · [GlitchTip 설치](https://glitchtip.com/documentation/install/)
- **중앙 운영:** Alloy/Loki/Grafana와 Prometheus를 조합하면 각각의 서비스 업데이트, 파일/TSDB·Loki 데이터 보관 및 대시보드 백업이 생긴다. Prometheus 비용은 sample rate·series cardinality·retention, Loki는 전송량·retention·스토리지 방식에 따라 달라진다. 현 트래픽과 보존 요구를 실측한 뒤 비용을 산정한다. 이번에는 해당 서비스를 실행하거나 최소 컨테이너 수·실제 RAM·디스크를 산정하지 않았다. [Prometheus 저장소](https://prometheus.io/docs/prometheus/latest/storage/) · [Loki 배포](https://grafana.com/docs/loki/latest/get-started/deployment-modes/)

## I. 최종 판단표

| 대상 | 판단 | 규모와 승인 후 확인 |
|---|---|---|
| `OperationalLog`, `*Errors`, 운동/디로딩/계정·인증·공급자 기록 | **KEEP** | 0. Commit/rollback/re-confirmed 및 업무 분류를 현재 스키마로 검증한다. |
| `OperationalJson`과 Boot/Logback 회전·async | **KEEP** | 0. 기존 정제 조건을 유지. 내장 로그 형식으로의 축소는 fixture에서 동등성 확인 후 평가한다. |
| 내장 ECS/GELF/Logstash로 포맷 교체 | **DEFER** | S. 원문/MDC 미노출과 상한 회귀에 효과가 증명될 때. |
| logstash-logback-encoder 추가 | **REJECT** | 0. 보안 규격을 여전히 직접 구성하고 외부 버전 축이 추가된다. |
| `OperationsEndpoints`의 일반 관리 응답·직접 JVM/Hikari | **REPLACE** | M. 관리 포트, 접근 범위, 표준 메트릭을 바꾸고 수동 tracker를 없앤다. |
| `OperationsEndpoints.Management`의 readiness 제품 조건 | **SIMPLIFY** | S–M. Actuator 상태 모델과 health group 사용. 기존 비동기 DB/스키마 신호의 동등성이 필요한 부분을 좁게 남긴다. |
| `OperationalMetrics.http`와 수동 snapshot | **REMOVE** | S. 자동 HTTP Timer와 표준 조회로 전환하고 자체 집계·응답 조립을 삭제한다. |
| `JobObservability`, client intake·formatter의 자체 count | **SIMPLIFY** | S. MeterRegistry 세트로 이전. 실제 작업·부분 실패, 수집/중복/제한, 정제 드롭의 의미를 유지한다. |
| 공개 Health, `RequestIdFilter` 및 종결·MDC·트랜잭션 | **KEEP** | 0–S. 계측 호출과 폐기 경로 특례만 정리. 중첩 dispatch·프록시·error 계약을 통합 검증한다. |
| `ClientDiagnostics` 및 확정한 큐·TTL·빈도·익명 보호 | **KEEP** | S. 관리 등록과 분리. 세션/CSRF/인증 경계, 전역 rate·동시성·중복 정책 유지. |
| PWA `RenderBoundary`·전역 hooks·API·오프라인·SW·업데이트 | **KEEP** | 0. 현재 변경 없이 보존. 관련 집중 검증은 bundle이 바뀔 때 수행한다. |
| Prometheus Registry·중앙 수집/대시보드·host/컨테이너 exporter | **DEFER** | M. 수집/보존 사례가 확정되면 수집기와 registry를 함께 검토한다. |
| Sentry React·GlitchTip·Sentry SaaS·Faro | **DEFER** | M–L. 실제 수집·저장·그룹화 경계를 확정하고 이중 전송 없이 이전한다. |
| Sentry 26.11 자체 호스팅, OpenTelemetry Browser를 현행 오류 스택 대신 사용 | **REJECT** | 0. 현 규모에서 운영 자원 또는 필요한 기능의 부족. |
| Micrometer Tracing·OTel Java 분산 전파 | **DEFER** | M. 서비스 경계가 늘고 표준 trace가 업무상 필요할 때. |
| Windows 검수 런처·TLS/프록시·DB·기존 trace/writer/diagnose | **KEEP** | 0–S. 새 Actuator 관리 주소 접근만 수정. 검수 교체나 프로세스 관리자 설치는 별개 판단. |
| 운영 프로세스 수명·보존 | **REPLACE** | 운영 배포에서 자체 수명·회전 기능을 새로 옮기는 대신 Docker/Compose 또는 OS 서비스·로그 기능을 채택한다. 기존 검수 실행기 적용 범위는 계속 D다. |

## J. Phase B-R02 적용 계획

사용자 승인 후 다음 변경을 진행한다. 아래 순서는 구현과 확인 순서다.

1. **BOM과 관리 경계.** Backend `build.gradle`의 Boot 4.1 계열을 승인 시점 최신 패치(조사 기준 4.1.3)로 올리고 `implementation 'org.springframework.boot:spring-boot-starter-actuator'`를 추가한다. BOM의 Micrometer 1.17.3 기준으로 실효 의존성을 확인한다. 라인 전체 업그레이드 효과는 기존 Auth/OIDC/Session/JPA 회귀로 확인한다. Prometheus·trace 또는 PWA 의존성 추가는 현재 계획에서 보류한다. 운영 개방 없는 전용 관리 포트·루프백, 읽기 전용 허용 목록, 전용 인가 체인 및 `Cache-Control: no-store`를 설정한다. 포트는 런처가 안전하게 고르고 검수 상태에 기록한다. 물리 포트와 신뢰된 호출자의 경계를 준비한 뒤 PWA 공통 게이트웨이·TLS 릴레이·배포 proxy에서 관리 경로를 차단한다.
2. **내부 endpoint 전환.** `OperationsEndpoints.operationalPoolTracker`, `Management.respond`, 직접 MX/Hikari JSON, `OperationalMetrics.http/snapshot` 호출을 찾아 제거한다. `operationsFilter`는 진단 경로만 세션 앞에서 등록하는 작은 설정으로 옮긴 뒤 기존 `OperationsEndpoints.java`와 내부 옛 응답을 폐기한다. 근거가 필요한 현재 readiness probe의 짧은 interval/stale/single-flight·스키마 확인은 별도 `HealthIndicator`에서 작은 구현으로 유지한다. 관리 그룹 200/503, 업무 공개 Health의 응답 모양과 상태 검증, DB 고갈과 차단 시 public HTTP 연결 시간·liveness 각각을 확인한다. `common-review.mjs`의 관리 조회 명령과 관련 사용처를 새 port/path로 같은 변경에서 이전한다. 폐기한 `/_ops`를 보여주는 이중 관리 계약은 정리한다.
3. **제품 메트릭 연결.** `ClientDiagnostics`, `JobObservability`와 포맷 드롭에 작은 pre-registered meter 세트를 연결한다. 특정 제품 이벤트의 결과·횟수와 단위는 운영 문서로 명시한다. `OperationalMetrics.java` 전량 및 Request ID의 HTTP 집계 호출·폐기 경로 특례를 제거한다. 업무 결과·사용자 계약으로 사용하는 로그, 정책, emit timing과 request-scoped 상관 관계를 그대로 검증한다. 특정 HTTP 예외나 readiness 실패를 이중 집계하지 않는다.
4. **집중 검증.** WORK 07의 빠른 검사와 repo 집중 회귀를 우선 사용한다. 선택한 실제 Boot 패치에서 Management success/denied/proxy 차단 및 HTTP route/cardinality, Hikari instrumentation 한 경로, async/error dispatch, 여러 요청의 상태/시간/오류, 누적 meter, DB degraded/recovery, Auth 쿠키/세션 전 intake와 Spring transaction commit/rollback의 표본을 격리하고 확인한다. 합성 입력으로 stdout JSON·회전·정제를 현재 스키마와 대조한다. `/api/v1/health` 및 `/api/v1/diagnostics/client`의 계약, 운동 START/SNAPSHOT/FINISH, ACK 불확실·기기 편집과 workout generation 보호를 기준으로 API 회귀를 수행한다. 기존 테스트 중 내부 JSON 필드 세부 검사만 표준 metric 및 접근 게이트 테스트로 갱신한다.
5. **정리·적용 준비.** Backend 구현 규모는 관리/보안/제품 meter를 포함해 작음~중간, 운영 프로필·검수 런처 주소 변경과 문서 회귀를 함께 본다. 현재 안은 제품 브라우저 번들·정적 파일·worker 변경을 요구하지 않는다. 공개 API, 데이터 형식, 인증·저장 계약이 동일하게 검증되면 앱 버전과 최소 지원 판본, 미전송 데이터 초기화 변경이 필요 없다. 재시작·실제 배포는 검증과 개별 적용 승인에 맞춘다.

**Phase C**는 채택 후 관측성 구조를 기준으로 정상 운영에서 놓칠 수 있는 실제 장애 경로의 전수 검증을 수행한다. 이번 PoC와 R02의 집중 검증은 통합 장애 시나리오의 대체로 처리하지 않는다. **Phase D**는 사용자 메시지·복구 UX와 제품 승인 경로다. **운영 배포**에서 실제 로그 수집·시계열·대시보드·알림 및 Cloudflare/Caddy, backup/retention과 접근 제어를 결정한다.

## K. 범위, 환경, 남은 검증

- 양쪽 AGENTS와 엔지니어링 현황, 최신 계약 및 코드를 대조했다. 근거는 [Phase A](WORK11-PHASE-A-OBSERVABILITY-AUDIT.md), [Phase B](WORK11-PHASE-B-OBSERVABILITY.md), [운영 관측성](../observability.md), [PWA 개발 규칙](../frontend.md), [Backend 개발 규칙](../../../../overload-server/docs/engineering/backend.md), [진단 API](../../../../overload-server/docs/api/client-diagnostics.md), [인증 배포](../../../../overload-server/docs/engineering/auth-deployment.md), [검증 환경](../../../../overload-server/docs/engineering/test-environment.md), [공통 검수](../../../scripts/review/COMMON-REVIEW.md), [WORK 07 검증](WORK07-TEST-OPTIMIZATION.md), [WORK 08 정책](WORK08-PHASE-A-SESSION-AUDIT.md), [Task 009](../../../../overload-server/docs/tasks/task-009-redesign-v1.0.md)이다. 웹 출처는 관련 판단 옆에 기록했다.
- 격리 산출물은 두 Git 저장소 바깥의 `r01-poc`에 있다. 4.1.2 호환성용 H2 앱 3구성과 Sentry React 합성 오류·루프백 대역을 실행했다. Spring PoC는 fixture JDBC 주입과 route query 인코딩을 수정 후 재실행했고 최종 9회 실행을 표에 사용했다. 공유 Health HTTPS는 기존 CA로 Node에서 확인했다. 기존 공통 서버, 실제 데이터 및 외부 SaaS에 합성 오류를 보내지 않았다.
- PC HTTP 4175와 LAN HTTPS 4176의 실제 `/api/v1/health`는 200 UP, `release.json`은 v0.9.1 / `8936e272f7345d541034d68e`였다. `/_ops/metrics`는 각각 404/403. 현재 `/actuator/health`는 양쪽 모두 PWA HTML 200으로 폴백한다. PostgreSQL 18.6의 `flyway_schema_history`는 읽기 전용 쿼리로 V74 성공·성공 이력 74건을 확인했다. 공통 smoke로 양쪽에서 최신 v0.9.1·최소 v0.4.1, HTML·Service Worker와 정적 해시를 재확인했다. 로컬 초기화 없는 선택 업데이트는 Phase B의 배포 판정이다. 관리 인증 조회는 readiness/metrics 모두 200이었고 JSON 상위 필드를 대조했다. Backend·gateway·TLS 및 검수 수명 로그의 최근 표본은 JSON 필드 이름만 확인했다.
- PWA HEAD `21c6084`, Backend HEAD `298f751`, 두 `main`은 각각 origin보다 2커밋 앞이다. 시작 당시 Phase B 수정과 기존 미추적 Phase A 보고서를 보존했다. 제품 소스·런타임 의존성·버전·스키마 변경, 공유 검수 재기동, 운영 인프라·계정, Git stage·commit·push는 수행하지 않았다. 이번 저장소 산출물은 이 보고서 한 건이다.
- 실제 제품 전체 스위트 재실행, 패치 4.1.3을 사용한 실제 제품 구성, PostgreSQL 장애, HTTP/계측 동시 부하, Safari/iPhone, Faro/GlitchTip/OTel 설치 및 외부 전송, Phase C 종합 검증은 이번 조사에서 수행하지 않았다. 운영 도구의 용량·비용은 배포 설계 입력이 정해진 후 측정한다.
- 조사 소요 시간은 약 18분(15:49–16:07 KST)이다. R02와 기술 채택은 사용자 검토 대기 상태다.
