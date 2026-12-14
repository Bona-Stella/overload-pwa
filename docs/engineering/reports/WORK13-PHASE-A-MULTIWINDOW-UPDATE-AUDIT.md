# OVERLOAD WORK 13 Phase A · 다중 창 업데이트 조사

**2026-12-14 KST · 조사 완료 · 사용자 검토 대기**

일반 브라우저 탭이나 설치형 PWA를 다른 앱 창에서 강제 종료하는 기능은 웹 플랫폼에서 보장할 수 없다. 같은 저장소의 모든 대상 창이 준비를 확인한 경우에는 사용자가 창을 직접 닫지 않아도 각 창이 안전하게 새로고침하도록 조정할 수 있다. 현행 v0.9.4에는 이 조정에 참여하는 페이지 수신기가 없다. Phase B는 **B. 협력형 업데이트**를 목표로 하며, 구버전·미응답·작업 중인 창에서는 **A. 창 종료 안내와 재시도**를 사용한다. 사용자 확인만으로 Worker를 전환하는 **C**는 채택하지 않는다. [HTML 창 닫기 규격](https://html.spec.whatwg.org/multipage/nav-history-apis.html#dom-window-close-dev) · [Service Worker 수명 주기](https://web.dev/articles/service-worker-lifecycle)

## 1. 조사 기준

- v0.9.4의 기준은 보관된 `logs/common-review/frontend-0.9.4/` 산출물이다. 조사 시작 시 PWA HEAD는 `18d34df`(v0.9.3)였으며 작업 트리에 기존 WORK 12의 v0.9.7 변경이 있었다. 종료 확인 시 그 변경은 `5bb6e19`(v0.9.7)에 있었고 핵심 업데이트 소스 5개는 두 HEAD 사이에서 동일했다. WORK 13은 이 커밋에 관여하지 않았다. 보관본의 Worker 본문은 빌드 설정 주입과 줄바꿈을 반영하면 현행 템플릿과 일치하며, 압축 JS에서 다중 창 안내와 실제 controller의 활성화·릴리스 검증도 확인했다. Backend `1ea8129`는 버전 API·운동 계약 확인에 사용했다. [v0.9.4 배포 기록](WORK12-PHASE-B-SUPPORT-INFO.md#2026-12-14-공통-검수-전환) · [등록 소스](../../../src/pwa/registration.ts) · [Worker 소스](../../../src/pwa/worker.js)
- 보관본의 `release.json`과 Worker 버전은 `0.9.4`, 릴리스 ID는 `5adb338929a513cef1e9f86e`다. Worker의 자산 목록에서 ID를 다시 계산했고, 정적 자산 **34/34**의 SHA-256 및 HTML의 `overload-release=v0.9.4`와 진입 JS/CSS 목록이 일치했다. 배포 당시 서버 최신은 `0.9.4`, 최소 지원은 `0.4.1`로 선택 업데이트였다. 기존 기록상 공통 PC는 이후 `0.9.7`을 제공했다. 서버의 현재 응답은 이번 조사에서 조회하지 않았다. [빌드 산출 방식](../../../scripts/pwa-build.ts) · [버전 배포 기록](WORK12-PHASE-B-SUPPORT-INFO.md)

## 2. v0.9.4 업데이트 구조

| 항목 | 코드와 동작 |
| --- | --- |
| 등록·감지 | 제품 및 공통 계정 검수 진입점에서 프로덕션 빌드에만 `registerPwa()`를 실행한다. 보안 컨텍스트에서 `/sw.js`를 scope `/`, `updateViaCache: 'none'`으로 등록한다. 시작, 표시 중인 상태의 `pageshow`·온라인 복귀·`visibilitychange`에서 다시 확인하며 자동 확인 간격은 60초다. 설정의 수동 확인은 이 간격을 기다리지 않는다. `registration.update()`는 Worker 스크립트 갱신을 확인한다. 문서 적용은 별도 단계다. [앱 진입점](../../../src/main.tsx) · [공통 진입점](../../../scripts/review/account-entry.tsx) · [등록 흐름](../../../src/pwa/registration.ts#L93) · [update()](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/update) |
| 설치·대기·활성 | `updatefound`와 설치 Worker의 `statechange`로 준비·대기·설치 실패를 반영한다. Worker는 읽기 전용으로 운동 IndexedDB 스키마 호환성(미생성 또는 버전 3 이하)을 확인하고, 자격 증명 없이 내려받은 허용 정적 파일의 SHA-256을 검증한 뒤 릴리스별 Cache Storage에 쓴다. 신규 Worker는 기존 제어 문서가 남아 있으면 표준적으로 `waiting`에서 기다린다. 필요한 경우 명시 적용 요청이 대기를 앞당긴다. [상태 관찰](../../../src/pwa/registration.ts#L93) · [설치](../../../src/pwa/worker.js#L14) · [표준 수명 주기](https://web.dev/articles/service-worker-lifecycle) |
| 안내와 버전 정책 | `GET /api/v1/app-version`을 `X-App-Version`과 함께 `no-store`로 조회한다. 유효한 서버 정책을 저장하고, 숫자로 비교한 실행 버전이 최소 지원보다 낮으면 필수, 최신보다 낮으면 선택 업데이트다. 서버의 `updateRequired`와 로컬 판정도 대조한다. 설정 버전 카드, 닫을 수 있는 선택 모달, 앱 조작을 막는 필수 화면, 지연 진행 표시와 재시도가 있다. 확인한 필수 정책은 일시적인 정책 조회 실패에도 유지된다. 저장·다중 창 보호는 필수 화면에서도 적용한다. [버전 API](../../../../overload-server/docs/api/app-version.md) · [버전 판정](../../../src/pwa/version-policy.ts) · [버전 카드](../../../src/pwa/PwaStatus.tsx) · [업데이트 UI](../../../src/pwa/AppUpdateBoundary.tsx) |
| 적용 요청 | 대상이 서버 최신과 일치하는지 확인하고 `GET_RELEASE`의 ID·버전으로 `waiting` 또는 (설치 중이 아니면) `active` 후보를 검증한다. 로컬 작업 검사를 통과하면 후보에 `APPLY_RELEASE` 또는 `CLAIM_RELEASE`를 보낸다. Worker는 DB 호환성을 다시 검사하고 `matchAll({ type: 'window', includeUncontrolled: true })` 결과가 요청 문서 한 개일 때만 허용한다. `APPLY_RELEASE`는 `skipWaiting()`을 요청하고, 명시 활성화 시 또는 `CLAIM_RELEASE` 시 `clients.claim()`을 실행한다. 다른 창이 있으면 `other-windows`와 종료 안내를 표시하며 재시도에 별도 강제 확인은 없다. [페이지 적용과 후보 검사](../../../src/pwa/registration.ts#L233) · [Worker 요청 처리](../../../src/pwa/worker.js#L75) |
| 제어권과 재로드 | 표준의 `controllerchange`는 문서 제어 Worker가 바뀔 때의 이벤트다. v0.9.4 적용 경로에는 이 이벤트의 수신기가 없다. 최대 12초간 후보와 `navigator.serviceWorker.controller`의 일치를 폴링한 뒤 실제 controller로부터 `GET_RELEASE`를 받아 목표 ID·버전·`activated: true`를 확인한다. `MessageChannel` 응답 제한은 요청별 8초다. 일치하면 현재 창의 `sessionStorage`에 대상 릴리스를 기록하고 `location.reload()`한다. 명시적인 Safari 복구 경로에서는 `location.replace('/')`로 돌아간다. [제어 Worker 검사](../../../src/pwa/registration.ts#L207) · [controllerchange](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/controllerchange_event) |
| 재실행 검증 | 새 문서는 저장된 적용 목표를 읽고 1회 제거한 뒤 실행 번들 버전, HTML 버전 메타, 진입 script·stylesheet·modulepreload의 해시 파일 경로 목록을 비교한다. 이 문서 검사는 나열된 자산 경로를 대조한다. 바이트 단위 SHA-256 검증은 Worker가 수행한다. `registerPwa()`의 적용 후 문서 검증과 일반 최신 확인은 각 문서에서 실행된다. 현재 다른 창의 적용 완료를 수집하는 기능은 없다. [실행 릴리스 확인](../../../src/pwa/registration.ts#L50) · [재실행 처리](../../../src/pwa/registration.ts#L130) · [정적 자산 검증](../../../src/pwa/worker.js#L14) |

### WORK 11 C05와 실패 복구

- **C05-12에서 드러난 경계.** 격리 Chromium은 `activate.waitUntil`에 연결된 캐시 열거가 실패해도 후보를 `activated`이자 현재 controller로 표시했다. Worker는 필요한 활성화 작업 뒤 릴리스 캐시에 완료 마커를 저장하고 `GET_RELEASE`에서 그 존재를 확인한다. 이전 Overload 정적 캐시는 마커 저장 뒤에 최선 노력으로 정리한다. 앱은 Worker 응답의 ID·버전·마커가 정확할 때만 재로드한다. 캐시 열거 실패에서는 이전 캐시가 남았고 `GET_RELEASE` 또는 `APPLY_RELEASE` 응답 유실에도 자동 재로드가 없었다. 적용 응답만 유실된 경우 같은 controller를 명시적으로 재시도하여 복구했다. [C05-12 검증](WORK11-TECHNICAL-CLOSEOUT.md#격리-chromium-판정) · [활성화 완료 마커](../../../src/pwa/worker.js#L62)
- **C05-08·11·13.** 오래된 HTML 메타와 다른 JS의 조합은 `VERIFICATION` 실패로 확인했다. Cache Storage 열기·쓰기 실패와 잘못된 자산 SHA-256은 후보 설치를 실패시키고, 이전 controller와 검증 캐시 HTML을 보존했다. 원인을 고친 뒤 명시 재시도로 정상 후보와 새 문서를 확인했다. `CACHE`·`HASH`·`INSTALL`·`ACTIVATION`·`MESSAGE`·`VERIFICATION`은 진단에 활용한다. 페이지가 메시지를 받지 못할 수 있으므로 진단 이벤트의 부재만으로 성공을 판단할 수 없다. [C05 검증 및 관측 경계](WORK11-TECHNICAL-CLOSEOUT.md#격리-chromium-판정)
- **다시 시도와 Safari 복구.** 정책·다운로드·적용·재실행 검증 오류는 기존 안내로 돌아간다. 상태가 불확실하면 실제 controller와 대상 릴리스를 다시 조회하고 기존 안전 검사 후 적용한다. 일반 Safari에서 이전 앱의 다운로드가 막힌 경우 기존 프로필의 `/?app-recovery=1`로 온라인 문서를 연 뒤 설정에서 검증·적용할 수 있다. 쿼리가 붙은 문서 요청은 Worker의 정적 셸 캐시 경로를 통과하지 않는다. 이 복구 역시 작업·다중 창·제어 Worker 검사를 적용한다. 사이트 데이터 삭제, Worker 등록 해제, 자동 롤백을 복구 조건으로 삼지 않는다. [복구 안내](../pwa-updates.md#선택과-적용) · [기존 복구 검사](../../../tests/settings-reload.test.mjs#L78)

## 3. 다중 창 탐지

| 수단 | 사용 가능 범위와 한계 |
| --- | --- |
| `clients.matchAll()` | Worker가 볼 수 있는 실행 준비된 클라이언트의 순간 목록이다. `includeUncontrolled: false`는 호출 Worker가 제어하는 문서만 포함한다. `true`는 같은 저장소 키에서 미제어 문서와 다른 Worker가 제어하는 문서까지 찾을 수 있어 대기 Worker에도 필요하다. 같은 Origin 탭·설치형 창의 저장소가 공유될 때 탐지할 수 있다. 결과는 OS 창 목록이 아니며, 현행 코드는 경로·최상위 프레임·앱 수신기 유무로 거르지 않는다. 따라서 동일 저장소의 별도 문서나 프레임도 보수적으로 차단할 수 있다. URL·표시 상태만으로 앱 참여나 안전을 증명할 수 없다. [표준 목록 알고리즘](https://w3c.github.io/ServiceWorker/#clients-matchall) · [현행 다른 창 확인](../../../src/pwa/worker.js#L86) |
| `Client.postMessage()` | Worker의 특정 문서에 준비 요청을 전달하는 데 적합하다. 요청을 보낸 문서는 Worker가 `event.source.id`와 `Client.id`를 비교해 식별할 수 있다. ID의 수명은 문서 단위이므로 재로드 전후의 영구 창 ID로 사용하지 않는다. 응답 유무, 안전 확인, 재실행 검증은 애플리케이션 응답으로 확인해야 한다. 현행 Worker는 진단 메시지를 보내지만 다른 문서에 업데이트를 지시하는 메시지는 없다. [Client.postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Client/postMessage) · [Worker 진단과 요청 처리](../../../src/pwa/worker.js) |
| `BroadcastChannel` | 같은 Origin과 저장소 파티션에서 수신기끼리 알릴 수 있다. 참여 요청을 전파할 수 있지만 전체 수신기 수, 전달, 뒤늦게 열린 문서의 수신, 완료를 보장하지 않는다. 등록된 수신기의 응답만으로 모든 창을 셀 수 없다. [Broadcast Channel API](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API) |
| `localStorage`의 `storage` 이벤트 | 같은 저장 영역을 공유하는 다른 문서에 값 변경을 알린다. 값을 쓴 문서는 이벤트를 받지 않는다. `sessionStorage`는 다른 최상위 탭과 공유되지 않는다. 유실·지연을 감안하면 저장된 키나 이벤트로 창을 세거나 안전 상태를 판정할 수 없다. [storage 이벤트](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event) |

현행의 다중 탭 코드는 인증 경계의 로그아웃·탈퇴 알림, 운동 세대 변경과 오프라인 복원 조건의 `storage` 이벤트, 계정·세대별 조합 메모 채널, 운동 편집 Web Lock을 사용한다. 각 코드의 범위가 다르다. 업데이트에는 기존 운동 보호 판정을 재사용할 수 있으며, 창 열거와 대상별 준비·완료 확인은 별도로 필요하다. `singleReleaseWindow()`의 `CHECK_RELEASE_WINDOW`는 검수용 메타데이터 복구의 단일 창 검사에도 쓰이므로 동일한 단일 창 제약을 유지해야 한다. [인증 채널](../../../src/features/auth/AuthProvider.tsx#L68) · [세대 알림](../../../src/features/workout-online/WorkoutWorkspace.tsx#L686) · [오프라인 복원](../../../src/features/workout-local/OfflineResume.tsx) · [메모 채널](../../../src/features/workout-online/combination-memo-session.ts#L60) · [편집 잠금](../../../src/features/workout-local/lock.ts) · [검수용 복구](../../../src/features/workout-online/review-generation-recovery.ts)

목록을 얻은 뒤에도 창이 닫히거나, 새 문서로 이동하거나, 새 창이 생길 수 있다. 숨김 창도 응답할 수 있지만 OS가 정지시킨 창이나 오래된 페이지는 응답하지 않을 수 있다. 제한 시간이 지났다면 상태는 미확인이다. 적용 직전 목록을 다시 확인하고 새 창과 응답이 바뀐 창을 재평가한다. 사라진 문서는 재열거로 확인하고 운동 보호 저장소의 차단 상태는 다시 읽는다. 사라진 문서를 업데이트 완료로 집계할 수는 없다. 폐기·복원된 문서나 BFCache에서 복귀한 구문서는 포그라운드에서 버전을 재검사해야 한다. 보장 범위는 같은 브라우저 컨텍스트에서 실제 함께 열거되는 저장소 키까지다. Origin·포트·브라우저·프로필·개인정보 보호 모드·기기 사이에는 보장을 둘 수 없다. [표준 완료·폐기 상태](https://w3c.github.io/ServiceWorker/#clients-matchall) · [Chromium 페이지 수명 주기](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)

## 4. 실제 창 종료와 새로고침

| API | 할 수 있는 일과 제약 |
| --- | --- |
| `Window.close()` | 웹 콘텐츠가 만든 창(대표적으로 `window.open()`) 등 HTML이 스크립트로 닫을 수 있게 정의한 최상위 창에서만 조건부로 동작한다. 표준에는 세션 이력 엔트리 1개 조건도 있으나 브라우저 UI로 직접 연 탭의 동작은 보장되지 않는다. 또 호출에는 대상 `Window` 참조, 탐색 권한 등 표준 조건이 있다. 주소창·브라우저 메뉴에서 연 탭이나 OS에서 연 설치형 PWA를 다른 창이 닫는 제품 기능으로 사용할 수 없다. 사용자가 업데이트를 확인해도 이 권한은 생기지 않는다. [HTML close 규격](https://html.spec.whatwg.org/multipage/nav-history-apis.html#dom-window-close-dev) · [브라우저 UI로 연 창의 제한](https://developer.mozilla.org/en-US/docs/Web/API/Window/close) |
| `Client.postMessage()` · `clients.matchAll()` | 메시지 전달과 목록 조회를 제공한다. `Client`는 DOM `Window`나 OS의 창 핸들이 아니다. 대상의 실행이 멈췄으면 닫기·저장·새로고침 지시의 처리를 보장할 수 없다. [Service Worker Clients](https://w3c.github.io/ServiceWorker/#clients) · [메시지](https://developer.mozilla.org/en-US/docs/Web/API/Client/postMessage) |
| `WindowClient.navigate()` | Worker가 자신이 제어하는 활성 문서에 탐색을 요청한다. 잘못된 URL, 제어권 상실, 비활성 문서 등에서 거절될 수 있고 사라지거나 저장소 키가 달라진 결과는 클라이언트 핸들을 받지 못할 수 있다. 창은 남으며 앱 초기화·저장·릴리스 적용이 끝났다는 증거도 제공하지 않는다. 대상 페이지의 보호 검사와 응답을 대신할 수 없다. [표준 navigate 알고리즘](https://w3c.github.io/ServiceWorker/#client-navigate) |

**창 종료**는 창과 기존 문서를 제거하며 사용자가 앱을 다시 열어야 한다. **협력형 새로고침**은 기존 창을 유지하면서 문서를 교체한다. URL과 유효한 브라우저 이력은 남을 수 있지만 실행 중 React 상태와 요청은 다시 시작한다. **Worker 전환**은 문서가 쓰는 제어 Worker를 바꾼다. 실행 중인 JS 자체는 그대로이므로 별도의 문서 재실행이 필요하다. 응답하지 않는 탭·설치형 창을 종료하거나 최신 문서를 즉시 실행시키는 권한은 일반 웹 앱에 없다. iPhone에서도 사용자의 Safari 탭 닫기·앱 전환기 종료가 별도 조작이다. [Worker 전환](https://web.dev/articles/service-worker-lifecycle) · [페이지 종료와 동결](https://developer.chrome.com/docs/web-platform/page-lifecycle-api) · [Apple 홈 화면 앱](https://developer.apple.com/videos/play/wwdc2023/10120/?time=190)

## 5. 저장과 화면 상태

현행 `AuthApp`은 인증 상태·열린 계정 화면·탐색·로그아웃·로컬/설정 이탈 가드·루틴 편집·열린 다른 모달을 확인한다. 운동 편집 Web Lock이 보이면 보류한다. 인증된 창은 `checkUpdateBlock()`과 `canReload()`로 진행 운동, 사용자·운동 세대 변경, 로드 또는 저장 중 상태, 대기 START, 화면의 편집 상태를 검사한다. 익명 창도 저장소 전체의 START·미전송 운동·종료 기록 대기 쓰기 확인을 통과해야 한다. 조회에 실패하면 저장 안전을 증명할 수 없다. 다중 창에서는 이 판정을 **각 문서에서 다시** 실행해야 한다. 다른 문서의 메모리 입력은 Worker나 요청을 시작한 창이 직접 확인할 수 없다. [AuthApp 가드](../../../src/features/auth/AuthApp.tsx#L441) · [운동 재로드 가드](../../../src/features/workout-online/WorkoutWorkspace.tsx#L931) · [업데이트 차단 조건](../../../src/features/workout-online/WorkoutWorkspace.tsx#L980) · [저장소 검사](../../../src/features/workout-online/storage.ts#L382)

| 상황 | 중단 위험과 유지할 복구 계약 |
| --- | --- |
| 화면·라우트·모달·스크롤 | URL과 `history.state`의 실제 복원 범위는 화면별로 다르다. 활성 모달·팝오버, 포커스, 스크롤, 메모리 기반 초안은 재로드 시 사라지거나 초기화될 수 있다. 루틴·메모·설정·기록 상세 편집과 일반/디로딩 진행 화면의 기존 이탈 가드를 확인한다. 안전에 영향이 없는 화면 위치는 실제 복원 여부를 별도로 검증한다. [화면 전환 규칙](../screen-transitions.md) · [이력 구현](../../../src/app/navigation.ts) |
| 비동기 API와 페이지 종료 | 브라우저가 요청을 취소하거나 응답 읽기를 중단해도 서버가 이미 저장했을 수 있다. 읽기는 기존 재조회 규칙으로 복원하고, 변경 요청은 결과를 확인할 때까지 전환을 보류한다. `beforeunload`·`pagehide`는 보조 신호이며 특히 모바일에서 작업 보존을 완료할 기회가 보장되지 않는다. 설정의 전체 재로드 감시와 달리 PWA 적용은 별도 경로다. [설정 재로드](../../../src/app/settingsReload.ts) · [beforeunload 제한](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event) |
| START | 로컬에 고정한 시작 요청과 원래 세션 ID를 보호한다. 전송 중이거나 결과를 모르면 보류한다. 이미 처리된 START는 기존 요청이나 같은 세션 조회로 확인하며 새 세션을 만들지 않는다. 기존 필수 업데이트 브라우저 검사에서 IndexedDB의 START 시도가 적용을 막았다. [START 컨트롤러](../../../src/features/workout-online/controller.ts#L565) · [세션 계약](../../../../overload-server/docs/api/workout-sessions.md) · [기존 회귀 검사](../../../tests/settings-reload.test.mjs#L1006) |
| SNAPSHOT | 입력을 IndexedDB 트랜잭션에 커밋하기 전에는 메모리 초안만 남아 손실될 수 있다. 커밋 후에도 서버 동기화 대기, 송신 중, 봉인된 스냅샷의 ACK 대기는 차단 상태다. 같은 요청·리비전·편집권을 사용해 기존 동기화 경로에서 재확인하고 원본을 보존한다. [로컬 편집기](../../../src/features/workout-local/controller.ts) · [스냅샷 봉인](../../../src/features/workout-local/sync-state.ts#L33) · [동기화](../../../src/features/workout-local/sync.ts) |
| FINISH | 종료 의도, 최종 스냅샷과 FINISH 요청, 서버 ACK를 구분한다. 로컬에서 종료 표시가 나왔더라도 미전송 또는 미확정이 남으면 보류한다. 서버에 귀속된 종료와 기록은 기존 확인 절차로 복구한다. 종료 기록 상세 정정의 대기 쓰기도 보호 범위다. [FINISH 상태](../../../src/features/workout-local/sync-state.ts#L50) · [저장 보호 조회](../../../src/features/workout-online/storage.ts#L367) |
| `ACK_UNKNOWN` · ACK 후 조회 실패 | `ACK_UNKNOWN`은 요청 결과가 불확실한 상태다. 원본·고정된 요청을 유지하고 기존 상세 조회 또는 멱등 재시도로 확인한다. 확인된 ACK 이후 조회만 실패한 경우는 `READBACK` 회복 경로에서 필요한 화면 데이터를 조회한다. 업데이트가 새 요청을 만들거나 이 두 상태를 정리해서는 안 된다. 같은 저장소를 사용하는 다른 창의 편집권과 사용자·세대 경계는 계속 적용한다. [WORK 11 운동 복구](WORK11-TECHNICAL-CLOSEOUT.md#오류-ux-구현과-검증) · [오프라인 기록 보호](../frontend.md#12-진행-운동의-로컬-보호-및-복원) |

## 6. Worker 전환과 정적 자산 위험

- 설치·대기 중에는 같은 등록에 이전 active와 새 후보가 함께 존재한다. `skipWaiting()`은 새 Worker의 활성화를 앞당기고 명시 활성화 과정의 `clients.claim()`은 같은 저장소와 scope에서 제어권을 얻을 수 있는 문서에 적용된다. 이때 다른 창의 오래된 JS가 새 Worker 아래에서 계속 실행될 수 있다. `controllerchange`, `state === 'activated'`, 적용 메시지에 대한 응답 각각은 전환 진행 신호다. 전체 성공은 실제 controller의 완료 마커·ID·버전과 교체된 각 문서의 실행 자산으로 판정한다. [표준 skipWaiting](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/skipWaiting) · [표준 claim](https://developer.mozilla.org/en-US/docs/Web/API/Clients/claim) · [C05 판정](WORK11-TECHNICAL-CLOSEOUT.md#격리-chromium-판정)
- v0.9.4는 활성화 마커를 기록한 뒤 새 Worker의 캐시를 제외한 기존 Overload 셸 캐시를 정리한다. 새 Worker가 모르는 구버전 해시 경로는 네트워크에 맡겨지므로 이전 파일을 이미 제거했거나 오프라인이면 늦은 import·CSS·이미지 요청에서 문제가 생길 수 있다. 또한 새 Worker가 새 HTML을 주는 동안 기존 창의 JS가 계속 실행되는 시간이 생긴다. B에서도 기존 배포의 구버전 해시 자산 보존을 적용하고, 각 창이 재실행되거나 실제로 떠났음이 확인될 때까지 구 셸 캐시 정리를 늦추는 방안을 검증한다. 후보의 해시 검사와 활성화 완료 마커를 유지하고, 실패 시 운동 IndexedDB·인증·다른 캐시는 건드리지 않는다. [캐시 활성화·fetch 규칙](../../../src/pwa/worker.js#L62) · [이전 해시 자산 제공](../pwa-updates.md#배포-순서)
- 활성화 직전 새 창 열기, 여러 창에서 동시 업데이트 누르기, 준비 응답 후 운동 START/다른 쓰기 시작을 같은 문제로 다뤄야 한다. 창 목록 재조회만으로 이 경합을 제거할 수 없다. 하나의 진행 시도와 모든 참여 창의 일시 조작 제한, 준비 상태의 유효기간, 적용 직전 로컬 저장·편집권 재검사를 함께 검증한다. 전환 전 확인 불가라면 중단하고 조작을 돌려준다. Worker가 바뀐 뒤 응답이 유실되면 기존 C05 재확인을 사용하며, 남은 창은 복귀/명시 재시도로 확인한다. [선택 업데이트 안전 조건](../../product/Overload_UI_Decision_Log_v0.9.md#10473-사용자-선택형-업데이트-승인) · [현재 후속 검증 조건](../frontend.md#115-pwa-업데이트)

## 7. 브라우저별 기대 범위

| 환경 | 예상 범위 | Phase A 근거 |
| --- | --- | --- |
| 데스크톱 Chrome·Edge 일반 탭 | 보안 컨텍스트의 같은 프로필·저장소 키에서 열거와 협력이 가능하다. 응답 없는 백그라운드 탭은 지연·보류한다. 브라우저 UI로 연 탭의 강제 종료는 보장되지 않는다. | v0.9.4 배포 및 기존 격리 Chromium의 다른 창 차단과 한 창 재로드 기록. B의 다중 창 협력은 미검증. [배포 기록](WORK12-PHASE-B-SUPPORT-INFO.md) · [기존 자동 검사](../../../tests/settings-reload.test.mjs#L1014) |
| 데스크톱 Chromium 설치형 PWA · Android Chrome 탭/설치형 | 자체 창 또는 Android 앱 표면으로 실행된다. 탭과 동일한 저장소 키로 열리고 실제 한 목록에서 관측될 때만 협력을 적용할 수 있다. 앱 창 표시 자체는 공유의 증거가 아니다. 백그라운드·프로필 분리·설치 방식별 차이는 실제 검수가 필요하다. | 표준 기반 예상. 브라우저 탭과 해당 설치형을 함께 열어 범위를 검증해야 한다. [Chrome 설치형 창](https://developer.chrome.com/docs/apps/migration) · [Service Worker 클라이언트 목록](https://w3c.github.io/ServiceWorker/#clients-matchall) |
| iPhone Safari 일반 탭 | 같은 Safari 저장소의 실행 가능한 탭이 응답할 때 협력할 수 있다. WebKit이 메시징 API를 지원해도 화면 잠금·앱 전환·백그라운드에서 즉시 처리한다는 보장은 없다. | 표준과 WebKit 문서 근거. 실기기 미검증. [WebKit BroadcastChannel·Web Locks 지원](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/) |
| iPhone 홈 화면 PWA | Apple은 Safari와 별도 쿠키·저장소를 사용한다고 명시한다. Safari와 홈 화면 앱을 한 번에 열거하거나 업데이트 완료로 집계할 수 없다. 각 환경에서 독립적으로 적용하고 복귀 후 확인한다. 설치형 내부에서 열거되는 창과 활성화·실행 복귀의 실제 동작은 실기기로 확인한다. | 별도 저장소는 Apple 문서 근거. OVERLOAD의 Safari/설치형 동시 실행, 재개와 복구는 실기기 미검증. [Apple 홈 화면 앱 저장소](https://developer.apple.com/videos/play/wwdc2023/10120/?time=190) |

## 8. A/B/C 비교

| 방식 | 구현 가능성·호환성 | 저장 안전성·완료 범위 | 복잡도·실패 복구 |
| --- | --- | --- | --- |
| **A. 종료 안내 후 재시도** | v0.9.4의 현재 방식. 어떤 브라우저든 사용자 조작으로 영향을 받는 창을 닫을 수 있다. iPhone Safari와 설치형은 각 실행 환경에 독립 적용한다. | 적용 단계에서 현행 안전장치가 유지된다. 사용자가 닫기 전에 다른 창의 작업을 저장해야 한다. 요청 창의 적용만 확인하며, 이후 다시 연 창은 별도로 버전을 확인한다. | 낮음. 기존 `other-windows`와 단일 창 재시도·복구 그대로 사용. 다른 창을 계속 열어 둬야 하는 경우 진행이 지연된다. |
| **B. 협력형 업데이트** | 같은 저장소에서 응답하는 앱 문서에 메시지 전달과 준비 확인을 추가할 수 있다. Chromium 탭/설치형과 iPhone Safari 동일 저장소는 검수 후 적용한다. iPhone Safari와 홈 화면 앱 사이에는 적용하지 못한다. | 모든 참여 문서가 쓰기·초안 보호를 확인한 뒤에만 전환하고, 새 문서마다 완료를 확인한다. 구버전·미응답·불명확한 창에서는 A로 돌아간다. 종료·새 창·부분 완료를 구분하며 즉시 전체 완료 보장은 없다. | 중간 이상. 대상 열거, 동시 시도와 편집 경합, 재로드 전후 연결, 제한 시간과 복귀 처리가 필요하다. 후보 검증·활성화 마커·제어 Worker 검사·명시 재시도는 C05 경로를 재사용한다. |
| **C. 확인 후 즉시 Worker 강제 활성화** | 표준 `skipWaiting()`과 `clients.claim()`으로 대상 scope의 Worker 전환은 가능하다. 브라우저 탭과 설치형, iPhone에서 각 저장소 경계를 따른다. 종료나 모든 문서의 JS 전환은 보장할 수 없다. | 다른 창의 준비 확인 없이 전환하면 진행 운동·미저장 입력·응답 미확인과 구 JS/신 Worker 혼용 위험이 남는다. `navigate()` 또는 무조건 재로드로 해결할 수 없다. | 호출 자체는 단순하지만 부분 실패 복구가 복잡하다. C05의 Worker 검증만으로 다른 창의 작업 상태는 알 수 없으므로 독립 방식으로는 부적합하다. |

## 9. 권장 Phase B 흐름

제품 결정 10.47.3은 사용자 선택 후 안전을 확인하면 창을 직접 닫지 않고 적용하는 동작을 승인했다. 작업 중이거나 안전을 증명할 수 없으면 보류한다. 이를 만족하는 범위에서 협력형으로 진행한다. [승인 정책](../../product/Overload_UI_Decision_Log_v0.9.md#10473-사용자-선택형-업데이트-승인)

1. **지금 업데이트.** 기존 정책·후보 검증을 사용한다. 다른 창이 감지되면 각 창에서 작업을 마치도록 안내한다. 재시도 때 창이 하나로 줄었다면 기존 단일 창 경로로 진행한다.
2. **다른 창도 업데이트할지 확인.** 다른 창이 남았을 때는 창을 유지한 채 준비된 창의 앱을 다시 불러온다고 설명한다. 사용자의 확인은 이 시도를 시작하는 동의이며 다른 창의 진행 운동·편집·저장 상태를 대신 승인하지 않는다. 서버 최소 지원 정책의 필수 업데이트는 별개다.
3. **모든 대상의 준비 확인.** Worker의 클라이언트 목록과 문서별 응답을 대조한다. 각 페이지는 기존 가드를 확인하고 적용이 끝나거나 취소될 때까지 새 편집·쓰기가 시작되지 않도록 한다. 적용 전 목록과 저장 상태를 다시 확인한다. 잘못된 릴리스·만료된 준비 응답·진행 운동·미저장·미응답·미지원·신규 문서의 상태가 미확인이면 종료 안내와 재시도로 돌아간다. 따라서 최초 v0.9.4 → 신규 기능 버전 전환은 구버전 창이 둘 이상인 상태에서 협력을 보장할 수 없다.
4. **한 번 활성화하고 준비된 창이 자체 재로드.** 단일 창 경로와 검수용 `CHECK_RELEASE_WINDOW`는 기존 제약을 유지한다. 다중 창 경로는 모든 참여 문서의 준비를 Worker 쪽에서도 확인하는 강화된 조건으로만 허용한다. C05의 후보 해시, 실제 controller의 ID·버전·활성화 완료를 검증한 뒤 각 참여 창이 자체 새로고침한다. 전체 창에 제어권 변경만 듣고 자동으로 재로드하는 처리나 원격 탐색은 도입하지 않는다.
5. **새 문서에서 검증하고 집계.** 대상 릴리스와 시도 식별자를 창별 재로드 마커에 묶고, 재실행한 각 문서가 실제 controller·실행 JS 버전·HTML 메타·진입 자산 목록을 확인한 뒤 응답한다. 새 `Client.id`와 이전 ID가 달라질 수 있으므로 시도와 창별 재실행 증빙으로 연결한다. 최초 탭이 함께 재실행되거나 닫혀도 완료 상태를 확인할 수 있어야 한다. 응답한 창만 완료로 표시한다. 사라진 창은 종료/이탈, 동결·오류·시간 초과는 적용 미확인으로 보여 주고, 열린 새 창은 복귀 시 현재 릴리스를 확인한다. 시도 중 더 최신 릴리스가 공개되면 기존 시도는 원래 목표 릴리스로 판정하고 다음 버전은 다시 확인한다.

## 10. Phase B 예상 변경 파일

| 파일 | 예상 범위 |
| --- | --- |
| [`src/pwa/registration.ts`](../../../src/pwa/registration.ts) | 대상 릴리스와 문서별 준비·적용·재실행 확인 연결. C05 후보 및 controller 검증과 재시도를 공통 사용. |
| [`src/pwa/worker.js`](../../../src/pwa/worker.js) | 같은 저장소의 대상 조회와 메시지 전달, 최신 준비 상태로 요청 검증, 단일 창 검사 유지, 이전 캐시의 정리 시점 조정. |
| [`AppUpdateBoundary.tsx`](../../../src/pwa/AppUpdateBoundary.tsx) · [`AppUpdateBoundary.module.css`](../../../src/pwa/AppUpdateBoundary.module.css) | 종료 안내, 다시 선택했을 때의 확인, 준비·부분 완료·보류 표시. 기존 선택과 필수 업데이트 UI에서 제공. |
| [`AuthApp.tsx`](../../../src/features/auth/AuthApp.tsx) · [`WorkoutWorkspace.tsx`](../../../src/features/workout-online/WorkoutWorkspace.tsx) | 창별 기존 보호 검사를 연결하고 준비부터 커밋까지의 편집·쓰기 경합을 차단. 실제 누락 근거가 나오는 경우에만 해당 가드 사용처를 보완. |
| [`tests/work11-browser.test.mjs`](../../../tests/work11-browser.test.mjs) · [`tests/settings-reload.test.mjs`](../../../tests/settings-reload.test.mjs) · [`tests/pwa-offline.test.mjs`](../../../tests/pwa-offline.test.mjs) | 패배한 동시 시도, 미응답, 준비 후 쓰기, 재로드 후 각 창 검증과 C05 장애 회귀를 격리 검증. |
| [`docs/engineering/pwa-updates.md`](../pwa-updates.md) · [`docs/engineering/frontend.md`](../frontend.md) · [`docs/product/ui-ux.md`](../../product/ui-ux.md) | 승인된 화면 동작과 구현·검증·실기기 결과를 기록. |

이 접근의 예상 범위는 PWA다. 기존 버전 정책 API, 운동 API·스키마 및 DB 저장 계약을 사용한다. Phase A에서는 위 파일의 변경을 적용하지 않았다.

## 11. 격리 검증 제안

기존 C05 브라우저 실행기를 바탕으로 별도 임시 디렉터리·브라우저 프로필·루프백 임의 포트에 연속된 두 릴리스를 제공한다. 버전 정책·운동 API·진단은 로컬 대역과 합성 데이터로 검증한다. 탭과 실제 데스크톱 설치형 PWA 조합은 동일한 임시 프로필에서 headful Chrome/Edge로 별도 확인한다. 일반 탭 테스트나 CDP `Target.closeTarget`는 자동화 도구의 조작이며 웹 앱이 창을 닫을 수 있다는 증거가 아니다. 설치형 기기는 테스트 전용 신뢰 HTTPS Origin과 계정을 사용한다. 공통 PC 4175·LAN HTTPS 4176·공통 DB·기존 사용자 데이터는 사용하지 않는다. [기존 격리 실행기](../../../tests/work11-browser.test.mjs) · [환경 선택 기준](../../../../overload-server/docs/engineering/test-environment.md#환경-선택)

| 시나리오 | 합격 기준 |
| --- | --- |
| v0.9.4 두 탭을 연 뒤 후속 릴리스 제공 | 첫 적용과 재시도에서 다른 창 안내가 유지된다. 기존 창이 작업을 마치고 직접 닫으면 단일 창이 한 번 재로드되고, 서버 최소 지원 설정과 무관하게 저장 보호를 통과한다. |
| 협력 지원 버전의 두 탭 · 탭+설치형 · 설치형 두 창(플랫폼에서 열 수 있는 경우) | 대화상자 취소 시 변화가 없다. 두 창이 준비되면 요청 창과 대상 창이 각각 한 번 재실행된다. 미제어 앱 문서, UA에서 분리되는 프로필·저장소, 동일 Origin의 비참여 문서는 각각 관측 범위와 보류를 확인한다. |
| 숨김 상태의 응답 가능 창 · 동결/미응답 창 | 숨김이어도 실제 준비 응답이 있으면 참여 가능하다. 수신기 없음·메시지 유실·브라우저 동결을 각각 재현해 준비 전 타임아웃에서는 Worker 전환·재로드가 없음을 확인한다. 복귀 시 상태를 다시 확인한다. |
| 준비/활성화/완료 확인 중 닫힘·탐색·새 창·동시 적용 | 적용 직전 대상 재평가와 단일 진행 시도를 확인한다. 사라진 창은 완료 수에 포함하지 않고, 구문서가 복귀하면 다시 검증한다. 준비 이후 새 START 시도와 새 창의 편집권 획득을 함께 검증한다. |
| 실제 화면 입력 · 운동 저장 진행 | 메모리 초안 및 IndexedDB 쓰기 지연·실패, START/SNAPSHOT/FINISH의 요청 전·커밋 전·응답 지연, 서버 커밋 후 응답 유실, READBACK, 동기화 대기를 따로 검사한다. 위험 창과 요청 창의 재로드가 보류되며 원본·리비전·편집권과 서버 요청 횟수가 보존된다. |
| Worker 활성화 및 메시지 실패 | C05처럼 `activate`에서 캐시 열거·마커 저장 실패와 `GET_RELEASE`·적용 응답 유실을 주입한다. 브라우저가 controller를 변경해도 완료 마커 검증 실패 시 자동 재로드·완료 표시가 없다. 이전 검증 캐시는 유지되고 정상화 후 명시 재시도로 복구한다. |
| 정적 해시 불일치 · 혼합 HTML/JS · 이전 자산 제거 | 잘못된 바이트는 후보 설치에서 거절한다. 활성화 이후 HTML/JS가 다르면 완료 응답을 막는다. 오프라인·느린 구버전 창에서 이전 해시 자산과 캐시 보존 기간을 확인한다. |
| 모든 대상의 실제 전환 | 각 살아 있는 창에서 새 문서 로드(예: `performance.timeOrigin`), 실행 JS 버전, HTML 메타 및 진입 경로, 실제 controller의 릴리스 ID·버전·활성화 완료를 기록한다. 대상별 검증 전 전체 완료 메시지는 없어야 한다. 정책·릴리스가 과정 중 바뀌는 경우도 확인한다. |

## 12. 미검증 항목과 실기기 계획

- 이번 검증은 소스·배포 기록 열람, 로컬 보관 산출물의 읽기 전용 Node 대조, 표준·브라우저 문서 확인, 양쪽 Git 상태 비교로 한정했다. 새 브라우저 시험·빌드·배포는 실행하지 않았다. WORK 11 C05와 WORK 12 PC/LAN·격리 결과는 해당 작업의 기존 증거다. C05의 `unsaved`는 테스트 반환값으로 주입됐다. 실제 다중 창 운동 쓰기와 설치형 동결·복귀는 Phase B 검증에 남는다. [C05 범위](WORK11-TECHNICAL-CLOSEOUT.md#격리-chromium-판정) · [v0.9.4 이력](WORK12-PHASE-B-SUPPORT-INFO.md)
- PC Chrome·Edge에서 실제 탭과 설치형 앱을 같은 임시 프로필로 열고 Client 및 저장소 공유 여부를 확인한다. 별도 프로필은 보이지 않는지 확인한다. Android는 일반 탭과 설치형을 함께 실행하고 백그라운드·화면 잠금과 재개에서 조작·보류·부분 완료를 확인한다. [Chromium 수명 주기](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)
- iPhone에서 **Safari 탭 두 개**, **홈 화면에서 연 OVERLOAD**, **Safari와 홈 화면 앱을 동시에 실행한 경우**를 각각 확인한다. 서로의 저장소와 Worker를 공유하는지, 앱 전환·잠금·종료/재실행·오프라인 복귀 후 업데이트와 기존 복구가 살아 있는지 기록한다. 진행 운동과 미확정 저장은 합성 계정에서만 재현한다. iOS·브라우저 버전, 실행 모드, 창별 실제 릴리스 ID와 완료 여부를 기록한다. Chromium 모바일 뷰포트 결과로 대체하지 않는다. [Apple 홈 화면 앱 저장소](https://developer.apple.com/videos/play/wwdc2023/10120/?time=190) · [Safari 복구 절차](../pwa-updates.md#선택과-적용)

Phase A의 변경은 이 보고서 한 파일이다. 제품·Backend·DB·앱 버전·Worker 설정·검수 환경과 기존 작업 트리를 보존했다. Git 스테이지·커밋·푸시는 하지 않았다. Phase B는 사용자 검토 대기 상태다.
