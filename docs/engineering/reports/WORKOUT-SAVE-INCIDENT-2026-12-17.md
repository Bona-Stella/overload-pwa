# 2026-12-17 실사용 운동 저장 장애

검수자가 iPhone 홈 화면 PWA와 공개 DEMO 계정을 사용했다고 확인했다. 첨부한 Spring·검수 프록시·PostgreSQL 로그의 시간을 KST로 환산했다. Spring 요청의 `appVersion`은 `0.15.1`이다. 보관한 비공개 검수 산출물의 v0.15.1 릴리스·Worker ID는 `94182fefd51400228027b9ca`다. 당시 iPhone에서 실제로 컨트롤을 잡은 Worker는 기기 증거가 필요하다.

| KST | 증거 |
| --- | --- |
| 23:01:57.360 | 마지막으로 관측된 SNAPSHOT `COMMITTED / APPLIED`, HTTP 200. 실제 `last_workout_synced_at`과 revision은 요청 로그에 없다. |
| 23:01:59.699, 23:02:02.489 | SNAPSHOT 저장 롤백. `WORKOUT_DATA_WRITE_FAILED`, `NullPointerException`, HTTP 500. |
| 23:08:44.170, 23:08:46.052 | 동일한 스택의 SNAPSHOT 롤백 2건. 사이의 상세 조회는 200. 인증·CSRF 준비 요청도 200. |
| 23:12:36.461 | `workout-expiry` 작업 성공, 마감 1건. 직전 성공 저장으로부터 10분 39초. 배치 로그에 대상 세션 ID가 없다. |
| 23:17:47.271 이후 | 운동 상세 200, 종료 목록·기록 상세 관련 조회가 이어졌다. 사용자 화면에는 AUTO_CLOSED와 첫 종목 3세트가 남았다. |

## 실패 경로

- **서버 쓰기.** V83은 완료 취소된 세트에서 종목 참조와 수행값을 지우고 삭제 표식과 ID를 남긴다. 다음 SNAPSHOT의 `WorkoutTiming.validateWeight`는 이 행도 읽었다. 이미 저장한 타이밍의 `attemptId`가 지워진 세트 ID와 일치할 때 `set.sessionExerciseId().equals(...)`가 예외를 던졌다. 스냅샷 트랜잭션이 롤백되므로 새 수행과 revision, 마지막 유효 저장 시각이 서버에 반영되지 않았다. 이후 동일 요청을 재확인해도 해당 결함이 재발했다. [서버 타이밍 검증](../../../../overload-server/src/main/java/com/overload/overload_server/workoutsession/WorkoutTiming.java) · [V83 삭제 표식](../../../../overload-server/src/main/resources/db/migration/V83__erase_workout_derivations.sql)
- **이전 수행 조회.** `recent-performance/lookup`은 23:01:52까지 Spring에서 200이었다. 토스트가 보고된 23:08~23:16에 대응하는 요청·오류는 첨부 로그에 없었다. 제공된 프록시 로그는 기동 로그이며 브라우저 타임아웃이나 Cloudflare 왕복 시간을 담지 않는다. 사건 구간에서 관련 Spring 401·403·429는 관측되지 않았다. 토스트의 발단은 미확정이며, 저장 500의 예외와 서버 롤백은 확인했다.
- **기기 저장.** 앱은 고정 SNAPSHOT을 IndexedDB에 커밋한 뒤 PUT을 보낸다. 도달한 PUT으로 전송 시점에 고정 요청이 있었다는 점은 확인할 수 있다. iPhone 원본과 트랜잭션 로그가 없으므로 이후 모든 입력의 저장 성공, 고정 본문의 동일 revision, 실제 삭제 트랜잭션은 확인할 수 없다. 코드에서는 인증된 서버의 AUTO_CLOSED를 저장하는 트랜잭션이 해당 운동 원본·미확정 요청·오프라인 허가를 제거한다. 종료가 확인됐을 때 실행되는 이 경로는 관측된 증상과 일치한다. [동기화와 로컬 폐기](../frontend.md#12-진행-운동의-로컬-보호-및-복원)
- **자동 마감.** 일반·내부 개발 계정은 마지막 유효 운동 동기화 후 24시간, 공개 DEMO는 10분이다. 읽기·중복·무변경 저장은 기한을 연장하지 않는다. 서버가 AUTO_CLOSED로 확정할 때 마지막 확정 수행을 보존하고 실제 종료 시각을 비워 둔다. 검수 로그의 마감 작업과 DEMO 계정의 정책이 일치한다. 실제 행·시각은 아래 조회로 확인할 수 있다. [세션 만료 API 계약](../../../../overload-server/docs/api/workout-sessions.md#24시간-auto_closed와-만료-경합)

## 수정

- 타이밍 검증은 이미 유효성이 확인된 스냅샷의 세트만 수행 근거로 사용한다. 취소 전 타이밍은 서버의 기존 선후·구간 검증을 거치고, 삭제된 ID를 다시 쓸 수 없다.
- 저장 ACK가 로컬에 커밋되면 최신 확정 변경을 먼저 전송한다. 뒤따르는 상세 조회의 일시 실패는 이후 저장을 막지 않는다. 전송 실패 중 새 수행을 확정했으면 고정 요청으로 재확인하고 성공 후 최신 SNAPSHOT을 보낸다. 쿨다운과 원래 요청의 revision·본문·기기·epoch를 적용한다.
- IndexedDB는 서버 상세 사본보다 앞선 ACK 버전을 확인한다. 오래된 종료 응답으로 더 최신인 로컬 운동을 지울 수 없다. 유효한 최신 종료 응답은 기존 폐기 정책을 적용한다.
- 이전 반복·중량·유산소 참고값을 기다리는 동안 수동 입력과 세트 확정을 허용한다. 기존에 확인한 값과 명시 입력을 보존한다. 이전 수행 실패를 종목마다 토스트로 표시하지 않는다. 로컬 저장 오류와 사용자의 확인이 필요한 쓰기 상태에는 기존 운동 저장 피드백을 사용한다.

## 실제 DB 대조

HOMELAB에서 읽기 전용으로 실행하는 조회다. 결과에는 계정 이메일과 운동 입력값을 포함하지 않는다. 이 작업에서 HOMELAB 데이터베이스 접속과 iPhone IndexedDB 캡처는 확보하지 못했다.

```sql
BEGIN READ ONLY;
SELECT s.id, s.status, s.started_at AT TIME ZONE 'Asia/Seoul' AS started_kst,
       s.last_workout_synced_at AT TIME ZONE 'Asia/Seoul' AS last_sync_kst,
       s.last_snapshot_saved_at AT TIME ZONE 'Asia/Seoul' AS last_snapshot_kst,
       s.closed_at AT TIME ZONE 'Asia/Seoul' AS closed_kst, s.ended_at,
       s.writer_epoch, s.local_revision,
       count(p.id) FILTER (WHERE p.deleted_at IS NULL) AS saved_sets,
       count(p.id) FILTER (WHERE p.deleted_at IS NOT NULL) AS erased_sets
FROM workout_sessions s
LEFT JOIN performed_sets p ON p.session_id = s.id
WHERE s.user_id = '19ba717d-5187-4386-bdaa-89945b66be68'
  AND s.closed_at >= timestamptz '2026-12-17 23:00:00+09'
  AND s.closed_at < timestamptz '2026-12-17 23:20:00+09'
GROUP BY s.id
ORDER BY s.closed_at;
ROLLBACK;
```

## 검증 결과

| 조건 | 결과 |
| --- | --- |
| 정상 저장과 완료 취소 | PostgreSQL V83에서 타이밍이 있는 완료 → 취소 → 새 ID로 재수행 → 동일 revision ACK → FINISH를 확인했다. 취소 행에는 삭제 표식이 남고 실제 기록은 새 세트만 남았다. |
| 조회 503, 스냅샷 500ms 지연 | 스냅샷은 저장됐고 이전 수행 조회 실패는 입력을 막거나 자동 토스트를 띄우지 않았다. |
| 스냅샷 타임아웃 | 요청이 서버에 도달하기 전 타임아웃된 것을 확인했다. IndexedDB에 같은 요청과 후속 세트가 보존됐고 다음 완료를 계기로 두 세트가 서버에 반영됐다. |
| 오프라인 1분, 동결과 복귀, 새로고침과 브라우저 재실행 | Service Worker가 제공한 앱 셸에서 IndexedDB v5의 운동을 복원했다. 서버가 3세트를 가진 동안 브라우저가 5종목 × 3세트를 보존했다. |
| 재연결, 서버 커밋 후 응답 유실 | 앞선 요청과 같은 SHA-256의 본문이 중복 ACK를 받았다. IndexedDB와 PostgreSQL의 세트 15개에서 ID·종목·순번·반복·중량이 일치했다. 이후 FINISH를 확인하고 로컬 진행 사본이 정리됐다. |
| 권한·오래된 응답·자동 마감 | Chromium에서 앞선 ACK보다 오래된 종료 응답이 로컬 원본을 지우지 못했고, 새 종료 응답은 원본을 정리했다. Spring·PostgreSQL에서 공개 DEMO 10분과 일반 24시간, 중복·무변경 저장·조회로 기한이 늘어나지 않는 조건을 확인했다. 내부 개발 계정은 서버의 같은 24시간 분기를 사용한다. |

운동 저장·종료·이전 수행 집중 검사 160건과 Backend PostgreSQL 집중 검사 14건을 통과했다. TypeScript, 변경 파일 ESLint, 프로덕션·비공개 검수 빌드와 `git diff --check`를 확인했다. 마지막 Chromium 실행은 서버 로그아웃 확인과 프로필 정리까지 완료했다. 중간 실패에서 로그아웃을 확인하지 못한 합성 테스트 프로필은 보존했다. 광범위 회귀에서는 PWA FAST 756건 중 22건, Backend FAST 475건 중 6건이 실패했다. PWA의 심박 표시·Worker fixture·통계 등의 기대값과 Backend의 웹 테스트 구성·진단 수집 등은 추가 조사 범위다. 별도 운동 피드백 UI 검사에서 평균 심박 표시 기대값이 현행 기본 비활성 설정과 달랐다. 이번 격리 환경은 Chromium과 PostgreSQL 18.6을 사용했다. iPhone 및 실제 Cloudflare 경로에서 같은 장애 조건을 검증하지 않았다.

## 배포

- 공통 PC 4175·LAN HTTPS 4176을 v0.15.0에서 v0.15.5로 교체했다. Spring Health UP, 최신 v0.15.5·최소 v0.13.0, Worker `f47c61b81f5c6ca0dbc515f8` 및 정적 자산 해시 37개를 양쪽에서 확인했다. 이전 v0.15.0 진입 자산도 두 주소에서 응답했다. 기존 PostgreSQL 18.7·Flyway V83 볼륨을 재사용했다.
- HOMELAB 수동 배포용 ZIP에는 신규 서버 JAR과 v0.15.5 비공개 검수 PWA, 적용 안내 및 파일 해시가 들어 있다. Worker는 `9161c40efb63ca408d500ab0`이다. ZIP의 파일 52개와 정적 자산 해시 37개를 검증했다. 외부 검수 호스트의 공개 매니페스트는 v0.15.1을 반환했다.
- API·DB·IndexedDB 형식 변경이 없어 최소 v0.13.0의 선택 업데이트를 사용한다. 이 수정에 로컬 초기화가 필요하지 않다. 사고 iPhone 원본의 판독은 별도이며 해당 기기 저장소에는 접근하지 않았다.

<a id="phase-b-app-startup"></a>

## Phase B · 앱 시작과 버전 확인

- v0.15.5 공통 검수 게이트웨이 기록의 `/api/v1/app-version`, `/release.json`, `/sw.js`는 각각 4건이 모두 200이었다. 버전 API 응답은 11~27ms였다. 클라이언트는 정상 정책 응답 뒤에 릴리스와 Worker 등록·갱신을 기다렸고, Worker 실패도 버전 확인 오류로 표시했다. 시작·복귀·수동 확인은 진행 중인 요청을 공유하고 정책·릴리스를 병렬로 확인한다. 일시 장애는 실패한 조회만 한 번 다시 확인하고, 재연결 시 확인 간격을 기다리지 않는다. 마지막 유효 정책을 보존하고 새 응답으로 확인하기 전까지 최신 체크를 표시하지 않는다.
- 인증 복원 중 `unavailable`의 오류가 먼저 지워지면 기본 연결 오류 화면이 순간적으로 표시될 수 있었다. 최초 세션·CSRF 조회의 일시 장애를 한 번 재확인하고, 인증 또는 오프라인 운동 복원이 결정되기 전까지 최초 화면을 유지한다. 비로그인 401과 실제 복구 오류는 기존 화면으로 안내한다. 준비된 앱의 일반 백그라운드 복귀에는 인증 요청을 추가하지 않는다. 설정의 `오류 상세`는 앱 버전 행에서 공통 모달을 연다.
- PWA FAST는 758건 중 736건이 통과했다. 22건은 Phase A와 실패 테스트 이름이 일치했다. Phase A Backend FAST 결과의 6건은 `AppVersionControllerTests` 3건과 `HealthControllerTests` 2건의 `LocalCatalogLogin` 빈 구성 실패, `ObservabilityTests` 1건이다. Phase B에서 서버 소스를 수정하지 않았고 Backend FAST는 재실행하지 않았다. 실행 중인 Spring의 Health와 버전 정책은 두 로컬 주소에서 응답했으며 최소 미만 버전의 필수 판정도 확인했다.
- 격리 Chromium에서 400ms 응답 지연·503·연결 단절 및 복구, 최초 실행·새로고침·복귀, 미인증 401, 설정 재로드·오류 모달과 복사, 선택·필수 업데이트를 확인했다. 필수 업데이트 후에는 같은 진행 운동의 고정 스냅샷으로 동기화를 재확인하고 오프라인에서 운동을 다시 열었다. 운동 저장과 타이밍의 서버 집중 결과는 Phase A 기록을 재사용한다.
- PC 4175와 LAN HTTPS 4176은 v0.15.6과 Worker `ac4e3bf7a050dfcb795331c5`를 제공한다. 양쪽에서 Worker 자산 해시 37개와 v0.15.5의 진입 파일을 확인했다. 최소 지원 v0.13.0의 선택 업데이트이며 로컬 초기화는 필요하지 않다. 기존 PostgreSQL 18.7·Flyway V83 볼륨을 재사용했다. iPhone Safari와 홈 화면 PWA에서 최초 실행·복귀 중 화면 노출, 네트워크 전환과 오류 상세 복사는 실기기 검수 항목이다.
