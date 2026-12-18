# 서버 세션 인증 — Task 007-1D-1 / 1D-2A

`/`는 실제 인증 API를 사용하는 React 화면이다. 최종 로그인 여부의 근거는 GET session의 서버 응답뿐이다.
`/account`는 인증된 계정의 로그인 수단 조회·대표 이메일 등록·이메일 재인증 화면이다.
Task 007-1D-1/1D-2A의 초기 범위에는 Google/이메일 로그인 수단 연결·해제·대표 이메일 변경·운동 API가 포함되지 않았다. 로그인 수단의 후속 연결 범위는 이 문서의 Task 007-1D-2B 절을 따른다.

## 유지하는 인증 정책과 공개 문서

현행 Google OAuth·이메일 OTP·가입 및 계정 연결·식별, 인증 실패 처리와 세션·쿠키·CSRF는 아래 서버 연동 기준을 따른다. [인증 정책 10.47.4절](../product/Overload_UI_Decision_Log_v0.9.md#10474-인증-구조-및-비로그인-문서-열람)은 기존 인증 구조를 유지하며 비로그인 문서 열람 범위를 정한다. OTP 검증은 사용자 명시 제출을 통해 요청한다. [서버 이메일 OTP 계약](../../../overload-server/docs/engineering/email-otp.md) · [서버 세션·보안](../../../overload-server/docs/engineering/security-session.md)

최종 UI 승인을 받은 `/terms`와 `/privacy`는 로그인 없이 열 수 있다. WORK 19부터 두 경로와 로그인 후 설정에 문서 v1.0 검수 적용본을 제공한다. Google·이메일의 최초 가입은 이 화면의 약관 동의 버전 및 개인정보 처리방침 고지 버전을 인증 시작 요청으로 전달한다. 공개 DEMO는 공동 계정 로그인 경로를 유지한다. [WORK 19 적용·공개 전 확인](reports/WORK19-LEGAL-AND-SIGNUP.md)

## 회원 탈퇴 · N-05B

현재 계정 UUID와 운동 데이터 세대를 상세·이메일 재인증·최종 확인 사이에 유지한다. 세션 쿠키와 기존 CSRF로 `DELETE /api/v1/account`를 전송한다. 실제 204를 받으면 인증·기기 조회 상태를 해제하고 로그인 화면에 완료를 표시한다. 이 시점의 로컬 정리 범위는 요청에 사용한 UUID다. 일반 로그아웃의 동기화·보존 확인은 별도 흐름이다.

401·503·응답 유실은 기존 `GET /api/v1/auth/session`으로 확인한다. 인증이 유효하지 않은 계정은 이 탭에서 오프라인 재시작과 전송을 차단하고 운동 원본은 보존한다. 같은 UUID의 세션이 조회되거나 다른 계정으로 바뀐 경우에도 개별 요청의 탈퇴 성공은 204로만 확정한다. 같은 브라우저 탭은 인증 경계 채널과 기존 세대 저장소 이벤트를 사용하며, 서버만 종료된 다른 기기는 일반 인증 확인 경로를 사용한다. [API 계약](../../../overload-server/docs/api/account-withdrawal.md) · [구현](frontend.md#n05b-account-withdrawal-handoff)

## 로그인 기기와 미전송 보호

`설정 → 내 계정 → 로그인된 기기 관리`는 [V51·V59 로그인 기기 API](../../../overload-server/docs/engineering/security-session.md#로그인-기기와-원격-종료)의 현재 기기와 같은 계정의 나머지 기기를 사용한다. 로그인 상태와 마지막 인증 활동은 표시할 수 있으며 실시간 접속 상태는 서버가 제공하지 않는다. 운동 편집 상태는 세션의 편집 기기 UUID를 로그인 기기 목록과 대조한다. 인증된 앱에서 브라우저·설치형 PWA 실행 환경을 확인해 `PATCH /api/v1/auth/devices/current`에 보낸다. 환경 변경과 앱 시작·복귀에서 관찰하며 같은 문서에서 이미 성공한 값은 재전송하지 않는다. OAuth 복귀 문서의 브라우저 관찰은 생략하고 정상 앱 진입이나 실제 환경 변경에서 다시 확인한다. 원격 기기의 정보는 마지막 관찰값이다.

현재 브라우저를 포함하는 로그아웃은 종료 전에 편집 초안을 보존하고 미전송 운동·관련 고정 쓰기를 확인한다. 미전송이 있으면 **동기화 후 로그아웃**, **로컬 유지 후 로그아웃** 또는 취소를 제공한다. 동기화·현재 편집권 확인 실패 시 로그아웃을 보류한다. 로컬 유지 선택은 다음 동일 계정·세대의 인증과 여전히 유효한 편집권 확인까지 접근을 막는다. 다른 기기만 종료하는 요청은 현재 기기를 로그아웃시키지 않는다. 원격 종료가 이 기기에 적용되면 이후 인증 조회의 401을 처리하며, 네트워크 장애만으로 서버 로그아웃으로 간주하지 않는다. [앱 분기](../../src/features/auth/AuthApp.tsx) · [운동 쓰기 보호](../../src/features/workout-online/logout-protection.ts)

v0.15.13의 로그아웃 검사에서 봉인 FINISH와 ACK로 종료·입력 저장이 입증된 사본은 미전송 대상에서 제외한다. 현재 계정·세대의 범위 검사와 진행·미확정 작업, 저장소 접근 실패에 대한 보호는 계속 적용한다. [실사용 장애와 검증](reports/PRELAUNCH-PWA-STORAGE-INCIDENT-2026-12-18.md)

WORK 08-R01부터 기기 관리 화면의 **이 기기** 표시는 현재 로그인 멤버십 UUID와 현재 계정·운동 세대에서 읽은 로컬 편집 기기 UUID가 일치할 때 표시한다. IndexedDB가 없으면 기존 운동 저장소 경로가 독립 UUID를 만든다. 이 과정에서 쿠키 세션과 이전 운동 편집권을 복사하지 않는다. UUID가 미확인 또는 불일치하면 전체 로그인 목록과 현재 기기 미확인을 표시한다. 검증된 로컬 기기가 있으면 실제 ACTIVE 운동의 편집 또는 읽기 전용 상태를 별도로 표시한다. 명시적 운동 인계는 기존 서버 응답과 writerEpoch를 사용한다. 불일치 중에는 **다른 기기 모두 로그아웃**을 잠그고, 개별·모든 기기는 인증된 서버 멤버십과 기존 현재 브라우저 보호를 적용한다. 같은 저장소의 정상 로그아웃과 신규 로그인은 그 저장소의 UUID를 사용한다. [WORK 08-R01](reports/WORK08-PHASE-A-SESSION-AUDIT.md#work08-r01)

활성 인증으로 일반 로그인을 요청하면 `409 LOGOUT_REQUIRED`다. 정상 로그아웃 뒤 다시 로그인하면 신규 로그인 시각을 사용한다. 민감 작업 재인증은 기존 최초 로그인 시각과 절대 만료를 유지한다. [서버 시간 경계](../../../overload-server/docs/engineering/security-session.md#세션-상태와-시간-경계)

## 구조와 상태

로그인 후 운동 초기 조회가 기기에 기록된 계정 세대보다 낮은 서버 세대를 확인하면 공통 홈 오류와 재시도를 표시한다. 기록된 세대와 로컬 운동 사본은 보존하고, 해당 서버 세대의 운동 화면과 쓰기를 열지 않는다. 임시 검수 DB 교체가 원인이라면 올바른 DB로 복귀한 뒤 다시 조회한다. 세대를 확인할 수 없는 응답도 조회 실패로 처리한다.

WORK 04 v0.2.2의 전용 developer 검수 빌드에는 로컬 2·서버 0 상태 한정 복구가 있다. 현재 계정과 서버 응답, 최신 worker 및 단일 창을 확인한 뒤 사용자가 선택하면 확인된 캐시와 연결 경계 값만 다시 만든다. 로컬 운동 문서, START, 인계, 미확정 정정, 편집 메모 또는 오프라인 허가가 남았거나 확인 불가이면 재연결을 보류한다. 다른 계정과 서버의 운동 데이터, 인증 세션은 그대로 사용한다. iPhone 기존 Safari 프로필의 복구 및 정상 진입은 사용자 검수에서 확인했다. [WORK04-BUG-01 기술 리포트](../bug-reports/WORK04-BUG-01-safari-data-generation.md)

- `api.ts`: 자격정보 포함/no-store fetch, 타임아웃, 응답 검증, 서버 headerName/token, 오류와 Retry-After.
- `controller.ts`: 메모리 전용 상태와 요청 직렬화. checking / anonymous / authenticated / unavailable 및 처리 중 종류를 구분한다.
- `AuthProvider`: StrictMode 시작 중복 방지·서버 복원, bfcache 복귀 시 재조회. 알려진 OAuth 복귀 경로는 `/`로 정리한다.
- `LoginScreens` / `AuthApp`: 기존 로그인·OTP 구조와 연결 확인·인증된 준비 화면·로그아웃 확인 상태.

session 401만 정상 비로그인으로 해석한다. OTP verify 401 OTP_INVALID는 코드 오류/만료로 표시한다.
네트워크·5xx·응답 파싱 오류는 unavailable로 구분해 로그인하지 않았다고 추정하지 않는다.
인증·CSRF·이메일/challenge는 메모리에만 두고 쿠키·OAuth token은 읽거나 저장하지 않는다.

최초 실행과 새로고침에서는 세션·CSRF의 일시적 연결 실패를 단계별로 한 차례 재확인한다. 확인하는 동안 시작 화면이나 공통 로딩 상태를 사용한다. 세션 401이 확인되면 비로그인과 오프라인 재시작 차단을 적용하고, 이후 CSRF 선조회가 실패하면 로그인 화면에서 오류를 안내한다. 입력·요청 보호는 기존 인증 상태와 저장소 권한을 사용한다. 오프라인에서 앱을 다시 열면 로컬 운동의 자동 복원 가능 여부를 확인한 뒤 운동 또는 기존 연결 복구 화면을 공개한다. 일반 화면 복귀는 확인된 세션을 이어 쓰며, 브라우저 bfcache에서 돌아오면 기존 조건에 따라 서버를 재조회하고 같은 진행 중 복원 요청을 공유한다.

카탈로그 전용 개발 계정은 로그인과 대표 이메일 재인증에서 같은 6자리 테스트 코드를 사용한다. 서버가 발급 응답의 localCode 값을 true로 보내면 고정 코드 안내와 즉시 재요청을 표시한다. 일반 이메일의 재발급 대기, 챌린지 만료와 검증 제한은 기존 계약을 따른다. 민감 작업은 기존 재인증 화면과 최종 확인을 거친다. 지정 환경과 계정, 검증용 이메일 소유 증명은 Backend에서 관리한다. [전용 개발 계정 설정](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-05-local-account)

PHASE 1-08-A에서 초기화 상세와 이메일 재인증을 같은 부모 아래 마운트할 때 사용자 UUID를 같은 React `key`로 사용해 화면 노드가 누적되는 오류를 수정했다. 계정·초기화·탈퇴 화면의 키는 화면 종류와 사용자 UUID를 함께 사용한다. 기존 1초 시계는 마운트된 재인증 화면의 남은 시간만 갱신한다. 실제 PC·LAN HTTPS의 Chromium에서 타이머 3회와 이탈·재진입, 한 번의 OTP 발급·검증을 각각 확인했다. 최종 초기화 확인은 취소했다.
OTP 입력은 검증 제출·성공·취소·화면 종료 때 비우며 URL·로그·분석 도구에 넣지 않는다.

## 연결 API

| 요청 | 계약 |
|---|---|
| GET `/api/v1/auth/session` | 일반·내부 계정은 200 `{userId}`, 공개 계정은 200 `{userId,publicDemo:true,deviceId}`, 비로그인은 401 |
| GET `/api/v1/auth/csrf` | 200 `{headerName,token}` |
| POST `/api/v1/auth/email-otp/request` | `{email}` → 202 `{status:"ACCEPTED",challengeId,requestWait}`. 지정 고정 OTP는 대기 정보 없이 `localCode:true`를 반환 |
| POST `/api/v1/auth/email-otp/verify` | `{email,challengeId,code,deviceId}` → 204, 새 세션 재조회 |
| POST `/api/v1/auth/logout` | CSRF + `{}` → 204, session 401 확인 및 새 CSRF |
| GET `/oauth2/authorization/google?deviceId=<UUID>` | 버튼의 top-level navigation, fetch 사용 안 함 |

신규 로그인 요청의 기기 UUID는 계정 인증 전에 같은 출처의 운동 IndexedDB에서 확인한다. 공개 계정에서는 서버가 로그인 세션에 발급하고 세션 조회가 반환한 기기 UUID를 운동 편집에 사용한다. 로그인 소유권은 인증 결과로 결정한다. 모든 POST는 서버가 준 CSRF 헤더를 사용한다. 204 검증/로그아웃 뒤에는 기존 토큰을 비우고 새로 조회한다.
403 CSRF_INVALID에서도 토큰을 비우며 쓰기 재시도는 사용자가 명시적으로 요청할 때만 한다.

웨이트·유산소 최근 수행 조회와 디로딩 예정·방식 변경 미리보기는 읽기 전용 POST다. 로그인 때 받은 메모리의 CSRF로 요청하고 응답의 계정 UUID와 운동 세대를 확인한다. CSRF가 없거나 거절되면 기존 세션 확인과 토큰 갱신을 거쳐 읽기만 한 번 다시 시도한다. [최근 수행 조회 계약](../../../overload-server/docs/api/workout-sessions.md#조합별-최근-수행-조회) · [디로딩 기간 API](../../../overload-server/docs/api/deload-periods.md)
요청 중 중복 클릭을 막고 일반 OTP의 5분 유효시간을 표시한다. 로그인·대표 이메일 최초 등록·재인증·변경의 일반 발급은 서버 `requestWait`의 `retryAt`과 `checkedAt` 차이를 사용한다. 재전송 간격은 버튼에 초 단위로 표시하고, 요청 횟수 제한은 별도 안내에 분·초 단위로 표시한다. 서버는 적용 중인 제한 중 가장 늦은 해제 시각을 반환한다. 지정 고정 OTP는 발급·재발급 대기 없이 챌린지 만료와 검증 시도 보호를 적용한다. [지정 OTP 정책](../../../overload-server/docs/engineering/email-otp.md#지정-카탈로그-개발-계정의-공통-이메일-otp)
주소 변경/취소로 현재 메모리의 대기시간을 우회하지 않는다. 새로고침 후에도 서버 제한은 그대로 적용된다.
정상 로그아웃이 확인되면 로그인 화면으로 돌아간다. 별도의 완료 안내를 표시하지 않는다. 세션 만료와 다른 기기에서 종료된 세션에는 기존 안내를 사용한다.
요청 실패·타임아웃·응답 불확실 시 자동 재발송하지 않고 서버 대기 정보가 없으면 임의 카운트다운을 표시하지 않는다. 새 challenge가 수락되지 않았으면 코드 검증을 허용하지 않는다.
코드 검증의 429는 검증 버튼과 발송 모두 Retry-After까지 막는다. 검증 결과가 네트워크/5xx 등으로 불확실하면
challenge를 비우고 연결 확인 상태에서 서버 세션만 재조회한다. 소비됐을 수 있는 OTP를 자동/무조건 재제출하지 않는다.
백엔드는 오답·만료를 모두 OTP_INVALID로 응답한다. 임의의 별도 서버 오류를 만들지 않고, 프론트의 알려진 5분 만료만 별도 안내한다.

## 로컬 실행과 Google 복귀

1. 기존 서버 `.env`와 Compose 개발 PostgreSQL은 백엔드 실행 문서대로 준비한다. 실메일·Google LIVE는 별도 승인 작업이다.
2. 서버의 기본 Google 성공은 기존 `/api/v1/auth/session`, 실패는 기존 `/auth/google/failure`를 유지한다.
   PWA 복귀를 사용할 때만 서버 실행 환경에 `AUTH_FRONTEND_RETURN_URI=http://localhost:3000/auth/complete`를 명시한다.
   실제 `.env`는 이번 작업에서 바꾸지 않았다. local 프로필의 이 값은 위 주소만 허용하고 실패는 같은 origin의 `/auth/failed`다.
3. 기존 Google Console LOGIN 콜백 `http://localhost:8080/login/oauth2/code/google`는 그대로다.
   CONTACT/LINK 콜백과 이번 LOGIN 복귀를 혼용하지 않으며 GOOGLE_REAUTH_ENABLED=false를 유지한다.
4. 프론트 저장소에서 `npm run dev`, 브라우저는 **http://localhost:3000/** 를 사용한다.
   `/api`와 Google 시작 경로는 Vite가 `http://127.0.0.1:8080`으로 전달하고, Google 콜백은 기존 8080으로 돌아온다.
   host-only SESSION은 localhost 호스트에서 포트 사이에 유지된다([RFC 6265 §8.5](https://datatracker.ietf.org/doc/html/rfc6265#section-8.5)). 브라우저에서 localhost와 127.0.0.1/LAN IP를 섞지 않는다.
5. 프론트 복귀는 고정 경로만 사용한다. 임의 next/returnUrl·OAuth code/state/token을 복귀 URL에 넣지 않는다.
   complete 경로만으로 성공하지 않고 session을 다시 확인한다. 실패 복귀도 실제 로그인 성공으로 추정하지 않는다.

기존 Vite host:true LAN 데모 설정은 유지했다. iPhone/LAN Google 인증·HTTPS는 이번에 검증하지 않았다.
Vite 프록시는 개발 전용이다. 운영은 동일 호스트 HTTPS에서 `/api`·OAuth 시작/콜백을 백엔드로 라우팅하고,
프론트 고정 `/auth/complete`·`/auth/failed`는 SPA로 라우팅해야 한다. 비로컬 복귀 설정은 명시적 HTTPS 고정 경로만 허용한다.
임의의 다른 호스트 CORS·쿠키 Domain 공유·Secure/SameSite 완화는 추가하지 않았다. 운영은 별도 검증 대상이다.

<a id="데모-데이터와-검증"></a>

## 대표 이메일 변경과 EMAIL 로그인 주소 교체

계정 설정은 변경 확인 시 받아 둔 신원 ID와 연락처 버전을 서버에 보낸다. 연락처 변경 폼의 주소와 OTP는 메모리에만 두고 변경 성공 뒤 현재 계정 및 새 CSRF·연락처·신원 목록을 다시 읽는다. 서로 다른 탭이나 기기가 먼저 변경하면 기존 서버 증명을 확인한 뒤 사용자가 직접 다시 선택한다. 요청이 불확실할 때는 쓰기 대신 계정 조회로 현재 상태를 확인한다. [서버 인증 HTTP](../../../overload-server/docs/api/authentication.md) · [현행 설정 화면](../product/ui-ux.md#계정-설정-상세)

## 인증 검증

제품 경로는 현재 계정 인증과 워크스페이스를 사용한다. 구형 `/demo`와 `overload.core.v1`은 제품 경로에서 제거됐다. 합성 인증 fixture는 테스트 클래스패스 또는 격리된 검토 진입점에서만 사용한다.

현행 npm·Gradle 명령과 격리 Chrome·PostgreSQL 검증은 [테스트 환경](../../../overload-server/docs/engineering/test-environment.md)을 따릅니다. 오프라인 재실행은 [진행 운동의 로컬 보호](frontend.md#12-진행-운동의-로컬-보호-및-복원)를 적용합니다.

## Task 007-1D-2A: 계정·대표 이메일·재인증

기존 AuthController 안의 `account` 상태를 사용하고 별도 인증 저장소를 만들지 않는다.
연결된 수단은 GET `/api/v1/auth/identities`의 소문자 provider로 표시하며 UUID는 내부 동작에만 사용한다.
GET `/api/v1/auth/reauth/email/contact`의 VERIFIED/REQUIRED와 `maskedEmail`만 표시한다.
원문 주소·Google sub/issuer·토큰을 수신 DTO의 추가 필드에서 복사하지 않는다.
서버의 `d•••@g•••.com` 마스크와 UUID/provider 형식을 검증한다. 로그인 OTP 화면과 공개 체험
계정에는 공통 표시 함수를 사용하며, 입력·주소 수정 중에는 사용자가 입력한 원문을 표시한다. 계정
조회로 받은 데이터에는 원문 이메일이 없다. [서버 연락처 계약](../../../overload-server/docs/engineering/reauthentication-email.md)

- 일반 재인증: POST `/api/v1/auth/reauth/email/request` `{}` → 202 challengeId.
- 최초 등록 발급: POST `/api/v1/auth/reauth/email/registration/request` `{candidateId}` → 202 challengeId.
- 검증: 각 경로의 `/verify`에 `{challengeId,code}`, 등록만 candidateId 추가 → 204.
- 등록 취소: POST `/api/v1/auth/reauth/email/registration/cancel` `{}` → 204 후 서버 상태 재조회.

일반 이메일 재인증은 서버의 현재 VERIFIED 대표 연락처를 사용한다. 발급은 `{}`, 검증은 `{challengeId,code}`만 받으며 수신 주소/userId/identityId를 보내지 않는다. identityId는 null이어도400 INVALID_REQUEST다. 아래 Google CONTACT form과 EMAIL/Google unlink에서 사용하는 identityId는 별도 현행 계약이다.
모든 쓰기 전에 같은 UUID의 서버 세션·새 CSRF·서버 연락처/후보를 확인한다.
검증 성공 후 회전된 세션 UUID가 같은지 다시 확인하고 CSRF와 계정 데이터를 새로 조회한다.
204 이후 조회 실패/네트워크·5xx 등 결과 불확실은 challenge를 버리고 연결 확인 상태로 전환한다.
성공으로 추정하거나 소비됐을 수 있는 OTP를 자동 재제출하지 않는다.

OTP는 메모리 전용이고 입력은 제출/닫기/후보 변경/화면 종료 시 비운다. 5분/60초/5회와 Retry-After를 안내하며
클릭 직렬화·발급/검증 대기를 적용한다. 화면을 닫았다 다시 열어도 같은 메모리의 발급 대기는 유지한다.
전체 새로고침 이후 제한은 서버가 최종 판단한다. 자동 발송/재발송은 없다.
401 OTP_INVALID는 오답/만료/바인딩 오류이며 로그아웃으로 단정하지 않는다. 인증 세션 401은 비로그인이다.
계정 GET 5xx/네트워크 오류는 재조회 안내이며 정상 비로그인과 구분한다.

대표 이메일이 REQUIRED이고 후보가 없으며 연결된 Google 신원이 하나이면 **Google로 등록 이메일 확인**을 누르는 한 번의 동작으로 CONTACT를 시작한다.
같은 서버 세션을 확인하고 새 CSRF를 받아 `<form method="post" action="/oauth2/contact/google">`의 숨은 `identityId`와 `_csrf`를 채워 브라우저에서 제출한다.
준비부터 탐색까지 중복 제출을 막는다. 준비 오류는 기존 계정 오류 처리로 안내하고 다시 누를 수 있게 한다.
OAuth 시작은 기존 브라우저 POST를 사용한다. [WORK 15 Phase D 결정](../product/Overload_UI_Decision_Log_v0.9.md#work15-phase-d)
Vite는 이 경로도 기존 loopback API target에 프록시한다.
서버에 `AUTH_CONTACT_FRONTEND_RETURN_URI=http://localhost:3000/account/contact/complete`를 명시한 경우
확인 성공/실패는 각각 고정 complete/failed 경로로 복귀한다. 기존 LOGIN 복귀 설정과 독립적이다.
복귀 URL은 인증 근거가 아니며 session/identities/contact를 다시 조회하고 `/account`로 URL을 정리한다.
후보만 있으면 계속 REQUIRED다. 사용자가 후보 발급을 요청하고 OTP를 검증해야 VERIFIED가 된다. 후보가 생긴 뒤에는 기존 등록 취소를 사용할 수 있다.
EMAIL-only REQUIRED는 정상 EMAIL OTP 재로그인으로 실제 소유권을 다시 입증하도록 안내하며 새 등록 API를 만들지 않는다.

연락처 응답의 `emailProof`는 서버가 현재 세션과 대표 주소에 대해 검증한 `verifiedAt`·`valid`·`expiresAt`·`checkedAt`이다. 재인증 성공 후 회전된 세션으로 이를 읽고, 화면 재진입이나 복귀에서도 다시 읽는다. `이메일 재인증 상태`는 현재 보안 설정 변경 권한을 표시한다. 유효한 증명에 서버 기준 `MM:SS`를 표시하고, 만료되거나 서버가 효력을 거둔 경우 `재인증 필요`로 전환한다. 계정 설정을 보고 있으면 기존 소유권 검증을 사용해 30초 간격과 화면 복귀 시 유효한 증명을 읽기 전용으로 다시 확인한다. 만료나 효력 상실에 별도의 알림을 띄우지 않는다. 일반 Google 로그인, 대표 이메일 등록 시각, 다른 기기 증명은 표시 근거가 아니다. 진행 중 응답의 계정·세대 검사는 유지한다.

320px 약관은 인증 전용 `.auth-legal` 세로 배치를 사용하며 375px 이상은 기존 가로 배치를 유지한다.
공통 `.row > button`, 운동 소스/데모 저장소/Task 005.5 목업은 변경하지 않는다.
CONTACT 시작 자체가 CSRF/신원 오류로 거절되면 서버 JSON이 브라우저에 표시될 수 있다. 뒤로 돌아와 서버 상태를 재조회한다.
CSRF 우회나 일반 LOGIN 실패 처리로 기존 인증 세션을 폐기하는 대안은 사용하지 않는다.

실제 Google/Resend/개발 DB는 이번 구현 테스트에서 사용하지 않는다.

## Task 007-1D-2B: 로그인 수단 관리

같은 AuthController/AccountState에 해제 확인과 Google LINK form의 메모리 상태만 추가했다.
IdentityManagement는 기존 카드·Dialog·버튼·#3B82F6을 재사용한다. 대표 이메일 VERIFIED와 EMAIL 연결 상태는 별도다.

| 동작 | 요청 | 완료 확인 |
|---|---|---|
| 대표 이메일의 EMAIL 로그인 연결 | POST /api/v1/auth/identities/email/link, 빈 JSON | 201 LINKED 또는 200 ALREADY_LINKED의 id/provider 검증 후 재조회 |
| 자기 EMAIL/Google 해제 | POST /api/v1/auth/identities/{email,google}/unlink, identityId만 | 사용자 최종 확인 → 204 → 대상 부재 재조회 |
| Google 추가 연결 | HTML form POST /oauth2/link/google, _csrf만 | 고정 React 복귀 후 session/identities/contact 재조회 |

쓰기 전후 서버 세션 UUID·세대 번호를 검사하고 fresh CSRF를 사용한다. 서버가 EmailOwnershipProof를 최종 검사한다.
대표 이메일의 `emailLoginLinked`가 참이면 상태 확인에서 조회만 실행한다. 거짓이면 명시적인 대표 이메일 로그인 연결 요청을 제공한다. 서버가 민감한 변경을 최종 인가한다. EMAIL_OWNERSHIP_PROOF_REQUIRED에서는 기존 카드에서 재인증하며
OTP 완료 후에도 자동으로 연결·해제를 재실행하지 않는다. 사용자에게 다시 선택받는다.
해제 확인에는 새 가입 가능성·이전 계정 데이터 접근 불가·대표 연락처/운동 보존·다른 기기 세션 미철회를 안내한다.
마지막 수단의 실제 가용성은 서버 409 LAST_LOGIN_IDENTITY를 따른다. 단순 provider 개수로 허용 여부를 추측하지 않는다.

타 계정 EMAIL 소유 충돌은 409 IDENTITY_ALREADY_OWNED이며 자동 병합 불가를 안내한다.
401 세션 만료, 403 CSRF, 404 대상 부재, 409 세대 변경, 503 사용 불가를 구분하고 POST는 재시도하지 않는다.
네트워크·시간 초과·응답 불일치·5xx로 쓰기 결과가 불확실하면 읽기 전용으로 계정 정보를 확인하고
성공을 단정하지 않는다. 후속 조회도 실패하면 오래된 계정 데이터를 숨긴다.

LINK 복귀 설정: 서버 프로세스에 AUTH_LINK_FRONTEND_RETURN_URI=http://localhost:3000/account/link/complete.
실패는 고정 /account/link/failed이며 URL에 사유나 인증정보를 싣지 않는다. React는 구체적 실패 원인을 추정하지 않는다.
Google 신원이 이미 있으면 ‘현재 연결 상태를 다시 확인’했다고만 안내하며 이번 새 연결의 대상을 추측하지 않는다.
인증/CSRF 필터·비활성 LINK의 시작 거절은 기존 JSON일 수 있으며 뒤로 돌아와 다시 조회한다. 우회하지 않는다.
Google Console의 LINK 콜백은 localhost:8080/login/oauth2/code/google-link로 별도 유지한다.

같은 provider의 신원은 여러 개 존재할 수 있다. 안전한 표시 계약이 없으므로 복수 신원의 임의 해제를 제공하지 않는다.
같은 이유로 Google-contact 대상이 복수이면 임의 첫 신원을 고르지 않는다.
로그아웃·다른 사용자·뒤로가기·새로고침·bfcache 복귀는 해제 확인과 LINK 준비 상태를 폐기하고 서버를 재조회한다.
UUID는 내부 선택값이며 URL/표시용으로 쓰지 않는다. OTP·CSRF·계정 상태를 브라우저 영구 저장소에 저장하지 않는다.
데모 데이터·공통 운동 CSS·로그인 목업·320px 약관 수정·기존 LOGIN/CONTACT 정책은 유지한다.

격리 브라우저 재현은 node tests/fixtures/identity-browser.mjs로 실행하고 localhost:18081에서 시나리오를 선택한다.
이는 테스트 전용 loopback fake API이며 DB·Google·메일에 연결하지 않는다. Ctrl+C로 종료한다.

## 세션과 계정 등급

`AuthApi.session`은 서버 `GET /api/v1/auth/session`의 `userId`와 `tier`를 검증한다. 공개 체험 세션은 `tier: "TEST"`, `publicDemo: true`, 기기 UUID를 받는다. `AuthController`가 인증 메모리 상태에 등급을 보관하고 세션과 소유권을 재확인할 때 갱신한다. 설정 메인은 이 값을 계정명 옆에 표시한다. 공개 체험 주소는 기존 이메일 화면에서 **데모 시작하기**로 제출한다. 전용 POST 이후 새 세션의 TEST 등급과 서버 발급 기기를 확인하고 CSRF를 다시 읽는다. 일반 이메일과 지정 내부 계정은 기존 OTP 경로를 사용한다. [서버 판정과 응답](../../../overload-server/docs/engineering/security-session.md#계정-등급과-기능-권한)
