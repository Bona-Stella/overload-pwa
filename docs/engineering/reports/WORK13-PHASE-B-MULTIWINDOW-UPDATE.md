# OVERLOAD WORK 13 Phase B · 다중 창 협력형 업데이트

**2026-12-14 KST · R01 공통 검수 v0.9.8 배포 완료 · 사용자 실기기 검수 대기**

다른 창이 감지되면 `다른 창도 업데이트`에서 동의를 받는다. 같은 저장소의 모든 대상 문서가 운동과 저장 상태를 확인한 경우에만 Worker를 전환한다. 각 창이 실제 제어 Worker와 실행 자산을 검증하며, 완료 수에는 새 문서를 검증한 창만 포함한다. [Phase A 조사](WORK13-PHASE-A-MULTIWINDOW-UPDATE-AUDIT.md) · [화면 조작](../../product/ui-ux.md#pwa-auth-final-ux)

## 1. 구현과 데이터 보호

1. `지금 업데이트`는 기존 단일 창 경로를 사용한다. 다른 창이 발견되면 함께 업데이트할지 선택할 수 있다. 확인을 취소하면 기존 안내와 실행 중인 문서를 유지한다. 어느 창이라도 협력할 수 없으면 작업을 마치고 직접 닫은 뒤 다시 시도하도록 안내한다.
2. 확인하면 검증된 후보 Worker가 저장소 키의 `clients.matchAll({ type: 'window', includeUncontrolled: true })` 결과로 참여 문서를 정한다. 각 문서에 전용 응답 포트와 임시 참가 식별자를 보내 준비와 적용 직전 재확인을 요청한다. 개별 응답은 최대 4초, 준비 상태의 유효기간은 12초다. 같은 시도에서 새 창이나 사라진 창이 확인되면 보류하고, 다음 시도에서 목록과 작업 상태를 다시 검증한다. 수신기가 없는 구버전, 차단·정지·미응답 문서, 검증할 수 없는 동일 출처 문서도 보류 조건이다. [Worker 요청 처리](../../../src/pwa/worker.js) · [클라이언트 열거 규격](https://w3c.github.io/ServiceWorker/#clients-matchall)
3. 기존 AuthApp·WorkoutWorkspace 가드와 읽기 전용 IndexedDB 검사를 각 창에서 수행한다. 진행 운동, START, 봉인된 SNAPSHOT/FINISH, ACK 미확정과 미전송 데이터, 운동 편집 Web Lock, 계정·인증 변경, 입력·루틴·설정 편집을 보호한다. 조합 메모의 메모리·로컬 미처리 상태도 검사한다. 준비된 문서는 새 조작을 잠근다. 공용 API와 운동·메모 저장 경로는 공유 Web Lock으로 쓰기에 진입하고 Worker는 적용 요청까지 배타적으로 잠근다. 쓰기 시도가 거절된 문서는 준비를 다시 증명해야 하며 이번 시도는 보류된다. 동시 협력 시도도 Worker에서 거절한다. [화면과 인증 가드](../../../src/features/auth/AuthApp.tsx) · [운동 가드](../../../src/features/workout-online/WorkoutWorkspace.tsx) · [쓰기 잠금](../../../src/pwa/update-write-lock.ts) · [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)
4. C05의 SHA-256, 후보 릴리스 ID·버전, 활성화 완료 마커와 실제 `navigator.serviceWorker.controller` 검증을 재사용한다. 준비한 창은 다시 한 번 작업 상태를 확인한 후 자체 새로고침한다. 이미 실행 릴리스가 일치하는 창은 복구 시 실제 controller와 자산만 다시 확인한다. 다른 창에 `navigate()`를 호출하거나 종료를 시도하지 않는다. 협력 전환에서는 검증된 구 셸 캐시를 보존하여 새로고침하지 못한 문서의 기존 해시 자산 요청을 처리한다. 후속의 일반 단일 창 활성화에서 기존 정리 규칙을 사용할 수 있다. [페이지 전환·확인](../../../src/pwa/registration.ts) · [C05 기존 검증](WORK11-TECHNICAL-CLOSEOUT.md#격리-chromium-판정)
5. 각 창이 기존과 같은 JS 버전·HTML 메타·진입 자산 목록 확인과 제어 Worker 검증을 통과해야 완료가 한 건 늘어난다. 짧은 수명의 릴리스별 진행 기록으로 재실행한 창에서도 확인된 수를 표시한다. 일부 재실행 또는 전환 메시지가 유실되면 남은 창의 기존 재시도 경로를 사용한다. Worker 활성화 실패나 권한·저장 상태 변화는 창의 재로드를 막는다. 최소 지원 버전, 선택/필수 업데이트, `CHECK_RELEASE_WINDOW`의 단일 창 제약, Safari 복구 URL과 운동 요청 재확인 계약을 유지했다. [버전 정책과 복구](../pwa-updates.md)

## 2. 변경 파일

| 변경 범위 | 파일 |
| --- | --- |
| 업데이트 UI, 문서별 준비·적용·완료 확인, Worker 전환과 캐시 | [AppUpdateBoundary.tsx](../../../src/pwa/AppUpdateBoundary.tsx) · [AppUpdateBoundary.module.css](../../../src/pwa/AppUpdateBoundary.module.css) · [registration.ts](../../../src/pwa/registration.ts) · [worker.js](../../../src/pwa/worker.js) |
| 인증·운동 보호 확인과 API/IndexedDB 쓰기 진입 보호 | [update-write-lock.ts](../../../src/pwa/update-write-lock.ts) · [AuthApp.tsx](../../../src/features/auth/AuthApp.tsx) · [auth/api.ts](../../../src/features/auth/api.ts) · [WorkoutWorkspace.tsx](../../../src/features/workout-online/WorkoutWorkspace.tsx) · [storage.ts](../../../src/features/workout-online/storage.ts) · [combination-memo-session.ts](../../../src/features/workout-online/combination-memo-session.ts) · [combination-memo-storage.ts](../../../src/features/workout-online/combination-memo-storage.ts) |
| 격리 브라우저 및 현재 안내 회귀 | [work11-browser.test.mjs](../../../tests/work11-browser.test.mjs) · [settings-reload.test.mjs](../../../tests/settings-reload.test.mjs) |
| 구현 현황·UI·배포 절차 | [frontend.md](../frontend.md#115-pwa-업데이트) · [ui-ux.md](../../product/ui-ux.md#pwa-auth-final-ux) · [pwa-updates.md](../pwa-updates.md#선택과-적용) · 이 보고서 |

## 3. 검증

브라우저 검증은 임의 루프백 포트, 독립 Chrome 프로필, 합성 버전 정책과 임시 Vite 산출물에서 수행했다. 일반 샌드박스에서 Chrome Crashpad가 시작되지 않아 격리 테스트 명령만 승인된 실행 경로로 재실행했다. 처음에는 표준 자동 활성화 후 기존 문서에 controller가 생기지 않는 준비 단계와 정책 조회 경합이 시험을 막았다. 초기 Worker 활성화, 페이지 재실행, 정책 확인 완료를 순서대로 기다리도록 하니 실제 다중 창 시나리오까지 실행됐다.

| 검증 | 결과 및 범위 |
| --- | --- |
| WORK 13 격리 Chromium | **9/9 통과.** 확인 취소 후 두 창의 1회 재실행과 실행 버전·제어 Worker·진입 자산 검증, 무응답 창 보류, 운동 편집권 보류, 준비 이후 실제 IndexedDB 쓰기 차단, 대상 창이 닫히거나 새로 열릴 때 보류, 동시 시도 차단, 활성화 실패 시 구 캐시 보존, 전환 메시지 유실 후 부분 완료 및 명시 재시도를 확인했다. [격리 검사](../../../tests/work11-browser.test.mjs) |
| 기존 업데이트 집중 Chromium | **3/3 통과.** 필수 업데이트와 지속된 START의 보류, 다른 창 종료 후 단일 적용, 선택 업데이트, Safari 복구 URL과 이전 controller 교체를 확인했다. Safari 복구 URL은 Chromium에서 검사했다. [회귀 검사](../../../tests/settings-reload.test.mjs#L72) |
| 집중 자동 검사 | `tests/combination-memo.test.mjs`, `tests/workout-local.test.mjs`, `tests/pwa-version.test.mjs`, `tests/pwa-offline.test.mjs` 79개 통과. Worker의 자산 해시 실패, 스키마 호환성, `CHECK_RELEASE_WINDOW` 단일 창 제약을 포함한다. |
| TypeScript·변경 파일 ESLint | **통과.** `tsc -b --pretty false`와 변경된 TS·TSX·JS·테스트 ESLint 검사를 실행했다. |
| 프로덕션 빌드 | 임시 출력의 앱·Worker·공개 릴리스 메타데이터는 모두 `0.9.7`, 릴리스 ID `d3d6c21e4714d91d70a8a802`이며 포함 정적 자산 34/34의 SHA-256이 일치했다. PostCSS 입력 경로 및 Vite 대형 청크 경고가 있었고 빌드는 완료됐다. 산출물은 검증 뒤 제거했다. |

## 4. 브라우저 제약과 남은 검수

- 실제 데스크톱 탭+설치형 창, Android의 브라우저+설치형 창에서 같은 저장소로 열거되는 범위와 앱 복귀 시 재검증을 확인한다. 준비 또는 재실행 때 화면을 백그라운드로 보내거나 정지·복귀시키고 조작과 임시 안내가 해제되는지 검수한다. 백그라운드에서 장시간 정지한 창의 즉시 적용은 보장할 수 없다. [Chromium 페이지 수명 주기](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)
- iPhone은 Safari 탭 간, 홈 화면 앱, Safari와 홈 화면 앱 동시 실행을 각각 테스트한다. Safari와 홈 화면 앱은 별도 저장소를 사용한다. 각 실행 환경에서 버전 확인을 수행한다. 신뢰 HTTPS의 잠금·재개·오프라인 복귀, 홈 화면 PWA의 작업 보호 및 기존 Safari 복구를 확인한다. 자동 확인에는 Chrome에서의 URL 복구 결과만 포함된다. [Apple 홈 화면 앱 저장소](https://developer.apple.com/videos/play/wwdc2023/10120/?time=190)
- 격리 브라우저의 운동 보호는 실제 운동 편집 Web Lock과 합성 IndexedDB 쓰기를 사용했다. 실제 Spring·사용자 운동의 START·SNAPSHOT·FINISH를 다중 창 전환 중 재전송하지 않았다. 운동 쓰기의 기존 자동 검사와 WORK 11 증거를 사용한다. 다음 실기기 검수에서는 합성 계정으로 보류 후 원본과 편집권을 확인한다. [WORK 11 운동 복구](WORK11-TECHNICAL-CLOSEOUT.md#오류-ux-구현과-검증)

## 5. Phase B 당시 Git 및 검수 상태

시작 시 PWA HEAD는 `5bb6e19`와 앱 `0.9.7`, Backend HEAD는 `1ea8129`였고 양쪽 인덱스에 스테이지된 변경은 없었다. 기존 미추적 Phase A 보고서를 보존했다. 앱과 잠금 파일의 버전은 `0.9.7 → 0.9.7`이다. 공통 PC 4175·LAN HTTPS 4176에 배포하거나 서버 최신·최소 지원 값을 변경하지 않았다. 공통 PC의 마지막 기록은 최신 `0.9.7`과 최소 지원 `0.4.1`이며 이번 단계에서 현재 응답을 조회하지 않았다. 이 단계의 번들·Worker는 격리 빌드에서만 사용했다. Backend·DB·기존 사용자 데이터·인증 세션에 변경을 가하지 않았다. Git 스테이지·커밋·푸시는 하지 않았다. [WORK 12 배포 기록](WORK12-PHASE-B-SUPPORT-INFO.md#v097-공통-검수-반영)

<a id="work13-phase-b-r01"></a>

## 6. Phase B-R01 공통 검수 배포

**2026-12-14 16:53 KST · v0.9.7 → v0.9.8 · 선택 업데이트.** 실제 소스와 PC·LAN의 배포 전 앱은 `0.9.7`, 이전 Worker 릴리스는 `d7d7b7d71d5bfecbf595919f`였다. PWA HEAD `5bb6e19`의 기존 Phase B 작업 트리와 미추적 Phase A·B 보고서를 보존했다. Backend HEAD는 `1ea8129`였다. 패키지·잠금 파일·업데이트 내역을 v0.9.8로 올린 뒤 공통 `ui-review` 빌드를 준비하여 **`f6b153256e043427b3833829`**를 적용했다. 실제 서버 최신은 **v0.9.8**, 최소 지원은 **v0.4.1**이다. 로컬 초기화는 필요 없다. 양쪽 인덱스는 비어 있으며 스테이지·커밋·푸시는 하지 않았다.

| 접속 | 배포 후 확인 |
| --- | --- |
| [PC 4175](http://127.0.0.1:4175/) | **PASS.** Spring Health `UP`, HTML `v0.9.8`, 공개 릴리스와 Worker 버전·ID 일치, 자산 **34/34** SHA-256 일치. v0.9.7의 진입 JS·CSS 2개도 같은 바이트로 제공된다. |
| [LAN HTTPS 4176](https://192.168.0.3:4176/) | **PASS.** 기존 검수 CA로 인증서 체인을 확인했다. Spring Health `UP`, HTML·릴리스·Worker 일치, 자산 **34/34**와 이전 진입 자산 2개의 해시 일치. 기존 TLS 리스너를 그대로 사용한다. |
| 실제 브라우저 전환 | **PASS.** 배포 전에 PC 두 탭과 LAN 한 탭에서 v0.9.7의 실행 문서와 제어 Worker를 확인했다. PC에서는 구버전 두 탭이 열려 있을 때 적용이 보류되었다. 시험 탭 하나를 닫고 재시도해 전환했다. LAN에서는 선택 업데이트로 적용했다. 두 주소 모두 자동 새로고침 뒤 실행 버전 v0.9.8, HTML 메타 및 진입 자산 목록, 실제 제어 Worker의 ID·버전·활성화 완료가 일치했다. |
| 서버 정책 및 회귀 | **PASS.** 양쪽에서 v0.9.7 헤더는 선택 업데이트, 최소 지원 미만인 v0.4.0 헤더는 필수 업데이트로 응답했다. Phase B의 협력형 Chromium 9/9, 기존 업데이트 회귀 3/3, 자동 검사 79/79를 재사용했다. 패치 버전 변경 후 버전 정책 2/2, TypeScript, 릴리스 노트 ESLint도 통과했다. |

실제 브라우저 Smoke는 별도 Chromium 프로필에서 수행했다. 공개 앱·버전·정적 자산은 실제 PC/LAN이 응답했으며, 로그인 확인·CSRF·검수 설정·진단 호출은 해당 브라우저에서 대역으로 처리했다. 실제 사용자 로그인, 인증 세션 생성·종료, 운동 쓰기 또는 사용자 IndexedDB 조작은 없었다. 브라우저와 임시 프로필은 종료·정리했다.

기존 개발자 데이터셋으로 공식 런처의 릴리스 교체를 실행했다. 공개 최신 버전은 Spring 시작 시 읽으므로 **같은 Backend 빌드의 Spring과 Node 게이트웨이를 한 차례 전환**했다. Spring liveness·readiness 모두 `UP`이다. LAN TLS, PostgreSQL 컨테이너·named volume·클러스터와 시작 시각이 일치해 이 두 서비스는 재기동하지 않았다. Backend 소스·API·DB 스키마를 변경하지 않았다. PostgreSQL **18.6**, Flyway **V75의 성공 이력 75개**를 유지했다. [공통 실행 절차](../../../scripts/review/COMMON-REVIEW.md)

배포 전후 읽기 전용 트랜잭션에서 사용자·운동·인증 등 공개 스키마 테이블 **53개**의 행 수와 지문이 모두 일치했다. 검수 계정 1개, 운동 91개, 웨이트 세트 1,260개, 유산소 결과 7개, 진행 운동 0개, Spring 세션 26개와 세션 속성 66개, 유효 세션 20개와 등록 기기 20개를 확인했다. 지문 기록은 공통 검수의 Git 제외 로그에 보관했다.

### 사용자 검수 방법

1. PC에서는 [4175](http://127.0.0.1:4175/), 같은 Wi-Fi의 iPhone에서는 [LAN HTTPS 4176](https://192.168.0.3:4176/)을 연다. iPhone은 기존 검수 CA를 신뢰해야 한다. Safari와 홈 화면에 설치한 OVERLOAD는 각각 열어 버전을 확인한다.
2. 기존 앱에서 **설정 → 앱 버전 → 버전 확인 → 지금 업데이트**를 선택한다. v0.9.7 창이 둘 이상 열려 있으면 각 창의 작업을 확인하고 다른 v0.9.7 창을 직접 닫은 후 **업데이트 다시 시도**를 누른다. v0.9.7에는 협력 수신기가 없으므로 첫 전환은 기존 보호 경로를 따른다.
3. **다른 창도 업데이트**의 실기기 검수는 두 창 모두 v0.9.8을 실행하고 다음 릴리스가 제공될 때 가능하다. 같은 브라우저 프로필과 주소에서 두 창을 열고 **지금 업데이트 → 다른 창도 업데이트**를 선택한다. 확인창에서 취소하면 두 창이 그대로 유지되는지, 다시 선택해 확인하면 두 창의 **설정 → 앱 버전**에 새 버전이 표시되는지 본다. 현재 공통의 최신이 v0.9.8이므로 즉시 검수할 수 있는 범위는 첫 전환과 구버전의 다른 창 보호다. 협력형 두 탭 전환은 Phase B의 격리 Chromium에서 확인했다.
4. 실제로 진행 중인 검수 운동이 있을 때 새 업데이트가 준비되면 확인·다운로드는 가능하고 적용은 보류되는지 본다. 운동을 마치고 저장 결과가 확인된 뒤 재시도한다. 창이 응답하지 않으면 그 창에서 작업을 완료하고 직접 닫은 뒤 재시도한다. 일반 Safari에서 다운로드가 계속 실패하면 기존 탭에서 [복구 주소](https://192.168.0.3:4176/?app-recovery=1)를 열고 설정에서 다시 적용한다. [Safari 복구 절차](../pwa-updates.md#선택과-적용)

실제 iPhone Safari, 홈 화면 설치형 PWA, 데스크톱 설치형과 혼합 창 조합은 실기기 검수 대기다. LAN HTTPS Chromium 통과는 해당 기기의 Safari 또는 설치형 검수 결과에 포함하지 않는다.
