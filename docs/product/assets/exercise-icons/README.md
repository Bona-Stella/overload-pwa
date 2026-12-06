# 운동 검색 아이콘 v0.9

[HTML 와이어프레임](../../Overload_UI_Baseline_Wireframe_v0.9.html)의 `v9Icons`에 내장된 원본 PNG를 바이트 변경 없이 추출했습니다.

- 가슴: `chest.png` / 등: `back.png` / 하체: `legs.png`
- 러닝: `running.png` / 걷기: `walking.png` / 사이클(자전거): `cycling.png`
- 설정 카탈로그 행에 추가 적용한 분류는 어깨(`shoulders.png`), 팔(`arms.png`), 코어(`core.png`)입니다. 유산소는 HTML과 동일한 `walking.png`를 재사용하며, 기타는 중립적인 `ETC`로 표시합니다.
- 원본: 128×128 PNG. 실제 UI에서는 32 CSS px로 표시하며 원본을 축소·재인코딩하지 않습니다.
- 원본 품질·투명도·중립 그레이 배경을 보존합니다. 파스텔 배경이나 임의의 방향 화살표를 추가하지 않습니다.
- 파일 크기·SHA-256·원본 키는 [manifest.json](manifest.json)에 기록했습니다.
- 색상·배경·표시 기준은 [Visual Theme Spec](../../Overload_UI_Visual_Theme_Spec_v0.9.md)을 따릅니다.

2026-11-13 일반 운동 API/UI 마감에서도 설정·루틴·세션 검색은 공통 `ExerciseSearch`와 위 원본32px 자산을 재사용한다. 표준 운동 이름/별칭·대분류/PRIMARY가 목록 메타데이터이며 제조사나 모델을 운동 아이콘/중복 표준 운동의 식별자로 사용하지 않는다. [현행 UI 결정](../../Overload_UI_Decision_Log_v0.9.md#1020--일반-운동-실제-api와-최종-검수--2026-11-13)

계단 오르기와 스텝밀은 사용자가 제공한 원본의 실루엣을 편집한 [stairs.png](stairs.png)를 공유한다. 기존 자산의 중립 회색·원형 알파 여백에 맞춘 128×128 PNG를 공통 ExerciseIcon에서 32 CSS px로 표시한다. 루틴·세션 유산소 선택, 설정 카탈로그 행 및 유산소 종류별 요약에 적용했다. [판본과 검증](../../../../../overload-server/docs/engineering/standard-exercise-handoff.md#catalog-source-phase-1-03-a)
