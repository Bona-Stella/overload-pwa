# WORK 09 최종 승인 및 마감

2026-12-13 KST · v0.9.0

## 사용자 승인과 제품 적용

사용자가 v0.8.6의 실제 iPhone 설치형 PWA에서 A/B/C/D를 비교하고 B안 자체 FLIP을 최종 선택했다. 애니메이션 완성도에는 일부 아쉬움이 남았으며, 현재 동작을 수용하고 추가 성능 최적화를 보류하기로 했다. Motion for React는 정식 채택하지 않았다. 이 승인은 v0.8.6 비교 결과에 근거한다.

실제 제품과 일반 COMMON-UI-PREVIEW는 같은 설정 컴포넌트의 B안을 실행한다. 전환 직전 시각 좌표를 읽고, 실제 배치를 반영한 뒤 카드 표면과 행을 190ms `ease`로 이동한다. 전환이 진행 중일 때 다시 누르면 그때의 시각 위치를 다음 전환의 시작점으로 사용한다. 행과 텍스트의 크기는 유지한다. 클리핑과 화살표에는 190ms, 막대 선택과 초기화에는 120ms가 적용되며 동작 줄이기를 따른다. [설정 화면](../../../src/features/deload/DeloadAnalysisSettings.tsx) · [설정 스타일](../../../src/features/deload/DeloadAnalysisSettings.module.css)

## 최종 기능 범위

- 계정별 분석 ON/OFF, 권장 유효 주수 4~12주, 중량 50~95%, 유산소 시간 25~75%·속도 50~95%를 사용한다. 권장 주수를 바꿔도 기존 분석 누적을 보존한다. 고정 세트 50%와 반복 보정, 자동 편성, 권장 7일·최대 10일, 편성 미리보기와 실제 생성 결과 보호는 기존 정책을 적용한다.
- 기존 네 카드와 공통 아이콘 상자, 제목·설명, 18px 숫자와 12px 단위를 적용한다. 모드별 강조색, 확정·미저장·보조 정보 색 구분과 실제 계산 예시를 사용한다. 항목명부터 모서리까지 편집 행을 한 버튼으로 조작하며, 열린 막대는 별도로 조작한다. 도움말, 카드 초기화, 전체 복원, 하단 일괄 저장 및 이탈·충돌 복구는 기존 화면 흐름을 따른다.
- 상세는 하단 내비게이션을 숨기고 편집 푸터를 표시한다. 설정 메인으로 가면 탭과 진입 초점을 복원한다. 기존 조건부 일반 모드 복귀를 사용한다. [최종 화면 계약](../../product/ui-ux.md#work09-deload-settings-ux) · [계산 및 적용 정책](../../product/Overload_Deloading_Design_Specification_v1.8.md#work09-deload-policy)

## 임시 검수 기능 정리

비교 선택 메뉴, TEST의 비교 진입점과 이력 경로, 비교용 Preview 옵션, A/C/D 방식, 합성 비교 데이터·저장, 터치 표시와 좌표·프레임 계측, 비교 전용 검사와 빌드 설정을 제거했다. 일반 Preview 기능은 실제 제품과 동일한 설정을 사용한다. 기존 비교 계측과 보고서는 이력으로 보존한다.

직접 개발 의존성 `motion`과 전이 의존성 `framer-motion`, `motion-dom`, `motion-utils`를 패키지·lockfile·설치 트리에서 제거했다. 이번 빌드의 정적 자산과 worker 목록에는 Motion 청크가 포함되지 않는다. 지원 버전의 기존 해시 자산은 전환 기간에 사용할 수 있다. [R04 비교와 의존성 이력](WORK09-R04-DELOAD-INTERACTION-COMPARISON.md)

비교 검사에서 실제 좌표 기반 행 터치, 전환 중 변환 좌표와 hit-testing, 마지막 프레임 안정성, 연속 조작 검증을 제품 회귀로 옮겼다. 기존 설정 회귀는 드래그, 카드별 초기화와 전체 복원, 저장·충돌·초안 보호, 도움말, 화면 폭, 동작 줄이기, 하단 탭 숨김·복원을 검사한다. [Preview 회귀](../../../tests/common-ui-preview.test.mjs) · [제품 저장 회귀](../../../tests/settings-reload.test.mjs)

## 검증과 배포

| 검사 | 결과 | 소요 |
|---|---|---:|
| `npm run test:fast` | 723건 통과 | 27.07초 |
| Chromium 집중 Preview | 제품 FLIP·행 전체 실제 터치, 설정 보호·복원, 홈 게이지 3건 통과 | 12.79초 |
| Chromium 프로덕션 셸 | 저장 요청 본문, 상세 하단 탭·푸터 및 상단과 브라우저 뒤로가기 이후 선택·포커스 복원 통과 | 6.94초 |
| 배포된 일반 Preview | 같은 디로딩 설정과 제품 FLIP 회귀 2건 통과 | 9.75초 |
| 정적 검사와 프로덕션 빌드 | 변경 범위 ESLint, `git diff --check`, TypeScript와 Vite 빌드 통과. Vite가 PostCSS 입력 경로·청크 크기 경고를 출력했다. | ESLint 17.22초 · 빌드 19.12초 |
| 공개 검수 Smoke 및 자산 | 두 출처에서 Spring Health UP, 인증 없는 공개 응답, 앱 버전·정적 자산·최소 지원 정책 확인 | 자산 대조 1.03초 |
| 실제 번들 선택 업데이트 | 격리 Chromium에서 v0.8.6 → v0.9.0 선택 업데이트 및 새 worker 적용 통과 | 9.10초 |

집중 검사에서 카드 표면이 첫 자식으로 들어간 구조에 맞춰 기존 헤더·도움말 검사의 대상을 조정했다. 실제 높이가 먼저 바뀌는 FLIP에 맞춰 트랙 클리핑 완료 후 터치 좌표를 검사했다. 전환 도중 동작 줄이기를 켜고 다시 조작할 때 기존 전환도 즉시 취소하는 경계를 확인했다.

WORK 07 영향도 검증을 적용했다. 서버 계산과 PostgreSQL 저장, 디로딩 API 종단 간 검증은 기존 결과를 사용했다. Backend 작업 트리와 API·DB·감량 계산 계약에는 변경이 없다. 이전 A/B/C/D 성능 비교는 R04 이력에 있다. [Phase A](WORK09-PHASE-A-DELOAD-SETTINGS-AUDIT.md) · [Phase B](WORK09-PHASE-B-DELOAD-SETTINGS.md) · [Phase C](WORK09-PHASE-C-DELOAD-SETTINGS-UI.md) · [R01](WORK09-R01-DELOAD-SETTINGS-UI.md) · [R02](WORK09-R02-DELOAD-SETTINGS-UI.md) · [R03](WORK09-R03-DELOAD-SETTINGS-MOTION.md) · [R04](WORK09-R04-DELOAD-INTERACTION-COMPARISON.md)

공통 검수 환경에 v0.8.6에서 **v0.9.0**으로 적용했다. 로컬 릴리스는 `860072f875f8f13d8736a54a`, PC·LAN 공통 릴리스는 `b2a7ed5cb87d86c00e6f52cd`다. 실행 JS·HTML·Service Worker·`release.json`과 서버 최신 지원은 v0.9.0이다. 두 출처에서 공통 worker의 정적 자산 34개를 확인했다. 이전 v0.8.6 진입 JS/CSS와 당시 비교 청크 두 개도 기존 앱 전환을 위해 해시가 같은 상태로 제공한다. 최소 지원 v0.4.1의 선택 업데이트이며 로컬 데이터 초기화 없이 적용할 수 있다.

같은 PostgreSQL V74 클러스터와 볼륨을 재사용했다. 배포 전후 Flyway 74개 이력과 사용자 데이터, 운동 기록, 루틴, 승인 중량, 디로딩 설정·누적 및 인증 세션을 포함한 52개 테이블 지문이 일치했다. 공통 공개 확인은 로그인 없이 진행했다.

v0.9.0 최종 번들의 실제 iPhone Safari 및 설치형 PWA 재검증은 수행하지 않았다. 승인에 사용한 실기기 비교본은 v0.8.6이다. 공통 검수 환경은 실행 중이다. [PC 앱](http://127.0.0.1:4175/) · [iPhone 앱](https://192.168.0.3:4176/) · [일반 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings)

## Git 및 작업 경계

PWA `main` HEAD는 `9ebcf8a`이고 원격보다 한 커밋 앞선 상태에서 마감 변경을 작업 트리에 반영했다. Backend `main` HEAD는 `298f751`이고 원격보다 두 커밋 앞선 상태다. Backend 작업 트리는 깨끗하며 양쪽 HEAD와 인덱스는 착수 시점과 일치한다. WORK 09를 최종 승인·완료로 마감했다. WORK 10은 별도 작업 범위다.

권장 커밋 메시지 `feat(deload): add customizable settings and refine slider interactions`
