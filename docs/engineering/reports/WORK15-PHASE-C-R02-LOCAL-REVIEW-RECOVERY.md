# OVERLOAD WORK 15 Phase C-R02 · 최신 제품 검수 환경 정상화

**2026-12-14 KST · 제품 검수 서버 READY · 기존 Edge 프로필 초기화 승인 대기**

[http://localhost:3000/](http://localhost:3000/)에서 v0.9.8 제품 빌드를 실행 중이다. 새로 격리한 PostgreSQL DB에 Flyway V75와 카탈로그 6판을 적용했다. 격리 Chromium에서 같은 프로필의 일반 새로고침 및 브라우저 종료·재실행 후에도 v0.9.8 문서, 자산 및 제어 Worker가 일치했다. 실제 Google 로그인은 개발자가 직접 진행하는 검수 항목이다. [Phase B 준비 기록](WORK15-PHASE-B-GOOGLE-AUTH-LOCAL-REVIEW.md) · [C-R01 원인 조사](WORK15-PHASE-C-R01-AUTH-APP-ENTRY-AUDIT.md)

## 1. 브라우저 초기화와 실행 환경

- 기존 Edge 프로필의 `localhost:3000` 저장소에서 이전 `overload-static-shell-v1-e32952298dbbe3100a7e4332` 캐시를 확인했다. 초기화 대상은 Service Worker 등록, Cache Storage, IndexedDB, 로컬·세션 저장소, localhost 쿠키다. 타사 쿠키와 파일 시스템은 제외 대상으로 준비했다. computer-use 스킬의 영구 삭제 직전 확인 규칙에 따라 실제 삭제는 승인 대기 중이다.
- WORK 15 전용 Vite 개발 서버와 Spring을 정상 종료하고 제품 빌드를 제공하는 Vite Preview로 전환했다. Frontend는 `http://localhost:3000/`(PID `172116`), Spring은 `http://localhost:8080/`(PID `169084`)을 유지한다. 두 프로세스는 IPv4 루프백에만 바인딩한다. 앱에서 보이는 호스트와 OAuth 콜백은 `localhost`를 사용한다.
- 공통 검수 v0.9.8의 릴리스 `f6b153256e043427b3833829`를 검증하고 Worker의 공개 목록에 있는 정적 자산 34개와 `sw.js`·`release.json`을 전용 디렉터리로 복사했다. HTML이 로드하는 `index-DvGCyuN2.js`·`index-ZGNZA3vZ.css`와 Worker 목록 및 릴리스 메타데이터가 일치한다. 실제 HTTP 응답으로 정적 자산 34/34 SHA-256과 공통 검수의 Worker·릴리스 파일 일치를 확인했다.
- 같은 산출물에 포함된 **검토 계정으로 로그인** 버튼도 로그인 화면에 표시된다. 이 환경에서 공통 검수용 OTP 제어 경로 `/__review/config`와 `/__review/otp`는 404로 차단했다. 이 검수에서는 **Google로 계속하기**를 사용한다.
- 공통 PC 4175와 LAN HTTPS 4176은 모두 공개 Spring Health `UP`, 최신 `0.9.8`·최소 `0.4.1`이었다. 해당 서버·게이트웨이·DB에 전환 작업을 적용하지 않았다.

## 2. 격리 DB와 카탈로그

| 항목 | 확인 결과 |
| --- | --- |
| 대상 | R02 전용 Docker named volume `overload-common-review-96eda384-09af-4c41-aaa2-8b187c914210`, 루프백 `127.0.0.1:2623`, 논리 DB `overload_catalog_dev`. 같은 이름을 사용하는 기존 개인 DB와 컨테이너·볼륨·클러스터·포트가 다르다. |
| 초기화 | PostgreSQL 18.6. Flyway V1~V75 성공 75건, 실패 0건. 기존 WORK 15 Phase B·C의 DB 볼륨은 종료 상태로 보존했다. 계정·신원·운동 기록을 복사하지 않았다. |
| 공용 카탈로그 | 서버 원본 6판을 기존 `CatalogLoadCommand`의 `validate → plan → apply → plan` 순으로 적용했다. 검증한 계획의 대상 DB와 클러스터, Flyway, 원본 일치를 확인한 후 적용했다. 적용 뒤 같은 원본을 다시 계획한 결과 변경 0건이었다. |
| 적용 수량 | 표준 운동 136종, 공개 조회 136종, 신규 선택 가능 134종, 제조사 41개, 기준 근육 32개. 읽기 전용 검증 시 사용자·Google 신원·루틴·운동 세션 각 0건. |

첫 실행에서는 카탈로그 도구의 로그와 JSON 결과가 한 출력에 섞여 런처가 결과를 읽지 못했다. R02 전용 로더 출력 설정을 보완해 같은 새 볼륨으로 재개했고, 카탈로그 적용과 재계획을 완료했다. [기존 카탈로그 적재 절차](../../../../overload-server/docs/engineering/local-postgresql.md#phase-1-04-카탈로그-전용-개발-db)

## 3. 브라우저와 Google 인증 준비 검증

| 검사 | 결과 |
| --- | --- |
| 신규 격리 Chromium 프로필 | **PASS.** v0.9.8 HTML 메타와 정확한 JS/CSS, Google 버튼 활성, 현재 캐시와 Worker 등록을 확인했다. |
| 일반 새로고침·브라우저 재실행 | **PASS.** 강제 새로고침 없이 같은 프로필을 다시 읽고, 이후 브라우저 프로세스를 종료한 뒤 같은 프로필로 다시 열었다. 두 경우 모두 동일한 v0.9.8 자산으로 표시되고 현재 Worker가 페이지를 제어했다. 구형 캐시는 없었다. 임시 프로필은 정리했다. |
| 기존 Edge 프로필 | **UNVERIFIED.** 구형 캐시를 확인했다. 사이트 데이터 삭제와 삭제 후 일반 새로고침은 승인 대기 중이다. |
| OAuth 시작 | **PASS · 리디렉션 준비.** `localhost:3000` 프록시에서 실제 Google authorization endpoint로 HTTP 302가 반환됐다. 기존 Client ID, `http://localhost:8080/login/oauth2/code/google`, Code 방식, `openid email profile` 및 PKCE S256을 확인했다. 외부 리디렉션은 따라가지 않았다. |
| 콜백·복귀 | **PASS · 로컬 비로그인 경계.** LOGIN·CONTACT·LINK의 화면 복귀 경로 6개가 제품 HTML을 반환했다. Code 없는 LOGIN 콜백은 `/auth/failed`로 복귀하고 익명 보호 콜백은 401이었다. |
| Google 최근 재인증·이메일 | Spring 시작 검증에서 Google 최근 재인증 플래그가 꺼져 있고 전용 빈이 없음을 확인했다. Resend 자격 증명 전달 없이 발송 플래그를 비활성화했다. 유효 CSRF를 붙인 합성 주소 요청이 `503 OTP_UNAVAILABLE`로 거절됐고 발급 ID는 없었다. 실제 Resend를 호출하지 않았다. |
| 실제 Google 및 사용자별 화면 | **UNVERIFIED.** 신규 격리 DB에서 사용자 본인의 Google 계정 선택·동의·신규 가입, 세션 유지, 제품 탭과 CONTACT 후보는 후속 사용자 검수다. |

## 4. 다음 사용자 검수

1. [localhost:3000](http://localhost:3000/)을 열고 **Google로 계속하기**로 테스트 Google 계정을 선택한다. 새 검수 DB에서 FREE 계정의 홈에 진입하는지 확인한다.
2. 일반 새로고침과 브라우저 재실행으로 로그인 유지 여부를 확인한다. 앱에서 정상 로그아웃한 뒤 동일 Google 계정으로 다시 로그인해 같은 OVERLOAD 계정으로 돌아오는지 확인한다.
3. 홈·루틴·기록·설정의 최신 화면을 확인한다. 신규 계정의 목록은 정상적으로 비어 있을 수 있다. 루틴 작성 초기 화면에서 표준 운동 검색이 가능한지 확인한다.
4. **설정 → 내 계정 → 대표 재인증 이메일 → Google로 등록 이메일 확인**에서 같은 Google 계정의 마스킹된 후보를 확인한다. **후보 이메일로 등록 코드 요청**은 누르지 않는다.

제품 코드와 앱 버전은 `0.9.8 → 0.9.8`이다. Git에서 제외되는 WORK 15 전용 런처와 검증 도구만 조정했으며, 제품 빌드 재생성·전체 테스트·Git 스테이지·커밋·푸시는 수행하지 않았다. 기존 루트 명령 `node .local-backups/work15-google-review/launcher.mjs status` 및 `stop`, Phase B의 숨김 `serve` 재실행 방법은 유지한다. 이후에는 같은 R02 볼륨과 카탈로그 적용 영수증을 재사용한다. [검수 종료·재실행 절차](WORK15-PHASE-B-GOOGLE-AUTH-LOCAL-REVIEW.md#5-종료재실행)
