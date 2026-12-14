# OVERLOAD WORK 15 Phase A · Google 인증 실연동 준비 상태

**2026-12-14 KST · NOT READY · 현재 공통 검수 환경에서 Google 로그인 시작 불가**

PC 4175와 LAN HTTPS 4176은 응답한다. 공통 검수 실행기는 Google 로그인을 명시적으로 비활성화하며, 고정 콜백과 PWA 복귀도 공통 주소에 맞춰져 있지 않다. 기존 서버 `.env`에는 Google 웹 클라이언트 ID·Secret과 PC용 콜백 설정이 남아 있다. Console에서 그 클라이언트가 유효한지 먼저 확인하고, 승인된 격리 DB에서 기존 `localhost:3000 → localhost:8080` 경로를 재사용하는 것이 가장 작은 보완이다. iPhone 실연동에는 현재 LAN 사설 IP와 별개의, Google 규칙에 맞는 HTTPS 호스트가 필요하다. 현재 조합의 실 Google 검증 상태는 **UNVERIFIED**다.

## 1. 저장소와 실행 환경

| 항목 | 2026-12-14 확인 결과 |
| --- | --- |
| PWA | `main` / `cb170ab`, 패키지와 잠금 파일 `0.9.8`. 작업 시작 시 작업 트리·인덱스에 변경 없음. |
| Backend | `main` / `1ea8129`, 작업 시작 시 작업 트리·인덱스에 변경 없음. 현재 빌드 설정의 Spring Boot는 4.1.3이며 OAuth2 Client와 Spring Session JDBC를 사용한다. |
| PC `http://127.0.0.1:4175/` · LAN `https://192.168.0.3:4176/` | **PASS · 공개 확인 범위.** 양쪽에서 `/api/v1/health` 200 `UP`, `/release.json` 200 `0.9.8`, `/api/v1/app-version` 200, 최신 `0.9.8`·최소 `0.4.1`. LAN은 기존 검수 CA로 IP와 TLS 연결을 검증했다. iPhone의 CA 신뢰 상태는 별도다. |
| 공통 Spring·DB | 기존 실행 메타데이터는 Backend `0.0.1-SNAPSHOT`·스키마 75를 표시했다. PostgreSQL 18.6·Flyway V75 성공 75건 및 제어 Worker `0.9.8`은 WORK 14의 직접 확인 기록을 인용한다. 이번에는 DB와 인증 세션을 조회하지 않았다. |
| 별도 PC OAuth 개발 경로 | 조사 시 `3000` 및 `8080`에서 리스너를 관측하지 않았다. 대상 DB와 런타임 설정을 정한 후 별도로 실행해야 한다. |

[Frontend 현황](../frontend.md#87-v09-적용-범위와-구현-상태) · [Backend 현황과 빌드 규칙](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황) · [공통 환경 안내](../../../scripts/review/COMMON-REVIEW.md) · [WORK 14 실행 환경 및 DB 증거](WORK14-PHASE-A-SESSION-RECOVERY-AUDIT.md#1-조사-기준과-실제-환경)

## 2. A-01 · 환경변수와 OAuth 등록

| 설정 | 필수 여부와 동작 | 서버 `.env` 확인 결과 |
| --- | --- | --- |
| `GOOGLE_OIDC_ENABLED` | LOGIN·LINK·CONTACT를 켜는 필수 활성화 값. 생략 시 비활성. | `false` |
| `GOOGLE_CLIENT_ID` | 활성 시 필수. 등록 ID `google`의 웹 클라이언트 자격 증명. | 설정 있음. 서버 검사가 요구하는 형식과 일치. |
| `GOOGLE_CLIENT_SECRET` | 활성 시 필수. 서버에서만 Code 교환에 사용. | 비어 있지 않음. Google에서의 유효성 미확인. |
| `GOOGLE_REDIRECT_URI` | 순수 `local`에서는 생략·빈 값 허용. 지정 시에도 `http://localhost:8080/login/oauth2/code/google`만 허용. 비로컬 및 `local`+운영 프로필은 정확한 경로의 명시적 HTTPS URI 필요. | 승인된 로컬 URI와 일치. |
| `AUTH_FRONTEND_RETURN_URI` | 선택. PWA 로그인 복귀 검수에는 지정 필요. 로컬은 `http://localhost:3000/auth/complete` 고정. | 미설정 |
| `AUTH_CONTACT_FRONTEND_RETURN_URI` | 선택. CONTACT PWA 복귀 검수에는 지정 필요. 로컬은 `http://localhost:3000/account/contact/complete` 고정. | 미설정 |
| `AUTH_LINK_FRONTEND_RETURN_URI` | 선택. LINK PWA 복귀 검수에는 지정 필요. 로컬은 `http://localhost:3000/account/link/complete` 고정. | 미설정 |
| `GOOGLE_REAUTH_ENABLED` | Google 최근 재인증 전용 선택 플래그. 기본 비활성. 상위 OIDC 플래그도 활성이어야 작동. | 미설정 |

- 조사 셸의 Process·User·Machine 환경과 PWA `.env.local`에는 위 8개 키가 없었다. 서버 `.env.catalog-dev`에서는 두 플래그가 `false`이고 나머지 여섯 키는 미설정이다. 표의 파일 상태는 ID 형식, 비어 있는지 여부 및 문서상 로컬 URI와의 일치 여부로만 확인했다.
- 일반 Spring `local`은 `OVERLOAD_LOCAL_ENV_FILE`이 가리키는 파일을 읽고 기본 파일명은 서버 루트의 `.env`다. 공통 검수는 다른 경로를 사용한다. Node 실행기가 상속된 `GOOGLE_*`·`AUTH_*` 등을 거부하고 지정 검수 설정을 Java에 표준 입력으로 전달한다. Spring 검수 클래스패스의 local 설정이 개인 `.env` import를 제외하며, 검수 엔트리포인트가 두 Google 플래그를 명령행에서 모두 `false`로 고정한다. 공통 실행 프로세스에 Google 자격 증명을 주입하는 경로가 없다. 파일에 남은 자격 증명과 공통 런타임 적용 여부는 별개다.
- 등록은 Spring의 `CommonOAuth2Provider.GOOGLE`을 사용하는 메모리 등록소다. `authorization_code`, `openid email profile`, 공식 Google authorization·token·JWKS 및 issuer를 사용한다. 활성화 시 필수 값이나 콜백 형식이 잘못되면 기동이 실패한다. LINK·CONTACT·REAUTH는 같은 웹 클라이언트를 쓰며 내부 등록 ID와 콜백 경로를 각각 분리한다. 공급자 주소를 바꾸는 제품용 환경변수는 없다.
- `EMAIL_LOGIN_ENABLED`(기본 `true`)와 OTP 메일·발송기 준비 여부는 독립된 이메일 설정이다. UNLINK에서 남은 이메일 로그인 수단이 실제 사용 가능한지 판정할 때만 관련된다. `AUTH_TRUSTED_PROXY_IPS`는 인증 제한에 쓰는 신뢰 프록시 설정이며 Google 콜백이나 Frontend 복귀 주소를 결정하지 않는다.

[Spring 등록](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleClientConfiguration.java) · [고정 복귀 구현](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleFrontendReturn.java) · [로컬 설정](../../../../overload-server/src/main/resources/application-local.yaml) · [공통 실행기](../../../scripts/common-review.mjs) · [검수 프로필 오버레이](../../../../overload-server/src/test/resources/application-local.yaml) · [Spring 검수 엔트리포인트](../../../../overload-server/src/test/java/com/overload/testfixture/CommonReviewEnvironment.java)

아래 콜백은 Google이 브라우저를 돌려보내는 주소다. PWA 복귀는 Spring이 콜백 처리 후 보내는 두 번째 이동이다. 비로컬에서 PWA 복귀를 지정하려면 해당 고정 경로와 HTTPS 기본 포트 또는 443을 사용해야 한다. 기본 도착점은 Spring의 자체 조회·오류 경로다.

| 기능 | 시작 → 등록 대상 PC 콜백 | 선택적 PWA 성공 / 실패 | PWA 복귀 미설정 시 성공 / 실패 |
| --- | --- | --- | --- |
| LOGIN | `GET /oauth2/authorization/google?deviceId={UUID}` → `http://localhost:8080/login/oauth2/code/google` | `/auth/complete` / `/auth/failed` | `/api/v1/auth/session` / `/auth/google/failure` |
| CONTACT | CSRF + `POST /oauth2/contact/google` → `http://localhost:8080/login/oauth2/code/google-contact` | `/account/contact/complete` / `/account/contact/failed` | `/api/v1/auth/reauth/email/contact` / `/auth/google/contact/failure` |
| LINK | CSRF + `POST /oauth2/link/google` → `http://localhost:8080/login/oauth2/code/google-link` | `/account/link/complete` / `/account/link/failed` | `/api/v1/auth/identities` / `/auth/google/link/failure` |
| Google 최근 재인증 | CSRF + `POST /oauth2/reauth/google` → `http://localhost:8080/login/oauth2/code/google-reauth` | PWA 진입·복귀 전용 UI 없음 | `/api/v1/auth/session` / `/auth/google/reauth/failure` |
| UNLINK | CSRF + `POST /api/v1/auth/identities/google/unlink` | 기존 계정 화면에서 재조회 | 성공 `204`, Google 콜백 없음 |

공통 검수에서 Google 버튼 렌더링은 서버 활성 여부와 독립적이다. 소스 계약상 비활성 LOGIN 시작은 `503 GOOGLE_LOGIN_UNAVAILABLE`이다. 이번 Phase의 공개 HTTP 점검에는 OAuth 시작·콜백 호출을 넣지 않았다. 공통 게이트웨이는 `/api/*`와 `/oauth2/*` 시작 경로를 프록시하지만 `/login/oauth2/*`와 `/auth/google/*`를 Spring으로 전달하지 않는다. 고정 로컬 복귀도 4175·4176을 받지 않는다. 따라서 플래그 하나의 변경으로 공통 주소의 왕복 흐름이 열리지 않는다. [인증 API](../../../../overload-server/docs/api/authentication.md#google-브라우저-플로우) · [공통 게이트웨이 경로](../../../scripts/home-review-access.mjs) · [기존 Vite 개발 프록시](../../../vite.config.ts)

## 3. A-02 · 로그인·신규 가입과 세션

1. 비로그인 화면의 **Google로 계속하기**는 IndexedDB의 기기 UUID를 구한 뒤 동일 출처의 시작 경로로 최상위 탐색한다. 활성 서버는 Spring Security의 브라우저 Authorization Code 요청을 만들고 Google로 302를 보낸다. 일반 LOGIN은 계정 선택 화면을 강제하지 않아 Google 세션과 동의 상태에 따라 선택·동의가 생략될 수 있다. 앱에서 이미 로그인한 상태의 일반 Google 시작·콜백은 `409 LOGOUT_REQUIRED`로 기존 계정을 보호한다.
2. JDBC의 임시 익명 세션에 일회성 `state`, OIDC `nonce`, PKCE S256 요청, 시작 시점의 기기 UUID와 로그인 세대를 결합한다. 일치하는 콜백만 상태를 소비한다. 서버가 Code를 교환하고 Spring이 ID Token의 RS256/JWKS 서명, issuer, audience/azp, 필수 subject·만료·발급 시각과 nonce를 검증한다. Google API·UserInfo 호출과 영구 OAuth 토큰 저장은 사용하지 않는다.
3. 검증된 `(google, https://accounts.google.com, sub)`로 기존 계정을 로그인시키거나 신규 계정·신원·기본 휴식 및 분석 설정을 원자적으로 만든다. 전역 신원 유일 제약과 경쟁 처리로 같은 Google 신원은 한 계정만 만든다. 이메일 주소가 같아도 EMAIL 신원과 Google 신원은 자동 연결·병합되지 않는다. Google-only 가입 직후 대표 재인증 이메일은 OTP 등록 전까지 미확인이다.
4. 서버는 임시 OAuth principal을 JDBC에 저장하지 않는다. 임시 세션을 폐기하고 Overload UUID principal의 새 JDBC 세션을 발급한 뒤 저장 결과를 재조회하고 같은 계정의 기기 멤버십을 등록한다. PWA 정상 진입 뒤 실행 환경을 `PATCH /api/v1/auth/devices/current`로 관찰한다. 일반 계정의 만료는 최초 로그인부터 90일이며 활동으로 연장되지 않는다.
5. 성공 복귀에서 PWA는 세션 조회와 새 CSRF로 확인한다. 취소·프로토콜·세션 저장 실패는 고정 실패 안내로 보내고 URL에 토큰과 공급자 오류 내용을 전달하지 않는다. Google이 직접 오류 페이지를 띄우는 경우에는 앱 콜백이 없을 수 있다. 브라우저 뒤로가기·재진입은 현재 세션 재조회로 복구한다. 정상 로그아웃은 CSRF 보호 POST 및 후속 세션 401로 확인하며 미전송 운동 보호를 적용한다. 로그아웃은 Overload 현재 세션 종료다.

[PWA 버튼과 흐름](../../../src/features/auth/LoginScreens.tsx) · [복귀·로그아웃 Controller](../../../src/features/auth/controller.ts) · [Google OIDC 필터](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleOidcSecurity.java) · [계정 프로비저닝](../../../../overload-server/docs/engineering/account-provisioning.md) · [정상 세션과 기기 계약](../../../../overload-server/docs/engineering/security-session.md)

## 4. A-03 · Google 인증 수단 관리와 이메일 의존성

| 기능 | 현재 구현과 결과 | 실제 이메일이 필요한 지점 |
| --- | --- | --- |
| LINK | PWA 계정 설정에서 CSRF 폼을 준비하고 Google 계정 선택을 요청한다. 현재 Overload 세션, VERIFIED 대표 이메일 및 해당 세션의 최근 10분 소유 증명을 전제로 하며 콜백에서 원본 세션·증명·요청 유효성을 다시 검사한다. 자기 계정에 같은 신원이 있으면 중복 연결 없이 처리한다. 타 계정의 Google issuer/sub는 귀속을 유지한 채 거절한다. 기본 API는 `409 IDENTITY_ALREADY_OWNED`, PWA 복귀는 일반화된 실패 안내다. 새 가입이나 세션 회전은 없다. | 유효한 이메일 proof가 없으면 대표 이메일의 등록 OTP 또는 재인증 OTP가 선행한다. 이미 유효하면 LINK 자체는 메일을 발송하지 않는다. |
| UNLINK | PWA의 명시적 해제 확인 후 인증·CSRF·대표 이메일 proof·본인 신원·남은 수단의 실제 가용성을 검사한다. 후보를 정리하고 대상 신원만 해제하며 대표 이메일·원래 계정을 유지한다. 마지막 사용 가능한 수단이면 `LAST_LOGIN_IDENTITY`로 거절한다. Google OIDC 비활성이어도 EMAIL이 사용 가능하면 기존 Google 수단을 해제할 수 있다. Google 신원이 여럿일 때 현 UI는 임의 대상을 골라 해제하지 않는다. | LINK와 같은 이메일 proof 선행 조건. 해제 자체에는 Google 탐색과 추가 발송이 없다. |
| CONTACT 후보 확인 | 대표 이메일 미등록 계정에서 PWA는 연결된 Google 신원이 정확히 하나일 때 진행한다. 서버는 선택된 기존 소유 신원과 콜백 issuer/sub의 일치, 문자열 이메일과 불리언 `email_verified=true`를 확인한다. 후보만 만들며 화면 상태는 여전히 `REQUIRED`다. 다른 Google 계정·취소·유효하지 않은 클레임은 등록으로 이어지지 않는다. | 후보 확인까지는 발송이 없다. 별도 **인증코드 요청**이 `CONTACT_ENROLL` 메일을 발송한다. OTP 검증이 VERIFIED 등록과 현재 세션 회전, 최근 이메일 proof를 함께 완료한다. |
| 대표 이메일 OTP 재인증 | 현재 VERIFIED 주소를 서버가 선택한다. 화면의 주소나 Google 클레임으로 대상을 바꿀 수 없다. OTP 검증 후 회전된 JDBC 세션과 대표 연락처에 증명을 연결한다. EMAIL OTP 정상 로그인은 자기 EMAIL 신원을 입증하며 해당 가입자의 최초 연락처 등록에도 쓰인다. | 발급·수신·검증과 실제 발송기는 WORK 16에서 검수한다. |

Google LOGIN과 CONTACT만으로 LINK/UNLINK의 이메일 소유 증명은 발급되지 않는다. LINK·CONTACT의 임시 OAuth 요청 제한은 5분이다. 이 구간과 이메일 증명의 10분을 별개로 검수한다. [로그인 수단 계약](../../../../overload-server/docs/engineering/google-identities.md) · [대표 이메일 계약](../../../../overload-server/docs/engineering/reauthentication-email.md) · [PWA 인증과 계정 화면](../authentication.md) · [제품 요구사항](../../product/requirements.md) · [승인 결정](../../product/Overload_UI_Decision_Log_v0.9.md#pwa-auth-policy)

## 5. A-04 · Google 최근 재인증의 정책과 선택지

Task 007-1C-3B-2는 이미 로그인한 사용자가 연결된 Google 신원을 방금 다시 인증했는지 검증하는 실험 경로다. 다른 신원이나 새 계정을 허용하지 않는다. 두 플래그를 켜면 현재 세션의 CSRF 보호 POST와 `identityId`를 받아 전용 콜백을 처리한다. 성공하면 JDBC 세션 ID·CSRF를 회전하고 기존 계정 및 90일 절대 만료를 유지한다. 취소·신원 불일치·검증 실패는 가능한 범위에서 원본 세션을 보존한다. 현재 PWA의 버튼·폼·API 호출 및 제품 사용처는 확인되지 않았다.

서버는 `auth_time`을 essential claim으로 요청하고 표준 OIDC의 `max_age=0`을 보낸다. 검증 전 원본 클레임이 비음수 정수인지 확인한다. 요청 시작 초 이상, 현재보다 최대 60초 미래, 요청 시작부터 5분 미만, 서버 시계 역행 없음, 동일 Google issuer/sub 및 원본 세션·일회성 state가 조건이다. 인정 시각은 서버 현재 시각을 넘기지 않으며 기존 `reauthenticatedAt`보다 뒤로 되돌리지 않는다. 최근 Code·`iat`·계정 선택·동의로 대체할 수 없다. [Google 재인증 계약](../../../../overload-server/docs/engineering/google-reauthentication.md) · [시간 판정 구현](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleAuthenticationTime.java)

Google의 현행 Security Bundle 문서는 `auth_time` 요청 방법과 **게시·검증된 앱 및 Session age claims 설정**을 명시한다. 이 값은 기존 Google 인증 사건의 시각이다. 같은 문서는 앱이 Google 계정의 재인증을 요청해 강제하는 기능을 Google이 지원하지 않는다고 설명한다. OIDC 표준의 `max_age=0` 의미와 실제 Google 지원은 구분해야 한다. 현행 Google OIDC 요청 목록에도 `max_age`와 `prompt=login` 지원은 명시돼 있지 않다. 기존 개발 클라이언트의 게시·검증 상태와 실제 클레임 반환은 **UNVERIFIED**다. [Google Security Bundle](https://developers.google.com/identity/siwg/security-bundle#setup) · [Google OIDC API](https://developers.google.com/identity/openid-connect/reference) · [Google 세션 메타데이터 발표](https://developers.googleblog.com/enhance-security-and-trust-new-session-metadata-in-sign-in-with-google/) · [OIDC 표준](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)

대표 이메일 OTP는 현재 JDBC 세션에서 서버가 지정한 대표 사서함의 실제 소유권을 증명한다. Google 최근 재인증 성공이 갱신하는 일반 세션 시각과는 다른 증명이다. 로그인 수단 변경·운동 전체 초기화·회원 탈퇴는 이 이메일 증명을 확인한다. Google 최근 재인증에 의존하는 제품 기능은 확인되지 않았다. [대표 이메일 정책](../../../../overload-server/docs/engineering/reauthentication-email.md) · [운동 초기화](../../../../overload-server/docs/api/workout-reset.md) · [회원 탈퇴](../../../../overload-server/docs/api/account-withdrawal.md)

| 방안 | 보안·사용자 경험 | 유지보수 비용·변경 범위 |
| --- | --- | --- |
| 1. 활성화 | 최근 Google 인증 시각을 추가 신호로 쓸 수 있다. 현재 엄격한 실패 정책은 보호에 유리하지만 기존 Google 세션 이용 시 재인증을 강제할 수 없어 거절·반복이 잦을 수 있다. 이메일 proof를 발급하지 않아 기존 민감 작업 절차는 그대로 필요하다. | 높음. 별도 승인, 게시·검증과 추가 클레임 설정, 전용 콜백·실기기 검증이 필요하다. 제품 기능으로 제공하려면 UI·오류 복구·사용 정책도 필요하다. |
| 2. 기존 구현 유지·비활성화 | 현재 사용자의 OTP 절차와 민감 작업 보호를 유지한다. Google 계정 재인증의 공급자 제한으로 인한 사용자 실패가 노출되지 않는다. | 당장 변경 없음. 비활성 경로와 전용 테스트 유지 비용이 남지만 LOGIN·LINK·CONTACT는 독립 검수 가능하다. |
| 3. Google 최근 재인증 제거·대표 이메일 OTP로 통일 | 사용자에게 이미 적용된 OTP 흐름을 유지하고 조건부 인증 표면을 줄인다. 향후 Google 인증 시각을 제품의 재인증 수단으로 재검토할 때 별도 구현이 필요하다. 대표 사서함 접근과 이메일 전달에 대한 의존은 계속된다. | 한 차례 정리·회귀 비용, 장기 유지비 감소. REAUTH 전용 플래그·필터·요청·엔드포인트·테스트·문서와 등록된 콜백 유무를 확인한다. 공용 JDBC 회전·OIDC 경계·LOGIN/LINK/CONTACT·OTP는 적용 중인 경로다. |

**현재는 2안 권장.** PC Google LOGIN과 이메일 없는 CONTACT 후보 확인을 먼저 검수하고, WORK 16에서 대표 이메일 전달과 소유 증명의 종단 간 동작을 확인한다. 그 결과와 별도 제품 결정으로 Google 최근 재인증의 사용 계획이 없다고 확정하면 3안을 검토할 수 있다.

## 6. A-05 · PC·iPhone 환경과 Google Cloud Console

Google Web application 클라이언트는 콜백의 scheme·host·port·path가 등록값과 정확히 일치해야 한다. HTTP와 IP 리터럴 예외는 localhost·루프백에 적용된다. 이 예외로 서드파티 Google 페이지가 PC의 `localhost:8080`에 브라우저를 돌려보낼 수 있다. 사설 IPv4 `192.168.0.3`은 신뢰 CA를 설치해도 등록 가능한 호스트가 되지 않는다. [Google 웹서버 OAuth 및 Redirect URI 검증 규칙](https://developers.google.com/identity/protocols/oauth2/web-server#uri-validation)

| 환경 | 콜백 등록과 실제 검수 범위 |
| --- | --- |
| PC 공통 `http://127.0.0.1:4175/` | 루프백 HTTP는 Google 등록 규칙상 허용되지만 현행 Spring local 허용값은 `localhost:8080`의 고정 URI다. 4175는 OAuth가 꺼져 있고 콜백 프록시도 없다. `127.0.0.1`에서 시작해 `localhost`로 돌아오면 기존 host-only SESSION도 공유하지 못한다. 현재 주소 그대로 실연동 불가. |
| PC 기존 개발 `http://localhost:3000/` + Spring `http://localhost:8080` | 동일 브라우저·프로필·`localhost` 호스트에서 시작·콜백·복귀. 쿠키는 포트로 분리되지 않는다. Vite는 시작과 API를 프록시하고 콜백은 Spring이 직접 받는다. 순수 local HTTP 쿠키는 Secure=false이며 HttpOnly·SameSite=Lax·Path=/를 사용한다. 등록·자격 증명·격리 DB·프로세스 설정 확인 후 새 도메인 없이 검수 가능. |
| LAN HTTPS `https://192.168.0.3:4176/` | 기존 CA로 앱·공개 Health·버전 접근은 확인했다. Google용 사설 IP 콜백 등록 불가. 현재 LAN 주소에서는 일반 Safari·홈 화면 설치 및 공개 앱 셸 검수 범위가 남는다. |
| iPhone Safari | PC의 `localhost`는 iPhone에서 iPhone 자신을 가리킨다. 승인 가능한 기존 HTTPS DNS 호스트가 있다면 iPhone에서 해당 호스트의 앱·콜백에 접근할 수 있어야 한다. 동일 호스트에서 Spring 콜백 라우팅, Secure·HttpOnly·SameSite=Lax 쿠키, Safari 최상위 Google 동의·복귀와 세션 유지를 확인한다. 현 주소에서 Google 실연동 불가. |
| iPhone 홈 화면 PWA | Safari 조건과 별도로 설치형에서 시작해 같은 실행 맥락으로 콜백·고정 화면이 돌아오는지, 앱 재실행 뒤 세션 및 기기 환경 `STANDALONE`이 맞는지 확인한다. iOS 17.2 이상은 설치 시 쿠키를 복사할 수 있지만 이후 저장소·세션을 별도로 검수해야 한다. WebKit은 외부 OAuth를 같은 웹 앱 맥락에 유지하는 휴리스틱을 설명하므로 실제 iOS에서 확인한다. Google 정책은 개발자가 제어하는 내장 사용자 에이전트를 금지한다. 현재 LAN 주소로는 설치형 Google 콜백을 검수할 수 없다. |

[PWA 인증 복귀와 로컬 호스트](../authentication.md#로컬-실행과-google-복귀) · [Google 브라우저 정책](https://developers.google.com/identity/protocols/oauth2/policies#use_secure_browsers) · [Apple 웹 앱의 탐색과 OAuth](https://developer.apple.com/videos/play/wwdc2023/10120/) · [WebKit의 iOS 설치 시 쿠키 복사](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/#login-cookies)

**개발자의 Console 확인 항목** — 프로젝트에 접근할 권한이 있는 개발자가 기존 설정을 직접 확인한다. 실제 Console의 아래 항목은 이번 조사에서 모두 **UNVERIFIED**다.

1. **Clients:** 기존 Web application 클라이언트가 같은 프로젝트에 남아 있고 활성 상태인지, 저장된 ID·Secret이 그 클라이언트에 해당하는지 비공개로 확인한다. 삭제되거나 회전된 증거가 확인된 경우에만 교체한다. PC LOGIN 콜백을 우선 확인하고 CONTACT·LINK는 해당 검수 시 해당 콜백을 확인한다. 앱 복귀 경로와 JavaScript origin은 이 서버 측 Code 흐름의 콜백 등록을 대체하지 않는다.
2. **Audience·Branding·Data Access:** Internal/External, Testing/In production, 실제 동의 화면의 앱 이름·지원 정보, 요청 범위가 기본 `openid email profile`인지 확인한다. Google의 현행 External Testing 정책은 일반적으로 등록 테스트 사용자 최대 100명을 적용하되 **기본 신원 범위만 요청하는 앱에는 허용 목록 예외**가 있다. 프로젝트 문서의 테스트 계정 명시 등록은 기존 검수 절차로 참고한다. Internal은 조직 사용자만 가능하며 Workspace 관리자의 차단은 별도다. 일반 PC 로그인 확인을 위해 앱 공개나 민감 범위를 추가할 필요는 없다. [Google OAuth 앱 상태 정책](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview)
3. **iPhone 후속 조건:** 이미 사용할 권한이 있는 적합한 HTTPS 호스트가 있는지 먼저 확인한다. 있다면 해당 환경의 Web 클라이언트와 정확한 콜백, HTTPS/TLS 및 콜백·앱 경로 라우팅을 후속 단계에서 검토한다. 이번 Phase에서는 도메인·터널·배포 환경을 추가하지 않았다. [Google 도메인·HTTPS 정책](https://developers.google.com/identity/protocols/oauth2/policies)
4. **Google 최근 재인증을 별도 승인한 경우:** 그때만 Audience 게시 상태, Verification Center, Settings → Advanced Settings → Session age claims 및 전용 `google-reauth` 콜백을 확인한다. 일반 LOGIN/LINK/CONTACT의 준비 조건에는 포함되지 않는다. [Google Security Bundle 설정](https://developers.google.com/identity/siwg/security-bundle#setup)

## 7. A-06 · 기존 증거와 실제 검수 계획

| 증거 | 확인된 검증 범위 | 이번 Phase 판단 |
| --- | --- | --- |
| PWA 자동화 | `auth.test.mjs`·`auth-ui.test.mjs`·`account.test.mjs`·`identity-management.test.mjs`·`identity-link-recovery.test.mjs`. 로그인 버튼과 최상위 탐색, 고정 폼·CSRF, 세션/신원/CONTACT 조회, 성공 경로 문자열만으로 성공하지 않는 처리, 로그아웃과 결과 불확실성 확인. PWA HTTP 브라우저 fixture는 합성 공급자와 API를 사용한다. | 현재 테스트 소스·기존 기록 확인. 재실행하지 않음. |
| Backend 단위·격리 통합 | 등록·고정 복귀·`auth_time` 단위 검사. 루프백 OIDC/JWKS/RSA와 Testcontainers PostgreSQL을 사용한 실제 Spring HTTP 검사는 state/nonce/PKCE, 토큰 검증·실패/취소·회수, 신규/기존 로그인·동시 유일성·동일 주소 미병합, JDBC 세션·기기·90일 경계, LINK 타 소유/마지막 수단/증명 재검사, CONTACT 후보·OTP 및 REAUTH의 엄격한 시간·회전 경계를 다룬다. | WORK 07 테스트 인벤토리와 Backend V73의 Google 포함 집중 검증 172건, V62 회원 탈퇴 경계의 Google 집중 통합 4건은 해당 리비전의 근거다. 현재 공통 환경의 Google 실연동으로 승계할 수 없다. |
| 과거 공급자 LIVE | 백엔드 도입 문서는 3A-LIVE에서 실제 Google PC 브라우저 로그인을 확인했다고 기록한다. 현재 PWA 복귀, 현재 OAuth 클라이언트·Secret·Console 상태, LINK/CONTACT/REAUTH, iPhone까지의 확인 근거는 그 기록과 구분한다. | 역사적 근거. 현재 조합은 **UNVERIFIED**. |
| 이번 실행 | 두 공통 주소의 공개 Health·릴리스·버전 GET, Git·코드·비밀값을 제외한 설정 상태 확인. | 공개 응답 **PASS**. Google 동의·Code 교환·실제 JWKS와 ID Token·앱 복귀·세션 유지·실기기·실메일은 **UNVERIFIED**. |

기존 자동화와 대역 결과를 구현 범위 및 후속 집중 검사 선정에 활용할 수 있다. 현재 HEAD와 모든 테스트 입력·실행 환경의 동일성을 재검증하지 않았으므로 이번에 테스트 결과를 새 `PASS` 또는 정식 `REUSED`로 올리지 않았다. 후속 설정만 보완할 때는 관련 경로를 집중 확인하고, 콜백·게이트웨이·쿠키 설정을 변경하는 경우 변경된 경계만 기존 fixture로 먼저 검증한다. [테스트 인벤토리](WORK07-TEST-AUDIT-INVENTORY.md) · [서버 Google 테스트](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/GoogleOidcIntegrationTests.java) · [역사적 LIVE와 이후 검증](../../../../overload-server/docs/engineering/google-oidc.md#검증실로그인-구분) · [환경 선택](../../../../overload-server/docs/engineering/test-environment.md#환경-선택)

### 승인 후 실제 Google 검수 시나리오

1. **사전 조건:** 기존 PC용 Web 클라이언트와 콜백을 확인한다. 일반 사용 데이터와 분리된 호환 검수 DB 및 브라우저 프로필을 지정한다. 최초 가입용 Google A, 다른 계정/취소 표본용 Google B를 준비한다. 후속 LINK 충돌에는 B가 이미 다른 검수 Overload 계정 소유인 표본, UNLINK에는 사용 가능한 대체 수단이 있는 표본과 마지막 수단 표본을 준비한다. 테스트 Google 계정은 개발자가 직접 선택·인증하고 이 단계에서 사용할 주소와 사서함은 승인된 검수 소유로 한정한다.
2. **PC LOGIN:** 새 검수 프로필의 `localhost:3000`에서 Google 버튼 → 동의·계정 선택 → `localhost:8080` 콜백 → `/auth/complete` → 세션 200·홈 진입까지 확인한다. 테스트 계정에 한 번만 FREE 계정과 기본값이 생성되는지, 설정의 기기에 현재 브라우저가 등록되는지 확인한다. URL·화면에 OAuth 데이터가 남지 않는지 확인한다. 결과는 성공 여부와 HTTP 상태 위주로 남긴다.
3. **재로그인과 복구:** 정상 로그아웃 후 세션 401 확인 → 같은 Google A로 동일 Overload 계정 재진입 → 새로고침·브라우저 재실행 후 세션 유지를 확인한다. 새 가입 전의 Google 취소 또는 동의 거절은 가입·로그인 없이 실패 안내 또는 Google 오류 화면에 이르는지 본다. 기존 앱 인증 상태에서 일반 LOGIN을 다시 시작할 때에는 기존 계정이 유지돼야 한다. 동일 이메일 미병합은 WORK 16에서 별도 EMAIL 신원 표본으로 실제 확인하고, 경합·토큰 변조·재생 경계는 기존 대역 검증을 활용한다.
4. **CONTACT 후보:** Google-only A의 계정 상세에서 같은 A로 재확인하여 마스킹된 후보와 `REQUIRED` 상태를 확인한다. 다른 B 선택·취소에서 후보 등록이 완료되지 않는지 확인한다. 메일 발급 버튼을 누르기 전까지는 Google 측 검수에 포함할 수 있다.
5. **WORK 16과 iPhone:** 실제 메일 뒤에만 할 수 있는 연결·해제는 WORK 16 시나리오로 이어간다. 승인된 HTTPS 호스트가 확보되면 iPhone Safari와 기존 설치형 PWA, 신규 설치형 PWA에서 각각 시작·취소·복귀·세션·기기 환경을 확인한다. 임시 검수 세션은 원래 프로필에서 정상 로그아웃하고 미전송·미확정 운동을 확인한 후 프로필을 정리한다.

### WORK 16 이관

- 실제 Resend 발급·도착·발송 실패, EMAIL 로그인·가입, Google-only CONTACT 후보의 `CONTACT_ENROLL` 요청·검증 및 VERIFIED 등록, 이후 대표 이메일 REAUTH OTP와 JDBC 세션/CSRF 회전을 확인한다. 같은 실제 주소를 가진 EMAIL과 Google 로그인으로 자동 병합 금지를 확인한다.
- 위 proof로 Google LINK 성공·타 계정 소유 거절·유효시간 만료·취소, UNLINK 성공·사용 불가 대체 수단·마지막 수단 보호를 확인한다. LINK 성공/실패는 연결 목록을 다시 읽어 확인한다. 동일 이메일 재인증 조건을 사용하는 필요한 민감 작업은 승인된 검수 범위에서 확인한다.

### 다음 단계와 변경 범위

1. 기존 Web 클라이언트와 LOGIN 콜백부터 Console에서 확인한다. 유효하면 현재 자격 증명과 Vite·Spring 개발 경로를 재사용한다. 격리 PC 실행에서 `GOOGLE_OIDC_ENABLED`와 LOGIN PWA 복귀 값을 해당 프로세스에만 승인 후 적용하고, Google 최근 재인증과 실메일은 비활성 상태로 PC LOGIN부터 검수한다. 현재 조사에서는 이 경로에 별도 제품 코드 변경이 필요하다는 증거가 없다.
2. 공통 4175/4176 자체를 Google용으로 사용해야 한다면 승인된 프로필·호스트와 안전한 설정 전달, 게이트웨이의 콜백·오류 프록시, PWA 복귀·쿠키를 함께 설계해야 한다. 현재 iPhone 주소에는 등록 가능한 HTTPS 호스트가 추가 전제다. 기존 경로에서 검수 가능한 PC LOGIN 때문에 새 도메인이나 배포를 만들 필요는 없다.
3. 이 Phase의 산출물은 이 보고서다. 제품 코드·구성·앱 버전 `0.9.8 → 0.9.8`과 서버 최신·최소 지원 값은 변경하지 않았다. 실제 OAuth/메일 요청, 계정·인증 세션·DB 변경, 서버 재시작·빌드·배포, Git 스테이지·커밋·푸시는 수행하지 않았다.
