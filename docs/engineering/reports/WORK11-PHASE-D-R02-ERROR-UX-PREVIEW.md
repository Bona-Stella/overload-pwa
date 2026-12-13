# OVERLOAD WORK 11 Phase D-R02 · 오류 안내 UI Preview

2026-12-14 KST · **IMPLEMENTED** · **UI PREVIEW REVIEW — DEFERRED**. 오류 안내는 디로딩 설정 등과 함께 일괄 검수한다. [WORK 11 후속 검수](WORK11-TECHNICAL-CLOSEOUT.md#후속-검수)

## 검수 진입

기존 Preview의 **오류 안내·복구** 링크를 선택하거나 [오류 안내 Preview](http://127.0.0.1:4173/common-ui-preview.html?errors=1)를 연다. 오류 유형은 분류별 버튼으로 표시하며 현재 선택을 강조한다. `초기화`는 선택된 화면을 지우고 첫 분류로 돌아간다. `공통 UI Preview` 링크는 기존 기본 메뉴로 돌아간다.

개별 링크의 `error`는 초기 선택을 지정한다. 예를 들어 [HTTP 504](http://127.0.0.1:4173/common-ui-preview.html?errors=1&error=http-504), [종료 결과 미확인](http://127.0.0.1:4173/common-ui-preview.html?errors=1&error=finish), [문의 정보 복사](http://127.0.0.1:4173/common-ui-preview.html?errors=1&error=copy)에서 필요한 상태를 바로 열 수 있다. 기존 `tier` 및 다른 Preview 진입 파라미터를 유지한다. 기존 실행 주소를 사용하는 로컬 검수 명령은 `npm run review:lan`이다. [기존 Preview 진입](../frontend.md#2026-12-11-계정-등급-적용-현황)

## 선택 메뉴와 재사용 화면

| 분류 | 개별 선택 | 재사용한 화면 |
| --- | --- | --- |
| 네트워크·서버 | 인터넷 연결 실패, 서버 연결 실패, 요청 Timeout, HTTP 500, HTTP 502, HTTP 503, HTTP 504, HTTP 429 | `requestIssue`가 만든 실제 안내, `ConnectionBanner`와 `ContentError`, `RefreshButton` 및 `ErrorDetails`. 서버 연결 실패는 홈 조회의 영향을 함께 표시하고, HTTP 상태마다 다른 제목을 표시한다. 429는 짧은 합성 대기 시간이 있다. |
| 인증·권한 | 로그인 만료, 권한 부족, 편집권 충돌, 상태 충돌 | `AuthSessionStatus`, 권한/상태의 `ContentError`, 실제 `WorkoutHandoff`. 상태 확인과 인계 버튼은 화면 안의 합성 결과에 연결한다. |
| 운동 저장·복구 | 운동 시작 상태 미확인, SNAPSHOT 저장 결과 미확인, FINISH 저장 결과 미확인, 저장 성공 후 조회 실패, IndexedDB 저장 실패 | `HomeView`와 기존 운동 `LocalWorkoutView`. 원래 START 확인, SNAPSHOT 저장 결과 확인, FINISH 종료 상태 확인, 저장 확인 후 상세 조회, 로컬 초안 복구를 해당 제품 버튼으로 연다. 기존 운동 상태 상세와 요약을 사용한다. |
| 앱·PWA | 앱 초기화 실패, React 렌더링 오류, Service Worker 업데이트 실패, 업데이트 적용 보류 | 운영 HTML의 시작 오류 문구·스타일, `RenderBoundary`, `AppUpdateView`와 기존 Dialog. React 오류는 fixture 하위 컴포넌트에서만 발생하고 업데이트 상태는 props로 제공한다. |
| 오류 상세 | 진단 수집 성공, 진단 수집 미확인, 요청 번호가 없는 오류, 문의 정보 복사 | 실제 `ErrorDetails`와 `Dialog`. 해당 사건의 합성 접수 결과가 있는 경우에만 진단 번호가 표시된다. 복사에는 원래 오류의 요청 번호와 표시 가능한 정보만 포함한다. |

닫기가 필요한 제품 모달은 기존 업데이트 Preview와 같이 같은 HTML 안의 표시 프레임에서 열린다. 메뉴는 모달 밖에서 계속 조작할 수 있다. 운동 상태 상세와 독립 오류 상세는 진입 시 제품의 버튼을 열어 두며, 닫았다가 다시 펼칠 수 있다. Startup 화면은 제품 HTML의 정적 영역을 표시하고 공통 상세를 연결한다. [Preview 구현](../../../tests/fixtures/review/ErrorUxPreview.tsx) · [현행 제품 정책 및 R01 구현](WORK11-PHASE-D-ERROR-UX-POLICY.md#m-d-r01-구현과-검증)

## Fixture와 격리

`errorFrame`은 같은 Preview 진입점 안의 표시 용도다. 운동의 진행 사본과 실패 응답은 기존 FRONT 18의 메모리 fixture에서 구성한다. READBACK 예에서는 합성 저장 응답이 먼저 성공한 뒤 다음 조회만 실패한다. IndexedDB 실패는 메모리 저장소 대역에서 기존 로컬 초안 실패를 돌려준다. 인증·권한·업데이트의 조작도 해당 프레임 안의 표시 상태만 바꾼다. [운동 fixture](../../../tests/fixtures/review/front18-workout.ts)

기존 CSP의 `connect-src 'none'`, `form-action 'none'`, `worker-src 'none'`을 유지한다. 요청 번호와 진단 접수는 서로 다른 합성 식별자다. 진단 수집 POST, 인증 세션 변경, 데이터베이스 접근, 실제 Worker 설치 및 실제 운동 저장을 호출하는 Preview 경로는 추가하지 않았다. 제품 소스·API 계약·앱 및 Worker 버전은 R01 작업 트리 기준 그대로다.

## 검증 결과

| 범위 | 결과 |
| --- | --- |
| 오류별 전환과 반응형 | **PASS.** 격리 Chromium 393 CSS px에서 25개 항목을 모두 열었다. 320·1280 CSS px에서도 저장 복구·앱 업데이트·오류 상세 등 분류별 대표 상태와 문서·표시 프레임의 가로 넘침을 확인했다. 선택 강조, 초기화, 깊은 링크, 기존 등급 파라미터를 검증했다. |
| 복구와 문의 표시 | **PASS.** SNAPSHOT의 미확인 상세에서 `저장 결과 확인`을 눌러 합성 결과가 교체되는 것을 확인했다. 저장 완료 뒤 조회만 실패하는 안내와 원본 보존 문구도 확인했다. 문의 정보 복사는 격리 클립보드 대역에서 안전한 본문과 접수 시에만 나타나는 진단 ID, 복사 차단 시 수동 선택 항목을 검증했다. |
| 기존 Preview | **PASS.** 같은 테스트 파일에서 기존 공통 탐색·반응형 Dialog와 업데이트·디로딩·인증 Preview를 실행했다. 기존 업데이트 테스트의 오래된 예시 문구와 버튼 기대값을 현재 릴리스 노트 및 R01 문구에 맞췄다. 기존 Preview 기능·경로와 제품 문구는 유지했다. |
| 환경과 실제 요청 차단 | **PASS.** Chromium 요청 관찰에 업무 API·OAuth 요청이 없었다. IndexedDB 열기·삭제, Worker 등록, 저장소 쓰기 및 쿠키 접근을 감시해 호출 0건을 확인했다. 기존 실행기를 루프백 `127.0.0.1:4173`에서 검수용으로 열어 두었다. 실행 명령이 끝난 뒤 Preview HTML과 R02 스크립트의 200 응답을 다시 확인했다. 공통 4175·4176은 사용하지 않았다. |
| 정적 검사와 프로덕션 격리 | **PASS.** 앱 `tsc -b`, 변경한 Preview TypeScript 모듈과 ESLint, Markdown 링크·diff 검사를 수행했다. 임시 Vite 프로덕션 산출물에 Preview HTML·fixture 식별 문자열이 없으며 Worker에 Preview 경로가 없음을 확인했다. 앱·Worker v0.9.2와 격리 release `e6f36f144507d5a8e64d87d3`은 R01 빌드와 같다. PostCSS와 500kB 초과 청크 경고가 있었다. |

Chromium 검증은 `node --test --test-name-pattern`으로 기존 `tests/common-ui-preview.test.mjs`의 해당 항목만 실행했다. 전체 회귀는 이번 검수 범위에서 제외했다. [Preview 테스트](../../../tests/common-ui-preview.test.mjs)

## 별도 검수 항목

- **UNVERIFIED** · iPhone Safari, 설치형 PWA의 실제 Safe Area, VoiceOver 및 기기의 클립보드 허용. 화면 폭 검증은 격리 Chromium에서 수행했다.
- **이번 단계의 범위** · 선택한 제품 UI와 합성 복구 결과의 표시. 라이브 API의 START·SNAPSHOT·FINISH, 원격 진단 수신, 장애 후 실제 Worker 복구는 R02에서 실행하지 않았다.
- PWA `e498b8a` 위의 R01 작업을 보존했다. Backend `534ab07`의 작업 트리는 깨끗하다. 앱 버전 변경, 공통 검수 배포, Git Stage·Commit·Push는 수행하지 않았다.
