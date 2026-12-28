<div align="center">

2026-12-28 · WORK 03-C-10-03 · v0.15.80. 사용 가이드 개발과 소유자 PWA 검수를 마쳤습니다. [현재 진입 정책](docs/product/Overload_UI_Decision_Log_v0.9.md#work03-entry-decision) · [인증 구현](docs/engineering/authentication.md) · [현재 개발 현황](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)
  <h1>🏋️ overload-app</h1>

  <h3>꾸준한 운동을 데이터로, 성장의 과정을 기록으로.</h3>

  <p>
    웨이트 트레이닝 기록 및 관리를 위한<br>
    <strong>Overload</strong> 앱의 프론트엔드 프로젝트
  </p>

  <p>
    운동 기록부터 루틴 관리, 성장 분석까지<br>
    언제 어디서나 편리하게 사용할 수 있는 서비스를 목표로 합니다.
  </p>

  <img src="https://img.shields.io/badge/React-19.3.1-61DAFB?style=flat-square&amp;logo=react&amp;logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-6.0.3-3178C6?style=flat-square&amp;logo=typescript&amp;logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-8.4.4-646CFF?style=flat-square&amp;logo=vite&amp;logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/PWA-App_Shell-5A0FC8?style=flat-square&amp;logo=pwa&amp;logoColor=white" alt="PWA App Shell">
  <img src="https://img.shields.io/badge/Status-WORK_03C_v0.15.80-6B7280?style=flat-square" alt="Status">
</div>

---

## 📌 프로젝트 소개

**Overload**는 웨이트 트레이닝을 하는 사용자가 자신의 운동을 기록하고, 루틴을 관리하며, 운동 데이터를 통해 **점진적 과부하(Progressive Overload)**를 확인할 수 있도록 돕는 앱입니다.

`overload-app`은 사용자가 운동 정보를 직관적으로 입력하고 기록의 변화를 쉽게 확인할 수 있도록 하는 프론트엔드 프로젝트입니다.

React와 TypeScript를 기반으로 개발하며, **PWA(Progressive Web App)** 기술을 적용하여 별도의 앱스토어 설치 없이 모바일 기기에서 앱처럼 사용할 수 있도록 설계합니다.

### 새 채팅에서 시작하기

- **Codex**에서는 UI·PWA를 맡는 `overload-pwa` 또는 API·DB를 맡는 `overload-server`를 열고 해당 저장소의 `AGENTS.md`에서 시작합니다. 연동 작업이면 양쪽의 Git 상태와 개발 현황을 확인한 뒤 작업별 정책과 계약을 고릅니다. [Frontend AGENTS.md](AGENTS.md#3-required-engineering-documents) · [Backend AGENTS.md](../overload-server/AGENTS.md#3-required-engineering-documents)
- **ChatGPT**에서 로컬 파일을 읽을 수 없는 경우, 작업 목표와 해당 저장소의 현황 절·기준 커밋을 붙여넣거나 첨부합니다. 관련 `AGENTS.md`와 작업에 해당하는 현행 설계·API의 절만 함께 제공하고, 필요한 경우 최신 Codex 작업 보고, 코드 일부 또는 스크린샷을 추가합니다. 두 저장소의 현황 절에서 마지막 검증과 미검증 범위를 확인할 수 있습니다. [Frontend 개발 현황](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태) · [Backend 개발 현황](../overload-server/docs/engineering/backend.md#11-현재-개발-현황)
- 화면·조작은 UI/UX와 연결된 Decision Log, 데이터 통신은 해당 API 계약을 가져옵니다. 스키마·실행을 다루는 작업에는 필요한 DB 자료나 테스트 환경 안내를 추가합니다. [UI/UX와 결정 적용 지점](docs/product/ui-ux.md) · [API 계약](../overload-server/docs/api/) · [ERD](../overload-server/docs/database/erd.md) · [DB 설계서](../overload-server/docs/database/schema.md) · [테스트 환경 안내](../overload-server/docs/engineering/test-environment.md)

### 현재 제품 범위와 후속 작업

V1 출시 전 최신 확정 설계와 [공통 개발 원칙](AGENTS.md#42-v1-출시-전-설계와-호환성)을 적용합니다. 실제 운동 수행·기록·통계·성장·디로딩, 일반 계정/기기 관리, 공개 DEMO와 시작 화면이 구현되어 있으며 적용·미검증 범위는 [개발 현황](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)을 확인합니다. WORK 03-C의 일반 홈 안내는 제품에 적용했고 스팟라이트 4종 18단계는 설치형 PWA에서 [최종 승인](docs/product/Overload_UI_Decision_Log_v0.9.md#work03-guide-closeout)을 받았습니다. [사용자별 가이드 정책](docs/product/spotlight-guides.md)에 따른 자동 실행, 설정 목록, 계정 동기화와 최초 안내는 [실제 계정 격리 빌드](scripts/review/ONBOARDING-PREVIEW.md#guide-integration)에서만 동작합니다. 일반 제품 공개와 운영 배포는 별도입니다. 별도 서비스 소개 웹은 [후속 논의 대상](docs/product/requirements.md)입니다.

### 🎯 프로젝트 목표

- 빠르고 간편한 웨이트 트레이닝 기록
- 사용자별 운동 루틴 관리
- 운동 데이터 기반 성장 추적
- 모바일 환경에 최적화된 UI/UX
- iPhone 및 Android 홈 화면 설치 지원
- 네트워크가 불안정한 환경에서도 운동 기록 유지

> 설치와 오프라인 지원 범위는 [오프라인 기록 관리](#오프라인-기록-관리), 로그인과 로컬 연동은 [인증 연동](docs/engineering/authentication.md)을 참고하세요.

### PWA 빌드·배포

현재 계정 화면은 표준 운동 목록·UUID 상세, 신규 웨이트·유산소 선택, 통계·기구 메모·계정 운동 설정을 사용합니다. 공통 검수의 마지막 문서화된 DB 적용은 PostgreSQL 18.7·Flyway V87입니다. 머신 하이 로우 시연은 계정별 접근을 확인하는 ExerciseDB V2 MP4 PoC입니다. [카탈로그와 시연](../overload-server/docs/api/standard-exercise-catalog.md) · [공통 검수](docs/engineering/frontend.md#review-4175)

`npm run build`가 `dist/manifest.webmanifest`, 아이콘, 빌드 파일 목록·SHA-256을 포함한 `dist/sw.js`를 생성합니다. 개발 서버에는 Service Worker를 등록하지 않습니다. 루트 경로(`/`)의 HTTPS 정적 배포가 필요합니다(검증용 loopback HTTP는 브라우저가 secure context로 취급). `/`, `/account`, `/terms`, `/privacy`를 앱 진입 HTML로 연결하고 `/api`·OAuth/인증 복귀 경로는 실제 Backend/인증 라우팅을 유지하세요. Service Worker의 오프라인 탐색 지원은 `/`와 `/account`에 적용됩니다. `/sw.js`는 JavaScript MIME·재검증 가능한 캐시 정책으로 제공해야 합니다. 해시가 있는 자산과 index를 같은 릴리스로 배포하고, 열려 있는 이전 앱을 위해 이전 자산도 유지하세요. 사용자별 HTML 주입이나 파일 변환으로 원래 빌드 바이트가 바뀌면 오프라인 준비가 실패하도록 설계했습니다.

앱 버전을 표시하는 배포 빌드는 `VITE_OVERLOAD_RELEASE_VERSION`에 확정된 출시 번호를 지정하고 산출물의 `/release.json`을 앱 파일과 함께 제공합니다. [버전 확인과 업데이트](docs/engineering/frontend.md#115-pwa-업데이트)

새 버전은 기존 창을 강제로 새로고침하지 않습니다. 입력의 기기 저장을 확인하고 모든 Overload 창을 닫았다가 다시 열어 적용합니다. API·인증 응답과 외부 MP4 시연은 Service Worker 캐시에서 제외합니다.

---

## ✨ 주요 기능

- 홈의 오늘 루틴·주간 일정·최근 운동, 루틴 편집·프리셋·JSON 가져오기와 내보내기
- 웨이트·유산소 진행과 기록 정정, 계정·세대별 진행 운동 로컬 저장과 서버 동기화
- 월간 이력·전체 기간 검색, 운동 현황·승인 중량 성장·주간 근육 계획과 통계
- 이메일 OTP·Google 로그인, 기기 관리, 계정 휴식·알림, 운동 데이터 초기화와 회원 탈퇴
- 설치형 앱 셸과 오프라인 복원, 업데이트 대기 및 설정 앱 새로고침

기능별 구현과 장치 검증 범위는 [Frontend 개발 현황](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)을 확인합니다.

---

## 🛠 기술 스택

React와 TypeScript를 기반으로 모바일 중심의 웹 애플리케이션을 개발합니다.

### Core

| Category | Technology | Version |
|:---|:---|:---|
| Language | TypeScript | 6.0.3 |
| UI Library | React | 19.3.1 |
| Build Tool | Vite | 8.3.5 |
| PWA | Web App Manifest + Service Worker | Vite 빌드에서 생성 |

### UI & Styling (UI v0.9 적용 기준)

| Category | Technology | Description |
|:---|:---|:---|
| Styling | CSS Custom Properties + CSS Modules | 일반·디로딩 공통 테마 토큰 |
| UI Components | 자체 컴포넌트 | 기존 컴포넌트 우선 |
| Icons | [추출 원본 PNG 6종](docs/product/assets/exercise-icons/README.md) | 32 CSS px 공통 표시·번들 포함, 검색 분류 매핑은 후속 |
| Charts | Recharts | 채택 완료, 실제 통계 UI 구현 단계에서 설치 |

적용 범위와 현재 구현의 구분은 [프론트엔드 개발 규칙](docs/engineering/frontend.md#8-ui-및-스타일링-규칙)을 따릅니다.

### State Management & Networking (현재 구현 / 검토 도구)

| Category | Technology | Description |
|:---|:---|:---|
| Routing | React 화면 상태 | React Router 미도입, 채택 검토 |
| Server State | 기능별 controller | TanStack Query 미도입, 채택 검토 |
| Client State | React 상태·useSyncExternalStore | Zustand 미도입, 채택 검토 |
| HTTP Client | fetch | 쿠키·CSRF·취소·계정 경계 적용. Axios 미도입 |
| Local Database | native IndexedDB | 진행 운동 DB3/schema2. Dexie.js 미도입 |

### Testing & Deployment (현재 구현 / 검토 도구)

| Category | Technology | Description |
|:---|:---|:---|
| Unit Test | Node.js 내장 test | Vitest 미도입 |
| Component Test | TypeScript 변환 + React SSR | React Testing Library 미도입 |
| Browser Test | 격리 Chrome/CDP 검증 | Playwright 미도입, 실제 iPhone 검증은 별도 |
| Hosting | Cloudflare Pages | 배포 예정 |

> 현재 React, TypeScript, Vite, ESLint와 Node.js 내장 테스트 러너를 사용하며, 계정 셸·공통 표현은 CSS Custom Properties + CSS Modules, 기존 기능 패널은 일반 CSS를 함께 사용합니다. 버전 표는 `package-lock.json` 기준입니다. 미도입 라이브러리는 현재 필수 도구가 아니며 채택 여부를 별도로 검토합니다. 실제 구성은 `package.json`과 [프론트엔드 개발 규칙](docs/engineering/frontend.md)을 확인합니다. 운동 쓰기·세션 계약은 [Task 009 v1.0](../overload-server/docs/tasks/task-009-redesign-v1.0.md), 진행 운동 보호·기기 인계와 복구 폐기는 [오프라인 운동 데이터 보호 정책](docs/product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection)을 따릅니다. 범용 Outbox와 Dexie.js는 도입하지 않았습니다.

---

## 📱 PWA 설계

Overload는 **모바일 퍼스트(Mobile First)** 방식을 기반으로 설계합니다.

특히 iPhone에서 자주 사용하는 환경을 고려하여 터치 인터페이스, 화면 전환, 빠른 데이터 입력에 집중합니다.

### PWA 핵심 구성

| Feature | Description |
|:---|:---|
| Web App Manifest | 앱 이름, 아이콘, 실행 방식 설정 |
| Service Worker | 정적 리소스 캐싱 및 오프라인 지원 |
| Standalone Mode | 브라우저 UI 없이 앱처럼 실행 |
| Responsive UI | 모바일, 태블릿, PC 화면 대응 |
| IndexedDB | 진행 운동과 고정 요청을 사용자·세대별로 보관 |
| Data Synchronization | 로컬 데이터와 서버 데이터 동기화 |

### iPhone 설치 방법

배포 후 홈 화면 설치를 검증할 때 사용하는 절차입니다.

1. iPhone에서 Safari 실행
2. 배포된 Overload 웹사이트 접속
3. 공유 메뉴에서 **홈 화면에 추가** 선택
4. 지원되는 iOS 버전에서는 **웹 앱으로 열기** 활성화
5. 홈 화면에서 Overload 실행

> PWA는 앱스토어 등록 없이 배포할 수 있지만, 일부 브라우저 및 운영체제 기능에는 제약이 있을 수 있습니다.

### 오프라인 기록 관리

실제 계정의 운동은 [진행 운동 로컬 저장 규격](docs/engineering/frontend.md#121-범위와-로컬-저장)에 따라 `overload.workout.v1` IndexedDB에 저장합니다. 사용자·세대별로 데이터를 격리하며, 명시적 로그아웃 후에는 같은 계정으로 재인증하기 전까지 해당 로컬 운동을 표시하지 않습니다.

최초 접속과 앱 셸 준비는 온라인에서 이루어집니다. 새 운동 시작, 종료 기록 정정·삭제, 종목/루틴/설정 관리와 로그아웃도 온라인 기능입니다. 이미 시작한 운동의 보호와 자동 복원은 [오프라인 운동 데이터 보호 정책](docs/product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection)을 따릅니다.
한 사용자당 진행 운동 하나, 명시적 편집 권한 이전, epoch/revision 검사를 적용하며 자동 병합은 하지 않습니다.
24시간 서버 미갱신 시 마지막 서버 완료 기록을 자동 종료·보존합니다.
재연결 시 서버가 진행 상태와 같은 편집 권한을 확인하면 보존된 종료 요청을 처리합니다. 종료 또는 권한 상실을 확인하면 해당 로컬 상태를 폐기합니다. 최초 평가와 현재 평가는 구분합니다.

이전 6B의 데스크톱 Chrome 검증에서는 Service Worker의 정적 앱 셸 캐시, 오프라인 앱 셸 복구, 브라우저 재시작 후 수행·초안 등 로컬 운동 복원, 재연결 후 Backend 동기화와 계정 격리를 확인했습니다. 서버 커밋 뒤 응답이 유실된 당시의 재시도 기록은 6B 검증 범위입니다. 현재는 종료 확인 뒤 이전 종료 요청을 다시 보내지 않습니다. 서버 반영은 유효한 ACK 또는 계약이 허용하는 서버 확인 결과를 로컬에 저장한 뒤 표시합니다.

---

## 🖥 주요 화면 구성

홈·루틴·기록·설정은 아이콘 전용 하단 탭바를 공유합니다. 스크롤 방향에 따라 현재 탭의 원형 버튼으로 접히거나 네 탭으로 펼쳐집니다. 원형 버튼을 누르면 현재 화면에서 메뉴가 열립니다. 두 상태 모두 모바일 브라우저와 PWA의 하단 안전 영역을 따르며, 키보드가 화면을 가리면 탭바를 잠시 숨깁니다. [하단 내비게이션 명세](docs/product/ui-ux.md#공통-하단-내비게이션)

### 1. Home

운동 현황을 한눈에 확인하는 메인 화면입니다.

- 오늘의 운동
- 최근 운동 내역
- 주간 운동 횟수
- 오늘 기본 루틴 또는 오늘만 선택한 루틴으로 `운동 시작`, 진행 중에는 `운동 이어가기`

### 2. Workout

실제 운동 중 사용하는 기록 화면입니다.

- 웨이트가 있는 세션의 준비운동, 종목 이동, 중량·반복 입력, 세트 완료와 휴식
- 유산소의 준비·측정·정지·재개·완료 확인과 선택 기록 확정
- 서버 종료 확인 뒤 `운동 기록 요약`과 조건부 증량·감량 수정 및 승인

[운동 진행과 요약 UI](docs/product/ui-ux.md#35-스트레칭워밍업--warmup) · [구현과 검증 범위](docs/engineering/frontend.md#홈-운동-프로세스-리디자인-현황--2026-11-18)

### 3. Routine

사용자가 반복적으로 수행하는 운동 루틴을 관리합니다.

- 저장된 루틴의 상세에서 WEIGHT·CARDIO 목표와 주간 배정을 확인하고, 선택한 루틴을 온라인으로 시작할 수 있습니다.
- 목록에서 빈 루틴을 생성하거나 상세에서 기존 루틴을 편집합니다. 운동 종목, 순서, 중량·반복 및 유산소 목표를 설정하고 저장합니다.
- 루틴 생성 후 주간 일정 배정은 선택 사항입니다. 루틴 삭제는 해당 배정을 해제하며 과거 운동 기록을 보존합니다.

[루틴 화면과 사용 흐름](docs/product/ui-ux.md#33-루틴-상세편집생성)

### 4. History

이전에 수행한 운동 기록을 조회합니다.

- 캘린더 기반 운동 이력
- 저장된 운동 기록 상세와 당시 중량 변경 승인 이력
- 이전 운동 데이터 비교

### 5. Statistics

운동 기록의 변화를 그래프로 시각화합니다.

- 운동 중량 변화
- 총 운동 볼륨
- 운동 빈도
- 개인 최고 기록

### 6. My Page

사용자 정보 및 앱 설정을 관리합니다.

- `세트 사이 휴식`에서 목표 반복 횟수 상한 기준으로 고정된 네 구간의 휴식 시간을 조회·편집하고 계정의 서버 설정에 저장합니다.
- `휴식 타이머 알림`에서 화면 어둡게·깜빡임, 효과음·중간 알림음을 설정하고 미리 볼 수 있습니다. 계정별 서버 설정을 조회해 실제 운동에 적용합니다. 오디오 준비 상태는 현재 기기에서 관리합니다. [휴식 설정 화면](docs/product/ui-ux.md#세트-사이-휴식)
- 설정 메인에서 표준 운동 정보를 조회하고 앱 설치·오프라인 준비 안내를 확인합니다.
- `내 계정`에서 마스킹된 로그인 이메일의 변경, Google 연결·해제, 로그인 기기를 관리한다.
- `로그인된 기기 관리`에 들어갈 수 있습니다. 실제 계정에서 기기를 조회하고 개별·다른 기기·모든 기기의 세션을 종료할 수 있습니다. 현재 기기 종료에는 미전송 운동 보호를 적용합니다. [기기 관리 화면](docs/product/ui-ux.md#로그인된-기기-관리)

---

## 🧩 시스템 아키텍처

프론트엔드와 백엔드를 분리하여 REST API 기반으로 통신합니다.

```text
                   Client
                     │
                     ▼
            ┌─────────────────┐
            │   overload-app  │
            │                 │
            │ React + Vite    │
            │ TypeScript      │
            │ PWA             │
            └────────┬────────┘
                     │
                     │ HTTPS / REST API
                     │ JSON
                     ▼
            ┌─────────────────┐
            │ overload-server │
            │                 │
            │ Java 25         │
            │ Spring Boot     │
            └────────┬────────┘
                     │
                     ▼
            ┌─────────────────┐
            │   PostgreSQL    │
            │                 │
            │ Users           │
            │ Workouts        │
            │ Routines        │
            └─────────────────┘
```

### Repository

| Repository | Description |
|:---|:---|
| `overload-pwa` | React PWA 프론트엔드 저장소 (npm 패키지명: `overload-app`) |
| `overload-server` | Spring Boot 기반 REST API 서버 |

---

## 📁 프로젝트 구조

Git 저장소 루트가 npm·Vite 프로젝트 루트입니다. 주요 구조는 다음과 같습니다.

```text
overload-pwa/
├── AGENTS.md
├── docs/                       # 개발 규칙·제품 정책·검수 자산
├── public/                     # PWA 아이콘·시작 이미지
├── scripts/                    # 공통 및 격리 검수 실행기
├── src/
│   ├── app/                    # 앱 셸·History·화면 조회
│   ├── components/             # 공통 UI·운동 아이콘·입력
│   ├── features/               # 인증·홈·루틴·기록·통계·설정과 로컬 운동
│   └── pwa/                    # 설치·캐싱·업데이트
├── tests/                      # Node·SSR·Chromium 검사 및 fixture
├── package.json
└── vite.config.ts
```

저장소 루트에서 실행하고 빌드합니다. npm 패키지명은 `overload-app`입니다. [실제 기능 디렉터리](docs/engineering/frontend.md#32-현행-디렉터리-구조)

---

## 🔗 Backend API 연동

로컬에서 연결을 확인할 때는 `GET /api/v1/health`의 Spring 응답을 확인합니다. [로컬 통합 검수](#공통-4175-pwa-검수)

이 검사는 애플리케이션의 HTTP 응답 여부만 확인하며 데이터베이스와 외부 서비스 상태를 보장하지 않습니다.

### API Base URL

```text
/api/v1
```

[UI v0.9 화면 명세](docs/product/ui-ux.md)와 [디로딩 v1.8](docs/product/Overload_Deloading_Design_Specification_v1.8.md)은 후속 적용 기준입니다. 현재 계약과 신규 연동 범위는 [백엔드 연동 설계](docs/engineering/backend-ui-v0.9.md)에 정리했습니다.

### 현재 주요 API

| Method | Endpoint | Description |
|:---|:---|:---|
| GET | `/api/v1/standard-exercises/search-data`, `/api/v1/manufacturers` | 표준 운동·제조사 조회 |
| GET / PATCH | `/api/v1/workout-settings` | 현재 계정의 휴식·알림 설정 |
| POST | `/api/v1/workout-sessions` | 운동 시작 |
| GET | `/api/v1/workout-sessions/active`, `/api/v1/workout-sessions/closed`, `/api/v1/workout-sessions/{id}` | 진행·종료 목록·상세 |
| GET | `/api/v1/routines` | 운동 루틴 조회 |
| POST | `/api/v1/routines` | 운동 루틴 생성 |
| GET | `/api/v1/statistics/overview` | 기간별 통계·계획 근거 |
| GET | `/api/v1/statistics/growth/exercises` | 성장 종목 검색 |
| GET | `/api/v1/statistics/growth/exercises/{standardId}` | 루틴 배치 선택 |
| GET | `/api/v1/statistics/growth/exercises/{standardId}/placements/{placementId}` | 승인 중량 이력 |

요청·응답·query·인증·CSRF 조건은 Backend의 [통계·화면 계약](../overload-server/docs/api/statistics.md), [성장 조회](../overload-server/docs/api/approved-weight-growth.md), [주간 일정](../overload-server/docs/api/weekly-schedule.md), [세션](../overload-server/docs/api/workout-sessions.md), [휴식 설정](../overload-server/docs/api/workout-online-write.md)을 따릅니다. 개인 운동 GET과 이전 `/api/v1/statistics`는 제거됐으며 개인 운동 POST/PATCH는 차단 경계만 유지합니다. `/workouts`와 통계 volume 경로는 초기 예시이고 현재 호출하지 않습니다.

통계와 주간 일정은 기존 온라인 인증 transport를 사용합니다. 홈과 루틴은 쿼리 없는 프리셋 조회와 프리셋별 쓰기에 연결돼 있습니다. 실제 계정 연동은 일회용 격리 DB에서 검증했습니다. [연동·검증 범위](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

### 개발 환경 Proxy

브라우저는 Vite와 같은 Origin의 상대 경로 `/api/v1/health`로 요청합니다. `vite.config.ts`의 개발 프록시가 `/api` 경로를 그대로 `http://127.0.0.1:8080`의 Spring Boot에 전달합니다. 개발 연동을 위해 백엔드 CORS 설정을 추가하지 않습니다.

```text
React → http://127.0.0.1:3000/api/v1/health
      → Vite Proxy → http://127.0.0.1:8080/api/v1/health
```

이 프록시는 Vite 개발 서버에만 적용됩니다. `/oauth2/authorization/google`도 같은 백엔드로 전달합니다. 기본 대상은 `http://127.0.0.1:8080`이며 `OVERLOAD_DEV_API_TARGET`으로 loopback 테스트 서버를 지정할 수 있습니다. 운영은 동일 호스트의 HTTPS 역방향 프록시가 필요하며 배포는 하지 않았습니다. Google 복귀 및 쿠키 설정은 [인증 연동 문서](docs/engineering/authentication.md)를 따릅니다.

### 로컬 통합 확인 (Windows)

화면 검토와 사용자 승인까지는 [Frontend 기본 UI 개발 절차](docs/engineering/frontend.md#181-기본-ui-개발-절차)를 따릅니다. 실제 API 연결은 [테스트 환경 안내](../overload-server/docs/engineering/test-environment.md)에서 승인된 Backend와 Flyway 이력, 전용 테스트 계정, 프록시 대상과 안전 종료를 확인한 뒤 진행합니다.

이미 확인된 테스트 프록시의 기본 포트를 사용하는 경우 `curl.exe -i http://127.0.0.1:3000/api/v1/health`로 HTTP 200과 `{"status":"UP"}`를 확인할 수 있습니다. 실제 계정 검증은 분리된 테스트 브라우저의 `/`에서 진행합니다.

---

## 🚀 로컬 실행

> 아래 명령어는 `package.json`이 있는 Git 저장소 루트에서 실행합니다.

### Requirements

- Node.js 24 LTS 권장 (로컬 확인 버전: 24.13.0)
- npm
- Git

### Clone Repository

```bash
git clone https://github.com/Bona-Stella/overload-pwa.git

cd overload-pwa
```

저장소 이름은 `overload-pwa`, npm 패키지 이름은 `overload-app`입니다.

### Install Dependencies

```bash
npm ci
```

위 설치 명령은 새로 Clone한 환경을 위한 것입니다. 구조 이동 시에는 기존 `node_modules/`를 재사용하며 재설치하지 않습니다.

### Run Development Server

```bash
npm run dev
```

인증 연동용 개발 서버 주소 (Google 콜백과 같은 localhost 호스트 사용):

```text
http://localhost:3000
```

개발 서버는 `host: true`로 LAN 접속을 허용하며, 같은 네트워크의 iPhone에서는 `http://<PC의 LAN IP>:3000`으로 접속합니다. 네트워크·방화벽에서 해당 접속을 허용해야 합니다. `port: 3000`, `strictPort: true`이므로 3000번 포트가 사용 중이면 실행에 실패합니다. iPhone에서도 API 요청은 같은 Origin의 `/api`를 사용하며, 기존 Vite 프록시가 PC의 `http://127.0.0.1:8080`으로 전달합니다.

<a id="로컬-4173-pwa-검수"></a>

### 공통 4175 PWA 검수

PC [루프백](http://127.0.0.1:4175/) 또는 같은 Wi-Fi의 신뢰 CA 기반 LAN HTTPS 4176에서 기존 전용 계정과 공통 V87 데이터를 사용합니다. LAN 호스트는 실행기 상태에서 확인합니다. 기동·종료와 상태 확인은 [공통 검수 실행 안내](scripts/review/COMMON-REVIEW.md)를 따릅니다. 별도 Chrome의 오프라인·권한·FINISH는 [일회용 검증 환경](../overload-server/docs/engineering/test-environment.md#v62-자동-테스트와-일회용-브라우저-fixture)에서 검증합니다.

### Production Build

Google 인증은 위 localhost 주소와 [고정 PWA 복귀 설정](docs/engineering/authentication.md)을 사용합니다.
사설 LAN에서 하는 실제 운동 검수는 [공통 4175 PWA 검수](docs/engineering/frontend.md#review-4175)를 사용합니다. Google 인증과 운영 HTTPS 검증에는 위 인증 설정을 사용합니다.

```bash
npm run build
```

빌드 결과물은 기본적으로 `dist/` 디렉터리에 생성됩니다.

### 개발 검증

```bash
npm run lint
node node_modules/typescript/bin/tsc -b
npm run test:fast
```

개발 중에는 변경 영역의 집중 검사를 사용하고, PATCH 검수본에는 `npm run test:fast`와 영향받는 무거운 검사를 실행합니다. WORK 마감은 관련 의존성과 도메인으로 검증을 넓힙니다. V1 출시 전 또는 영향 때문에 전체 회귀가 필요할 때는 `npm test`로 Node.js 24 내장 실행기의 `tests/*.test.mjs` 전체를 실행합니다. 실행 경로와 검증 등급은 [Frontend 테스트 명령](docs/engineering/frontend.md#172-검증-명령)을 따릅니다. 빌드 명령에 strict TypeScript 검사(`tsc -b`)가 포함됩니다. 렌더링 테스트는 기존 TypeScript 컴파일러와 `react-dom/server`를 사용합니다. DOM 클릭·키보드 상호작용과 브라우저 E2E는 실제 Chromium 검사에서 확인합니다.

Chrome 브라우저 검사는 macOS와 Windows의 기본 설치 경로에서 Chrome을 찾습니다. 다른 위치에 설치했다면 `OVERLOAD_CHROME_PATH`에 실행 파일 경로를 지정합니다.

### Preview Build

```bash
npm run preview
```

설치 요건과 Service Worker 버전 교체는 이전 Chromium 검수 기록에서 확인할 수 있습니다. 최신 iPhone Safari와 설치형 PWA의 실기기 및 장기 사용 결과는 [Frontend 검증 범위](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)를 확인합니다. Android·Firefox 실기기와 운영 데이터의 장기 보존은 이 검증에 포함되지 않았습니다.

---

## ☁️ 배포 계획

프론트엔드는 정적 웹 호스팅을 활용하여 배포할 예정입니다.

### Deployment

| Category | Technology |
|:---|:---|
| Source Control | GitHub |
| Frontend Hosting | Cloudflare Pages (예정) |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Protocol | HTTPS |

### 배포 흐름

```text
Local Development
        │
        ▼
    GitHub Push
        │
        ▼
 Cloudflare Pages
        │
        ▼
    Vite Build
        │
        ▼
    Static Hosting
        │
        ▼
  iPhone / Android
        │
        ▼
  Add to Home Screen
```

프론트엔드는 정적 호스팅으로 운영하며, 백엔드 서버와 데이터베이스는 별도로 배포할 예정입니다.

---

## V1 출시 범위

**디로딩은 V1 출시 필수 기능입니다.** 서버 G4/G5와 PWA의 분석·기간 조회 및 일반 쓰기 보호가 연결되어 있습니다. 디로딩 설정, 기간·임시 계획 편집, 디로딩 운동 시작과 혼재 기록 검증은 [G6 PWA 연동 범위](docs/engineering/backend-ui-v0.9.md#g6-실제-연동-선행조건)를 확인합니다. 최신 iPhone Safari·설치형 PWA 검증과 배포 준비는 [Frontend 현황](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)을 따릅니다.

---

## 📚 참고 문서

개발은 [AGENTS.md 3절](AGENTS.md#3-required-engineering-documents)에서 작업별 현행 계약을 찾고 [Frontend 개발 규칙](docs/engineering/frontend.md)을 적용합니다.

- 화면·조작은 [UI/UX 적용 지점](docs/product/ui-ux.md), 실제 색상·토큰은 [Visual Theme Spec](docs/product/Overload_UI_Visual_Theme_Spec_v0.9.md)을 참조합니다. [HTML 베이스라인](docs/product/Overload_UI_Baseline_Wireframe_v0.9.html)은 밝은 무채색의 저충실도 검토 자료입니다. 화면 선택, 버튼 이동, 모달, 간단한 상태 비교에 JavaScript를 사용합니다. 실제 기능과 애니메이션은 앱에서 검증합니다.
- 현재 구현·후속 단계·마지막 검증은 [Frontend 개발 현황](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)을 확인합니다.
- 작업별 변경 이유는 [Decision Log](docs/product/Overload_UI_Decision_Log_v0.9.md), 화면 전환의 수정 이력은 [전환 개발 규칙](docs/engineering/screen-transitions.md)에서 확인합니다.

- [React 공식 문서](https://react.dev/)
- [TypeScript 공식 문서](https://www.typescriptlang.org/)
- [Vite 공식 문서](https://vite.dev/)
- [Vite PWA 공식 문서](https://vite-pwa-org.netlify.app/)
- [TanStack Query 공식 문서](https://tanstack.com/query/latest)
- [Zustand 공식 문서](https://zustand.docs.pmnd.rs/)
- [React Router 공식 문서](https://reactrouter.com/)
- [Cloudflare Pages 공식 문서](https://developers.cloudflare.com/pages/)

---

<div align="center">
  <strong>Overload — Track your lifts. Own your progress. 💪</strong>
</div>
