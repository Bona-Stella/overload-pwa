# OVERLOAD WORK 14 Phase A · 로그인 세션과 중단된 운동 조사

**2026-12-14 KST · 조사 완료 · Phase B 범위와 정책 승인 대기**

현재 기기를 제외한 로그아웃은 이미 **설정 → 내 계정 → 로그인된 기기 관리**와 서버의 `OTHERS` API에 있다. 운동 상태 확인도 기존 조회와 복구 경로로 제공할 수 있다. 서버는 **어느 기기에 편집권이 있는지**와 **어디까지 저장됐는지** 확인할 수 있다. 그 기기가 지금 실제로 운동 중인지, 앱이 종료됐는지, 로컬에 미전송 데이터가 남았는지는 원격에서 확정할 수 없다. Phase B는 두 절차를 설정에서 연결하고 기존 API를 재사용하는 **A안**을 권장한다. [PWA 로그인 기기 계약](../authentication.md#로그인-기기와-미전송-보호) · [인증 API](../../../../overload-server/docs/api/authentication.md#세션기기) · [운동 세션 API](../../../../overload-server/docs/api/workout-sessions.md)

## 1. 조사 기준과 실제 환경

| 항목 | 직접 확인한 상태 |
| --- | --- |
| Git | PWA `8ab682b` 및 패키지 `0.9.8`, Backend `1ea8129`. 작업 시작 시 양쪽 작업 트리와 인덱스에 기존 변경이 없었다. |
| [공통 PC 4175](http://127.0.0.1:4175/) | 공개 Spring Health `UP`, 앱과 Worker `0.9.8`, 최신 `0.9.8`, 최소 지원 `0.4.1`, 릴리스 `f6b153256e043427b3833829`. |
| [LAN HTTPS 4176](https://192.168.0.3:4176/) | 기존 검수 CA로 HTTPS를 검증했다. Health, 최신·최소 지원, 앱과 Worker 버전, 릴리스 ID가 PC와 같다. |
| 실행 Backend | `0.0.1-SNAPSHOT`, 빌드 지문 `b1bdc75724fdb7424c2d817d1f95ba8cd11116efb9d9b3e5dbb2296672936db3`, 직접 Health `UP`. 검수 실행 클래스패스에서 Boot 4.1.3, Security 7.1.3, Session JDBC 4.1.2를 확인했다. 보안 문서 서두의 4.1.2/7.1.2/4.1.1은 이전 기준이다. [빌드 설정](../../../../overload-server/build.gradle) · [보안 문서](../../../../overload-server/docs/engineering/security-session.md) |
| 실행 DB | 기존 공통 검수 PostgreSQL 컨테이너·클러스터를 식별했다. PostgreSQL **18.6**, `flyway_schema_history` 성공 **75건**, 최신 **V75**를 읽기 전용 트랜잭션으로 확인했다. [공통 환경](../../../../overload-server/docs/engineering/test-environment.md#공통-4175) |

공통 환경의 HTTP 점검은 공개 Health·버전·릴리스·Worker GET으로 제한했다. 보호 API를 호출하면 인증 활동 시각이 갱신될 수 있고, 운동 ACTIVE·상세 조회는 기한이 지난 운동을 마감할 수 있다. 세션이나 운동 원본을 조사 목적으로 읽어 출력하지 않았으며 상태 변경 API, 재시작, 배포, 빌드 및 테스트 실행도 하지 않았다. 아래 통합 테스트는 소스와 기존 실행 기록을 근거로 인용한다. [인증 활동 갱신](../../../../overload-server/src/main/java/com/overload/overload_server/security/AuthDeviceSessions.java#L59) · [운동 조회 시 만료 처리](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSessionService.java#L109)

## 2. 현재 인증 세션 구조

| 영역 | 구현 |
| --- | --- |
| 세션 생성과 저장 | 이메일 OTP 또는 Google OIDC가 신원을 검증한 뒤 내부 사용자 UUID의 `SessionPrincipal`을 사용한다. 로그인 시 세션 ID를 회전하고 SecurityContext와 `SessionMetadata`를 JDBC `HttpSession`에 명시적으로 저장한다. 즉시 저장 뒤 DB 재조회로 인증과 기기 멤버십을 확인한다. 애플리케이션용 Remember-me·Refresh Token 흐름은 확인되지 않았다. Google 공급자 토큰을 OVERLOAD 세션으로 사용하지 않고, authorized client 저장소는 이를 보관하지 않는다. [보안 설정](../../../../overload-server/src/main/java/com/overload/overload_server/security/SecurityConfiguration.java) · [검증된 로그인](../../../../overload-server/src/main/java/com/overload/overload_server/security/VerifiedSessionLogin.java) · [Google 토큰 저장소](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/DiscardingAuthorizedClients.java) · [Spring HttpSession](https://docs.spring.io/spring-session/reference/http-session.html) |
| 저장 구조 | V3의 `spring_session`은 서버 세션 ID, principal, 접근·만료 시각을 저장한다. `spring_session_attributes`에 인증 컨텍스트와 메타데이터 등 세션 속성이 있다. V51의 `auth_device_sessions`는 사용자·기기 UUID와 Spring Session 기본 키를 연결한다. 세션 행을 삭제하면 해당 속성과 기기 멤버십이 연쇄 정리된다. 운동 테이블·IndexedDB는 이 연쇄 대상에서 벗어난다. [DB 스키마](../../../../overload-server/docs/database/schema.md#spring_session) · [V51 FK](../../../../overload-server/src/main/resources/db/migration/V51__add_auth_device_sessions.sql) |
| 쿠키·시간 | `SESSION`은 host-only, Path `/`, HttpOnly, SameSite=Lax다. 기본/운영은 Secure, 허용된 로컬 프로필은 개발 HTTP 예외를 지원한다. 익명 JDBC TTL은 30분이다. 로그인 세션은 최초 로그인에서 90일 절대 만료를 정하고 요청과 쿠키 재발급은 남은 기간을 사용한다. 같은 계정 재인증은 ID·CSRF를 회전해도 최초 로그인 시각과 만료를 보존한다. 민감 작업에 쓰는 최근 재인증 10분과 운동 유휴 기준은 별개다. [쿠키 구현](../../../../overload-server/src/main/java/com/overload/overload_server/security/AbsoluteExpiryCookieSerializer.java) · [만료 정책](../../../../overload-server/src/main/java/com/overload/overload_server/security/SessionPolicy.java) · [JDBC 설정](../../../../overload-server/src/main/resources/application.yaml) |
| 요청 인증·CSRF | 각 요청에서 SecurityContext와 principal, 메타데이터, 유효한 JDBC 기기 멤버십을 확인한다. CSRF 쓰기는 현재 쿠키 세션의 `HttpSessionCsrfTokenRepository`와 같은 세션에서 읽은 헤더 토큰을 사용한다. 인증 실패는 401, 유효한 인증의 CSRF 실패는 403이다. 새 토큰 조회만으로 이전 쓰기 성공을 표시하거나 변경을 자동 재전송하지 않는다. [세션 필터](../../../../overload-server/src/main/java/com/overload/overload_server/security/SessionExpiryFilter.java) · [인증 HTTP 계약](../../../../overload-server/docs/api/authentication.md) · [Spring CSRF](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html) |

동일 계정의 여러 기기·프로필은 동시에 로그인할 수 있다. 같은 유효 쿠키에 연결된 브라우저에서 다시 일반 로그인을 시도하면 `409 LOGOUT_REQUIRED`다. 기기 UUID에 세션 하나만 허용하는 제약도 없다. 브라우저 창을 닫아도 서버에 종료 요청이 없으면 쿠키와 서버 수명에 따라 기존 세션이 계속 유효할 수 있다. 공유 공개 체험 계정은 별도 예외로 서버가 기기 ID를 발급하고 기기 목록·원격 종료를 403으로 차단한다. [세션 정책](../../../../overload-server/docs/engineering/security-session.md#로그인-기기와-원격-종료) · [공개 체험 제한](../../../../overload-server/src/main/java/com/overload/overload_server/security/PublicDemoRestrictions.java) · [WORK 08 브라우저 조사](WORK08-PHASE-A-SESSION-AUDIT.md#phase-b--로그인-집중-검증-및-검수-환경-개선)

## 3. 기기 등록과 식별

- 일반 로그인은 앱의 IndexedDB `meta.editorDeviceId`에서 읽거나 새로 생성한 UUID를 사용한다. 서버는 로그인 시 이 값을 세션에 연결하고, 같은 계정의 유효 세션을 기기 UUID로 묶어 표시한다. 재인증은 동일 멤버십을 회전된 세션으로 옮긴다. OS·브라우저·기기 유형은 User-Agent에서 추정하며, 브라우저 또는 설치형 실행 모드는 마지막 관찰값이다. 마지막 인증 활동은 서버 요청 관찰값이다. 물리적 기기 식별이나 실시간 접속·운동 판단에 사용할 수 없다. [기기 멤버십](../../../../overload-server/src/main/java/com/overload/overload_server/security/AuthDeviceSessions.java) · [로컬 UUID](../../../src/features/workout-online/storage.ts#L208) · [실행 환경 관찰](../../../src/features/auth/AuthProvider.tsx)
- **같은 브라우저 프로필에서 쿠키와 같은 Origin 저장소를 공유하는 탭**은 같은 로그인 세션과 기기 UUID를 사용한다. 탭별 로그인 목록이나 원격 종료 대상은 없다. 운동 편집은 별도의 Web Lock으로 같은 저장소의 탭 중 하나에만 허용된다. 다른 프로필·브라우저·저장소에 로그인하면 같은 물리 기기여도 별도 등록이 가능하다. 쿠키는 포트만으로 분리되지 않고 IndexedDB는 Origin 경계를 사용한다. iPhone Safari와 홈 화면 앱은 저장소와 쿠키를 별도로 사용한다. [브라우저 Origin](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy) · [쿠키 경계](https://www.rfc-editor.org/rfc/rfc6265.html#section-8.5) · [Apple 홈 화면 앱](https://developer.apple.com/videos/play/wwdc2023/10120/?time=190)
- 쿠키가 남은 채 IndexedDB만 사라지거나 분리되면 서버의 현재 로그인 UUID와 새 로컬 편집 UUID가 다를 수 있다. WORK 08에서 재현됐고 R01은 현재 표시를 보수적으로 수정했다. 이 상태에서 서버 로그인은 여전히 유효할 수 있으나 현재 운동 UUID를 자동 연결하거나 편집권을 가져오면 안 된다. 사용자가 기존 보호 흐름으로 로그아웃하고 같은 저장소에서 정상 로그인하면 현재 로컬 UUID가 다시 연결된다. [WORK 08-R01](WORK08-PHASE-A-SESSION-AUDIT.md#work08-r01) · [기기 화면](../../../src/features/auth/LoggedInDevices.tsx#L76)

## 4. 다른 기기 로그아웃의 실제 범위와 현재 기기 보호

1. `GET /api/v1/auth/devices`의 `currentDeviceId`와 `current`는 요청의 쿠키 세션에 연결된 서버 멤버십에서 나온다. 기존 PWA는 서버 UUID와 확인된 로컬 UUID가 일치할 때만 **다른 기기 모두 로그아웃**을 활성화한다. 사용자가 확인하더라도 인증 사용자·현재 기기·쓰기 세션을 송신 직전에 다시 검증한다. 불일치, 무효 세션, 조회 실패 시 보류한다. [서버 현재 기기 조회](../../../../overload-server/src/main/java/com/overload/overload_server/security/AuthSessionController.java#L45) · [PWA 재확인](../../../src/features/auth/controller.ts#L376)
2. `POST /api/v1/auth/devices/logout`에 `{"scope":"OTHERS"}`를 보낸다. 서버는 계정 잠금 안에서 그 요청의 실제 세션 ID를 찾아 현재 기기 UUID를 구하고, 같은 계정의 **그 기기 UUID 전체**를 제외한다. 같은 UUID에 묶인 다른 쿠키 세션도 유지된다. UI가 보낸 목록, 사용자 ID, 마지막 활동 시각으로 대상을 판단하지 않는다. `DEVICE`와 `ALL`은 기존 별도 절차이며 현재 세션을 포함할 수 있다. `OTHERS` 완료에서 `currentSessionRevoked=false`와 응답 계정을 검증한다. [서버 대상 결정](../../../../overload-server/src/main/java/com/overload/overload_server/security/AuthDeviceSessions.java#L133) · [엔드포인트](../../../../overload-server/src/main/java/com/overload/overload_server/security/AuthSessionController.java#L70)
3. 이미 만료됐거나 종료된 행은 유효 목록과 종료 대상에서 빠진다. 대상이 없으면 0건 성공이며, 인증된 현재 멤버십 자체를 확인할 수 없으면 구현은 401로 실패한다. 문서상 null 또는 클라이언트 파서가 수용하는 모양도 안전한 현재 기기의 증거로 취급하지 않는다. 유효 세션 조회는 메타데이터·SecurityContext·만료도 검사한다. [유효 목록과 현재 멤버십](../../../../overload-server/src/main/java/com/overload/overload_server/security/AuthDeviceSessions.java#L164) · [기존 JDBC 회귀](../../../../overload-server/src/test/java/com/overload/overload_server/security/SecuritySessionIntegrationTests.java#L374)
4. 새 요청은 서버 세션 폐기를 감지한다. 폐기 전에 인증 필터를 통과한 요청에는 보편적인 중단이나 롤백 보장이 없다. 기존 운동 쓰기 서비스는 별도의 계정·세대·세션·편집권 검증과 트랜잭션을 사용한다. 로그인·재인증 회전과 원격 종료는 계정 잠금으로 직렬화되며, 종료보다 나중에 성공한 로그인은 남을 수 있다. 같은 `OTHERS`를 재전송하면 그 사이에 새로 로그인한 기기가 대상이 될 수 있으므로 응답 유실 때 먼저 목록을 재조회한다. [세션 필터](../../../../overload-server/src/main/java/com/overload/overload_server/security/SessionExpiryFilter.java) · [운동 쓰기](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSnapshotService.java#L103) · [동시 로그인과 원격 종료 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/security/SecuritySessionIntegrationTests.java#L399)
5. 원격 기기는 다음 인증 API 요청이나 재연결 시 401을 처리한다. 오프라인 기기를 즉시 깨우거나 로컬 저장소를 원격에서 지울 수 없다. 같은 저장소의 `BroadcastChannel`은 확인된 일반 로그아웃 등을 통지하며 원격 기기 전달 수단이 아니다. 네트워크 오류는 인증 거부와 구분된다. 401이 확인되면 오프라인 재실행 허가를 차단하고, 이미 열린 운동의 제한된 로컬 보호와 원본은 현행 정책으로 처리한다. 다시 로그인할 때 동일 계정·세대·세션 및 현재 편집권이 확인돼야 재동기화할 수 있다. [클라이언트 인증 경계](../../../src/features/auth/controller.ts#L541) · [같은 저장소 이벤트](../../../src/features/auth/AuthProvider.tsx#L68) · [오프라인 허가](../../../src/features/workout-local/offline-access.ts)

## 5. 운동 진행과 저장·편집권 구조

| 저장 단계 | 근거와 복구 |
| --- | --- |
| START | 서버는 계정당 ACTIVE 하나를 허용하며 쓰기에 현재 운동 데이터 세대를 확인한다. 일반/디로딩 START는 온라인에서 고정 세션 ID와 요청을 먼저 IndexedDB에 보존한다. 동일 ID의 같은 시작 출처는 기존 상태를 확인하고, 출처가 다르거나 기존 ACTIVE가 충돌하면 거절한다. 응답 유실 시 원래 시작 시도와 ACTIVE 또는 해당 디로딩 세션 상세를 확인한다. 임의의 새 START나 ID를 만들지 않는다. [서버 START](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSessionService.java#L77) · [클라이언트 복구](../../../src/features/workout-online/controller.ts#L573) |
| SNAPSHOT | 진행 운동 사본과 확정 변경은 IndexedDB `overload.workout.v1`의 계정·세대·세션·editorDeviceId·writerEpoch 범위에 저장한다. 각 문서의 고정 요청과 revision을 직렬 전송하며, 범용 명령 Outbox는 없다. 저장 ACK는 사용자·세대·세션·writerEpoch·revision과 요청 조건에 대응해야 한다. 서버는 중복 revision·해시를 검증한다. IndexedDB에 쓰는 중인 메모리 초안, 커밋된 로컬 기록, 서버 ACK는 서로 다른 상태다. [로컬 저장소](../../../src/features/workout-online/storage.ts) · [동기화 실행기](../../../src/features/workout-local/sync.ts) · [서버 세션 계약](../../../../overload-server/docs/api/workout-sessions.md) |
| FINISH·ACK_UNKNOWN | 종료 의도, 고정된 최종 스냅샷·revision·종료 시각을 보존한다. 응답 유실·타임아웃은 저장 실패로 확정할 수 없으므로 WORK 11의 `ACK_UNKNOWN` 재확인을 사용한다. 서버 상세와 고정 요청 조건을 대조하고 계약이 허용할 때만 동일 요청으로 재시도한다. ACK 후 후속 화면 조회만 실패한 `READBACK`은 읽기 재시도다. `FINISHED`만으로 어느 기기의 어느 요청이 수락됐는지 증명하려면 부족하다. [WORK 11](WORK11-TECHNICAL-CLOSEOUT.md#오류-ux-구현과-검증) · [FINISH 멱등 구현](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSnapshotService.java#L54) · [일치 판정](../../../src/features/workout-local/sync-state.ts) |
| 편집권과 잠금 | 서버 편집 권한은 ACTIVE의 `editorDeviceId`와 `writerEpoch`로 확인한다. 인증과 사용자·운동 데이터 세대 검증도 계속 필요하다. 같은 저장소의 Web Lock은 계정·세대·세션에서 한 탭만 편집하게 하며 원격에서 열거하거나 해제할 수 없다. 명시적 인계는 현재 epoch를 비교해 editor를 바꾸고 epoch를 올리며, 서버가 확정한 상태만 새 기기로 이어진다. 보류된 인계는 상세를 본 뒤 고정 요청으로 확인한다. [Web Lock](../../../src/features/workout-local/lock.ts) · [인계 재확인](../../../src/features/workout-online/controller.ts#L506) · [서버 인계](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSession.java#L92) |
| 만료와 정리 | 일반·내부 계정은 마지막 유효 서버 운동 저장 기준 24시간, 공유 공개 체험은 10분에 서버 만료 정책을 적용한다. `lastWorkoutSyncedAt`은 START 또는 의미 있는 운동 저장을 나타낸다. 조회·인계·중복·무변경은 기한을 연장하지 않는다. 만료는 예약 작업과 상태 조회·쓰기의 잠금 아래 최신 상태로 재판정한다. `AUTO_CLOSED`는 실제 종료 시각을 기록하지 않고 서버 확정 수행·유산소·계획을 보존한다. 화면에 더 짧은 임의 만료 기준을 추가하지 않는다. [만료 계약](../../../../overload-server/docs/api/workout-sessions.md#24시간-auto_closed와-만료-경합) · [예약 작업](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutExpiryJob.java) |

## 6. 중단 원인별 판별과 대응

| 경우 | 확인 가능한 범위 | 안전한 대응 |
| --- | --- | --- |
| A. 다른 기기에서 실제 운동 중 | 서버 ACTIVE와 타 편집 UUID를 확인할 수 있고, 기기 목록과 매칭되면 마지막 인증 정보도 보여 줄 수 있다. 실제 사람이 입력 중인지 확인할 수 없다. | 기존 기기에서 이어서 저장하도록 안내한다. 이 기기의 화면은 읽기 전용을 기본으로 한다. |
| B. 앱 비정상 종료 후 서버 상태 잔존 | 서버에는 A와 같은 ACTIVE가 남을 수 있다. 오래된 저장·활동 시각이나 기기 카드 부재로 비정상 종료를 확정할 수 없다. | 원래 브라우저에서 같은 계정으로 복귀해 같은 편집권과 미전송 상태를 확인한다. 원래 환경을 열 수 없으면 기존 자동 마감 및 확정 기록 조회가 안전한 기본이다. |
| C. 저장됐지만 응답 유실 | 서버 상세로 상태를 볼 수 있다. 원본 기기의 고정 요청과 ID·세대·편집권·revision·종료 시각이 있어야 해당 요청의 수락 여부를 확인할 수 있다. 다른 창에서 원본 ACK 상태를 단정할 수 없다. | 원본 기기에서 WORK 11 확인·재시도를 사용한다. ACK가 이미 확인된 경우 상세·요약만 다시 읽는다. |
| D. 원격 기기의 IndexedDB 미전송 | 현재 브라우저는 자신의 저장소만 확인할 수 있다. 서버 저장 0건이 원격 미전송 0건을 뜻하지 않는다. | 원래 기기에서 저장 상태를 확인하고 동기화한다. 원격 인계·정리 화면은 미전송 데이터가 없다고 표시하거나 원격 전송·복원을 약속하지 않는다. |
| E. 운동 종료 뒤 남은 잠금·화면 | 해당 ID의 최신 상세가 `FINISHED` 또는 `AUTO_CLOSED`라면 서버 종료 사실을 확인할 수 있다. 단순 ACTIVE 없음만으로 특정 FINISH를 확인할 수 없다. 로컬 잠금은 해당 저장소에서만 판단한다. | 종료 상세로 연결하고 해당 브라우저의 편집 화면을 정상 이탈한다. 최신 서버 상태 확인 뒤 기존 편집기 종료·저장소 정리 경로를 사용한다. |
| F. 기기 로그아웃 후 서버 ACTIVE | 로그인 목록과 현재 editor의 연결이 없을 수 있다. 원격 로그아웃, 앱 종료, UUID 불일치, 저장소 분리를 구분하기 어렵다. | **편집 기기 정보 미확인**으로 표시한다. 원래 환경에서 같은 계정으로 다시 로그인해 먼저 재확인한다. 로그인 종료를 운동 종료 처리에 사용하지 않는다. |

기존 승인 정책은 동일 계정·세대의 ACTIVE와 유효 편집권일 때 진행 운동을 복구한다. 명시적 인계나 종료가 서버에서 확정되면 이전 로컬 편집 데이터를 현행 정책으로 폐기한다. 실제로 `saveSession()`은 최신 상태를 기록하는 트랜잭션에서 이전 writer 문서와 허가를 정리한다. 그래서 새 메뉴가 원격 로그아웃 직후 자동 인계·종료를 실행하면 미전송 원본을 되살릴 수 없게 만들 수 있다. 원본 기기에서 보존·동기화를 확인할 수 없는 경우, 새 메뉴에서는 읽기 전용과 재확인을 기본으로 두고 권한 전환을 실행하지 않는다. 종료·이전 권한 사본을 복원하거나 병합하는 범용 API는 폐기됐다. [최신 오프라인 정책](../../product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection) · [로컬 정리 경계](../../../src/features/workout-online/storage.ts#L290) · [폐기된 복구 계약](../../../../overload-server/docs/api/workout-sessions.md#종료-후-정정삭제)

## 7. 기존 복구 기능 재사용 범위

- **현재 기기의 원본 보존.** 일반 로그아웃과 현재 기기를 포함하는 종료는 기존 이탈 보호로 초안을 먼저 보호한다. 사용자는 동기화 후 종료 또는 로컬 보존 후 종료를 선택할 수 있다. 동기화가 실패하면 보류하고, 로컬 보존은 동일 계정·세대와 유효 편집권이 재확인될 때만 복귀한다. 이 절차를 원격 기기에 대신 실행할 수는 없다. [현재 기기 조작](../../../src/features/auth/AuthApp.tsx#L212) · [로그아웃 보호](../../../src/features/workout-online/logout-protection.ts)
- **이미 있는 복구 동선.** 홈의 `운동 이어가기`, 별도 `운동 세션 기기 인계`, 기록 상세, WORK 11의 저장 결과·읽기 실패 안내와 기존 재시도에 연결한다. v0.9.8의 앱 업데이트/전체 재로드도 다른 문제에 대한 절차다. 새 화면은 기기·운동 API 상태 확인을 먼저 사용한다. [운동 인계 조작](../../product/ui-ux.md#workout-session-handoff) · [인계 화면](../../../src/features/workout-online/WorkoutHandoff.tsx) · [WORK 11 재확인](WORK11-TECHNICAL-CLOSEOUT.md#오류-ux-구현과-검증)

## 8. 기존 API 및 DB로 가능한 범위

| 필요한 동작 | 현행 수단과 제한 |
| --- | --- |
| 다른 로그인 기기 조회·다른 기기만 종료 | `GET /api/v1/auth/devices`, `POST /api/v1/auth/devices/logout`의 `OTHERS`. 현재 기기 대조, 개수·응답 검증을 PWA에서 재사용한다. |
| 진행 운동의 서버 상태와 권한 확인 | `GET /api/v1/workout-sessions/active`, 해당 ID를 가진 경우 `GET /api/v1/workout-sessions/{id}`. 서버 상태·편집권·마지막 저장을 표시한다. 이 GET도 기존 만료 기한이 지났으면 먼저 `AUTO_CLOSED` 처리할 수 있다. **DB에 아무런 상태 전이도 없는 운동 조회**가 별도 제품 요구라면 기존 GET으로 충족할 수 없다. |
| 운동 재개·인계·종료 확인 | 정상 로컬 복원, 동일 고정 START/SNAPSHOT/FINISH 재확인, 사용자 명시 `takeover`, 종료 기록 조회를 재사용한다. `abandon`은 검증된 디로딩 무수행 세션의 별도 계약이다. 일반 운동 정리 버튼, 누락 원본 복구, 전체 운동 초기화에 전용하지 않는다. |

A안에는 신규 API, DB 테이블, Flyway가 필요 없다. B안은 사용자가 **운동 만료 전이를 일으키지 않는 별도 조회** 또는 **종료 요청 시 서버가 원자적으로 편집 기기를 제외해야 한다**는 정책을 승인할 때만 검토한다. 후자는 기존 인증·운동의 계정 잠금 및 잠금 순서 아래 현재 세션·대상 UUID·운동 세대·ACTIVE/편집권을 재확인해야 한다. 새 구조를 도입해도 온라인 요청과 서버 저장에 한정해 검증할 수 있다. 원격 IndexedDB의 유무를 서버에서 입증할 수는 없다. [인증 API](../../../../overload-server/docs/api/authentication.md#세션기기) · [운동 API](../../../../overload-server/docs/api/workout-sessions.md) · [운동 데이터 초기화 계약](../../../../overload-server/docs/api/workout-reset.md)

## 9. 안전·보안 판단

- 기기 요약과 인증 정보는 읽기 전용 표시에 사용한다. 원격 종료 승인은 기존 계정 principal, 살아 있는 현재 멤버십, 동일 세션 CSRF에 의존한다. 기기 UUID나 요청 본문 계정 정보만으로 인증·편집권을 부여할 수 없다. API는 같은 계정 범위를 유지한다. 쿠키·세션 ID·CSRF·운동 본문을 UI 결과나 진단 로그에 기록하지 않는다. [서버 보안 계약](../../../../overload-server/docs/engineering/security-session.md)
- PWA에서 운동 상태를 재조회한 뒤 로그아웃 요청을 보내도, 그 사이 다른 기기에서 START가 성공할 수 있다. A안의 경고와 보류는 **화면의 보수적 기본값**이며 기존 API 전체에 원자적 운동 보호를 추가하지 않는다. 새 화면이 기존 로그아웃, 인계, FINISH 또는 데이터 정리를 한 번에 묶으면 확인 범위를 넘게 된다. 종료 요청을 이미 통과한 다른 쓰기의 결과는 별도 조회로 확인한다. [로그아웃 트랜잭션](../../../../overload-server/src/main/java/com/overload/overload_server/security/AuthDeviceSessions.java#L133) · [운동 START 잠금](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutSessionService.java#L77)

## 10. 설정 UI 제안

**설정 → 세션 및 접속 관리**에서 아래 두 항목을 독립된 조작으로 제공한다. 로그인 목록과 기기 카드, 공통 헤더·확인 Dialog·상태 안내는 기존 부품을 사용한다. 동일한 `OTHERS` 처리와 복구 로직을 새로 복제하지 않는다.

| 항목 | 첫 화면과 처리 |
| --- | --- |
| **다른 기기 로그아웃** | 확인된 현재 기기와 다른 기기 개수, 필요 시 목록을 보여 준다. 현재 UUID 일치와 운동 상태를 다시 확인한다. 확인 문구는 “이 기기의 로그인은 유지되고, 다른 기기에서는 다시 로그인해야 해요.”를 기본으로 한다. 다른 기기 편집권 또는 미확인 상태에서는 새 설정 동선에서 일괄 종료를 기본 보류하고 “원래 기기에서 운동을 저장한 뒤 다시 확인해 주세요.”를 안내한다. 성공은 서버 응답 개수와 최신 목록을 사용한다. 응답 유실 뒤 목록만 확인했으면 처리 건수를 추정하지 않는다. |
| **진행 중인 운동 확인** | “진행 중인 운동 없음”, “이 기기에서 이어갈 수 있음”, “다른 기기에 편집 권한 있음”, “상태를 확인할 수 없음”을 구별한다. 루틴 이름, 편집 기기 정보 또는 미확인, 마지막 서버 저장과 서버의 확정 수행을 표시한다. “다른 기기의 미전송 기록은 여기에서 확인할 수 없어요.”라는 안내를 제공한다. `다시 확인`, `운동 이어가기`, `운동 기록 보기` 중 확인된 상태에 맞는 기존 경로만 노출한다. 로그인 종료와 운동 처리를 한 Dialog에 넣지 않는다. |

[기기 카드와 기존 조작](../../product/ui-ux.md#로그인된-기기-관리) · [현행 디자인 규격](../../product/Overload_UI_Visual_Theme_Spec_v0.9.md#12-로그인된-기기-관리--2026-11-18) · [운동 인계 UI](../../product/ui-ux.md#workout-session-handoff)

## 11. 구현 방향 비교

| 방식 | 복잡도·호환성 | 안전·보안 | 유지보수 및 운영 |
| --- | --- | --- | --- |
| **A. 기존 API 재사용** | 낮음. 설정 진입과 조작 상태를 연결한다. 기존 버전·데이터 계약과 호환된다. | 현재 기기 보호와 WORK 11 복구를 그대로 사용한다. 원격 미전송·물리적 운동 여부는 미확인이다. 화면의 보류 조건에는 두 요청 사이 경합이 남는다. | API·마이그레이션·별도 운영 작업이 필요 없다. 기존 검증을 활용한다. |
| **B. 최소 Backend 계약 보완** | 중간. 만료 전이 없는 운동 조회 또는 운동 편집권과 원격 종료의 원자적 보호가 필요할 때 적용한다. 변경 범위에 따라 기존 호출자 동작을 검증한다. | 사용자·CSRF·세대·잠금 순서를 유지하면 해당 보장을 서버에서 검증할 수 있다. 원격 로컬 데이터나 이미 인증을 지난 요청을 되돌릴 수는 없다. | 기존 서비스와 스키마로 시작할 수 있다. 새 분기와 경합 회귀가 필요하다. |
| **C. 별도 세션 관리 구조** | 높음. 기기·권한·폐기 모델을 기존 JDBC 세션과 중복 관리하게 된다. | 두 상태가 어긋날 위험이 늘어난다. 실시간 연결이나 원격 미전송 상태가 확정되는 것은 아니다. | 저장과 정리·이행·운영 규칙이 추가된다. 이번 목표에는 권장하지 않는다. |

## 12. Phase B 권장 정책

1. **A안 승인 범위.** 기존 `OTHERS`와 서버의 현재 기기 제외 의미를 그대로 사용한다. 설정의 새 일괄 종료 동선은 현재 UUID 일치, 최신 계정·대상 목록, 운동 상태 확인을 요구한다. 타 기기의 ACTIVE 또는 상태 미확인이면 우선 원래 기기에서 저장·종료 후 다시 확인한다. 계정 보안상 긴급하게 종료할 기존 계정 관리 조작의 정책을 이번 제안으로 바꾸지 않는다.
2. **종료 뒤 접근.** 현재 로그인은 유지한다. 종료된 원격 기기는 다음 온라인 인증에서 정상 로그인으로 돌아가며, 같은 계정으로 새로 인증한 뒤 원래 저장소와 세대·편집권이 유효할 때만 진행 기록을 이어간다. 임의로 세션 회전, 인증 우회, 저장소 초기화, 쓰기 재실행을 하지 않는다.
3. **미확정 결과.** 로그아웃 응답 유실은 현재 세션과 최신 목록을 먼저 확인한다. START/SNAPSHOT/FINISH는 원래 요청·원본 기기, 승인 조건과 ACK 근거를 보존한다. 저장 응답이 불명확하면 “저장 여부 확인 필요”를 유지하며 자동 인계·종료·삭제를 수행하지 않는다.
4. **분류 수준.** 서버 ACTIVE, FINISHED, AUTO_CLOSED와 편집권을 표시하고, 활동 시각은 맥락으로만 사용한다. 원래 기기가 연결 불가이면 읽기 전용 확인과 기존 자동 마감이 기본이다. 사용자가 기존 인계를 명시적으로 선택하는 경우에도 이전 기기의 미전송 기록이 이어지지 않는다는 기존 경고와 편집권·epoch 확인을 유지한다.
5. **승인할 경계.** 현재 기존 조회에 포함된 기한 기반 `AUTO_CLOSED` 동작을 재사용할지 확인한다. 운동 상태에 전혀 쓰지 않는 조회 또는 원자적 원격 종료 보장이 필수라면 해당 보장만 B안으로 검토한다. 자동으로 원격 기기를 종료하거나 데이터까지 “초기화”하는 정책을 제안하지 않는다.

## 13. Phase B 예상 변경 파일

| 범위 | 예상 파일 |
| --- | --- |
| 설정 진입·복귀와 기존 계정 화면 연결 | [SettingsMain.tsx](../../../src/features/settings/SettingsMain.tsx) · [AuthApp.tsx](../../../src/features/auth/AuthApp.tsx) · 필요시 해당 화면의 스타일 |
| 대상 확인 및 결과 안내 | [LoggedInDevices.tsx](../../../src/features/auth/LoggedInDevices.tsx) · [controller.ts](../../../src/features/auth/controller.ts). 기존 `logoutOtherDevices` 및 권한 보호는 유지하고 결과 표시를 필요한 범위에서 연결한다. |
| 진행 상태 화면과 기존 복구 동선 | [WorkoutWorkspace.tsx](../../../src/features/workout-online/WorkoutWorkspace.tsx) · [WorkoutHandoff.tsx](../../../src/features/workout-online/WorkoutHandoff.tsx). 기존 조회·화면 전환·상태 소유자를 재사용한다. |
| 집중 검증과 승인 문서 | [account.test.mjs](../../../tests/account.test.mjs) · [workout-online.test.mjs](../../../tests/workout-online.test.mjs) · [pwa-offline.test.mjs](../../../tests/pwa-offline.test.mjs) · [UI 조작 명세](../../product/ui-ux.md) · [Frontend 현황](../frontend.md) |

A안의 예상 변경은 PWA에 한정한다. 추가 서버 보장을 승인하는 경우에만 `AuthDeviceSessions.java`, `AuthSessionController.java`, `WorkoutSessionService.java` 중 필요한 부분과 해당 API 계약·통합 검사를 검토한다.

## 14. 검증·배포 계획

- **PWA 집중 검증.** 동일 쿠키 탭 2개, 같은 계정의 두 독립 프로필, 현재 UUID 분실·불일치, 현재 기기 0건/다른 기기 0건, 취소, 잘못된 계정/401/403, 응답 유실 뒤 재조회, 중복 선택을 다룬다. 현재 세션이 유지되고 원격 종료에 START·SNAPSHOT·FINISH·삭제 요청이 수반되지 않는지 확인한다. WORK 08의 기존 환경과 테스트를 활용한다. [WORK 08-R01](WORK08-PHASE-A-SESSION-AUDIT.md#work08-r01)
- **격리 통합.** 독립 Chrome 프로필과 합성 계정, 필요한 경우 실제 Spring·일회용 PostgreSQL에서 현재/다른 기기, 동일 기기의 여러 세션, 동시 로그인·회전·원격 종료, 쓰기 전후 종료와 401 관찰을 확인한다. ACTIVE 타 기기, 저장 지연·응답 유실, 오프라인 원격 기기 재접속, 종료와 인계 경합, 유휴 기한 전후를 구분한다. 계정·세대·편집권과 저장·원본의 행/로컬 상태를 전후 대조한다. [기존 보안 통합 소스](../../../../overload-server/src/test/java/com/overload/overload_server/security/SecuritySessionIntegrationTests.java#L283) · [기존 운동 통합 소스](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutSessionIntegrationTests.java#L1740) · [격리 환경](../../../../overload-server/docs/engineering/test-environment.md#환경-선택)
- **배포 및 실기기.** 사용자 UI·정책 승인 후 격리 검증과 필요한 TypeScript·ESLint·프로덕션 빌드를 실시한다. 공통 배포가 승인되면 호환성 확인 후 선택 패치 업데이트로 PC/LAN에서 공개 Smoke만 수행한다. 실제 세션 종료나 운동 쓰기 자동 검증에는 공통 사용자 데이터를 사용하지 않는다. iPhone Safari와 홈 화면 PWA, PC 동일 프로필과 두 기기의 상태를 실기기에서 별도로 검수한다. [공통 Smoke와 세션 보호](../../../scripts/review/COMMON-REVIEW.md#자동-검수와-로그인-세션) · [버전 정책](../pwa-updates.md)

## 15. 미확인 사항과 승인 대기

- 실제 두 기기 간 원격 종료와 운동 저장의 경합, 정지 상태의 iPhone에서 원격 종료가 언제 UI에 반영되는지, Safari와 설치형 각각에서 원래 운동 복귀는 이번 조사에서 재현하지 않았다. 코드는 요청 단위 권한 검증과 기존 복구를 보여 준다. 전송되지 않은 타 기기 데이터 또는 물리적 운동 상태를 확인할 수 있는 근거는 발견되지 않았다.
- A안의 저장·인증 보호 범위, 타 편집권에서 일괄 종료를 보류하는 새 설정 조작, 기존 조회가 수행하는 기한 기반 마감의 노출을 승인받은 뒤 Phase B로 진행한다. WORK 14 Phase A는 이 보고서만 추가했으며 제품 코드·API·DB·세션·운동 기록·검수 프로세스와 Git 인덱스를 변경하지 않았다.
