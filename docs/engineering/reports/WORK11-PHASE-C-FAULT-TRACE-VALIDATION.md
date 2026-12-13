# OVERLOAD WORK 11 Phase C — 실제 장애 재현 및 종단 추적 검증

2026-12-13 KST 검증 · 실험 당시 공통 PWA v0.9.1 / 최소 v0.4.1 · Spring Boot 4.1.3 / Micrometer 1.17.3 · PostgreSQL 18.6 / V74

**공식 마감 2026-12-14 KST · Phase C COMPLETE · 브라우저 진단 HIGH RESOLVED.** [최종 배포 및 검증 근거](WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md) · [WORK 11 진행 상태](../observability.md#work-11-진행-상태)

C05-02·08·11·12·13의 격리 Chromium 후속 판정과 Backend API 문서 감사 결과는 [WORK 11 기술 마감](WORK11-TECHNICAL-CLOSEOUT.md)에 기록했다. 아래 표는 Phase C 당시의 판정이다.

## A. 요약

**실제 SNAPSHOT·FINISH 커밋 뒤 ACK 유실을 재현했다.** DB commit, 200 헤더 뒤 전달 절단, 로컬 원본 보존, 상세 재확인과 중복 적용 방지를 확인했다. DB 풀 고갈·쿼리 제한·잠금·교착·롤백, 프로세스 종료, 네트워크와 로그 실패의 원인별 증거도 확보했다.

v0.9.1의 공통 전용 앱 진입점에는 브라우저 진단 초기화가 빠져 있었다. 격리 후보에서 DTO·전역 오류·Worker 오류, 동일 ID의 503/429 재시도와 운동 BODY/ACK_UNKNOWN/READBACK을 확인했다. C-R01에서 공통 검수 v0.9.2를 적용하고 PC·LAN Chromium에서 실제 오류를 수신해 diagnosticId·수집 Request ID·release를 대조했다. iPhone 실기기는 UNVERIFIED다. [C-R01 배포 검증](WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md)

관리·로그 장애는 실행기·프록시에서 데이터 처리와 독립적으로 관측됐다. Java 파일 appender의 정확한 유실 수, OS 전체 중단의 인과와 iPhone 실기는 확보되지 않았다. 현재 확인한 시나리오에서 CRITICAL 데이터 손실을 관측하지 않았다. 과거 중단의 직접 원인은 UNKNOWN이다.

## B. 환경과 검증 범위

- 네 전용 run을 기존 V22 fixture로 실행했다. 각 run은 별도 loopback 포트·인스턴스와 PostgreSQL tmpfs, V74, 합성 OTP/운동 데이터였다. 실제 브라우저의 수집·오프라인·worker는 Chromium 격리 프로필에서 검사했다. 실제 기존 v0.9.1 byte 및 진단 수정 후보는 별도 시점과 릴리스로 비교했다. DB 장애용 probe는 테스트 전용 Spring 경로에서 제품의 JDBC·트랜잭션 로깅을 사용했다.
- 21:56:18–22:57:35 KST 사이 공통 스냅샷과 신규 실험을 수행했다. 로컬 네트워크 두 프록시와 로그 writer는 제품의 Node 관측 코드를 사용했다. 외부 제공자는 기존 로컬 stub에만 연결했다.
- R02의 관리 접근 54건, 기존 제품 API·계정 계약 및 Actuator 기본표, Phase B 큐·정제/업데이트 표본을 재사용했다. 부하·장애의 새 증거와 영향을 받은 지점만 집중 확인했다. WORK 07 정책에 따라 전체 단위·통합/PWA FAST와 기존 v0.9.1 자산의 재빌드를 반복하지 않았다. 진단 결함 조사와 수정 확인에 별도 디렉터리의 빌드 두 개를 사용했다.
- 집중 검증은 PWA 관측성·관리 경계 8건과 TypeScript, Backend 로컬 Resend 6건·OIDC 19건이었다. Backend 집중 Gradle은 1분 6초였다. 격리 실험에서는 저장의 성공·실패, 원인 분류, 수신 상태와 종료 정리 상태를 별도 기록했다.
- 주입의 시각·조작은 별도 injection 기록에 남겼다. 관측은 별도 응답·Spring·프록시·Actuator 로그에서 먼저 읽고 원인 기록과 대조했다. 동일 작업자가 수행했으므로 독립 블라인드 검증은 아니다. 운동 데이터 정답은 서버 로그와 별도로 같은 격리 DB에 읽기 전용 확인했다. 과거 보고서와 현재 계약을 참조했다. [Phase A](WORK11-PHASE-A-OBSERVABILITY-AUDIT.md) · [Phase B](WORK11-PHASE-B-OBSERVABILITY.md) · [R01](WORK11-PHASE-B-R01-LIBRARY-ADOPTION-REVIEW.md) · [R02](WORK11-PHASE-B-R02-LIBRARY-ADOPTION.md) · [운영 명세](../observability.md) · [WORK 07](WORK07-TEST-OPTIMIZATION.md) · [WORK 08](WORK08-PHASE-A-SESSION-AUDIT.md) · [Task 009](../../../../overload-server/docs/tasks/task-009-redesign-v1.0.md)

## C. 시나리오 결과표

R은 ROOT_CAUSE_IDENTIFIED, D는 DIRECT_CAUSE_IDENTIFIED, L은 LAYER_IDENTIFIED, G는 EVIDENCE_GAP이다. 데이터 저장이 없는 사례에서 데이터 판정은 N/A다. REUSED는 기존 동일 계약과 근거를 사용한 범위이며, 현재 브라우저와 격리 후보의 판정은 분리했다. 원인을 관측보다 강하게 주장하지 않았다.

### C-01 프로세스

| ID | 판정·등급 | 실제 상태·관측·비교 및 한계 |
|---|---|---|
| C01-01 | PASS/REUSED, D | R02 기존 런처 shutdown/exit 0과 교체 사유 대조. |
| C01-02 | PASS, D | 격리 Spring 종료 강제 실행 후 외부 관측 `child_exited UNEXPECTED`; 종료 코드와 signal은 UNKNOWN. |
| C01-03 | PASS, L | 격리 Node 종료 후 새 marker 판독 `process.previous_exit_unknown`; 이전 인스턴스 연결. |
| C01-04 | PASS, L | 격리 Node·Java 종료를 함께 요청, 다음 실행이 이전 종료 공백을 기록. OS 순서는 UNKNOWN. |
| C01-05 | PARTIAL, L | 부모 이탈 전 fixture Java 200, 뒤 ECONNREFUSED. 공통 런처의 모든 부모/OS 인과에는 적용하지 않음. |
| C01-06 | PASS, R | 독립 포트 점유 상태를 실제 공통 실행기의 check가 정확한 포트와 exit 1로 차단. |
| C01-07 | PARTIAL/REUSED, L | R02 설정 실패의 DATABASE 단계와 안전한 외부 오류. 범용 잘못된 설정 전체 미검증. |
| C01-08 | PASS, D | 이전 marker가 READY인 실험에서 실제 미확인 종료를 UNKNOWN으로 처리. |
| C01-09 | PASS/REUSED, D | R02 두 번의 RELEASE 교체, 정상 child exit 및 DB·자산 유지 지문. |
| C01-10 | PARTIAL/REUSED, L | R02 descriptor 오류 사전 차단 및 호스트 지문 동일. 일반 로그에 포인터 분류가 없어 별도 보호된 기록이 필요. |
| C01-11 | PARTIAL/REUSED, L | R02 기존 4175 bind와 넓은 bind를 OS 수신 주소 및 실행 옵션으로 구별. 런처 로그만으로는 기대 bind 차이를 확정하기 어려움. |

### C-02 DB·Backend

| ID | 판정·등급 | 실제 상태·관측·비교 및 한계 |
|---|---|---|
| C02-01 | PASS, D | 전용 PostgreSQL pause에서 readiness 503, 공개 Health·liveness 200, unpause 후 회복. OS 장애 원인 N/A. |
| C02-02 | PASS, R | actual pool active=max=3, idle 0, pending 1, timeout 0→1, 해당 503과 Spring JDBC 실패 연결. |
| C02-03 | PASS, D | 실제 `statement_timeout`, `57014 / DB_QUERY_CANCELLED`와 PostgreSQL ERROR, rollback. |
| C02-04 | PASS, D | 다른 연결의 행 잠금과 `55P03 / DB_LOCK`, 해당 HTTP 500. |
| C02-05 | PASS, R | 두 세션 실제 교착. `40P01 / DB_DEADLOCK`, 피해 트랜잭션 rollback과 상대 commit을 대조. |
| C02-06 | PASS, D | 합성 행 UPDATE 뒤 실패, Spring ROLLED_BACK 및 PostgreSQL 원본 유지. |
| C02-07 | PASS, D | 없는 정적 열 조회, `42 / DB_SQL_OR_MAPPING`, Spring 500. DTO의 UI 변형은 C05-01. |
| C02-08 | PARTIAL, D | 실제 Resend 클라이언트와 로컬 HTTP 오류 대역 검증. 사용자 인증 전체 흐름의 종단 상관관계는 미확인. |
| C02-09 | PARTIAL, D | 기존 실제 OIDC 코드 + 로컬 공급자의 오류 및 계정/증명 보존. 모든 provider 단계의 로그 연계는 미검증. |
| C02-10 | PASS, D | 격리 호출에서 실제 업무 rollback 두 회, 업무 연속 실패 2. HTTP 200과 실패 업무 gauge는 독립. |
| C02-11 | PASS, D | 장애 해제 후 readiness/liveness 및 공개 Health 200, 복구 Counter 1, 연속 실패 0, lastSuccess 갱신. |

### C-03 네트워크

| ID | 판정·등급 | 실제 상태·관측·비교 및 한계 |
|---|---|---|
| C03-01 | PASS, D | TLS→gateway loopback refused, TLS CONNECT/ECONNREFUSED와 502; Spring ID N/A. |
| C03-02 | PASS, D | gateway→backend refused, gateway CONNECT/ECONNREFUSED, 앞단 502와 proxy ID 연결. |
| C03-03 | PASS, D | 실제 TCP reset, gateway HEADERS/ECONNRESET 및 200 뒤 BODY/ECONNRESET 표본 확인. |
| C03-04 | PARTIAL, L | 응답 헤더 지연. 두 랩의 동등 deadline에서는 TLS가 최초 timeout을 기록했고 안쪽은 downstream close만 관측. |
| C03-05 | PARTIAL, L | 헤더 200 후 본문 지연. TLS BODY_TIMEOUT으로 종료, 내부 지연과 외부 timeout이 서로 다름. |
| C03-06 | PASS, D | 본문 중단 상태 200/HEADERS_SENT로 실제 미완료 구분. 운동 FINISH에서도 재현. |
| C03-07 | PASS, D | 격리 Fetch AbortError와 미완료 출력. 실제 Spring Timer는 요청 전 취소 Δ0, 200 생성 뒤 두 시점에서 각각 Δ1. |
| C03-08 | PASS, L | 격리 TLS에 평문 요청 시 `ERR_SSL_HTTP_REQUEST`, HTTP 요청·Spring ID 없음. 실제 인증서 신뢰 오류 원인 미검증. |
| C03-09 | PASS, D | 빈 502와 proxy ID, Spring 미도달. plain-text 해석은 집중 전송 검사 재사용. |
| C03-10 | PASS, D | 격리 504 `text/html` 전량 전달, DTO 유효성 실패와 구분. [전송 검사](../../../tests/observability.test.mjs) |
| C03-11 | PASS, D | 두 프록시와 실제 Spring에서 동일 서버 Request ID와 앞·뒤 프록시 ID, 본문 완료. |
| C03-12 | PASS, D | Spring 전달 전 502에 서버 ID 부재, 프록시 ID는 존재. |

### C-04 운동 저장

| ID | 판정·등급 | 실제 상태·관측·비교 및 한계 |
|---|---|---|
| C04-01 | PARTIAL/REUSED, L | R02 START·중복 작동과 보호 정책을 재사용. 실제 전송 전 차단과 고정 로컬 상태는 SNAPSHOT에서 실증. |
| C04-02 | PARTIAL, D | 실제 스냅샷 전송 차단 중 원본 유지 및 별도 SQL rollback 확인. SNAPSHOT 내부 DB 부작용 실패 주입은 미검증. |
| C04-03 | PARTIAL, D | 오프라인 FINISH 의도에서 실제 서버 ACTIVE, 일반 트랜잭션 rollback 확인. FINISH commit 직전 DB 실패 주입은 미검증. |
| C04-04 | UNVERIFIED, G | START 실제 커밋 뒤 응답 절단 미실행. |
| C04-05 | PASS, R | 실제 SNAPSHOT commit, ACK 절단, 동일 bytes·revision·DB hash와 세트 유지. |
| C04-06 | PASS, R | 실제 FINISH commit, pre-cut PostgreSQL FINISHED, 브라우저 ACK_UNKNOWN 및 READBACK, 중복 재확인. |
| C04-07 | PASS/REUSED, D | R02 동일 START 업무 키·행 보호 계약 재사용. 별도 Phase C START 반복 주입은 안 함. |
| C04-08 | PASS, R | 실제 반복 SNAPSHOT 응답 duplicate=true와 새 저장 없음. |
| C04-09 | PASS, R | 동일 FINISH 재요청으로 CONFIRMED_EXISTING 및 불변 DB 확인. |
| C04-10 | PASS/REUSED, D | 기존 편집권 관련 집중 검사와 격리 브라우저 두 번째 탭의 읽기 전용. 인계 타이밍 장애 종단 실험은 미실행. |
| C04-11 | PARTIAL, D | 실제 브라우저 이전 dataGeneration 요청 거절. 사용자 DB 세대 변경 실험은 실행 대상에서 제외. |
| C04-12 | PASS, D | 실제 브라우저의 운동 IndexedDB write에서 QuotaExceededError를 주입했다. 원래 한 세트와 DB 지문이 보존됐고 신규 SNAPSHOT은 0건이었다. 장애 해제 후 두 번째 세트가 저장됐다. |
| C04-13 | PASS, R | 전체 Chrome 재기동/재연결 뒤 같은 고정 요청, ACK와 서버 상세 및 불변 DB 대조. |

### C-05 Frontend·PWA

| ID | 판정·등급 | 실제 상태·관측·비교 및 한계 |
|---|---|---|
| C05-01 | PASS/REUSED, D | 후보에서 HTTP 200 잘못된 DTO·서버/프록시 ID·진단 ID를 실제 수집했다. 원래 upstream 401을 주입 자료에 기록했다. C-R01은 공개 v0.9.2의 수집 요청 ID와 진단 ID를 확인했다. |
| C05-02 | PARTIAL, L | 후보가 기존 RenderBoundary를 연결. 실제 React render throw의 종단 시험은 미실행. |
| C05-03 | PASS, D | v0.9.1은 초기화 누락으로 원격 전송 0건이었다. 공개 v0.9.2 PC Chromium의 UNCAUGHT/TypeError가 실제 서버에 수신됐다. |
| C05-04 | PASS, D | 공개 v0.9.2 LAN Chromium에서 처리하지 않은 Promise rejection을 실제 서버가 수신했다. |
| C05-05 | PARTIAL, D | 실제 운동 IndexedDB write 실패 및 TRANSACTION/QUOTA 원격 진단, 원본 보존·미전송·복구를 확인했다. open 실패 등 다른 변형은 미실행. |
| C05-06 | PARTIAL, D | 진단 sessionStorage QuotaExceededError와 메모리 큐 204 실증. 실제 운동 IndexedDB quota 고갈은 미실행. |
| C05-07 | PASS, D | CDP로 실제 JS entry를 차단한 새 document에서 진단 POST 0. 브라우저 스스로 보내지 못하는 경계. |
| C05-08 | PARTIAL, L | 실제 release/worker/hash와 cold 경계를 증명. 오래된 HTML+서로 다른 운영 자산 조합은 미실행. |
| C05-09 | PASS/REUSED, D | 후보의 실제 Worker 설치 실패를 INSTALL로 원격 수집했다. C-R01은 공개 Worker의 정상 설치·전환을 확인했다. |
| C05-10 | PASS/REUSED, R | 격리 static proxy의 잘못된 CSS bytes 수신, 후보 HASH 이벤트와 INSTALL을 대조했다. C-R01은 실제 Worker의 전체 정적 해시를 대조했다. |
| C05-11 | UNVERIFIED, G | Worker caches.open/put 실패를 별도 유발하지 않았다. |
| C05-12 | PARTIAL/REUSED, L | Phase B worker 전환과 최신 정상 셸 제어 재사용. Worker 메시지 상실/활성화 실패의 종단 시험 미실행. |
| C05-13 | PARTIAL/REUSED, L | 정상 worker 제어·정적 34개 해시와 정확한 release를 확인. 실제 버전 불일치 상태는 미실행. |
| C05-14 | PARTIAL/REUSED, L | 두 번째 탭의 편집 잠금과 오프라인 보호는 확인. 다중 창과 새 worker 보류 조합 미실행. |
| C05-15 | PASS, D | 진단 실행 이전 JS entry 차단 후 원격 진단 0. 자산 요청 증거와 브라우저 포착 경계를 분리. |

### C-06 로그·보안

| ID | 판정·등급 | 실제 상태·관측·비교 및 한계 |
|---|---|---|
| C06-01 | PASS, D | 로그 경로의 파일 충돌 중 실제 Spring Health 25/25, Node writer 25건 드롭 및 복구. |
| C06-02 | PASS, D | 유일한 격리 gzip 경로를 선점해 회전 실패 및 기록 복구. 손상 archive를 건너뛰는 도구를 교정. |
| C06-03 | PARTIAL, D | 작은 실험 용량에서 압축·오래된 segment 정리와 활성 레코드 여유 확인. 운영 디스크 상한 소비는 미실험. |
| C06-04 | PARTIAL, L | Node 512 큐 포화 388건의 marker와 health 독립 측정. JVM AsyncAppender 유실 수 및 OS 큐 유실 미측정. |
| C06-05 | PASS, D | 후보 브라우저 실제 POST 503 뒤 동일 ID 재시도. 전송 실패 자체가 추가 진단으로 재귀 생성되지 않음. |
| C06-06 | PARTIAL, L | 후보 브라우저 실패 응답의 큐 보존과 실제 메모리 재전송 확인. 서버 프로세스 장기 차단과 탭 종료는 미실험. |
| C06-07 | PASS, D | 503→429→실제 V74 서비스 수신 204, 같은 event ID 재전송. |
| C06-08 | PASS, D | 429 Retry-After 12초, 기존 백오프 20초 준수. 서버 자체 요청 예산 검증은 R02/집중 테스트 재사용. |
| C06-09 | PASS, D | 503 뒤 10초 그대로 동일 ID 유지. 최대 재시도 후 폐기 기준은 집중 단위 테스트 재사용. |
| C06-10 | PARTIAL/REUSED, L | 탭별 큐와 서버 전역 예산은 기존 시험과 실제 두 탭 격리에서 확인. 동시 진단 POST 스트레스 미실행. |
| C06-11 | PASS, D | 합성 Storage quota 오류에도 메모리 이벤트를 익명 후보가 실제 204로 전송. 운동 DB와 분리. |
| C06-12 | PASS/REUSED, D | TTL·건수·바이트·배치와 거절 과정의 집중 큐 시험. 실제 장기 정체/스토리지 quota는 별도 범위. |
| C06-13 | PASS/REUSED, D | R02 실제 같은 ID 204 중복 수신과 Counter를 재사용. 후보 전송의 ID 불변도 독립 확인. |

## D. 프로세스와 실행기

R02 라이프사이클에는 RELEASE 종료 요청, child exit 0, 다음 Backend ready가 있다. 잘못된 데이터셋 기동은 DATABASE 단계의 실패와 별도 표준 오류로 남았다. 어떤 데이터셋 포인터가 선택됐는지와 PC 4175의 기대 bind는 일반 이벤트만으로 확정하기 어려웠다. 이전 R02의 지문과 실제 수신 주소로 복구를 대조했다.

Phase C에서 전용 Spring JVM을 외부에서 종료한 뒤 실행 ID와 PID가 사라진 것을 관측했다. 운영자 관점에서는 코드와 signal을 얻을 수 없어 UNKNOWN이다. 추가 Node·Java fixture에서 부모 이탈과 두 프로세스 종료 이후 다음 실행이 previous_exit_unknown을 기록했다. 부모 이탈 직후 Java fixture HTTP도 거부됐다. 이 결과는 해당 Windows 실험 환경의 관측이며 Java가 왜 같이 사라졌는지와 이전 실서비스 중단의 원인을 확정하지 않는다. 포트 충돌은 실제 공통 실행기의 읽기 전용 check에서 확인했다. 기존 Windows 이벤트 조회는 과거 종료와 연계할 수 있는 항목을 제공하지 않았다. OS 재부팅·WSL 전체 종료·호스트 OOM·절전은 UNVERIFIED다.

## E. DB와 Backend

실제 PostgreSQL 18.6의 별도 V74에서 Spring과 관리 포트를 실행했다. fixture의 JDBC 처리와 기존 TransactionExecution / OperationalLog를 연결했다. 업무 경계는 별도 운동 검증에서 확인했다. statement_timeout은 57014, 행 잠금은 55P03, 교착 피해 트랜잭션은 40P01, 잘못된 SQL이나 매핑 계열은 42로 분류됐다. 행 변경 후 실제 rollback에서 원본을 보존했고 교착의 상대 세션은 정상 commit했다.

Hikari 포화는 active=max=3, idle=0, pending=1, acquire timeout 0→1로 나타났고 HTTP 503과 같은 Request ID의 JDBC 실패가 남았다. Spring의 넓은 DB_UNAVAILABLE 분류만 읽으면 풀 포화를 직접 특정할 수 없으므로 시점별 지표를 함께 본다. PostgreSQL pause 중 공개 Health/liveness 200, readiness 503 응답은 첫 폴링 기준 약 6.9초 뒤 확인됐다. 일시 정지 중 단일 업무 요청은 클라이언트 10초 deadline에 걸렸고, 관리 루프와 업무 timeout은 서로 독립적이었다. 재개 후 liveness·readiness·공개 Health는 200이었다. 기존 Hikari·readiness의 절대 제품 설정 확인은 R02를 재사용했다.

작업 실패 두 회 뒤 연속 실패 gauge는 2였고 복구 뒤 0, 복구 Counter 1과 마지막 성공 값이 갱신됐다. 업무 실패가 HTTP 정상 반환에 묻힐 수 있음을 확인했다. 메일과 OAuth는 로컬 대역만 사용했다. 제공자 장애의 모든 하위 단계 연결은 후속 표본이 필요하다. 이 지표는 장애 당시 조회한 snapshot이다. Actuator의 사후 조회에서 과거 시계열은 복구할 수 없다.

## F. 네트워크, 프록시와 취소

로컬 신뢰 CA가 적용된 TLS 릴레이와 gateway를 두고 기존 observeProxy/upstreamRequest를 사용했다. 정상 요청에서 릴레이 ID, gateway ID 및 Spring 서버 ID가 연결됐다. 안쪽 연결 거부와 바깥 연결 거부는 각 계층의 CONNECT/ECONNREFUSED 행으로 구분했다. reset·header delay·body delay는 실제 TCP 동작으로 유발했다. 두 앞단의 deadline이 같은 실험에서는 바깥 deadline이 먼저 발생한 표본이 있어, HEADERS_TIMEOUT/BODY_TIMEOUT이 찍힌 계층과 원래 지연 지점을 구분했다.

별도 취소 비교는 실제 Spring의 200 Timer를 질의했다. Spring 호출 전 취소는 COUNT 1→1, Spring 완전 응답 후 클라이언트 헤더 수신 전 취소는 1→2, 헤더 200 전달 후 본문 취소는 2→3이었다. 두 뒤쪽의 클라이언트는 응답을 완료하지 못했다. 처리량과 전달 성공을 별도 상태로 판단한다. 평문을 TLS에 보낸 경우 TLS 이벤트만 남았다. 취소 표본 가까이 찍힌 TLS ECONNRESET은 연결할 요청 ID가 없었다. 브라우저 연결 실패만으로 DNS·TLS·서버 종료 원인을 확정할 수 없다.

## G. 실제 운동 저장과 보호

- 기존 공개 v0.9.1 byte를 Chromium에서 사용했다. 전송 전에 차단한 SNAPSHOT은 PostgreSQL 상태를 바꾸지 않았고 IndexedDB에 고정 본문과 세트 원본이 남았다. 재전송에서 실제 commit을 본 뒤 응답을 절단했다. PostgreSQL ACTIVE/revision 3, duplicate=false와 후속 duplicate=true, 동일 wire SHA·canonical hash·revision·행 수를 대조했다. 추가 세트와 기기 재시작 뒤 복구도 검증했다.
- FINISH에는 독립 PostgreSQL 조회에서 FINISHED와 revision을 확인한 후 HTTP 200 헤더와 한 바이트만 전달했다. 브라우저에는 고정 FINISH와 오프라인 기록이 남아 있었고 상세 조회로 결과를 확인했다. 동일 본문 수동 재확인에는 Spring COMMITTED/CONFIRMED_EXISTING이 기록되고 중복 데이터가 생기지 않았다. 저장 전·후 행 지문은 fixture의 읽기 전용 검증에서만 사용했다.
- 원격 진단이 켜진 격리 후보에서는 재확인 뒤 전송 시간을 확보했다. BODY와 ACK_UNKNOWN은 원래 서버/프록시 ID를 똑같이 보존했고 READBACK은 같은 진단 POST에서 확인했다. 성공 재확인은 별도 Request ID였다. 이 두 ID를 강제로 같은 사건 키로 만들지 않았다.
- 이전 dataGeneration과 CSRF 빠진 쓰기를 실제로 거절했고 같은 프로필의 두 번째 탭은 편집 불가였다. 별도 IndexedDB 쓰기 실패에서는 체크포인트의 정상 전송이 끝난 뒤 장애를 주입했다. PostgreSQL 지문과 이전 IndexedDB의 한 세트가 그대로였고 새 SNAPSHOT은 관측되지 않았다. 22:55:22 TRANSACTION·QUOTA를 실제 수집했고 장애 해제 뒤 두 번째 세트가 저장됐다. START ACK 절단과 업무별 commit 직전 DB 오류는 표의 한계에 남겼다.

## H. Frontend·PWA

Phase C 당시 v0.9.1 배포의 Worker·정적 해시와 브라우저 운동 복구를 확인했다. 공통 검수 전용 진입점에서 진단을 시작하지 않아 브라우저 오류 시 POST가 없었다. 격리 v0.9.2 후보는 기존 진단 초기화와 RenderBoundary를 해당 진입점에서 사용했다. C-R01에서 동일 수정과 공통 검수의 기존 빌드 설정을 적용했다.

동일 제품 브라우저에서 DTO·UNCAUGHT·REJECTION과 Worker INSTALL/HASH를 실제 Spring으로 전송했다. DTO의 200은 격리 프록시가 의도적으로 바꾼 관측 상태다. 원래 upstream 401과 같은 Request ID를 기록해 단계별 상태를 구별했다. Worker만 잘못된 bytes를 받아 설치를 중단했고, JS 진입 파일이 막힌 cold document에서는 원격 진단이 0이었다. Worker 활성화 실패 세부 변형, Cache Storage 강제 실패와 실제 React render throw는 별도 미검증이다.

iPhone Safari와 홈 화면 설치형은 UNVERIFIED다. 실기기 승인에서는 현재 공개 앱 접근, 버전, 기존 운동 보존, 일반 조회, 정상 업데이트 상태를 확인하고 Wi-Fi 전환 후 안전한 복귀를 본다. 공통 서버 중단이나 실제 데이터 손상 실험은 필요하지 않다.

## I. 로그 장애 및 보안

격리 로그 경로에서 파일/디렉터리 충돌을 만들고 실제 Spring을 프록시했다. 장애 전·중·복구 각 25건 모두 200, p95는 각각 16.0 / 11.4 / 10.6ms였다. 짧은 순차 샘플이며 성능 개선 근거로 쓰지 않는다. 쓰기 실패 25건은 writer 측에서 계수됐고 복구 뒤 드롭 상태가 0으로 돌아왔다. 작은 회전 실험은 1,400 B 목표에서 압축 4개, 활성 파일을 포함해 1,808 B를 관측했다. 정리는 회전 직전 기준이며 새 활성 행의 여유가 있다. 호스트 용량이나 운영 최대 크기를 채우지 않았다.

900건을 동시에 기록했을 때 Node 큐가 388건을 드롭했다. 기존 조회기는 이 건수를 숨기며 손상된 gzip 앞에서 중단할 수 있었다. 조회기를 수정해 실제 드롭 marker count 388을 출력하고 손상 파일은 건너뛰었다. JVM AsyncAppender와 OS의 정확한 드롭 수는 UNKNOWN이다.

후보 진단의 실제 상태는 503 → 10초 뒤 429 → 20초 뒤 204였다. 같은 진단 ID들로 재전송됐고 Retry-After 12초보다 늦게 실행됐다. 탭 sessionStorage에 quota 예외를 발생시켜도 메모리 큐로 새 합성 오류가 수신됐다. 기존 TTL·상한·중복 계약과 공개 관리 검증은 집중 테스트 및 R02를 재사용했다.

실험 로그에서 합성 예외 메시지와 바인드 데이터는 Spring 결과에 없었다. PostgreSQL 제한 아래서 SQL 원문·DETAIL·bind는 표본에 없었으나, 잘못된 정적 열 이름은 PostgreSQL의 primary 오류에 나타났다. DB 원본 로그를 제품 구조화 로그와 동일한 허용 목록으로 취급하지 않는다. 전체 비밀값 누출이 없다고 추정하기보다 적용한 표식과 로그 계층을 기록했다.

## J. 운영자 확인 사례

아래 시각은 KST다. UUID는 검색 위치를 찾을 수 있도록 일부만 표시했다. 이벤트명·상태·시간은 관측 파일에서 발췌했다.

| 사례 | 실제 증거와 판정 순서 |
|---|---|
| Spring 종료 | 22:15:58 외부 observer에서 격리 Spring PID 117716 종료. process.child_exited UNEXPECTED. 종료 code·signal을 확보하지 못했다. 이전 marker의 종료 공백은 새 실행의 previous_exit_unknown으로 별도 표시했다. |
| 풀 고갈 | 22:09:29.079 outcome FAILED, CannotGetJdbcConnectionException, Request b287aa17… / HTTP 503. 앞선 active 3·pending 1 및 timeout 증가로 직접 원인을 풀 고갈로 판정했다. pause 시 readiness DOWN은 별도의 사건이다. |
| 프록시 200 후 절단 | 22:01:05.435, gateway proxy.upstream.failed BODY/ECONNRESET, status 200·HEADERS_SENT. TLS도 후속 미완료를 기록했고 클라이언트 body는 TypeError였다. Spring ID는 stub에서 N/A였다. |
| FINISH ACK 유실 | 22:38:49.244 COMMITTED/APPLIED, Request ff4e56f0… → 22:38:49.552 독립 DB FINISHED/revision 6 뒤 절단 → 22:38:50.742 BODY, 22:38:50.743 ACK_UNKNOWN(37315c3e…), 같은 Request 및 프록시 4600a6e0…. READBACK은 같은 수집 POST. CONFIRMED_EXISTING은 다른 서버 ID b03e4e1f…였다. |
| DTO·Worker | 22:31:00.703 DTO, 진단 030dd4ae…, 관측 200 및 원래 Request 16931560…. 22:31:00.707 Worker HASH 진단 1a3310d2…와 같은 후보 release. 전달된 HTTP 상태와 진입점·Worker 오류를 독립 증거로 판정했다. |
| 로그 자체 실패 | 경로 충돌 중 health 25/25, pendingDrops 25. 별도 큐 포화에서 조회 출력 log.write.dropped/count 388. 조회기 stderr는 손상 gzip 파일명을 표시했고 정상 행 처리와 요청 처리는 이어졌다. |

## K. 발견 사항과 수정

| 발견 | 심각도와 대응 |
|---|---|
| 공통 v0.9.1 브라우저 원격 진단 초기화 누락 | **HIGH · RESOLVED.** 격리 후보의 HTTP·Worker·ACK_UNKNOWN 원격 수신과 공개 v0.9.2 PC·LAN 양쪽의 실제 수집을 확인했다. v0.9.1 파일은 그대로 보존했다. [공통 진입점](../../../scripts/review/account-entry.tsx) · [C-R01 검증](WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md) |
| 드롭/rollback/연속 실패·이전 marker 세부 필드를 조회기가 숨김, 손상 gzip에서 검색 중단 | MEDIUM, 수정 완료. 조회기에 격리 로그 루트와 관련 안전 필드를 추가했다. 손상된 archive는 이름을 알리고 검색을 계속한다. [조회기](../../../scripts/review/diagnose.mjs) · [회귀 테스트](../../../tests/observability.test.mjs) |
| 부모 이탈·binder 설정·데이터셋 선택의 보호된 실행 증거가 부족 | MEDIUM, 추가 설계 보류. 상태·디스크·OS의 단일 관측으로 동기적 원인을 확정하지 않는다. |
| 일부 fixture의 로그아웃 UI 타임아웃 | 실험 도구 제약. FINISH 저장 확인과 별도다. 해당 합성 프로필의 종료 및 폐기형 DB 제거 후 파일을 정리했다. |

## L. Phase A 발견 추적

| OBS | Phase C 판정 |
|---|---|
| 01 종료 이력 | 정상 종료·강제 종료 표본 확보. 관측할 수 없는 종료 원인은 UNKNOWN. |
| 02 과거/현재 계층 연결 | 두 프록시·Spring 연결 실증. C-R01에서 공개 PC·LAN의 브라우저 진단 전송과 Spring 수신을 대조했다. |
| 03 안전한 Spring 원인 | 실제 DB 코드와 롤백 대조, 적용. |
| 04 프록시 실패 | 실제 거부·reset·헤더/본문 경계 검증. 동일 deadline의 최초 지연 원인은 제한. |
| 05 전송 ID/응답 오류 | 후보 DTO와 BODY의 원래 Request ID, 공개 v0.9.2의 수집 Request ID와 diagnosticId를 확인. |
| 06 PWA 초기화·Worker | HIGH · RESOLVED. 후보 HASH/INSTALL과 공개 v0.9.1→v0.9.2 Worker 전환 확인. iPhone UNVERIFIED. |
| 07 인증/공급자 | 지점별 격리 시험. 제공자 종단 표본은 일부만 확보. |
| 08 운동 저장·오프라인 | 실제 SNAPSHOT·FINISH·재확인 검증, START 변형·IDB 장애 일부 미확인. |
| 09 보존·회전 | Node 실제 작은 한도 및 실패 검증. 운영 장기 용량 보류. |
| 10 민감정보 | 합성 실험과 기존 회귀에서 점검. native DB primary text는 제한된 별도 접근 필요. |
| 11 내부 운영 상태 | 표준 지표, readiness/liveness, DB 장애 실증. 시계열 저장 보류. |
| 12 운영 프록시 | 격리 두 계층 효과 확인. Cloudflare/Caddy 실제 운영 적용 보류. |
| 13 예약 업무 | rollback·반복 실패·복구와 최근 성공 gauge 확인. 작업 스케줄 전수 부하는 보류. |
| 14 과거 서버 중단 | 새 증거로 인과를 재구성할 수 없어 UNKNOWN. 소유 격리 프로세스만 종료했다. |
| 15 공통 환경 | Phase C에서 PC·LAN·TLS와 V74 상태를 읽기 전용으로 확인했다. C-R01 배포 전후 DB 실행 상태와 운동 데이터·기존 인증 세션 보존을 검증했다. |
| 16 공개 smoke·정적/ID | 공개 v0.9.2 PC·LAN Health, Worker·정적 자산 34개, 진단 ID·수집 Request ID 일치를 검증했다. |

## M. Phase D 인수인계

**PENDING — 사용자 검토 및 정책 설계 대기**

| 사용자에게 구분할 상태 | 기술 신호와 안전한 행동 |
|---|---|
| 정상 취소·오프라인 | AbortError 또는 cancelled와 offline 신호. 연결 전 실패에는 서버 ID가 없을 수 있다. 경쟁 조회 취소는 오류 처리에서 제외하고 로컬 운동을 보존한다. |
| 연결 실패·deadline | fetch network/TimeoutError 및 프록시 CONNECT·HEADERS·BODY 관측. 실패만으로 DNS 또는 서버 종료를 단정하지 않는다. |
| HTTP 500 / 502·503·504 | Spring 500과 외부 계층 응답 상태·형식을 지킨다. 올바른 ID가 있는 계층을 사용하고 저장 결과는 상세 조회로 재확인한다. |
| 응답 본문·MIME·DTO 오류 | HTTP 200도 유효성 실패 가능. AuthError/WorkoutApiError의 stage, 상태와 ID를 보존한다. |
| 인증·권한·상태 충돌 | 401은 같은 계정 재인증, 403은 역할·CSRF 검토, 409는 현재 세대·writerEpoch·서버 상태 확인. 미확인 쓰기를 덮어쓰지 않는다. |
| 운동 ACK_UNKNOWN | 동일 START/SNAPSHOT/FINISH 요청과 로컬 원본을 보존하고 READBACK 또는 같은 요청 재확인. 재시도 방향은 업무 키·세대·편집권 계약 사용. |
| IndexedDB·앱·worker | LocalStoreError/QuotaExceededError, 진입점 차단, INSTALL/HASH/MESSAGE 등 단계별 관측. 원본을 지우거나 검증 안 된 cache 초기화를 권하지 않는다. 시작 전에는 서버 진단 ID가 없을 수 있다. |

## N. 운영 배포와 V1

공통 검수에는 브라우저 초기화 수정이 적용됐다. 실기기 검토, 중앙 로그, 실제 배포 프록시, Prometheus Registry/장기 지표, 접근 되돌림·보존 검증과 알림은 후속 범위다. Windows 종료 공백에는 외부 모니터링이 필요하다. 대량 동시 요청, 실기기/절전·전환, JVM 장기 포화와 일부 앱 장애는 미검증이다.

## O. 최종 상태

- Phase C 실험 중에는 PC·LAN의 기존 v0.9.1과 Backend 인스턴스, 자산 183개가 유지됐다. C-R01에서 공통 v0.9.2, 최소 v0.4.1, release `1706b5601027ca91d1236884`를 검증했다. PC와 LAN은 합성 오류를 1건씩 수집했고 diagnosticId·수집 Request ID·release가 일치했다. 중복 수집과 민감정보 노출은 관측되지 않았다. Worker 전환과 정적 자산 34개 해시를 확인했으며, 기존 로그인 세션 20개와 운동 데이터가 보존됐다. PostgreSQL V74의 재시작은 없었다. [최종 공통 상태](WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md)
- Phase C 실험 당시 PostgreSQL 18.6/V74 및 성공 migration 74, public 53개 표, 기존 컨테이너 ID/시작 시각/클러스터·볼륨은 동일했다. 컨테이너 재기동 이벤트는 0건이었다. 51개 공개 표 지문은 같았고 auth_device_sessions(20행), spring_session(22행)은 행 수를 유지하면서 지문이 달라졌다. 같은 구간 기존 Backend에서 인증 세션 조회 200과 기기 상태 PATCH 204 세 건이 있었다. 어떤 요청이 개별 행을 바꿨는지는 확정할 수 없다. Phase C 실험은 공통 인증·업무 쓰기를 호출하지 않았다.
- 네 격리 run의 컨테이너 잔존 0. 종료한 전용 Chromium 프로필 중 임시 보관된 7개를 확인해 제거했다. 합성 키 파일을 정리했다. 공통 검수에는 장애를 주입하지 않았다.

- Phase C 실험의 제품 변경은 공통 검수 진입점, 조회기 및 관련 회귀·문서다. C-R01에서 공통 PWA 버전을 v0.9.2로 올렸다. 두 작업은 기존 Phase B·R01·R02 작업 트리를 보존했고 Backend 제품 코드·의존성을 유지했다. Stage·commit·push와 실제 운영 배포는 수행하지 않았다.
- PWA HEAD 21c6084, Backend HEAD 298f751. 양쪽은 main이 origin보다 2커밋 앞인 시작 상태를 유지했다. 브라우저·격리 결과는 보고서에 명시한 범위에서만 사용한다.
- Phase C 당시 75개 시나리오 판정은 PASS 50건, PARTIAL 23건, UNVERIFIED 2건이다. 실제 React render throw와 일부 Worker 장애는 이후 격리 Chromium에서 검증했다. iPhone Safari 및 홈 화면 설치형 PWA는 **PENDING — DEVICE VALIDATION**이다. OS 전체 중단은 Phase C에서 검증하지 못했고 과거 서버 중단의 직접 원인은 **UNKNOWN**이다. [시나리오 결과표](#c-시나리오-결과표) · [후속 Chromium 판정](WORK11-TECHNICAL-CLOSEOUT.md#격리-chromium-판정) · [후속 검수](WORK11-TECHNICAL-CLOSEOUT.md#후속-검수)
