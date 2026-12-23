# OVERLOAD WORK 11 Phase B · 구조화 로그와 장애 추적

2026-12-13 KST · 검수 v0.9.1 · [운영 관측성 명세](../observability.md)

## A. 요약

Phase A의 조사에 따라 Windows 검수 실행기·두 프록시·Spring·PWA에 같은 구조화 로그 필드와 계층 식별자를 적용했다. 운영자는 Spring에 도달한 요청의 응답 상태와 안전한 예외 원인을 조회하고, upstream 연결/헤더/본문 실패와 브라우저 취소, 운동 트랜잭션 완료와 ACK 미확인을 구별할 수 있다. 프로세스 외부에서 시작·준비·정상 종료·관측된 Java 종료 코드를 기록한다.

계층이 동시에 종료되거나 브라우저가 코드를 시작하지 못하는 경우 일부 증거는 남지 않는다. Phase A의 과거 장애 원인은 미확정 상태다. 운영 Caddy·Cloudflare의 설정·중앙 수집·경보는 배포 단계에 남아 있다.

## B. 발견 사항 대응

| ID | 상태와 대표 구현 | 검증·후속 범위 |
| --- | --- | --- |
| OBS-01 | 구현. [공통 실행기](../../../scripts/common-review.mjs), [프로세스 marker](../../../scripts/review/operational-log.mjs). 시작·ready·종료 요청·Java exit/signal·종료 증거 공백을 기록한다. | 파일 및 종료 증거 공백 테스트. 강제 종료·동시 강제 종료 및 절전은 Phase C. |
| OBS-02 | 구현. [RequestIdFilter](../../../../overload-server/src/main/java/com/overload/overload_server/http/RequestIdFilter.java). MVC template·status·elapsed·representative dispatch, 실행 및 앱 빌드 필드. | REQUEST/ERROR, 필터 순서, Security/OAuth 상태, MDC 및 요청 ID 통합 검사. Servlet 이전·비동기 전이는 Phase C 또는 도입 시. |
| OBS-03 | 구현. [정제 원인](../../../../overload-server/src/main/java/com/overload/overload_server/observability/OperationalLog.java), 기존 scoped advice 및 [트랜잭션 기록](../../../../overload-server/src/main/java/com/overload/overload_server/persistence/TransactionExecution.java). | 합성 정보 비노출, 실제 Query/DB 연결 오류 회귀. 다계층 장애 원인 종합 판정은 Phase C. |
| OBS-04 | 구현. [전송 단계](../../../scripts/review/http-evidence.mjs)와 [공통 프록시](../../../scripts/home-review-access.mjs). 연결/헤더/본문/제어와 downstream 닫힘을 따로 기록. | 격리 타임아웃·정규화·소유 요청 회귀. 공통 환경에 장애 주입 없이 Phase C에서 실제 계층 조합 확인. |
| OBS-05 | 구현. [AuthApi](../../../src/features/auth/api.ts)와 운동·디로딩·통계 검증. 파싱 전 ID·status·MIME 확보. | 빈 502, 문자열 502, HTML 504, JSON 503, 200 DTO, cancel/network/timeout 테스트. 기존 UI 오류 코드 적용. |
| OBS-06 | 부분 구현. [진단](../../../src/diagnostics/client.ts), [렌더 경계](../../../src/diagnostics/RenderBoundary.tsx), [Worker](../../../src/pwa/worker.js). 초기·렌더·전역 이벤트와 제한된 worker 보고. | Chromium 초기 DTO와 전역 오류·업데이트 검증. 실행 전 모듈 오류 전체와 worker 메시지 유실은 Phase C, UI 개선은 Phase D. |
| OBS-07 | 구현. [메일](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/ResendOtpEmailSender.java), [이메일 오류](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/EmailOtpErrors.java), [OIDC](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleOidcSecurity.java), 세션·탈퇴. | 예외 타입·공급자 단계 및 안전한 상태만 사용. 격리 분류·응답 회귀. 외부 공급자 실연동은 별도 운영 검증. |
| OBS-08 | 구현. [저장 상태](../../../src/features/workout-local/sync.ts), [저장소](../../../src/features/workout-online/storage.ts), [snapshot/FINISH 서버](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSnapshotService.java). | 원본 보존·정확한 재실행/ACK 회귀, 독립 진단. 브라우저와 실제 커밋의 종단 추적은 Phase C. |
| OBS-09 | 구현. [Logback](../../../../overload-server/src/main/resources/logback-spring.xml), [JSONL 보존](../../../scripts/review/operational-log.mjs). | 회전·정제된 JSON·쓰기 실패 검사. 최대 보존 기준과 배포 시 저장소 권한 검증을 명시. |
| OBS-10 | 구현. [수신 허용 목록](../../../../overload-server/src/main/java/com/overload/overload_server/observability/ClientDiagnostics.java), [출력 포맷](../../../../overload-server/src/main/java/com/overload/overload_server/observability/OperationalJson.java). | 합성 자격증명·newline·SQL 메시지·원문 쿼리의 로그 비포함, 잘못된 스키마·중복·빈도. 기존 PG 컨테이너 전역 보호는 배포 시 분리 적용. |
| OBS-11 | 구현. 내부 상태·메트릭 (`../../../../overload-server/src/main/java/com/overload/overload_server/observability/OperationsEndpoints.java`, 당시 파일·Git 이력). | 공개 경로 차단, 키 필요, 기존 공개 Health 상태와 별개다. 풀 고갈·DB 중단 실험은 Phase C. |
| OBS-12 | 운영 적용 보류. [운영 수집 및 분석 안내](../observability.md). | 운영 외부 프록시·수집·권한의 테스트는 배포 단계. |
| OBS-13 | 구현. [작업 계측](../../../../overload-server/src/main/java/com/overload/overload_server/observability/JobObservability.java), 자동 종료·일별 훈련 리뷰·주간 디로딩/루틴·인증 정리. | 정상 공회차는 메트릭, 반복 실패 제한과 복구는 로그. 실제 반복 장애·작업 재시도는 격리 Phase C. |
| OBS-14 | 부분 구현. 새 실행의 종료 증거가 없는 이전 실행을 기록한다. | 과거 exit 255·원인 불명 리셋의 결론에는 변화가 없다. 공동 종료 및 기록 공백 조건을 Phase C에서 확인. |
| OBS-15 | 구현. [검수 실행 및 상태 안내](../../../scripts/review/COMMON-REVIEW.md), [운영 명세](../observability.md). | PC 4175와 LAN 4176, PostgreSQL V74의 적용 상태를 실제 배포 결과에서 확인. |
| OBS-16 | 구현. [Request ID 통합 검사](../../../../overload-server/src/test/java/com/overload/testfixture/RequestIdHttpTests.java), 두 프록시의 별도 UUID 연결. | 기존 Request ID 응답·위조 무시·정적 해시 보존. 운영 Caddy 연계는 배포 단계. |

## C. 규격·정제·보안

Backend의 `OperationalJson`은 Spring Boot의 formatter 인터페이스에서 허용 필드만 출력한다. `OperationalLog`는 제한된 예외 클래스·원인·SQLState와 애플리케이션 프레임을 남긴다. 프록시 log는 안정적인 event·stage·errno를 사용한다. 정상 4xx의 접근 상태와 시스템 ERROR, 프록시 종료와 트랜잭션 및 수신 ACK를 구분한다. 배포의 Backend build ID와 PWA version·release는 개별 필드다. 실제 마스킹 검증은 별도 비밀자료 대신 합성 입력을 사용했다. [필드와 카탈로그](../observability.md#구조화-기록)

## D. 실행기 및 생명주기

검수 Node가 자식 Java를 시작하고 READY 인스턴스·PID·두 루프백 포트를 검증한다. 별도 라이프사이클과 marker는 시작·준비·명시적 종료 요청을 기록한다. STDOUT/STDERR에서 정제된 framework/JVM 범주를 남기며 검수 이메일이나 환경 덤프는 전달하지 않는다. Java stdin 정상 종료와 20초 제한의 후속 kill 요청은 구분하고 실제 exit/signal을 기록한다. 공통 재배포의 `stop --replace-release`는 기존에 실행 중인 DB를 중지하지 않는다.

이전 런처에서 이번 판본으로 처음 전환할 때 이전 프로세스의 종료 코드 보존이나 DB 중지 동작을 소급 변경할 수 없다. 실행기와 Java가 같이 종료되면 다음 실행에서 증거 공백을 보고한다. stale lock은 점유·포트·상태 확인을 우선하며 자동으로 다른 프로세스를 제거하지 않는다. Windows 서비스나 재시작 정책을 등록하지 않았다.

## E. Backend

기존 scoped advice에 안전한 예외 종류를 추가했다. DB 연결·SQLState·query/transaction·lock/deadlock·constraint 종류를 필요한 곳에서 표현하며 인증·운동 응답 계약은 유지한다. 쓰기 트랜잭션의 afterCompletion으로 실제 완료 결과를 기록한다. START/SNAPSHOT/FINISH의 동일 요청 확인과 첫 적용을 이벤트의 결과 필드로 구분한다. 취소나 응답 유실은 실제 커밋 이후에도 생길 수 있다.

OIDC token 교환·callback·세션 발급, 메일 전달과 DB, 운동 영상, 계정 정리·탈퇴의 오류를 기존 경계에 추가했다. 데이터·세대·편집권에 의한 평상시 거부는 접근 및 업무 보호 계약을 적용한다. 스케줄러의 회차 ID·처리량·경과·롤백·마지막 성공 및 반복 실패/복구를 집계한다.

## F. PWA

전송의 HTTP status와 ID를 파싱 전 보존한다. 브라우저 취소의 stage는 제품에서 사용하던 오류 코드와 분리한다. 기기 저장·운동 재확인·worker·업데이트는 고정 코드와 단계만 진단한다. React 렌더 경계의 최소 fallback은 자동 새로고침이나 운동 데이터 삭제를 실행하지 않는다. 기존 화면 정보와 저장 권위를 그대로 사용한다.

## G. 수집 API와 보호

Origin 제한, 8KiB/8건, 처리 중 최대 4개, 인스턴스당 토큰 버킷, duplicate ID 추적, 무자격증명이며 업무 세션을 만들거나 연장하지 않는다. 운영 기본은 비활성화다. 브라우저 진단 큐는 탭별로 최대 24시간, 100건, 128KiB로 저장하고 최대 5회 전송한다. 전송 실패는 자체 진단으로 재보고하지 않는다. [전체 계약](../../../../overload-server/docs/api/client-diagnostics.md)

## H. Health 및 메트릭

Actuator·Micrometer registry 등 추가 의존성 없이 기존 JDK 및 Hikari로 내부 지표를 제공한다. 별개 내부 readiness는 DB 연결과 준비 상태를 작은 비용으로 확인한다. 루프백·실행별 키가 필요하며 공개 프록시에서는 노출하지 않는다. 외부 메일/OAuth 실제 호출을 health 검사에 넣지 않는다. 공개 Health의 명세는 유지한다.

공통 검수에서 readiness 200/UP, metrics 200, Hikari 최대 10·대기 0·획득 80회·획득 시간 제한 0회를 확인했다. 공통의 기존 integration 프로필은 운동 만료·훈련 리뷰 작업을 끈다. 작업 로그의 실패·복구 검증은 이 프로필의 업무 실행 설정을 바꾸지 않고 격리 테스트에서 수행했다.

## I. 보존 및 운영 연계

공통 신규 운영 로그는 `logs/common-review/observability/`에서 저장한다. JSONL 접근·process 스트림과 Backend 공통 파일의 각각 기간·크기 보호를 적용한다. 공통 Spring의 PostgreSQL 연결에서는 오류 SQL·DETAIL·바인드를 좁히는 세션 옵션을 사용한다. 기존 Docker 로그는 기존의 크기 제한을 적용하고, 호스트 OS와 Docker의 사건 연결은 운영 안내에 정리했다. [보존 정책](../observability.md#저장-경로와-보존) · [운영 가이드](../observability.md#운영자-확인-순서)

## J. 실제 기록 근거

| 관측 시각·범위 | 실제 생성 기록의 발췌 |
| --- | --- |
| 10:22:47~10:23:09 · 공통 새 실행 | `process.started` PID 81876, instance `95fb49be…`. `process.child_started` PID 78664, `process.backend_ready` instance `36a8ace5…`, 이후 `process.ready outcome=READY`. |
| 10:24:48~49 · 기존 LAN 릴레이 교체 | `process.stop_requested source=RELEASE pid=13132` 뒤에 OS에서 실제 확인한 `process.exited outcome=OBSERVED exitCode=-1`. 새 TLS PID 87764의 시작과 ready가 이어졌다. 구형 릴레이의 자발적인 정상 종료로 집계하지 않았다. 격리 Node 자식은 stdin EOF에서 실제 exit code 0과 signal 없음이 확인됐다. |
| 10:26:42.731~.732 · 공통 Health | Spring `http.request.terminated status=200 durationMs=1 requestId=cec4b0c5…`와 게이트웨이 `proxy.response.completed status=200 proxyRequestId=ee2028cc…`가 연결된다. TLS의 자체 `eea79d22…`가 게이트웨이 ID를 `upstreamProxyRequestId`로 기록했다. |
| 10:26:42.842 · 수집 확인 | `client.response.invalid category=client level=INFO outcome=REPORTED errorCode=DTO clientStatus=200 diagnosticId=2dd1e9f5…`. 합성 관측값 `clientRequestId=cec4b0c5…`와 수집 POST의 별도 서버 ID `a90c56c4…`가 있다. 실제 공통 Health 실패를 뜻하지 않는다. |
| 격리 로그·전송 테스트 | Backend의 시스템 오류에서 `workout.snapshot.failed`와 `causeCategory=DB_DEADLOCK sqlState=40P01`만 정제 기록했다. 작업 롤백 시 `job.execution.failed rollback=1`, 반복 두 회차 뒤 `job.execution.recovered consecutiveFailures=2`. 로컬 HTTP의 연결 거부는 CONNECT/ECONNREFUSED, 200 헤더 이후 전송 절단은 BODY로 구분했다. |
| 격리 PostgreSQL | 실제 매핑 실패에서 `workout.read.failed errorCode=WORKOUT_DATA_READ_FAILED causeCategory=DB_SQL_OR_MAPPING sqlState=42`. 같은 운동 START의 최초 저장과 재요청은 `workout.start.transaction.completed outcome=COMMITTED`로 기록되며 각각 `writeResult=APPLIED`, `CONFIRMED_EXISTING`을 남겼다. |
| 격리 브라우저·운동 상태 | 실제 프로덕션 모드 PWA의 시작 과정에서 잘못된 합성 HTTP 200 DTO의 Request ID를 담은 진단 배치, uncaught TypeError, 미처리 Promise 보고를 수신했다. ACK_UNKNOWN의 진단 큐 동일 ID·429·횟수 제한은 테스트에서 관찰했다. 공통에서 실제 운동 저장 실패를 발생시키지 않았다. |

## K. 집중 검증 및 배포

### 집중 검증

| 검사 | 결과 |
| --- | --- |
| PWA FAST | 728/728 성공, 약 22.3초. ID 보존/취소·큐·회전·부모 증거 공백 및 기존 운동 보호를 확인 |
| 격리 Chromium | 3/3 성공, 약 24.5초. 실제 번들의 200 DTO 오류, uncaught 및 unhandled Promise를 자격증명과 원문 없이 수집, 선택 업데이트, 시작 세대 복구 |
| 서버 단위·MVC | 전체 464/464 통과. 이후 보완한 진단·스케줄러 집중 3/3 성공, Gradle 4초 |
| PostgreSQL 격리 | WorkoutRead·WorkoutSession·Request ID 첫 통합 실행 225건 중 224 성공, 필터 순서의 기존 고정값 assertion 한 건 실패. 새 분리 필터를 포함한 순서 검사를 적용한 후 Request ID 통합 검사 및 서버 단위 검사 성공, 재검증 Gradle 35초. V74 공유 DB와 별도 |
| Backend 빌드 및 DB 로그 대조 | `bootJar`와 격리 PostgreSQL 매핑 실패·운동 START 확인 2건 성공, Gradle 27초. 테스트 stdout JSON에서 원인 분류·실제 커밋·기존 요청 재확인 이벤트를 대조 |
| 후속 PWA 집중 검사 | 최종 코드의 통계·오프라인·진단 큐·실행/프록시 검사 111/111, 약 2.9초. 실제 배포 v0.9.0→v0.9.1을 격리 Chromium에서 선택 업데이트·worker 전환, 약 9.2초 |
| 정적·빌드 | 변경 범위 ESLint, 양쪽 diff check, TypeScript/Vite 검증. 최종 Vite 빌드 1.25초. PostCSS 입력 경로와 기존 500 kB Vite 청크 경고 관찰 |
| 검수 사전 확인 | 기존 PostgreSQL에서 세션 옵션 `panic`, `terse`, `0`을 읽기 전용으로 확인. 처음 선택한 4275 포트 권한 실패 후 OS가 할당한 빈 포트에서 실행기 전제 확인 통과 |

### 실제 적용

- **10:22~10:25 KST · 적용.** 기존 공통 런처를 소유 확인 후 정상 종료했다. 구형 런처가 검수 DB를 중지한 뒤 같은 컨테이너와 볼륨을 한 차례 시작했다. v0.9.1부터 릴리스 교체의 DB 유지 경로가 있다. 현행 4175 Node PID 81876, LAN 4176 Node PID 87764, Spring PID 78664 루프백 9070·제어 9071, Docker 포트 9058 → PostgreSQL 5432다.
- **10:26 KST · 공개 Smoke.** PC와 기존 인증서 CA의 LAN 주소에서 Health 200, HTML·release·worker 및 34개 해시가 각각 일치했다. 현재·최소 지원은 v0.9.1/v0.4.1이며 로컬 초기화 없는 선택 업데이트다. 관리 URL은 4175의 404와 4176의 403으로 차단되며, 비공개 루프백 조회는 200이다. 최초 확인 스크립트가 LAN도 404를 기대해 실패하여 두 공개 계층의 실제 차단 상태를 각각 검증했다.
- **릴리스.** 공통 릴리스 `8936e272f7345d541034d68e`, 로컬 프로덕션 빌드 릴리스 `27df47d3c84d2a2d3743f5da`. 실제 Backend 프로젝트 버전 `0.0.1-SNAPSHOT`, 빌드 지문 `b312d24d6584e815b584d4c1f8d8319e52293826ea5cad65bba35c1e41fd43e7`. 런처와 프록시에서 런타임 build/instance를 확인했으며 공개 Worker 및 지원 판본을 같은 값으로 확인했다.
- **데이터.** 기존 PostgreSQL 클러스터 식별·볼륨, V74 및 성공 74건과 공개 스키마 53개 테이블 지문이 배포 전후 같았다. `spring_session` 22개, `auth_device_sessions` 20개 및 운동 기록과 설정 보존을 확인했다. 기존 로그 파일은 신규 경로로 교체하거나 지우지 않았다. Windows 운영 로그 및 JVM 오류 디렉터리의 ACL에서 일반 Users/Everyone/Authenticated Users 그룹의 Allow 항목을 발견하지 않았다.
- **수집.** 실제 LAN 수신 경로에 무인증 합성 진단 한 건을 두 번 요청해 204 두 번, Set-Cookie 없음, 서버 accepted 1·duplicate 1을 확인했다. 공통 검수 로그인·업무 쓰기·의도적인 장애는 실행하지 않았다. iPhone Safari 및 홈 화면 앱 실기기는 미확인이다.
- **Git·의존성.** PWA HEAD `21c6084`와 Backend `298f751`에서 구현 작업 트리를 검증했다. 기존 Phase A 미추적 보고서를 보존했다. Git stage·commit·push와 DB migration, 외부 플랫폼 설치, 런타임 의존성 추가는 수행하지 않았다. 공통 검수는 사용자 검토를 위해 실행 중이다.

## L. Phase C 인수인계

| 격리 실험 | 결정할 증거 |
| --- | --- |
| 강제 Spring 종료, Node 및 Java 동시 종료, 터미널 이탈, OS 재부팅·절전 | 시작/종료 instance와 PID, 관측된 signal 또는 exit, 다음 실행의 공백 표시, Docker·OS 이벤트. 이전 원인과 재현 원인을 별개로 판정 |
| DB 단절·풀 고갈·장시간 쿼리/잠금·rollback, 외부 인증/메일 오류 | 격리 PostgreSQL·공급자 대역으로 readiness/공개 Health/획득 실패 및 SQLState·예외 경계를 대조 |
| 프록시 연결 거부, reset, headers/body deadline, TLS 오류와 200 헤더 후 downstream 중단 | 4176∶4175∶Spring별 ID와 서로 다른 응답 단계 및 예상 종료 조건, 정상 취소와 장애를 구별 |
| 운동 저장 전 오류와 DB 커밋 뒤 ACK 유실, 반복 FINISH, 세대·writer 변경, quota | 트랜잭션 완료·HTTP·수신·로컬 확인을 분리하고 운동 원본·멱등·세대 보호 검증 |
| 잘못된 DTO, 정적 자산·worker·초기 렌더, 로그 포화 | PWA 경계·큐·분류·source map 필요성 및 실제 trace 가능 범위, 수집 중단 시 제품 독립성. 브라우저 자체 진단 불능 조건은 별도 공개 Smoke에서 판정 |

Phase D에는 정상 취소, 네트워크/deadline, 실제 5xx, 응답 형식/DTO, 저장 결과 미확인, 편집권·세대 전환, 업데이트 단계와 원인 미확정의 구분을 전달한다. 사용자에게 노출할 지원용 ID와 표시는 복구·문의 계약에 맞춰 별도로 검토한다.
