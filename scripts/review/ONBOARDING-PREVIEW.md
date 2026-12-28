# WORK 03-C-P01 · 첫 운동 및 홈 상태 Preview

<a id="guide-integration"></a>
## WORK 03-C-09-06 가이드 실제 계정 연동

PWA 루트에서 `node_modules/.bin/vite.cmd build --config scripts/review/guide-integration.ts --outDir <격리된 새 경로>`로 빌드한다. macOS에서는 `vite.cmd` 대신 같은 경로의 `vite`를 실행한다. 기본 빌드의 [진입 모듈](../../src/features/guides/entry.ts)을 빌드 시점에만 [실제 구현](../../src/features/guides/useGuides.tsx)으로 교체한다. 공개 주소나 계정 설정에 전환 옵션을 두지 않는다.

[서버 테스트 환경](../../../overload-server/docs/engineering/test-environment.md)의 일회용 V22 실행과 `tests/fixtures/v22-browser.mjs`의 격리 브라우저에 해당 출력 경로를 연결한다. 새 프로필과 일회용 계정으로 시작한다. 실제 PATCH가 최초 안내 권한을 소비할 수 있다. 후속 검수용 계정·공통 환경과 분리하고 종료 시 세션과 테스트 환경의 정리를 확인한다. 기본 빌드와 검수 빌드를 같은 주소에 번갈아 설치하지 않는다.

[복구 검수](../../docs/product/spotlight-guides.md#guide-recovery)는 같은 계정의 독립 프로필 두 개와 한 프로필의 동일 출처 탭 두 개를 구분한다. 전송 전 실패와 서버 커밋 후 응답 유실을 별도로 주입하고 표식·서버 행·응답 권한·실제 안내 횟수를 비교한다. 빈 프로필에서 처음 설치한 Worker의 필수 자산과 선택 자산을 구별하고 제어권을 얻은 뒤 오프라인·해시 불일치·대기 업데이트를 확인한다. 공통 환경 적용과 실기기 승인은 별도다.

공통 UI Preview에서 **첫 운동 및 홈 상태**를 엽니다. 그룹을 펼치고 상태를 선택하면 별도 로그인과 데이터 입력 없이 해당 화면이 표시됩니다. 주소의 `scenario`로 상태를 공유하고 `tier=FREE|PLUS|TEST`로 검수 등급을 정합니다. 새로고침은 주소의 상태를 초기화하며 브라우저 뒤로가기와 앞으로가기로 이전에 선택한 상태를 다시 엽니다. 잘못된 시나리오 주소는 목록을 표시합니다. [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding) · [iPhone LAN HTTPS](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding)

화면 가장자리의 **검수** 또는 `Alt+Shift+P`로 검수 도구를 엽니다. 시나리오 목록, 이전·다음 단계, 다시 보기, 초기화, 애니메이션 다시 재생과 주소 복사를 제공합니다. 숨기면 가장자리 복원 조작만 표시됩니다. 클립보드 접근이 안 되는 환경에서는 선택해 복사할 수 있는 주소 칸을 표시합니다. `애니메이션 다시 재생`은 해당 상태의 제품 강조를 새 인스턴스에서 실행하며 OS의 움직임 줄이기 설정을 따릅니다.

빈 홈에서 직접 루틴 생성 또는 JSON 가져오기로 들어갑니다. 편집 화면에서 **예시 루틴 입력**을 선택하면 실제 입력과 종목 선택을 채웁니다. 가져오기 화면에서는 **단일 루틴 예시 파일 선택**이나 **복수 루틴 예시 파일 선택**을 사용합니다. 파일 선택 버튼은 기기의 기본 파일 선택기를 엽니다. 운동을 종료하기 전에 세트 하나 이상을 기록하면 요약에서 실제 수행을 확인하고 홈의 기록 안내로 돌아갈 수 있습니다. 마지막 루틴 삭제는 루틴 탭에서 진행하며, 이후 생성 또는 가져오기를 선택할 수 있습니다.

홈은 실제 `HomePanel`의 선택·기록·일정 판정을 실행합니다. 생성, 파일 선택과 유효성 검사, 요일 배정, 운동 입력, 종료 확인, 요약과 기록 카드는 제품 컴포넌트를 사용합니다. 요청 결과, 다른 기기 변경, 현재 등록 루틴, 적용된 일정 이력과 운동 기록은 탭 안의 메모리 모델이 공급합니다. 일정 기준 날짜는 진입 시점의 `Asia/Seoul`로 계산합니다. 작업 탭을 닫으면 임시 변경이 사라집니다. 공통 Preview의 CSP에서 서비스 연결을 차단합니다. 이 검수에서 실제 기기 간 동기화, 브라우저 설치와 로그인 흐름은 각각 기존 검수를 사용합니다.

### WORK 03-C-P01-R01

- **11-02 루틴 생성 성공 후 목록 조회 실패**에서 생성된 루틴 이름과 완료 모달이 홈의 조회 오류와 함께 표시됩니다. 준비된 기본 주간 일정에 배정할 수 있습니다. **나중에** 또는 **닫기**로 모달을 닫은 뒤 **새로고침**을 누르면 이미 생성된 한 건이 확인되고, 당일 루틴 선택과 운동 시작이 가능합니다. [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-refresh-failed) · [LAN HTTPS](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-refresh-failed)
- **11-11 다른 기기 기록 삭제·정정 전후**의 검수 도구에서 두 동작을 각각 실행합니다. 삭제는 대상 세션을 목록과 달성 후보에서 제외합니다. 정정은 대상 세션을 유지하고 유효 수행을 제거합니다. **같은 날 다른 유효 운동 추가**로 다른 운동이 남는 경우를 비교합니다. 검수 도구의 **초기 상태로 복원**으로 변경을 되돌리고 다른 동작을 실행할 수 있습니다. 캘린더의 오늘 셀 접근성 이름에서 전체 달성·오늘 예정·기준 미달을 확인할 수 있습니다. [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=remote-workout-corrected) · [LAN HTTPS](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=remote-workout-corrected)
- 하단 **설정**은 기존 공통 Preview의 설정 화면을 엽니다. 홈의 **루틴 가져오기**에서 실제 파일 선택 흐름을 계속 검수할 수 있습니다. 자동 입력이 필요한 직접 주소는 준비 안내 뒤 입력과 조회가 끝난 상태를 표시합니다.

시나리오를 추가할 때 [`onboarding-scenarios.ts`](../../tests/fixtures/review/onboarding-scenarios.ts)의 적절한 그룹에 고유 ID, 한국어 이름과 초기 데이터를 추가합니다. [`onboarding-data.ts`](../../tests/fixtures/review/onboarding-data.ts)의 메모리 응답으로 재현하고, 제품 조작이 필요한 첫 상태는 [`onboarding-actions.ts`](../../tests/fixtures/review/onboarding-actions.ts)의 조작을 사용합니다. [`check-onboarding.mjs`](../../tests/fixtures/review/check-onboarding.mjs)에서 직접 진입과 제품 조작을 검증합니다. PWA 루트에서 `node tests/fixtures/review/check-onboarding.mjs`를 실행하면 격리 HTTP Preview를, 실행 명령 뒤에 기존 PC 원점을 지정하면 해당 Preview를 검증합니다.

<a id="manual-settings"></a>

## WORK 03-C-09-04 설정에서 사용 가이드 실행

`node tests/fixtures/review/guide-lab.mjs build <새 경로> settings`로 별도의 정적 검수 진입을 만든다. 검수 ZIP의 `serve.mjs`는 동봉된 정적 파일만 로컬에서 제공한다. 기존 설정 화면에서 서비스 정보 → 사용 가이드로 들어간다. 이 진입은 설정의 다른 업무를 실행하지 않는다. 계정과 운동 보호 입력은 대역이며 가이드 결과는 현재 문서 안에서만 유지된다.

검수 창에서 Alt+P는 운동 보호 전환, Alt+D는 다음 준비 보류, Alt+R은 보류 해제, Alt+F는 다음 모듈 실패, Alt+E는 표시 후 렌더링 실패, Alt+T는 첫 운동 시작하기의 대상 소실, Alt+L은 진입 제거와 복귀다. `node --test tests/manual-guide.test.mjs`로 계정·운동 보호와 결과 전이를 검증한다.

<a id="guide-lab"></a>

## WORK 03-C-09-03 제품용 합성 화면 검수

PWA 루트에서 `node tests/fixtures/review/guide-lab.mjs`를 실행하고 [로컬 검수 목록](http://127.0.0.1:4293/)을 연다. 임시 빌드와 127.0.0.1 전용 포트를 사용한다. Ctrl+C로 닫는다. 공통 검수 서버, 로그인, DB, Worker 등록이 필요 없다. 공통 Preview를 따로 빌드한 경우 `common-ui-preview.html?fixture=guide-lab`에서도 같은 화면을 사용한다. 일반 제품에는 검수 진입이 없다.

| 처음부터 | 단계별 직접 진입 | 선택 조작 |
|---|---|---|
| [홈](http://127.0.0.1:4293/?guide=home) | `?guide=home&step=1`부터 3까지 | 준비·선택 목록·시작 |
| [루틴](http://127.0.0.1:4293/?guide=routine) | `?guide=routine&step=1`부터 5까지 | 상세·더보기, 요일별 운동과 휴식, 저장 취소·확인 |
| [운동](http://127.0.0.1:4293/?guide=workout) | `?guide=workout&step=1`부터 6까지 | 중량·횟수, 완료, 휴식 연장·종료, 다음 세트, 부분 종료·요약 |
| [기록](http://127.0.0.1:4293/?guide=records) | `?guide=records&step=1`부터 4까지 | 분석 카드, 개별 상세, 전체 기록 검색과 표시 옵션 |

다음·완료만으로 한 번, 직접 조작으로 한 번 확인한다. 결과와 횟수는 검수 목록의 output에서 확인한다. ‘다시 실행’은 직전 시작 단계에서 새 예시를 만든다. Esc와 뒤로가기는 최상위 한 층만 닫는다. Alt+Q는 호출자 취소, Alt+U는 강제 제거다. 복귀 확인 카드에서 모듈·표시 전후 오류, 일시·영구 소실과 DOM 교체를 실행할 수 있다. 예를 들어 [일시 소실](http://127.0.0.1:4293/?guide=home&step=3&test=delay) 후에는 같은 안내를 계속한다.

`node --test tests/guide-examples.test.mjs`로 합성 값과 실행 분리를 검사한다. `node tests/fixtures/review/guide-lab.mjs build <새 경로>`는 검수 진입 빌드, `study <새 경로>`는 일반 진입과 실행 모듈을 별도 입력으로 둔 자산 분석용 빌드다. 두 빌드의 `chunks.json`은 진단 자료다. 검수용 빌드와 기존 단계별 시연은 배포하지 않는다.

## WORK 03-C-09-01 공통 표시 검수

[Preview 연결부](../../tests/fixtures/review/SpotlightGuide.tsx)는 현재 AppShell의 하단 탐색과 보이는 검수 버튼만 [공통 부품](../../src/components/spotlight/SpotlightGuide.tsx)에 넘긴다. 검수 도구를 접었을 때는 보이는 복원 버튼으로 순환한다. 가이드 숨김 또는 하위 화면 진입 시 가이드의 차단과 이벤트를 해제한다. 목록을 열면 말풍선의 진행률과 건너뛰기만 남고, Esc는 목록이나 열린 모달부터 한 번에 하나씩 닫는다.

| Preview 목록의 `fixture` | 단계 | 직접 진입 | 단계 원본 |
|---|---:|---:|---|
| `spotlight` | 3 | 6 | [홈](../../src/features/guides/home.ts) |
| `spotlight-routines` | 5 | 17 | [루틴과 변경 없는 일정](../../src/features/guides/routine.ts) |
| `spotlight-workout` | 6 | 27 | [운동과 휴식 종료](../../src/features/guides/workout.ts) |
| `spotlight-records` | 4 | 33 | [세션 ID에 따른 기록](../../src/features/guides/records.ts) |

PWA 루트에서 `node tests/fixtures/review/check-spotlight.mjs`로 [독립 화면](../../tests/fixtures/review/SpotlightLifecycle.tsx)을 검사한다. 임시 Chrome 프로필과 루프백 서버를 사용한다. 검수 도구 없는 순환, 대상 교체, 원래 스타일·차단·포커스 복원, 반복 제거, 종료 대기 중 취소를 확인한다. 기존 `check-onboarding.mjs`의 82개와 A~E는 별도 범위다. 아래 공통 검수 주소에서 새 소스를 검토하려면 별도 배포가 필요하다.

R01에서는 다음을 누른 자리에 새 단계의 건너뛰기가 나타나는 경우를 확인한다. 새 카드가 등장하는 동안 같은 종류의 포인터로 직전 위치에서 12 CSS px 이내를 다시 누르면 동작하지 않는다. 그보다 먼 건너뛰기·이전·다음·완료는 즉시 동작한다. 카드 등장이 끝났거나 동작 줄이기가 적용되면 같은 위치도 허용한다. 독립 검사에는 숨김·재실행·전환 취소 후 첫 입력, 콜백 중복 방지, 소수점 인라인 스타일과 호스트 변경 보존이 포함된다.

## WORK 03-C-05 루틴 및 주간 일정 스팟라이트 가이드

공통 UI Preview의 **루틴 및 주간 일정 스팟라이트 가이드**에서 FREE 회원의 다섯 단계를 검수합니다. [첫 운동 및 홈](#work-03-c-04-첫-운동-스팟라이트-가이드)과 같은 가이드와 검수 도구를 사용합니다. URL로 진입하거나 새로고침하면 해당 주소의 초기 상태로 시작합니다. 가장자리의 **검수** 또는 Alt+Shift+P로 단계 이동, 가이드 숨기기·표시, 애니메이션 재생, 초기화, 기존 루틴 화면과 비교 및 주소 복사를 실행합니다.

**WORK 03-C-05-R01 확인 방법**

- 4단계에서 월·수·금만 휴식을 지정하거나 7일 모두 휴식을 선택한 뒤 다음을 누릅니다. 이미 적용된 일정과 같으면 5단계의 저장 버튼은 비활성입니다. 이전으로 돌아가 금요일에 운동을 배정하면 금요일만 확인 창에 표시됩니다.
- 수·금·일요일을 편집하고 앞뒤 단계를 왕복해 해당 요일과 초안이 유지되는지 확인합니다. 처음부터 다시 보기는 요일과 초안도 초기화합니다.
- 568×320에서 말풍선 하단의 꺾쇠는 아래에 내용이 더 있음을 뜻합니다. Tab과 Shift+Tab으로 버튼을 이동하고 저장 확인을 취소하거나 닫았을 때 일정 저장으로 포커스가 돌아오는지 확인합니다.

- 이전·다음으로 이동해도 직접 선택한 요일은 유지합니다. 5단계에서는 미선택 요일에만 예시를 채웁니다. 4단계에서 직접 고른 휴식도 유지합니다.
- 완료·건너뛰기·Esc는 저장하지 않고 진입 전 루틴 탭을 복원합니다. 열린 메뉴와 선택 목록에서는 Esc로 먼저 목록을 닫습니다. 01과 15~17에서 복원되는 루틴 수와 주간 일정을 대조합니다.
- 실제 새 루틴, 카드, 수정·삭제 메뉴는 기존 루틴 Preview에 연결됩니다. 일정 저장은 제품 확인 창을 거칩니다. 취소하면 5단계로 돌아가며 저장하면 메모리에만 반영됩니다. 저장 결과는 루틴 탭과 홈의 오늘 이후 일정에서 확인합니다. 실제 계정 로그인이나 서버 쓰기는 없습니다.
- 4단계는 월요일에서 시작합니다. 다른 요일을 선택하거나 화면을 스크롤하면 해당 영역을 다시 측정합니다. 높이가 작은 가로 화면에서는 말풍선 내부를 스크롤할 수 있습니다.

| 검수 상태 | PC 4175 | LAN HTTPS 4176 |
|---|---|---|
| 검수 목록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines) |
| 01 전체 가이드 처음부터 실행 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=start) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=start) |
| 02 STEP 1 새 루틴 만들기 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=step-1) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=step-1) |
| 03 STEP 2 저장된 루틴 관리 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=step-2) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=step-2) |
| 04 STEP 3 주간 일정 편집 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=step-3) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=step-3) |
| 05 STEP 4 요일별 루틴 배정 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=step-4) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=step-4) |
| 06 STEP 5 일정 저장 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=step-5) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=step-5) |
| 07 루틴 상세 화면 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=detail) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=detail) |
| 08 루틴 더보기 메뉴 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=menu) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=menu) |
| 09 요일별 루틴 선택 목록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=choices) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=choices) |
| 10 주간 일정 저장 확인 모달 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=confirm) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=confirm) |
| 11 일정 저장 후 루틴 탭 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=saved) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=saved) |
| 12 일정 저장 후 홈 반영 화면 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=home) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=home) |
| 13 가이드 완료 후 원래 루틴 탭 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=complete) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=complete) |
| 14 가이드 건너뛰기 후 원래 루틴 탭 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=skip) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=skip) |
| 15 진입 전 루틴 1개 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=one) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=one) |
| 16 진입 전 여러 루틴 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=many) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=many) |
| 17 진입 전 주간 일정 배정됨 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=planned) | [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=planned) |

## WORK 03-C-04 첫 운동 스팟라이트 가이드

공통 UI Preview 또는 첫 운동 및 홈 상태 목록에서 **첫 운동 스팟라이트 가이드**를 선택합니다. 별도 FREE 시연이며 아래의 11개 그룹 82개 시나리오에는 자동으로 표시되지 않습니다.

| 검수 상태 | PC | iPhone LAN HTTPS |
| --- | --- | --- |
| 검수 목록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight) | [iPhone](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight) |
| 전체 가이드 처음부터 실행 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight&scenario=start) | [iPhone](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight&scenario=start) |
| STEP 1 첫 루틴 준비 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight&scenario=step-1) | [iPhone](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight&scenario=step-1) |
| STEP 2 오늘 할 루틴 선택 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight&scenario=step-2) | [iPhone](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight&scenario=step-2) |
| STEP 3 운동 시작 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight&scenario=step-3) | [iPhone](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight&scenario=step-3) |
| 가이드 완료 후 원래 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight&scenario=complete) | [iPhone](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight&scenario=complete) |
| 가이드 건너뛰기 후 원래 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight&scenario=skip) | [iPhone](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight&scenario=skip) |

이전·다음으로 빈 홈, 예시 루틴 1개, 당일 선택을 오갑니다. 1단계에서 만들기·가져오기를 누르면 해당 검수 화면으로 이동합니다. 2·3단계에는 진행률 옆에 **예시**가 표시됩니다.

2단계에서 목록을 열면 어두운 배경 위에 선택 버튼과 필터·루틴 목록이 함께 강조됩니다. 안내 본문과 이전·다음은 숨고 진행률과 건너뛰기는 남습니다. **휴식**은 짧은 안내와 함께 2단계로 돌아갑니다. **가슴·삼두**를 선택하면 3단계로 이어지며 운동 시작은 검수 메모리에서만 실행됩니다.

열린 목록에서 Esc는 먼저 목록을 닫습니다. 완료·건너뛰기·가이드 Esc는 원래 빈 홈으로 돌아갑니다. R01에서는 2·3단계의 예시 선택을 어두운 상태에서 해제하고 원래 홈이 준비되면 밝기와 포커스를 복원합니다. 1단계에서는 한 번만 흐려집니다.

오른쪽 위 **검수** 또는 `Alt+Shift+P`로 단계 이동, 가이드 표시·숨기기, 애니메이션 재생, 원래 홈과 비교, 현재 단계 주소 복사를 사용합니다. 가이드 숨기기는 같은 단계에서 레이어만 비교하는 기능입니다. **초기 상태로 복원**과 새로고침은 진입 주소를 다시 엽니다. 가이드 안에서 이전·다음을 누를 때마다 브라우저 방문 기록을 추가하지 않습니다. 검수 목록에서 상태를 연 뒤 뒤로가기를 누르면 목록으로 돌아갑니다.

## 전체 시나리오

### 01. 첫 로그인

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 01-01 | 신규 FREE 사용자 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=empty-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=empty-home) |
| 01-02 | 최초 강조가 끝난 빈 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=empty-home-settled) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=empty-home-settled) |
| 01-03 | 이전 운동 기록이 있는 빈 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=empty-with-history) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=empty-with-history) |

### 02. 루틴 생성

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 02-01 | 홈에서 루틴 만들기 진입 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-from-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-from-home) |
| 02-02 | 루틴 생성 초기 화면 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-initial) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-initial) |
| 02-03 | 운동 종목과 세트가 입력된 루틴 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-filled) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-filled) |
| 02-04 | 루틴 저장 처리 중 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-saving) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-saving) |
| 02-05 | 루틴 생성 완료 모달과 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=routine-created) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=routine-created) |
| 02-06 | 나중에를 선택한 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-later) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-later) |
| 02-07 | 완료 모달에서 주간 일정 진입 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-to-schedule) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-to-schedule) |

### 03. 루틴 가져오기

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 03-01 | 홈에서 JSON 가져오기 진입 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=import-from-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=import-from-home) |
| 03-02 | 가져오기 파일 선택 전 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=import-before-file) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=import-before-file) |
| 03-03 | 단일 루틴 파일 선택 완료 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=import-file-single) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=import-file-single) |
| 03-04 | 복수 루틴 파일 선택 완료 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=import-file-multiple) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=import-file-multiple) |
| 03-05 | 단일 루틴 가져오기 성공 후 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=imported-single) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=imported-single) |
| 03-06 | 복수 루틴 가져오기 성공 후 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=imported-multiple) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=imported-multiple) |
| 03-07 | 잘못된 파일 선택 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=import-invalid-file) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=import-invalid-file) |

### 04. 주간 일정 미설정

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 04-01 | 루틴 1개와 미설정 일정 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=unconfigured-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=unconfigured-home) |
| 04-02 | 루틴 여러 개와 미설정 일정 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=unconfigured-multiple) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=unconfigured-multiple) |
| 04-03 | 이전 운동 기록과 미설정 일정 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=unconfigured-with-history) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=unconfigured-with-history) |
| 04-04 | 루틴 등록 직후 다음 조작 강조 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=registration-cue) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=registration-cue) |
| 04-05 | 다음 조작 강조가 끝난 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=registration-cue-settled) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=registration-cue-settled) |

### 05. 오늘 할 루틴 선택

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 05-01 | 선택 전 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=choose-before) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=choose-before) |
| 05-02 | 오늘 할 루틴 선택 목록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=chooser-open) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=chooser-open) |
| 05-03 | 선택 목록 기본 전체 필터 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=chooser-all) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=chooser-all) |
| 05-04 | 미배정 루틴 필터 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=chooser-unassigned) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=chooser-unassigned) |
| 05-05 | 오늘 할 루틴 선택 완료 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=routine-chosen) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=routine-chosen) |
| 05-06 | 활성 운동 시작 버튼과 강조 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=start-cue) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=start-cue) |
| 05-07 | 다른 루틴으로 변경 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=routine-changed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=routine-changed) |
| 05-08 | 임시 선택 해제 후 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=routine-choice-cleared) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=routine-choice-cleared) |

### 06. 주간 일정 설정

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 06-01 | 주간 일정 편집 초기 화면 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=schedule-initial) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=schedule-initial) |
| 06-02 | 오늘의 요일 배정 목록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=schedule-assign-day) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=schedule-assign-day) |
| 06-03 | 오늘 배정 완료, 저장 전 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=schedule-before-save) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=schedule-before-save) |
| 06-04 | 주간 일정 적용 성공 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=schedule-applied) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=schedule-applied) |
| 06-05 | 오늘 운동이 배정된 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=scheduled-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=scheduled-home) |
| 06-06 | 오늘이 휴식일인 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=scheduled-rest-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=scheduled-rest-home) |
| 06-07 | 오늘의 기본 루틴을 임시 변경 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=schedule-temporary-change) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=schedule-temporary-change) |
| 06-08 | 원래 일정으로 복귀 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=schedule-restored) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=schedule-restored) |

### 07. 휴식일

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 07-01 | 실제 휴식일, 당일 운동 없음 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=rest-day-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=rest-day-home) |
| 07-02 | 휴식일에 오늘 할 루틴 선택 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=rest-day-chosen) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=rest-day-chosen) |
| 07-03 | 실제 휴식일 운동 완료 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=rest-day-completed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=rest-day-completed) |
| 07-04 | 휴식일 운동 완료 후 추가 운동 선택 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=rest-day-additional) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=rest-day-additional) |
| 07-05 | 배정일에 임시 휴식 선택 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=temporary-rest) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=temporary-rest) |
| 07-06 | 실제 휴식일과 임시 휴식 비교 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=rest-day-comparison) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=rest-day-comparison) |

### 08. 운동 진행 및 완료

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 08-01 | 운동 시작 직전 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=before-workout) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=before-workout) |
| 08-02 | 진행 중인 운동이 있는 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=active-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=active-home) |
| 08-03 | 운동 수행 화면 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=workout) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=workout) |
| 08-04 | 세트 수행 및 기록 입력 화면 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=workout-sets) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=workout-sets) |
| 08-05 | 운동 종료 확인 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=workout-end-confirm) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=workout-end-confirm) |
| 08-06 | 운동 종료 요약 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=workout-summary) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=workout-summary) |
| 08-07 | 일정 미설정, 당일 운동 기록 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=unconfigured-completed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=unconfigured-completed) |
| 08-08 | 실제 휴식일, 당일 운동 기록 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=workout-on-rest-completed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=workout-on-rest-completed) |
| 08-09 | 기본 배정 운동 부분 달성 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=scheduled-partial) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=scheduled-partial) |
| 08-10 | 기본 배정 운동 전체 달성 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=scheduled-full) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=scheduled-full) |
| 08-11 | 기본 배정과 다른 루틴 운동 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=scheduled-other-workout) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=scheduled-other-workout) |
| 08-12 | 동일 루틴 하루 두 번 운동 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=same-routine-twice) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=same-routine-twice) |
| 08-13 | 완료 후 추가 운동 시작 준비 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=completed-start-again) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=completed-start-again) |

### 09. 마지막 루틴 삭제 및 재등록

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 09-01 | 삭제 전 기본 배정 운동 전체 달성 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=before-last-deletion) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=before-last-deletion) |
| 09-02 | 마지막 루틴 삭제 후 홈 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=after-last-deletion) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=after-last-deletion) |
| 09-03 | 마지막 루틴 삭제 후 생성 완료 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=recreated-after-deletion) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=recreated-after-deletion) |
| 09-04 | 마지막 루틴 삭제 후 JSON 가져오기 완료 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=imported-after-deletion) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=imported-after-deletion) |
| 09-05 | 달력에 보존된 배정과 전체 달성 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=preserved-plan-full) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=preserved-plan-full) |
| 09-06 | 새 루틴으로 추가 운동 완료 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=recreated-extra-completed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=recreated-extra-completed) |
| 09-07 | 기존 실제 휴식일에 삭제 및 재등록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=recreated-on-rest-day) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=recreated-on-rest-day) |
| 09-08 | 일정 미설정 상태에서 삭제 및 재등록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=recreated-unconfigured) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=recreated-unconfigured) |

### 10. 기존 사용자

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 10-01 | 일정과 루틴을 사용하는 기존 사용자 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=existing-home) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=existing-home) |
| 10-02 | 오늘 운동이 배정된 기존 사용자 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=existing-scheduled) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=existing-scheduled) |
| 10-03 | 당일 운동을 완료한 기존 사용자 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=existing-completed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=existing-completed) |
| 10-04 | 여러 루틴과 여러 운동 기록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=existing-multiple-records) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=existing-multiple-records) |
| 10-05 | 이번 주 운동 기록 0건 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=existing-week-empty) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=existing-week-empty) |
| 10-06 | 과거 기록은 있고 등록 루틴은 없음 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=existing-no-routines) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=existing-no-routines) |

### 11. 조회 지연, 오류 및 복구

| 번호 | 검수 상태 | 직접 진입 |
| --- | --- | --- |
| 11-01 | 루틴 생성 성공 후 목록 조회 지연 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-refresh-delay) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-refresh-delay) |
| 11-02 | 루틴 생성 성공 후 목록 조회 실패 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-refresh-failed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-refresh-failed) |
| 11-03 | 가져오기 성공 후 목록 조회 실패 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=import-refresh-failed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=import-refresh-failed) |
| 11-04 | 일정 저장 성공 후 최신 일정 조회 실패 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=schedule-refresh-failed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=schedule-refresh-failed) |
| 11-05 | 주간 Overview 조회 지연 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=overview-delay) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=overview-delay) |
| 11-06 | 주간 Overview 조회 실패 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=overview-failed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=overview-failed) |
| 11-07 | 당일 운동 기록 조회 실패 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=today-record-failed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=today-record-failed) |
| 11-08 | 최근 운동 목록 조회 실패 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=recent-records-failed) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=recent-records-failed) |
| 11-09 | 조회 실패 후 재시도 성공 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=retry-succeeded) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=retry-succeeded) |
| 11-10 | 다른 기기 운동 종료 전후 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=remote-workout-ended) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=remote-workout-ended) |
| 11-11 | 다른 기기 기록 삭제·정정 전후 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=remote-workout-corrected) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=remote-workout-corrected) |

<a id="work03-c06"></a>
## WORK 03-C-06 운동 수행 스팟라이트 가이드

[검수 목록](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-workout) · [처음부터](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-workout&scenario=start) · [홈에서 연결](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-workout&scenario=linked)

같은 경로를 신뢰 CA가 적용된 공통 LAN HTTPS 4176에서도 연다. 로그인 없이 `scenario` 값으로 진입한다. 검수 손잡이 또는 Alt+Shift+P에서 단계 이동, 숨김·표시, 다시 재생, 초기화, 주소 복사, 일반 운동 비교 및 종료 임박 재현을 선택한다. 직접 주소는 시나리오의 초기 조건을 재현한다. 입력을 URL에 저장하지 않는다.

| 검수 범위 | scenario |
|---|---|
| 첫 화면과 단계별 진입 | start, step-1, step-2, step-3, step-4, step-5, step-6 |
| 입력 | weight, today, wheel, direct |
| 첫 세트와 휴식 | first-set, rest-10, rest-end, extended, manual, expired |
| 종료와 원본 복원 | last, partial, summary, complete, skip, preserve |
| 연결·마지막 세트·종목 이동·자유 체험 | linked, last-ready, multiple, practice |

- 기본값은 가슴·삼두 벤치 프레스 40kg, 8~12회 × 3세트다. 기존 기록은 비워 두며 최초 횟수는 기존 계산값 10회다. 중량 변경과 승인 요청은 메모리에서만 시연한다. 직접 입력은 기존 1~999회 검증을 사용한다.
- 단계 이동은 저장 명령을 호출하지 않는다. 1단계 시작과 4단계 세트 완료를 직접 누르면 다음 안내로 이어진다. 4단계에서 다음을 누른 경우에는 별도 예시 휴식을 보여 준다. 5단계에서 휴식이 끝나면 직접 수행의 첫 미완료 세트로 돌아간다. 2세트를 직접 완료하면 안내를 벗어나 연속 수행한다. 6단계의 종료 버튼은 별도의 전체 완료 예시로 요약을 연다. 일반 수행의 부분 종료에서는 확인 후 완료한 기록만 요약한다.
- 완료·건너뛰기·ESC는 원본으로 돌아간다. 모달이 있으면 모달이 먼저 닫힌다. 숨김은 표시만 바꾼다. `preserve`는 1세트 완료와 미전송 표식, 2세트 42.5kg·14회 초안, 메모 및 고정 종료 시각을 가진 합성 원본이다. 새로고침은 선택한 시나리오를 다시 만든다. 실제 미전송 큐와 계정 저장소를 열지 않는다.
- `linked`에서 홈 3단계의 운동 시작 → 준비운동 완료 → 운동 시작하기 → 중량·횟수 확인 → 1세트 직접 완료 → 휴식 종료 → 2세트 직접 완료 → 휴식 종료 → 3세트 직접 완료 → 운동 종료 및 요약 → 홈으로 돌아가기를 확인한다. 실기기 알림, 오디오, API 저장은 검수 범위에 포함하지 않는다.

<a id="work03-c06-r01"></a>
### WORK 03-C-06-R01 검수 경로와 상태 복원

기존 27개 주소를 그대로 사용한다. 추가 조건은 [11초부터 실제 휴식](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-workout&scenario=first-set&remaining=11), [배정일 요약](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-workout&scenario=summary&plan=assigned), [명시적 휴식일 요약](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-workout&scenario=summary&plan=rest)으로 재현한다. 11초 조건은 초기 종료 시각만 조정한다.

| 조작 | 기대 결과 |
|---|---|
| 직접 1세트 완료 후 수동 종료 또는 자연 만료 | STEP 5에서 2세트 입력과 하단 완료 버튼이 함께 열린다. 증감·휠·직접 입력을 사용한다. |
| 4단계 다음으로 예시 휴식 진입 | 설명용 1세트를 버리고 기존 1세트 입력 초안으로 돌아간다. 이를 직접 완료하면 실제 체험의 휴식이 시작된다. |
| 5→6→5 또는 이전 단계에서 1세트 재완료 시도 | 직접 완료한 값, 이후 입력과 종료 시각을 보존한다. 종료 예시는 수행 기록에 추가하지 않는다. |
| 40kg으로 11·8·9회 수행 | 총 1,120kg과 세트별 값 확인 후 홈으로 돌아간다. 최근 기록을 열고 다른 루틴을 선택해 다시 운동할 수 있다. |
| 미완료 종료 | 실제 수행이 있으면 기록 안내와 최근 목록에 반영한다. 수행이 전혀 없으면 해당 세션을 최근 목록과 당일 수행에서 제외한다. |
| 검수 도구 | 현재 단계 다시 보기는 초안을 유지한다. 처음부터 다시 보기는 새 체험을 연다. 초기 상태로 복원은 직접 주소의 조건을 다시 만든다. 진행 운동·요약·홈에서 가이드를 열고 건너뛰거나 완료하면 직전 화면으로 돌아간다. |

운동 종료 시 당일 임시 선택은 해제된다. 주간 일정이 없는 날의 기록 안내와 적용 일정의 명시적 휴식일 안내, 기본 계획의 달성 결과는 제품 홈이 판정한다. 6단계의 종료 예시는 직접 기록과 분리하며 R02의 복귀 규칙을 따른다. 주간 일정 설정은 별도 루틴 검수 화면에서 연다.

<a id="work03-c06-r02"></a>
### WORK 03-C-06-R02 기록 출처 및 기존 운동으로 돌아가기

- [STEP 6](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-workout&scenario=step-6)에서 운동 종료 및 요약을 누른 뒤 홈에서 다른 루틴을 골라 직접 운동한다. 한 세트 완료 후 종료하면 부분 종료, 전체 완료 후 종료하면 직접 체험으로 표시한다. 기존 상세를 다시 열어도 원래 출처와 종료 시각을 사용한다.
- 직접 기록이 없을 때는 종료 예시로 홈을 살펴볼 수 있다. 직접 수행 후에는 6단계 예시를 재생해도 홈에 직접 기록이 유지된다. 설명용 예시는 새 운동의 기존 세트 기록으로 사용하지 않는다. 기존 summary 주소의 초기 기록은 배정일·휴식일 검수 기준으로 유지한다. 홈 최근 목록은 최대 3건이고 전체 보기에서는 이 화면에서 수행한 이전 기록도 연다.
- [기존 운동 보존](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-workout&scenario=preserve)에서 단계 완료·건너뛰기·ESC는 기존처럼 원래 화면으로 돌아간다. 두 세트를 직접 마치고 자유 수행으로 넘어가거나 종료 예시를 연 경우에는 검수 도구 → 기존 운동으로 돌아가기를 누른다. 체험 종료 후 요약과 홈에서도 가능하다. 여러 번 진입했다면 가장 최근에 보관한 운동부터 복귀한다.
- 복귀는 임시 체험을 종료·기록하지 않는다. 저장하지 않은 체험을 떠나며 이미 종료한 기록은 유지한다. 휴식은 원래 종료 시각을 사용한다. 화면 새로고침, 시나리오 이동, 초기 상태 복원은 메모리 체험을 초기화한다. 실제 사용자 운동과 미전송 큐에는 연결하지 않는다.

<a id="work03-c07"></a>
## WORK 03-C-07 기록 탭 스팟라이트

공통 UI Preview에서 **기록 탭 스팟라이트 가이드**를 선택합니다. 처음부터 보기에서는 이번 주 요약, 운동 분석, 최근 운동 한 건, 전체 보기를 차례로 확인합니다. 분석 네 곳과 상세, 전체 이력은 직접 열 수 있습니다. 화면 또는 브라우저 뒤로가기로 해당 단계에 돌아옵니다. 가로 화면에서는 강조 영역과 안내 말풍선을 각각 스크롤할 수 있습니다.

- 기본 예시는 서울 기준 오늘의 가슴·삼두, 벤치 프레스 40kg × 11·8·9회와 별도 유산소, 부분 완료, 기준 미달, 이전 달 기록입니다. 성장 추적에는 승인 사건을 추가하지 않습니다.
- 빈 상태나 기존 검색 결과에서 **검수 → 처음부터 다시 보기**로 가이드를 엽니다. 완료·건너뛰기·ESC 후 원본을 확인합니다. 보존 경로는 운동별 벤치 프레스를 선택한 상태입니다. 선택을 해제하면 원래의 이전 달이 나타납니다. 조회 실패에서는 주간 요약의 새로고침으로 복구합니다.
- **직접 운동하고 기록 탭으로**에서 횟수를 조정하고 세트 완료와 휴식 종료를 반복합니다. 운동 종료 및 요약 → 홈으로 돌아가기 → 하단 기록 → 최근 기록 상세 → 기록으로 → 전체 보기 순으로 확인합니다. 직접 기록은 현재 문서의 메모리에만 남습니다. 홈의 **전체 보기**는 전체 운동 이력을 바로 엽니다. 상세에서 뒤로가면 이력으로, 이력에서 뒤로가면 홈으로 돌아옵니다.
- **R01 진입 제한** · 일반·디로딩 진행 운동에서 하단 기록과 홈의 전체 보기를 각각 반복해서 누릅니다. 홈과 선택 탭을 유지하고 공통 안내 한 개만 표시합니다. 운동 이어가기에서 완료한 첫 세트, 42.5kg과 14회 초안, 메모 및 남은 휴식을 확인합니다.
- **R01 환경설정** · 일반 기록의 주간 근육 계획에서 0세트 포함, 근육별 보기, 근성장 추천과 성장 모드를 설정합니다. 검수 → STEP 2 운동 분석에서 예시 값을 다르게 바꿉니다. 주간 근육 통계를 거쳐 계획을 다시 열면 예시 설정이 남습니다. 안내로 돌아와 완료·건너뛰기·ESC로 종료하면 원본 설정이 유지됩니다. 디로딩 계획에서는 근성장 추천이 표시되지 않습니다.
- **검수** 또는 `Alt+Shift+P`로 단계 선택, 숨기기, 다시 표시, 초기 상태 복원 및 주소 복사를 사용합니다. 새로고침과 초기 상태 복원은 시나리오를 다시 만들며 직접 입력을 지웁니다. 실제 회원과 통신하거나 제품 안내를 자동으로 표시하지 않습니다.

| 검수 상태 | PC · LAN HTTPS |
|---|---|
| 전체 검수 목록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records) |
| 01 처음부터 보기 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=start) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=start) |
| 02 STEP 1 이번 주 요약 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=step-1) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=step-1) |
| 03 STEP 2 운동 분석 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=step-2) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=step-2) |
| 04 STEP 3 최근 운동 상세 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=step-3) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=step-3) |
| 05 STEP 4 전체 보기 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=step-4) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=step-4) |
| 06 운동 현황 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=activity) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=activity) |
| 07 성장 추적 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=growth) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=growth) |
| 08 주간 근육 계획 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=plan) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=plan) |
| 09 주간 근육 통계 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=muscles) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=muscles) |
| 10 최근 운동 기록 상세 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=detail) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=detail) |
| 11 전체 운동 이력 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=history) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=history) |
| 12 이전 달 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=previous) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=previous) |
| 13 달력 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=calendar) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=calendar) |
| 14 루틴별 검색 결과 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=routine) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=routine) |
| 15 운동별 검색 결과 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=exercise) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=exercise) |
| 16 검색 결과 상세 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=search-detail) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=search-detail) |
| 17 첫 운동 전 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=empty) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=empty) |
| 18 이번 주 수행 없음 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=planned) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=planned) |
| 19 계획 없는 자유 운동 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=free) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=free) |
| 20 과거 기록만 있음 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=past) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=past) |
| 21 일반 기록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=general) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=general) |
| 22 같은 날 여러 운동 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=multi) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=multi) |
| 23 디로딩 이력 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=deload) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=deload) |
| 24 긴 이름과 다수 기록 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=many) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=many) |
| 25 느린 조회 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=loading) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=loading) |
| 26 조회 실패와 다시 시도 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=error) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=error) |
| 27 대상 카드 누락 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=missing) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=missing) |
| 28 완료 후 원본 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=complete) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=complete) |
| 29 건너뛰기 후 원본 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=skip) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=skip) |
| 30 이전 달과 검색 조건 보존 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=preserve) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=preserve) |
| 31 일반 운동 중 진입 제한 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=active) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=active) |
| 32 디로딩 중 진입 제한 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=active-deload) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=active-deload) |
| 33 직접 운동하고 기록 탭으로 | [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-records&scenario=linked) · [LAN](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-records&scenario=linked) |
