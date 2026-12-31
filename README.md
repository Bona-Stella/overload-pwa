<div align="center">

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
  <img src="https://img.shields.io/badge/Status-V1_%EC%B6%9C%EC%8B%9C_%EC%A0%84-6B7280?style=flat-square" alt="Status">
</div>

---

## 📌 프로젝트 소개

**Overload**는 웨이트 트레이닝을 하는 사용자가 자신의 운동을 기록하고, 루틴을 관리하며, 운동 데이터를 통해 **점진적 과부하(Progressive Overload)**를 확인할 수 있도록 돕는 앱입니다.

`overload-app`은 사용자가 운동 정보를 직관적으로 입력하고 기록의 변화를 쉽게 확인할 수 있도록 하는 프론트엔드 프로젝트입니다.

React와 TypeScript를 기반으로 개발하며, **PWA(Progressive Web App)** 기술을 적용하여 별도의 앱스토어 설치 없이 모바일 기기에서 앱처럼 사용할 수 있도록 설계합니다.

### 작업 시작하기

개발은 [AGENTS.md](AGENTS.md#3-required-engineering-documents)에서 시작합니다. 작업별로 읽을 문서와 현재 구현 상태를 거기에서 찾습니다. 화면과 API를 함께 바꾸면 [서버 저장소](../overload-server/AGENTS.md#3-required-engineering-documents)도 같이 확인합니다.

아직 V1 출시 전이라 이전 데이터와 API의 호환을 유지하지 않습니다. [공통 원칙](AGENTS.md#42-v1-출시-전-설계와-호환성) · [현재 구현 상태](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)

### 🎯 프로젝트 목표

- 빠르고 간편한 웨이트 트레이닝 기록
- 사용자별 운동 루틴 관리
- 운동 데이터 기반 성장 추적
- 모바일 환경에 최적화된 UI/UX
- iPhone 및 Android 홈 화면 설치 지원
- 네트워크가 불안정한 환경에서도 운동 기록 유지

> 설치와 오프라인 지원 범위는 [오프라인 기록 관리](#오프라인-기록-관리), 로그인과 로컬 연동은 [인증 연동](docs/engineering/authentication.md)을 참고하세요.

### PWA 빌드·배포

`npm run build`가 `dist/manifest.webmanifest`, 아이콘, 빌드 파일 목록·SHA-256을 포함한 `dist/sw.js`를 생성합니다. 개발 서버에는 Service Worker를 등록하지 않습니다. 루트 경로(`/`)의 HTTPS 정적 배포가 필요합니다(검증용 loopback HTTP는 브라우저가 secure context로 취급). `/`, `/account`, `/terms`, `/privacy`를 앱 진입 HTML로 연결하고 `/api`·OAuth/인증 복귀 경로는 실제 Backend/인증 라우팅을 유지하세요. Service Worker의 오프라인 탐색 지원은 `/`와 `/account`에 적용됩니다. `/sw.js`는 JavaScript MIME·재검증 가능한 캐시 정책으로 제공해야 합니다. 해시가 있는 자산과 index를 같은 릴리스로 배포하고, 열려 있는 이전 앱을 위해 이전 자산도 유지하세요. 사용자별 HTML 주입이나 파일 변환으로 원래 빌드 바이트가 바뀌면 오프라인 준비가 실패하도록 설계했습니다.

앱 버전은 `package.json`의 `version`입니다. 빌드가 이 번호를 앱과 `dist/release.json`에 넣으므로 두 파일을 같은 빌드에서 함께 배포합니다. [버전 확인과 업데이트](docs/engineering/frontend.md#115-pwa-업데이트)

새 버전은 운동·입력·저장을 확인한 뒤 적용합니다. API·인증 응답과 외부 MP4 시연은 Service Worker 캐시에서 제외합니다. [업데이트 동작](docs/engineering/pwa-updates.md)

---

## ✨ 주요 기능

- 홈의 오늘 루틴·주간 일정·최근 운동, 루틴 편집·프리셋·JSON 가져오기와 내보내기
- 웨이트·유산소 진행과 기록 정정, 계정·세대별 진행 운동 로컬 저장과 서버 동기화
- 월간 이력·전체 기간 검색, 운동 현황·승인 중량 성장·주간 근육 계획과 통계
- 이메일 OTP·Google 로그인, 기기 관리, 계정 휴식·알림, 운동 데이터 초기화와 회원 탈퇴
- 설치형 앱 셸과 오프라인 복원, 업데이트 대기 및 설정 앱 새로고침
- 공지사항, 앱에서 바로 보내는 문의와 오류 신고
- 홈·루틴·운동·기록 사용 가이드

기능별 구현과 장치 검증 범위는 [Frontend 개발 현황](docs/engineering/frontend.md#87-v09-적용-범위와-구현-상태)을 확인합니다.

---

## 🛠 기술 스택

버전은 `package-lock.json` 기준입니다.

| 분류 | 사용 기술 |
|:---|:---|
| 언어·UI | TypeScript 6.0.3, React 19.3.1 |
| 빌드 | Vite 8.4.4, Web App Manifest와 Service Worker는 빌드에서 생성 |
| 스타일 | CSS Custom Properties + CSS Modules, 자체 공통 컴포넌트 |
| 차트 | Recharts 3.10.1 |
| 상태·통신 | React 상태와 `useSyncExternalStore`, `fetch`(쿠키·CSRF·취소·계정 경계) |
| 로컬 저장 | native IndexedDB (진행 운동 보호) |
| 검사 | ESLint, Node.js 24 내장 테스트, Chromium 검사 |

라우터, 서버 상태 라이브러리, 전역 상태 라이브러리와 IndexedDB 래퍼는 쓰지 않습니다. [프론트엔드 개발 규칙](docs/engineering/frontend.md)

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

실제 계정의 진행 운동은 `overload.workout.v1` IndexedDB에 사용자와 운동 데이터 세대별로 저장합니다. 로그아웃한 뒤에는 같은 계정으로 다시 로그인할 때까지 표시하지 않습니다.

- 처음 접속, 새 운동 시작, 종료 기록 정정·삭제, 루틴·설정 관리와 로그아웃에는 연결이 필요합니다.
- 시작한 운동은 연결이 끊겨도 계속 기록하고, 다시 연결되면 서버에 저장합니다.
- 진행 운동은 계정마다 하나이며 한 기기에서만 수정합니다. 다른 기기로 옮기려면 직접 인계합니다. 자동 병합은 하지 않습니다.
- 24시간 동안 서버에 갱신이 없으면 마지막으로 저장된 기록까지 보존하고 자동 종료합니다.

[오프라인 운동 데이터 보호 정책](docs/product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection)

---

## 🖥 주요 화면

| 화면 | 하는 일 |
|:---|:---|
| 홈 | 오늘 루틴, 이번 주 일정, 최근 운동. 운동 시작과 이어가기 |
| 운동 | 준비운동, 중량·반복 입력, 세트 완료와 휴식, 유산소 측정, 종료 요약과 중량 변경 승인 |
| 루틴 | 루틴 편집, 주간 일정 프리셋과 순환, 주간 근육 계획, 파일로 가져오기와 내보내기 |
| 기록 | 이번 주 요약, 전체 이력과 검색, 운동 현황, 성장 추적, 주간 근육 통계, 기록 정정 |
| 설정 | 계정과 로그인 기기, 휴식과 알림, 편의 기능, 제조사, 디로딩, 공지와 고객지원, 데이터 초기화와 탈퇴 |

[화면 명세](docs/product/ui-ux.md)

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
| `overload-admin` | 관리자 화면. 서버의 관리자 API만 쓰며 버전과 배포가 따로다 |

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

요청·응답·인증·오류 조건은 [서버 API 문서](../overload-server/docs/api/README.md), 화면에서 쓰는 방법은 [화면과 서버 API 연결](docs/engineering/backend-ui-v0.9.md)을 따릅니다.

### 개발 환경 Proxy

브라우저는 Vite와 같은 Origin의 상대 경로 `/api/v1/health`로 요청합니다. `vite.config.ts`의 개발 프록시가 `/api` 경로를 그대로 `http://127.0.0.1:8080`의 Spring Boot에 전달합니다. 개발 연동을 위해 백엔드 CORS 설정을 추가하지 않습니다.

```text
React → http://127.0.0.1:3000/api/v1/health
      → Vite Proxy → http://127.0.0.1:8080/api/v1/health
```

이 프록시는 Vite 개발 서버에만 적용됩니다. `/oauth2/authorization/google`도 같은 백엔드로 전달합니다. 기본 대상은 `http://127.0.0.1:8080`이며 `OVERLOAD_DEV_API_TARGET`으로 loopback 테스트 서버를 지정할 수 있습니다. 운영에는 같은 호스트의 HTTPS 역방향 프록시가 필요합니다. Google 복귀 및 쿠키 설정은 [인증 연동 문서](docs/engineering/authentication.md)를 따릅니다.

### 로컬 통합 확인 (Windows)

화면 검토와 사용자 승인까지는 [기본 UI 개발 절차](docs/engineering/frontend.md#181-기본-ui-개발-절차)를 따릅니다. 실제 API 연결은 [테스트 환경 안내](../overload-server/docs/engineering/test-environment.md)에서 승인된 Backend와 Flyway 이력, 전용 테스트 계정, 프록시 대상과 안전 종료를 확인한 뒤 진행합니다.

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

처음 받았거나 `package-lock.json`이 바뀌었을 때 실행합니다.

### Run Development Server

```bash
npm run dev
```

인증 연동용 개발 서버 주소 (Google 콜백과 같은 localhost 호스트 사용):

```text
http://localhost:3000
```

개발 서버는 `host: true`로 LAN 접속을 허용하며, 같은 네트워크의 iPhone에서는 `http://<PC의 LAN IP>:3000`으로 접속합니다. 네트워크·방화벽에서 해당 접속을 허용해야 합니다. `port: 3000`, `strictPort: true`이므로 3000번 포트가 사용 중이면 실행에 실패합니다. iPhone에서도 API 요청은 같은 Origin의 `/api`를 사용하며, 기존 Vite 프록시가 PC의 `http://127.0.0.1:8080`으로 전달합니다.

### 공통 4175 PWA 검수

PC [루프백](http://127.0.0.1:4175/) 또는 같은 Wi-Fi의 LAN HTTPS 4176에서 전용 계정으로 확인합니다. 기동·종료와 상태 확인은 [공통 검수 실행 안내](scripts/review/COMMON-REVIEW.md)를 따릅니다.

### Production Build

Google 인증은 위 localhost 주소와 [고정 PWA 복귀 설정](docs/engineering/authentication.md)을 사용합니다.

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

개발 중에는 바꾼 부분과 관련된 검사만 실행합니다. `npm run build`에는 제품 코드와 검수용 코드의 타입 검사(`tsc -b`)가 포함됩니다. 전체 회귀(`npm test`)는 출시 전이나 영향이 넓을 때만 실행합니다. [검증 범위와 명령](docs/engineering/frontend.md#172-검증-명령)

Chrome 브라우저 검사는 macOS와 Windows의 기본 설치 경로에서 Chrome을 찾습니다. 다른 위치에 설치했다면 `OVERLOAD_CHROME_PATH`에 실행 파일 경로를 지정합니다.

### Preview Build

```bash
npm run preview
```

iPhone Safari와 설치형 PWA는 실제 기기에서 확인합니다. Android와 Firefox 실기기는 아직 확인하지 않았습니다.

---

## ☁️ 배포

GitHub Actions가 검사와 빌드를 마친 뒤 Caddy에 정적 파일을 담은 이미지를 게시하고, 서버 쪽 배포가 그 이미지를 받아 씁니다. 앱과 서버의 버전이 다르면 배포를 멈춥니다. [빌드와 배포 절차](docs/engineering/pwa-updates.md) · [공개 전 확인 목록](docs/product/legal/public-release-checklist.md)

---

## 📚 참고 문서

개발은 [AGENTS.md 3절](AGENTS.md#3-required-engineering-documents)에서 작업별 현행 계약을 찾고 [Frontend 개발 규칙](docs/engineering/frontend.md)을 적용합니다.

- 화면·조작은 [UI/UX 명세](docs/product/ui-ux.md), 색상·크기는 [Visual Theme Spec](docs/product/Overload_UI_Visual_Theme_Spec_v0.9.md), 결정의 이유는 [Decision Log](docs/product/Overload_UI_Decision_Log_v0.9.md)에서 확인합니다.
- 과거 장애와 측정 결과는 [장애와 측정 기록](docs/engineering/records.md)에 남겨 둡니다.

- [React 공식 문서](https://react.dev/)
- [TypeScript 공식 문서](https://www.typescriptlang.org/)
- [Vite 공식 문서](https://vite.dev/)

---

## ©️ 저작권

© 2026 Bona Stella. All rights reserved.

저장소를 공개했지만 코드의 복제, 수정, 배포를 허락하는 것은 아닙니다. 포함된 오픈소스에는 각자의 라이선스가 적용됩니다.

---

<div align="center">
  <strong>Overload — Track your lifts. Own your progress. 💪</strong>
</div>
