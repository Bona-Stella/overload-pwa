# OVERLOAD WORK 15 Phase C-R01 · 로그인 유지 및 제품 화면 진입 실패 조사

**2026-12-14 KST · CONFIRMED · 이전 Service Worker가 공급한 앱과 현재 서버 계약의 불일치**

현재 `localhost:3000` 서버는 최신 작업 트리의 Vite 모듈을 제공한다. 사용자 Edge 탭의 문서는 **2026-11-05에 등록된 Service Worker의 정적 캐시와 일치하는 이전 HTML·JS·CSS**를 실행 중이었다. 이전 앱은 운동 설정에서 `restLowSeconds`, `restMediumSeconds`, `restHighSeconds`를 요구한다. 현재 서버의 `rest[]`·`alerts` 응답이 HTTP 200이어도 이전 파서가 `RESPONSE_INVALID`로 거절하며, 사용자에게 보인 **새 운동을 만들지 말고** 문구로 연결된다. 역사 리비전의 실제 파서에 현재 계약 응답을 넣어 이 동작을 재현했다.

Google 공급자 인증 및 서버의 JDBC 로그인은 Phase C에서 확인했다. 이번 장애 화면에서도 이전 클라이언트는 인증된 셸에 들어갔으며, 읽기 전용 DB 확인에서 같은 검수 환경의 인증 세션과 기기 멤버십은 계속 유효했다. **사용자 탭에서 최신 제품 화면 진입 성공은 검증하지 않았다.** [Phase A](WORK15-PHASE-A-GOOGLE-AUTH-AUDIT.md) · [Phase B](WORK15-PHASE-B-GOOGLE-AUTH-LOCAL-REVIEW.md) · [Phase C](WORK15-PHASE-C-GOOGLE-AUTH-LIVE-VALIDATION.md)

## 1. 실제 실행 소스와 사용자 탭

| 구분 | 현재 확인한 내용 |
| --- | --- |
| 저장소 | PWA `cb170ab`, Backend `1ea8129`. 두 AGENTS.md의 해시가 같다. 작업 시작 시 기존 미추적 Phase A·B·C 보고서를 확인했다. |
| Google 검수 런타임 | Node PID `154940`의 WORK 15 전용 런처가 PWA 체크아웃을 Vite root로 사용한다. Java PID `149352`는 같은 런처의 자식이며 검수 디렉터리의 클래스패스로 Spring `local`을 실행한다. Phase B와 같은 프로세스·볼륨이다. |
| Vite 직접 응답 | `localhost:3000/`의 HTML은 `/@vite/client` 및 `/src/main.tsx`를 불러온다. 실행 모드는 개발이다. 루트와 `/?app-recovery=1`의 응답이 동일하며 현재 `/src/main.tsx`와 `/src/index.css`는 각각 JS와 CSS로 200이다. 현재 진입 트리는 `RenderBoundary → AuthProvider → AuthApp → WorkoutWorkspace/AppShell`이다. |
| 실행 옵션 | 루프백 3000 및 엄격한 포트, `envDir:false`, 별도 Vite 캐시, `index.html`만 의존성 최적화 진입점, 검수·로그 경로 감시 제외. 서버 프록시 대상은 루프백 8080이다. 개인 PWA 환경파일을 로딩하지 않으며 제품 코드가 개발 모드에서 Worker를 등록하지 않는다. |
| **사용자 Edge의 실제 문서** | 주소가 `http://localhost:3000/`인 문제 탭에서 새로고침 없이 오류 화면을 확인했다. DevTools Elements의 문서 제목은 **Overload — 나의 운동 기록**, 진입 JS는 `/assets/index-CvP3UCRg.js`, CSS는 `/assets/index-G3hJmHi9.css`였다. 현재 Vite에 해당 파일을 올바른 JS·CSS Accept로 직접 요청하면 둘 다 404다. |
| **실제 Service Worker와 Cache Storage** | 현재 탭을 클라이언트로 둔 `localhost:3000/sw.js`가 활성·실행 중이고, DevTools의 소스 수신 시각은 **2026-11-05 19:46:39 KST**다. `overload-static-shell-v1-e32952298dbbe3100a7e4332` 캐시에 위 JS·CSS가 모두 있다. 현재 Vite는 스크립트 요청에 `sw.js`를 404로 응답한다. HTML Accept의 탐색 응답은 SPA 폴백이며 Worker 바이트가 아니다. |
| 공통 4175 비교 | 공통의 제품 빌드 기준은 v0.9.8, 릴리스 `f6b153256e043427b3833829`, JS `/assets/index-DvGCyuN2.js`, CSS `/assets/index-ZGNZA3vZ.css`. `release.json`과 JS 형태의 Worker가 200이다. 재사용된 이전 정적 자산이 있더라도 실제 진입 HTML이 선택한 두 파일로 판정했다. |

브라우저의 이전 캐시가 직접 증거다. 작업 트리의 버전 번호만 비교해 결론을 내리지 않았다. 수신 시각에 해당하는 역사 리비전 `ad8d664`의 title·문구·정적 Worker는 관찰과 일치한다. 관찰한 자산의 빌드 원본 전체를 복원하여 바이트를 다시 대조하지는 않았으므로 해시 자산의 정확한 빌드 커밋은 미확인이다. 아래 계약 재현은 일치하는 역사 리비전의 코드를 사용했다. [현재 진입점](../../../src/main.tsx) · [Vite 옵션](../../../vite.config.ts) · [현재 Worker 경계](../../../src/pwa/worker.js) · [공통 실행기](../../../scripts/common-review.mjs)

## 2. 보고된 UI의 출처

| 화면·문구 | 역사 소스의 표시 조건 | 현재 제품 |
| --- | --- | --- |
| 홈의 **서버 응답을 확인하지 못했습니다. 새 운동을 만들지 말고 기존 요청 결과를 다시 확인해 주세요.** | 역사 `WorkoutOnlineController.onlineIssue`가 `RESPONSE_INVALID` 전반을 같은 문구로 변환한다. `WorkoutWorkspace`에서 초기 조회의 `state.issue`가 표시될 수 있다. | `HomePanel`은 계정·세대와 초기 데이터가 준비되면 표시된다. 초기 데이터가 없고 오류라면 **홈을 불러오지 못했어요**와 조회 재시도가 나온다. 현재 공통 응답 검증 오류 표현은 **정보를 끝까지 받지 못했어요**다. |
| 루틴의 **내 루틴**, **다시 조회**, 운동 입력·로컬 저장 안내 | 역사 `WorkspaceView` 상단이 데이터 없이도 표시되며 조회 오류가 함께 나온다. 루틴 목록과 편집은 `state.data`가 있어야 한다. | 현행 `WorkspaceView`의 프리셋·루틴 카드와 빈 목록 상태가 구현돼 있다. 목록과 주간 일정·보호 상태가 준비되어야 현재 제품 흐름으로 표시된다. |
| 기록의 **운동 기록·분석** 제목 | 역사 `WorkoutWorkspace`는 제목을 먼저 표시한다. `state.scope`가 생기기 전에는 통계 내용을 띄우지 못한다. | 현재 `StatisticsPanel`도 이 문구를 접근성 이름으로 사용한다. 제목 하나로는 버전을 판별할 수 없다. 현재 패널은 세대가 확인된 후 Overview·최근 기록 읽기로 진입한다. |
| 설정의 **PREFERENCES**, **계정 설정** 카드, **데이터 및 앱**, **앱 설치·오프라인 준비**, **이 기기의 기존 데모 기록은 계정 데이터가 아니며 서버로 전송되지 않습니다.** | 역사 `AuthApp`의 인증된 설정 탭과 당시 `PwaStatus`가 렌더링한다. 운동 bootstrap 실패와 무관하게 초기 설정 카드가 나타날 수 있다. | 현재는 별도의 `SettingsMain`이 계정·등급, 휴식, 카탈로그·제조사, 디로딩, 고객지원과 앱 메뉴를 제공한다. 설정의 표시 자체는 인증 상태·탭을 사용하며 계정 요약 조회와 운동 설정 세부 준비는 별도다. |
| **로그인 상태 다시 확인** | 역사 `WorkoutWorkspace`는 초기 조회 오류에도 같은 버튼을 표시하고 `authentication.restore()`를 호출한다. 이 버튼은 인증 만료의 증거가 아니다. | 현재도 `AuthSessionStatus`의 인증 복원 실패 및 일부 `WorkoutWorkspace` 초기 조회 실패에 같은 버튼이 있다. 후자의 버튼은 세션 복원 후 데이터가 없으면 bootstrap도 다시 시도한다. |

현재 사용자가 본 구형 화면 조합은 현재 소스의 FREE 전용 분기나 현재 fallback으로 설명되지 않는다. 정상 홈·루틴·기록·설정 화면은 이미 구현되어 있고, 정상 조회 결과가 0건이면 빈 상태로 진입할 수 있다. [현재 AuthApp](../../../src/features/auth/AuthApp.tsx) · [현재 Workspace](../../../src/features/workout-online/WorkoutWorkspace.tsx) · [설정](../../../src/features/settings/SettingsMain.tsx) · [현재 오류 분류](../../../src/app/request-issue.ts) · [탭 전환 및 빈 응답 계약](../screen-transitions.md#첫-화면을-표시하는-순서)

## 3. 인증 복원과 실패 조회

현재 LOGIN 콜백의 복귀는 `localhost:8080/login/oauth2/code/google`에서 `localhost:3000/auth/complete`로 정해져 있다. 현재 클라이언트는 세션 GET, 로컬 계정 경계 확인, CSRF GET 후 인증 상태를 공개한다. Phase B에서 확인한 `SESSION`은 host-only, `Path=/`·HttpOnly·SameSite=Lax·로컬 HTTP용 Secure=false이며, 같은 `localhost`의 포트 차이는 쿠키 호스트를 바꾸지 않는다. 쿠키 없는 3000 프록시와 8080 직접 요청의 Health 및 버전이 일치하고, 둘 다 익명 세션 조회에 401 `AUTHENTICATION_REQUIRED`를 돌려줬다. 이는 현재 프록시의 경로 및 인증 경계 확인용이다.

기존 사용자 탭의 기본 탐색과 역사 `WorkoutWorkspace`의 오류는 클라이언트가 인증된 셸을 표시한 증거다. 20:34 KST에 DB에서 인증 세션 1건과 같은 계정의 기기 멤버십 1건을 확인했다. 마지막 인증 활동이 19:44:56 KST로 기록돼 있다. 세션 만료·분실은 관측되지 않았다. 정확히 어떤 새로고침의 `/api/v1/auth/session`·`/api/v1/auth/csrf`에 쿠키가 전달됐는지와 그 응답은 **UNVERIFIED**다. 현재 탭의 쿠키 원문을 읽거나 보호 API를 다시 호출하면 세션 활동 또는 저장소가 바뀔 수 있어 실행하지 않았다. 브라우저의 IndexedDB UUID와 서버 기기 UUID의 직접 대조도 하지 않았다. [PWA 인증 복원](../authentication.md) · [서버 쿠키와 세션](../../../../overload-server/docs/engineering/security-session.md) · [인증 API](../../../../overload-server/docs/api/authentication.md) · [WORK 08 기기와 세션 경계](WORK08-PHASE-A-SESSION-AUDIT.md)

### 확인된 계약 실패

역사 `WorkoutApi.bootstrap`은 `GET /api/v1/routines`의 사용자·세대를 확인하고 `GET /api/v1/standard-exercises/search-data`, `GET /api/v1/manufacturers`, `GET /api/v1/workout-settings`를 병렬 조회한다. 이전 운동 설정 검증기는 세 개의 스칼라 휴식 필드를 요구한다. 현행 Backend `WorkoutSettingsResponse`는 `userId`, `dataGeneration`, `version`, `rest`, `alerts`로 응답한다. 이전 검증기를 통과하지 못하면 scope·data를 게시하기 전 bootstrap이 멈춰 루틴 상세, 일정·보호, 기록·통계가 시작되지 않거나 준비 상태에 남는다.

| 검사 | 결과 |
| --- | --- |
| 역사 `ad8d664`의 실제 `WorkoutApi` + 현재 계약의 합성 신규 계정 응답 | 세부 GET 모두 HTTP **200**을 주입했는데 **운동 설정 DTO가 `RESPONSE_INVALID`**로 실패했다. |
| 같은 역사 코드 + 예전 운동 설정의 세 필드만 보충한 대조 응답 | 초기 조회 통과. 다른 응답을 동일하게 유지해 운동 설정 계약 차이를 분리했다. |
| 현재 HEAD의 실제 `WorkoutApi` + 같은 신규 계정 응답 | 초기 로드와 `GET /api/v1/workout-sessions/active` 통과. 루틴 0건과 ACTIVE 없음이 정상 반환됐다. 현재 제조사 선호 응답도 기본값으로 정상 파싱됐다. |

위 셋은 Node에서 실제 두 파서에 전송 대역을 연결한 집중 재현이다. 계정과 보호 데이터, 서버는 사용하지 않았다. 사용자가 겪은 특정 요청의 실제 네트워크 기록은 DevTools 연결 전에 발생했다. 따라서 실제 장애 요청의 HTTP 상태·Request ID·서버 오류 코드·원문 JSON은 **UNVERIFIED**다. `RESPONSE_INVALID`는 여기서 **Frontend 파싱 오류**이며 Spring이 돌려준 제품 오류 코드와 동일하지 않다. 보존된 `OAuth2AuthenticationException` 1건은 요청별 시각·코드가 없고 이번 장애와 연결할 근거가 없다. [현재 bootstrap](../../../src/features/workout-online/api.ts) · [운동 설정 DTO](../../../../overload-server/src/main/java/com/overload/overload_server/workout/WorkoutSettingsResponse.java) · [WORK 11 요청 ID 및 오류 추적](../observability.md)

## 4. 신규 FREE 계정과 로컬 보호

- 기존 검수 DB에서 Google 신원 2건과 FREE 계정 2건을 확인했다. 두 계정의 운동 세대는 0이며, 각 계정에 V61 네 구간 휴식 기본값, INITIAL 디로딩 분석, 빈 활성 프리셋과 주간 일정 상태가 있다. 각 계정의 루틴·운동 기록·ACTIVE 운동은 0건이다. 이런 0건은 신규 계정의 정상 상태다. 계정 UUID는 원문을 발행하지 않고 JDBC 계정·기기 관계 및 운동 기본값의 조인 키로만 비교했다.
- Spring 보호 경로에서 필요한 현재 읽기는 계정 요약의 신원·대표 이메일·기기, 홈·루틴의 목록·운동 설정·주간 일정·ACTIVE, 기록 탭의 통계 Overview·기록 목록이다. 계정 초기 상태는 DB에서 확인했다. 현행 보호 조회의 실제 HTTP 성공과 탭별 응답 파싱은 사용자 세션 없이 별도 검수할 항목이다.
- **독립적인 환경 차이:** 격리 DB의 공용 표준 운동 0건·제조사 0건·기준 근육 32건을 확인했다. 현행 카탈로그 파서는 정상 200의 빈 배열을 받아들여 이 차이로 앞선 DTO 불일치가 생기지는 않는다. 최신 화면이 열리더라도 운동 검색·첫 루틴 작성에 쓸 공용 표본이 없으므로 그 동작을 검수하려면 승인된 카탈로그의 격리 적재를 별도 판단해야 한다. 실제 계정·운동 표본 복제는 필요하지 않다. [신규 프로비저닝](../../../../overload-server/docs/engineering/account-provisioning.md) · [카탈로그 적재와 환경 경계](../../../../overload-server/docs/engineering/local-postgresql.md#phase-1-04-카탈로그-전용-개발-db)
- 계정 및 세대의 로컬 등록과 편집 허가는 `overload.workout.v1` IndexedDB와 별도 로컬 fence에서 관리한다. 세대 등록은 bootstrap이 범위를 확인한 뒤 이어지며, 오프라인 편집 허가는 동일 계정·세대·기기·편집권의 확인된 ACTIVE가 있어야 한다. 현재 ACTIVE가 없는 신규 계정에서 오프라인 편집 허가는 진입 조건이 아니다. 이전 자산의 실패는 bootstrap의 DTO 검증에서 재현돼 IndexedDB 오류를 전제하지 않는다. 기존 데모 분리 문구는 역사 설정의 고정 안내이며, 사용자 탭의 실제 저장된 데모·세대·기기 값과 접근 허가 상태는 **UNVERIFIED**다. 로컬 저장소를 열어 값을 읽거나 초기화하지 않았다. [PWA 로컬 데이터 보호](../frontend.md#12-진행-운동의-로컬-보호-및-복원) · [로컬 접근 계약](../../../src/features/workout-local/offline-access.ts)

## 5. 환경 차이와 영향 범위

| 항목 | Google 검수 localhost:3000/8080 | 공통 4175/4176 및 적용 범위 |
| --- | --- | --- |
| 정적 앱·Worker | Vite 개발 모듈. 현재 진입은 개발 모드라 등록을 생략하고 새 `sw.js`를 제공하지 않는다. 동일 출처에 이미 있던 운영형 Worker는 이 전환을 처리할 새 Worker·릴리스 정보를 받지 못한다. | 제품 빌드 방식의 정적 앱과 릴리스별 해시 Worker를 제공한다. origin이 달라 3000의 Worker가 4175/4176을 제어하지 않는다. 공통 제공 자산은 확인했으며 사용자 로그인 후 정상 화면은 이번에 재실행하지 않았다. |
| Backend·DB | 기존 로컬 Spring, 실 Google 활성, 이메일 차단, Flyway V75만 적용한 별도 DB. 브라우저는 두 포트에서 `localhost`를 사용한다. | 고정 Google 비활성의 별도 공통 Spring과 카탈로그·표본 환경. 4175 및 LAN HTTPS 4176은 별도 origin과 정적 릴리스 캐시를 가진다. |
| 영향 | 동일 origin에 이전 운영형 앱을 남겨 두고 현재 서버에 연결하면 Google·EMAIL 등 로그인 방식과 무관하게 발생할 수 있다. 기존 운동 데이터가 있어도 스칼라·배열 계약 차이는 같다. | 운영에서도 옛 화면과 호환되지 않는 서버가 함께 제공되면 유사한 실패가 가능하다. 이번 현상이 실제 운영이나 공통 환경에서 발생했다는 증거는 없다. 기존 선택·필수 업데이트 정책 및 지원 최소 버전에 따라 관리할 문제다. |

## 6. 권장 수정안과 완료 기준

1. **우선 실행 환경 보완.** 기존 세션과 저장소를 보존할 수 있는 같은 origin의 복구 진입을 사용한다. 역사 Worker는 쿼리가 있는 문서 요청을 캐시 처리 대상에서 제외한다. 공개 직접 GET의 `http://localhost:3000/?app-recovery=1`은 현재 Vite HTML을 반환했다. 이 URL을 실제 사용자 탭에서 여는 것은 후속 승인 작업으로 남겨 둔다. Vite 개발 모드에서 새 Worker를 등록하지 않으므로, 한 번 최신 문서가 열려도 쿼리 없는 새로고침에서 옛 Worker가 다시 개입하지 않는지 확인해야 한다.
2. **지속 검수 방식.** 같은 Google 콜백·브라우저 origin을 유지하면서 기존 WORK 15 전용 런처에 현재 제품 진입 HTML, `release.json`, Worker와 해시 자산을 함께 제공하는 검수 구성을 우선 검토한다. 공통 검수 계정용 ReviewApp이나 공통 DB를 가져오지 않고 제품 진입점과 기존 Worker 업데이트·보호 확인을 사용한다. 후보 변경 범위는 Git에서 제외된 WORK 15 전용 실행기와 실행 문서다. 지원 앱에 이미 제공된 버전에 새 바이트를 덮어쓰지 않는다. 기존과 바이트가 같은 승인 번들은 v0.9.8을 유지하고, 서로 다른 검수 실행 번들을 제공한다면 제품의 PATCH·릴리스 검증 절차를 적용한다. API·DB 변경이나 최소 지원 버전 조정은 이 원인 해결에 선행하지 않는다. [앱 복구와 업데이트 절차](../pwa-updates.md#선택과-적용)
3. **기존 UI의 추가 정리는 현재 원인과 분리한다.** 역사 문구가 현재 제품의 실제 사용처에서 발견되지 않았으므로 컴포넌트 일괄 제거, legacy 응답 복구 또는 fallback 추가를 우선 변경으로 삼지 않는다. 현행 앱에서 GET 오류와 실제 START·SNAPSHOT·FINISH 결과 미확인이 섞이는 별도 재현이 있다면 해당 호출자의 오류 분류만 검토한다. `ACK_UNKNOWN`은 결과가 미확정인 쓰기의 증거에만 적용한다. [WORK 11 오류 정책](WORK11-PHASE-D-ERROR-UX-POLICY.md)
4. **완료 기준.** 기존 사용자 브라우저에서 문서·진입 JS/CSS·Worker의 릴리스 근거를 확인하고 쿼리 없는 정상 새로고침과 재실행 후에도 현재 릴리스가 열린다. 승인된 재검수에서 기존 세션 확인과 CSRF, 운동 설정 DTO 파싱, 신규 FREE 계정의 홈·루틴·기록·설정 및 빈 상태를 확인한다. 보호할 데이터가 있을 때 업데이트·복구로 삭제되거나 무단으로 공개되지 않아야 한다. 카탈로그를 적재한 별도 승인 범위에서는 검색과 첫 루틴 작성도 검증한다. API가 실패하면 해당 GET 경로·상태·제품 코드·요청 ID·DTO 검증 이유만 수집한다.

이 단계에서 제품 코드·UI·환경 설정·앱 버전·서버·DB는 변경하지 않았다. 사용자 문서를 새로고침하거나 재인증하지 않았고 Worker·캐시·쿠키·IndexedDB를 비우지 않았다. DevTools에서 기존 화면·로드 자산·Worker·캐시 목록만 관찰했다. 프로덕션 빌드, 전체 테스트, Git 스테이지·커밋·푸시는 하지 않았다.
