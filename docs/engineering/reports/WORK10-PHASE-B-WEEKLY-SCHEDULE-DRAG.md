# WORK 10 Phase B · 주간 일정 드래그와 1:1 교환

2026-12-14 · **구현·격리 검증·공통 검수 배포 완료 / 사용자 시각·실기기 검수 대기**

## 구현 범위

| 구분 | 교환 의미 | 저장 |
| --- | --- | --- |
| 일반 | 루틴 탭에서 보고 있는 프리셋의 현재 월~일 슬롯 두 개를 교환한다. 프리셋을 사용하는 이후 주에도 반복 적용한다. 비활성 프리셋 교환은 해당 프리셋만 바꾸고 순환과 현재 적용값을 유지한다. | 기존 `PUT /api/v1/weekly-schedule/presets/{id}/assignments`에 전체 요일 배열, 기존 세대·상태·프리셋 버전과 `swapWeekStart`를 보낸다. 서버가 현재 주의 월요일과 기존 배정의 1:1 교환 여부를 검증한다. 활성 프리셋의 변경은 새 적용 이력 한 건으로 기록한다. |
| 디로딩 | 실제 날짜 기준의 두 슬롯을 교환한다. 최초 7일과 기존 8~10일차의 연장 3일은 서로 다른 화면 구간이다. 연장 구간의 빈 표시 칸은 날짜가 없으므로 대상에서 제외한다. | 기존 `PUT /api/v1/deload-periods/{period}/schedule`에 두 날짜의 루틴 ID 또는 휴식 `null`, 기존 세대·버전·요청 ID와 `swap: true`를 보낸다. 서버는 활성 기간의 현재 구간과 두 값의 교차 일치를 검증한다. |

두 모드는 중간 날짜를 유지한다. 과거 날짜와 완료 기록이 있는 날짜는 교환 가능하다. 서버 ACTIVE 세션의 존재만으로 루틴 탭 교환을 막지 않는다. 현 기기의 미확인 START·미전송 운동 원본·정정 쓰기 및 다른 일정 쓰기 경합은 기존 계정·세대 보호로 제한한다. 디로딩 중 일반 조회 모드에는 쓰기 보호를 적용한다. WORK 09 감량률과 기간 만료·복귀·자동 순환 정책은 기존 경로를 사용한다. [Phase A 조사](WORK10-PHASE-A-WEEKLY-SCHEDULE-DRAG-AUDIT.md) · [일반 PUT 계약](../../../../overload-server/docs/api/weekly-schedule.md#api-계약) · [디로딩 PUT 계약](../../../../overload-server/docs/api/deload-periods.md#디로딩-루틴과-일정-관리--g5-2)

## Frontend 변경

- [주간 그리드](../../../src/components/common-ui/WeekDateGrid.tsx), [일정 교환 훅](../../../src/components/common-ui/useWeekSwap.ts), [그리드 스타일](../../../src/components/common-ui/WeekDateGrid.module.css), [루틴 카드](../../../src/features/workout-online/RoutineCards.tsx)에 선택적 교환 동작을 연결했다. 그리드의 기존 날짜 키와 가로/세로 보기를 사용한다. 날짜 영역을 400ms 누르면 기존 테마의 테두리·그림자와 함께 카드가 들리고 포인터를 따라간다. 대상 칸을 강조하고 드롭 후 정착 효과를 표시한다. 시스템의 모션 감소 설정을 적용한다.
- [일반 루틴 연결](../../../src/features/workout-online/WorkoutWorkspace.tsx), [요일 교환](../../../src/features/workout-online/preset-schedule.ts), [일반 쓰기 상태](../../../src/features/workout-online/useTrainingSchedule.ts), [일반 API 클라이언트](../../../src/features/statistics/weekly-schedule.ts)는 대상 프리셋과 데이터 버전, 적용 시간대를 보존한다. [디로딩 루틴 연결](../../../src/features/deload/DeloadPeriodPane.tsx), [디로딩 쓰기 상태](../../../src/features/deload/useDeloadControls.ts), [디로딩 API 클라이언트](../../../src/features/deload/api.ts)는 실제 날짜와 기간 시간대로 요청을 만든다.
- 짧은 탭은 기존 날짜 필터를 유지한다. `일정 교환` 버튼과 두 날짜 선택의 키보드·단일 탭 대안은 같은 저장 경로를 쓴다. Escape, 영역 밖 드롭, 같은 자리, 포인터 취소와 멀티터치에서 요청 없이 되돌아간다. 터치 이동은 홀드가 성립한 뒤에만 기본 동작을 취소한다. 빠른 세로 스크롤은 브라우저에 맡기며 그리드 전체의 `touch-action`을 막지 않는다. 홈·통계·디로딩 편성의 날짜 그리드는 교환을 제공하지 않는다.
- 드래그 자체는 표시만 바꾼다. 저장 중에는 확인된 두 기존 슬롯을 보여주고 중복 조작을 제한한다. 성공 응답으로 두 슬롯을 함께 표시한다. 실패와 응답 유실은 최신 조회로 확인하고 교환을 자동 재전송하지 않는다. 온라인 전환 뒤에도 오프라인 편집 요청을 보내는 큐를 추가하지 않았다.

## Backend 및 데이터 보존

- 일반 프리셋 변경은 [요청 파서](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WeeklyScheduleRequests.java), [DTO](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WeeklySchedule.java), [프리셋 서비스](../../../../overload-server/src/main/java/com/overload/overload_server/routine/WeeklyScheduleService.java), [적용 이력](../../../../overload-server/src/main/java/com/overload/overload_server/routine/AppliedWeeklySchedule.java), [오류](../../../../overload-server/src/main/java/com/overload/overload_server/routine/RoutineFailure.java)에 반영했다. 기존 사용자 잠금 아래 교환을 직렬화한다. 날짜와 기존 START·최초 MISS·세션 스냅샷 및 수행 행의 참조는 유지한다. 기존 수동 편집의 ACTIVE 보호와 순환·전환 경로를 유지한다.
- 디로딩 변경은 [요청 파서](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodRequests.java)와 [일정 서비스](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadTemporaryPlans.java)를 사용한다. 점유했던 달력 행을 논리 종료하고 상대 날짜에 새 행을 만든다. 저장 목표·종목 순서·자동 편성 출처를 복사하며 감량을 다시 계산하지 않는다. 기존 세션은 원래 ID와 그 배정의 원본을 계속 참조한다. 교환 경로는 무수행 회차 정리나 세션 갱신을 호출하지 않는다. 기존 수동 편집의 날짜·수행 검증은 그대로 적용된다.
- [V75](../../../../overload-server/src/main/resources/db/migration/V75__preserve_started_deload_origins_during_swaps.sql)는 V71 트리거가 일률적으로 막던 시작 배정의 최초 논리 종료를 허용한다. 함수 정의만 갱신한다. 기존 데이터·테이블 구조와 이전 Migration 체크섬은 유지한다. [디로딩 통계 조회](../../../../overload-server/src/main/java/com/overload/overload_server/statistics/PlanningRepository.java)는 시작한 날짜의 원본 배정을 우선 조회하므로, 그 칸이 휴식으로 바뀌어도 수행·달성 기준이 유지된다. PWA 디로딩 홈도 해당 날짜의 기존 완료 표식을 유지한다. [스키마](../../../../overload-server/docs/database/schema.md#v75-디로딩-교환과-시작-원본-보존)

## 검증 결과

| 상태 | 실행 범위와 확인 결과 |
| --- | --- |
| PASS | `node --test --test-name-pattern='WORK 10 schedule swaps\|Q-02 F-58' tests/routine-ui.test.mjs` 2건, 동일 파일의 `routine UI preserves individual edits` 이름 필터로 기존 루틴 편집·일정 조회/저장 회귀 1건. 마우스와 합성 터치 드롭, 놓기 전 PUT 0건, ACK 전 기존 슬롯 유지, 영역 밖·포인터 취소, 빠른 터치 스크롤, 저장 응답 유실 후 GET, 다른 기기 버전 충돌 후 최신값, 비활성 프리셋 격리, 오프라인 차단, 과거·수행일과 휴식일 교환, 기존 날짜 선택을 확인했다. [Chromium 검사](../../../tests/routine-ui.test.mjs) · [격리 fixture](../../../tests/fixtures/routine-list-ui.jsx) |
| PASS | `node --test tests/deload-frontend.test.mjs tests/statistics.test.mjs` 40건. 기존 일정 편집기, 날짜 유틸리티, 디로딩과 통계 응답 계약을 확인했다. |
| PASS | `npm run build` 및 `npm run lint`. TypeScript, 프로덕션 빌드, 정적 분석을 통과했다. 빌드에서 PostCSS의 `from` 및 500 kB 이상 청크 경고가 출력됐다. |
| PASS | JDK 25와 Gradle의 범위 지정 `test` 8건, Testcontainers PostgreSQL 18.6의 범위 지정 `integrationTest` 고유 15건. 일반 과거 요일·완료 기록과 신규 적용 이력, 양방향 START 경합, 디로딩 ACTIVE·완료·과거일, START 경쟁, 2슬롯 교환과 휴식, 고정 요청 재확인, 오래된 revision·다른 기간·범위 위반, 두 번째 INSERT 실패 시 전체 롤백을 검증했다. 빈 DB의 V75 적용, 기존 V2/V9 이행과 체크섬 보존, 격리 카탈로그 부팅 및 공개 체험 기준 데이터 적용도 확인했다. [일반 통합 검사](../../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/WorkoutSessionIntegrationTests.java) · [디로딩 통합 검사](../../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadSessionIntegrationTests.java) · [Migration 검사](../../../../overload-server/src/test/java/com/overload/overload_server/database/PostgresMigrationTests.java) |
| PASS | 격리 DB의 운동 세션과 실제 수행 행을 교환 전후 직렬화 값으로 비교해 동일함을 확인했다. 기존 디로딩 배정의 날짜·현재/최초 목표와 세션 상세의 최초 계획, 동일 날짜의 디로딩 Overview 계획 및 달성 표시도 비교했다. 트리거가 보존된 배정 목표의 수정을 계속 거절하는지 확인했다. |
| UNVERIFIED | Android Chrome, iPhone Safari와 설치형 PWA 실기기, 스크린리더 실사용 및 최종 시각 승인. Chromium의 합성 터치 결과는 실기기 검증을 대신하지 않는다. 전체 회귀는 이번 집중 검증 범위에서 제외했다. |

## 배포와 인수인계

구현 검증 당시 앱 버전은 **0.9.2**였고 로컬 릴리스 ID는 `3290c912940d6bb6f1f2de78`였다. 이후 사용자의 요청으로 기존 공통 검수 서버를 교체했다.

- 공통 검수 앱은 **v0.9.2 → v0.9.3**, 같은 PostgreSQL 18.6 전용 볼륨은 **V74 → V75**로 올렸다. 기존 PC 4175와 신뢰 CA를 사용하는 LAN HTTPS 4176에서 Spring Health `UP`, 최신 **v0.9.3**, 최소 지원 **v0.4.1**, HTML·Worker·JS/CSS·`release.json`의 일치를 공개 Smoke로 확인했다. 적용 릴리스는 `85599acd77f93e9300cfc568`이다. 기존 수동 쓰기와 로컬 운동 데이터가 호환되어 선택 업데이트이며 로컬 초기화가 필요 없다. [PC 검수](http://127.0.0.1:4175/) · [LAN HTTPS 검수](https://192.168.0.3:4176/)
- 활성 운동 0건을 확인하고 V74 백업을 로컬 비공개 경로 `.local-backups/common-review/work10-v093/v74-review.dump`에 저장했다. 별도 네트워크 격리 PostgreSQL에서 복원을 확인하고 V75 적용을 재현했다. 실제 전용 DB의 계정, 로그인 기기, 루틴, 배정, 세션 91건, 실제 세트 1,260건 등을 포함한 14개 테이블의 배포 전후 지문이 일치했다. 공개 Smoke와 읽기 전용 DB 검증을 수행했으며 이 배포 검증에서 기존 계정에 로그인하거나 운동 기록을 수정하지 않았다.
- PC 브라우저에서 검수 앱을 열었다. **검토 계정으로 로그인 → 루틴 → 주간 일정**에서 날짜를 길게 누르거나 **일정 교환**으로 두 날짜를 선택한다. 설치형 앱에 이전 버전이 보이면 **설정 → 버전 확인**에서 업데이트를 적용한다. 사용자 시각 승인과 실제 휴대폰 터치 검증은 대기 상태다.

신규 외부 라이브러리, 사용자용 별도 Preview, Git stage·commit·push 없이 구현했다. 기존 Phase A 보고서는 보존했다. 시작 기준은 PWA `1170fbb`, Backend `36eecb0`이다.
