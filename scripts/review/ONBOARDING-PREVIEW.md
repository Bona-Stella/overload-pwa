# 첫 운동·사용 가이드 검수

첫 루틴 등록부터 첫 운동까지의 홈 화면과 네 가지 [사용 가이드](../../docs/product/spotlight-guides.md)를 확인하는 방법입니다. 합성 데이터만 쓰며 로그인, 실제 API, 저장소를 사용하지 않습니다. 실제 계정으로 확인할 때만 [가이드를 켠 빌드](#guide-integration)를 씁니다.

## 화면 Preview에서 열기

`npm run review:lan`을 실행하고 `/common-ui-preview.html`의 `시작 화면·가이드`에서 고릅니다. 공통 검수 서버가 이미 떠 있으면 같은 경로를 그 주소에서 열어도 됩니다. [Preview 공통 규칙](../../docs/engineering/frontend.md#common-preview)

| 주소 | 확인할 것 |
|---|---|
| `?fixture=onboarding` | 첫 로그인, 루틴 생성·가져오기, 일정 설정, 휴식일, 운동 완료, 마지막 루틴 삭제, 조회 오류까지 11개 묶음의 82개 상태 |
| `?fixture=guide-lab` | 제품에 들어가는 네 가이드. `&guide=home\|routine\|workout\|records&step=<번호>`로 단계를 바로 엽니다 |
| `?fixture=spotlight` · `spotlight-routines` · `spotlight-workout` · `spotlight-records` | 가이드가 끝난 뒤의 실제 화면까지 이어 보는 시연 |

- 목록에서 상태를 누르면 데이터 입력 없이 그 화면이 바로 열립니다. 주소의 `scenario`가 상태를 뜻하므로 주소를 그대로 공유할 수 있고, 새로고침하면 처음 상태로 돌아갑니다. `&tier=FREE|PLUS|TEST`로 등급을 바꿉니다.
- 화면 가장자리의 **검수** 또는 `Alt+Shift+P`에서 이전·다음 상태, 초기화, 강조 다시 재생, 주소 복사를 씁니다.
- 바꾼 내용은 열린 탭의 메모리에만 있습니다. 실제 기기 간 동기화와 앱 설치는 여기서 확인할 수 없습니다.

상태를 더할 때는 [`onboarding-scenarios.ts`](../../tests/fixtures/review/onboarding-scenarios.ts)에 ID와 이름, 초기 데이터를 적습니다. 응답은 [`onboarding-data.ts`](../../tests/fixtures/review/onboarding-data.ts), 화면을 여는 데 필요한 조작은 [`onboarding-actions.ts`](../../tests/fixtures/review/onboarding-actions.ts)에 있습니다.

<a id="guide-lab"></a>

## 가이드만 따로 열기

`node tests/fixtures/review/guide-lab.mjs`를 실행하고 `http://127.0.0.1:4293/`을 엽니다. 임시 빌드를 쓰며 `Ctrl+C`로 닫으면 지워집니다. `다음`만 눌러 한 번, 강조된 곳을 직접 눌러 한 번 확인합니다.

목록에서 코드 로드 실패, 표시 전후 오류, 강조 대상이 잠깐 또는 영구히 사라지는 경우를 실행할 수 있습니다. `Alt+Q`는 취소, `Alt+U`는 강제 제거입니다.

<a id="manual-settings"></a>

설정의 `사용 가이드` 목록까지 보려면 `node tests/fixtures/review/guide-lab.mjs build <새 경로> settings`로 만든 화면을 엽니다.

| 키 | 상황 |
|---|---|
| `Alt+P` | 운동 보호 상태 전환 |
| `Alt+D` / `Alt+R` | 준비 지연 / 지연 해제 |
| `Alt+F` / `Alt+E` / `Alt+T` | 코드 로드 실패 / 표시 후 오류 / 강조 대상 사라짐 |
| `Alt+L` | 설정 화면 나가기와 돌아오기 |

<a id="guide-integration"></a>

## 실제 계정에 연결해 확인하기

일반 빌드에는 가이드가 꺼져 있습니다. 아래 명령만 [`entry.ts`](../../src/features/guides/entry.ts)를 실제 구현으로 바꿔 빌드합니다.

```sh
# Windows에서는 node_modules/.bin/vite.cmd를 사용한다.
node_modules/.bin/vite build --config scripts/review/guide-integration.ts --outDir <새 경로>
```

- [일회용 서버와 DB](../../../overload-server/docs/engineering/test-environment.md)에 새 계정과 새 브라우저 프로필로 연결합니다. 실제로 닫은 결과가 서버에 저장되고 한 번뿐인 다시 보기 안내도 쓰입니다.
- 일반 빌드와 같은 주소에 번갈아 설치하지 않습니다. 이 빌드는 배포하지 않습니다.
- 기기 동기화는 같은 계정의 프로필 두 개로, 탭 동기화는 한 프로필의 탭 두 개로 나눠 확인합니다. 전송 전 실패와 응답 유실도 따로 확인합니다.

## 자동 검사

| 명령 | 범위 |
|---|---|
| `node tests/fixtures/review/check-onboarding.mjs` | 82개 상태의 바로 열기와 주요 조작 |
| `node tests/fixtures/review/check-spotlight.mjs` | 강조와 말풍선의 포커스, 연속 탭, 정리 |
| `node --test tests/guide-account.test.mjs tests/guide-dispatch.test.mjs tests/guide-recovery.test.mjs` | 계정 상태, 시작 클릭 판단, 다시 보내기 |
| `node --test tests/guide-examples.test.mjs tests/manual-guide.test.mjs` | 예시 값과 설정 실행 조건 |
