<div align="center">
  <p><a href="https://overload.comma.my/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="src/assets/OVERLOAD_white_transparent.png">
      <img src="scripts/review/overload-email-wordmark.png" width="292" alt="OVERLOAD">
    </picture>
  </a></p>
  <p><strong>루틴과 성장을 기록하는 웨이트 트레이닝 앱</strong></p>
  <p>
    <a href="package.json"><img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react"></a>
    <a href="package.json"><img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&amp;logoColor=white"></a>
    <a href="vite.config.ts"><img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&amp;logoColor=white"></a>
  </p>
  <p>
    <strong><a href="https://app.overload.comma.my">앱 열기</a></strong> ·
    <a href="https://overload.comma.my/guide/">사용 가이드</a> ·
    <a href="#local-development">로컬 실행</a> ·
    <a href="docs/engineering/development.md">개발 문서</a>
  </p>
  <a href="https://app.overload.comma.my">
    <img src="docs/product/assets/readme/hero.webp" width="480" alt="파란 링 앞의 휴대폰에 오늘 할 상체 푸시와 러닝 순서, 목표 중량과 횟수가 표시된 모습">
  </a>
</div>

OVERLOAD는 iPhone과 Android 홈 화면에 설치할 수 있는 웹 앱(PWA)이에요. 루틴을 한 번 만들어 두면 운동할 때마다 오늘의 목표와 지난 기록을 나란히 볼 수 있어요.

## 주요 기능

### 요일별로 루틴을 준비하세요

요일마다 운동할 루틴을 정하고 여러 주간 일정을 자동 순환하도록 설정하세요. 최대 4개의 일정을 저장해 두고, 그중 두 개만 골라 한 주씩 번갈아 쓸 수도 있어요.

<p align="center">
  <img src="docs/product/assets/readme/routine.png" width="384" alt="자동 순환 중인 등 우선 3분할 일정과 월요일에 할 랫풀다운, 시티드 로우, 바이셉스 컬의 목표">
</p>

### 한 세트씩 기록하세요

이전 기록과 목표를 보며 중량과 횟수를 적고 세트를 마치면 휴식 시간을 확인하세요.

<p align="center">
  <img src="docs/product/assets/readme/record.png" width="384" alt="벤치 프레스 60kg 3세트의 이전 기록 10·9·8회와 이번 기록 10·10·9회를 나란히 비교하는 화면">
</p>

### 첫 운동부터 중량 변화를 한눈에

첫 운동에서 기록한 중량부터 이후 승인한 중량의 변화까지 확인하세요.

<p align="center">
  <img src="docs/product/assets/readme/growth.png" width="384" alt="벤치 프레스 승인 중량이 첫 주 45kg에서 시작해 7주 차 55kg, 8주 차 60kg으로 변한 그래프">
</p>

<p align="center"><sub>화면 속 운동 기록은 예시예요.</sub></p>



### 이런 기능도 있어요

- **오프라인 기록** — 연결이 끊겨도 시작한 운동은 계속 기록할 수 있어요. 다시 연결되면 기록이 자동으로 저장돼요.
- **주간 근육 통계** — 근육별로 계획한 세트와 실제로 마친 세트를 비교하고, 한 주 동안 어느 부위에 운동이 집중됐는지 확인하세요.
- **디로딩** — 강도를 낮추는 주에는 원래 루틴과 승인 중량을 유지하면서 중량·세트 수·반복 횟수를 조절한 계획으로 운동할 수 있어요.

## 첫 운동 시작하기

1. **로그인하세요.** 앱을 열고 이메일이나 Google 계정으로 로그인하세요.
2. **루틴을 만드세요.** 루틴 탭에서 **새 루틴**을 눌러 운동을 담고, **주간 일정 편집**에서 운동할 요일을 정하세요.
3. **첫 세트를 기록하세요.** 홈에서 **운동 시작**을 누르고 준비운동을 마친 뒤, 중량과 횟수를 확인하고 세트를 완료하세요.

> 로그인 없이 먼저 써 보고 싶다면 앱 첫 화면에서 **데모 체험하기**를 누르세요. 데모에서 한 운동은 저장되지 않아요.

### 휴대폰 홈 화면에 설치하기

- **iPhone** — Safari에서 앱을 열고 **공유 → 홈 화면에 추가**를 선택하세요. **웹 앱으로 열기**가 보이면 켜고 **추가**를 누르세요.
- **Android** — Chrome에서 앱을 열고 **더보기 → 설치 및 바로가기 만들기 → 설치**를 선택하세요. 버전에 따라 **홈 화면에 추가**로 표시될 수 있어요.

<a id="local-development"></a>

## 로컬 실행

이 저장소에는 OVERLOAD의 **PWA 클라이언트**가 들어 있습니다. Node.js 24 LTS와 npm을 권장합니다. 저장소 루트에서 실행하세요.

```bash
npm ci
npm run dev
```

브라우저에서 [localhost:3000](http://localhost:3000)을 엽니다. 로그인과 운동 저장에는 **별도의 Spring Boot 서버**가 필요합니다. 서버 없이 제품을 둘러보려면 [공개 앱](https://app.overload.comma.my)의 데모를 이용하세요.

- **API 연결** — [Vite 개발 프록시](vite.config.ts)가 `/api` 요청을 `http://127.0.0.1:8080`으로 전달합니다. 다른 로컬 포트를 쓰려면 `OVERLOAD_DEV_API_TARGET`에 주소를 지정합니다.
- **검증** — `npm run lint`로 정적 검사를, `npm run test:fast`로 빠른 검사를 실행합니다.
- **빌드** — `npm run build`가 타입 검사 후 `dist/`에 앱과 Service Worker를 생성합니다. `npm run preview`로 빌드 결과를 확인합니다.

## 앱 구조

[앱 셸](src/app/AppShell.tsx)이 홈·루틴·기록·설정 탭을 연결합니다. 루틴과 [주간 일정](src/features/workout-online/preset-schedule.ts)은 온라인에서 관리하고, 이미 시작한 운동은 기기에 저장해 연결이 끊겨도 이어갈 수 있습니다.

### 운동 기록의 저장과 동기화

두 번째 세트를 마친 직후 네트워크가 끊겨도 세 번째 세트를 입력할 수 있습니다. 이를 위해 앱은 **기기에 남아 있는 최신 입력**과 **서버가 저장을 확인한 기록**을 구분합니다.

1. **시작** — 서버에서 운동 세션을 열고 계정과 편집 기기를 확인합니다. [IndexedDB](src/features/workout-online/storage.ts)에 진행 상태와 입력 중인 초안을 저장합니다.
2. **완료** — 세트나 유산소 운동을 마치면 확정한 기록 전체를 [스냅샷](src/features/workout-local/sync-state.ts)으로 전송합니다. 입력 중인 횟수는 완료 실적에서 제외합니다.
3. **복구** — 응답이 끊기면 [동기화 모듈](src/features/workout-local/sync.ts)이 서버의 저장 상태를 먼저 조회합니다. 재시도할 때는 해당 세션에서 같은 `writerEpoch`(편집 권한)와 `localRevision`(저장 순번)으로 원래 요청을 다시 보냅니다. 두 번째 세트의 응답이 늦게 도착해도 세 번째 세트의 입력은 그대로 남습니다.

[Service Worker](src/pwa/worker.js)는 앱을 여는 데 필요한 정적 파일을 캐시합니다. 인증 응답과 개인 운동 기록, 외부 운동 영상은 캐시에서 제외합니다. [새 버전을 적용할 때](src/pwa/AppUpdateBoundary.tsx)도 진행 중인 운동과 저장하지 않은 입력, 다른 창의 상태를 먼저 확인합니다.

### 통계와 성장 기록

Spring Boot 서버가 운동 시작 시점의 일정과 루틴을 기준으로 달성을 판정합니다. 앱은 [통계 응답](src/features/statistics/api.ts)을 검증한 뒤 [홈](src/features/home/model.ts)과 [기록](src/features/statistics/StatisticsPanel.tsx)에서 같은 규칙으로 표시합니다. 운동량과 중량 추이는 [Recharts로 시각화](src/features/statistics/RecordChart.tsx)합니다.

- **[근육별 운동량](src/features/statistics/MuscleAnalysis.tsx)** — 벤치 프레스 한 세트는 밀기 운동과 가슴 운동에 모두 속합니다. 분류별로 같은 세트를 살펴볼 수 있지만 주간 합계에는 한 번만 더합니다.
- **[중량 변화](src/features/statistics/GrowthPanel.tsx)** — 루틴별로 해당 종목을 처음 한 날 완료한 세트 중 가장 무거운 중량을 기준으로 삼습니다. 보조 중량은 가장 적은 값을 씁니다. 이후에는 승인한 중량만 반영하므로 디로딩 기간에 낮춘 중량은 성장 그래프에 들어가지 않습니다.

## 테스트 버전 안내

OVERLOAD는 개인 개발자가 개인 서버에서 운영하는 무료 공개 테스트 버전이에요. 서비스가 항상 운영되거나 기록이 영구히 보관된다고 보장할 수 없어요. **정식 출시 때나 테스트 운영에 필요한 경우 저장한 데이터의 일부 또는 전부가 초기화될 수 있어요.**

[이용약관](https://app.overload.comma.my/terms) · [개인정보 처리방침](https://app.overload.comma.my/privacy)

---

[개발 문서](docs/engineering/development.md) · [화면 명세](docs/product/ui-ux.md) · [오프라인 복원](docs/engineering/frontend.md#12-진행-운동의-로컬-보호-및-복원) · [업데이트 정책](docs/engineering/pwa-updates.md)

© 2026 Bona Stella. All rights reserved.

저장소를 공개했지만 코드의 복제, 수정, 배포를 허락하는 것은 아닙니다. 포함된 오픈소스에는 각자의 라이선스가 적용됩니다.
