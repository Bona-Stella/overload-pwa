# OVERLOAD WORK 12 · Phase B 고객지원 및 정보 화면 구현

2026-12-14 KST · **WORK 12 기술 마감 · 공통 검수 v0.9.7 적용 · 사용자 검수 대기**

## 1. 설정 화면 진입점

설정의 앱 관리 카드 아래에 `고객지원` 행 하나를 추가했다. 설명은 `문의, 도움말 및 서비스 정보`다. 계정·운동·데이터·앱 관리의 기존 배치와 조작은 유지했다. 실행 앱 버전과 버전 확인은 기존 앱 관리 카드에 있고 서버의 최소 지원 정책 조회·적용도 기존 동작을 사용한다. [설정 메인](../../../src/features/settings/SettingsMain.tsx) · [앱 관리](../../../src/pwa/PwaStatus.tsx)

## 2. 고객지원 하위 화면

인증된 설정 탭의 기존 History에서 `support` 상세를 연다. 하단 탭은 상세에서 숨기고, 공통 헤더와 설정 카드·행을 사용한다. 진입 시 상세 상단에 포커스를 두고, 헤더의 `설정으로`와 브라우저 뒤로가기는 진입 전 설정 스크롤과 고객지원 행의 포커스를 복원한다. FAQ·사용법·공지·업데이트 내역은 공통 Dialog에서 열며, 브라우저 뒤로가기로 Dialog를 닫아도 고객지원 화면에 머문다. [설정 내비게이션](../../../src/features/auth/AuthApp.tsx) · [고객지원 화면](../../../src/features/settings/SupportSettings.tsx) · [화면 명세](../../product/ui-ux.md#work12-support-ux)

| 그룹 | 제공 항목 |
| --- | --- |
| 문의하기 | 버그 신고, 기능 건의, 일반 문의, 주소 설정 시 이메일 주소와 복사 |
| 도움말 | 자주 묻는 질문, 사용법 |
| 서비스 정보 | 공지사항, 업데이트 내역 |

## 3. 문의 유형과 이메일 작성

| 유형 | 제목 및 본문 차이 |
| --- | --- |
| 버그 신고 | `[OVERLOAD] 버그 신고`. 발생 화면, 직전 조작, 예상·실제 동작, 선택적으로 붙여넣을 문의 정보를 안내한다. |
| 기능 건의 | `[OVERLOAD] 기능 건의`. 불편했던 사용 상황과 원하는 동작을 묻는다. |
| 일반 문의 | `[OVERLOAD] 일반 문의`. 해당하는 관련 화면과 발생 상황을 묻는다. |

모든 유형의 초안에 문의 내용, 기기·브라우저 직접 입력란, 상황, 확인된 실행 앱 버전을 넣는다. 한글과 예약문자를 UTF-8 퍼센트 인코딩하고, 줄바꿈은 CRLF로 전달한다. 설정된 주소로 기본 메일 작성창을 여는 링크이며 사용자에게 제목·본문을 수정하고 직접 전송할 수 있는 상태로 넘긴다. [메일 템플릿과 링크](../../../src/features/settings/support-email.ts)

## 4. 고객지원 이메일 설정

공개 빌드 설정 `VITE_SUPPORT_EMAIL` 한 곳에서 승인된 단일 수신 주소를 읽는다. 미설정 또는 형식 오류이면 세 문의 행을 비활성화하고 준비 상태를 표시한다. 제품 소스와 `.env.example`에는 실제 또는 예시 수신 주소를 넣지 않았다. 주소가 설정된 빌드는 메일 링크, 표시 주소, 복사에 같은 값을 사용한다. 메일 앱 미연결 시 주소를 복사해 직접 작성할 수 있으며 Clipboard 사용이 거절되면 화면의 주소를 선택할 수 있다. 앱 피드백은 주소 복사 결과에 한정한다. [공개 설정 예시](../../../.env.example) · [주소 복사와 안내](../../../src/features/settings/SupportSettings.tsx)

## 5. FAQ 및 사용법 구성

FAQ 8개는 인증, 루틴 파일, 활성 일정, 종료 운동 정정, 디로딩 자격 확인, 오프라인 운동, 업데이트 보류, 저장 확인을 다룬다. 사용법 6개는 루틴 생성·편집, 주간 일정, 운동 시작·종료, 기록 조회, 디로딩과 업데이트를 안내한다. 주간 일정은 **날짜를 길게 눌러 다른 칸으로 끄는 현재 조작**을 안내하며 일반의 반복 요일과 디로딩의 실제 날짜를 구분했다. [정적 도움말](../../../src/features/settings/support-content.ts) · [루틴과 일정 조작](../../product/ui-ux.md#32-루틴-목록--routinelist) · [WORK 10 최종 마감](WORK10-FINAL-CLOSEOUT.md#완료-범위) · [진행 운동 보호](../frontend.md#12-진행-운동의-로컬-보호-및-복원)

## 6. 공지사항 및 업데이트 내역

정적 공지 목록은 빈 상태로 시작하고 `등록된 공지사항이 없어요`를 표시한다. 승인된 공지를 추가하면 제목·게시일에서 상세 본문을 펼칠 수 있다. 업데이트 내역은 기존 `release-notes.ts`를 버전·날짜·변경 항목의 목록으로 확장했다. 검수 배포 근거가 있는 `0.9.3`, `0.9.2`, `0.9.1`, `0.9.0`의 주요 변경·개선·수정을 기록했다. 과거 배포 기록을 발췌한 목록으로, 이번 미배포 고객지원 작업을 이미 배포된 변경으로 소개하지 않는다. 빌드는 해당 버전의 `notes` 배열만 기존 `release.json`에 기록한다. 해당 버전에 승인된 이력이 없으면 빈 배열을 사용한다. [업데이트 이력](../../../src/pwa/release-notes.ts) · [빌드](../../../scripts/pwa-build.ts) · [WORK 10 배포](WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md#배포와-인수인계) · [WORK 11 C-R01](WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md) · [WORK 11 Phase B](WORK11-PHASE-B-OBSERVABILITY.md) · [WORK 09 마감](WORK09-CLOSEOUT.md)

## 7. WORK 11 진단 정보 재사용

오류 상세에서 기존 `문의 정보 복사`를 실행한 뒤 설정의 `고객지원 → 버그 신고`에서 필요한 정보를 메일에 직접 붙여 넣는 방식이다. 진단 수집·민감정보 정제·요청 번호와 진단 번호의 표시 조건은 WORK 11 구현을 그대로 사용한다. 고객지원의 복사 버튼은 공개 지원 주소만 기록한다. [WORK 11 오류 상세](../../../src/components/common-ui/ErrorDetails.tsx) · [관측성 기준](../observability.md)

## 8. 개인정보 보호

메일 링크의 입력은 공개 주소 설정값, 유형별 고정 템플릿, 실행 앱 버전이다. 폼·첨부 업로드·클립보드 읽기·진단 자동 첨부가 없으며 계정 이메일, 원문 운동 기록, 로그인·세션 값, 전체 브라우저 식별자를 초안에 수집하지 않는다. 문의 내용과 복사한 정보는 사용자가 메일 쪽에서 확인하고 전송한다. 실제 수신함 접근 권한과 보존·삭제 및 정책 문구는 운영 승인 후 적용할 항목이다. [템플릿 구현](../../../src/features/settings/support-email.ts) · [기존 개인정보 문서 정책](../../product/Overload_UI_Decision_Log_v0.9.md#10474-인증-구조-및-비로그인-문서-열람)

## 9. 변경 파일

| 범위 | 파일 |
| --- | --- |
| 설정 진입·복귀 | [AuthApp.tsx](../../../src/features/auth/AuthApp.tsx), [SettingsMain.tsx](../../../src/features/settings/SettingsMain.tsx), [SettingsMain.module.css](../../../src/features/settings/SettingsMain.module.css), [설정 아이콘](../../../src/components/icons/settings.tsx) |
| 고객지원 화면·메일·정적 정보 | [SupportSettings.tsx](../../../src/features/settings/SupportSettings.tsx), [SupportSettings.module.css](../../../src/features/settings/SupportSettings.module.css), [support-email.ts](../../../src/features/settings/support-email.ts), [support-content.ts](../../../src/features/settings/support-content.ts), [`.env.example`](../../../.env.example) |
| 버전 이력과 검증 | [release-notes.ts](../../../src/pwa/release-notes.ts), [pwa-build.ts](../../../scripts/pwa-build.ts), [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs) |
| 문서 | 이 보고서, [Frontend 현황](../frontend.md#87-v09-적용-범위와-구현-상태), [UI/UX](../../product/ui-ux.md#work12-support-ux), [PWA 업데이트](../pwa-updates.md) |

## 10. 집중 검증

| 실행 | 결과 |
| --- | --- |
| `node --test --test-concurrency=1 --test-name-pattern='WORK 12\|PWA applies an optional release' tests/settings-reload.test.mjs` | **PASS 4/4.** 격리 Chromium에서 지원 주소 설정 전후, 320px·1280px 고객지원 화면, 공통 Dialog의 스크롤·뒤로가기, 기존 설정 진입점과 앱 버전, 복귀 위치와 포커스, 기존 선택 업데이트를 확인했다. 한글·예약문자 인코딩과 잘못된 주소 입력은 단위 검사에서 확인했다. |
| `node --test tests/pwa-version.test.mjs` | **PASS 2/2.** 버전 비교, 선택 안내, 필수 정책 유지와 동의 후 적용. |
| 변경된 TS·TSX·MJS 대상 ESLint | **PASS.** |
| `npm run build -- --outDir <격리 경로>` | **PASS.** TypeScript와 Vite 프로덕션 빌드. PostCSS `from`, 큰 청크 및 저장소 외부 출력 경로 안내가 있었다. |
| 격리 빌드 산출물 대조 | **PASS.** HTML·Worker·`release.json`의 `0.9.3`, 로컬 release `d2a6bad7bc04e3992209f201`, 정적 자산 SHA-256 34개, 해당 버전 노트와 제품 번들의 테스트 주소 미포함을 확인했다. |
| 보고서·Git 검사 | **PASS.** 보고서 항목 13개와 로컬 링크 40개, 양쪽 `git diff --check` 및 스테이지가 비어 있는 상태를 확인했다. |

첫 제한 환경 실행에서는 Chromium의 `DevToolsActivePort` 파일이 생성되지 않아 브라우저 검증이 시작되지 않았다. 자동 승인된 로컬 실행에서 임시 프로필과 루프백 임의 포트를 사용해 통과했다. 링크 클릭을 테스트에서 가로채 실제 메일 앱을 열지 않았고, Clipboard 성공과 거절은 격리 fixture에서 확인했다. 테스트 주소는 fixture에서만 주입했다. 실제 기기·메일 앱·수신함과 공통 서버는 이 검증에 사용하지 않았다.

## 11. 미완료 및 운영 입력

Phase B 초기에는 지원 이메일과 운영 입력이 미확정이었다. 확정된 지원 주소와 최종 검증 범위는 [최종 수정과 기술 마감](#14-최종-수정과-기술-마감)에 기록한다. 실제 메일 앱과 실기기 복귀, 운영 수신함의 수신 확인 및 UI 일괄 검수는 별도다.

## 12. Git 상태

PWA `main`은 `18d34df`(origin 대비 3개 앞섬), Backend `main`은 `1ea8129`(origin 대비 2개 앞섬)이다. 시작 시 PWA의 미추적 Phase A 보고서를 보존했다. Backend 작업 트리와 두 인덱스는 착수 상태를 유지했다. Stage·Commit·Push는 수행하지 않았다. [Phase A 보고서](WORK12-PHASE-A-SUPPORT-INFO-AUDIT.md)

## 13. 공통 환경 배포 상태

Phase B 구현 검증 시 소스 버전은 `0.9.3 → 0.9.3`이었고, 공통 검수 환경은 WORK 10 배포본을 제공했다. 이후 사용자의 요청으로 기존 공통 환경에 `0.9.4`를 적용했다. [WORK 10 배포 기록](WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md#배포와-인수인계) · [버전 정책](../pwa-updates.md)

### 2026-12-14 공통 검수 전환

- 앱·Worker·서버 최신 `0.9.3 → 0.9.4`, release `5adb338929a513cef1e9f86e`, 최소 지원 `0.4.1`. 선택 업데이트이며 로컬 초기화가 필요 없다. PC·LAN의 공개 Smoke에서 Spring `UP`, 버전 정책, `release.json`, HTML, Worker 및 자산 34개 SHA-256을 확인했다. 이전 번들의 진입 자산 2개도 같은 해시로 제공된다. [PC 검수](http://127.0.0.1:4175/) · [LAN HTTPS 검수](https://192.168.0.3:4176/)
- 기존 공통 런처의 릴리스 교체 기능으로 Node와 Spring 실행을 전환했다. LAN TLS 리스너, Backend 빌드 지문과 PostgreSQL 18.6 컨테이너·볼륨은 이전과 같다. Flyway V75 75건의 이력 지문, 운동 91건의 행 지문과 진행 운동 0건이 일치했다. [공통 환경 절차](../../../scripts/review/COMMON-REVIEW.md)
- 배포용 빌드에서 릴리스 노트 모듈의 이전 export를 사용하던 기존 PWA 검수 fixture 2개와 연결된 검사를 발견해 합성 노트를 제품 이력에서 분리했다. 수정 후 배포용 빌드·TypeScript·변경 파일 ESLint 및 버전 정책 검사 2/2가 통과했다. 보관된 `0.9.3`에서 후보 `0.9.4`로 전환하는 절차를 포함해 격리 Chromium·고객지원 집중 검사 4/4가 통과했다. [검수용 노트](../../../tests/fixtures/review/pwa-update-notes.ts) · [집중 검증](../../../tests/settings-reload.test.mjs)
- 이 배포본에는 지원 이메일 주소가 없으며 메일 문의는 준비 상태를 표시한다. 현재 소스와 로컬 설정의 최종 수정은 아래에 기록한다.

## 14. 최종 수정과 기술 마감

| 환경 | 주소 적용 위치와 방법 |
| --- | --- |
| 이 작업 공간 | PWA 루트의 Git 제외 파일 `.env.local`에 `VITE_SUPPORT_EMAIL=bona.stella.91@gmail.com`을 한 번 설정했다. `.env.example`의 값은 비워 둔다. |
| 공통 검수 PC 4175·LAN HTTPS 4176 | 두 주소가 하나의 `ui-review` 번들을 제공한다. 검수 빌드 플러그인은 자동 환경변수 주입을 끈 상태에서 `VITE_SUPPORT_EMAIL` 한 키만 읽어 앱에 전달한다. 검수 요청에 따라 주소가 포함된 새 `0.9.5` 번들을 배포했다. `--reuse-frontend`는 이미 빌드된 번들의 값을 제공한다. [공통 검수 절차](../../../scripts/review/COMMON-REVIEW.md) · [빌드 설정](../../../scripts/pwa-build.ts) |
| 운영용 빌드 | 운영 빌드 호스트·CI의 `npm run build` 실행 환경에 같은 `VITE_SUPPORT_EMAIL`을 설정하거나, 해당 빌드 작업공간의 Git 제외 `.env.production.local`에 둔다. 이 PC에서는 `.env.local`을 읽는 운영 모드 격리 빌드에 실제 주소가 들어간 것을 확인했다. 운영 서버의 실행 설정 변경이나 배포는 수행하지 않았다. [Vite 환경 변수와 적용 우선순위](https://vite.dev/guide/env-and-mode.html#env-files) |

버그 신고·기능 건의·일반 문의의 `mailto:` 수신 주소와 화면 표시·복사 값이 같은 설정값을 사용한다. 유형별 기존 제목·본문, 한글·특수문자와 CRLF 인코딩을 검증했다. 버그 신고는 WORK 11 문의 정보를 사용자가 필요할 때 직접 붙여 넣는 기존 흐름을 유지한다. [이메일 템플릿](../../../src/features/settings/support-email.ts) · [고객지원 화면](../../../src/features/settings/SupportSettings.tsx)

FAQ·사용법·공지사항·업데이트 내역 **하단** `닫기` 버튼의 글자색만 Onyx 기본 글자 토큰 `--text-primary`(`#F0F1F4`)로 적용했다. 네 모달에서 기존 48px 높이, 투명 배경과 1px 테두리를 확인했다. 설정의 로그아웃 경고색과 운동 데이터 초기화·회원 탈퇴의 위험 버튼 색상도 회귀 검증을 통과했다. 공통 Dialog·Button·테마에는 수정이 없다. [고객지원 전용 CSS](../../../src/features/settings/SupportSettings.module.css)

- `OVERLOAD_TEST_LOCAL_SUPPORT_EMAIL=1`로 `node --test --test-concurrency=1 --test-name-pattern='WORK 12\|F-75 deletion' tests/settings-reload.test.mjs`를 실행해 **4/4 통과**를 확인했다. 실제 설정값이 들어간 검수 모드 번들에서 링크·주소 복사를, 주소 미설정 번들에서 네 모달과 뒤로가기·스크롤·포커스 복원을 확인했다. [집중 브라우저 검사](../../../tests/settings-reload.test.mjs)
- `tsc -b --pretty false`, 변경 TypeScript·MJS 대상 ESLint와 운영 모드 격리 빌드를 통과했다. 운영 모드의 임시 산출물에서 설정 주소를 확인한 뒤 출력 디렉터리를 정리했다. 브라우저 테스트는 메일 링크 클릭을 가로채 전달할 URI를 확인했고, Clipboard 검사는 성공·거절을 격리했다. 실제 메일 앱은 열지 않았으며 발송·수신과 실기기 검증은 수행하지 않았다.
- 최종 수정의 최초 로컬 검증에서는 소스와 공통 환경 버전을 `0.9.4`로 유지했다. 이후 사용자가 기존 서버에 반영해야 검수할 수 있다고 요청해 아래와 같이 `0.9.5`로 전환했다. Backend 소스·DB 스키마·Git 인덱스에는 변경을 가하지 않았다.

### v0.9.5 공통 검수 반영

- `0.9.4 → 0.9.5`를 적용했다. release는 `82d2d5d1927b9caeb8cb42d0`, 최소 지원 버전은 `0.4.1`이다. 앱에서 **설정 → 앱 버전 → 버전 확인**으로 선택 업데이트를 적용한 뒤 **설정 → 고객지원**에서 이메일 문의·주소 복사와 네 모달의 `닫기` 색상을 검수할 수 있다. [PC 검수](http://127.0.0.1:4175/) · [LAN HTTPS 검수](https://192.168.0.3:4176/)
- PC와 LAN에서 Spring `UP`, HTML·Worker·릴리스 버전, 공개 자산 34개 해시 및 이전 번들 진입 자산 2개를 확인했다. 실제 서버에서 받은 JS에 설정된 지원 주소가, CSS에 고객지원 모달 전용 닫기 색상 규칙이 포함됐다. 배포용 `0.9.4 → 0.9.5` 선택 업데이트와 고객지원·삭제 화면을 포함한 집중 시험은 **5/5 통과**했다. 실제 메일은 발송하지 않았다. [집중 시험](../../../tests/settings-reload.test.mjs)
- 기존 Backend 빌드, LAN TLS 리스너, PostgreSQL 18.6 컨테이너 및 볼륨을 재사용했다. Flyway V75 적용 이력 75건과 운동 91건의 지문이 배포 전후 일치했다. 진행 중 운동은 0건이었다.

## 15. 이메일 주소와 복사 버튼 UI 개선

- 문의 카드 하단에서 테두리와 메일 아이콘이 있는 주소 링크를 제공한다. 기본 메일 작성창으로 주소만 넘긴다. 세 문의 유형의 제목·본문은 유지했다. 링크 텍스트는 드래그로 선택할 수 있으며, 좁은 화면에서는 긴 주소가 줄바꿈되고 버튼은 필요하면 다음 줄로 이동한다. [고객지원 화면](../../../src/features/settings/SupportSettings.tsx) · [주소 영역 스타일](../../../src/features/settings/SupportSettings.module.css)
- 공통 버튼의 `주소 복사`는 복사 아이콘을 표시하고, 성공하면 잠시 체크 아이콘과 `복사됨`을 표시한다. 오류 상세에 있던 클립보드 쓰기·실패 처리를 공통 함수로 추출해 두 화면에서 사용한다. Clipboard가 거절되면 수동 선택 안내를 표시한다. 오류 상세의 정제·복사 내용과 기존 수동 복사 동작은 유지했다. [공통 클립보드 쓰기](../../../src/components/common-ui/clipboard.ts) · [오류 상세](../../../src/components/common-ui/ErrorDetails.tsx)
- 집중 시험 4건에서 기존 세 문의 링크와 상세 모달·복귀·오류 진단, 긴 주소의 320px·1280px 배치, 데스크톱 드래그 선택, Chromium Clipboard API 쓰기·읽기, 권한 거부 안내를 확인했다. 실제 설정 주소로 같은 링크·복사 시나리오를 한 번 더 통과했다. TypeScript, 변경 파일 ESLint와 diff 공백 검사도 통과했다. 이메일 링크 클릭의 URI 확인 중에 실제 메일 앱을 호출하거나 메일을 발송하지 않았다. [집중 검증](../../../tests/settings-reload.test.mjs) · [Chromium 헤드리스 클립보드](https://chromium.googlesource.com/chromium/src/%2B/a3dafb8/chrome/browser/headless/chrome_browser_main_extra_parts_headless.cc)
- UI 개선의 최초 격리 검증에는 `0.9.5`를 사용했다. 이후 사용자 요청에 따라 새 검수 번들 `0.9.6`을 아래와 같이 반영했다. Git 커밋은 수행하지 않았다.

### v0.9.6 공통 검수 반영

- 기존 PC 4175와 LAN HTTPS 4176에 `0.9.5 → 0.9.6`을 배포했다. 릴리스는 `fa5cc2ffe6076c9412a7142d`, 최소 지원 버전은 `0.4.1`이다. **설정 → 앱 버전 → 버전 확인**으로 선택 업데이트한 뒤 **설정 → 고객지원**에서 주소 링크와 복사 피드백을 확인한다. [PC 검수](http://127.0.0.1:4175/) · [LAN HTTPS 검수](https://192.168.0.3:4176/)
- 두 주소의 Spring `UP`, HTML·Worker·릴리스 버전, 정적 자산 34개 및 기존 진입 자산의 해시를 확인했다. 제공된 JS에 지원 주소와 `주소 복사`·`복사됨` 표시가 포함됐다. 격리 Chromium에서 실제 검수 번들의 선택 업데이트와 설정 주소의 링크·복사 검증이 **2/2 통과**했다. 실제 메일은 전송하지 않았다. [집중 검증](../../../tests/settings-reload.test.mjs)
- 기존 Backend 빌드와 LAN TLS 리스너 및 PostgreSQL 18.6 볼륨을 재사용했다. Flyway V75의 75개 이력과 운동 기록 91건의 지문이 전환 전후 일치했다.

## 16. 문의 목록 이메일 행과 아이콘 재구성

- `문의하기` 카드의 마지막 행에 `고객지원 이메일` 제목과 밑줄 없는 지원 주소 링크, 복사 아이콘 버튼을 배치했다. 설정 행의 64px 높이, 제목·설명, 36px 아이콘 박스와 구분선을 재사용한다. 복사 버튼은 36px 표면과 44px 조작 영역을 사용하고, 성공 시 체크 아이콘과 접근성 알림을 제공한다. 긴 주소는 중앙 열에서 줄바꿈한다. [화면](../../../src/features/settings/SupportSettings.tsx) · [시각 규칙](../../../src/features/settings/SupportSettings.module.css)
- 버그·전구·말풍선·메일로 네 행의 아이콘을 구분했다. 세 문의의 제목·본문과 설정 주소는 기존 값을 사용한다. 주소 링크와 복사는 별도 조작이며 공통 클립보드 쓰기를 재사용한다. [설정 아이콘](../../../src/components/icons/settings.tsx) · [문의 유형](../../../src/features/settings/support-email.ts)
- TypeScript와 변경 파일 ESLint, 집중 시험 **3/3**을 통과했다. 실제 설정 주소로 같은 레이아웃·복사 시나리오를 한 번 더 확인했다. 320px·1280px에서 행·박스 크기, 폰트와 정렬, 링크 스타일, 긴 주소의 줄바꿈, URI와 브라우저 클립보드를 확인했다. 인증 중인 실제 사용자 세션을 자동화에 사용하지 않았고 실제 메일을 전송하지 않았다. [집중 시험](../../../tests/settings-reload.test.mjs)

### v0.9.7 공통 검수 반영

- 사용자 요청에 따라 `0.9.6 → 0.9.7` 검수 번들로 전환했다. PC 4175가 서버 최신 `0.9.7`, 최소 지원 `0.4.1`을 반환했다. 릴리스는 `d7d7b7d71d5bfecbf595919f`이며 배포용 자산 34개 해시를 전환 전에 대조했다. 보관된 `0.9.6`에서의 선택 업데이트와 고객지원 집중 시험은 **2/2 통과**했다. [PC 검수](http://127.0.0.1:4175/) · [LAN 검수 주소](https://192.168.0.3:4176/)
- 런처 기록에서 기존 PostgreSQL 재사용, Flyway V75와 같은 Backend 빌드, Spring 준비 완료를 확인했다. 승인 도구의 사용량 한도로 배포 후 LAN HTTPS 공개 Smoke와 운동 기록 지문의 직접 재대조는 실행되지 않았다. Backend·DB 스키마를 바꾸거나 스테이지·커밋·푸시하지 않았다.
