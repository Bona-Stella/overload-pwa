# OVERLOAD WORK 15 Phase D · 사용자 검수 피드백 반영

**2026-12-15 KST · v0.9.9 배포 완료 · 실제 Google CONTACT 및 iPhone 검수 대기**

## 변경 사항

| 항목 | 적용 내용 |
| --- | --- |
| UI-01 · Google 대표 이메일 확인 | **Google로 등록 이메일 확인**을 누르면 기존 신원과 세션으로 새 CSRF를 준비한 뒤 브라우저가 기존 CONTACT 경로에 POST한다. 중간 안내와 계속·취소 버튼을 제거하고 준비·이동 중에는 연속 입력을 막는다. Google 복귀와 후보 재조회, 후보 확인 이후의 이메일 OTP·등록 취소를 유지했다. |
| UI-02 · 루틴 생성 후 일정 배정 | 루틴 탭 상단 안내 카드를 제거했다. 루틴 생성 성공 후 목록이 다시 보일 때 공통 성공 확인 모달을 한 번 표시한다. 실제 루틴 이름과 저장 당시 조회 중인 일정 이름을 표시한다. **나중에**는 모달을 닫는다. **배정하기**는 모달이 닫힌 뒤 동일 일정 ID의 기존 편집기를 열고 새 루틴 후보를 강조한다. 요일은 사용자가 직접 배정한다. 조회 중인 일정을 확인할 수 없는 경우 기존 루틴 생성 완료 알림을 사용한다. |

| 변경 파일 | 범위 |
| --- | --- |
| [AccountSettings](../../../src/features/auth/AccountSettings.tsx), [AuthController](../../../src/features/auth/controller.ts), [계정 상태](../../../src/features/auth/account.ts) | CONTACT 한 번 시작 및 준비 상태 정리 |
| [WorkoutWorkspace](../../../src/features/workout-online/WorkoutWorkspace.tsx), [PresetControls](../../../src/features/workout-online/PresetControls.tsx), [프리셋 스타일](../../../src/features/workout-online/Presets.module.css), [ActionDialog](../../../src/components/common-ui/ActionDialog.tsx) | 기존 카드 교체, 공통 모달 종료 이후 전환 |
| [계정 검사](../../../tests/account.test.mjs), [인증 UI 검사](../../../tests/auth-ui.test.mjs), [루틴 브라우저 검사](../../../tests/preset-review.test.mjs), [루틴 검수 fixture](../../../tests/fixtures/review/RoutinePreview.tsx), [계정 검수 fixture](../../../tests/fixtures/review/Front18Account.tsx) | CONTACT 중복·오류·후보, 루틴 모달 회귀 |
| [버전](../../../package.json), [잠금 파일](../../../package-lock.json), [업데이트 내역](../../../src/pwa/release-notes.ts), [제품 결정](../../product/Overload_UI_Decision_Log_v0.9.md#work15-phase-d), [UI 조작](../../product/ui-ux.md), [인증 연동](../authentication.md), [Frontend 현황](../frontend.md#현황-갱신) | v0.9.9와 현행 정책 반영 |

## 집중 검증

- **통과 · 인증 64건.** CONTACT 최초 요청과 중복 차단, 준비 실패 후 다시 시도, 반환 경로, 마스킹된 후보, 기존 후보 등록·취소 계약을 검사했다.
- **통과 · CONTACT Chromium.** v0.9.9 제품 자산과 루프백 공급자 대역에서 빠르게 두 번 제출해도 한 번의 브라우저 POST만 발생했다. 실패 복귀 뒤 같은 버튼으로 재시도해 마스킹된 후보를 확인했다. OTP 발급은 0건이었다.
- **통과 · 루틴 Chromium.** 일반 목록으로 돌아온 상태에서 공통 성공 모달을 확인했다. **나중에**로 모달만 닫았고 **배정하기**로 두 번째 비활성 일정의 ID를 열었다. 새 루틴 후보가 강조되었고 월요일 값은 그대로 미배정이었다. 목록으로 다시 돌아와도 모달이 재표시되지 않았다. 공통 모달 시각 규격은 320·375·393·430·1280 CSS px에서 검사했다.
- **통과 · 제품 타입 검사 및 변경 파일 ESLint.** 전체 테스트 대신 두 작업 흐름에 필요한 검사를 실행했다.

## 배포 및 환경

공통 검수 v0.9.9 산출물 한 세트를 세 주소에 제공한다. HTML, 진입 JS `index-BF1PXHZp.js`, CSS `index-BX1zo0ZQ.css`, Service Worker, 공개 `release.json`에서 릴리스 `cd1e24b89fef175039e7da5c`와 버전이 일치했다. 이전 v0.9.8 진입 JS·CSS도 전환 기간 동안 제공된다.

| 접속 주소 | 실제 응답 확인 |
| --- | --- |
| [Google 실연동 localhost:3000](http://localhost:3000/) | Spring Health UP, 최신 **v0.9.9** / 최소 **v0.4.1**, 정적 자산 SHA-256 **34/34** 일치. 격리 Chromium에서 첫 실행, 일반 새로고침, 동일 프로필 재실행과 최신 제어 Worker를 확인했다. |
| [PC 공통 검수 4175](http://127.0.0.1:4175/) | Spring Health UP, 최신 **v0.9.9** / 최소 **v0.4.1**, 정적 자산 SHA-256 **34/34** 일치. |
| [iPhone 공통 검수 LAN HTTPS 4176](https://192.168.0.3:4176/) | 기존 검수 CA로 HTTPS를 검증했다. Spring Health UP, 최신 **v0.9.9** / 최소 **v0.4.1**, 정적 자산 SHA-256 **34/34** 일치. |

공통 검수는 기존 개발자 DB와 TLS 리스너를 사용한다. Google 검수는 Spring 8080의 기존 클라이언트와 리디렉션 URI로 Google 인증 시작 302를 확인했고, 외부 리디렉션을 따라가지 않았다. 격리 DB 컨테이너와 볼륨을 재사용했으며 내부 루프백 매핑 포트만 `2623 → 13122`로 바뀌었다. Flyway V75, 카탈로그 6판, 표준 운동 136종, 제조사 41개를 확인했다. 전환 전후 Google 검수의 사용자·신원·루틴·운동 세션 행 수가 각각 1건으로 일치했다. Google 최근 재인증은 비활성 상태이며, 합성 이메일 발급 요청은 `503 OTP_UNAVAILABLE`이었다. 실제 Resend 호출과 이메일 발송은 없었다. Backend 소스·API·스키마 변경, 브라우저 저장소 초기화, Git 스테이지·커밋·푸시는 수행하지 않았다.

기존 v0.9.8 창에서는 **설정 → 앱 버전 → 버전 확인**에서 v0.9.9 선택 업데이트를 적용한다. 실제 Google CONTACT 공급자 복귀와 iPhone Safari·홈 화면 앱 조작은 사용자 검수에 남아 있다. 검수 서버는 실행 상태로 유지한다.

## localhost 기존 Edge 프로필의 선택 업데이트 실패

**2026-12-15 01:25:05 KST 사용자 보고.** 기존 Edge `localhost:3000` 브라우저에서 v0.9.8 `f6b153256e043427b3833829`의 **업데이트 다시 시도**로 같은 오류를 재현했다. DevTools에는 기존 Worker 활성과 v0.9.9 Worker 대기가 함께 표시됐다. 운동 IndexedDB `overload.workout.v1`의 버전은 3이었다.

잡힌 예외의 호출 스택은 v0.9.8의 `hasProtectedUpdateData → checkSafety → applyUpdate`를 가리켰다. 전체 로컬 운동 사본의 형식과 종료 기록의 로컬 쓰기 상태를 검사하는 위치에서 `LocalStoreError`가 발생했다.

별도 Chromium 프로필에는 동일한 배포 v0.9.8 자산을 먼저 설치하고 같은 출처에서 v0.9.9로 바꿨다. 앱 내 선택 업데이트로 v0.9.9 문서 및 현재 Worker 제어·활성화까지 통과했다. 기존 Edge의 인증, IndexedDB와 캐시를 초기화하지 않았고 검수 서버의 자산·버전을 바꾸지 않았다.

### 기존 Edge 프로필 복구

대상 프로필의 브라우저 디버거에서 읽기 전용으로 확인한 결과, 구형 운동 사본 한 건이 현재 형식 검사에 걸렸다. 로컬 사본에는 `FINISHED` 종료 승인과 일치하는 로컬·서버 리비전이 남아 있었다. 미전송 START, 스냅샷, 정정, 종료 기록 쓰기, 입력 초안 및 실행 중인 타이머는 없었다. 단일 구형 `rest` 필드가 있었고, 메모리 사본에서 해당 필드만 제외해도 현재 검증은 실패했다. 식별자를 가린 대조 결과 현재 Google 격리 DB에 있는 완료 운동은 다른 건이었다. 따라서 구형 사본은 그대로 보존했다.

`localhost:3000` 탭 한 개를 잠시 빈 페이지로 이동한 뒤 같은 주소로 돌아왔다. 브라우저의 정상 Service Worker 수명 주기에 따라 대기 중이던 워커가 활성화됐다. 같은 Edge 프로필에서 앱 설정의 **v0.9.9**, 릴리스 `cd1e24b89fef175039e7da5c` 캐시, 로그인 유지, 일반 새로고침 후 버전 유지를 확인했다. 브라우저 IndexedDB에는 기존 운동 사본 한 건이 남아 있다. 앱과 DB의 코드를 바꾸거나 사이트 데이터를 초기화하지 않았다. 이후 릴리스의 앱 내 업데이트에서도 같은 구형 사본이 형식 검사에 걸릴 수 있다.
