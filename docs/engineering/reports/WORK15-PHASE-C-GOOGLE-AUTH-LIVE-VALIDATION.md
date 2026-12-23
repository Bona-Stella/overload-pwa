# OVERLOAD WORK 15 Phase C · Google OAuth 실제 연동 검증

**2026-12-14 KST · 실제 Google 로그인과 신규 계정 생성 확인 · 재로그인과 CONTACT 수동 검수 대기**

사용자가 실제 Google 인증을 마치고 앱 홈에 진입했다고 확인했다. Phase B에서 사용자와 Google 신원이 각각 0건이던 검수 DB에는 현재 **서로 다른 Google 신원 2건과 각각의 OVERLOAD 계정 2건**이 있다. 동일 Google 신원의 중복 행과 중복 귀속은 0건이다. 두 번째로 생성된 계정에는 유효한 JDBC 인증 세션과 이에 연결된 기기 멤버십이 각각 1건 있다. 사용자 확인, 현재 런타임 구성, 이 영속 상태를 함께 근거로 실제 Google LOGIN 성공을 확인했다. [Phase A 조사](WORK15-PHASE-A-GOOGLE-AUTH-AUDIT.md) · [Phase B 실행 및 초기 상태](WORK15-PHASE-B-GOOGLE-AUTH-LOCAL-REVIEW.md)

## 1. 검증 대상

| 항목 | 확인 결과 |
| --- | --- |
| 소스와 앱 | PWA `cb170ab`, Backend `1ea8129`. PWA와 서버가 제공하는 최신 버전 `0.9.8`, 최소 지원 `0.4.1`. 양쪽 AGENTS.md는 동일하며 기존 Phase A·B 보고서를 보존했다. |
| 실행 | [PWA localhost:3000](http://localhost:3000/)과 [Spring localhost:8080](http://localhost:8080/api/v1/health) 모두 공개 Health 200 `UP`. Phase B와 동일한 Vite `154940`·Spring `149352`가 실행 중이다. |
| DB | Phase B 전용 컨테이너·named volume·클러스터 식별자 및 PostgreSQL 루프백 포트 `3513`을 대조했다. PostgreSQL 18.6, Flyway V75, 성공 75건·실패 0건. 아래 계정 요약은 19:40 KST의 읽기 전용 일관 스냅샷을 기준으로 한다. |
| 공통 검수 | PC 4175와 LAN HTTPS 4176의 기존 리스너를 확인했다. LAN 공개 Health는 검수 CA로 확인한 결과 200 `UP`이었다. |

DB 점검은 소유권 확인 후 `REPEATABLE READ READ ONLY` 트랜잭션에서 집계와 키 관계의 일치 여부만 확인했다. 현재 로그인 쿠키를 재사용해 보호 API를 호출하면 기기 활동 시각이 바뀔 수 있어, HTTP 요청은 공개 Health와 버전 조회로 제한했다. 브라우저 쿠키와 IndexedDB, 공급자 응답 원문은 읽어 출력하지 않았다. [세션과 기기 검증 코드](../../../../overload-server/src/main/java/com/overload/overload_server/security/AuthDeviceSessions.java) · [JDBC 테이블 계약](../../../../overload-server/docs/database/schema.md#auth_device_sessions)

## 2. 실제 로그인 및 데이터 정합성

| 항목 | 상태 및 근거 |
| --- | --- |
| 실제 Google 콜백 및 OIDC 로그인 | **PASS · 홈에 진입한 로그인.** 검수 Spring은 실제 Google 등록을 사용한다. Google 신원으로 발급된 OVERLOAD principal·SessionMetadata·기기 멤버십을 확인했다. 현재 구현에서는 Google Code 교환과 서명·issuer·audience·nonce 등 OIDC 검증을 통과한 콜백만 이 생성 경로에 도달한다. 해당 브라우저 콜백의 HTTP 응답 원문 및 개별 클레임 검증 로그는 **UNVERIFIED**다. |
| 신규 계정과 신원 | **PASS.** 두 사용자 행에는 각각 Google 신원 1건이 연결됐다. 두 신원은 서로 다른 subject이며 Google issuer·subject 유효 조건에 맞고, Google 행에 이메일 암호문이 저장되지 않았다. EMAIL 로그인 신원은 0건이다. |
| 중복 여부 | **PASS · 현재 저장 상태.** `provider/issuer/subject` 중복은 0건이고 전역 유일 제약이 유효하다. 한 계정에 두 Google 신원이 몰려 있지도 않다. 동일 Google 계정으로 재진입한 뒤 추가 행이 생기지 않는지에 대한 실검수는 **UNVERIFIED**다. |
| 계정 등급 | **PASS · 서버 등급 규칙과 DB.** 두 계정 모두 예약 TEST 계정에 해당하지 않고 영상 허용 행이 없어 현재 `AccountTiers` 기준 `FREE`다. 등급은 요청 시 계산된다. |
| 운동 기본값 | **PASS.** 두 계정 모두 운동 세대·설정 버전 0. 휴식 구간은 1~5회 210초, 6~10회 180초, 11~15회 120초, 16회 이상 90초다. 시각 알림 `FLASH`, 상단·하단 표시 켜짐, 종료음 켜짐, 중간음 꺼짐, 기준 5초와 음량 70을 확인했다. |
| 디로딩 및 주간 일정 기본값 | **PASS.** 두 계정에 디로딩 분석 `INITIAL`·ON·version 0·epoch 0이 있고 epoch 시작은 가입 시각과 일치했다. 각 계정의 빈 프리셋 1개가 활성 상태에 정상 연결됐으며 자동 순환은 OFF다. |
| JDBC 인증 세션 | **PASS · 현재 세션 생성 및 귀속.** 두 번째 계정에 만료되지 않은 세션 1건이 있다. `SPRING_SECURITY_CONTEXT`의 자체 principal 형식, `SessionMetadata` 속성, 계정 소유권이 일치한다. JDBC 만료는 가입·로그인 직후의 90일 정책과 일치하며 성공 세션에 Google 임시 요청 속성은 남지 않았다. |
| JDBC 세션 회전 | **UNVERIFIED · 개별 시도의 교체 비교.** 일반 Google 로그인 구현은 콜백에서 익명 요청 행을 소비하고 검증 후 새 JDBC 세션을 만들며 외부 ID를 회전한다. 현 스냅샷에서 새 인증 세션은 확인했으나, 사용자 브라우저의 이전 익명 키와 이후 인증 키를 비교할 수 있는 기록은 없다. 첫 번째로 생성된 계정에는 현재 JDBC 세션과 기기 행이 0건이다. 이 사실만으로 해당 시도의 로그인 완료 또는 닫힌 경위를 판정할 수 없다. |
| 로그인 기기 | **PASS · 서버 내부 관계.** 유효 세션 1건은 같은 계정의 기기 UUID 1개 및 기기 멤버십 1건에 연결됐다. 로그인 이후 인증 활동이 있으며 기기 분류는 Windows·Edge·DESKTOP이다. **UNVERIFIED · 브라우저 원본 UUID의 직접 대조.** 현재 서버 행은 로그인 시작에서 전달한 UUID를 콜백에 바인딩하는 구현과 일치하지만, 브라우저 원본 값은 이번 조사에서 읽지 않았다. |
| 대표 재인증 이메일 | **PASS · 초기 상태.** VERIFIED 연락처 0건, CONTACT 후보 0건, 세션 이메일 소유 proof 0건이다. 서버 계약상 두 계정 모두 후보가 없는 `REQUIRED`, 즉 **미등록**이다. Google 로그인만으로 이메일 소유 증명이 발급되지 않았다. |

현재 세션을 가진 두 번째 계정은 19:35:42 KST에 생성됐고, 첫 번째 계정은 19:35:23 KST에 생성됐다. 이 시각은 후속 DB 비교용 기준이며 계정 식별자를 대신하지 않는다. 두 신원이 각각 어떤 Google 계정이었는지는 확인하지 않았다. [Google 성공 콜백](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleOidcSecurity.java) · [익명 요청 소비](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/JdbcAuthorizationRequestRepository.java) · [계정 기본값](../../../../overload-server/docs/engineering/account-provisioning.md) · [등급 판정](../../../../overload-server/src/main/java/com/overload/overload_server/account/AccountTiers.java) · [검증된 로그인 세션](../../../../overload-server/src/main/java/com/overload/overload_server/security/VerifiedSessionLogin.java)

## 3. 확인된 진단과 영향

- **OAuth 예외 유형 1건.** 검수 런처의 축약 진단에 `OAuth2AuthenticationException` 1건이 있다. 런처는 유형만 저장하고 인증 요청별 시각·오류 코드·응답을 남기지 않으므로, Phase B의 의도된 무효 콜백 확인에서 생겼는지 사용자 인증에서 생겼는지, 그리고 정확한 원인은 **UNVERIFIED**다. 예외를 첫 번째 계정의 현재 세션 부재와 연결할 근거는 없다. 두 번째 계정의 유효 세션은 계속 존재한다.
- **경고 조사 범위.** 런처 stderr는 비어 있었다. 19:35 KST 이후 격리 PostgreSQL 로그에서 `WARNING`·`ERROR`·`FATAL`·`PANIC`은 0건이었다. 이 런타임의 Spring access log와 구조화 로그 파일은 켜져 있지 않으므로 로그인 전후 경고의 완전성은 보장할 수 없다.
- **기기 실행 환경 미관찰.** 현재 기기 행의 `execution_environment`는 NULL이다. PWA는 OAuth 복귀 문서의 일반 브라우저 관찰을 건너뛰어 기존 설치형 관찰값을 보호한다. 현재 값은 해당 경로와 일치하며 기기 등록이나 세션 인증을 막지 않았다. 일반 페이지를 새로고침한 뒤 `BROWSER` 관찰이 채워지는지는 **UNVERIFIED**다. [PWA 실행 환경 관찰](../../../src/features/auth/AuthProvider.tsx)
- **실제 이메일 차단 유지.** 동일 검수 Spring 실행기는 `OTP_EMAIL_ENABLED=false`이며 Resend 자격 정보를 전달하지 않는다. Phase B의 유효 CSRF 요청에서 발송기 준비 검사에 의해 `503 OTP_UNAVAILABLE`로 거절됐다. 이번 읽기 전용 스냅샷에서 OTP 챌린지 0건을 확인했으며 새 이메일 요청은 보내지 않았다. Google 최근 재인증도 같은 런타임에서 비활성 상태다. [발송 차단 검증](WORK15-PHASE-B-GOOGLE-AUTH-LOCAL-REVIEW.md#2-적용한-oauth와-이메일-차단) · [발송기 차단 코드](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/ResendOtpEmailSender.java)

## 4. 개발자가 이어서 할 수동 검수

1. **새로고침.** 현재 로그인된 같은 브라우저·프로필의 [localhost:3000](http://localhost:3000/)에서 한 번 새로고침한다. 다시 로그인 화면으로 돌아가지 않고 홈이 열리는지 본다. **설정 → 내 계정 → 로그인된 기기 관리**에서 현재 기기로 표시되는지도 확인한다.
2. **로그아웃.** 설정의 일반 **로그아웃**으로 현재 기기만 종료한다. 미전송 운동이나 저장 확인 안내가 표시되면 먼저 앱 안내에 따라 처리한다. 로그인 화면으로 돌아오는지 본다.
3. **같은 Google 계정으로 재로그인.** **Google로 계속하기**를 눌러 직전 앱 홈에 진입할 때 사용한 Google 계정을 고른다. 기존에 로그인된 Google 계정이 자동 선택되는 경우 그 계정이 직전에 사용한 계정과 같은지 확인한다.
4. **동일 OVERLOAD 계정 확인.** 재진입 후 계정 설정과 이전 상태가 유지되는지 본다. 신규 검수 계정의 화면이 서로 같을 수 있으므로 화면만으로 구분이 어렵다면 재로그인 완료 여부를 알려주면 DB에서 기존 두 번째 계정의 가입 시각과 새 세션 귀속, 전체 사용자·신원 건수 2건 유지 여부를 대조할 수 있다.
5. **CONTACT 후보.** **설정 → 내 계정 → 대표 재인증 이메일 → Google로 등록 이메일 확인 → Google에서 이메일 확인 계속**에서 현재 OVERLOAD 계정에 연결된 같은 Google 계정을 선택한다. 마스킹된 후보가 보이고 대표 이메일은 **미등록**으로 남는지 확인한다. **후보 이메일로 등록 코드 요청**은 누르지 않는다.
6. **다른 Google 계정 또는 취소.** 같은 CONTACT 절차에서 다른 Google 계정을 선택할 수 있으면 선택하고, 별도 시도에서는 Google 화면에서 취소하거나 앱으로 돌아온다. 현재 OVERLOAD 계정과 로그인 상태가 유지되고 잘못된 주소가 등록되지 않는지 본다. 후보가 이미 표시돼 재진입 버튼이 없으면, 코드 요청 없이 **대표 이메일 등록 취소**로 후보만 정리한 뒤 다시 시작할 수 있다. 다른 계정 선택과 취소는 정상 후보 확인과 각각 독립적으로 기록한다.

후속 확인에는 성공 여부와 화면에 표시된 오류 이름이면 충분하다. 코드·쿼리·쿠키 및 전체 계정 주소는 결과에 포함할 필요가 없다. EMAIL OTP 등록·재인증·LINK·UNLINK의 실제 이메일 검수는 WORK 16에 남아 있다. [CONTACT 계약](../../../../overload-server/docs/engineering/reauthentication-email.md) (해당 절의 과거 내용은 Git 이력) · [PWA 인증·로그아웃 흐름](../authentication.md)

이 보고서만 작성했다. 제품 코드·UI/UX·설정·앱 버전은 변경하지 않았다. 검수 환경과 브라우저 로그인 상태를 유지했고, 인증·메일 요청, DB 쓰기, 테스트·빌드·재시작 및 Git 스테이지·커밋·푸시는 수행하지 않았다.
