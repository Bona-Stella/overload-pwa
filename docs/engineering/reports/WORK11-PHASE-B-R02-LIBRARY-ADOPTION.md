# OVERLOAD WORK 11 Phase B-R02 — 표준 관측성 라이브러리 적용

2026-12-13 KST · PWA v0.9.1 / 최소 지원 v0.4.1 · PostgreSQL 18.6 / Flyway V74

## A. 구현 요약

R01에서 승인한 안 2를 적용했다. Backend는 Actuator와 Micrometer로 내부 Health·JVM·Hikari·HTTP 지표를 제공한다. JDK MXBean 자체 집계, 수동 Hikari tracker, 대표 dispatch의 자체 HTTP 집계와 구형 관리 JSON 응답을 제거했다. 공개 Health, Request ID/MDC, 업무 및 트랜잭션 사건, Logback과 구조화 로그 정제, PWA 진단을 유지했다. Windows 실행기는 기존 PWA 릴리스와 전용 DB를 재사용하고 별도 Actuator 준비 상태를 확인한다. DB 지연을 관리 요청에 전파하지 않도록 작은 비동기 Flyway 검사만 제품에 남겼다. Prometheus Registry, 분산 추적, 브라우저 SDK와 수집 플랫폼은 보류한다. [Phase A](WORK11-PHASE-A-OBSERVABILITY-AUDIT.md) · [Phase B](WORK11-PHASE-B-OBSERVABILITY.md) · [R01](WORK11-PHASE-B-R01-LIBRARY-ADOPTION-REVIEW.md)

## B. 보안 패치와 실효 의존성

- 공식 안정판을 다시 확인해 Spring Boot 4.1.3을 적용했다. CVE-2026-59413의 4.1 수정 버전이며 4.1.4는 조사 시점에 릴리스 전이었다. Java 25.0.5, Gradle 9.8.2 및 BOM 관리 구조를 유지했다. [공식 릴리스](https://spring.io/blog/2026/11/20/spring-boot-4-1-3-available-now/) · [BOM 변경](https://github.com/spring-projects/spring-boot/releases/tag/v4.1.3) · [보안 권고](https://spring.io/security/cve-2026-59413)
- 직접 추가한 의존성은 spring-boot-starter-actuator 한 개다. 패키지에는 Actuator, Actuator autoconfigure, Boot health, Boot Micrometer metrics/observation, Micrometer core/Jakarta9, HdrHistogram 2.2.2가 추가됐다. BOM으로 Micrometer commons/observation 1.17.2→1.17.3, Framework 7.0.10→7.0.11, Security 7.1.2→7.1.3, Session 4.1.1→4.1.2, Hibernate 7.4.13→7.4.15, Jackson 3.1.7→3.1.8과 일부 JSON·바이트코드 라이브러리가 변경됐다. Flyway 12.4.0, JDBC 42.7.14, Hikari 7.0.2, Logback 1.5.38 및 SLF4J 2.0.20을 유지했다.
- Spring Boot와 Micrometer는 Apache-2.0이다. HdrHistogram은 public domain/CC0 고지와 BSD 2-Clause 선택권을 명시한다. 이 단계는 공식 보안 권고와 실제 JAR 의존성을 대조하는 범위이며 전이 의존성 전체 SBOM 감사는 수행하지 않았다. [Boot 라이선스](https://github.com/spring-projects/spring-boot/blob/main/LICENSE.txt) · [Micrometer 라이선스](https://github.com/micrometer-metrics/micrometer/blob/main/LICENSE) · [HdrHistogram 라이선스](https://github.com/HdrHistogram/HdrHistogram/blob/master/LICENSE.txt)
- Actuator를 넣기 전에 먼저 4.1.3만 적용한 별도 제품 복사본을 빌드하고 단위 검사를 실행했다. 누락된 기준 테스트 데이터를 보완해 해당 테스트를 재통과했다. 최종 코드에서 인증·세션·OIDC·JPA/Flyway와 운동 흐름을 격리 회귀 검증했다.

## C. 자체 구현 정리

| 대상 | 적용 |
|---|---|
| OperationsEndpoints.java 187줄 | 기존 관리 응답, 직접 JVM·Hikari 계측 및 수동 tracker를 제거했다. 관리 child context 인가, 제품 포트 차단, 진단 전용 등록 및 SchemaReadiness를 배치했다. |
| OperationalMetrics.java 57줄 | 자체 HTTP 집계·상한·snapshot과 RequestIdFilter의 자체 누계 호출을 제거했다. 표준 Timer와 Registry로 조회한다. |
| JobObservability | 고정 job의 업무 결과 Timer, rollback·recovery Counter, 마지막 성공과 연속 실패 Gauge. 부분 롤백은 메서드 정상 반환과 별도로 업무 실패에 계수한다. |
| ClientDiagnostics | accepted/duplicate 이벤트, rejected/rate_limited/failed 요청 Counter. Request ID 뒤, Session·Security 앞의 수집 필터를 유지한다. |
| OperationalJson | 허용 목록에서 제외된 필드, 크기 및 직렬화 폐기만 집계한다. AsyncAppender 포화와 OS 단계의 정확한 유실 수는 관측되지 않는다. |

Phase B 작업 트리 보존본 대비 Backend src/main은 **+408 / −294줄, 순증 114줄**이다. Java 소스만 보면 **+380 / −294줄, 순증 86줄**이다. 기존 관리·집계 파일의 244줄을 삭제했으며 별도 인가·관리 경계와 제품 readiness를 명시해 총량은 늘었다. Backend src/test는 **+298 / −10줄**이다. 기존 ObservabilityTests를 보존·확장하고 실제 제품의 관리 경계와 V74 readiness를 검증하는 테스트를 추가했다. HTTP Timer·Hikari tracker와 관리 응답은 각 한 경로만 운영한다. [운영 메트릭의 이름·단위](../observability.md#일반-health와-내부-지표)

## D. Health와 관리 보안

공개 GET /api/v1/health는 200과 기존 JSON 상태 UP을 유지한다. 관리 포트는 기본 비활성이다. 공통 검수의 전용 루프백 management child context에서 관리 키와 정확한 경로의 GET만 허용한다. 관리 Cookie·Authorization·Origin을 거절하고 Health query를 차단한다. metric 태그 조회는 별도 인가 뒤 허용한다. 응답은 no-store다. Health·liveness·readiness·metrics 및 개별 meter를 열며 env·configprops·heapdump·threaddump·logfile·loggers·shutdown·mappings·prometheus를 제외한다.

Readiness는 Spring 수명주기와 Flyway 성공 이력 확인을 결합한다. probe 간격 5초, 동시 최대 1, SQL timeout 1초와 2초 budget, 표본 유효 시간 15초다. 기본 DB indicator는 끄고 liveness에 DB나 공급자를 포함하지 않는다. V74 격리 PostgreSQL에서 풀 고갈 시 기본 동기 DataSourceHealthIndicator가 실제로 대기하는 동안 제품 관리는 2초 이내 응답했다. DB 일시 정지·재개, Flyway 이력의 일시적 비가용·복구, pool 고갈 중에 공개 Health·liveness 유지와 readiness DOWN/UP을 확인했다.

PC·LAN·일반 Spring에서 기본 경로, trailing slash, 인코딩 및 경로 파라미터 표본, GET·POST, 쿠키·잘못된 키를 포함한 총 54건을 차단했다. 응답 본문·Content-Type에 관리 정보 및 SPA 폴백이 없었다. [운영 인가 및 내부 조회](../observability.md#일반-health와-내부-지표)

## E. 제품 기능 유지

- Request ID 발급, MDC 수명, REQUEST/ERROR/async dispatch, 프록시 상관 ID, 커밋·롤백·재확인 로그를 유지했다. 합성 이메일·OTP·쿠키·토큰·query·본문·SQL·예외 원문과 임의 MDC·SLF4J 필드의 정제 회귀를 검사했다. Logback의 회전·압축·비동기 설정을 유지했다.
- OTP, Google OIDC, 재인증, CSRF·세션·기기, 운동 START/SNAPSHOT/FINISH, 동일 요청 확인, rollback, 데이터 세대·편집권 계약을 격리 검증했다. 관리 요청에 Set-Cookie와 업무 세션 신규 생성이 없었다. 공통 검수는 공개 조회와 합성 진단만 사용했다.
- 12개의 합성 UUID와 정상·409 요청이 한 MVC route 템플릿의 총 15회로 계수됐다. HTTP Timer는 서버의 응답 처리 관측이다. 사용자 전달, 커밋, ACK는 독립 증거를 사용한다. 취소·프록시 중단 경계는 기존 집중 검사로 확인했으며 연결 취소 변형별 Micrometer count와 실제 저장 결과를 연계하는 검증은 Phase C에 남겼다.
- PWA 진단 소스와 큐·TTL·용량·retry·worker를 유지했다. 실제 PC·LAN에서 중복 요청을 포함해 합성 진단 네 요청 모두 204, Set-Cookie 없음, accepted +2 및 duplicate +2를 확인했다. [진단 API](../../../../overload-server/docs/api/client-diagnostics.md)

## F. 실제 제품 성능 및 비용

기존 Phase B 제품 JAR와 R02 JAR를 Windows·Temurin 25.0.5, 동일 JVM 옵션과 사전 V74 준비한 격리 PostgreSQL 18.6에서 각각 두 번 새 프로세스로 실행했다. /api/v1/health와 /api/v1/app-version을 번갈아 60회 준비하고 120회를 순차 측정했다. 기동은 첫 공개 Health 200, CPU는 해당 요청 구간의 프로세스 누적 시간 차, 메모리는 직후 값이다.

| 항목 | Phase B (4.1.2) | R02 (4.1.3 + Actuator) |
|---|---:|---:|
| 실제 Backend JAR | 60,859,255 B | 63,024,010 B |
| 런타임 JAR 수 | 91 | 99 |
| 기동 | 6.78–6.99 s | 7.12–7.24 s |
| Working Set | 328.8–337.0 MiB | 352.3–355.9 MiB |
| Private Bytes | 357.9–363.9 MiB | 380.2–384.2 MiB |
| RTT p50 | 1.13–1.19 ms | 약 1.49 ms |
| RTT p95 | 1.58–1.89 ms | 2.06–2.13 ms |
| CPU / 120회 | 0.36–0.50 s | 0.66–0.72 s |

JAR 차이는 2,164,755 B다. 실제 제품의 보안 패치와 표준 계측·별도 관리 리스너를 함께 포함한 결과다. R01 합성 PoC와 측정 대상이 다르다. 운동 쓰기 부하, 동시 트래픽, 장기 CPU·GC, 관리 포트만의 비용은 미측정이다. 현재 구성은 별도 메트릭 저장·수집 프로세스를 요구하지 않는다.

## G. 검증 결과

| 상태 | 결과 |
|---|---|
| PASS | 최종 Backend 단위 466건, bootJar, 관리·V74와 수정 영향의 PostgreSQL 4건. 최종 실행 1분 13초. |
| PASS / REUSED | 별도의 Request ID·async·ERROR 등 PostgreSQL 7건. 광범위 PostgreSQL 집중 검사는 374건 중 372건 통과, 두 작업의 비웹 기동 실패를 수정하고 두 건을 최종 테스트에서 모두 통과했다. 새 관리 2건도 최종 결과로 대체했다. 넓은 실행 3분 22초. |
| FAIL → PASS | 패치 전용 복사본에 기준 데이터가 누락됐던 단위 테스트를 보완했다. 관리 fixture의 풀 크기 1은 Flyway의 기동에 부족해 조정 뒤 실제 풀 고갈을 확인했다. 비웹 컨텍스트도 Health 그룹 정의와 조화되도록 변경했다. |
| PASS | 변경한 실행 도구와 PWA 진단 집중 Node 검사 7건, 실행기·TLS 구문 검사, 실제 PC·신뢰 CA LAN Health·버전·정적 해시 및 관리·진단 검증. |
| REUSED | v0.9.1 기존 런타임·worker·정적 산출물. 변경 영향이 없는 전체 PWA 회귀와 번들 빌드는 재실행하지 않았다. |
| UNVERIFIED / DEFERRED | 실제 iPhone Safari/설치형 PWA, 컨테이너 운영 배포, 중앙 수집, 실제 연결 취소 변형별 Meter와 Phase C 장애 전수 재현. |

## H. PC·LAN 공통 검수 적용

17:06 KST 최종 검증 기준 PC HTTP 127.0.0.1:4175, LAN HTTPS 192.168.0.3:4176, 제품 Spring 127.0.0.1:13387, 전용 Actuator 127.0.0.1:13375다. Backend 빌드 a1d16dfa89112ba144cf277a1fb2fee1dff4d545f73d328f9667c9c10f9bdd04, 인스턴스 9163142b-46ac-4088-b459-896eea085da7로 교체됐다. 내부 liveness·readiness UP과 메트릭 이름 109개를 확인했다.

- 배포 전후 PostgreSQL 18.6·V74 성공 74건, public 53개 표의 행 수 및 정규화 row fingerprint가 동일했다. Spring Session 및 인증 기기/신원 테이블을 포함한다. 기존 컨테이너 ID 3dcb71a107cc…, StartedAt·restart 수·named volume, PostgreSQL 서버 시작 시각·클러스터 식별자와 Docker stop/start/die 포함 lifecycle 이벤트 0건을 대조했다.
- 앱 v0.9.1, 최소 v0.4.1, release 8936e272f7345d541034d68e, HTML·worker·정적 자산 파일 183개 SHA-256이 일치했다. 새 앱 릴리스나 데이터 초기화는 사용하지 않았다.
- 첫 시작에서 기존 개발자 데이터셋 대신 오래된 기본 포인터를 선택해 보호된 DB descriptor 검사에서 중단됐다. 당시 생성한 미사용 로컬 서명 파일만 제거하고 실제 DB와 일치하는 developer-baseline 선택자로 복구했다. 첫 성공 기동의 4175가 LAN HTTP까지 바인딩된 것을 확인해 원래 PC 전용 루프백으로 다시 교체했다. 기존 4176 TLS 릴레이는 유지하고 새 게이트웨이까지의 공개 관리 차단을 확인했다. TLS 릴레이 소스에도 명시 차단을 반영했다.
- 교체에는 stop --replace-release와 --reuse-frontend를 사용했다. 기존 운영 로그를 보존했다. Gate·Backend의 시작/종료 증거를 확인했다. PWA HEAD 21c6084, Backend HEAD 298f751을 유지하고 기존 Phase A/B/R01 작업을 보존했다. Stage·commit·push 및 DB migration은 수행하지 않았다. 양쪽 AGENTS는 같은 공통 원칙을 사용한다.

## I. Phase C 인수인계

운영자는 전용 Actuator 포트의 readiness와 메트릭, Spring JSON·프록시별 요청과 프로세스 로그 및 PWA 진단을 함께 확인한다. Phase C는 200 후 전달 중단·ACK 불확실, 각 프록시 reset/timeout, 실제 worker 갱신과 iOS 복귀, 로그 큐·디스크 압력, 비정상 종료의 증거 공백을 종단 검증한다. 과거 장애 중 직접 증거가 없는 원인은 미확정이다. 운영 수집·저장·알림의 실제 배포, Cloudflare/Caddy 적용과 사용자 오류 UI는 후속 단계다.
