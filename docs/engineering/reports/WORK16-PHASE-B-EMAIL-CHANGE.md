# WORK 16 Phase B · 대표 이메일 변경 및 EMAIL 로그인 주소 교체

**2026-12-15 KST · 제품 구현·격리 검증 및 세 검수 환경 배포 완료**

PWA 기준은 `f3e1e37`, Backend 기준은 `1ea8129`다. WORK 15의 v0.9.12에서 첫 제품 변경 버전 **v0.10.0**과 Flyway **V76**을 적용했다. 기존 산출물을 재사용했고 PC·Google·LAN HTTPS에서 배포 결과를 확인했다. [Phase A 조사](WORK16-PHASE-A-EMAIL-AUTH-AUDIT.md) · [WORK 15 환경·버전](WORK15-PHASE-G-UPDATE-CLOSEOUT.md)

## 1. 대표 이메일 변경

- 기존 계정 설정에서 현재 대표 이메일의 최근 10분 이내 소유 증명을 사용한다. 증명이 없거나 만료되면 기존 재인증 입력을 사용한다. 새 주소를 입력한 뒤 새 주소의 6자리 코드를 확인하는 조작으로 변경을 확정한다. 동일 주소 비교는 LOGIN 정규화 후 서버가 수행한다. 대표 주소는 계정당 하나이며 타 계정과의 주소 중복을 허용한다. 기존 주소에 접근할 수 없고 유효한 증명이 없으면 셀프서비스 변경이 거절된다. [계정 UI](../../../src/features/auth/AccountSettings.tsx) · [변경 서비스](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/RepresentativeEmailChange.java)
- 보호 API는 `POST /api/v1/auth/reauth/email/change/request`에 `{email}`, `/verify`에 `{email,challengeId,code}`, `/cancel`에 `{}`을 받는다. 변경 OTP는 목적·계정·원본 JDBC 세션·기존 대표 증명 버전·신규 주소에 귀속된다. OTP는 5분 유효, 재요청 대기 60초, 최대 오답 5회 및 기존 검증·IP 예산을 사용한다. 취소는 현재 세션의 미완료 변경 OTP를 폐기한다. 오답·만료·발송 실패·취소 및 경합에서 거절된 변경은 기존 연락처를 유지한다. [인증 API](../../../../overload-server/docs/api/authentication.md) · [OTP 처리](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/OtpChallenges.java)
- 변경 시도는 계정 전체에서 하나의 발급 가드를 공유한다. 새 주소를 다시 넣거나 다른 기기에서 요청해도 60초와 오답 예산이 초기화되지 않는다. 신규 수신 주소에도 변경 목적의 발급 5회/시간 상한을 둔다. 신규 주소는 검증 요청에서 다시 제출하고 OTP DB에 원문이나 별도 후보를 저장하지 않는다. 성공한 주소만 기존 AES-256-GCM·검색 HMAC 저장 경로로 교체한다. [챌린지 구현](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/OtpChallenges.java) · [주소 보호와 변경 계약](../../../../overload-server/docs/engineering/reauthentication-email.md#대표-재인증-이메일-변경--work-16)
- 검증 성공 시 OTP 소비, 연락처 갱신, 기존 미완료 REAUTH·등록·변경 코드 폐기, 현재 JDBC 세션과 기기 멤버십 이전을 함께 커밋한다. PWA는 현재 계정, 새 CSRF, 마스킹 연락처와 신원을 다시 조회한다. 검증 응답이 유실되면 같은 OTP를 다시 보내지 않고 계정 상태로 확인한다. 현재 세션의 90일 절대 만료와 최초 로그인 시각을 유지한다. 다른 기기의 로그인 상태와 운동 편집권은 유지하며, 기존 이메일 증명과 그 증명에 의존하는 대기 중 Google LINK는 새 대표 주소 검증 경계에서 거절된다. [연락처와 요청 무효화](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/ReauthenticationEmails.java) · [세션 회전](../../../../overload-server/src/main/java/com/overload/overload_server/security/ReauthenticationSessionRepository.java) · [PWA 결과 확인](../../../src/features/auth/controller.ts)

## 2. EMAIL 로그인 주소 교체

- EMAIL 신원이 정확히 하나이며 현재 대표 이메일과 다를 때 계정 화면에서 두 마스킹 주소를 구분해 표시한다. 서버가 EMAIL 로그인이 사용 가능하다고 응답하고 최근 대표 이메일 증명이 유효하면 별도 공통 확인창을 연다. 대표 이메일 변경 화면은 기존 로그인 주소가 유지된다고 안내한다. 복수 EMAIL 신원에는 교체 또는 임의 개별 해제를 제공하지 않는다. 개별 신원 선택은 별도 제품 결정이 필요하다. 로그인 수단 UI (`../../../src/features/auth/IdentityManagement.tsx`, 당시 파일·Git 이력) · [설정 UX](../../product/ui-ux.md#계정-설정-상세)
- `POST /api/v1/auth/identities/email/replace`에 기존 `identityId`와 확인 당시 대표 연락처의 `contactVersion`을 제출한다. 현재 증명과 확인한 연락처, 대상 소유권, EMAIL 로그인 가용성을 재검사한다. 새 신원을 먼저 연결하고 기존 신원을 제거하는 작업은 공용 로그인 세대 전진과 함께 한 트랜잭션이다. 타 계정 소유 주소, 갱신된 연락처, 복수 신원, 기존 신원 제거 실패는 작업 전체를 롤백한다. 계정 UUID·운동 데이터와 세대·Google 신원 및 기존 인증 세션은 유지한다. 교체 호출에 추가 OTP 발송은 없다. 서버 교체 구현 (`../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/EmailIdentityService.java`, 당시 파일·Git 이력) · [권한과 충돌 계약](../../../../overload-server/docs/engineering/email-identities.md) (해당 절의 과거 내용은 Git 이력)
- 교체 전 이전 주소의 대기 로그인은 기존 계정이나 신규 가입에 사용할 수 없고, 새 주소의 교체 전 코드는 새 연결 세대를 통과하지 못한다. 로그인 검증과 세션 저장 사이에 신원이 바뀌는 경우도 현재 계정 잠금 아래 신원과 발급 세대를 다시 확인한다. 기존 대표 주소와 다른 EMAIL 신원이 이미 있으면 일반 연결 API는 `EMAIL_REPLACEMENT_REQUIRED`를 반환해 복수 신원이 생기는 것을 막는다. [로그인 세대](../../../../overload-server/src/main/java/com/overload/overload_server/account/AccountProvisioningService.java) · [세션 생성 재검사](../../../../overload-server/src/main/java/com/overload/overload_server/security/VerifiedSessionLogin.java)
- **스키마 V76**은 기존 연락처의 ID와 챌린지 FK를 보존한다. 변경마다 새 `proof_id`를 저장해 A→B→A에서도 첫 A의 증명과 OTP가 다시 유효해지지 않는다. 변경 이력이 없는 연락처는 행 ID로 기존 증명을 검증한다. OTP 목적과 검증 제약, 계정 탈퇴 시 제거하는 계정별 OTP 제한 범위에 `CONTACT_CHANGE`를 추가했다. V1~V75 migration은 그대로 사용했다. [V76](../../../../overload-server/src/main/resources/db/migration/V76__allow_representative_email_change.sql) · [스키마](../../../../overload-server/docs/database/schema.md) · [인증 데이터 삭제](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/AccountOtpDeletion.java)

## 3. 발송 및 운영 경계

변경용 텍스트 메일 제목은 **Overload 대표 이메일 변경 인증 코드**다. 제목과 멱등 키 `email-otp/contact-change/<발급 UUID>`만 새 목적에 맞췄다. 기존 5분 안내와 일반 텍스트 형식을 사용한다. 완료 보안 알림과 디자인은 Phase C 범위다. 회원 탈퇴 완료·환영·마케팅 메일은 추가하지 않았다. Ghost 구성 및 기존 키는 사용하거나 수정하지 않았다. **Phase E 예정** 구성은 인증 도메인 `notify.comma.my`, 발신 주소 `auth@notify.comma.my`, 표시명 `OVERLOAD`, OVERLOAD 전용 키다. [발송기](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/ResendOtpEmailSender.java)

## 4. 집중 검증

| 검사 | 결과 |
| --- | --- |
| Backend 격리 PostgreSQL·Spring | EMAIL 신원·공통 재인증·Google 신원 138건을 실행했다. 첫 실행에서 137건이 통과했다. 다기기 테스트의 두 번째 같은 주소 LOGIN이 기존 60초 제한에 걸려 fixture 시계를 조정했고, 해당 1건을 재실행해 통과했다. 대표 이메일 정상 변경, 동일 주소, 증명 누락·만료, 오답·취소·재발급 및 발송 실패, 대표 주소 중복, EMAIL 충돌·다중 신원·교체 롤백, 대기 LOGIN 세대 차단, 계정/운동 데이터 보존, 다기기 증명 및 A→B→A, CSRF·절대 만료를 다뤘다. [신원 집중 검사](../../../../overload-server/src/test/java/com/overload/overload_server/auth/google/EmailIdentityIntegrationTests.java) |
| Backend 발송 계약 | 로컬 HTTP 스텁 23건 통과. 변경 목적 제목·텍스트·6자리 형식·메일 유효시간·멱등 키·HTML 미포함을 확인했다. 실제 공급자 요청은 0건이다. [발송 스텁 검사](../../../../overload-server/src/test/java/com/overload/overload_server/auth/email/ResendOtpEmailSenderTests.java) |
| PWA 인증 집중 검사 | 계정·인증 UI·신원 변경·연결 복구·인증 API 158건 통과. 기존 이메일 확인 재사용, 응답 유실 후 검증 요청 재실행 방지, 교체 대상/버전, 마스킹 및 조작 조건을 포함한다. 변경 파일 ESLint, TypeScript, 제품 빌드, Git 변경 검사도 통과했다. 기존 PostCSS 및 큰 번들 경고가 출력됐다. [계정 제어기 테스트](../../../tests/account.test.mjs) · [UI 테스트](../../../tests/auth-ui.test.mjs) |
| 산출물 대조 | 제품 빌드의 HTML·JS·Service Worker·`release.json`이 모두 v0.10.0이다. 릴리스 `a8af16dcab066737d702c99e`, 정적 해시 **34/34**, 진입 JS `index-C-Ame3yU.js`와 CSS `index-CMk_03F4.css`를 대조했다. 이는 `dist` 산출물의 결과다. |

## 5. 배포 상태와 남은 검수

서버 최신 **v0.10.0**, 최소 지원 **v0.4.1**로 선택 업데이트를 제공한다. 기존 제품 빌드와 컴파일된 Backend를 사용했다. 기존 공통·Google 런처를 정상 종료하고 같은 DB에서 Flyway V76까지 기동했다. LAN HTTPS는 기존 신뢰 CA와 릴레이를 사용한다. 배포 재개 중 자동 승인 검토 오류는 발생하지 않았다. [릴리스 정책](../pwa-updates.md) · [공통 런처 운영](../../../scripts/review/COMMON-REVIEW.md)

| 주소 | Spring | Flyway | 최신 / 최소 지원 | 정적 해시 |
| --- | --- | --- | --- | --- |
| [Google 실연동](http://localhost:3000/) | UP | V76 | v0.10.0 / v0.4.1 | 34/34 |
| [PC 공통 검수](http://127.0.0.1:4175/) | UP | V76 | v0.10.0 / v0.4.1 | 34/34 |
| [iPhone 공통 HTTPS](https://192.168.0.3:4176/) | UP | V76 · PC 공통 Spring | v0.10.0 / v0.4.1 | 34/34 |

세 주소의 HTML, `release.json`, Service Worker 및 진입 자산 `index-C-Ame3yU.js`·`index-CMk_03F4.css`가 동일 릴리스 `a8af16dcab066737d702c99e`와 일치했다. 서버의 버전 응답은 모두 `updateRequired=false`였다. Google·공통 Spring은 `OTP_EMAIL_ENABLED=false`로 기동했다. 이번 배포에서 개발 데이터 보존을 위한 별도 조사·백업·호환성 검증이나 테스트·빌드 재실행은 수행하지 않았다. iPhone Safari·홈 화면 앱의 실제 설치형 조작과 외부 사서함·Google 계정의 종단 사용자 검수는 남아 있다.

## 6. 변경 파일과 계약 문서

- PWA 계정 UI·상태·전송, 앱과 잠금 파일 버전, 검수 사용자용 릴리스 내역을 변경했다. [계정 UI](../../../src/features/auth/AccountSettings.tsx) · 신원 UI (`../../../src/features/auth/IdentityManagement.tsx`, 당시 파일·Git 이력) · [계정 상태](../../../src/features/auth/account.ts) · [제어기](../../../src/features/auth/controller.ts) · [API](../../../src/features/auth/api.ts) · [릴리스 내역](../../../src/pwa/release-notes.ts)
- Backend 인증 컨트롤러, 연락처 조회·변경·신원 교체·세션 회전, LOGIN 신원 경계, OTP 발송 목적·제한과 계정 탈퇴 정리를 변경했다. [재인증 Controller](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/EmailReauthenticationController.java) · 신원 Controller (`../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/EmailIdentityController.java`, 당시 파일·Git 이력) · [변경 서비스](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/RepresentativeEmailChange.java) · [OTP·세션 계약](../../../../overload-server/docs/engineering/security-session.md)
- R-10·Decision Log·계정 UX, PWA 인증·개발 현황, Backend HTTP·OTP·신원·세션·스키마·개발 현황을 갱신했다. [제품 요구사항](../../product/requirements.md#r-10-설정-및-계정-관리) · [Decision Log](../../product/Overload_UI_Decision_Log_v0.9.md) · [PWA 인증](../authentication.md) · [Frontend 현황](../frontend.md#87-v09-적용-범위와-구현-상태) · [Backend 현황](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황)

실제 이메일 발송, Resend API 호출, 운영 배포, Git 작업은 수행하지 않았다.
