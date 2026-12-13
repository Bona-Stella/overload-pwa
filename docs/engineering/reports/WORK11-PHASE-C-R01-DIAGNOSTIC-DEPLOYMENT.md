# WORK 11 Phase C-R01 — 브라우저 오류 진단 및 공통 검수 배포

2026-12-13 KST · PWA v0.9.1 → v0.9.2 · 최소 지원 v0.4.1 · PostgreSQL 18.6 / Flyway V74

## 판정

**HIGH · RESOLVED.** 공통 PC 4175와 LAN HTTPS 4176에서 기존 v0.9.1 Worker를 선택 업데이트로 전환했다. 각 Chromium에서 실제로 발생시킨 합성 오류 한 건이 새 v0.9.2의 진단 수집 API와 Backend 로그에 대응했다. 공개 관리 경로는 차단됐다. 이 배포 및 검증을 근거로 2026-12-14 KST에 **Phase C COMPLETE**를 기록했다. [Phase C 최종 상태](WORK11-PHASE-C-FAULT-TRACE-VALIDATION.md#o-최종-상태)

## 원인과 적용 내용

공통 검수용 앱 진입점에서 진단 초기화를 호출하지 않았다. Phase C에서 수정한 `account-entry.tsx`는 React가 렌더링되기 전에 기존 `startDiagnostics()`를 호출하고 `RenderBoundary`를 연결한다. 앱 시작 예외도 기존 안전 규격을 쓴다. 기존 전역 오류·Promise rejection, DTO/Request ID, Worker 등록 및 진단 전송 경계를 그대로 사용했다. 이번에 수집기나 도구의 구현을 추가로 바꿀 필요는 없었다. [진입점](../../../scripts/review/account-entry.tsx) · [Phase C 원인과 검증](WORK11-PHASE-C-FAULT-TRACE-VALIDATION.md)

격리 후보 `b28fa4b6d2d0485543201013`의 Worker 선언·활성화 코드와 자산 해시를 검증했다. 실제 공통 런처의 개발자 데이터 복구용 빌드 정의가 후보에는 없었다. 기존 공통 정의를 반영해 정적 빌드 한 세트를 새로 준비하고, 앱 HTML과 주 JS가 후보와 달라짐을 확인했다. 앱과 npm 잠금 파일의 루트 버전만 0.9.2로 올렸다. Backend 제품 소스·의존성과 DB migration의 변경은 없었다.

## 선택 업데이트 및 파일 검증

| 항목 | 적용 및 검증 |
|---|---|
| 새 release | `1706b5601027ca91d1236884`, v0.9.2. HTML의 앱 버전, release.json, Worker 및 Worker가 선언한 정적 자산 34개 SHA-256이 양쪽 공개 주소에서 일치 |
| 선택 업데이트 | v0.9.1이 최신 v0.9.2를 선택 설치할 수 있고 v0.4.0 요청은 필수 업데이트임을 확인. 최소 v0.4.1 유지 |
| Chromium Worker | PC 및 LAN에서 v0.9.1을 제어하는 익명 프로필로 시작. ‘나중에’가 표시된 선택 화면에서 ‘지금 업데이트’를 눌렀고 새 Worker가 각 탭을 제어하며 캐시 34개를 준비 |
| 기존 자산 | 기존 0.9.1 디렉터리 파일 183개 SHA-256 동일. 기존 앱 JS·CSS의 URL과 bytes를 양쪽 새 리스너에서 확인 |
| 네트워크 경계 | PC 4175 루프백, 기존 LAN 4176 TLS 릴레이 유지. 공개 Health 200, 공개 관리 경로 차단, 내부 liveness·readiness UP |

Node의 LAN 공개 검증에는 기존 검수 CA를 사용했다. 격리 Chromium에는 동일 LAN 인증서의 공개키 핀을 지정했다. 두 프로필은 종료 후 제거했다.

## 실제 진단과 상관 ID

PC에는 합성 TypeError를, LAN에는 합성 RangeError의 미처리 Promise rejection을 한 번씩 발생시켰다. 아래 두 ID가 합성 이벤트의 식별자다. 예외 메시지에 넣은 실험 표식은 브라우저 전송과 서버 기록에서 제외됐다.

| 위치·KST | 오류 분류 | diagnosticId | 수집 POST의 Spring Request ID |
|---|---|---|---|
| PC 23:44:28.880 | `UNCAUGHT` · `TypeError` | `aa1f8be9-9add-4d73-bb4d-a5e6297059ef` | `b51beb29-1084-4ee2-870c-793bc0b2748f` |
| LAN 23:44:33.960 | `REJECTION` · `RangeError` | `ece079c4-09b5-45df-a345-7aa1fd4d3239` | `2d455e40-94d3-4ab9-b9d1-9f3fb151f536` |

두 경우 모두 204, `client.javascript.failed / REPORTED`, `clientBuildVersion=0.9.2`, `clientReleaseId=1706b5601027ca91d1236884`를 확인했다. 브라우저가 받은 Request ID와 서버의 수집·HTTP 종결 기록이 대응했다. 같은 diagnosticId의 전송과 수신은 각 1건이었다. 요청의 허용 필드, Cookie·Authorization 제외, 응답에 Set-Cookie 없음, 서버 진단 행에 토큰·쿠키·예외 메시지·운동 원문이 없음을 점검했다. 두 탭에서 합성 오류 뒤에도 앱 화면이 유지됐다.

이 표의 Request ID는 각 이벤트를 수신한 요청의 ID다. 원래 API의 Request ID를 DTO 사건에 담는 경로는 Phase C 실제 격리 증거를 재사용했다. 공통 환경에서는 DTO·API 오류를 의도적으로 주입하지 않았다.

## 기존 검증과 미검증 범위

- Phase C에서 실측한 DTO·원래 API ID 보존, Worker INSTALL/HASH, 503→429→204 및 동일 ID 유지, 운동 BODY/ACK_UNKNOWN/READBACK, 로컬 원본과 진단 실패의 독립성을 재사용했다. 이번에는 새 공개 자산의 초기화·수집과 선택 업데이트에 집중했다.
- 현재 공개 앱의 익명 실행과 공개 조회를 확인했다. 공통 계정 로그인·로그아웃, 운동 저장, 기기 상태 변경, 장애 주입은 수행하지 않았다. 기존 세션과 운동 데이터는 배포 전후 지문으로 대조했다.
- iPhone Safari 및 홈 화면 설치형 PWA는 UNVERIFIED다. 실제 React render throw, Worker Cache Storage 실패, 메시지 상실 및 활성화 실패의 세부 변형은 이 배포 검증 당시 미검증이었다. 이후 격리 Chromium에서 통과했다. [C05 후속 판정](WORK11-TECHNICAL-CLOSEOUT.md#격리-chromium-판정) 과거 서버 중단의 직접 원인은 UNKNOWN이다. 전체 FAST, Backend 통합 검사, Phase C의 75개 시나리오는 반복하지 않았다. [시나리오 결과표](WORK11-PHASE-C-FAULT-TRACE-VALIDATION.md#c-시나리오-결과표) · [Frontend·PWA 검증 한계](WORK11-PHASE-C-FAULT-TRACE-VALIDATION.md#h-frontendpwa)

## DB와 실행 변경

| 확인 항목 | 배포 전후 |
|---|---|
| Backend | 빌드 `a1d16dfa89112ba144cf277a1fb2fee1dff4d545f73d328f9667c9c10f9bdd04` 동일. 최신 지원 버전이 Spring 부팅 설정이므로 릴리스 교체 경로를 한 번 사용했다. 인스턴스 `9163142b-46ac-4088-b459-896eea085da7` → `4e08c0bb-977e-477d-9034-6fda67ceec8b` |
| DB | 컨테이너 ID·볼륨·클러스터 식별자·서버 시작 시각 동일. PostgreSQL 18.6, Flyway V74 성공 74건, 공개 표 53개. DB lifecycle 종료·재시작 이벤트 0건 |
| 사용자 데이터 | 53개 표 중 51개 지문 동일. 운동·계정·인증 기기 데이터는 동일. 변경된 두 표는 Spring Session과 그 속성 |
| 로그인 세션 | 로그인 세션 20개, 해당 세션 속성, 기기 세션 20개 지문이 동일 |
| 익명 세션 | 초기 브라우저가 SESSION 이름의 익명 CSRF 쿠키를 발급받아, 쿠키 이름만 검사한 첫 준비를 중지했다. 기존 로그인 지문과 재준비한 프로필의 세션 조회 401로 익명임을 구분했다. 로그인 세션 20개는 그대로였고 두 세션 표의 차이는 Spring의 익명 초기화와 함께 관측됐다. 별도 인증 동작으로 세션을 지우거나 갱신하지 않았다. |

23:35–23:45 KST의 공통 환경 스냅샷, 실제 브라우저 및 서버 로그로 판정했다. PWA와 Backend의 기존 작업 트리를 보존했다. Phase D, WORK 10·12 및 Git stage·commit·push는 수행하지 않았다.

