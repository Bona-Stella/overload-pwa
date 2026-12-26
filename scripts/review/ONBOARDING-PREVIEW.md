# WORK 03-C-P01 · 첫 운동 및 홈 상태 Preview

공통 UI Preview에서 **첫 운동 및 홈 상태**를 엽니다. 그룹을 펼치고 상태를 선택하면 별도 로그인과 데이터 입력 없이 해당 화면이 표시됩니다. 주소의 `scenario`로 상태를 공유하고 `tier=FREE|PLUS|TEST`로 검수 등급을 정합니다. 새로고침은 주소의 상태를 초기화하며 브라우저 뒤로가기와 앞으로가기로 이전에 선택한 상태를 다시 엽니다. 잘못된 시나리오 주소는 목록을 표시합니다. [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding) · [iPhone LAN HTTPS](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding)

화면 가장자리의 **검수** 또는 `Alt+Shift+P`로 검수 도구를 엽니다. 시나리오 목록, 이전·다음 단계, 다시 보기, 초기화, 애니메이션 다시 재생과 주소 복사를 제공합니다. 숨기면 가장자리 복원 조작만 표시됩니다. 클립보드 접근이 안 되는 환경에서는 선택해 복사할 수 있는 주소 칸을 표시합니다. `애니메이션 다시 재생`은 해당 상태의 제품 강조를 새 인스턴스에서 실행하며 OS의 움직임 줄이기 설정을 따릅니다.

빈 홈에서 직접 루틴 생성 또는 JSON 가져오기로 들어갑니다. 편집 화면에서 **예시 루틴 입력**을 선택하면 실제 입력과 종목 선택을 채웁니다. 가져오기 화면에서는 **단일 루틴 예시 파일 선택**이나 **복수 루틴 예시 파일 선택**을 사용합니다. 파일 선택 버튼은 기기의 기본 파일 선택기를 엽니다. 운동을 종료하기 전에 세트 하나 이상을 기록하면 요약에서 실제 수행을 확인하고 홈의 기록 안내로 돌아갈 수 있습니다. 마지막 루틴 삭제는 루틴 탭에서 진행하며, 이후 생성 또는 가져오기를 선택할 수 있습니다.

홈은 실제 `HomePanel`의 선택·기록·일정 판정을 실행합니다. 생성, 파일 선택과 유효성 검사, 요일 배정, 운동 입력, 종료 확인, 요약과 기록 카드는 제품 컴포넌트를 사용합니다. 요청 결과, 다른 기기 변경, 현재 등록 루틴, 적용된 일정 이력과 운동 기록은 탭 안의 메모리 모델이 공급합니다. 일정 기준 날짜는 진입 시점의 `Asia/Seoul`로 계산합니다. 작업 탭을 닫으면 임시 변경이 사라집니다. 공통 Preview의 CSP에서 서비스 연결을 차단합니다. 이 검수에서 실제 기기 간 동기화, 브라우저 설치와 로그인 흐름은 각각 기존 검수를 사용합니다.

### WORK 03-C-P01-R01

- **11-02 루틴 생성 성공 후 목록 조회 실패**에서 생성된 루틴 이름과 완료 모달이 홈의 조회 오류와 함께 표시됩니다. 준비된 기본 주간 일정에 배정할 수 있습니다. **나중에** 또는 **닫기**로 모달을 닫은 뒤 **새로고침**을 누르면 이미 생성된 한 건이 확인되고, 당일 루틴 선택과 운동 시작이 가능합니다. [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=create-refresh-failed) · [LAN HTTPS](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=create-refresh-failed)
- **11-11 다른 기기 기록 삭제·정정 전후**의 검수 도구에서 두 동작을 각각 실행합니다. 삭제는 대상 세션을 목록과 달성 후보에서 제외합니다. 정정은 대상 세션을 유지하고 유효 수행을 제거합니다. **같은 날 다른 유효 운동 추가**로 다른 운동이 남는 경우를 비교합니다. 검수 도구의 **초기 상태로 복원**으로 변경을 되돌리고 다른 동작을 실행할 수 있습니다. 캘린더의 오늘 셀 접근성 이름에서 전체 달성·오늘 예정·기준 미달을 확인할 수 있습니다. [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding&scenario=remote-workout-corrected) · [LAN HTTPS](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding&scenario=remote-workout-corrected)
- 하단 **설정**은 기존 공통 Preview의 설정 화면을 엽니다. 홈의 **루틴 가져오기**에서 실제 파일 선택 흐름을 계속 검수할 수 있습니다. 자동 입력이 필요한 직접 주소는 준비 안내 뒤 입력과 조회가 끝난 상태를 표시합니다.

시나리오를 추가할 때 [`onboarding-scenarios.ts`](../../tests/fixtures/review/onboarding-scenarios.ts)의 적절한 그룹에 고유 ID, 한국어 이름과 초기 데이터를 추가합니다. [`onboarding-data.ts`](../../tests/fixtures/review/onboarding-data.ts)의 메모리 응답으로 재현하고, 제품 조작이 필요한 첫 상태는 [`onboarding-actions.ts`](../../tests/fixtures/review/onboarding-actions.ts)의 조작을 사용합니다. [`check-onboarding.mjs`](../../tests/fixtures/review/check-onboarding.mjs)에서 직접 진입과 제품 조작을 검증합니다. PWA 루트에서 `node tests/fixtures/review/check-onboarding.mjs`를 실행하면 격리 HTTP Preview를, 실행 명령 뒤에 기존 PC 원점을 지정하면 해당 Preview를 검증합니다.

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
