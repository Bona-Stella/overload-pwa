# OVERLOAD WORK 11 기술 마감 및 인수인계

**2026-12-14 KST · WORK 11 기술 구현 COMPLETE.** 관측성, 장애 추적, 오류 안내 및 운동 복구 UX의 구현과 문서 정리를 공식 마감했다. WORK 11 범위에서 남은 기술 구현 항목은 없다. 아래 제품 검증 결과는 기존 기록을 인용했다. 이번 마감에서는 문서, API 인덱스와 소스의 정합성, Git 상태를 확인했다. 사용자 시각 검수, 실기기 검수 및 배포 검수 상태는 [후속 검수](#후속-검수)에 기록했다.

## 단계별 마감 상태

| 작업 | 최종 상태 | 근거 |
| --- | --- | --- |
| Phase A · 관측성 조사 | COMPLETE | [조사 보고서](WORK11-PHASE-A-OBSERVABILITY-AUDIT.md) |
| Phase B · 관측성 구현 | COMPLETE | [구조화 로그와 장애 추적](WORK11-PHASE-B-OBSERVABILITY.md) · [Actuator 및 Micrometer](WORK11-PHASE-B-R02-LIBRARY-ADOPTION.md) |
| Phase C · 장애 추적 | COMPLETE | [장애 추적 검증](WORK11-PHASE-C-FAULT-TRACE-VALIDATION.md#o-최종-상태) |
| Phase C-R01 · 진단 배포 | COMPLETE | [공통 v0.9.2 적용과 진단 수집 확인](WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md) |
| Phase C 후속 · React 및 Worker | COMPLETE | [격리 Chromium 판정](#격리-chromium-판정) |
| API Docs · 감사 및 보완 | COMPLETE | [Backend API Docs 감사](#backend-api-docs-감사) |
| Phase D-R01 · 오류 UX | IMPLEMENTATION COMPLETE | [오류 UX 구현과 검증](#오류-ux-구현과-검증) |
| Phase D-R02 · 오류 Preview | IMPLEMENTED | [오류 안내 Preview](WORK11-PHASE-D-R02-ERROR-UX-PREVIEW.md) |
| WORK 11 기술 구현 | COMPLETE | [운영 관측성 인덱스](../observability.md#work-11-진행-상태) |

## 격리 Chromium 판정

| Phase C 항목 | 이번 판정 | 실측 결과 |
| --- | --- | --- |
| C05-02 · React render throw | **PASS** | 실제 앱 및 공통 검수 진입점의 `RenderBoundary` 안에서 React 자식이 render 중 `TypeError`를 발생시켰다. 기존 루트 오류 화면으로 전환했고, React 루트 밖의 문서 영역은 유지됐다. 예외 문구·스택·내부 경로가 화면과 전송 JSON에 나타나지 않았다. 진입점마다 원래 문서에서 `client.render.failed / RENDER` 한 건이 전송됐고 UUID `diagnosticId`, `buildVersion`, `releaseId`, `exceptionType`을 확인했다. 자동 재로드나 반복 전송은 없었다. 루트가 덮는 앱 트리는 fallback으로 교체된다. |
| C05-08 · 혼합 HTML/자산 | **PASS** | 구버전 meta의 HTML에서 타 릴리스의 JS를 실행했다. 기존 릴리스로 승인하지 않고 `VERIFICATION`을 남겼다. 정상 HTML/JS 조합으로 복귀하면 현재 릴리스로 확인됐다. |
| C05-11 · Cache Storage | **PASS** | 실제 `CacheStorage.open`과 `Cache.put`의 거절을 각각 주입했다. 후보 설치는 실패하고 후보 대기 Worker가 남지 않았다. 이전 controller와 검증된 캐시 HTML이 유지됐으며 `CACHE`와 페이지의 `INSTALL`을 수신했다. 정상 자산으로 재시도하면 새 controller와 재로드 후 릴리스 검증을 확인했다. |
| C05-12 · 활성화 및 메시지 유실 | **PASS** | `activate`에서 Cache Storage 열거를 거절했고 Chromium이 새 Worker를 `activated`/controller로 보고하는 상태에서 앱은 실패 화면을 표시했다. 이전 캐시는 보존됐으며 재로드 없이 다시 시도할 수 있었다. 먼저 `unsaved`를 반환했을 때 기존 controller가 유지되고 적용이 보류됐다. `GET_RELEASE` 유실은 시간 제한 후 기존 controller와 다운로드 실패를, `APPLY_RELEASE` 응답 유실은 새 controller가 실제 활성화된 상태와 적용 실패 표시를 확인했다. 두 경우 모두 자동 재로드가 없었다. APPLY 응답 유실은 같은 controller에 대한 명시적 재시도로 복구했다. |
| C05-13 · 해시 및 버전 불일치 | **PASS** | 후보 릴리스 metadata와 다른 CSS 바이트를 반환했다. 실제 Worker의 SHA-256 검증이 `HASH`와 설치 실패를 보고했고 이전 캐시 HTML과 controller가 유지됐다. 정상 바이트로 재시도한 뒤 새 controller의 ID·버전과 재로드 후 HTML meta 및 `pwa.update.recovered / VERIFICATION`을 확인했다. |

격리 테스트는 임의의 `127.0.0.1` 포트, 새 Chromium 프로필, 제품 Vite 빌드 세 개를 사용한다. 실제 진입점에는 테스트용 React 자식과 조작 연결만 추가한다. 실제 진단 클라이언트가 같은 origin의 `/api/v1/diagnostics/client`에 익명 POST를 보냈고 로컬 수신기가 크기·Origin·credential 및 사건 내용을 확인해 `204`를 반환했다. 앱 및 검수 진입점의 Spring 수집은 이전 근거를 적용한다. 합성 후보 `0.9.3`은 이 테스트에서만 사용했다. 생성한 테스트 origin, 프로필과 빌드 산출물은 종료 후 정리했다.

Worker가 window를 찾거나 메시지를 전달할 수 없는 경우 `CACHE`, `HASH`, `ACTIVATION` 전달은 보장되지 않는다. 페이지가 볼 수 있는 설치 상태와 timeout은 기존 `INSTALL`과 `MESSAGE`를 기록한다. 메시지 누락만으로 Worker 장애 원인을 판정하지 않는다. 이번 테스트는 선택/적용 시점의 Worker 확인과 페이지 보호를 검증했다. 운동 저장 차단은 기존 확인 함수의 `unsaved` 반환을 사용했고, 실제 운동 쓰기는 포함하지 않았다. [브라우저 테스트](../../../tests/work11-browser.test.mjs) · [진단 허용 목록](../../../../overload-server/docs/api/client-diagnostics.md)

## 수정한 동작

실제 Chromium에서는 `activate.waitUntil`이 실패해도 새 Worker가 controller가 될 수 있었다. Worker는 활성화에 필요한 작업을 마친 뒤 해당 정적 셸 캐시에 완료를 기록한다. 앱은 적용 동의와 보관 중인 작업 검사 후, 실제 controller가 같은 릴리스 ID·버전과 활성화 완료를 모두 응답해야 재로드한다. 실패 직전의 검증 캐시는 남겨 두고, 성공 후에 같은 앱의 이전 정적 캐시만 정리한다. 운동 IndexedDB, 기존 동의·저장 보호 및 기존 진단 코드 목록은 유지했다. [Worker](../../../src/pwa/worker.js) · [업데이트 등록](../../../src/pwa/registration.ts)

## Backend API Docs 감사

| 분류 | 경로 수 |
| --- | ---: |
| MVC Controller 매핑 23개 클래스 | 112 |
| Security 로그아웃 / 진단 수집 필터 | 2 |
| 제품 HTTP 경로 | **114** |
| 기존 `docs/api/`에 개별 경로가 확인된 수 | **84** |
| 기존 엔지니어링 문서에 흩어져 있던 나머지 제품 경로 | **30** |
| 감사 후 인덱스와 연결 계약으로 문서화된 제품 경로 | **114/114** |
| 별도 루프백 Actuator GET | 5 |

제품 집계는 `/api/v1` 102개와 OAuth 시작·콜백·실패 도착 경로 12개다. HTTP 메서드와 전체 경로 조합으로 센다. 기존 84개에는 접두어가 별도인 표와 `GET /api/v1/auth/session` 사용 안내도 포함한다. 나머지 30개는 Health 1개와 세션·기기·OTP·신원·로그아웃 17개, OAuth 브라우저 경로 12개다. 인덱스에서 공통 계약과 도메인 문서를 연결하고, 인증의 실제 요청·응답 및 공급자 브라우저 경로를 별도 HTTP 계약으로 모았다. 프레임워크 HEAD/OPTIONS, `/error`, 보안의 폐기 경로 차단, SPA 복귀, 외부 공급자 URL은 매핑 집계에서 제외했다. Swagger/OpenAPI 의존성이나 런타임 엔드포인트는 발견되지 않았다.

23개 Controller 매핑과 Security 및 CSRF 처리, DTO 및 오류 매핑, `RequestIdFilter`를 문서와 비교했다. 운동 쓰기 ID·리비전·세대·편집권, 읽기 기본값과 null, OTP·진단 `Retry-After`와 PWA 호출·오류 처리 경로를 대조했다. 해당 조사는 소스와 문서의 정적 감사다. 전체 API의 요청·응답 예제를 실제 Spring에 재전송하는 검증은 실행 범위에 포함되지 않았다.

| 발견 | 문서 보완 |
| --- | --- |
| 공통 API 인덱스 없이 인증·Health 경로가 엔지니어링 문서에 분산 | 메서드별 경로, 제품/관리 경계, 요청 ID·CSRF·오류·재시도 규칙과 문서 갱신 기준 추가. [API 인덱스](../../../../overload-server/docs/api/README.md) |
| Google OAuth·재인증 문서의 세션 응답이 `userId`만 기재 | 현행 `tier`와 공개 체험의 `publicDemo,deviceId`를 인증 계약에 반영하고 이메일·Google 문서를 연결. [인증 HTTP 계약](../../../../overload-server/docs/api/authentication.md) |
| 주간 근육 계획 분석을 후속 API로 표기 | 활성·비활성 프리셋 모두 사용하는 현재 `GET /api/v1/statistics/weekly-muscle-plan`과 별도 프리셋 목록 계약 명시. [주간 일정](../../../../overload-server/docs/api/weekly-schedule.md) |
| 일별 추이 표의 `sessionScope`와 디로딩 날짜 응답의 계정·세대 누락 | 선택 범위 기본값 ALL, 날짜 조회의 응답 DTO 및 입력 조건 반영. [통계](../../../../overload-server/docs/api/statistics.md) |
| 디로딩 PWA 연결을 예정으로 표기하고 방식 옵션·미리보기를 공통 변경 필드에 포함 | 현행 PWA 호출 연결, 상태 변경과 조회·읽기 전용 미리보기의 입력 범위 명시. [디로딩 기간](../../../../overload-server/docs/api/deload-periods.md) |

## 오류 UX 구현과 검증

- START·SNAPSHOT·FINISH는 저장 결과가 불확실한 경우(`ACK_UNKNOWN`)에 원래 요청과 운동 원본을 보존하고 해당 쓰기의 재확인 정책을 적용한다. ACK 이후 조회만 실패한 경우(`READBACK`)에는 저장을 다시 전송할 필요 없이 필요한 상세나 요약을 조회한다.
- HTTP 500·502·503·504를 구분하고 인증·권한 오류에는 기존 인증 및 접근 정책을 적용한다. 오류 상세에는 검증된 원래 요청 번호와 접수가 확인된 진단 번호를 연결하며 개인정보를 제외한 문의 정보를 복사할 수 있다.
- D-R01 집중 자동 검증 **321/321**, 격리 Chromium **24/24**가 통과했다. D-R02는 `/common-ui-preview.html?errors=1`의 기존 동작과 25개 시각 fixture를 제공한다. [D-R01 결과](WORK11-PHASE-D-ERROR-UX-POLICY.md#m-d-r01-구현과-검증) · [D-R02 결과](WORK11-PHASE-D-R02-ERROR-UX-PREVIEW.md#검증-결과)

## 기존 검증 명령과 결과

| 실행 | 결과 |
| --- | --- |
| `node --test --test-reporter=spec tests/work11-browser.test.mjs` | **PASS** · 격리 Chromium 시나리오 9/9, Node 집계 10/10 |
| `node --test --test-reporter=spec tests/pwa-version.test.mjs tests/pwa-offline.test.mjs tests/observability.test.mjs` | **PASS** · 36/36 |
| `node --test --test-reporter=spec --test-name-pattern 'PWA app update switches\|PWA applies an optional release\|PWA recovery entry loads' tests/settings-reload.test.mjs` | **PASS** · 격리 Chromium 3/3. 기존 필수·선택 업데이트와 복구 진입, 내구 START 저장·다중 창 보호를 확인했다. |
| `node scripts/test-scope.mjs browser --list` | **PASS** · 신규 격리 검증을 BROWSER 범위에 등록 |
| `tsc -b --pretty false` 및 변경 JS/TS ESLint | **PASS** |
| `npm run build -- --outDir <임시 디렉터리>` | **PASS** · 검증용 프로덕션 v0.9.2, release `e1054129ecb19c4b00259bfe`, 테스트 fixture 식별 문자열 미포함. PostCSS `from` 및 큰 청크 경고가 있었다. |
| 양쪽 `git diff --check`, 변경 Markdown 내부 링크 및 소스 매핑 대조 | **PASS** · 제품 경로 114/114 및 별도 관리 경로 5/5 |

## 후속 검수

| 항목 | 상태 | 확인 범위 |
| --- | --- | --- |
| UI 일괄 검수 | **UI PREVIEW REVIEW — DEFERRED** | 기존 오류 Preview의 25개 fixture를 유지한다. 디로딩 설정, 오류 안내, 오류 상세와 문의 정보 복사, 기존 공통 UI 테마, 모바일·PC 반응형과 기타 개선 UI를 한 번에 확인한다. WORK 10·12의 진행 상황과 별개로 검수 대상이 충분히 모인 시점에 진행한다. |
| 실기기 | **PENDING — DEVICE VALIDATION** | iPhone Safari 및 홈 화면 설치형 PWA에서 실제 계정의 오류 안내와 운동 복구, VoiceOver, 터치·Safe Area, 업데이트와 오프라인 복귀를 확인한다. |
| 배포 | **PENDING — RELEASE VALIDATION** | 별도 배포 승인 후 Worker 수정사항과 D-R01을 공통 환경에 적용한다. HTML·Worker·release ID·앱 버전 일치, 기존 앱에서 신규 릴리스로 최초 업데이트, 로그인·운동 기록 보존 및 서버 오류 진단 수집을 확인한다. 공통 PC 4175·LAN HTTPS 4176은 배포 승인까지 유지한다. |
| 과거 서버 중단 원인 | **UNKNOWN** | 기존 조사 근거로 직접 원인을 확정할 수 없다. |

마지막으로 확인된 공통 환경 배포는 C-R01이다. 앱·Worker v0.9.2, release `1706b5601027ca91d1236884`, 서버 최신 v0.9.2, 최소 지원 v0.4.1, Flyway V74였다. 당시 PC·LAN Chromium에서 실제 진단과 Request ID를 연결하고 Spring `204`를 확인했다. Phase C의 75개 판정은 해당 시점의 기록이다. 이 문서 마감 시점의 소스 버전은 v0.9.2다. [C-R01 배포 기록](WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md) · [Phase C 검증 기록](WORK11-PHASE-C-FAULT-TRACE-VALIDATION.md)

## 다음 작업

1. **WORK 10 · 주간 일정 드래그 및 날짜 스와핑.** 기존 데이터 구조와 일정 교환 정책, 서버 API를 먼저 조사한다. 루틴 탭 주간 일정에서 길게 눌러 드래그를 시작하고 날짜 간 일정을 교환한다. 일반·디로딩 모드에서 기존 일정과 운동 데이터를 보호하고 Backend API 결과와 Frontend 상태를 동기화한다. [주간 일정 계약](../../../../overload-server/docs/api/weekly-schedule.md) · [디로딩 루틴과 일정 관리](../../../../overload-server/docs/api/deload-periods.md#디로딩-루틴과-일정-관리--g5-2)
2. **WORK 12 · 설정의 고객지원 및 정보.** 화면 구조와 운영 정책을 먼저 논의한다. 버그 리포트, 문의 및 건의사항, FAQ, 사용법, 공지사항, 업데이트 내역이 범위다.

## Git 상태

2026-12-14 KST 공식 마감의 착수·종료 상태다. 두 저장소의 HEAD와 Git 인덱스는 착수 시점과 일치하며 스테이징된 변경은 0개다.

| 저장소 | Branch / origin 대비 | 시작 및 종료 HEAD | 작업 트리 |
| --- | --- | --- | --- |
| PWA | `main` · `origin/main`보다 1개 앞섬 | `fac71161e3b562f070efc882e402f31668178ae5` | 착수·종료 미커밋 14개(수정 12개, 미추적 2개). |
| Backend | `main` · `origin/main`과 동일 | `534ab0714f99af7c19fb7f8096534b7de7f1a474` | 착수·종료 미커밋 9개(수정 7개, 미추적 2개). |

착수 시점의 변경 목록이다.

- PWA 소스와 테스트 수정 `src/pwa/worker.js`, `src/pwa/registration.ts`, `scripts/test-scope.mjs`, `tests/pwa-offline.test.mjs`, `tests/pwa-version.test.mjs`, `tests/settings-reload.test.mjs`. 신규 `tests/work11-browser.test.mjs`.
- PWA 문서 수정 `docs/engineering/frontend.md`, `docs/engineering/observability.md`와 `docs/engineering/reports/`의 Phase C·C-R01·D-R01·D-R02 보고서. 미추적 문서는 이 보고서다.
- Backend 문서 수정 `docs/api/deload-periods.md`, `docs/api/statistics.md`, `docs/api/weekly-schedule.md`, `docs/engineering/backend.md`, `docs/engineering/email-reauthentication.md`, `docs/engineering/google-oidc.md`, `docs/engineering/google-reauthentication.md`. 신규 `docs/api/README.md`, `docs/api/authentication.md`.

이번 마감에서는 이 보고서, Phase C·D-R01 보고서, Backend API 인덱스 및 주간 일정 계약의 디로딩 일정 링크를 갱신했다. 기존 제품 소스와 테스트 변경을 보존했다.
