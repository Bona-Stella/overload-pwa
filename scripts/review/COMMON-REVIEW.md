# Overload 공통 검수 환경

**WORK 03-C-05-R01 · 루틴과 홈 스팟라이트 검수.** 2026-12-26 실행 중인 4175·4176에 Preview 해시 자산을 추가하고 진입 HTML을 교체했다. 진입 번들은 `common-ui-preview-CtjQtplB.js`다. 두 주소에서 Health UP, Preview 62개 일치, 제품 파일 42개와 Worker `8017ea5fe68a75f8f047ad1e`, 최신 v0.15.79·최소 v0.15.66 및 검수 DB 23개 테이블의 반영 직전·직후 지문을 확인했다. [검수 방법과 주소](ONBOARDING-PREVIEW.md#work-03-c-05-루틴-및-주간-일정-스팟라이트-가이드)

**WORK 03-C-05 · 루틴 및 주간 일정 스팟라이트 Preview.** [PC에서 시작](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight-routines&scenario=start) · [LAN HTTPS에서 시작](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight-routines&scenario=start) · [직접 주소와 검수 방법](ONBOARDING-PREVIEW.md#work-03-c-05-루틴-및-주간-일정-스팟라이트-가이드). 2026-12-25 중지된 공통 환경의 기존 컨테이너·볼륨과 초기화된 데이터셋을 확인하고 공식 실행기의 `--reuse-frontend`로 Preview를 갱신했다. 진입 자산은 `common-ui-preview-Dt5WvpG2.js`다. 두 주소에서 Health UP, Preview 62개 일치, 제품 42개와 Worker `8017ea5fe68a75f8f047ad1e` 유지, 최신 v0.15.79 및 최소 v0.15.66을 확인했다. PostgreSQL 18.7·Flyway V87에서 검수 대상 23개 테이블 지문이 중단 전·재기동 직전·반영 직후 일치했다.

**WORK 03-C-04-R01 · 스팟라이트 Preview 보완.** [PC에서 실행](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight&scenario=start) · [LAN HTTPS에서 실행](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight&scenario=start) · [목록 조작과 종료 검수](ONBOARDING-PREVIEW.md#work-03-c-04-첫-운동-스팟라이트-가이드). 2026-12-24 실행 중인 서버에 Preview 해시 자산을 먼저 추가하고 진입 HTML을 교체했다. 새 진입 자산은 `common-ui-preview-BQXlbCpI.js`다. 두 주소에서 Health UP 및 Preview 60개 일치, 제품 파일 42개와 Worker `8017ea5fe68a75f8f047ad1e` 유지, 앱·서버 최신 v0.15.79 및 최소 v0.15.66을 확인했다. PostgreSQL 18.7·V87의 검수 대상 23개 테이블 건수와 지문은 교체 전후 동일했다.

**WORK 03-C-04 · 첫 운동 스팟라이트 가이드 Preview.** [PC에서 실행](http://127.0.0.1:4175/common-ui-preview.html?fixture=spotlight&scenario=start) · [iPhone에서 실행](https://192.168.0.3:4176/common-ui-preview.html?fixture=spotlight&scenario=start) · [6개 상태와 조작](ONBOARDING-PREVIEW.md#work-03-c-04-첫-운동-스팟라이트-가이드). 2026-12-24에 실행 중인 공통 환경의 Preview만 갱신했다. 진입 자산은 `common-ui-preview-BhvzHTpS.js`다. 양쪽 Health UP, Preview 60개와 기존 제품 파일 42개 해시를 확인했다. 앱 v0.15.79, 최소 v0.15.66, Worker `8017ea5fe68a75f8f047ad1e`, PostgreSQL 18.7·V87의 검수 대상 23개 테이블 건수와 지문을 유지했다.

**현행 공통 검수 기록 — WORK 03-C-03-R02(2026-12-24).** PC 4175 HTTP, 동일 검수 호스트의 신뢰 CA 기반 LAN HTTPS 4176, PostgreSQL 18.7·Flyway V87, 앱 v0.15.79·최소 지원 v0.15.66이다. 아래 이전 포트·주소·버전은 해당 시점 이력 또는 실행 명령 예시다. 실행 직전 실제 주소, 컨테이너, Spring Health, Flyway 및 번들·Worker를 확인한다. [R02 적용 결과](#work03-c03-r02-common-review)

**WORK 03-C-P01 · 첫 운동 및 홈 상태 Preview.** 공통 UI Preview 목록에서 첫 로그인, 루틴 등록, 일정 적용, 운동 완료, 루틴 삭제 후 복구와 조회 실패를 시나리오별로 연다. [PC](http://127.0.0.1:4175/common-ui-preview.html?fixture=onboarding) · [LAN HTTPS](https://192.168.0.3:4176/common-ui-preview.html?fixture=onboarding) · [전체 시나리오와 조작·확장 안내](ONBOARDING-PREVIEW.md)

**WORK 03-C-P01-R01 · 재현 정확성.** 생성 성공 뒤 조회 실패의 홈과 완료 모달, 다른 기기 기록의 독립 삭제·정정, 설정 탭과 직접 진입 첫 표시를 보완했다. 제품 v0.15.79·최소 지원 v0.15.66의 공통 Preview에서 확인한다. [변경된 시나리오](ONBOARDING-PREVIEW.md#work-03-c-p01-r01)

`overload-pwa`와 `overload-server`를 같은 부모 폴더에 두고 두 저장소에서 Git Pull을 실행한다. Windows·macOS에는 Node.js 24+, npm, JDK 25, Docker Desktop의 로컬 Linux 엔진이 필요하다. npm·Gradle·Docker 이미지의 최초 다운로드에 네트워크가 필요하다. `JAVA_HOME`을 설치된 JDK 25로 설정한다. macOS에서는 `export JAVA_HOME="$(/usr/libexec/java_home -v 25)"`를 사용할 수 있다. Windows에서는 PowerShell에서 `$env:JAVA_HOME = '설치한 JDK 25 경로'`로 지정한다.

공통 검수 명령은 모두 PWA 저장소 루트에서 실행한다.

```sh
# 기존 실행을 먼저 확인한다.
npm run review:common -- status

# 실행이 없고 승인된 공통 환경을 시작할 때 사용한다.
npm ci
npm run review:common -- check --port 4175 --lan 192.168.0.9
npm run review:common -- start --port 4175 --lan 192.168.0.9
```

공통 검수 포트는 **4175**로 명시한다. 스크립트에서 `--port`를 생략하면 4173을 사용한다. 현재 PC 주소는 `http://127.0.0.1:4175/`, LAN은 `http://192.168.0.9:4175/`다. 다른 호스트에서 시작하면 그 PC의 사설 IPv4를 `--lan`으로 지정한다. `check`는 시작 전에 빈 포트를 검사하므로 실행 중인 4175에는 `status`를 사용한다. 실제 Spring `/api/v1/health`를 확인하고 **검토 계정으로 로그인**으로 기존 전용 계정의 합성 OTP를 사용한다. LAN HTTP는 사설 Wi-Fi 검수용이며 신뢰된 HTTPS가 필요한 iPhone 설치형 PWA·보안 쿠키 검증과 구분한다.

PostgreSQL 18.6 컨테이너와 현재 지정된 전용 named volume을 재사용한다. 최초 실행 또는 명시적인 초기화 때 최신 스키마와 새 전용 표본을 적용한다. 게이트웨이 Node와 Spring Java는 호스트 프로세스이며 Spring·제어·DB 포트는 상태를 확인한다. 기존 실행 터미널을 유지한다. 소유 환경을 종료할 때는 다른 터미널에서 `npm run review:common -- stop`을 사용한다. 표준 스크립트는 게이트웨이와 Spring 및 자신이 시작한 DB 컨테이너만 중지하며 볼륨은 보존한다. 2026-12-02 V55 전환 당시의 4175 실행에는 기존 DB 중지 호출을 건너뛰는 실행별 보호가 적용됐다. [환경과 적용 이력](../../../overload-server/docs/engineering/test-environment.md#공통-4175)

<a id="work02-e-review"></a>

공개 DEMO 권한을 정정한 v0.15.62를 같은 PC·LAN에 반영했다. 양쪽 Spring Health UP, 최신 v0.15.62, 최소 지원 v0.15.37, Worker `609d3a2c78b8b7307f10fc3b`, 정적 자산 40개와 v0.15.61 진입 자산 2개의 해시를 확인했다. 휴식 테스트는 새 기기 저장 키에서 기본 OFF로 시작한다. Flyway V86의 운동·수행 세트·주간 일정 프리셋 지문은 교체 전후 일치했다.

2026-12-22 WORK 02-E-01~02 검수본을 v0.15.60에서 v0.15.61로 교체했다. [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에서 Spring Health UP, Worker `d64aa0309afdb3772970763e`, 정적 자산 해시 40개와 직전 진입 자산 2개를 확인했다. 최소 지원 v0.15.37의 선택 업데이트이며 로컬 초기화가 필요 없다. 기존 Flyway V86과 운동 125건, 수행 세트 1,387건, 주간 일정 프리셋 3건의 교체 전후 지문이 일치했다. [구현 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

<a id="work02-d-review"></a>

## WORK 02-D-01~02 사용 제조사

v0.15.59에서 v0.15.60으로 교체했다. [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에서 Spring Health `UP`, 최신 v0.15.60, 최소 지원 v0.15.37, Worker `e116b145aac3576e176bb5d4`를 확인했다. 양쪽에서 정적 자산 40개 해시와 직전 버전 진입 파일 2개가 일치했다. 선택 업데이트이며 로컬 저장소 초기화가 필요 없다.

기존 PostgreSQL 18.7의 동일 클러스터에서 Flyway V86과 제조사·사용자 선택·루틴·일정·디로딩·운동 기록 등 16개 테이블의 교체 전후 지문이 일치했다. 운동 125건, 수행 세트 1,387건을 보존했고 교체 전후 진행 운동은 0건이다. 설정 변경과 미저장 루틴 동작은 격리된 응답과 Chromium 프로필에서 검증했다. [구현과 검증](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

<a id="work02-c-review"></a>

v0.15.59는 첫 운동 안내 문구에서 `달성률과` 뒤에 줄바꿈을 적용한다. PC 4175와 LAN HTTPS 4176의 Health `UP`, 최소 지원 v0.15.37, Worker `a9e341fc175eb66a1713adc3`을 확인했다. 배포된 프리뷰에서 줄바꿈을 검증했으며 기존 Flyway V86과 검수 데이터 지문이 일치했다.

공통 UI 프리뷰의 **주간 요약·빈 카드**에서 일반·디로딩 테마와 요약 상태를 선택한다. 첫 운동 완료 예시와 조회 실패의 새로고침으로 카드 전환을 확인한다. 루틴·운동 기록·주간 근육 계획·로그인 기기의 빈 카드를 같은 페이지에서 비교한다. 프리뷰는 합성 데이터를 사용한다. [PC 프리뷰](http://127.0.0.1:4175/common-ui-preview.html?fixture=record-cards) · [LAN HTTPS 프리뷰](https://192.168.0.3:4176/common-ui-preview.html?fixture=record-cards)

2026-12-22 WORK 02-C-01~02 v0.15.58을 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 반영했다. 직전 제공 버전은 v0.15.57이며 최소 지원 v0.15.37의 선택 업데이트다. 양쪽 Spring Health `UP`, Worker `f669530ab506f246523b5ea8`, 정적 파일 40개 해시와 직전 진입 파일 2개를 확인했다. 기존 PostgreSQL 18.7 클러스터와 Flyway V86, 운동 125건·웨이트 세트 1,387건을 포함한 8개 테이블의 교체 전후 지문이 일치했다. 로컬 저장소 초기화는 필요 없다. [구현과 검증](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

<a id="work02-b02-b05-review"></a>

2026-12-22 추가 피드백 v0.15.57을 PC 4175와 LAN HTTPS 4176에 반영했다. 루틴 선택 버튼의 일시적인 잠금 시 기존 스타일과 위치를 유지한다. 최소 지원 v0.15.37, Worker `4a19917c6ebf03f01fc895dc`, 양쪽 Health UP 및 정적 자산 SHA256 40개와 V86 확인 대상 14개 테이블 지문 일치를 확인했다.

2026-12-22 WORK 02-B-02~05 v0.15.56을 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 반영했다. 최소 지원 v0.15.37의 선택 업데이트다. 양쪽 Health UP 및 Worker `a3156dfb935905fb793d590f`, 정적 자산 SHA256 40개, 이전 진입 자산 2개를 확인했다. 기존 PostgreSQL 18.7·Flyway V86의 14개 확인 대상 테이블 지문이 교체 전후 일치했다. [모션 검증](../../docs/engineering/reports/WORK02-B02-B05-MOTION.md)

<a id="work02-b01-feedback-review"></a>

2026-12-22 WORK 02-B-01 사용자 검수 보완 v0.15.55를 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 반영했다. 최소 지원 v0.15.37의 선택 업데이트이며 로컬 초기화는 필요 없다. 양쪽 Spring UP, Worker `6b5a900caacbe671f560bf35`, 정적 자산 SHA256 40개와 이전 진입 파일 2개를 확인했다. 기존 PostgreSQL 18.7·Flyway V86에서 운동 125건, 수행 세트 1,387건, 루틴·프리셋·적용 일정 이력·디로딩·계정의 데이터 지문은 교체 전후 모두 일치했다. [구현 및 검증](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

<a id="work02-b01-review"></a>

2026-12-22 WORK 02-B-01 검수본 v0.15.54를 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 제공한다. 최소 지원 v0.15.37의 선택 업데이트이며 로컬 초기화는 필요 없다. 두 주소의 Spring Health UP, Worker `44d02970571633a93fd1b06c`, 정적 자산 SHA256 40개와 직전 진입 파일 2개를 확인했다. 기존 PostgreSQL 18.7·Flyway V86 클러스터의 운동 125건, 수행 세트 1,387건, 루틴 16건, 주간 일정 프리셋 3건, 디로딩 기간·루틴·배정, 계정의 건수와 지문은 교체 전후 동일하다. 실제 삭제 검증은 격리 합성 데이터에서 수행했다. [구현 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

<a id="work02-a04-review"></a>

2026-12-22 WORK 02-A-04 검수본 v0.15.53을 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 반영했다. 최소 지원 v0.15.37의 선택 업데이트이며 로컬 초기화는 필요 없다. 두 주소에서 Spring Health UP, Worker `f8ac600738e861764f7bb3d1`, 정적 자산 40개와 직전 진입 파일 2개의 해시를 확인했다. 기존 PostgreSQL 18.7·Flyway V86에서 운동 124건과 수행 세트 1,387건의 지문이 교체 전후 일치했다. [구현 및 검증](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

<a id="work02-a03-review"></a>

2026-12-22 WORK 02-A-03 검수본 v0.15.52를 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 반영했다. 최소 지원 v0.15.37의 선택 업데이트이며 로컬 저장소 초기화는 필요 없다. 양쪽에서 Spring Health UP, Worker `6f60794bd3332db7638530c7`, 정적 자산 40개와 직전 진입 파일 2개의 해시를 확인했다. 기존 PostgreSQL 18.7·Flyway V86을 재사용했으며 운동 123건과 수행 세트 1,384건의 지문이 교체 전후 일치했다. [구현 및 검증](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

<a id="work02-a02-review"></a>

2026-12-22 WORK 02-A-02 검수본 v0.15.51을 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 반영했다. 최소 지원 v0.15.37의 선택 업데이트이며 Worker `012b0b1046e9e6d34d3f6d5c`를 제공한다. 두 주소의 Spring Health UP과 동일 PostgreSQL 18.7·Flyway V86을 확인했다. 운동 123건, 수행 세트 1,384건과 확인 대상 계정·일정·디로딩 설정·세션 지문이 교체 전후 일치했다. 로컬 초기화는 필요 없다. [구현 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

<a id="second-work01"></a>

2026-12-22 WORK 02-A-01 검수본 v0.15.50을 [PC](http://127.0.0.1:4175/)와 [LAN HTTPS](https://192.168.0.3:4176/)에 반영했다. v0.15.49에서 최소 v0.15.37을 유지한 선택 업데이트다. Worker `d7a73002cd77f290ab86147c`와 두 주소의 Spring UP, 정적 자산 40개·직전 진입 자산 2개, Flyway V86과 7개 테이블 지문 일치를 확인했다. [운동 전송과 충돌 원본](../../docs/engineering/frontend.md#122-전송-및-중복-방지)

2026-12-21 [2차 WORK 01](../../docs/engineering/frontend.md#second-work01) 검수본 v0.15.49를 [PC](http://127.0.0.1:4175/)와 [신뢰 CA를 쓰는 LAN HTTPS](https://192.168.0.3:4176/)에 제공한다. 직전 검수본 v0.15.47에서 최소 v0.15.37을 유지했다. Worker `ec0c0bc1713e9826f078bc93`, 두 주소에서 Spring UP, 정적 자산 40개와 직전 진입 자산 2개, 라이선스 30개를 확인했다. PostgreSQL 18.7, Flyway V86, 운동·계정·세션 등 9개 테이블의 건수와 지문은 교체 전후 일치했다. [합성 완료 홈](https://192.168.0.3:4176/common-ui-preview.html?fixture=home-completion)과 [운동 진행 시연](https://192.168.0.3:4176/common-ui-preview.html?fixture=routine&tab=home&review=weight)은 로그인 없이 확인할 수 있다.

<a id="pwa-update-followup-review"></a>

2026-12-19 차기 업데이트 장애 복구 v0.15.42를 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 반영했다. 최소 지원 v0.15.37의 선택 업데이트이며 Worker `fabfeb9820a6651eceeee36d`, 양쪽 정적 파일 39개 해시와 직전 진입 파일 2개, Spring Health를 확인했다. Flyway V86과 검사한 9개 테이블의 지문이 교체 전후 일치했다. [후속 점검](../../docs/engineering/reports/PWA-UPDATE-RELIABILITY-2026-12-19.md#다음-배포-후속-점검)

<a id="pwa-update-reliability-review"></a>

2026-12-19 업데이트 전환 복구 v0.15.41을 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 반영했다. 최소 지원 v0.15.37의 선택 업데이트이며 Worker `e6c86e1263961c06f8b80a29`, 두 주소의 Spring Health UP, 정적 파일 39개 해시 및 직전 진입 파일 2개를 확인했다. 기존 Flyway V86 클러스터와 검사한 운동·계정·로그인 데이터 지문이 일치했다. [조사 및 검증](../../docs/engineering/reports/PWA-UPDATE-RELIABILITY-2026-12-19.md)

<a id="work-g04-review"></a>

2026-12-19 WORK G-04를 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 v0.15.40으로 반영했다. 최소 지원 v0.15.37의 선택 업데이트이며 Worker `4c4d1d98a9c8952a24658310`, 두 주소의 Spring Health UP, 정적 자산 39개 해시 및 이전 진입 자산 2개를 확인했다. 기존 PostgreSQL 18.7·Flyway V86의 검증 대상 데이터와 로그인 세션 지문이 일치했다. [구현 및 검증](../../docs/engineering/frontend.md#work-g04-deload-status)

<a id="work-g-review"></a>

2026-12-19 WORK G 1차를 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 v0.15.39로 반영했다. 최소 지원 v0.15.37의 선택 업데이트이며 Worker `a9564efa7f2d366f6ae2af45`, 두 주소의 Spring Health UP과 정적 자산 39개 해시, 이전 진입 자산 2개를 확인했다. 기존 PostgreSQL 18.7·Flyway V86 및 확인한 사용자·운동 데이터 지문은 일치한다. [코드·검증 현황](../../docs/engineering/frontend.md#work-g-settings-status)

<a id="work-f-review"></a>

2026-12-19 WORK F를 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 v0.15.37로 반영했다. 최신·최소 지원 버전은 v0.15.37이며 Worker ID는 `909c29937147dd77eca8d945`다. 기존 PostgreSQL 18.7을 재사용해 V86의 방식·분할 제약만 확장했다. 두 주소에서 Spring Health UP, 정적 자산 39개 해시, 기존 v0.15.36 진입 자산 및 라이선스 29개를 확인했다. [검증과 데이터 보존](../../docs/engineering/reports/WORK-F-SETTINGS-DELOAD.md)

WORK F 추가 검수 v0.15.38은 디로딩 설정의 값 위치 및 카드 상하 여백을 보정했다. PC·LAN 최신 v0.15.38, 최소 v0.15.37, Worker `eebeaf0aae9e0a3059e6a0de`, 정적 해시 39개 및 이전 진입 자산을 확인했다. 기존 PostgreSQL 18.7 / V86을 재사용한다.

앱 번들은 `logs/common-review/frontend-<버전>`에 준비한다. 기존 실행 버전이 참조하는 해시 자산을 유지하고, Spring 최신 버전과 번들 버전을 함께 확인한다. 이미 준비된 버전의 앱 번들이 달라지면 새 버전을 부여한 뒤 시작한다. [앱 버전 관리](../../docs/engineering/pwa-updates.md)

2026-12-19 WORK E 기록 및 통계 UI/UX는 [PC 4175](http://127.0.0.1:4175/)·[LAN HTTPS 4176](https://192.168.0.3:4176/)에서 전체 보기 중앙 정렬을 추가 반영한 v0.15.36, 최소 지원 v0.13.0으로 제공한다. 선택 업데이트이며 기존 PostgreSQL 18.7/Flyway V85와 운동·계획 데이터를 재사용한다. [기록 Common Preview](http://127.0.0.1:4175/common-ui-preview.html?work03=1)에서 운동 현황 및 성장 추적의 선택점, 주간 근육 통계의 기간과 달성률, 일반/디로딩 기록을 확인한다. [검증 현황](../../docs/engineering/frontend.md#work-e-record-status).

2026-12-19 WORK D 추가 검수 피드백으로 일반 루틴의 선택 날짜 상세 행을 제거했다. [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에서 v0.15.34를 제공한다. 최소 지원 v0.13.0의 선택 업데이트다. [검증 현황](../../docs/engineering/frontend.md#work-d02-d07-status)

2026-12-19 WORK D-02~07은 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에서 v0.15.33으로 제공한다. 최소 지원 v0.13.0의 선택 업데이트이며 기존 PostgreSQL 18.7·Flyway V85와 이전 진입 파일을 유지했다. [일반 루틴 Common Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=routines)에서 주간 일정과 루틴 생성 및 전체 편집을 시연할 수 있다. [검증 현황](../../docs/engineering/frontend.md#work-d02-d07-status)

2026-12-19 WORK D-01 홈 주간 일정의 태그 표시 수정은 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 v0.15.29로 제공한다. 최소 지원 v0.13.0의 선택 업데이트다. 기존 PostgreSQL 18.7·Flyway V85와 직전 검수 번들의 진입 자산을 유지했다. [검증 현황](../../docs/engineering/frontend.md#work-d01-home-week-status)

2026-12-19 WORK C는 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 v0.15.22를 제공한다. 최소 지원 v0.13.0의 선택 업데이트이며 기존 PostgreSQL 18.7·Flyway V85를 재사용한다. [변경과 검증 현황](../../docs/engineering/frontend.md#work-c-workout-ui-status)

2026-12-19 WORK C-R1 사용자 피드백을 같은 PC·LAN 환경에 v0.15.23으로 반영했다. 최소 지원 v0.13.0의 선택 업데이트이며 기존 전용 DB와 정적 구번들 자산을 유지했다. [수정·검증 현황](../../docs/engineering/frontend.md#work-c-r1-status)

2026-12-19 WORK C-R2 진행 운동·다중 창 검수 오류 수정은 PC 4175와 LAN HTTPS 4176에 v0.15.24로 제공한다. 최소 지원 v0.13.0 및 기존 DB를 유지했다. [수정·검증 현황](../../docs/engineering/frontend.md#work-c-r2-status)

2026-12-19 WORK C-R3 진행 중량 카드 정렬 수정은 PC 4175와 LAN HTTPS 4176에 v0.15.25로 제공한다. 최소 지원 v0.13.0 및 기존 DB를 유지했다. [수정·검증 현황](../../docs/engineering/frontend.md#work-c-r3-status)

2026-12-19 설치형 PWA 활성화 순서 수정은 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 v0.15.26으로 제공한다. 기존 DB를 사용하며 최소 지원 v0.13.0의 선택 업데이트다. [Worker 전환 절차와 검수](../../docs/engineering/pwa-updates.md#선택과-적용)

2026-12-18 v0.15.13부터 `--reuse-frontend`도 동일 소스의 Common Preview를 다시 빌드한다. Preview 문서의 `overload-preview-release`와 정적 진입 파일로 실제 제공 상태를 확인할 수 있다. 공식 검수는 [PC Common Preview](http://127.0.0.1:4175/common-ui-preview.html)와 [LAN HTTPS Common Preview](https://192.168.0.3:4176/common-ui-preview.html)를 사용한다. 4173은 같은 Preview 소스를 별도 합성 실행기로 제공한다. 버전 업데이트와 저장소·실제 인증 검증은 4175/4176의 제품 앱에서 수행한다. [검수 장애와 배포 확인](../../docs/engineering/reports/PRELAUNCH-PWA-STORAGE-INCIDENT-2026-12-18.md)

2026-12-18 공개 전 UI/UX 검수 A는 공통 PC 4175 및 LAN HTTPS 4176에 v0.15.14, 최소 지원 v0.13.0으로 제공한다. 4173·4175·4176의 공통 Preview 토스트와 조회 실패·새로고침 예시도 v0.15.14로 갱신했다. 기존 전용 PostgreSQL 18.7·Flyway V83을 재사용한다. [변경 및 검증 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

2026-12-18 공개 전 UI/UX 검수 B는 PC 4175와 LAN HTTPS 4176에 v0.15.15, 최소 지원 v0.13.0으로 제공한다. 4173·4175·4176의 Common Preview에서 `오류 안내·복구`와 `앱 업데이트` 예시를 제공한다. 기존 PostgreSQL 18.7 볼륨을 재사용했으며 재기동한 Spring에서 Flyway V85를 확인했다. [변경 및 검증 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

2026-12-18 공개 전 UI/UX 검수 C는 PC 4175와 LAN HTTPS 4176에 v0.15.16, 최소 지원 v0.13.0으로 제공한다. [홈 Common Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=home)의 검토 상태에서 `신규 사용자`와 `루틴만 등록됨`을 비교한다. 4173·4175·4176에서 같은 Preview를 제공하며 전용 PostgreSQL 18.7·Flyway V85를 사용한다. [변경 및 검증 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

2026-12-19 공개 전 UI/UX 검수 D는 PC 4175와 LAN HTTPS 4176에 v0.15.17, 최소 지원 v0.13.0으로 제공한다. [기록 Common Preview](http://127.0.0.1:4175/common-ui-preview.html?work03=1)에서 `운동 현황`과 `기록 조회 시연`의 빈 기록·정상·조회 오류를 확인한다. 4173·4175·4176의 동일 Preview와 기존 전용 PostgreSQL 18.7·Flyway V85를 사용한다. [변경 및 검증 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

2026-12-19 종료 권고 승인 오류 수정은 PC 4175·LAN HTTPS 4176의 Spring에 교체 반영했다. 기존 v0.15.17 산출물과 Worker `b49362e58814257107cddcbb`, 최소 지원 v0.13.0 및 전용 PostgreSQL 18.7·Flyway V85를 재사용했다. 두 서비스의 Health UP 및 4173·4175·4176의 동일 Preview를 확인했다. [검증 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

2026-12-15 WORK 16 공식 앱 아이콘은 v0.10.3으로 제공한다. [PC 4175](http://127.0.0.1:4175/)와 [iPhone HTTPS 4176](https://192.168.0.3:4176/)은 같은 Worker와 정적 셸을 제공하며, 최소 지원 v0.4.1의 선택 업데이트를 사용한다. 현재 4176 서버 인증서는 192.168.0.3에 발급되었고 2027-03-04 14:23:49 KST까지 유효하다. `logs/common-review/overload-4175-review-ca.mobileconfig`가 현재 검수 CA와 일치한다. [검증 및 실기기 항목](../../docs/engineering/reports/WORK16-PWA-ICONS.md)

2026-12-12 WORK 08 최종 마감에서 기존 PC 4175와 신뢰 CA를 사용하는 LAN HTTPS 4176에 v0.8.0을 배포했다. 서버 최신 지원은 v0.8.0, 최소 지원은 v0.4.1이다. 지원 범위의 기존 앱은 설정의 **버전 확인**에서 선택 업데이트를 적용할 수 있다. 배포 확인에는 공개 Smoke를 사용했다. [PC 4175](http://127.0.0.1:4175/) · [LAN HTTPS 4176](https://192.168.0.3:4176/) · [마감 검증](../../docs/engineering/reports/WORK08-PHASE-A-SESSION-AUDIT.md#work08-closeout)

2026-12-12 WORK 09 Phase B의 v0.8.1을 같은 PC·LAN과 기존 전용 볼륨의 Flyway V74에 적용했다. 최소 지원은 v0.4.1이며 선택 업데이트다. **설정 → 디로딩 설정**에서 수치를 편집한다. [Preview 설정](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings)에서는 동일 컴포넌트로 합성 저장·오류·충돌을 검수한다. [배포와 보존 확인](../../docs/engineering/reports/WORK09-PHASE-B-DELOAD-SETTINGS.md#version--deployment)

2026-12-13 WORK 09 Phase C의 v0.8.2를 같은 PC·LAN과 V74 볼륨에 적용했다. 설정에서 수정 가능한 행을 누르면 슬라이더가 열린다. 서버 최소 지원은 v0.4.1이다. [배포 및 검수 경로](../../docs/engineering/reports/WORK09-PHASE-C-DELOAD-SETTINGS-UI.md#버전과-검수-경로)

2026-12-13 WORK 09-R01의 v0.8.3을 같은 PC·LAN과 V74 볼륨에 적용했다. **설정 → 디로딩 설정**에서 카드별 초기화와 변경 수치 색상을 확인한다. 최소 지원 v0.4.1의 선택 업데이트다. [R01 검증 및 배포](../../docs/engineering/reports/WORK09-R01-DELOAD-SETTINGS-UI.md#검증-및-배포)

2026-12-13 WORK 09-R02의 v0.8.4를 같은 PC·LAN과 V74 볼륨에 적용했다. **설정 → 디로딩 설정**에서 카드 헤더, 오른쪽 수치와 슬라이더를 확인한다. 최신 지원은 v0.8.4, 최소 지원은 v0.4.1이며 선택 업데이트다. [일반 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings) · [디로딩 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings&deloadSettings=active) · [R02 검증 및 배포](../../docs/engineering/reports/WORK09-R02-DELOAD-SETTINGS-UI.md#검증-및-배포)

2026-12-13 WORK 09-R03의 v0.8.5를 같은 PC·LAN과 V74 볼륨에 적용했다. **설정 → 디로딩 설정**에서 슬라이더 펼침·접힘, 상세 하단 탭 숨김, 편집 푸터를 확인한다. 최신 지원은 v0.8.5, 최소 지원은 v0.4.1이며 선택 업데이트다. [R03 검증 및 배포](../../docs/engineering/reports/WORK09-R03-DELOAD-SETTINGS-MOTION.md#검증-및-배포)

2026-12-13 WORK 09-R04의 v0.8.6에서 사용자가 iPhone 설치형 PWA로 네 방식을 비교하고 B안을 선택했다. [R04 비교 이력](../../docs/engineering/reports/WORK09-R04-DELOAD-INTERACTION-COMPARISON.md)

2026-12-13 WORK 09 최종 v0.9.0을 같은 PC·LAN과 V74 볼륨에 적용했다. **설정 → 디로딩 설정**은 자체 FLIP을 사용한다. 최신 지원은 v0.9.0, 최소 지원은 v0.4.1이며 선택 업데이트다. [일반 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings) · [최종 배포와 검증](../../docs/engineering/reports/WORK09-CLOSEOUT.md)

2026-12-13 WORK 11 Phase B의 v0.9.1은 공통 PC 4175·LAN HTTPS 4176과 기존 V74 볼륨을 사용한다. 최신 지원 v0.9.1, 최소 지원 v0.4.1의 선택 업데이트다. `npm run review:common -- ops`는 루프백 Spring 내부 준비 상태와 지표를 조회한다. 현행 런처의 릴리스 교체에는 `npm run review:common -- stop --replace-release`를 사용해 같은 PostgreSQL을 유지한다. 일반 종료 시 해당 실행기가 시작한 DB만 중지하며, 새 운영 로그는 `logs/common-review/observability/`에 저장한다. 이전 로그는 별도 경로에서 조회한다. [실제 적용 결과](../../docs/engineering/reports/WORK11-PHASE-B-OBSERVABILITY.md) · [장애 분석 순서](../../docs/engineering/observability.md#운영자-확인-순서)

Phase B-R02에서 내부 조회는 실행별 전용 루프백 Actuator 포트로 이전했다. `ops`는 liveness·readiness·메트릭 이름을, `ops --meter hikaricp.connections.acquire`는 개별 Meter를 조회한다. 현재 PC 전용 4175와 LAN TLS 4176 구성에서 Backend를 교체할 때 먼저 기존 실행의 데이터셋과 DB ID를 확인한다. `stop --replace-release` 다음 현행 개발자 기준 데이터셋은 `start --port 4175 --developer-baseline --minimum-supported-version 0.4.1 --reuse-frontend`로 기동한다. 기존 TLS 릴레이가 LAN을 제공하므로 HTTP 리스너는 루프백을 사용한다. `--reuse-frontend`는 기존 release·worker·HTML의 ID를 대조하고 다시 빌드하지 않는다. [R02 적용 기록](../../docs/engineering/reports/WORK11-PHASE-B-R02-LIBRARY-ADOPTION.md)

## 자동 검수와 로그인 세션

- 공통 PC의 자동 Smoke Test는 `npm run review:common -- smoke`를 사용한다. LAN HTTPS도 확인하려면 Node 프로세스가 검수 CA를 사용하도록 `NODE_EXTRA_CA_CERTS`에 기존 CA PEM 경로를 지정하고 `--lan <현재 PC의 사설 IPv4>`를 추가한다. 실행 중인 환경의 공개 Health, 앱 버전, HTML·진입 JS/CSS·worker에 인증 없이 접근한다. **검토 계정으로 로그인**은 실제 인증이며 기존 내부 계정의 로그인 환경을 추가할 수 있다. 임시 Chromium에서 이 버튼을 반복 클릭하던 과거 공통 Smoke 스크립트는 재사용하지 않는다.
- 합성 UI는 Preview나 기존 응답 fixture로 확인한다. 실제 OTP·기기 목록·로그아웃이 필요한 자동 검수는 별도 계정과 실제 Spring·일회용 PostgreSQL을 사용하는 V22 브라우저 검증으로 실행한다. 예전 홈 검수 자동 스크립트도 새 일회용 홈 환경에서만 실행할 수 있다. 보존·재개 환경에서는 사용자 검수에 기존 브라우저를 사용한다.
- 자동화가 생성한 세션은 원래 브라우저에서 설정의 정상 로그아웃으로 종료하고, 서버가 그 세션의 인증을 거부하는지 확인한다. 오류·시간 초과에도 브라우저를 닫기 전에 이 경로를 시도한다. 미전송 여부, 세션 소유 또는 서버 응답을 확인할 수 없으면 프로필을 보존하고 실패를 기록한다. 이미 열린 사용자 세션과 다른 기기는 종료 대상에서 제외한다. [격리 실행과 폐기](../../../overload-server/docs/engineering/test-environment.md#work08-isolated-sessions) · [WORK 08 검증](../../docs/engineering/reports/WORK08-PHASE-A-SESSION-AUDIT.md#work08-phase-b)

## 계정 등급 UI 미리보기

PWA 저장소에서 `npm run review:lan`을 실행한 뒤 `http://127.0.0.1:4173/common-ui-preview.html`을 연다. 상단에서 TEST·FREE·PLUS를 선택하고 **설정·운동 종목**으로 이동한다. 설정의 내 계정 태그가 바뀌며, PLUS에서만 벤치 프레스의 가로 영상과 랫 풀다운의 세로 영상을 볼 수 있다. 영상은 로컬 검수 파일이다.

`?deload=1`의 시작 자격 미충족 및 완료 당일 사례에서 TEST와 FREE·PLUS의 시작 가능 여부를 비교한다. URL의 `tier` 값으로 등급을 직접 지정할 수 있으며 기본값은 FREE다. 가상 세션의 등급은 Preview 내부에서 유지된다. 실제 계정 로그인과 CDN 영상은 각각 별도로 검수한다. [자동 검수와 화면 너비](../../docs/engineering/frontend.md#2026-12-11-계정-등급-적용-현황)

공통 4175·4176에서도 `/common-ui-preview.html?deload=1&tier=TEST`를 연다. **7일차**에서 권장 기간을 확인하고 **8일차**, **9일차**, **10일차**에서는 안내의 **계속하기**를 누른다. **연장 일정 · 전체 휴식**과 **연장 일정 · 루틴 배정**을 선택해 홈과 루틴 탭의 가로·세로 일정, **주간 일정 편집**을 확인한다. Preview 배정은 브라우저 메모리의 합성 데이터에 저장된다.

<a id="work03-records"></a>

## WORK 03 기록 및 통계

`/common-ui-preview.html?work03=1`에서 **기록** 탭을 선택하고 **기록 모드**를 일반과 디로딩으로 바꾼다. 운동 현황에서 이전·다음 기간, 주간·월간, 세트·총중량, 막대 포커스와 운동명·별칭 검색을 확인한다. **전체 보기**에서 이전 달을 열면 여러 디로딩 기간이 보인다. 달력의 초승달, 현재 월 복귀, 더 오래된 완전 휴식 월 및 기간을 넘긴 전체 이력 검색을 확인한다. 이전 달의 미측정 회차 상세에는 전체 운동 시간 `0:00`이 표시된다. 이 경로는 브라우저 메모리의 합성 표본을 사용한다.

실제 검수 계정에서 디로딩 보기의 **기록** 탭을 열고 **이번 주 요약**, 네 운동 분석 메뉴, 최근 기록·전체 이력·기록 상세를 확인한다. 홈에서 일반과 디로딩 보기를 오가며 요약을 대조한다. 두 보기에서 운동 현황과 전체 운동 이력의 달력을 열어 초승달, 오늘 이후의 비활성 날짜, 이전 달 조회와 현재 월 복귀를 확인한다. 달력이 열리면 배경 조작이 잠기며 닫기·바깥 클릭·Escape로 복귀한다.

이전 달의 실제 운동 상태와 미기록 점을 확인하고 달력을 열고 닫을 때 배경 위치를 대조한다. 달력 화살표로 주차 수가 다른 월을 오갈 때 상단 조작 위치가 고정되는지 확인한다. 전체 운동 이력에서 후보를 선택해 `전체기간 조회`와 검색 결과가 함께 표시되는지, 선택을 해제하면 이전 월이 복원되는지 확인한다. 달력에서 이전 달 날짜를 선택해 해당 월의 목록을 연다.

`/common-ui-preview.html?work03=1&tab=home`의 **디로딩 분석** 스위치를 켠다. **디로딩 분석 진행률**에서 2/8주·4/8주·5/8주·8/8주를 오가며 홈 헤더의 진행 막대와 초승달 색상을 확인한다. 8/8주에서 스위치를 끄면 파란 초승달이 돌아오고, 다시 켜면 기존 진행률이 복원된다.

최종 승인된 WORK 03의 마감 버전은 v0.5.0이며 최소 지원 v0.4.1의 선택 업데이트다. 기존 Windows 개발자 환경을 `npm run review:common -- start --port 4175 --developer-baseline --minimum-supported-version 0.4.1`로 시작하고, 기존 4176 HTTPS 리스너를 사용한다. 런처는 서버 최신·최소 지원 버전과 번들을 확인한다.

<a id="work05-transitions"></a>

## WORK 05 디로딩 화면 전환

사용자가 v0.6.2를 최종 승인해 WORK 05를 v0.7.0으로 마감했다. [PC 4175](http://127.0.0.1:4175/)와 [iPhone용 LAN HTTPS 4176](https://192.168.0.3:4176/)의 최신 지원은 v0.7.0, 최소 지원은 v0.4.1이다. 설정의 **버전 확인**에서 선택 업데이트를 적용한다. 실제 iPhone Safari와 설치형 PWA 적용은 미확인이다. [최종 마감 검증](../../docs/engineering/reports/WORK05-PHASE-A-SCREEN-TRANSITIONS.md#work05-closeout)

이미 활성 디로딩이 있는 계정이라면 설정에서 홈으로 이동해 최근 운동이 포함된 첫 화면을 확인한다. 홈에서 **보기 전환**으로 일반 최근 기록을 확인하고 디로딩 보기로 돌아온 뒤 **기록 → 운동 현황**에서 첫 화면의 기간 이동을 확인한다.

기존 [기록 Preview](http://127.0.0.1:4175/common-ui-preview.html?work03=1)에서 **기록 모드 → 디로딩 → 운동 현황**을 선택할 수 있다. [디로딩 홈 Preview](http://127.0.0.1:4175/common-ui-preview.html?deload=1&tier=TEST)에서는 기존 합성 기간의 홈과 일정을 확인할 수 있다. 실제 조회 지연과 오류는 격리 자동 검사에서 재현했다. [전환 기준과 검증](../../docs/engineering/screen-transitions.md#work05-transitions)

### R01~R03 Preview

- **검색**은 [기록 Preview](http://127.0.0.1:4175/common-ui-preview.html?work03=1)의 **운동 현황**, **성장 추적** 또는 최근 이력의 **전체 보기**에서 연다. 입력창과 바깥을 번갈아 누르고 검색어·부위·범위를 바꾸거나 검색어를 지운다. 결과 하나를 선택해 연결된 화면을 확인한다.
- **디로딩 최초 시작**은 [디로딩 Preview](http://127.0.0.1:4175/common-ui-preview.html?deload=1&tier=TEST)의 **디로딩 상태 → 시작 자격 미충족 → 디로딩 시작 계획**에서 확인한다. **완전 휴식**을 선택하고 **이 일정으로 미리보기**를 누른다. 계획을 아래로 스크롤한 뒤 **디로딩 시작**을 누르면 홈의 첫 표시가 맨 위에서 열린다.
- **웨이트 카드**는 [일반 루틴 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=routines)에서 **+ 새 루틴 → + 웨이트 종목 추가** 또는 기존 루틴의 **편집**으로 연다. [디로딩 Preview](http://127.0.0.1:4175/common-ui-preview.html?deload=1&tier=TEST)에서는 **진행 중 · 미수행 → 루틴**에서 같은 조작을 한다. 제조사·부하 방식과 세트·반복의 열 정렬을 보고 드롭다운과 숫자 휠을 열어 본다.

같은 Preview 경로를 iPhone용 LAN HTTPS 주소에서 열 수 있다. [R01~R03 검증 결과](../../docs/engineering/reports/WORK05-PHASE-A-SCREEN-TRANSITIONS.md#work05-r01-r03)

<a id="work06-weight-card"></a>

## WORK 06 진행 중량 카드

`/common-ui-preview.html?fixture=routine&tab=home&review=weight`에서 **운동 시작 → 준비운동 완료**를 누른다. 벤치 프레스에서 승인 중량을 확인하고 **중량 변경**에서 값을 바꿔 **오늘만 변경**으로 적용한다. **운동 시작하기**를 누르면 한쪽 원판이 사라진다. **기구 세팅 메모**를 다시 열어도 한쪽 원판은 표시되지 않는다.

같은 운동에서 **운동·세트 편집 → + 다음 종목 추가 → 바벨 스쿼트 → 편집 닫기**를 눌러 미승인 상태를 확인한다. 값을 오늘만 적용하면 보조 문구와 한쪽 원판이 갱신된다. 브라우저의 뒤로 가기 또는 이 주소를 다시 열어 홈으로 돌아간 뒤 **검토 상태 → 디로딩 진행 중**을 선택한다. 회복 운동을 시작하고 준비운동을 완료해 디로딩 문구를 확인한다. Preview는 합성 데이터를 사용한다.

2026-12-12 사용자가 v0.5.1 검수 결과를 최종 승인해 WORK 06을 v0.6.0에서 마감했다. 기존 [PC 4175](http://127.0.0.1:4175/)와 [iPhone용 LAN HTTPS 4176](https://192.168.0.3:4176/)에서 같은 앱과 Spring Health를 확인했다. 최신 지원은 v0.6.0이며 최소 지원 v0.4.1의 선택 업데이트를 적용한다. iPhone Safari 및 홈 화면 설치형 앱의 실제 적용은 미확인이다. [마감 검증 결과](../../docs/engineering/frontend.md#work06-closeout)

## 2026-12-09 디로딩 미리보기 검수

Mac의 기존 공통 검수 볼륨을 백업하고 `--scenarios none`으로 재사용했다. PostgreSQL 18.6에서 Flyway V1~V69 성공 69건을 확인했다. PC 4175와 기존 LAN HTTPS 4176이 최신 앱과 Spring Health `UP`을 제공한다. 양쪽 Chromium에서 검토 계정 OTP 로그인 후 디로딩 일정 미리보기까지 확인했다. iPhone Safari와 설치형 PWA의 실기기 검수는 별도다.

### developer 공식 기준 데이터 검수

`npm run review:common -- start --port 4175 --lan 192.168.0.9 --developer-baseline`으로 별도 Mac 검수 볼륨을 선택한다. 이 볼륨의 첫 실행은 2026-12-07 기준 이력과 카탈로그 6판으로 `developer@overload.test`를 준비한다. 이후 같은 명령으로 시작하면 해당 볼륨과 검수 중 변경을 재사용한다. 기존 공통 볼륨은 플래그 없이 시작하면 선택된다. 볼륨을 전환할 때 기존 실행을 `stop`으로 종료한다. [기준 이력과 환경 경계](../../../overload-server/docs/engineering/test-environment.md#2026-12-09-mac-developer-기준-이력)

**검토 계정으로 로그인**을 누르거나 `developer@overload.test`를 입력해 Mac 전용 고정 OTP를 사용한다. 고정 코드는 개발자 볼륨의 `developer-otp.private`에 보관하고 다시 시작할 때 재사용한다. PC는 4175 HTTP, 같은 Wi-Fi의 iPhone은 기존 신뢰 CA로 4176 HTTPS에 접속한다.

## 2026-12-04 통합 검수 실행

V57 실행 이력이다. 현행 접속과 V58 전환 결과는 [L-02 전환](#2026-12-04-l-02-v58-전환)을 따른다.

이전 전용 V55 볼륨은 중지했으며 표준 `reset`으로 생성한 새 PostgreSQL 18.6 볼륨에 기준일 2026-12-04의 `all` 시나리오를 초기화했다. 기존 `overload-review@example.invalid` 계정은 화면의 **검토 계정으로 로그인**으로 접속한다. 이 표본은 L-02에서 같은 볼륨으로 V58에 올렸다.

| 접속 | URL |
|---|---|
| PC | `http://127.0.0.1:4175/` |
| 같은 Wi-Fi의 iPhone Safari | `http://192.168.0.9:4175/` |
| 로컬 HTTPS 및 설치형 PWA | `https://192.168.0.9:4176/` |

4176은 로컬 전용 TLS 리스너로 4175를 전달한다. 공개 인증서와 iPhone 설치 프로필은 각각 `logs/common-review/overload-4175-review-ca.cer`와 `logs/common-review/overload-4175-review-ca.mobileconfig`에 있다. iPhone에서 프로필을 설치한 뒤 인증서 신뢰를 켜고, Safari에서 HTTPS 주소를 열어 **홈 화면에 추가**한다. 서버 인증서는 한국 시각 2027-01-03 00:46에 만료되며 현재 Wi-Fi 주소에 발급됐다. [Apple 인증서 신뢰 안내](https://support.apple.com/en-ie/102390) · [홈 화면 웹 앱](https://support.apple.com/en-az/guide/iphone/iphea86e5236/26/ios/26)

PC와 모바일 폭 Chromium에서 실제 OTP, 홈·루틴·기록·설정과 기본 API를 확인했다. HTTPS에서는 실제 운동 시작과 종료 요약, 활성 Service Worker와 설치 요건을 확인했다. iPhone 실기의 인증서 신뢰 및 설치·실행은 별도 검수 항목이다. [DB 적용 결과](../../../overload-server/docs/engineering/test-environment.md#common-review-v57)

## 2026-12-04 L-02 V58 전환

- 실행 중인 V57 전용 볼륨과 로컬 실행 포인터를 대조하고 V57 백업을 일회용 DB에 복원했다. 기존 볼륨을 재사용해 V58과 최신 PWA를 같은 실행으로 전환했다. 진행 중인 서버 운동은 0건이었다. 운동 50건·웨이트 세트 111건, 계정 설정, 루틴·일정·기록·메모가 전환 직후 백업의 값과 일치했다.
- 이전 로컬 포인터가 현재 실행을 가리키지 않아 전용 볼륨의 메타데이터를 복구했다. 초기화 완료 파일의 값은 `ready`다. 빈 파일로 시작했을 때 기존 검수 시나리오 일부가 다시 실행돼 주요 데이터의 동일성을 백업과 확인했다. 이후 표본을 재사용할 때 새 시나리오가 필요 없으면 `start --port 4175 --lan 192.168.0.9 --scenarios none`을 사용한다.
- PC HTTP `http://127.0.0.1:4175/`, 같은 Wi-Fi HTTP `http://192.168.0.9:4175/`, 설치용 HTTPS `https://192.168.0.9:4176/`을 사용한다. HTTPS는 기존 로컬 CA를 신뢰한 기기에서 열린다. Spring Health와 인증서의 주소·체인을 확인했다. 4176 Chromium의 검토 계정으로 로그인해 가변 목록을 저장·재조회하고, 목표 8회·실제 4회인 시험 세트에 23초를 적용했다. 전용 검수 운동을 종료해 기록을 확인하고 기존 휴식 목록과 알림 값을 복원했다. iPhone Safari와 홈 화면 앱에서의 실제 키보드·휠·휴식 복귀 검수는 남아 있다. [FRONT 구현](../../docs/engineering/frontend.md#l02-variable-rest-handoff)

### 4176 HTTPS 접속 제한 확인

- 4175의 상태와 현재 Wi-Fi 주소를 확인한다. 4176 리스너가 해당 주소에 연결돼 있는지 대조하고, `.local-backups/common-review/lan-tls/ca.pem`을 지정한 HTTPS 요청으로 인증서의 IP와 신뢰 체인, `/api/v1/health` 응답을 확인한다.
- 4175 HTTP에서 4176의 첫 화면으로 이동할 때 HTTPS 게이트웨이는 로컬 네트워크의 최상위 `GET /` 문서 탐색을 허용한다. 교차 출처 API·OTP·POST·프레임 요청과 관리 경로는 차단한다. 4176 설정을 적용할 때는 검수용 TLS 프록시만 재시작한다.
- iPhone에서 인증서 경고가 나오면 `logs/common-review/overload-4175-review-ca.mobileconfig`를 iPhone으로 전송한다. **설정 → 프로파일이 다운로드됨 → 설치**를 선택하고, **설정 → 일반 → 정보 → 인증서 신뢰 설정**에서 **Overload 4175 Local Review CA**의 전체 신뢰를 켠다. Safari의 새 탭에서 HTTPS 주소를 열고, 설치형 검수는 Safari 공유 메뉴의 **홈 화면에 추가**를 사용한다. [프로파일 설치](https://support.apple.com/ko-kr/102400) · [인증서 신뢰](https://support.apple.com/ko-kr/102390) · [홈 화면 웹 앱](https://support.apple.com/ko-kr/guide/iphone/iphea86e5236/27/ios/27)

<a id="m02-m03-common-v59"></a>

### 2026-12-04 M-02·M-03 V59 전환

- 이 PC의 기존 검수 볼륨은 V40이었다. 전환 전 백업을 복원한 별도 PostgreSQL에서 V41~V59 적용과 운동·세트 보존을 확인한 뒤 같은 전용 볼륨을 `--scenarios none`으로 시작했다. 전환 후 사용자·로그인 신원·대표 연락처·루틴·프리셋 및 운동 9건·세트 19건을 대조했다.
- PC HTTP는 `http://127.0.0.1:4175/`, LAN HTTP는 `http://192.168.0.3:4175/`, LAN HTTPS는 `https://192.168.0.3:4176/`이다. 이 PC의 공개 로컬 CA 프로파일은 위 경로에서 사용한다. 격리 Chromium은 종료하고 공통 검수 앱은 시연용으로 유지한다. [BACKEND 전환 결과](../../../overload-server/docs/engineering/test-environment.md#m02-m03-common)

<a id="n03-common-v60"></a>

### 2026-12-04 N-02·N-03B V60 전환

- 이 실행 호스트의 기존 V58 볼륨은 PostgreSQL 18.6이며 사용자 1명, 루틴 25개, 운동 51건, 수행 세트 112개였다. 전환 전 백업을 일회용 PostgreSQL에 복원해 V59·V60을 적용하고 20개 관련 테이블의 행 수와 지문을 대조했다. 기존 볼륨을 `--scenarios none`으로 재사용했으며 전환 직후 기존 지문이 일치했다.
- 4175의 최신 UI에서 전용 검수 계정으로 파일을 다운로드하고 새 루틴을 가져와 조회했다. 시험으로 추가한 루틴만 정상 API로 논리 삭제하고 기존 활성 목록과 일치함을 확인했다.
- PC의 `http://127.0.0.1:4175/`, 같은 Wi-Fi의 `http://192.168.0.9:4175/`, 신뢰된 CA로 연결하는 `https://192.168.0.9:4176/`을 확인했다. HTTP 및 HTTPS의 Spring Health는 UP이다. 공통 앱은 검수용으로 실행 중이며 Safari와 홈 화면 앱의 실기기 파일 조작은 검수 대기다.

<a id="n04b-common-v61"></a>

### 2026-12-04 N-04B 공통 V61 전환

- 기존 V60 볼륨을 백업한 뒤 일회용 PostgreSQL 18.6에 복원했다. 복제본에서 V61을 한 건 적용하고 기존 휴식 설정과 운동 데이터를 포함한 32개 테이블의 행 수·지문을 대조했다. 공통 실행은 기존 볼륨과 서명 키를 재사용하고 `--scenarios none`으로 FRONT와 BACKEND를 함께 갱신했다. 전환 후 동일한 PostgreSQL 클러스터, 32개 테이블 및 서명 키의 일치를 확인했다.
- PC `http://127.0.0.1:4175/`, 같은 Wi-Fi `http://192.168.0.9:4175/`, 신뢰 CA의 `https://192.168.0.9:4176/`에서 최신 앱을 검수한다. 두 리스너의 Spring Health가 `UP`이다.
- 공통 393px Chromium에서 검수 계정으로 로그인해 설정 초기화 상세, 최종 확인 취소와 기존 루틴 파일 내보내기를 확인했다. 공통 초기화 POST는 0건이었다. 이 실행은 실기기 검수용으로 유지한다. [FRONT 검증](../../docs/engineering/frontend.md#n04b-workout-reset-handoff)

<a id="n05b-common-v62"></a>

### 2026-12-04 N-05B 공통 V62 전환

- 공통 V61의 기존 PostgreSQL 18.6 볼륨과 클러스터를 확인하고 백업을 임시 DB에 복원했다. V62 한 건을 검증한 뒤 기존 볼륨과 루틴 파일 HMAC 키를 재사용하고 `--scenarios none`으로 FRONT와 BACKEND를 함께 시작했다. V62 적용 후 공통 로그인 세대와 기존 신원의 시작 세대는 0이다. 인증 신원·계정·운동 데이터를 포함한 39개 기존 테이블의 행 수와 지문, V1~V61 체크섬과 서명 키 지문이 일치했다.
- PC `http://127.0.0.1:4175/`, 같은 Wi-Fi의 `http://192.168.0.9:4175/`, 신뢰 CA를 쓰는 `https://192.168.0.9:4176/`에서 Spring Health `UP`을 확인했다. 공통 393px Chromium에서 기존 검수 계정 로그인, 설정의 회원 탈퇴 상세, 최종 확인과 취소를 확인했다. 공통 탈퇴 DELETE·전체 초기화 POST는 0건이며 실제 삭제는 격리 V62 합성 계정으로 검증했다. 공통 실행은 검수용으로 유지한다. [FRONT 검증](../../docs/engineering/frontend.md#n05b-account-withdrawal-handoff)

## 시나리오 추가와 초기화

기존 표본을 재사용하는 일반 검수에서는 이 절의 명령이 필요 없다. 다음은 시나리오 추가 또는 별도의 데이터 초기화가 승인된 경우에 사용한다.

```sh
npm run review:common -- stop
npm run review:common -- start --port 4175 --lan 192.168.0.9 --scenarios assessment,cardio
```

선택한 시나리오 중 이 DB에 아직 적용하지 않은 항목을 생성한다. 새 시나리오 적용 전에 계정의 운동을 종료한다. 이미 적용된 시나리오와 사용자 편집 상태는 유지된다. 시나리오를 더 추가할 때는 Backend의 `CommonReviewScenarios`에 정의하고, 선택 이름을 PWA 실행기의 목록과 이 안내에 추가한다.

명시적 초기화는 전용 볼륨을 새로 생성하고 최신 스키마와 Seed로 전환한다. 기존 전용 볼륨은 중지 상태로 보관한다. `--date`를 생략하면 서울 기준 실행일을 사용한다. 종료 운동은 기준일 1~6일 전으로 생성된다. `--scenarios`를 지정하면 필요한 항목만 생성한다.

```sh
npm run review:common -- stop
npm run review:common -- reset --port 4175 --lan 192.168.0.9 --scenarios all --date 2026-11-30
```

| 시나리오 | 검수 데이터 |
| --- | --- |
| `routines` | 웨이트·맨몸·러닝머신 혼합, 제조사와 PLATE·STACK·DUMBBELL·BODYWEIGHT 조합, 삭제 연습용 루틴, 제거·복원·재정렬 배치, 주간 일정, 맨몸 추가 부하 포함 종료 기록 |
| `assessment` | 동일 계획의 종료 기록, 첫 3세트 합계에 따른 Benchmark 선택, 후속 운동의 공식 평가, 60→62.5 kg 승인 근거, 최초 평가를 보존하는 세트 정정 |
| `cardio` | 러닝머신·실내 자전거·야외 러닝의 목표 및 심박·케이던스 범위, 직접 거리·계산 거리·미측정값·실제 경사도, 계단 및 기타 시간 기록, 유산소 정정과 수행·세션 삭제 |

## PC별 파일과 인증

Git으로 공유하는 것은 실행 스크립트와 합성 시나리오 정의다. DB는 Docker named volume에, 난수 자격 증명·시나리오 적용 상태는 PWA의 `.local-backups/common-review/`에, 검수 빌드는 `logs/common-review/`에 둔다. 이 파일들과 Docker 볼륨, 브라우저 프로필·IndexedDB는 PC에서만 사용한다. PC 간 이동 시 두 저장소를 Pull하고 먼저 `npm ci`를 실행한 뒤 위 명령을 사용하면 된다. 같은 표본 날짜가 필요하면 첫 실행 또는 초기화 때 같은 `--date`를 지정한다.

공통 실행기는 개인 `.env`의 자동 주입을 끈다. 검수 앱 빌드에 공개 고객지원 주소가 필요하면 PWA 루트의 `.env.local`에 `VITE_SUPPORT_EMAIL`을 설정한다. 빌드가 이 키만 읽어 PC 4175와 LAN HTTPS 4176이 공유하는 번들에 반영한다. `--reuse-frontend`로 기존 번들을 재사용할 때는 설정 변경이 적용되지 않는다. 상속된 `SPRING_*`, `OTP_*`, `RESEND_*`, `GOOGLE_*`, `AUTH_*`, `OVERLOAD_*`, `ROUTINE_SHARE_*`, `VITE_*` 값과 원격 Docker 설정은 별도 셸에서 해제한다. OTP 전달과 Seed는 격리 DB를 확인하는 Spring 테스트 클래스패스에 있으며, 검수용 프런트 빌드는 `logs` 아래에서만 제공된다. 예기치 않게 종료된 뒤 잠금이 남으면 `.local-backups/common-review/launcher.lock`에 기록된 PID가 종료된 것을 확인하고 그 잠금과 `active.private.json`만 제거한 뒤 재실행한다.


공통 실행기는 검수 데이터셋별 서명 키를 기존 비공개 상태 디렉터리에 생성해 재시작에 재사용한다. 백엔드는 기존 실행 구성과 함께 키를 표준 입력으로 전달받는다. 검수 게이트웨이는 루틴 파일 요청에 V60 API의 6,000,000바이트 상한을 적용한다. [루틴 파일 검증 및 상태](../../docs/engineering/frontend.md#n02-n03b-routine-file-status)

<a id="work-h-review"></a>

## WORK H 운동 진행 애니메이션

v0.15.43을 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 제공한다. 서버 최신 지원은 v0.15.43, 최소 지원은 v0.15.37로 선택 업데이트다. 두 주소에서 Spring Health, 문서 버전, Worker `688061aac881c59511c2597d`, 정적 자산 39개 해시와 직전 진입 파일 2개를 확인했다. 기존 PostgreSQL 18.7 클러스터의 Flyway V86을 사용한다. [구현·검증 현황](../../docs/engineering/frontend.md#work-h-motion-status)

전환 전후 운동 106건과 수행 세트 1,310건, 사용자·루틴·일정·디로딩 및 세션 속성 지문이 일치했다. 로그인 기기 29행과 Spring 세션 46행이 유지됐으며, 두 세션 표의 전체 지문은 달라졌다. 최근 접속·인증 각 1건과 같은 기간 신규 로그인 0건을 확인했다. 로컬 운동 저장소 초기화가 필요하지 않다.

<a id="work-h08-h10-review"></a>

### WORK H 후속 · v0.15.44

[PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 v0.15.44를 제공한다. 최소 지원 v0.15.37의 선택 업데이트이며 양쪽 Spring Health UP, Worker `aafee0977ffcaebc5fdcfbe5`, 정적 파일 39개 해시와 이전 진입 자산 2개를 확인했다.

기존 PostgreSQL 18.7·Flyway V86 클러스터의 운동 108건·수행 세트 1,329건과 사용자·루틴·일정·운동 설정·디로딩 데이터의 지문이 일치했다. 진행 운동은 교체 전후 0건이다. 로그인 기기 29행(최근 인증 시각 제외)과 세션 속성 104행의 지문도 일치하고 로그인 기기 29건의 Spring 세션 연결을 확인했다. Spring 세션 46행 중 인증 세션 29행·익명 세션 17행이 있으며 접근 및 만료 시간 제외 전체 지문에는 차이가 있다. 최근 신규 로그인은 없었다. 기존 저장소 초기화가 필요하지 않다. [구현·검증](../../docs/engineering/frontend.md#work-h08-h10-status)

<a id="work-h-start-direction-review"></a>

### WORK H 홈 시작 방향 · v0.15.45

[PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 제공한다. Worker `e31cda27ebc87daaef4eedfb`, Spring Health UP, 정적 자산 39개 해시 및 이전 진입 자산 2개를 확인했다. 최소 지원 v0.15.37의 선택 업데이트다. Flyway V86, 운동 113건·수행 세트 1,345건을 유지했다. 교체 확인 중 진행 운동 한 건이 01:14:02에 정상 FINISHED로 확정되어 해당 운동 표의 지문이 달라졌다. 수행 세트·계정·루틴·일정·디로딩·로그인 기기 및 세션 속성의 확인 지문은 일치했고 로그인 기기 29건의 세션 연결을 확인했다.

<a id="work-h-finish-direction-review"></a>

### WORK H 종료 요약 방향 · v0.15.47

[PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)에 v0.15.47을 제공한다. 최소 지원 v0.15.37의 선택 업데이트다. 두 주소에서 Spring Health UP, Worker `62671a99fd994a4673e57ea3`, 정적 자산 39개 해시 및 이전 진입 자산 2개를 확인했다. v0.15.46의 Worker는 `3b82b85ef2e702e4563d4299`였으며 최종 번들은 정적 분석 보완을 포함한다. 두 교체 모두 기존 Flyway V86과 검수 데이터·로그인 지문·진행 상태가 일치했다.

## WORK 02-F 공통 검수 · 2026-12-22

공통 검수의 PostgreSQL 18.7을 V86에서 V87로 전환했다. 운동 125건·수행 세트 1,387건·루틴 17건·주간 프리셋 3건·로그인 기기 29건·세션 속성 105건과 신원 소유 정보의 전후 지문이 일치했다. [PC](http://127.0.0.1:4175/)와 [LAN HTTPS](https://192.168.0.3:4176/)에서 Spring UP, v0.15.64, Worker `ce6568c62d83c457168cc080`, 정적 파일 40개 해시를 확인했다. v0.15.62에서 최초 전환한 v0.15.63의 Google 가입 종료 상태를 정리한 후 최종 번들을 교체했다. 구 인증 계약 종료로 최소 지원은 v0.15.37에서 v0.15.64로 상향했다. 미전송 운동 및 IndexedDB 초기화는 없다. 실메일·실제 Google·iPhone·운영 전환은 수행하지 않았다.


## WORK 02-F-03 공통 검수

2026-12-22. v0.15.64에서 v0.15.65의 1차 검수본을 거쳐 휠 활동 및 실제 운동 헤더 안내를 반영한 v0.15.66을 제공했다. [PC 4175](http://127.0.0.1:4175/) · [LAN HTTPS 4176](https://192.168.0.3:4176/)의 Spring Health UP, 최신·최소 지원 v0.15.66, Worker `4c15040d61705c595660fd05` 및 각 출처의 정적 해시 40개를 확인했다. 필수 업데이트이며 IndexedDB 초기화는 없다. 기존 PostgreSQL 전용 볼륨, Flyway V87, 운동 125건·수행 세트 1,387건·진행 운동 0건을 전후 확인했다. 공통 개발자 검수는 기존 계정 환경으로 유지했다. 공개 DEMO 로그인 및 만료 경계는 일회용 PostgreSQL과 격리 Chromium에서 검증했으며 별도의 정지된 15184 환경, iPhone 실기기 및 HOMELAB에는 적용하지 않았다. [PWA 인증](../../docs/engineering/authentication.md#work-02-f-03-공개-demo-이용-시간)

## WORK 02-G 공통 실메일 검수

기존 초기화된 developer 검수 환경에서 `start --port 4175 --developer-baseline --live-email --minimum-supported-version 0.15.66`을 사용한다. 이 모드는 새 합성 표본을 생성하지 않는다. 기존 PC 4175와 LAN TLS 4176에서 같은 검수 앱을 연다. 실행기는 WORK 16 실연동에서 승인한 로컬 Backend `.env`의 `OVERLOAD_RESEND_API_KEY`와 기존 승인 발신 주소를 사용한다. 키는 실행기의 비공개 표준 입력을 통해 Spring으로 전달한다. 일반 주소의 OTP는 계정·CSRF·발급 제한 등 제품 계약을 통과해야 한다. developer의 고정 검수 코드와 공개 DEMO는 기존 로그인 흐름을 사용한다.

검수자는 로그인 화면에서 직접 관리하는 이메일을 입력해 가입 또는 로그인한다. 로그인 뒤 **설정 → 계정 설정**에서 기존 주소로 재인증하고 직접 관리하는 새 주소로 이메일 변경 코드를 요청한다. 변경 종료 후 기존 이메일의 보안 알림을 확인한다. 공통 서버에서도 실제 발송은 검수자가 화면에서 요청한다.

2026-12-22 · 최신 v0.15.67, 최소 지원 v0.15.66, Worker `43f1a1576cb101f3833ba628`. PC와 LAN TLS에서 Spring UP 및 문서·Worker·정적 파일 해시 263개를 확인했다. 두 출처에서 CSRF 없는 요청 401, 정상 CSRF의 잘못된 주소 400, 교차 출처·검수 메일함의 모르는 challenge 403을 확인했다. 실발송 준비는 서버 sender의 ready 확인을 통과했으며 메일 수신은 검수자가 직접 확인한다. 같은 PostgreSQL 18.7/V87에 운동 125건, 수행 세트 1,387건, 진행 운동 0건을 유지했고 정상 일별 검토가 12/21까지 진행됐다.

2026-12-22 · 실발송 검수 중 Resend가 중복 표시명이 결합된 from 필드를 HTTP 422로 거절했다. 공통 실행기의 `OVERLOAD_RESEND_FROM_EMAIL`을 주소 `auth@notify.comma.my`로 정정했으며 서버 sender가 표시명을 한 번 추가한다. 발신 주소에 이미 표시명이 있는 경우 준비 상태에서 거절하도록 검사한다. 제품 프런트 번들은 기존 v0.15.67을 재사용한다.

발신 정정 후 JDK Temurin 25.0.5로 공통 실행기를 다시 기동하여 기존 V87 DB, 4175 Spring Health UP, 최신 v0.15.67 및 최소 v0.15.66을 실행기의 통합 준비 검사로 확인했다. 추가 LAN HTTP 검사는 자동 권한 검토 시간 초과로 수행하지 못했다. 실제 발송은 검수자가 요청해 확인한다.

## WORK 02-H 인증 Preview

공통 Preview의 **로그인·인증·계정 설정**에서 상태를 선택한다. PC는 `http://127.0.0.1:4175/common-ui-preview.html?authAccount=1`, 신뢰된 LAN TLS는 `https://192.168.0.3:4176/common-ui-preview.html?authAccount=1`이다. 일반·디로딩 테마, 이메일 로그인·Google 가입과 연결·계정 설정·기기 관리 상태를 제품 컴포넌트로 검토한다. 예시 코드 `123456`은 합성 값이며 메모리 전용 fixture에서만 검증한다. 실제 인증 API, 메일 발송, Google 탐색, DB와 사용자 세션 쓰기를 사용하지 않는다. 제품 앱의 배포 번들에는 검수 페이지를 포함하지 않는다.

2026-12-22 · v0.15.68. PC·LAN HTTPS 모두 Spring UP, 최신 v0.15.68·최소 v0.15.66, 인증 Preview HTTP 200과 버전 표식을 확인했다. Worker `912b68cc9bac2af22ccd63f2`, 기존 Flyway V87을 사용한다.

인증 디자인 추가 검수는 `?authAccount=1&scenario=proof-code`처럼 상태를 직접 열 수 있다. `theme=deload`를 추가하면 디로딩 테마로 시작한다. 주요 상태는 `google-enter`, `google-enter-valid`, `google-existing`, `google-requesting`, `proof`, `proof-sending`, `proof-code`, `proof-resend`, `proof-limited`, `proof-verifying`, `change`, `change-sending`, `change-code`, `change-resend`, `change-limited`, `change-verifying`, `google-unlink`다. Preview의 1분 경과 버튼으로 재전송 영역 전환을 확인한다.

2026-12-22 · 인증 디자인 Preview v0.15.69를 기존 실행 중인 4175 게이트웨이에 정적 Preview 자산과 HTML로 갱신하고 Edge에서 재인증 카드 표시를 확인했다. 제품 v0.15.68의 release 및 Worker는 계속 사용 중이다. 제품 v0.15.69 교체 요청은 자동 권한 검토 시간 초과로 실행되지 않았으며 LAN HTTPS 재확인과 Chromium computed style 검사도 남아 있다.

## WORK 02-I 계정 단계 전환

2026-12-22 · v0.15.70으로 최초 반영 후 빠른 연속 전환을 보완한 최종 v0.15.71을 [PC 4175](http://127.0.0.1:4175/) 및 [신뢰 LAN HTTPS 4176](https://192.168.0.3:4176/)에서 제공한다. 최소 지원 v0.15.66의 선택 업데이트다. Worker `99c8a8e21da27e371c05d7d0`, 양쪽 정적 해시 40개와 v0.15.70 진입 자산 2개, Spring Health UP, V87 데이터 지문 일치를 확인했다.

[PC 계정 Preview](http://127.0.0.1:4175/common-ui-preview.html?authAccount=1&scenario=account-no-proof) · [LAN 계정 Preview](https://192.168.0.3:4176/common-ui-preview.html?authAccount=1&scenario=account-no-proof)에서 `계정 · 재인증 필요, Google 미연결` 또는 `계정 · 재인증 필요, Google 연결됨`을 선택한다. 이메일 변경 및 Google 연결·해제를 시작하고, 합성 OTP `123456`으로 다음 단계와 완료·취소를 확인한다. 1분 경과 버튼으로 코드 재전송, 타이머와 같은 단계의 상태 갱신도 검토한다. 실메일이나 외부 Google 이동 없이 메모리 내에서 동작한다. [구현·검증 현황](../../docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

후속 깜빡임 개선 v0.15.72를 같은 PC·LAN 검수 서버에 반영했다. 최소 지원 v0.15.66, Worker `425259e1442f1483002a82be`, 각 출처 정적 해시 40개·직전 진입 자산 2개 및 Spring Health UP, 동일 V87 데이터 지문을 확인했다. `slowAccount=1`을 추가한 [PC 지연 응답 Preview](http://127.0.0.1:4175/common-ui-preview.html?authAccount=1&scenario=proof-code&slowAccount=1) 및 [LAN 지연 응답 Preview](https://192.168.0.3:4176/common-ui-preview.html?authAccount=1&scenario=proof-code&slowAccount=1)에서 인증 요청에 500ms 지연을 두고 이전 화면이 유지된 뒤 바로 다음 단계로 이어지는지 검토할 수 있다.

## WORK 03-A-01 앱 시작 화면 Preview

2026-12-22 · [PC 4175](http://127.0.0.1:4175/common-ui-preview.html?fixture=welcome) · [신뢰 LAN HTTPS 4176](https://192.168.0.3:4176/common-ui-preview.html?fixture=welcome). 공통 UI Preview 메뉴의 **앱 시작 화면**을 선택해 루틴 관리·운동 기록·성장 분석·디로딩을 스와이프하거나 점으로 선택한다. 시작하기·데모 체험하기·이용약관·개인정보 처리방침은 합성 선택 안내를 표시한다. 디자인 승인 대기 상태다.

기존 실행 중인 V87 검수 환경에 Preview 자산과 HTML을 반영했다. 제품 v0.15.72·최소 지원 v0.15.66·Worker `425259e1442f1483002a82be`를 유지한다. 양쪽 Health UP 및 Preview HTML·정적 자산 56개, 제품 진입 자산·문서·Worker·release 5개의 SHA-256을 확인했다. 새 Preview 진입 파일은 `common-ui-preview-Bnkb6mIB.js`다. Chromium에서 320×568, 360×640, 393×852, 430×932, 1280×900 배치 및 수동 이동을 확인했다. 실제 iPhone 검수는 사용자 디자인 검수 범위다.

PC 4175의 배포된 페이지에서 Chromium 검사를 통과했다. LAN 4176은 기존 검수 CA를 명시한 HTTPS 클라이언트에서 56개 Preview 파일과 5개 제품 파일을 확인했다. 격리 Chromium은 해당 로컬 CA를 신뢰하지 않아 브라우저 탐색이 차단됐다. iPhone에서는 기존 검수 CA의 신뢰 설정이 필요하다.

## WORK 03-A-02 앱 시작 화면 시연 Preview

2026-12-23 · [PC 4175](http://127.0.0.1:4175/common-ui-preview.html?fixture=welcome) · [신뢰 LAN HTTPS 4176](https://192.168.0.3:4176/common-ui-preview.html?fixture=welcome). WORK 03-A-01의 승인된 배치를 사용하며 루틴 관리·운동 기록·성장 분석·디로딩을 약 5초씩 자동 시연하고 마지막 완료 카드에서 멈춘다. 점, 방향키, 스와이프 또는 자동 진행 중지 버튼을 사용하면 자동 전환이 종료되고 직접 선택한 카드의 시연을 볼 수 있다. 동작 줄이기에서는 완료 카드가 즉시 표시된다. 최종 디자인 승인 대기 상태다.

공통 실행 중인 V87 환경의 Preview HTML과 정적 자산을 독립 갱신했다. 제품 v0.15.72, 최소 지원 v0.15.66, Worker `425259e1442f1483002a82be`를 유지한다. 새 Preview 진입 파일 `common-ui-preview-Nb_Z_noK.js`, PC 및 기존 검수 CA 기반 LAN HTTPS에서 Spring Health UP, Preview HTML·자산 56개 및 제품 파일 5개의 SHA-256 일치를 확인했다.

최종 PC 4175에서 393×852 실제 자동 시연 및 수동 조작 영상을 캡처하고, 320×568·360×640·430×932·1280×900의 배치와 모션을 확인했다. 정렬 완료 기준 5초 표시 및 약 0.3초 이동을 실측했다. 기존 LAN CA가 신뢰된 iPhone에서 동일 Preview를 열어 최종 디자인을 검수한다.

## WORK 03-A-03 시작 화면 모션

공통 Preview의 `?fixture=welcome`에서 다음 항목을 검수한다. A-02의 자동 진행 중지 버튼은 일시정지·재생 버튼으로 바뀌었다.

- 1주차 일정 7~13일에서 2주차 일정 14~20일로 자동 순환한다. 회전 중에도 월요일 운동과 카드 제목이 남는다.
- 마지막 세트가 8→9→10회로 올라가며 완료 체크와 진행률이 이어진다. 8주차 60kg 도달 후 +10kg이 한 번 강조된다.
- 일반 운동의 파란 달이 민트색으로 바뀌고 60kg·3세트·10회와 추천 50kg·2세트·8회를 비교한다.
- 각 장에서 시연 중 멈추고 5초 이상 기다려 화면이 유지되는지 확인한다. 재생하면 남은 구간이 이어진다. 직접 이동·자동 종료·동작 줄이기에서는 재생 제어가 숨겨진다.
- 320px부터 큰 글씨까지 확인하고 iPhone Safari와 설치형 PWA에서 회전, 숫자, 체크, 차트, 디로딩 전환을 각각 멈췄다가 재생해 본다.

2026-12-23 · [PC 4175](http://127.0.0.1:4175/common-ui-preview.html?fixture=welcome) · [신뢰 LAN HTTPS 4176](https://192.168.0.3:4176/common-ui-preview.html?fixture=welcome). 최종 Preview 진입 자산 `common-ui-preview-BpqwEN-d.js`, 제품 v0.15.72·최소 v0.15.66·Worker `425259e1442f1483002a82be`를 확인했다. PC와 기존 검수 CA 기반 HTTPS 양쪽의 Health UP, Preview HTML·자산 56개 및 제품 파일 5개 해시를 확인했다. 기존 V87 실행을 유지했다. 실제 PC Chromium의 자동 시연과 각 장 진행 중 정지·재생, 수동 조작, 320×568·360×640·393×852·430×932·1280×900 배치 및 인증 회귀를 통과했다. 393px 자동 시연·정지/재생/직접 조작 영상은 실제 공통 Preview 캡처로 준비했다. iPhone Safari/PWA와 최종 디자인 검수는 대기 중이다.

### WORK 03-B 실제 시작 화면과 인증

2026-12-23 · [PC 앱](http://127.0.0.1:4175/)과 [LAN HTTPS 앱](https://192.168.0.3:4176/)에 v0.15.73, Worker `a14c6cb623adcaf3fb6bd7e9`, 최소 지원 v0.15.66의 선택 업데이트를 제공한다. [독립 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=welcome)도 제공한다. 기존 로컬 검수 CA로 양쪽 Spring Health·앱 버전·정적 파일 해시를 확인했다. 기존 PostgreSQL 18.7·Flyway V87과 운동 125건, 수행 세트 1,387건, 루틴 17건의 행 수를 유지했다. 격리 PostgreSQL 18.6·Flyway V87에서 공개 데모 직접 로그인 후 60kg 3회 1세트 실제 운동을 종료하고 데이터베이스의 `FINISHED`와 세트를 확인했다. 공통 실행 환경에서는 검수 계정으로 자동 로그인하거나 운동을 기록하지 않았다. [인증 진입 정책](../../docs/engineering/authentication.md#work-03-b-시작-화면과-인증-진입)

<a id="work03-c-common-review"></a>

### WORK 03-C-01~02 홈의 첫 운동 진입

2026-12-23 · [PC 앱](http://127.0.0.1:4175/)과 [LAN HTTPS 앱](https://192.168.0.3:4176/)에 v0.15.74, Worker `212a011e47616b68f4b6d684`, 최소 지원 v0.15.66의 선택 업데이트를 제공한다. 양쪽 Spring Health `UP`, 앱·Worker·정적 자산 40개 해시와 [공통 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=welcome)의 공개 진입 자산을 확인했다. PostgreSQL 18.7·Flyway V87에서 회원 2명, 루틴 17개, 일정 프리셋 5개, 운동 125건, 세트 1,387개, 인증 세션 30개의 사전·사후 지문이 같다. 실행기와 Spring을 공식 절차로 교체하고 같은 검수 볼륨과 기존 TLS 구성을 사용한다. 실제 가입과 운동 쓰기는 일회용 환경에서 검증했다. [홈 상태와 구현](../../docs/engineering/frontend.md#work03-home-setup-status)

<a id="work03-c-r01-common-review"></a>

### WORK 03-C-01~02-R01 홈 온보딩 보완

2026-12-23 · v0.15.74에서 v0.15.75로 교체했다. PC 4175와 LAN HTTPS 4176에서 Spring Health `UP`, Worker `ac06ae4e6244aca81e4a9c3f`, 정적 자산 40개와 공통 Preview 자산을 확인했다. 최소 지원 v0.15.66의 선택 업데이트이며 로컬 초기화는 필요 없다. 동일 PostgreSQL 18.7·Flyway V87 및 대상 23개 테이블의 건수와 지문이 일치했다. 비교 대상에는 회원 2명, 기기 인증 세션 30개, Spring 세션 54개, 루틴 18개, 일정 프리셋 5개, 운동 125건이 포함된다. [홈 구현](../../docs/engineering/frontend.md#work03-home-setup-status)

<a id="work03-c-r02-common-review"></a>

### WORK 03-C-01~02-R02 홈 전환과 마지막 루틴 재등록

2026-12-24 · v0.15.75에서 v0.15.76으로 교체했다. PC 4175와 LAN HTTPS 4176에서 Spring Health `UP`, Worker `d36d1b1e9838a64d16dec980`, 정적 자산 40개와 직전 진입 자산 2개, 공통 Preview 자산을 대조했다. PC Chromium에서 제어 Worker 응답과 Preview 테마 전환을 확인했다. LAN은 검수 CA를 명시해 HTTPS 응답을 확인했다. 최소 지원 v0.15.66의 선택 업데이트이며 로컬 초기화는 필요 없다. PostgreSQL 18.7·Flyway V87 및 회원·운동·세션을 비롯한 23개 테이블의 교체 전후 건수와 지문이 일치했다. [홈 전환 구현](../../docs/engineering/frontend.md#work03-home-setup-status)

<a id="work03-c03-common-review"></a>

### WORK 03-C-03 운동 종료 후 홈 복귀

2026-12-24 · [PC 앱](http://127.0.0.1:4175/)과 [LAN HTTPS 앱](https://192.168.0.3:4176/)의 v0.15.76을 v0.15.77로 교체했다. 양쪽 Spring Health `UP`, Worker `e419cc9afd9a177bdfc441b9`, 정적 자산 40개, 공통 Preview 56개 및 직전 진입 자산 2개를 해시로 확인했다. 최소 지원 v0.15.66의 선택 업데이트이며 로컬 초기화는 필요 없다. 동일 PostgreSQL 18.7·Flyway V87의 회원·루틴·일정·운동·로그인 세션 등 26개 테이블 지문이 교체 전후 일치했다. 실제 START·FINISH 및 기록 수정·삭제 검증은 일회용 PostgreSQL에서 실행했다. 실기기 검수는 후속 WORK 03-C와 함께 진행한다. [홈 제품 동작](../../docs/product/Overload_UI_Decision_Log_v0.9.md#work03-home-record-decision)

<a id="work03-c03-r01-common-review"></a>

### WORK 03-C-03-R01 일반 홈 복귀 정합성

2026-12-24 · [PC 앱](http://127.0.0.1:4175/)과 [LAN HTTPS 앱](https://192.168.0.3:4176/)에 v0.15.78을 반영했다. 최소 지원 v0.15.66의 선택 업데이트다. 두 주소에서 Spring Health `UP`, Worker `032828303bd64bc0f711da4e`, 정적 자산 40개, Preview 56개와 직전 진입 자산을 확인했다. 같은 PostgreSQL 18.7·Flyway V87의 26개 테이블 지문이 일치했다. 독립 로그인 브라우저의 FINISH·삭제와 홈 갱신은 일회용 환경에서 검증했다. [복귀 규격](../../docs/engineering/screen-transitions.md#work03-home-record-resume)

<a id="work03-c03-r02-common-review"></a>

### WORK 03-C-03-R02 일반 홈의 휴식일 안내

2026-12-24 · [PC 앱](http://127.0.0.1:4175/)과 [LAN HTTPS 앱](https://192.168.0.3:4176/)에 v0.15.79를 반영했다. 최소 지원 v0.15.66의 선택 업데이트다. 두 주소에서 Spring Health `UP`, Worker `8017ea5fe68a75f8f047ad1e`, 정적 자산 40개, 공통 Preview 56개와 직전 진입 자산을 확인했다. 같은 PostgreSQL 18.7·Flyway V87에서 회원·일정·운동·인증 세션을 포함한 26개 테이블의 교체 전후 지문이 일치했다. [홈 운동 기록 안내](../../docs/product/ui-ux.md#31-홈--home)
