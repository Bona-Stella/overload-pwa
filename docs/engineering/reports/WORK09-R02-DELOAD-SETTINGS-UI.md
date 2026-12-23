# WORK 09-R02 · 디로딩 설정 UI 디테일 개선

2026-12-13 KST · v0.8.4 사용자 검수

## 반영 내역

| 사용자 피드백 | 반영 |
|---|---|
| 설정 메인과 카드 헤더 통일 | 설정 메인의 `itemLayout`, `iconBox`, `text` 스타일을 공유한다. 상자는 36×36px, 모서리는 10px, 배경은 `--surface-input`, 내부 아이콘은 18×18px이다. 기존 마스크·SVG·선 굵기를 사용하고 `--accent-icon`을 공통 테마에서 받는다. 제목 블록까지 12px를 두고 아이콘과 초기화를 블록 가운데에 맞춘다. |
| 카드 설명과 도움말 | 제목 14px·500, 설명 12px·400·줄 높이 1.4다. 공통 44px 도움말 버튼을 제목 옆에 두고 말풍선은 카드 안쪽 너비를 쓴다. 디로딩 기간에는 제목·설명·도움말을 표시한다. |
| 오른쪽 수치 가독성 | 일곱 항목의 숫자에 공통 제목 크기 18px·600과 `tabular-nums`를 적용한다. 12px·400 단위는 숫자의 기준선에 맞추고 오른쪽 끝을 기준으로 정렬한다. |
| 포인터 조작 | 가로 드래그 중 채움과 손잡이가 같은 좌표를 즉시 따라간다. 초안·수치·계산 예시는 기존 단계 단위로 갱신한다. 손을 떼거나 드래그가 취소되면 마지막 단계 위치를 표시한다. 막대 선택과 카드·전체 초기화는 채움과 손잡이를 120ms `ease`로 이동한다. |
| 펼침·접힘 및 접근성 | 높이와 화살표는 190ms `ease`를 사용하고 펼친 입력은 최대 하나다. 접힌 영역은 `inert`와 비활성 범위 입력으로 조작과 포커스를 차단한다. 실제 `input[type=range]`는 키보드와 접근성 값을 맡는다. 포인터 캡처 및 취소를 처리하고 세로 스크롤과 확대 제스처를 허용한다. 시스템 동작 줄이기에서는 전환을 생략한다. |

| 카드 | 설명 | 기존 아이콘 |
|---|---|---|
| 디로딩 분석 | 추천 분석 및 권장 주수 설정 | 초승달 |
| 웨이트 운동 | 중량·세트·반복 적용 기준 | 웨이트 세트 요약 |
| 유산소 운동 | 시간·속도·거리 적용 기준 | 유산소 시간 요약 발자국 |
| 디로딩 기간 | 권장 및 최대 진행 기간 | 달력 |

확정값은 흰색, 저장 전 변경값은 노란색, 단위·설명·예시는 보조 회색을 유지했다. 카드 초기화의 기본값 비교, 일괄 저장, 다른 카드의 초안 보존, 실패·충돌·응답 유실 복구를 기존 방식으로 처리한다. 조정 중에는 초안만 갱신한다. 하단의 기존 조건부 일반 모드 복귀를 사용한다.

동작은 [설정 화면](../../../src/features/deload/DeloadAnalysisSettings.tsx)과 범위 입력 (`../../../src/features/deload/DeloadPolicyRange.tsx`, 당시 파일·Git 이력), 시각 규격은 [설정 CSS](../../../src/features/deload/DeloadAnalysisSettings.module.css) 및 [설정 메인 스타일](../../../src/features/settings/SettingsMain.module.css)에 있다. [Preview Chromium 검사](../../../tests/common-ui-preview.test.mjs)는 제품 컴포넌트를 사용한다.

## 검증 및 배포

| 검사 | 결과 | 소요 |
|---|---|---:|
| PWA FAST 전체 | 723건 통과 | 19.33초 |
| Chromium 집중 Preview | 2건 통과. 설정과 홈 게이지. 320·393·1280px 헤더·도움말·수치, 일반·디로딩 테마, 조회·편집·저장·취소 및 오류 시나리오 | 6.79초 |
| Chromium 범위 입력 | 위 설정 검사에 포함. 터치·마우스 막대 선택, 양방향 드래그·취소, 채움 끝과 손잡이 중심, 빠른 연속 조작, 값·예시, 세로 스크롤, 카드·전체 복원 전환, 한 영역만 펼침, 접힌 포커스 차단, 키보드 최소/단계, 동작 줄이기 | 위에 포함 |
| Chromium 프로덕션 앱 | 2건 통과. 계정별 수치 저장 요청과 설정 복귀, 기존 디로딩 상세·이력 | 62.58초 |
| 실제 배포 PC Preview | 1건 통과. 동일 제품 컴포넌트로 Chromium 집중 검사 | 4.22초 |
| 정적 검사·프로덕션 빌드 | 변경 파일 ESLint, `git diff --check`, TypeScript 및 Vite 빌드 통과. Vite는 PostCSS 입력 경로와 번들 크기 경고를 출력했다. | ESLint 5.99초 · 빌드 15.00초 |
| PC·LAN 공개 자산과 버전 | 두 출처에서 Spring Health UP. 현재 자산 34개와 이전 실행 JS/CSS 2개의 해시, 앱 메타·worker·릴리스 및 선택 업데이트 확인 | 자산·버전 대조 1.64초 |

Backend 계산, PostgreSQL 사용자별 저장 및 API 종단 간 검증은 [Phase B](WORK09-PHASE-B-DELOAD-SETTINGS.md), [Phase C](WORK09-PHASE-C-DELOAD-SETTINGS-UI.md), [R01](WORK09-R01-DELOAD-SETTINGS-UI.md) 결과를 재사용했다. 이번 diff는 PWA 설정 화면·공유 스타일·집중 테스트·버전·문서에 한정한다.

v0.8.3에서 **v0.8.4**로 적용했다. 로컬 프로덕션 릴리스는 `69aac5715a4578c8de0d085a`다. PC와 LAN의 실행 번들·HTML·Service Worker·`release.json`은 v0.8.4이며 공통 배포 릴리스는 `84bef6acfd1239dcab3f2fda`다. 서버 최신 지원은 v0.8.4, 최소 지원은 v0.4.1이다. 공개 버전 응답은 v0.8.3과 v0.4.1을 허용하고 v0.4.0에는 필수 업데이트를 반환했다. 검수본은 선택 업데이트이며 로컬 데이터 초기화 없이 적용할 수 있다.

기존 V74 볼륨을 재사용했다. 공개 Smoke는 인증 없이 실행했고, 공개 응답에 세션 쿠키가 없음을 확인했다. 배포 전후 PostgreSQL 클러스터 식별자, Flyway 74개 기록 및 사용자 데이터·인증 세션을 포함한 52개 테이블 지문이 일치했다.

실제 iPhone Safari 및 설치형 PWA의 물리 터치, 세로 스크롤, 업데이트 적용은 실기기 검수 대상으로 남아 있다. [PC 앱](http://127.0.0.1:4175/) · [iPhone 앱](https://192.168.0.3:4176/) · [일반 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings) · [디로딩 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings&deloadSettings=active)

## Git 상태

PWA `main`의 HEAD는 `98f1942`이고 기존 WORK 09 작업에 이어 R02를 작업 트리에 반영했다. Backend `main`의 HEAD는 `592a8fc`이며 `origin/main`보다 한 커밋 앞선 기존 상태다. Backend 작업 트리는 착수 시의 Phase B 상태와 일치한다. 양쪽 인덱스에는 스테이지된 변경이 없다.
