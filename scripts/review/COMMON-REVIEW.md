# Overload 공통 검수 환경

`overload-pwa`와 `overload-server`를 같은 부모 폴더에 두고 두 저장소에서 Git Pull을 실행한다. Windows·macOS에는 Node.js 24+, npm, JDK 25, Docker Desktop의 로컬 Linux 엔진이 필요하다. npm·Gradle·Docker 이미지의 최초 다운로드에 네트워크가 필요하다. `JAVA_HOME`을 설치된 JDK 25로 설정한다. macOS에서는 `export JAVA_HOME="$(/usr/libexec/java_home -v 25)"`를 사용할 수 있다. Windows에서는 PowerShell에서 `$env:JAVA_HOME = '설치한 JDK 25 경로'`로 지정한다.

공통 검수 명령은 모두 PWA 저장소 루트에서 실행한다.

```sh
npm ci
npm run review:common -- check
npm run review:common -- start
npm run review:common -- status
npm run review:common -- stop
```

첫 `start`는 전용 named volume의 PostgreSQL에 최신 Flyway를 적용하고 모든 시나리오를 생성한다. 이후 `start`는 기존 검수 데이터와 표본 날짜를 재사용한다. 실행 터미널을 유지하고, 종료하려면 다른 터미널에서 `stop`을 사용한다. `stop`은 공통 검수 게이트웨이와 Spring, 이 실행이 소유한 PostgreSQL만 종료한다. 다음 실행에서는 동일 볼륨을 사용한다. 이미 실행 중인 다른 서비스의 포트가 충돌하면 `--port 4175`처럼 비어 있는 포트를 지정한다.

iPhone에서 검수하려면 같은 Wi-Fi의 PC IPv4 주소를 명시한다.

```sh
npm run review:common -- start --port 4175 --lan 192.168.0.20
```

예시 주소를 현재 PC의 Wi-Fi 주소로 바꾼다. OS 방화벽에서 필요한 TCP 포트를 사설 네트워크에 허용하고, Wi-Fi의 기기 간 접속이 가능한지 확인한다. 실행 출력의 PC·iPhone 주소를 열고 **검토 계정으로 로그인**을 누르면 `overload-review@example.invalid`의 합성 OTP로 실제 인증이 진행된다. iPhone 접속은 LAN HTTP 검수용이다. 설치형 PWA의 Service Worker 및 보안 쿠키 검수에는 신뢰된 HTTPS가 필요하다.

## 시나리오 추가와 초기화

```sh
npm run review:common -- stop
npm run review:common -- start --scenarios assessment,cardio
```

선택한 시나리오 중 이 DB에 아직 적용하지 않은 항목을 생성한다. 새 시나리오 적용 전에 계정의 운동을 종료한다. 이미 적용된 시나리오와 사용자 편집 상태는 유지된다. 시나리오를 더 추가할 때는 Backend의 `CommonReviewScenarios`에 정의하고, 선택 이름을 PWA 실행기의 목록과 이 안내에 추가한다.

명시적 초기화는 전용 볼륨을 새로 생성하고 최신 스키마와 Seed로 전환한다. 기존 전용 볼륨은 중지 상태로 보관한다. `--date`를 생략하면 서울 기준 실행일을 사용한다. 종료 운동은 기준일 1~6일 전으로 생성된다. `--scenarios`를 지정하면 필요한 항목만 생성한다.

```sh
npm run review:common -- stop
npm run review:common -- reset --scenarios all --date 2026-11-30
```

| 시나리오 | 검수 데이터 |
| --- | --- |
| `routines` | 웨이트·맨몸·러닝머신 혼합, 제조사와 PLATE·STACK·DUMBBELL·BODYWEIGHT 조합, 삭제 연습용 루틴, 제거·복원·재정렬 배치, 주간 일정, 맨몸 추가 부하 포함 종료 기록 |
| `assessment` | 동일 계획의 종료 기록, 첫 3세트 합계에 따른 Benchmark 선택, 후속 운동의 공식 평가, 60→62.5 kg 승인 근거, 최초 평가를 보존하는 세트 정정 |
| `cardio` | 러닝머신·실내 자전거·야외 러닝의 목표 및 심박·케이던스 범위, 직접 거리·계산 거리·미측정값·실제 경사도, 계단 및 기타 시간 기록, 유산소 정정과 수행·세션 삭제 |

## PC별 파일과 인증

Git으로 공유하는 것은 실행 스크립트와 합성 시나리오 정의다. DB는 Docker named volume에, 난수 자격 증명·시나리오 적용 상태는 PWA의 `.local-backups/common-review/`에, 검수 빌드는 `logs/common-review/`에 둔다. 이 파일들과 Docker 볼륨, 브라우저 프로필·IndexedDB는 PC에서만 사용한다. PC 간 이동 시 두 저장소를 Pull하고 먼저 `npm ci`를 실행한 뒤 위 명령을 사용하면 된다. 같은 표본 날짜가 필요하면 첫 실행 또는 초기화 때 같은 `--date`를 지정한다.

공통 실행기는 개인 `.env` 없이 실행한다. 상속된 `SPRING_*`, `OTP_*`, `RESEND_*`, `GOOGLE_*`, `AUTH_*`, `OVERLOAD_*`, `VITE_*` 값과 원격 Docker 설정은 별도 셸에서 해제한다. OTP 전달과 Seed는 격리 DB를 확인하는 Spring 테스트 클래스패스에 있으며, 검수용 프런트 빌드는 `logs` 아래에서만 제공된다. 예기치 않게 종료된 뒤 잠금이 남으면 `.local-backups/common-review/launcher.lock`에 기록된 PID가 종료된 것을 확인하고 그 잠금과 `active.private.json`만 제거한 뒤 재실행한다.
