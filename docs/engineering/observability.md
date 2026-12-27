# Overload 운영 관측성

공통 검수 로그와 V1 운영 연계의 기준이다. 서버·게이트웨이·브라우저의 실제 처리 경계를 기록하고 기존 업무 API와 운동 저장 계약을 적용한다.

## WORK 11 진행 상태

**2026-12-14 KST · WORK 11 기술 구현 COMPLETE.** [최종 기술 마감 및 인수인계](reports/WORK11-TECHNICAL-CLOSEOUT.md)

| 단계 | 상태 | 근거 |
|---|---|---|
| Phase A · 관측성 조사 | COMPLETE | [조사 및 발견 사항](reports/WORK11-PHASE-A-OBSERVABILITY-AUDIT.md) |
| Phase B · 구조화 로그 및 장애 추적 기반 | COMPLETE | [구현과 검증](reports/WORK11-PHASE-B-OBSERVABILITY.md) · [R01 라이브러리 검토](reports/WORK11-PHASE-B-R01-LIBRARY-ADOPTION-REVIEW.md) · [R02 표준 라이브러리 적용](reports/WORK11-PHASE-B-R02-LIBRARY-ADOPTION.md) |
| Phase C · 실제 장애 추적과 수집 검증 | COMPLETE | [최종 추적 보고서](reports/WORK11-PHASE-C-FAULT-TRACE-VALIDATION.md) |
| Phase C-R01 · 브라우저 진단 배포 | COMPLETE · HIGH RESOLVED | [공통 v0.9.2 배포 및 검증](reports/WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md) |
| Phase C 후속 · React 및 Worker 장애 검증 | COMPLETE | [격리 Chromium 판정](reports/WORK11-TECHNICAL-CLOSEOUT.md#격리-chromium-판정) |
| API Docs · 감사 및 보완 | COMPLETE | [제품 HTTP 경로 114/114 및 루프백 관리 경로](../../../overload-server/docs/api/README.md) |
| Phase D-R01 · 오류 안내와 운동 복구 | IMPLEMENTATION COMPLETE | [구현 및 검증](reports/WORK11-PHASE-D-ERROR-UX-POLICY.md#m-d-r01-구현과-검증) |
| Phase D-R02 · 오류 안내 Preview | IMPLEMENTED | [오류 안내 Preview](reports/WORK11-PHASE-D-R02-ERROR-UX-PREVIEW.md) |

사용자 시각 검수는 **UI PREVIEW REVIEW — DEFERRED**, iPhone Safari·설치형 PWA는 **PENDING — DEVICE VALIDATION**, Worker 수정과 D-R01의 공통 환경 적용은 **PENDING — RELEASE VALIDATION**이다. 과거 서버 중단 원인은 **UNKNOWN**이다. 다음 작업은 WORK 10의 주간 일정 드래그 및 날짜 스와핑이며, 이후 WORK 12에서 설정의 고객지원 및 정보 영역을 다룬다. [후속 검수](reports/WORK11-TECHNICAL-CLOSEOUT.md#후속-검수) · [다음 작업](reports/WORK11-TECHNICAL-CLOSEOUT.md#다음-작업)

## 구조화 기록

Backend는 SLF4J·Logback과 Spring Boot 4.1의 `StructuredLogFormatter`를 사용한다. 공통 검수의 접근·업무·진단 logger만 INFO로 활성화한다. 일반 프레임워크 경고는 고정 이벤트, logger·예외 클래스와 사용 가능한 Request ID만 출력한다. 프록시와 실행기는 유한 큐를 사용해 JSONL을 기록한다. 구조화 레코드는 한 줄이고 UTF-8을 사용한다. [Spring Boot 로깅](https://docs.spring.io/spring-boot/4.1/reference/features/logging.html)

| 필드 | 형식·규칙 |
| --- | --- |
| `schemaVersion` | 정수 1 |
| `timestamp`, `startedAt` | UTC ISO 8601 ms. 요청 처리 시간은 monotonic clock으로 측정 |
| `level` | DEBUG/TRACE는 제한적 조사, INFO는 정상 결과 및 진단 접수, WARN은 복구 가능 또는 의존성 실패, ERROR는 예기치 않은 시스템 실패 |
| `service`, `component`, `environment` | 고정 서비스·기능·계층. 검수는 review, 기본 로컬은 local, 실제 운영은 배포 설정에서 지정 |
| `category` | lifecycle, access, application, error, job, client, infrastructure. 향후 별도 보안 사건은 security로 분류 |
| `event`, `outcome` | 아래 카탈로그의 고정 이벤트·단계 결과 |
| `buildVersion`, `buildId`, `releaseId`, `instanceId` | 선택 필드. 프로젝트 빌드 버전, 실제 빌드 지문, 정적 자산 릴리스, 실행 UUID는 각각 별개 |
| `requestId`, `proxyRequestId`, `upstreamProxyRequestId`, `diagnosticId`, `jobRunId` | 필요한 사건에 붙이는 UUID. 업무 인증이나 멱등성에 사용하지 않는다 |
| `method`, `route`, `status`, `durationMs` | 허용 메서드·템플릿·HTTP 정수·ms 정수. 알 수 없는 경로는 고정 fallback |
| `errorCode`, `exceptionType`, `causeCategory`, `sqlState`, `causeTypes`, `frames` | 허용 코드, 클래스, DB 또는 공급자 오류 종류, 안정적 SQLState 범주, 필요한 애플리케이션 프레임 |
| `clientOccurredAt`, `clientRequestId`, `clientProxyRequestId`, `clientStatus`, `clientDurationMs` | 브라우저 관측값이다. 서버 수신 시각과 별도로 사용하며 ID 일치 여부는 서버·프록시 증거로 검증 |
| `message` | 표준 후보의 선택 필드. 현재 운영 JSON은 원문 메시지를 기록하지 않고 사건 이름·분류를 사용 |

검수 Backend 지문은 Gradle이 판본과 실행 classpath를 준비할 때 런처가 클래스·리소스 상대 경로와 바이트, 의존 JAR 파일 이름을 해시해 만든다. 실행 UUID, 서버 지원 앱 판본, PWA `release.json`의 자산 릴리스와 별개다. 운영 배포는 실제 빌드 산출물의 SHA-256과 프로젝트 버전을 환경 설정으로 제공한다. Git HEAD만으로 작업 트리 빌드를 식별하지 않는다.

## 사건 카탈로그와 추적

| 사건 | 해석 |
| --- | --- |
| `process.start_requested`, `process.preflight_started`, `process.preflight_failed`, `process.started`, `process.start_failed` | 실행 요청, 사전 확인, PID·부모 PID·시작 및 실패 단계 |
| `process.database_ready`, `process.backend_ready`, `process.ready` | DB 소유와 리스너, 실행할 Backend·제어 포트 및 실제 전체 준비 상태 |
| `process.stop_requested`, `process.stop_timeout`, `process.force_stop_requested`, `process.child_exited`, `process.exited`, `process.unexpected_exit`, `process.previous_exit_unknown` | 명시적 종료 요청자 범주와 실제 종료 관측. 자식의 exitCode와 signal은 별개이며 Windows에서 신호가 제공되지 않을 수 있다. 이전 marker에 종료가 없으면 다음 실행에서 증거 공백을 기록 |
| `process.database_stopped`, `process.database_retained`, `process.database_stop_failed` | 런처가 소유한 DB의 종료 또는 릴리스 교체 중 유지 |
| `process.jvm.fatal`, `process.jvm.out_of_memory`, `process.output.observed`, `framework.warning`, `log.write.dropped` | JVM·출력의 제한된 정제 기록과 로그 쓰기 장애. 출력에 원문 인자·환경·Throwable을 복사하지 않는다 |
| `http.request.terminated`, `http.dispatch.terminated`, `http.request.unhandled` | Servlet dispatch 최종 관측과 추가 dispatch. 대표 레코드는 `representative:true`. ERROR dispatch가 이어질 때 원래 실패 행은 별도 dispatch로 유지 |
| `proxy.response.completed`, `proxy.downstream.closed`, `proxy.upstream.failed`, `proxy.asset.failed`, `proxy.tls.failed` | 응답 finish·전송 중 중단·CONNECT/HEADERS/BODY/CONTROL 실패·정적/TLS 오류. `HEADERS_SENT`는 상태 헤더 이후 중단 |
| `workout.read.failed`, `workout.write.failed`, `workout.session.failed`, `routine.request.failed`, `deload.request.failed`, `catalog.video.failed` | 기존 scoped API 응답에서 발생하는 시스템/의존성 이유. HTTP 400 대다수, 401·403·404·일반 409·429에는 전용 시스템 예외 로그를 만들지 않는다 |
| `auth.storage.failed`, `auth.email.delivery_failed`, `auth.oidc.exchange_failed`, `auth.oidc.callback_failed`, `auth.oidc.session_failed`, `auth.session.cookie_failed`, `account.withdrawal.failed`, `account.withdrawal.session_cleanup_failed` | 인증 접근·외부 서비스·세션·탈퇴 트랜잭션 및 뒤따르는 정리 실패를 구분 |
| `workout.start.transaction.completed`, `workout.start_deload.transaction.completed`, `workout.snapshot.transaction.completed`, `workout.finish.transaction.completed`, `workout.editor_transfer.transaction.completed`, `workout.abandon.transaction.completed`, `workout.resolution.transaction.completed`, `workout.record_edit.transaction.completed`, `workout.record_delete.transaction.completed`, `account.workout_reset.transaction.completed`, `account.withdrawal.transaction.completed` | transaction synchronization이 확인한 COMMITTED/ROLLED_BACK/UNKNOWN. START·SNAPSHOT·FINISH에서 관측된 반복은 `writeResult:CONFIRMED_EXISTING`, 첫 적용은 `APPLIED`. 작업이 도착했어도 트랜잭션 시작이 실패하면 오류 사건과 HTTP를 확인 |
| `job.execution.completed`, `job.execution.failed`, `job.execution.recovered`, `job.transaction.rolled_back` | 임시 인증 정리, 운동/디로딩 자동 종료, 주간 확정·순환, 일별 훈련 리뷰. 공회차는 집계에 반영하고 사건은 처리 건수 또는 이상 전이 중심으로 기록. 반복 실패 로그는 작업별 최대 5분마다 |
| `client.*`, `workout.sync.*`, `pwa.update.*` | [수집 API의 허용 이벤트](../../../overload-server/docs/api/client-diagnostics.md). 서버가 보고를 수신한 사실과 브라우저가 관측한 사건을 함께 확인 |

4176은 요청에 릴레이 UUID를 생성하고 4175는 독립 UUID를 생성한다. 4176의 로그는 4175가 응답한 ID를 `upstreamProxyRequestId`로 기록한다. 브라우저가 받은 `X-Overload-Review-Request`는 요청이 4175에 도달하면 4175 ID, 그 전 연결 거부면 4176 ID다. 게이트웨이는 외부 전달 키·ID를 교체하며 Spring의 검수 전달 ID는 일치하는 실행별 키로만 수락한다. 공개 `X-Request-ID`는 Servlet 진입 시 생성한 별도 UUID이고 REQUEST·ERROR에서 동일하다. MDC는 복원/제거된다. 현재 Servlet 동기 처리와 스케줄러의 독립 작업 UUID가 구현 범위다. 비동기 Servlet 업무를 도입할 때 해당 실행자에서 명시적으로 문맥을 전달한다.

Servlet 진입 전에 거부된 HTTP/TLS는 앞단에서 확인한다. Security의 정규화 route는 HandlerMapping이 없으면 범주 수준이다. 응답 finish는 프록시 출력 완료, Spring의 종료는 dispatch 관측값, 저장 완료는 트랜잭션 후 확인값이다. 브라우저 수신과 로컬 ACK 확정 여부는 각각 별도다. timeout·downstream 종료는 이미 시작된 저장의 커밋을 부정하지 않는다. 작업·요청 trace ID를 인증, 세대, 멱등키, 세션, 편집권, revision의 제품 계약에 사용하지 않는다.

## 정보 보호

예외 메시지·전체 Throwable, 본문·운동·메모·루틴 파일·URL query 및 사용자 입력은 수집하지 않는다. SQLState는 08/42 및 알려진 상태만 사용한다. 예외 원인 탐색 최대 8개, 앱 소스 프레임 최대 4개, 개별 토큰 100자, 최대 레코드 4,096자/bytes 경계다. Node 프록시는 원문 경로·errno 메시지·TLS 오류 문장을 저장하지 않고 허용된 path 조각·상태만 남긴다. 합성 검수 이메일은 실행기 출력에서 제외했다. 기존 원문 로그와 JVM 장애 자료는 신규 일반 수집 경로에서 제외한다.

브라우저 큐는 탭별 `sessionStorage`를 사용하며 기존 운동 IndexedDB와 수명이 분리된다. 24시간·100건·128KiB, 8건씩, 동시 전송 1개, 실패당 최대 5회, 요청 5초 및 5초 기반 지수 backoff, 429 최대 300초 반영, 30초 중복 억제 정책이다. 계정 변경 및 확인된 운동 초기화에서 큐를 비운다. 저장 공간/전송 실패 시 유한 메모리 큐 또는 폐기가 가능하며 업무 요청을 기다리게 하지 않는다. JavaScript가 실행되지 않으면 이 큐를 사용할 수 없다. Worker의 진단 메시지는 best effort다. 운영에서 Source Map을 사용하면 해당 릴리스의 private artifact에 따로 보관한다.

Phase C에서 공통 검수 v0.9.1의 전용 브라우저 진입점에 초기화가 빠져 있음을 확인했다. C-R01에서 공통 v0.9.2를 적용했고, PC·LAN Chromium의 실제 오류가 Spring 수집 로그에 해당 진단 ID와 함께 남는 것을 확인했다. 부재를 조사할 때는 서버 수신 상태와 브라우저 진입점 및 실제 전송을 함께 확인한다. [C-R01 배포 증거](reports/WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md)

## 사용자용 오류 상세

오류 상세는 기존 허용 목록으로 확인한 `event`와 `errorCode`, 사건 시각과 기기 시간대, 기능, 앱 버전과 실행 유형을 표시한다. HTTP 상태·릴리스·원래 요청 번호·연결 추적 번호는 확인된 항목만 표시한다. 진단 전송이 비활성화되거나 중복이 억제된 사건도 확인된 코드와 이벤트를 표시할 수 있다. 진단 번호는 해당 사건을 포함한 배치의 204 응답을 받은 경우에만 표시한다. 열린 상세는 같은 사건을 유지하며, 뒤따른 재확인 요청은 그 사건의 식별자를 바꾸지 않는다. 화면 요약과 상세 텍스트가 곧 복사 내용이다. [수집 계약](../../../overload-server/docs/api/client-diagnostics.md) · [화면 조작](../product/ui-ux.md#prelaunch-error-details-ux)

## 일반 Health와 내부 지표

공개 `GET /api/v1/health`는 HTTP 가용성과 기존 `{"status":"UP"}`를 유지한다. Spring Boot 4.1.3 Actuator와 BOM의 Micrometer 1.17.3이 내부 Health와 메트릭을 제공한다. 기본 관리 포트는 비활성이다. Windows 공통 검수 실행기는 전용 루프백 포트와 실행별 64자리 hex 키를 사용한다. `npm run review:common -- ops`로 `GET /actuator/health/liveness`, `/actuator/health/readiness`, `/actuator/metrics`를 조회한다. `npm run review:common -- ops --meter http.server.requests`는 개별 메트릭을 조회한다.

관리 응답은 `Cache-Control: no-store`를 보낸다. 키·루프백·허용 경로 검사를 통과한 GET만 처리하며 브라우저 쿠키·Origin·Authorization을 인가에 사용하지 않는다. 공개 Spring, PC 4175 및 TLS 4176에서 두 관리 접두사를 차단한다. 운영 배포는 내부 접근 경계를 별도로 적용한다.

Liveness는 Spring의 프로세스 상태, readiness는 Spring 수명주기와 Flyway 성공 이력에 대한 DB 확인을 사용한다. 검사는 정기 작업의 공용 스케줄러와 분리된 전용 스레드에서 한 번에 하나씩, 이전 검사가 끝난 뒤 5초 간격으로 실행한다. 오래 걸리는 정기 작업은 준비 상태에 영향을 주지 않는다. SQL timeout은 1초다. 검사 진행 및 결과가 2초를 넘기거나 표본이 15초 이상 오래되면 DOWN으로 판정한다. 관리 HTTP가 DB 작업을 기다리지 않는다. 기본 동기 DB indicator는 비활성이고 애플리케이션의 Hikari 정책은 그대로 적용된다.

| 지표 | 의미 |
|---|---|
| `jvm.memory.*`, `jvm.gc.*`, `jvm.threads.*`, `jvm.classes.*`, `process.*`, `system.cpu.*` | Micrometer JVM·OS 표준 메트릭. Heap/non-heap은 `area` 태그, GC pause와 프로세스 CPU/uptime은 해당 Meter 단위로 조회 |
| `hikaricp.connections.{active,idle,pending,max}`, `{acquire,usage,creation,timeout}` | Pool gauge, acquire/usage/creation timer, timeout counter |
| `http.server.requests`, `http.server.requests.active` | 서버 관측 완료 Timer(횟수·총 시간과 통계, Actuator 시간은 초), 활성 요청. MVC route 템플릿과 method/status/outcome. MVC 이전 종료는 고정 fallback으로 집계될 수 있다. URI 값은 meter 이름별 256개로 제한되며 초과 Meter는 등록이 제한된다. ID·원본 URL/query·IP·사용자 입력은 태그에 넣지 않는다. |
| `overload.job.execution`, `overload.job.rollbacks`, `overload.job.recoveries`, `overload.job.consecutive.failures`, `overload.job.last.success` | 고정 업무 job의 결과별 Timer, 롤백·복구 Counter, 연속 실패와 마지막 성공 Unix 초 Gauge. Spring의 예약 메서드 실행 지표와 별개의 업무 결과다. |
| `overload.client.diagnostic.events`, `overload.client.diagnostic.requests`, `overload.readiness.probe.failures` | 진단 accepted/duplicate 이벤트, rejected/rate_limited/failed 요청, 실패한 DB probe 결산. Rate limit 요청도 거절에 포함한다. |
| `overload.logs.format.discarded`, `overload.logs.fields.filtered` | 크기/직렬화 단계의 줄 폐기와 허용 목록에서 제외된 필드를 각각 계수. AsyncAppender 큐 또는 OS 단계의 정확한 유실량은 관측되지 않는다. |

HTTP 완료 집계는 서버 응답 처리의 관측이다. 실제 네트워크 전달·클라이언트 취소는 각 프록시/페이지의 증거를, 저장 성공은 트랜잭션 커밋·동일 요청 재확인·Frontend ACK를 조회한다. 현재 값은 프로세스 단위이며 장기 저장·scrape·알림은 운영 배포 단계의 선택이다.

## 저장 경로와 보존

`logs/common-review/observability/`는 공통 검수에서 실제 수집할 신규 경로다. 기존 gateway.jsonl, TLS·카탈로그·기동 로그는 별도의 과거 근거다.

| 디렉터리 / 출처 | 적용 정책 |
| --- | --- |
| `preflight/`, `lifecycle-launcher/`, `lifecycle-tls/` | 30일, 각 1/9/9MiB + 최대 활성 파트 여유. 전체 목표 20MB 수준 |
| `gateway/`, `tls/` | 7일, 각 23MiB + 최대 2MiB 활성 파트. 종료 원인·접근을 각 계층의 요청 ID로 조회 |
| `backend/backend.jsonl` | 접근·업무·클라이언트 진단을 한 번 기록. 최대 2MB 활성 + 44MB 압축 아카이브 설정, UTC 현재 날짜와 이전 6일. 진단 및 접근 모두에 더 엄격한 공통 상한을 적용 |
| `backend-process/` | Spring stdout/stderr를 정제한 진단만 추가 보관, 7일, 5MiB + 활성 파트 |
| Docker PostgreSQL | 현재 local 드라이버 기본값 20 MB×5 및 압축, 날짜 보장은 운영 collector에서 구성. 공통 Spring JDBC 연결의 error statement·DETAIL·bind를 제한하고 DB 전체 설정은 공유 컨테이너 정책으로 별도 관리 |
| `.local-backups/common-review/jvm-errors/` | 실행 UUID와 PID의 JVM fatal 파일. 다음 실행에서 자체 생성 파일만 30일/64MiB에 맞춰 잘라낸다. 개별 fatal 기록 중 일시 초과 가능. 자동 Heap Dump 및 일반 수집 제외 |

프록시는 gzip 회전·오래된 파일 정리를 새 로그 경로에서만 수행한다. 교대 중 이전 실행의 마지막 활성 파일이 압축되지 않은 상태로 남을 수 있다. 시간/용량 검사는 쓰기 또는 시작 시 이루어진다. 프로세스가 오래 정지한 동안 별도의 만료 타이머는 없다. Node 파일 큐는 성능과 증거를 위해 최대 512행이며 포화·쓰기가 실패하면 다음 성공 시 드롭 수를 남긴다. Spring 파일 큐는 최대 1,024행, 비차단, 정상 종료 flush 최대 1.5초다. 장시간 디스크 고갈·강제 종료·수집기 부재는 증거를 유실할 수 있다. 로그 디렉터리는 Git에서 제외되고 운영 수집자는 읽기 최소 권한만 받는다.

## 운영자 확인 순서

`node scripts/review/diagnose.mjs --since-hours 24 --limit 40`으로 신규 로그의 허용된 열을 조회한다. Request/Proxy/Diagnostic/Job/Instance UUID를 `--id`로 검색한다. 격리 로그를 조사할 때는 해당 디렉터리를 `--root`로 지정한다. 읽지 못한 gzip은 stderr에 파일명과 함께 남기고 나머지를 출력한다.

| 증상 | 확인 순서와 결론 경계 |
| --- | --- |
| 접속 불가·LAN 인증서 | `netstat -ano -p tcp`에서 4175·4176·Spring listener 확인 → `process.ready`/이전 exit → 기존 CA로 HTTPS 확인 → `proxy.tls.failed`. TLS 첫 접속은 ID가 없을 수 있다. |
| 502·timeout·전송 중단 | `proxy.upstream.failed`에서 CONTROL/CONNECT/HEADERS/BODY와 코드 확인 → 응답/close 및 프록시 ID → Spring UUID/dispatch. 프런트 취소와 상대 프로세스 비정상 종료는 서로 독립 증거가 필요하다. 일반 API 10초, 복합 30초, 정책/worker 7/15초, 검수 Spring 구간별/전체 4/15초, TLS 구간 4/20초 및 총 50초가 적용된다. |
| 500·503·DB 문제 | Spring Request ID로 API 실패 분류 및 안전한 SQLState를 찾고 `review:common -- ops`로 readiness·pool acquire timeout 확인 → Docker 상태와 PG stderr 시각 대조. 모든 503을 풀 고갈로 판단하지 않는다. |
| Spring/Node 종료·Windows 재부팅 | 실행 instance + PID를 확인 → `process.stop_requested`, child exit code/signal, timeout → `Get-WinEvent`의 System ID 42/41/1074/6005/6006/6008 및 Application 오류를 timestamp/ID만 조회. 다음 실행이 기록한 종료 공백은 실제 원인 미확정으로 남긴다. |
| Docker 종료·디스크 | 대상 컨테이너를 확인해 `docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.FinishedAt}} {{.RestartCount}}' <container>`와 필요 시 제한된 `docker events --filter type=container --filter event=die`를 사용한다. `Get-PSDrive -PSProvider FileSystem`, OS CPU/메모리 및 프로세스 현재 상태는 시계열과 구분한다. |
| 운동 저장 미확인 | `workout.*.transaction.completed`→Spring 응답→프록시 close→`workout.sync.failed` ACK_UNKNOWN 및 READBACK/REPLAY의 순서 확인. 동일 업무 요청 보호는 제품 상태로 재확인한다. |
| 빈 화면·업데이트 | 공개 버전/Health/HTML/worker와 asset의 실제 해시를 확인 → `proxy.asset.failed` 및 `pwa.update.failed` 단계 → 브라우저 형식 오류·렌더 fallback. 모듈 자체 미실행이면 브라우저 진단이 없을 수 있다. 진행 중인 운동에 자동 새로고침을 사용하지 않는다. |
| 진단 자체 실패 | 404 비활성, 403 출처/credential, 429 예산, `log.write.dropped`와 그 건수·디스크 용량을 확인한다. 배포 번들의 진입점과 실제 수신 POST를 대조한다. 204 이후 파일 보존은 별도로 확인한다. |

운영 계획은 Cloudflare → Caddy → Spring·정적 셸, PostgreSQL 내부 연결이다. Cloudflare Ray ID와 Caddy response의 서버 생성 Request ID를 검색 속성에 연결한다. Caddy access·TLS·upstream 이벤트는 분리하되 client IP 전달은 기존 신뢰 경계를 따른다. 쿠키·집계용 IP·User-Agent·CSRF·OAuth 쿼리와 민감한 헤더는 기본 수집에서 제외하고 Docker socket을 외부에 공개하지 않는다. 서비스/환경/레벨/이벤트 분류와 정규화 route의 저카디널리티 필드만 인덱스·메트릭 후보로 사용한다. 운영에서 TTL·접근 권한·유실 시 서비스 독립성·릴리스 매칭을 검증한 뒤 수집 여부를 결정한다. [운영 인증 경계](../../../overload-server/docs/engineering/auth-deployment.md) · [Cloudflare Ray ID](https://developers.cloudflare.com/fundamentals/reference/cloudflare-ray-id/) · [Caddy 접근 로그](https://caddyserver.com/docs/caddyfile/directives/log) · [Docker 보존](https://docs.docker.com/engine/logging/drivers/local/)
