# OVERLOAD 앱 개발 안내

## 작업 시작하기

개발은 [AGENTS.md](../../AGENTS.md#3-required-engineering-documents)에서 시작합니다. 작업별로 읽을 문서와 현재 구현 상태를 거기에서 찾습니다. 화면과 API를 함께 바꾸면 [서버 저장소](../../../overload-server/AGENTS.md#3-required-engineering-documents)도 같이 확인합니다.

아직 V1 출시 전이라 이전 데이터와 API의 호환을 유지하지 않습니다. [공통 원칙](../../AGENTS.md#42-v1-출시-전-설계와-호환성) · [현재 구현 상태](frontend.md#87-v09-적용-범위와-구현-상태)

- [기술 스택과 버전 관리](frontend.md#2-기술-스택-및-버전-관리)
- [PWA 구성과 캐싱](frontend.md#11-pwa-개발-규칙)
- [진행 운동의 저장과 복원](frontend.md#12-진행-운동의-로컬-보호-및-복원) · [오프라인 운동 데이터 보호 정책](../product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection)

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

### 프로젝트 구조

Git 저장소 루트가 npm·Vite 프로젝트 루트입니다. 폴더별 역할은 [현행 디렉터리 구조](frontend.md#32-현행-디렉터리-구조)를 확인하세요.

## 🔗 Backend API 연동

로컬에서 연결을 확인할 때는 `GET /api/v1/health`의 Spring 응답을 확인합니다. [로컬 통합 검수](#공통-4175-pwa-검수)

이 검사는 애플리케이션의 HTTP 응답 여부만 확인하며 데이터베이스와 외부 서비스 상태를 보장하지 않습니다.

### API Base URL

```text
/api/v1
```

요청·응답·인증·오류 조건은 [서버 API 문서](../../../overload-server/docs/api/README.md), 화면에서 쓰는 방법은 [화면과 서버 API 연결](backend-ui-v0.9.md)을 따릅니다.

### 개발 환경 Proxy

브라우저는 Vite와 같은 Origin의 상대 경로 `/api/v1/health`로 요청합니다. `vite.config.ts`의 개발 프록시가 `/api` 경로를 그대로 `http://127.0.0.1:8080`의 Spring Boot에 전달합니다. 개발 연동을 위해 백엔드 CORS 설정을 추가하지 않습니다.

```text
React → http://127.0.0.1:3000/api/v1/health
      → Vite Proxy → http://127.0.0.1:8080/api/v1/health
```

이 프록시는 Vite 개발 서버에만 적용됩니다. `/oauth2/authorization/google`도 같은 백엔드로 전달합니다. 기본 대상은 `http://127.0.0.1:8080`이며 `OVERLOAD_DEV_API_TARGET`으로 loopback 테스트 서버를 지정할 수 있습니다. 운영에는 같은 호스트의 HTTPS 역방향 프록시가 필요합니다. Google 복귀 및 쿠키 설정은 [인증 연동 문서](authentication.md)를 따릅니다.

### 로컬 통합 확인 (Windows)

화면 검토와 사용자 승인까지는 [기본 UI 개발 절차](frontend.md#181-기본-ui-개발-절차)를 따릅니다. 실제 API 연결은 [테스트 환경 안내](../../../overload-server/docs/engineering/test-environment.md)에서 승인된 Backend와 Flyway 이력, 전용 테스트 계정, 프록시 대상과 안전 종료를 확인한 뒤 진행합니다.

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

PC [루프백](http://127.0.0.1:4175/) 또는 같은 Wi-Fi의 LAN HTTPS 4176에서 전용 계정으로 확인합니다. 기동·종료와 상태 확인은 [공통 검수 실행 안내](../../scripts/review/COMMON-REVIEW.md)를 따릅니다.

### Production Build

Google 인증은 위 localhost 주소와 [고정 PWA 복귀 설정](authentication.md)을 사용합니다.

```bash
npm run build
```

빌드 결과물은 기본적으로 `dist/` 디렉터리에 생성됩니다.

### 개발 검증

변경 범위에 따른 타입 검사, 린트, 빠른 검사와 전체 회귀는 [검증 명령](frontend.md#172-검증-명령)을 따릅니다.

Chrome 브라우저 검사는 macOS와 Windows의 기본 설치 경로에서 Chrome을 찾습니다. 다른 위치에 설치했다면 `OVERLOAD_CHROME_PATH`에 실행 파일 경로를 지정합니다.

### Preview Build

```bash
npm run preview
```

iPhone Safari와 설치형 PWA는 실제 기기에서 확인합니다. Android와 Firefox 실기기는 아직 확인하지 않았습니다.

## 배포

`npm run build`가 `dist/manifest.webmanifest`, 아이콘, 빌드 파일 목록·SHA-256을 포함한 `dist/sw.js`를 생성합니다. 개발 서버에는 Service Worker를 등록하지 않습니다. 루트 경로(`/`)의 HTTPS 정적 배포가 필요합니다(검증용 loopback HTTP는 브라우저가 secure context로 취급). `/`, `/account`, `/terms`, `/privacy`를 앱 진입 HTML로 연결하고 `/api`·OAuth/인증 복귀 경로는 실제 Backend/인증 라우팅을 유지하세요. Service Worker의 오프라인 탐색 지원은 `/`와 `/account`에 적용됩니다. `/sw.js`는 JavaScript MIME·재검증 가능한 캐시 정책으로 제공해야 합니다. 해시가 있는 자산과 index를 같은 릴리스로 배포하고, 열려 있는 이전 앱을 위해 이전 자산도 유지하세요. 사용자별 HTML 주입이나 파일 변환으로 원래 빌드 바이트가 바뀌면 오프라인 준비가 실패하도록 설계했습니다.

GitHub Actions가 검사와 빌드를 마친 뒤 Caddy에 정적 파일을 담은 이미지를 게시하고, 서버 쪽 배포가 그 이미지를 받아 씁니다. 앱과 서버의 버전이 다르면 배포를 멈춥니다. [빌드와 배포 절차](pwa-updates.md) · [공개 전 확인 목록](../product/legal/public-release-checklist.md)

## 📚 참고 문서

개발은 [AGENTS.md 3절](../../AGENTS.md#3-required-engineering-documents)에서 작업별 현행 계약을 찾고 [Frontend 개발 규칙](frontend.md)을 적용합니다.

- 화면·조작은 [UI/UX 명세](../product/ui-ux.md), 색상·크기는 [Visual Theme Spec](../product/Overload_UI_Visual_Theme_Spec_v0.9.md), 결정의 이유는 [Decision Log](../product/Overload_UI_Decision_Log_v0.9.md)에서 확인합니다.
- 과거 장애와 측정 결과는 [장애와 측정 기록](records.md)에 남겨 둡니다.

- [React 공식 문서](https://react.dev/)
- [TypeScript 공식 문서](https://www.typescriptlang.org/)
- [Vite 공식 문서](https://vite.dev/)
