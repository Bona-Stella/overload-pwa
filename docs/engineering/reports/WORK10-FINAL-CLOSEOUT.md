# WORK 10 최종 UI 수정 및 기술 마감

2026-12-14 · **기술 작업 완료**

## 완료 범위

- Phase A에서 일반 반복 프리셋과 디로딩 실제 날짜 배정의 모델, 잠금과 저장 경계를 조사했다. [Phase A 조사](WORK10-PHASE-A-WEEKLY-SCHEDULE-DRAG-AUDIT.md)
- Phase B에서 같은 주간 그리드 안의 1:1 교환을 구현했다. 일반은 보고 있는 프리셋의 두 요일을 이후에도 반복 적용한다. 디로딩은 현재 구간의 두 실제 날짜를 교환하며 휴식도 배정 값으로 처리한다. 기존 두 PUT 경로와 계정·세대·버전 보호를 재사용하고, V75와 기존 원본 참조로 교환 전 운동 기록을 보존했다. 당시 격리 DB에서 세션·수행 행과 최초 계획을 비교했다. [Phase B 구현·검증](WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md)
- 사용자 검수의 마지막 피드백을 반영해 공통 주간 루틴 카드의 오른쪽 하단 `일정 교환` 버튼과 버튼 전용 행을 제거했다. 대기 중에는 상태 안내가 레이아웃에 공간을 차지하지 않는다. 저장·오류 상태에는 기존 안내 메시지를 표시한다. 길게 누르기, 카드 상승·그림자, 포인터 추적·정착 효과, 터치 스크롤·취소 처리와 기존 `주간 일정 편집` 버튼을 유지한다. [그리드](../../../src/components/common-ui/WeekDateGrid.tsx) · [스타일](../../../src/components/common-ui/WeekDateGrid.module.css)
- 두 날짜 클릭 선택의 내부 상태와 이벤트 핸들러는 그대로다. 카드 버튼 연결이 제거되어 제품 UI에서 그 모드에 진입하는 조작은 현재 제공되지 않는다. 날짜의 짧은 탭은 기존 필터를 사용한다. [교환 훅](../../../src/components/common-ui/useWeekSwap.ts)

## 검증과 사용자 검수

| 구분 | 결과 |
| --- | --- |
| 기존 Phase B 결과 사용 | Chromium 3건, PWA 집중 40건, 서버 단위 8건·격리 PostgreSQL 통합 15건 및 빌드·린트 결과를 사용했다. 운동 기록의 교환 전후 동일성도 Phase B와 공통 배포 검증에서 확인했다. [기존 검증](WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md#검증-결과) · [배포 때의 데이터 대조](WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md#배포와-인수인계) |
| 최종 집중 회귀 · PASS | `node --test --test-name-pattern='WORK 10 closeout' tests/routine-ui.test.mjs` 1건. 일반 320/1280px 및 디로딩 393/1280px에서 버튼 부재, 빈 행 제거, 카드 너비와 편집 버튼 간격을 확인했다. 두 모드에서 실제 편집 폼을 열었다. 일반 마우스와 디로딩 합성 터치의 드래그에서 놓기 전 쓰기 0건, 놓은 뒤 요청 1건, 중간 날짜 유지와 휴식일 교환을 확인했다. [집중 회귀](../../../tests/routine-ui.test.mjs) · [내부 fixture](../../../tests/fixtures/routine-list-ui.jsx) |
| 정적 검증 · PASS | TypeScript, 변경된 TSX·MJS의 ESLint, 양쪽 Git diff 공백 검사와 보고서 링크 검사를 통과했다. JSX fixture는 기존 ESLint 설정의 대상에서 제외되며 Chromium 시험에서 번들·실행을 확인했다. 클릭 선택 훅의 파일 해시가 시작 시점과 일치했다. |
| 사용자 검수 | 사용자가 기존 UI 검수를 마쳤으며 이번 버튼 제거는 마지막 피드백이다. 별도 사용자용 Preview와 재검수 요청 없이 기술 마감했다. |
| 실기기 · UNVERIFIED | iPhone Safari·설치형 PWA와 Android Chrome 실기기 입력은 검증 근거가 없어 기존 미검증 상태를 유지한다. 최종 소스 범위에서 추가로 확인된 기술 문제는 없다. |

## 적용 및 Git 상태

- 이번 변경은 PWA 소스, 집중 테스트와 마감 문서에 반영했다. 앱 버전은 `0.9.3 → 0.9.3`이다. 공통 검수 PC 4175와 LAN HTTPS 4176의 실행 번들·Worker는 기존 Phase B 배포본이다. 마지막 버튼 제거의 재배포, Backend 수정, DB·사용자 데이터 쓰기 및 전체 테스트는 이번 마감 범위에서 제외했다.
- PWA `main`의 HEAD는 `1170fbb`다. 기존 변경과 Phase A/B 보고서를 보존했다. Backend `main`의 HEAD는 `36eecb0`이며 기존 작업 트리와 인덱스가 시작 시점과 일치한다. 양쪽 모두 스테이지된 변경이 없으며 stage·commit·push를 수행하지 않았다.
