# Overload 공통 검수 환경

실제 앱, Spring, PostgreSQL을 한 번에 실행해 직접 써 보는 환경입니다. 합성 데이터만 필요한 화면 확인은 [화면 Preview](../../docs/engineering/frontend.md#common-preview)를 사용합니다.

실행할 때마다 달라지는 버전, 주소, Worker 번호, 데이터 건수는 여기에 적지 않습니다. `status`로 확인하고 결과는 작업 보고에 남깁니다.

| 접속 | 주소 | 용도 |
| --- | --- | --- |
| PC | `http://127.0.0.1:4175/` | 일반 검수 |
| 같은 Wi-Fi의 iPhone | `https://<검수 PC의 사설 IPv4>:4176/` | Safari와 설치형 PWA. 검수 CA를 신뢰한 기기에서 열린다 |

## 준비

`overload-pwa`와 `overload-server`를 같은 부모 폴더에 두고 두 저장소를 최신으로 받습니다. Node.js 24 이상, npm, JDK 25, Docker Desktop의 Linux 엔진이 필요합니다. `JAVA_HOME`은 JDK 25를 가리켜야 합니다.

```powershell
$env:JAVA_HOME = '설치한 JDK 25 경로'
```

macOS에서는 `export JAVA_HOME="$(/usr/libexec/java_home -v 25)"`를 사용할 수 있습니다.

## 실행

모든 명령은 PWA 저장소 루트에서 실행합니다. 포트를 생략하면 4173을 쓰므로 공통 검수에는 `--port 4175`를 적습니다.

```sh
# 이미 실행 중인지 먼저 확인한다.
npm run review:common -- status

# 실행 중이 아닐 때만 시작한다.
npm ci
npm run review:common -- check --port 4175 --lan <사설 IPv4>
npm run review:common -- start --port 4175 --lan <사설 IPv4> --scenarios none

# 다른 터미널에서 종료한다. DB 볼륨은 보존된다.
npm run review:common -- stop
```

- `check`는 빈 포트를 검사합니다. 실행 중인 환경에는 `status`를 사용합니다.
- 시작한 뒤 `GET /api/v1/health`의 `UP`과 실제 DB의 Flyway 이력을 각각 확인합니다.
- 화면의 **검토 계정으로 로그인**은 기존 전용 계정의 실제 인증입니다. 자동화에서 반복해서 누르지 않습니다.
- 게이트웨이와 Spring은 이 PC의 프로세스로, PostgreSQL은 전용 Docker 컨테이너와 볼륨으로 실행합니다. 실행한 터미널은 열어 둡니다.

| 옵션 | 쓰임 |
| --- | --- |
| `--developer-baseline` | 91일 기준 이력을 가진 별도 볼륨으로 시작한다. 처음 한 번 데이터를 만들고 이후 재사용한다. `--date`, `--scenarios`와 함께 쓸 수 없다 |
| `--live-email` | 실제 메일을 보낸다. `--port 4175 --developer-baseline`과 함께 쓴다. 발신 키는 서버의 로컬 `.env`에서 읽는다 |
| `--minimum-supported-version` | 필수 업데이트를 확인할 때 최소 지원 버전을 지정한다 |
| `--reuse-frontend` | 앱을 다시 빌드하지 않는다. `.env.local`을 바꿨다면 쓰지 않는다 |
| `--exercise-demo` | 운동 영상 공급자를 실제로 호출한다. 승인된 한도에서만 쓴다 |
| `stop --replace-release` | 새 번들로 바꾸기 위해 멈출 때 쓴다 |

### 새 버전 제공

앱 번들은 `logs/common-review/frontend-<버전>`에 준비합니다. 이미 제공한 버전의 번들이 달라지면 버전을 올립니다. 이전 버전이 참조하는 해시 파일은 남기고, 서버의 최신 버전은 파일이 준비된 뒤 공개합니다. [버전과 배포](../../docs/engineering/pwa-updates.md)

### iPhone과 4176

4176은 4175를 전달하는 [로컬 TLS 연결](../catalog-review-tls.mjs)입니다. 공개 인증서와 iPhone 설치 프로필은 `logs/common-review/overload-4175-review-ca.cer`와 `logs/common-review/overload-4175-review-ca.mobileconfig`에 있습니다. 프로필을 설치하고 인증서 신뢰를 켠 뒤 Safari에서 HTTPS 주소를 열어 **홈 화면에 추가**합니다. 서버 인증서는 발급한 Wi-Fi 주소에서만 쓸 수 있고 2027-03-04에 만료됩니다. [Apple 인증서 신뢰 안내](https://support.apple.com/en-ie/102390)

사설 HTTP 주소로도 화면은 볼 수 있지만 설치형 PWA와 보안 쿠키는 확인할 수 없습니다.

## 자동 검수와 로그인 세션

- 자동 확인은 `npm run review:common -- smoke`를 사용합니다. 로그인하지 않고 공개 Health, 앱 버전, HTML·JS·CSS·Worker를 확인합니다. LAN HTTPS까지 보려면 `NODE_EXTRA_CA_CERTS`에 검수 CA의 PEM 경로를 지정하고 `--lan <사설 IPv4>`를 더합니다.
- 실제 로그인이 필요한 자동 검수는 별도 계정과 일회용 DB를 쓰는 [격리 실행](../../../overload-server/docs/engineering/test-environment.md#work08-isolated-sessions)으로 합니다.
- 자동화가 만든 세션은 같은 브라우저에서 정상 로그아웃으로 끝냅니다. 저장하지 않은 운동이 있거나 확인할 수 없으면 프로필을 남기고 실패로 기록합니다. 이미 열려 있던 사용자 세션과 다른 기기는 건드리지 않습니다.

## 시나리오 추가와 초기화

기존 표본을 재사용하는 일반 검수에서는 이 절의 명령이 필요 없다. 다음은 시나리오 추가 또는 별도의 데이터 초기화가 승인된 경우에 사용한다.

```sh
npm run review:common -- stop
npm run review:common -- start --port 4175 --lan <사설 IPv4> --scenarios assessment,cardio
```

선택한 시나리오 중 이 DB에 아직 적용하지 않은 항목을 생성한다. 새 시나리오 적용 전에 계정의 운동을 종료한다. 이미 적용된 시나리오와 사용자 편집 상태는 유지된다. 시나리오를 더 추가할 때는 Backend의 `CommonReviewScenarios`에 정의하고, 선택 이름을 PWA 실행기의 목록과 이 안내에 추가한다.

명시적 초기화는 전용 볼륨을 새로 생성하고 최신 스키마와 Seed로 전환한다. 기존 전용 볼륨은 중지 상태로 보관한다. `--date`를 생략하면 서울 기준 실행일을 사용한다. 종료 운동은 기준일 1~6일 전으로 생성된다. `--scenarios`를 지정하면 필요한 항목만 생성한다.

```sh
npm run review:common -- stop
npm run review:common -- reset --port 4175 --lan <사설 IPv4> --scenarios all --date 2026-11-30
```

| 시나리오 | 검수 데이터 |
| --- | --- |
| `routines` | 웨이트·맨몸·러닝머신 혼합, 제조사와 PLATE·STACK·DUMBBELL·BODYWEIGHT 조합, 삭제 연습용 루틴, 제거·복원·재정렬 배치, 주간 일정, 맨몸 추가 부하 포함 종료 기록 |
| `assessment` | 동일 계획의 종료 기록, 첫 3세트 합계에 따른 Benchmark 선택, 후속 운동의 공식 평가, 60→62.5 kg 승인 근거, 최초 평가를 보존하는 세트 정정 |
| `cardio` | 러닝머신·실내 자전거·야외 러닝의 목표 및 심박·케이던스 범위, 직접 거리·계산 거리·미측정값·실제 경사도, 계단 및 기타 시간 기록, 유산소 정정과 수행·세션 삭제 |

## PC별 파일과 인증

- Git으로 공유하는 것은 실행 스크립트와 합성 시나리오 정의뿐입니다. DB는 Docker 볼륨에, 난수 자격 증명과 적용 상태는 `.local-backups/common-review/`에, 검수 빌드는 `logs/common-review/`에 있습니다. PC마다 따로 만들어지며 옮기지 않습니다.
- 다른 PC에서 같은 표본 날짜가 필요하면 첫 실행이나 초기화 때 같은 `--date`를 지정합니다.
- 공통 실행기는 개인 `.env`를 읽지 않습니다. 고객지원 주소가 필요하면 PWA 루트의 `.env.local`에 `VITE_SUPPORT_EMAIL`을 적습니다. 빌드가 이 값만 읽습니다.
- 셸에 `SPRING_*`, `OTP_*`, `RESEND_*`, `GOOGLE_*`, `AUTH_*`, `OVERLOAD_*`, `ROUTINE_SHARE_*`, `VITE_*` 값이나 원격 Docker 설정이 남아 있으면 해제하고 실행합니다.
- 예기치 않게 종료된 뒤 잠금이 남으면 `.local-backups/common-review/launcher.lock`에 적힌 PID가 끝났는지 확인합니다. 끝났을 때만 그 잠금과 `active.private.json`을 지우고 다시 실행합니다.
