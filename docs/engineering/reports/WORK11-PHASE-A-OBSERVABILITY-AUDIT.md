# OVERLOAD WORK 11 Phase A · 로그·장애 추적·운영 관측성 조사

2026-12-13 KST · 앱 v0.9.0 · 사용자 검토 대기

## A. 요약

- **최근 확인한 중단은 두 종류다.** 12월 12일 Windows 재부팅 두 건과, 12월 12~13일 공통 PostgreSQL의 SIGINT·종료 코드 0·재가동 여덟 쌍을 확인했다. 최근 DB 재가동은 검수 릴리스 교체 시간과 가깝다. 신호를 요청한 주체와 개별 중단 당시 Spring 종료 코드는 보존된 자료에서 확인되지 않았다.
- **프록시에서 실패한 연결과 실제 프로세스 종료는 별개로 판단해야 한다.** 12월 7일 LAN 4176에서 4175로 접속할 때 `ECONNREFUSED`와 502가 같은 프록시 ID로 남았다. 별도 사건에서는 Spring과 프록시가 200 헤더를 보낸 뒤 연결이 끊겼다. 그 기록으로 브라우저의 응답 수신, DB 커밋, JVM 종료를 판정할 수 없다. 반복적으로 보고된 예고 없는 서버 중단의 공통 근본 원인은 **UNKNOWN**이다.
- **공통 검수의 Spring 요청 추적은 헤더까지 동작한다.** 4176과 4175는 프록시 ID와 Spring ID를 연결한다. 공통 Spring은 root WARN으로 실행해 필터의 INFO 기록을 보존하지 않으며 Tomcat 접근 로그도 설정하지 않는다. 업무별 500/503 처리기 다수는 오류 코드만 WARN으로 남겨 같은 요청의 원인과 연결하기 어렵다. PWA는 오류 경로에서 Request ID를 잃고 운영자로 보내는 경로가 없다.
- **현재 가용성**은 PC 4175·LAN 4176·직접 Spring에서 Health 200, 최신 지원 v0.9.0·최소 지원 v0.4.1이다. PC와 LAN의 HTML·worker가 일치하며 두 출처에서 worker 자산 34개씩의 해시를 검증했다. PostgreSQL 18.6에 Flyway V74까지 74건 성공했다. Health 자체는 HTTP liveness만 확인한다.
- **V1 전 우선 항목**은 종료·실행 증거 보존, 안전한 Spring 오류 원인 기록과 요청 상관관계, 로그 정제 및 상한, 공개 가용성과 내부 의존성 확인, 앱 초기화·DTO·저장·업데이트 실패의 제한된 진단이다. Phase B 후보 중 **안 2**를 권고한다. 기술과 보존 정책 확정은 사용자 검토 이후의 결정이다.

## B. 현재 시스템 및 로그 흐름

### B.1 실제 공통 실행

```text
PC HTTP 127.0.0.1:4175 ────────────┐
                                   ▼
LAN HTTPS 192.168.0.3:4176 ──► 4175 Node/Vite preview ──► 14515 Spring/Tomcat
 Node TLS 종료·기존 로컬 CA      검수 번들 및 API 전달      │
                                                            ├─ 14517 루프백 검수 제어
                                                            └─ 14497 Docker 포트 ─► PostgreSQL 5432
```

| 역할 | 조사 시각 기준 실행 근거 |
| --- | --- |
| Windows | Windows 11 Pro 10.0.26200, 마지막 부팅 12-12 16:12:12 |
| 4175 | 루프백의 Node PID 44656, 12-13 03:01:13 시작, `common-review.mjs`. Node 24.13.0, 설치 Vite 8.3.5, package 범위 ^8.3.4. `logs/common-review/frontend-0.9.0`에서 번들 제공 |
| 4176 | LAN IP의 Node PID 13132, 12-12 16:25:50 시작, `catalog-review-tls.mjs`. TLS 종료 후 4175로 HTTP 전달 |
| 14515·14517 | Windows 호스트 Java PID 66124, 12-13 03:01:26 시작, 부모 44656. Temurin 25.0.5, 실행용 classpath 기준 Spring Boot 4.1.2, Tomcat 11.0.27, 서버 프로젝트 버전 0.0.1-SNAPSHOT. 별도 제어 포트는 루프백 |
| 14497 → 5432 | Docker 호스트 포트 소유 PID 24804, Docker Desktop 백엔드는 12-12 16:13:50 시작. Linux 엔진 내부 DB PID 20004, 컨테이너 12-13 03:01:22 시작. 동일 검수 named volume 마운트. Docker 클라이언트·엔진 29.10.1, `postgres:18.6-alpine`, Flyway V74 |
| 이전 전용 경로 | 조사 시 15184·18184·16484에 대상 리스너가 없고 카탈로그 전용 DB는 정지 상태, 마지막 exit 0. 해당 경로의 로그는 과거 이력 |

같은 PC에서 HTTP, 기존 CA로 검증한 LAN HTTPS, 직접 Spring에 무인증 GET을 보냈다. 두 공개 출처의 `/`, `release.json`, `sw.js`는 200, 릴리스 ID는 `b2a7ed5cb87d86c00e6f52cd`다. `/api/v1/standard-exercises/catalog`는 양쪽 모두 401과 Spring ID를 반환했으며 현재 카탈로그 계약의 인증 요구와 일치한다. README의 ‘공개 표준 운동’ 표현은 목록 공개 조건과 엔드포인트 인증을 구분해 읽어야 한다. `curl.exe`의 Schannel 기본 폐기 확인은 로컬 CA에서 exit 60이었다. 기존 CA를 지정한 Node HTTPS로 체인과 IP를 확인해 성공했다. iPhone의 연결이나 홈 화면 앱 실행은 이번 조회 범위 밖이다. [공통 검수 안내](../../../scripts/review/COMMON-REVIEW.md) · [WORK 09 배포](WORK09-CLOSEOUT.md) · [카탈로그 인증 계약](../../../../overload-server/docs/api/standard-exercise-catalog.md)

### B.2 요청 식별자 경로

1. 4176은 `x-overload-review-request`를 생성하고 4175에 전달한다. 4175는 전달 헤더가 형식에 맞으면 재사용한다. 응답 로그의 `requestId`는 이 검수 프록시 ID다. 4175에 직접 접근한 로컬 호출자의 헤더도 같은 형식 검사 경로를 통과할 수 있어 보안 판정이나 고유성 증명에 사용하기 어렵다.
2. Spring은 별도 UUID를 만들고 `X-Request-ID`를 반환한다. 두 프록시가 이를 그대로 전달하고 응답에서 `springRequestId`에 기록한다. 12-13 03:08:26.273~.274 LAN Health 200의 두 행에서 프록시 ID `9b26d55e…`, Spring ID `b609c311…`가 일치했다. 직접 Spring의 Health도 별도 UUID를 반환했다.
3. `AuthApi`는 파싱에 성공한 응답에서만 이 헤더를 결과에 넣는다. HTTP 오류, 본문 파싱 오류, DTO 검증 실패 및 PWA 업데이트 경로에서는 진단 식별자를 보존하지 않는다. 현재 UI에도 표시하지 않는다.
4. START·FINISH의 고정 업무 식별자와 루틴 가져오기·디로딩의 `requestId`는 중복 방지 및 결과 재확인에 쓰인다. 계정·운동 세대·세션 ID·writerEpoch·revision은 소유권과 전이 검증에 쓰인다. 이 값들과 HTTP 시도별 ID, 향후 사용자 문의나 작업 추적용 correlation ID는 독립적인 수명을 갖는다. [프록시 기록](../../../scripts/catalog-review-trace.ts) · [RequestIdFilter](../../../../overload-server/src/main/java/com/overload/overload_server/http/RequestIdFilter.java#L17) · [API 전송](../../../src/features/auth/api.ts#L192) · [운동 세션 계약](../../../../overload-server/docs/api/workout-sessions.md)

### B.3 계획된 운영 경로

Cloudflare → Caddy → Spring을 계획한다. Caddy 문서 예시는 API와 OAuth를 Spring으로 프록시하고 OAuth의 고정 복귀 URL은 정적 SPA 셸로 보내도록 규정한다. 정적 앱 셸의 실제 서비스 위치·볼륨·배포 절차는 확인한 운영 자료에서 확정되지 않았다. PostgreSQL은 Spring 전용 내부 네트워크이며 Spring·DB 포트는 호스트에 공개하지 않는 방향이다. Cloudflare Full (strict), Caddy의 공개 인증서와 갱신, 원본의 Cloudflare 인터페이스 제한 및 mTLS, Caddy의 검증된 클라이언트 IP 전달과 Spring의 신뢰 연결 상대 제한이 문서에 있다. `server.forward-headers-strategy: none`과 OTP의 신뢰된 IP 판정 구현을 확인했다. 실제 Caddy/Cloudflare 인스턴스·설정·가동 결과는 **DOCUMENT_ONLY / UNVERIFIED**다. [운영 배포 설계](../../../../overload-server/docs/engineering/auth-deployment.md) · [서버 설정](../../../../overload-server/src/main/resources/application.yaml)

## C. 기존 장애 분석

시각은 KST다. **CONFIRMED**는 관측된 사건 또는 원인, **LIKELY**는 관련 증거로 지지되는 해석, **UNKNOWN**은 원인 판단 자료 부족, **NOT OBSERVED**는 지정 표본에서 관찰하지 못했다는 뜻이다.

| 시각·증상 | 실제 증거 및 분류 |
| --- | --- |
| 12-07 16:18:07.886~.888 · LAN Health 502 | **CONFIRMED** 4176→4175 TCP 연결 거부. TLS JSONL `pwa_connect_error/ECONNREFUSED`와 502가 `910931cd…`로 연결되고 Spring ID는 없다. 당시 4175 시작 이벤트는 .961이다. 그 이전 PWA 프로세스의 종료 여부·원인 및 Spring 상태는 **UNKNOWN**. |
| 12-07 16:21:19.599~.601 · 격리 fault-check | **CONFIRMED** 기존 격리 실험의 `spring_connect_error/ECONNRESET`과 502가 `86a3447c…`로 일치한다. 닫힘 및 process_exit가 뒤따른다. 이번에 재현한 사건 또는 실제 공통 장애 건수에 포함하지 않았다. |
| 12-07 19:23:13.184~.188 · 200 후 리셋 | **CONFIRMED** `dde27412…`, `74bd5dc3…`에서 양쪽 프록시의 `downstream_close`와 두 업스트림 응답 오류가 연결된다. 양쪽 close에 Spring ID와 200 헤더가 있다. 닫힘 후 upstream을 끊는 구현과 시간 순서상 취소의 전파는 **LIKELY**. 개인 기기의 이탈·의도와 JVM 종료는 **UNKNOWN**. |
| 12-07~11 · 전용 Vite 경로 리셋 | 4175 Vite에서 `spring_response_error/ECONNRESET` 5건, 15184에서 6건. 4175 표본은 12-11 12:58:09 및 13:34:49에도 200 이후 닫힘 뒤 발생했다. **CONFIRMED** 연결 경계의 오류. 서로 다른 로그의 동일 요청을 장애 건수로 합산할 수 없다. 과거 보고의 공통 원인은 **UNKNOWN**. |
| 12-09, 12-10, 12-11 · 절전 및 일부 재부팅 | **CONFIRMED** Windows ID 42 및 1074·6005·6006 이력이 있다. 개별 브라우저 신고와 대조할 시각·ID가 부족해 각 사건과 절전의 인과는 **UNKNOWN**. |
| 12-11 19:53 이후 · 전용 경로 종료 | **CONFIRMED** 전용 4175·15184·Spring 파일이 19:53:23에 마지막 요청을 보존한다. 전용 DB는 20:32:35에 exit 0. 두 사건에 약 39분 차이가 있어 Spring 종료 시각·종료 코드는 **UNKNOWN**. |
| 12-12 05:59, 16:11~16:14 · 호스트 재부팅 | **CONFIRMED** 두 1074가 재시작을 표시한다. 16:11:43 요청, 16:11:50 이벤트 서비스 종료, 16:12:12 부팅, 16:12:24 이벤트 서비스 시작, 16:13:50 Docker Desktop 시작. 새 TLS PID는 16:25:50에 시작했다. 해당 재부팅에 따른 기존 호스트 프로세스 중단은 확인 가능하다. 재부팅을 요청한 의도와 개별 사용자 장애는 확인 범위 밖이다. |
| 12-12 18:52:55.713~.714 · 정적 자산 전송 | **CONFIRMED** `7f203b2c…`, 공통 4175 정적 200과 LAN 4176 200 이후 `downstream_close` 및 `pwa_response_error/ECONNRESET`이 연결된다. 파일 생성 실패나 Spring 장애는 증거에서 확인되지 않는다. |
| 12-12 23:57:58 ~ 12-13 03:01:22 · 공통 DB 중지·시작 | **CONFIRMED** 최초 23:57:58→23:58:12 이후 00:52:16→00:52:26, 01:18:50→01:19:00, 01:41:17→01:41:27, 01:59:04→01:59:14, 02:21:52→02:22:01, 02:27:20→02:27:29, 03:01:12→03:01:22. Docker `kill`의 signal 값 2, `stop`, `die exit=0`, `start`와 PostgreSQL 종료 요청을 확인했다. v0.8.4~v0.9.0 실행 파일명과 시각이 대응하고 런처에 소유 DB를 중지하는 경로가 있어 검수 교체에 동반된 중지는 **LIKELY**. 중지 명령의 호출자, 당시 Java 종료 코드, 과거 장애에 대한 Codex 책임은 **UNKNOWN**. |
| 12-09 04:46:29 · 보존 공통 DB | **CONFIRMED** 과거 컨테이너 metadata에 exit 255와 `OOMKilled=false`, 마지막 PostgreSQL 로그는 12-06 20:15:29다. 종료 시점의 PG 로그 및 당시 런처·Docker 호출 이력은 없어 원인은 **UNKNOWN**. |
| WORK 04 · Safari 다운로드/검증 오류 및 복귀 | 실제 기기에서 구버전 다운로드·검증 오류가 보고됐다. 당시 정적 파일 단위·worker 상태 기록 부재로 원인은 **UNKNOWN**. 같은 프로필의 별도 진입 차단은 DB 교체 뒤 로컬 세대 2, 서버 세대 0으로 확인됐고 사용자 승인 복구가 기록됐다. 격리 Chromium의 `release.json` 503 주입은 과거 테스트 증거다. [WORK 04 장애 기록](../../bug-reports/WORK04-BUG-01-safari-data-generation.md) |
| 12-07 전용 환경 · HTTP 200 이후 앱 오류 | 기존 진단에서 과거 운동 계획의 `loadSemantics: null`이 PWA 검증에 실패한 원인이 확인됐다. 해당 기록은 **CONFIRMED** 당시 DTO 불일치이며 v0.9.0 재발은 이번에 미검증이다. [전용 검수 조사](../../../../overload-server/docs/engineering/local-postgresql.md#phase-1-08-a-전용-앱-제공과-연결-추적) |

현행 두 게이트웨이 파일에는 집계 시점 기준 8,997행, 공통 `downstream_close` 32건과 404 42건이 있다. LAN 파일 6,469행에서 초기 연결 거부·502 한 쌍, `pwa_response_error/ECONNRESET` 4건, `downstream_close` 30건을 확인했다. 대표 정적 오류 기록은 200 이후의 전송 중단이다. 404에는 정적 파일 누락 여부가 확인되지 않은 일반 경로도 포함된다. 이 표본에서 프록시 HTTP 500·503·504와 새 타임아웃 이벤트, 보존된 Spring 파일의 500·503, OOM·JVM crash·포트 중복·Flyway 실패·Context 실패는 **NOT OBSERVED**. 세대 불일치·업데이트 503·DB 연결 503의 기존 격리 검증은 실제 장애 집계에서 제외했다.

공통 PostgreSQL stderr의 과거 FATAL은 시작 중 접속 2건과 역할/DB 부재 유형 1건이다. 별도로 이 조사에서 실제 DB 역할 사용 전 잘못된 역할로 1건이 추가됐다. PostgreSQL이 접속을 거절한 사실은 **CONFIRMED**다. 해당 과거 접속을 어떤 프로그램이 생성했는지와 사용자 응답 실패에 연결되는지는 **UNKNOWN**이다.

## D. Backend 감사

### D.1 로깅과 접근 기록

| 항목 | 현행 근거 및 한계 |
| --- | --- |
| 로그 구현 | 실행 classpath에 SLF4J 2.0.20, Logback classic/core 1.5.38. 저장소에 커스텀 Logback, JSON formatter, AsyncAppender, MDC 출력 패턴 등의 설정이 없다. 기본 Boot 문자열 콘솔, 예외 첨부 시 다중 행 stack이다. `local`은 데이터소스·세션 설정을 분리하고 공통 fixture는 `local,integration,common-review` 계열 프로필과 root WARN, banner/startup-info 비활성화를 적용한다. |
| 파일 | 공통 fixture에는 Spring 파일·Tomcat 접근 로그 설정이 없다. stdout은 Node가 행 단위로 전달하고 stderr는 상속된다. 과거 전용 실행에는 Boot rolling appender 및 Tomcat AccessLogValve를 실행 옵션으로 적용했다. 통상 종료에서는 Spring context·Logback의 정상 종료 경로를 따르고, 강제 종료 시 flush나 마지막 행의 지속성 보장은 확인되지 않았다. |
| 서버 ID | Servlet 필터 하나가 Spring Session보다 먼저 `/*`의 REQUEST·ERROR를 처리한다. 외부 `X-Request-ID`를 읽지 않고 서버 UUID를 request attribute에 남긴다. nested ERROR·reset·헤더 덮어쓰기를 다루며 finally에서 이전 MDC를 복원하거나 제거한다. ASYNC 등록·실행자 전파는 없다. Servlet 진입 전 Tomcat 수준 거절에 이 헤더가 있다는 보장은 없다. |
| 서버 dispatch | INFO 한 행에 ID·dispatcher·status·RETURNED/THREW·durationMs. method·정규화 route·버전·실제 전송 완료 여부는 없다. 예외 시 REQUEST에서 관찰한 상태와 후속 ERROR의 최종 상태가 다를 수 있다. ERROR 재디스패치는 같은 ID로 추가 기록된다. |
| 상태 기록 및 중복 | 전용 Tomcat 접근 로그에는 시각·입력 프록시 ID·method·raw URL path·status·duration이 있다. 서버 dispatch·Tomcat·프록시를 합산하면 한 요청을 여러 번 센다. 과거 전용 실행 stdout과 spring.log에도 같은 로그가 존재한다. 공통 WARN에서는 INFO 행이 사라지고, 핸들러 WARN과 프레임워크/JDBC 오류의 상관관계가 보장되지 않는다. |
| 전역 오류 | 기능 범위별 `@RestControllerAdvice` 및 컨트롤러의 개별 처리기, Security의 401/403/CSRF와 Boot 기본 오류가 공존한다. 대개 오류 코드에 no-store를 적용한다. 모두에 동일한 코드 및 로그 형식을 적용하는 단일 전역 advice는 없다. `backend.md` 10.3의 공통 응답 예시와 기능별 실제 코드 전용 본문은 구분해야 한다. |

[빌드 설정](../../../../overload-server/build.gradle) · [서버 설정](../../../../overload-server/src/main/resources/application.yaml) · [공통 fixture](../../../../overload-server/src/test/java/com/overload/testfixture/CommonReviewEnvironment.java#L115) · [필터 등록과 순서](../../../../overload-server/src/main/java/com/overload/overload_server/http/RequestIdConfiguration.java) · [백엔드 지침 10·15절](../../../../overload-server/docs/engineering/backend.md)

### D.2 도메인 인벤토리

각 행의 로그는 애플리케이션에서 직접 발생시키는 기록 위주다. Spring 기본 처리나 접근 로그에서 볼 수 있는 상태는 D.1을 함께 적용한다.

| 도메인과 코드 위치 | 실제 기록 및 오류·복구 경로 |
| --- | --- |
| 회원 생성·로그인, 이메일 OTP·대표 이메일·재인증 · `account/AccountProvisioningService`, `auth/email/EmailOtpController`, `EmailOtpService`, `EmailOtpErrors#databaseUnavailable`, `ResendOtpEmailSender` | OTP 검증·만료·한도는 도메인 코드/Retry-After. 발송 비정상 상태, 네트워크·파싱 예외는 일반 발송 불가로 매핑하고 원인 로그가 없다. DB 접근 실패도 OTP/IDENTITY 503 코드만 반환한다. 발급 재확인·점유 해제로 요청 일관성을 지키는 경로가 있다. |
| Google OIDC 로그인·연결·대표 이메일·재인증 · `auth/google/GoogleOidcSecurity`, `GoogleBoundOidcSecurity`, `JdbcAuthorizationRequestRepository` | 여러 callback 및 RuntimeException 경로가 고정 실패 URL·302로 종료된다. 토큰 교환·제공자 오류·DB 실패·세션 실패가 HTTP 302 두 쌍만으로 분리되지 않는다. OAuth 원문을 제외하는 방향은 타당하다. 단계·안전한 provider 결과·원인 종류가 빠져 있다. |
| 세션·기기·로그아웃·만료·변경 · `security/SecurityConfiguration`, `AuthSessionController`, `SessionExpiryFilter`, `VerifiedSessionLogin`, `AbsoluteExpiryCookieSerializer` | Security 401/403과 CSRF 상태를 응답한다. 쿠키 만료 보정 중 RuntimeException은 쿠키를 쓰지 않고 401/503으로 처리하며 별도 원인이 없다. 로그인 복구의 일부 경로는 원래 실패에 cleanup 예외를 suppressed로 보존한다. 원격 종료·일반 로그아웃의 결과는 계약과 DB 상태에서 확인하며 전용 사건 로그는 없다. |
| 계정 변경·운동 초기화·탈퇴 · `auth/identity`, `account/WorkoutResetController`, `AccountWithdrawalController#withdraw` | 증명·소유권·세대 거부는 코드로 처리한다. 탈퇴 트랜잭션과 커밋 뒤 세션 정리 실패 WARN은 구별하지만 원인 클래스나 안전한 작업 단계·MDC 출력이 없다. 후정리 실패 후에도 이미 커밋된 탈퇴를 204로 응답하는 계약 경계가 있어 DB 커밋 여부를 UI·WARN만으로 확인할 수 없다. |
| 운동 카탈로그·제조사·운동 영상 · `catalog/CatalogReadController`, `ExerciseDemoVideoController`, `ExerciseDemoVideoService`, `routine/ManufacturerPreferencesController` | 조회는 `WorkoutReadErrors`, 제조사 설정은 `RoutineErrors`. 영상 DB/외부 요청·응답 파싱 실패는 공급자/DB 오류 코드로 변환하나 전용 logger가 없다. 카탈로그 CLI의 stdout 결과 JSON·stderr 예외는 HTTP 제품 로그와 성격이 다르며 입력 파일 및 예외 메시지 위험이 별도로 있다. |
| 루틴 생성·변경·삭제·내보내기·가져오기·주간 일정 및 배정 · `routine/RoutineErrors`, `RoutineService`, `RoutineFile`, `WeeklyScheduleService`, `WeeklyScheduleRotation#rotate` | 유효성·충돌은 4xx, 시스템 실패는 코드만 WARN. 순환 롤백은 예외 클래스만 WARN으로 남는다. 파일 파싱 실패는 입력 오류로 정제하며 가져오기 원문을 직접 찍는 코드가 없다. 일부 도메인은 포괄 `Exception` 처리기로 원인을 소실한다. |
| START·SNAPSHOT·FINISH·편집권 이전·자동 종료 · `workoutsession/WorkoutSessionErrors#failed`, `WorkoutSessionService`, `WorkoutSnapshotService`, `WorkoutExpiryJob` | SQLState/예외 사슬로 이용 불가 503, 충돌 409, 나머지 500을 나눈다. 자동 종료 롤백은 클래스 WARN. START/동일 요청 재확인, 쓰기 수락/중복, FINISH 저장/응답 전송, 인계 충돌·권한 이동에 대한 운영 이벤트가 없다. 409 잠금/직렬화·일반 충돌을 고신호 장애로 집계할 방법이 없다. |
| 기록 정정·삭제·승인 중량·메모·휴식 값 · `workoutsession/WorkoutRecordService`, `workout/WorkoutWriteErrors`, `CombinationMemoService`, `completion/InitialPlanCompletion` | 서버 트랜잭션과 충돌/검증 규칙은 구현돼 있다. 5xx의 코드 WARN 외에 거부·커밋·롤백 단계를 직접 연결할 로그가 없다. `persistence/TransactionExecution`은 롤백이 원인을 덮을 때 원래 실패를 연결하는 경계가 있으나 핸들러가 그 원인을 기록하지 않는 경우가 있다. |
| 통계·성장·Overview · `statistics/StatisticsController`, `StatisticsService`, `GrowthService`, `workout/WorkoutReadErrors#unavailable` | DB 다운·쿼리 타임아웃은 503, 매핑·문법·기타 오류는 500으로 분리한다. WARN의 코드만으로 어느 의존성·조회 단계인지 알기 어렵다. 일별 훈련 리뷰 롤백은 클래스 WARN. |
| 디로딩 분석·설정·미리보기·시작·기간 종료/취소 · `deload/DeloadAnalysisErrors`, `DeloadAnalysisService`, `DeloadPeriodService`, `DeloadPeriodLifecycle`, `DeloadWeeklyFinalization` | 정책·세대·버전·미리보기 충돌은 도메인 처리, 5xx는 코드 WARN. 주간 확정 롤백과 pending marker 실패, 자동 종료 롤백은 예외 클래스 WARN. 요청 종류·실행/재시도 결과·마지막 성공의 공통 집계는 없다. |
| 보관·불러오기, 공개 체험과 복원 · `routine/RoutineService`, `security/PublicDemoRestrictions`, `account/PublicDemoAccount`, 운영 문서의 `baselineTraining` | 루틴 보관·복구/가져오기는 루틴 오류 처리 경로. 공개 체험 제한은 Security, 복원은 개발/운영용 기존 실행기와 업체별 로그 경계에 있다. 자동 복원 스케줄이 현재 공통 실행에서 동작한 증거와 별도 복원 사건 로그는 없다. |
| 앱 버전·스케줄러·정리 · `appversion/AppVersionController`, `auth/email/TemporaryAuthCleanupJob`, `WorkoutExpiryJob`, `statistics/DailyTrainingReviewJob` | 버전 지원 공개 응답과 설정 검증은 있으나 공통 서비스 로그 필드가 없다. 임시 인증 정리는 성공 건수 INFO, 실패 일반 WARN. 운동 만료·훈련 리뷰는 각각 기본 60초 fixed delay이고 작업별 롤백 경고가 있다. 마지막 성공·처리량·반복 실패 지표가 없으며 공통 WARN에서는 성공 INFO가 억제된다. |

예상 가능한 유효성 위반·권한·없음·일반 충돌·정상 제한을 오류 스택으로 늘릴 근거는 없다. 5xx에서 동일 원인의 코드 WARN과 접근 로그는 잠재 중복이며, 작성된 코드만 확인된 케이스는 중복 스택이 실제 있었다고 집계하지 않았다. 권장 기준은 행위·결과·의존성·안전한 예외 분류를 한 곳에서 남기고, 접근 로그는 실제 응답 수와 시간 집계를 담당하도록 하는 것이다. [서버 소스](../../../../overload-server/src/main/java/com/overload/overload_server/) · [도메인 계약](../../../../overload-server/docs/api/) · [인증 세션](../../../../overload-server/docs/engineering/security-session.md) · [Email OTP](../../../../overload-server/docs/engineering/email-otp.md) · [Google OIDC](../../../../overload-server/docs/engineering/google-oidc.md)

### D.3 PostgreSQL과 JVM

- 현재 DB 읽기 전용 조회에서 `log_destination=stderr`, collector off, 시간대 UTC, `%m [%p]`, `log_min_messages=warning`, `log_min_error_statement=error`, `log_statement=none`, `log_connections` 비어 있음, disconnections off를 확인했다. 슬로우 SQL -1, lock wait off, deadlock timeout 1초, statement/lock timeout 0, max_connections 100. 파일 회전값 24시간·10,240kB는 collector가 꺼져 있어 현행 stderr 보존에 적용되지 않는다. 오류 바인드 파라미터 기본 0과 `log_parameter_max_length=-1`은 서로 다른 설정이다. 오류 statement·DETAIL이 SQL 리터럴과 제약 데이터를 포함할 수 있다.
- HikariCP 7.0.2와 PostgreSQL JDBC 42.7.14, Flyway 12.4.0을 classpath에서 확인했다. 제품 및 공통 설정에 Hikari 사용자 지정 풀·연결·대기 시간, JDBC 네트워크 시간 제한이 보이지 않는다. 애플리케이션의 유효 풀 값이나 active/idle/pending 시계열의 직접 조회는 없었다. 503 매핑은 연결 또는 조회 불능을 나타내고 풀 고갈, 인증 실패, 네트워크 단절, 잠금 대기를 현장 로그로 정확히 가르는 데 한계가 있다.
- 공통 Spring은 Flyway migrate/validate, JDBC 연결 및 스키마 검증을 시작 조건으로 사용하고 실행기가 READY를 기다린다. 돌이킬 수 없는 시작 실패는 stderr/예외로 볼 가능성이 있지만 실패 원인·exit·PID의 영속 이벤트는 없다. 컨테이너 OOMKilled는 PostgreSQL만 대상으로 한다. 공통 JVM과 Node는 Windows 호스트에 있다.
- 검수 로그·프로젝트 경로에 JVM `hs_err_pid*`, replay, 힙 덤프·JFR 자료를 확인하지 못했다. 별도 `ErrorFile`·OOM dump·JFR 설정은 공통 런처와 설정에서 찾지 못했다. Java 오류가 stdio에 남을 수 있고, VM 크래시 파일·OS 이벤트도 실행 환경과 종료 유형에 따라 남을 수 있다. Windows 애플리케이션 표본의 Java/Node/Docker/WSL crash 이벤트와 System 표본의 Kernel-Power 41·6008·메모리 부족 2004는 확인하지 못했다. WSL 내부 커널 원인과 장기간 기기 상태는 미확인이다.

[PostgreSQL 로그 설정](https://www.postgresql.org/docs/18/runtime-config-logging.html) · [DB 스키마 및 제약](../../../../overload-server/docs/database/schema.md) · [ERD](../../../../overload-server/docs/database/erd.md) · [세션 예외 처리](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSessionErrors.java#L30) · [조회 예외 처리](../../../../overload-server/src/main/java/com/overload/overload_server/workout/WorkoutReadErrors.java#L57)

## E. Frontend 및 PWA 감사

### E.1 오류 수집과 API

- `src`·`public`·진입 HTML에서 앱 공통 logger, 제품 소스의 `console.*`, React Error Boundary, 앱 등록 `window.error`·`unhandledrejection`, `sendBeacon` 기반 수집 경로를 확인하지 못했다. `main.tsx`는 production worker를 등록하고 StrictMode·AuthProvider로 root를 띄운다. Sw 등록 전 모듈 로드·초기 스크립트 실패나 렌더 예외는 브라우저 개발자 도구에서 드러날 수 있으나 제품 fallback이나 운영 저장소로 이어지지 않는다. 일부 화면의 이미지/비디오 `onError`는 화면 fallback이다. 콘솔 제거·운영 source-map 업로드 설정도 확인되지 않았다.
- 공통 `AuthApi.call`은 상대 URL의 credentialed/no-store 요청에 10초를 적용하며 응답 본문까지 deadline을 유지한다. 원격 코드 형식과 `Retry-After`를 제한하고 401·CSRF 응답에서 CSRF 상태를 정리한다. fetch·전송 실패는 `NETWORK`, 내부 또는 상위 abort는 `TIMEOUT`으로 수렴한다. 브라우저가 DNS·TLS·프록시 연결 실패를 안전하게 분리해 주는 계약은 없다. 검색·화면 이동 등 상위 호출자의 AbortSignal·요청 순서·계정/세대 fencing은 정상 취소와 오래된 응답의 화면 반영을 대체로 차단한다. 여러 조회를 묶는 `readWithDeadline`의 기본 상한은 30초다.
- JSON 파싱을 HTTP 오류 코드 구성보다 먼저 한다. 따라서 4175 plain-text 502, 4176 빈 502, 향후 HTML 오류 페이지는 `RESPONSE_INVALID`가 되고 status만 남을 수 있다. 정상 JSON 5xx는 서버 code가 남는다. 성공 응답의 shape·상태·MIME·scope 검증은 `AuthApi`, `WorkoutApi`, `DeloadApi`, `StatisticsApi`에 분산되며 실패 필드·단계·HTTP ID를 원격에 보존하지 않는다. 계정·운동 세대·편집권 오류는 제품 보호 상태로 넘긴다. 앱 `X-App-Version`은 전송되지만 access 통계와 자동 연결되지는 않는다.
- 정규 API는 공통 전송을 쓰고 PWA 버전 API·release JSON의 별도 fetch는 7초, worker 정적 자산 fetch는 15초다. Google 로그인 브라우저 이동, 보호 미디어·이미지·HTML/JS는 브라우저 로딩 경로다. 자동 POST 재시도는 전역 정책에 없다. 운동과 계정 쓰기는 허용된 읽기 재확인 및 동일 요청 보호가 동작을 결정한다. [앱 진입](../../../src/main.tsx) · [AuthApi](../../../src/features/auth/api.ts#L192) · [WorkoutApi](../../../src/features/workout-online/api.ts) · [읽기 deadline](../../../src/app/read-deadline.ts) · [브라우저 fetch 동작](https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch)

### E.2 IndexedDB, 운동 동기화 및 저장 확인

| 경로 | 보호 동작과 관측 한계 |
| --- | --- |
| IndexedDB open·upgrade·read/write·트랜잭션 | `WorkoutStore`는 blocked/version/open/cache/transaction·quota에 대응하고 DB 연결 캐시를 해제·재시도할 수 있다. 오류는 `LocalStoreError`의 내부 stage·원인과 UI 단계로 제한되며 지속 진단이 없다. 실패한 읽기를 일부 호출자가 null이나 일반 실패로 좁힌다. |
| 오프라인/초기 복원 | `OfflineResume`과 오프라인 permit은 검증된 소유권·세대·writer 조건의 선택된 로컬 운동만 허용한다. 조회 실패 또는 검증 불가 시 이어가기·변경 적용을 막는다. 계정·세대 불일치의 보호 동작과 DB 접근 장애는 일부 UI에서 같은 일반 안내가 된다. |
| START·SNAPSHOT·FINISH | 고정 요청과 스냅샷을 IndexedDB에 확정한 뒤 전송한다. ACK 불확실 시 최신 detail 또는 동일 요청으로 확인하고 원본을 보호한다. FINISH는 종료 기록과 고정 요청을 대조하며, 읽기 재확인 실패와 저장 결과 모름을 구별한다. 적용 확인과 다음 쓰기·계정 전환·탭 해제는 상태 전이로 보호된다. 사후 운영 분석을 위한 단계 로그는 남지 않는다. |
| 미전송·충돌·자동 종료·권한 이전 | `WorkoutSynchronizer`의 LOCAL/SENDING/SAVED/WAITING/APPROVAL/CHECK/OTHER/READ 및 `sync-state`가 서버 revision·writerEpoch·소유권·세대·종료를 대조한다. 자동 종료·권한 상실 이후 편집과 이전 큐 재생을 제한하고 정해진 경우에만 로컬 정리한다. 사용자의 진행 기록·펜스는 남아도 운영자가 어떤 전이가 일어났는지는 공유 로그에서 볼 수 없다. |

저장 성공·실패 판정은 기존 트랜잭션 및 ACK에 의존한다. 진단 수집이 도입돼도 workout snapshot, 자세한 수행 기록·메모·가져온 파일은 수집 범위에서 제외하고 저장·확정·복구를 기다리게 해서는 안 된다. [Task 009 v1.0](../../../../overload-server/docs/tasks/task-009-redesign-v1.0.md) · [저장소](../../../src/features/workout-online/storage.ts) · [동기화](../../../src/features/workout-local/sync.ts) · [복원 규칙](../frontend.md#12-진행-운동의-로컬-보호-및-복원)

### E.3 Service Worker와 시작·업데이트

- `registration.ts`의 등록·정책·release 검증 및 storage catch는 메모리 상태(`issue`, `version`)와 일부 검증 정책·사용자 선택을 위한 작은 브라우저 상태로 제한한다. Worker `install`은 IndexedDB 호환성 확인, 자산의 SHA-256 확인 뒤 Cache Storage에 넣는다. fetch 오류·누락·해시 불일치·cache open/write 실패는 install 또는 요청을 실패시키고 운영 진단 이벤트는 전송하지 않는다. 기존 worker 제어·seed 데이터를 변경하는 경로는 없다.
- `waiting`에서 다른 창, 진행·미전송 운동, 미저장 입력을 검사한다. worker 메시지에는 release 검증, 8초 응답 제한, 활성화·claim, 후속 새로고침과 다시 열린 빌드의 확인이 있다. clear는 관리하는 셸 캐시 범위로 제한한다. 회수된 상태·실패 원인이 `network/policy/download/activation/verification/other-windows`로 축약되며 Cache Storage, stale HTML/JS, 해시, 특정 자산, worker 간 관계를 운영자가 확인하지 못한다.
- 이미 보존된 셸의 오프라인 진입과 쿼리 없는 탐색을 지원한다. 기존 WORK 04는 `/?app-recovery=1`로 이전 worker 우회와 재검증을 시험했다. 오래된 실행 JS가 로드되지 않거나 렌더 예외가 발생하면 앱 코드와 복구 UI가 함께 시작하지 못할 수 있다. 현재 worker 캐시 사용 여부를 게이트웨이의 HTTP 200만으로 판단할 수 없다. [등록](../../../src/pwa/registration.ts) · [worker](../../../src/pwa/worker.js) · [업데이트 안내](../pwa-updates.md) · [WORK 04 장애 기록](../../bug-reports/WORK04-BUG-01-safari-data-generation.md)

## F. 운영 환경 감사

### F.1 프록시·프로세스

| 구성 | 오류·준비·종료 동작 | 남는 기록과 한계 |
| --- | --- | --- |
| 4176 TLS 릴레이 | 4175로 스트리밍. upstream 응답 전 오류는 빈 502, 헤더 이후에는 연결을 끊는다. downstream 닫힘 시 upstream 정리. upstream에 별도 connect/headers/body deadline 또는 504 변환이 없다. TLS 초기 연결 오류 전용 listener도 확인되지 않는다. | `pwa_connect_error`, `pwa_response_error`, `downstream_close`, `listener_error`, `listening`, `closed`, `process_exit`. 정상 이벤트가 실행될 때만 남으며 강제 종료는 공백이 될 수 있다. |
| 현행 4175 공통 | `configFile:false`, Vite preview와 `reviewAccess`. 루프백 제어·Spring의 실시간 소유 검사를 하고 요청당 Spring 전송/응답 수신에 `AbortSignal.timeout(15000)`을 적용한다. 제어·proof·실요청을 합친 전 구간 상한은 별도 표준화돼 있지 않다. 응답 본문을 모은 뒤 전달하고 예외는 주로 plain 502. downstream close는 기록하지만 Spring 호출에 취소 신호로 연결하지 않는다. | `response`, `static_response`, `downstream_close`가 실제 현행 주 이벤트. 502에서 제어 실패, Spring 연결, 응답 중단 또는 deadline을 별도 사건으로 남기지 않는다. |
| 과거 4175·15184 전용 Vite | `vite.config.ts`의 Vite 개발/preview 프록시, 지정 루프백 타깃과 trace 옵션 사용. 갈래별 연결·응답 오류를 구분한다. | `spring_connect_error`, `spring_response_error`, start/close 이벤트. 현행 4175의 공통 실행에서 이 이름이 출력된다고 가정할 수 없다. |
| Node 공통 실행기 | preflight에서 포트·Docker·JDK를 확인하고 `launcher.lock`을 배타 생성한다. active 상태와 키로 소유 게이트웨이를 검증한다. 검수 Java는 자식의 stdin으로 설정을 받고 Java PID/실행 ID, DB 식별자와 Flyway, 180초 READY, 공개 Health·버전을 대조한다. SIGINT/TERM 또는 소유 stop에서 Vite를 닫고 stdin을 닫아 Java context 종료를 유도한다. 20초 경과 시 Java kill, 마지막에 소유 DB stop 및 lock 정리. | child close의 code는 문자열 오류로 전달하나 signal을 따로 보존하지 않는다. 명령 주체, 의도, run↔PID 시작·종료·readiness·exit를 기록하는 독립 파일이 없다. stdout 파이프와 inherited stderr는 런처 재지정 방식에 의존한다. lock이 남으면 바로 자동 복구하지 않는다. 현행 4175의 기록된 외부 부모 PID는 재조회에서 찾지 못했지만 4175·Spring은 계속 실행 중이었다. |
| Docker DB·운영 배포 | 공통 DB 실행기는 검수 컨테이너/볼륨 소유권 및 cluster를 확인한 뒤 필요한 경우 재사용·시작하고 종료에 15초를 허용한다. 현행 컨테이너 restart policy `no`, `RestartCount=0`이며 수동 stop/start 이력은 여전히 있다. 제품 운영 배포의 실제 서비스 관리자, 컨테이너 restart, Spring 로그 드라이버 및 재시도 정책은 자료에 없었다. | Docker last state와 짧은 events가 신호/exit/OOM을 제공한다. events 조회는 최신 256개 경계가 있고 여러 exec 이벤트가 오래된 이력을 밀어낼 수 있다. stop 시그널의 주체를 이 기록만으로 찾지 못한다. |

[공통 실행기](../../../scripts/common-review.mjs#L112) · [소유 요청과 타임아웃](../../../tests/fixtures/v22-environment.mjs#L49) · [접근 프록시](../../../scripts/home-review-access.mjs) · [TLS 릴레이](../../../scripts/catalog-review-tls.mjs) · [Vite 설정](../../../vite.config.ts) · [검수 DB 실행기](../../../../overload-server/scripts/common-review-db.mjs) · [Docker events](https://docs.docker.com/reference/cli/docker/system/events/)

Codex·PowerShell·에디터에서 자식을 띄운 뒤 부모 정리, terminal close 또는 Windows 재시작이 실행 수명에 영향을 줄 수 있다. Java의 stdin 제어와 stdout 상속 경계는 소스 증거다. 특정 Codex 실행이 어느 프로세스를 종료했는지 입증할 프로세스 감사·작업 객체·종료 사유 기록은 확보되지 않았다. 12-12 재부팅과 최근 정상 Docker 종료의 근거는 C절에 있다. 포트 충돌·중복·start 실패·Flyway·DB 준비 실패는 현재 실행기의 실패 반환 경로에서 볼 수 있으나 관측된 기간에 해당 실패를 재현하지 않았다.

### F.2 로그 위치·실제 보존

공통과 전용 경로의 로컬 파일은 조사 시점 크기다. 서로 다른 출처의 요청은 겹칠 수 있다. 시간은 KST이며 보존 범위에 공백이 있을 수 있다.

| 출처·경로 | 확보 기간·크기 | 회전, 보존 및 접근 |
| --- | --- | --- |
| PWA `logs/common-review/gateway.jsonl.1` | 12-12 03:46:05~12-13 01:44:39, 2,097,232 bytes | JSONL 현재+이전 1개. 2 MiB 도달 후 다음 쓰기 직전에 rename, 마지막 행만 기준을 넘길 수 있다. gzip·최소 일수 보장 없음. |
| PWA `logs/common-review/gateway.jsonl` | 12-13 01:44:39~03:08:26, 280,232 bytes 집계 표본 | 위와 동일. 파일 로깅은 동기 append, 실패 시 console에 errno. public smoke에도 행이 추가되므로 값은 시점별로 달라진다. |
| PWA `logs/catalog-review-tls.jsonl` | 12-07 16:17:21~12-13 03:08:26, 1,703,960 bytes 집계 표본 | 같은 현재/이전 정책. 표본에서 이전 파일 없음. 이 경로는 현행 4176에도 사용된다. |
| PWA `logs/catalog-review-{4175,15184}.jsonl` | 둘 다 12-07 16:17~12-11 19:53, 각각 707,087·1,085,199 bytes. fault-check 별도 735 bytes | 이전 전용 Vite. 서비스별 2×약 2 MiB. |
| PWA `logs/common-review/work09-*.{out,err}.log`, `launcher.*.log` 및 reboot/이전 검수 파일 | v0.9.0 런처 stdout 15,574 / stderr 1,222 bytes, 앞선 WORK 09 stdout은 각 15,574~19,356. 구 launcher 303·652 bytes, 수정 시각 11-30/12-01 | 별도 shell 리다이렉션. WORK 09 재시작 파일에 실행 시각·버전 단서와 빌드·준비 출력이 남는다. 모든 행에 시각 또는 PID가 없고 rotate·압축·전체 용량·종료코드 보존 정책을 확인하지 못했다. |
| Backend `logs/catalog-review/spring.log*` 및 기동 out/err | 시각 12-07 16:16~12-11 19:53. active 308,553 bytes, gzip 12,472 / 71,306, 임시 회전 파일 324,854, 예시 기동 stdout 537,280 bytes | 과거 전용 지침 5 MB/파일, max-history 3일, archive 총 20 MB. gzip과 tmp 확인. 수동 stdout 복제·활성 파일·임시 파일까지 합친 상한은 아니다. 공통 실행에는 해당 설정이 없다. |
| Backend `logs/catalog-review/spring-access.2026-12-*.log` | 12-08 00:03:25~12-11 19:53:23, 4일자 파일 34,450~226,071 bytes, 구문 확인 4,641행 | 문서와 환경 설정에 max-days=3. 최신 파일 기준 4개 날짜가 실제 있으며 날짜 경계·정지 상태·정리 실행 시점에 따라 72시간 고정 상한으로 해석할 수 없다. gzip 및 바이트 총량 제한 설정은 없다. |
| PostgreSQL/Docker 내부 `local` 드라이버 | 공통 stderr 12-11 20:33:16~12-13 03:07:02, 872행·126,709 bytes, 이전 공통 116행·13,046 bytes, 전용 637행·121,093 bytes의 `docker logs` 렌더 크기 | Docker local 및 빈 사용자 옵션. 기본값은 컨테이너당 20 MB×5개와 압축, 실제 on-disk 크기 미계측. 같은 컨테이너 재시작을 넘어 기록이 보존됐다. 삭제하거나 회전하면 접근 범위가 줄어든다. Docker 권한 필요. |
| Docker Desktop `%LOCALAPPDATA%/Docker/log/host/com.docker.backend.exe.log*` | 목록 표본 12-11 17:33~12-13 01:13, 약 1 MiB 파일 9개와 빈 활성 파일 | 회전 흔적 확인. 엔진/WSL 제거·로그 교체에 대한 장기 보존 설정은 미확인. 앱의 실제 장애 원인과 연결되는 종료 기록은 찾지 못했다. |
| Windows System/Application `%SystemRoot%/System32/Winevt/Logs/{System,Application}.evtx` | 각각 파일 20,975,616 bytes. oldest 08-24 18:20:48 / 10-01 14:01:51. 장애 이벤트 필터는 최근 14일 | 최대 20 MiB 순환·오래된 이벤트 덮어쓰기. 최초 샌드박스 거부 후 읽기 전용 권한으로 확인. |
| 브라우저·JVM·운영 엣지 | 브라우저 개발자 콘솔과 기기의 상태, JVM 장애 전용 파일 및 Caddy/Cloudflare 로그 자료 미확보 | 브라우저 operator 원격 보존 없음. JVM crash 파일은 지정 위치·디스크 준비·실제 crash 여부에 의존한다. |

두 저장소에 추적된 제품 `*.log`·`*.jsonl`은 확인되지 않았다. 검수 로그·비공개 상태는 Git 제외 경로다. 로그 폴더에 대한 실효 Windows ACL·운영자 범위·디스크 여유 경보는 이번에 검증하지 않았다. 장기간 발생 빈도를 계산하기에는 2파일 공통 보존량과 영속적인 프로세스 종료 기록이 부족하다. 수집기는 제품 요청과 분리하고 유한한 디스크 큐, 유실 계수, 보존·상한 및 중복 제거를 두는 방향이 적절하다. [프록시 회전 코드](../../../scripts/catalog-review-trace.ts) · [전용 실행·로그 정책](../../../../overload-server/docs/engineering/local-postgresql.md) · [Docker local 드라이버](https://docs.docker.com/engine/logging/drivers/local/)

### F.3 Health와 운영 준비

| 상태 | 현재 근거 | 후속 확인 후보 |
| --- | --- | --- |
| Process / HTTP liveness | PID·listener·직접 Spring GET 200, 공개 no-detail `UP` 고정. 기존 계약상 POST 405. | 운영 관리자의 heartbeat/exit와 외부 독립 HTTP probe의 시간·결과를 연결. |
| Readiness | 런처 시작 중 DB/스키마/소유권·버전 검증. 실행 중 readiness endpoint 또는 지속 샘플 없음. | 내부 전용, 제한 시간과 비용을 가진 readiness 정책 검토. 일시적 외부 공급자 장애의 liveness 분리. |
| Database / JDBC pool | PostgreSQL startup/ready 및 읽기 전용 확인 가능. PG 로그에 연결 거부·시작 중·SQL 오류 등이 남을 수 있으며 풀 고갈 시계열이 없다. | 사설 pool active/pending/timeout, 동적 상태 검사와 집계. 기존 Health 동작 보존. |
| Request 지연·오류율 | 프록시 응답·close·ms와 전용 지표에서 계산 가능. 공통 앱 예외와 정상 요청을 함께 집계할 시스템 없음. | 정규화 route/status/outcome으로 분모 정의, stable histogram과 dependency 범주. |
| Host | Windows 이벤트와 Docker 정보. CPU·메모리·디스크의 사건 당시 이력 또는 경보 없음. | 저비용 OS 수집과 디스크 상한·경보부터 적용. |
| 외부 OIDC/메일·영상 | 오류 코드로 일부 구분한다. 공통 프로필은 Google/실메일을 끄며 실제 외부 의존성은 확인하지 않았다. | 실제 OTP·영상 호출을 health에 넣는 대신 실패율·지연 및 외부 의존성 상태 분리. |
| PWA | 공개 버전·정적 해시·MIME 확인 가능. 브라우저 실행 버전·worker 상태를 운영자가 모르는 구간이 있다. | 릴리스 metadata/자산 합성 probe 이후 클라이언트의 제한된 단계 수집. |

의존성에 Micrometer Observation·Commons 1.17.2가 전이로 포함된다. Actuator starter, Micrometer Core/Prometheus registry, management endpoint 설정은 실행 classpath 및 빌드에서 확인되지 않았다. 현행 공개 Health와 버전 정보는 환경변수 원문이나 내부 상세를 노출하지 않는다. Phase B에서 추가 지표를 검토할 때 인터넷 공개 경로에는 내부 pool·env·config·thread/heap dump·log 변경 endpoint를 노출하지 않는 후보를 적용한다. [공개 Health 계약](../../../../overload-server/README.md#health-check-api-구현-완료) · [버전 API](../../../../overload-server/docs/api/app-version.md) · [Actuator 지표](https://docs.spring.io/spring-boot/4.1/reference/actuator/metrics.html)

## G. 로그 표준 및 보안

### G.1 필드와 시간

| 출처 | 형식·시간 | 현행 필드와 부족한 필드 |
| --- | --- | --- |
| 4175·4176·구 Vite | JSONL, UTC ISO-8601 ms, monotonic duration | `time/layer/pid/event/method/path/requestId/springRequestId/ms/status`, 정적 파일 `mime/cache`, 일부 오류 `type/code/message`. 공통 level/service/environment/version/release/정규화 route 없음. `code`는 Node errno이며 도메인 `errorCode`와 의미가 다르다. |
| Spring 콘솔/전용 파일 | Boot 문자열, 전용 표본 ISO-8601 ms와 +09:00, 다중 행 stack 가능 | timestamp·level·PID·thread·logger·message. dispatch 문구 내 `requestId/dispatcher/outcome/status/durationMs`, 기능 WARN의 일부 code·type. 모든 로그의 MDC ID 출력과 stable event는 없다. service 이름 기본 설정과 실제 개별 로그의 version/release 표준 필드는 별개다. |
| 전용 Tomcat 접근 | Common Log Format 날짜·오프셋, 초 정밀도. `%D`는 μs | method·path·status·프록시 입력 ID·duration. 응답 Spring ID, 완료 연결 상태 `%X`, exception, 환경·버전 없음. `%U`는 쿼리 제외 경로이며 UUID가 남을 수 있다. |
| PostgreSQL/Docker | PG stderr 다중 행과 Docker 수집 timestamp, UTC. PG ms, Docker 출력 fractional timestamp | pid·severity·메시지, 조건에 따라 SQL/DETAIL 또는 추가 줄. request/correlation ID·서비스 릴리스 없음. Docker 이벤트의 time/timeNano와 로그 timestamp는 서로 다른 사건 시간이다. |
| Windows/Docker Desktop | Windows event record 시각은 KST로 조회, host 파일은 호스트 기록 체계 | provider/event ID, OS 이벤트의 발생 시각. Node/Spring run ID 연결 없음. |
| PWA | UI/메모리 상태와 브라우저 콘솔. 일부 사용자 설정·승인/업데이트 상태는 로컬 | 앱 버전·release·단계는 일부 코드에서 알 수 있다. 통합 진단 timestamp·level·event·request ID·stack 전송이나 보고 세션 correlation 없음. |

계층 간 timestamp는 UTC로 정규화하고 운영자 표시는 KST를 사용할 수 있다. access duration을 ms로 변환하고 Node `finish`·Spring dispatch 반환·Tomcat 응답 종결·DB 트랜잭션·브라우저 수신을 각각 다른 신호로 정의해야 한다. Phase B 후보는 timestamp·service/component·environment·build/release·level·stable event를 공통으로 두고, HTTP나 작업 이벤트에만 필요한 route/status/duration/안전한 오류 분류와 식별자를 붙이는 방식이다. 요청 ID, 계정, raw path, IP를 메트릭·Loki 인덱스 라벨로 쓰면 cardinality가 증가한다. 키·타입을 조정하기 전 대표 표본과 실패한 파서를 함께 테스트할 필요가 있다. [Tomcat 11 접근 포맷](https://tomcat.apache.org/tomcat-11.0-doc/config/valve.html) · [Spring Boot 구조화 로깅](https://docs.spring.io/spring-boot/4.1/reference/features/logging.html)

### G.2 노출 가능성과 실제 증거

| 위치 | 데이터와 조건 | 판정 및 개선 방향 |
| --- | --- | --- |
| 공통 런처 stdout와 `COMMON_REVIEW_READY` | 검수용 이메일이 상태 출력에 직접 포함된다. 인증 challenge·OTP·비밀 키는 상태 원문에서 제외하거나 런처 내부에서 처리한다. | 합성 검수 이메일 기록 **실제 확인**, 제품 일반 계정 이메일이 같은 로그에 찍힌 근거 없음. 운영 수집에서 런처 상태 원문 제외, 검수 이메일도 생략하는 후보. |
| HTTP 프록시 JSONL·구 Tomcat access | 프록시는 API raw path 유지, `/oauth2/`를 줄이고 쿼리·본문·쿠키·IP·전체 User-Agent는 기록하지 않는다. API path의 세션/루틴 등 식별자와 검수 UUID가 남을 수 있다. 검수 로그인 응답 상태는 메모리에 iOS/other·code·Retry-After만 남긴다. | raw API path 및 정적 해시 파일명 출력 **실제 확인**. 로그 레이블에 정규화 route 사용, 높은 엔트로피 식별자는 접근 제한된 검색 필드로 최소 유지. JSON 이스케이프와 errno 메시지 첫 행 160자 제한이 있으나 raw path에 대한 별도 길이·allowlist는 없다. |
| Spring Security 및 scoped advice | 서버 생성 ID, 표준 코드, 대부분 원문 없는 응답. 프레임워크·공급자·JDBC가 uncaught 예외, stack과 원인 메시지, 진단 DEBUG/TRACE 설정에서 URL, 데이터 및 시스템 정보를 출력할 가능성. | Request ID logger 테스트에서 표본 query·body·헤더·예외 내용 없음. 이 결과를 모든 framework logger에 적용할 수 없다. 허용 목록 기반 예외 클래스·SQLState 종류·안전한 프레임과 제한된 길이를 검증. |
| PostgreSQL | `log_min_error_statement=error`는 오류 SQL 조각을 남긴다. SQL 리터럴, 제약 실패 DETAIL, 입력값 등이 조건부로 포함될 수 있다. JDBC/DB의 SQL·bind trace 확장도 위험하다. | 과거 전용 DB `STATEMENT` 6건 **실제 확인**, 비밀값·개인 운동 원문 노출은 확인되지 않았다. 오류 statement/DETAIL 필요성과 권한·별도 보존을 판단하고 기본 마스킹에 의존하기 전에 표본으로 검증. |
| 인증/키/DB 연결 자료 및 운영 스크립트 | OTP, 세션 쿠키, CSRF 토큰, OAuth code/token 및 client secret, AES/HMAC, DB 비밀번호는 설정·환경·제어·폼·제공자 응답에 존재한다. CLI 일부는 Java 시작 구성 또는 예외, Docker exec 이벤트에는 작업 명령 메타데이터가 기록될 수 있다. | 응답 및 보고서에 원문을 포함하지 않았다. 현행 조사 표본에서 해당 비밀값의 로그 노출은 확인되지 않았다. 시작 인자·환경 덤프·일괄 stdout 수집을 피하고 종료 원인 진단에 필요한 allowlist만 수집. |
| 운동·사용자 자유 입력·파일 | 운동 세트/스냅샷·개인 기록·메모·루틴 파일은 API 및 IndexedDB에 있다. 정상 코드에 의한 본문 로깅은 발견하지 못했다. 파일 파싱·SQL·미래 원격 오류의 raw exception 또는 브라우저 replay로 노출 가능하다. | 원문 확인 없음. 본문, 입력 문자열, 파일, 전체 저장소, URL query, DOM·네트워크 replay를 진단 payload에서 제외할 필요가 있다. |
| 향후 Cloudflare/Caddy | 인증 배포안에서 헤더·쿼리·본문 로그 제한을 요구한다. Caddy는 민감한 일부 헤더를 기본 정제하지만 OAuth 쿼리, CSRF 커스텀 헤더, IP·User-Agent가 자동으로 모두 제거된다는 보장은 없다. | 운영 로그 **UNVERIFIED**. OAuth callback 쿼리 제거, 헤더 allowlist·IP 처리와 보존 확정, 검증된 프록시가 제공한 주소만 신뢰. CF-Ray는 엣지 검색 키로 보관 가능하며 Spring ID와 결합해 사용한다. Ray ID 자체의 전역 유일성은 보장되지 않는다. |

클라이언트 오류 이벤트를 수집한다면 앱이 보낸 code·version·route·식별자도 신뢰하지 않는다. 크기·빈도·스키마·허용 이벤트 검증, 개행 및 바이너리 처리, 제한된 수집 경로와 예산이 필요하다. 수집기가 받은 내용을 새 자유 형식 로그로 복제하면 정제 경계를 다시 넘는다. 조사에서 즉시 대응이 필요한 실제 운영 자격정보 노출을 확인하지 못했다. [RequestId 정제 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/http/RequestIdFilterTests.java#L182) · [운영 정제 규칙](../../../../overload-server/docs/engineering/auth-deployment.md) · [Caddy 로그 필터](https://caddyserver.com/docs/caddyfile/directives/log) · [Cloudflare Ray ID](https://developers.cloudflare.com/fundamentals/reference/cloudflare-ray-id/)

## H. 오류 UI 및 복구

문구는 대표 사용처의 현행 표현이다. 아래 UI의 공통 제약은 사용자에게 Request ID를 표시하지 않고, 실패한 브라우저 상태가 운영자에게 전송되지 않는다는 점이다. Spring이나 프록시에 도달한 요청은 B.2와 D.1의 조건으로만 연결된다.

| 오류·발생 위치 | 현재 표시·분류 | 재시도·기존 상태 및 운영 추적 |
| --- | --- | --- |
| 오프라인 · 인증 진입/운동 | 인증 연결 불가, 자격이 있으면 **오프라인 운동 이어가기**. 세션 정보를 읽지 못하면 로컬 운동 로딩 실패 안내 | 같은 계정·세대의 확인된 운동 범위. 접속 후 다시 확인·동기화, 로컬 기록 유지. 서버 도달 전엔 운영 기록 없음. |
| 서버 연결 실패 · 공통 transport | 인증은 “서버에 연결하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.” 조회는 “연결할 수 없어요. 다시 시도해 주세요.” | 뒤로 이동·새 재조회 시 기존 유효 화면/계정 유지. 저장/인증 요청 자동 반복을 보호. DNS·TLS·프록시 여부는 브라우저 결과만으로 판정 불가. |
| API 타임아웃/취소 · AuthApi/화면 | 지연/전송 취소가 `TIMEOUT`으로 합쳐질 수 있으며 네트워크와 같은 문구. 정상 화면 취소의 늦은 응답은 폐기한다. | 화면별 조회 재시도. 이전 완료 상태 유지. 구체적 연결 단계와 게이트웨이 종결을 앱에서 연결할 수 없다. |
| HTTP 500 · API | JSON이면 업무 코드 또는 `REQUEST_FAILED`, 인증은 “요청을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.” 일반 조회는 화면별 조회 실패 | 기존 데이터가 있으면 유지하고 재조회. 서버의 code WARN 또는 접근/dispatch만 있는 경우가 있다. |
| HTTP 502/503/504 · 프록시/의존성 | 502·504 빈/HTML은 `RESPONSE_INVALID`. 503 인증은 “인증 서비스를 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.” 운동은 연결/저장 불확실 경로 포함 | 조회 재시도, 쓰기는 원본·기존 상태 보호 또는 읽기 재확인. 프록시 502에 Spring ID가 없을 수 있다. |
| 인증 만료 · 세션/보안 | 세션 GET 401은 익명으로 확정, 작업 401은 “로그인이 만료되거나 세션이 변경됐습니다. 다시 로그인해 주세요.” | CSRF 제거, 재로그인·새 조회. 오래된 계정의 응답·편집 사용 제한. 정상적 만료 사건에 시스템 오류 stack 없음. |
| 권한 없음 · Security/도메인 | 조회 “이 정보를 볼 권한이 없어요.” CSRF는 별도 보안 확인 만료 안내. 영상·체험은 기능별 제한 | 자동 권한 승격이나 반복 없음. CSRF 회복 시 사용자 조작으로 재요청. backend 상태/코드에 한해 조건부 확인. |
| 요청 제한 · OTP/영상 | “요청 또는 입력 제한에 도달했습니다. 안내된 시간이 지난 뒤 다시 시도해 주세요.” OTP Retry-After를 반영 | 기존 입력과 소유 상태를 보호. 공통 OTP 검수는 동일 서버 제한을 반영할 수 있다. 429는 평상시 시스템 장애 기준에서 제외. |
| 데이터 충돌 · 운동/디로딩/계정 | “현재 운동 상태를 다시 확인해 주세요.” 계정·세대·정책·편집 변경에 기능별 안내 | 새 상태 읽기, 세대·편집 fencing, 초안 보호 및 명시 재시도. 고정 요청 보호 유지. 원인별 운영 기록 부족. |
| 파싱/DTO · API | 인증 “서버 응답을 확인할 수 없습니다. 인증 상태를 다시 확인해 주세요.” 화면별 일반 조회 실패 | 실패한 응답을 적용하지 않고 검증된 값 유지. 200의 서버 로그로 검증 단계·실패 필드 확인 불가. |
| 운동 저장 실패 · Local/Sync | “연결 또는 서버 저장 결과를 확인하지 못했습니다. 원래 기록을 보존했습니다.” 읽기 실패 안내와 구분 | 재조회 후 확인 또는 허용된 동일 요청 재전송. `SAVED`·ACK를 상태와 검증 근거에 맞춰 표시. 서버 커밋/응답 유실은 기존 상태로 일부 재구성 가능. |
| IndexedDB · 열기/용량/트랜잭션 | “이 기기의 저장 공간이 부족해 운동을 저장하지 못했어요.” 다른 탭·스키마·일반 읽기/저장 문제 분기 | 빈 공간·다른 탭·정보 재확인. 초안 유지, 로컬 고정 저장 실패 시 HTTP를 보내지 않는 경로 검증. 서버에서 원인을 확인할 수 없다. |
| 앱 초기 진입 · HTML/JS·부트 | Auth 초기 세션 오류 UI가 뜰 수 있다. JS가 실행되기 전 모듈 실패에는 앱 안내 없음 | Safari 새 문서 복구 경로·브라우저 재실행은 가능. 초기 단계 자동 진단과 사용자용 오류 식별자 없음. |
| React 렌더 오류 · 루트 | 제품 Error Boundary가 없어 전체 화면 또는 해당 경로가 끊길 수 있다 | 브라우저 콘솔과 수동 재진입 의존. 운동 안전 조건을 확인하는 오류 경계 재시도가 구현돼 있지 않다. |
| SW/업데이트 · 등록·설치·활성화 | “최신 앱 파일을 다운로드하거나 확인하지 못했어요.” / “다시 열린 앱의 버전을 확인하지 못했어요.” 다른 창은 닫기 안내 | 다시 확인·지금 업데이트. 필수/선택 구분, 미전송·다중 창·저장 검사, 활성화 뒤 새 앱 확인. 게이트웨이 파일 증거와 worker 내부 실패 연계가 없다. |

### H.1 화면별 경계

| 화면 | 살펴본 처리 |
| --- | --- |
| 로그인·계정·기기·설정 | `AuthApp`/`controller`/`AccountSettings`/`LoggedInDevices`는 서버 재확인과 인증·기기 보호를 적용한다. 휴식·제조사·루틴 파일·초기화·탈퇴는 화면별 상태·Toast와 확정 검증을 둔다. 보조 CSRF 재발급·기기 정보 보완 등의 catch는 기능 계속 또는 보호 종료를 선택하며 진단을 남기지 않는다. |
| 홈·루틴·검색 | `HomePanel`, `WorkoutWorkspace`, `RoutineDetail`, `ExerciseSearch`, `CardioSearch`는 준비된 데이터와 선택을 함께 적용한다. 읽기 실패와 빈 목록을 구분하는 경로, 이전 화면·검색 상태 유지/재시도가 있다. 최신 문서 규칙과 WORK 05 회귀 사용처에서 확인했다. |
| 기록·통계 | `RecordFeed`, `RecordSearch`, `ActivityTrendPanel`, `GrowthPanel`, `MuscleAnalysis`에서 검증 가능한 이전 기간·페이지·스크롤을 유지하는 경로가 있다. 조회 실패와 실제 무기록을 가르지만 앱이 받은 잘못된 DTO 및 갱신 실패를 운영에 알리지 않는다. |
| 운동 진행·저장·종료 | `OfflineResume`, local controller/sync, closed-controller가 보호 및 재확인한다. 읽기 예외를 null로 좁히는 보조 복구의 관측 한계와 정상적인 동일 ACK 보호는 각각 E.2를 적용한다. |
| 디로딩 | `DeloadDetail`, `DeloadAnalysisSettings`, `useDeloadControls`, `DeloadLifecycle`은 후보·미리보기·쓰기 중 기존 값 및 충돌 복구를 갖춘다. notice/일부 설정 조회 실패는 화면·다음 요청 상태에만 남는다. |
| 업데이트·초기 앱 | `AppUpdateBoundary`, `PwaStatus`, `main.tsx`에서 앱 실행 후의 버전 실패 조치와 실행 전 자산·렌더 오류의 공백이 드러난다. |

[인증 메시지](../../../src/features/auth/controller.ts#L48) · [공통 조회 메시지](../../../src/app/read-deadline.ts) · [동기화 상태](../../../src/features/workout-local/sync.ts#L108) · [업데이트 UI](../../../src/pwa/AppUpdateBoundary.tsx) · [WORK 05 화면 전환](WORK05-PHASE-A-SCREEN-TRANSITIONS.md) · [UI/UX](../../product/ui-ux.md) · [결정 이력](../../product/Overload_UI_Decision_Log_v0.9.md) · [시각 규격](../../product/Overload_UI_Visual_Theme_Spec_v0.9.md)

## I. 발견 사항 및 우선순위

| ID · 상태 · 영향 · 규모 | 위치 및 근거 | 후속 방향, 검증 및 영향 |
| --- | --- | --- |
| OBS-01 · PARTIAL · HIGH · MEDIUM | [런처](../../../scripts/common-review.mjs#L375), [TLS 종료](../../../scripts/catalog-review-tls.mjs#L52), C절. 최근 Docker exit 0은 남고 이전 Spring/Node의 실행 ID·signal·exit·명령 주체는 보존되지 않았다. | 실행 시작·ready·stop 요청·exit/signal·recovery를 영속 기록. 격리 종료·강제 종료·부모 이탈·재시작에서 이전 evidence 확인. 검수 프로세스와 배포 수명에 영향, 제품 API 변화 불필요. |
| OBS-02 · PARTIAL · HIGH · MEDIUM | [공통 Spring WARN](../../../../overload-server/src/test/java/com/overload/testfixture/CommonReviewEnvironment.java#L115), [Request ID 응답](../../../../overload-server/src/main/java/com/overload/overload_server/http/RequestIdFilter.java#L35). 헤더와 프록시 상관관계는 있으며 공통 dispatch stdout에서 INFO가 빠진다. | 필요한 요청 종결 이벤트, 정규화 route와 상태/완료 경계, async·ERROR·Security·Servlet 전 거절의 계층별 책임 정의. 정상/오류/HEAD·취소에서 중복과 MDC 누출 검증. 기존 응답/헤더 의미 유지. |
| OBS-03 · PARTIAL · HIGH · MEDIUM | [읽기 예외](../../../../overload-server/src/main/java/com/overload/overload_server/workout/WorkoutReadErrors.java#L57), [세션 예외](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSessionErrors.java#L30), D.2. 500/503 code 또는 type만 기록한다. | 실제 시스템 오류에서 안전한 원인 종류·핵심 프레임·요청 ID와 작업 단계를 한 번 기록. 실제 DB 단절·rollback·locked conflict·일반 400/409 확인. 기존 HTTP·트랜잭션 보호 유지. |
| OBS-04 · PARTIAL · HIGH · MEDIUM | [공통 전달의 502](../../../scripts/common-review.mjs#L348), [TLS 리셋](../../../scripts/catalog-review-tls.mjs#L35). 공통은 연결/응답/제어 단계가 하나의 502이고 LAN connect/body 상한이 분리돼 있지 않다. | 기존 계층에서 단계별 실패·취소 표준화, timeout budget 정합성 확인. 연결 거부, 느린 headers/body, downstream abort, 응답 완료 여부를 격리 검증. 프록시 상태 매핑 변경은 기존 UI 계약과 검토. |
| OBS-05 · PARTIAL · HIGH · MEDIUM | [AuthApi](../../../src/features/auth/api.ts#L192), [운동 DTO](../../../src/features/workout-online/api.ts#L76). 파싱 선행 및 상위 취소 합성으로 오류 ID·원인이 소실된다. | HTTP status+헤더를 파싱 결과와 함께 유지하고 network/timeout/cancel, protocol/DTO를 단계별 분류. JSON 오류·빈 502·HTML 504·200 잘못된 DTO와 abort 회귀. 서버 응답 계약 변화 불필요. |
| OBS-06 · MISSING · HIGH · MEDIUM | [진입](../../../src/main.tsx), [SW](../../../src/pwa/worker.js), E절. 제품 렌더/초기화 원격 로그와 fallback이 없고 버전 오류의 상세 단계가 남지 않는다. | 진입·렌더·worker의 소수 이벤트와 수집 불능 시 보존 가능한 지원 정보 검토. JS 미실행·stale HTML·깨진 asset·Cache Storage·다중 창·오프라인에서 확인. 운동 미전송·탭 보호 유지, 원격 전송은 별도 계약 검토. |
| OBS-07 · PARTIAL · HIGH · MEDIUM | [OTP 예외 변환](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/EmailOtpErrors.java#L24), [Google 처리](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleOidcSecurity.java#L115). DB·메일·제공자 장애와 일반 실패를 302/503만으로 구분하기 어렵다. | 인증 성공/실패의 필요한 단계·provider 처리 범주·저장 실패를 정제 기록. mail stub/Google stub·DB 및 429, privacy 검증. 로그인·세션과 OTP 계약에 영향 최소. |
| OBS-08 · PARTIAL · MEDIUM · MEDIUM | [동기화](../../../src/features/workout-local/sync.ts), [IndexedDB](../../../src/features/workout-online/storage.ts), E.2. 앱은 저장과 읽기 확인의 상태를 구별하나 운영 이벤트가 없다. | START/SNAPSHOT/FINISH에서 로컬 확정, 전송, 응답 모름, 재조회, 복구 완료 및 고신호 fence 거절만 수집. ACK 유실·quota·세대/편집권 충돌에서 데이터 보호 및 원문 제외 확인. 현재 멱등성과 저장 구조 영향 금지. |
| OBS-09 · INCONSISTENT · MEDIUM · SMALL | [전용 접근·보존 기준](../../../../overload-server/docs/engineering/local-postgresql.md), [프록시 trace](../../../scripts/catalog-review-trace.ts), F.2/G.1. 약 2×2 MiB는 양쪽에 적용되나 전용 Spring 3일·20 MB를 현행 공통에 적용할 근거가 없다. duration과 ID 의미가 계층마다 다르다. | 환경별 로그·측정 단위·정리 정책 정정, 크기/기간·재시작·압축·권한 시험. 앱 계약 영향 없음. |
| OBS-10 · PARTIAL · MEDIUM · MEDIUM | [프록시 원시 경로](../../../scripts/catalog-review-trace.ts), [검수 이메일 출력](../../../scripts/common-review.mjs#L144), G.2. 합성 이메일, raw API ID, 과거 SQL statement가 실제 기록됐다. 운영 비밀값 노출은 미확인. | 출력·저장·수집 각 단계의 데이터 허용 목록 및 로그 변조 방지. fake credentials·SQL DETAIL·query·UUID를 사용하는 격리 로그 정제 검사. 실제 개인 정보 원문 없이 검증. 응답 API 영향 없음. |
| OBS-11 · PARTIAL · MEDIUM · MEDIUM | [Health](../../../../overload-server/src/main/java/com/overload/overload_server/health/HealthController.java), F.3. 공개 HTTP liveness 구현과 실행 중 내부 readiness/DB pool·OS 지표 공백. | liveness·외부 probe·내부 readiness 경계를 승인 후 검증. DB 실패·풀 고갈·로그 저장량 테스트. 현재 Health 응답 유지. |
| OBS-12 · DOCUMENT_ONLY · MEDIUM · MEDIUM | [운영 경로](../../../../overload-server/docs/engineering/auth-deployment.md), B.3/G.2. Caddy·Cloudflare 신뢰 및 정제 계획, 실제 운영 설정·상관관계·수집 계정, 정적 asset 배포 미확인. | 배포 전에 샘플로 전달 ID 및 클라이언트 IP 신뢰, Caddy 에러/접근, 인증서와 asset smoke 검증. 설정 결정은 별도 승인 범위. |
| OBS-13 · PARTIAL · MEDIUM · SMALL | [정리 작업](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/TemporaryAuthCleanupJob.java), [운동 만료](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutExpiryJob.java), D.2. 작업 성공·롤백·재시도를 일관되게 연결할 수 없다. | 주기 작업 마지막 성공·실패, 회차·처리량과 보존 확인. 반복 WARN에 제한을 두고 격리에서 실패 후 다음 회차 검증. 실제 보존 및 동작 기한 유지. |
| OBS-14 · UNVERIFIED · MEDIUM · MEDIUM | C절의 과거 컨테이너 exit 255와 누락된 종료 로그, 과거 사용자 신고. 시간상 인접 이력만 존재하고 동일 사건을 연결할 자료가 없다. | Phase C에서 별도 실행으로 crash·강제 종료·host sleep/재개 등 증거 경로 검증. 과거 원인 확정은 추가 증거 확보 시에만 수행. |
| OBS-15 · INCONSISTENT · LOW · SMALL | [검수 환경 안내](../../../../overload-server/docs/engineering/test-environment.md), [WORK 09 마감](WORK09-CLOSEOUT.md), B.1. 공통 4175 설명의 V62는 과거 전환 값이며 현행 공개 조회와 DB는 v0.9.0/V74였다. 이전 전용 15184는 정지 상태다. | 실행 시점의 문서와 현재 리스너를 동일 표에 표기. 루프백/HTTPS·버전·Flyway 집계 재확인. 제품 변경 없이 문서 범위 정리. |
| OBS-16 · IMPLEMENTED · LOW · SMALL | [Request ID 테스트](../../../../overload-server/src/test/java/com/overload/testfixture/RequestIdHttpTests.java), [정적 로그](../../../scripts/catalog-review-trace.ts), B.2. 런타임에서 두 프록시 ID와 Spring ID가 일치했고 셸 34개 해시가 각 출처에서 맞았다. | 이 추적과 정적 확인을 보존하며 OBS-02/05에 확장. 공개 smoke의 ID·정적 해시 및 기존 오류 계약 회귀. 제품 API 변화 불필요. |

여기서 HIGH는 재현된 중단 또는 출시 시 원인 추적 공백의 영향이다. 과거 원인을 확인하지 못했다는 이유로 추정에 위험 등급을 올리지 않았다. 실제 운영 비밀 노출이나 중대한 데이터 손상으로 분류할 CRITICAL 근거는 현재 표본에 없다.

### I.1 시나리오별 현행 추적

| 시나리오 | 판정과 근거 |
| --- | --- |
| 서버 연결 실패 | **부분 추적 가능**. 현재 PID·직접 Health·프록시 거부를 확인할 수 있다. 과거 4175 이후 구간과 Spring exit는 증거가 부족하다. |
| HTTP 500 | **부분 추적 가능**. 응답 UUID 및 프록시 상태, 일부 WARN이 남는다. 공통 INFO 억제 및 원인이 없는 advice로 정확한 예외가 사라질 수 있다. |
| DB 중단 | **부분 추적 가능**. 컨테이너 실행/종료·PG stderr·503 매핑은 있다. Hikari pool의 고갈 및 커넥션 원인 전이가 없다. |
| JVM 비정상 종료 | **확인 불가**. crash 파일, 프로세스 종료 코드와 signal의 영속 증거가 이 표본에 없다. fixture stderr가 남는 유형은 일부 확인 가능하다. |
| Docker 재시작 | **부분 추적 가능**. 최근 컨테이너 stop/start·signal·exit·직전 stderr 추적 가능. 이벤트 보존 종료 이후 행위자·과거 원인은 모른다. |
| 운동 저장 실패 | **부분 추적 가능**. 로컬 상태, 응답 코드 및 서버 detail로 재확인 가능. 오류 식별자와 서버 단계를 묶는 운영 경로가 없다. |
| 응답 유실 | **부분 추적 가능**. 동일 START/FINISH·snapshot 및 readback으로 제품 내부 확인 가능. 일반 운영 로그가 DB 커밋 여부 또는 브라우저 ACK를 나타내지 않는다. |
| 로그인 실패 | **부분 추적 가능**. 인증 거절·요청 제한과 일부 이용 불가 코드는 남는다. 메일·Google·DB가 같은 응답으로 변환되는 구간이 있다. |
| HTTP 200 DTO 오류 | **추적 불가**. 현재 운영 증거만으로 실패 지점을 확인할 수 없다. 과거 전용 건은 현장에서 데이터와 앱 검증을 직접 비교해 찾았다. |
| PWA 업데이트 실패 | **부분 추적 가능**. 정적 경로·캐시·버전·해시를 조회할 수 있다. 브라우저 worker의 설치/활성·캐시/검증 단계는 원격에서 볼 수 없다. |
| 사용자 빈 화면 | **추적 불가**. HTTP 파일 제공 여부까지만 확인되고 렌더·부트스트랩 오류나 로드 실행 여부는 원격 로그가 없다. |
| 서버 재시작 후 조사 | **부분 추적 가능**. Docker/OS와 회전 파일이 일정 기간 남는다. Spring·Node 종료/시작 증거를 모든 재시작에 연결할 수 없다. |

### I.2 기존 테스트와 증거 수준

아래는 테스트 소스와 기존 기록을 확인한 결과다. 이번 조사에서 테스트를 실행하지 않았다.

| 범위 | 실제 assertion / 기존 근거 | 검증 공백 |
| --- | --- | --- |
| Request ID·MDC·로그 정제 | [RequestIdFilterTests](../../../../overload-server/src/test/java/com/overload/overload_server/http/RequestIdFilterTests.java)는 위조 헤더 무시, 순차·동시 MDC, 예외 시 복원, ERROR/nested 동일 ID, reset/commit, appender 행과 민감 입력의 미포함을 직접 검사한다. [RequestIdHttpTests](../../../../overload-server/src/test/java/com/overload/testfixture/RequestIdHttpTests.java)는 실제 Servlet·Security·OAuth 실패 302·ControllerAdvice·응답 reset/commit의 ID 및 dispatch를 검사한다. | 현행 공통 WARN 지속 파일, 4176→4175→Spring→PWA 오류 단일 사건, 벤더·DB·프록시의 전체 정제성은 검사 범위 밖이다. |
| API 오류·인증·한도·DB 및 트랜잭션 | Health GET/POST, 이메일 OTP 및 Security 계약, `WorkoutReadIntegrationTests`의 실제 SQL 매핑 500·연결 유실 503/회복과 응답 SQL 미노출, `WorkoutSessionIntegrationTests`의 멱등성·편집권·소유권·세대·롤백 보존. | 오류 본문·데이터 보호의 검증이다. 시스템 예외가 필요한 수준과 request ID로 파일에 남는지의 독립 assertion은 대부분 없다. |
| 프록시 실패 | [v22-pwa-proxy](../../../tests/v22-pwa-proxy.test.mjs)의 전송 전/업스트림 ACK 후 오류 시나리오, [home-review-access](../../../tests/home-review-access.test.mjs)의 제어 접근·OTP 제한, 이전 전용의 실제 격리 502 JSONL 표본. | 테스트 fault proxy와 현재 공통 전달은 다른 경로다. 공통 Spring timeout·TLS 실패·upstream cancel, 로그 회전 또는 cross-layer origin 분류 검증을 찾지 못했다. |
| PWA 요청·깨진 데이터·취소 | [auth](../../../tests/auth.test.mjs)의 401/429, timeout 헤더/본문, 응답 shape 및 오류와 재확인. [settings-reload](../../../tests/settings-reload.test.mjs)와 [WORK 05](WORK05-PHASE-A-SCREEN-TRANSITIONS.md)의 기존 화면 유지·늦은 요청 폐기. | UI 및 기능 계약 검증. Request ID가 브라우저의 오류 객체/원격 증거까지 남는지 검증 없음. |
| IndexedDB·동기화 보호 | [workout-local](../../../tests/workout-local.test.mjs), [workout-sync](../../../tests/workout-sync.test.mjs), [workout-finish](../../../tests/workout-finish.test.mjs), [pwa-offline](../../../tests/pwa-offline.test.mjs)의 로컬 write 실패, 확정본·ACK 보존, 동시 요청·오프라인/복원·로그아웃 보호. | 원인과 로그 생성·민감정보 비노출·공통 DB와의 사건 연결은 별도 검증이 필요하다. |
| 초기 진입·PWA 업데이트 | [pwa-version](../../../tests/pwa-version.test.mjs), [pwa-offline](../../../tests/pwa-offline.test.mjs), [settings-reload](../../../tests/settings-reload.test.mjs)의 버전 정책, worker 다운로드/호환성/자산 검증, 기존 경로 복구. WORK 04의 Safari 원인 미확정, WORK 09의 최신 번들 실제 설치형 v0.9.0 재검증 미수행 기록. | JS 실행 전 실패, React 렌더 fault, 운영 기록 생성, 재시작 후 사건 복원 검증 없음. |

[WORK 07 검증 정책](WORK07-TEST-OPTIMIZATION.md) · [WORK 08 세션·격리 검증](WORK08-PHASE-A-SESSION-AUDIT.md)

## J. 개선안 비교

### J.1 규모와 권고

| 안 | 제공 범위 | 비용과 한계 |
| --- | --- | --- |
| 안 1 · 기존 로그 정비 | 기존 SLF4J/Logback, 프록시·Docker 파일의 수준/정제/보존 조정, 현재 요청 ID, 누락된 핵심 예외 및 단순 운영 기록 | SMALL~MEDIUM. 추가 인프라와 운영 메모리·디스크 부담이 가장 작다. Spring 오류의 일부 공백을 빨리 줄일 수 있다. 앱 시작·DTO·worker의 원격 실패와 종료 이력 전체 연결이 남는다. |
| 안 2 · 공통 구조화 로그 및 장애 추적 | 안 1의 내용과 로그 이벤트·단위·상관관계 정의, 프로세스 종료/기동 기록, 최소 내부 상태 확인, 제한된 PWA 진단과 수집 안전성 | MEDIUM. 추가 소프트웨어 없이 Spring JSON과 검수 JSONL에서 기본 경로를 준비할 수 있다. 브라우저 진단 전송 방식을 선택하면 저장·접근·보존·운영 프로토콜이 필요하다. 표준 출력·파일에 종료 원인과 사건을 남기는 것이 우선이다. **권고안**. |
| 안 3 · 통합 로그·메트릭·알림 | 안 2의 내용과 중앙 로그·Prometheus 계열 지표·대시보드·알림·전문 Frontend 추적 및 필요 시 분산 추적 | LARGE. 장기간 검색·경보·다계층 시간 정렬에 강하다. 추가 CPU/메모리·디스크·업그레이드·권한 및 관측 시스템 장애 복구 부담이 있다. 순환·접근제어·샘플링·장애 시나리오 검증 후 배포 단계에서 검토한다. |

안 2를 권고한다. 현재 원인 추적을 막는 지점은 프로세스 종료 근거, Spring 예외와 응답 ID, 앱 검증 실패의 연결이다. 수집 플랫폼이 이를 자동으로 복원할 수 없다. Phase B에서 이벤트와 수명주기 근거를 먼저 준비하면 이후 수집기를 붙여도 같은 계약과 정제 기준을 사용할 수 있다.

### J.2 브라우저 오류 수집 대안

| 대안 | 추적 범위·장애 내성 | 운용·개인정보·비용 |
| --- | --- | --- |
| A · 사용자가 제출하는 진단 | UX가 허용할 경우 실패 시각·화면/단계·버전/릴리스·허용된 Request ID를 복사한다. 연결 장애에도 화면이 살아 있으면 확인 가능. 앱 초기 진입과 빈 화면, 사용자 신고가 없는 사건은 제한적이다. | 구현·자원·보존 부담이 낮다. 복사할 상세에서 내부 stack, 운동 원문 및 URL query를 제외한다. 자동 재연결·전송/중복 집계 없음. 기본적인 배포/worker 정보 메타데이터가 필요하다. |
| B · 최소 자체 수집 | 허용된 초기화·렌더·DTO·저장·업데이트 단계를 짧게 보관·전송. 별도 bootstrap의 가능성을 검토할 수 있다. 같은 Backend가 다운되면 해당 수집 API도 중단되므로 TTL/개수/바이트 한도의 소형 큐에서 재연결 시 일부만 전달한다. | MEDIUM. 수집 실패는 앱 동작에 영향을 주지 않고 재귀 신고 방지·제한된 backoff·배치·중복 제거·샘플링이 필요하다. 작업용 IndexedDB와 진단 보존 생명주기를 분리하고 저장 quota 초과에서 진단을 폐기한다. 필요한 Source Map은 릴리스와 맞춰 비공개로 보존. |
| C · 외부 또는 자체 호스팅 추적 | 브라우저 릴리스 그룹화·source-map 역해석·집계·오류 추세에 강하다. 외부 수집이 Backend 장애 시에도 가능할 수 있으며 오프라인 전달은 SDK와 정책 검증이 필요하다. 스크립트 자체가 시작하지 않는 경우에는 별도 공개 asset probe 등이 필요하다. | 외부 처리 위치·약정·비용 또는 자체 호스팅 부담, SDK 번들·CPU·네트워크·queue 비용. 네트워크/DOM replay·breadcrumb의 개인정보와 provider 제한을 검토한다. source map 접근과 삭제, 사용자 전송 정책, 장애 중 회로 차단을 검증한다. |

Phase B의 후보는 B의 안전한 schema 및 필요한 최소 이벤트와 A의 사용자 제공 방식을 먼저 정의하는 것이다. 전송·보존 여부와 외부 서비스 채택은 별도 결정이다. 미전송 운동 큐는 필수 제품 데이터다. 진단 큐의 한도·TTL·삭제는 별개이며 IndexedDB 저장·전송의 성공/실패가 운동 상태에 영향을 주어서는 안 된다. 운영 서버에서 수집이 멈추더라도 로그 배출과 사용자 요청이 서로 기다리는 구성은 피한다.

### J.3 서버 및 운영 도구 선택

| 후보 | 현행 호환성 및 개인 운영 규모 판단 |
| --- | --- |
| SLF4J/Logback, Spring Boot 4.1 JSON | 기존 classpath로 콘솔/파일 구조화 포맷과 회전을 구성할 수 있다. 낮은 추가 인프라 비용. 다중 행 stack 제한과 정보 필터를 표본으로 검증해야 한다. [Spring Boot 로그 기능](https://docs.spring.io/spring-boot/4.1/reference/features/logging.html) |
| Caddy 접근·런타임/TLS, Docker stdout·local, PG stderr | 기존 계획과 로컬 스택에 맞는다. Caddy는 access/runtime과 upstream 및 TLS 오류를 구분할 수 있다. 요청 상태·지연·응답 Spring ID와 필요 시 검증된 CF-Ray를 기록하고 캐시·외부 오류와 연결한다. PostgreSQL log driver/회전을 사용하며 SQL 상세는 정제한다. 접근 설정 및 포화 방지의 검증이 필요하다. [Caddy access](https://caddyserver.com/docs/caddyfile/directives/log) · [Caddy upstream](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) · [Docker 드라이버](https://docs.docker.com/engine/logging/configure/) |
| 외부 가용성 확인 | 작은 운영 부담으로 Cloudflare부터 정적 asset/Health까지 외부 다운을 감지할 수 있다. DB·풀·브라우저 실행에는 별도의 내부 또는 사용자 신호가 필요하다. 계정 없이 TLS·Health·release를 확인하는 경로로 제한할 수 있다. |
| Actuator/Micrometer·Prometheus | 현재 미도입 범위가 있으므로 Phase B에서 필요 지표를 먼저 정해야 한다. HTTP·JVM·pool·작업 지표에 적합하며 exporter/scrape·보존·인증·low-cardinality route가 필요하다. 히스토그램·태그·간격에 따라 비용이 달라진다. [Actuator 지표](https://docs.spring.io/spring-boot/4.1/reference/actuator/metrics.html) |
| Alloy 또는 동급 collector, Loki/검색 저장소 | Docker/stdout과 제한된 파일 수집에 적합. collector 접근 권한과 로그 재읽기/회전/백프레셔·전송 오류, Loki index·저장 상한·TTL이 추가된다. 단일 서버에서 원격 저장 및 복구 경로의 복잡성과 장기 검색 가치를 비교한다. [Alloy Docker source](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.docker/) · [Loki 수집 오류](https://grafana.com/docs/loki/latest/operations/troubleshooting/troubleshoot-ingest/) |
| Grafana·알림 및 전문 브라우저 추적 | 이미 수집되는 최소 지표가 생긴 후 분석 비용을 줄인다. 운영자 권한, 장애 알림 노이즈, heartbeat 및 모니터링 자체의 복구를 관리한다. 현재 규모에서 분산 trace의 별도 비용을 정당화할 다수 서비스 실행 증거는 없다. |

**V1 출시 전 필수 후보**는 OBS-01~08의 핵심 사건 경로, 정제·보존·권한과 외부에서 HTTP·버전 가용성 확인, 내부 DB 실패 경계를 실제 배포 형태에서 검증하는 것이다. 운영 설치 시점에는 Caddy/Cloudflare의 필터와 인증서·정적 자산 제공, 백업·디스크 상한과 관리 권한, 필요한 수집/경보를 확정한다. 높아진 양과 운영 복잡도가 확인되면 중앙 검색·대시보드·전문 오류 추적의 단계적 도입을 재검토한다. 이번에는 설치·계정 생성·전송을 하지 않았다.

## K. 후속 작업 계획

1. **Phase B · 로그 표준 및 개선안 확정 후 구현.** OBS-01~05·07·09·10의 최소 범위를 먼저 승인한다. startup/run/stop/exit와 두 요청 ID의 경계, 안전한 오류 종류, 보존·cleanup·권한을 정한다. 고신호 PWA 이벤트와 수집 대안, 5xx/timeout 및 취소의 기록 수준을 확정하고 기존 Health의 용도와 내부 readiness의 비용을 분리한다.
2. **Phase C · 격리 추적 검증.** 별도 프로세스·포트·일회용 데이터로 정상 stop, 강제 종료, 부모 이탈, 포트 충돌, JVM/로그 쓰기 실패, DB connect/pool/lock/rollback, 502/503/504·headers/body 타임아웃, 리셋·취소, 저장 후 ACK 유실, 잘못된 DTO, 정적 해시·worker·초기 렌더를 재현한다. 각 사건에서 실제 예외·식별자·정제·보존 및 같은 사용자 데이터의 보호를 검증한다. 공통 검수의 기존 계정·프로세스에는 장애를 주입하지 않는다.
3. **Phase D · 사용자 오류 UI 및 복구.** 단절·불확실 저장·권한/세대·받은 응답 검증·PWA 부트와 업데이트를 실제 복구 방법에 맞게 구분한다. 상위 조회 취소를 일반 장애로 표시하지 않고, 미확인 쓰기를 재확인하며 확인된 화면을 유지한다. 앱 모듈 미실행·렌더 실패와 worker 등록 실패는 각각 보이는 경계와 안전한 복구로 검증한다.
4. **WORK 12 연계 후보.** 사용자가 선택해 복사하거나 제출할 수 있는 시각·버전/릴리스·허용된 분류 및 진단 ID를 제공하는 방향을 검토한다. 민감한 ID·경로·전체 stack·사용자 기록은 제출물에서 배제한다. 제출과 진단 연결 시 접근 권한·보존·삭제를 제품 정책으로 결정한다. WORK 10·12의 구현은 별도 범위다.

## L. 조사 범위 및 한계

- **대상.** `overload-pwa`와 `overload-server` 두 저장소. 루트 AGENTS.md의 SHA-256 일치 확인. 프런트 작업 트리의 v0.9.0 및 각 릴리스 이력, 서버 HEAD와 작업 트리, 백엔드 전체 logger 호출·catch·advice·filter·scheduler, 프런트 주요 catch·transport·IndexedDB·동기화·worker/초기화와 테스트 소스, 실행 스크립트 및 배포 문서·API·ERD를 확인했다. WORK 04·05·07·08·09 자료는 당시 정책·검증 근거로 사용했다. [프런트 현황](../frontend.md#87-v09-적용-범위와-구현-상태) · [백엔드 현황](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황) · [검수 환경](../../../../overload-server/docs/engineering/test-environment.md)
- **읽기 전용 명령.** 양쪽 `git status --short --branch`, `git log`, `git ls-files`, `git check-ignore`, `rg`, `Get-Content`, `Get-ChildItem`, `Get-FileHash`, `netstat -ano -p tcp`, `Get-Process`, 제한된 필드만 남긴 `Get-CimInstance`, `Get-WinEvent`, `node --version` 및 설치 Vite metadata, `docker version/compose version/info/ps/inspect/events/logs`의 해당 환경 필터, PostgreSQL `BEGIN READ ONLY`의 `pg_settings` 및 Flyway 성공 집계, `curl.exe`와 Node HTTP/HTTPS 공개 조회 및 SHA-256. 로컬 로그에서는 사건·시간·오류 유형·크기를 추출해 보고서에 필요한 정보만 남겼다.
- **조사 중 예외.** 기본 샌드박스에서는 Windows CIM/이벤트와 Docker named pipe 읽기가 거부돼 읽기 전용 승인을 적용해 확인했다. DB 첫 조회의 역할명이 실제 이름과 달라 12-13 03:07:02에 조사 자체의 FATAL 1건을 남겼다. 실제 검수 역할 및 DB로 읽기 전용 재확인했고 해당 FATAL은 과거 장애 집계에서 제외했다. Schannel의 로컬 CA 폐기 조회 오류는 보존 CA를 사용하는 Node 검증으로 확인했다. 공개 조회는 정상적인 접근 로그를 추가했다.
- **증거 시간 및 한계.** 공통 JSONL 초기 표본 12-12 03:46~12-13 03:08와 이후 공개 조회, TLS 12-07 16:17부터, 전용 Spring 12-07~11, 공통 PostgreSQL 12-11~13, Windows 필터 최근 14일. 로그 회전·정지 및 장기간 사용자 신고의 원시 시각/기기 증거 부재 때문에 모든 장애의 원인과 재발 빈도를 계산할 수 없다. 전체 OS 감사·WSL 커널, Windows 실효 로그 ACL, 운영 호스트/Cloudflare/Caddy, 실기기, 증거 없는 과거 장애는 미확인이다.
- **검증 경계.** 기존 테스트 소스 및 완료 기록을 읽었다. 전체 회귀·새 빌드·인증/운동 쓰기·장애 주입·실기기·공급자 통신을 실행하지 않았다. 패키지·수집기 설치, 설정 변화, DB migration·사용자 데이터·인증 세션 수정, 기존 로그 삭제, 프로세스 시작·재시작·중지를 하지 않았다. V0.9.0 유지. 유일한 제품 저장소 변경은 이 보고서다. 승인된 읽기 조회는 시스템 상태 변경을 요청하는 명령을 포함하지 않았다.
- **조사 시간.** 12-13 03:03부터 03:36 무렵까지 약 33분(KST). 공개 조회와 증거 집계의 시간은 각 표에 따로 표시했다.
- **Git.** 착수 시 PWA `main` HEAD `9ebcf8a`는 원격보다 1커밋 앞서고 기존 수정 18개·삭제 2개·미추적 WORK 09 마감 보고서가 있었다. 조사 중 해당 21개 파일이 이 조사 외부에서 `21c6084`로 커밋된 것을 종료 점검에서 확인했다. 최종 PWA는 원격보다 2커밋 앞서고 이 미추적 보고서만 있다. 서버 `main` HEAD `298f751`는 원격보다 2커밋 앞서고 전후 작업 트리가 깨끗하다. 이 조사에서 stage·commit·push를 실행하지 않았다.
- **상태.** WORK 11 Phase A 조사 보고서 작성 완료. Phase B 범위와 우선순위에 대한 사용자 검토 대기.
