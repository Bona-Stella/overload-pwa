# 서버 세션 인증 — Task 007-1D-1 / 1D-2A

`/`는 실제 인증 API를 사용하는 React 화면이다. 최종 로그인 여부의 근거는 GET session의 서버 응답뿐이다.
`/account`에서 이메일 변경, Google 연결 또는 해제와 로그인 기기를 관리한다. [WORK 02-F 인증 API](../../../overload-server/docs/api/authentication.md)를 적용한다.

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

카탈로그 전용 개발 계정은 로그인과 로그인 이메일 재인증에서 같은 6자리 테스트 코드를 사용한다. 서버가 발급 응답의 localCode 값을 true로 보내면 고정 코드 안내와 즉시 재요청을 표시한다. 일반 이메일의 재발급 대기, 챌린지 만료와 검증 제한은 기존 계약을 따른다. 민감 작업은 기존 재인증 화면과 최종 확인을 거친다. 지정 환경과 계정, 검증용 이메일 소유 증명은 Backend에서 관리한다. [전용 개발 계정 설정](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-05-local-account)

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
요청 중 중복 클릭을 막고 일반 OTP의 5분 유효시간을 표시한다. 로그인·재인증·변경의 일반 발급은 서버 `requestWait`의 `retryAt`과 `checkedAt` 차이를 사용한다. 재전송 간격은 버튼에 초 단위로 표시하고, 요청 횟수 제한은 별도 안내에 분·초 단위로 표시한다. 서버는 적용 중인 제한 중 가장 늦은 해제 시각을 반환한다. 지정 고정 OTP는 발급·재발급 대기 없이 챌린지 만료와 검증 시도 보호를 적용한다. [지정 OTP 정책](../../../overload-server/docs/engineering/email-otp.md#지정-카탈로그-개발-계정의-공통-이메일-otp)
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
   LINK 콜백과 이번 LOGIN 복귀를 혼용하지 않으며 GOOGLE_REAUTH_ENABLED=false를 유지한다.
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

## WORK 02-F 계정과 재인증

서버가 보낸 단일 이메일의 마스크와 Google 연결 상태를 표시한다. 별도 등록·EMAIL 해제·다중 연결·상시 재인증 상태 카드는 없다. Google 주소를 따로 수집하지 않는다. 공개 체험은 전용 제한을 유지한다.

- 로그인은 기존 워드마크와 문서 안내를 유지한다. 서버가 Google 추가 확인으로 돌려보내면 익명 시도를 조회한다. 기존 계정 안내에서 취소 또는 인증코드 요청을 선택한다. 소유권이 불확실한 주소는 직접 입력하고 인증 후 기존 계정에 연결될 수 있음을 안내한다.
- 변경·연결·해제 진입 시 세션과 이메일 증명을 다시 읽는다. 10분 증명이 없으면 같은 카드 안에서 기존 주소 OTP를 확인하고 선택한 단계로 돌아간다. 운동 초기화·탈퇴도 기존 증명 화면에서 복귀하며 최종 실행에 별도 확인이 필요하다.
- 이메일 변경은 새 주소 입력 후 마스킹 주소와 코드 입력으로 교체한다. 취소와 확인은 동등한 폭으로 배치한다. 일반 OTP는 5분, 최대 5회이며 재전송 대기는 서버 응답으로 표시한다. 취소 시 미완료 코드를 폐기한다. 응답 유실 시 상태를 재조회한다.
- Google 연결은 CSRF 헤더로 같은 출처에 POST하고 Google 인가 주소만 최상위 탐색한다. form-action은 self로 유지한다. 콜백 후 서버 신원을 확인한다. 해제는 확인한 Google ID가 유지되는지 재검사한다.
- 0.15.63 미만은 이전 CONTACT·EMAIL 계약을 사용한다. 가입 임시 상태 정리를 포함한 0.15.64를 공통 검수 최소 지원 버전으로 지정한다. 기존 세션·IndexedDB·전송 대기 운동을 보존하고 기존 업데이트 보호를 따른다.

## 세션과 계정 등급

`AuthApi.session`은 서버 `GET /api/v1/auth/session`의 `userId`와 `tier`를 검증한다. 공개 체험 세션은 `tier: "TEST"`, `publicDemo: true`, 기기 UUID를 받는다. `AuthController`가 인증 메모리 상태에 등급을 보관하고 세션과 소유권을 재확인할 때 갱신한다. 설정 메인은 이 값을 계정명 옆에 표시한다. 공개 체험 주소는 기존 이메일 화면에서 **데모 시작하기**로 제출한다. 전용 POST 이후 새 세션의 TEST 등급과 서버 발급 기기를 확인하고 CSRF를 다시 읽는다. 일반 이메일과 지정 내부 계정은 기존 OTP 경로를 사용한다. [서버 판정과 응답](../../../overload-server/docs/engineering/security-session.md#계정-등급과-기능-권한)
