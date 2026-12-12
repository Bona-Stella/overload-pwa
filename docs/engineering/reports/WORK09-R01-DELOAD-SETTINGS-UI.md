# WORK 09-R01 · 디로딩 설정 UI 최종 보정

2026-12-13 KST · v0.8.3 사용자 검수본

## 변경 결과

| 피드백 | 반영 |
|---|---|
| 상단 편집·취소 및 보조 버튼 | 기존 공통 `Button compact`와 `cardAction`을 적용했다. 13px·600, 30px 캡슐 표면과 48px 조작 높이, 기존 테두리·좌우 12px 패딩을 사용한다. |
| 카드 아이콘과 정보 위계 | `DeloadMoon`, 기록 요약의 `recordIcons.weight`와 `recordIcons.footprints`, `periodCalendar`를 기존 렌더러로 20px에 표시한다. 아이콘·활성 슬라이더·토글에 화면의 모드 강조색을 사용한다. 제목과 항목·정상값은 기본색, 예시·자동 계산·도움말·화살표는 보조 회색이다. |
| 수치의 상태 | 오른쪽 수치와 슬라이더 중앙에 공통 `data-numeric-value`를 적용한다. 현재 저장값과 같은 값은 `confirmed` 흰색, 다른 값은 `modified` 노란색이다. 원복·저장 확정·저장 실패와 결과 확인 중 상태를 각각 검증했다. 단위는 공통 값 표시와 같이 보조색이다. |
| 카드 초기화 | 분석·웨이트·유산소 카드에서 상시 표시한다. 조회는 저장된 수치, 편집은 현재 초안을 기본값에 대조한다. 같으면 회색 비활성이고 다르면 흰색으로 조작 가능하다. 조회에서 누르면 해당 카드만 바뀐 초안을 연다. 이미 열린 슬라이더와 다른 카드의 초안은 유지한다. 기존 일괄 저장과 하단 전체 복원을 사용한다. |
| 유산소 예시와 슬라이더 중앙 | 시간·속도 반올림 후 거리 파생을 유지한다. 실제 루틴 목표의 `cardioMotionValue`를 재사용해 45% 시간·85% 속도에서 14분·6.8km/h·1.6km를 표시한다. 공통 목표 포맷은 정밀도 일관성을 위해 정수에도 `.0`을 붙일 수 있다. R01의 예시에서는 그 접미사만 제거했다. 중앙의 3열 정렬과 공통 수치 색으로 현재 선택값을 고정 표시한다. |
| 도움말 | 기존 `Help`의 컨테이너 정렬 옵션을 사용한다. 해당 카드의 양쪽 내부 여백 사이를 사용하며 닫기·외관을 재사용한다. 웨이트 도움말은 중량과 세트·반복 부분을 나눈다. 공통의 기본 팝오버 폭은 유지한다. |

승인된 카드 순서·고정 푸터·미저장 및 충돌 보호, 기존 일반 모드 복귀 버튼과 홈/디로딩 진입 상세 분석 UI를 유지했다. 새로운 완료 카드는 보류했다. 서버 코드·API 계약·V74 스키마·계산은 Phase B/C의 결과를 재사용한다. [설정 코드](../../../src/features/deload/DeloadAnalysisSettings.tsx) · [설정 스타일](../../../src/features/deload/DeloadAnalysisSettings.module.css) · [공통 버튼·도움말](../../../src/components/ui.tsx) · [유산소 포맷](../../../src/features/workout-online/cardio-measurement.ts)

## 검증 및 배포

| 결과 | 실행 범위와 소요 시간 |
|---|---|
| PASS | PWA FAST 723/723, 26.6초. 변경 파일 ESLint와 TypeScript 검사 통과. |
| PASS | 공통 Preview Chromium 2/2, 7.1초. 일반·디로딩 아이콘 토큰, 상단 13px·600, 초기화 버튼의 48px 조작·30px 표면, 조회에서 초기화, 원복·실패·저장·충돌, 우측과 중앙의 수치 색상, 45% 시간의 거리 1.6km, 320·393·1280px 카드 내 도움말과 기존 홈 게이지를 확인했다. 첫 실행의 Mint Sage 기대값을 실제 기존 토큰 `#78B89A`에 맞춰 재검증했다. |
| PASS | 합성 인증과 실제 앱 셸의 Chromium 2/2, 64.1초. 수치 일괄 PUT, 설정 복귀·저장값 재진입, 기존 디로딩 시작 상세의 분석과 화면 전환을 검증했다. |
| PASS | 공통 4175의 v0.8.3 배포 Preview Chromium 1/1, 2.5초. 같은 설정 시나리오에서 실제 제품 API와 인증 호출이 없음을 확인했다. |
| PASS | 프로덕션 빌드 20.9초. 로컬 v0.8.3 릴리스 `c1a081b49b6b791b34463d3b`의 HTML·실행 JS·Service Worker·릴리스 정보와 정적 자산 해시 34개를 검증했다. 기존 PostCSS 및 번들 크기 경고가 출력됐다. |

WORK 07의 영향 범위 검증을 적용했다. Phase B의 서버 계산·저장 통합과 Phase C의 실제 인증 API 저장·재조회·정상 로그아웃 결과를 같은 계약의 근거로 재사용한다. 서버 전체 회귀와 PostgreSQL 전체 검증은 실행 범위에서 제외했다. iPhone Safari와 설치형 PWA의 실기기 터치는 사용자 검수 대기다. [Phase B](WORK09-PHASE-B-DELOAD-SETTINGS.md) · [Phase C](WORK09-PHASE-C-DELOAD-SETTINGS-UI.md)

- 공통 PC·LAN에 v0.8.2 → **v0.8.3**을 적용했다. 공개 Smoke에서 Spring Health UP과 서버 최신 v0.8.3·최소 v0.4.1을 확인했다. 공통 실행 JS·HTML·worker·`release.json`의 릴리스는 `5deb7f137732416d332e1889`다. 두 출처에서 현재 정적 파일 34개와 기존 v0.8.2 JS/CSS 2개의 해시가 일치했다.
- v0.8.2·v0.4.1은 선택 업데이트 범위다. v0.4.0은 기존 최소 지원 기준 미만으로 반환했다. 기존 PostgreSQL 18.6 클러스터·V74 이력과 운동 데이터, 디로딩 설정, 로그인 세션을 포함한 52개 테이블의 배포 전후 지문이 일치했다.
- 실제 앱은 **설정 → 디로딩 설정**에서 연다. [PC 4175](http://127.0.0.1:4175/) · [iPhone LAN HTTPS 4176](https://192.168.0.3:4176/)
- 공통 Preview에서 **디로딩 설정**으로 들어가면 같은 제품 컴포넌트를 합성 상태로 확인할 수 있다. [일반 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings) · [디로딩 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings&deloadSettings=active)

## 변경 파일과 Git

디로딩 설정 컴포넌트·CSS, 컨테이너 정렬 도움말 CSS, 공통 Preview 집중 검사, 버전·릴리스 노트, [Visual Theme](../../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work09-r01-deload-settings-visual), [Decision Log](../../product/Overload_UI_Decision_Log_v0.9.md#work09-deload-settings-decision), [UI/UX](../../product/ui-ux.md#work09-deload-settings-ux)와 Frontend 현황을 갱신했다. PWA `main` `98f1942`의 기존 Phase A/B/C 작업 트리 위에 적용했다. 서버 `main` `592a8fc`는 시작 시점의 Phase B 수정과 신규 파일을 유지한다. 양쪽 Stage·Commit·Push와 Git 이력 변경은 수행하지 않았다.
