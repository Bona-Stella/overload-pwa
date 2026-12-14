# OVERLOAD WORK 12 · Phase A 고객지원 및 정보 영역 구조 조사

2026-12-14 KST · **조사 완료 · 사용자 검토 대기**

설정의 기존 카드와 목록에 고객지원·도움말·서비스 정보를 배치할 수 있다. 초기 문의는 버그 신고·기능 건의·일반 문의별 `mailto:`와 주소 복사로 접수한다. 도움말은 현행 제품 문서에서 발췌하고, 공지와 업데이트 내역은 PWA 정적 콘텐츠로 관리한다. 앱 버전은 기존 앱 관리 카드를 사용한다. Phase B에는 PWA 변경과 운영 설정만 필요하다. 고객지원 주소는 미확정이며, 실제 문의 동작은 운영 주소가 승인된 환경에서 제공한다.

조사 기준은 PWA `18d34df`(main, origin 대비 3개 앞섬)와 Backend `1ea8129`(main, origin 대비 2개 앞섬)다. 착수 시 작업 트리와 인덱스는 양쪽 모두 깨끗했다. 현행 구현과 문서상 배포·검수 기록을 대조했다. [Frontend 개발 현황](../frontend.md#87-v09-적용-범위와-구현-상태) · [Backend 개발 현황](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황) · [확정 결정과 후속 기록](../../product/Overload_UI_Decision_Log_v0.9.md#1025--2026-11-16-최신-정책-확정과-구현-경계)

## 1. 기존 설정 화면과 배치 제안

| 현재 순서 | 확인한 항목 |
| --- | --- |
| 내 계정 | 이메일·등급, 로그인 방식, 로그인된 기기. 공개 체험 계정은 계정 상세 진입과 기기 수를 제한한다. |
| 운동 설정 | 세트 사이 휴식, 휴식 타이머 알림, 유산소 거리 자동 추정, 운동 종목 보기, 사용 제조사 설정, 디로딩 설정. |
| 데이터 및 앱 | 루틴 가져오기·내보내기, 앱 새로고침. 인접한 앱 관리 카드에는 앱 설치 안내와 실행 버전·버전 확인이 있다. 설치형에서는 설치 행을 숨긴다. |
| 계정 및 데이터 삭제 | 전체 운동 데이터 초기화, 회원 탈퇴. 공개 체험 계정에서는 숨긴다. |
| 로그아웃 | 별도 하단 버튼. 기존 미전송 운동 확인 흐름을 사용한다. |

현행 제품 설정에서 고객지원·FAQ·사용법·공지·업데이트 내역 행은 찾지 못했다. 일반 설정에 새 영역을 붙일 자리는 운동 설정과 데이터·삭제 조작의 순서를 유지하기 쉬운 **앱 관리와 계정 및 데이터 삭제 사이**다. 서비스 정보의 앱 버전은 바로 위의 앱 관리 행이 담당하므로 같은 값을 한 번만 노출한다. [설정 메인 소스](../../../src/features/settings/SettingsMain.tsx#L31) · [설정 메인 명세](../../product/ui-ux.md#설정-메인) · [앱 관리 소스](../../../src/pwa/PwaStatus.tsx#L74)

| 그룹 | 행과 조작 |
| --- | --- |
| 고객지원 | 버그 신고 · 기능 건의 · 일반 문의. 각 행에서 메일 작성창을 열고 카드 아래에 주소 표시와 `이메일 주소 복사`를 둔다. |
| 도움말 | FAQ · 사용법. 설정의 해당 행에서 짧은 읽기 전용 내용을 연다. |
| 서비스 정보 | 공지사항 · 업데이트 내역. 실행 버전과 업데이트 확인은 인접한 기존 앱 관리 카드에 둔다. |

그룹에 접근성 이름을 부여하고 현재 설정의 제목 없는 카드 배치와 64px 조작 행을 따른다. 짧은 도움말·공지·이력은 공통 `Dialog`에서 표시한다. 설정 내 제자리 열기·닫기로 충분하며 기존 History와 닫기 후 포커스 복귀를 이용할 수 있다. 정보 출발점은 현재 인증된 설정 탭이다. 공개 체험의 노출 범위와 로그인 전 지원 진입은 Phase B 제품 검토에서 결정한다. 약관·개인정보 화면은 기존 공개 경로를 사용한다. [설정 카드 시각 규칙](../../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual-settings) · [공통 Dialog](../../../src/components/Dialog.tsx) · [화면 전환과 복귀](../screen-transitions.md) · [기존 공개 문서 경로](../../../src/features/auth/legal-document.ts)

## 2. Frontend 관련 파일과 재사용 범위

| 파일·컴포넌트 | 확인한 동작과 적용 지점 |
| --- | --- |
| [SettingsMain](../../../src/features/settings/SettingsMain.tsx) · [CSS](../../../src/features/settings/SettingsMain.module.css) | 공통 `Card`, 설정 전용 `SettingsRow`와 `RowContent`로 아이콘·제목·설명·화살표·구분선을 구성한다. `SettingsRow`는 현재 버튼이다. 문의 링크도 같은 `RowContent`와 스타일을 사용할 수 있으며, 실제 링크는 네이티브 `<a href>`가 적합하다. 주소 복사는 버튼으로 처리한다. |
| [공통 UI](../../../src/components/ui.tsx) · [Toast](../../../src/components/common-ui/Toast.tsx) · [Dialog](../../../src/components/Dialog.tsx) | 카드·버튼과 복사 결과 피드백을 재사용한다. 짧은 정적 콘텐츠는 기존 모달의 키보드·닫기·포커스 복귀 처리를 이용한다. |
| [Icon](../../../src/components/icons/Icon.tsx) · [settingsIcons](../../../src/components/icons/settings.tsx) · [accountIcons](../../../src/components/icons/account.tsx) · [feedbackIcons](../../../src/components/icons/feedback.tsx) | 공통 SVG 렌더러를 사용한다. 기존 이메일·정보 아이콘과 설정의 36px 상자·18px 도형, `--surface-input`·`--accent-icon`을 적용할 수 있다. |
| [AuthApp](../../../src/features/auth/AuthApp.tsx#L465) · [History](../../../src/app/navigation.ts) · [AppShell CSS](../../../src/app/AppShell.module.css#L1) · [테마](../../../src/app/theme.module.css) | 인증된 설정 탭 아래에 `SettingsMain`을 마운트한다. 설정은 모바일에서 가용 폭, PC에서 최대 520px인 중앙 단일 열이다. 하단 탭과 Safe Area는 공통 셸의 책임이다. 카드 그룹과 긴 주소에서도 동일한 폭으로 줄바꿈·포커스를 확보한다. |
| [PwaStatus](../../../src/pwa/PwaStatus.tsx) · [AppUpdateBoundary](../../../src/pwa/AppUpdateBoundary.tsx) | 실행 버전·수동 확인·설치와 선택·필수 업데이트 UI를 소유한다. 서비스 정보에서 같은 실행 버전이나 업데이트 제어를 중복 렌더링할 필요가 없다. |
| [LoginScreens](../../../src/features/auth/LoginScreens.tsx#L50) · [RoutineFileSettings](../../../src/features/settings/RoutineFileSettings.tsx#L104) | 로그인 약관 링크는 같은 출처 화면 이동을 처리하고, 루틴 내보내기는 Blob 다운로드용 링크를 사용한다. 조사한 제품 `src/`에서는 `mailto:`나 공통 외부 링크 실행기가 확인되지 않았다. |

## 3. Backend 관련 기능과 API

`docs/api` 인덱스, Spring 매핑·Security 및 `src/main`의 Entity·Repository·Migration을 검색했다. 문의 접수 API·Entity·Controller, 서비스 공지·FAQ·업데이트 내역 조회 API와 서비스 공지 데이터 모델은 확인되지 않았다. 디로딩의 `completion-notice`는 기간 완료 안내의 표시 예약이며, 서비스 공지로 사용할 콘텐츠가 없다. [Backend API 인덱스](../../../../overload-server/docs/api/README.md) · [디로딩 기간 계약](../../../../overload-server/docs/api/deload-periods.md) · [디로딩 완료 안내 Migration](../../../../overload-server/src/main/resources/db/migration/V68__deload_completion_notice.sql)

| 기존 경로 | 용도와 Phase B 재사용 |
| --- | --- |
| `GET /api/v1/app-version` | 공개 버전 정책. `latestVersion`, `minimumSupportedVersion`, `updateRequired`와 `Cache-Control: no-store` 헤더를 반환한다. 유효한 `X-App-Version`이 있을 때 최소 지원 버전보다 낮은지 판단한다. `OVERLOAD_APP_LATEST_VERSION`과 `OVERLOAD_APP_MINIMUM_SUPPORTED_VERSION`은 서버 실행 설정이며 기본값은 각각 `0.1.0`이다. 시작 시 형식과 순서를 검증한다. 설정의 최소 지원 표시는 이미 조회한 정책을 재사용한다. [계약](../../../../overload-server/docs/api/app-version.md) · [Controller](../../../../overload-server/src/main/java/com/overload/overload_server/appversion/AppVersionController.java) · [Security](../../../../overload-server/src/main/java/com/overload/overload_server/security/SecurityConfiguration.java#L114) |
| `GET /api/v1/health` | 운영용 공개 Health. 서비스 공지·장애 이력·문의 콘텐츠는 응답에 없다. [Health 계약](../../../../overload-server/docs/api/README.md#상태버전진단-3) · [Controller](../../../../overload-server/src/main/java/com/overload/overload_server/health/HealthController.java) |
| `POST /api/v1/diagnostics/client` | WORK 11의 제한된 익명 사건 수신. 기본 비활성, 승인된 환경에서 활성화하며 DB를 사용하지 않는다. 문의 접수·본문 저장·진단 조회에는 사용하지 않는다. [진단 계약](../../../../overload-server/docs/api/client-diagnostics.md) · [수신 필터](../../../../overload-server/src/main/java/com/overload/overload_server/observability/ClientDiagnostics.java) |
| 이메일 OTP·재인증 | 인증 이메일 발송 경로다. 사용자 문의의 수신 주소, 수신함 또는 폼으로 연결할 근거가 없다. [인증 HTTP 계약](../../../../overload-server/docs/api/authentication.md) · [OTP 메일 발송기](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/ResendOtpEmailSender.java) |

FAQ·사용법·공지·업데이트 내역은 PWA 번들에서 렌더링할 수 있다. 메일은 사용자 환경에서 작성·전송하고 기존 버전 정책은 현재 조회를 사용하므로 추가 API·DB·Migration은 필요 없다.

## 4. 이메일 접수의 구현 가능성

- **운영 적합성.** 세 유형의 제목과 짧은 본문으로 소량의 버그 신고·기능 건의·일반 문의를 구분해 초기 수신함에서 수동으로 처리할 수 있다. 실제 접수는 운영 수신함에 도착한 이메일로 확인한다. 앱에서는 작성창의 개방, 발송, 반송, 도착을 신뢰성 있게 판정할 수 없으므로 완료 피드백은 `주소를 복사했어요`처럼 앱이 확인한 행동에 한정한다. [메일 링크 동작](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a#linking_to_an_email_address) · [RFC 6068](https://www.rfc-editor.org/rfc/rfc6068.html)
- **링크와 인코딩.** 사용자가 직접 누른 기본 `<a href>`로 작성창에 넘긴다. 승인된 단일 주소와 고정 `subject`·`body`만 사용한다. 각 값에 UTF-8 퍼센트 인코딩을 한 번 적용하고 공백은 `%20`, 본문 줄바꿈은 CRLF를 `%0D%0A`로 인코딩한다. `&`, `?`, `#`, `+`가 필드 구분자로 해석되지 않는지 확인한다. 제목은 한 줄, 본문은 짧은 일반 텍스트로 유지한다. [RFC 6068 인코딩](https://www.rfc-editor.org/rfc/rfc6068.html#section-5)
- **주소 설정.** 전용 공개 빌드 설정 `VITE_SUPPORT_EMAIL`(이름 제안)을 한 곳에서 읽어 링크·표시·복사에 재사용한다. 설정 예시에는 빈 값만 둔다. 승인된 주소가 없거나 값이 유효하지 않으면 작성 링크·복사 버튼을 노출하지 않고 `고객지원 이메일 준비 중`으로 안내하거나 고객지원 카드를 출시 대상에서 보류한다. 변경 시 새 번들 릴리스가 필요한 방식이며 Backend 기능은 필요 없다. [Vite 설정 예시](../../../.env.example) · [프로젝트 빌드 설정](../../../vite.config.ts) · [Vite 환경 변수](https://vite.dev/guide/env-and-mode.html#env-variables)
- **대체 동작.** 구성된 주소는 선택 가능한 텍스트로 항상 표시한다. 사용자가 복사를 누르면 `navigator.clipboard.writeText`를 실행하고 실패하면 주소를 직접 선택할 수 있게 한다. 등록된 메일 처리기가 없거나 메일 전송이 실패하면 복사한 주소를 사용자가 선택한 메일 앱이나 웹메일에 붙여 넣을 수 있다. WORK 11의 복사와 수동 선택 패턴은 해당 컴포넌트 내부에 있다. 주소 복사는 같은 브라우저 API를 사용하되 주소만 다룬다. [기존 복사 구현](../../../src/components/common-ui/ErrorDetails.tsx#L41) · [Clipboard의 보안 컨텍스트·권한](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText)
- **브라우저와 설치형.** 모바일 브라우저, 홈 화면의 설치형 PWA, PC 브라우저 모두 동일한 링크를 사용한다. 실제 인계는 OS·브라우저의 기본 이메일 처리기와 사용자 설정에 따라 달라진다. 설치형에서는 메일 화면으로 전환한 뒤 원래 앱 창으로 복귀하는 경로도 확인해야 한다. 처리기 등록을 추측해 주소 복사를 숨길 근거는 없다. Phase A에서는 메일 앱 실행이나 발송을 실측하지 않았다. [PWA 실행 모드 구현](../../../src/pwa/PwaStatus.tsx#L21) · [Manifest](../../../public/manifest.webmanifest) · [iPhone 기본 메일 앱 설정](https://support.apple.com/en-us/121430)

## 5. 유형별 메일 템플릿 제안

| 유형 | 제목 | 본문에 넣을 줄 |
| --- | --- | --- |
| 버그 신고 | `[OVERLOAD] 버그 신고` | 문의 내용 · 오류가 발생한 화면과 직전 조작 · 예상한 동작과 실제 동작 · 기기 및 브라우저(직접 입력) · 앱 버전 · 문의 정보(선택, 직접 붙여넣기) |
| 기능 건의 | `[OVERLOAD] 기능 건의` | 문의 내용 · 사용 중 불편했던 상황 · 원하는 동작 · 기기 및 브라우저(관련 있는 경우 직접 입력) · 앱 버전 |
| 일반 문의 | `[OVERLOAD] 일반 문의` | 문의 내용 · 관련 화면 또는 발생 상황(해당 시) · 기기 및 브라우저(관련 있는 경우 직접 입력) · 앱 버전 |

항목은 줄마다 빈 입력 안내로 두고, 앱이 미리 채우는 값은 확인된 **현재 실행 앱 버전**으로 제한한다. 버전을 모르면 빈칸을 유지한다. 이용자가 메일 작성창에서 제목과 본문을 편집하고 확인한 뒤 전송한다. 기기·브라우저의 원문 식별자 수집은 필요 없으며, 버그 신고에만 기존 `문의 정보 복사`의 선택적 붙여넣기 안내를 둔다. [실행 버전의 출처](../../../src/pwa/version-policy.ts#L1) · [메일 초안 필드 규격](https://www.rfc-editor.org/rfc/rfc6068.html#section-4)

## 6. FAQ 및 사용법에 재사용할 자료

PWA의 `README.md`, `docs`, `src`, `public`과 Backend의 문서·제품 소스를 검색했다. 앱에 바로 제공할 통합 사용자 FAQ·사용법 콘텐츠나 전용 메뉴는 확인되지 않았다. README의 설치·화면 설명은 출발점이며, 정책과 UI 조작은 아래 현행 자료를 우선 적용한다. [README 설치와 오프라인 안내](../../../README.md#-pwa-설계) · [Frontend 현행 구현](../frontend.md#87-v09-적용-범위와-구현-상태)

| 주제 | 발췌할 원문 및 앱에서 안내할 범위 |
| --- | --- |
| 앱 사용 시작 | iPhone 설치, 일반 브라우저와 홈 화면 앱의 차이, 최초 온라인 준비, 버전 확인. [PWA 관리 조작](../../product/ui-ux.md#pwa-auth-final-ux) · [PWA 설치·인증 결정](../../product/Overload_UI_Decision_Log_v0.9.md#pwa-auth-policy) |
| 운동 기록·루틴 | 홈에서 운동 시작 → 진행·휴식 → 종료 → 기록 확인, 루틴 생성·편집·가져오기·내보내기, 기록 정정. [홈](../../product/ui-ux.md#d02-home-ux) · [루틴](../../product/ui-ux.md#33-루틴-상세편집생성) · [루틴 파일](../../product/ui-ux.md#n02-n03b-routine-file-ux) · [기록 정정](../../product/ui-ux.md#workout-record-batch-ux) |
| 주간 일정 | 루틴 탭의 프리셋·활성 전환·자동 순환과 주간 일정 편집. 교환 안내는 일반의 반복 요일과 디로딩의 실제 날짜 차이를 지킨다. 현재 HEAD의 조작은 길게 눌러 드래그다. [루틴 탭 명세](../../product/ui-ux.md#32-루틴-목록--routinelist) · [주간 일정 계약](../../../../overload-server/docs/api/weekly-schedule.md) · [WORK 10 최종 마감](WORK10-FINAL-CLOSEOUT.md#완료-범위) |
| 디로딩 | 홈의 디로딩 추천·시작·종료 흐름, 사용자 설정과 기존 기록 보존. [디로딩 화면 흐름](../../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [디로딩 v1.8](../../product/Overload_Deloading_Design_Specification_v1.8.md) · [설정 조작](../../product/ui-ux.md#work09-deload-settings-ux) |
| 계정·데이터 | 로그인 기기, 미전송 운동이 있을 때 로그아웃, 운동 데이터 초기화와 계정 탈퇴의 효과. [인증·미전송 보호](../authentication.md#로그인-기기와-미전송-보호) · [초기화 UI](../../product/ui-ux.md#n04b-workout-reset-ux) · [회원 탈퇴 UI](../../product/ui-ux.md#n05b-account-withdrawal-ux) |
| 오류·복구 | 재접속 시 진행 운동 이어가기, 저장 결과 미확인 시 기존 확인, 지원에 전달할 정보 복사. [진행 운동 보호와 복원](../frontend.md#12-진행-운동의-로컬-보호-및-복원) · [WORK 11 오류 상세](WORK11-PHASE-D-ERROR-UX-POLICY.md#10-오류-상세-및-문의-연결--공통-dialog) · [기술 마감](WORK11-TECHNICAL-CLOSEOUT.md#오류-ux-구현과-검증) |

FAQ는 질문·짧은 답변으로, 사용법은 작업 순서로 표시한다. 겹치는 질문은 해당 사용법 항목을 가리키고, 같은 절차를 반복 작성하지 않는다. 저장소 문서 전체를 브라우저로 가져오는 대신 승인된 사용자용 발췌와 원문 근거를 작은 정적 모듈로 유지한다. Phase B에서 각 문구를 현재 제품 화면과 대조하면 저장소 내부 링크·개발 전용 옵션·과거 Preview 내용을 사용자에게 노출하지 않고도 기존 문서를 활용할 수 있다.

## 7. 공지사항·업데이트 내역·버전 관리

- **현재 출처.** `package.json`과 lockfile 루트는 `0.9.3`이다. 빌드가 버전을 실행 JS·HTML 메타·Worker·`release.json`에 반영한다. `release-notes.ts`는 현재 `title`·`items` 블록 하나를 보관한다. 빌드는 이를 해당 산출물의 `release.json.notes`에 넣고, PWA는 공개 버전 정책과 메타데이터 버전이 일치할 때 업데이트 화면에 설명을 공급한다. 앱에 여러 버전의 이력을 보여주는 아카이브는 확인되지 않았다. [앱 버전](../../../package.json) · [Lockfile](../../../package-lock.json#L1) · [빌드](../../../scripts/pwa-build.ts) · [정적 노트](../../../src/pwa/release-notes.ts) · [등록·검사](../../../src/pwa/registration.ts#L165) · [업데이트 UI](../../../src/pwa/AppUpdateBoundary.tsx)
- **내용 검수 필요.** 현재 정적 노트는 두 날짜를 선택하는 교환 조작도 안내한다. WORK 10 최종 소스에서는 버튼을 제거해 그 모드에 진입하는 제품 조작이 사라졌다. Phase B에서 해당 문구를 현행 앱용 사용법으로 그대로 가져오면 오안내가 된다. 버전별 업데이트 설명은 해당 버전이 실제로 제공한 조작을 기준으로 기록하고, 새 릴리스에서 길게 눌러 드래그하는 현재 조작을 설명한다. [현재 정적 노트](../../../src/pwa/release-notes.ts) · [WORK 10 최종 마감](WORK10-FINAL-CLOSEOUT.md#완료-범위)
- **업데이트 내역 제안.** `release-notes.ts`를 버전·공개일·기존 노트 블록의 정적 목록으로 확장한다. 앱 이력은 승인 기록의 사용자 체감 변경만 최신순으로 보여준다. 빌드에는 해당 빌드 버전의 노트 블록만 선택해 전달하고 기존 `release.json.notes`의 배열 계약을 유지한다. 해당 버전에 승인된 노트가 없으면 이력의 다른 버전을 대신 붙이지 않는다. Git 변경 이력과 WORK 마감 보고서를 내용 검증에 사용한다. [현재 빌드 계약](../../../scripts/pwa-build.ts) · [WORK 10 배포 기록](WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md#배포와-인수인계) · [PWA 버전 배포 절차](../pwa-updates.md)
- **공지 제안.** 정적 공지에 게시일·제목·짧은 본문만 두고 최신순으로 표시한다. 승인된 글이 없으면 `등록된 공지사항이 없어요`를 표시한다. 업데이트 이력에는 버전별 변경을, 공지에는 운영 안내를 적는다. 번들형은 새 배포 전까지 기존 앱에 새 글이 나타나지 않으므로 긴급 실시간 공지 채널을 전제로 하지 않는다. 현재 Phase B 요구에는 공지 API·별도 JSON 요청·CMS가 필요 없다. [정적 빌드와 오프라인 정책](../frontend.md#11-pwa-개발-규칙) · [공지와 구별되는 Health 계약](../../../../overload-server/docs/api/README.md)
- **버전 표시.** 현재 실행 버전은 기존 `PwaStatus` 값, 최소 지원 버전은 `pwaSnapshot().policy.minimumSupportedVersion`을 재사용한다. 서버 최신 버전을 노출할 경우 `서버 최신 버전`으로 명시하고, 실행 버전과 최신 확인 상태는 기존 검증 흐름을 따른다. 정책 미조회는 `확인 전`, 실패로 확인할 수 없으면 `확인할 수 없음`으로 표시한다. 직전 확인값을 유지할 때는 확인된 시점 또는 이전 조회값임을 구분한다. 기본값 `0.1.0`이나 현재 실행 버전으로 운영 최소값을 추정하지 않는다. [버전 상태](../../../src/pwa/registration.ts#L70) · [앱 관리](../../../src/pwa/PwaStatus.tsx) · [서버 정책 계약](../../../../overload-server/docs/api/app-version.md)

WORK 10 문서의 마지막 공통 환경 배포 기록은 앱·Worker `0.9.3`, release `85599acd77f93e9300cfc568`, 서버 최신 `0.9.3`·최소 지원 `0.4.1`이다. 최종 버튼 제거는 재배포하지 않았다는 기록이 있다. 이 값은 문서상 당시 기록이며 Phase A에서 현재 실행 인스턴스에 접속해 재확인하지 않았다. Phase A의 소스 버전은 `0.9.3 → 0.9.3`이다. [배포 기록](WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md#배포와-인수인계) · [최종 소스 적용 범위](WORK10-FINAL-CLOSEOUT.md#적용-및-git-상태)

## 8. WORK 11 진단 정보 연계

| 확인 항목 | 현재 소스 경계 |
| --- | --- |
| 오류 상세와 복사 | `ErrorDetails`는 공통 Dialog 또는 인라인에서 발생 시각·기능·앱 버전·릴리스·브라우저/설치 앱 유형·사용 가능한 추적 번호를 보여준다. 복사 텍스트는 표시용 오류 문구와 실제 표시 행으로 만든다. Clipboard 실패 시 읽기 전용 텍스트 영역을 제공한다. [오류 상세](../../../src/components/common-ui/ErrorDetails.tsx) |
| Request ID와 연결 추적 번호 | 요청에서 유효한 UUID를 받은 경우 `요청 번호`와 `연결 추적 번호`로 각각 표시한다. 원래 요청의 서버·게이트웨이 로그 대조에 사용한다. [Frontend 매핑](../../../src/app/request-issue.ts) · [Backend 요청 필터](../../../../overload-server/src/main/java/com/overload/overload_server/http/RequestIdFilter.java) |
| Diagnostic ID | 진단 큐가 서버의 `204` 수신을 확인한 뒤 `진단 번호`를 표시한다. 오프라인·비활성·미수신으로 번호가 없을 수 있다. `204`는 접수 사실이며 로그의 최종 보존이나 고객지원 이메일의 접수를 뜻하지 않는다. [진단 클라이언트](../../../src/diagnostics/client.ts#L133) · [수신 계약](../../../../overload-server/docs/api/client-diagnostics.md) |
| 오류 유형과 HTTP 상태 | `requestIssue`는 상태·실패 유형을 사용자 문구로 매핑한다. 수집 사건에는 허용된 `event`·`errorCode`와 관측 가능한 경우 HTTP `status`가 있다. 현재 **오류 상세와 복사 텍스트에는 원시 상태 숫자·오류 코드 행이 없다**. 버그 신고 템플릿은 이 값의 자동 포함을 전제로 하지 않는다. [오류 유형 매핑](../../../src/app/request-issue.ts#L10) · [수집 허용 필드](../../../../overload-server/docs/api/client-diagnostics.md#사건-스키마) |
| 실행 버전·릴리스와 정제 | 실행 빌드 버전과 확인된 릴리스 ID를 구별한다. 요청·운동 원문, URL 쿼리, 토큰·인증 헤더, 예외 메시지·스택과 사용자의 입력은 진단 수집·복사에 넘기지 않는 기존 경계를 따른다. [진단 컨텍스트와 릴리스 기록](../../../src/diagnostics/client.ts#L170) · [운영 관측성 정제 기준](../observability.md) |

권장 흐름은 `오류 상세 → 문의 정보 복사 → 설정 → 버그 신고 → 메일 작성창 → 필요 시 직접 붙여넣기 → 확인 후 직접 전송`이다. 버그 신고 템플릿에 복사한 정보의 붙여넣기 위치만 제공한다. 클립보드를 읽거나 최근 오류를 따로 저장·주입할 필요가 없다. 루트 렌더 실패, 로그인 불가, 필수 업데이트 차단에서 설정으로 이동하지 못하면 기존 복사를 먼저 사용하고 앱 복구 뒤 작성할 수 있다. 주소를 알고 있다면 메일 앱에서 직접 작성할 수 있다. 실패 화면에서 인증 또는 업데이트 차단을 우회하는 경로는 최소 범위에 포함하지 않는다. [렌더 실패 화면](../../../src/diagnostics/RenderBoundary.tsx) · [필수 업데이트 화면](../../../src/pwa/AppUpdateBoundary.tsx) · [WORK 11 후속 검수](WORK11-TECHNICAL-CLOSEOUT.md#후속-검수)

WORK 11의 코드와 과거 집중 검증 기록을 재사용 근거로 삼았다. 해당 마감에는 일괄 UI 검수·iPhone 실기기·일부 공통 환경 적용 확인이 후속으로 남아 있다. 이번 조사에서 이 검수 상태를 갱신하지 않았다. [WORK 11 기술 마감](WORK11-TECHNICAL-CLOSEOUT.md)

## 9. 개인정보와 운영 정책 검토

- 운영자가 실제 공개 지원 주소, 수신함 책임자 및 접근 권한, 답장·보존·삭제 기준을 확정한다. 주소는 공개 클라이언트 설정값이다. 사용자 계정 이메일, 비밀번호, OTP·세션·CSRF·OAuth 값과 운동·루틴·메모·파일·로그 원문은 자동으로 읽거나 채우지 않는다. 보낸 주소와 수동 입력·붙여넣기 내용은 메일 제공자와 수신함을 통해 전달될 수 있으므로 발송 전 확인을 안내한다. 현행 법적 문서는 검토용 예시다. 실제 처리방침의 문구와 보존기간을 이 단계에서 정하지 않는다. [PWA 비로그인 문서 정책](../../product/Overload_UI_Decision_Log_v0.9.md#10474-인증-구조-및-비로그인-문서-열람) · [법적 문서 화면](../../../src/features/auth/LegalScreen.tsx) · [WORK 11 민감정보 처리](../observability.md)
- 유형별 제목은 운영자가 수동 분류할 수 있는 정도로 고정한다. 앱이 이메일 전송 실패를 재시도하거나 수신을 보장하지 않는다. 메일 앱 미연결과 Clipboard 실패에는 같은 화면의 주소·수동 선택을 제공한다. 이미 복사한 진단 정보는 주소를 복사하면 덮어쓸 수 있으므로, 수동 메일 작성에서는 주소를 먼저 입력한 뒤 오류 화면에서 진단 정보를 다시 복사하는 순서를 안내할 수 있다. [기존 문의 정보 복사](../../../src/components/common-ui/ErrorDetails.tsx#L41) · [Clipboard 쓰기 동작](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText)
- FAQ·사용법은 제품 조작 변경과 함께 원문을 대조하고, 공지는 승인된 게시물을 기록하며, 업데이트 내역은 해당 릴리스의 변경 내용을 기준으로 발행한다. 최소 지원 버전은 운영 설정과 기존 필수 업데이트 검증에 속하며 정적 글에 복제하지 않는다. [현황 갱신 규칙](../frontend.md#현황-갱신) · [PWA 배포와 검수](../pwa-updates.md)

## 10. 최소 구현 범위

1. 설정 하단에 고객지원·도움말·서비스 정보 그룹을 기존 카드를 사용해 추가한다. 짧은 정보 화면에는 공통 읽기 전용 Dialog를 적용한다.
2. 승인된 공개 주소가 있을 때 유형별 `mailto:`와 주소 복사·수동 선택을 제공한다. 주소가 미정이어도 도움말·서비스 정보는 독립적으로 작업할 수 있다.
3. 사용법·FAQ 발췌, 날짜 중심 정적 공지, 버전 중심 업데이트 내역을 제공한다. 기존 앱 관리 카드에서 실행 버전과 이미 조회된 최소 지원 정책을 표시한다.
4. 버그 신고는 WORK 11의 기존 복사 패턴으로 안내한다. 메일에 참여하는 진단 데이터는 사용자가 직접 붙여넣은 정보에 한정한다. [공통 복사](../../../src/components/common-ui/ErrorDetails.tsx) · [기존 버전 카드](../../../src/pwa/PwaStatus.tsx)

## 11. Phase B 구현·검증 순서

1. **내용과 노출 승인.** 고객지원 주소와 수신함 운영자를 확정하고, 제목·도움말 발췌·최초 공지/이력 및 공개 체험 노출을 검토한다. 주소가 확정되기 전에는 정적 콘텐츠와 설정 구조부터 작업할 수 있다.
2. **설정에 연결.** 기존 카드·행 스타일과 Dialog를 적용한다. 정적 콘텐츠 첫 화면을 즉시 표시하고 닫기·뒤로가기와 포커스 복귀를 유지한다. 기존 PWA 상태에서 확인된 최소 버전을 읽는다. [설정 전환 규칙](../screen-transitions.md)
3. **메일·정적 이력 연결.** 승인된 설정값으로 메일 링크와 복사를 활성화한다. 한글·특수문자·CRLF를 확인하고, 정적 이력에서 해당 배포 버전의 요약을 기존 업데이트 메타데이터에 공급한다. WORK 11 복사 동작은 그대로 사용한다. [빌드 계약](../../../scripts/pwa-build.ts) · [기존 오류 상세](../../../src/components/common-ui/ErrorDetails.tsx)
4. **집중 검증.** PC Chrome/Edge, iPhone Safari와 홈 화면 설치형 PWA, 지원 대상으로 삼은 Android Chrome/설치형에서 작성창 인계와 앱 복귀를 확인한다. 미설정 주소·메일 처리기 미연결·Clipboard 거부/비보안 환경, 한국어 제목·본문·긴 주소, 좁은 폭과 키보드, 복사·직접 붙여넣기, 정책 미조회/실패와 기존 업데이트 보호를 확인한다. 적용할 산출물의 노트와 버전이 일치하는지 대조한다. 실기기·메일 수신 결과와 자동 검증 결과는 각각 기록한다. [설정 회귀 기반](../../../tests/settings-reload.test.mjs) · [버전 검사](../../../tests/pwa-version.test.mjs) · [WORK 11 검수 인수인계](WORK11-TECHNICAL-CLOSEOUT.md#후속-검수)
5. **일괄 UI 검수 후 적용 검토.** 별도 Preview 대신 다른 작업과 같은 검수 일정에 포함한다. 제품 번들을 검수용으로 제공한다면 당시 적용되는 앱 버전·검수 배포 절차를 따른다. 제안 범위에는 저장 형식과 API 변경이 없어 선택 업데이트 대상으로 판단하며, 최소 지원 변경과 로컬 초기화가 필요한 근거는 현재 없다. [프로젝트 버전 규칙](../../../AGENTS.md#검수-빌드와-앱-버전) · [PWA 배포 절차](../pwa-updates.md)

## 12. Phase B 예상 변경 파일

| 구분 | 파일과 변경 이유 |
| --- | --- |
| 설정 배치 | [SettingsMain.tsx](../../../src/features/settings/SettingsMain.tsx) · [SettingsMain.module.css](../../../src/features/settings/SettingsMain.module.css). 카드 삽입, 이메일 링크와 버튼의 공유 행 스타일, 주소 줄바꿈을 담당한다. |
| 정적 도움말·공지와 표시 | 신규 후보 `src/features/settings/support-content.ts` · `src/features/settings/SupportInfoCards.tsx`. FAQ·사용법·공지 원고를 기존 Dialog와 카드로 렌더링한다. 본문 구성 규모에 따라 표시를 설정 파일 안에 둘 수 있다. |
| 메일 설정과 템플릿 | 신규 후보 `src/features/settings/support-email.ts` · [`.env.example`](../../../.env.example). 공개 주소 설정·검증과 세 템플릿의 `mailto:` 조합을 한 곳에 둔다. |
| 앱 버전과 이력 | [PwaStatus.tsx](../../../src/pwa/PwaStatus.tsx) · 필요 시 [PwaStatus.module.css](../../../src/pwa/PwaStatus.module.css) · [release-notes.ts](../../../src/pwa/release-notes.ts) · [pwa-build.ts](../../../scripts/pwa-build.ts). 버전 표시를 확장하고 버전별 이력에서 해당 빌드의 노트를 고른다. |
| 집중 검증·마감 문서 | 기존 [pwa-version.test.mjs](../../../tests/pwa-version.test.mjs) · [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs)에서 적용 범위에 맞게 보완할 수 있다. 승인된 UI와 검증 상태는 [UI/UX](../../product/ui-ux.md)와 [Frontend 현황](../frontend.md)에 기록한다. |

기존 Dialog를 사용하면 `AuthApp.tsx`와 `navigation.ts`의 새 화면 상태가 필요 없다. 기존 아이콘 정의로 충분하며, `ErrorDetails.tsx`·수집 클라이언트·Worker 프로토콜·Backend·Migration은 예상 변경 목록에서 제외한다. 앱 버전 파일은 실제 검수용 번들을 제공하는 단계의 버전 규칙을 적용할 때만 변경 대상이다. [Dialog History](../../../src/components/Dialog.tsx#L29) · [기존 이메일 아이콘](../../../src/components/icons/account.tsx) · [PWA 업데이트 계약](../pwa-updates.md)

## 13. 제한 사항 및 Phase A 확인 범위

- 지원 범위는 이메일로 수신하는 세 유형과 정적 정보 제공이다. 제품 범위에서 접수 API·문의 DB·관리 화면·티켓/처리 상태·회원별 이력·외부 고객지원 플랫폼·자동 수집/분류·CMS·신규 UI 시스템과 라이브러리를 제외한다. [현행 API 인덱스](../../../../overload-server/docs/api/README.md) · [설정 UI 기준](../../product/ui-ux.md#설정-메인)
- Phase A에서는 이 보고서만 작성했다. 양쪽 Git 기준과 관련 파일·문서, 보고서 상대 링크 및 공백을 확인했다. 제품 코드·버전·서버 설정·데이터를 변경하는 작업, Preview 제작, 공통 검수 기동·배포, Stage·Commit·Push 및 전체 테스트·빌드는 수행 범위에서 제외했다.
- 사용자의 검토와 Phase B 결정이 남아 있다. 특히 실제 운영 주소, 문의 데이터 취급 문구와 운영 기준, 설치형·모바일의 메일 처리기 인계 및 실제 수신 여부는 Phase A에서 확정하거나 검증할 수 있는 근거가 없다.
