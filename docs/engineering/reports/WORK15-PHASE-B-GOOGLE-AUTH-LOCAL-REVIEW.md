# OVERLOAD WORK 15 Phase B · Google OAuth 로컬 실연동 환경

**2026-12-14 KST · READY · PC에서 개발자가 실제 Google 로그인을 시작할 수 있음**

검수용 앱은 [http://localhost:3000/](http://localhost:3000/)에서 실행 중이다. **Google로 계속하기**를 누르면 검수용 Vite와 Spring을 거쳐 Google 인증 화면으로 이동한다. 이번 단계는 실제 Google authorization endpoint를 가리키는 첫 302까지 확인했다. Google 계정 선택·인증·동의, Code 교환, 실제 계정 생성·로그인 성공은 **UNVERIFIED**이며 Phase C에서 확인한다. [Phase A 조사](WORK15-PHASE-A-GOOGLE-AUTH-AUDIT.md)

## 1. 실행 환경과 데이터 격리

| 대상 | 적용 상태 |
| --- | --- |
| Frontend | [http://localhost:3000/](http://localhost:3000/), Vite 개발 서버, PID `154940`. Chromium에서 Google 버튼 활성 상태를 확인했다. |
| Backend | [http://localhost:8080/api/v1/health](http://localhost:8080/api/v1/health), Spring Boot 4.1.3, JDK 25, PID `149352`. Spring 직접·Vite 프록시 Health 모두 HTTP 200 `UP`. Vite와 Spring은 IPv4 루프백에만 바인딩한다. 앱과 Google 콜백은 브라우저에서 같은 호스트명 `localhost`를 사용한다. |
| PostgreSQL | 18.6, 루프백 Docker 매핑 `127.0.0.1:3513`, DB `overload_common_review`. 기존 격리 DB 생성 도구에서 사용하는 논리 DB 이름을 재사용했다. Phase B의 물리 컨테이너·클러스터·named volume은 공통 DB와 별개다. |
| 격리 named volume | `overload-common-review-9e25e2c3-73ae-47be-a881-674489e1e4a5`. 식별자를 별도 로컬 디렉터리에 저장하고 시작 시 볼륨, 루프백 포트, 클러스터를 검증한다. 이 볼륨만 초기화했으며, 같은 볼륨에서 정상 종료와 재실행을 확인했다. |
| Flyway | 현재 소스의 V1~V75를 전용 DB에 적용했다. 읽기 전용 확인 결과 성공 **75건**, 실패 0건, 최신 **V75**. 확인 시 사용자 0건, Google 신원 0건이었다. |
| 기존 공통 검수 | [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)의 리스너 PID는 시작 전후 각각 `161132`, `87764`였다. 두 Health 모두 `UP`, 최신 `0.9.8`·최소 `0.4.1`. LAN은 기존 CA로 검증했다. 공통 PostgreSQL은 기존 루프백 포트 9058에서 계속 실행 중이다. |

공통 DB 생성 도구를 새 전용 디렉터리에서 재사용했다. 공통 Spring 실행기·게이트웨이·활성 플래그, 기존 개인 설정과 DB는 그대로다. Backend 클래스만 별도의 무시된 디렉터리로 오프라인 컴파일했다. 최초에는 Vite의 기본 HTML 탐색 범위 때문에 응답이 지연되어, 로컬 실행 옵션에서 최적화 진입점을 `index.html`로 한정하고 임시·로그 디렉터리를 감시 대상에서 제외했다. 이 조정 후 검수 전용 런처만 같은 볼륨으로 재실행했다. Vite에서 비공개 실행 디렉터리 요청은 HTTP 403이었다. [기존 격리 DB 도구](../../../../overload-server/scripts/common-review-db.mjs) · [공통 검수 실행 안내](../../../scripts/review/COMMON-REVIEW.md)

## 2. 적용한 OAuth와 이메일 차단

| 설정 | 현재 실행값 |
| --- | --- |
| `GOOGLE_OIDC_ENABLED` | `true` |
| `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` | 기존 Backend `.env`에서 두 값만 읽어 검수 Spring 자식 프로세스에 전달. 실제 공급자에서 자격 증명의 유효성은 아직 미확인. |
| `GOOGLE_REDIRECT_URI` | `http://localhost:8080/login/oauth2/code/google` |
| `AUTH_FRONTEND_RETURN_URI` | `http://localhost:3000/auth/complete` |
| `AUTH_CONTACT_FRONTEND_RETURN_URI` | `http://localhost:3000/account/contact/complete` |
| `AUTH_LINK_FRONTEND_RETURN_URI` | `http://localhost:3000/account/link/complete` |
| `GOOGLE_REAUTH_ENABLED` | `false` |
| `OTP_EMAIL_ENABLED` | `false`. 검수 Spring의 환경에 `RESEND_API_KEY`와 발신자 설정을 전달하지 않는다. 고정 OTP 두 경로도 비활성화했다. |

서버 `local`의 환경 파일 import는 빈 검수 전용 파일을 가리킨다. Spring 자식 프로세스에는 필요한 Windows 환경과 격리 설정만 전달하므로 개인 `.env`의 나머지 설정은 로딩되지 않는다. Google 자격 증명은 별도 파일, 인수, 로그에 쓰지 않는다. 격리 DB 자격 증명과 검수용 키는 로컬에서만 생성·보관한다. Vite는 별도 환경 파일을 읽지 않고 지정된 루프백 Spring만 프록시한다. [등록·콜백 설정](../../../../overload-server/docs/engineering/google-oidc.md) · [Vite 개발 프록시](../../../vite.config.ts)

발송 차단은 소스와 HTTP 응답으로 확인했다. Resend 발송기는 활성 플래그와 자격 정보가 없으면 네트워크 요청을 만들기 전에 거절한다. 격리 검수에서 `example.invalid` 합성 주소를 사용한 OTP 요청이, CSRF가 없을 때는 401, 검수 세션의 유효한 CSRF가 있을 때는 `503 OTP_UNAVAILABLE`을 받았다. 발급 ID와 인증된 세션은 생기지 않았다. Google LOGIN과 CONTACT 후보 확인은 이 환경에서 가능하다. CONTACT의 코드 발급·검증, 대표 이메일 OTP, 이메일 증명이 선행하는 LINK·UNLINK 실제 검수는 WORK 16으로 이관한다. [Resend 발송기 구현](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/ResendOtpEmailSender.java) · [CONTACT와 메일 발송 경계](../../../../overload-server/docs/engineering/reauthentication-email.md)

## 3. 집중 검증 결과

| 검증 항목 | 결과 |
| --- | --- |
| 화면과 포트 | **PASS.** 루프백 3000·8080에서 앱과 Health 응답. 새 Chromium 프로필에서 **Google로 계속하기** 활성화 확인. 정해진 성공·실패 SPA 경로 6개는 HTTP 200. 자동 검수 프로필은 정리했다. |
| Google 시작·권한 범위 | **PASS · 리디렉션 준비 범위.** Vite의 `/oauth2/authorization/google`이 HTTP 302를 반환했다. 대상은 실제 `https://accounts.google.com/o/oauth2/v2/auth`, 등록 Client ID 일치, 정확한 LOGIN 콜백, Code 방식, 범위 `openid email profile`을 확인했다. 요청 보호 값의 존재와 PKCE S256도 확인했다. |
| 콜백·세션·CSRF | **PASS · 로컬 비로그인 경계.** Code 없는 Spring LOGIN 콜백은 `/auth/failed`로 302. 익명의 CONTACT·LINK·REAUTH 콜백은 401. 임시 SESSION은 host-only, Path=/, HttpOnly, SameSite=Lax 및 로컬 HTTP용 Secure=false였다. CSRF 발급·보호와 비로그인 세션 401을 확인했다. |
| Google 최근 재인증 | **비활성.** 검수 프로세스에 `false`를 명시하고 Spring 부팅 시 실제 설정을 확인했다. 일반 LOGIN·CONTACT·LINK의 활성화와 독립적이다. |
| 실공급자와 실기기 | **UNVERIFIED.** 302를 자동으로 따라가지 않았다. 실제 계정 접근·동의·Code 교환·토큰·JDBC 인증 세션 생성 및 CONTACT 후보는 Phase C에 남아 있다. iPhone Safari·설치형 PWA는 Google 등록이 가능한 HTTPS 호스트가 필요한 후속 범위다. |

개발자가 제공한 Console 확인은 기존 Web application 클라이언트 **Overload Web Dev**, External / Testing, 승인된 원본 `http://localhost:3000`, LOGIN·CONTACT·LINK의 `localhost:8080` 콜백 등록이다. Console을 변경하지 않았다. 테스트 사용자 등록 여부는 미확인이다. 현재 요청은 기본 신원 범위에 해당해 External Testing 허용 목록 예외가 적용될 수 있다. Google에서 조직 정책이나 테스트 사용자 제한이 표시되면 해당 계정과 Audience 설정을 확인한다. [Google OAuth 앱 상태](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview)

## 4. 개발자의 첫 검수와 Phase C

1. 새 브라우저 프로필이나 시크릿 창에서 [http://localhost:3000/](http://localhost:3000/)을 연다. 주소를 `127.0.0.1`로 바꾸면 host-only 쿠키가 같은 흐름에서 공유되지 않는다.
2. **Google로 계속하기**를 눌러 검수에 사용할 Google 계정을 선택한다. Google 인증 및 동의는 직접 완료한다. 정상 흐름은 `localhost:8080`의 콜백을 거쳐 `localhost:3000/auth/complete`로 복귀하고, 앱이 새 세션을 조회한 뒤 홈을 연다.
3. 결과는 **홈 진입 여부 또는 화면에 표시된 오류 이름**을 기준으로 공유한다. 콜백 주소의 쿼리, Google 자격 정보, 브라우저 쿠키는 증빙으로 사용하지 않는다. 문제가 발생하면 `redirect_uri_mismatch`, 접근 제한, 또는 앱의 일반 실패 화면 중 어디에서 멈췄는지 알려주면 해당 경계부터 확인할 수 있다.
4. **Phase C는 실행 대기 상태다.** 실제 로그인 뒤 신규 가입과 동일 Google 신원의 재로그인, 서버 인증 세션과 로그인 기기, 실패·취소 복귀를 확인한다. Google-only 계정에서는 **설정 → 내 계정**에서 같은 Google 계정으로 대표 이메일 후보를 확인한다. 후보가 표시되고 대표 이메일 상태가 아직 미등록임을 확인하는 데까지 진행하며, 코드 발급부터는 WORK 16의 범위다. 현재 볼륨을 보존하면 Phase C와 후속 검수에서 같은 표본을 사용할 수 있다.

## 5. 종료·재실행

아래 명령은 PWA 저장소 루트 기준이다. 검수 세션은 본인 검수 브라우저의 정상 로그아웃으로 정리한 뒤 환경을 종료한다. 종료는 WORK 15의 Vite와 Spring만 닫고 격리 PostgreSQL 컨테이너를 정지한다. named volume과 로컬 전용 키는 남으므로 다음 시작에서 같은 DB를 사용하며 Docker의 호스트 포트는 달라질 수 있다. Vite 3000과 Spring 8080은 고정이다.

```powershell
node .local-backups/work15-google-review/launcher.mjs status
node .local-backups/work15-google-review/launcher.mjs stop
```

```powershell
$work15ReviewDir = (Resolve-Path '.local-backups/work15-google-review').Path
$work15NodeExe = (Get-Command node).Source
$work15Launcher = Join-Path $work15ReviewDir 'launcher.mjs'
Start-Process -FilePath $work15NodeExe -ArgumentList @(('"' + $work15Launcher + '"'), 'serve') `
  -WorkingDirectory $work15ReviewDir -WindowStyle Hidden `
  -RedirectStandardOutput (Join-Path $work15ReviewDir 'launcher.stdout.log') `
  -RedirectStandardError (Join-Path $work15ReviewDir 'launcher.stderr.log')
```

시작 후 `status`의 `READY`와 [Spring Health](http://localhost:8080/api/v1/health)를 확인한다. 시작·종료를 관리하는 런처와 실행 파일은 Git에서 제외되는 `.local-backups/work15-google-review/`에 있다. Backend 소스가 달라진 후에는 JDK 25를 사용해 Backend 루트에서 전용 클래스패스를 다시 생성한 뒤 재실행한다.

```powershell
$work15ReviewDir = (Resolve-Path '../overload-pwa/.local-backups/work15-google-review').Path
$env:JAVA_HOME = Join-Path $env:USERPROFILE '.jdks/temurin-25.0.5'
.\gradlew.bat --offline --no-daemon --project-cache-dir "$work15ReviewDir/gradle-cache" `
  -I "$work15ReviewDir/work15.init.gradle" "-Dwork15.review.dir=$work15ReviewDir" work15RuntimeClasspath
```

PWA `cb170ab`과 Backend `1ea8129`의 추적 제품 코드·설정은 수정하지 않았다. 앱 버전은 `0.9.8 → 0.9.8`이며 프로덕션 빌드, 전체 테스트, 재배포 및 Git 스테이지·커밋·푸시는 수행하지 않았다. 기존 Phase A 보고서를 보존했다.
