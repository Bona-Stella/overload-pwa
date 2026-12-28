# Overload Frontend Engineering Rules

현행 계약은 [운동 세션](../../../overload-server/docs/api/workout-sessions.md), [유산소 실제 측정](../../../overload-server/docs/api/cardio-actual-measurements.md), [맨몸 추가 부하](../../../overload-server/docs/api/bodyweight-additional-load.md)를 확인합니다. 개발 현황은 [8.7절](#87-v09-적용-범위와-구현-상태), 실검수는 [공통 4175](#review-4175)가 기준입니다.

> Frontend Development Guidelines for AI Coding Agents
>
> Repository: `overload-pwa` (npm project: `overload-app`)
>
> Stack: React / TypeScript / Vite / PWA
>
> Primary Target: iPhone Safari & Home Screen PWA
>
> Status: Initial Engineering Guidelines

---

## 1. 목적 및 적용 범위

UI를 변경할 때는 [Visual Theme Spec](../product/Overload_UI_Visual_Theme_Spec_v0.9.md)의 실제 컬러·시각 위계와 [추출 아이콘 원본](../product/assets/exercise-icons/README.md)을 먼저 확인하고 [UI/UX 명세](../product/ui-ux.md)와 [v0.9 적용 범위](#87-v09-적용-범위와-구현-상태)를 확인합니다. 디로딩 도메인·데이터 경계는 [제품 v1.8](../product/Overload_Deloading_Design_Specification_v1.8.md)과 [백엔드 연동 설계](backend-ui-v0.9.md)를 따릅니다.

이 문서는 Overload 프론트엔드의 기술별 개발 규칙을 정의합니다.

AI 코딩 에이전트와 개발자는 프론트엔드 코드의 생성,
수정, 리팩터링, 테스트 및 PWA 기능 개발 시 본 규칙을 준수합니다.

공통 작업 원칙은 저장소 루트 [AGENTS.md](../../AGENTS.md)를 따릅니다.
V1 출시 전 설계 우선·호환성·단순화·리팩터링·테스트 기준은 해당 문서 4절과 13절을 참조합니다.
아래 과거 단계의 구현·보존 기록은 영구적인 구조 유지 의무가 아니며, 제품 정책과 데이터 보호 조건을 구분합니다.

Task 007의 확정 정책과 구현 단계는 [Task 006 최종 설계 v0.3.1](../../../overload-server/docs/tasks/task-006-integrated-design-v0.3.1.md)을 따릅니다.
운동 쓰기·진행 세션은 [Task 009 v1.0](../../../overload-server/docs/tasks/task-009-redesign-v1.0.md)의 유지 정책과 후속 [HTTP 계약](../../../overload-server/docs/api/)을 따릅니다. 인증은 [PWA 세션 연동](authentication.md)의 현행 계약을 확인합니다.

본 문서는 다음 항목에 집중합니다.

표준 운동과 계획은 `standardExerciseId` 단일 UUID와 명시적 nullable 장비를 사용합니다. 운동 계획·완료 평가·로컬 운동 문서의 schemaVersion 2는 검색 데이터의 schemaVersion 1과 독립적입니다. 장비 편집으로 이미 완료한 수행·승인·공식 비교 문맥을 바꾸지 않습니다. [카탈로그 API](../../../overload-server/docs/api/standard-exercise-catalog.md) · [IndexedDB·오프라인](#12-진행-운동의-로컬-보호-및-복원)

V17 적용 검증에서 접근 허용의 두 저장소 nonce 불일치를 수정했습니다. 허용 갱신은 직렬화하고 이미 허용된 같은 계정·세대의 nonce를 유지합니다. 이 검증 당시 deny/identity/scope 경계의 즉시 차단과 현재 인가 재검사를 유지했습니다. 현재 오프라인 진입 정책은 [12절](#12-진행-운동의-로컬-보호-및-복원)을 따릅니다. 새 nonce를 매 재진입마다 발급해 독립적으로 커밋되는 IndexedDB/localStorage 쌍을 불필요하게 교체하지 않습니다.

- React 및 TypeScript 코드 작성 규칙
- 컴포넌트 설계 및 아키텍처
- 클라이언트 및 서버 상태 관리
- Spring Boot REST API 연동
- 모바일 중심 UI/UX
- iPhone 및 Safari 호환성
- PWA 및 Service Worker
- 오프라인 데이터 저장 및 동기화
- 사용자 데이터 보호
- 테스트 및 품질 검증
- AI 에이전트의 프론트엔드 작업 기준

### 기본 원칙

- 모바일 환경을 우선하여 설계합니다.
- 사용자의 운동 기록을 보호합니다.
- 기존 구조를 이해하고 최신 확정 설계와 공통 개발 원칙에 따라 개선합니다.
- 단순하고 유지보수 가능한 구현을 우선합니다.
- 요구사항이 확정되지 않은 기능을 임의로 구현하지 않습니다.
- 구현되지 않은 기능을 존재한다고 가정하지 않습니다.
- 브라우저별 기능 지원 여부를 검증합니다.

---

## 2. 기술 스택 및 버전 관리

### 2.1 기본 기술 스택

| Category | Technology |
|:---|:---|
| Language | TypeScript 6.0.3 |
| UI Library | React 19.3.1 |
| Build Tool | Vite 8.3.5 |
| PWA | 자체 Manifest, Vite 빌드 플러그인, Service Worker |
| Styling | 계정 셸·공통 표현은 CSS Custom Properties + CSS Modules (T01), 기존 기능 패널은 일반 CSS |
| UI Components | 기존 자체 컴포넌트 우선. 복잡한 조작에는 필요한 primitive만 별도 검토 |
| Routing | React 화면 상태 (현재), React Router (미도입, 채택 검토) |
| HTTP Client | fetch (현재), Axios (미도입, 채택 검토) |
| Server State | 전용 라이브러리 미도입, TanStack Query 채택 검토 |
| Client State | React 상태 (현재), Zustand (미도입, 채택 검토) |
| Local Database | 진행 운동·기구 메모는 native IndexedDB, 계정 설정 캐시·접근 fence 등은 localStorage |
| Charts | Recharts 3.10.1 · react-is 19.3.1 (설치·RecordChart 사용) |
| Unit Testing | Node.js 내장 test (현재), Vitest (미도입, 채택 검토) |
| Component Testing | 기존 TypeScript 컴파일러 + React SSR (현재), React Testing Library (미도입, 채택 검토) |
| E2E Testing | Node 실행기와 Chrome DevTools Protocol |
| Hosting | Cloudflare Pages (예정) |

현재 도입 상태는 `package.json`, Lockfile과 실제 코드를 기준으로 확인합니다.
미도입 도구는 현재 필수 도구가 아니며, 이 문서만을 이유로 설치하거나 기존 테스트 체계를 교체하지 않습니다.
추가 도입은 필요성 검토와 `AGENTS.md`의 주요 의존성 승인 기준을 따릅니다.

### 2.2 버전 관리 원칙

- 실제 설치된 버전은 `package.json`을 기준으로 확인합니다.
- 정확한 의존성 버전은 Lockfile을 통해 관리합니다.
- npm을 기본 패키지 관리 도구로 사용합니다.
- `package-lock.json`을 Git에 포함합니다.
- 신규 라이브러리 설치 전 기존 기술로 해결 가능한지 검토합니다.
- 안정적인 릴리스 버전을 우선합니다.
- React, Vite, TypeScript 간 호환성을 확인합니다.
- 라이브러리 업데이트 시 타입 검사와 빌드를 수행합니다.
- 최신 버전이라는 이유만으로 의존성을 변경하지 않습니다.

### 2.3 라이브러리 도입 기준

새로운 라이브러리는 다음 사항을 검토한 후 도입합니다.

1. 실제로 필요한 기능인가?
2. 기존 의존성으로 구현 가능한가?
3. React 및 TypeScript와 호환되는가?
4. 모바일 Safari에서 정상 동작하는가?
5. 유지보수가 지속되고 있는가?
6. 번들 크기 및 성능에 미치는 영향은 적절한가?
7. 대체하거나 제거하기 쉬운가?

단순한 기능 구현을 위해 과도한 의존성을 추가하지 않습니다.

---

## 3. 프론트엔드 아키텍처

### 3.1 기본 구조

Overload 프론트엔드는 기능 중심 구조를 사용합니다.

기능별 코드를 `features` 디렉터리에 배치하고,
여러 기능에서 공유하는 요소는 별도 공통 디렉터리에서 관리합니다.

기본 데이터 흐름:

```text
User Interaction
       |
       v
React Component
       |
       v
Custom Hook / Feature Logic
       |
       v
API Client / Local Storage
       |
       v
Spring Boot REST API
       |
       v
PostgreSQL
```

React 컴포넌트는 사용자 인터페이스에 집중하며
데이터 접근 및 비즈니스 규칙은 적절한 계층으로 분리합니다.

### 3.2 현행 디렉터리 구조

```text
src/
├── main.tsx
├── app/                  앱 셸, History 탐색, 화면 조회 수명주기
├── components/           Dialog, 검색·숫자 입력, 공통 UI·SVG·시간 표시
├── features/
│   ├── auth/             AuthProvider, OTP·계정·문서·로그인 기기
│   ├── home/             홈 조회, 시작·이어가기, 최근 운동
│   ├── workout-online/   Workspace, 루틴·프리셋·카탈로그, 세션 HTTP와 IndexedDB
│   ├── workout-local/    진행 문서, 편집권, 로컬 복원과 전체 스냅샷 동기화
│   ├── workout-flow/     웨이트·유산소 화면, 휴식·오디오, 종료 요약
│   ├── workout/          반복·중량 공용 계산
│   ├── history/          종료 기록 목록과 상세 이력 이동
│   ├── statistics/       Overview, 운동 현황·성장, 주간 근육·일정
│   └── settings/         휴식·알림·거리 추정, 루틴 파일, 운동 초기화·탈퇴 화면
└── pwa/                  등록, 상태 및 서비스 워커
```

### 3.3 디렉터리 책임

`main.tsx`에서 `AuthProvider`와 `AuthApp`으로 시작합니다. `AppShell`의 홈·루틴·기록·설정 탭과 각 자식 화면은 `navigation.ts`의 브라우저 History 상태를 사용합니다. 공개 약관과 개인정보 화면 및 OAuth 복귀만 해당 URL로 진입합니다. [진입점](../../src/main.tsx) · [History 상태](../../src/app/navigation.ts)

공통 컴포넌트와 아이콘은 `components/common-ui`와 `components/icons`에 있고, 시간·중량·반복 입력 유틸리티를 해당 기능에서 공유합니다. 운동 쓰기와 시간 경계는 `workout-local`, 표시와 입력은 `workout-flow`가 담당합니다. 인증·운동·통계의 HTTP 모듈은 각 기능이 소유합니다. 테스트와 검수 진입점은 제품 `src`와 분리합니다.

### 3.4 의존성 규칙

- `features`의 기능별 코드를 우선적으로 응집시킵니다.
- 공통 컴포넌트가 특정 기능에 직접 의존하지 않도록 합니다.
- 기능 간 순환 의존성을 만들지 않습니다.
- UI 컴포넌트에서 직접 HTTP 요청을 작성하지 않습니다.
- 네트워크 접근은 API 계층을 통해 처리합니다.
- 동일한 API 호출 및 데이터 변환 로직을 중복 구현하지 않습니다.
- 공통 코드로 이동할 때는 실제 재사용 필요성을 확인합니다.

### 3.5 구조 단순화

공통 판단 기준은 `AGENTS.md` 4.3~4.4절을 따릅니다.
기존 React·TypeScript 기능과 현재 구조로 간단히 해결할 수 있으면 새 추상화·상태 관리 도구·의존성을 추가하지 않습니다.
불필요한 전역 상태·컴포넌트 분할·중복 API 계층은 실제 필요성을 확인하고 정리합니다.

---

## 4. TypeScript 코드 작성 규칙

### 4.1 기본 원칙

- TypeScript의 Strict Mode를 사용합니다.
- 명확한 타입을 정의합니다.
- 추론 가능한 타입은 불필요하게 반복 선언하지 않습니다.
- `any` 사용을 지양합니다.
- 외부 데이터의 타입이 확정되지 않았다면 `unknown`을 우선 검토합니다.
- 불필요한 타입 단언을 피합니다.
- 런타임 데이터가 TypeScript 타입만으로 검증된다고 가정하지 않습니다.

### 4.2 네이밍 컨벤션

| Element | Convention | Example |
|:---|:---|:---|
| Component | PascalCase | `WorkoutCard` |
| Function | camelCase | `calculateVolume` |
| Variable | camelCase | `workoutDate` |
| Custom Hook | use + camelCase | `useWorkout` |
| Type | PascalCase | `WorkoutSession` |
| Interface | PascalCase | `WorkoutCardProps` |
| Constant | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT` |
| Component File | PascalCase | `WorkoutCard.tsx` |
| Hook File | camelCase | `useWorkout.ts` |

### 4.3 Type 및 Interface

- 객체 형태의 계약에는 `type` 또는 `interface`를 일관되게 사용합니다.
- Union Type은 필요한 상태를 명확하게 표현하는 데 사용합니다.
- 의미 없는 타입 별칭을 과도하게 생성하지 않습니다.
- API DTO와 UI 전용 모델을 구분합니다.
- 서버가 제공하는 타입과 클라이언트 내부 타입을 혼용하지 않습니다.
- 선택적 속성과 필수 속성을 명확하게 구분합니다.

### 4.4 Null 및 Undefined

- `null`과 `undefined`의 의미를 명확히 구분합니다.
- 선택적 값에 대한 기본 처리를 정의합니다.
- 값이 0일 수 있는 경우 Truthy/Falsy 검사에 주의합니다.
- Non-null Assertion(`!`)을 무분별하게 사용하지 않습니다.
- 데이터가 없는 상태를 정상적인 UI 상태로 처리합니다.

### 4.5 불변성

- 상태 객체와 배열을 직접 변경하지 않습니다.
- 새로운 상태를 생성하여 업데이트합니다.
- 외부에서 전달된 객체를 임의로 수정하지 않습니다.
- 필요한 경우 불변 데이터 구조를 사용합니다.

---

## 5. React 컴포넌트 설계

### 5.1 기본 원칙

- 함수형 컴포넌트를 사용합니다.
- 하나의 컴포넌트는 명확한 UI 책임을 갖습니다.
- 컴포넌트 이름만으로 역할을 이해할 수 있어야 합니다.
- 재사용이 필요한 부분은 의미 있는 단위로 분리합니다.
- 불필요한 컴포넌트 분할을 피합니다.
- 렌더링 과정에서 부작용을 발생시키지 않습니다.

### 5.2 컴포넌트 책임

컴포넌트는 가능한 한 다음 역할에 집중합니다.

- 데이터 표시
- 사용자 입력 처리
- 사용자 상호작용
- 접근성 제공
- 로딩 및 오류 상태 표시

다음 로직은 적절히 분리합니다.

- API 호출 및 응답 처리
- 복잡한 상태 변경
- 데이터 변환
- 운동 기록 관련 비즈니스 규칙
- 오프라인 저장 및 동기화

### 5.3 Props

- Props 타입을 명확히 정의합니다.
- 불필요하게 많은 Props를 전달하지 않습니다.
- Props를 직접 수정하지 않습니다.
- 기능별 의미가 드러나는 이름을 사용합니다.
- 여러 계층에 걸친 과도한 Props 전달을 피합니다.

### 5.4 재사용 컴포넌트

공통 컴포넌트는 실제 반복되는 패턴을 기준으로 생성합니다.

예시:

```text
Button
Input
Modal
Dialog
LoadingIndicator
ErrorMessage
EmptyState
WorkoutCard
```

`WorkoutCard`처럼 특정 도메인에만 사용되는 컴포넌트는
기본적으로 해당 Feature 내부에 배치합니다.

실제 공유 필요성이 생기면 공통 영역으로 이동합니다.

### 5.5 React Hooks

- Hooks는 React의 호출 규칙을 준수합니다.
- 조건문이나 반복문 내부에서 Hook을 호출하지 않습니다.
- Custom Hook은 재사용 가능한 상태 및 로직에 사용합니다.
- `useEffect`를 일반적인 데이터 계산 수단으로 남용하지 않습니다.
- 렌더링 과정에서 계산 가능한 값은 불필요하게 State로 저장하지 않습니다.
- 이벤트로 처리할 수 있는 작업은 이벤트 핸들러에서 처리합니다.
- Effect를 사용할 경우 의존성과 Cleanup을 검토합니다.

### 5.6 성능 최적화

- `useMemo`, `useCallback`, `memo`를 무조건 사용하지 않습니다.
- 실제 성능 문제를 측정한 후 최적화합니다.
- 불필요한 상태 변경 및 리렌더링을 줄입니다.
- 긴 리스트는 필요에 따라 가상화를 검토합니다.
- 화면 단위 Code Splitting을 적용할 수 있습니다.
- 대용량 라이브러리 도입 시 번들 크기를 확인합니다.

---

## 6. 상태 관리 규칙

### 6.1 상태 분류

상태는 성격에 따라 구분합니다.

| State | Recommended Tool |
|:---|:---|
| Local UI State | React useState |
| Complex Local State | useReducer |
| Server State | 전용 라이브러리 미도입; TanStack Query 채택 시 아래 지침 적용 |
| Shared Client State | 현재 React 상태; Zustand 채택 시 아래 지침 적용 |
| Form State | Local State / Form Library |
| Offline Data | 이미 시작한 운동의 IndexedDB 저장·오프라인 재실행 복원([12절](#12-진행-운동의-로컬-보호-및-복원)) |

모든 상태를 하나의 전역 Store에서 관리하지 않습니다.

### 6.2 Server State

서버 상태는 각 기능의 기존 조회 훅·컨트롤러가 관리합니다. 현재 TanStack Query는 미도입입니다. [화면 전환과 조회 계약](screen-transitions.md#조회캐시복귀)을 적용합니다.

대표적인 데이터:

- 사용자 정보
- 운동 종목
- 운동 이력
- 운동 루틴
- 운동 통계

규칙:

- Query Key는 일관된 규칙으로 정의합니다.
- 인증 사용자에 따라 Query Key를 분리합니다.
- 캐시 재사용 조건과 만료·무효화 기준을 해당 기능의 조회 계약에서 확인합니다.
- Mutation 성공 후 관련 Query를 갱신합니다.
- 불필요한 전체 Query 무효화를 피합니다.
- 로딩, 오류, 빈 데이터 상태를 구분합니다.
- Query Cache를 영구 저장소로 취급하지 않습니다.

### 6.3 Client State

Zustand는 현재 미도입입니다.
채택하는 경우 여러 컴포넌트에서 공유해야 하는 클라이언트 상태에 아래 지침을 적용합니다.

예시:

- 현재 화면의 공통 UI 상태
- 운동 중 임시 입력 상태
- 전역 모달 상태
- 앱 설정

규칙:

- 전역 상태는 실제 공유 필요성이 있을 때 사용합니다.
- Store의 역할을 명확하게 구분합니다.
- 서버 데이터를 불필요하게 복제하여 저장하지 않습니다.
- 영구 저장이 필요한 운동 기록을 메모리 Store에만 의존하지 않습니다.
- 인증 비밀 정보를 Persist Store에 무분별하게 저장하지 않습니다.

### 6.4 State 중복 방지

동일한 데이터를 여러 State에 저장할 경우
동기화 오류가 발생할 수 있습니다.

다음 원칙을 적용합니다.

- 원본 데이터의 소유 위치를 명확하게 정의합니다.
- 계산 가능한 값은 기존 State에서 파생합니다.
- API 응답과 클라이언트 편집 상태를 구분합니다.
- 편집 중인 데이터의 저장 시점과 서버 반영 시점을 명확하게 관리합니다.

---

## 7. Spring Boot API 연동

### 7.1 기본 규칙

`overload-app`은 `overload-server`의 REST API와 통신합니다.

기본 API Prefix:

```text
/api/v1
```

규칙:

- API 호출은 공통 HTTP Client를 사용합니다.
- Axios를 채택하는 경우 컴포넌트에서 인스턴스를 반복 생성하지 않습니다.
- API Endpoint를 여러 파일에 중복 하드코딩하지 않습니다.
- 요청 및 응답 타입을 명확하게 정의합니다.
- 서버 오류와 네트워크 오류를 구분합니다.
- 인증 및 인가 오류를 명시적으로 처리합니다.
- 백엔드에서 확정되지 않은 Endpoint를 임의로 구현 완료 처리하지 않습니다.

### 7.2 API Client

공통 HTTP Client는 다음 책임을 가집니다.

- Base URL 설정
- Timeout 관리
- 인증 정보 전달
- 공통 오류 정규화
- 요청 및 응답 처리

재시도는 요청의 특성을 고려해 적용합니다.

운동 기록 생성처럼 중복 실행이 위험한 요청은
서버의 멱등성 지원 없이 무조건 자동 재시도하지 않습니다.

### 7.3 API 타입

API DTO는 최신 확정 Backend 계약과 일치해야 합니다.
구버전 API·클라이언트·IndexedDB 지원 여부는 `AGENTS.md` 4.2절을 따르며, 호환성 전용 타입·변환·fallback은 기본으로 추가하지 않습니다.
현재 입력의 생략/명시적 제거, 정상적인 부분 수정, 고정 요청 및 미전송 데이터 보호는 구버전 지원과 구분합니다.

예시:

```typescript
type WorkoutSetResponse = {
  id: number;
  weight: string;
  reps: number;
  completed: boolean;
};
```

위 코드는 타입 구조를 보여주는 예시입니다.

실제 ID 타입, 필드 이름, 정밀도 및 응답 형태는
백엔드 API 계약을 기준으로 확정합니다.

정밀도가 중요한 Decimal 값은
서버와의 직렬화 방식을 협의합니다.

TypeScript `number`로 변환할 때
정밀도 손실 가능성을 검토합니다.

### 7.4 API 응답 처리

- API 응답이 항상 성공한다고 가정하지 않습니다.
- 예상하지 못한 데이터 형식을 고려합니다.
- 필수 데이터가 누락된 경우 명확하게 처리합니다.
- 성공과 실패를 사용자에게 구분하여 표시합니다.
- 서버 오류 메시지를 그대로 신뢰하여 HTML로 렌더링하지 않습니다.
- 필요한 경우 API 경계에서 런타임 검증을 수행합니다.

### 7.5 오류 처리

다음 상황을 구분합니다.

| Error | Expected Handling |
|:---|:---|
| Network Error | 연결 오류 안내, 안전한 재시도 |
| 400 | 입력 오류 안내 |
| 401 | 인증 상태 확인 및 재인증 유도 |
| 403 | 접근 권한 없음 안내 |
| 404 | 데이터 없음 안내 |
| 409 | 충돌 상태 안내 |
| 5xx | 서버 오류 안내 |

일시적인 서버 오류로 인해
입력 중인 운동 기록을 삭제하지 않습니다.

### 7.6 Query Cache 갱신

Mutation이 확정되면 관련 데이터의 버전과 캐시 범위를 갱신합니다. 전환 대기 중인 조회에도 최신 조건이 적용되는지 확인합니다. [조회·캐시·복귀](screen-transitions.md#조회캐시복귀)

예시:

```text
Create Workout
      |
      v
Mutation Success
      |
      v
Invalidate Workout Queries
      |
      v
Fetch Updated Data
      |
      v
Update UI
```

Optimistic Update를 사용할 경우
실패 시 복구 방법을 반드시 고려합니다.

---

## 8. UI 및 스타일링 규칙

### 8.1 모바일 퍼스트

Overload는 세련되고 깔끔한 모던 다크 모드를 사용하며, iPhone 15의 iOS Safari와 홈 화면 설치형 PWA를 우선 검증합니다.

- 모바일 화면을 기준으로 UI를 설계합니다.
- 작은 화면에서도 주요 기능을 사용할 수 있어야 합니다.
- 터치 입력을 기본 인터랙션으로 고려합니다.
- PC 및 태블릿에서도 정상적으로 동작하도록 확장합니다.
- 가로 스크롤을 불필요하게 발생시키지 않습니다.

### 8.2 스타일링

- UI v0.9는 CSS Custom Properties와 Vite의 CSS Modules를 사용합니다. A/B 비교에서 CSS Modules 방식을 채택했으며 Tailwind 실험은 종료했고 운영 앱에는 도입하지 않았습니다.
- 일반·디로딩은 레이아웃과 컴포넌트를 공유합니다. 앱 셸의 `data-theme`으로 배경·카드·텍스트·강조·경계·초점·차트 등 공통 역할 토큰을 선택하고, 화면별 표시 조건은 제품 명세를 따릅니다. 테마를 바꿀 때 입력·타이머·컴포넌트 상태를 보존합니다.
- 테마와 홈의 일반 보기 선택은 표시·조회 상태입니다. 디로딩 기간, 세션 소속, 쓰기 권한의 근거는 서버 상태입니다.
- 개발 전용 `/demo`의 어두운 색상과 시각적 분위기를 참고합니다. v0.9에 필요한 UI는 신규 작성할 수 있으며, 실제 계정 경로의 인증·운동 기록·오프라인 저장·동기화 동작은 보호합니다.
- 색상, 간격, 타이포그래피 규칙을 통일합니다.
- 같은 스타일의 불필요한 중복을 줄입니다.
- 임의 값 사용을 남용하지 않습니다.
- 반응형 스타일을 고려합니다.

### 8.3 공통 UI 컴포넌트

기존 자체 컴포넌트를 우선하며 UI v0.9에는 shadcn/ui를 도입하지 않습니다. [Dialog](../../src/components/Dialog.tsx)의 닫기·초점 복귀와 [NumberWheel](../../src/components/NumberWheel.tsx)의 숫자 선택·직접 입력을 재사용할 수 있습니다. 화면 가장자리 배치나 초점 이동이 복잡한 팝오버에 한해 Radix UI 같은 개별 primitive를 검토합니다.

새 공통 UI 부품은 `src/components/common-ui/`에서 CSS Modules와 기존 Onyx 역할 토큰을 사용합니다. 상위 화면이 상태와 콜백을 제공하며, 합성 데이터와 상태 전환 버튼은 독립 Preview에 둡니다. [공통 UI 구현과 검토 범위](#공통-ui-컴포넌트와-독립-preview--2026-11-19)

<a id="deload-shared-ui"></a>

**디로딩 공통 UI.** 디로딩은 같은 애플리케이션과 디자인 시스템의 한 모드입니다. 일반 모드에 대응 화면이 있으면 실제 홈·일정·루틴·기록·설정 컴포넌트를 공유하고, 상위 화면에서 테마·데이터·서버가 허용하는 기능과 권한을 연결합니다. 레이아웃과 조작은 기존 승인을 따릅니다. 기간 시작·편성 미리보기처럼 디로딩에만 있는 흐름도 공통 부품과 시각 토큰을 사용합니다. 재사용 가능한 영역의 디자인은 기존 결정으로 적용하고, 디로딩 고유 흐름에 남은 새 디자인 결정만 별도로 논의합니다.

앱 셸은 현재 보기와 화면에 표시 중인 확인된 세션 소속으로 역할 토큰을 선택합니다. 진행 중 일반 보기에선 Dusty Blue와 읽기 전용 보호를 적용하고, 디로딩 보기와 디로딩 세션에는 Mint Sage를 적용합니다. 성공·경고·오류 의미색은 공통 토큰을 유지합니다. 화면 게시는 기존 목적지 준비·캐시·300ms 처리 표시 정책을 따릅니다.

직접 완료 당일에는 서버 `returnedToGeneral`을 기준으로 테마·일반 관리 권한과 START 보호를 분리합니다. 수동 복귀 후 해당일만 홈에서 휴식으로 표시하고 다음 날짜에는 기존 일정으로 돌아갑니다. 종료 ACK나 저장된 종료 세션이 앞선 경우 대기 중인 오프라인 재실행 허용은 발급하지 않습니다. 아직 권한이 유효한 상태에서 실제 저장이 실패하면 안내합니다. [기간 계약](../../../overload-server/docs/api/deload-periods.md#완료취소자동-종료--g5-3)

홈과 분석 카드의 게이지는 동일한 `DeloadGauge`와 `deloadProgress`를 사용합니다. 일반 계정은 서버의 확정 분수와 `INITIAL`의 초기값을 사용하고, 미확정과 분석 OFF를 구분합니다. 8주를 초과하면 수치를 유지하며 채움만 100%로 제한합니다. 서버 `displayWeeks`가 있으면 분석 OFF나 기간 진행·완료 화면에서도 이 값으로 6/8주·75%를 표시합니다. 추천은 `recommendationReady`, 자격은 `eligible`과 사유를 사용합니다. [분석 API](../../../overload-server/docs/api/deload-analysis.md) · [기간 자격](../../../overload-server/docs/api/deload-periods.md#자격)

### 8.4 터치 UI

- 버튼과 입력 영역은 충분한 터치 크기를 확보합니다.
- 인접한 버튼 간 오작동이 발생하지 않도록 합니다.
- 주요 작업은 한 손으로 조작하기 쉽게 배치합니다.
- Hover에만 의존하는 기능을 만들지 않습니다.
- Swipe 등의 제스처에는 필요한 경우 대체 조작을 제공합니다.

### 8.5 Safe Area

iPhone의 화면 구조를 고려합니다.

- 상단 상태바 및 노치 영역
- Dynamic Island 주변 영역
- 하단 Home Indicator
- 가상 키보드 영역

필요한 경우 CSS Safe Area 값을 사용합니다.

```css
.safe-bottom {
  padding-bottom: env(safe-area-inset-bottom);
}
```

실제 viewport 설정과 브라우저 동작을 확인한 뒤 적용합니다.

### 8.6 접근성

- 의미 있는 HTML 요소를 사용합니다.
- 버튼은 실제 `button` 요소를 우선합니다.
- 입력 요소에 Label을 제공합니다.
- 키보드 접근성을 유지합니다.
- 명확한 Focus 표시를 제공합니다.
- 텍스트와 배경의 충분한 대비를 확보합니다.
- 색상만으로 상태를 표현하지 않습니다.
- 아이콘 버튼에 접근 가능한 이름을 제공합니다.
- 동적인 상태 변화는 필요한 경우 보조 기술에 전달합니다.

### 8.7 v0.9 적용 범위와 구현 상태

<a id="work03-home-setup-status"></a>

**WORK 03-C-01~02-R01 · v0.15.75.** 일반 HOME은 확정 루틴 0건과 미설정 일정에 다음 조작을 안내한다. 마지막 루틴 삭제 후에는 적용 이력을 유지하면서 루틴 만들기와 가져오기를 다시 제공한다. 최초 빈 홈과 홈에서 생성·가져오기·당일 선택에 이어 준비된 조작은 계정·운동 세대별 홈 인스턴스에서 각각 한 번 강조한다. 가져오기와 일정 저장은 성공 결과를 유지하고 후속 조회가 실패하면 기존 복구 경로를 사용한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work03-home-setup-decision) · [화면 전환](screen-transitions.md#work03-home-setup-transitions)

**WORK 03-C-01~02-R02 · v0.15.76.** 홈에서 시작한 루틴 생성은 완료 모달과 목적지 홈을 함께 공개한다. 생성 성공 뒤 후속 목록 조회 실패는 기존 읽기 복구로 처리한다. 적용 이력이 있는 홈에서 마지막 루틴 삭제 후 새로 생성하거나 가져오면 현재 휴식일을 표시하면서 전체 필터의 당일 후보를 제공한다. 적용 일정 저장과 탭 이탈 및 앱 재실행은 일반 홈 선택 정책을 적용한다. [전환과 읽기 경계](screen-transitions.md#work03-home-setup-transitions)

**WORK 03-C-03 · v0.15.77.** 기본 배정이 없는 일반 홈에서 `statistics/performed-exercises`를 `sessionScope=GENERAL`, `limit=1`, 계정 일정 시간대의 오늘부터 다음 날까지의 `workoutDate` 범위로 조회한다. 종료·삭제·유효 실제 수행의 판단은 서버 계약을 적용한다. 최근 3건은 표시 전용이며 주간 Overview로 공식 달성 상태를 계속 표시한다. 운동 요약에서 복귀할 때 서버에서 확인된 실제 수행을 사용해 안내를 표시하고, 새 조회와 정정·삭제 뒤에는 최신 기록을 적용한다. 앱 버전 갱신은 선택 업데이트이며 로컬 저장소 초기화가 필요 없다. [전환과 오류 복구](screen-transitions.md#work03-home-record-return)

**WORK 03-C-03-R01 · v0.15.78.** 일반 홈 복귀에서 당일 실제 수행, 최근 운동 목록과 주간 결과를 새로 확인한다. 같은 범위의 이전 당일 기록과 최근 목록은 두 조회가 끝날 때까지 화면에 유지한다. 일정과 등록 루틴, 실제 수행 및 보호 상태로 안내를 결정한다. [복귀와 검증 경계](screen-transitions.md#work03-home-record-resume)

**WORK 03-C-03-R02 · v0.15.79.** 일반 홈의 기록 안내는 기존 주간 Overview의 `plannedDays`에서 홈 시간대의 오늘을 확인한다. 보조 문구는 적용 일정의 명시적 `REST`와 `plan: null` 근거가 있을 때 휴식일을 안내한다. 일정 미설정, 과거 배정 계획 보존, 당일 일정 근거 미확인에서는 기록 탭을 안내한다. 이 문구와 공식 달성 표시, 달력의 상세 날짜 선택은 각각 기존 계약을 적용한다. [화면 조작](../product/ui-ux.md#31-홈--home)

**WORK 03-C-P01 · 공통 Preview.** 실제 홈·루틴·일정·운동 화면에서 82개 합성 상태를 검수한다. 홈은 `HomePanel`의 일정·기록 판정과 강조를 적용한다. 검수 진입점은 별도 공통 Preview 빌드에서 제공하며 앱 릴리스는 v0.15.79를 유지한다. [시나리오 및 검수 절차](../../scripts/review/ONBOARDING-PREVIEW.md)

**WORK 03-C-04 · 스팟라이트 Preview.** [별도 검수 메뉴와 6개 직접 주소](../../scripts/review/ONBOARDING-PREVIEW.md#work-03-c-04-첫-운동-스팟라이트-가이드)에서 실제 `HomeView`에 세 가지 메모리 상태를 전달한다. 가이드 이동 중에는 기존 홈의 900ms 강조를 재생하지 않는다. 완료와 건너뛰기는 예시 상태를 버리고 기존 `HomePanel`로 복귀한다. 격리 및 공통 서버의 Chromium에서 기존 82개 상태와 대표 경로 A~E, 신규 가이드의 조작과 저장 격리를 확인했다. 제품 노출 정책과 저장 기능은 미적용이며 실제 iPhone과 디자인 최종 승인은 별도 검수 대상이다.

**WORK 03-C-04-R01 · Preview 내부 분리와 복귀.** `tests/fixtures/review`의 `SpotlightGuide.tsx`와 `spotlight-position.ts`가 단계 배열과 대상 선택자로 안내·위치·포커스를 처리한다. 홈 문구와 예시 상태는 `spotlight.ts`와 `SpotlightHome.tsx`에 둔다. 선택 목록도 강조하고 2·3단계 종료 시 원래 홈의 준비 신호와 강조 해제를 확인한 뒤 배경을 밝힌다. 공통 서버 Chromium에서 82개 상태, A~E, 목록 터치와 Esc, 대상 제거·복구, 종료 프레임을 확인했다. 공통 Preview 회귀 검사 34개 중 32개가 통과했고 기존 확장 화면과 오류 안내 검사 실패 2개는 남아 있다. 제품 및 실기기 승인 범위는 유지한다.

격리 Chromium과 실제 Spring·PostgreSQL에서 루틴 생성과 JSON 가져오기 각각의 START·FINISH, 마지막 루틴 삭제, 일정 저장과 동시 변경, 가져오기·일정 저장 뒤 조회 실패 및 복구를 확인했다. 공통 4175·4176은 최소 지원 v0.15.66을 유지해 v0.15.75 선택 업데이트를 제공한다. iPhone 실기기 검수와 사용자 최종 승인은 대기 중이다. [공통 실행과 적용 근거](../../scripts/review/COMMON-REVIEW.md#work03-c-r01-common-review)

**2026-12-26 · 2차 배포 전 피드백 · v0.15.85.** 공개 DEMO의 긴 유산소 중 운동이 먼저 마감되던 문제를 [진행 운동 중 유지](../product/Overload_UI_Decision_Log_v0.9.md#demo-active-workout-deadline) 결정으로 수정했다. 서버는 편집 중인 DEMO 로그인에 2시간 절대 만료만 적용한다. PWA는 운동 화면의 비활동 안내를 제거하고 자동 마감 이유를 안내한다. 또한 [미확인 표시와 빈 데이터](../product/Overload_UI_Decision_Log_v0.9.md#record-unknown-policy) 결정에 따라 일정 등록 전 날짜를 미수행으로 표시하고 운동량 추이의 총중량 선택을 항상 제공한다. [주간 일정 루틴의 유연한 달성 인정](../product/Overload_UI_Decision_Log_v0.9.md#flexible-weekly-achievement)에 따라 홈과 기록은 실제 수행한 루틴과 `다른 날 수행`을 표시한다. 설정에 [편의 기능](../product/Overload_UI_Decision_Log_v0.9.md#convenience-settings)을 추가해 `운동 중 중량 안내`와 유산소 거리 자동 추정을 기기별로 전환한다. [운동 자동 시작](../product/Overload_UI_Decision_Log_v0.9.md#auto-start-exercise)은 웨이트 준비 화면에서 2~4분을 세고 기존 시작 저장 경로를 호출한다. 설정값은 `settings/convenience.ts`, 남은 시간은 `workout-flow/useStartCountdown.ts`가 관리한다. 홈 이번 주 일정은 [오늘 결과와 현재 태그](../product/Overload_UI_Decision_Log_v0.9.md#home-week-today-result)를 표시한다. [운동 취소](../product/Overload_UI_Decision_Log_v0.9.md#workout-cancel)는 동기화 관리자의 `cancelWorkout`이 서버 확정을 받은 뒤 로컬 기록을 정리한다. [휴식 안내와 기본값](../product/Overload_UI_Decision_Log_v0.9.md#rest-guide-defaults), [성장 추적의 첫 운동 기록](../product/Overload_UI_Decision_Log_v0.9.md#growth-first-workout)과 [보기 전환 색 물들임](../product/Overload_UI_Decision_Log_v0.9.md#deload-view-tint)을 적용했다. 물들임은 `app/themeShift.ts`가 처리한다. 서버와 PWA를 함께 배포해야 한다. 별도 피드백 브랜치의 검수 번들이며 통합 병합 때 버전을 다시 맞춘다. 실기기 확인은 남아 있다.

**2026-12-23 · WORK 03-B · v0.15.73.** WORK 03-A-03의 최종 시연을 승인된 제품 시작 화면에 적용했다. 현행 가이드는 [WORK 03-C-01~02](#work03-home-setup-status)를 따른다. [승인 결정](../product/Overload_UI_Decision_Log_v0.9.md#work03-entry-decision) · [사용자 조작](../product/ui-ux.md#work03-entry-ux) · [검수 이력](../../scripts/review/COMMON-REVIEW.md#work-03-b-실제-시작-화면과-인증)

2026-12-23 · WORK 03-B 승인된 시작 화면과 실제 인증 진입 정책을 제품 v0.15.73에 통합했다. 일반 로그인 이력(표시용 값 `overload.hasSignedIn`), 데모 직접 인증과 종료 복귀, 공통 뒤로가기·History 및 공개 문서 복귀를 기존 `AuthController`와 공통 앱 셸에 연결했다. 미니어처와 재생 상태는 시작 화면에서 로그인·문서로 이동하는 동안 정지하고 복귀 시 유지한다. 서버 API·운동 데이터·DB 스키마 변경은 없다. [인증 계약](authentication.md#work-03-b-시작-화면과-인증-진입)

실제 Chromium과 별도 임시 PostgreSQL 18.6·Flyway V87에서 공개 DEMO의 운동 START·60kg 3회 1세트·FINISH, OTP 취소와 재요청 제한, 일반 인증 및 로그아웃, 데모 만료와 일반 로그인 이력별 재실행을 검증했다. 503·느린 세션 조회에서 익명 화면의 미노출, 온라인 복구, OAuth 미확인·실패 복귀, 이력 저장소 오류를 확인했다. 공통 PC에서 320·360·393·430·1280px 배치, 동작 줄이기와 독립 Preview를 확인했다. FAST의 기존 운동 상세 Chromium 초기화 및 루틴 상세 기대값 오류 두 건은 A-03과 동일하다. 외부 Google·실제 메일 및 iPhone Safari/PWA 조작은 실기기 검수 범위다. [공통 검수 결과](../../scripts/review/COMMON-REVIEW.md#work-03-b-실제-시작-화면과-인증)

2026-12-23 · WORK 03-A-03 시작 화면 Preview 변경안(이후 WORK 03-B에 최종 시연 적용). 주간 일정은 월요일 기준으로 한 주씩 순환하는 합성 사례다. 주간 루틴 제목과 운동 상세는 고정하고 자동 순환 아이콘 회전과 함께 주차·날짜·배정을 전환한다. 벤치 프레스 60kg 3세트를 계획·기록·분석 결과·일반 운동 기준으로 연결한다. 일반 3세트 10회와 디로딩 추천 2세트 8회 예시는 DL-40~43을 따른다. 사용자가 멈추면 시연 시간과 현재 모션을 보존하고 재생 버튼으로 이어 본다. 직접 이동하거나 마지막 장을 마치면 자동 재생 버튼을 숨긴다. 제품 진입 정책, 버전 및 실제 저장 데이터에는 영향이 없다. [검수 항목](../../scripts/review/COMMON-REVIEW.md#work-03-a-03-시작-화면-모션)

첨부 증분 패치 적용 검사 및 9개 파일 SHA-256 확인 후 A-02에 반영했다. 공통 재생 아이콘과 달의 일반·디로딩 `tone`을 사용하며 `useWelcomePlayback`에서 활성 카드의 브라우저 모션과 방문 시계를 함께 정지한다. 이동 중인 기존 카드와 백그라운드에서 모션을 정지하고 새로 정렬된 장은 처음부터 시연한다. 격리 Chromium A-01·03 통과, 최종 공통 PC Chromium 시작 화면 및 기존 인증 회귀 4건 PASS. 자동 정렬 완료 시각 0·5,349·10,679·16,006ms, 마지막 자동 종료 20,994ms를 실측했다. 루틴·숫자·완료 세그먼트·성장·회복의 진행 중 정지(각 5.3초)에서 실제 애니메이션 시간, 스타일 및 표시값 동결과 재생 후 진행을 확인했다. 작은 화면, 200% 글자 확대, Safe Area, 수동·빠른 역방향 및 탭 복귀, 동작 줄이기, API·저장소 호출 차단 검사를 통과했다. TypeScript·ESLint·제품/독립 Preview 빌드 PASS, FAST는 731건 중 729건 PASS로 A-02의 운동 상세 Chromium 초기화 및 루틴 상세 기존 기대값 오류와 같다. PC·기존 CA 기반 LAN HTTPS 자산 해시 56개와 제품 파일 5개, Health UP을 확인했다. 실제 iPhone 및 최종 디자인 승인은 대기 중이다.

2026-12-23 · WORK 03-A-01 디자인 초안 승인 및 WORK 03-A-02 시연 검수안(과거 이력, 최종 동작은 A-03·B). 승인된 시작 화면 배치 안에서 `WelcomeScreen`과 [`useWelcomePlayback`](../../src/features/auth/useWelcomePlayback.ts)을 연결했다. 초기 1→4 슬라이드 자동 시연은 한 번 진행하며 각 정렬 완료 후 5초를 확보한다. 직접 스와이프·점·방향키·자동 중지 버튼은 자동 진행을 종료하고 다시 진입한 슬라이드는 자체 시연을 초기 상태부터 실행한다. 동일 슬라이드 재선택은 진행 중인 상태를 유지한다. 스크롤 정렬 완료와 시연 시작을 구분하고, 백그라운드에서 시연 시간을 일시 정지하며 동작 줄이기에서는 정적인 완료 상태로 표시한다.

루틴 일정은 공통 `PresetNumberBadge`와 `WeekDateGrid`를 사용해 WORK 02-B-04의 125ms 퇴장·125ms 진입 사이에 번호·이름·요일 배정·하단 상세를 같은 데이터로 교체한다. 운동 기록은 3세트 8→9→10회, 공통 완료 체크와 진행 세그먼트 채움, 마지막 세트 강조 순으로 진행한다. 성장 SVG는 시간 축 1·4·8주에 대응하는 경로와 현재 중량을 같은 합성 데이터에서 계산하고 원형 점과 선 채움을 그린다. 디로딩은 카드 내부 일반→Mint Sage 전환, 달 아이콘 및 비교 수치 60→50kg·3→2세트 공개를 적용한다. 실제 최초 진입·인증·API·DB 변경 없이 공통 Preview에서 최종 디자인 승인을 기다린다. [검수](../../scripts/review/COMMON-REVIEW.md#work-03-a-02-앱-시작-화면-시연-preview)

격리 Chromium 03-A-01·02와 공통 PC 4175의 시작 화면·기존 인증 회귀 4건 PASS, 최종 모션 보완 후 실제 PC 시작 화면 검사 1건을 다시 통과했다. 자동 시연의 정렬 완료 시각은 0·5,323·10,648·16,000ms, 마지막 자동 중지 시각은 20,992ms다. 모바일 4개 크기 및 PC에서 배치와 모션, 양방향 터치·빠른 역방향·직접 선택·트랙패드 중단·같은 장·재진입·크기 변경·백그라운드 복귀·동작 줄이기·하단 버튼과 SVG 점의 수치 일치를 검증했다. TypeScript·ESLint·제품 및 Preview 빌드는 PASS, FAST는 731건 중 729건 PASS로 03-A-01의 운동 상세 Chromium 초기화·루틴 상세 기대값 실패 2건과 동일하다. 제품 v0.15.72·최소 v0.15.66·Worker `425259e1442f1483002a82be` 유지, PC·기존 CA 기반 LAN HTTPS 양쪽 자산 해시와 Health UP 확인. 실제 iPhone 및 최종 디자인 검수 대기다.

2026-12-22 · WORK 03-A-01 · 앱 시작 화면 디자인 검수안. [`WelcomeScreen`](../../src/features/auth/WelcomeScreen.tsx)은 공식 워드마크·슬로건과 공통 카드·주간 날짜 그리드·진행 표시·완료 체크·아이콘·버튼을 사용한다. 합성 벤치 프레스 예시를 계획·수행·성장·회복 순서로 표시하고, 수동 좌우 스와이프와 점 선택·키보드 이동을 적용했다. 실제 로그인 진입 경로는 기존 승인 상태이며, 자동 전환 및 내부 시연 애니메이션은 디자인 승인 이후 WORK 03-A-02에서 다룬다. `common-ui-preview.html?fixture=welcome`은 Preview 전용 콜백으로만 동작한다. 제품 번들, API, DB, 초기화 및 업데이트 정책의 적용 대상은 기존 v0.15.72다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work-03-a-01-앱-시작-화면-preview)

TypeScript·ESLint·제품 및 Preview 빌드, 격리 및 공통 PC의 신규 시작 화면 Chromium 검사와 기존 인증 Preview 회귀 2건 PASS. 모바일 4개 크기·PC 배치, Safe Area 에뮬레이션, 200% 글자 확대, 44px 점 선택, 연속 역방향 조작, 경계 및 동작 줄이기와 합성 버튼을 검증했다. FAST는 731건 중 729건 PASS, 기존 운동 상세 Chromium 초기화와 루틴 상세 기대값 오류 2건이 남았다. 운동 상세는 별도 권한으로 재실행 시 기존 운동 시작 정렬 시간 초과가 재현됐다. LAN TLS는 기존 CA를 사용한 실제 HTTPS 응답과 자산 해시가 일치했으며 격리 Chromium은 `ERR_CERT_AUTHORITY_INVALID`로 탐색이 차단됐다. 실제 iPhone 검수와 디자인 승인은 대기 중이다.

2026-12-22 · WORK 02-H · v0.15.68. 확인된 이메일에 공통 연결 상태를 표시하고 유효 증명 후 Google 연결 요청을 바로 시작한다. 이메일 변경 입력을 로그인과 일치하도록 검사하고, 발급 제한과 검증 제한을 독립 표시한다. 신규 인증 Preview는 기존 common-ui-preview.html의 `?authAccount=1` 경로에서 실제 로그인·계정·기기 UI와 메모리 전용 fixture를 사용한다. 인증 집중 Node 95건, TypeScript·ESLint·제품 빌드 및 Preview 빌드, 격리 PostgreSQL OTP 회귀 1건을 통과했다. 4개 모바일 폭과 2개 테마의 새 Chromium 검사는 시작 전 자동 승인 시간 초과 및 일반 권한 Chromium 기동 실패로 완료되지 않았다. 공통 PC 4175·LAN TLS 4176에서 Health UP, 최신 v0.15.68·최소 v0.15.66, Worker `912b68cc9bac2af22ccd63f2`, 인증 Preview HTTP 200과 버전 표식을 확인했다. 선택 업데이트이며 기존 V87을 사용한다. [인증](authentication.md#work-02-h-계정-설정과-otp-제한-표시) · [공통 Preview](../../scripts/review/COMMON-REVIEW.md#work-02-h-인증-preview)

2026-12-22 · WORK 02-H 인증 디자인 추가 검수 · 소스 v0.15.69. 공통 ActionButton 규격 및 OTP 입력·시간·재전송의 공통 표현, 재인증·이메일 변경 카드와 직접 접속 가능한 합성 상태를 구현했다. 인증 UI Node 21건, TypeScript, ESLint, 제품 빌드 및 Preview 빌드를 통과했다. 공통 실행기의 정적 Preview 파일만 독립 갱신하여 PC 4175에서 v0.15.69 재인증 화면 렌더링을 확인했다. 기존 제품 v0.15.68과 Worker는 유지 중이며 제품 교체·LAN 재확인 및 4개 모바일 폭의 computed style 검사는 권한 검토 시간 초과와 일반 권한 Chromium 기동 실패로 남아 있다. [공통 Preview](../../scripts/review/COMMON-REVIEW.md#work-02-h-인증-preview)

2026-12-22 · WORK 02-I-01 · 최종 검수본 v0.15.71. 로그인 수단 카드 내부의 확정 인증 단계에 200ms opacity와 250ms 실측 높이 전환을 적용하고, OTP 검증 후 다음 화면을 함께 게시한다. 집중 Node 78건, Chromium 인증 Preview 3건(320·393px 내부 전환, 기존 4개 폭 인증 UI, 기기 관리 페이지 페이드·포커스), TypeScript·ESLint·프로덕션 및 검수 빌드 PASS. FAST는 733건 중 730건 PASS, 운동 시작 정렬 시간 초과와 루틴 상세 기대값 오류가 남았다. 루틴 상세와 추가 Phase D의 설정 요약·History 실패는 이전 HEAD에서도 재현했다. 운동 시작 시간 초과는 단독 재검에서도 발생했으며 해당 fixture의 운동 흐름은 변경 범위 밖이다. PC 4175·LAN TLS 4176에서 Spring UP, 최신 v0.15.71·최소 v0.15.66, Worker `99c8a8e21da27e371c05d7d0`, 각 출처 정적 해시 40개와 이전 진입 자산 2개, 인증 Preview 버전을 확인했다. 같은 V87 DB의 운동 125건·수행 세트 1,387건·주간 프리셋 4건 지문이 최종 교체 전후 일치했다. 선택 업데이트이며 저장소 초기화는 필요 없다. iPhone Safari·설치형 PWA의 키보드·OTP 자동완성과 실제 기기 전환 확인은 남아 있다. [인증 단계](authentication.md#work-02-i-01-계정-내부-단계-전환) · [검수 주소](../../scripts/review/COMMON-REVIEW.md#work-02-i-계정-단계-전환)

2026-12-22 · WORK 02-I-01 전환 깜빡임 후속 · v0.15.72. 내부 opacity·height의 첫 프레임에 `backwards` 채움을 적용하고 OTP 입력 및 직전 오류를 요청 완료까지 유지한다. 증명 만료가 진행 요청의 표시 단계를 먼저 바꾸지 않도록 하며 Google 해제 확인 데이터와 복귀를 함께 게시한다. 집중 Node 79건, Chromium 인증 Preview 3건(전환의 생성 시점·프레임별 단조 변화 및 500ms 지연 중 입력·오류·높이 검증 포함), TypeScript·ESLint 및 제품·검수 빌드 PASS. FAST 734건 중 733건 PASS, 기존 HEAD에서 재현한 루틴 상세 기대값 오류 1건이 남았다. PC 4175·LAN HTTPS 4176 Health UP, 최신 v0.15.72·최소 v0.15.66, Worker `425259e1442f1483002a82be`, 각 정적 해시 40개와 v0.15.71 진입 자산 2개, Preview v0.15.72를 확인했다. V87 운동·수행 세트·프리셋 지문이 교체 전후 일치한다. 선택 업데이트이며 로컬 초기화가 필요 없다. 실제 iPhone의 전환 감각은 사용자 검수 범위다.

2026-12-22 · WORK 02-G-01~03 · v0.15.67. 공통 게이트웨이의 일반 이메일 제한을 승인된 실발송 옵션으로 전환했다. 최초 OTP 발급 전에 입력 화면을 유지하고 발급 이후 공통 헤더·오류 상자를 사용한다. 일반·디로딩 홈은 Overview의 날짜별 확정 표시 판정을 사용하며 오늘 이후에는 요일을 유지한다. 공통 데이터에서 12/21은 일정 v10·미운동·검토 커서 미진행으로 SCHEDULED였으며, 12/22는 종료 운동의 BELOW를 홈 타일에 표시했다. 공통 일별 검토 재개 후 12/21의 MISSED를 확인했다. 집중 Node 132건 및 추가 게이트웨이 회귀 1건, 격리 Chromium 320px 인증 흐름, 서버 단위 40건·격리 PostgreSQL 통합 126건, TypeScript·ESLint·빌드 통과. 공통 PC 4175·LAN TLS 4176의 Health UP, 최신 v0.15.67·최소 v0.15.66, Worker `43f1a1576cb101f3833ba628`, 각 출처 정적 파일 및 문서 해시 263개를 확인했다. V87·운동 125건·수행 세트 1,387건·진행 운동 0건을 보존했다. 선택 업데이트이며 로컬 초기화는 없다. 실제 수신과 iPhone 실기기는 사용자 직접 검수 범위다. [공통 실행](../../scripts/review/COMMON-REVIEW.md#work-02-g-공통-실메일-검수)

2026-12-22 · WORK 02-F-03 · v0.15.66. 공개 DEMO의 서버 만료·활동 연동, 운동 상단 안내, 로그인 기기별 미전송 차단을 적용했다. 관련 Node 94건, 로그인 안내 1건 및 격리 Chromium 실제 클릭·스크롤·자동 복귀·재실행·만료와 공개 디로딩 편집권·상단 안내를 확인했다. 과거 04-B 디로딩 초기 분수 표기 기대값은 기존 HEAD에서도 같은 실패를 재현했다. TypeScript·ESLint·빌드 통과. 공통 4175와 LAN TLS 4176의 최신·최소 지원 v0.15.66, V87, Worker `4c15040d61705c595660fd05`, 정적 해시 40개를 확인했다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work-02-f-03-공통-검수) · [PWA 인증](authentication.md#work-02-f-03-공개-demo-이용-시간)

2026-12-22 · WORK 02-F-00~02. 정식 회원의 로그인·재인증 이메일 1개와 선택 Google 최대 1개를 적용했다. Google 최초 가입은 보증된 미점유 주소만 자동 등록하고, 불확실한 주소와 기존 계정 연결은 이메일 OTP로 확인한다. 기존 CONTACT와 EMAIL 다중 연결 경로를 제거했다. [PWA 인증](authentication.md)

공통 검수의 PostgreSQL 18.7을 V86에서 V87로 전환했다. 운동 125건·수행 세트 1,387건·루틴 17건·주간 프리셋 3건·로그인 기기 29건·세션 속성 105건과 신원 소유 정보의 전후 지문이 일치했다. [PC](http://127.0.0.1:4175/)와 [LAN HTTPS](https://192.168.0.3:4176/)에서 Spring UP, v0.15.64, Worker `ce6568c62d83c457168cc080`, 정적 파일 40개 해시를 확인했다. v0.15.62에서 최초 전환한 v0.15.63의 Google 가입 종료 상태를 정리한 후 최종 번들을 교체했다. 구 인증 계약 종료로 최소 지원은 v0.15.37에서 v0.15.64로 상향했다. 미전송 운동 및 IndexedDB 초기화는 없다. 실메일·실제 Google·iPhone·운영 전환은 수행하지 않았다.

TypeScript·Vite 빌드와 ESLint, 인증 관련 118건, G-01 23건을 통과했다. 0.15.63의 설정·업데이트 회귀 11건도 통과했다. 최종 Chromium 제품 빌드에서 가상 API로 320·360·393·430px 일반·디로딩 화면과 CSP 위반 없는 Google 연결 탐색을 확인했다.

**2026-12-22 · WORK 02-E-01~02 · v0.15.62.** 공개 체험을 포함해 현재 인증 계정의 서버 등급이 TEST이면 휴식 테스트를 표시하고 저장할 수 있다. 일반·디로딩 공통 세트 완료는 저장을 적용하는 시점에 같은 조건과 해당 계정·세대의 기기 설정을 다시 읽는다. 새 저장 키에서 기본 OFF로 시작하며 이전 휴식 테스트 값의 이관은 없다. 설정 메인 공지사항에는 공통 확성기 SVG를 적용했다. [화면과 조작](../product/ui-ux.md#휴식-타이머-알림)

격리 Chromium에서 공개 체험의 기본 OFF와 ON 전환, 이전 ON 미이관, FREE·PLUS의 영역 제거를 검증했다. 일반·디로딩 실휴식과 알림·공지 회귀 26건, TypeScript·ESLint·빌드가 통과했다. F-56·Q-01-R·FRONT 18 및 두 테마의 아이콘 규격·정렬은 v0.15.61 검수에서 확인했다. iPhone Safari와 홈 화면 앱의 실기기 검수는 남았다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-e-review)

FAST v0.15.62는 799건 중 796건을 통과했다. 루틴 상세 유산소 마크업 기대값은 앞선 검수에서도 실패했다. 운동 상세에서 돌아온 뒤 첫 세트 완료 전에 시작 화면의 정렬을 기다리는 Chromium 하위 검사와 이를 포함한 상위 검사는 시간 초과했으며 단독 재실행에서도 같은 지점에서 멈췄다.

**2026-12-22 · WORK 02-D-01~02 · v0.15.60.** 사용 제조사 설정은 저장된 선택과 루틴 사용 제조사를 먼저 표시한다. 편집 진입 시의 정렬 기준을 편집이 끝날 때까지 사용하며, 검색과 지역 필터도 이 순서를 따른다. 기존 공통 체크와 서버가 반환하는 루틴 건수·잠금을 사용한다. [화면과 조작](../product/ui-ux.md#phase-1-07-사용-제조사-설정)

일반·디로딩 루틴 생성·편집 및 온라인 진행 운동의 장비 선택은 공통 제조사 드롭다운 하단에서 기존 설정을 연다. 사용자·세대 범위의 자식 History를 사용하고 원래 편집기는 마운트된 상태에서 숨긴다. 설정의 확정 응답을 같은 계정 상태에 반영하고, 복귀 시 기존 상세 복귀 처리로 스크롤과 포커스를 복원한 뒤 같은 입력의 목록을 연다. 작성 중 제외된 제조사 참조를 보존하며 갱신된 후보에서는 제외한다. 일반 루틴이 유효한 참조를 저장하면 기존 서버 정책에 따라 해당 제조사가 선택에 포함된다. [제조사 계약](../../../overload-server/docs/api/standard-exercise-catalog.md#phase-1-07-제조사-분류와-계정-선택) · [설정 바로가기](../product/ui-ux.md#work02-d-manufacturer-shortcut)

격리 Chromium에서 일반·디로딩 각각의 생성·편집을 거쳐 정렬, 연속 체크에 따른 내부 스크롤, 검색·필터, 잠금, 설정 저장·취소·미저장 뒤로가기, 작성값과 원래 드롭다운 복원을 확인했다. 320·360·393·430px의 폭과 위쪽으로 열린 목록에서 고정 하단 액션을 확인했다. 등록 제조사 0개에서도 `미지정`과 액션이 남는다. 계약 회귀 99건이 통과했다. 별도의 앱 셸·운동 UI·버전 검사 33건 중 루틴 상세 유산소 마크업 기대값 한 건은 작업 전 HEAD에서도 실패했다. 실제 iPhone Safari와 설치형 PWA의 터치·Safe Area는 실기기 검수 대상이다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-d-review)

**2026-12-22 · WORK 02-C-01~02 · v0.15.58.** 일반·디로딩 기록 탭의 주간 Overview에 전체 완료 이력 여부와 기간 내 완료 세션 수, 계획 부재 여부를 적용했다. 첫 운동 완료 후에는 기존 운동 변경 revision으로 재조회해 요약 내용을 전환한다. 계획 없음·정상 0·계획 근거 부족·조회 실패를 구별하며 기존 실패·재시도와 직전 확정 응답 보존을 사용한다. 독립 빈 카드의 외곽과 중앙 배치를 루틴 목록에 맞췄다. [화면과 예외](../product/ui-ux.md#work02-c-record-summary) · [서버 계약](../../../overload-server/docs/api/statistics.md#get-apiv1statisticsoverview)

TypeScript·ESLint·프로덕션 빌드, 기록·통계 집중 회귀와 첫 저장에 따른 재조회 검사를 통과했다. 격리 Chromium의 320·360·393·430px에서 일반·디로딩의 상태별 주간 요약 높이 차이가 1px 미만이며 루틴과 운동 기록의 기본 Empty 카드는 모두 168px이다. 393px의 기존 일반 요약은 약 261px이며 디로딩에도 같은 요약 규격을 적용했다. iPhone Safari와 설치형 PWA는 사용자 검수 대상이다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-c-review)

**2026-12-22 · WORK 02-B-02~05 추가 피드백 · v0.15.57.** 루틴 목록의 선택·전체 선택·선택 해제는 일시적인 일정 전환·조회·쓰기 잠금 동안 공통 `pending`을 사용한다. 일반 비활성 스타일에 들어가거나 목록 헤더에서 사라지는 경로를 제거했다. 디로딩 일정 재조회 동안에는 기존 편집·불러오기 조작 영역을 유지하고 동일 처리 잠금을 적용한다. 일반·디로딩 Chromium에서 색상·배경·테두리·불투명도·크기·좌표 유지와 실제 클릭 차단, 복수 선택 및 삭제 회귀를 확인했다. [검수 기록](reports/WORK02-B02-B05-MOTION.md#v01557-선택-버튼-피드백)

**2026-12-22 · WORK 02-B-02~05 · v0.15.56.** 생성 완료 모달은 일정·보호 조회가 확정된 첫 상태에서 표시하며, 배정 편집은 모달 History를 같은 일정 ID의 목적지로 직접 교체한다. 자동 순환 500ms·360도, 일정 적용 성공 300ms, 번호 전환 250ms·12px와 선택 번호 200ms, 공통 본문 페이드 220ms를 적용했다. 격리 Chromium 실제 앱에서 동일 지연 조회로 HEAD의 버튼 색상 전환을 재현하고 수정본의 단일 정상 스타일을 확인했다. 일반 및 디로딩 생성 진입·복귀, 모션 감소, 번호 양방향·연속 선택과 실패, B-01 복수 선택 회귀를 검증했다. PC·LAN 검수 제공 버전은 v0.15.56이며 iPhone 설치형 PWA는 사용자 검수 대상이다. [검증 및 실기기 항목](reports/WORK02-B02-B05-MOTION.md) · [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-b02-b05-review)

**2026-12-22 · WORK 02-B-01 사용자 검수 보완 · v0.15.55.** 루틴 선택 텍스트 버튼의 공통 quiet 스타일이 일반 운동 화면의 `aria-pressed` 테두리 규칙으로 바뀌지 않도록 보완했다. 루틴 선택 History는 탭 자식 이력으로 관리하며 화면 식별에서는 제외한다. Chromium의 모션 기본값에서 실제 마우스·터치로 선택 진입, 개별 및 전체 선택, 취소, 시스템 뒤로가기, 삭제 성공 시 공통 페이드 0건을 확인했다. 스크롤 위치와 키보드 focus-visible, 상세 진입·복귀의 기존 페이드·선택·필터·스크롤 복원을 확인했다. 루틴·계약 검사 37건, 기존 화면 전환 검사 272건, 디로딩 불러오기 및 루틴 파일 검사 2건, TypeScript·ESLint·빌드가 통과했다. [화면 전환](screen-transitions.md#prelaunch-page-fade) · [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-b01-feedback-review)

**2026-12-22 · WORK 02-B-01 · v0.15.54.** 일반과 디로딩 루틴 탭에 목록 내 복수 선택과 일괄 삭제를 적용했다. 선택은 현재 필터·요일·일정 조회 범위에 한정된다. 선택 전후 배정 배경을 유지하고 모드별 강조 테두리를 사용한다. 공통 상세보기로 진입하면 원래 목록을 유지해 복귀 시 선택·필터·스크롤을 복원한다. 앱 하단 탭을 공통 고정 푸터로 대체하며 공통 위험 확인을 거쳐 모드별 일괄 DELETE를 한 번 요청한다. 관련 UI·계약 검사 35건과 온라인 운동 검사 75건을 통과했다. Chromium 320·360·393·430·1280px에서 푸터와 가로 넘침을 확인했으며 실기기 Safe Area 검수는 남아 있다. [일반 루틴 API](../../../overload-server/docs/api/routine-management.md) · [디로딩 루틴 API](../../../overload-server/docs/api/deload-periods.md) · [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-b01-review)

**2026-12-22 · WORK 02-A-04 · v0.15.53.** 일반·디로딩의 루틴 종목 행과 진행 중인 종목 제목을 표준 UUID로 기존 `CatalogDetail`에 연결했다. `SearchExerciseDetails`가 조회를 준비한 뒤 SPA 이력을 추가하고 원래 화면을 숨긴 채 마운트를 유지한다. 운동 상세 진입·복귀에서 편집기를 유지하고 스크롤과 포커스를 복원한다. 카탈로그 읽기 권한과 PLUS 시연 조건을 그대로 적용한다. 격리 Chromium에서 루틴·운동 상세, 키보드, 스와이프, 휴식 효과음, 유산소 타이머, IndexedDB 세트·초안·메모와 250ms 시작 스크롤 회귀를 확인했다. iPhone Safari와 설치형 PWA는 사용자 실기기 검수 대상이다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#84-루틴운동-진행에서-해당-종목-상세-사용) · [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-a04-review)

**2026-12-22 · WORK 02-A-03 · v0.15.52.** 일반·디로딩의 웨이트 시작 전용 자동 스크롤을 400ms에서 250ms로 단축했다. 기구 세팅 메모 배치와 접힘이 완료되면 기존 ease-in-out으로 고정 타이머 아래 8px에 정렬한다. Chromium 집중 회귀 20건에서 일반·디로딩의 시작 시간, 8px 정렬, 수동 스크롤 개입, 동작 줄이기, 메모 보존과 세트 완료를 확인했다. TypeScript·변경 파일 ESLint·프로덕션 빌드가 통과했다. iPhone Safari와 설치형 PWA는 사용자 검수 대상이다. [현행 시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work-h08-h10-visual) · [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-a03-review)

**2026-12-22 · WORK 02-A-02 · v0.15.51.** 인증된 일반 계정의 운동 세대에서 분석 시간대가 비어 있으면 확정 일정 시간대 또는 기기 IANA 시간대를 기존 설정 API로 등록한다. 조회된 ON/OFF와 설정 버전을 보내며, 충돌과 응답 유실은 최신 조회로 확인한다. 같은 화면의 재조회는 진행 중인 등록을 공유한다. 실패 후에는 앱 복귀, 재연결 또는 상세의 재확인에서 다시 조회한다. 공개 DEMO와 TEST 계정은 기존 분석·표시 정책을 사용한다. 홈과 상세는 서버의 `INITIAL`과 목표 주수를 표시하며 미확인 누적을 0주로 바꾸지 않는다. [분석 API](../../../overload-server/docs/api/deload-analysis.md#put-apiv1deload-analysissettings) · [공통 검수](../../scripts/review/COMMON-REVIEW.md#work02-a02-review)

**2026-12-22 · WORK 02-A-01 · v0.15.50.** 일반·디로딩 공통 저장 상태와 비모달 상세, 요청별 CSRF 준비값, 유한 재시도 및 권한 상실 시 미확인 원본 분리를 적용했다. IndexedDB 개별 요청 성공 뒤 거래 취소 시 확정 차단, 오프라인 종료·재실행·재전송, 응답 유실·서버 자동 종료·인계를 격리 Chrome과 PostgreSQL로 확인했다. 실기기 잠금과 OS 강제 종료는 별도 검수한다. [동기화](#122-전송-및-중복-방지)

<a id="second-work01"></a>

**2026-12-21 · 2차 WORK 01 검수본 v0.15.49.** [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work-01--플랫폼-공통-표시)을 공통 토큰·폼·상태 아이콘·기록 메뉴와 중량 열에 적용했다. iPhone 15 Pro, Galaxy와 PC의 최종 사용자 승인은 대기 중이다.

- [공식 v1.3.9 전체 WOFF2](https://github.com/orioncactus/pretendard/blob/v1.3.9/packages/pretendard/dist/web/variable/woff2/PretendardVariable.woff2) SHA256 `9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4` · [OFL 원문](../../public/licenses/Pretendard-OFL.txt)과 빌드 라이선스 목록. 파일의 wght 45~930, tnum 및 완성형 11,172자를 확인했다. [동적 분할 CSS](https://github.com/orioncactus/pretendard/blob/v1.3.9/packages/pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css)의 92개 파일은 사용 글자만 내려받으면 최초 전송을 줄일 수 있으나 오프라인에서 신규 입력을 보장하려면 전부 캐시해야 한다. 단일 2,057,688바이트 파일을 preload·swap으로 제공하고 Vite 해시와 기존 Worker 검증을 사용한다. 기존 `useFitWorkoutTitle`은 fonts.ready·loadingdone과 폭 변경 시 재측정한다.
- 프로덕션 빌드 2,507,061→4,577,266바이트, 검증 셸 원본 합계 2,418,585→4,484,361바이트. 0.15.48→0.15.49 격리 전환 및 오프라인 폰트 로딩을 확인했다. 프로덕션 빌드 Worker `c8c1d722619898c1000c4ce4`, [4175·4176 검수](../../scripts/review/COMMON-REVIEW.md#second-work01) Worker `ec0c0bc1713e9826f078bc93`. 최소 0.15.37, 선택 업데이트, 저장소 초기화 없음.
- Chrome 159 합성 화면 10종 × 13개 크기에서 문서 가로 넘침 및 검사한 행의 열 중첩 0건. 지연 로딩 전후 393px 진행 중량 카드 116.7px·세트 행 61px 유지. 일반·디로딩, 키보드 높이 및 Safe Area 모의 결과는 실기기와 구분한다. FAST 769 통과, heavy 첫 실행 913 통과·7 실패·이전 번들 지정 필요 10 생략. 문자 기반 기대값, 기록 메뉴 중앙 정렬, 중량 줄바꿈과 편집 펼침 시점 등을 수정하고 실패한 검사를 개별 재실행해 통과했다. 타입 검사·lint·빌드·릴리스 해시 통과.

**2026-12-20 · 첫 CI 이미지 준비 (v0.15.48).** 운동 진행 종목 목록의 순서 변경에도 주간 일정 및 디로딩과 같은 `DragOrderHandle`과 행 스타일을 연결한다. 터치의 스크롤 차단과 포인터 취소·목록 닫기·변경 적용은 기존 순서 편집 계약을 따른다. CI 브라우저 테스트는 실제 포인터 입력과 그룹 내 순서 변경을 확인하며, 유산소 기록은 설치 글꼴에 따른 자연 줄바꿈과 제한된 폭에서 라벨·값 묶음의 줄바꿈을 각각 검사한다.

**2026-12-20 · HOMELAB FRONTEND 런타임 (v0.15.48).** 승인된 Caddy 소스와 Go 도구 체인을 고정하고 바이너리 SHA256을 대조한 후 `scratch` 실행층에서 UID/GID `10891:10891`로 실행한다. 이미지의 TCP 8081 설정은 정적 검사에 사용한다. 같은 포트의 운영 API 경계와 Public Caddy 피어 제한은 HOMELAB이 마운트한 설정을 따른다. 최초 운영 조합은 검수 PWA 자산을 사용하지 않는다. [운영 후보 계약](../../../overload-server/deploy/production/CI-HANDOFF.md#homelab-운영-후보와-이미지-계약)

**2026-12-20 · WORK H 운동 종료 요약 방향 조정 (v0.15.46~0.15.47).** 사용자 추가 피드백에 따라 실제 종료 직후의 요약·수행 카드에도 홈 START와 동일한 오른쪽 32px·250ms·easing을 적용한다. 두 진입 방식은 동일한 모션 구현과 가로 넘침 방지를 사용한다. 요약을 다시 열 때와 동작 줄이기에서는 기존 표시 조건을 유지한다. PC·393px Chromium의 일반/디로딩 시작과 디로딩 종료·동작 줄이기 집중 검사 55건 및 TypeScript·프로덕션 빌드를 통과했다. DOM 속성 변경을 표준 메서드로 수정해 ESLint의 불변성 검사도 해결한 v0.15.47을 최종 적용했다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work-h-finish-direction-review)

**2026-12-20 · WORK H 홈 시작 방향 조정 (v0.15.45).** 사용자 추가 피드백으로 새 운동 본문 진입에 기존 다음 종목 이동의 오른쪽 32px·250ms·easing을 적용했다. 종료 요약 진입은 기존 H-08 규격을 사용한다. 일반 홈 및 PC·393px 디로딩 홈의 실제 앱 컴포넌트 Chromium 집중 검사 25건(동작 줄이기, 이어가기 포함), TypeScript·ESLint·프로덕션 빌드가 통과했다. 앞서 실행한 PHASE 2-04-C 전체 desktop fixture는 시간 초과했고 mobile fixture는 통과했다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work-h-start-direction-review)

<a id="work-h08-h10-status"></a>

**2026-12-20 · WORK H 후속 운동 전환 (v0.15.44).** 기존 WORK H 사용자 검수 이후 H-08은 새 운동과 실제 종료 요약·수행 카드에 6px 수직 이동 및 200ms 페이드를 적용한다. H-09는 기존 메모 접힘과 배치가 끝나고 타이머 아래 8px 목표를 계산한 뒤 400ms 동안 문서를 이동한다. 사용자 입력·화면 이탈은 같은 자동 이동을 중단한다. H-10은 기존 종목을 비활성 시각 복사본으로 32px 반대쪽으로 지우고 같은 방향에서 목적지 종목을 표시하며 두 동작을 250ms 안에 이어서 실행한다. 현재 종목의 저장·타이머·조작은 기존 확정 상태에 연결된다. 이전 복사본을 쌓지 않으며 스와이프 제스처에는 기존 착지를 사용한다. [후속 시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work-h08-h10-visual)

격리 PostgreSQL·Spring 및 실제 프로덕션 PWA Chromium 1280×852와 393×610에서 START·새로고침·이전/다음·마지막 세트 자동 이동·FINISH와 저장된 세트 2건을 확인했다. 자동 스크롤 호출의 첫 프레임부터 마지막 프레임까지 각각 382ms/400ms, 24/25프레임으로 측정했고 고정 시간 바 하단과 중량 카드 사이 실측은 두 화면 모두 8.27px이다. 모션은 200/250ms와 방향을 확인했고 새로고침에서 시작 모션이 재실행되지 않았다. TypeScript·ESLint·프로덕션 빌드는 통과했고 FAST는 기존 실패 5건을 포함해 751/756건 통과했다. iPhone Safari 및 설치형 PWA 장치 검수는 남아 있다.

운동 화면 집중 회귀 19건, START~요약·운동 시계·스와이프·휴식 알림·입력 차단 및 WORK G-04를 통과했다. 일반/디로딩 및 393/1280px, 520px 단축 높이에서 메모와 스크롤을 확인하고 수동 조작에 의한 자동 이동 중단도 검증했다. [공통 검수 반영](../../scripts/review/COMMON-REVIEW.md#work-h08-h10-review)

<a id="work-h-motion-status"></a>

**2026-12-19 · WORK H 운동 진행 애니메이션 1차 (v0.15.43).** 홈의 새 운동은 기존 START·초기화 이후 표시된 본문만 페이드한다. 세트·종목·운동 상태의 시각 전환을 이미 커밋된 값에 적용한다. 운동 시작 시 기구 메모 DOM을 유지한 채 이동·접고, 전환 완료 뒤 WORK C의 타이머 아래 8px 스크롤 계산을 호출한다. 고정 시간 바는 움직이지 않으며 타이머 수치와 기존 효과음 경로는 같은 상태 수명을 사용한다. 메모·편집·유산소 확인은 WORK G의 `SettingsReveal`을 사용한다. 종목 버튼·목록의 진입은 기존 스와이프 속도와 easing을 사용하며, 스와이프 동작은 전환을 한 번만 실행한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-h-workout-motion) · [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work-h-workout-visual)

실제 격리 Spring·PostgreSQL을 사용한 Chromium 1280px 웨이트와 393px 혼합 운동에서 홈 START, 방향 전환, 세트 완료·취소와 FINISH·요약을 확인했다. 모바일에서는 미전송 세트의 오프라인 새로고침, 진입 모션 없는 복원 및 재연결 후 서버 저장도 확인했다. 격리 브라우저의 일반·디로딩 화면에서 메모 노드와 초안 유지, 전환 이후 8px 정렬, 모션 감소를 확인했다. 웨이트·유산소·혼합 종료, 휴식 효과음과 알림, 입력 보호, 스와이프와 WORK G-04 검사도 통과했다. TypeScript·ESLint·프로덕션 빌드 통과. iPhone Safari와 실제 설치형 PWA, 애니메이션 체감은 사용자 검수 대기다. [운동 전환 검사](../../tests/fixtures/workout-process-checks.mjs) · [메모·입력 회귀 검사](../../tests/workout-feedback-ui.test.mjs) · [공통 검수](../../scripts/review/COMMON-REVIEW.md#work-h-review)

전체 FAST는 751/756건을 통과했다. 실패 5건과 D-01 Preview의 평균 심박수 컨트롤 대기는 변경 전 HEAD `5059fb7`에서도 동일하게 재현됐다.

**2026-12-19 · 차기 PWA 업데이트 장애 점검 (v0.15.42).** 이전 Worker가 제어하는 동안 기존 HTML·진입 스크립트가 유실되면 앱의 버전 확인을 시작할 수 없는 경로를 확인했다. 기본 주소에서 현재 빌드의 HTML과 진입 파일을 함께 확인하고, 빠진 파일을 복원할 수 없으면 기존 복구 문서로 연결한다. 업데이트 Worker가 이미 제어 중인 요청 창은 협력 활성화 응답으로도 전환 검증을 진행한다. [재현과 복구 조건](reports/PWA-UPDATE-RELIABILITY-2026-12-19.md#다음-배포-후속-점검)

**2026-12-19 · PWA 업데이트 전환 복구 (v0.15.41).** 서버 정책, 정적 릴리스, Worker 설치·활성화, 창별 재실행을 조사했다. 앱을 계속 열어 둔 경우 배포를 확인할 주기 실행이 없고, 파일·활성화 오류 뒤에는 같은 버전에 대한 자동 시도가 중단됐다. 준비한 창은 전환 메시지가 누락되면 제어 Worker가 바뀌어도 이전 문서에 머물렀다. 앞쪽 문서에서 60초마다 확인하고, 실패한 릴리스는 정상 조회 뒤 재시도하며, 준비된 창은 제어권 변경으로도 활성화 마커·협력 티켓·작업 상태를 확인한 뒤 다시 연다. [조사와 검증](reports/PWA-UPDATE-RELIABILITY-2026-12-19.md) · [현행 적용 규칙](pwa-updates.md#선택과-적용)

<a id="work-g04-deload-status"></a>

**2026-12-19 · WORK G-04 디로딩 설정 인터랙션 (v0.15.40).** WORK G 사용자 화면 검수 승인에 따라 디로딩의 네 범위 입력을 `ContinuousSettingsRange`로 연결하고 자체 `DeloadPolicyRange`의 제스처·애니메이션과 FLIP 위치 전환을 제거했다. 기존 44px 조작 영역·20px 강조색 손잡이·5px 트랙 및 폼 구조를 유지한다. `SettingsReveal`의 콘텐츠 높이 250ms·불투명도 200ms 전환과 `inert`를 적용한다. 추천 분석 안내는 실제 높이를 확보한 영역 안에서 상태에 맞게 불투명도를 바꾼다. 드래그 종료와 초기화의 정렬은 150ms다. 공통 범위 입력의 비활성·외부 수치 변경 시 진행 제스처를 정리하며 휴식 타이머의 미확정 볼륨은 저장값으로 복원한다. 서버 설정·계산·수치 및 버전 저장 계약과 로컬 형식은 기존 규칙을 따른다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-g04-deload-motion) · [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work-g04-deload-visual)

격리 Chromium에서 추천 분석 ON/OFF 및 안내 높이, 네 항목의 실제 연속 드래그·단계 정렬·키보드, 카드별·전체 초기화, 값과 계산 예시, 고정 저장 푸터 및 Safe Area, 접힘 중 입력 잠금, 스크롤·320/393/519/1280px 폭·양쪽 테마와 동작 줄이기를 확인했다. 실제 제품 셸에서 분석 토글 중복 조작의 단일 쓰기 및 최종 서버 응답, 디로딩 수치 저장·복귀 및 기존 설정 화면을 검증했다. 휴식 타이머 알림의 기존 F-56 회귀와 조작 중 비활성 시 저장 볼륨 복원 검사를 통과했다. TypeScript·ESLint·프로덕션 빌드와 관련 단위 검사 10건을 통과했다. 전체 FAST 755건 중 750건 통과, 실패 5건은 직전 WORK G에서 원래 HEAD에 재현했던 동일한 홈 로더·유산소 검사다. iPhone Safari 및 실제 설치형 PWA, 최종 체감 품질은 사용자 검수 대기다.

PC 4175·LAN HTTPS 4176에 v0.15.39에서 v0.15.40으로 교체했다. 최소 지원 v0.15.37의 선택 업데이트다. 두 주소에서 Spring Health UP, Worker `4c4d1d98a9c8952a24658310`, 정적 자산 해시 39개 및 v0.15.39 진입 자산 2개를 확인했다. 배포된 4175 Common Preview에서도 네 슬라이더와 추천 분석 안내의 조작 검사를 통과했다. 동일 PostgreSQL 18.7·Flyway V86에서 운동 세션 105개, 수행 세트 1,310개, 로그인 세션 29개, 디로딩 분석 이력 48개를 포함한 10개 테이블의 배포 전후 지문이 일치했다. 로컬 초기화는 필요 없다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work-g04-review)

<a id="work-g-settings-status"></a>

**2026-12-19 · WORK G 설정 메뉴 및 인터랙션 (v0.15.39).** PWA HEAD `603eeaa`의 작업 트리에서 앱 관리와 루틴 관리 카드 순서를 정리하고 유산소 거리 자동 추정에 기존 `SwitchMark`를 사용한다. 공통 스위치는 180ms, `SettingsReveal`은 콘텐츠에 맞춘 높이 250ms 및 불투명도 200ms 전환과 즉시 `inert`, `ContinuousSettingsRange`는 드래그 없는 구간의 150ms 정렬을 사용한다. 볼륨의 5% 저장 단위와 계정별 알림 설정 계약을 유지한다. 추천 분석 안내는 상태별 한 문구를 표시한다. 기존 디로딩 수치 슬라이더는 WORK G 사용자 검수 승인 이후 공통화할 예정이다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-g-settings) · [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work-g-settings-motion)

격리 Chromium에서 휴식 타이머의 펼침·접힘 중 높이와 후속 행 위치 변화, 빠른 반전, 마우스·터치 연속 조작·5% 최종 정렬, 트랙 터치, 세로 스크롤과 키보드, 미리듣기 및 점멸 회귀를 확인했다. 제품 셸에서 전체 설정 카드 순서, 유산소 추정 기기 저장, 설치형 표시 조건 시뮬레이션, 일반·디로딩 강조 토큰, 추천 분석 문구와 기존 디로딩 설정 저장을 확인했다. 관련 단위 검사 10건, TypeScript·ESLint·프로덕션 빌드를 통과했다. 전체 FAST 755건 중 750건을 통과했다. 홈 로더·유산소 관련 5건과 F-74 루틴 상세 조회 실패 처리 검사는 변경 전 HEAD `603eeaa`에서도 동일하게 실패함을 확인했다. WORK G-04 착수 시 사용자 시각 검수를 승인받았다. 자동화의 iPhone Safari·실제 설치형 PWA 실기기 검증 기록은 없다.

전체 통합 Preview는 설정 카드 및 설치 안내 구간을 통과하고 이후 운동 편집의 `+ 유산소 추가` 조작에서 시간 초과로 종료됐다. 이 검사 구간의 변경 전 HEAD 비교는 수행하지 않았다.

PC 4175·LAN HTTPS 4176에서 v0.15.38 → v0.15.39, 최소 지원 v0.15.37의 선택 업데이트를 제공한다. 두 주소의 Spring Health UP, Worker `a9564efa7f2d366f6ae2af45`, 정적 자산 39개 해시와 기존 진입 자산 2개를 확인했다. 같은 PostgreSQL 18.7·Flyway V86 클러스터의 사용자·로그인 세션·루틴·일정·운동 세션 105개·수행 세트 1,310개·디로딩 기간·임시 계획 등 9개 테이블의 배포 전후 지문이 일치했다. 로컬 저장 형식 변경과 초기화는 필요 없다. [공통 검수](../../scripts/review/COMMON-REVIEW.md#work-g-review)

<a id="work-f-settings-deload-status"></a>

**2026-12-19 · WORK F 설정과 디로딩.** 설정은 기존 읽기 전용 행과 현재 모드 강조 토큰을 재사용한다. 공지는 서버의 분류·중요도·revision을 유지하고 중요 미확인만 기존 알림을 발생시킨다. 지원의 라이선스 목록과 원문은 번들에 포함된 패키지와 기존 Lucide·Google Sans 고지에서 함께 생성하며 Service Worker는 카탈로그 바이트도 확인한다. 일반·디로딩 홈의 오늘 루틴 카드는 공통 루틴 태그를 머리행에 표시한다. 완료 복귀 응답을 반영한 후 일반 홈을 표시한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-f-settings-deload) · [공통 검수](../../scripts/review/COMMON-REVIEW.md#work-f-review)

주 2일 상체·하체의 선택 가능 여부와 편성 사유는 옵션 응답을 사용한다. 옵션·미리보기·기간·이력에서 `UPPER_LOWER`를 읽고 기존 디로딩 요청 보호를 적용한다. 구번들은 이미 저장된 `currentSplit=UPPER_LOWER`와 이력의 새 분할을 읽을 수 없다. 이 분할을 제공하는 공통 검수에서는 기존 안전 전환 절차로 필수 업데이트를 적용한다. 운동·인증 저장소 구조 변경과 초기화는 필요 없다. [서버 계약](../../../overload-server/docs/api/deload-periods.md)

PC 4175 및 LAN HTTPS 4176에서 v0.15.37, 최소 v0.15.37과 Worker `909c29937147dd77eca8d945`를 확인했다. [구현·검증 보고서](reports/WORK-F-SETTINGS-DELOAD.md)

**WORK F 추가 검수 · v0.15.38.** 디로딩 설정의 모든 수치·자동 문구는 동일한 화살표 열 앞에서 끝난다. 네 카드의 제목 위·마지막 내용 아래와 기간 구분선 주변 여백은 약 16px로 맞췄다. 320·393·519·1280px에서 값 좌표, 행 높이 및 여백을 비교했고 편집·저장·FLIP 회귀를 통과했다. PC 4175·LAN HTTPS 4176의 최신은 v0.15.38, 최소 v0.15.37의 선택 업데이트이며 Worker는 `eebeaf0aae9e0a3059e6a0de`다.

<a id="work-e-record-status"></a>

**2026-12-19 · WORK E 전체 보기 중앙 정렬 (v0.15.36).** `RecentWorkoutHeading`의 기존 SVG 화살표에서 투명 좌우 영역을 줄이고 내부 간격과 양끝 여백을 맞췄다. 실제 도형의 높이·경로와 버튼 표면 크기를 유지하며 일반 홈·디로딩 홈·기록 탭에 공통 적용한다. 320·393·1280px Chromium에서 보이는 내용의 수평 중심 오차가 약 −2.02px에서 −0.27px로 감소했고, 세 화면 버튼의 크기와 정렬 비교를 통과했다. TypeScript·ESLint·프로덕션 빌드 통과. PC 4175·LAN HTTPS 4176에 v0.15.36, 최소 지원 v0.13.0, Worker `0eaaac11690aa3deb91fcbf4`를 반영했으며 Spring Health UP, 기존 PostgreSQL 18.7·Flyway V85, 운동 세션 104건·수행 세트 1309건을 확인했다. 선택 업데이트이며 실기기 확인은 대기 중이다.

**2026-12-19 · WORK E 기록 및 통계 UI/UX (v0.15.35).**

작업 시작 PWA HEAD `375def0`의 WORK A~D 작업 트리를 보존했으며 검증 시 HEAD는 `df24192`로 갱신되어 있었다. WORK E 변경은 작업 트리에 있다. Backend HEAD `66a57d2`의 기존 Overview 계약을 재사용한다. 기존 `actualAnalysis`는 `FULL_SCHEDULE_HISTORY`일 때만 `summary.plannedSets`를 노출했으나 `MuscleAnalysisView`의 달성률과 트랙은 미제공 시기의 결정에 따라 고정되어 있었다. `weeklySetAchievement`로 물리적 완료/전체 계획 세트를 표시하며 분류·기여 합계, 승인 사건 및 루틴 달성 판정의 원본을 보존한다. `StatisticsPanel`에서 독립 주간 선택과 조회 응답을 함께 확정하고 기존 요청 취소·기간 검증을 적용한다. `PeriodControls`, `record-chart-selection`, `RecentWorkoutHeading`을 공유한다. [결정](../product/Overload_UI_Decision_Log_v0.9.md#work-e-record-statistics) · [API](../../../overload-server/docs/api/statistics.md#work-e-weekly-muscle-statistics).

격리 Spring/PostgreSQL에서 완전한 66세트 계획의 실제 0·18·78세트, 부분 계획 이력 및 기존 승인 이력을 조회했다. PWA에서는 각각 0%·27%·118%와 100% 막대 상한을 검증하고 계획 없음·미확인·분류 중복 방지 및 늦은 응답 보호를 확인했다. 관련 단위 검사 98건, TypeScript·ESLint·프로덕션 빌드를 통과했다. 격리 Chromium의 일반/디로딩 주간 기간·달력·성장 선택·320/393/1280px 최근 운동 헤더 및 기존 홈 검사 1건, 배포된 Preview의 WORK E·기존 기록·달력 검사 4건을 통과했다. 기존 검사에서 성장 지연 로딩과 Chrome 날짜 고정 설정의 결함을 확인하고 대기/페이지 활성화로 보정했다. 기존 전체 FAST 754건 중 749건 통과, 실패 5건은 `df24192`의 격리 복사본에서 같은 이름으로 재현했다. 서버 전체 StatisticsIntegrationTests 최초 40건 중 38건 통과, 기존 조회 트랜잭션 관찰 검사 2건은 HTTP 500으로 실패했다. 18/66 신규 검사와 기존 주간/성장 집중 검사 6건은 전부 통과했다.

공통 PC 4175·LAN HTTPS 4176에서 v0.15.34 → v0.15.35, 최소 지원 v0.13.0, Worker `6031115e3f725e32ce21c165`, 양쪽 Spring Health UP, 정적 해시 38개 및 이전 진입 파일 2개를 확인했다. 동일 PostgreSQL 18.7·Flyway V85 클러스터의 사용자 1명·루틴 14개·프리셋 3개·일정 이력 10개·운동 세션 104건·수행 세트 1309건·승인 요청 152건·루틴 계획 이력 71건의 행 수와 지문이 일치했다. API·DB·IndexedDB 구조가 같아 선택 업데이트이며 로컬 초기화가 필요 없다. 실제 공통 계정 UI 로그인 및 iPhone Safari·설치형 PWA 적용 검수는 대기 중이다. [검수 환경](../../scripts/review/COMMON-REVIEW.md).

<a id="work-d02-d07-status"></a>

**2026-12-19 · WORK D-02~07 일반 주간 일정과 루틴 관리.** `presetNumber`의 서버 정렬 기반 한 자리 표시를 헤더·배정 후보·홈·루틴 상세·순환 편집에 적용한다. `PresetNumberBadge`의 기존 표면 규격을 이름 오른쪽의 소형 표시에도 공유한다. 생성 완료 안내는 동일 일정 ID의 최신 표시 이름과 순번을 함께 사용한다. 서버 응답의 이름은 보존한다. 일반 일정의 날짜는 `WeekDateGrid`의 기존 날짜 슬롯을 사용하고 `RoutineCards`의 기존 요일 필터 상태에서 제목과 미배정 안내를 결정한다. 일반 루틴 카드와 안내 카드의 기본 최소 높이는 132px이며 콘텐츠에 따라 확장한다. 임시 디로딩 루틴의 배정 표기는 이전 두 자리 규격을 유지한다. 전체 편집은 `RecordSubpageHeader`, `InlineNotice`를 재사용하고 기존 순서 변경·이탈 보호 및 저장 계약을 따른다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-d02-d07-weekly-routines) · [화면 조작](../product/ui-ux.md#32-루틴-목록--routinelist) · [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work-d02-d07-visual)

격리 Chromium에서 320·393·1280px의 생성 모달과 일정 순번·긴 이름, 자동 순환 그룹 이동·키보드·드래그·취소·저장을 확인했다. 가로/세로 날짜, 요일 선택 및 해제, 배정·미배정과 동일 기본 높이는 320·375·393·430·1280px에서 검사했다. 홈 D-01 및 디로딩 전환 111건이 통과했다. FAST 검사는 752건 중 728건 통과, 실패 24건은 작업 전 HEAD `375def0`와 동일한 테스트 이름을 확인했다. 통합 Preview는 WORK D 전용 흐름을 통과했으며 전체 복합 시나리오는 후속 설정 화면의 기존 기대값(`디로딩 설정`)에서 실패했다. [회귀 검사](../../tests/preset-review.test.mjs) · [일정 날짜 검사](../../tests/fixtures/routine-q02-checks.mjs)

TypeScript·ESLint·프로덕션 빌드와 루틴 UI·일정 전송 계약 단위 검사 48건을 통과했다. WORK 10 터치 교환의 최초 실행에서 일시적인 DOM 전환 시간 초과가 있었으며 단독 재확인에서 통과했다. 320px의 안내 문구 확대에서도 카드가 콘텐츠를 수용한다. 디로딩 상세 History와 원본 프리셋 선택, 미리보기 정렬·운동 및 휴식 시작의 격리 Chromium 검사 2건도 통과했다. 관리 헤더와 생성 완료 모달의 긴 일정 이름·순번·고정 영역을 320·393·1280px에서 다시 확인했다.

공통 검수는 v0.15.31에서 v0.15.32로 교체하고 임시 디로딩 배정 순번 보완 후 최종 v0.15.33을 제공한다. PC 4175와 LAN HTTPS 4176 양쪽의 Spring Health UP, 최신 v0.15.33, 최소 v0.13.0, Worker `1e95bb4db17377791d2b1941`, 정적 해시 38개, 이전 두 버전 진입 파일 4개와 Common Preview 버전을 확인했다. 동일 PostgreSQL 18.7 클러스터와 Flyway V85 성공 85건을 재사용했다. 사용자 1명·루틴 13개·프리셋 3개·일정 이력 9개·운동 세션 104건의 교체 전후 건수가 일치한다. 선택 업데이트이며 로컬 초기화는 필요 없다. 공통 실계정 UI 로그인과 실제 iPhone Safari·설치형 PWA 검수는 진행하지 않았다. 운영 배포와 Git 커밋·푸시는 이번 범위에서 제외한다. [검수 환경](../../scripts/review/COMMON-REVIEW.md)

**2026-12-19 · WORK D 추가 검수 피드백 (v0.15.34).** 일반 루틴 탭에서 날짜 선택 아래에 있던 중복 `요일 - 태그 - 루틴명` 행과 해제 버튼을 제거했다. 가로·세로 보기에서 같은 날짜 재선택으로 필터를 해제한다. 홈 및 디로딩 임시·조회 전용 루틴의 상세는 기존 규격을 사용한다. 320·375·393·430·1280px Chromium에서 배정·미배정 및 선택 전후 일정 카드 높이, 선택 해제, 루틴 UI·일정 교환 회귀를 확인했다. 일정 교환의 일시적인 시간 초과는 단독 재실행에서 통과했다. TypeScript·ESLint·프로덕션 빌드를 통과했다. PC 4175·LAN HTTPS 4176의 최신 v0.15.34, 최소 v0.13.0, Worker `dad28882beb042533cba4ffa`, Spring Health UP, 정적 해시 38개 및 이전 진입 파일 2개를 확인했다. 기존 PostgreSQL 18.7·Flyway V85와 사용자 1명·루틴 14개·프리셋 3개·일정 이력 10개·운동 세션 104건을 유지했다. 선택 업데이트이며 실제 iPhone 검수는 대기 중이다.

**2026-12-19 · 자동 업데이트의 일시 오류 복구 (v0.15.31).** 자동 적용 직전 정책·릴리스 재조회에도 일시 오류의 1회 재시도를 적용한다. 재시도 후 실패 상태에서는 현재 적용을 종료하고, 다음 버전 확인이 성공하면 동일 릴리스의 안전 검사와 Worker 검증을 다시 수행할 수 있다. 격리 Chromium에서 HTTP 503 1회 및 연속 2회 후 화면 복귀로 자동 전환, 필수 업데이트 오류와 미전송 START 보호를 검증했다. PWA 단위 29건, TypeScript·ESLint·프로덕션 빌드를 통과했다. 공통 PC 4175·LAN HTTPS 4176은 Worker `8d9d39e423e9e1024dd8d594`, 최신 v0.15.31, 최소 v0.13.0의 선택 업데이트다. 양쪽 Spring Health UP, 정적 해시 38개 및 v0.15.30 진입 파일 2개를 확인했다. 기존 Flyway V85를 사용하며 로컬 초기화는 필요하지 않다. [업데이트 절차](pwa-updates.md#선택과-적용)

**2026-12-19 · Windows 공통 검수 PWA 전환 (v0.15.30).** Edge의 동일 출처 Common UI Preview가 운동 앱 창 목록에 포함됐다. 준비 메시지에 응답하지 않아 v0.15.28이 v0.15.29로 전환되지 않았고, 기존 Worker가 새로고침에도 구문서를 제공했다. 보관된 두 빌드에서 Preview가 열렸을 때만 실패를 재현했다. 공통 검수 Worker에서 정확한 Preview 경로만 협력 대상에서 제외한다. Windows Edge 웹과 기존 설치형 앱에서 실제 v0.15.30과 로그인 상태를 확인했다. 격리 Chromium 전환 3건과 PWA 단위 검사 29건을 통과했다. PC 4175·LAN HTTPS 4176에서 정적 해시 38개, 이전 진입 파일 2개, Worker `08022b3a73bcf3d0fd35aec5`, 최신 v0.15.30, 최소 v0.13.0, Spring Health UP과 Flyway V85를 확인했다. 선택 업데이트이며 로컬 초기화가 필요 없다. [검수 절차](pwa-updates.md#선택과-적용)

<a id="work-d01-home-week-status"></a>

**2026-12-19 · WORK D-01 사용자 피드백 (v0.15.29).** 이전 홈 타일은 Overview의 날짜별 스냅샷에 포함된 태그를 표시했다. 스냅샷에 태그가 빠진 날에는 현재 루틴에 태그가 있어도 이름으로 표시됐다. 날짜별 계획의 루틴 ID로 현재 루틴 목록의 태그를 찾아 루틴 탭과 같은 값을 표시한다. 현재 목록에서 태그를 지운 루틴에는 과거 태그를 다시 적용하지 않는다. 두 모드에서 헤더의 `✓ 적용중` 태그를 제거했다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-d01-home-week)

격리 Chromium 320·393·1280px에서 태그가 빠진 과거 계획, 삭제된 태그, 헤더 배치 및 날짜 상세를 검증했다. D-01 45건과 탭·디로딩 회귀 75건을 통과했다. 병렬 실행에서 시간 초과한 393px 디로딩 전환은 단독 재실행에서 통과했다. TypeScript·ESLint·프로덕션 빌드를 통과했다. PC 4175와 LAN HTTPS 4176의 최신 버전은 v0.15.29, 최소 지원은 v0.13.0, Worker는 `22ca8f5668709723c4c6c4db`다. 양쪽 Spring Health `UP`과 정적 해시 38개, v0.15.28 진입 파일 2개를 확인했다. 기존 PostgreSQL 18.7·Flyway V85와 주요 데이터 건수가 교체 전후 일치했다. iPhone 실기기와 공통 검수 계정의 화면은 미검증이다.

**2026-12-19 · WORK D-01 홈 주간 일정.** `HomeView`에서 두 모드의 헤더와 날짜 상세 조작을 공유한다. 일반 헤더는 화면에 반영된 `LiveSchedule.appliedVersion`과 활성 프리셋 이름을 사용한다. 날짜 표기와 상세 대상은 Overview의 날짜별 계획을 사용하며 현재 루틴 목록에 있는 대상만 연다. 일반 홈은 `WorkspaceView`의 기존 상세 준비와 History를 사용하고 조회가 완료될 때까지 선택한 홈을 표시한다. 디로딩 홈은 기간의 날짜별 계획과 해당 기간 루틴을 사용한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-d01-home-week) · [화면 조작](../product/ui-ux.md#front18-stage8-ux)

320·393·1280px 격리 Chromium에서 미적용, 긴 일정 이름과 고정 정렬, 태그 유무, 일반·디로딩 루틴 상세와 휴식일을 검증했다. D-01 45건과 기존 루틴·탭·디로딩 회귀 76건, TypeScript·ESLint·프로덕션 빌드를 통과했다. 초기 검수본에서 루틴 탭 일정 조회 오류 알림의 DOM 위치가 바뀐 문제를 발견해 기존 위치를 복원했다. FAST 752건 중 727건 통과 및 작업 전 HEAD와 동일한 25건 실패, 별도 탭 재조회 검사에서도 HEAD와 동일한 실패가 재현됐다. iPhone Safari·설치형 PWA 실기기는 미검증이다. [Chromium 검사](../../tests/workout-tab-refresh.test.mjs)

최초 검수에서는 공통 PC 4175·LAN HTTPS 4176을 v0.15.26에서 v0.15.27을 거쳐 v0.15.28로 교체했다. 최소 지원 v0.13.0, Worker `2a3d2f7228fc40442a972cbb`, 양쪽 Spring Health `UP`, 정적 해시 38개 및 이전 진입 자산 4개를 확인했다. PostgreSQL 18.7의 기존 클러스터와 Flyway V85 성공 이력 85건을 재사용했다. 계정·루틴·프리셋·디로딩 루틴·운동·세트·승인 요청·기기 세션·Spring 세션 건수를 교체 전후에 대조했다. 로컬 초기화는 필요하지 않다. [공통 검수 접속](../../scripts/review/COMMON-REVIEW.md)

<a id="work-c-r3-status"></a>

**2026-12-19 · WORK C-R3 (v0.15.25).** 393×852 CSS px Chromium에서 시작 후 메모 위치는 맞았지만 중량 카드의 191.27px 스크롤 목표가 문서 한계 26px로 잘려 타이머 아래에 이전 콘텐츠가 남는 사례를 재현했다. R1의 검사도 같은 제한을 기대값에 적용하고 있었다. 기존 세트 완료의 카드와 타이머 하단 8px 계산을 재사용하며, 메모가 내려간 이후의 목표에 필요한 화면 끝 스크롤 범위만 계산한다. 다음 종목과 화면 이탈에서 범위를 초기화한다. 중량 카드·세트·메모 저장 구조는 기존 규격을 사용한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-c-r3-weight-alignment)

격리 Chromium 운동 회귀 19건 통과. 일반·디로딩 393×852 및 1280×852에서 시작 직후와 첫 세트 휴식 중 카드 상단 8px, 이전 종목 설명의 미노출, 다음 종목 시작, 메모 원본·접힘, 수동 스크롤 보호를 확인했다. 모바일 표본은 상단 59px·하단 34px Safe Area를 적용했다. v0.15.24 검수 산출물에서 현재 검수본으로 단일 창 선택·다중 창 필수 전환 2건, TypeScript·ESLint·프로덕션 빌드를 통과했다. FAST는 752건 중 727건 통과, 기존 실패 25건 동일. iPhone Safari 및 홈 화면 설치형 PWA 실기기는 미확인이다. [진행 운동 검사](../../tests/workout-feedback-ui.test.mjs)

공통 PC 4175·LAN HTTPS 4176은 v0.15.24 → v0.15.25 선택 업데이트, 최소 지원 v0.13.0, Worker `7dda424f931a82bfa389ad48`이다. 양쪽 Spring Health `UP`, 정적 해시 38/38과 이전 진입 파일 2개를 확인했다. 기존 클러스터·Flyway V85 성공 이력 85건 및 사용자·운동·수행·승인 요청·기기 세션·Spring 세션 건수 1·103·1306·152·29·46를 유지했다. 로컬 초기화는 필요하지 않다.

**2026-12-19 · 설치형 PWA 업데이트 (v0.15.26).** 12:58 KST에 설치형 v0.15.24가 보고한 `ACTIVATION` 사건을 서버에서 확인했다. 당시 v0.15.25의 정책·릴리스·Worker 파일 요청은 HTTP 200이었다. 이전 Worker는 `skipWaiting()`이 활성화를 요청한 뒤 활성화 마커를 기록하기 전에도 전환 메시지를 보낼 수 있었다. 격리 Chromium에서 이 순서를 재현하니 보관된 v0.15.24 → v0.15.25 전환이 중단됐다. 같은 v0.15.24에서 수정 Worker는 마커를 기록한 뒤 준비 창에 전환을 알렸고 새 문서를 열었다. iPhone 실기기의 내부 실패 지점과 전환 결과는 별도 확인 대상이다. [Worker 전환 절차](pwa-updates.md#선택과-적용)

보관된 v0.15.24와 검수용 v0.15.26으로 활성화 지연, 선택 자동 업데이트, 두 창의 필수 적용, 부분 적용 시 창별 안내 미노출을 확인했다. TypeScript·ESLint·프로덕션 빌드를 통과했으며 FAST 752건 중 727건 통과, 25건은 v0.15.25와 같은 기존 실패다. 공통 PC 4175·LAN HTTPS 4176의 최신 버전은 v0.15.26, 최소 지원은 v0.13.0, Worker는 `892d18aa353ffb550f97870b`다. 양쪽 Spring Health `UP`, 정적 해시 38개와 v0.15.24 진입 자산 2개를 확인했다. DB 클러스터와 Flyway V85 이력, 사용자·운동·수행·승인 요청·기기 및 Spring 세션 건수를 교체 전후에 대조했다. 로컬 초기화는 필요하지 않다.

필수 전환, 고정 START·FINISH 및 운동 원본 보호, 일반·디로딩 진행 운동에서 선택 업데이트 보류를 Chromium에서 확인했다. 폐기 확인 검사는 필수 자동 업데이트의 보류 상태부터 진행하도록 고쳤으며 두 보관 조합에서 타 계정 원본 보존, 취소, 저장 실패 후 재시도, 명시적 폐기를 확인했다.

<a id="work-c-r2-status"></a>

**2026-12-19 · WORK C-R2 (v0.15.24).** 실제 사용자 검수에서 동일 계정·출처의 Edge 일반 창과 설치형 앱을 동시에 열었다. PostgreSQL에는 ACTIVE 운동과 성공한 Snapshot 요청 2건이 있었고 일반 Edge의 운동 편집과 종료 버튼은 작동 가능했다. 설치형 앱은 동일 운동의 로컬 편집 잠금을 확보하지 못했다. 기존 단일 편집자 보호를 유지하면서 잠금 미확보 상태를 읽기 전용으로 표시하고 다른 창 종료 후 편집 권한을 다시 확인하도록 안내한다. 재확인은 기존 서버 세션·세대·편집권 검증과 로컬 원본 및 잠금 재획득을 사용한다. 저장 실패와 다른 창의 읽기 전용 상태를 구별한다.

기록 탭의 전환 준비에서 ACTIVE를 준비 완료로 처리했던 경로를 취소와 하단 정보 토스트로 수정했다. 현재 활성 세션과 상세 및 실제 반영 직전의 상태를 검사하며 공개 체험의 다른 이용자 운동 조회 예외를 유지한다. 업데이트 버전 행은 이전에 버전 확인만 실행하고 자동 적용 전 안전 검사에서 보류된 이유가 표시되지 않았다. 수동 요청과 자동 적용이 같은 검사 Promise를 사용하며 선택 업데이트의 운동·미전송·편집 보류 사유를 하단 정보 토스트로 제공한다. 창별 적용 건수 UI는 계속 생략한다.

실제 계정과 분리된 Chromium 두 창에서 소유 창 잠금 유지, 다른 창의 읽기 전용 표시, 소유 창 종료 후 같은 운동의 편집 복구, 시작·세트 완료 조작과 운동 종료 확인을 검증했다. 일반·디로딩에서 기록 탭 선택의 미반영과 통계 추가 조회 0건, 수동 업데이트의 운동 종료 안내를 검증했다. WORK A 자동·필수·복구·다중 창 검사 9건과 v0.15.22 검수 산출물의 v0.15.24 전환 2건, 다중 창 편집 복구 1건, WORK B·C 운동 화면·저장·종료 회귀 19건을 통과했다. TypeScript·ESLint·프로덕션 빌드 통과, FAST 752건 중 727건 통과 및 기존 실패 25건 동일. [브라우저 검증](../../tests/settings-reload.test.mjs) · [운동 진행 검증](../../tests/workout-feedback-ui.test.mjs) · [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-c-r2-feedback)

공통 PC 4175 및 LAN HTTPS 4176에서 최신 v0.15.24, 최소 지원 v0.13.0, Worker `e8fc99efbec80bf3ae09c995`, Spring Health `UP`, 정적 파일 해시 38/38, 이전 v0.15.22·v0.15.23 진입 자산 4개를 확인했다. 기존 PostgreSQL 18.7 클러스터의 Flyway V85 성공 이력 85건 및 사용자·운동·수행·승인 요청·기기 세션·Spring 세션 건수 1·101·1294·152·29·46을 유지했다. 교체 직전과 이후 ACTIVE 0건을 확인했다. 선택 업데이트이며 로컬 초기화는 필요하지 않다. 사용자 실제 창의 v0.15.24 실행과 iPhone 실기기는 미확인이다.

<a id="work-c-r1-status"></a>

**2026-12-19 · WORK C-R1 (v0.15.23).** C-05의 도움말은 fieldset 전체를 기준으로 하단에 열리고 있었다. 기존 Help에 본문 흐름에 참여하는 옵션을 추가해 제목 다음과 최소·최대 영역 앞에 표시한다. C-04는 시작 후 메모의 DOM 순서와 펼침 상태가 달라졌으나 별도의 진행 중량 정렬 요청이 없었다. 기존 세트 완료의 `revealWorkingWeight`를 시작 확정에도 호출하며, 시작 상태가 React에 커밋된 뒤 레이아웃을 읽는다. 고정 시간 바 아래 8px 및 문서 스크롤 한도를 적용하고 저장 중 수동으로 움직인 위치는 보호한다. WORK A의 창별 결과 안내는 공통 업데이트 화면 세 경로에서 제거했다. 창의 검증 영수증과 완료 수 확인은 유지하며 횟수는 UI 상태 갱신 없이 개발자 콘솔에 기록한다.

격리 Chromium에서 진행 운동 19건, 목표 입력·도움말·결과 미노출 100건, 루틴과 장비·중량 집중 검사 7건을 통과했다. 일반·디로딩 393px·1280px에서 최초와 다음 웨이트의 시작, 메모 보존과 이동·접힘 완료 후 정렬, 이후 수동 이동과 저장 대기 중 스크롤을 확인했다. 실제 루틴 375·393·430px에서 도움말의 제목 아래·입력 영역 위 위치 및 좌우 화면 경계를 확인했다. 평균 심박수 활성 빌드의 도움말 숨김, 완전·부분·미확인 결과 UI 부재와 필수 업데이트 조작 유지도 확인했다.

WORK A 자동 선택·필수·보호 작업·일반/디로딩 진행 운동·복구·실패 안내 7건, 실제 다중 창 정상 및 확인 응답 유실 2건, 기존 v0.15.22 검수 산출물에서 v0.15.23 선택·필수 전환 2건, 기존 v0.2.2 저장소 직접 전환·봉인 요청 보존·폐기 확인 3건을 통과했다. TypeScript·ESLint·프로덕션 빌드를 통과했으며 FAST 751건 중 726건 통과, 실패 25건은 WORK C와 이전 HEAD의 실패 목록과 일치한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-c-r1-feedback) · [업데이트 검증](../../tests/settings-reload.test.mjs) · [진행 운동 검증](../../tests/workout-feedback-ui.test.mjs)

공통 PC 4175와 LAN HTTPS 4176에 v0.15.22 → v0.15.23을 반영했다. 두 주소에서 Spring Health `UP`, 최신 v0.15.23, 최소 지원 v0.13.0, Worker `8394b25881b7318ae220bc3d`, 정적 해시 38/38 및 v0.15.22 진입 자산 2개를 확인했다. 동일 PostgreSQL 18.7 클러스터와 Flyway V85 성공 85건을 재사용했고 교체 전후 사용자·운동·수행·승인 요청·기기 세션·Spring 세션은 각각 1·101·1294·152·29·46이었다. 선택 업데이트이며 로컬 초기화가 필요 없다. iPhone Safari 및 설치형 PWA 실기기 검수는 남아 있다.

<a id="work-c-workout-ui-status"></a>

**2026-12-19 · WORK C 운동 진행과 루틴 설정 (v0.15.22).** 일반·디로딩 루틴 폼과 진행 운동은 같은 장비 선택기의 균등 2열과 중앙 정렬을 사용한다. 진행 운동은 편집 영역의 유산소 추가만 제거하고 기존 유산소 수행·기록과 웨이트 완료 후 추가를 유지한다. 준비 시작 버튼은 기존 50px 외곽에 3px 테두리를 적용한다. 웨이트 준비와 수행 사이에서 메모 편집기를 같은 React 키로 이동하고, 펼침 상태는 단계별로 관리한다. 조합별 메모 세션의 초안과 저장 경로를 사용한다. 유산소 목표에서 케이던스가 심박수보다 먼저 나오며, 심박수 기능이 모두 꺼진 환경에서 공통 도움말을 표시한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-c-workout-ui)

PC 4175 및 LAN HTTPS 4176에 v0.15.21에서 v0.15.22로 선택 업데이트를 반영했다. Spring Health `UP`, 최신 v0.15.22, 최소 지원 v0.13.0, Worker `98c0e179a405c637841885e6`, 정적 SHA-256 38/38과 이전 진입 자산 2개를 양쪽에서 확인했다. 기존 PostgreSQL 18.7 클러스터의 Flyway V85 성공 이력 85건과 사용자·운동·수행·승인 요청·기기 세션·Spring 세션 건수 1·98·1293·152·29·46을 유지했다. 로컬 저장 형식 변경이나 초기화는 없다. [공통 검수 절차](../../scripts/review/COMMON-REVIEW.md)

TypeScript, ESLint, 프로덕션 빌드를 통과했다. FAST 751건 중 726건이 통과했으며 실패 25건은 시작 HEAD `3d0917f`의 격리 사본에서도 재현됐다. WORK A의 선택·필수·보호 작업·일반/디로딩 진행 운동 자동 적용과 복구 진입 6건, 보관된 v0.2.2의 v3 저장소를 현재 검수 번들로 전환하는 3건이 통과했다. iPhone Safari와 홈 화면 설치형 PWA 실기기 검수는 남아 있다. [업데이트 회귀](../../tests/settings-reload.test.mjs)

격리 Chromium 진행 운동 검사 19건과 최근 입력·심박수 검사 87건을 통과했다. 장비 선택기의 320~1280 CSS px 너비와 48px 조작 높이 및 가운데 정렬을 확인했다. 일반 393px·디로딩 1280px에서 시작 버튼 3px 테두리와 50px 외곽, 동일 메모 편집기의 준비·시작·다음 준비 이동, 조합별 입력 보존, 사전 등록 유산소 기록 확정과 웨이트 완료 푸터의 유산소 추가를 확인했다. 두 심박수 기능이 비활성일 때 도움말을 열 수 있고, 평균 심박수를 허용한 빌드에서는 도움말을 숨긴다. [진행 운동](../../tests/workout-feedback-ui.test.mjs) · [유산소 목표와 입력](../../tests/recent-workout-input.test.mjs)

루틴 UI와 운동 흐름 집중 검사 27건은 최초 실행과 재실행을 합쳐 모두 통과했다. F-63의 오래된 부하 방식 조회 기대값을 WORK B의 로컬 반올림으로 갱신했고, 추가 유산소 목표의 도움말을 검사에 포함했다. 일정 맞교환 검사는 일괄 실행에서 타임아웃이 발생했으나 변경 전 HEAD와 현재 변경본의 단독 실행에서 통과했다. [루틴 UI](../../tests/routine-ui.test.mjs) · [운동 흐름](../../tests/workout-flow-api.test.mjs)

<a id="work-b-load-step-status"></a>

**2026-12-19 · WORK B 제조사·부하 방식 정책 분리 (v0.15.21).** 일반·디로딩 루틴과 진행 운동에서 제조사를 바꾸면 기존 조합 조회로 받은 최신 중량을 원본 정밀도로 적용한다. 확인된 기록 없음은 0kg이다. 부하 방식 변경은 최근 중량 조회 없이 화면의 중량을 공통 조절 단위로 반올림한다. 루틴은 표시값과 저장값을 함께 갱신하며, 진행 운동은 장비와 오늘만 중량을 로컬 작업 한 번으로 반영한다. 진행 중 다른 조합에 해당하는 기존 반복 참고값은 적용하지 않는다. 제조사 조회 도중 부하 방식이나 직접 중량 입력으로 전환하면 늦은 응답을 폐기하며, 다른 루틴 카드의 유효한 조회는 계속 처리한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work-b-load-step) · [공통 반올림](../../src/features/workout-online/approval-weight.ts) · [루틴](../../src/features/workout-online/RoutineForm.tsx) · [진행 운동](../../src/features/workout-local/LocalWorkoutFlow.tsx)

집중 검사 22건, 세션·동기화·디로딩 Node 검사 63건, TypeScript·ESLint·프로덕션 빌드를 통과했다. 일반·디로딩에서 부하 방식 전환에 따른 추가 조회 0건, 중간값 올림, 제조사 성공·실패·기록 없음, 늦은 응답 차단, 직접 입력 6자리 및 기존 수행·승인 보호를 확인했다. [루틴 Chromium](../../tests/routine-ui.test.mjs) · [진행 운동 Chromium](../../tests/workout-feedback-ui.test.mjs) · [중량 경계값](../../tests/workout-flow-api.test.mjs)

PC 4175와 LAN HTTPS 4176에서 v0.15.20을 v0.15.21로 교체했다. 두 주소에서 Spring Health `UP`, 최신 v0.15.21, 최소 지원 v0.13.0, Worker `e103b82b94953e3e528f1233`, 정적 파일 SHA-256 38/38 및 이전 진입 자산 2개를 확인했다. PostgreSQL 18.7 클러스터와 V85 성공 이력 85건을 재사용했다. 교체 전후 사용자·운동·수행·승인 요청·기기 세션·Spring 세션 건수는 각각 1·97·1293·152·29·46이었다. 선택 업데이트이며 로컬 초기화는 필요 없다. iPhone Safari 및 설치형 PWA 실기기 확인은 미실시다. [공통 검수 실행 안내](../../scripts/review/COMMON-REVIEW.md)

직전 v0.15.20에서는 새 조합을 조회한 뒤 반올림했다. 당시 PC 4175·LAN HTTPS 4176의 Worker는 `79f61c23f7ade92a49d63c13`이었다. 당시 확대 검사에서 유산소 2건과 주간 일정 드래그 1건의 실패가 변경 전 HEAD에서도 재현됐다.

**2026-12-19 · WORK A 업데이트 자동 적용과 복구.** 보관된 v0.2.2와 v0.15.17에서 IndexedDB v3에 대한 후보 Worker 설치 거부와 다운로드 오류를 재현했다. v0.15.19는 서버 최신·최소 지원 정책과 동일한 보호 검사로 안전한 선택·필수 업데이트를 자동 적용한다. 기본 주소의 캐시된 구번들이 막힌 경우 같은 출처의 `/app-recovery.html`에서 현재 릴리스의 기존 업데이트 절차를 실행한다. 지원하는 이전 운동 저장소는 원본과 봉인 요청을 보존해 현재 구조로 열며 폐기는 검증된 개별 로컬 작업과 공통 확인 모달에 한한다. [업데이트 정책과 복구 절차](pwa-updates.md#선택과-적용)

당시 공통 PC 4175와 LAN HTTPS 4176에서 v0.15.19, 최소 지원 v0.13.0, Service Worker 릴리스 `39a087ae6fb2995306ef2b0c`를 제공했다. 두 주소에서 Spring Health UP, 정적 파일 SHA-256 38/38, 동일 복구 문서와 `no-store`, 이전 진입 자산 5개를 확인했다. 기존 PostgreSQL 18.7과 V85 성공 이력 85건을 재사용했고 교체 전후 사용자·운동·수행·로그인 기기 세션·Spring 세션 건수는 1·97·1293·29·46이었다. iPhone Safari 및 홈 화면 앱 실기기는 미검증이다.

**2026-12-19 · 공개 전 종료 권고 승인 및 심박수 회귀 검사.** V83의 수행 참조가 최종 승인 POST에서 복원되지 않아 발생하던 기존 서버 HTTP 500을 수정했다. PWA는 현행 WORK 19/20 심박수 비활성화·파기 정책에 맞게 테스트와 합성 fixture를 갱신했다. 완료·요약·기록 상세에서 평균 BPM을 숨기고 과거 값이 저장 및 정정 요청으로 재유입되지 않는 계약을 검증했다. 제품 소스·총중량 정밀도 및 v0.15.17 실행 번들은 동일하다. [승인 오류와 검증](reports/WORK20-PHASE-B-R01.md#공개-전-후속-승인-검증)

집중 Node 검사 63건과 최근 운동 입력의 격리 Chromium 검사 82건을 통과했다. 운동 피드백·워크스페이스 브라우저 검사 24건 중 22건이 통과했으며 BPM 관련 검사는 모두 통과했다. 별도의 표준 카탈로그 구형 IndexedDB v2→v3 fixture는 현행 v5 저장소 정책에서 실패하여 상위 검사까지 2건 실패로 집계됐다. 이 기존 실패는 후속 검증 대상으로 남긴다. PC 4175·LAN HTTPS 4176의 Spring 교체와 Health UP, 동일 v0.15.17 Worker `b49362e58814257107cddcbb`·정적 셸 40/40, 4173·4175·4176 Preview HTML 포함 112/112 해시 일치를 확인했다. 최소 지원 v0.13.0과 기존 PostgreSQL 18.7·Flyway V85를 유지한다.

**2026-12-19 · 공개 전 UI/UX 검수 D (피드백 08).** v0.15.17의 운동 현황은 선택 기간 전체 총중량 카드에서 정상 응답의 null을 `0 kg`으로 표시하고 실제 합계의 소수 최대 6자리 정밀도를 보존한다. 서버의 일별 추이 쿼리에서 명시적인 맨몸 추가 중량 0을 null로 바꾸던 처리를 제거했다. 완료·저장·정정 계약 및 다른 통계 지표의 미확인 의미를 적용한다. 공통 Preview의 운동량 데이터도 실제 수행 중량·반복 계산과 정확한 십진 합계를 사용한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#prelaunch-review-d) · [서버 통계 API](../../../overload-server/docs/api/statistics.md)

PWA 집중 검사 80건, Backend 단위 25건·격리 통합 7건, 린트·빌드가 통과했다. 격리 Chromium 및 배포된 Preview에서 미수신·조회 실패·빈 기록·정상 결과 전환을 확인했다. 일회용 Spring·PostgreSQL에 연결한 제품 앱에서 신규 계정 `0 kg`, 현행 맨몸 완료의 명시적 0, 정정 후 `20.000008 kg`, 일반 웨이트 혼합 `26.000011 kg`의 API 및 화면 표시를 확인했다. 기존 확정 종료 평가와 인증 세션의 정상 로그아웃을 확인했다. 전체 관련 클래스 실행 중 기존 평균 심박수 표시 기대값 및 별도의 종료 권고 승인 500 오류가 관찰됐다. 후속 집중 검사는 이번 수정의 집계·저장 보호에 한정했다. iPhone 실기기 검수는 대기 중이다.

PC 4175·LAN HTTPS 4176은 최신 v0.15.17, 최소 지원 v0.13.0의 선택 업데이트를 제공한다. Worker 릴리스 `b49362e58814257107cddcbb`, 설치 자산 37/37 및 직전 진입 자산 2개, 4173·4175·4176 Preview의 HTML·정적 자산 111/111을 확인했다. 기존 PostgreSQL 18.7/Flyway V85, IndexedDB v5를 사용한다. 공통 DB의 종료 수행에서 필수 중량·반복 횟수 및 맨몸 추가 중량 누락이 없었고, 추가 중량 0인 맨몸 세트 75개·양수 3개를 확인했다. 종목·날짜별 집계 25개 그룹은 이전 쿼리에서 명시적 0이 null로 표시될 수 있었다. DB 스키마 변경과 로컬 초기화는 필요하지 않다.

**2026-12-18 · 공개 전 UI/UX 검수 C (피드백 03).** v0.15.16의 홈은 신규 사용자와 루틴만 등록된 상태에서 같은 첫 루틴 안내의 상하 16px·좌우 12px 공통 강조 카드 패딩과 자연 높이를 적용한다. 격리 Chromium에서 320·393·1280px 안내 카드와 루틴 선택 후 계획·START, 기존 완료·휴식·진행 카드를 확인했다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#prelaunch-phase-c) · [검수 기록](reports/PRELAUNCH-UI-UX-PHASE-C.md#공개-전-검수-c--첫-루틴-안내-후속-검수)

PC 4175 및 LAN HTTPS 4176의 최신 v0.15.16, 최소 지원 v0.13.0은 선택 업데이트다. Worker 릴리스 `2d8a738f0b494a024ba3cc21`과 설치 자산 37/37, 이전 진입 자산 2개를 SHA-256으로 확인했다. 4173·4175·4176 Common Preview의 HTML과 정적 자산 111/111이 일치한다. 기존 PostgreSQL 18.7 전용 클러스터·Flyway V85 및 IndexedDB v5를 사용한다. 로컬 초기화는 필요하지 않다.

**2026-12-18 · 공개 전 UI/UX 검수 B (피드백 05·06).** v0.15.15는 선택·필수 업데이트의 빨간 오류 안내 안과 설정 버전 정보 옆에서 공통 오류 상세를 연다. 기존 64px 버전 행과 우측 `다시 확인`을 유지한다. 인증·홈·운동 복구·렌더 오류의 상세도 같은 Dialog를 사용하며, 오류 요약과 선택 가능한 메시지를 그대로 복사한다. 현재 사건의 이벤트·코드 및 확인된 HTTP·식별 정보를 표시하고, 진단 번호는 해당 사건의 수집 응답 204 이후에 표시한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#prelaunch-review-b)

격리 Chromium과 배포된 PC Common Preview에서 320·393·1280px의 오류 상세, 선택·필수 오류 진입과 재시도, 설정 행 높이, 닫기·포커스, 복사·Toast, 수동 선택을 확인했다. 실제 PC 앱에서는 검수 계정으로 로그인하고 브라우저에 버전 조회 실패를 주입해 최초 HTTP 상태·요청 번호, Spring의 204 접수 이후 진단 번호 표시, 복사·포커스 및 버전 재확인 성공을 확인했다. 진단·버전 정책·운동 동기화·오프라인 보호 검사는 74건을 통과했다. iPhone Safari 및 설치형 PWA 실기기 검수는 대기 중이다.

추가 운동 브라우저 검사는 평균 심박수 표시를 기대하는 기존 검증에 해당 테스트 플래그를 적용해 운동 피드백 전체와 미전송·종료 미확인 복구 사례를 통과했다. Workspace 검사의 합성 카탈로그 저장소는 폐기된 IndexedDB v2의 v3 승격을 기대하므로 현행 v5 저장소의 보호 규칙에서 거절됐다. 실제 검수 앱은 기존 평균 심박수 설정과 저장소 보호 규칙을 사용한다.

PC 4175·LAN HTTPS 4176은 최신 v0.15.15와 최소 지원 v0.13.0을 제공한다. 앱·Worker 릴리스 `efa13a1c3e54e5cc27cfedb3`와 설치 자산 37/37 SHA-256, 이전 v0.15.14 진입 자산 2개를 대조했다. Common Preview의 HTML과 정적 자산 111/111이 4173·4175·4176에서 일치한다. 선택 업데이트이며 IndexedDB v5와 운동 쓰기·복원 계약을 사용한다. 로컬 초기화는 필요하지 않다. Spring 재기동 중 서버 작업 트리의 기존 V84·V85가 적용됐고 PostgreSQL 18.7의 같은 전용 클러스터와 볼륨을 확인했다. [공통 실행 안내](../../scripts/review/COMMON-REVIEW.md)

**2026-12-18 · 공개 전 UI/UX 검수 A (피드백 01·02).** v0.15.14는 공통 Toast 본문에 저장 성공 Toast의 14px·400·1.45 및 주요 글자색·왼쪽 정렬을 명시했다. `ContentError`의 문단 규칙 영향을 받던 오류 Toast도 같은 형태로 표시한다. 단순 조회 실패 후 명시적 새로고침의 성공은 조회 상태를 소유한 화면에서 한 번 안내하며 최초·진입·백그라운드 성공 문구를 생략한다. Common Preview의 별도 조회 성공 카드를 제거했다. 실제 서비스의 홈·루틴·일정·기록·통계·운동 목록·계정·설정 및 관련 세부 조회에 같은 동작을 적용했다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#prelaunch-review-a)

TypeScript·ESLint·빌드, 공통 및 서비스 컴포넌트 격리 Chromium 5건, 배포된 4175 Common Preview 2건, 조회 기한 검사 2건과 F-59 전환 검사 15건을 통과했다. 공통 시험에서 320·393·1280px의 긴 메시지, 상태별 타이포그래피, 실패·시간 초과, 중복 실행 차단, 닫기·자동 종료와 복구 Toast의 본문 좌표 유지, 기록의 백그라운드 복구 성공 안내 생략을 확인했다. 기존 오류 문구에 대한 시험 기대값은 현행 오류 정책에 맞췄다. 기존 탭 회귀 묶음은 설정 요약·비활성 화면 조회 및 HOME 시작 관련 기존 실패 4건을 변경 전 HEAD `2ca5423`에서도 재현했다. 실제 iPhone Safari 및 설치형 PWA 조작은 사용자 검수 대기다.

PC 4175·LAN HTTPS 4176에는 최신 지원 v0.15.14, 최소 지원 v0.13.0의 선택 업데이트를 적용했다. Worker/릴리스 ID `0670537cb77c601c429f5761`, IndexedDB v5, 설치 자산 37/37 SHA-256 및 이전 v0.15.13의 진입 자산 2개를 양쪽에서 대조했다. Common Preview는 4173·4175·4176에서 v0.15.14 및 정적 파일 109/109가 일치한다. 기존 PostgreSQL 18.7, Flyway V83과 DB 클러스터를 교체 전후 확인했으며 API·저장 형식 변경과 로컬 초기화는 필요하지 않다.

**2026-12-18 · 정식 공개 전 PWA 검수 차단 장애.** v0.15.13에서 개발 버전 IndexedDB v4의 안전한 v5 진입과 기존 종료 승인 사본의 로그아웃 검사를 수정했다. Common Preview의 재사용 빌드 갱신 및 버전 표식을 적용했다. PC 4175·LAN HTTPS 4176의 최신 지원은 v0.15.13, 최소 지원은 v0.13.0이며 기존 PostgreSQL 18.7·Flyway V83을 사용한다. [원인·실제 배포 및 검증](reports/PRELAUNCH-PWA-STORAGE-INCIDENT-2026-12-18.md)

**정식 공개 전 UI/UX Phase D.** 검수 피드백을 반영한 v0.15.12에서는 준비된 실제 본문에 220ms 페이드를 적용하며 기존 History 탐색의 확정 순서를 사용한다. 하단 탭과 고정 영역을 계속 표시하며 브라우저 자체 뒤로가기·앞으로가기에는 추가 페이드를 적용하지 않는다. 브라우저 복귀 시 설정의 확인된 계정 요약으로 다시 읽는 동안의 표시를 유지한다. PC 4175와 LAN HTTPS 4176에 적용했으며 최소 지원은 v0.13.0이다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#prelaunch-phase-d) · [집중 검증과 로컬 배포](reports/PRELAUNCH-UI-UX-PHASE-D.md)

**2026-12-18 · 정식 공개 전 UI/UX Phase C.** v0.15.7에 신규 가입 홈의 카드 여백, 루틴 메모 상태 표시, 루틴 생성 완료 모달을 반영했다. 후속 피드백으로 첫 홈의 중복 안내 줄을 제거한 v0.15.8을 공통 PC 4175와 LAN HTTPS 4176에 적용했다. 최소 지원은 v0.13.0이다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#prelaunch-phase-c) · [집중 검증과 배포](reports/PRELAUNCH-UI-UX-PHASE-C.md)

**2026-12-18 · Phase B 앱 시작과 버전 확인.** v0.15.6에서 버전 정책과 릴리스 동시 조회, 일시 장애 재확인, 설정 행의 공통 오류 모달, 인증·오프라인 운동 복원 결과에 따른 화면 공개를 적용했다. 공통 PC 4175와 LAN HTTPS 4176은 기존 PostgreSQL 18.7·Flyway V83과 최소 지원 v0.13.0을 사용한다. [원인과 검증](reports/WORKOUT-SAVE-INCIDENT-2026-12-17.md#phase-b-app-startup)

**2026-12-18 · 실사용 운동 저장 장애 수정.** v0.15.5에서 이전 수행 조회와 진행 운동 입력을 분리했다. 스냅샷 ACK 이후 조회가 일시 실패해도 최신 확정 변경을 전송하며, 저장 중 새로 확정한 세트는 대기 중인 기존 요청이 멈춘 뒤 동기화를 다시 시도한다. 이미 승인된 보존·폐기·업데이트 조건을 적용한다. 서버의 V83 삭제 표식을 타이밍 검증에서 제외했다. [사건 분석과 검증](reports/WORKOUT-SAVE-INCIDENT-2026-12-17.md)

**2026-12-17 · DNS-only 전환 전 개인정보 처리방침 검수.** PWA HEAD `5211bb6`의 작업 트리에서 제7·8조에 확인된 Cloudflare HTTPS 검수 경로, DNS-only 이후의 DNS 처리와 인증서 발급기관 범위를 반영했다. 문서 v1.0과 2026.12.20 시행 예정일, 이용약관과 가입 기록 구조를 사용한다. 비공개 검수 번들 v0.15.4의 릴리스·Worker ID는 `c5909afba9ecbefa75fc5be2`이다. 빌드, 문서·로그인 링크 렌더링 2건, 격리 Chromium에서 로그인 전·후 문서 열람 1건, Worker 자산 해시 37개와 ZIP 내 정적 파일 43개를 확인했다. 확인 시점의 외부 검수 제공 버전은 v0.15.1이다. v0.15.4 정적 산출물은 HOMELAB 인수용이며, 최소 지원 v0.13.0 정책을 사용하는 선택 업데이트다. 직접 연결과 공급자 처리 조건은 공개 전 검증 대기다. [개인정보 처리방침](../product/legal/OVERLOAD-PRIVACY-v1.0.md) · [운영 확인 범위](../../../overload-server/deploy/production/PRIVACY-AND-RECOVERY.md#dns-only-전환과-외부-공급자-고지)

**2026-12-16 · WORK 20 Phase A.** v0.13.2·V80 소스와 WORK 17~19 검수 기록을 기준으로 공개 전 통합 점검을 마쳤다. 기존 검수 환경의 v0.13.2 배포 및 공개 운영은 보류 상태다. [공개 전 필수 조치, 정책 결정 및 근거](reports/WORK20-PHASE-A-PUBLIC-RELEASE-AUDIT.md)

**2026-12-16 · WORK 20 Phase B.** v0.14.0·V82 검수 산출물을 생성했다. 기존 호스트의 포트 연결 시간 초과로 배포는 미완료다. [구현·격리 검증·Phase C 반영 조건](reports/WORK20-PHASE-B-PUBLIC-OPERATIONS.md)

**2026-12-17 · WORK 20 Phase B-R01.** v0.14.1·V83을 공통 PC·LAN, 실인증, 전용 DEMO에 적용했다. 같은 v5 저장 형식의 봉인 요청에는 기존 업데이트 보호를 적용하고 이전 저장 형식은 기존 브라우저에 보존한다. 최소 지원 버전은 v0.13.0이다. [집중 검증과 실제 제공 상태](reports/WORK20-PHASE-B-R01.md)

**2026-12-17 · WORK 20 Phase C.** 약관·처리방침 v1.0 개정본을 포함한 v0.14.2를 공통 PC·LAN, 실인증, 전용 DEMO에 적용했다. 최소 지원 버전은 v0.13.0이다. 로그인 전·후 문서 열람과 기존 최초 가입 기록을 검증했다. [보존·파기 기준, 공급자 검토 및 공개 전 확인 항목](reports/WORK20-PHASE-C-LEGAL-CLOSEOUT.md)

**2026-12-17 · WORK 21.** v0.15.0에서 성장 추적 화면과 차트 코드를 분리해 프로덕션 빌드의 초기 gzip JavaScript를 519.31 kB에서 412.92 kB로 줄였다. 격리 Chromium에서 탭·차트·운동 입력과 워커 캐시를 비교했다. 공통 PC·LAN, 실인증, 전용 DEMO에서 동일 검수 Worker와 Spring Health UP을 확인했다. 최소 지원 버전은 v0.13.0이다. 실기기 및 운영 환경 성능은 후속 검증 범위다. [WORK 21 측정과 배포 결과](reports/WORK21-PERFORMANCE-AND-LOAD.md)

**2026-12-17 · 비공개 서버 검수 패키지.** v0.15.1의 `private-review` 빌드는 일반 앱 진입점에서 예약 검수 이메일 입력을 사용한다. 검수 프록시 신원과 이메일이 일치하면 앱 OTP 입력을 생략한다. 이 빌드의 최소 지원 버전은 v0.13.0이다. [수동 배포 및 인증 경계](../../../overload-server/deploy/private-review/README.md)

v0.15.2의 F-52에서 루틴 장비 조회의 정상 경로 요청을 4건에서 1건으로 줄였다. v0.15.21에서는 제조사를 변경할 때 F-52 조회와 장비·중량·단위 동시 반영을 사용한다. 부하 방식 변경은 WORK B의 로컬 반올림 경로를 사용한다. [최근 수행 조회의 인증](authentication.md#연결-api) · [현행 동작](#work-b-load-step-status)

v0.15.3은 설정 하위 화면에서 복귀할 때 같은 탭 방문에서 이미 확인한 계정 요약을 사용한다. 설정 재진입·명시적 재조회·내 계정에서 복귀할 때 다시 확인한다. 상세에서 루틴 편집으로 이어지면 준비된 조합 메모를 사용한다. 새 조합, 메모 조회 실패, 앱 포커스 복귀에는 현행 조회 경로를 사용한다. 공용 카탈로그와 제조사 목록은 첫 계정 범위 조회와 병렬로 준비하며, 계정별 설정은 계정·세대 확인 후 조회한다. [API 호출 감사와 검증](reports/WORK21-PERFORMANCE-AND-LOAD.md#후속-검수--앱-전체-api-호출-감사)

**2026-12-16 · WORK 19-R02 (v0.13.2).** 공지 목록에 설정 메뉴의 공통 카드와 행을, 상세에 정책 문서 본문 규격을 적용했다. 격리 Chromium 화면 검수를 완료했다. 기존 검수 환경 배포는 V80 검수 호스트에서 재개해야 한다. [검증과 배포 상태](reports/WORK19-R02-NOTICES-COMMON-UI.md)

**2026-12-16 · WORK 19-R01 (v0.13.1).** 설정에서 서버 공지 목록·상세를 열고 현재 revision의 읽음 여부를 빨간 점으로 표시한다. 공개 DEMO 읽음은 브라우저 저장소를 사용한다. 승인 공지 4종의 검수 DB 초기 등록을 마쳤다. 3000 로그인 후 사전 열람과 LAN 설치형 PWA 확인은 후속 검수로 남았다. [검수와 초기 공지 등록 상태](reports/WORK19-R01-NOTICES.md)

**2026-12-15 · WORK 19 (v0.13.0).** 문서 v1.0 열람과 가입 안내를 기존 인증 화면·설정에 연결했다. 평균 BPM은 입력·표시·전송에서 기본 비활성이며 IndexedDB v4 업그레이드에서 기존 평균값만 정리한다. [WORK 19 적용·검수](reports/WORK19-LEGAL-AND-SIGNUP.md)

**2026-12-15 · WORK 18-R01 (v0.12.1).** 기존 이메일 화면의 공개 체험 주소에 **데모 시작하기**를 표시하고, 새 인증 세션과 기기 ID를 확인한 뒤 앱으로 진입한다. [공개 체험 확인 방법](reports/WORK18-PUBLIC-DEMO.md#이용과-지원-범위)

**2026-12-15 · WORK 18 (v0.12.0).** 기존 전용 공개 DEMO의 기록·루틴·성장·디로딩과 계정 보호를 확인했다. 세 검수 환경 및 전용 DEMO에 동일한 앱·Worker를 제공한다. [공개 DEMO 검수](reports/WORK18-PUBLIC-DEMO.md)

**2026-12-15 · WORK 17 (v0.11.0).** 복원 세대에서 이전 PWA 쓰기를 차단하고, 확정 초기화 경계에 해당하는 로컬 운동만 정리한다. 기존 검수 세 주소의 번들·Worker 및 서버 최신 버전은 v0.11.0, 최소 지원은 v0.4.1이다. [백업·복원 및 검수](reports/WORK17-DATABASE-RECOVERY.md)

**2026-12-15 · WORK 16 공식 앱 아이콘 (v0.10.3).** 승인된 O 심벌 원본과 버전 경로를 Manifest·HTML·정적 셸에 적용했다. PC 4175, LAN HTTPS 4176, Google·이메일 실연동 3000에서 같은 릴리스와 최소 지원 v0.4.1을 확인했다. 격리 Chromium에서 신규 설치 요건과 기존 Worker 전환을 확인했으며 iPhone 실기기의 홈 화면 동작은 남아 있다. [자산·배포·원인 조사](reports/WORK16-PWA-ICONS.md)

**2026-12-15 · WORK 16 Phase F-R01 (v0.10.2).** 계정 설정의 대표 이메일 버튼을 로그인 수단과 같은 캡슐형으로 통일했다. 재인증 상태는 서버의 남은 유효시간과 보안 설정 권한을 표시한다. 세 검수 환경에서 v0.10.2, 최소 지원 v0.4.1과 동일한 worker·정적 자산을 확인했다. [로그 분석·검증·배포](reports/WORK16-PHASE-F-R01-AUTH-REVIEW.md)

**2026-12-15 · WORK 16 Phase E-R01 (v0.10.1).** 정상 로그아웃 완료 카드를 제거하고 인증 화면에 공통 컨트롤을 적용했다. 재전송 간격과 요청 횟수 제한을 서버 해제 시각으로 표시하며 대표 이메일의 두 동작은 같은 너비로 나란히 배치한다. 인증 관련 프런트엔드 검사 101건과 320·393 CSS px 격리 브라우저 검증을 완료했다. Google·이메일 실연동 3000, 공통 PC 4175와 iPhone HTTPS 4176에서 동일한 v0.10.1 번들·worker·33개 정적 자산과 최소 지원 v0.4.1을 확인했다. 선택 업데이트이며 로컬 초기화는 없다. [인증 UI와 시간 계약](authentication.md#연결-api)

**2026-12-15 · WORK 16 Phase C·D.** 승인된 이메일 미리보기 5종과 Backend 발송기가 같은 레이아웃·문구를 사용한다. 기존 검수 PWA v0.10.0과 최소 v0.4.1을 유지하고 세 검수 주소에 Backend 변경을 적용했다. [이메일 시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#pwa-auth-final-visual) · [발송 계약](../../../overload-server/docs/engineering/email-otp.md#승인된-인증-이메일과-변경-알림)

**2026-12-15 · WORK 16 Phase B (v0.10.0).** 계정 설정의 기존 재인증 UI에서 대표 이메일을 변경하고, 별도 확인창에서 EMAIL 로그인 주소를 교체한다. 변경 후 동일 세션 소유 계정의 새 CSRF·연락처와 신원을 자동 확인한다. Google localhost:3000, PC 4175와 LAN HTTPS 4176에 같은 v0.10.0을 제공하고 최소 지원 v0.4.1을 확인했다. [UI 조작](../product/ui-ux.md#계정-설정-상세) · [검증·적용 범위](reports/WORK16-PHASE-B-EMAIL-CHANGE.md)

**2026-12-13 · WORK 11 Phase B.** v0.9.1에 공통 API 오류의 상태·식별자 보존, 브라우저 초기화·렌더·저장·동기화·worker 진단, 운동 저장과 분리된 제한 큐를 적용한다. 공통 검수에서 자체 수집을 활성화한다. 기존 복구와 업데이트 정책을 사용하며 최종 오류 화면 조정은 후속 단계다. [운영 관측성](observability.md) · [구현과 검증](reports/WORK11-PHASE-B-OBSERVABILITY.md)

**WORK 11 Phase B-R02.** PWA 진단과 v0.9.1 제품 산출물을 유지한다. 공통 게이트웨이와 LAN TLS 리스너는 관리 경로를 차단하고 실행기는 전용 관리 포트에서 Backend readiness를 확인한다. [R02 구현](reports/WORK11-PHASE-B-R02-LIBRARY-ADOPTION.md)

**2026-12-14 · WORK 11 Phase C COMPLETE.** C-R01에서 공통 PC 4175와 LAN HTTPS 4176에 v0.9.2를 적용해 브라우저 진단 초기화 누락을 해결했다(HIGH · RESOLVED). 최소 지원 v0.4.1의 선택 업데이트로 양쪽 Chromium에서 Worker 전환과 실제 오류의 서버 수집을 확인했다. 기존 운동 데이터와 로그인 세션을 보존했고, iPhone 실기기는 UNVERIFIED다. [WORK 11 진행 상태](observability.md#work-11-진행-상태) · [C-R01 배포 및 검증](reports/WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md)

**WORK 11 Phase D-R01 · IMPLEMENTATION COMPLETE.** Frontend 소스에서 HTTP 상태별 안내, 운동 시작·종료 확인, ACK 이후 조회 오류, 시작·업데이트 오류, 사용자용 오류 상세를 적용했다. 운동 원본·편집권과 기존 저장 및 재확인 계약을 사용한다. 진단 번호는 실제 접수 응답을 확인한 사건에서만 표시한다. 이 후보의 공통 배포 및 iPhone 실기기 검수는 별도다. [D-R01 구현과 검증](reports/WORK11-PHASE-D-ERROR-UX-POLICY.md#m-d-r01-구현과-검증)

**WORK 11 Phase D-R02 · IMPLEMENTED.** 오류 상태는 [화면 Preview](#common-preview)의 `오류·제보`에서 합성 fixture로 확인할 수 있다. 사용자 시각 검수는 디로딩 설정 등과 함께 진행하도록 보류했다(**UI PREVIEW REVIEW — DEFERRED**). [오류 안내 Preview 보고서](reports/WORK11-PHASE-D-R02-ERROR-UX-PREVIEW.md)

**2026-12-14 · WORK 10 기술 마감.** 사용자 검수 피드백에 따라 두 루틴 카드의 `일정 교환` 버튼과 여백을 제거했다. 길게 누르기와 1:1 교환 및 서버 확인형 저장을 유지한다. 이번 소스 수정은 격리 Chromium에서 검증했다. 공통 PC 4175와 LAN HTTPS 4176의 v0.9.3/V75는 Phase B 배포본이며 실기기 터치는 미검증이다. [최종 마감](reports/WORK10-FINAL-CLOSEOUT.md) · [Phase B 배포](reports/WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md)

**2026-12-14 · WORK 11 기술 구현 COMPLETE.** 격리 Chromium에서 앱·공통 검수 진입점의 React 예외와 Worker 장애를 검증했다. 업데이트 적용은 제어 Worker의 릴리스와 활성화 완료를 확인한 뒤 다시 열린다. Worker 수정과 D-R01의 공통 환경 적용은 **PENDING — RELEASE VALIDATION**, iPhone 실기기는 **PENDING — DEVICE VALIDATION**이다. [기술 마감과 인수인계](reports/WORK11-TECHNICAL-CLOSEOUT.md)

**2026-12-26 · 앱 문의와 이용 정지 안내 구현.** 고객지원의 세 문의와 오류 상세의 `문의하기`가 앱 안의 작성 창을 열고 `POST /api/v1/support/inquiries`로 보낸다. 로그인 화면은 이용 정지 사유를 안내한다. 이전의 메일 작성 링크는 제거했다. 오류 제보 과정은 [화면 Preview](#common-preview)의 `오류·제보`에서 오류를 만들지 않고 눌러 볼 수 있다. 접수 완료, 전송 실패, 제한 3종, 계정 변경, 로그인 전 화면을 고르며 실제 서버에는 보내지 않는다. 서버 계약과 V88은 관리자 작업 브랜치에 있으므로 서버를 먼저 또는 함께 배포한다. 합성 서버와 격리 Chromium에서 검증했고, 실제 서버 연동은 통합 후 확인한다. 운영 이미지의 지원 이메일은 [CI](../../.github/workflows/ci.yml)의 `npm run build`에 `VITE_SUPPORT_EMAIL`로 전달한다. 주소를 바꾸면 처리방침·이용약관의 문의 이메일과 함께 바꾼다. [화면 동작](../product/ui-ux.md#work12-support-ux) · [정지 안내](authentication.md#account-suspension) · [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#in-app-inquiry)

**2026-12-14 · WORK 12 Phase B 고객지원 구현.** 설정의 단일 `고객지원` 행이 세 이메일 문의 유형, FAQ·사용법과 공지·업데이트 내역을 연다. 버그 신고에는 기존 WORK 11에서 복사한 정보를 사용자가 직접 붙여 넣을 수 있다. 고객지원 이메일을 문의 목록 마지막 행으로 통합하고 문의 아이콘을 구분한 v0.9.7을 공통 검수에 적용했다. PC 4175의 최신 `0.9.7` 및 최소 지원 `0.4.1`을 확인했다. 배포 후 LAN HTTPS 직접 확인과 사용자 UI 검수는 대기 중이다. [화면 조작](../product/ui-ux.md#work12-support-ux) · [구현과 배포 검증](reports/WORK12-PHASE-B-SUPPORT-INFO.md#v097-공통-검수-반영)

**2026-12-14 · WORK 13 Phase B-R01 다중 창 협력형 업데이트.** 사용자 동의 후 같은 저장소의 각 창이 운동·저장·편집 상태를 확인하고, 협력이 확인된 창이 자신의 제어 Worker와 실행 자산을 검증한다. 공통 PC 4175·LAN HTTPS 4176에 v0.9.8을 적용했다. 최소 지원은 v0.4.1이며, 양쪽에서 v0.9.7의 선택 업데이트와 실제 제어 Worker 교체를 확인했다. iPhone·설치형 실기기 검수는 대기 중이다. [구현과 격리 검증](reports/WORK13-PHASE-B-MULTIWINDOW-UPDATE.md) · [R01 실제 배포 및 검수 방법](reports/WORK13-PHASE-B-MULTIWINDOW-UPDATE.md#work13-phase-b-r01)

**2026-12-13 · WORK 09 최종 마감.** v0.8.6 iPhone 설치형 PWA 사용자 검수에서 승인된 B안 자체 FLIP을 v0.9.0의 제품과 일반 Preview에 적용했다. 편집 가능한 설정 행 전체가 공통 버튼이다. Motion 의존성과 임시 비교 기능을 정리했다. 실기기 추가 최적화는 보류한다. [최종 마감과 검증](reports/WORK09-CLOSEOUT.md) · [R04 비교 이력](reports/WORK09-R04-DELOAD-INTERACTION-COMPARISON.md)

**2026-12-13 · WORK 09-R03.** 디로딩 설정의 하단 탭은 상세 경로를 기준으로 공통 셸이 제거한다. 슬라이더는 고정 크기 내용을 실제 블록 높이로 클리핑한다. 편집 푸터 여백은 `ResizeObserver`의 border-box 크기를 사용한다. 셸과 푸터가 같은 안전 영역을 여백에 중복 예약하지 않는다. [현행 전환 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work09-r03-deload-settings-motion) · [구현·계측·검증](reports/WORK09-R03-DELOAD-SETTINGS-MOTION.md)

**2026-12-13 · WORK 09-R02.** 디로딩 설정은 설정 메인의 아이콘 상자·설명·정렬을 공유한다. 읽기 전용과 편집 항목의 오른쪽 값에 같은 수치 규격을 적용한다. 범위 입력은 키보드와 접근성 값을 제공하고 포인터는 같은 손잡이·채움 위치를 조정한다. 접힌 입력은 포커스와 조작에서 제외한다. [카드 시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work09-r02-deload-settings-visual) · [구현·검증](reports/WORK09-R02-DELOAD-SETTINGS-UI.md)

**2026-12-13 · WORK 09-R01.** 디로딩 설정은 공통 카드 버튼·기록 아이콘·값 상태를 적용한다. 카드 초기화는 조회 중에도 기본값 여부에 따라 활성화되고, 유산소 예시는 기존 루틴 목표 표시 포맷을 사용한다. [화면 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#work09-r01-deload-settings-visual) · [구현·검증](reports/WORK09-R01-DELOAD-SETTINGS-UI.md)

**2026-12-13 · WORK 09 Phase C.** 디로딩 설정은 네 카드와 가로 슬라이더, 카드별 초기화, 실시간 예시 및 고정 저장 영역을 제공한다. 누적 게이지는 홈·상세에서 제공하고 기존 조건부 일반 모드 복귀를 유지한다. [화면 계약](../product/ui-ux.md#work09-deload-settings-ux) · [검증 및 배포](reports/WORK09-PHASE-C-DELOAD-SETTINGS-UI.md)

**2026-12-12 · WORK 09 Phase B.** 설정에서 분석 토글과 계정별 권장 주수·웨이트 중량·유산소 시간/속도를 제공한다. 분석과 수치 저장의 버전을 분리한다. 공통 숫자 휠과 미저장 확인을 사용하며, 실패·충돌·응답 유실에서는 초안을 유지하고 명시적으로 최신값을 확인한다. 홈·상세·설정에서 서버 목표 대비 정확 분수로 게이지를 표시한다. [설정 화면](../product/ui-ux.md#work09-deload-settings-ux) · [구현 및 검증 보고](reports/WORK09-PHASE-B-DELOAD-SETTINGS.md)

**2026-12-12 · WORK 05 최종 승인 및 v0.7.0 마감.** 사용자가 v0.6.2 검수 결과를 최종 승인했다. Phase A·B와 R01~R03을 완료 처리했다. WORK 07의 정책에 따라 v0.6.2 기능 검증을 재사용하고 v0.7.0 빌드와 실제 배포 산출물을 확인했다. 공통 PC와 LAN HTTPS의 최신 지원은 v0.7.0, 최소 지원은 v0.4.1이며 선택 업데이트를 적용한다. 기존 V73과 사용자 데이터를 유지했다. 실제 iPhone Safari와 설치형 PWA의 v0.7.0 적용은 미확인이다. [최종 마감](reports/WORK05-PHASE-A-SCREEN-TRANSITIONS.md#work05-closeout) · [WORK 01~07 승인 현황](reports/WORK05-PHASE-A-SCREEN-TRANSITIONS.md#work01-07-approvals)

**WORK 05 검수 이력.** Phase B v0.6.1에서 활성 디로딩 일반 보기의 홈 최근 운동 조회와 디로딩 홈·운동 현황 첫 화면 준비를 수정했다. R01~R03 v0.6.2에서 공통 검색 후보 전환, 디로딩 최초 홈의 스크롤 초기 위치, 일반·디로딩 루틴 웨이트 카드의 정렬을 수정했다. [Phase B](reports/WORK05-PHASE-A-SCREEN-TRANSITIONS.md#work05-phase-b) · [R01~R03](reports/WORK05-PHASE-A-SCREEN-TRANSITIONS.md#work05-r01-r03) · [공통 전환 정책](screen-transitions.md#work05-search-and-start)

**WORK 07 개발 검증.** FAST 전체와 변경 영향에 맞는 브라우저 검사를 사용합니다. 공통 Preview는 조작 영역을 이름으로 선택하며 같은 파일 실행에서 격리 브라우저를 공유합니다. [검증 명령](#172-검증-명령) · [검증 체계 개선 결과](reports/WORK07-TEST-OPTIMIZATION.md)

**WORK 08-R01 로그인 기기 표시.** 로그인 멤버십과 현재 운동 세대의 로컬 편집 기기 UUID를 대조해 현재 로그인 항목을 표시한다. 연결이 불명확한 환경에서도 현재 로컬 운동의 인계·읽기 전용 상태를 확인할 수 있다. 기존 인증·운동 데이터 방식과 API를 사용한다. [인증 동작](authentication.md#로그인-기기와-미전송-보호) · [집중 검증과 제공 상태](reports/WORK08-PHASE-A-SESSION-AUDIT.md#work08-r01)

**2026-12-12 · WORK 08 최종 승인 및 v0.8.0 마감.** 사용자가 Phase A·B와 R01의 v0.7.1 검수 결과를 최종 승인했다. 기능 검증은 WORK 07 정책에 따라 재사용했다. 기존 공통 PC 4175·LAN HTTPS 4176에 v0.8.0을 선택 업데이트로 적용했다. 최소 지원은 v0.4.1이다. 공개 Smoke와 배포 산출물을 확인했고 기존 V73·사용자 데이터·인증 세션을 보존했다. 실제 iPhone Safari·설치형 PWA 및 기기 간 운동 인계는 후속 인증 최종 검수 대상으로 남긴다. [최종 마감](reports/WORK08-PHASE-A-SESSION-AUDIT.md#work08-closeout)

**WORK 03 기록과 통계.** 기록 탭의 일반·디로딩 조회는 같은 화면과 API를 사용하며 세션의 실제 기간 귀속으로 집계·검색·최근 목록을 구분한다. 성장 추적은 두 보기에서 같은 위치에 표시하고 공식 승인 사건을 조회한다. 디로딩 운동 현황의 이동은 실제 수행 주·월, 전체 이력의 이동은 디로딩 기간이 걸친 월과 현재 월을 사용한다. 달력은 표시 월의 날짜 상태를 조회하고 디로딩에서는 실제 기간 경계에 초승달을 표시한다. 운동량 추이의 포커스는 유지하고 상시 기간 강조를 제거했다. [결정 기록](../product/Overload_UI_Decision_Log_v0.9.md#work03-records) · [검수 조작](../../scripts/review/COMMON-REVIEW.md#work03-records)

R01~R03 수정에서 운동 현황·성장 추적·전체 운동 이력의 운동 후보는 같은 부위·대표 근육 표시를 사용한다. 디로딩의 날짜별 임시 계획은 공식 승인 중량이 `null`인 배치를 허용하고, 일반 루틴의 승인 중량 검사는 유지한다. 요약 조회 오류와 재시도는 요약 카드에서 제공하며 공식 성장과 전체 이력 조회는 독립적으로 동작한다.

공통 검수 PC 4175와 LAN HTTPS 4176에 v0.4.1을 적용했다. Spring 최신·최소 지원과 문서·Worker·릴리스 ID 및 34개 정적 파일 해시를 대조했다. v0.3.3에서 최종 파일로 필수 업데이트를 실행했고, 미전송 START와 두 번째 창이 활성화를 보류하는 동작을 Chromium에서 확인했다. 로컬 저장소 초기화는 필요하지 않다. iPhone Safari와 설치형 PWA 실기기 검수는 대기 중이다.

R01~R03의 v0.4.2를 기존 V73 공통 검수에 선택 업데이트로 적용했다. 최소 지원은 v0.4.1이다. PC Chromium에서 실제 계정의 디로딩 주간 요약, 네 분석 화면, 최근·전체 기록과 상세, 일반·디로딩 재전환을 확인했다. 2026-12-07 시작 주의 웨이트는 디로딩 20세트, 일반 3세트였다. 두 주소에서 동일한 릴리스와 34개 정적 파일 해시를 검증했다. FAST 716건과 기록·성장 집중 77건 및 공통 Preview와 선택 업데이트를 통과했다.

R04~R07은 운동 현황과 전체 운동 이력의 공통 달력에 적용했다. 일반 보기에는 완료된 완전 휴식을 포함한 실제 디로딩 날짜에 Mint Sage 초승달을 표시하고, 디로딩 보기에는 기존 실제 기간 캡슐과 경계 아이콘을 적용한다. 기록 조회는 계정 시간대의 오늘까지 선택할 수 있다. 월 단위 응답과 디로딩 이력이 준비된 뒤 월·날짜·상태를 한 번에 공개하고, 지연과 실패 동안 이전 월을 유지한다. 인라인 달력은 기존 공통 모달의 배경 색을 사용하고 닫기·바깥 클릭·Escape로 복귀한다. 운동 일정 편집은 기존 별도 선택기를 사용한다. [달력 전환 회귀 이력](screen-transitions.md#work03-calendar-publication)

R08~R13의 v0.4.4는 월 Overview에서 일정과 실제 수행을 함께 읽고 미기록 날짜를 표시한다. 기록 달력은 공통 모달로 열며 테마와 무관하게 디로딩 초승달을 Mint Sage로 칠한다. 홈의 분석 초승달은 서버 분수의 절반 초과 여부를 사용한다. 전체 운동 이력은 기존 기간 카드와 목록을 유지하며 월 조회와 전체 검색 결과를 성공 응답에 맞춰 전환한다. 모든 확장형 검색의 너비를 입력창 포커스로 제어한다. [WORK 05 참고용 달력·검색 전환](screen-transitions.md#work03-calendar-history-search)

공통 검수에서 일반 보기 8월의 미기록 31일, 9월의 실제 수행 20일, 12월 목록 7건과 전체 검색 14건의 전환 및 월 복원을 확인했다. 달력을 열고 닫을 때 배경의 스크롤 90px과 문서·카드 위치가 유지됐다. v0.4.4의 추가 검증에서 모달 닫기의 화면 전환 알림이 전체 이력의 대상 월 요청을 취소하는 문제를 발견했다. v0.4.5는 닫기 알림 처리 직후 요청을 시작하며, 실제 계정에서 9월 7일 선택 후 해당 월 목록 20건을 확인했다.

R14의 조회 달력은 여섯 주를 배치할 화면 높이를 기준으로 공통 모달 안의 상단을 고정한다. 날짜 행 수에 따라 아래쪽만 늘어나고, 짧은 화면에서는 날짜 영역만 스크롤한다. 기존 WORK 03 홈 Preview의 진행률 선택과 분석 스위치로 실제 홈 헤더의 게이지와 초승달을 함께 표시한다. v0.4.6은 최소 지원 v0.4.1의 선택 업데이트로 검수했다.

TypeScript·ESLint·프로덕션 빌드, PWA 집중 100건과 최종 배포 파일을 사용하는 Chromium 검증 24건을 통과했다. 전체 PWA 회귀 1,098건 중 1,097건이 통과했다. WORK 02에서 관찰된 운동 종목 전환 후 스크롤 검사가 전체 실행에서 시간 초과됐고 단독 실행에서는 통과했다. 공통 Preview의 기록 달력은 320·393·1280px에서 확인했다.

**2026-12-12 · WORK 03 최종 승인 및 마감.** 사용자가 v0.4.6을 최종 승인하여 A~H와 R01~R14를 v0.5.0에서 완료 처리했다. 마감은 버전만 갱신하며 v0.4.6의 FAST 719건, 집중 Chromium 4건과 실제 PC 검수 계정 결과를 재사용한다. PC 4175와 LAN HTTPS 4176에서 HTML·실행 번들·Service Worker·릴리스 정보와 정적 파일 34개 해시를 확인했다. 서버 최신은 v0.5.0, 최소 지원은 v0.4.1이며 지원 클라이언트에는 선택 업데이트를 유지한다. iPhone Safari 및 설치형 PWA 실기기 결과는 미확인이다. 공통 달력과 검색의 전환 이력은 WORK 05에서 참고한다. [최종 승인 기록](../product/Overload_UI_Decision_Log_v0.9.md#work03-records) · [달력과 검색 전환](screen-transitions.md#work03-calendar-history-search)

**2026-12-12 · WORK 02 홈 및 디로딩.** 디로딩 홈의 진행 일차가 먼저 가로 공간을 확보하며, 좁은 너비에서는 로고 폭이 줄어든다. 일반·디로딩 홈의 완료와 휴식은 같은 `HomeView` 카드 구조를 사용한다. 방식 선택의 날짜 그리드는 실제 날짜 2~7개를 기존 칸 너비로 가운데에 표시한다. 디로딩 완료 상세에는 완료 정보와 일반 모드 복귀 조작을 표시하며, 새 시작 계획은 일반 모드에서 연다. 디로딩 화면의 사용자 문구는 `루틴`으로 통일하고 탭의 대표 제목은 `디로딩 루틴`으로 표시한다. [홈](../../src/features/home/HomePanel.tsx) · [날짜 선택](../../src/features/deload/DeloadPlanning.tsx) · [완료 상세](../../src/features/deload/DeloadDetail.tsx)

WORK 04의 v0.3.0 마감 기준을 거쳐 v0.3.1을 첫 검수 빌드로 제공했다. PC 4175·LAN HTTPS 4176에서 Spring Health, 최신 v0.3.1·최소 지원 v0.1.0, 실행 문서와 Service Worker 및 정적 파일 해시 34개가 일치했다. PostgreSQL 18.6의 기존 개발자 볼륨은 Flyway V73을 유지한다. 격리 Chromium에서 실제 공통 검수 v0.2.2 → v0.3.1 선택 업데이트를 적용해 새 문서와 활성 worker를 확인했다. 로컬 초기화는 필요 없다. iPhone 실기기 확인과 사용자 최종 UI 승인은 대기 중이다. [배포 정책](pwa-updates.md) · [선택 업데이트 검증](../../tests/settings-reload.test.mjs)

**후속 검수 v0.3.2.** 320px에서 일반 모드의 휴식 안내가 두 줄에 놓이는 것을 확인해, 좁은 화면의 두 카드에 같은 두 줄 설명 공간을 적용했다. 배포된 Preview의 320·360·361·393·1280px에서 카드 높이를 비교했고, 393px Chromium에서 기존 검수 계정으로 실제 홈에 진입했다. PC 4175와 LAN HTTPS 4176의 최신 앱과 Service Worker는 v0.3.2이고 최소 지원은 v0.1.0이다. 두 주소에서 Spring Health, 정적 파일 해시 34개, v0.2.2와 v0.3.1이 참조하는 진입 JS·CSS의 응답을 확인했다. 격리 Chromium에서 v0.2.2와 v0.3.1 양쪽에서 v0.3.2로 선택 업데이트를 적용했다. [일반 모드 카드 회귀](../../tests/fixtures/review/check-home-completion.mjs)

배포된 공통 Preview에서 320·393·1280px의 진행 일차, 날짜 2~7개 선택, 디로딩 완료·휴식 카드와 일반 모드 복귀를 확인했다. 연장 일정의 홈·루틴 가로 3칸과 나머지 4칸, 루틴 세로 보기와 편집의 3행을 회귀 검증했다. 서버 `907ac01`의 단위 테스트 460건은 통과했다. 격리 PostgreSQL 집중 통합 검증은 164건 중 161건이 통과했다. 날짜 충돌 409가 두 건, 기준 데이터 복원 테스트의 V67–V69 전제 불일치가 한 건이었다. [Preview 회귀](../../tests/fixtures/review/check-expanded-preview.mjs) · [통합 검증 환경](../../../overload-server/docs/engineering/test-environment.md#v62-자동-테스트와-일회용-브라우저-fixture)

v0.3.2의 TypeScript·ESLint·프로덕션 빌드와 WORK 02 집중 검사가 통과했다. 전체 PWA 회귀 1,096건 중 1,095건이 통과했고, 공통 운동 Preview의 종목 전환 스크롤 검사 한 건이 시간 초과됐다. 해당 테스트 파일의 단독 실행은 7건 모두 통과했다.

**WORK 02-R01 · v0.3.3.** 디로딩 홈의 일차는 `디로딩 · n일차` 형식으로 표시한다. WORK 02 이전 일반 홈의 `clamp(112px, 35vw, 148px)`를 두 모드의 공통 로고 규격으로 사용한다. 같은 당시의 디로딩 전용 규격은 `clamp(86px, 26vw, 148px)`였다. 배포 Preview의 393px에서 v0.3.2 디로딩 10일차 로고 폭 74.05px이 v0.3.3에서 일반 홈과 같은 137.55px로 바뀌었다. 320·1280px의 두 모드 폭은 각각 112·148px이다. 320px에서는 헤더의 좌우 여백과 요소 간 간격을 줄였다. 실제 배포본에서 초승달 24px, 진행 문구의 글꼴과 색상, 보기 전환 버튼 및 활성 헤더의 높이를 대조했다. 320·393·1280px에서 1~10일차 한 줄과 기존 상세·보기 전환을 검증했다. [화면 규격](../product/ui-ux.md) · [Preview 회귀](../../tests/fixtures/review/check-expanded-preview.mjs)

v0.3.3의 PWA 전체 1,096건, TypeScript·ESLint·프로덕션 빌드가 통과했다. v0.3.2의 스크롤 시간 초과는 종목이 바뀐 뒤 기존 스크롤 위치와 새 문서의 최대 위치 중 작은 값에 도달하지 못한 조건이었다. 단독 두 번과 전체 재실행에서는 재현되지 않았다. 실패 시 위치, 화면 폭과 스크롤 최대값을 기록하며 단언과 제한 시간은 유지했다. 발생 원인은 미확정이다. [종목 전환 검사](../../tests/fixtures/workout-swipe-checks.mjs)

서버 변경 전 `907ac01`의 전체 `integrationTest`는 `postgres` 태그로 48개 클래스·1,018건을 실행했다. 그중 `WorkoutSessionIntegrationTests`는 200건 모두 통과했다. WORK 04 문서의 200건은 운동 세션 검증으로 기록돼 있고, 보존 로그에는 호출 필터가 없어 당시 명령은 특정할 수 없다. v0.3.2의 164건은 `integrationTest --tests '*Deload*' --tests '*AppVersion*'`로 고른 결과이며 전체 검사 범위와 다르다. Gradle 태그와 기존 테스트 수는 유지했다. [통합 테스트 태스크](../../../overload-server/build.gradle)

이전 실패 세 건을 변경 전 서버에서 재현했다. `DeloadSessionIntegrationTests.dayTenSnapshotAndFinishAckSurviveConcurrentAutomaticCompletion`과 `overdueActiveRemainsGatedAndHistoryRetainsDeloadAfterSafeAutoClose`는 1일차에 10일차 배정을 시도해 `200` 대신 `409 DELOAD_DATE_CONFLICT`를 받았다. 테스트에서 당일 계획을 먼저 해제하고 8일차가 된 뒤 10일차를 배정했다. `BaselineTrainingPlanTests.publicRestoreReplaysBaselineAndRemovesDeloadStateInThePriorGeneration`은 V73에 V67–V69 허용 범위를 적용해 복원 전에 중단됐다. 격리 테스트에 V73과 기존 카탈로그 검증을 적용하고 수동 복원 명령의 V67–V69 제한을 유지했다. 표준 빌드 경로에서 세 건 모두 통과했다. [디로딩 세션 검사](../../../overload-server/src/test/java/com/overload/overload_server/deload/DeloadSessionIntegrationTests.java) · [기준 복원 검사](../../../overload-server/src/test/java/com/overload/overload_server/workoutsession/BaselineTrainingPlanTests.java)

수정 후 서버 단위 460건이 통과했다. 표준 빌드 경로의 전체 PostgreSQL 실행은 1,018건 중 1,005건이 통과했다. 이전 실패 세 건은 전체 실행에서도 통과했다. 보고서 경로 환경 변수로 막힌 카탈로그 검사는 깨끗한 환경에서 통과했고, 같은 환경의 V22 두 건은 변경 전과 같은 스키마 기대값 불일치로 실패했다. 스키마 버전·통계 조회 수·루틴 쓰기 응답·운동 설정 기본값·인증 응답에 걸친 변경 전 실패 12건이 남아 있다. 서버 제품 코드는 동일하다.

공통 PC 4175·LAN HTTPS 4176에서 v0.3.3 실행 문서·Service Worker와 정적 파일 해시 34개, Spring Health와 최소 지원 v0.1.0을 확인했다. 공통 검수 PostgreSQL 18.6의 기존 V73 볼륨을 재사용했다. 실제 공통 검수 v0.3.2 배포본에서 v0.3.3으로 선택 업데이트하고 새 문서와 활성 worker를 격리 Chromium에서 확인했다. iPhone 실기기와 사용자 최종 승인은 대기 중이다. [PWA 배포 정책](pwa-updates.md) · [선택 업데이트 검증](../../tests/settings-reload.test.mjs)

**2026-12-12 · 디로딩 루틴 및 일정 관리 WORK 01.** 일반 루틴 불러오기는 `RoutineCards`와 읽기 전용 `RoutineDetail`, 공통 고정 푸터를 사용한다. 상세에 다녀오면 선택·필터·스크롤을 복원한다. `sourceRoutineIds` 일괄 저장 응답과 루틴 탭 복귀를 함께 반영한다. 보관·보관 취소는 현재 상세에서 최신 기간 상태를 적용한다. 일반·디로딩 세로 일정은 같은 휴식 행과 커피 아이콘을 사용한다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [기간 API](../../../overload-server/docs/api/deload-periods.md) · [격리 Chromium 검사](../../tests/settings-reload.test.mjs)

같은 날짜에 기존 개발자 검수 볼륨(V73)을 재사용해 PC 4175와 LAN HTTPS 4176에 PWA와 서버를 함께 반영했다. 두 주소의 Spring Health와 새 번들 일치를 확인했다. 실제 검수 계정으로 로그인한 393px Chromium에서 세로 휴식 행, 임시 루틴 상세 버튼과 복수 선택 화면을 확인했다. iPhone 실기기 검수는 별도다.

**WORK 01 추가 피드백.** 불러오기 진입 시 기간을 다시 확인하고 응답이 준비되면 카드 목록을 연다. 진입 후 동시 변경의 409는 한 번만 표시한다. 공통 `RoutineCards`는 선택 카드 전체에 클릭 영역을 제공하며 독립된 상세 버튼을 유지한다. 임시 루틴은 공통 `TagPicker`와 `PresetMembership`을 사용한다. 보관 요청은 버튼 외관을 유지하는 공통 실행 잠금을 사용한다.

PC 4175와 LAN HTTPS 4176에 PWA·서버 변경본을 함께 반영했다. 이전 조회 상태를 재현했을 때 실제 Spring에서 409와 중복 경고를 확인했다. 최종 393px 실제 검수 PWA에서 두 원본 루틴을 불러오는 `POST` 한 건이 200을 반환했고, 기간 버전이 18에서 19로 올랐다. 태그가 유지된 신규 사본이 루틴 탭에 표시됐고 경고는 없었다. 검증용 사본을 정리하고 기존 루틴과 배정이 일치하는지 확인했다. 같은 번들의 320·393px 터치와 1280px 포인터에서 카드 여백 선택을 확인했다.

최종 `npm test` 결과는 1,091건 통과, 1건 실패였다. 별도 창을 연 필수 앱 업데이트 회귀는 변경 전 HEAD `e8e6662`에서도 같은 위치에서 실패했고 현재 작업 트리의 단독 재실행에서는 통과했다. WORK 01 집중 회귀, ESLint, TypeScript 및 프로덕션 빌드는 통과했다.

**WORK 01 주간 일정 추가 수정.** 공통 `WeekDateGrid`에서 세로 보기의 기본 요일색을 복원하고 가로 미선택 색과 직전 선택 요일의 회색을 적용한다. 기본 상태의 오늘과 이후 선택한 요일은 모드 강조색을 적용하며, 오늘의 회색 테두리와 선택 표시를 각각 유지한다. `DeloadPeriodPane`은 홈의 권장·연장 날짜 목록을 `RoutineCards`에도 넘긴다. 루틴 배정과 선택은 실제 날짜를 사용한다. 격리 393px Chromium에서 12월~1월을 넘는 연장을 확인했다. 기존 V73 볼륨으로 PC 4175·LAN HTTPS 4176의 번들을 갱신했다. 실제 검수 계정의 393px Chromium에서 세 화면의 12.11~12.17 범위와 날짜 선택을 확인했다. iPhone 실기기 검수는 남아 있다.

**WORK 01 일정 편집 통합과 연장 일정.** 일반과 디로딩은 `ScheduleEditor`의 공통 하위 페이지 헤더와 요일 행을 사용한다. 프리셋 선택은 일반에 표시한다. 디로딩은 `deloadScheduleDates`로 홈·루틴 탭·편집의 권장 7일과 연장 3일을 맞춘다. 열어 둔 편집에서 날짜 구간이 바뀌면 기존 날짜와 미저장 입력을 지키며 저장을 잠그고, 다시 들어가면 새 범위를 연다. 홈·루틴의 가로 일정은 공통 빈 요소로 7열을 유지한다. PC 4175·LAN HTTPS 4176은 최신 앱과 별도 정적 Preview를 제공한다. 실제 검수 계정의 일반 편집과 320·393px Chromium의 연장 Preview를 확인했다. [공통 검수 실행과 조작](../../scripts/review/COMMON-REVIEW.md#계정-등급-ui-미리보기) · [기간 API](../../../overload-server/docs/api/deload-periods.md#디로딩-루틴과-일정-관리--g5-2)

전체 PWA 회귀 1,092건, ESLint, TypeScript 및 프로덕션 빌드가 통과했다. 공통 검수 DB의 실제 계정은 현재 일반 모드이며, 디로딩 연장 화면은 Preview에서 검증했다. iPhone 실기기 검수는 남아 있다.

[PHASE 1 최종 상태](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-최종-상태)는 현재 전용 검수 V67·카탈로그 6판, 내부·공개 계정의 검증 범위와 남은 실기기 항목을 기록합니다. 아래 이전 공통 검수와 격리 결과는 해당 시점의 기록입니다.

PHASE 1-09-C에서 공개 세션의 서버 발급 기기 식별자로 운동 편집 권한을 구분한다. 실제 검수 PWA에서 동일 로그인 세션의 이어가기와 다른 로그인 세션의 안내, 기록 및 설정 조회를 확인했다. 삭제·신원 관리·기기 관련 호출과 영상 요청은 공개 UI에서 제외한다. [공개 화면 정책](../product/ui-ux.md) · [적용·운영](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-09-c-공개-체험-계정)

PHASE 1-04 Windows 개인 개발에서는 전용 DB의 Backend `127.0.0.1:18184`를 가리키도록 `OVERLOAD_DEV_API_TARGET`을 지정하고 PWA를 `127.0.0.1:15184`에서 실행한다. 격리 Chromium에서 인증된 설정 카탈로그, 스텝밀의 별칭 검색과 상세·계단 아이콘을 확인했다. 로컬 설정·실측 결과는 [카탈로그 전용 개발 DB](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-04-카탈로그-전용-개발-db)를 따른다.

PHASE 1-03-A에서 계단 오르기·스텝밀이 걷기 검색과 설정 카탈로그에 연결됐다. 공통 STAIRS 설정은 기존 목표 시간과 심박수 필드, 실제 활동 시간과 평균 심박수 입력·정정을 사용한다. 선택·카탈로그·유산소 요약은 서버 기록 유형으로 계단 아이콘을 표시한다. [아이콘](../product/assets/exercise-icons/README.md) · [판본과 검증](../../../overload-server/docs/engineering/standard-exercise-handoff.md#catalog-source-phase-1-03-a)

PHASE 1-03-B-02에서 카탈로그·루틴·세션·성장의 부하 의미를 소비한다. 세션 종목별 의미는 IndexedDB의 로컬 세션에 보관하여 오프라인 복원과 기기 인계에 사용하고, 기존 SNAPSHOT·FINISH 본문에는 포함하지 않는다. 진행 권고와 성장 표현은 표준 운동의 부하 의미를 확인하며 종료 검토는 서버가 봉인한 권고값을 사용한다. [제품 정책](../product/Overload_UI_Decision_Log_v0.9.md#assisted-weight-policy) · [검증 및 적용 상태](../../../overload-server/docs/engineering/standard-exercise-handoff.md#catalog-source-phase-1-03-b-02)

**2026-12-06 소스 대조.** PWA `6d15ad2`와 Backend `1f2265d`의 일반 운동·계정 기능을 현행 진입점에서 확인했습니다. 아래의 코드와 회귀 검사는 소스 근거입니다. 아래쪽 날짜별 승인, 자동 검사, 격리 DB, 실제 공통 검수 및 실기기 검증은 각 기록의 리비전과 실행 범위에서 읽습니다.

| 영역 | 현행 구현과 코드 근거 |
|---|---|
| 루틴 생성·수정 및 장비 | 표준 웨이트·유산소, 장비 조합, 목표·순서·삭제/복원을 지원합니다. 저장 전 원래 조합을 선택하면 기존 배치를 유지하며 다른 조합을 저장하면 NEW 배치를 사용합니다. 정확한 조합의 최근 수행·메모를 준비하고 같은 카드에서 함께 갱신합니다. [루틴 폼](../../src/features/workout-online/RoutineForm.tsx) · [루틴 API](../../../overload-server/docs/api/routine-management.md) · [루틴 UI 검사](../../tests/routine-ui.test.mjs) |
| 루틴 관리·주간 일정 | 목록 정렬과 프리셋별 배정, 활성화·순환을 지원합니다. 현재 계획과 과거 적용 근거의 소비는 구분합니다. 홈은 루틴 요약과 선택일 상세를 따로 읽고 START에서 최종 조건을 확인합니다. [프리셋 UI](../../src/features/workout-online/PresetControls.tsx) · [일정 API](../../../overload-server/docs/api/weekly-schedule.md) · [프리셋 검사](../../tests/preset-review.test.mjs) |
| 루틴 가져오기·내보내기 | 설정에서 선택 루틴을 JSON으로 내보내고 파일을 미리 본 뒤 신규 루틴으로 가져옵니다. 계정이 서명으로 확인된 파일의 메모만 기존 메모를 덮어쓰지 않는 조건으로 복원합니다. 같은 가져오기 시도의 재확인과 다운로드·공유의 상태를 구분합니다. [V60 파일 계약](../../../overload-server/docs/api/routine-management.md#n03a-routine-file) · [구현](../../src/features/settings/RoutineFileSettings.tsx) · [파일 검사](../../tests/routine-file.test.mjs) |
| 운동 시작·진행·현재 세션 편집 | 홈에서 START 또는 기존 ACTIVE 복귀·기기 인계로 연결합니다. 로컬 세트·실측 입력, 종목 및 장비의 오늘만 변경, 확정 수행과 휴식 상태를 유지합니다. 최초 계획과 실제 적용 계획을 구분하고 대체 슬롯의 완료 인정과 공식 중량 평가 제외는 서버 근거를 사용합니다. [진행 화면](../../src/features/workout-local/LocalWorkoutScreen.tsx) · [세션 계약](../../../overload-server/docs/api/workout-sessions.md) · [초기 입력 검사](../../tests/recent-workout-input.test.mjs) |
| 운동 저장·종료 기록 수정 | FINISH는 최종 스냅샷을 전송합니다. 종료 요약의 승인 보류, 종료 기록의 사후 일괄 정정·삭제·변경 이력과 미확정 결과 확인을 지원합니다. 정정은 현재 수행·달성·통계를 반영하며 최초 공식 평가와 승인 사건은 보존합니다. [기록 상세](../../src/features/workout-online/ClosedWorkout.tsx) · [세션 계약](../../../overload-server/docs/api/workout-sessions.md#종료-후-정정삭제) · [종료 검사](../../tests/workout-finish.test.mjs) |
| 온라인 쓰기·오프라인 보호·복원 | 일반 관리와 종료 정정은 온라인 계약을 사용합니다. 이미 시작된 운동은 계정·세대·세션·편집권에 맞는 IndexedDB로 복원하고 Snapshot·FINISH를 고정해 응답 유실과 재연결을 처리합니다. 인계와 24시간 자동 종료는 서버에 확정된 기록을 기준으로 합니다. 종료 기록의 누락 수행을 선택 복구하던 경로는 폐기됐습니다. [로컬 보호](#12-진행-운동의-로컬-보호-및-복원) · [오프라인 검사](../../tests/pwa-offline.test.mjs) · [동기화 검사](../../tests/workout-sync.test.mjs) |
| 이력·통계·성장 | 월·최근 기간과 전체 이력의 식별자 검색, 독립 커서, 서버 Overview와 선택 대상의 실제 일별 추이·독립 분류·선택 프리셋 계획을 사용합니다. 승인 성장 후보는 공식 승인 사건이 있는 표준 종목을 선택하고 배치 전반의 공식 사건을 표시합니다. [통계](../../../overload-server/docs/api/statistics.md) · [성장](../../../overload-server/docs/api/approved-weight-growth.md) · [이력 검사](../../tests/fixtures/verify-c03-record-search.mjs) · [성장 검사](../../tests/growth.test.mjs) |
| 설정·휴식·알림 | V58 가변 휴식 구간과 계정 알림은 계정 API에 저장합니다. 자동 휴식은 완료 세트 당시 계획의 목표 반복 상한으로 구간을 고릅니다. 시각·오디오 예약과 휴식 테스트 모드, 편의 기능(운동 자동 시작·운동 중 중량 안내·유산소 거리 자동 추정) 선택은 해당 브라우저 범위를 따릅니다. [설정 API](../../../overload-server/docs/api/workout-online-write.md) · [가변 휴식 검사](../../tests/fixtures/verify-l02-rest.mjs) · [오디오 검사](../../tests/rest-audio.test.mjs) |
| 카탈로그·시연 | 공개 열람과 신규 선택의 적격성을 구분하며 신규 장비 선택은 활성 제조사를 사용합니다. UUID별 MP4 조회는 정확 일치·동일 PPL 대체와 실제 시연 운동명을 받아 기존 정사각형 영역에서 표시합니다. 전용 내부 계정은 기존 이메일 OTP 화면을 사용합니다. [시연 API](../../../overload-server/docs/api/standard-exercise-catalog.md#standard-exercise-demo-by-id) · [카탈로그 검사](../../tests/catalog-detail.test.mjs) · [전용 환경 검증](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-05-local-account) |
| 인증·계정·기기 | 이메일 OTP·Google OAuth, Google 연결·해제, 로그인 이메일 증명, 로그인 기기 조회와 원격 종료가 연결됐습니다. 현재 기기가 종료 대상이면 미전송 운동 보호를 확인합니다. [인증 연동](authentication.md) · [계정 검사](../../tests/account.test.mjs) |
| 전체 운동 데이터 초기화·회원 탈퇴 | 각 상세에서 선택적으로 루틴을 내보낼 수 있고 현재 세션의 로그인 이메일 증명 뒤 최종 확인합니다. 초기화는 계정·로그인과 세션을 유지하며 운동 세대를 바꿉니다. 탈퇴는 계정·신원·세션을 삭제하고 브라우저에서 해당 계정 접근과 저장 데이터를 정리합니다. [초기화](#n04b-workout-reset-handoff) · [탈퇴](#n05b-account-withdrawal-handoff) · [설정 화면 검사](../../tests/settings-reload.test.mjs) · [탈퇴 검사](../../tests/account-withdrawal.test.mjs) |
| PC·모바일·PWA | 공통 검수의 현행 문서 기준은 4175 HTTP·신뢰 CA의 4176 HTTPS, PostgreSQL 18.7 및 Flyway V87입니다. 정적 앱 셸, 설치 안내, 설정 앱 재로드 및 활성 탭 재조회 경계를 적용합니다. 기존 데스크톱·모바일 Chromium 기록과 최신 iPhone Safari·설치형 PWA 및 장기 실사용 확인은 각각의 실행 근거로 판단합니다. [검수 환경](../../../overload-server/docs/engineering/test-environment.md#공통-4175) · [PWA 규칙](#11-pwa-개발-규칙) |

**현행 범위.** 혼재 세션의 공통 파싱·로컬 저장·복원·동기화, 분석 설정·자격, 편성 미리보기·기간 시작, 임시 계획 관리, 운동 진입·종료, 기간 완료·취소·자동 종료·일반 복귀와 기간별 기록·통계가 연결돼 있습니다. [G6 연동](backend-ui-v0.9.md#g6-실제-연동-선행조건)

**2026-12-08 · PHASE 2-02.** PWA `44d6643`와 서버 `68161fd2` 소스를 기준으로 [v1.8](../product/Overload_Deloading_Design_Specification_v1.8.md)과 [후속 개발 계획](../../../overload-server/docs/plans/phase-2-deloading.md)을 갱신했다. G6는 혼재 응답·로컬 보호를 먼저 연결한 뒤 홈·설정·기간·운동·이력 순으로 진행한다. 이번 검증은 문서 diff·링크·정책 일관성에 한정했으며 PC·iPhone 실행 검증은 2-05 범위다.

**2026-12-08 · PHASE 2-04-A.** PWA `ab4de812`와 서버 `d538468`을 기준으로 디로딩 소속을 공통 세션 및 IndexedDB DB3/schema2, 고정 요청·ACK와 기존 편집권·세대 보호에 연결했다. [집중 검증과 후속 연동 조건](../../../overload-server/docs/plans/phase-2-deloading.md#2-04-a-프런트엔드-인수인계)

**2026-12-08 · PHASE 2-04-B.** PWA `03483a37`와 서버 `60cd96aa`를 기준으로 홈 헤더·분석 설정·시작 자격·서버 편성 미리보기·기간 시작·임시 계획 관리를 연결했다. 루틴 편집 폼과 종목·장비·수치 입력, 공통 버튼·확인창·화면 준비를 재사용했다. 일반 보기의 원본 루틴·일정은 조회 전용이며, 기간 시작 전에 기기의 미전송 기록과 고정 요청을 확인한다. [검증과 04-C 인수인계](../../../overload-server/docs/plans/phase-2-deloading.md#2-04-b-프런트엔드-인수인계)

**2026-12-08 · PHASE 2-04-C.** PWA `12531e17`와 서버 `83c07d85`를 기준으로 디로딩 운동 START·이어하기를 공통 세션·수행·완료 요약에 연결했다. 디로딩 상세에서 직접 완료와 무수행 취소를 제공하며, 8일차 이후 안내는 계정·세대·기간별로 현재 브라우저에 표시 여부를 보관한다. 일반 복귀와 분석은 서버의 최신 응답을 사용한다. 기록과 운동량 추이는 기간 소속 이력 및 기존 집계를 사용한다. [검증 및 2-05 인수인계](../../../overload-server/docs/plans/phase-2-deloading.md#2-04-c-프런트엔드-인수인계)

**2026-12-08 · PHASE 2-05.** 일반 보기의 기록 종목 후보 조회에 `sessionScope=GENERAL`을 사용한다. 권장 기간 경과 안내는 V68의 계정·세대·기간 단위 응답으로 표시한다. 상세 진입과 공통 운동 조회가 겹쳐도 적용 범위가 일치하는 서버 자격을 유지하며, 시작은 다시 검증한다. [검수 결과](../../../overload-server/docs/plans/phase-2-deloading.md#2-05-검수-결과)

**2026-12-08 · PHASE 2-06-A.** 홈은 `HomeView`의 오늘 카드·시작/이어하기·주간 날짜·최근 기록을, 루틴은 `RoutineCards`·`RoutineDetail`·`RoutineForm`을 사용한다. 기록은 공통 요약·분석 메뉴·`RecordFeed`·`RecordSearch`에 기간 세션을 전달한다. 디로딩 기간 요약에는 해당 기간의 실제 수행만 표시하며, 전체 운동량과 근육별 통계는 기존 서버 집계 범위를 유지한다. 설정의 디로딩 항목은 홈 상세와 같은 분석 카드·서버 조작을 사용한다. [공통 UI 적용 원칙](#deload-shared-ui) · [검수 및 남은 범위](../../../overload-server/docs/plans/phase-2-deloading.md#2-06-a-공통-ui-정합화)

**2026-12-09 · 시작 전 디로딩 상세 PWA 구현·검수본 반영.** PWA HEAD `7bbcae8`의 변경 작업 트리에 승인 시안을 적용했다. 세 카드와 계획 진입 버튼을 배치하고 이 상세에서만 하단 탭을 숨긴다. 표시용 누적과 시작 자격은 각각 기존 분석·기간 API 응답을 사용한다. 설정 저장으로 시간대가 처음 확인되면 자격 조회를 갱신한다. TypeScript·프로덕션 빌드, 소스 ESLint, 관련 자동 테스트 43건과 320·375·393·430·1280px Chromium 회귀 검사가 통과했다. 브라우저 검사는 합성 API 응답을 사용했다. 재개한 전용 검수 환경의 PC 15184·iPhone HTTPS 4176에서 최신 HTML·JS·CSS·서비스 워커의 SHA-256 일치와 Spring Health `UP`을 확인했다. 실제 계정의 화면 조작과 iPhone Safari 실기기 검수 및 사용자 최종 화면 검토가 남아 있다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [격리 브라우저 검사](../../tests/settings-reload.test.mjs)

**2026-12-09 · 시작 전 상세 최종 피드백.** 같은 HEAD의 작업 트리에 헤더 구분선 제거, 블루 게이지와 `누적/목표주` 표시, 권장·최대 기간 정보 영역과 두 안내 행, 서버 사유에 따른 시작 자격 안내를 반영했다. 이전 완료 이력이 없는 경우와 이전 완료 이후 운동 조건을 충족한 경우는 같은 `afterPreviousCompletion=true` 응답을 받으므로 두 경우 모두 중립 아이콘과 적용 범위를 표시한다. TypeScript·빌드 및 ESLint, 관련 자동 테스트 43건, 320·375·393·430·1280px 격리 Chromium 검사 1건을 통과했다. 전용 PC 15184와 LAN HTTPS 4176의 HTML·JS·CSS·서비스 워커가 최종 빌드와 일치하고 Spring Health가 `UP`이다. 실제 계정의 조작과 iPhone Safari 실기기 검수는 사용자 검토 범위다. [화면 규격](../product/ui-ux.md#311-디로딩--확정-화면-흐름)

**2026-12-09 · 시작 전 상세 추가 피드백.** 같은 HEAD의 작업 트리에서 홈 게이지의 구간색을 상세 게이지와 `누적 / 목표주`의 누적 숫자에 적용했다. 시작 자격 태그와 체크·정보 아이콘은 상태별 토큰과 행 중앙 정렬을 적용한다. TypeScript·빌드, 변경 범위 ESLint, 관련 자동 테스트 22건, Chromium의 네 가지 색상 구간 비교와 320·375·393·430·1280px 회귀 검사를 통과했다. PC 15184·LAN HTTPS 4176에서 새 HTML·JS·CSS·서비스 워커 일치와 Spring Health `UP`을 확인했다. iPhone Safari 실기기 화면은 사용자 검토 범위다.

**2026-12-09 · 디로딩 방식 선택 재설계.** PWA HEAD `c084623`의 변경 작업 트리에 두 자리 순번의 주간 일정 목록과 운동 방식·분할·요일 선택 계층을 적용했다. 편성 가능 여부와 사유에 기존 옵션 API를 사용한다. 상체·하체는 화면에서 선택할 수 있으며 미리보기 요청을 차단한다. TypeScript·ESLint·프로덕션 빌드, 관련 PWA 테스트 22건, Chromium 회귀 1건, 서버 편성 테스트 17건, 일회용 PostgreSQL의 다중 원본 일정 통합 테스트 1건을 통과했다. 실제 검수 계정의 단일 일정에서는 기존 요일 유지, PPL·전면/후면·두 균등 분할과 휴식 미리보기, 요일 부족·상체/하체 차단을 확인했다. 실제 Chromium 320·375·393·430·1280px에서 가로 넘침이 없었다. PC 15184·LAN HTTPS 4176에서 빌드 파일 일치와 Spring Health `UP`을 확인했다. 다중 일정과 서버가 거절한 PPL·전면/후면의 화면 조작, iPhone Safari 실기기 확인은 남아 있다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름)

**2026-12-09 · 방식 선택 공통 UI 보완.** 같은 HEAD의 작업 트리에서 일정 선택에 공통 드롭다운과 실제 배정 요일·루틴 이름을 사용하고, 아코디언 안의 분할 선택에 공통 토글을 적용했다. 공유 날짜 그리드의 요일 대체 체크를 복원하고 편성 불가를 공통 인라인 안내로 표시한다. TypeScript·ESLint·빌드와 관련 PWA 테스트 22건을 통과했다. 격리 Chromium에서는 두 일정의 전환과 응답 대기, 분할 토글, 날짜 확인 및 개수 제한, 전면·후면 불가와 상체·하체 미지원, 미리보기 차단·재활성화, 320·393·1280px 가로 폭을 확인했다. PC 15184·LAN HTTPS 4176의 HTML·JS·CSS·서비스 워커가 최신 빌드와 일치하고 Spring Health는 `UP`이다. 이 보완의 다중 일정 조작은 격리 응답으로 확인했으며 iPhone Safari 실기기 조작은 검수 범위다.

**2026-12-11 · 디로딩 루틴 관리.** `DeloadPeriodPane`은 활성 기간 응답의 `routines`와 날짜별 `plans`를 분리한다. 공통 목록·상세·폼에서 생성·불러오기·편집·보관·삭제를 연결하고, `ScheduleEditor`는 실제 기간의 날짜와 보호된 슬롯을 받아 루틴 배정과 휴식을 한 번에 저장한다. `HomeView`의 당일 선택은 한 날짜만 같은 일정 API로 변경한다. 방식 옵션의 `availableDates`와 `available`은 서버에서 온다. 일반 보기와 미전송·진행 세션 보호는 기존 경로에 둔다. [기간 API](../../../overload-server/docs/api/deload-periods.md) · [격리 UI fixture](../../tests/fixtures/review/deload-review.ts)

디로딩 단위 7건, 모의 API를 연결한 Chromium 앱 회귀 2건, 독립 Preview와 D-02 홈 2건을 확인했다. 테스트한 브라우저 폭은 320·393·1280 CSS px다. 격리 LAN Preview에서는 실제 API와 브라우저 영속 저장소를 사용하지 않는다. iPhone Safari와 설치형 PWA 실기기 조작은 미검증이다.

Windows 검수 PC 4175·15184와 LAN HTTPS 4176에 같은 최신 앱을 적용했다. 세 주소에서 동일 JavaScript 번들과 서비스 워커 응답, V71 전용 DB에 연결된 Spring Health `UP`을 확인했다. 4173은 독립 모의 Preview다.

완료 당일에는 기본으로 휴식 카드를 표시하고, 사용자가 당일 루틴을 고르면 해당 계획과 일반 START를 표시한다. 수동 복귀 전 완료 상세는 Mint Sage이며, 상세에서 복귀가 확정되면 Dusty Blue의 디로딩 시작 상세를 표시하고 시작 자격을 다시 조회한다. 완료 당일에 새 디로딩을 시작할 수 없는 조건은 상세의 자격 카드에서 안내하고 시작 계획 버튼을 비활성화한다. 오프라인 재개 허용 저장 경고는 해당 편집 세션에만 표시한다. 일반 주간 일정은 수동 복귀한 기간 전체를 휴식으로 받는다.

**2026-12-10 · DELOAD-05 진행·완료 당일.** 루트 탭은 일반·디로딩·완료 당일에 같은 하단 탭을 제공하고 상세에서는 숨긴다. 진행 현황과 관리 카드에서 공통 운동 구간 게이지, 날짜 메트릭, 태그, 메뉴 행과 확인 모달을 쓴다. 재선택은 기존 선택·미리보기 화면과 고정 기간의 옵션·미리보기 계약을 공유한다. 완료 당일 수동 복귀 후에는 서버 확인 상태에 따라 일반 루틴 관리와 START를 열고 홈의 휴식 표시를 유지한다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [기간 API](../../../overload-server/docs/api/deload-periods.md)

DELOAD-05 검증에는 320·393·1280px Chromium의 메인 탭·설정 이동, 1·3·7·8·9·10일차, 방식 재선택·이탈, 완료·취소 모달, 수동 복귀 후 다른 루틴 선택을 포함했다. Spring의 격리 PostgreSQL에서 실제 일반 START·세트 저장·종료, 원본 일정 및 종료 경계 보존과 당일 분석 제외를 확인했다. PC 15184와 LAN HTTPS 4176의 최종 HTML·JS·CSS·서비스 워커 일치 및 Spring Health `UP`을 확인했다. iPhone Safari 실기기 조작 검수는 남아 있다.

**2026-12-10 · DELOAD-05 화면 검수 피드백.** 홈은 고정된 `보기 전환` 버튼과 공통 Chevron, 운동·휴식 날짜 상세의 동일한 표면과 타이포그래피를 사용한다. 공유 미리보기는 루틴 식별값에서 배정 날짜를 파생해 아코디언·날짜 선택을 함께 바꾸며, 이름이 같은 원본 루틴은 배정 날짜로, 자동 분할 루틴은 분할 슬롯으로 식별한다. 일반 보기의 메인 안내와 하위 공통 헤더의 `보기 전용`을 분리하고 차트 강조색을 화면 테마에 연결했다. TypeScript·ESLint·빌드, 관련 PWA 테스트 22건, Chromium 회귀 2건과 기존 두 검수 주소의 최신 파일·Spring Health `UP`을 확인했다. [화면 규격](../product/ui-ux.md#311-디로딩--확정-화면-흐름)

**2026-12-10 · DELOAD-05 2차 화면 검수 피드백.** 진행·완료 당일의 디로딩 전용 흐름은 Mint Sage를 사용하고 일반 보기로 돌아오면 Dusty Blue를 복원한다. 홈의 최근 운동은 공통 소형 Outline과 Chevron, 보기 전환은 공통 상태 원형을 사용한다. 임시 루틴 상세는 공통 `RoutineDetail`의 주간 일정 행에 실제 기간 범위와 배정 요일을 표시한다. 기간 응답에는 별도의 임시 일정명이 없다. 루틴 탭의 `ScheduleEditor`가 기간 내 날짜를 표시하고 1건씩 기존 임시 계획 날짜 API로 이동·맞교환을 저장한다. 경과 날짜와 수행에 연결된 계획은 잠근다. PC 15184와 LAN HTTPS 4176에서 최종 HTML·JS·CSS·서비스 워커 일치 및 Spring Health `UP`을 확인했다. [화면 규격](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [격리 브라우저 검사](../../tests/settings-reload.test.mjs)

백업 디렉터리를 제외한 ESLint, TypeScript·프로덕션 빌드, 관련 테스트 34건과 격리 Chromium 2건을 통과했다. 320·393·1280px의 홈 버튼과 임시 루틴 상세, 테마 전환, 공통 일정 편집에서 이동·맞교환과 잠금, 일반 일정 편집의 확인과 변경 폐기를 점검했다. 별도로 실행한 일반 루틴 종합 브라우저 검사는 90초 제한을 초과했다. 실제 검수 계정의 일정 쓰기와 iPhone Safari 실기기 조작은 검증하지 않았다.

**2026-12-10 · 디로딩 자율 구성.** 방식 카드와 완전 휴식 미리보기 구조를 재사용한다. 서버의 `FREE`, 배정된 계획과 `restDates`로 홈의 미정·휴식·운동을 표시한다. 공통 루틴 폼, 드롭다운, 주간 일정 편집에서 배정·생성과 기존 관리 흐름을 제공한다. 기존 디로딩 흐름과 함께 320·393·1280px 격리 Chromium에서 확인했다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [기간 API](../../../overload-server/docs/api/deload-periods.md)

**2026-12-11 · 디로딩 예외와 복귀 UI.** 홈의 루틴 선택 목록에서 휴식을 첫 행에 표시하고, 디로딩 홈의 당일 휴식은 화면 상태로 적용한다. 임시 계획의 날짜를 바꾸는 확인 조작에는 기존 일정 맞교환 계약을 사용한다. 시작 자격에서 현재 기기의 시간대를 기존 분석 설정 API로 저장하고 ON/OFF를 유지한 뒤 자격을 갱신한다. 미확인 시작의 `다시 확인`은 보관 중인 요청을 사용하고 성공 시 상세로 이동한다. 수동 복귀는 기존 기간 API로 일반 시작·편집을 다시 열며 오늘 카드는 휴식을 유지한다. 격리 공통 Preview에서는 시간대·시작 재확인의 성공과 실패, 자동 완료 및 완료 당일 수동 복귀를 확인할 수 있다. [Preview 진입](#공통-ui-컴포넌트와-독립-preview--2026-11-19)

TypeScript·프로덕션 빌드, 관련 PWA 테스트 93건과 격리 Chromium 2건을 통과했다. 전용 PC 15184와 LAN HTTPS 4176에서 HTML·JS·CSS·서비스 워커 파일이 새 빌드와 일치했고 Flyway V70으로 실행한 Spring Health는 `UP`이었다. 실제 검수 계정으로 일정 저장, iPhone Safari 실기기 조작은 남아 있다.

**2026-12-09 · 디로딩 읽기 전용 탐색.** 당시 검수에서는 진행 중 보기의 하단 탭도 숨겼다. 방식 선택의 상세보기는 선택한 프리셋의 실제 배정 관계로 루틴 목록을 구성하고, 선택한 개별 루틴만 기존 상세 API로 읽는다. 일정 카드와 루틴 카드·상세를 재사용하며 이 경로에는 원본 편집·삭제 동작을 연결하지 않는다. 격리 Chromium에서 두 일정의 전환, 빈 일정, 미배정 루틴 제외, 일반 루틴 편집과 하단 탭 복원, 상체·하체 차단을 확인했다. PC 검수 계정에서 실제 배정 루틴 6개와 개별 상세 GET 200, 읽기 전용 화면과 뒤로가기 후 일정 선택 유지를 확인했다. TypeScript·ESLint·프로덕션 빌드와 관련 PWA 테스트 22건을 통과했다. PC 15184와 LAN HTTPS 4176의 새 빌드 파일과 Spring Health `UP`을 확인했으며, iPhone Safari 실기기 검수는 남아 있다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름)

**2026-12-09 · PHASE 2-06-B.** 디로딩 방식 선택은 공통 카드·버튼·프리셋 드롭다운·날짜 그리드로 서버 옵션을 표시한다. 추천 날짜에서 연속 날짜를 포함해 선택할 수 있다. 날짜별 비교 미리보기는 서버가 편성한 운동일만 표시하며, 웨이트와 유산소의 원본·추천 수치를 두 열에 놓는다. 마지막 버튼은 기존 자격 재검사·토큰·고정 요청을 사용해 시작한다. 진행 상세는 기존 기간과 기간 세션 조회를 공유한다. 임시 루틴의 상세·편집 경로는 계정·세대·기간과 탭별로 보존한다. 진행 중 일반 보기의 기록 탭에도 공통 읽기 전용 안내를 적용하고 완료 당일 수동 복귀 시 해제한다. [UI/UX](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [적용 및 검증](../../../overload-server/docs/plans/phase-2-deloading.md#2-06-b-디로딩-ui-구현-및-통합)

**2026-12-09 · DELOAD-01~04 사용자 피드백.** 시작 전 상세에 소형 분석 토글을 사용한다. 원본 프리셋에 저장 루틴 카드의 표면과 강조를 재사용한다. 횟수·분할은 공통 분할 토글, 날짜는 공통 날짜 그리드의 체크 표시를 사용한다. 좌우 비교의 순번과 운동명은 공통 운동 상세 헤더를 사용한다. 활성 홈은 서버 기간과 공통 Mint Sage 테마를 사용하며 헤더의 누적 표시를 숨긴다. 예약 검수 계정의 서버 표시값과 G4 계약은 유지한다. [최신 UI/UX](../product/ui-ux.md#311-디로딩--확정-화면-흐름)

**2026-12-09 · 디로딩 일정 미리보기 재설계.** PWA `6c3d49a` 기준 작업 트리에 운동일과 완전 휴식의 공통 요약·기간·시작 전 안내·하단 조작을 적용했다. 루틴 블록은 주간 일정 전체 편집의 핸들·포인터/키보드 정렬·이동 효과를 공유한다. 주 2·3일형은 정렬한 날짜 배열을 기존 미리보기 API로 확인한 뒤 새 토큰과 화면을 함께 적용한다. 기존 운동일 유지형은 카드 표시 순서만 바꾼다. 격리 Chromium에서 320·393·1280px 배치, 날짜·태그, 터치·방향키 정렬, 일반 운동과 휴식의 시작 요청을 확인했다. 브라우저는 API 대역을 사용했다. 전용 검수 환경 반영, iPhone 실기기 및 사용자 최종 검토가 남아 있다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [브라우저 검사](../../tests/settings-reload.test.mjs)

**2026-12-09 · 디로딩 미리보기 검수 피드백.** 요약과 예정 기간 헤더, 펼친 루틴 카드의 강조 테두리, 웨이트 화살표, 시작 전 확인을 조정했다. 유산소는 변경된 목표 시간·거리만 기존 지표 표시를 사용해 각 비교 열에 가로로 놓는다. 격리 Chromium에서 320·393·1280px 배치, 유산소 세 표시 분기, 드래그·방향키·복귀·시작 회귀를 확인했다. 공통 PC 4175와 LAN HTTPS 4176에 반영해 두 주소의 Chromium에서 실제 로그인과 일반 운동·완전 휴식 미리보기를 확인했다. iPhone 실기기와 최종 사용자 검수는 별도다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [브라우저 검사](../../tests/settings-reload.test.mjs)

**2026-12-09 · 디로딩 미리보기 최종 보정.** 일반 운동의 예정 기간 영역과 날짜 칸은 투명하게 표시하며, 날짜 범위에는 `~`, 운동일에는 공통 원형 체크를 사용한다. 루틴 카드의 상하 여백과 아이콘 사이를 줄이며 조작 영역은 44px를 유지한다. 웨이트·유산소를 한 목록으로 구성하고 운동 비교에 공통 블루를 적용한다. 목표 거리는 기존 루틴 목표 포맷으로 표시한다. 일반 운동의 루틴 설명과 시작 전 안내 제목을 제거했다. 320·393·1280px 격리 Chromium과 공통 PC 4175·모바일 폭 LAN HTTPS 4176에서 확인했다. 완전 휴식의 393·1280px 캡처는 이전 버전과 일치했고 iPhone 실기기 확인은 별도다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름) · [브라우저 검사](../../tests/settings-reload.test.mjs)

**2026-12-09 · 예정 기간과 날짜 그리드 경계.** 일반 운동의 예정 기간은 공통 카드의 배경·테두리를 사용한다. 카드 안의 일곱 날짜 칸과 그리드에는 별도 배경이나 테두리를 표시하지 않는다. 320·393·1280px 격리 Chromium에서 두 표면을 각각 확인했다. [화면 흐름](../product/ui-ux.md#311-디로딩--확정-화면-흐름)

**2026-12-09 · 디로딩 계획의 브라우저 뒤로가기.** 방식 선택과 일정 미리보기를 각각 방문 기록에 연결한다. 상단 버튼과 브라우저 뒤로가는 동일한 부모 화면으로 이동한다. 격리 Chromium에서 선택 복원, 늦은 조회 취소, 재정렬과 시작 요청 중 이탈 보호를 확인했다. 공통 PC 4175·LAN HTTPS 4176에 반영했고, 모바일 폭 HTTPS Chromium에서 실제 검토 로그인 후 미리보기부터 홈까지 브라우저 이동을 확인했다. iPhone 실기기 제스처는 별도 확인 대상이다. [화면 전환 규칙](screen-transitions.md#첫-화면을-표시하는-순서) · [브라우저 검사](../../tests/settings-reload.test.mjs)

**이전 검증 기준.** 2026-12-02 CD 통합 안정화는 FRONT `e1a26cb`·BACKEND `81e3237`, 공통 4175 V55를 확인했습니다. 전체 688건, 실행기 집중 9건, lint·TypeScript·빌드와 격리 V55 Chrome 세 모드는 당시 3C-Final 결과입니다. [실행 결과](../../../overload-server/docs/engineering/test-environment.md#확인한-이전-실행-결과)

<a id="i01-cardio-display-status"></a>

**I-01 / F-29·F-35·F-36 유산소 정보 표현 · 2026-12-04**

- F-29는 종료 요약과 기록 상세의 `CardioRecordDetails`에서 라벨·수치 묶음을 전체 폭에 배치한다. 웨이트 기록의 글자 규격과 행간을 사용하고 공간에 따라 항목 단위로 줄을 바꾼다. 정정과 삭제 예정 강조를 적용한다.
- F-35는 `Activity.module.css`의 누적 두 열에서 아이콘·라벨 묶음과 수치를 가운데 정렬한다. F-36은 `CardioFocus`에 `적용 계획`의 글자와 간격을 공유하는 2열을 배치한다. 홀수 항목은 왼쪽 반 폭을 사용하고, 기존 경계선 규칙과 정정 시간의 `(수정됨)` 태그를 적용한다.
- `cardioRecordMetrics`가 지원 항목 선별, 포맷·단위 및 정정 상태를 공유한다. 진행 중 완료·종료 요약·기록 상세는 거리 출처 안내를 생략한다. 출처 데이터, 정정 입력·이력, 시간 계산, 저장·종료 계약과 통계 집계는 기존 동작을 적용한다. [I-01 결정](../product/Overload_UI_Decision_Log_v0.9.md#i01-cardio-display-decision) · [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-selection-dialog-visual)
- 320·393·430 CSS px 격리 Chromium에서 세 읽기 화면·8개 표본의 72개 조합과 정정·원복을 확인했다. 합성 데이터 전후 캡처 48장과 실측은 `logs/i01/`에 저장했다. 표시 수치·정정 색상, 미입력과 0, 긴 값 줄바꿈, 구분선과 홀수 행, 누적 각 열의 중앙 및 카드 치수·하단 유형별 값의 일치를 확인했다. [집중 Chromium 검사](../../tests/fixtures/check-cardio-record.mjs)
- 집중 Node 검사 65건, G-01 Chromium 검사 26건, 운동 피드백 Chromium 검사 16건, TypeScript·ESLint·프로덕션 빌드와 `git diff --check`가 통과했다. 공통 4175의 Spring 헬스는 응답하지 않았다. iPhone Safari·설치형 PWA에서 실제 계정의 줄바꿈·열 정렬·태그와 화면 전환을 확인하는 실기기 검수가 남아 있다.

<a id="p02a-read-stability"></a>

**P-02A / F-55 조회·검색·화면 전환 안정성 · 2026-12-05.** [기존 G-01 결정](../product/Overload_UI_Decision_Log_v0.9.md#g01-screen-stability-decision)을 적용했다.

- F-55는 설정과 하단 탭의 요청 잠금, 검색 후보, 루틴 상세 진입, 기기 조작에 기존 버튼의 일시 잠금 표시를 사용한다. 실제 비활성 조건과 네이티브 실행 차단을 유지한다. 내 계정은 검증된 상세가 준비되면 열고, 로그인된 기기는 조회한 동일 세션의 목록을 재사용하면서 현재 기기를 다시 검증한다. 실패 또는 인증 변경 시 기존 권한 경계를 적용한다.
- 전체 운동 이력은 요청한 월의 응답과 날짜를 함께 적용한다. 새 조회 전에는 이전 월을 유지하며 최초 로딩 틀에는 모의 날짜나 기록 수치를 넣지 않는다. 홈의 임시 루틴은 목록 버전과 맞는 상세가 준비된 뒤 운동 시작 조작과 함께 바뀐다. 연속 선택과 화면 이동은 기존 조회 취소 경계를 따른다.
- 운동량 추이는 선택 이름·합계·그래프를 묶어서 표시한다. 운동량 추이와 성장 추적의 부위 태그는 후보 조회가 끝날 때 결과와 함께 확정하고, 보류 중 후보는 표시를 유지한 채 조작을 잠근다. 루틴 상세는 필요한 루틴·메모와 최초 배치에 쓰는 일정·유산소 분류가 준비되면 목록에서 전환한다. 정상적인 메모 없음과 실패를 구분하고 유효한 메모 캐시를 재사용한다.
- 공통 V62의 393px Chromium에서 기본 응답과 420ms 응답 보류를 적용해 표시 프레임을 확인했다. 터치·키보드 중복 실행 차단, 이력의 연속 월 선택과 늦은 응답, 실패·실제 빈 월, 홈 카드와 시작 버튼, 추이와 성장 후보, 기기 재진입, 루틴 상세의 최초 공개와 캐시 복귀를 확인했다. 집중 Node 검사 182건, 기존 루틴·G-01 Chromium 검사 80건, TypeScript·ESLint·프로덕션 빌드와 diff 검사가 통과했다. 기존 공통 Spring과 V62 데이터를 재사용하고 FRONT 정적 파일만 교체했다. 4175·4176의 HTML·JS·CSS·서비스 워커와 Health를 확인했다. 공통 검수 계정의 OTP 로그인으로 인증 세션을 만들었으며 운동·계정 데이터 쓰기는 0건이었다. Safari·설치형 PWA는 실기기 검수 범위다.

<a id="f59-tab-publication"></a>

**R-01 / F-59 하단 탭 전환 · 2026-12-05.** 이전에는 하단 탭 선택이 History와 표시 탭을 먼저 바꾸고, 그 뒤에 목적지의 읽기를 활성화했다. 유효한 캐시가 있으면 중간 상태가 짧거나 생략됐다. P-02A의 대기 후 공개는 루틴 상세, 기록 하위 화면과 내 계정 등에 적용됐으며 하단 탭의 첫 진입은 기존 순서를 따랐다. 변경 전 공통 393px Chromium에서는 기록 루트가 빈 요약과 임시 카드, 확정 요약, 확정 최근 목록 순서로 표시됐고 설정의 계정 요약도 화면을 연 뒤 채워졌다.

- 하단 탭 전환은 현재 화면·선택·스크롤을 유지한 채 선택한 탭의 기존 조회를 활성화한다. 루틴 목록은 목록·일정·보호 상태, 기록은 주간 Overview와 최근 7일 목록, 설정은 계정 요약을 확인한다. 홈은 일정·보호 상태, 표시할 오늘 루틴 상세와 주간·최근 운동, 헤더 표시값이 준비되면 공개한다. 최근 요청의 결과와 이탈 보호를 확인한 뒤 History를 갱신한다. 조회 실패가 확정되면 각 루트의 기존 오류·재시도를 사용한다. 화면 내 재조회와 상세 전환, 인증·세대 경계, PWA 시작 절차는 기존 경로를 따른다. 홈에서 표시 중인 루틴의 버전이 바뀌면 새 상세·주간 정보가 준비되기까지 직전 카드와 조작 위치를 유지한다. [탭 조작](../product/ui-ux.md#공통-하단-내비게이션) · [집중 Chromium 검사](../../tests/workout-tab-refresh.test.mjs)
- 공통 V62 HTTP의 393px 모바일 Chromium에서 기본 응답, 캐시 없는 기록·설정, 재진입·재조회, 홈·루틴·기록 무효화, 연속 선택, 설정 503과 계정 화면에서 홈 복귀를 실제 터치로 계측했다. 각 전환에서 기존 본문에 준비된 목적지 본문이 이어졌고 탭 선택과 본문이 일치했다. 대기 버튼의 불투명도는 그대로였다. Node·Chromium 집중 검사 208건에서 미저장 휴식 설정 이탈 확인, 계정 무효화 후 늦은 응답 차단, 기존 앱 시작·재조회 회귀를 확인했다.
- HTTP 4175·HTTPS 4176의 HTML·JS·CSS·서비스 워커가 최신 FRONT 빌드와 일치했고 기존 CA로 HTTPS 인증서와 Spring Health `UP`을 확인했다. 기존 V62와 검수 데이터를 사용했으며 운동 쓰기 0건이었다. iPhone Safari와 설치형 PWA는 실기기 검수 범위다.

<a id="r02-candidate-publication"></a>

**R-02 / F-60·F-61 기록 기반 운동 검색 · 2026-12-05.** 두 후보 API는 본인·현재 세대의 적격 종목을 서버에서 골라 태그·검색어로 필터링하고 정렬된 페이지를 반환한다. 운동량 추이는 선택 기간의 유효 종료·자동 종료 기록과 유효 웨이트 세트를 종목별로 묶어 20건씩 커서로 조회한다. `전체` 범위의 분류·근육 선택지는 기존 분류 및 Overview에서 가져오며 후보의 자격은 서버에서 결정한다. 성장 추적은 기간 내 공식 승인 사건을 표준 종목으로 묶어 50건씩 offset으로 조회하고, 선택 뒤 승인 사건 상세를 별도로 읽는다. 당시 이름은 서버가 검색 조건에 포함한다. 이번 변경은 기존 서버 API와 페이지 계약을 사용하는 FRONT에 적용했다. [수행 검색](../../../overload-server/docs/api/statistics.md#수행-후보일별-추이선택-프리셋-계획) · [성장 API](../../../overload-server/docs/api/approved-weight-growth.md)

- P-02A는 직전 목록의 행을 유지했지만 대기 표시 조건도 행의 존재 여부로 판단했다. 기존 공통 393px에서 두 검색 모두 최초 공개와 `팔 0건 → 등`, 검색어 없음 결과에서 X로 지울 때 스켈레톤을 관찰했다. 후보 응답의 정상 전송 시간은 이 표본에서 16~38ms였고, 별도로 응답을 420ms 보류해 순서를 확인했다.
- 두 검색은 요청 조건과 성공한 페이지를 구별한다. 확인된 0건도 확정 페이지이며, 대기 중에는 같은 계정·세대·기간의 직전 후보와 태그를 유지한다. 입력과 포커스는 기존 조작을 따르고 대기 중 이전 후보 선택만 잠근다. 완료 시 태그와 목록을 같은 페이지 상태로 반영한다. 같은 조건과 데이터 revision의 페이지를 재사용하고 성장 검색은 조회 시간대의 날짜도 확인한다. 태그·검색어가 달라지면 서버의 첫 페이지를 조회하며, 더 보기는 해당 조건의 서버 커서·offset을 사용한다.
- 공통 HTTP 393px Chromium에서 최초·재진입·태그·검색어/X·연속 선택·늦은 응답·503의 16개 구간을 계측했다. 기준 변경·첫 열기는 각각 후보 GET 1건이며 캐시 재진입은 1건에서 0건으로 줄었다. 수정본에서 검색 스켈레톤을 관찰하지 않았다. 격리 V62에서 실제 운동 종료·공식 승인·기록 삭제 후 두 화면의 자격 차이를 확인했다. 집중 Node 검사 43건과 Chromium 검사 29건을 통과했다. [화면 조작](../product/ui-ux.md#record-candidate-publication) · [프레임 검사](../../tests/fixtures/record-candidate-stability.mjs)
- 공통 4175 HTTP·4176 HTTPS는 같은 V62 Spring과 검수 데이터를 사용했다. 두 주소에서 HTML·JS·CSS·서비스 워커의 최신 빌드 일치와 Spring Health `UP`을 확인했다. 공통 운동·루틴·설정·계정 데이터 쓰기 0건이었다. iPhone Safari와 설치형 PWA의 터치·키보드·초점은 실기기 확인 범위다.

<a id="f62-device-ui"></a>

**R-03 / F-62 로그인된 기기 관리 UI · 2026-12-05.** 진입 메뉴의 제목은 `quiet`의 보조색을 상속했고 공통 캡슐 버튼의 가운데 정렬과 좌우 16px 패딩이 적용됐다. 메뉴에서 기본 제목색과 좌측 정렬을 지정하고 계정 카드의 12px 패딩과 36×36px 아이콘 영역을 공유한다. 기기 화면의 하단 네 간격은 기존 마지막 카드 간격인 12px을 사용한다. 마지막 안내의 두 번째 문장은 같은 텍스트 영역의 새 줄에서 시작한다. [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#12-로그인된-기기-관리--2026-11-18) · [화면 조작](../product/ui-ux.md#로그인된-기기-관리)

- 합성 계정의 393px Chromium에서 메뉴의 글꼴·굵기·색·좌측 위치, 터치 영역과 카드 외곽을 전후 비교했다. 기기 응답 보류 중 메뉴 불투명도는 1이며 연속 터치로 발생한 조회는 한 건이다. 재진입에서 목록을 유지하며 현재 기기를 다시 확인했다. 393px·320px에서 하단 네 간격은 12px이고 두 번째 문장의 시작 위치는 첫 문장의 왼쪽과 일치했다. 두 일괄 버튼의 높이 48px과 색상·테두리·아이콘·글꼴을 대조했다.
- 공통 V62의 HTTP 4175와 HTTPS 4176에서 최신 FRONT의 HTML·JS·CSS·서비스 워커와 Spring Health `UP`을 확인했다. 공통 계정의 화면 검사는 합성 계정으로 대체했고, 공통 환경에는 정적 FRONT만 적용했다.

<a id="p02b-routine-exercise-change-status"></a>

**P-02B / P-01-08 루틴 웨이트 종목 변경 · 2026-12-05.** 이전에는 카드의 `변경`도 목록 하단 인라인 검색을 열며, 선택 즉시 새 배치 ID와 빈 최초 중량이 반영됐다. 변경은 공통 `Dialog`와 `ExerciseSearch`를 사용하고 기존 카드에서 스크롤과 포커스를 유지한다. 기존 카드를 유지한 채 중량과 조합별 메모를 준비하고, 카드의 React 키는 유지하면서 확정된 새 조합을 한 번에 표시한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#p02b-routine-exercise-change) · [구현](../../src/features/workout-online/RoutineForm.tsx)

- 393px Chromium에서 모의 키보드, 검색 태그와 결과 유지, 취소와 브라우저 뒤로가기, 트리거 포커스 복귀, 취소한 요청의 늦은 응답, 중량과 메모가 서로 다른 시점에 도착하는 경우를 검증했다. 프레임 기록에서 `55 kg → 32.123456 kg` 전환을 확인했다. 실제 무기록은 `0 kg`, 503은 `입력`을 표시했고 직접 입력 전 저장을 차단했다. 변경 대상과 다른 카드의 DOM, 다른 카드의 메모 초안, NEW 배치 저장 본문도 확인했다. [Chromium 회귀 검사](../../tests/routine-ui.test.mjs)
- 공통 4175·4176에 FRONT 정적 파일을 적용했다. 두 주소에서 새 HTML·JS·CSS·서비스 워커와 Spring Health `UP`을 확인했다. 실제 검수 앱의 393px Chromium에서 중량 조회 응답을 보류한 뒤 `벤치 프레스 55 kg → 데드버그 0 kg` 두 프레임과 동일한 스크롤 위치 196px을 확인했다. 검수용 로그인과 조회를 사용했으며 운동·루틴·일정·설정·메모 쓰기는 0건이었다.
- 루틴 UI 집중 검사 3건, TypeScript·ESLint·프로덕션 빌드와 `git diff --check`가 통과했다. 전체 FRONT 검사 899건 중 892건이 통과했고, 실패 7건은 변경 전 HEAD `5f5bc82`에서도 재현됐다. iPhone Safari와 설치형 PWA의 실기기 확인 및 최종 UI 승인은 별도다.

<a id="p02c-workout-input-stability"></a>

**P-02C / P-01-09·10 운동 진행 초기 입력값 · 2026-12-05.** 웨이트는 진행 화면을 먼저 열고 `기존 기록 — / 이번 기록 목표 중앙값`을 표시한 뒤 조회값을 적용했다. 유산소는 타이머를 멈춘 직후 완료 확인을 열어, 늦게 도착한 이전 수행값으로 거리·속도·심박수 후보가 바뀔 수 있었다. 같은 조합의 유효한 조회값 유지, 직접 입력 우선, 완료 기록, 계정·세대·세션·편집권 보호는 기존 구조를 유지한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#p02c-workout-input-decision) · [구현](../../src/features/workout-local/LocalWorkoutScreen.tsx)

- 웨이트는 준비운동 또는 직전 종목 화면을 유지하다가 해당 조회가 끝나면 기존 기록과 이번 기록을 함께 표시한다. 스와이프에서도 아직 준비되지 않은 종목의 입력값을 미리 보여주지 않는다. 이미 준비된 응답을 사용하고 다른 요청 묶음의 응답을 기다리지 않는다. 유산소는 완료 조작 시 타이머를 정지하고 기존 화면을 유지한다. 완료 확인이 열리면 후보를 유지하고, 취소 후 다시 열 때 최신 검증값을 사용한다. 조회 실패는 안내를 표시하고 기존 직접 입력·저장 정책을 적용한다.
- 합성 응답을 쓰는 격리 Chromium 집중 검사 73건이 통과했다. 준비운동 후 첫 표시 `기존 6회 / 이번 6회`, 수동·자동 종목 전환, 무기록·503, 관련 없는 묶음의 조회 지연, 완료된 세트와 직접 입력 보호를 확인했다. 유산소는 부분 기록·무기록·503, 후보 첫 표시, 취소·재진입, 진행 푸터의 색과 치수, 확정값과 전송 본문을 확인했다. [집중 검사](../../tests/recent-workout-input.test.mjs)
- 격리 V62 Spring·PostgreSQL과 393px Chromium에서도 실제 응답을 보류했다. `준비운동 → 기존 — / 이번 3회`와 `유산소 측정 화면 → 완료 기록 확인`만 표시됐다. 유산소가 대기 전 측정한 1,146ms와 확정한 121 BPM이 저장값에 일치했다. 기존 `cardio`와 `sync` 검증도 통과했다. 집중 Node 검사는 218건 중 217건이 통과했고, 기존 휴식 구간의 210초/180초 기대값 불일치 1건이 재현됐다. TypeScript·ESLint·프로덕션 빌드와 `git diff --check`가 통과했다.
- 공통 4175·4176은 기존 V62 서버와 검수 데이터에서 FRONT 정적 파일만 갱신했다. 두 주소에서 HTML·JS·CSS·서비스 워커와 Spring Health `UP`을 확인했다. 공통 계정의 운동 START와 저장은 수행하지 않았다. iPhone Safari·설치형 PWA 실기기 확인과 최종 UI 승인은 별도다.

<a id="q01-rest-screen-status"></a>

**Q-01 / F-56 휴식 화면 · 2026-12-05.** [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#q01-rest-screen)을 구현했다. `restAlertVisual`은 `화면 어둡게`가 선택된 양수 휴식에 즉시 적용한다. [WorkoutFrame](../../src/features/workout-flow/WorkoutFrame.tsx)은 종목별 휴식 시작 식별자로 최소화 상태를 메모리에 유지한다. 같은 검은 표면에 원형 클립을 적용하고, 고정 시간 바 아래의 X·+와 함께 240ms 동안 전환한다. 중앙 숫자는 10초 이하에서 `--status-warning`을 사용한다. 종료 시 화면과 버튼을 제거하고, 기존 종료 예정 시각과 복구 경로를 사용한다. 설정에는 실제 휴식 시작 즉시 표시된다고 안내한다.

- 격리 V62 Spring·PostgreSQL과 393px Chromium에서 180초·0초, X·+의 실제 터치와 전환 프레임 좌표, 반복 조작 전후 종료 예정 시각·스크롤·메모 초안, 12초·10초 최소화 유지, 11→10초 색상 전환, 중간음 3회·종료음 5회, 펼침·최소화·전환 중 만료, 수동 종료와 다음 세트, 움직임 줄이기, 새로고침 복구와 서버 스냅샷을 확인했다. 집중 Node 검사 13건, 격리 Preview 휴식·오디오 회귀 1건, TypeScript·ESLint·프로덕션 빌드와 diff 검사도 통과했다. [집중 검사](../../tests/fixtures/rest-alert-review-checks.mjs)
- 공통 4175·4176에는 FRONT 정적 파일만 적용했다. 양쪽의 HTML·JS·CSS·서비스 워커와 Spring Health `UP`을 확인했다. 공통 계정에서 운동 쓰기를 실행하지 않았다. iPhone Safari·홈 화면 설치형 PWA에서 safe area, 터치·키보드, 움직임 줄이기, 화면 잠금·복귀 시 오디오와 최종 UI를 확인해야 한다.

**S-03 / F-69~F-73 운동 설정 UI · 2026-12-05.** FRONT `c50e6a1` 기반 작업 트리에서 휴식 구간 편집의 삭제 버튼과 안내 줄바꿈을 정리했다. 두 시각 알림에 공통 선택 안내를 표시하고, 볼륨 조절의 입력 잠금에서 불투명도를 유지했다. 효과음 안내는 기존 정보 아이콘을 재사용하고 자동 거리 추정의 보조 문구를 줄였다. 격리 Chromium에서 휴식 구간 삭제·저장, 두 시각 알림의 전환, 볼륨 표시·값·DOM 유지와 미리보기 잠금, 320·393px 안내, 자동 추정 토글을 확인했다. 실기기와 실제 계정 저장은 별도 검증 범위다. [집중 검사](../../tests/preset-review.test.mjs)

<a id="o01-ui-feedback-status"></a>

**O-01 / 3차 실사용 피드백 · 2026-12-04.** 운동 현황은 홈과 동일한 상태별 달성 기호 크기(17px·13px)를 표시한다. 설정의 운동 종목 상세는 전면·후면, PPL, 대근육 순서로 표시하며 조회 전용 태그는 목록에 둔다. 주간 일정 세로 행은 요일부터 시작하고 전체 편집의 추가·제외는 공통 태그 버튼을 사용한다. 루틴 생성 CARDIO 빈 상태는 기록 주간 요약의 발자국을 재사용한다. 운동 진행의 2.5초 시작 펄스는 중간 프레임의 강조색 비율을 70%에서 50%로 낮췄다. [화면 조작](../product/ui-ux.md) · [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md)

- FRONT `9fb2613`과 O-01 작업 트리를 393px 격리 Chromium에서 비교했다. 달성 기호와 날짜 배치, 분류 태그와 검색 필터, 세로 선택 행, 순환 그룹 이동·터치 및 키보드 정렬·저장, 빈 상태의 SVG 경로와 크기, 펄스 두 극점과 움직임 줄이기를 확인했다. 집중 Node 검사 104건, Chromium 검사 2건, TypeScript·ESLint·프로덕션 빌드·diff 검사를 통과했다. 공통 V62의 4175·4176이 새 HTML·JS·CSS·서비스 워커를 제공하고 Spring Health가 UP인 것을 확인했다.

- 실제 공통 4175의 393px 검수 계정에서 운동 현황, 설정 운동 상세, 세로 일정, 전체 편집, 루틴 생성 빈 상태를 확인했다. 운동 데이터 쓰기 요청은 0건이었다. 운동 준비 푸터는 격리 시나리오에서 검증했다.

<a id="o02-ui-feedback-status"></a>

**O-02 / F-45·F-46·F-54 · 2026-12-04.** F-13 커밋 `f7d125e`는 홈 `RecentWorkout`의 태그만 제거했다. 기록 탭의 `SessionRecordCard`와 `recordCorrected` 표시는 HEAD `c1021bd`에 남아 있었다. 공통 V62 표본에서는 최근 운동과 이번 달의 첫 20건에 수정 이력이 없었으며, 이어지는 페이지와 검색 결과에서는 기존 태그가 표시됐다. 기존 서버 판정과 카드 규격을 유지하고 수정 기록당 한 개, 미수정 기록과 홈에는 0개인 회귀 검사를 추가했다. [F-45·F-46·F-54 결정](../product/Overload_UI_Decision_Log_v0.9.md#o02-ui-feedback)

- 설정 카탈로그만 공통 `SearchList`의 내부 X를 활성화한다. 직접 삭제와 동일한 `changeQuery`를 쓰며 태그와 입력 포커스를 보존한다. 루틴의 가로 일정은 오늘과 선택에만 표시 테두리를 입히고 기본 투명 외곽으로 치수를 유지한다.
- 393px Chromium에서 이전 빌드와 배포 후보를 같은 V62 응답으로 비교했다. 최근 운동과 전체 이력의 다음 페이지, 루틴명 검색·운동 부위 필터 결과, 정정 사건 2건인 카드의 태그 하나를 확인했다. 내부·외부 X, 터치 시 포커스, 검색 결과 갱신, 가로 날짜별 외곽과 위치, 홈·세로 일정의 동일한 표시를 검증했다. 집중 Node 검사 68건, 기존 Chromium 집중 검사 2건, TypeScript·ESLint·프로덕션 빌드와 diff 검사를 통과했다.
- 공통 4175·4176의 게이트웨이와 V62 Spring을 유지하고 FRONT 정적 파일만 교체했다. 새 HTML·JS·CSS·서비스 워커와 Spring Health `UP`을 확인했다. 두 주소의 실제 393px Chromium에서 같은 조작을 통과했고 운동 데이터 쓰기 요청은 0건이었다. iPhone 실기기 검수는 별도다.

<a id="o03-routine-equipment-status"></a>

**O-03 / F-52 루틴 수정 장비 변경 · 2026-12-04.** 이전 `RoutineForm`은 선택 이벤트에서 `changeWeightCombination`으로 신규 배치 ID와 빈 최초 중량을 즉시 반영했다. 배치 ID가 카드 키라 기존 카드가 재마운트됐고 `KgWheel`은 조회 Effect가 결과를 반영하기 전 빈 값에 `입력`을 표시했다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#o03-routine-equipment)

- 루틴 카드의 표시 키를 배치 저장 ID와 분리했다. 조회가 필요한 장비 변경에서는 직전 장비·설정 중량·조절 단위와 그 조합의 메모를 함께 유지한다. 선택 입력은 최신 조합의 해당 필드에 적용한다. 기존 `useRecentPerformance`의 계정·세대·요청 조건과 abort로 늦은 응답을 거르고, 조회 완료 시 같은 카드에서 현재 조합과 결과를 함께 표시한다. 조회 대기 중에는 중량과 이전 조합의 메모 편집을 일시 잠금한다. 표시를 위해 보존한 중량은 저장에 사용하지 않으며 현재 조합의 완료 응답이나 직접 입력을 요구한다.
- 393px Chromium에서 DOM 변경과 프레임을 기록했다. 제조사 변경은 `55 kg → 입력 → 0 kg`에서 `55 kg → 0 kg`, 부하 방식 변경은 `55 kg → 입력 → 32.123456 kg`에서 `55 kg → 32.123456 kg`으로 바뀌었다. 카드 DOM 유지, 연속 선택과 역순 응답, 503 뒤 기존 입력·저장 차단, 조절 단위, 조합별 메모와 원래 배치 복귀, 편집·생성의 표시값과 저장 본문 일치를 확인했다. [F-52 Chromium 집중 검사](../../tests/routine-ui.test.mjs)
- 집중 Node 검사 86건, TypeScript, ESLint, 프로덕션 빌드와 `git diff --check`를 통과했다. 공통 4175·4176에서는 기존 V62 Spring·검수 데이터를 사용해 같은 표본의 실제 중량 조회를 확인했다. 제조사와 부하 방식 모두 `40 kg → 입력 → 0 kg`에서 `40 kg → 0 kg`으로 바뀌었고 운동 데이터 쓰기 요청은 0건이었다. 두 주소에서 최신 FRONT 정적 파일과 Spring Health `UP`을 확인했다. iPhone 실기기 검수는 별도다.

**S-02 / F-68 주간 일정 UI · 2026-12-05.** FRONT `9085be8` 기반 작업 트리에 루틴 가로 일정의 휴식 문구를 날짜·요일 아래 영역 가운데에 배치했다. 보기 전환 SVG의 세로 막대는 기존 24×24 좌표계에서 4×16 단위, 간격 3단위로 맞췄다. 격리 Chromium 320·393·430px에서 표시·요일 선택과 날짜 복원·터치 및 키보드 보기 전환·포커스를 확인했다. TypeScript와 변경 TSX의 ESLint 검사를 통과했다. 실기기·설치형 PWA 검수는 별도다. [집중 검사](../../tests/fixtures/routine-q02-checks.mjs)

<a id="q02-routine-ui-status"></a>

**Q-02 / F-57·F-58 루틴 UI · 2026-12-05.** F-57은 생성·편집 폼에서 공통 장비 필드에 한정 스타일을 적용한다. 닫힌 두 선택기에 카드 표면, 중앙 라벨·값, 48px 조작 높이와 우측 화살표를 적용한다. 열린 목록과 기존 장비 조회·입력 보호 흐름을 재사용한다. F-58은 루틴 가로 일정에서 기존 주의 날짜를 14px 상단 행에 표시하고, 선택한 요일 또는 미선택 상태의 오늘 자리에 점을 표시한다. 오늘 및 선택 요일의 F-54 테두리, 홈과 루틴 세로 일정의 규격을 유지한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#q02-routine-ui)

- 격리 393px Chromium의 생성·편집 전후에서 조작 영역, 화살표, 말줄임, 펼친 목록의 크기·배경·테두리·항목·스크롤을 대조했다. 장비·중량·단위·메모의 동시 표시, 조회 중 기존 표시와 저장 차단, 종목 변경 모달 복귀를 확인했다. 루틴의 기본·선택·해제, 월·연도 경계, 기존 프리셋·요일 필터, 동일한 타일과 요일 좌표 및 선택 상세 상태 간 카드 높이, 홈·세로 일정을 확인했다. Chromium 집중 검사 4건, TypeScript·ESLint·프로덕션 빌드·diff 검사를 통과했다. [집중 검사](../../tests/routine-ui.test.mjs)
- 공통 4175·4176의 FRONT 정적 파일만 교체하고 기존 V62 Spring·DB를 유지했다. 양쪽에서 HTML·JS·CSS·서비스 워커와 Spring Health `UP`을 확인했다. 공통 검수 계정의 운동·루틴·일정 쓰기를 실행하지 않았다. 캡처는 격리 Chromium의 합성 표본이며 iPhone 실기기 검수는 별도다.

<a id="r04-equipment-popover-status"></a>

**R-04 / F-63 루틴 장비 팝오버 · 2026-12-05.** 생성·편집의 제조사와 부하 방식만 공통 드롭다운의 독립 팝오버를 사용한다. Q-02의 버튼 스타일을 열린 상태에도 적용하고 기존 배치 계산으로 목록의 너비와 방향을 보정한다. 개폐와 키보드 조작 중 카드와 페이지 스크롤을 유지한다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#r04-equipment-popover)

- 격리 Chromium 393px·320px에서 버튼과 카드 좌표 고정, 6px 간격, 긴 이름 줄바꿈, 내부 스크롤, 하단 저장 영역 위 열림, 항목 선택, 외부 닫기, 전환, 빠른 개폐와 포커스를 확인했다. O-03 조합·중량·메모 집중 검사를 포함한 4건과 TypeScript·ESLint·프로덕션 빌드·diff 검사를 통과했다. [집중 검사](../../tests/routine-ui.test.mjs)
- 기존 V62 공통 검수 4175·4176에 FRONT만 적용하고 양쪽의 HTML·JS·CSS·서비스 워커와 Spring Health `UP`을 확인했다. 공통 검수 데이터 변경 없이 합성 데이터로 화면을 검증했다. iPhone 실기기 검수는 별도다.

<a id="equipment-fields-followup-status"></a>

**iPhone 사용 피드백 3건 · 2026-12-05.** 휴식 타이머의 상호 배타 안내는 다른 화면 효과가 활성화된 경우에만 꺼진 옵션 아래에 표시한다. 루틴의 세로 주간 일정은 요일 칸 오른쪽 영역에서 `휴식`을 가운데 정렬한다. 공통 장비 선택 필드의 라벨과 값은 각각 12px·14px이며 48px 조작 높이를 유지한다. 제조사는 왼쪽, 부하 방식은 오른쪽에 배치한다. 루틴의 본세트·최소 반복·최대 반복은 같은 너비 안에 왼쪽·가운데·오른쪽으로 정렬한다.

- 격리 Chromium 320·375·393·430·1280px에서 주간 일정, 루틴 생성·수정, 운동·세트 편집의 현재 세션 장비 설정을 확인했다. 393px에서 `검수 플레이트`가 보이고, 현재 세션의 `검수 플레이트 장비` 전체가 표시됐다. 휴식 설정 안내의 세 상태, 장비 팝오버와 선택·적용, 루틴 장비 저장의 집중 검사가 통과했다. 전체 루틴 검사 중 숨겨진 목록 역할 개수 비교와 운동 피드백 검사 중 휴식 연장 뒤 오버레이 대기 실패는 변경 전 HEAD에서도 재현됐다. 4175 공통 검수에는 FRONT만 반영했다. iPhone 실기기 검수와 사용자 최종 승인은 대기 중이다.

<a id="s01-workout-ui-status"></a>

**S-01 / F-64~F-67 운동 진행·종료 UI · 2026-12-05.** FRONT `9085be8` 기반 미커밋 작업 트리에서 UI를 구현했다. 완료 행의 제외 조작과 여백을 제거하고 오늘만 장비 변경에 R-04 팝오버를 적용했다. 진행 메모의 저장 성공 표시·지우기 버튼, 종료 요약의 기록 보존 안내 카드를 정리했다. [진행 화면](../product/ui-ux.md#36-운동-진행--workoutframe--localworkoutflow) · [종료 요약](../product/ui-ux.md#39-운동-완료-요약--workoutsummary)

- 격리 Chromium 320·1280px에서 완료 행과 취소·재완료, 장비 팝오버와 적용, 메모 재진입을 확인했다. 요약의 카드 제거와 실측 표시 검사 및 R-04 루틴 회귀가 통과했다. 관련 Node 검사 192건 중 190건, TypeScript·ESLint·프로덕션 빌드가 통과했다. 휴식 기본값 비교 2건, 통합 Preview의 일정 스타일 비교, 운동 피드백의 휴식 연장 대기 시간 초과는 기준 HEAD에서도 재현됐다. [브라우저 검사](../../tests/workout-feedback-ui.test.mjs) · [렌더링 검사](../../tests/workout-online-ui.test.mjs)
- 실제 계정과 서버·DB는 검증에 사용하지 않았다. iPhone Safari·설치형 PWA 실기기 검수와 최종 UI 승인은 대기 상태다.

<a id="s05-data-removal-status"></a>

**S-05 / F-75 전체 초기화·회원 탈퇴 UI · 2026-12-05.** FRONT `f2b4e53` 기반 작업 트리에서 각 화면의 삭제 목록에 기존 아이콘과 공통 행 규격을 적용했다. 복구 불가 안내에 위험색을 적용하고, 초기화의 기본값 복원 및 유지 항목은 별도 카드에 표시한다. 두 화면의 루틴 보관 카드와 본문 하단 실행 버튼은 같은 규격을 사용하고, 기존 F-74 내보내기 및 독립적인 재인증·최종 확인 경로를 사용한다. [초기화 화면](../product/ui-ux.md#n04b-workout-reset-ux) · [탈퇴 화면](../product/ui-ux.md#n05b-account-withdrawal-ux)

- 합성 계정을 사용하는 프로덕션 셸 Chromium 320·375·393·430px에서 목록·경고·카드·본문 실행 버튼과 F-74 왕복을 확인했다. 유효한 이메일 증명으로 최종 확인을 열고 취소했을 때 초기화·삭제 요청은 0건이었다. 관련 Node 검사 113건과 F-74 브라우저 회귀가 통과했다. 실제 계정·서버 삭제 및 iPhone Safari·설치형 PWA는 별도 검증 범위다. [브라우저 검사](../../tests/settings-reload.test.mjs)

- **F-75 후속 시안 반영.** 두 화면은 소개·삭제 범위·복구 불가 경고를 공통 카드에 배치한다. 초기화는 기본값과 유지 정보를 한 카드에 묶고, 탈퇴는 루틴 보관 카드에 재가입 및 메모 안내를 표시한다. 격리 Chromium 320·375·393·430·1280px에서 카드와 하단 탭, 재인증 조회 대기 중 버튼 상태, 중복 입력 차단 및 최종 확인 취소를 확인했다. 공통 4175의 실제 앱에서는 Chromium 393·1280px의 두 화면과 기존 내보내기 왕복을 확인했다. 검증 중 초기화·탈퇴 요청은 보내지 않았다. iPhone Safari·설치형 PWA 실기기 검수와 최종 시안 승인은 별도다.

- **F-75 추가 피드백 반영.** 두 화면의 삭제 목록 제목·휴지통과 원형 복구 불가 경고 아이콘에 `--status-danger-icon`을 사용한다. 루틴 보관과 내보내기는 `upload`(위쪽), 가져오기는 `download`(아래쪽)를 사용한다. 두 화면의 안내 문구는 한글 어절 단위로 줄바꿈한다. 격리 Chromium 320·375·393·430·1280px에서 색상, 아이콘, 어절 줄바꿈, 처리 중 버튼 상태 및 확인 취소를 검증했다. 공통 4175의 실제 검수 계정에서는 같은 폭으로 두 화면의 가로 넘침과 내보내기 왕복을 확인했다. iPhone Safari·설치형 PWA와 최종 승인은 검수 대기다.

<a id="n05b-account-withdrawal-handoff"></a>

**N-05B 회원 탈퇴 · 2026-12-04.** 설정의 기존 위험 행, 루틴 내보내기 복귀, 현재 세션의 대표 이메일 증명 및 최종 확인을 연결했다. 서버에 최종 확인한 UUID와 운동 세대를 보낸다. 이 요청의 204로 탈퇴를 확정하면 기존 인증 종료 경로를 통해 로그인 화면을 표시한다. 401·503·응답 유실에서는 기존 인증 조회를 사용하며, 서버의 형식·CSRF·증명·계정·세대 오류는 거부로 처리한다. 결과를 확정할 수 없으면 로컬 원본을 보존한다. [요청·오류](../../../overload-server/docs/api/account-withdrawal.md) · [화면과 조작](../product/ui-ux.md#n05b-account-withdrawal-ux)

- 전체 세대의 운동과 메모 IndexedDB, START·Snapshot·FINISH·인계·정정 대기, 서버 사본과 해당 복원 허가, 운동 설정·거리 자동 추정·운동 중 중량 안내·운동 자동 시작·휴식 알림·근육 현황의 계정별 로컬 값을 정리한다. 루틴 가져오기 초안과 루틴·일정·통계·디로딩·계정·기기 응답은 화면 수명을 종료한다. 계정 UUID에 대한 폐기 표시는 기존 세대 보호 키와 IndexedDB 메타에 기록해 늦은 저장 및 오프라인 복원을 차단한다. 브라우저 정리 재시도에 운동이나 인증 비밀을 기록하지 않는다.
- 확정 후 브라우저 정리에 실패하면 동일 UUID 범위의 정리만 재시도한다. 같은 출처의 탭에는 기존 인증 채널과 저장소 변경 이벤트로 전달하고, 해당 계정의 화면을 종료한다. 다른 계정, 기기 UUID, 공용 카탈로그와 정적 PWA 자산은 보존한다. 다른 기기의 오프라인 보관은 서버 세션 종료와 별도다.
- N-05A-R의 익명 가입 재시작은 기존 이메일 `401 OTP_INVALID`와 Google 로그인 실패 복귀를 사용한다. N 그룹은 설정, 루틴 파일, 전체 운동 초기화와 회원 탈퇴의 격리 구현을 포함한다. 운영 지원, 백업 보존·복원과 법적 보존 범위는 배포 단계에 남는다. [결정](../product/Overload_UI_Decision_Log_v0.9.md#n05b-account-withdrawal)

- 검증 기준은 FRONT `acc48d7`과 N-05B 작업 트리, BACKEND `b394162`다. 격리 V62 Spring·PostgreSQL 및 Chromium 320·393·430px에서 상세·루틴 내보내기 복귀, 이메일 증명 유효·만료·실패·취소, 확인 취소, 요청 대기 치수와 중복 방지, 실제 204·401·503과 응답 유실, 로컬 정리 실패·재시도, 동일 브라우저 탭과 다른 기기 세션, 동일 이메일 신규 UUID·기본 휴식 및 루틴 파일 메모 제외를 확인했다. 같은 Google 신원의 재가입과 다른 회원의 진행 중 로그인을 서버의 서명된 OIDC 대역·이메일 대역으로 확인했다. [격리 Chromium 실행기](../../tests/fixtures/verify-n05-account-withdrawal.mjs)
- 관련 Node 검사 150건, A-06 8건, 기존 N-04B의 실제 V62 Chromium 회귀, Google 집중 통합 4건, TypeScript·ESLint·프로덕션 빌드와 양쪽 diff 검사를 통과했다. G-01의 기존 F-42 계정 버튼 배경색 비교는 이전 기록과 동일하게 실패했다. 공통 V62 전환 후 기존 데이터·HMAC 키와 4175 HTTP·4176 HTTPS를 확인하고 공통 393px에서는 최종 확인을 취소했다. N 그룹의 공통 연동을 마쳤으며 실제 iPhone Safari, 설치형 PWA 및 외부 Google·메일 서비스는 별도 검수 범위다. [공통 전환](../../scripts/review/COMMON-REVIEW.md#n05b-common-v62)

<a id="n04b-workout-reset-handoff"></a>

**PHASE 1-06 · 2026-12-07.** Windows 전용 PWA와 PostgreSQL V65에서 고정 코드 로그인과 즉시 재요청 가능한 대표 이메일 재인증을 확인했다. 기존 가져오기 → 루틴 편집·운동 수행 → v1 파일 다운로드 → 공식 운동 데이터 초기화 최종 확인 → 파일 재가져오기를 실제 앱에서 검증했다. 운동 데이터 세대 1에서 루틴 1개와 운동 10종을 확인했고 이전 세대 가져오기 요청은 409로 거절됐다. 초기화 당시 일정·수행·승인 사건은 복원 대상에서 제외되며 승인 중량 값은 복원된다. [공통 OTP](authentication.md) · [전용 DB 상태와 파일](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-06-전용-db-루틴-파일운동-데이터-초기화)

**N-04B 전체 초기화 · 2026-12-04.** 설정의 기존 위험 행과 루틴 내보내기, 대표 이메일 인증 화면, 공통 위험 조작 확인창을 연결했다. 최종 확인이 서버 초기화를 실행한다. [화면과 조작](../product/ui-ux.md#n04b-workout-reset-ux)

- `POST /api/v1/account/workout-reset`에 현재 계정의 `{"expectedDataGeneration":"…"}`, 기존 쿠키·CSRF를 보낸다. `200 {"dataGeneration":"…"}`은 서버 전환 확정이다. 서버 응답이 불확실하거나 `409 DATA_GENERATION_MISMATCH`면 `GET /api/v1/workout-settings`의 계정 UUID와 세대를 재확인한다. 동일 계정의 세대 전환 자체와 개별 요청의 완료는 분리해서 표시한다. 새 세대를 사용한 자동 재제출을 막는다.
- 확인된 세대 전환을 기준으로 이전 세대의 운동·메모 IndexedDB, 대기 중인 전송, 이전 운동 캐시와 접근 허가를 정리하고 현재 계정의 세대와 데이터를 다시 읽는다. 실패 또는 확인 불가 시 로컬 원본을 보존한다. 같은 출처 탭에 계정별 확인 세대를 전달한다. 다른 기기는 로그인 세션을 유지한 채 다음 운동 설정 재조회에서 새 세대로 전환한다. [API와 오류](../../../overload-server/docs/api/workout-reset.md)
- `WorkoutStore.discardEarlierGenerations`는 소유자의 이전 세대 START·세션 사본·운동 원본 및 인계·정정 메타와 복원 허가를 정리한다. `CombinationMemoStore.discardEarlierGenerations`는 같은 범위의 메모와 대기 쓰기를 정리한다. 두 저장소는 현재 세대를 함께 기록해 뒤늦은 이전 세대 쓰기를 차단한다. 현재 세대의 기준을 확인한 뒤 운동 설정 캐시와 이전 휴식 알림 제출 기록을 정리한다. 계정과 세대 변경으로 기존 화면·조회 응답·루틴 가져오기 초안의 수명을 종료한다. N-05B는 같은 저장소의 **계정 키 범위**를 참고한다. 전체 계정 삭제와 세대 전환은 각 동작의 승인 조건을 적용한다. [운동 저장소](../../src/features/workout-online/storage.ts) · [메모 저장소](../../src/features/workout-online/combination-memo-storage.ts)

- 격리 V61(Spring·PostgreSQL 18.6)과 Chromium 320·393·430px에서 선택적 내보내기 복귀, 이메일 증명 유효·만료·취소·오류, 최종 확인 취소, 요청 중 버튼 치수와 중복 차단을 확인했다. ACTIVE와 이전 세대의 대기 Snapshot·FINISH·메모·인계·정정 자료를 검증했다. 확정 실패의 보존, 브라우저 저장소 오류와 정리 재시도, 응답 유실과 세대 재확인 실패 후 복구, 실제 다른 탭의 편집 화면 종료, 다른 로그인 세션 유지와 계정 교체 차단을 확인했다. 빈 프리셋과 새 휴식·알림·디로딩, 같은 계정의 루틴·메모 가져오기, 새 세대 운동 시작을 확인했다.
- 단위·집중 검사 182건, BACKEND 단위 4건·격리 통합 8건, TypeScript, ESLint, 프로덕션 빌드와 양쪽 diff 검사를 확인했다. 기존 A-06 새로고침 검사는 통과했다. G-01 묶음의 F-42 기존 계정 버튼 색상 비교 실패는 변경 전 HEAD에서도 같은 값으로 재현됐다. 공통 V61 적용과 Safari·홈 화면 앱의 실기기 검수 범위는 별도 기록한다. [격리 Chromium 실행기](../../tests/fixtures/verify-n04-workout-reset.mjs) · [공통 검수 환경](../../scripts/review/COMMON-REVIEW.md#n04b-common-v61)

<a id="n03a-routine-file-handoff"></a>

**N-03A / N-02·N-03B 인계 · 2026-12-04.** FRONT `25fd2bb` 기준 작업 트리의 변경은 제품·인계 문서와 격리 실행기의 V60 확인 범위다. 설정의 기존 데이터 상태 행은 루틴 가져오기, 기존 내보내기 행은 루틴 내보내기로 바꾸는 정책이 확정됐다. 두 메뉴의 화면 구현과 연동은 후속 FRONT 작업이다. [확정 배치](../product/Overload_UI_Decision_Log_v0.9.md#n03a-routine-sharing)

- 내보내기는 `POST /api/v1/routines/export`에 현재 `dataGeneration`, 선택된 `routineIds`, 선택값 `includeEquipmentMemos`를 보낸다. 초기 선택값은 false다. 인증 쿠키와 CSRF를 사용하고, 200 응답 본문 JSON을 `Content-Disposition`의 파일명으로 다운로드한다.
- 가져오기는 선택한 파일을 클라이언트에서 읽고 루틴명을 보여줄 수 있다. 저장 시 `POST /api/v1/routines/import`에 현재 `dataGeneration`, 새 요청의 UUID `requestId`, 원본 JSON 객체 `file`을 보낸다. 루틴 파일의 숫자 표기와 중복 키가 보존되도록 원본 JSON 객체 텍스트를 본문에 포함한다. 서버가 최종 유효성 검증과 저장을 담당한다.
- 같은 저장의 네트워크 재시도에서는 UUID와 파일 내용을 유지한다. 새로 가져오기에는 새 UUID를 발급한다. 201 응답의 신규 루틴 ID와 `memoStatus`, 복원·보존 개수로 결과를 표시하고 현재 계정의 루틴 목록을 재조회한다. `SKIPPED_UNVERIFIED`는 루틴 저장 성공이다. 이전 계정이나 세대에서 요청한 파일을 자동으로 현재 계정에 제출하지 않는다.
- 격리 백엔드 V60에서 통합한 뒤 공통 4175에는 FRONT와 BACKEND를 함께 적용한다. 메모 포함 내보내기를 검수할 때 서버에 영속 `ROUTINE_SHARE_HMAC_KEY` 설정이 필요하다. [요청·응답, 바이트 상한과 오류](../../../overload-server/docs/api/routine-management.md#n03a-routine-file) · [BACKEND 현황](../../../overload-server/docs/engineering/backend.md#n03a-routine-file-status)

<a id="n02-n03b-routine-file-status"></a>

**N-02·N-03B 루틴 파일 UI · 2026-12-04.** FRONT `6525779`·BACKEND `749a0fa` 기준 작업 트리에서 설정 메뉴와 V60 루틴 파일을 연동했다. 내보내기는 현재 세대의 루틴 목록을 읽고 서버 첨부 본문과 이름을 그대로 전달한다. 가져오기는 원본 UTF-8 JSON을 유지하면서 요청 전체의 6,000,000바이트 한계를 확인하고 서버 결과를 표시한다. 목록 갱신만 실패하면 저장을 반복하지 않고 목록 읽기를 재시도한다. [UI 규칙](../product/ui-ux.md#n02-n03b-routine-file-ux) · [V60 계약](../../../overload-server/docs/api/routine-management.md#n03a-routine-file)

- 집중 자동 검사 84건(A-06 새로고침·IndexedDB·업데이트 가드 포함), TypeScript, ESLint, 프로덕션 빌드와 양쪽 diff 검사를 통과했다. 격리 V60 실제 Spring·Chromium에서 320·393·430px 표시, 데스크톱 파일 다운로드, 미리보기·변경·취소·형식·바이트 제한, 승인 중량과 유산소 목표 왕복을 확인했다. 같은 계정 메모 복원·기존 메모 보존, 다른 계정 메모 제외, 응답 일부 유실 후 동일 본문 재시도, 중복 클릭, 계정·세대 거부와 실제 루틴 목록 갱신을 확인했다. 공유 취소는 설치형 표시 모사에서 확인했다. [격리 Chromium 실행기](../../tests/fixtures/verify-n03-routine-files.mjs)
- 공통 전용 볼륨은 V58 백업을 격리 복원해 V60 전환을 검증한 뒤 기존 볼륨을 재사용했다. V60 Spring·최신 FRONT의 4175 HTTP와 신뢰 CA 기준 4176 HTTPS Health가 UP이다. 공통 4175 모바일 폭 Chromium에서 전용 계정으로 실제 다운로드·가져오기 후 루틴 목록을 확인했다. Safari와 홈 화면 앱의 실기기 파일 선택·저장·공유는 검수 대기다. [공통 전환과 접속](../../scripts/review/COMMON-REVIEW.md#n03-common-v60)

**S-04 / F-74 루틴 파일 UI · 2026-12-05.** FRONT `45b38d8` 기반 작업 트리에서 설정의 독립 진입과 N-03 요청을 재사용했다. 내보내기는 공통 원형 체크, 읽기 전용 루틴 상세와 Safe Area 고정 실행 영역을 적용했다. 가져오기 미리보기는 루틴별 종류별 종목 수와 파일의 메모 개수를 읽고 원본 JSON은 기존 요청으로 보낸다. [화면 조작](../product/ui-ux.md#n02-n03b-routine-file-ux) · [파일 계약](../../../overload-server/docs/api/routine-management.md#n03a-routine-file)

- 합성 응답을 사용하는 프로덕션 셸 Chromium의 320·375·393·430px에서 독립 진입, 선택과 취소, 미선택 상세 복귀와 스크롤 복원, 다운로드, 원본 JSON과 동일 요청 재시도, `SKIPPED_UNVERIFIED` 성공 및 목록 갱신을 확인했다. 실제 계정·서버 서명·iPhone Safari·설치형 PWA 검수는 별도다. [브라우저 검사](../../tests/settings-reload.test.mjs)

**F-74 후속 UI.** 내보내기 목록을 홈 최근 운동의 종목 아이콘·수치 스타일과 기존 루틴 태그를 공유하는 단일 행 목록으로 바꿨다. 상단 메모 스위치는 휴식 알림의 ON/OFF 표시를 재사용한다. 상세보기는 기존 `HandoffRoutine`과 복귀 처리를 사용한다. 가져오기는 검증된 파일의 태그를 미리보기에 전달하고 표시에서 0개 종목을 숨긴다. 원본 JSON과 첨부·저장 요청은 기존 경로를 따른다.

- 격리 프로덕션 셸 Chromium 320·375·393·430px에서 방향 아이콘, 선택 개수, 태그 유무, 0개 종목, 상세 복귀와 파일 재선택을 확인했다. 별도 V62 Spring·Chromium 320·393·430px에서 실제 파일 다운로드·가져오기, 기존 운동·메모 보존, 다른 계정의 메모 제외, 동일 요청 재시도를 확인했다. 설치형 공유 취소는 브라우저 모사에서 확인했다. [화면 검사](../../tests/settings-reload.test.mjs) · [실제 서버 격리 검사](../../tests/fixtures/verify-n03-routine-files.mjs)

**N-03B 내보내기 피드백 · 2026-12-05.** FRONT `5d9a8b4` 기반 작업 트리에서 메모 카드의 제목 행 높이와 44px 토글 조작 영역을 조정했다. 선택 헤더는 한 줄로 배치하고 전체 해제에 Onyx 보조 텍스트 색을 적용했다. 태그는 제목 첫 줄의 왼쪽에 두고, 행의 상하 여백을 16px로 늘렸다. Onyx 구분선은 행 사이에만 두고 양쪽을 12px씩 띄웠다.

- UI 단계 A. 프로덕션 셸의 격리 Chromium 320·375·393·430·1280px에서 메모 카드의 실제 콘텐츠 여백 상하 각 12px, 유산소 수치와 상세 chevron 경로의 간격 9.75px을 측정했다. 44px 상세 조작 영역, 세 가지 선택 상태, 태그 유무, 0개 종목, 가로 넘침, 선택·스크롤 복원과 파일 조작 회귀를 확인했다. 공통 4175 Spring Health는 연결이 거부됐다. 사용자 최종 승인과 iPhone Safari 실기기 검수는 대기 상태다. [화면 검사](../../tests/settings-reload.test.mjs)
- F-74·F-75·F-76 격리 브라우저 검사, 루틴 파일 단위 4건, `src tests scripts` ESLint, TypeScript와 프로덕션 빌드를 확인했다. 저장소 전체 ESLint는 장시간 완료되지 않아 종료했다. 전체 병렬 검사 965건은 938건 통과, 19건 실패, 8건 취소였다. A-06 새로고침 첫 화면의 아이콘 위치 비교 실패는 변경 전 HEAD 소스에서도 재현됐다.

- **실사용 피드백 반영.** 가져오기는 선택 전 안내 카드, 선택 후 파일 상태·단일 목록 및 양쪽 상태의 Safe Area 고정 실행 버튼으로 구성했다. 내보내기는 공통 카드 패딩, Onyx 강조색, 종목 그룹 간 12px 간격을 적용했다. 기존 구현은 History를 먼저 변경해 420ms 지연 중 상세 스켈레톤을 노출했다. `usePageRead`와 P-02A 메모 준비를 적용해 목록에서 상세와 필요한 표시 데이터를 준비하고 `HandoffRoutine`을 공개한다. 유효한 캐시는 다시 조회하지 않는다.
- Chromium 320·375·393·430·1280px에서 폭과 고정 푸터를 검증했다. 지연 중 목록 유지, 메모가 있는 상세의 첫 표시와 단일 마운트, 오류·상태·스크롤 복귀를 확인했다. 체크박스와 버튼은 G-01 처리 잠금을 사용하고, 파일 읽기·가져오기·내보내기의 진행 표시는 조작한 버튼에 300ms 뒤 표시된다. 격리 V62에서 실제 다운로드·가져오기와 재시도를 통과했다. 공통 4175의 프런트 빌드만 갱신했으며 실기기 iPhone Safari와 설치형 PWA는 미검증이다. [브라우저 검사](../../tests/settings-reload.test.mjs)

<a id="m02-m03-status"></a>

**M-02·M-03 / F-37·F-40·F-41·F-43 · 2026-12-04**

- FRONT `45e8075`·BACKEND `b1861fe` 기준 작업 트리에서 운동 인계와 기기 목록을 V59의 마지막 실행 환경 관찰값에 연결했다. 최근 재인증은 서버 현재 세션의 이메일 증명으로 표시한다. 두 상세 화면의 하단 새로고침, 재인증 이동 링크를 제거하고 오류 재시도와 변경 후 재조회를 유지했다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#m02-m03-account-devices) · [인증 계약](authentication.md#로그인-기기와-미전송-보호)
- 393px Chromium 두 프로필의 운영 빌드와 격리 PostgreSQL V59에서 실제 합성 OTP, 증명 재조회·만료 표시, OAuth 복귀의 실행 환경 보존, 기기 조회 오류 중 인계, 로그인 기기와 편집 기기의 연결을 검증했다. 현행 `boundaries`에서 다른 계정 차단, 동일 계정 복구, 이전 편집권 쓰기 거부를 확인했다. G-01에서 읽기 전용 연결 확인과 버튼·모달 유지가 통과했다. [두 기기 검사](../../tests/fixtures/verify-m02-account-devices.mjs)
- 계정·인증 집중 검사 148건, G-01을 포함한 탭·화면 검사 78건, TypeScript·ESLint·프로덕션 빌드와 diff 공백 검사가 통과했다. A-06 시작 화면 검사에서는 새로고침 로고 위치의 첫 비교부터 실패했고 기준 HEAD에서도 같은 결과를 재현했다.
- 이 PC 공통 검수 전용 볼륨의 V40 백업을 별도 DB에 복원해 전환을 검증했다. 같은 볼륨에 V59를 적용하고 최신 FRONT·BACKEND로 연결했다. Safari와 설치형 PWA, 실제 Google·메일은 다음 검수에서 확인한다. [공통 환경](../../../overload-server/docs/engineering/test-environment.md#m02-m03-common)

<a id="k01-defer-approval-status"></a>

**K-01 / F-23 중량 변경 승인 보류 · 2026-12-04**

- 종료 요약의 `SavedWeightReview`는 보류를 화면 상태로 적용한다. 기존 `WeightApprovalHistory`와 읽기 전용 `WeightReview`에 조회한 봉인 권고와 승인 사건을 전달한다. 보류 시 이력 헤더로 초점을 옮기고 스크롤 위치를 유지한다. 기존 승인 API와 버전 확인은 명시 승인에 적용한다. [구현](../../src/features/workout-online/SavedWeightReview.tsx) · [결정](../product/Overload_UI_Decision_Log_v0.9.md#k01-defer-approval-decision)
- 일회용 V58과 모바일 Chromium 320·393·430px에서 두 버튼의 72×36px 치수를 확인했다. 보류 클릭의 API 요청은 0건이었다. 보류와 승인 전 이탈은 루틴 25/30kg과 사건 0건을 보존했다. 30kg 권고를 27.5kg으로 선택 승인한 뒤 남은 권고를 보류해도 27.5/30kg과 기존 사건 1건이 유지됐다. 전체 승인과 과거 상세 조회를 확인했고 루틴·세션·승인 이력의 실제 응답을 비교했다. [격리 실행기](../../tests/fixtures/verify-k01-weight-review.mjs)
- 중량·종료 집중 검사 43건, G-01 모바일 Chromium 검사 26건, TypeScript·ESLint·프로덕션 빌드·diff 공백 검사가 통과했다. ESLint는 로컬 백업 번들을 범위에서 제외했다. 별도로 실행한 기록 Preview와 계정 경계 브라우저 검사는 승인 화면에 도달하기 전에 초기 로딩에서 시간 초과가 발생했다. iPhone Safari 및 설치형 PWA에서 터치, 접기·펼치기, VoiceOver 초점과 스크롤 확인이 남아 있다.

<a id="l02-variable-rest-handoff"></a>

**L-02 / F-33 가변 휴식 구간 · 2026-12-04**

- FRONT `03480b9`, BACKEND `41a358a` 기준 작업 트리에서 V58 GET·PATCH의 `rest` 전체 배열을 연결했다. 고정 객체는 응답·캐시 검증에서 제외한다. 계정·세대 키와 버전 역행 방지를 유지하고, 확정 응답 및 ACK 유실 후 조회는 배열 길이·순서·모든 필드를 비교한다. [타입](../../src/features/workout-online/types.ts) · [검증과 캐시](../../src/features/workout-online/workout-settings.ts) · [API 계약](../../../overload-server/docs/api/workout-online-write.md#patch-apiv1workout-settings)
- 세트 사이 휴식 화면은 모든 구간을 한 행 최대 네 개로 표시한다. 편집에서 끝 반복과 휴식 초를 공통 숫자 휠로 확정한다. 다음 시작은 이전 끝 + 1이며, 추가·삭제·경계 변경은 초안에 적용하고 한 번의 PATCH를 전송한다. 충돌 시 최신 목록 아래에 사용자 편집을 남겨 비교하고 재저장은 사용자 조작으로 시작한다. [설정 화면](../../src/features/settings/RestSettings.tsx) · [화면 정책](../product/Overload_UI_Decision_Log_v0.9.md#l01-variable-rest-decision)
- 실제 운동은 `LocalWorkoutFlow → completeSet → restSeconds`에서 `plan.maxReps`의 포함 구간을 사용한다. 0초·마지막 세트 조작, 수동 휴식과 건너뛰기, 저장된 종료 예정 시각과 기존 운동 저장 보호를 유지한다. [세트 완료 진입](../../src/features/workout-local/LocalWorkoutFlow.tsx) · [시간 선택과 앵커](../../src/features/workout-local/model.ts)
- 격리 PostgreSQL·Spring V58과 Chromium 320·393·430px에서 구간 편집, 저장 잠금, 400·409 처리, 계정과 기기 분리, 실제 세트 완료와 기존 타이머 복귀를 확인했다. 목표 8회·실제 4회에 3600초를 적용한 뒤 설정을 0초로 변경했고, 복귀한 타이머가 원래 종료 시각으로 이어지고 다음 세트에 새 설정이 적용됐다. 공통 환경과 iPhone 실기기 상태는 [4175·4176 환경 안내](../../scripts/review/COMMON-REVIEW.md#2026-12-04-l-02-v58-전환)를 따른다. [격리 실행기](../../tests/fixtures/verify-l02-rest.mjs)
- 집중 검사 256건에 G-01과 A-06 미전송 보호를 포함했다. V58 격리 실행기 통합 2건, TypeScript·ESLint·프로덕션 빌드와 양쪽 diff 검사를 통과했다. 별도의 전체 공통 Preview는 첫 새로고침 회전 표본에서 실패했으며 변경 전 HEAD에서도 같은 실패를 재현했다.

<a id="h01-week-appearance-status"></a>

**H-01 / F-25·F-34 주간 일정과 달성 표시 · 2026-12-04**

- 홈 일정은 `aria-pressed`로 파란 선택 윤곽을, `aria-current`인 비선택 오늘에 회색 윤곽을 그린다. 윤곽은 캡슐 위에 그려 치수에 영향을 주지 않는다. 공통 가로 일정의 중립 윤곽은 루틴 타일에 적용한다. 홈의 과거 글자색과 키보드 포커스 표시는 기존 규칙을 따른다.
- 루틴의 가로·세로 타일은 월~일에 동일한 기본 글자색을 사용한다. 운동 현황은 전용 CSS에서 날짜 아래 기존 기호를 8px에서 17px로 확대한다. 달성 판정·집계·기간 조회와 범례는 기존 계약을 사용한다. [제품 결정 10.63](../product/Overload_UI_Decision_Log_v0.9.md#h01-week-appearance-decision) · [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-stage8-visual)
- 320·393·430 CSS px 격리 Chromium에서 같은 합성 날짜·표본으로 전후 캡처와 치수를 비교했다. 홈의 터치·키보드 선택과 테두리·내부 위치·말줄임, 루틴 가로·세로 글자색과 요일 필터·배정 정렬, 운동 현황의 여섯 기호·상태색·범례 위치를 확인했다. 로컬 비교 캡처와 실측은 `logs/h01/`에 있다.
- 집중 Node 검사 72건, 루틴 Chromium 회귀, G-01 Chromium 검사 26건, TypeScript·ESLint·프로덕션 빌드와 diff 공백 검사가 통과했다. G-01의 기간 대기 중 달성 영역과 범례의 위치·크기·DOM을 확인했다. [루틴·홈 검사](../../tests/routine-ui.test.mjs) · [G-01·F-34 검사](../../tests/fixtures/g01-screen-stability.mjs)
- 공통 4175의 Spring 헬스는 응답하지 않았다. iPhone Safari·설치형 PWA에서 세 화면의 실제 표시와 홈·루틴 터치 조작을 확인하는 실기기 검수 및 최종 UI 승인이 남아 있다.

<a id="j02-workout-progress-status"></a>

**J-02 / F-22·F-26·F-31·F-32 운동 진행 UI · 2026-12-04**

- `LocalWorkoutFlow`의 웨이트·유산소 공통 준비 액션은 2.5초 주기로 테두리 밝기만 바꾼다. 움직임 줄이기에서는 고정 테두리를 사용한다. 웨이트 시작 이후에는 기존 세트 완료 버튼을 표시한다. 웨이트 `편집 닫기`는 동일한 채워진 버튼 규격을 사용한다.
- `WorkoutFrame` 상단 왼쪽에 두 시간 숫자를 각각 한 줄에 표시하고 보조 기술에 이름을 제공한다. 강조 조건, 시계 계산과 복원·저장은 E-01을 따른다. 원판 안내가 있는 카드에만 균등 3열을 적용하고 기존 진행 중량의 절반을 가운데에 표시한다. [제품 결정 10.62](../product/Overload_UI_Decision_Log_v0.9.md#j02-workout-progress-decision)
- 격리 Chromium에서 테두리 애니메이션과 움직임 줄이기, CTA 스타일·치수·전환, 시간 숫자·강조 전환·휴식 복귀를 확인했다. 320·393·430 CSS px에서 세 열의 폭과 카드 중심을 실측했다. 가운데 위치 오차와 열 간 폭 편차는 각각 0.02 CSS px 미만이었으며 긴 장비명과 999.999999 kg 표본에서도 가로 넘침이 없었다. 비교 캡처와 실측은 `logs/j02/`에 있다. [운동 화면 집중 검사](../../tests/fixtures/workout-clock-display-checks.mjs)
- F-24의 기존 월간 대기 검사는 세로 스크롤바 여백이 있는 환경에서 `scrollWidth`를 `innerWidth`와 비교해 실패했다. 393px 뷰포트에서 스크롤바 15px를 제외한 `clientWidth`와 `scrollWidth`는 모두 378px이었다. 가로 넘침을 콘텐츠 폭 기준으로 확인하도록 검사만 수정했다. 393px 너비 요소를 삽입하면 새 검사가 15px 넘침을 감지하는 것도 확인했다. 기간·데이터·DOM 안정성 검사는 기존 조건을 적용했다. [G-01 검사](../../tests/fixtures/g01-screen-stability.mjs)
- G-01 운동 권고의 응답 지연·오류·재조회·닫기와 기존 운동 피드백 검사 16건, 시간·휴식·원판 집중 검사 14건, TypeScript·ESLint·프로덕션 빌드·`git diff --check`가 통과했다. 공통 4175 헬스에 연결되지 않아 iPhone Safari·설치형 PWA의 Safe Area, 움직임 줄이기, VoiceOver, 긴 값과 푸터 전환 검수는 남아 있다.

<a id="work06-closeout"></a>

**2026-12-12 · WORK 06 진행 중량 카드 · 최종 승인 및 마감.** 사용자가 v0.5.1 검수 결과를 최종 승인했다. 일반·디로딩 운동의 공통 `WeightFocus`에 상태별 문구를 적용했다. 원판 준비 상태에서는 문구가 첫 번째 열에서 시작해 빈 가운데 하단 영역까지 사용할 수 있다. 중량 수치, 장비, 조작 영역 및 준비 3열에서 시작 2열로 바뀌는 동작을 유지한다. [화면 명세](../product/ui-ux.md#36-운동-진행--workoutframe--localworkoutflow) · [Preview 검수 경로](../../scripts/review/COMMON-REVIEW.md#work06-weight-card)

v0.5.1의 LEVEL 2에서 FAST 719건, 320·393px 배포용 Preview Chromium 1건, J-02 원판·레이아웃 Chromium 1건, 변경 파일 ESLint와 프로덕션 빌드가 통과했다. WORK 07의 영향 범위 검증 정책에 따라 기능 소스가 같은 v0.6.0 마감에 이 결과를 재사용했다. [WORK 07 최종 승인](reports/WORK07-TEST-OPTIMIZATION.md#2026-12-12-최종-승인)

공통 검수 PC 4175와 LAN HTTPS 4176의 문서, 실행 번들, Service Worker, 릴리스 정보 및 정적 파일 34개의 해시를 대조했다. 공통 검수 릴리스 ID는 `2d13b8c347c3472c6080f45f`이며 별도 로컬 기본 빌드의 ID는 `0fc4cb49ef77ff62b6ce527f`다. 서버의 최신 지원 v0.6.0·최소 지원 v0.4.1과 v0.5.1의 선택 업데이트를 두 경로에서 확인했다. 기존 Spring 클래스패스와 PostgreSQL 18.6의 V73 볼륨을 재사용했으며 Flyway 성공 73건과 데이터 테이블 14개의 배포 전후 지문이 일치했다. 로컬 초기화가 필요 없으며 iPhone Safari와 설치형 PWA의 실기기 적용은 미확인이다. [공통 검수 접속과 승인 이력](../../scripts/review/COMMON-REVIEW.md#work06-weight-card)

<a id="j01-home-actions-status"></a>

**J-01 / F-30·F-38 홈 운동 카드와 시작 조작 · 2026-12-04**

- `HomeView`는 진행 중 카드 바로 아래에 공통 `Button`의 primary 스타일과 일반 START 배치를 사용해 `운동 이어가기`를 표시한다. 요청 중에는 클릭을 잠그고 버튼 크기와 색을 유지한다. 기존 `onResume`에서 저장 확인, 같은 기기 복귀 및 다른 기기의 편집 권한 인계를 처리한다.
- 완료 안내와 FINISH 뒤 판정 대기는 유효한 당일 임시 루틴과 임시 휴식이 없는 기본 일정에 적용한다. 기본 루틴과 같은 ID를 명시적으로 선택하면 기존 상세 캐시와 START 보호를 사용하는 루틴 정보 카드가 열린다. 원래 일정으로 복귀하거나 전체 재로드하면 기본 판정이 적용된다. 활성 홈 탭 재조회는 당일 선택을 유지한다. [제품 결정 10.61](../product/Overload_UI_Decision_Log_v0.9.md#j01-home-actions-decision)
- 393 CSS px Chromium의 프로덕션 앱을 일회용 Spring·Flyway V57에 연결해 Health, ✓·△, 다른 루틴 및 동일 루틴 명시적 선택, 원래 일정 복귀, 탭 재조회와 전체 재로드를 확인했다. 동일 루틴으로 실제 START 1회, 같은 세션 복귀 및 기기 인계 후 writer epoch 증가를 확인했다. 주간 일정과 두 루틴의 API 응답은 조작 전후 일치했다. 변경 전후 캡처는 `logs/j01/`에 저장했다. iPhone Safari와 설치형 PWA는 실기기 검수 범위다.
- 홈 집중 브라우저 검사에서 시작·이어가기의 실제 치수·시각 스타일, 일시적 잠금과 쓰기 불가 상태, 같은 카드 DOM 유지, 임시 휴식과 디로딩 보호를 확인했다. 개발 서버 시작 지연으로 홈 fixture를 빌드해 검사했다. G-01의 F-24 월간 통계 대기 중 페이지 폭 검사 1건은 J-01 적용 전과 적용 후에 동일하게 실패했다. [홈 집중 브라우저 검사](../../tests/fixtures/review/check-home-completion.mjs)

<a id="g01-screen-stability-status"></a>

**G-01 / F-24·F-28·F-39·F-42 공통 화면 안정성 · 2026-12-04**

- 공통 `Button`의 처리 잠금을 재사용한다. 기간과 계정 액션은 300ms 이후 버튼 안에 진행 표시를 띄우며, 공통 새로고침도 같은 안정화 시간을 적용한다. 운동 현황의 전용 기간 스피너를 제거했다. [공통 처리 규칙](../product/ui-ux.md#front18-common-ux) · [결정 10.60](../product/Overload_UI_Decision_Log_v0.9.md#g01-screen-stability-decision)
- F-24 운동 현황은 Overview가 먼저 바뀌면서 일별 추이와 총중량 버튼의 표시가 잠시 사라졌다. 전환 대상 Overview·주간 달성·일별 추이를 확인하고 날짜와 카드·그래프의 값을 함께 공개한다. 성장 추적은 기간과 재조회 키에 따른 분석 화면 재마운트를 제거하고 응답이 확정되면 기간과 승인 이력을 갱신한다. 기간 요청 취소와 계정 경계를 적용한다.
- F-28은 저장 `busy`의 전체 비활성 표현과 정상 저장 중 추가로 나타나는 복구 버튼을 없앴다. 조작한 설정과 그 종속 항목은 즉시 표시하고 버전 충돌과 응답 유실에는 기존 복구 동작을 적용한다. F-42는 일시적 잠금을 공통 버튼으로 표시하며 연결 해제 확인을 처리 결과까지 유지한다. 재인증코드 식별자가 바뀌면 입력값만 초기화한다. 재인증과 마지막 로그인 수단 보호는 기존 계약을 적용한다.
- F-39는 Snapshot ACK와 온라인 재조회로 요청 키가 변할 때 이전 기준 응답이 사라졌다. 계정·세대·세션·편집권 안에서 마지막 확인 근거를 보존한다. 응답의 현재 버전과 화면의 승인값·종목·장비·세트 문맥을 대조하며 X와 확인된 자격 변경은 기존 규칙대로 반영한다.
- 393px 격리 Chromium에서 지연 중 노드 제거, 치수·색상·테두리·불투명도, 중복 전송, 오류 후 재시도, 권고 박스와 하단 푸터를 확인했다. 공통 4175 V57의 실제 Spring 응답으로 운동 현황과 성장 추적, 휴식 알림 읽기, 계정 재조회와 Google 연결 준비를 검증했다. 지연한 응답은 420ms 동안 보류했으며 운동 현황에는 브라우저 네트워크 오류와 실제 조회 재시도를 적용했다. 상태를 바꾸는 회귀와 증량 자격 변경은 격리 표본에서 검증했다. 집중 검사 253건, 기존 피드백 검사 16건, TypeScript·ESLint·프로덕션 빌드·`git diff --check`가 통과했다. iPhone Safari와 설치형 PWA는 실기기 검수 범위다. [회귀 실행기](../../tests/workout-tab-refresh.test.mjs)

<a id="e01-workout-clock-status"></a>

**E-01 / F-14 운동 진행 상단 시간 표시 · 2026-12-04**

- `LocalWorkoutFlow`에서 `sessionTimers`의 `workoutMs`, `accumulatedWeightMs`와 기존 `performingWeight`를 `WorkoutFrame`에 전달한다. 왼쪽에서 두 수치를 동시에 표시하고 기존 강조 조건으로 위계를 바꾼다. 중앙과 오른쪽은 기존 구성과 규격을 사용한다. 고정 시간 바의 높이 예약은 기존 ResizeObserver와 Safe Area 처리가 담당한다. [제품 결정 10.59](../product/Overload_UI_Decision_Log_v0.9.md#e01-workout-clock-decision)
- 계산, 완료 대기와 재개, 로컬 복원·Snapshot·FINISH, 효과음 동작은 각각 기존 계약을 따른다. 관측 웨이트 시간이 없는 별도 디자인 Preview는 해당 합성 모델이 제공하는 전체 시간만 표시한다.
- 격리 Chromium에서 320·393·430 CSS px, 24px 상단 Safe Area, 워밍업·이동·세트 수행·자연 및 수동 휴식 종료·유산소·완료의 정확한 표시와 강조 전환 위치를 확인했다. 휴식 중 홈에서 복귀할 때의 두 시간과 320px에서 100시간을 넘긴 표시를 확인했다. 집중 Node 검사 86건과 기존 유산소 Preview 완료 구간이 통과했다. 검수 캡처는 `logs/preset-review/e01-weight-393.png`, `e01-rest-393.png`, `e01-long-320.png`에 있다. [Chromium 검사](../../tests/fixtures/workout-clock-display-checks.mjs)
- 공통 4175의 Spring 헬스는 응답하지 않았다. 실제 계정의 iPhone Safari·설치형 PWA에서 상단 Safe Area, 세트·휴식 전환과 화면 복귀를 검수한다.

<a id="d02-home-status"></a>

**D-02 / F-04·F-13 홈 운동 완료 안내와 최근 운동 · 2026-12-04**

- `HomePanel`은 주간 Overview의 오늘 날짜·기본 루틴 ID와 주간 타일에서 사용하는 UI 판정을 재사용한다. 공식 분수의 미확인 여부는 UI의 △·✓ 판정과 독립적이다. 완료·휴식 안내는 카드 표면과 내용 높이를 공유한다. 명시적인 루틴 선택의 상세 조회와 START 보호는 [J-01](#j01-home-actions-status)을 적용한다. [제품 결정 10.58](../product/Overload_UI_Decision_Log_v0.9.md#d02-home-decision) · [홈 조작](../product/ui-ux.md#d02-home-ux)
- `WorkoutWorkspace`는 기기에서 확정된 FINISH를 홈에 전달한다. 오늘 기본 루틴의 FINISH ACK와 세션 상세 응답 사이에 홈으로 복귀해도 기존 주간 요청으로 판정을 읽는다. 완료 안내가 이미 확인됐으면 유지하며, 확인된 완료 안내가 없으면 기존 로딩 표시로 응답을 기다린다. 정정·삭제는 기존 기록 revision과 재조회로 반영한다. 활성 일정·루틴을 저장하는 경로와 통계 산식은 기존 계약을 사용한다.
- 홈 `RecentWorkout`은 시각을 두 자리로 표시하며, 운동 시간과 정정 태그의 마크업과 전용 스타일을 정리했다. `RECENT_PERFORMED`의 최신순 최대 3건과 기록 탭의 `SessionRecordCard`는 기존 계약을 사용한다.
- 격리 Chromium의 320·393·430 CSS px에서 기본 상태, ACTIVE 우선, 다른 루틴 START 대상과 쓰기 보호, 임시 휴식·원래 일정·전체 재로드, 주간 판정 보존, FINISH 복귀 지연, 정정·삭제 응답 반영, 홈·기록 카드 차이를 확인했다. A-04를 포함한 활성 탭 검사, 관련 Node 검사 72건, TypeScript·ESLint·프로덕션 빌드와 diff 공백 검사를 통과했다. 합성 데이터 캡처는 `logs/common-ui-preview/d02-recent-before.png`, `d02-recent-after.png`, `d02-completion.png`에 저장했다. [홈 Chromium 검사](../../tests/fixtures/review/check-home-completion.mjs)
- D-01 통합 Preview의 개별 유산소 완료 검사에서 폐기된 `[data-modified]` 탐색 실패를 재현했다. 당시 B-03·B-04의 `dl`과 `data-numeric-value="modified"`를 사용해 정정 시간, 다섯 레이블과 값, 거리 출처, 두 열과 마지막 반 폭을 확인했다. 현재 확인 기준은 [I-01](#i01-cardio-display-status)을 적용한다. [Preview 검사](../../tests/fixtures/workout-review-checks.mjs)
- 공통 4175의 Spring 헬스는 응답하지 않았다. 실제 계정 연동, iPhone Safari·설치형 PWA와 최종 UI 확인은 남아 있다.

<a id="d01-routine-week-status"></a>

**D-01 / F-02·F-03 루틴 정렬과 주간 캘린더 · 2026-12-03**

- FRONT `3c1d7a1` 기준 작업 트리에서 `RoutineCards`의 `전체`를 조회 프리셋의 배정 우선·그룹별 생성 최신순으로 정렬한다. 명시 정렬·배정 필터·요일 잠금을 유지한다. 홈과 루틴은 가로 타일의 텍스트 레이아웃을 공유하고, 홈 주간 일정·최근 운동과 운동 현황은 공통 달성 상태색을 사용한다. 당시 공통 윤곽의 홈 적용은 [H-01](#h01-week-appearance-status)에서 갱신했다. [제품 결정 10.57](../product/Overload_UI_Decision_Log_v0.9.md#d01-routine-week-decision) · [화면 조작](../product/ui-ux.md#front18-stage8-ux)
- 격리 Chromium에서 01~04 전환, 명시 정렬·배정 필터·요일 잠금과 해제, 쓰기 요청 0건, 상태색·오늘과 선택·말줄임·홈 상세 유지 및 320·393·430px을 확인했다. 집중 검사 58건, 루틴 UI 회귀, 프리셋·홈 캘린더 구간, TypeScript, ESLint, 프로덕션 빌드와 diff 공백 검사를 통과했다. 통합 Preview 실행은 프리셋·홈 캘린더 확인 이후 운동 진행 검증에서 요소를 찾지 못해 종료됐다. 로컬 변경 전후 PNG와 계산 스타일 기록은 `logs/d01/`에 있다.
- 공통 4175의 Spring 헬스는 응답하지 않았다. 실제 계정 연동, iPhone Safari와 설치형 PWA의 확인, 최종 UI 승인은 대기 중이다.

<a id="c03-record-search-status"></a>

**C-03 / F-10·F-18 전체 운동 이력 검색 · 2026-12-03**

- 전체 운동 이력은 루틴 후보와 실제 수행 운동 후보를 날짜 제한 없이 조회한 뒤 선택한 키로 세션 결과를 읽는다. 후보와 기록은 독립 커서를 사용한다. 운동별에 기존 6개 부위 태그를 적용하고 선택한 월·범위·부위를 보존한다. 후보 변경과 종료 시 진행 중인 읽기를 취소한다. [제품 결정 10.56](../product/Overload_UI_Decision_Log_v0.9.md#c03-record-search-decision) · [서버 계약](../../../overload-server/docs/api/workout-sessions.md#종료-운동-목록)
- FRONT 집중 검사 68건, ESLint, TypeScript와 프로덕션 빌드를 확인했다. 일회용 V57 PostgreSQL과 실제 Spring·Chrome에서 빈 루틴·운동 검색, 루틴 후보 22건의 두 페이지 연결, 선택 월 밖 루틴 2건과 웨이트·유산소 각 1건, 부위 태그·늦은 응답 무시·상세 복귀·X의 월 복귀를 확인했다. 320·393·430·1280 CSS px에서 가로 넘침이 없었다. 393px 빈 검색·부위 태그 캡처는 C-03 실행 로그에 저장했다. [실제 브라우저 실행기](../../tests/fixtures/verify-c03-record-search.mjs)
- 공통 4175 게이트웨이는 상태 점검에서 응답하지 않았다. iPhone Safari·설치형 PWA와 최종 UI 검토는 대기 중이다. 두 저장소의 변경은 작업 트리에 있다.

**B-02-R / F-06·F-07 유산소 실제 활동 시간 · 2026-12-03**

완료 검토에서 일시정지를 제외한 원시 타이머를 반올림한다. IndexedDB 복원과 고정 Snapshot·FINISH, 기록 정정은 동일한 정수 초 계약을 검증한다. 확정 시간·측정 입력은 저장 대기 중 보호하고, 타이머가 재개되면 다시 확인한다. 계산 거리는 확정 시간을 사용한다. [제품 결정 10.53](../product/Overload_UI_Decision_Log_v0.9.md#b02-cardio-time) · [서버와 V57 제약](../../../overload-server/docs/api/cardio-actual-measurements.md#b-02-r-유산소-시간-계약)

B-02-R에서 FRONT 전체 회귀 862건과 ESLint·TypeScript·프로덕션 빌드가 통과했다. 격리 Chrome·Spring·PostgreSQL에서 원본 1124ms의 자동 1초 → 직접 2초 → 자동 1초, 계산 거리, IndexedDB 재시작 복원, 고정 Snapshot·FINISH 재전송, 계정·편집권 경계를 검증했다. iPhone Safari와 설치형 PWA 실기기 검수는 남아 있다. [유산소 실측 계약](../../../overload-server/docs/api/cardio-actual-measurements.md)

<a id="b03-cardio-actual-status"></a>

**B-03 / F-05·F-08 유산소 실제값과 원복 UI · 2026-12-03**

- 당시 개별 완료와 종료 요약·기록 상세의 실제값 행을 `CardioRecordedMetrics`로 통합했다. 지원 필드, 거리 정밀도, 미입력과 실제 0, 삭제 예정 표시를 보존했다. 현행 배치와 거리 출처 표시 범위는 [I-01](#i01-cardio-display-status)을 따른다.
- 완료 확인과 종목별 기록 정정은 `CardioTimeField`를 공유한다. 시간 편집을 열 때 자동 측정 원본과 원복 조작이 표시된다. 완료 확인은 `시간 적용`, 기록 정정은 기존 인라인 초안과 `변경사항 저장`을 사용한다. B-02-R의 원복 조건과 PATCH 계약, 정정 감사 이력을 유지한다. [제품 결정 10.54](../product/Overload_UI_Decision_Log_v0.9.md#b03-cardio-actual-ui) · [실제값과 원복 조작](../product/ui-ux.md#b03-cardio-actual-ux)
- 격리 Chromium에서 320·393·430px의 개별 완료·종료 요약·기록 상세를 54개 화면 조합으로 확인했다. 자동 원본 1124ms의 1초 → 직접 2초 → 자동 1초, 계산 거리와 시간 강조, 499ms·24시간 초과의 원복 제한, 정정·원복 PATCH를 합성 데이터로 검증했다. `workout-feedback-ui`와 `workspace-boundary`의 해당 회귀, IndexedDB 고정 Snapshot·FINISH, 관련 자동 검사 34건, TypeScript·ESLint·프로덕션 빌드가 통과했다. Windows의 종합 검사는 새 Vite 캐시와 짧은 전용 Chrome 프로필 경로의 복제본에서 확인했다.
- 당시 공통 4175 및 실기기 실행과 사용자 최종 화면 검토는 별도 범위였다. [B-04](#b04-cardio-grid-status)는 이후 시연 이력이다.

<a id="b04-cardio-grid-status"></a>

**B-04 / F-19 유산소 실제값 가변 2열 · 2026-12-03**

- 당시 개별 완료·종료 요약·과거 기록 상세에 공통 2열을 적용했다. 가로 구분선은 행을 이었으며, 세로 구분선은 오른쪽 셀이 있는 행에 생겼다. 마지막 홀수 항목은 왼쪽 반 폭에 배치했다. [당시 제품 결정 10.55](../product/Overload_UI_Decision_Log_v0.9.md#b04-cardio-grid-decision) · [현행 화면별 표현](#i01-cardio-display-status)
- B-03 격리 Chromium을 재사용해 320·393·430px, 세 화면, 일곱 표본의 63개 조합에서 행·구분선·라벨·0과 미입력·거리 출처·줄바꿈·가로 넘침을 확인했다. 24:00:00과 499.123456km 표본, 정정 강조·시간 원복·정정 PATCH·고정 IndexedDB Snapshot과 FINISH를 검증했다. Chromium 두 검사 22건, 관련 Node 테스트 82건, TypeScript·ESLint·프로덕션 빌드·`git diff --check`를 통과했다. Windows의 Chromium 검사는 짧은 전용 프로필과 격리 Vite 캐시의 복제본에서 실행했다. `OVERLOAD_CAPTURE_CARDIO_GRID=1`로 다섯 종목의 세 화면과 320px 긴 값 표본을 `logs/b04-cardio`에 캡처했다. [브라우저 검사](../../tests/workspace-boundary.test.mjs)
- 당시 단계 A를 적용했다. 단계 B의 홀수 행 시연안은 이후 [I-01 결정](../product/Overload_UI_Decision_Log_v0.9.md#i01-cardio-display-decision)에서 진행 중 완료의 표시 규칙으로 확정했다. 공통 4175 및 실기기 검수의 현재 상태는 [I-01 현황](#i01-cardio-display-status)을 따른다.

<a id="b05-cardio-integration-status"></a>

**B-05 / 그룹 B 대표 통합 검증 · 2026-12-03**

- FRONT `9a5de9b` 프로덕션 빌드, BACKEND `c15c458`, Flyway V1~V57을 적용한 일회용 PostgreSQL 18.6에서 기존 `cardio` 실행기로 트레드밀 한 건을 검증했다. Chrome 393 CSS px에서 실제 측정과 완료 확인, IndexedDB와 고정 Snapshot·FINISH, 개별 완료, 종료 요약, 기록 탭에서 상세 조회, 시간 정정과 자동 원복이 이어졌다. 테스트 전용 실행기에 트레드밀 표본과 화면 회귀 검사를 추가했다. 제품 변경과 추가 제품 결함은 없었다. FRONT 빌드와 BACKEND 검증 클래스패스 컴파일이 성공했고, 전체 회귀 수치는 위 각 단계의 기존 기록을 적용한다. [대표 실행기](../../tests/fixtures/verify-v22-pwa.mjs)
- 타이머 원본은 `1124 ms`로 유지됐다. 실제 시간의 DB 값은 `1000 → 2000 → 1000 ms`, 화면은 `0:01 → 0:02 → 0:01`, 계산 거리는 `0.002222 → 0.004444 → 0.002222 km`로 일치했다. 세 화면 모두 지원 항목 다섯 개, 마지막 `실제 경사도 2.5 %`의 왼쪽 반 폭, 행 전체 가로 구분선과 짝이 있는 행의 세로 구분선을 확인했다. 시간 편집에서 자동 측정 원본을 확인했고, 읽기 상태에서 원본과 원복 문구가 숨겨졌다. 정정한 시간만 강조됐으며 원복 뒤 강조가 해제됐다. 격리 Chrome·Spring·PostgreSQL은 종료했다.
- B-01은 기존 유산소 동작 확인을 마쳤고 B-02의 초기 시간 검증은 B-02-R의 정수 초 단일 계약으로 이어졌다. B-03 공통 실제값·시간 편집과 당시 B-04 가변 2열을 대표 통합으로 확인했다. 현행 배치와 iPhone Safari·설치형 PWA 검수 상태는 [I-01 현황](#i01-cardio-display-status)을 따른다. [유산소 실측 계약](../../../overload-server/docs/api/cardio-actual-measurements.md)
- 이 PC의 공통 4175는 중지 상태다. `check --port 4175 --lan 192.168.0.3`은 통과했으나 현재 포인터의 DB는 V40이며 이전 문서의 V55 환경은 이 PC에서 식별하지 못했다. 공통 V57 앱 기동과 기존 계정 검수는 대상 확인 및 필요한 마이그레이션 승인 이후에 진행한다. [현재 공통 환경과 확인 절차](../../../overload-server/docs/engineering/test-environment.md#b05-common-review)

**A-01 / F-16 진행 운동의 이전 수행 재조회 · 2026-12-02**

FRONT `ba6f56a`의 작업 트리에서 진행 화면의 참고값과 세트 완료를 수정했다. BACKEND 기준은 `0b36f5c`다. [숫자 입력 동작](../product/ui-ux.md#312-공통-숫자-입력) · [조합별 최근 수행 조회 계약](../../../overload-server/docs/api/workout-sessions.md#조합별-최근-수행-조회)

- 같은 계정·데이터 세대·세션·편집 기기·writerEpoch 안에서 각 항목의 조회 조건이 일치할 때만 마지막 유효 응답을 유지한다. 과거 기록의 변경과 재연결은 재조회 계기다. 진행 운동의 Snapshot ACK는 과거 기록을 바꾸지 않으므로 [실패한 조회만 다시 시도한다](#release-2-read-audit). 일시적 실패는 확인한 값을 유지하고, 권한·소유권·세대 오류와 유효하지 않은 응답은 후보를 해제한다. 최초 조회의 미확인 중량, 정상적인 기록 없음에 따른 0kg, 실제 수행한 0kg은 구별한다.
- 웨이트 화면과 완료가 같은 우선순위로 편집 중 초안, 보존한 초안, 현재 중량·같은 순번의 이전 반복수, 목표 반복 범위 중앙값을 적용한다. 완료 시 검증한 값을 저장 대기 중 유지한다. 그 사이 같은 세트의 명시적 초안이 달라지면 최신 초안을 보존하고 다시 확인하도록 한다. 유산소 시간·경사도는 이전 수행 조회의 대상 필드에 속하지 않는다.
- 격리 Chromium의 실제 운동 화면·로컬 컨트롤러·전용 IndexedDB에서 변경 전 `6 → 8 → 6회`와 완료 기록·고정 Snapshot의 8회를 확인했다. 수정 후 세 시점의 표시, 완료 기록과 Snapshot이 모두 6회였고 직접 입력한 11회도 보존됐다. 신규 진행 중량과 맨몸 추가 부하는 2.500001kg 원시값을 보존했다. 유산소 거리·속도·심박 후보는 재조회 중 유지됐으며, 미확정 거리·속도는 완료 기록에서 NULL, 직접 확정한 심박과 경사도는 121 BPM과 0%였다. [재현·회귀 검사](../../tests/recent-workout-input.test.mjs)
- 신규 Chromium 검사 51/51건(상위 검사 포함), 관련 기존 자동 검사 323/323건, TypeScript·프로덕션 빌드와 ESLint 통과. 기존 종합 Chromium 검사 2개는 시간 초과로 실패했다. `record-quality`는 첫 홈 문서의 로드 완료 대기, `workspace-boundary`는 초기 운동 분석 메뉴 준비 대기에서 중단됐다. 4175 health 접속은 연결 거부였다. 실제 Spring 저장, iPhone Safari 및 설치형 PWA 실기기 검증은 이번 결과에 포함하지 않는다.

**A-02 / F-16 과거 기록 상세 캐시 · 2026-12-02~03**

- FRONT `ff1bcbb`(A-01), BACKEND `0b36f5c`에서 시작했다. 목록 선택과 브라우저 이력 복귀 시 현재 탭의 목록 행에서 버전을 확인하고, 같은 계정·세대·기록·버전의 상세와 변경 이력을 기존 12건 메모리 캐시에서 읽는다. 같은 버전의 승인 이력을 이미 확인했다면 해당 카드도 읽기 전용으로 복원한다. [화면 동작](../product/ui-ux.md#workout-record-batch-ux)
- 일시적 조회 실패에는 유효한 본문과 재시도를 제공한다. 더 높은 버전을 확인하면 이전 묶음을 숨기고 현재 상세에 맞는 중량 검토를 기다린다. 권한 상실·잘못된 상세 응답·삭제 확인은 캐시를 해제한다. 쓰기는 현재 조회 결과·편집권·미확정 요청으로 판정한다. FINISH 직후에는 기존 종료 확인과 요약 준비 절차를 거친다.
- 격리 Chromium에서 지연 응답 전후를 비교했다. 수정 전에는 본문 DOM에 `60kg × 7회`가 있어도 `hidden`과 전체 스켈레톤이 적용됐다. 수정 후 같은 데이터에서 첫 표시와 완료 시 제목 상단은 모두 96.39 CSS px였다. 승인 이력이 있는 표본에서 스크롤 80px, 수행 행 상단 459.70px, 본문 높이 642.50px가 유지됐고 본문 교체·숨김은 0회였다. 상세·변경 이력·중량 검토는 각각 한 번 조회했다. [브라우저 회귀 검사](../../tests/record-detail-cache.test.mjs)
- 최종 격리 자동 검사 469/469건(상위 검사 포함). A-02 전용 Chromium 50건, A-01 Chromium 51건, `record-quality`·`workspace-boundary`·`workout-feedback-ui` Chromium 21건(실제 Workspace 카드 재선택과 버전 변경 후 앞으로가기 추가 검사 포함), 기록·중량·정정·FINISH/ACK·계정·탐색 등 관련 기존 검사 347건이 통과했다. 오류 응답 뒤 고정 정정 요청을 중복 전송하지 않고 기존 이력으로 확인하는 회귀도 포함한다. TypeScript, ESLint, 프로덕션 빌드와 `git diff --check`를 검증했다. 실제 Spring·DB, iPhone Safari 및 설치형 PWA 실기기 검증은 수행하지 않았다.

**A-03 / F-12 활성 탭 재터치 중복 GET · 2026-12-03**

- FRONT `1a17f68`(A-02)와 BACKEND `0b36f5c`에서 시작했다. 기존 탭별 재조회 가드를 통과한 뒤 운동 설정을 갱신한다. 공유 조건과 쓰기 경계는 [탭 재조회와 앱 전체 재로드](#front18-refresh-protection)를 적용한다.
- 실제 AppShell·Workspace·Controller를 실행한 격리 Chromium에서 지연 응답 중 홈 재터치 4회의 운동 설정 GET은 4건에서 1건으로 줄었고 루틴 목록 GET은 1건이었다. 설정 응답만 먼저 완료된 후 1회 더 눌렀을 때 설정 GET 누계는 5건에서 1건으로 줄었다. 루틴·기록·설정에서도 같은 5회 조작으로 설정 GET이 각각 5건에서 1건으로 줄었으며, 루틴 목록·진행 세션, Overview·최근 기록, 계정 요약은 각 탭에서 기존대로 1회 갱신됐다. [Chromium 회귀 검사](../../tests/workout-tab-refresh.test.mjs)
- 완료 후 새 재조회 1건, 실패 후 재시도 1건, 온라인 이벤트와 재터치의 합계 2건에서 1건, START 직전 별도 GET 1건과 고정 START POST 1건을 확인했다. 스크롤·필터·임시 선택과 History가 유지됐고, 접힌 탭의 첫 조작은 펼치기였으며, 기록 하위 화면에서 루트 복귀 후 앞으로가기로 검색어가 복원됐다.
- Controller 검사에서 설정 PATCH 결과를 확인하는 별도 GET 1건, 이전 응답의 반영 차단, 계정·세대·연결 복구 시 각각 이전 GET 1건과 새 GET 1건을 확인했다. 재조회 실패 뒤에도 마지막 유효 설정과 재시도 경로를 사용할 수 있었다. [Controller 회귀 검사](../../tests/workout-online.test.mjs)
- 전체 자동 검사 820/820건(상위 검사 포함), A-03 Chromium 22건과 Controller 6건, A-01 Chromium 51건, A-02 Chromium 50건, 종합 Chromium 21건이 통과했다. TypeScript·ESLint·프로덕션 빌드와 `git diff --check`를 확인했다. 실제 Spring·일회용 PostgreSQL 통합 검사는 61/61건 통과했다. Flyway V55 격리 브라우저에서도 루틴 재터치 4회에 설정·루틴 목록 GET이 각각 1건, 완료 뒤 설정 GET이 1건이었다. PATCH 응답 유실을 주입하자 서버에 PATCH 1건과 확인 GET 1건이 도달했고, 증가한 버전의 새 휴식 시간이 화면에 표시됐다. iPhone Safari와 설치형 PWA 실기기 검증은 미실행이다. [격리 환경](../../../overload-server/docs/engineering/test-environment.md#v55-자동-테스트와-일회용-브라우저-fixture)

**A-04 / F-16 비활성 홈과 기록의 표시 조회 · 2026-12-03**

- 기준선은 FRONT `1a17f68`에 미커밋 A-03을 포함한 작업 트리와 BACKEND `0b36f5c`였다. 활성 탭과 상위 화면의 가시성은 `WorkoutWorkspace`에서 계산한다. 홈은 해당 화면에서 사용하는 오늘의 루틴 상세, 주간 Overview, 최근 수행을 표시 시점에 읽는다. 기록 목록과 Overview도 화면이 표시될 때 해당 조회 조건으로 읽는다. 각 화면의 마운트와 탐색 상태는 유지한다.
- 루틴 버전, 일정 적용 버전, 운동 기록 변경과 기존 탭 재조회는 기존 revision 및 요청 키를 계속 갱신한다. 숨겨진 동안의 요청 키가 달라지면 복귀 시 최신 키를 사용한다. 같은 계정·데이터 세대·기간에서 확인한 본문은 재검증 동안 유지하며, 같은 키의 완료 결과는 탭 왕복 시 재사용한다. 홈과 기록의 동일 조건 Overview는 이미 진행 중인 요청을 공유한다. 요청 키 교체·계정 경계·언마운트 시 이전 Overview를 취소하고, 홈 최근 운동 등의 화면 전용 요청은 이탈 시 취소한다. 삭제가 확인되면 서버 목록 응답을 기다리는 동안에도 현재 계정·세대의 표시 목록에서 해당 행을 제외한다.
- 공유 루틴 목록, ACTIVE 확인, 주간 일정·디로딩, START 직전 설정, PATCH 결과 확인과 Snapshot·FINISH/ACK는 기존 보호 경로로 동작한다. 홈의 디로딩 추천 분석은 일정·보호를 확인하는 공유 훅의 읽기 주기에 남겨 뒀다. 설정 요약은 복귀 시 `GET /api/v1/auth/session` 2회로 계정 소유권을 검사하고 `GET /api/v1/auth/identities`, `GET /api/v1/auth/reauth/email/contact`, `GET /api/v1/auth/devices`를 각각 1회 실행한다. 별도 기기에서 달라질 수 있는 데이터에 현재 계약의 검증자나 변경 표지가 없어 이 재검증을 유지한다.

| 실제 V55 Chromium 구간 | HTTP 요청 | 변경 전 | 변경 후 |
|:--|:--|--:|--:|
| 홈 → 루틴 단순 이동, 기록 → 홈 단순 복귀 | 화면 데이터 GET | 각 0 | 각 0 |
| 루틴 활성 탭 재터치 | `GET /api/v1/statistics/overview`와 `GET /api/v1/workout-sessions/closed?view=RECENT_PERFORMED&limit=3` | 각 1 | 각 0 |
| 같은 재터치 | 루틴 목록·운동 설정·ACTIVE·주간 일정·현재 디로딩 및 디로딩 분석 GET, 세션 확인 GET | 각 1, 세션 2 | 각 1, 세션 2 |
| 재터치 후 홈 복귀 | 주간 Overview와 `RECENT_PERFORMED` GET | 각 0 | 각 1 |
| 첫 기록 탭 진입 및 기록 재터치 | 주간 Overview와 `RECENT_7_DAYS` GET | 각 1 | 각 1 |
| 루틴 생성 후 루틴 탭 재검증 | `POST /api/v1/routines` 및 숨겨진 홈·기록의 Overview, `RECENT_PERFORMED`, `RECENT_7_DAYS` GET | POST 1, GET 각 1 | POST 1, GET 각 0 |
| 일정 배정 후 루틴 탭 재검증 | `PUT /api/v1/weekly-schedule/presets/{id}/assignments` 및 숨겨진 주간 Overview, 홈 최근 운동·기록 최근 7일 GET | PUT 1, GET 2·1·1 | PUT 1, GET 0·0·0 |
| 일정 배정 뒤 홈 복귀 | 배정 루틴 상세, 주간 Overview, 홈 최근 운동 GET | 각 0 | 각 1 |
| 루틴 수정·공식 중량 승인 후 루틴 탭 재검증 | `PUT /api/v1/routines/{id}` 및 숨겨진 Overview, 홈 최근 운동·기록 최근 7일 GET | PUT 1, GET 각 1 | PUT 1, GET 각 0 |
| 루틴 삭제부터 홈 복귀까지 | `DELETE /api/v1/routines/{id}` 및 Overview, 홈 최근 운동·기록 최근 7일 GET | DELETE 1, GET 2·1·2 | DELETE 1, GET 1·1·0 |
| FINISH와 종료 요약 표시 | `POST /api/v1/workout-sessions/{id}/finish` 및 숨겨진 Overview, 홈 최근 운동·기록 최근 7일 GET | POST 1, GET 2·2·1 | POST 1, GET 0·0·0 |
| FINISH 후 홈 복귀 | 주간 Overview와 홈 최근 운동 GET | 각 0 | 각 1 |
| 기록 정정 후 기록 탭 재조회 | `PATCH /api/v1/workout-sessions/{id}/records`, Overview, 기록 최근 7일 GET | 각 1 | 각 1 |
| 기록 상세에서 전체 기록 삭제 확정 | `DELETE /api/v1/workout-sessions/{id}` 및 숨겨진 Overview, 홈 최근 운동·기록 최근 7일 GET | DELETE 1, GET 각 1 | DELETE 1, GET 각 0 |
| 기록 삭제 뒤 각 목록으로 복귀 | 기록의 Overview와 최근 7일, 홈의 Overview와 최근 운동 GET | 각 0 | 각 1 |
| 설정 첫 진입 및 카탈로그에서 복귀 | 세션·로그인 수단·연락처·기기 GET | 2·1·1·1 | 2·1·1·1 |
| 휴식 설정 저장과 PATCH 응답 유실 복구 | `PATCH /api/v1/workout-settings`와 결과 확인 GET | 각 1 | 각 1 |

- API 대역 Chromium에서 지연 중 캐시 표시, 실패 후 재시도, 거부된 응답의 표시 제거, 화면 이탈 뒤 늦은 응답 취소, 날짜·주차 경계 및 가시성 복귀, 설정의 연락처·수단·기기 변경 반영을 검증했다. 실제 Spring 및 일회용 PostgreSQL에서는 Flyway 55개, 합성 OTP와 표의 요청을 계측했다. 삭제 후 목록 응답을 지연했을 때 이전에는 삭제한 행이 표시됐으며 수정 후에는 복귀 즉시 제외됐다. 마지막 캐시 행을 삭제한 경우 서버 목록 응답을 받은 뒤 빈 상태를 표시한다. `sync`·`finish`·`boundaries` 실연동 검사와 Backend 통합 검사 915/915건이 통과했다. [Chromium 요청 및 회귀 검사](../../tests/workout-tab-refresh.test.mjs) · [격리 환경](../../../overload-server/docs/engineering/test-environment.md#v55-자동-테스트와-일회용-브라우저-fixture)
- 최종 FRONT 자동 검사 837/837건(상위 검사 포함), 탭 재조회 Chromium 38/38건(A-03·A-04), A-01·A-02와 종합 Chromium 21/21건, TypeScript·ESLint·프로덕션 빌드·`git diff --check`가 통과했다. 일정 순환 및 디로딩의 서버 경합은 Backend 통합 검사에서, PWA 복귀에서의 일자 변경과 운동 시작 제한은 API 대역에서 검증했다. iPhone Safari와 설치형 PWA 실기기 검증은 미실행이다.

<a id="release-2-read-audit"></a>

**2차 배포 전 구 호환 코드·비효율 정리 · 2026-12-26**

FRONT `3305b6a`, BACKEND `aefa1e3`에서 시작했다. 정식 배포 전 개발 단계에만 있던 형식과 사용하지 않는 코드를 제거했다. 화면 동작, API 응답과 DB 스키마는 바꾸지 않았다.

- 운동 저장소는 IndexedDB v5만 연다. v2~v4 복구 경로와 `/?app-recovery=1` 주소를 제거했다. 진행 운동·미전송·종료 결과의 보호와 `/app-recovery.html`은 그대로다. [업데이트 규칙](pwa-updates.md)
- 중요도가 없는 공지와 옛 유산소 활동 ID를 받아 주던 변환을 제거했다. 서버 계약에 맞지 않는 공지는 응답 오류로 처리한다.
- 어떤 화면도 쓰지 않던 컴포넌트·아이콘·스타일·글꼴 파일과 이전 `/ui-foundation` 미리보기를 제거했다.
- 종료 기록의 확인 버튼을 빠르게 두 번 누르면 저장에 성공한 뒤 오류가 보이던 문제를 고쳤다. 저장하는 동안에는 두 번째 입력을 받지 않는다.
- 서버는 구 일정 해석과 운동별 반복 조회를 제거하고, 운동 조회가 만료 대상이 있을 때만 쓰기 잠금을 잡는다. [서버 현황](../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황)

화면 Preview의 351개 상황을 정리 전후로 열어 요소별 적용 스타일을 비교했다. 삭제한 아이콘 두 개가 아이콘 목록에서 빠진 것 외에 차이가 없었다. 1차 배포판 v0.15.48 빌드에서 진행 운동이 있는 필수 업데이트, 선택 업데이트, 디로딩 중 업데이트가 저장 내용을 유지했다. iPhone 실기기는 확인하지 않았다.

<a id="release2-recovery-status"></a>

**불러오기 실패 표시 통일 · 2026-12-28**

실패 화면의 [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-feedback-visual)과 [표시 기준](../product/ui-ux.md#front18-feedback)을 새로 정하고 앱 전체에 적용했다. 서버 응답과 저장 방식은 바꾸지 않았다.

- 화면마다 다르던 실패 카드와 안내를 [`ReadError`](../../src/components/common-ui/ContentFeedback.tsx) 하나로 모으고 이전 부품을 제거했다. 공지사항, 라이선스와 운동 불러오기 실패도 포함한다.
- 구역이 실패해도 해당 제목과 카드를 유지한다. 주간 근육 계획은 빈 상자 아래에 따로 표시하던 오류를 `계획 세트 분포` 안으로 옮겼다.
- 공지 상세의 다시 시도가 같은 내용을 두 번 조회하던 문제를 고쳤다.
- 밑줄 링크였던 오류 상세를 [`ErrorDetails`](../../src/components/common-ui/ErrorDetails.tsx)에서 [같은 줄의 `자세히`](../product/ui-ux.md#prelaunch-error-details-ux)로 바꾸고 홈·루틴·로그인·재인증·업데이트·설정·운동 저장·앱 오류 화면에 적용했다. 운동 저장 상태의 접이식 상세와 운동 불러오기 실패의 모달은 제거했다.
- 안내와 오류에 붙은 버튼을 [`NoticeButton`](../../src/components/common-ui/NoticeButton.tsx)으로 [통일](../product/Overload_UI_Decision_Log_v0.9.md#notice-button-decision)하고 흰색 `recovery` 버튼을 제거했다. `RefreshButton`의 `retry`도 이 부품을 쓴다.
- 사용 가이드(`GuideSettings`)는 온보딩 작업과 겹쳐 합칠 때 바꾼다.

화면 Preview의 376개 상황과 관련 단위·Chromium 검사를 확인했다. 실패 화면은 320·390px에서 제목과 버튼이 한 줄로 들어간다. iPhone 실기기는 확인하지 않았다.

**막힌 상태의 복구와 문구 통일 · 2026-12-27**

[결정](../product/Overload_UI_Decision_Log_v0.9.md#release2-recovery)을 적용했다. API 응답 형식과 DB 스키마, IndexedDB 버전은 바꾸지 않았다. 앱 버전은 검수 번들을 제공하지 않아 유지한다.

- 거절되거나 2시간이 지난 START를 정리하고 `시작 취소`를 제공한다. 서버 상태를 확인하지 못하면 고정 요청을 유지한다.
- 거절된 FINISH는 서버의 ACTIVE 상태와 같은 revision을 확인한 뒤에만 푼다. 풀리면 데이터 저장 상태를 자동으로 펼쳐 이유를 보여 준다.
- 분리 보관한 운동을 [`KeptWorkouts`](../../src/features/workout-online/KeptWorkouts.tsx)에서 확인하고 지운다.
- 서버 세대가 더 낮으면 [`RestoredServer`](../../src/features/workout-online/RestoredServer.tsx)의 확인을 거쳐 기기 기록을 지운다. 검수 전용 복구 코드는 제거했다.
- 기기 시계의 작은 차이는 [`session-clock`](../../src/features/workout-local/session-clock.ts)에서 맞춘다.
- 직접 만들기 어려운 이 상태들은 [화면 Preview](#common-preview)의 `오류·제보`에 시작 미확인, 종료 거절, 저장하지 못한 운동, 이전 상태의 서버, 데모·로그인 종료로 나누어 넣었다.
- `src`의 화면 문구를 해요체로 통일하고 고객지원의 공지사항을 제거했다.

관련 단위 검사, 실제 IndexedDB 검사와 변경된 화면의 Chromium 검사를 실행했다. `exercise-detail-navigation` 2건, `routine-ui` 1건, `workout-tab-refresh` 2건, `workout-feedback-ui` 1건과 `preset-review` 2건은 변경 전 커밋에서도 같은 위치에서 실패한다. iPhone 실기기는 확인하지 않았다.

**오류 화면에서 벗어나지 못하던 문제 · 2026-12-27**

1차 배포판에서 닫힌 공개 체험이 같은 오류 화면을 반복한 원인을 고치고 같은 유형의 화면을 점검했다. 배포하지 않았다.

- 닫힌 공개 체험과 만료된 일반 로그인은 이유를 표시하고 시작·로그인 화면으로 돌아간다. [인증](authentication.md#work-02-f-03-공개-demo-이용-시간)
- 로그인 상태를 확인하지 못한 화면에서도 보호할 작업이 없으면 필수 업데이트를 적용한다. [업데이트](pwa-updates.md)
- 운동 정보를 처음 불러오지 못했을 때 본문의 새로고침과 겹치던 `로그인 상태 다시 확인`을 뺐다.
- 앱 화면을 열지 못했을 때 미전송 기록이 없음을 확인하면 `앱 다시 열기`를 표시한다. 확인할 수 없으면 기존 안내만 둔다. [오류 UX 정책](reports/WORK11-PHASE-D-ERROR-UX-POLICY.md)
- 편집 잠금, 세션 상세, 보안 정보처럼 내부 동작을 설명하던 오류 문구를 상황과 할 일로 바꿨다.

서버 DB를 이전 백업으로 되돌린 경우의 복구는 [막힌 상태의 복구](#release2-recovery-status)에서 정했다.

**2차 배포 전 공통 UI·연결·업데이트 점검 · 2026-12-26**

위 정리에 이어 진행했다. API 응답과 DB 스키마는 바꾸지 않았다.

- ON/OFF 스위치를 공통 [`Switch`](../../src/components/common-ui/Switch.tsx)로 모았다. 알림·편의 기능, 루틴 파일 내보내기, 디로딩 분석과 주간 근육 계획이 사용한다. 주간 근육 계획의 `근성장 추천`과 `0세트 포함`은 따로 만든 모양이었으며 이제 다른 스위치와 같다.
- 직접 만든 버튼과 오류 문구 중 공통 모양과 같은 것은 `Button`과 `StatusNotice`를 사용한다. 달력 날짜, 필터 태그와 휴식 알림 시간 선택은 승인된 별도 규격이 있어 유지한다.
- 앱 시작 시 진행 운동을 카탈로그·설정과 함께 조회한다. 이전에는 나머지 조회가 모두 끝난 뒤 시작했다. 로그아웃 보호 확인은 카탈로그 전체 대신 계정 범위만 조회한다.
- 성장 추적을 연 뒤 다른 탭을 누르면 앞선 탭으로 이동하던 문제를 고쳤다. [탭 전환](screen-transitions.md)
- 업데이트가 느린 연결에서 실패로 표시되거나 다운로드 중 앱을 막던 문제, 보호할 작업이 있을 때 저장소를 계속 읽던 문제, 오래된 캐시가 쌓이던 문제를 고쳤다. [업데이트 동작](pwa-updates.md)
- 서버의 디로딩 선택, 루틴 파일 내보내기와 통계 조회의 반복 조회를 줄였다. [서버 현황](../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황)

업데이트 시나리오 37건과 v0.15.48에서 현재 빌드로 올라오는 3건, 시작·운동 복원·설정 화면과 관련 단위 검사를 통과했다. 영향받는 Preview 화면은 전후 이미지를 비교했다. iPhone 실기기는 확인하지 않았다.

**2차 배포 전 화면 전환·호출·보안 점검 · 2026-12-26**

FRONT `ceaccda`, BACKEND `1b9b5e1`에서 시작했다. 프로덕션 빌드와 응답을 지연시킨 API 대역을 연결한 격리 Chromium에서 동작별 요청 수와 화면의 중간 상태를 기록했다.

- `recordsRevision`은 기존처럼 모든 기록 변경에서 증가한다. `progressSaves`는 그중 진행 운동 저장으로 증가한 횟수다. 주간 일정, 디로딩 상태·분석, 이전 수행 조회는 두 값의 차이로 재조회 시점을 정한다. 서버는 종료된 세션으로 이전 수행을 계산하며 세트 저장으로 일정과 디로딩 분석이 바뀌지 않는다. 저장이 확인됐을 때 이전 수행 조회가 실패 상태이면 한 번 다시 시도한다.
- 종료는 서버의 종료 상세를 확인한 `observeSession`이 과거 기록의 변경으로 알린다. 종료 ACK와 상세 확인이 각각 일정을 다시 읽던 중복을 없앴다.
- 기록 요약은 성장 추적과 주간 근육 계획에서 돌아올 때 같은 요청 조건의 완료된 주간 Overview를 사용한다. 완료하지 못했거나 실패한 조회는 다시 시도한다.
- 내 계정에서 설정으로 돌아오면 마지막으로 확인한 이메일·로그인 수단·기기 수를 표시한 채 다시 확인한다. 계정 상세에서 새로 확인한 이메일과 로그인 수단은 먼저 반영한다. 이전에는 요약이 빈 화면을 거친 뒤 채워졌다.

| 동작 | 변경 전 요청 | 변경 후 요청 |
|:--|--:|--:|
| 운동 중 세트 완료 저장 | 13 | 6 |
| 준비운동 완료 | 14 | 7 |
| 운동 종료와 요약 표시 | 19 | 15 |
| 성장 추적·주간 근육 계획에서 기록 요약으로 복귀 | 1 | 0 |

- 세션 확인 GET, 쓰기 전 CSRF 발급, START 직후 상세 확인, 설정 진입의 소유권 확인, 앱 복귀와 홈 재진입의 최신화는 계정·기기 간 보호를 위해 유지한다. 종료 요약을 여는 동안의 홈 준비와 홈 복귀 시 갱신도 [기존 계약](screen-transitions.md#work03-home-record-resume)이다.
- 서버의 접근 권한, 사용자 소유권, SQL 매개변수, 인증 코드 제한, DEMO 제한, 오류·로그 내용과 PWA의 저장소·Service Worker 캐시·가져오기 파일·외부 링크를 코드로 점검했다. 수정이 필요한 취약점은 확인되지 않았다. npm 감사와 OSV의 서버 런타임 의존성 114개 조회에서 알려진 취약점은 0건이었다. 침투 시험과 운영 환경 점검은 수행하지 않았다.
- 사용자 승인으로 주간 일정의 모든 응답에 `userId`를 추가했다. PWA는 다른 응답과 같이 `userId`와 `dataGeneration`으로 소유자를 확인하고 불일치하면 `OWNER_MISMATCH`로 폐기한다. 일정 조회 전후의 세션 확인 2회와 일정 저장 후의 세션 확인 1회를 제거했다. 쓰기 전 세션·CSRF 확인은 유지한다. 표의 변경 후 요청 수는 이 변경을 적용하기 전에 측정했다.
- 사용자 승인으로 배포 참고 설정 `Caddyfile.app`과 `Caddyfile.images`에 `script-src`를 추가했다. 앱 파일과 `index.html`의 인라인 스크립트 3개만 허용한다. 인라인 스크립트를 수정하면 두 설정의 해시도 갱신한다. [일치 검사](../../tests/production-csp.test.mjs)는 두 저장소가 나란히 있을 때 실행된다. 격리 Chromium에서 시작 화면, 설정 새로고침, 오류 안내, Service Worker 등록과 로그인 상태의 A-06 검사를 통과했고, 끼워 넣은 스크립트의 차단을 확인했다. 실제 운영 설정은 HOMELAB에서 관리하며 반영은 [배포 인계](../../../overload-server/deploy/production/CI-HANDOFF.md#script-src) 대상이다.
- 관련 Controller·인증·이전 수행·탭·설정·종료 전환 검사를 이름으로 선택해 실행했다. `active tab refresh`의 5건과 `F-59`의 3건(상위 검사 포함)은 당시 변경 전 소스에서도 같은 항목이 실패했다. 후속 점검에서 원인이 검사용 응답과 기대값에 있음을 확인했다. `f00b015`부터 앱은 `VERIFIED` 로그인 이메일만 유효한 계정 응답으로 받는데 Fixture가 이전 형식을 보내 설정 조회가 즉시 실패했다. Fixture를 현재 계약에 맞추고 F-59의 홈 복귀 조회 횟수를 [R01](screen-transitions.md#work03-home-record-resume)에 맞춘 뒤 두 검사가 모두 통과했다. 앱 소스는 바꾸지 않았다. 느린 설정 조회 중 루틴을 이어서 누르면 홈에서 루틴으로 바로 전환된다. 실제 Spring 연동과 iPhone Safari·설치형 PWA 검증은 미실행이다.

<a id="general-navigation-scroll-status"></a>

**A-05 / F-17 일반 화면 재진입 스크롤 · 2026-12-03**

- FRONT `f26cce4`, BACKEND `0b36f5c`에서 시작했다. 공통 History가 기존 경로와 화면 키로 실제 일반 화면 전환을 구별한다. 이탈 보호가 탐색을 허용하면 목적지 상태를 구독자에게 알리기 전에 문서 스크롤을 최상단으로 이동한다. 일반 History 항목의 브라우저 좌표 복원은 수동 모드로 지정한다. [공통 탐색](../../src/app/navigation.ts) · [확정 정책](../product/Overload_UI_Decision_Log_v0.9.md#general-navigation-scroll)
- 홈·기록 상세, 루틴, 통계, 카탈로그와 설정의 이전 좌표 저장과 지연 복원을 제거했다. 기존 진입 버튼의 초점은 `preventScroll`을 사용한다. 스크롤 초기화는 탐색 확정 시 한 번 수행하고 화면 높이와 조회 결과 변경을 트리거로 사용하지 않는다. 검색어·필터·임시 선택, 캐시, 재조회, 운동 진행과 FINISH 인계에는 기존 경로를 적용한다. [상세 복귀 초점](../../src/features/history/useRecordDetailHistory.ts) · [UI/UX](../product/ui-ux.md#front18-common-ux)
- API 대역 Chromium에서 홈·루틴·기록·설정의 브라우저 뒤로가기와 앞으로가기는 수정 전 150px·170px에서 수정 후 모두 0px가 됐다. 홈 재조회 응답이 늦어져도 사용자 스크롤 90px를 유지했고, 휴식 설정에서 이탈을 취소하면 입력 초안·스크롤·History가 보존됐다. 기록 하위 화면에서 탭 루트로 돌아오고 앞으로가기로 재진입해 검색어를 확인했다. [회귀 검사](../../tests/workout-tab-refresh.test.mjs)
- 프로덕션 빌드와 격리 Spring·Flyway V55에서 설정·홈의 브라우저 탐색, 카탈로그 복귀와 초점, `sync`의 운동 및 IndexedDB·Snapshot·FINISH를 확인했다. iPhone Safari와 설치형 PWA 실기기 검증은 미실행이다. [격리 실행 절차](../../../overload-server/docs/engineering/test-environment.md#v55-자동-테스트와-일회용-브라우저-fixture)
- 최종 전체 FRONT 자동 검사 849/849건과 종합 Chromium 21/21건, TypeScript·ESLint·프로덕션 빌드·`git diff --check`가 통과했다. Windows 장경로의 Chromium Cache Storage 오류는 기존 HEAD에서도 재현됐으며 짧은 임시 경로에서 전체 검사를 통과했다.

<a id="settings-app-reload-status"></a>

**A-06 / F-11 설정 앱 새로고침 · 2026-12-03**

- FRONT `6029b43`, BACKEND `0b36f5c`에서 시작했다. 설정 버튼의 기존 화면·계정 검사와 운동 저장 검사를 거쳐 전체 문서를 다시 연다. 새 문서는 React가 준비되기 전부터 같은 표시를 사용한다. [확정 정책](../product/Overload_UI_Decision_Log_v0.9.md#settings-app-reload) · [구현](#front18-refresh-protection)
- 프로덕션 Chromium에서 전후 프레임을 기록했다. 반복 클릭 5회의 실제 문서 재로드는 1회였다. 수정 후 첫 관측 프레임부터 아이콘이 표시됐고 인증과 데이터 준비 중 본문을 가렸다. 마지막 응답 제공 후 공개까지는 해당 비교 실행에서 31ms였다. 최초 실행의 최소 2초와 브라우저 새로고침의 시작 화면도 확인했다. ACTIVE, START, 미전송 기록, Snapshot·FINISH, 저장소 확인 실패, 편집·저장 중 및 표시 직후 상태 변경 시 재로드는 0회였다. 취소 후 잠금 해제와 Service Worker의 기존 대기·업데이트 보호를 포함해 집중 회귀 8건이 통과했다. [집중 회귀 검사](../../tests/settings-reload.test.mjs)
- 실제 Spring·일회용 PostgreSQL V55에서 합성 OTP, 설정 재로드와 기존 목적지, 일회성 표시 소비, 서비스 워커를 확인했다. 기존 `sync` 실행으로 오프라인 IndexedDB 복원과 Snapshot·FINISH의 고정 요청 재전송도 통과했다. 일회용 Spring과 DB를 종료했다. iPhone Safari 및 설치형 PWA 실기기 검증은 미실행이다. [격리 실행 절차](../../../overload-server/docs/engineering/test-environment.md#v55-자동-테스트와-일회용-브라우저-fixture)
- A-01~A-05와 A-06을 포함한 전체 FRONT 자동 검사 857건, 별도 종합 Chromium 검사 21건, TypeScript, ESLint, 프로덕션 빌드 및 `git diff --check`를 통과했다.

**FRONT 통합 완료 및 사용자 최종 승인(2026-11-29).** 통합 `main`의 후속 수정 `1d95881`과 최종 검증 범위는 [FRONT 통합 마감](#front-integration-closeout)을 따른다.

[PWA 관리·인증 사용자 최종 승인 및 검증](#pwa-auth-final)에서 2-1·4-1·4-2의 범위와 후속 항목을 확인합니다.

**기초 코드 조사** 2026-11-16 (KST). Frontend `56993a0`·Backend `732e0c3`를 기준으로 1차 개발의 기능·호출 경로·저장 모델과 테스트 내용을 조사했다. 과거 커밋·자동 테스트 수·승인 기록은 각각 당시 근거로 보존한다.

**FRONT 18 현행 점검.** [6단계 공통 UI·상태 전환](#front18-stage6), [7단계 숫자 값 상태](#front18-stage7), [8단계 타이포그래피·아이콘·레이아웃](#front18-stage8), [추가 UI·새로고침 승인](#front18-refresh-status)에 적용과 검증 근거를 기록한다. 서버 의존 과제는 [BACKEND 일괄 보류](#front18-backend-followup)에서 확인한다.

**FRONT 후속 대조** 2026-11-23 (KST). 문서 갱신을 시작할 때 FRONT는 깨끗한 `main`의 `e88c90c`였으며 로컬의 `origin/main` 추적 참조보다 1개 커밋 앞서 있었다. 소스, 커밋과 보존 검증 로그를 [후속 UI와 안정성 현황](#front-후속-ui와-안정성-현황)에 대조했다. 이번 갱신에서는 테스트·빌드·실기기 검증을 재실행하지 않았다.

**기록 메인 UI 현황 갱신(2026-11-17):** 사용자 최종 디자인 승인 및 `594cf25` 커밋 완료. [최종 UI 결정 10.26절](../product/Overload_UI_Decision_Log_v0.9.md#1026--기록-메인-최종-ui-승인과-문서-동기화--2026-11-17)과 [아래 마감 기록](#기록-메인-최종-ui-보정마감--2026-11-17)을 적용한다. 이 갱신은 기록 메인의 배치·표현에 한정하며 아래 기능 정책별 미완성 구현과 Backend 상태를 완료 처리하지 않는다.

**근육 페이지·공통 헤더 UI 현황 갱신(2026-11-18):** `f2a6768`의 주간 근육 계획·통계와 기록 하위 네 페이지 공통 헤더는 **UI 구현 A / 사용자 승인 B / 코드 커밋 완료**다. [아래 승인 기록](#주간-근육-계획통계와-공통-헤더-최종-ui-승인--2026-11-18)을 따른다. 데이터 미연결 항목과 실제 API 통합·DB·실기기 검증은 UI 승인과 구분한다.

**상세·이력 UI 현황 갱신(2026-11-18):** `3bd64a4`의 운동 기록 상세·전체 운동 이력·최근 카드 수행/계획 표기는 **UI 구현 A / 사용자 승인 B / 코드 커밋 완료**다. 공통 헤더는 상세와 전체 이력까지 6개 기록 하위 화면에 적용했다. [아래 최종 기록](#운동-기록-상세전체-이력최근-카드-최종-ui-승인--2026-11-18)을 따른다. 실제 계정의 전체 과거 운동명 검색은 기존 서버 연결 대기다.

**홈 운동 프로세스 구현 이력(2026-11-18).** `4607d99`에 운동 진행과 종료 직후 요약 UI가 반영됐고, `44300ab`에서 전체 테스트가 통과했다. [당시 구현 기록](#홈-운동-프로세스-리디자인-현황--2026-11-18)과 [P1 후속 구현 및 검증](#p1-01부터-05까지-구현과-검증)을 구분한다.

**루틴 탭 현황 갱신(2026-11-18).** 상세는 `9cd2684`, 편집·생성은 `3f761b2`에 반영했다. [컴포넌트와 검증 이력](#루틴-탭-리디자인-현황--2026-11-18)을 따른다.

**공통 하단 내비게이션 현황 갱신(2026-11-19).** `c123c07`에 확장형 탭바를, `2a911e5`에 스크롤 접기·펼치기와 최종 정렬·색상 보정을 반영했다. [구현과 검증 이력](#공통-하단-내비게이션-리디자인-현황--2026-11-19)을 따른다.

**공통 UI 구현 이력(2026-11-19).** `2a1e10e`에 공통 부품과 독립 Preview의 최종 피드백을 반영했다. 이후 서비스 적용은 [후속 UI와 안정성 현황](#front-후속-ui와-안정성-현황)에 기록한다. [당시 구성·접근·검증](#공통-ui-컴포넌트와-독립-preview--2026-11-19)

| 2026-11월 조사 항목 | 당시 모듈·연결 | 당시 남은 범위 |
|---|---|---|
| 검색 | SearchList의 IDLE/EDITING/SELECTED, ExerciseSearch·SearchExerciseDetails, GrowthPanel·RecordFeed | 호출부별 초기화 다름. 전체 이력의 실제 운동명 검색 미연결 |
| 포커스 테두리(UI-25) | 버튼·링크·목록의 키보드 `:focus-visible` 표시를 유지한다. 이미 포커스된 요소를 터치·클릭해 브라우저가 윤곽선을 유지하는 경우에는 공통 셸에서 표시만 해제한다. 메뉴 `summary`를 포함한 클릭 요소의 기본 탭 하이라이트를 정리했다. 편집 중 강조와 오류색, 포커스 이동·복원은 유지한다. | 4173 후속 사용자 검수 대기. iPhone Safari·설치형 PWA 실기기 미검증 |
| 홈 일정 날짜 테두리(UI-21·UI-25 후속) | 당시 오늘은 배경 채움 없이 파란색 2px 캡슐과 파란 날짜 숫자, 흰색 내용을 표시했다. 포인터로 다른 날짜를 선택하면 해당 날짜에 2px 강조와 파란 날짜 숫자를 표시하고 오늘은 회색 1px 캡슐, 흐린 파란 날짜 숫자와 회색 내용으로 바뀌었다. 날짜 영역 밖에서는 오늘의 강조를 복귀시키고 선택한 날짜 상세를 유지했다. 현행 테두리는 [H-01](#h01-week-appearance-status)의 선택 날짜를 따른다. | 당시 4173 캡슐 디자인 검수 대기. iPhone Safari·설치형 PWA 실기기 미검증 |
| 운동 종목 보기(UI-26) | 목록 화면에 기존 공통 헤더를 재사용한다. 결과 목록은 화면의 남은 공간을 사용하며 높이 600px 이하에서는 페이지가 세로 스크롤을 맡는다. | 2차 4173 사용자 검수 대기. 휴식 설정과 재진입용 카탈로그의 React 키 충돌을 수정했다. Chrome에서 `세트 사이 휴식 → 뒤로 → 운동 종목 보기`를 12회 반복해 휴식 화면 DOM 잔존 0건을 확인했다. iPhone Safari·설치형 PWA 실기기 미검증 |
| 루틴 | RoutineForm → 온라인 루틴 API. 명시 weightApprovals, 조합 변경 NEW, 초안·고정 요청 보호. NEW 중량은 현행 종료 상세에서 조회한 후보를 사용 | 조합별 최신 실제값·메모 전용 서버 조회 미구현 |
| 운동·시간 | LocalWorkoutController·LocalWorkoutFlow → IndexedDB/snapshot/FINISH, weight-timing·record-summary | 미관찰 시간/과거 구간 미확인, 기기 간 로컬 초안 복원 보장 아님 |
| 일반 운동 반복 입력(UI-05) | 기존 초안과 이전 동일 순번의 우선순위, 부족한 순번의 루틴 평균 및 일괄 완료는 [7단계 값 상태](#front18-stage7)를 적용한다. 정상 저장 중에는 입력 보존 안내를 표시하지 않으며 실패한 초안은 재시도할 수 있다. | 실제 iPhone Safari·설치형 PWA 확인은 9단계 |
| 권고·승인 | reference-reminder·SavedWeightReview → GET weight-review / POST weight-review-approvals, 승인 후 재조회 | 공식 evaluate의 전체 조합 제외·대체 슬롯 인정은 미완성 |
| 달성·기록 | achievement·display-achievement·achievementReasons, RecordFeed/ClosedWorkout, 종료 당시 평가와 정정된 수행값 구분 | loaded closed 페이지 범위. UI 이유는 파생값이며 서버 영구 판정 사건 아님 |
| 기록 메인 UI | `594cf25`의 주간 요약·분석 2×2·최근 3행 및 전용 CSS Modules. 사용자 디자인 승인·커밋 완료 | 총 운동 시간 미제공으로 미확인. 완료 종목 수·기존 조회/판정 유지. 색상 통합 검토·하위 기능 경계는 별도 |
| 통계·성장 | plannedAnalysis·actualAnalysis·RecordChart, Overview·성장 API | 선택 프리셋/근육 기여 일부 구현. 네 수준 독립 집계·선택 대상 일별 추이·권장 범위 미완성 |
| 메모·후속 | CombinationMemo의 계정/세대별 마운트 메모리, 프리뷰 분리 | 서버/기기 영속 메모 없음. G6·운영/실기기 검증 별도 |

사용자 조작의 세부 상태 전환과 실패 처리는 [UI/UX 현행 기능 흐름](../product/ui-ux.md#1차-기능의-실제-동작과-연결-범위--2026-11-16), DTO·원자 처리·DB 근거는 [세션 API](../../../overload-server/docs/api/workout-sessions.md), [통계](../../../overload-server/docs/api/statistics.md), [성장](../../../overload-server/docs/api/approved-weight-growth.md)을 참조한다.

#### P1 01부터 05까지 구현과 검증

확정 정책과 06~20의 원래 순서는 [Decision Log 10.40절](../product/Overload_UI_Decision_Log_v0.9.md#1040--p1-개선-정책과-순서)에 기록한다. 아래는 커밋과 현재 프론트엔드 구현 및 확인 범위다.

| 순서 | 구현 근거 | 승인·검증 범위 |
|---|---|---|
| 01 UI-16 | `1e4e4a7`의 [HomePanel](../../src/features/home/HomePanel.tsx)·[RecentWorkout](../../src/features/home/RecentWorkout.tsx)에서 세션 ID를 [WorkoutWorkspace](../../src/features/workout-online/WorkoutWorkspace.tsx)에 넘긴다. 기존 상세를 재사용하고 전체 보기는 기록 탭의 전체 이력으로 연다. [상세 이력 훅](../../src/features/history/useRecordDetailHistory.ts)이 홈·기록의 원래 위치 복원을 담당한다. | 완료. 기존 상세/이력 조회 계약을 재사용한다. 격리 브라우저에서 개별 상세·전체 보기와 이력 복귀를 검증한다. |
| 02 UI-13 | `b8d5e1b`의 [useEditorKeyboard](../../src/components/useEditorKeyboard.ts)·[editorViewport](../../src/components/editorViewport.ts)를 [AppShell](../../src/app/AppShell.tsx)에서 공유한다. [SearchList](../../src/components/SearchList.tsx)·[Dialog](../../src/components/Dialog.tsx)·루틴 편집·운동/메모의 실제 렌더링과 스크롤을 조정한다. | 완료. 사용자 iPhone Safari에서 입력 확대 방지와 메모·검색의 왕복 스크롤 개선을 확인했다. 격리 Chrome은 뷰포트·키보드 시뮬레이션과 공간 복원 회귀를 검사한다. 설치형 PWA의 전체 입력 조합 검증은 별도다. |
| 03 UI-02·11·20 | `38f0bfa`의 [useRestAudio](../../src/features/workout-flow/useRestAudio.ts)는 사용자 상호작용으로 활성화한 Web Audio를 복귀 때 재개한다. UI-02·20은 [로컬 알림 설정](../../src/features/workout-flow/useRestAudio.ts)과 05의 상·하단 점멸을 재사용하고 [운동 연동](#t035-휴식-타이머-시각효과음-알림)을 보완했다. | 사용자 iPhone 실기기에서는 당시 UI-11의 마지막 5초 효과음을 확인했다. UI-02·20 후속 변경의 iPhone 검증과 서버·기기 간 설정 동기화는 남아 있다. |
| 04 UI-24 | `af1046f`의 [navigation.ts](../../src/app/navigation.ts)는 탭·하위 화면을 선형 이력으로 관리한다. [ExerciseSwipe](../../src/features/workout-flow/ExerciseSwipe.tsx)와 [WorkoutFrame](../../src/features/workout-flow/WorkoutFrame.tsx)은 읽기 전용 인접 콘텐츠, 전환과 세로 위치 보정을 담당한다. | 완료. 이전 iPhone 스와이프 피드백과 Chrome 320·375·393·430px의 드래그·취소·경계·위치·이력 회귀를 반영했다. 현재 통합 결과의 설치형 PWA 재검수는 별도다. |
| 05 UI-07·10·19 및 UI-09 | `0331dab`의 [홈 진행 카드 계산](../../src/features/home/active-workout.ts), [LocalWorkoutFlow](../../src/features/workout-local/LocalWorkoutFlow.tsx), [model](../../src/features/workout-local/model.ts), [weight-timing](../../src/features/workout-local/session-clock.ts)와 [WorkoutSummary](../../src/features/workout-flow/WorkoutSummary.tsx)를 사용한다. UI-09의 편집 명칭·닫기 색·완료 수치 표현을 함께 반영했다. | 구현과 2차 피드백 반영. 기존 브랜치 검증은 자동 테스트 660건, Chrome 모바일 전환/종료/요약, 실제 IndexedDB를 사용한 격리 Edge의 롤백·새로고침 복원·편집 잠금이다. 기존 세션 API 연결과 이 검증을 운영 계정의 실제 저장 검수로 간주하지 않는다. |

- **진행 저장과 시간.** 준비운동 완료 시각, 시작한 웨이트, 준비의 원인이 된 완료 ID와 종목별 휴식은 같은 기기의 로컬 문서에 보존한다. 완료와 자동 이동은 [IndexedDB](#12-진행-운동의-로컬-보호-및-복원)의 한 트랜잭션을 사용한다. 스와이프와 표시 갱신은 서버 쓰기를 발생시키지 않는다. 관찰 구간의 로컬 체크포인트를 이후 완료 스냅샷 또는 FINISH에 포함하며, [V37 DTO와 서버 저장 계약](../../../overload-server/docs/api/workout-sessions.md#웨이트-시간-구간--v37)은 유지한다. 실행 조건은 [UI/UX 시간 의미](../product/ui-ux.md#시간수행-합계의-의미)를 따른다. 메모 입력은 기존 마운트 메모리 초안이며 영속 저장이 추가되지 않았다.
- **요약 최상단 진입.** FINISH ACK를 보존하면 `WorkoutWorkspace`는 세션별 첫 진입을 표시하고 활성 운동 항목을 기록 요약으로 전환한다. `WorkoutSummary` 본문을 렌더링한 직후 첫 프레임에서 그 표시를 한 번 소비해 실제 스크롤 루트인 `document.scrollingElement`를 최상단에 맞춘다. 이후 뒤로가기·앞으로가기는 기존 History 복원 정책을 따른다. [검수의 ProcessSession](../../tests/fixtures/review/RestAudioPreview.tsx)도 요약 경로가 선택된 뒤 같은 컴포넌트를 사용한다.
- **검수 환경.** [4173 운동 검수 경로](http://127.0.0.1:4173/rest-audio-preview?process=1)는 합성 세션과 메모리 응답을 사용한다. 운영 운동 화면·동기화 제어와 요약 표시를 재사용하며 운영 계정·IndexedDB·서버 평가에는 쓰지 않는다. iPhone Safari와 설치형 PWA에서 요약 최상단 진입 및 운영 계정 저장의 재검수는 남아 있다.
- **이번 동기화 검증.** 4173 Chrome에서는 운동 화면의 상단·중간·하단에서 종료한 뒤 요약 최상단과 홈 복귀, 뒤로가기·앞으로가기, 요약 내 수동 스크롤을 확인했다. 운동 기록 상세는 기존 홈 최근 운동 카드와 기록 탭에서 연다. 격리된 운영 컴포넌트 테스트에서는 종료 기록을 지연 로드해 요약 본문이 나타날 때의 초기화와 종료 세션의 이력 복귀를 확인했다. 전체 자동 테스트 660/660, TypeScript, ESLint, 프로덕션 빌드와 `git diff --check`가 통과했다.

#### UI-15·UI-12 유산소 편집과 완료 확인 — 2026-11-20

이 절은 당시 4173 검수의 기록이다. 운영 앱의 값 상태, 실제 속도 단독 저장과 거리 출처는 [7단계 현황](#front18-stage7)을 적용한다.

- PC와 iPhone의 UI 검수는 `npm run review:lan`으로 연 4173의 루트에서 진행한다. iPhone 접속에는 `OVERLOAD_REVIEW_LAN_IP`에 PC의 사설 IPv4를 지정한다. 루트에서 유산소 합성 루틴을 바로 시작할 수 있다. 화면과 계산은 앱의 공통 컴포넌트를 사용하고 검수 상태는 메모리에 보관한다. 정적 빌드로 제공하며, 별도 프리뷰 URL과 서버 API는 이 검수 서버에서 열리지 않는다. 4180은 명시적인 외부 검수가 필요할 때 사용한다.
- 루틴과 진행 운동에서 표준 유산소 카탈로그의 이름·별칭 검색, 유형 필터, 목표 입력을 재사용한다. 목표 시간은 초안에서 비울 수 있다. 현행 루틴·세션 쓰기 계약은 양의 정수 초를 요구하므로 미입력 상태에서 서버 저장을 보류한다.
- 거리 자동 추정은 계정별 기기 설정이며 기본값은 OFF다. 목표 거리와 실제 활동시간으로 만든 추정 거리·자동 평균 속도는 완료 확인 초안에 표시한다. 목표 거리 추정은 실제 수행이나 통계에 포함하지 않는다. 수동 거리 및 실제 속도에서 계산한 거리는 현재 측정 계약으로 저장할 수 있다.
- 사용자 UI 검토와 실기기 확인은 대기 상태다. 서버 계약 후속 작업은 선택 목표 시간, 추정·계산·수동 출처, 실제 경사도, 속도 단독 저장 및 통계의 추정값 구분이다. 계정 간 기기 동기화가 필요해지면 추정 설정의 서버 영속화도 필요하다. [현재 실제 측정 계약](../../../overload-server/docs/api/cardio-actual-measurements.md)

#### 2026-11-16 확정 정책별 구현 점검

[Decision Log 10.25절](../product/Overload_UI_Decision_Log_v0.9.md#1025--2026-11-16-최신-정책-확정과-구현-경계)의 3-1~3-8 적용은 [현행 구현 표](#87-v09-적용-범위와-구현-상태)와 [서버 세션](../../../overload-server/docs/api/workout-sessions.md)·[통계](../../../overload-server/docs/api/statistics.md)를 확인합니다. 최초 계획과 거리 미입력 판정, Benchmark 동점, 웨이트 시간, 조합 원복·NEW, 대체 슬롯, 조합별 최근 수행·메모, 전체 이력 검색, 독립 집계·선택 추이가 현행 계약에서 제공됩니다. 기구 메모의 오프라인 보호는 V49 후속 계약을 적용합니다. 이전 조사 시점의 테스트와 현재 실기기 확인은 각 실행 범위를 구분합니다.

| 범위 | 상태와 근거 |
| --- | --- |
| T01 공통 기반 | **완료.** 계정 앱 셸, Onyx 역할 토큰, 공통 컴포넌트가 현행 코드에 포함돼 있다. 구현 `ad8d664a1a5ef60caea96d5787a12bfe01875988`의 최종 검증은 자동 테스트 507건, build·lint, 격리 Chrome 8개 검증 그룹을 통과했다. |
| T02-A 일반 홈 | **완료.** 구현 `60a6dce9707c861926b0690e47a421db21c91ae2`의 2026-11-06 iPhone 사용자 승인 기록이다. [T02-A 마감](../tasks/ui-v09-t02a-closeout.md) |
| T02-B 단일 일정 | **이전 구현 기록.** 당시 루틴 태그·편집과 단일 일정 즉시 적용을 구현했다. 2026-11-08 확인 기록은 자동 테스트 548건·build·lint 통과이며 당시 최종 실기기 승인은 별도였다. [G4/G5 구현·검증 범위](../../../overload-server/docs/engineering/backend.md#124-ui-v09와-디로딩-v17-연동) |
| T02 HOME·ROUTINE 다중 프리셋 | **UI·연동·PC 검토 완료.** Mock 구현과 사용자 UI 피드백 반영 후 계정 화면을 V30·V31에 연결하고 격리 실제 API로 검증했다. 아래 범위와 실기기 경계를 적용한다. [현재 API 소비](backend-ui-v0.9.md#t02-b-현재-api-소비) |
| 표준 운동 DB 확장 3단계 | 근육 통계 화면에 세부 기여와 상위 그룹 실제 세트를 구분해 표시한다. [통계 계약](../../../overload-server/docs/api/statistics.md) |
| 표준 운동 DB 확장 2단계 | 설정에서 공개 운동을 검색하고, 루틴·세션은 현재 기록할 수 있는 종목만 선택한다. [카탈로그 계약](../../../overload-server/docs/api/standard-exercise-catalog.md) · [검증 범위](#표준-운동-db-확장-2단계) |
| CATALOG-01·02 및 SETTING-01 | **실제 API 연동·격리 검증·사용자 최종 승인 및 마감.** 계정 설정의 전체 메뉴와 공개 운동 목록·UUID 상세를 연결했다. 하이 로우 보호 GIF는 내부 검토 계정에서 확인했다. [최종 마감](#catalog-0102--setting-01-실제-계정-마감) |
| 일반 운동 UI 및 실제 API (2026-11-13 기록) | **구현·사용자 검수 피드백·로컬 코드 커밋 완료.** UI 승인 `e2965d8` 이후 일반 계정 경로를 실제 API에 연결했다. 2026-11-13 문서 동기화 및 검토 서버 종료 기록이다. 현행 메모는 [V49 저장과 복원](#121-범위와-로컬-저장)을 따른다. |
| 운동 세션 기기 인계 3-1·3-2 및 오프라인 운동 보호 | **FRONT 구현·사용자 최종 승인.** 1-3 누락 수행 복구 경로는 FRONT에서 제거했습니다. [구현·검증 범위와 BACKEND 후속](#workout-handoff-front-status) |
| T03·T04 및 G6 | **후속.** 홈의 디로딩 분석·기간 조회와 일반 쓰기 보호는 연결했다. 기간·임시 계획의 편집, 디로딩 START 및 혼재 세션의 검증·로컬 저장·동기화는 G6 범위다. [G6 선행조건](backend-ui-v0.9.md#g6-실제-연동-선행조건) |
| T03.5 휴식 타이머 알림 | **2026-11 당시 운영 설정과 실제 운동 연결 구현.** 화면 어둡게·위치별 깜빡임, 종료 카운트음, 20·30·60초 전 중간 알림음, 별도 미리보기와 계정별 브라우저 저장을 지원한다. UI-02·UI-20에서 실제 운동 복귀·알림 해제와 미리보기의 종료음 판정을 보완했다. 서버 동기화는 미지원이며 iPhone 검증은 남아 있다. [구현 지침](#t035-휴식-타이머-시각효과음-알림) |
| 실기기·후속 통합 | **검증 대기.** 최신 HOME·ROUTINE의 iPhone Safari, 설치형 PWA 및 신뢰된 로컬 HTTPS START는 이번 PC 검증에 포함되지 않았다. [실기기 검증 규칙](#167-실제-iphone-테스트) |

#### 일반 운동 실제 API 연결 — 2026-11-13

**후속 정책 주의:** 아래는 2026-11-13 기존 코드 연결 기록이며 위 현행 표로 구현 범위를 갱신한다. 같은 날 이후 확정된 조합 변경 NEW·최근 실제값 조회·메모 서버 저장·오늘만 조합 변경의 세션 공식 평가 전체 제외·대체 슬롯 완료는 [후속 구현 지침](#루틴-중심-중량메모대체-후속-구현--2026-11-13)을 적용하며 아직 구현하지 않았다.

계정 화면은 `WorkoutWorkspace → LocalWorkoutScreen → LocalWorkoutFlow`에서 승인된 `workout-flow` UI를 재사용한다. `routine-preview?review=workout`의 Mock은 격리 시연이며 실제 계정의 데이터 출처가 아니다. [현행 세션 API](../../../overload-server/docs/api/workout-sessions.md)를 적용한다.

| 연결 지점 | 현재 구현 |
|---|---|
| 진행·복원 | 기존 AuthController/WorkoutApi, LocalWorkoutController/WorkoutSynchronizer 및 IndexedDB DB3/schema2를 사용한다. 서버 소유자·세대·기기 epoch·revision·ACK를 검증한다. 현재 종목·준비운동·입력·타이머는 기기 사본으로 복원하며 원본/새 초안을 오래된 응답으로 덮어쓰지 않는다. |
| 순서·세트 | AppliedPlan의 안정 UUID로 탐색과 번호를 계산한다. 목록 드래그 초안은 목록 닫기로 취소, 변경하기로 적용한다. 세트 중량·반복 휠과 직접 입력, 완료·취소·제외·추가, 장비 변경은 기존 직렬 저장 경계를 사용한다. |
| 휴식·유산소 | 마지막 계획 세트는 휴식을 만들지 않는다. 수동 휴식 종료는 즉시 숨기고 재생 중 음을 끄며 진행 중 연장 뒤에 직렬 적용한다. 자동 5~1초 효과음과 구별한다. 유산소 준비/진행/일시정지/완료 확인/확정 및 실제 측정 출처를 유지한다. |
| 저장·오류 | 전체 확정 snapshot을 고정 전송한다. 정상 저장 성공 문구·빈 상태 영역은 상시 노출하지 않는다. 미저장·오프라인·실패·승인 확인과 재시도는 노출하며 입력을 보존한다. FINISH의 최초 시각·최종 snapshot을 고정하고 ACK 보존 후 요약으로 전환한다. |
| 평가·요약 | useProgressAssessment는 CLEAN 및 서버 확인 revision의 ACTIVE 잠정 평가만 사용한다. summary-data는 세션/version과 수행 UUID/ordinal/reps를 검증해 weightReview를 연결하고, BigInt 소수 산술로 실제 볼륨을 표시한다. 공식 평가 자격·기준 기록은 서버가 소유한다. |
| 종료 기록 당시 구현 | ClosedWorkout은 WorkoutSummary를 공유한다. 당시 구현에 포함된 누락 수행 복구는 [후속 FRONT 정책과 구현](#workout-handoff-front-status)에서 폐기했다. 당시 상세·정정·삭제·평가 변경 이력은 기존 컨트롤러와 API를 사용한다. 실패 입력, expectedVersion, tombstone 및 원본 UUID를 보존한다. |
| 검색 | ExerciseSearch를 설정 공개 목록·루틴·세션 선택에서 공유한다. 이름/별칭·부위 필터·공식32px 아이콘·대분류/PRIMARY를 표시한다. 공개 열람과 신규 선택 가능 여부는 별개다. |
| 메모 | equipmentMemos와 미저장 메모 버퍼는 해당 기기·세션에만 저장한다. snapshot·서버 revision·다른 기기 동기화에는 포함하지 않는다. 서버 메모 계약은 없다. |

WorkoutFrame의 본문 스크롤 소유자는 document/window다. 메모 포커스 중 footer를 hidden으로 완전히 숨기고 실제 footer 높이 예약을 해제한다. VisualViewport의 pan offset에 따라 문서 높이를 바꾸지 않는다. 하나의 160ms 안정 대기 작업이 카드 전체와 상단 고정 헤더/가시 viewport 경계를 측정하며 하단 48px 및 실제 부족 스크롤 거리만 보정한다. 보정 후 수동 touch/wheel/drag가 우선이며 pan/툴바 변화마다 원위치로 되돌리지 않는다. 회전 등 필요한 경우만 재측정한다. blur와 실제 viewport 닫힘을 함께 확인한 뒤 임시 공간을 제거하고 footer를 복원한다. 수동 이동이 없고 같은 메모일 때 입력 전 위치를 가능한 스크롤 범위 안에서 복원한다.

고정 액션의 ResizeObserver 실측 높이에는 Safe Area가 포함된다. 액션이 없으면 버튼 예약 대신 최소 Safe Area+8px만 사용한다. AppShell의 하단 예약은 보이는 운동 프레임에만 해제한다. useFitWorkoutTitle은 번호/이름 전체의 실제 폭을 측정해 최소16px까지 축소하고 남으면 말줄임한다. 숫자 휠·다른 입력에 메모 전용 보정을 적용하지 않는다.

당시 검수 빌드는 Web Locks를 사용하는 출처에서만 편집을 허용했다. 현행 사설 LAN 검수의 운동 START는 [4173 PWA 검수](#review-4173)를 따른다. UI 1차의 사용자 실기기 승인과 API 연동 후 에이전트 실기기 미검증을 구분한다. HTTPS/설치형 PWA/운영 검증 및 디로딩 G6는 이 검수 이후의 범위였다. 해당 문서 작업에서 제품 테스트·Lint·타입 검사·빌드를 다시 실행하지 않았다.

#### HOME·ROUTINE 마감 범위

- **HOME-01**은 서버 활성 일정의 오늘 배정과 날짜별 통계 overview를 분리해 읽고, 실제 최근 운동을 표시한다. **ROUTINE-01~07** 범위의 목록·상세·루틴 생성/수정/삭제, 프리셋 조회와 적용 분리, 생성/삭제/이름 변경, 수동 적용, 순환 포함·순서 편집과 카드 드래그, 요일별 배정 저장을 구현했다. [화면별 동작](../product/ui-ux.md#31-홈--home)
- 사용자 UI 피드백과 PC 검토를 반영했다. 격리 Chrome의 실제 OTP·저장·충돌·재조회·새로고침·재로그인, 320px·393px 화면을 검증했다. V30 연동 검증에서 자동 테스트 544건, V31 이름 변경 최종 검증 545건과 타입 검사·빌드·Lint가 통과했다. 최종 빌드에는 번들 크기 경고 1건이 있었다. Backend 시계 안정화 결과는 [Backend 개발 현황](../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황)에 기록한다.
- 표준 카탈로그 검색·선택과 일반 운동 START·진행의 기존 기능은 사용한다. 표준 운동 데이터 정비, 검색·선택과 루틴 편집 경험의 추가 개선, START 이후 화면 고도화 및 별도 화면·기능은 이번 마감 범위에서 분리한다. 후속 작업 순서는 별도 결정한다.

#### HOME 및 ROUTINE Mock 검토

- 당시 개발 전용 `/routine-preview`는 합성 상태와 `?tab=home`을 사용했다. 현재 Vite `ui-review`의 직접 미리보기 경로는 차단되고 합성 시연에는 [LAN fixture](../../scripts/lan-review-server.mjs)를 사용한다. 이 경로의 합성 상태·오류는 실제 계정, 인증·IndexedDB·운동 기록과 분리된다.
- 실제 API 검토는 격리 Backend에 연결된 개발 전용 OTP 검토 경로를 사용했다. 2026-11-10에 검토 서버와 일회용 DB의 종료를 확인했다. [검토 환경과 종료 이력](../../../overload-server/docs/engineering/test-environment.md#home-routine-검토-종료-기록)
- 당시 실제 운동 구성의 내부 검토에는 승인된 운동 자료와 전용 V35 환경을 사용했다. 현재 공통 검수는 [4175](#review-4175)를 사용한다. 로컬 검토 화면의 OTP 로그인과 루틴·주간 일정 조회는 실제 Backend API에 연결된다. [시작과 초기화 후 복원](../../../overload-server/docs/dev-data/overload-31-catalog/README.md#실제-운동-데이터로-검토)

#### 표준 운동 DB 확장 2단계

2026-11-10, Frontend HEAD `5543e7f`의 작업 트리에서 Backend V33 계약을 연결했다. 설정의 일반 검색은 공개된 모든 기록 방식을 보여주며, 웨이트 선택은 기존 검색 응답을 사용한다. 신규 유산소 선택은 표준 운동 UUID와 기존 기록 설정 UUID를 구분한다.

기존 유산소 계획은 저장 당시 이름·측정 종류·목표값을 계속 사용한다. IndexedDB 스키마와 이미 만든 START·Snapshot·FINISH 요청의 본문, 계정·세대·편집 기기 확인 경계는 유지한다. [세션 계약](../../../overload-server/docs/api/workout-sessions.md)

자동 테스트 547건, lint와 production build를 통과했다. 새 일회용 V33 Backend와 격리 Chrome에서 오프라인 브라우저 재실행, 유산소 타이머·측정 출처 복원, Snapshot·FINISH ACK 유실 후 동일 본문 재전송과 DB 무중복을 확인했다. 별도 실행에서 세션 만료·다른 계정·로그아웃·같은 계정 재인증·기기 인수 후의 기록 격리와 이전 writer 차단도 확인했다. 설치형 iPhone 실기기 및 실제 DB 적용은 별도 범위다.

#### 표준 운동 DB 확장 3단계

Frontend HEAD `5543e7f`의 작업 트리에서 기존 통계 화면과 기간 필터를 사용한다. 세부 근육 행은 기여 세트와 실제 참여 세트를 함께 표시하고, 상위 그룹은 역할을 통틀어 중복 제거된 실제 완료 세트를 표시한다. IndexedDB와 고정 요청 계약에는 변경이 없다.

2026-11-10 기준 자동 테스트 548건, lint, production build를 통과했다. 일회용 V33 Backend와 격리 Chrome에서 종료 응답 유실 후 동일 요청의 재전송, 기록 무중복, 실제 3세트와 보조근 기여 1.5세트의 분리 표시를 확인했다. 설치형 iPhone 실기기 및 실제 DB 적용은 별도 범위다.

#### 표준 운동 DB 확장 4-C

2026-11-11, Frontend HEAD `5543e7f`의 작업 트리에서 Service Worker의 사전 캐시와 조회 대상에서 `/media/exercises/`를 제외했다. Backend는 V35와 UUID 상세 API를 제공한다. 기존 검색·선택과 근육 통계는 연동 상태다. UUID 상세 호출과 화면 표시, 권리·보호 경로 계약이 필요한 GIF 표시를 후속 사용자 UI 범위로 구분한다. [현재 API와 UI 연결 경계](backend-ui-v0.9.md#표준-운동-사용자-ui의-v35-연결-경계) · [표준 운동 인수인계](../../../overload-server/docs/engineering/standard-exercise-handoff.md)

최종 통합 검증에서 lint, 프로덕션 빌드, 자동 테스트 549건을 다시 통과했다. 격리 V35 서버와 실제 Chrome에서 오프라인 Snapshot·FINISH 재전송과 무중복, 세션 만료·계정 격리·재인증·편집 기기 인수 후 이전 쓰기 차단을 확인했다. 설치형 iPhone과 운영 DB 적용은 이번 검증 범위에서 제외했다.

#### CATALOG-01·02 설정의 운동 종목 보기

아래는 실제 UUID 상세 연동 전의 UI 구현과 검토 이력이다. 현행 범위는 [최종 마감](#catalog-0102--setting-01-실제-계정-마감)을 따른다.

- 2026-11-12, 기준 HEAD `251a874`에서 승인 HTML의 목록과 상세를 Onyx 테마로 구현했다. 텍스트 전용 단일 가로 필터는 이름·별칭 검색과 함께 적용한다. 상세에서 목록으로 복귀하면 검색어·부위·스크롤과 이전 행의 포커스를 복원한다.
- 당시 합성 설정 검토에서 **운동 종목 보기**를 선택했다. 현재는 [공통 4175](#review-4175)의 계정 앱에서 확인한다. 검토용 예시에는 8개 부위, 복수 PRIMARY, 분할 태그, 긴 이름·다수 별칭과 GIF 미제공이 포함된다. [UI/UX 명세](../product/ui-ux.md)
- 계정 화면은 기존 `GET /api/v1/standard-exercises/catalog`를 사용한다. 상세는 같은 응답의 이름·별칭·근육·운동 방법과 기구 설명을 표시한다. 분할 태그는 예시 데이터에서 확인할 수 있다. UUID 상세·보호 GIF 연결 및 iPhone Safari 실기기 검증은 후속 범위다. [카탈로그 계약](../../../overload-server/docs/api/standard-exercise-catalog.md)
- 자동 테스트 551건, Lint 및 타입 검사를 포함한 production build를 통과했다. 격리 Chrome의 320px·393px 검토에서 스와이프·키보드·목록 복귀를 확인했다. 검토 화면의 API 요청과 IndexedDB 생성은 0건이었다. 계정 경로는 격리된 HTTP 테스트 응답으로 기존 카탈로그 GET을 확인했다.
- 2026-11-12, 사용자가 CATALOG-01·02 UI와 검색을 검토하고 이번 작업의 로컬 커밋을 승인했다. 기존 검증 결과로 마감하며 추가 테스트와 UI 검수는 재실행하지 않았다. 실제 실행 경로·명령행·포트를 확인한 `ui-review` PID 40904를 종료하고 4173번 포트 해제를 확인했다. Backend·PostgreSQL·검토 데이터·백업에는 종료·초기화 작업을 적용하지 않았다. 이번 승인은 CATALOG UI 작업과 관련 시연·절차 보완 범위이며 다른 설정 메뉴의 미구현 기능은 아래 표의 상태를 유지한다.

#### CATALOG-02 하이 로우 상세 시연 후속

아래 GIF 검토는 당시의 내부 시연 기록입니다. 현재 시연은 [ExerciseDB V2 MP4](../../../overload-server/docs/api/standard-exercise-catalog.md#get-apiv1standard-exercisesdemo-video)로 대체됐습니다.

- 2026-11-12, 기준 HEAD `e7e1a7f`에서 상세 데이터 연결을 조사했다. 계정 화면은 `/catalog` 응답의 선택 항목을 표시하며 UUID 상세 API를 호출하지 않는다. Backend 상세 응답은 순서 있는 PRIMARY, SECONDARY, 분할과 `instructionSteps`를 제공한다. GIF URL은 사용자 상세 응답에 포함되지 않는다.
- 개발 전용 `ui-review`에서 기존 단순 하이로우 예시를 [31종 카탈로그](../../../overload-server/docs/dev-data/overload-31-catalog/catalog.json)의 `pull_machine_high_row`로 교체했다. 표준 UUID는 `2d04629b-b651-811b-8e66-3d56102988a8`, 표준명은 **머신 하이 로우**다. 과거 V17 예시 `d1700000-0000-4000-8000-000000000004`와 구별한다. 같은 자료의 별칭·분할·근육 순서 및 4단계 설명을 옮겼고 V32 근육 마스터 ID와 대조했다. 현재 DB 조회 결과로 표시하지 않으며, 설명을 펼치면 사용자 확인 기반 한국어 초안과 개발 전용 사본이라는 출처를 표시한다.
- `nZZZy9m.gif`는 기존 로컬 미디어와 다운로드 원본에 존재하며 SHA-256은 `c132e833915b249752879c31018474402ac3da7eb1388d1fd98c56669bad9e6c`로 동일했다. GIF89a, 180×180, 126,978바이트, 12프레임이며 무한 반복 메타데이터를 확인했다. 첫 조사에서는 인수인계의 미승인 상태에 따라 미제공 영역을 유지했다. 이후 사용자가 제한된 내부 개발 환경의 실제 파일 시연을 명시적으로 요청해 아래 개발 세션에 연결했다.
- 보호 전송은 기존 `/media/exercises/v1/{sourceExerciseId}.gif`의 세션·회원 허용 목록·대표 원본·Nginx 승인과 `no-store` 계약을 따른다. 실제 GIF 연결은 제공 권리 승인, 해당 표준 UUID의 대표 원본 지정, 권한이 있는 검토 계정과 보호 경로 전달이 확인된 뒤 진행한다. [미디어 계약](../../../overload-server/docs/engineering/standard-exercise-handoff.md#로컬-gif-제공)
- 검토 경로는 전체 설정 → 운동 종목 보기 → **하이 로우** 검색 → **머신 하이 로우** 선택이다. 기존 4173번 `ui-review` 구성과 LAN 주소를 사용했으며 최종 UI 승인은 아래에 기록한다. 실제 상세 API·DB·보호 미디어 등록은 후속 범위다.
- 전체 자동 테스트 551건, Lint, 타입 검사·빌드를 통과했다. 같은 LAN 검토 서버의 Chrome 1280×900·320×568·393×852에서 4단계 설명의 접힘·펼침, PRIMARY 2개·SECONDARY 3개, 검색·필터와 목록 스크롤 복원 및 가로 넘침 없음을 확인했다. Mock API·미디어 요청은 모두 0건이며 iPhone Safari 실기기 결과는 별도 사용자 검토 대상이다.

##### 개발용 GIF 세션과 CATALOG-02 최종 UI 승인

- 2026-11-12 사용자가 CATALOG-02 UI를 최종 승인했다. 제목은 **동작 시연**, 표시 영역은 콘텐츠 너비의 1:1 정사각형으로 확정했다. 이미지는 `object-fit: contain`으로 원본 비율을 보존하며 잘라내지 않는다. 원본 GIF의 흰색 배경·180×180·12프레임·프레임별 시간(0·6번은 1초, 나머지는 0.1초, 합계 3초)·무한 반복을 유지한다. 중간 검토의 배경 제거와 APNG 변환은 취소하고 해당 제공 코드를 제거했다.
- 실제 계정에 로그인하지 않는 기존 Mock 모드에만 별도 미디어 검토 세션을 적용했다. `OVERLOAD_REVIEW_GIF_FILE`은 저장소 밖의 확인된 단일 원본 `nZZZy9m.gif`를 가리키고 `OVERLOAD_REVIEW_MEDIA_KEY`는 서버 환경에만 둔다. 기존 사설 LAN 허용 범위와 지정 Origin 검사 후 접근키로 8시간의 HttpOnly·SameSite=Strict 미디어 전용 쿠키를 발급한다. 검토 링크의 fragment 접근키는 인증 시 주소에서 제거한다. 로컬 키 파일은 Git 제외 경로에 보관한다.
- 개발 전용 `/__review-media/v1/nZZZy9m.gif`는 검토 세션과 접속 주소를 확인한 뒤 원본 바이트를 `image/gif`·`no-store`로 응답한다. 비인증 요청, 다른 Origin, 직접 원본·변환 미디어 경로와 검토키·캡처를 담은 `logs` 경로의 정적 접근을 차단한다. 원본·변환 파일·접근키는 공개 자산·프로덕션 빌드·커밋 대상에서 제외한다.
- GIF는 하이 로우 표준 UUID에만 연결하고 **개발용 미디어 시연**을 표시한다. 로딩·접근 실패에는 기존 미제공 표시를 사용한다. 기존 4단계 설명, PRIMARY·SECONDARY 순서와 첫 PRIMARY의 핵심 표시, 검색·필터·스크롤 복원 및 전체 설정 화면을 유지한다.
- 실제 계정의 `/media/exercises/v1/` 경로는 Backend 회원 권한·대표 원본·권리 승인과 보호 경로 전달 계약이 필요하다. 현재 시연은 실제 UUID 상세 API 연동이 아니며, 실제 상세 API·카탈로그 데이터·회원용 보호 미디어 연결은 별도 후속 작업으로 남긴다. Backend·PostgreSQL·Flyway·계정·기록·백업은 변경하지 않는다. 사용자 최종 UI 승인과 에이전트의 실제 iPhone Safari 검증은 구분하며 후자는 이번 실행에서 미검증이다.
- 최종 원본 GIF 적용 후 `node --test tests/review-media.test.mjs tests/preset-review.test.mjs` 2건, `npm run lint`, 타입 검사(`tsc -b`)를 포함한 `npm run build`를 통과했다. 같은 LAN 서버의 Chrome 1280px·320px·393px에서 흰색 배경·프레임 변화·반복, 4단계 설명 펼침·접힘, 근육 순서·핵심 표시, 검색·필터·스크롤 복원, 목록·설정 복귀와 오류 대체 표시를 확인했다. 영역은 각각 440×440·262×262·315×315 CSS px, 이미지는 테두리를 제외한 438×438·260×260·313×313이며 원본 비율과 전체 동작을 보존한다.
- 원본 해시와 인증 응답 바이트 일치, 비인증·다른 Origin·직접 파일·검토 캡처 접근 차단과 `no-store`를 확인했다. Production 산출물 20개와 Git 변경 파일에서 원본·변환 미디어·실제 접근키 제외를 확인했다. 500kB 초과 청크 경고는 직전 검토 빌드와 같은 JS·CSS 산출물(주 JS 548.05kB)에서 발생하며 번들 구조는 변경하지 않았다.
- 검증 후 원래 PID 54960과 원본 GIF 설정으로 재시작한 PID 53164의 Node 실행 파일·Vite 명령행·PWA 실행 작업 경로·4173 포트 소유권을 확인했다. 각 전용 콘솔의 프로세스 구성을 확인해 Ctrl+C로 정상 종료했으며 최종 4173 리스너가 없음을 확인했다. 다른 Node·Backend·PostgreSQL·데이터·백업은 종료하거나 초기화하지 않았다. 승인된 CATALOG-02 UI와 개발용 미디어 시연을 로컬 커밋으로 마감하며 실제 UUID API 연동은 미착수다.

#### SETTING-01 전체 설정 검토와 구현 조사

아래는 당시 설정 조사입니다. 현재 저장과 동기화는 [휴식·알림 구현](#t035-휴식-타이머-시각효과음-알림), 로그인 기기는 [PWA 인증](authentication.md#로그인-기기와-미전송-보호)을 따릅니다.

아래는 전체 메뉴가 Mock 경로에만 적용됐을 당시의 비교 기록이다.

2026-11-12, `251a874`와 현재 작업 트리 및 설정 관련 Git 이력을 비교했다. 계정 앱의 기존 기능 삭제에 해당하는 유형 A는 발견하지 못했다. `RoutinePreview`의 설정 탭은 기준 HEAD에서도 홈·루틴 검토 안내만 표시했고, CATALOG 작업에서 카탈로그 카드만 추가한 축약 화면이었다. 현재 전체 검토 화면은 기존 계정 기능의 검토 누락인 유형 B와 실제 계정 경로에 미구현된 유형 C를 함께 표시한다.

| 설정 항목 | 기준 HEAD의 React 구현과 현재 계정 경로 | 검토 화면의 조치 |
| --- | --- | --- |
| 계정 정보 | `AuthApp`에서 `AccountSettings`로 진입한다. 로그인 수단·로그인 이메일·OTP·연결/해제를 실제 controller에 연결했다. | 공통 `AccountSettingsPage` 구획을 재사용해 합성 계정의 조회 예시와 복귀를 제공한다. |
| 세트 사이 휴식 | `WorkoutWorkspace`가 `RestSettings`에 계정별 저장값과 GET/PATCH 핸들러를 연결한다. | `RestSettings`를 재사용하며 180·120·90초에서 시작하는 검토 값만 변경한다. |
| 휴식 타이머 알림 | `RestAlertSettings`에서 계정별 브라우저 설정을 관리한다. 운동의 `LocalWorkoutView`가 읽어 적용한다. | `SettingsReview`와 `WorkoutReview`가 `RoutinePreview`의 합성 설정을 공유한다. |
| 운동 종목 보기 | 기존 카탈로그 GET 목록에서 현재 CATALOG-01·02로 이동한다. | 같은 `CatalogView`를 전체 설정 메뉴에 연결한다. |
| 디로딩 설정 | 홈의 분석·기간 조회와 별개로 설정 변경 UI는 후속이다. | 미구현·비활성 메뉴를 표시한다. |
| 운동 데이터 상태 | 진행 운동의 로컬·서버 상태 보호는 구현돼 있으며 별도 설정 상세는 미구현이다. | 미구현·비활성 메뉴를 표시한다. |
| 운동 데이터 내보내기 | 실제 계정의 내보내기 UI·요청 경로는 미구현이다. | 미구현·비활성 메뉴를 표시한다. |
| 앱 설치·오프라인 준비 | `AuthApp`의 `PwaStatus`로 안내·설치·업데이트를 제공한다. | 같은 컴포넌트의 검토 모드에서 안내를 제공한다. |
| 전체 운동 데이터 초기화·회원 탈퇴 | 실제 계정 설정의 화면·핸들러는 미구현이다. | 미구현·비활성 메뉴를 표시한다. |
| 로그아웃 | `AuthApp`의 확인 대화상자와 초안 보호를 거쳐 실제 controller에 연결된다. | 확인·취소 시안을 제공하며 실행 버튼은 비활성이다. |

`/demo`의 휴식 편집·로컬 저장 안내·Health는 독립된 로컬 데모 기능이다. 이 경로는 현재 계정의 실제 설정 기능으로 집계하지 않는다. 과거 `workout-read`의 제거된 휴식 표시는 조회 전용이었으며 현행 조회 카드로 이어졌다.

전체 Mock 시연은 기존 `ui-review`의 `/routine-preview?tab=settings`에서 계정 정보 → 운동 설정 → 데이터 및 앱 → 계정 및 데이터 삭제 → 로그아웃 순으로 제공한다. 기존 계정·인증·루틴·기록의 실제 동작은 해당 계정 경로에서 검증한다. 2026-11-12 CATALOG 마감에 포함해 시연 환경 보완을 커밋하며 위 미구현 기능은 후속 범위다.

전체 자동 테스트 551건과 타입 검사·빌드를 통과했다. 기존 4173번 LAN 서버의 격리 Chrome 320×568·393×852 터치 검증에서 마지막 설정 메뉴와 카탈로그 마지막 행 접근, 검색·필터·목록 스크롤 보존, 상세·목록·설정 복귀를 확인했다. Mock API 요청은 0건이었다. 사용자의 CATALOG 검토·커밋 승인은 위 마감 기록을 따르며, 별도 iPhone 실기기의 기종·Safari 관찰 결과는 이번 자동화 검증 기록에 포함하지 않는다.

#### 설정 메인과 계정 설정 리디자인 현황 — 2026-11-18

아래는 당시 구현과 검증 기록이다. 앱 설치·오프라인 준비 및 업데이트의 현재 기준은 [11절](#11-pwa-개발-규칙)을 따른다.

- [SettingsMain](../../src/features/settings/SettingsMain.tsx)은 요약·그룹·독립 로그아웃을 공통 Card/Button과 페이지 CSS로 구성한다. `AuthApp`은 기존 계정 조회로 확인한 마스킹 로그인 이메일과 연결된 로그인 수단을 전달한다. 고유 기기 수는 조회 미지원으로 표시한다. 값 조회 중에는 계정 카드 안의 스켈레톤을 사용한다.
- `AuthApp`이 계정·휴식 조회·카탈로그 이동과 현재 브라우저 로그아웃을 연결하고 설정 복귀 시 초점과 스크롤을 유지한다. 알림 조작은 개발 검토에만 연결한다. 디로딩 설정·데이터 상태·내보내기·초기화·탈퇴는 기존 비활성 행이다. [PwaStatus](../../src/pwa/PwaStatus.tsx)는 네이티브 접이식 영역에서 설치 가능 여부·준비·실패·업데이트와 오프라인 안내를 표시한다. 기존 로컬 운동 저장·이어가기와 서버 ACK는 [12절](#12-진행-운동의-로컬-보호-및-복원)을 따른다.
- [AccountSettings](../../src/features/auth/AccountSettings.tsx)는 공통 `RecordSubpageHeader`, `AccountDetailUi`와 페이지 CSS를 사용한다. `IdentityManagement`는 서버의 연결 목록, 이메일 연결·Google 폼·해제 확인을 표현한다. `AuthController`가 사용자·세대와 CSRF, OTP·조회·쓰기 경계를 관리한다. 최근 OTP 성공 표시는 마운트 상태의 `confirmedAt`으로 표시하는 피드백이며 권한 판정과 서버 이력 조회와 구분한다. [계정 API 범위](backend-ui-v0.9.md#설정-메인과-계정-설정-연동)
- `/routine-preview?tab=settings`의 [SettingsReview](../../tests/fixtures/review/SettingsReview.tsx)는 합성 계정과 세 로그인 수단 조합을 같은 상세 레이아웃에 주입한다. 운영의 컨트롤러와 쓰기 권한은 주입하지 않는다. 기기 관리로의 분기와 복귀는 다음 절을 따른다.
- **구현 당시 검증.** 설정 메인 `7f9f85b`에서 전체 645/645, 계정 설정 `8040054`에서 646/646을 기록했다. 두 작업에서 TypeScript·린트·프로덕션 빌드와 Chrome 320·375·393·430·1280px 검토를 수행했다. [컴포넌트](../../tests/components.test.mjs)·[인증 UI](../../tests/auth-ui.test.mjs)·[브라우저 회귀](../../tests/preset-review.test.mjs)를 구분한다. 이 결과는 문서 갱신 검증과 별개다.

#### 로그인된 기기 관리 구현 현황 — 2026-11-18

- [AccountSettings](../../src/features/auth/AccountSettings.tsx)의 기기 관리 행이 [LoggedInDevices](../../src/features/auth/LoggedInDevices.tsx)를 연다. `useScreenHistory`의 계정별 `account-devices:` 값으로 브라우저 뒤로가기를 지원한다. 새 화면에서는 제목에 초점을 두고 복귀 시 저장한 스크롤과 진입 버튼에 초점을 돌려준다. [탭 루트 전환](../../src/app/navigation.ts)에서 기기 관리 하위 상태를 정리한다.
- `LoggedInDevices`의 `DevicesState`는 미지원 기본값, 로딩, 실패, 준비된 스냅샷을 구분하는 화면 입력이다. API 응답 계약은 아직 없다. 운영은 별도 기기 요청을 보내지 않고 원격 버튼을 비활성화한다. 스냅샷 시연은 확인된 현재 ID와 최근 접속순으로 카드를 배치하고, 누락된 접속 상태를 온라인·오프라인 수치로 추정하지 않는다.
- 개발 검토 경로 `/routine-preview?tab=settings`에서 [SettingsReview](../../tests/fixtures/review/SettingsReview.tsx)가 [DevicesReview](../../tests/fixtures/review/DevicesReview.tsx)를 주입한다. 합성 기기·시각·편집 기기 예시와 세 종류의 검토 확인창은 운영과 분리된다. 공통 헤더·카드·버튼·Dialog를 재사용한다. 확인은 모달만 닫으며 세션 종료나 운동 상태 변경을 실행하지 않는다.
- 실제 운동 편집 여부는 기존 `WorkoutWorkspace`의 ACTIVE 세션, 편집 기기 ID·writer epoch 및 로컬 쓰기 보호를 따른다. 온라인 표시와 권한은 별개다. 인증 세션과 운동 편집 기기의 연결은 [서버 연동 과제](backend-ui-v0.9.md#로그인된-기기-관리-연동-경계)다.
- **구현 당시 검증(`f71427e`).** 전체 647/647, [인증 UI](../../tests/auth-ui.test.mjs)를 포함한 관련 94/94, TypeScript·린트·빌드·diff 검사 통과. [브라우저 회귀](../../tests/preset-review.test.mjs)에서 Chrome 320·375·393·430·1280px, 상태 전환, 확인창, 계정 설정 복귀를 확인했다. 실제 서버 원격 종료와 iPhone Safari·설치형 PWA는 당시 확인하지 않았다. 이번 문서 갱신의 검사와는 별도다.

<a id="catalog-0102--setting-01-실제-계정-마감"></a>

#### CATALOG-01·02 / SETTING-01 실제 계정 마감

2026-11-12 사용자가 현재 화면과 기능을 직접 확인하고 최종 승인했다. PWA 구현은 `9c276d5`, Backend 검토 실행 스크립트는 `ed70174`에 기록했다.

- CATALOG-01은 인증된 `GET /api/v1/standard-exercises/catalog`의 공개 운동에 이름·별칭 검색과 부위 필터를 적용한다. CATALOG-02는 선택한 표준 UUID로 `GET /api/v1/standard-exercises/{exerciseId}`를 호출하고 응답 UUID·필드를 검증한다. PRIMARY 순서와 첫 `핵심` 표시, SECONDARY, 분할·기구 설명·`instructionSteps`, 빈 값과 오류 상태를 처리한다. 상세에서 목록으로 돌아오면 검색어·필터·스크롤과 포커스를 복원한다. [계약](../../../overload-server/docs/api/standard-exercise-catalog.md)
- SETTING-01의 실제 계정과 Mock은 `SettingsMain`의 공통 정보 구조를 사용한다. 실제 계정 정보·두 휴식 설정·카탈로그·PWA 상태·로그아웃을 연결했다. 디로딩 설정, 운동 데이터 상태·내보내기, 전체 운동 데이터 초기화, 회원 탈퇴는 미구현 표시와 함께 비활성이다.
- V35 전용 검토 DB의 머신 하이 로우 한 종목에 원본 `nZZZy9m.gif`를 대표로 지정했다. 검토 전용 매핑은 같은 출처의 보호 경로를 사용한다. 기존 세션·회원 허용 행·대표 출처를 확인하고 `no-store`로 전송한다. **동작 시연**의 1:1 영역과 `object-fit: contain` 안에 흰색 배경 원본을 표시한다. 원본은 180×180px, 12프레임, 3초 주기 무한 반복이며 AscendAPI 출처를 표기한다. [보호 미디어 계약](../../../overload-server/docs/api/standard-exercise-catalog.md#보호-gif-전송과-ui-계약)
- 로컬 내부 검토 전용 계정은 구현된 앱 기능과 시연 대상 미디어의 열람 권한을 허용하는 것을 기본으로 한다. 실제 로그인·사용자 소유권·회원 권한 검사는 유지한다. 운영 계정 정책과 정식 미디어 제공은 별도다. 실제 파일·접근키·토큰·검토 전용 GIF 매핑은 프로덕션 산출물에 포함하지 않는다.
- 이전 작업 보고의 검증 결과다. 실제 V35 목록·상세 31종을 대조했고 Chrome 1280px·320px·393px에서 계정 설정·검색·필터·복귀와 원본 GIF 프레임 반복을 확인했다. 보호 응답은 인증 `200`과 원본 바이트 일치·`no-store`, 비로그인 `401`, 다른 종목 `404`였다. 설정 작업의 전체 자동 테스트 558건·관련 회귀 49건, GIF 작업의 관련 테스트 6건·Backend 보호 GIF 통합 1건, Lint·타입 검사·빌드가 통과했다. 이 수치는 단계별 실행 결과다. 자동 검증에서 실제 iPhone Safari는 사용하지 않았으며, 사용자의 직접 확인 및 최종 승인과 구분한다. 최종 마감에서는 테스트·Lint·타입 검사·빌드·화면 검수를 재실행하지 않았다.
- 마감 시 4180 프런트엔드, 3838 Backend 및 1954 제어 서비스, 3840 미디어 권한 검사·4181 Nginx를 정상 종료했다. V35 tmpfs PostgreSQL 32778은 종료 전에 Git 제외 경로에 전체 덤프를 보존했고, 해시·43개 테이블·주요 행 수와 전체 SQL 읽기를 확인한 뒤 종료했다. 새 DB로 복원 실행은 하지 않았다. 검토 포트 6개는 모두 해제됐다. [종료 및 복원 경계](../../../overload-server/docs/engineering/test-environment.md#catalog-검토-종료-기록)
- 후속 범위는 비활성 설정 기능의 실제 연결, 정식 제공용 대표 경로 전달과 미디어 권리·배포 설정, 실제 iPhone Safari 및 신뢰된 HTTPS 설치형 PWA 검증이다.

#### 기록 메인 레이아웃 검토 — 2026-11-17

- `StatisticsPanel`의 summary 화면과 `SessionRecordCard`의 recent 표시만 재배치했다. 주간 요약의 큰 달성률·진행 바·3열 지표, 설명과 선형 아이콘을 갖춘 2×2 분석 카드, 날짜/상태·루틴명·완료 종목 수/전체 경과시간의 3행 최근 기록을 적용했다. `RecordMain.module.css`에서 홈·루틴과 같은 5px 카드 모서리와 기존 Onyx 토큰을 사용하며 다른 화면 스타일은 유지한다.
- 주간 총 운동 시간은 현행 Overview에 없어 `미확인`으로 표시한다. 최근 종목 수는 기존 achievement.completed를 재사용하므로 일부 수행 종목 전체를 새로 세는 값은 아니다. API·조회/날짜 범위·합산·달성 판정·라우팅·저장/동기화는 변경하지 않았다. 정책 3-1~3-8의 미완성 구현도 이 UI 작업에서 전환하지 않았다.
- `npm run lint`, `npm run build`(TypeScript 포함), 전체 `npm run test` 640건을 통과했다. 초기 샌드박스의 localhost EACCES/Chrome 실행 제한은 제한 밖 재검증으로 구분했으며, 변경된 제목·카드 표시를 기존 회귀 검사에 반영했다. 기존 500kB 초과 청크 빌드 경고는 남아 있다.
- 기존 합성 데이터 `ui-review`에서 320/375/393/430px 및 PC 1440px의 넘침·2×2 크기·3열 잘림·긴 이름 최대 2줄·날짜/상태 같은 행·카드 간격·하단 내비게이션 여유를 확인했다. 분석 네 화면·월간 이력/검색·기록 상세와 복귀, 빈 상태·오류·느린 재조회 중 기존 화면 보존을 검증했다. 새 가상 지표나 실제 API 요청은 추가하지 않았다.
- **UI 구현 A / 최종 사용자 승인 B 대기.** 실제 API 신규 연동·DB 검증 C/D 및 iPhone Safari 실기기 검증은 이번 범위 밖이다. 요청에 따라 4180의 실행 식별자·PID를 확인한 카탈로그 프런트엔드만 종료했다. 4173 검토 환경은 피드백을 위해 유지하며 중간 커밋하지 않는다. PC는 `http://127.0.0.1:4173/routine-preview?tab=history`, 같은 사설 LAN은 `http://192.168.0.3:4173/routine-preview?tab=history`다.

#### 기록 메인 2차 시각 보정 — 2026-11-17

- 위 1차 구현에 이어 사용자 2차 요청을 적용했다. 요약의 하단 안내·여백을 제거하고 유산소 지표를 기존 SVG 방식의 발자국 아이콘으로 바꿨다. 분석/최근 제목은 18px·600으로 통일하고 분석 카드의 상시 강조 테두리는 없애되 기존 카드 배경·크기·클릭·키보드 포커스를 유지한다.
- 최근 기록의 기존 조회 범위를 `YY-MM-DD ~ YY-MM-DD`로 헤더에 옮겼다. 375/393/430px은 제목·기간·전체 보기 한 줄, 320px은 날짜를 다음 줄 오른쪽에 놓는다. 루틴명은 한 줄 말줄임이며 경과시간은 최근 카드에서만 `총 42분 / 총 1시간 / 총 1시간 10분`으로 표시한다. 기존 recordDuration의 분 단위 버림을 그대로 사용하고 원본 밀리초·미확인·완료 종목 수·조회/판정/라우팅은 변경하지 않는다.
- 320/375/393/430px과 PC 1440px에서 제목/기간/전체 보기 겹침, 2×2 정렬·3열 잘림·한 줄 말줄임·키보드 focus-visible·3행 상태 정렬·하단 내비게이션 여유와 기존 이동·빈 상태·오류·느린 재조회를 확인했다. 일회용 브라우저는 종료했고 기존 4173 디자인 환경은 유지한다. 4180은 닫힌 상태다. 실제 API·DB·합성 데이터 생성/시연 설정·다른 페이지·전역 테마는 변경하지 않았다. iPhone Safari 실기기 및 최종 사용자 승인은 별도이며 커밋하지 않는다.
- `npm run lint`, `npm run build`(TypeScript 포함)를 통과했다. `npm run test`의 두 병렬 실행에서는 각기 다른 Chrome 검사가 페이지 로드 시간 초과로 실패해 각 640/641건을 통과했다. 코드·제한 시간을 바꾸지 않고 `node --test --test-concurrency=1 tests/*.test.mjs`로 순차 재검증해 **641/641건을 통과**했다. 최근 시간의 42/60/70/135분·분 경계 버림·미확인 및 원본 불변 검사를 포함한다. 기존 500kB 초과 청크 빌드 경고는 유지한다.

#### 기록 메인 최종 UI 보정·마감 — 2026-11-17

- **최종 상태:** 기록 메인 디자인 승인·구현·커밋 완료. 기준 커밋은 `594cf2575df7aed2d440ebfd6d5bb28e9ed94fb5`이며 이번 문서 동기화 요청에서 사용자가 최종 승인을 확인했다. 공식 배치·문구는 [UI/UX 3.10절](../product/ui-ux.md#310-기록-및-설정--history--settings)과 [Decision Log 10.26절](../product/Overload_UI_Decision_Log_v0.9.md#1026--기록-메인-최종-ui-승인과-문서-동기화--2026-11-17)을 따른다. 실제 연동/통합 검증 범위와 UI 승인 상태는 구분한다.
- 사용자가 확정한 전체 구조를 유지하고 세 항목만 최종 보정했다. 발자국 두 발끝을 같은 진행 방향으로 정렬하고, 분석 네 카드 제목에 기존 `--text-primary`·15px·600 및 설명에 기존 보조색·12px·400을 적용했다. 최근 카드의 시작 시각은 기존 recordTime 결과에서 `MM.DD · 요일 한 글자 · HH:mm`으로만 포맷한다. 시계/덤벨·카드 크기/패딩/간격·기간 헤더와 320px 배치·시간대/정렬/판정/조회/이동은 유지한다.
- `npm run lint`, `npm run build`(TypeScript 포함), `node --test --test-concurrency=1 tests/*.test.mjs` **641/641건**을 통과했다. 320/375/393/430px 및 PC 1440px에서 이전 카드 너비·높이와 일치하고, 제목/설명 잘림·최근 날짜 형식·상태·말줄임·포커스·기존 이동 및 예외 상태를 확인했다. 기존 500kB 초과 청크 경고는 남아 있다.
- 이전 LAN 연결 초기화 문제는 검토 서버 재시작으로 해결했고 사용자가 iPhone 정상 표시를 확인했다. 이번 최종 세 항목의 실기기 재검토는 별도이며 자동 모바일 검증과 구분한다. 일회용 검증 브라우저는 종료했다. 기존 접속 요청에 따라 LAN 검토 서버(4173)는 유지하며 Backend·DB·방화벽을 변경하지 않았다.
- 사용자의 검증 후 커밋 요청에 따라 기록 메인의 1·2차 및 최종 UI, 관련 회귀 검사와 현황 문서 12개를 `594cf25` / `style(record): refine record main layout and UI` 로컬 커밋으로 마감했다. 커밋 직후 작업 트리가 깨끗함을 확인했고 원격 push와 신규 실제 API 연동·통합 검증은 수행하지 않았다. 앞선 절의 승인 대기·커밋 금지는 당시 검토 단계의 기록이다. 이번 후속 문서·와이어프레임 동기화는 별도 요청에 따라 커밋·push하지 않는다.
- 후속 문서 동기화 검증: 기존 HTML의 공통 CSS와 기존 함수 242개가 그대로임을 확인하고, 홈·루틴·설정·운동 현황·성장·주간 근육 계획/통계·월간 이력·상세 9개 화면의 폰 영역을 수정 전후 픽셀 비교해 일치함을 확인했다. 기록 메인은 320/375/393/430px의 넘침·헤더 겹침·3열/2×2·날짜·말줄임과 분석/이력/상세/복귀·하단 탐색·포커스·빈 상태를 검증했다. HTML 스크립트 구문을 확인했고 일회용 서버·브라우저는 종료했다. 이 작업에서는 앱 빌드·기능 테스트·DB·실기기 검증을 재실행하지 않았으며 위 641건은 `594cf25` 마감 당시의 결과다.

#### 운동 현황 UI 리디자인 검토 — 2026-11-17

- 운동 현황에만 한 줄 헤더, 단일 기간 카드, 독립 운동량 지표 2열, 검색 위의 세트/총중량 토글, 주간 달성 막대와 7열 상태 카드, 유산소 요약 2열을 적용했다. 공통 기간 컨트롤은 운동 현황 전용 표현을 선택하고 검색·차트 자체와 API·집계·판정·기간 정책은 유지한다. 다른 기간의 이전 데이터가 남아 있는 동안에는 그 기간을 별도로 표시한다.
- 유산소 누적 일수는 현행 집계에서 제공되지 않아 미확인으로 표시한다. 종류별 수행 요일도 기존 응답에서 확인할 수 없어 생략했다. 상단 상세 보기는 기존 펼침 동작을 사용하며 계획 시간·거리 출처·운동 이력 이동을 펼친 영역에 둔다. 주간 카드의 미확인·대기 표시에는 기존 기호를 적용한다.
- 린트·타입 검사·빌드와 전체 테스트 641건을 통과했다. Chrome의 320/375/393/430px에서 기간 이동·달력·검색/태그·목록 스크롤·차트 전환·유산소 펼침과 이력 이동·빈 상태/오류를 확인했다. 기록 메인·성장 추적·주간 근육 계획/통계·월간 이력은 393px 수정 전후 캡처가 일치했다.
- **UI 구현 A / 사용자 검토·승인 B 대기.** 기존 4173 격리 시연 환경을 유지한다. 새 실제 API 연동과 iPhone Safari 실기기 확인은 이 단계에서 수행하지 않았다. 요청에 따라 커밋하지 않는다.

#### 운동 현황 UI 2차 보정 — 2026-11-17

- 기간 행은 주간·월간 모두 한 줄을 사용한다. 기간 이동 버튼은 36px 정사각형과 44px 높이의 클릭 영역을 사용한다. 달력과 검색 버튼은 평상시 강조 테두리를 줄이고 키보드 포커스 표시를 유지한다. 두 세그먼트의 선택 표시가 200ms 동안 이동하며, 모션 줄이기 설정에서는 즉시 전환한다.
- 운동 현황의 검색 범위만 목록형 팝오버를 사용한다. 기존 범위 값·검색·태그를 공유하고 방향키·Enter·Space·Escape·Tab과 외부 클릭을 지원한다. 다른 화면은 기존 공통 검색 UI를 사용한다.
- 세션의 운동 날짜·시간대와 유산소 결과 시각은 확인할 수 있다. Overview의 `statistics.days`에는 종류가 없는 일자별 `cardioActiveMs`가 있고 `cardioByKind`에는 날짜가 없는 종류별 시간·거리·출처 합계가 있다. 종류별 요일과 누적 일수를 표시하려면 [통계 계약](../../../overload-server/docs/api/statistics.md)에 해당 근거를 추가해야 한다.
- `/routine-preview?tab=history&activity-demo=states`의 정상 조회 시연에서 운동 현황을 열면 직전 주의 전체·부분 달성, 미달, 휴식, 대기, 근거 미확인과 유산소 다일·단일·요일/거리 누락 예시를 확인할 수 있다. 명시적 조회 옵션을 선택한 시연 컨텍스트에서만 주간 달성과 유산소 표시값을 사용한다. **UI 구현 A / 사용자 검토·승인 B 대기.**
- 린트·TypeScript·빌드와 전체 테스트 641건을 통과했다. Chrome 320/375/393/430px에서 기간·달력, 팝오버 포커스·키보드·터치, 모션 줄이기, 합성 시연 분리 및 빈 상태·오류·기간 전환 중 로딩을 확인했다. LAN 검토는 4173을 사용한다. 실기기 Safari 검토는 남아 있다.

#### 운동 현황 최종 UI 승인 및 구현 완료 — 2026-11-17

- **UI 구현 A / 사용자 승인 B 완료.** `37512e9`의 [운동 현황 화면](../../src/features/statistics/StatisticsPanel.tsx), [기간 컨트롤](../../src/features/statistics/PeriodControls.tsx), [화면 전용 스타일](../../src/features/statistics/Activity.module.css), [검색 팝오버](../../src/features/statistics/SearchScopePopover.tsx)를 기준으로 한다. 최종 보정은 달력과 이전·다음 버튼의 외형 통일, 월간 `YYYY/MM`, 검색 입력 16px, `– 휴식 / · 미수행 / ? 미확인` 범례다. 기간·검색·차트 전환·상태 판정과 유산소 집계는 기존 경로를 사용한다.
- 최종 UI 작업에서 린트·TypeScript·빌드와 관련 테스트 31건을 통과했다. Chrome 320/375/393/430px에서 버튼·날짜 정렬·기간 이동·달력·검색/필터·세트/총중량을 확인했고, 사용자가 iPhone에서 검색 아이콘을 누른 뒤 키보드가 열리고 화면 배율이 유지됨을 확인했다. 위 641건은 2차 보정의 전체 검사 결과다. 실제 API 통합이나 DB 작업은 이번 UI 승인 범위에 포함되지 않는다.
- `/routine-preview?tab=history&activity-demo=states`의 정상 조회 시연에서 운동 현황을 열면 직전 주의 완료·부분 달성·미달·휴식·대기·근거 미확인을 시연한다. 완료 비율 합계는 2일분, 계획은 5일, 표시 달성률은 40%다. 유산소는 2시간 20분·4일, 러닝머신 `월 · 금` 8km, 자전거 `화` 7.5km, 야외 운동의 요일·거리 누락 예시를 제공한다. [시연 구현](../../tests/fixtures/review/activity-sample.ts)은 운동 현황에만 이 값을 제공한다.
- 운영 Overview의 `statistics.days[].cardioActiveMs`는 종류가 없는 날짜별 총시간이며, `cardioByKind`의 종류별 합계에는 날짜가 없다. 운영 화면의 요일 생략과 누적 일수 `미확인`을 유지한다. `상세 보기`는 같은 카드에서 펼쳐지고 `운동 이력` 버튼이 이동을 담당한다. [결정 기록](../product/Overload_UI_Decision_Log_v0.9.md#1027--운동-현황-최종-ui-승인과-문서-동기화--2026-11-17)과 [HTML](../product/Overload_UI_Baseline_Wireframe_v0.9.html)을 동기화한다.

#### 성장 추적 최종 UI 승인 — 2026-11-18

- **UI 구현 A / 사용자 승인 B 완료.** 커밋 `f6ad67d`의 [GrowthPanel](../../src/features/statistics/GrowthPanel.tsx), [전용 CSS](../../src/features/statistics/Growth.module.css), [헤더 연결](../../src/features/statistics/StatisticsPanel.tsx)을 기준으로 한다. 검색·성장 분석·이력의 3개 카드와 4분할 기간, 수치 상단에 맞춘 16px 증감 배지, 연·월·일·시가 있는 구분선 이력을 구현했다.
- 기존 검색·배치 선택·기간 조회·승인 사건·그래프 연결/툴팁·이력 정렬·상세 이동을 유지한다. 최신값은 선택 기간·배치의 조회값이며 다음 페이지가 있는 건수는 `불러온 N건`이다. 연결 세션이 없는 행은 이동하지 않는다. 일반 운동 수행 중량과 디로딩 중량은 공식 승인 성장선에서 제외한다. 꼭짓점별 상시 값 표시는 추가하지 않았다.
- 앞선 UI 작업에서 린트·TypeScript·빌드와 관련 23건을 확인했다. 병렬 실행에서 휴식 타이머 1건이 실패한 뒤 단독 재실행에서 통과했다. 배지 보정 후 린트·TypeScript·성장 테스트 7건이 통과했고 Chrome 320/375/393/430px에서 배지 상단 정렬·글자 크기·겹침을 확인했다. 이 수치는 당시 검증 기록이며 이번 문서 작업에서 앱 검사를 재실행한 결과가 아니다. iPhone 성장 추적 실기기 확인은 별도다.
- [UI/UX](../product/ui-ux.md#성장-추적)와 [결정 10.28](../product/Overload_UI_Decision_Log_v0.9.md#1028--성장-추적-최종-ui-승인--2026-11-18), 기존 밝은 무채색 [HTML](../product/Overload_UI_Baseline_Wireframe_v0.9.html)을 동기화한다. 이번 문서 갱신은 실제 앱 코드·API·시연 데이터 생성 코드를 변경하지 않는다.

#### C-02 성장 추적 — 2026-12-03

- 선택 기간에 공식 승인 사건이 있는 종목을 검색하고 종목 단위 이력을 직접 읽는다. 배치 선택 API와 UI를 제거했다. `GrowthPanel`은 종목·기간·시간대·계정 세대의 요청 경계를 사용하며, 이전 기간의 그래프를 새 기간의 응답으로 사용하지 않는다.
- 차트는 기존 시각 규격으로 배치별 선과 모든 사건 점을 표시한다. 선택 정보는 그래프 아래에 한 번 표시되고 겹친 사건은 이전·다음으로 확인한다. [C-02 결정](../product/Overload_UI_Decision_Log_v0.9.md#c02-growth-decision) · [성장 API](../../../overload-server/docs/api/approved-weight-growth.md)
- 프로덕션 빌드, 변경 범위 린트와 성장·전송 검사 28건을 통과했다. 전용 복사본에서 Chrome 화면 경계 테스트 6건도 통과했다. 일회용 V57의 Chrome에서 실제 승인 6건/배치 3개를 읽고 겹친 85kg 두 사건의 증감, 긴 루틴명, 320/375/393/430px 폭, 터치·키보드 선택과 늦은 기간 응답을 확인했다. 공통 환경과 iPhone 설치형 PWA는 사용자 검수 범위다.


#### 주간 근육 계획·통계와 공통 헤더 최종 UI 승인 — 2026-11-18

- 사용자가 UI 승인과 코드 커밋 완료를 확인했다. 기준 커밋은 `f2a6768`(`style(record): redesign weekly muscle views and unify subpage headers`)이다. [MuscleAnalysis](../../src/features/statistics/MuscleAnalysis.tsx), [StatisticsPanel](../../src/features/statistics/StatisticsPanel.tsx), [계획 CSS](../../src/features/statistics/WeeklyMusclePlan.module.css), [통계 CSS](../../src/features/statistics/WeeklyMuscleStatistics.module.css), [RecordSubpageHeader](../../src/components/RecordSubpageHeader.tsx)와 [헤더 CSS](../../src/components/RecordSubpageHeader.module.css)를 사용한다. 성장 추적의 연결은 [GrowthPanel](../../src/features/statistics/GrowthPanel.tsx)에 있다.
- 계획은 프리셋/분류·근육 세그먼트 카드 → `계획 세트 / 운동 예정일` 2열 요약 → 제목 옆 `0세트 포함` → 단일 분포 카드다. 통계는 이번 주 읽기 전용 날짜 행 → `분석 기준 / 측정 지표`의 두 줄 세그먼트 → 압축 세트 달성 요약 → 단일 통계 카드다. 두 페이지는 그룹명·선·오른쪽 합계, 그룹 상단 20px 간격과 기존 막대를 공유한다. 프리셋·조회·상태 키·정확한 0 필터·기여 계산·막대 정규화/상한·▼ 가이드는 변경하지 않았다.
- 계획의 운동 예정일은 기존 집계가 없어 `미확인`이다. 운영 부위 분류·전체 근육 목록·권장 범위의 미확인을 보존한다. 통계의 주간 전체 당시 계획·세트 달성률은 제공되지 않아 `미확인`과 빈 트랙이며 실제 완료 세트만 기존 값을 표시한다. 일수 기반 루틴 달성률이나 종료 세션 InitialPlan 합계를 주간 전체 계획으로 전용하지 않는다. 세트 모드의 분류 합계는 `합계 확인 불가`, 근육 소계는 기존 실제/당시 계획 기여 합이다. 총중량 그룹 소계는 숨기며 새 계획 kg·항목별 %를 만들지 않았다.
- 공통 헤더는 운동 현황·성장 추적·주간 근육 계획·주간 근육 통계에 적용했다. 최소 높이 44px·버튼 44×44px·SVG 24px·제목 22px/750/1.4, 공통 그리드 32px+가변 열/간격 2px·버튼 시작 −12px·헤더 패딩/마진 0이다. 페이지별 보정·중복 헤더 CSS를 제거했고 기존 핸들러·키보드 포커스·브라우저 뒤로/앞으로 이동과 상태 복원을 유지했다. 운동 기록 상세에는 미적용이다. 정확한 사용 규칙은 [공통 헤더](../product/ui-ux.md#313-기록-하위-페이지-공통-헤더)를 따른다.
- **이전 코드 작업의 검증 기록:** 계획·통계 작업 각각 린트·TypeScript·빌드와 관련 테스트 20건을 통과했다. 통계는 Chrome 320/375/393/430px × 보기 2종 × 지표 2종의 16개 조합에서 넘침·그룹 겹침과 전환 후 수치/막대 보존을 확인했다. 계획은 프리셋·0세트·분류/근육·가이드·미확인과 유산소 전용 0세트 예시를 확인했다. 공통 헤더 작업은 린트·TypeScript 포함 빌드·관련 테스트 최종 22건을 통과했다. SVG 전환으로 바뀐 접근성 이름에 맞춰 기존 UI 테스트 선택자 1곳을 수정한 뒤 재실행했다. 네 너비에서 네 헤더의 좌표·폰트·높이를 비교하고 본문 카드 위치·크기·텍스트가 변경 전후 동일함을 확인했다. 키보드 포커스/Enter, 브라우저 뒤로/앞으로, 기간·보기 상태 복원도 확인했다. 기존 번들 크기 경고는 유지됐다.
- 위 결과는 `f2a6768`에 포함된 UI 코드 작업 당시 기록이다. 이번에는 [UI/UX](../product/ui-ux.md#주간-근육-계획)·[결정 10.29](../product/Overload_UI_Decision_Log_v0.9.md#1029--주간-근육-계획통계와-공통-헤더-최종-ui-승인--2026-11-18)·기존 밝은 무채색 [HTML](../product/Overload_UI_Baseline_Wireframe_v0.9.html)을 동기화하며 앱 빌드·테스트·실기기·DB 검증을 재실행한 것으로 기록하지 않는다. 실제 API의 미연결 범위는 위 8.7절과 통계 계약에 남긴다.

#### 운동 기록 상세·전체 이력·최근 카드 최종 UI 승인 — 2026-11-18

당시 구현과 검수 기록이다. 현행 상세·종료 요약, 정정·복구·평가의 적용 범위는 [2026-11-29 마감](#workout-record-detail-closeout)을 따른다.

- 사용자가 최종 승인과 코드 커밋 완료를 확인했다. 기준은 `3bd64a4`(`style(record): refine workout detail and unify history UI`)다. [WorkoutSummary](../../src/features/workout-flow/WorkoutSummary.tsx)의 상세 모드와 [상세 CSS](../../src/features/workout-flow/WorkoutRecordDetail.module.css), [RecordFeed/SessionRecordCard](../../src/features/history/RecordFeed.tsx), [StatisticsPanel](../../src/features/statistics/StatisticsPanel.tsx), [공통 카드 CSS](../../src/features/statistics/RecordMain.module.css)를 사용한다. 종료 직후 요약의 후속 시각 배치는 [홈 운동 프로세스 현황](#홈-운동-프로세스-리디자인-현황--2026-11-18)을 따른다.
- 상세는 공통 헤더·요약·조건부 `중량 변경 승인 이력`·WEIGHT/CARDIO 통합 목록·기존 dataNote의 기록 보존 안내·복귀 버튼이다. 날짜/시작–종료·기록 메인과 같은 상태 아이콘/명칭·기존 ⋮ 메뉴와 최대 2줄 루틴명, 전체/웨이트/유산소 3열×2단을 표시한다. 미확인 시간 `–`와 확인된 0, 시간 관계 경고와 미수행 원인·미입력/출처 표시를 구분한다.
- 승인 이력은 제목만 확정 명칭으로 바꾸고 승인·미승인·감량·유지/근거 부족·오류 등 기존 데이터와 노출 정책을 보존했다. 기본 펼침·접기 UI, 카드 앞뒤 10px·세로 패딩 8px을 적용했다. 종목 번호와 `수행 / 장비 / 세트 볼륨` 3열, 종목 간 구분선과 간격을 정리했다. CARDIO의 12px 추가 마진은 WEIGHT 다음 형제 섹션일 때만 적용해 유산소 단독의 중복 여백을 없앴다. 수정 배지는 `result.corrected`로 확인되는 시간에만 붙이며 timerMs 원본을 보존한다. 거리·심박·속도는 항목별 수정 근거가 없어 추정하지 않는다.
- **2026-11-20 표시 조건 정정.** `SavedWeightReview`는 과거 상세에서 서버가 반환한 증감량 권고와 추천 중량 또는 실제 승인 사건이 있을 때만 승인 이력 카드를 렌더링한다. 유지·근거 부족·빈 조회는 카드를 표시하지 않으며 조회 중과 오류는 별도 상태다. 이력과 최초/현재 평가 조회는 기존 데이터를 사용한다.
- `SessionRecordCard`는 최근/전체 이력의 동일한 3행 카드다. 기존 achievement.completed/planned와 시간 값을 표시하며 조회된 요약이 없으면 기존 상세 조회 필요 안내를 남긴다. 분모·완료 판정·운동 시간·세트/볼륨을 새로 계산하지 않는다. 전체 이력은 기존 주차 제목/범위·월 필터/정렬·같은 날 복수 기록·추가 로딩/중복 제거·오류 재조회·상세 이동을 유지한다.
- 기존 `RecordSubpageHeader`를 전체 이력과 상세에 적용했다. 전체 이력은 `PeriodControls`의 activity 표시 variant와 monthOnly/compact, `SearchList`의 renderScope에 `SearchScopePopover`를 연결한다. `Activity.module.css`의 기존 페이지/검색 스타일과 `RecordMain.module.css`의 카드 스타일을 재사용하며 새 검색/카드 컴포넌트는 없다. 이력은 루틴별/운동별, 운동 현황은 기존 4개 범위를 유지한다. 검색 결과 생성·API·기간/상태 키·탐색은 호출부의 기존 책임이다.
- **당시 코드 작업의 검증:** 상세 초기 작업은 린트·TypeScript 포함 빌드, 관련 단위/컴포넌트 58건과 브라우저 회귀 2건이 통과했다. 공유 종료 요약 4개 모드의 렌더링이 변경 전후 같았다. 상세 메뉴 4개 항목·Escape·평가 이력 복귀·접기/펼치기·승인/미승인 보존과 시간 배지의 범위를 확인했다. 후속 최종 보정/이력 통일은 린트·TypeScript·빌드, 관련 52건과 기존 브라우저 회귀 1건이 통과했다. 바뀐 날짜·헤더·카드 표현에 맞춰 테스트 선택자/기대값을 갱신한 뒤 재실행했다. 기존 번들 크기 경고는 남았다.
- Chrome 320/375/393/430px에서 긴 루틴/제조사명·상태/메뉴·세트별 수치 3열의 겹침과 넘침을 확인했다. WEIGHT 단독·CARDIO 단독·혼합의 첫 섹션 오프셋은 같은 15px이었고 승인 카드의 열림/닫힘 앞뒤 간격은 각 10px이었다. 최근/전체 카드의 스타일이 같았으며 월/달력·루틴/운동 검색·선택 해제·주차/기록 ID 보존·상세 복귀를 확인했다. 추가 로딩·중복 방지·기존 행을 보존하는 오류·재조회는 격리된 읽기 전용 응답으로 검증했다. 실제 API/DB 통합과 iPhone 실기기 검증을 이 UI 결과로 완료 처리하지 않는다.
- 위 수치는 이전 UI 코드 작업 기록이다. 이번에는 [UI/UX](../product/ui-ux.md#운동-기록-상세)·[결정 10.30](../product/Overload_UI_Decision_Log_v0.9.md#1030--운동-기록-상세전체-이력최근-운동-최종-ui-승인--2026-11-18)·기존 밝은 무채색 HTML을 동기화한다. 앱 코드·테스트·API·합성 데이터 생성 코드는 변경하지 않고 전체 앱 빌드/테스트도 재실행하지 않는다. 합성 이력의 운동명 검색은 운영 서버 연결 완료 근거가 아니다.

#### 홈 운동 프로세스 리디자인 현황 — 2026-11-18

**`4607d99` 당시의 UI 구현 및 검증 이력.** 현행 홈 ACTIVE·준비·전환·고정 시간 바와 종료 요약은 [P1 개선](#p1-01부터-05까지-구현과-검증)과 [현재 UI/UX](../product/ui-ux.md#35-스트레칭워밍업--warmup)를 따른다.

| 구간 | 실제 경로 |
|---|---|
| 진입 | `HomePanel`의 오늘 루틴·`운동 이어가기` → `WorkoutWorkspace`의 START 또는 기존 ACTIVE 진입. 계정·세대와 최신 루틴 버전을 확인한다. 진행 화면은 ACTIVE 세션의 편집권에 묶인다. |
| 진행 | `LocalWorkoutScreen`에서 `LocalWorkoutController`와 IndexedDB3/schema2 운동 문서를 연결한다. `LocalWorkoutFlow`가 현재 종목·준비 상태·휴식·모달과 CTA를 구성하고 `WorkoutFrame`의 시간 바·고정 footer를 사용한다. 웨이트는 `WeightFocus`와 `WeightChange`, CARDIO는 `CardioFocus`와 `DurationWheel`을 사용한다. |
| 시간과 쓰기 | 전체 경과시간·휴식 종료 시각·유산소 누적/실행 구간에서 표시를 파생한다. 250ms 표시 갱신과 저장을 구분한다. CARDIO 적용 시간은 기존 초안에 반영하고, 확정 시 원본 `timerMs`와 유효 `activeMs`를 함께 저장한다. 진행 수행·취소·동기화는 기존 스냅샷 경로로 처리한다. [로컬 보호](#12-진행-운동의-로컬-보호-및-복원) |
| FINISH와 복귀 | 종료 의도에서 최종 상태·실제 종료 시각을 고정한다. 서버 FINISHED 확인을 기기에 보존하면 `WorkoutWorkspace`가 해당 세션의 요약 모드를 선택하고 기록 탭에 연다. `ClosedWorkout` → `WorkoutSummary`의 즉시 요약에서 헤더·하단 버튼은 홈으로 돌아간다. 과거 상세는 별도 기록 선택으로 연다. |
| 중량 검토와 공유 UI | 같은 `WorkoutSummary`·`RecordSubpageHeader`·상세 CSS를 시각 표현에 재사용한다. 즉시 요약의 `SavedWeightReview`는 기존 V36 조회·조건 검사·수정·명시 승인·재조회를 사용한다. 상세는 당시 이력을 읽고 정정·삭제를 제공한다. 누락 수행 복구의 현행 범위는 [후속 FRONT 구현](#workout-handoff-front-status)을 따른다. `summary-data.ts`의 요약 판정과 `recordSummary`의 상세 판정은 현재 구현에서 다르다. |

합성 `WorkoutReview`·`WorkoutRecordReview`는 표시 컴포넌트를 재사용하고 시연 상태를 메모리에서 처리한다. 정책 3-1의 달성 통일, 조합 메모의 기기·서버 영속 저장, 실제 경사도 및 전역 컴포넌트 정리는 별도 범위다.

**검증 이력.** 유산소 Chrome 320·393·1280 CSS px와 키보드 모사, 시작/정지/재개/정정/취소/확정 및 격리 컨트롤러의 중복 확정 방지, 종료 요약 Chrome 320·375·393·430·1280 CSS px와 합성 증량/감량 편집·복귀를 검증했다. 후속 `44300ab` 기준 전체 **644/644**, TypeScript·린트·프로덕션 빌드가 통과했다. 이 문서 동기화는 기존 검증 이력을 기록한다. iPhone Safari 실기기와 리디자인 후 실제 서버 승인·DB 반영은 위 합성 검증과 별도다.

#### 루틴 탭 리디자인 현황 — 2026-11-18

- [WorkoutWorkspace](../../src/features/workout-online/WorkoutWorkspace.tsx)는 루틴 목록에서 ID를 선택하고 상세를 조회한 뒤 `RoutineDetail` 또는 `RoutineForm`을 연다. 선택 ID·계정/데이터 세대에 따른 화면 이력과 기존 관리 권한·진행 보호를 적용한다. 당시 상세의 START는 기존 controller를 사용했고 삭제는 확인과 버전 검증을 거쳤다. 현행 시작 경로는 [추가 승인](#front18-refresh-status)을 따르며 삭제 보호는 계속 적용한다. 목록 또는 원래 진입 화면으로 복귀하는 기존 이력 경로를 사용한다.
- [RecordSubpageHeader](../../src/components/RecordSubpageHeader.tsx)의 선택 액션으로 상세에만 편집 버튼을 배치한다. 생성·편집은 같은 폼과 CSS 모듈을 사용한다. 상세는 별도 컴포넌트와 CSS 모듈이며 세 화면은 공통 `Card` 및 토큰을 공유한다. [시각 규칙](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#11-루틴-상세편집생성--2026-11-18)
- WEIGHT는 `ExerciseSearch`, `EquipmentFields`, 카탈로그 분류를 사용한다. 인라인 증감은 원판식·스택식 2.5kg, 그 외 1kg이다. `KgWheel`은 기존 [NumberWheel](../../src/components/NumberWheel.tsx)과 직접 입력을 사용한다. 부하·제조사·종목 조합 변경은 기존 승인값을 이관하지 않는다. [CombinationMemo](../../src/features/workout-online/CombinationMemo.tsx)는 현 계정·데이터 세대의 마운트 메모리 초안이며 루틴 요청에 포함되지 않는다.
- CARDIO는 [CardioPlanFields](../../src/features/workout-online/CardioPlanFields.tsx)와 기존 카탈로그 선택을 사용한다. 신규 배치는 표준 운동 및 기록 설정 두 ID를 저장한다. 상세의 분류는 해당 선택 목록의 실제 매핑을 사용한다. 기존 활동 ID 단독 매핑은 대분류, 확인되지 않은 경우는 미확인을 표시한다. 생성 카드에도 분류 행이 있고 편집 카드 제목에는 없다. 루틴의 목표와 세션의 실제 측정은 각각 기존 타입을 사용한다.
- 폼의 새 종목 선택만 추가 카드 ID를 기록한다. 카드가 렌더링되고 키보드로 좁아진 `visualViewport`가 회복되면 헤더 아래 약 8px로 스크롤한다. 짧은 마지막 카드에는 도달 여백을 두며 자동 포커스는 하지 않는다. 움직임 줄이기에서는 즉시 이동한다. 본문 스크롤과 고정 헤더·푸터, 안전 영역, 텍스트 키보드 감지는 폼의 두 모드에서 사용한다.
- 헤더와 푸터 취소는 같은 초안 확인을 사용하고 브라우저 이탈에도 미저장 보호를 적용한다. 저장 요청은 검증 후 고정하며 실패 시 초안을 유지한다. 생성 POST는 초안 UUID를 재사용하고, 편집 PUT은 기존 버전·배치 상태·명시 승인 목록을 보낸다. 복원 후보 조회, 삭제, 일정 배정의 요청은 [연동 계약](backend-ui-v0.9.md#루틴-관리-연동--2026-11-18)을 따른다.
- **코드 변경 당시 검증.** Chrome 320·375·393·430 CSS px 등에서 상세와 편집·생성을 검토했다. `3f761b2` 마감 기록에는 전체 테스트 644/644, 타입 검사·린트·빌드 통과가 있다. 앱 테스트 결과는 해당 코드 변경의 이력이며 이 문서 갱신에서 재실행한 결과와 구분한다. 실제 계정의 생성·수정·삭제 및 iPhone Safari·설치형 PWA는 해당 검토에서 확인하지 못했다.

#### 공통 하단 내비게이션 리디자인 현황 — 2026-11-19

- [AppShell.tsx](../../src/app/AppShell.tsx)는 운영 `AuthApp`과 합성 `RoutinePreview`가 공유한다. 홈·루틴·기록·설정의 버튼은 전달받은 `tab`을 기준으로 `aria-current="page"`를 설정하고 `onNavigate`를 부른다. 재선택 시 탭 루트로 복귀하고 뒤로·앞으로 이동 시 기존 [탐색 이력](../../src/app/navigation.ts)이 화면 상태를 복원한다. 초안 이탈 확인, 모달 이력, 기존 세션 및 휴식 푸터 경로를 사용한다.
- `useTabBarCollapse`는 표시 중에만 `window`의 passive 스크롤 이벤트를 받는다. `requestAnimationFrame`에서 `document.scrollingElement.scrollTop`을 문서의 실제 범위로 제한하고 이전 위치와의 차를 같은 방향으로 24px씩 누적한다. 방향 전환이나 열린 모달에서는 누적값을 초기화한다. 새 탭이나 표시 조건 변경, 최상단에서는 펼침을 기본으로 한다. 모달과 내부 목록의 별도 스크롤은 문서 위치를 바꾸지 않는 한 대상이 아니다. 포커스가 비활성 탭에 있을 때는 자동 축소를 보류한다. 조건 변경과 해제 시 이벤트 및 예약 프레임을 정리한다.
- 접힌 활성 버튼은 `하단 메뉴 펼치기` 이름과 `aria-expanded=false`를 사용하며, `onNavigate` 대신 펼침만 수행한다. 비활성 버튼은 `inert`와 `aria-hidden`으로 접근성을 차단한다. 펼친 상태의 Tab·Enter·Space, `aria-current="page"`, `focus-visible`과 기존 SVG는 유지한다. 홈·설정은 검은색 `fill` 및 `evenodd`, 루틴·기록은 활성 3px 검은색·비활성 1.6px 중립색 윤곽선이다.
- [AppShell.module.css](../../src/app/AppShell.module.css)는 표면의 크기와 탭 칸의 위치를 분리한다. 펼침 칸은 고정된 4등분 트랙을 사용한다. 각 칸의 `transform`이 자신의 중심과 전체 중앙을 잇고, 버튼 너비와 SVG의 `scale`·불투명도는 각각 적용한다. 완료 시 칸을 재배치하는 단계가 없다. 캡슐은 탭 인덱스의 `transform 200ms ease`와 접힘에 쓰는 독립 `translate`를 사용한다. 접기 320ms·펼치기 340ms의 `cubic-bezier(.32, .08, .26, 1)`에 맞춰 `#6C93C6`과 `#5E82B1`을 전환한다. `prefers-reduced-motion: reduce`에서는 전환을 끈다. [시각 명세](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#15-공통-하단-내비게이션--2026-11-19)
- 확장 표면은 `min(calc(100% - 24px), 336px)` × 56px, 축소 표면과 버튼은 46×46px이다. 두 상태에서 `viewport-fit=cover`와 `--tabs-offset: env(safe-area-inset-bottom)`을 유지한다. `.withTabs`의 `56px + --tabs-offset + 16px` 패딩은 접힐 때도 유지한다. 보이는 `WorkoutFrame`이 자체 고정 액션 영역을 확보하는 경우 셸 패딩을 해제한다.
- 인증됐고 집중 화면 또는 키보드 표시 상태가 아니면 탭바를 표시한다. `visualViewport.resize`와 `focusin`·`focusout`에서 다음 애니메이션 프레임에 측정한다. 확대 배율이 1.01 이하이고 레이아웃 높이 `max(innerHeight, documentElement.clientHeight)`와 `visualViewport.height`의 차가 100px을 넘을 때, 편집 가능한 입력에 포커스가 있거나 이미 키보드로 숨긴 상태라면 계속 숨긴다. 뷰포트가 복구되면 현재 탭 위치로 표시한다.
- **이전 검증 이력.** 확장 탭바와 최초 접기·펼치기 단계의 전체 651/651은 당시 결과다. 마지막 좌표 보정 전 Chrome 320·375·393·430·1280px에서 프레임·색상 전환을 측정했고, 모의 안전 영역 0px·34px에서 하단 간격 0px·34px, 본문 여백 72px·106px을 확인했다. 같은 개선 단계의 전체 테스트는 650/651로, 펼침 프레임 검사가 실패했다.
- **최종 코드 검증 범위.** 마지막 보정 이후 관련 단위 테스트 30/30, TypeScript·린트·프로덕션 빌드·`git diff --check`가 통과했다. 기존 500kB 초과 청크 경고가 남아 있다. 자동 승인 검토의 사용량 한도로 최종 Chrome과 전체 재실행이 보류됐다. iPhone Safari·설치형 PWA의 스크롤 감도·터치 관성·홈 인디케이터·소프트 키보드·애니메이션은 실기기에서 검증해야 한다. 앱 전역 공통 UI 모듈 정리는 별도 작업이다.

<a id="f76-modal-stability"></a>

#### S-06 / F-76 운영 모달 초기 표시 조사 — 2026-12-05

**검증 기준.** FRONT `aaebacb`와 F-76 작업 트리를 비교했다. 운영 `src`에서 네이티브 `<dialog>`와 `showModal()`은 [공통 Dialog](../../src/components/Dialog.tsx)에 집중되어 있다. 직접 호출, `ActionDialog`, `useConfirmation` 및 운동 모달 래퍼의 분기를 조사했다. `ConnectedDropdown`, 메뉴·도움말 팝오버, 인라인 검색·기록 정정·유산소 완료 확인, 운동 중 실제 어둡게 표면, 전용 상세 화면과 브라우저의 파일·설치·이탈 확인 UI는 앱 모달 목록에서 제외했다.

**공통 표시 방식.** 호출부 상태가 열림을 결정하고 React가 콘텐츠와 닫힌 네이티브 요소를 마운트한 뒤 `showModal()`로 표시한다. `ActionDialog`와 `useConfirmation`도 이 경로를 사용한다. 상위 상태가 바뀌면 콘텐츠를 다시 렌더링할 수 있으며 조사한 호출부에는 열림 직후 공통 모달을 교체하는 키가 없다. 제목 또는 지정한 초기 포커스, 네이티브 딤과 배경 스크롤 잠금, 닫기 후 포커스 복귀는 공통으로 적용한다. 공통 본체와 딤에 등장·퇴장 애니메이션은 없다. 요청 중 버튼의 지연 진행 표시, 회전 아이콘, 휠 스냅, 키보드 뷰포트 대응은 각 조작의 기존 전환이다.

| 화면과 진입 | 컴포넌트 | 초기 상태와 열린 뒤 변화 | 확인 범위 |
| --- | --- | --- | --- |
| 설정의 앱 설치·업데이트 안내 | `PwaStatus → Dialog` | 설치 가능 상태나 대기 중 업데이트로 본문을 결정한다. 브라우저 설치 창은 명시적 조작 뒤에 열린다. | 소스 조사. 네이티브 설치 창 별도 |
| 설정 로그아웃·현재 기기 로그아웃·모든 기기 로그아웃 | `AuthApp → Dialog` | 기존에는 IndexedDB 확인 전 대기 본문을 열고 동일 DOM에 확인 버튼을 추가했다. 이제 조회가 끝난 뒤 전체 선택지를 공개한다. 이후 재검사·동기화 실패는 메시지나 선택지를 갱신할 수 있다. | 설정 경로에서 최초 표시 변화 재현 및 수정 확인. 기기 메뉴는 같은 호출 경로를 소스로 대조 |
| 내 계정의 로그인 수단 해제, 다른 기기 개별·전체 로그아웃 | `IdentityManagement`, `LoggedInDevices → Dialog` | 선택 시 제목과 범위를 구한다. 원격 기기의 운동 경고는 기기·편집권 상태에 의존하며 요청 후에는 쓰기 잠금이 적용된다. | 소스 조사. 실제 원격 세션 미사용 |
| 전체 운동 데이터 초기화·회원 탈퇴 | 각 설정 화면의 `ActionDialog` | 재인증과 현재 세대 확인 뒤 전체 확인 내용을 표시한다. 최종 조작 이후만 진행 상태가 바뀐다. | Chromium 확인·취소 및 초기화 대표 프레임 계측 |
| 휴식 설정·알림 설정에서 변경 폐기, 루틴 폼 이탈, 프리셋 순환·일정 배정 이탈, 기록 정정 이탈, 승인 초안 이탈 | `RestSettings`, `AccountRestAlertSettings`, `RoutineForm`, `PresetOrderEditor`, `WeeklySchedulePanel`, `ClosedWorkoutView`, `WeightReview → useConfirmation` | 폐기 요청과 문구를 함께 설정한다. 미저장 상태와 History 보호가 진입을 결정한다. 요청형 확인에는 취소 초점과 쓰기 잠금이 적용된다. | 소스 조사. 대표 폐기 모달의 History·포커스 기존 회귀 사용 |
| 루틴 삭제, 루틴 저장 전 중량 승인, 주간 일정 이름 변경·삭제·배정 저장 확인 | `WorkspaceView`, `RoutineForm`, `WeeklySchedulePanel → Dialog/useConfirmation` | 현재 루틴·프리셋·유효 초안으로 폼 또는 확인 내용을 준비한다. 저장 시 잠금이 적용된다. 일정 삭제 대상의 목록은 현재 조회값을 따른다. | 소스 조사. 개별 서버 쓰기 미사용 |
| 루틴 편집의 웨이트 종목 변경, 운동 진행의 종목 목록·순서·웨이트 추가·교체 | `RoutineForm`, `ExerciseList`, `SessionExerciseSearch → Dialog` | 준비된 종목 목록을 열고 검색·정렬 조작으로 내용이 바뀐다. 루틴 교체의 최신 중량·메모는 후보 선택 뒤 준비되고, 확정할 때 기존 자리에서 목록을 닫는다. | 루틴 웨이트 검색·복귀 Chromium 회귀. 모든 검색 변형 프레임은 미계측 |
| 진행 중량 변경, 유산소 추가·계획 편집, 중량 검토의 승인 예정 중량 수정 | `WeightChange`, `SessionCardioPlan`, `ApprovalWeightDialog → Dialog` | 최초 입력을 동기 초기화한다. 유산소 후보 선택 후 폼으로 바뀌고 수치 휠을 중첩할 수 있다. 저장 실패 또는 직접 선택에 따른 내용 변경은 기존 동작이다. | 소스 조사. 개별 화면 전후 프레임 미계측 |
| 운동 종료, 현재 종목 제외, 웨이트·유산소 완료 취소 | `ConfirmWorkoutAction → Dialog` | 진입 시 제목·현재 문맥을 준비한다. 운동 시계 등이 부모를 다시 렌더링할 수 있으며 저장·실패는 기존 내용으로 표시된다. | 소스 조사. 실세션의 개별 프레임 미계측 |
| 진행 중 승인 해결, 종료 요약의 중량 승인, 과거 기록의 보류 승인 해결 | `ApprovalControls`, `WeightReview`, `ClosedApproval → Dialog/useConfirmation` | 선택·중량 초안으로 확인하며 과거 재승인은 기준 중량을 조회한 뒤 연다. 제출 결과와 오류는 같은 흐름에서 갱신한다. | 소스 조사. 실제 승인 미사용 |
| 기록 전체 삭제, 미확정 기록의 현재 기록 확인 완료 | `ClosedWorkoutView → DeleteDialog/useConfirmation` | 조회한 기록으로 확인을 준비한다. 제출 중 잠금과 응답 결과 안내를 유지한다. | 소스 조사. 실제 삭제 미사용 |
| 운동 진입·복원 실패, 인계 실패, FINISH 결과 미확인, 로컬·서버 저장 상태 | `WorkoutWorkspace`, `LocalWorkoutScreen`, `WorkoutHandoff`, `LocalWorkoutView → ActionDialog/Dialog` | 실패나 저장 상태가 확인되면 연다. 열린 상태의 재시도 진행, 오류 문구, 동기화·편집권 확인 결과에 따라 내용이 바뀌는 경우가 있다. | 소스 조사 및 공통 메시지형 회귀. 실제 장애별 프레임 미계측 |
| 세트 사이 휴식·루틴·진행·기록 정정·유산소의 반복/중량/시간/거리 등 숫자 선택 | `NumberWheel → Dialog` | 현재 값 시드를 처음에 만든다. 기존에는 다음 프레임에 내부 목록을 이동했다. 이제 네이티브 표시 직후 첫 프레임 전에 중앙 위치를 적용한다. 직접 입력은 사용자가 선택하면 포커스와 키보드에 맞춰 전환한다. | 휴식 시간에서 최초 위치 이동 재현 및 수정 확인. 같은 휠의 모든 필드별 프레임 미계측 |
| 휴식 타이머 알림의 전체 화면 어둡게 미리보기 | `RestAlertSettings → Dialog(surface="fullscreen")` | 미리보기가 켜질 때 전용 표면을 열고 같은 DOM에서 남은 시간을 갱신한다. 종료 뒤 원래 버튼으로 포커스를 복원한다. | 기존 휴식·오디오 Chromium 회귀 |

**재현 및 수정 경계.** 격리 프로덕션 셸 Chromium 320·375·393·430·1280px에서 네이티브 열기 호출과 열린 직후 연속 프레임을 구분해 측정했다. 기존 로그아웃은 로컬 읽기를 보류하면 약 194px 높이와 버튼 2개로 표시됐고, 수정 후에는 읽기가 끝나기까지 닫힌 상태를 유지하며 일반 선택지는 첫 프레임부터 약 260px와 버튼 3개였다. 숫자 휠은 기존 첫 `requestAnimationFrame` 표본에서 시드가 1,560px 벗어나고 다음 표본에서 0px가 됐다. 수정 후 첫 프레임 표본부터 0px였다. 두 경우 모두 네이티브 열기는 1회였으며 재마운트나 공통 등장 애니메이션이 원인이 아니었다. `Dialog`의 열림 직후 콜백은 휠만 사용한다. 공통 색상·배치·History·딤 정책은 기존 경로를 따른다.

**완료 범위.** 모션 감소를 적용한 375px도 같은 첫 프레임을 확인했다. 보류 중 운동이 있는 로그아웃의 버튼, 초기화 확인, 배경 스크롤·초점 복귀, Escape·History 닫기, 화면 이탈 후 늦은 로그아웃 조회 결과 차단을 확인했다. F-56 휴식 미리보기와 P-02B 검색 모달 회귀도 통과했다. 공통 Preview의 새로고침 회전 검사 실패는 변경 전 HEAD의 같은 검사에서 재현됐다. 스크린샷 4 원본을 확인할 수 없어 두 재현의 스크린샷 일치는 미확인이다. 실제 계정·실제 서버 장애와 iPhone Safari·설치형 PWA는 별도 검증 범위다. [프레임 회귀 검사](../../tests/settings-reload.test.mjs)

<a id="f78-warning-exit"></a>

#### S-08 / F-78 로그아웃·운동 종료 색상 — 2026-12-05

F-77 조사 당시 설정 로그아웃은 화면별 로즈색 규칙보다 공통 `outline` 규칙의 우선순위가 높아 흰색 글자·아이콘과 회색 테두리로 표시됐다. F-78은 설정 버튼에만 적용되는 선택자로 투명 배경에 `--status-warning` 글자·아이콘과 1px 외곽선을 적용한다. 준비운동 상단의 중립색과 유산소 상단의 로즈색은 실제 `종료` 버튼에 지정한 Warning 글자색으로 통일했다. 웨이트 하단은 2px 외곽선과 기존 치수를 유지하며 글자·테두리를 Warning으로 바꿨다. 웨이트 하단과 상단 `종료`의 현행 모양은 [2026-12-28 결정](../product/Overload_UI_Decision_Log_v0.9.md#preview-review-decision)을 따른다.

`남은 유산소 건너뛰고 종료`는 기존 FINISH를 바로 호출하므로 공통 `Button`의 `warning` 채움을 사용한다. `운동 종료 및 요약`과 `동기화 후 로그아웃`은 `primary`를 사용한다. 두 확인창과 영구 삭제의 Danger 표현, 저장 및 동기화 경로는 기존 구현을 공유한다. [설정 CSS](../../src/features/settings/SettingsMain.module.css) · [운동 CSS](../../src/features/workout-flow/WorkoutFlow.module.css) · [종료 호출부](../../src/features/workout-local/LocalWorkoutFlow.tsx)

격리 Chromium 320·393·430px에서 기준 `c66816e`와 기본·호버·누름·키보드 포커스의 색상과 치수를 비교했다. 준비운동·유산소 상단과 웨이트 하단은 같은 미완료 종료 확인창을 열었고 취소 후 운동 스냅샷을 보존했다. 로그아웃 취소 후 인증을 유지했다. 종료 확정과 유산소 건너뛰기의 기존 FINISH 호출, 처리 중 잠금 및 모의 ACK 보존을 확인했다. 유산소 진행에는 별도 하단 종료 버튼이 없으며 기존 푸터와 유산소 완료 후 요약 액션의 일반 강조색을 확인했다. 실제 서버, iPhone Safari와 설치형 PWA 실기기 검증은 별도 범위다.

#### 공통 UI 컴포넌트와 독립 Preview — 2026-11-19

**당시 구현·검토 범위.** `2a1e10e`는 공통 UI 초기 구현과 독립 Preview 검토의 기록이다. 당시 서비스 화면은 각 호출부의 버튼·저장·검색 흐름을 사용했다. 아래 속성·검증은 초기 범위이며 현재 서비스 적용과 Preview의 실행 경계는 [FRONT 18 현황](#front18-stage3)을 참조한다. [초기 결정](../product/Overload_UI_Decision_Log_v0.9.md#1039--공통-ui-컴포넌트와-독립-preview--2026-11-19) · [공통 UI Preview 검수](#front18-stage3)

| 부품 | 실제 인터페이스와 책임 |
|---|---|
| [ActionButton](../../src/components/common-ui/ActionButton.tsx) | 네이티브 버튼 props에 `appearance`(`primary`, `secondary`, `danger-outline`, `danger-primary`, `contrast-outline`), `size`(`regular`, `modal`, `small`), `loading`·`loadingLabel`을 추가한다. 로딩 시 활성 내용을 스피너·문구로 바꾸고 `disabled`·`aria-busy`로 클릭을 차단한다. |
| [ActionDialog](../../src/components/common-ui/ActionDialog.tsx) | `open`, `kind`, 제목·설명·버튼 라벨과 `onDismiss`·`onConfirm`을 받는다. `confirm`·`destructive`에 `pending`을 줄 때는 처리 중에 보일 `pendingLabel`을 함께 준다. `alert`의 확인은 닫기다. 기존 [Dialog](../../src/components/Dialog.tsx)의 네이티브 모달, 브라우저 이력과 포커스 복귀를 재사용하며 제목·설명을 연결한다. 새 스타일은 전달된 클래스에 적용한다. |
| [Toast](../../src/components/common-ui/Toast.tsx) | 한 건의 `toast` 또는 `null`, `onDismiss(id)`와 선택적인 `bottomClearance`를 받는다. 성공·정보 4초, 오류·주의 7초이며 포인터 호버나 닫기 버튼 포커스 중에 자동 종료를 멈춘다. 메시지 ID 교체 시 타이머를 정리하고 오류·주의는 `alert`, 성공·정보는 `status` 영역으로 알린다. |
| [ContentFeedback](../../src/components/common-ui/ContentFeedback.tsx) | `SkeletonRegion`은 자식 레이아웃을 유지하고 `aria-busy`·`inert`로 로딩 상태를 전달한다. `SkeletonSlot`은 `visibility: hidden`으로 실제 콘텐츠의 크기를 남기고 같은 영역에 선·원·블록을 겹친다. `EmptyState`는 빈 상태의 아이콘과 문구를, `ReadError`는 불러오기 실패와 다시 시도 동작을 표시한다. 한 구역만 실패하면 `section`의 한 줄형, 화면 전체가 비면 `page`의 가운데형을 사용한다. |
| 검색 태그 UI | [TagPickerExamples](../../tests/fixtures/review/TagPickerExamples.tsx)가 기존 [SearchList](../../src/components/SearchList.tsx), [SearchScopePopover](../../src/features/statistics/SearchScopePopover.tsx)와 운동량 추이 스타일을 조합한다. 검색어·범위·선택 칩·후보를 예시 상태로 전달한다. 화면 내 필터링은 합성 운동·분류·근육 후보에만 적용된다. |
| [StatusIndicator](../../src/components/common-ui/StatusIndicator.tsx) | `StatusTag`에 `kind`와 라벨을 전달한다. 증량 권고는 선택적인 `onOpenDetails`로 안내를 열 수 있다. 아이콘은 [FeedbackIcon](../../src/components/common-ui/FeedbackIcon.tsx) 모듈에서 사용한다. |
| [RecordSubpageHeader](../../src/components/RecordSubpageHeader.tsx) | 기존 헤더에 선택적인 `brandImage { src, alt, width, height }`를 추가했다. `action`이 있으면 우측은 액션을 표시한다. Preview 기본형은 [투명 PNG](../../src/assets/OVERLOAD_white_transparent.png)를 전달하며 운영 호출부는 기존 헤더 props를 사용한다. |

**개발 진입과 데이터.** [CommonUiPreview](../../tests/fixtures/review/CommonUiPreview.tsx)는 같은 컴포넌트를 호출하는 보기·상태 전환 화면이다. 기존 `AppShell`을 사용하고 탭 선택, 저장·삭제 성공, 연결 카드, 운동 검색은 브라우저 메모리 상태와 합성 데이터로 시연한다. 셸의 `authenticated` 값은 탭 표시를 제어하며 인증 시연은 합성 상태와 동작을 사용한다.

- 기존 4173 게이트웨이는 전용 빌드로 [검수 HTML](../../scripts/review/common-ui-preview.html)을 제공한다. 브라우저 자동 검사는 빌드한 검수 자산을 루프백 서버로 제공하고 같은 HTML 진입점을 검증한다. 앱과 Preview의 현재 주소 및 갱신 절차는 [로컬 4173 PWA 검수](#review-4173)를 따른다.
- Vite 프로덕션 빌드에는 Preview 경로 분기와 Preview 전용 부품이 포함되지 않는다. `npm run preview`는 운영 산출물을 제공한다. 운영에서도 사용하는 `Dialog`·`RecordSubpageHeader`·`SearchList`는 각 기존 호출부에서 재사용한다.

<a id="common-preview"></a>
**화면 Preview.** 합성 전용 `npm run review:lan`의 `/common-ui-preview.html`은 미리 준비한 상황의 목록이다. 분류를 고르고 상황을 누르면 그 상태가 된 실제 화면이 바로 열린다. 상태 선택 상자나 예약 버튼을 조합할 필요가 없다. 휴대폰 폭에서는 화면이 전체를 채우고 `목록`으로 돌아가며, PC에서는 목록 옆에 표시한다. `이전`·`다음`·`다시 보기`·`새 탭`을 제공하고 `?view=<상황 ID>`로 한 상황을 바로 열 수 있다.

- **분류.** 홈, 루틴·주간 일정, 운동 진행, 기록·통계, 디로딩, 설정, 로그인·계정·기기, 앱 업데이트·설치, 오류·제보, 공통 컴포넌트·아이콘, 시작 화면·가이드. 시작 화면·가이드는 제작 중인 별도 Preview로 연결한다.
- **구성.** 화면은 제품 컴포넌트를 그대로 렌더링하고 응답만 합성 데이터로 바꾼다. 상황은 [situations.ts](../../tests/fixtures/review/catalog/situations.ts)에 이름, 주소, 준비 동작, 도착 확인 문구로 적는다. 준비 동작은 화면에 있는 버튼과 입력을 그대로 누르며, 끝날 때까지 화면을 숨긴다. 새 화면이나 상태를 추가하면 여기에 한 줄을 더한다.
- **검사.** [공통 Preview 검사](../../tests/common-ui-preview.test.mjs)의 `every preview situation opens its product screen`이 모든 상황을 320px에서 열어 도착 문구, 가로 넘침, 예외, IndexedDB·Service Worker·저장소 쓰기를 확인한다. 상황이 제품 화면과 어긋나면 이 검사가 실패한다.
- **개별 화면 주소.** 목록 없이 `?deload=1`, `?updateFrame=<상태>`, `?authAccount=1&scenario=<상태>`, `?front18=1`, `?components=1` 등을 직접 열면 기존 조작 도구가 함께 보인다. 자동 검사와 세부 조작에 사용한다.

이전의 `?errors=1`, `?update=1`, `?pwaAuth=1` 메뉴는 목록으로 통합하고 제거했다. 연결되지 않은 초기 인증 목업 `/auth-preview`와 그 목업만 확인하던 검사도 제거했다. 현행 인증 화면은 `로그인·계정·기기`에서 연다. 화면의 응답과 변경은 메모리에 두며 운영 API·IndexedDB·인증·Service Worker를 사용하지 않는다.

**구현 당시 검증.** Chrome **320·375·393·430·1280px**에서 [공통 UI Preview 테스트](../../tests/common-ui-preview.test.mjs) 단독 실행이 통과했다. 위험 버튼 상태, 검색 범위·긴 칩, 루틴 태그 선택과 빈/로딩 상태, 로고 비율과 제목 겹침, 계정 카드·루틴 태그 목록의 로딩 전후 경계 상자와 주변 위치, 가로 넘침, 포커스와 모달 닫기, 움직임 줄이기를 확인했다. 전체 테스트 **652/652**에는 기존 홈·루틴·기록·설정 브라우저 회귀도 포함된다. TypeScript·린트·프로덕션 빌드와 Preview의 번들 제외 검사가 통과했다. 빌드는 기존 500kB 초과 청크 경고를 냈다. `logs/common-ui-round3-full.log`는 당시 전체 실행 기록이며 문서 갱신에서는 코드와 그 기록을 대조했다. iPhone Safari·설치형 PWA 실기기와 서비스 화면별 적용 검증은 후속 단계다.

#### FRONT 후속 UI와 안정성 현황

| 범위 | 실제 적용과 코드 커밋 | 보존된 검증 근거 |
|---|---|---|
| UI-04 로고·휴식 설정 | `7550bf0` · 홈 왼쪽과 기록 메인 운동 분석 오른쪽에 로고를 남겼다. 기록 메인 두 섹션 제목을 통일하고 휴식 설정의 편집·취소를 카드 제목 오른쪽에 배치했다. 공통 헤더의 선택 로고는 Preview에서 계속 사용한다. | UI-04 및 UI-16 전체 테스트 652/652 (`logs/ui-16-ui-04-final-tests.log`) |
| UI-08 한쪽 원판 | `c062dd1` · 선택한 미시작 WEIGHT 원판 종목의 유효한 현재 진행 중량을 반으로 표시한다. 오늘만 변경과 종목별 시작 상태를 사용한다. 시작 여부는 메모 열림 상태와 독립적이다. | 전체 692/692 (`front-ui-08-tests.log`) |
| UI-17 중량 검토·승인 | `3ed988d` · 상시 선택과 2행 검토, 명시 확인을 적용했다. 조건을 충족한 미승인 항목과 서버에서 확인된 승인 사건을 별도 카드로 구성하고 기록 상세의 읽기 전용 UI를 공유한다. `d07de79` · 승인 재조회로 확인한 루틴 버전을 기준으로 홈 목록을 자동 갱신하며 확인 중인 루틴의 시작만 보호한다. 실패 시 해당 루틴을 다시 조회할 수 있다. | UI-17 전체 실행 691/692에서 휴식 피드백 DOM 전환 타임아웃 1건이 있었다 (`front-ui-17-final-tests.log`). 이후 전체 회귀 통과 기록은 아래에 구분했다. |
| 안정성 1차 P0 | `0ae82ae` · 수동·자동 휴식 종료 직후 275ms 동안 이어지는 다음 세트 입력을 보호한다. 기존 휴식 2분할 및 세트 완료 전체 너비, snapshot PUT·ACK와 오프라인 복구를 유지한다. | 4173 Chrome 격리 세션에서 같은 좌표 재입력의 의도하지 않은 세트 PUT 0건, 보호 이후 의도한 세트 PUT 1건 (`p0-visual-results-pc.json`, `p0-visual-results-lan.json`) |
| 안정성 2차 | `cdeae39` · START/FINISH, 홈·기록의 상세 진입, 기록 2×2의 분석 화면 및 루틴 목록·상세·편집 전환에서 목적 화면과 탭 전환을 맞췄다. 조회 대기와 기록 접근 검사를 유지한다. | 4173 Chrome 전환 계측, 그래프 보완 이후 전체 700/700 (`p1-graphs-verified-tests.log`) |
| 안정성 3차 A·B | `92549cc`·`8c310c7` · 승인·루틴 삭제·기록 정정/삭제의 반복 입력, 중복 요청 및 충돌·응답 유실 복구를 보완했다. `4bad8dd` · 공통 버튼의 처리 중 입력 차단과 시각 상태를 분리했다. 짧은 처리에는 문구와 밝기를 유지하고 실제 대기가 약 300ms를 넘으면 버튼 안에 표시한다. | 기록 쓰기 보완 뒤 전체 706/706, 버튼 보완 뒤 전체 707/707 (`p1-record-write-regression-verified.log`, `p1-button-full.log`) |
| 안정성 3차 C-1·C-2 | `62e59d1` · 하단 탭 연속 입력과 기록 모달의 처리 중 뒤로가기를 보호했다. `1002370` · 운동 푸터 액션 높이 50px와 패딩 0/12px, 본문 여백 측정을 적용하고 세트→휴식의 잔류 호버에 따른 밝기 차이와 다음 동작의 연속 입력을 보완했다. | 4173 Chrome 푸터·연속 입력 계측, 전체 708/708 (`p1-c2-rest-serial-full.log`). 사용자도 커밋 완료와 다음 작업 진행을 확인했다. |
| 성장 추적 조회 안정성 | `e88c90c` · 오류·재시도 행을 그래프와 이력 아래에 두고 처리 중 버튼 높이와 상태를 유지한다. | 4173 Chrome 320·375·393·430·1280px에서 오류·재시도의 기존 콘텐츠 수직 이동 0px, 전체 708/708 (`p2-layout-after.json`, `p2-full.log`) |

첫 행에 표시한 경로 외의 로그명은 로컬 `logs/workout-api-review/` 기준이다. 성장 추적 보완 시 TypeScript 포함 빌드와 린트도 통과했다. 린트는 로컬 검수 백업 경로를 제외했고 빌드에 기존 청크 크기 경고가 있었다 (`p2-lint.log`, `p2-build.log`). UI-04·08·17은 로컬 커밋을 확인했다. 최종 디자인 승인 및 후속 버전의 iPhone Safari·설치형 PWA 검증은 별도로 확인된 기록이 없다. 이 후속 FRONT 변경에 새 Backend 연동은 없으며 기존 데이터 연결 대기는 제품 정책별 현황을 따른다. [화면별 조작](../product/ui-ux.md#3-화면별-명세) · [UI-04·UI-08·UI-17 결정](../product/Overload_UI_Decision_Log_v0.9.md#1041--ui-04ui-08ui-17-후속-결정)

##### UI-18 홈 루틴 선택 최종 승인과 1차 마감

- 2026-11-23 사용자 최종 승인으로 **UI-18 구현 A·승인 B 완료**. UI-23은 `ConnectedDropdown` 공통 구현과 홈 최초 적용까지 완료했다. 타 화면 적용은 대기 중이며 UI-26 운동 종목 보기 목록과 UI-25 포커스 테두리는 각각 별도 작업이다. 아래 1~6차 검수 기록은 당시 상태다. [최종 결정](../product/Overload_UI_Decision_Log_v0.9.md#1042--ui-18-홈-루틴-선택-최종-승인--2026-11-23) · [홈 적용](../../src/features/home/HomePanel.tsx) · [공통 드롭다운](../../src/components/common-ui/ConnectedDropdown.tsx)
- 최종 검증 기준은 `2fe75a9`와 승인 작업 트리다. 기존 4173의 전용 검수 계정으로 Chrome 320·375·393·430·1280px에서 개폐 좌표, 필터·목록 스크롤, 루틴·휴식 선택, 시작 버튼 표시, 원래 일정 복귀, 날짜 선택 상세를 확인했다. 새로고침 후 임시 휴식이 해제됐고 전후 주간 일정·프리셋·루틴·ACTIVE 응답이 일치했다 (`p2-ui18-closeout-browser-report.json`). 기존 4173 공유 실행과 보존 데이터는 유지하고 이번 검증에 사용한 격리 브라우저를 닫았다. iPhone Safari 및 설치형 PWA의 실기기 검증은 남아 있다.
- 순차 전체 테스트 **708/708**, TypeScript 포함 빌드, 린트와 diff 검사 모두 통과했다 (`p2-ui18-closeout-serial.log`). 6차의 706/708은 운동 종료 연속 터치 하위 검사와 상위 집계의 실패였다. 해당 파일의 당시 단독 실행은 4/4였다. 별도 모의 브라우저에서 같은 좌표의 두 번째 터치가 약 45ms 뒤에는 차단되고, 약 369ms 뒤에는 275ms 보호창이 지나 로컬 종료 요청으로 처리되는 것을 확인했다 (`p2-ui18-closeout-touch-timing.json`). 기존 실패 로그에는 터치 간격이 없다. 홈 변경과 별개인 운동 화면의 시간 의존 검사이며 제품 코드와 기존 검증 기준은 그대로 두었다.

##### UI-18·UI-23 연결형 드롭다운 1차 검수 대기

- 2026-11-23, `2fe75a9` 기준 작업 트리에서 **UI 구현 A, 사용자 승인 B 대기**. 공통 드롭다운을 홈의 `오늘만 다른 루틴 선택`에 적용했다. 프리셋 필터와 임시 루틴 선택은 홈에 두고, 기존 4173 검수 앱에서 전용 계정과 루틴을 재사용했다. [공통 컴포넌트](../../src/components/common-ui/ConnectedDropdown.tsx) · [홈 적용](../../src/features/home/HomePanel.tsx) · [4173 검수 절차](#review-4173)
- 4173 Chrome 320·375·393·430·1280px에서 트리거 연결, 주간 일정과 최근 운동의 문서상 위치 유지, 필터, 임시 선택·복귀, 내부 스크롤, 포인터·키보드 조작을 확인했다. 검수 전후 주간 일정·루틴·ACTIVE 응답이 일치했다. 프런트 전체 테스트 708/708, 린트, 타입 검사와 빌드가 통과했다 (`p2-home-dropdown-report.json`, `p2-home-dropdown-test-full.log`). iPhone Safari와 설치형 PWA 실기기 검증은 대기 중이다.

##### UI-18·UI-23 오늘의 루틴 선택 2차 검수 대기

- 2026-11-23, `2fe75a9` 기준 작업 트리에서 **UI 구현 A, 사용자 승인 B 대기**. 홈의 필터를 48×44px 필 태그로 맞추고, 목록에서 `휴식`을 확정하면 당일 홈 상태에만 적용한다. 원래 일정 복귀와 루틴 재선택을 지원한다. 루틴 없는 날과 휴식일에는 `운동 시작` 요소를 렌더링하지 않는다. [홈 적용](../../src/features/home/HomePanel.tsx) · [홈 스타일](../../src/features/home/Home.module.css)
- 기존 4173 Chrome 320·375·393·430·1280px에서 태그 크기, 휴식 전환, `운동 시작` 제거·복귀, 원래 일정과 오버레이 동작을 확인했다. 검수 전후 일정·프리셋·루틴·ACTIVE 응답이 일치했다 (`p2-home-dropdown-round2-report.json`). 타입 검사, 린트, 빌드와 프런트 전체 테스트 708/708이 통과했다 (`p2-home-dropdown-round2-full-retry.log`). iPhone Safari와 설치형 PWA 실기기 검증은 대기 중이다.

##### UI-18·UI-23 오늘의 루틴 선택 3차 검수 대기

- 2026-11-23, `2fe75a9` 기준 작업 트리에서 **UI 구현 A, 사용자 승인 B 대기**. 운동 종목 검색의 필터 태그 스타일을 공통 CSS로 옮겼다. 홈 태그의 표시 크기는 50×27px이고, 두 화면이 Pill 형태와 6px 간격, 글자, 선택색을 공유한다. 기본·임시 휴식의 안내 문구를 `정해진 휴식일입니다. 다른 루틴을 선택할 수 있습니다.`로 바꿨다. [태그 스타일](../../src/components/common-ui/FilterTags.module.css) · [홈 적용](../../src/features/home/HomePanel.tsx)
- 기존 4173 Chrome 320·375·393·430·1280px에서 두 화면의 태그 스타일을 대조했다. 검색 화면의 태그 측정값은 변경 전후 동일했고, 홈의 루틴·휴식 선택과 복귀 및 오버레이 스크롤을 확인했다 (`p2-home-dropdown-round3-report.json`). 타입 검사, 린트, 빌드와 프런트 전체 테스트 708/708이 통과했다 (`p2-home-dropdown-round3-full.log`). iPhone Safari와 설치형 PWA 실기기 검증은 대기 중이다.

##### UI-18·UI-23 오늘의 루틴 카드와 목록 스크롤 4차 검수 대기

- 2026-11-23, `2fe75a9` 기준 작업 트리에서 **UI 구현 A, 사용자 승인 B 대기**. 휴식 카드에 적용되던 176px 최소 높이를 제거했다. 홈 드롭다운의 열린 제목과 태그 사이 여백을 줄이고, 루틴 목록에 세로 스크롤을 적용했다. [홈 UI](../../src/features/home/HomePanel.tsx) · [홈 레이아웃](../../src/features/home/Home.module.css)
- 기존 4173 Chrome 320·375·393·430·1280px에서 휴식 카드 높이는 176px에서 약 115~133px로, 제목과 태그 사이 간격은 33.5px에서 24.5px로 줄었다. 일반 루틴 카드 높이와 필터 태그 규격은 동일했다. 목록 스크롤 중 제목·필터와 페이지의 위치가 유지됐고, 루틴·휴식 선택, 원래 일정 복귀, 닫힘과 오버레이를 확인했다 (`p2-home-dropdown-round4-report.json`). 진행 중 카드 회귀, 타입 검사, 린트, 빌드와 전체 테스트 재실행 708/708이 통과했다 (`p2-home-dropdown-round4-full-retry.log`). iPhone Safari와 설치형 PWA 실기기 검증은 대기 중이다.

##### UI-18·UI-23 연결형 드롭다운 제목 위치 5차 검수 대기

- 2026-11-23, `2fe75a9` 기준 작업 트리에서 **UI 구현 A, 사용자 승인 B 대기**. 홈 트리거의 하단 패딩이 열릴 때 14px에서 0px로 바뀌어 제목과 아이콘이 각각 7px 아래로 이동했다. 두 상태에 같은 패딩을 적용해 열린 상태의 정렬과 태그 간격을 유지했다. [홈 레이아웃](../../src/features/home/Home.module.css) · [좌표 회귀 검사](../../tests/preset-review.test.mjs)
- 기존 4173 Chrome 320·375·393·430·1280px에서 반복 개폐 전후 제목·아이콘·트리거의 위치 변화 0px, 트리거 높이 56px, 태그 간격 24.5px와 주간 일정 위치 유지를 확인했다. 목록 스크롤, 외부 닫기, 루틴·휴식 선택, 원래 일정 복귀와 운동 시작 버튼 표시도 확인했다 (`p2-home-dropdown-round5-report.json`). 타입 검사, 린트, 빌드와 전체 테스트 재실행 708/708이 통과했다 (`p2-home-dropdown-round5-full-retry.log`). iPhone Safari와 설치형 PWA 실기기 검증은 대기 중이다.

##### UI-18·UI-23 홈 레이아웃과 루틴 목록 글자 6차 검수 대기

- 2026-11-23, `2fe75a9` 기준 작업 트리에서 **UI 구현 A, 사용자 승인 B 대기**. 트리거의 상하 패딩을 대칭으로 사용해 제목과 아이콘을 중앙 정렬했다. 홈 목록과 루틴 편집의 태그 선택에 이름 14px·900과 설명 12px·400을 공유한다. 홈의 주간 일정 관리 링크와 카드 최소 높이를 제거했다. [홈 UI](../../src/features/home/HomePanel.tsx) · [홈 스타일](../../src/features/home/Home.module.css) · [목록 글자 스타일](../../src/components/common-ui/RoutineOptionText.module.css)
- 기존 4173 Chrome 320·375·393·430·1280px에서 트리거 개폐 중 제목과 아이콘 이동 0px, 제목과 태그 간격 24.5px, 주간 카드 높이 238.5px → 184.5px와 상하 콘텐츠 여백 14px을 확인했다. 실제 편집 화면과 홈의 글자 스타일, 날짜 타일 선택·상세, 루틴·휴식 선택과 목록 스크롤을 함께 확인했다 (`p2-home-dropdown-round6-report.json`). 타입 검사, 린트, 빌드와 홈·루틴 브라우저 회귀가 통과했다. 전체 실행은 706/708이며 운동 종료 연속 터치 하위 검사와 상위 검사에서 실패했다. 해당 파일의 단독 재실행은 4/4 통과했다 (`p2-home-dropdown-round6-full.log`, `p2-home-dropdown-round6-workout-retry.log`). iPhone Safari와 설치형 PWA 실기기는 검증 대기 중이다.

##### iPhone 상태바와 상단 Safe Area · 실기기 재검수 대기

- 사용자는 설치형 PWA에서 시스템 상태바 주변의 흐릿한 홈 헤더와 후속 검수의 상단 검은 캡슐을 제보했다. 캡슐이 Dynamic Island인지와 흐림의 시스템 렌더링 원인은 실기기에서 확인이 필요하다. 현행 HTML·셸 CSS의 상태바 처리에는 별도 캡슐·블러 레이어가 없다.
- 현재 `e88c90c`에는 `viewport-fit=cover`, Onyx `#111216` 테마·배경, standalone manifest, 셸의 기존 `env(safe-area-inset-top)` 처리가 있다. 검수 과정의 상태바 스타일 강제 메타와 상단 42px 보정은 현재 소스에 없다. iOS 전용 변경은 별도 커밋이나 이번 문서 갱신 시작 시 미커밋 소스에 없었다. [HTML](../../index.html) · [앱 셸 CSS](../../src/app/AppShell.module.css) · [PWA manifest](../../public/manifest.webmanifest)
- 당시 4173 Chrome에서 320·375·393·430·1280px, 모의 상단 inset 0·44·59·62px의 로고·오늘 카드·스크롤·탭 이동·새로고침·복귀와 운동 START/FINISH를 확인했다. 당시 FRONT 빌드와 PWA 관련 테스트 24/24가 통과했다 (`ios-edge-browser.log`, `ios-edge-workout.log`, `ios-edge-build.log`, `ios-edge-pwa-tests.log`). iPhone Safari 재검수와 설치형 PWA 재검수는 각각 미확인이다. HTTP LAN에서는 앱 배치·이동을 확인하고 신뢰된 HTTPS에서 설치형 PWA의 상태바·캐시·복귀를 구분해 확인한다. 최종 해결 및 사용자 승인은 대기 상태다. [4173 검수 절차](#review-4173)

#### FRONT 18 · 1단계 일반 페이지 가로 배치 — 2026-11-24

- 홈의 기존 `AppShell`을 기준으로 일반 페이지 본문을 정렬한다. 셸 너비는 `min(100%, 520px)`이고, 본문 좌우 패딩은 `--space-page`의 20px를 사용한다. 374px 이하에서는 같은 토큰이 14px다. 설정 메인·계정·로그인된 기기와 루틴 상세의 페이지 여백 재정의를 제거했다.
- 실제 4173 Chrome에서 320·375·393·430·1280·1440px의 일반 화면 17개를 계측했다. 홈의 기존 좌우 좌표와 모든 대상 본문의 좌우 경계가 일치했다. 가로 스크롤은 관찰되지 않았다. 공통 하단 탭과 루틴 생성·편집의 전용 배치는 기존 좌표를 유지했다.
- 375px에서 계정 설정의 첫 카드 문구가 한 줄 더 줄바꿈되며 카드 높이가 18px 늘어났다. 카드 높이와 내부 패딩의 CSS 규칙은 유지했다.
- LAN 검수에서 393·1280px 운동 화면의 상단 타이머와 하단 액션이 기존 전체 너비를 사용했다. Spring START 201, 스냅샷 200, 이어하기·새로고침 및 FINISH를 확인했다. 검증에 생성한 운동만 앱 계약에 따라 논리 삭제한 뒤 진행 중 운동 0건을 확인했다.
- PC와 iPhone 사용자 최종 UI 승인 대기 상태다. iPhone Safari와 설치형 PWA 실기기 검증은 남아 있다.

<a id="front18-stage3"></a>

#### FRONT 18 · 3단계 구현·검수 마감 현황 — 2026-11-25

1단계의 초도 17개 일반 화면에 루틴 생성·편집 보완을 이어 적용했다. 2단계 일반 화면은 Chrome의 Safe Area 기본값에서 메인 탭 시작 Y=18px, 공통 하위 헤더 시작 Y=20px을 기준으로 한다. 헤더 아래 본문의 좌표는 화면 구성에 따른다. 일반 페이지의 홈 기준 너비와 운동 전용 고정 프레임·내비게이션 경계를 3단계에도 유지했다.

| 작업 | 적용 결과 |
| --- | --- |
| 3-1 | 전체 서비스 UI와 공통 부품의 내부 문구·조회·상태 전환·레이아웃 이동을 조사했다. 필요한 입력 오류·충돌·복구 안내를 식별했다. |
| 3-2 | 루틴과 주간 일정 상단의 `ROUTINES · 다시 조회`를 정리했다. 진입·복귀 조회, 오류 재시도, 일정 쓰기 차단 및 충돌 복구를 유지했다. 표준 운동·계정·PWA의 내부 용어를 정리했고, 휴식 테스트의 노출·저장·12초 적용을 유지했다. |
| 3-3 | 일시 알림과 명시적 확인에 공통 Toast·Dialog를 적용했다. 입력·데이터 보호에 필요한 상세 안내는 해당 흐름에 유지했다. |
| 3-4A·3-4B | 일반 페이지는 기존 조회 데이터와 주요 콘텐츠 위치를 유지한다. 운동은 고정 프레임·스크롤·입력 보존을 기준으로, 임시 메시지가 카드와 상하 액션을 밀던 경로를 정리했다. |
| 3-5 및 추가 보완 | 운동 저장 상태와 상세 복구를 통일했다. 내부 저장·동기화 오류와 사용자가 조치할 입력 오류를 분리하고 미확인 쓰기·로컬 원본 보호를 유지했다. |
| 3-6·3-6A 및 보완 | 실제 공통 컴포넌트를 두 Preview에서 검수한다. 메시지형 Dialog의 문장·아이콘·버튼 의미를 정리하고 일반 액션·동기화·구름 전송 아이콘을 갱신했다. |
| 3-6B 및 1~3차 보완·추가 피드백 | 탐색·복구 문구, 정상 빈 상태와 조회 오류, 서비스 28개 조회 경로의 공통 새로고침을 정리했다. 두 Preview의 조회 지연을 공통화했다. 당시 반시계방향 회전과 설명–액션 20px 간격을 반영했다. 현행 아이콘과 회전 방향은 [추가 승인 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-feedback-visual)을 따른다. |
| 3-6C | **최종 사용자 검수와 승인 대기.** 구현과 Chrome 검증 완료 상태를 기록한다. iPhone Safari와 설치형 PWA는 실기기 미검증이다. |

**기준 문서.** [공통 안내·오류·복구 UX](../product/ui-ux.md#front18-feedback)는 표시 조건과 조작을, [Visual Theme Spec 18절](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-feedback-visual)은 디자인 토큰·수치·적용 범위를 관리한다. [Decision Log 10.43절](../product/Overload_UI_Decision_Log_v0.9.md#front18-stage3-decision)은 변경 이력과 대체 관계를 관리한다. 격리 검수 진입은 [공통 UI Preview 브라우저 검사](../../tests/common-ui-preview.test.mjs)를 확인한다.

**조회·쓰기 보호.** [AuthApi](../../src/features/auth/api.ts)의 개별 HTTP 요청 기본 제한은 10초이며 [복합 조회](../../src/app/read-deadline.ts)의 기본 제한은 30초다. 홈은 계정·진행 운동 재확인과 홈 데이터 전체 조회에 각각 단계별 제한을 적용한다. 기존 로컬 복원·편집 잠금은 별도 경계다. 부모 요청의 종료와 화면·계정 변경 시 하위 조회를 취소하고, 시간 초과·뒤늦은 응답이 화면이나 다른 계정 상태에 반영되지 않도록 한다. 기존 데이터·스크롤은 가능한 범위에서 유지한다. [홈 조회](../../src/features/home/HomePanel.tsx) · [워크스페이스 조회와 쓰기](../../src/features/workout-online/controller.ts)

[공통 RefreshButton](../../src/components/common-ui/RefreshButton.tsx)은 대기 중 비활성화와 즉시 중복 클릭 방지, 완료·실패·시간 초과·취소 시 진행 종료를 제공한다. 실패는 Error Toast와 다시 조작할 수 있는 상태로 돌아간다. 운동 START·FINISH와 기록 편집 같은 쓰기는 시간 초과만으로 확정 실패 처리할 수 없다. 기존 요청과 저장된 복구 정보를 보존하고 계약에 맞게 동일 작업의 결과를 재확인한다. [일반 화면 조회 회귀](../../tests/read-deadline.test.mjs) · [운동 로컬 보호와 복원](#12-진행-운동의-로컬-보호-및-복원)

검수 A부터 [useReadRecoveryToast](../../src/components/common-ui/useReadRecoveryToast.ts)는 화면이 소유하는 조회 범위와 실패·대기·완료 상태를 사용한다. 실패 상태에서 사용자 재시도를 시작했을 때만 성공 안내를 준비하고, 같은 조회가 성공하여 재시도 버튼이 제거된 뒤에도 한 건의 기존 Toast를 제공한다. 조회 범위 변경·실패 시 해당 안내를 정리하며 최초 조회와 자동 조회에는 생성하지 않는다. [공통 Toast CSS](../../src/components/common-ui/Toast.module.css)는 메시지 슬롯에 기존 저장 성공 글꼴과 글자색·왼쪽 정렬을 명시한다.

**검증 기준.** 마지막 3-6B 스타일 빌드의 전체 FRONT 728/728, 집중 검사 38/38, TypeScript, ESLint, 프로덕션·4173 검수 빌드와 `git diff --check` 통과 기록을 확인했다. Chrome 320·375·393·430·1280px, 실제 4173 전용 계정의 일반 휴식 180초·테스트 12초와 설정 복원, Preview 운영 격리까지 확인한 범위다. 500kB 초과 번들 청크 경고와 실기기 효과음 재생 검수는 남아 있다. [공통 UI Preview 검수](#front18-stage3)

**당시 후속 순서.** 4단계 카드 크기·간격 통일 → 5단계 버튼·입력 규격 통일 → 6단계 공통 드롭다운 확대 적용 → 7단계 숫자 초기값 확대 적용 → 8단계 타이포그래피·아이콘·세부 간격 → 9단계 전체 통합 검증. 4단계에는 1·2단계 일반 페이지 경계, 카드의 역할별 외곽, 메시지형 Dialog 토큰, 기존 데이터를 보존하는 조회 오류와 운동 고정 프레임이 적용된다. [4단계 마감 현황](#front18-stage4)

<a id="front18-stage4"></a>

#### FRONT 18 · 4단계 카드 디자인 마감 — 2026-11-26

구현과 검수 자료 정리는 `58ccf44`(`refactor(front): standardize card layouts and refine shared UI`)에 반영됐다. 사용자가 승인한 범위는 전체 카드 디자인과 4단계 조작 보완이다. 화면별 정책은 [UI/UX 3.16절](../product/ui-ux.md#front18-card-ux), 수치·색상·예외는 [Visual Theme Spec 19절](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual), 결정 경계와 승인은 [Decision Log 10.44절](../product/Overload_UI_Decision_Log_v0.9.md#front18-stage4-decision)에서 관리한다.

| 작업 | 상태와 근거 |
| --- | --- |
| 4-1 전체 카드 조사 | 완료. |
| 4-2 디자인 규격 결정 | 완료. [카드 유형별 현행 기준](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual) |
| 4-3 공통 카드 적용 및 보완 | 완료. |
| 4-4 전체 적용 및 예외 | 완료. |
| 4-5 최종 검수 및 사용자 승인 | 완료. [공통 카드의 기능별 예외](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual-exceptions) |
| 검수 자료 정리 | 완료. |
| 4-5C 공식 문서 최신화 | 완료. 이 기록과 UI/UX, Decision Log, Visual Theme Spec에 반영했다. |
| 5단계 버튼·입력 규격 통일 | 당시 후속 작업. 4단계에서 승인된 공통 카드·조작 기준 위에서 아직 확정되지 않은 항목을 다룬다. |

**표면과 간격의 구현.** [`Card`와 `Button`](../../src/components/ui.tsx), [공통 CSS Module](../../src/components/ui.module.css), [Onyx 토큰](../../src/app/theme.module.css)을 기준으로 한다. `Card`는 `cardSurface`와 `card`를 적용하고 `hero`가 강조 표면을 선택한다. 입력·목록·통계의 압축과 패딩은 기존 역할 토큰과 호출부의 배치에서 지정한다. 루틴 검색·압축 목록과 설치 카드처럼 별도 마크업이 필요한 표면도 `cardSurface`를 합성해 공통 외곽을 사용한다. 외부 간격은 가능한 한 부모의 `gap`이 담당한다. 기존 margin과 공통 간격이 겹치거나 전역 `.card`의 18px 반경·레거시 패딩이 기능별 CSS에 섞이면 해당 호출부의 스타일을 정리한다. `--card-padding-override`와 `--card-radius-override`를 사용하는 기능형 표면은 적용 범위와 좁은 폭을 따로 확인한다. [루틴 표면](../../src/features/workout-online/Routine.module.css) · [설치 카드 표면](../../src/pwa/PwaStatus.module.css) · [승인 예외](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual-exceptions)

**커스텀 조작.** 일반 `Button`의 캡슐형과 `compact` 보조 액션의 시각 영역·실제 조작 영역을 구분한다. 운동은 [`WorkoutFrame`](../../src/features/workout-flow/WorkoutFrame.tsx)의 [전용 푸터 CSS](../../src/features/workout-flow/WorkoutFlow.module.css)에서 크기·위치와 현재 마우스가 가리키는 액션을 관리한다. [`Dialog`](../../src/components/Dialog.tsx)의 [메시지형 CSS](../../src/components/Dialog.module.css)는 두 버튼이 있는 가로 액션에 균등 열을 적용한다. 기능형 Dialog는 각 화면의 입력·포커스·저장 보호 규칙을 따른다. 설정은 [페이지 CSS](../../src/features/settings/SettingsMain.module.css)가 인접 행과 설치 카드 묶음의 간격을 관리한다. 홈과 루틴은 [공통 날짜 레이아웃](../../src/components/common-ui/WeekDateGrid.module.css)을 사용하며 테두리와 글자색은 [H-01](#h01-week-appearance-status)의 화면별 규격을 적용한다. [일정 번호·추가 버튼](../../src/features/workout-online/Presets.module.css)은 프리셋 조작이다.

**적용과 검증 범위.** 최초 78개에 새로 찾은 2개를 더해 80개를 관리하고 기존 승인 예외 22개를 추적했다. 4-4의 실측 63개를 재사용하고 미계측 15개와 추가 2개를 Chrome 320·375·393·430·1280px에서 직접 계측했다. 기존 4173 실제 앱의 대표 화면은 검수 계정의 읽기 경로를 확인했고, 상태 전환·수정·오류의 표본은 4173 Preview, 격리 Vite 또는 운동 fixture에서 검증했다. 전체 운동 이력의 필터와 항목 증가는 확인했으며 서버 커서 페이지 추가는 카드 계측에서 미실행이다. iPhone Safari와 설치형 PWA는 실기기 미검증이다. [공통 카드의 기능별 예외](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual-exceptions)

| 4-5 검증 항목 | 기록 |
| --- | --- |
| 전체 FRONT 및 데이터 보호 집중 | 728/728, 27/27 통과 |
| TypeScript와 ESLint | 통과 |
| 운영·4173 검수 빌드와 Preview 격리 | 빌드 통과. 운영 산출물과 PWA 사전 캐시에서 Preview 제외 확인 |
| 휴식 흐름 | 격리 운동 회귀에서 테스트 ON 12초, OFF 일반 휴식 180초 기준 및 효과음 경로 확인 |
| 기존 빌드 경고 | PostCSS `from` 옵션 및 Vite 500kB 초과 청크 경고 유지 |

이 표는 4-5 당시 실행 결과다.

**간헐 실패와 9단계 재확인.** 수동 새로고침에서 요청 시작과 `loading` 상태 커밋 사이의 경합이 Toast 누락에 관련된 것으로 관측됐다. [`RecordFeed`](../../src/features/history/RecordFeed.tsx)는 수동 클릭 업데이트에서 `busy`를 발행한다. 독립 반복에서 보완 전 4/10회 실패했고 보완 후 10/10회 통과했다. 운동 저장 상태 독립 검사도 10/10회 통과했지만 과거 `saving` 타이밍 실패의 원인은 미확정이다. 후속 과정과 현행 회귀 기준은 [화면 전환 규칙](screen-transitions.md)을 따른다. 삭제 Dialog 색상 회귀는 실제 브라우저 상태와 화면에 적용된 색상을 기다리고, 키보드 종료 회귀는 이벤트 전송과 즉시 푸터 관측을 같은 브라우저 호출에서 실행한다. [공통 카드의 기능별 예외](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual-exceptions)

**검수 자료 관리.** 검수 중에는 재현 근거를 확보하고 승인 후에는 공식 문서·자동 회귀·fixture, 대표 화면과 재현하기 어려운 문제의 계측을 남긴다. 반복 스크린샷, 중간 계측과 임시 로그를 정리하기 전에 보고서와 테스트의 참조를 대조하고 로컬 백업은 Git에서 제외한다. 4단계 검수 경로의 자료는 246개에서 66개, 16.72MB에서 11.11MB로 줄었다. [4단계 확정 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual)

**5단계 착수 당시 기준.** 일반 캡슐형, 운동 푸터와 권고 높이, 소형 보조 버튼의 조작 영역·정렬, 메시지형 Dialog의 가로 액션 균등 너비, 설정·날짜·일정 조작의 승인값을 유지한다. 앱 셸과 페이지 시작 위치, Toast·새로고침, ConnectedDropdown, 숫자 휠·초기값, 저장·동기화·복구 및 오프라인 보호에는 기존 계약을 적용한다. [버튼 기준](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-card-visual-actions) · [메시지형 Dialog](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-feedback-visual)

<a id="front18-stage5"></a>

#### FRONT 18 · 5단계 버튼·입력 마감 — 2026-11-26

**UI 구현 A·사용자 승인 B 완료.** 5-1의 401개 위치에서 402개 위치를 추적했고 5-4에서 56개 위치의 공통 규격을 새로 적용하거나 확대했다. 남은 웨이트 숫자 휠 5개를 적용했고 구현은 `2145d1c`에 반영했다. 실제 연동 C·통합 검증 D는 아래의 격리 Spring 시나리오까지 확인했다. [승인 기록](../product/Overload_UI_Decision_Log_v0.9.md#front18-stage5-decision)

| 수정 항목 | 확인한 원인과 처리 |
| --- | --- |
| 운동 종료·중량 변경 | 320px에서 종료 열의 폭을 확보해 문구를 한 줄로 유지한다. 기존 일반 버튼과 수동 캡슐을 한 소형 버튼으로 통합하고 원판 카드 끝 열에 너비를 확보했다. 중량 변경의 선택 제한을 유지한다.  |
| 유산소 목표 거리 | 최솟값 `0.001`km에서 출발한 휠이 `0.101`km처럼 이동했다. 0부터 0.1km 격자로 이동하고 직접 입력은 `0.1`~`200`km가 유효하다.  |
| 홈 루틴 조회·START | 검수 브라우저에서 상세 조회 503을 재현했다. 확인할 수 없는 루틴은 잠그고 오류·새로고침을 표시한다. 새 START는 확인된 루틴 버전과 `training.canWrite`를 모두 사용한다.  |
| 디로딩 조회 실패 | 조회 실패의 `undefined`가 보호 상태로 해석되던 조건을 변경했다. 확인된 `ACTIVE`·`COMPLETED`만 디로딩 선택 잠금을 적용한다. 조회 실패 안내를 표시하고 최신 쓰기 상태가 확인될 때까지 START는 제한한다.  |
| 4174 LAN HTTP START | 검수 빌드의 IndexedDB 편집 잠금 허용 출처가 4173 전용이었다. 4174 검수 빌드에도 지정한 사설 LAN 출처를 반영했고 해당 출처의 START·저장·종료를 실제 Spring에서 확인했다. [Mac 4174 검수](#review-4174-mac) |
| LAN HTTP 종료 후 재승인 | `crypto.randomUUID()`를 직접 호출하던 재승인 경로가 LAN HTTP에서 실패했다. 공통 `newId()`의 `crypto.getRandomValues()` 기반 UUID v4 경로를 재사용한다. 세션·루틴 버전, 승인 요청 ID, 전송 전 고정 요청의 로컬 저장, 중복 요청 제한·409 재확인을 유지한다. [UUID 구현](../../src/id.ts) · [종료 제어](../../src/features/workout-online/closed-controller.ts) · [회귀](../../tests/workout-finish.test.mjs) |

**5-4 실행 결과.** 전체 FRONT 735/735, 집중 회귀 182/182, Chrome 320·375·393·430·1280px, TypeScript·ESLint·운영 및 검수 빌드를 통과했다. 운영 32개·검수 41개 사전 캐시 항목의 SHA-256 일치와 운영 빌드·양쪽 Service Worker 목록의 Preview 제외를 확인했다. 격리 Spring에서는 START·snapshot·FINISH, 정밀값 정정·재승인, 평균 심박수 및 일반 휴식 180초·테스트 12초를 확인했다.

휴식일 전체 목록 잠금과 START 활성화가 함께 나타난 간헐 오류의 직접 원인, 이전 운동 저장 상태 실패의 직접 원인은 미확정이다. iPhone Safari 및 설치형 PWA 실기기 검증은 남아 있다. 휴식 4구간과 목표 심박수·케이던스 범위는 승인된 Preview이며 후속 서버 계약은 전체 UI·UX 확정 이후 검토한다. [후속 요구사항과 승인](../product/Overload_UI_Decision_Log_v0.9.md#front18-stage5-decision)

5-5B/C는 문서와 근거를 정리했다. 6단계는 홈에 적용된 `ConnectedDropdown`을 다른 선택 UI로 확대할 범위를 조사하고, 각 화면의 선택값·필터·취소·포커스와 기능성 예외를 보존하는 작업이다. [홈 최초 적용](#ui-18-홈-루틴-선택-최종-승인과-1차-마감)

#### FRONT 18 · 6-A 드롭다운·검색·필터·액션 메뉴 — 2026-11-27

6-1 기준 92곳 중 47곳에 연결형 선택, 소형 필터·검색 범위, 홈 콘텐츠, 검색·탐색, 액션 메뉴 또는 공용 가로 필터를 적용했다. 첫 사용자 검수 이후 일반 선택·홈 목록과 태그·루틴 편집의 운동 목록을 보정했다.

<a id="front18-stage6"></a>

#### FRONT 18 · 6단계 공통 UI 적용 및 최종 검증 — 2026-11-28

현행 동작은 [공통 선택·모달·전환](../product/ui-ux.md#front18-common-ux), 치수와 예외는 [Visual Theme 18~21절](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-selection-dialog-visual), 확정 및 후속 범위는 [Decision Log 10.46절](../product/Overload_UI_Decision_Log_v0.9.md#front18-stage6-decision)이 관리한다. 앞선 승인 대기 표시는 각 단계 당시의 기록이며 현행 사용자 정책과 실기기 검증 이력은 구분한다.

| 적용 경로 | 구현 및 보호 경계 |
| --- | --- |
| 선택·모달·유산소 | 6-A `5191a78`에서 선택 변형과 업무 메뉴를 적용했다. 6-C `545b711`에서 공통 기능형 Dialog 및 운동 중 검색 첫 화면, 실제값 입력과 읽기용 표현을 정리했다. [선택 구현](../../src/components/common-ui/ConnectedDropdown.tsx) · [모달](../../src/components/Dialog.tsx) · [유산소 측정 입력](../../src/features/workout-online/CardioActualFields.tsx) |
| 6-E 전환과 긴급 회귀 | `e60039b`에서 조회 준비·취소와 출처 복원, 일정·기록의 로딩과 정보 공개, 고정 운동 액션·모달 재시도를 정리했다. 터치 중 메뉴 항목 보존과 루틴 수정 즉시 진입을 유지한다. 홈 상세 행의 현행 표시는 [8단계](#front18-stage8)를 따른다. [목적지 조회](../../src/app/usePageRead.ts) · [홈 스타일](../../src/features/home/Home.module.css) · [루틴 작업 영역](../../src/features/workout-online/WorkoutWorkspace.tsx) |
| 6-E 저장과 이전 반복 | 로컬 저장·전송·확정과 안전한 재확인을 구분한다. 종료의 고정 원본·편집권·ACK를 보호한다. 이전 반복은 최신 종료 기록부터 순서대로 확인하고, 동일 계정·세대·기록 버전의 조회를 공유한다. [저장 상태](../../src/features/workout-local/save-status.ts) · [이전 운동 조회](../../src/features/history/record-feed.ts) · [종료·복구 회귀](../../tests/workout-finish.test.mjs) |
| 6-4 공통 헤더와 복귀 | `45ce324`에서 설정과 검색의 상세 및 조회 대체 화면을 공통 헤더에 연결했다. 검색 상세에서 실제 진입 버튼과 스크롤로 복귀한다. [카탈로그](../../src/features/workout-online/PublicCatalog.tsx) · [검색 상세](../../src/components/SearchExerciseDetails.tsx) · [브라우저 회귀](../../tests/preset-review.test.mjs) |

공통 선택과 기능성 예외는 [UI/UX 3.17절](../product/ui-ux.md#front18-common-ux), 적용 화면과 재발 검증은 [화면 전환 규칙](screen-transitions.md)을 따릅니다.

**6-5 최종 검증.** FRONT `45ce324`에서 TypeScript, ESLint, 전체 자동 회귀 758/758건, 운영 빌드와 Mac 4174 검수 빌드를 통과했다. 기존 4174에 반영한 뒤 LAN 앱·Preview 및 격리 Spring 상태를 확인했다. 실제 격리 계정으로 홈 주간 일정의 44px 상세 행과 24px 기록 링크의 상세 이동, 오늘만 루틴 선택과 START 활성화, 메뉴 수정 진입·취소, 종목 상세에서 원래 검색 버튼으로의 복귀를 확인했다. Chrome 320·374·375·393·1280px에서 셸 여백과 검색·모달·헤더를 검증했다. 실제 START·진행 세션 재진입·스냅샷 저장·FINISH와 종료 요약은 6-E의 격리 Spring 쓰기 검증 및 6-5 자동 회귀를 근거로 삼았다. 최종 확인에서 제품 코드의 추가 회귀 수정은 발생하지 않았다.

**후속 범위.** 마지막 유산소 배치 삭제의 `409 WRITE_CONFLICT`는 [BACKEND 일괄 보류](#front18-backend-followup)에 원인과 함께 유지한다. 숫자 값 상태는 [7단계](#front18-stage7)를 적용한다.

<a id="front18-stage7"></a>

#### FRONT 18 · 7단계 숫자 초기값·확정·정정

7-A의 운영 화면·하위 흐름 20개와 공통 입력을 포함한 70개 사용처를 기준으로 7-C `ec6f9ca`를 반영했다. 정책은 [Decision Log 10.47절](../product/Overload_UI_Decision_Log_v0.9.md#front18-stage7-decision), 조작은 [UI/UX 3.12절](../product/ui-ux.md#312-공통-숫자-입력), 토큰은 [숫자 값 상태의 시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-value-state-visual)을 따른다.

| 경로 | 현행 구현 및 보호 경계 |
| --- | --- |
| 루틴·진행 웨이트 | 조합 신규·교체의 중량 후보는 최신 FINISHED의 마지막 유효 세트에서 가져온다. 조회 실패와 기록 없음을 구분한다. 중복 배치의 반복은 기존 원배치로 구분 가능한 경우만 연결한다. 최신 매칭 운동에 빠진 순번은 루틴 평균을 사용한다. 현재 승인 중량, 복원한 초안과 완료 기록은 보존한다. [조회와 비교](../../src/features/history/record-feed.ts) · [초안과 입력](../../src/features/workout-local/flow-data.ts) |
| 로컬 초안·서버 저장 | 미조작 후보와 실제로 조작한 필드를 분리하며 IndexedDB에는 입력한 필드를 보존한다. 완료에서 필수 범위를 검증하고 유효한 값을 확정한다. 화면 확정, 로컬 기록, 서버 ACK는 각각 구분한다. 신규 맨몸 완료의 `additionalWeightKg`는 명시 0 또는 입력값이다. 기존 API의 NULL 허용과 미기록 기록·집계는 유지한다. [로컬 보호](#12-진행-운동의-로컬-보호-및-복원) · [완료 검증](../../src/features/workout-local/completion-input.ts) · [현행 추가 부하 계약](../../../overload-server/docs/api/bodyweight-additional-load.md) |
| 유산소·기록 정정 | 유산소 과거 후보는 같은 표준 종목·활동·유형으로 확인 가능한 기록을 사용한다. 계획 기반 거리 추정은 기존 기기별 설정을 유지한다. 미확정 후보는 스냅샷 실적에 포함하지 않는다. 확정 속도 단독 입력은 현행 식과 소수 6자리 반올림으로 `CALCULATED` 거리를 제공한다. 직접 거리, 타이머 원본, 정정의 원시값·출처와 변경 이력을 보호한다. [완료 검토](../../src/features/workout-flow/CardioFocus.tsx) · [계산과 출처](../../src/features/workout-online/cardio-measurement.ts) · [실측 API](../../../overload-server/docs/api/cardio-actual-measurements.md) |
| FRONT·BACKEND | FRONT는 계정·세대·기록 버전에 매인 기존 종료 목록·상세 조회를 공유하고 미확정 후보 및 루틴 평균을 결정한다. 6-E의 병렬 상세 읽기와 순서 보존을 적용한다. BACKEND는 원본 계획, 유효 실제 수행과 공식 평가·추천, 저장 검증과 정정 이력을 관리한다. [종료 목록 계약](../../../overload-server/docs/api/workout-sessions.md#종료-운동-목록--frontend-5d-최소-읽기-계약) |

**7-C 검증 근거.** 집중 테스트 176/176과 Mac 4174 격리 Spring에서 루틴 저장, 시작·재진입·완료·종료, 반복 이력·평균, 맨몸 0과 양수, 추정 ON/OFF·동일값 확인·후보 저장 제외·속도 단독 저장, 기록 정정을 확인했다.

**7-E 최종 검증(2026-11-28).** TypeScript·ESLint·운영 빌드·Mac 4174 앱 및 Preview 빌드를 통과했다. 전체 자동 회귀 1회는 752건 중 745건 통과, 7건 실패였다. 미설정 중량의 원판 안내를 수정하고, 이전 정책을 기대하던 테스트와 화면 정착 대기를 보정했다. 관련 테스트 파일 9개는 각각의 마지막 실행에서 통과했으며, 마지막 Chrome 집중 실행은 14/14였다. 기존 4174 앱·LAN·Preview와 Spring 상태 응답을 확인했다. 실제 Spring 쓰기는 7-C 격리 검증을 근거로 삼았다.

**후속 검증.** 하위 제목과 글자·아이콘·세부 간격의 최종 상태는 [8단계](#front18-stage8)에 기록한다. 실제 iPhone Safari·설치형 PWA 및 전체 통합은 9단계에서 검증한다.

<a id="front18-stage8"></a>

#### FRONT 18 · 8단계 타이포그래피·SVG·레이아웃 마감

8-A는 7-E `6fe66fb`의 운영 진입점과 320·374·375·393·1280px 대표 화면·상태 40개를 조사했다. 인라인 SVG 90개는 당시 소스 선언 위치 기준이며 같은 SVG 경로가 여러 곳에 선언된 경우도 포함한다. 9개 도형군의 중복 정의 10개를 공유했다. `4622f0f`는 8-C·8-D와 후속 조정을 함께 담는다. [최종 결정](../product/Overload_UI_Decision_Log_v0.9.md#front18-stage8-decision) · [시각 규격·원본 관리](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-stage8-visual)

| 적용 | 현재 구현과 검수 경계 |
| --- | --- |
| 타이포그래피·주간 일정 | 일반 버튼 600과 주요 시작·푸터 700, 제목·계층 토큰을 적용했다. 마지막 피드백의 홈 날짜 UI 복구와 하단 상세 변경, 루틴의 숫자 없는 6px 점·회색 오늘 점·선택 해제·홈 상세 표면, 읽기 전용 통계 날짜를 반영했다. [화면 조작](../product/ui-ux.md#front18-stage8-ux) |
| 운동 진행·완료 | 세트 입력과 읽기 슬롯, 16px·61px 일반 행, 맨몸 추가 중량과 체크 위치를 보호한다. 같은 종목 완료 후 진행 중량 정렬을 재적용했다. 준비운동·모든 종목 완료의 중복 문구는 제거했고 공통 kg 휠로 중량을 조절한다. [자동 스크롤](../../src/features/workout-flow/revealWorkingWeight.ts) · [세트·중량](../../src/features/workout-flow/WeightFocus.tsx) |
| 진행 시간과 공식 저장 | 같은 기기의 IndexedDB 운동 사본에 완료 대기와 재개 시계를 보존한다. 진행 화면에서 계산하며 FINISH 스냅샷에는 포함하지 않는다. 실제 종료 시각과 고정 요청·재시도·ACK를 보호한다. 공식 기록의 완료 대기 제외는 서버 개선 범위다. [로컬 시계](../../src/features/workout-local/session-clock.ts) · [공식 기록 요약](../../src/features/workout-online/record-summary.ts) |
| 기록·통계 | 좁은 유산소 목표 시간, 요약 3×1, 공통 캡슐, 큰 수 축약·원본 상세가 적용됐다. 주간 총 운동 시간은 API 집계 부재로 미확인이다. 운동 현황은 선택 기간 Overview의 양수 완료 세트·관련 분류·근육, 성장 검색은 승인 검색 API의 실제 수행일이 있는 결과만 사용한다. 이력의 전체 운동명 검색과 선택 항목의 일별 교차 집계는 연결 대기다. 신규 선택은 전체 카탈로그를 사용한다. [Overview](../../../overload-server/docs/api/statistics.md) · [성장 검색](../../../overload-server/docs/api/approved-weight-growth.md) |
| 아이콘 | 운영 사용 규격 86개, 검수 전용 `upload` 변형 포함 카탈로그 87개다. 8-A는 선언 위치를, 카탈로그는 그룹과 의미 기반 이름의 조합을 센다. 표시 크기는 호출부에서 용도에 맞게 지정할 수 있다. 사용자 제공 PNG와 채움 SVG 경로를 보존한다. [공통 Icon](../../src/components/icons/Icon.tsx) · [카탈로그](../../tests/fixtures/review/IconCatalogPreview.tsx) · [발 원본](../../src/assets/record-footprints.png) |

**8-D와 후속 검수 근거.** Chrome 다섯 화면 폭에서 날짜·목표 시간·토글·3×1·맨몸 정렬을 확인했다. 격리 Spring의 START 201·SNAPSHOT 200·FINISH 200, 완료 대기 중 새로고침, 유산소 추가 시 재개와 재정지, 실제 종료 시각 기반 공식 요약을 확인하고 검수 세션을 정리했다. 8-E의 추가 검증은 같은 쓰기를 반복할 근거가 없으면 자동 회귀와 읽기 검수로 수행한다.

**8-E 빌드와 공통 UI 검증 (2026-11-29).** TypeScript·ESLint·운영 빌드와 4174 검수 앱 및 공통 UI Preview 빌드를 통과했다. 기존 4174에서 최신 앱·Preview의 HTML과 번들을 확인했다. 격리 Chrome에서 루틴 날짜 선택 시 회색 오늘 점, 하단 상세와 같은 날짜 재선택 시 필터 해제를 확인했다. 4174 카탈로그에서 아홉 그룹의 SVG 87개를 확인했다. 실제 iPhone Safari와 설치형 PWA 통합 검증은 9단계 범위다.

**8-E 전체 자동 회귀.** `node --test --test-concurrency=2 tests/*.test.mjs` 최종 재실행은 **761/761건 통과**다. 운동 요약의 중량 검토 버튼은 개별 650 지정 대신 공통 600을 적용했다. 회귀 검사의 문구·시간·수치와 단위·검색 기대값은 확정 규격에 맞췄고 조작, 색상·정렬, 데이터·복원 검사는 보존했다. 스크린샷과 계측 파일을 생성하는 옵션을 끄고 격리 Chrome 검사를 포함해 실행했다.

<a id="front18-refresh-status"></a>

#### FRONT 18 · 추가 UI 보정과 PWA 새로고침 승인 — 2026-11-29

사용자가 `f7befae`의 추가 UI·UX를 최종 검수하고 승인했다. 적용 범위는 PWA 탭 재조회·앱 재로드, 홈 안내, 루틴 목록·상세와 주간 일정, 기록 표시, 휴식 알림 미리보기다. 이 승인은 추가 작업의 사용자 검수 기록이다. [승인 결정 10.49절](../product/Overload_UI_Decision_Log_v0.9.md#front18-refresh-decision)

| 검증 범위 | 구현 당시 보고된 결과 |
| --- | --- |
| 정적 검사와 빌드 | TypeScript·ESLint, 집중 자동 검사 141/141, 운영·Mac 4174 검수 앱·공통 UI Preview 빌드 통과 |
| 격리 Chrome · 재조회와 일정 | 합성 API 응답으로 축소 탭 펼치기, 활성 탭 재조회와 중복 차단, 스크롤·선택 보존, 자동 순환과 상태색·버튼 배치, 공통 헤더와 날짜 표시를 확인했다. |
| 격리 Chrome · 재로드와 휴식 | 미확정 START·기록 저장이 있을 때 재로드 차단, 안전한 상태의 전체 문서 재로드, 미리보기 12초·10초 중간음·5초부터의 카운트음과 종료를 확인했다. |
| Mac 4174 · 실제 연결 | 루프백과 LAN에서 최신 앱·Preview 번들과 Spring health 응답을 확인했다. [검수 환경](#review-4174-mac) |

추가 구현 당시 실제 iPhone Safari, 설치형 PWA, 실제 Spring 운동 START는 자동 검증 범위에 포함되지 않았다. 전체 통합과 실기기 검수는 사용자 별도 범위다. 위 자동 검사와 빌드는 구현 당시 기록이며 공식 문서 갱신에서는 재실행하지 않았다.

<a id="front18-backend-followup"></a>

#### FRONT 18에서 이관한 서버 항목의 현행 기준

조합별 최근 수행과 메모, 전체 이력 검색, 최초 계획 달성과 분류별 추이는 [현행 구현 표](#87-v09-적용-범위와-구현-상태)를 따릅니다. 유산소 마지막 배치 삭제는 Backend `d8f9913f`에서 삭제 반영과 임시 순번 적용을 분리했습니다. 첫·중간·마지막 배치의 삭제와 복원·버전 충돌은 [루틴 통합 검사](../../../overload-server/src/test/java/com/overload/overload_server/workout/RoutineIntegrationTests.java)가 검증합니다. 입력의 허용 범위는 [루틴](../../../overload-server/docs/api/routine-management.md)·[세션](../../../overload-server/docs/api/workout-sessions.md)·[휴식 설정](../../../overload-server/docs/api/workout-online-write.md) 계약을 확인합니다.

진행 화면의 로컬 시계는 같은 기기의 완료 대기를 제외합니다. 공식 경과 시간은 종료 시각과 시작 시각의 차이를 사용합니다. 수행 시간과 전체 경과를 바꾸는 작업은 [시간 계약과 현재 집계](../../../overload-server/docs/api/workout-sessions.md#웨이트-시간-구간--v37)를 확인합니다.

<a id="workout-record-detail-closeout"></a>

#### 운동 기록 상세 1-1·1-2 최종 마감 — 2026-11-29

**1-1 기록 정정·1-2 기록 변경 이력 FRONT 사용자 최종 승인. 1-3 누락 수행 복구 제품 정책 폐기.** 공통 상단 카드, 인라인 초안·삭제 예정, 일괄 저장, 정정 수치 강조와 하단 이력을 적용했다. 종료 요약과 과거 상세는 현재 중량 평가를 조회하지 않고 봉인된 `weight-review`와 승인 자료를 사용한다. 진행 화면의 기준 기록 참조 경로는 BACKEND 후속 조사 대상이다. [현행 정책](../product/Overload_UI_Decision_Log_v0.9.md#workout-record-detail-final) · [실제 화면 동작](../product/ui-ux.md#workout-record-batch-ux)

- **기존 API 지원.** `PATCH /api/v1/workout-sessions/{id}/records` 한 건에서 복수 웨이트·유산소 정정과 삭제 배열을 받는다. 서버는 계정·세대·세션 버전을 확인한 후 하나의 트랜잭션에서 적용하고, 실제 변경의 before/after 이력에 같은 새 세션 버전을 기록한다. 실패·응답 유실 확인에 고정 요청과 상세·이력 재조회를 재사용한다. 별도 배치 API 또는 새 이력 테이블은 필요하지 않다. [현재 HTTP 계약](../../../overload-server/docs/api/workout-sessions.md#선택-수행-정정삭제)
- **검수 범위.** 기존 4173의 Chrome PC와 320·375·393·430px 모바일 화면에서 실제 종료 요약과 상세의 편집·저장·이력, LAN 진입을 확인했다. 초안 편집·적용 중 PATCH 0건이며 혼합 정정·삭제의 최종 PATCH 1건이 200을 반환했다. 세 개의 서버 이력 행은 세션 버전 하나로 묶였다. 최초 평가·추천 및 승인 자료를 대조했고, 두 화면의 메뉴 좌표를 입력 상태별로 검증했다. 자체 브라우저 검수와 사용자 화면 승인에 iPhone Safari·설치형 PWA 실기기 결과는 포함되지 않는다.
- **당시 브랜치의 기술 검증.** 전체 FRONT 테스트 755건 통과(브라우저 회귀 포함), TypeScript·린트·프로덕션 빌드 및 diff 검사 통과다. 최종 브랜치의 검수 빌드를 다시 만들어 4173 PC·LAN이 제공하는 승인 HTML·JS·CSS·서비스 워커와 해시를 대조했다. 기존 기록의 LAN 진입을 별도 Chrome 프로필에서 확인했다. 현재 통합 검증은 [FRONT 통합 마감](#front-integration-closeout)을 따른다.
- **후속.** 실제 경사도 검증·저장·정정·감사, 서버 중량 재평가 종료 및 Benchmark·진행 중 기준 조회와 기존 PENDING 해소 검토, 폐기된 복구 엔드포인트·서비스·검증 정리를 남긴다. 기존 감사·승인과 통계·달성률 갱신, 오프라인 진행 보호를 보존한다. [서버 후속 범위](../../../overload-server/docs/engineering/backend.md#workout-record-server-follow-up)

<a id="front-integration-closeout"></a>

#### FRONT 통합 최종 승인 및 검증 — 2026-11-29

`main`의 공통 UI 체계를 기준으로 운동 인계·오프라인 보호, 기록 일괄 정정·변경 이력, PWA·인증 3개 개발 브랜치의 최신 레이아웃·기능·정책을 실제 앱과 공통 UI Preview에 통합했다. 공통 컴포넌트를 사용하는 Preview에서 영역별 정상·빈 상태·실패·재시도와 인계·기록 정정 등 각 영역의 상태를 합성 데이터로 확인할 수 있다. 사용자는 후속 결함 수정 `1d95881`이 반영된 결과를 최종 검수하고 승인했다. [최종 승인](../product/Overload_UI_Decision_Log_v0.9.md#front-integration-final) · [공통 UI Preview 검수](#front18-stage3)

| 검증 범위 | 통합 후 검증 결과 |
| --- | --- |
| 자동 검사·빌드 | 최종 `npm test` 785/785 통과. TypeScript·ESLint·프로덕션 빌드·`git diff --check` 통과. 기존 PostCSS `from` 및 Vite 500kB 청크 경고가 재현됐으며 신규 경고는 확인되지 않았다. |
| 인계 회귀 | 실제 FRONT 인증 전송 계층·IndexedDB에 합성 서버 응답을 주입해 인계 응답 유실·결과 조회·고정 요청 재시도와 늦은 응답 차단을 확인했다. [인계·오프라인 보호 구현](#workout-handoff-front-status) |
| 유산소 회귀 | 완료·종료 요약·기록 상세에서 `CardioActual`을 공유한다. Chrome 320·393·430·1280px에서 2×2 정렬과 가로 넘침 여부를 확인했다. 직접 수정한 값의 강조, 자동 계산 거리, 원복 및 정정 저장·이력 회귀를 검증했다. [공통 표시 구현](../../src/features/workout-flow/CardioFocus.tsx) · [완료·요약·상세 조작](../product/ui-ux.md#front18-common-ux) |
| Preview 격리 | 프로덕션 번들과 Service Worker 사전 캐시에서 Preview를 제외했다. 통합 검수 중 Mac 4174의 합성 기록 예시에서 실제 API 요청 0건을 확인했다. |
| Mac 4174 실행 기록 | 당시 PC·LAN의 최신 앱·Preview와 격리 Spring Health, 실제 전용 계정 로그인 및 기존 루틴 조회를 확인했다. 기존 ACTIVE 세션을 보존하기 위해 이번 통합 검수의 새 START와 실제 기기 간 인계는 수행하지 않았다. 최종 마감 시에도 전용 DB의 읽기 전용 조회에서 ACTIVE 1건을 확인해 게이트웨이와 Spring·DB를 유지했다. [Mac 검수 환경](#review-4174-mac) |
| 실기기 | 사용자 최종 UI 승인을 받았다. 이번 통합의 iPhone Safari 및 신뢰된 HTTPS에서의 설치형 PWA 기술 검증은 미실행이다. |

문서 동기화에서는 위 코드 검증을 근거로 삼았다. 남은 서버 과제는 [BACKEND 일괄 보류](#front18-backend-followup), [인계·복구 폐기](#workout-handoff-front-status), [기록 상세의 서버 후속](#workout-record-detail-closeout)에 기록한다.

#### 현황 갱신

Frontend 작업 담당자는 [공통 갱신 기준](../../../overload-server/docs/engineering/backend.md#현황-갱신)에 따라 이 절의 해당 항목을 갱신한다. 화면 작업은 [UI 단계 A~D](#181-기본-ui-개발-절차), 사용자 승인과 실기기 검증 범위를 함께 기록한다. 서버 쪽 상태는 [Backend 개발 현황](../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황)으로 연결한다.

**WORK 15 Phase D (v0.9.9).** 대표 이메일용 Google CONTACT를 한 번의 동작으로 시작한다. 루틴 생성 성공은 루틴 목록으로 복귀한 뒤 새 루틴과 조회 중인 일정의 이름을 공통 확인 모달에 한 번 표시한다. 격리 Chromium에서 CONTACT POST·실패 복귀·후보 확인, 일정 ID·나중에·배정하기를 검증했다. 실제 Google CONTACT와 iPhone Safari·홈 화면 앱 조작은 사용자 검수 항목이다. [제품 결정](../product/Overload_UI_Decision_Log_v0.9.md#work15-phase-d) · [구현과 배포](reports/WORK15-PHASE-D-USER-REVIEW-UI.md)

**WORK 15 Phase E (v0.9.10).** PWA 업데이트는 로컬 운동을 복원하는 검사와 별도로 기존 FINISH 요청·서버 ACK·입력 상태를 읽어 종료 사본을 판정한다. 증명을 확인할 수 없는 기록, 진행 중 운동, 사용자 입력과 미확정 쓰기는 기존 보호 경로를 따른다. [업데이트 정책](pwa-updates.md#선택과-적용) · [집중 검증과 배포](reports/WORK15-PHASE-E-UPDATE-PROTECTION.md)

**WORK 15 Phase F (v0.9.11).** FINISH 승인 또는 서버 상세에서 종료가 확정되면 진행 원본과 봉인 요청 및 서버 스냅샷을 같은 IndexedDB 트랜잭션에서 폐기한다. 같은 세션의 늦은 응답이나 이전 편집권으로 되살리지 못하도록 최소 세션 상태를 남긴다. 필수 업데이트는 검증된 진행 운동의 현행 저장 형식과 고정 요청을 보존한 채 전환할 수 있다. [로컬 생명주기와 검증](reports/WORK15-PHASE-F-LOCAL-WORKOUT-LIFECYCLE.md) · [업데이트 정책](pwa-updates.md#선택과-적용)

**WORK 15 Phase G (v0.9.12).** 필수 업데이트를 한 번 적용하면 기존 저장과 서버 결과 확인을 수행하고, 안전한 진행 운동은 최신 앱에서 자동으로 다시 연다. 복원이 불가능한 현재 계정의 작업 한 건은 사용자 확인을 받은 뒤 앱 쓰기 잠금 아래서 그 로컬 원본만 지운다. 진행 사본을 지운 경우 같은 편집권의 이전 저장을 차단하고 서버 확정 상태에서 다시 연다. [최종 구조와 검수](reports/WORK15-PHASE-G-UPDATE-CLOSEOUT.md)

#### 화면별 구현 근거

[UI/UX 적용 지점](../product/ui-ux.md)의 Markdown에서 조작 규칙을, [Visual Theme Spec](../product/Overload_UI_Visual_Theme_Spec_v0.9.md)에서 실제 색상·위계를 확인합니다. [HTML 베이스라인](../product/Overload_UI_Baseline_Wireframe_v0.9.html)은 현재 UI를 기준으로 한 저충실도 검토 자료입니다. 문서 안의 화면과 준비된 상태를 화면 선택기, 링크, 모달, 토글로 확인합니다. JavaScript는 기본 검토 조작에만 사용합니다. 실제 애니메이션·타이머·오디오·저장·통계·서버 통신과 기능 검증은 운영 React 앱 또는 검토 앱에서 수행합니다. 검색·선택에는 [원본 PNG 6종](../product/assets/exercise-icons/README.md)을 32 CSS px로 재사용합니다.

전면 정적화 당시 브라우저 검사 두 건에서 이전 HTML 구조 의존성이 확인됐다. 현재 HTML의 화면 선택기 `#screen`은 기본 검토 조작에 사용하고, 루틴 UI 검사는 인라인 `routineTagDescriptions`를 읽는다. 동적 기록 통계·승인 조작은 React 검토 화면에서 확인한다. 공통 UI 구현 당시 전체 실행에는 두 검사 모두 통과한 기록이 있다. [기록 품질 검사](../../tests/record-quality.test.mjs) · [루틴 UI 검사](../../tests/routine-ui.test.mjs) · [현재 검증 기록](#공통-ui-컴포넌트와-독립-preview--2026-11-19)

게이지·누적 종목 위치·주간 상태·완료/취소 컨트롤·수행값/장비 텍스트 위계·물음표 도움말의 공식 절은 [UI/UX 적용 지점](../product/ui-ux.md)을 참조합니다. 공통 컴포넌트와 역할 토큰을 사용하고 테마 변경으로 입력·타이머를 초기화하지 않습니다. Visual Theme Spec의 작은 도움말 시각 크기를 실제 터치 영역 축소로 해석하지 않습니다.

T01에서 실제 계정의 홈/루틴/기록/설정 4탭과 Onyx 토큰·CSS Modules, 공통 표현을 적용했습니다. 인증·운동 controller와 저장·동기화 계약은 재사용합니다. 운동 집중 화면과 루틴 상세·편집·생성에서는 탭을 숨기며, 운동 홈 복귀와 탭 이동은 초안 저장 결과 및 계정 경계를 확인합니다. 운동 편집기는 탭 숨김으로 재마운트하지 않습니다. 두 테마·입력·타이머·아이콘은 [화면 Preview](#common-preview)에서 확인하며 프로덕션 번들에는 포함하지 않습니다.

당시 T02-A 홈 설계 일치 수정에 이은 홈 세부 개선은 Decision Log 10.12절의 공식 달 헤더·날짜·글자 크기·선택 자동 닫힘·종목 달성 표시를 반영한다. 최근 운동은 종료 목록을 최대3페이지(60건), 상세 동시4개로 읽고 무수행을 홈에서만 제외한다. 분모는 InitialPlan, 분자는 기존 주간 달성 계약의 현재 유효 수행이며 승인 eligible과 구분한다. 당시 태그는 선택형 표현만 준비했고 저장은 T02-B 계약 대상이었다. 당시 실제 루틴·일정·기록은 기존 API를 읽었으며 디로딩 게이지의 대표 표시값은 개발 검토 앱에만 주입했다. 현행 계정 홈은 서버 분석·기간 상태를 읽는다. `DEV && VITE_HOME_REVIEW` 진입점은 production build에서 제거되며 시안 값을 운동/자격/권한/통계·IndexedDB에 사용하지 않는다. 검토 서버만 전용 계정의 실제 OTP 메일 전달을 자동화한다. HTTP LAN의 로그인·기기 식별은 기존 CSPRNG UUID 함수를 공통화해 지원하지만, Web Locks가 없는 홈에서는 새 운동 START를 비활성화한다. 기존 편집 잠금·고정 요청·ACK·오프라인 경계는 유지한다. 설치형 PWA는 별도 production/HTTPS 검증 대상이다.

최종 시각 보완에서 브랜드18px/700/자간0.06em을 적용하고, 동일 격리 검토 DB에 기존 루틴의 혼합 달리기 완료 기록1건을 실제 API로 추가했다. 이후 최종 디테일에서 공식 원형 아령 SVG·아이콘–수치 gap5px·제목 아래 구분선을 적용했다. 당시 태그 저장은 후속이었으며 현재는 T02-B 루틴 계약에 연결되어 있다.

T02-A 일반 홈은 2026-11-06 iPhone 실기기에서 최종 승인됐다. 보존된 검토 환경의 재개 승인·버전 확인·종료는 [테스트 환경 안내](../../../overload-server/docs/engineering/test-environment.md)를 따른다.

#### T02-B 단일 일정 연결 (2026-11-07 기록)

아래는 당시 계정 경로의 단일 일정 구현 기록이다. 표의 단일 일정 API는 T02 실제 연동에서 교체됐다. 최신 Backend의 프리셋 DTO·쓰기 계약은 [주간 일정 API](../../../overload-server/docs/api/weekly-schedule.md)를 따른다.

| 실제 모듈 | 책임·연결 |
|---|---|
| [WorkoutWorkspace.tsx](../../src/features/workout-online/WorkoutWorkspace.tsx) / `WorkspaceView` | `editor{routine,readOnly}`와 `scheduleEditing` 관리. 목록/공통 폼 연결. `scheduleRefresh`·`onScheduleSaved`로 홈/루틴 재조회. ACTIVE·고정 시도는 관리 쓰기 차단 |
| [RoutineCards.tsx](../../src/features/workout-online/RoutineCards.tsx) | 로컬 `day/vertical/filter`; 생성순 정렬·단일 목록 필터·요일 잠금. 서버 assignments로 배정 카드/주간 보기 파생, `Home.module.css` 재사용. 상세/수정/삭제 콜백 분리 |
| [RoutineDetail.tsx](../../src/features/workout-online/RoutineDetail.tsx) | 저장 루틴의 요약·종목·배정 조회와 편집·기존 START·삭제 진입 |
| [RoutineForm.tsx](../../src/features/workout-online/RoutineForm.tsx) | 생성·편집 공유 폼. 초안·검증·이탈 확인·고정 제출, 편집에서 제거 배치 복원. 주간 배정은 별도 화면과 API |
| [TagPicker.tsx](../../src/features/workout-online/TagPicker.tsx) | 미지정+10종·기존 설명 드롭다운, 키보드/ESC/바깥 닫힘. 태그는 실제 nullable 루틴 DTO이며 더미 분류가 아님 |
| [ExerciseSearch.tsx](../../src/features/workout-online/ExerciseSearch.tsx) | 추가·변경 공통 검색, 실제 카탈로그 이름/별칭·`ExerciseIcon`·PRIMARY 표시. 폼의 `searchRegion`/`showPicker`가 스크롤·포커스, 입력 보존 담당 |
| [WeeklySchedulePanel.tsx](../../src/features/statistics/WeeklySchedulePanel.tsx) / `ScheduleEditor` | 편집을 별도로 표시. saved assignments 기준 후보 필터,7일 초안 보존. 배정 유무/태그/전체3개 고정, 필터 밖 선택 option도 원래 이름 유지. 열려 있는 초안은 외부 refresh로 덮지 않음 |
| [weekly-schedule.ts](../../src/features/statistics/weekly-schedule.ts) / [routine-schedule.ts](../../src/features/workout-online/routine-schedule.ts) | `WeeklyScheduleApi.read/save`, `saveSchedule`가 저장 전 최신 version과 응답 후 GET 비교. immediate-v1·expectedVersion·appliedAt, 충돌시 초안 유지/조용한 병합 금지. 구 history 메서드가 코드에 남아 있으며 최신 Backend에서 해당 경로 제거 |
| [HomePanel.tsx](../../src/features/home/HomePanel.tsx) / [model.ts](../../src/features/home/model.ts) | 실제 일정·overview에서 `dayStatus` 파생. 미판정 요일/✓/X/-; 과거 날짜만으로 미수행 생성 금지. refreshKey로 일정 변경 반영 |
| [AchievementIcon.tsx](../../src/components/AchievementIcon.tsx) | 공식 아령 SVG/running.png18px. 최근 운동은 최초 계획 달성 분수, 루틴 세로는 등록 종목 수로 사용 의미 구분. 검색용32px 아이콘은 변경하지 않음 |

`assignments/version/timeZone/appliedAt`은 당시 PWA의 단일 일정 응답이다. 쿼리 없는 조회, 프리셋별 쓰기, 상태·프리셋 버전, 수동 적용·순환은 [현행 Backend 계약](../../../overload-server/docs/api/weekly-schedule.md)을 사용한다. 04시 검사와 과거 근거는 계속 서버 책임이다.

루틴/일정 쓰기는 기존 온라인 인증·CSRF·소유권·세대/version을 사용한다. 진행 운동의 IndexedDB3/schema2·snapshot·ACK·writerEpoch·계정 경계는 그대로다. 문서용 HTML은 합성 수치의 정적 화면이고 실제 조작은 검토 앱에서 확인한다. T02-A [마감 문서](../tasks/ui-v09-t02a-closeout.md)의 당시 종료/재개 절차는 환경 보존 기록이며 이번 문서 작업에서 서버를 시작·종료하지 않는다.

| 영역 | 현재 계정 경로의 구현 | 후속 구현할 내용 |
|---|---|---|
| 홈·루틴 | T02-A의 `HomePanel`이 실제 루틴 상세·주간 일정·통계 overview·세션 상세로 오늘 카드의 WEIGHT/CARDIO, 카드 밖 START, 두 줄 오늘만 선택, 월~일 상태, 최근 기록을 표시합니다. 날짜는 일정의 시간대를 사용하고 UNKNOWN/UNVERIFIABLE은 미수행으로 추정하지 않습니다. 상세는 버전별 재사용하며 새로고침 때 목록과 일정을 재조회합니다. START는 기존 controller에서 처리하며 직전 루틴 버전 변경은 재확인을 요구합니다. 루틴 탭의 온라인 관리와 `WeeklySchedulePanel` 일정 편집은 유지합니다. | 최신 iPhone Safari·설치형 PWA와 G6의 분석 설정 쓰기·디로딩 일정 연동. 미조회·로딩·실패를 분석 OFF나 0주로 대체하지 않습니다. |
| 운동 진행 | `LocalWorkoutScreen`의 세트 완료·취소, 타이머·임시 편집·유산소 입력, 공통 숫자 선택과 직접 입력. | 기존 기록/이번 기록 배치를 재사용합니다. 공통 3열 가운데는 현재 탐색 위치와 표시 대상 종목 수로 파생합니다. 종목 이동·임시 계획 변경 때 갱신하며 완료율이나 별도 저장 필드로 다루지 않습니다. 반복 조작은 초안에만 적용하고 기존 완료 검증·타이머를 보존합니다. |
| 운동 결과·기록 당시 구현 | 기록 탭에서 `ClosedWorkout`의 서버 종료 기록, 당시 장비, 정정·논리 삭제 및 평가에 접근합니다. | 결과와 과거 상세의 공통 수행 영역을 WEIGHT/CARDIO로 나누고 세트별·종목별 볼륨을 표시합니다. 당시 계획과 현재 유효한 실제 수행, 최초 평가와 현재 평가를 구분합니다. 데이터 갱신은 기존 세션 확인과 ACK 흐름을 사용합니다. |
| 카탈로그·통계 | `ExerciseSearch`의 표준 검색, 기록 탭의 `StatisticsPanel` 기간/집계·근육 상세와 `GrowthPanel` 종목·배치 검색을 유지합니다. 근육 화면은 대분류가 기본입니다. 공통 `ExerciseIcon`은 원본 6종을 32px로 제공하며, 현재 분류가 없는 검색 결과는 중립 표시입니다. | 카탈로그 분류 계약 후 대표 아이콘을 매핑합니다. 전체 세부 PRIMARY 기본 표시 및 부위 필터·SECONDARY 펼침을 적용합니다. 운동 현황 필터를 막대와 합계에 일관되게 전달하고, 성장 별칭 검색과 제조사별 참고 집계의 API 범위는 [백엔드 연동 설계](backend-ui-v0.9.md)를 확인합니다. |
| 설정·인증·PWA | 설정 탭에 기존 계정 상세, 세 휴식 값 조회, 데이터 및 앱의 `PwaStatus`, 하단 로그아웃을 배치했습니다. 로그인 화면에는 설치 패널을 표시하지 않습니다. 기존 초안 저장 확인과 로그아웃 경고를 유지하고 공통 Help 팝오버를 제공합니다. | 고정 세 휴식 시간의 온라인 일괄 편집, 독립 설정 토글과 화면별 도움말 배치를 확장합니다. 유실·미전송·재인증 경고는 기존 접근 가능한 상태 영역에 남깁니다. |
| 디로딩 | 일반 세션·기록·통계와 V30·V31 일정은 연동됐다. 홈의 분석·현재 기간 조회와 일반 쓰기 보호를 적용했다. 디로딩 변경과 혼재 세션 표시·동기화는 G6 범위다. | 기존 홈·루틴·운동 진행·기록을 재사용합니다. 상세·선택·미리보기와 시작 요청을 연결하고 최신 자격 실패 이유를 노출합니다. 완료·취소는 진행 상세의 단일 확인으로 처리합니다. |

**상태 소유권.** 분석 설정·시작 자격·기간·세션 소속은 서버 응답에서 읽습니다. `일반 보기 / 디로딩 복귀`는 홈에서만 바꾸는 조회 상태이며 루틴·기록 탭 이동 동안 유지합니다. 진행 중 일반 보기에서는 원본 실행·정정·수정·삭제를 제공하지 않습니다. 서버 권한 검증은 별도로 적용됩니다. 미리보기 선택과 편집 초안은 로컬 UI 상태이고, 기간 시작·완료·취소는 서버 확인 이후 표시합니다.

**실패·오프라인.** 새 디로딩 시작과 기간/임시 일정 변경은 서버 자격과 상태 확인이 필요합니다. 이미 시작한 운동의 오프라인 보호와 자동 복원은 [12절](#12-진행-운동의-로컬-보호-및-복원)을 따릅니다. 미전송과 서버 저장, 자격 미달과 조회 실패를 각각 표시합니다. 8~10일차 안내는 운동 수행 중 표시하지 않으며, 종료 시점과 미동기화 수행의 조정은 백엔드 연동 설계의 검증 대상입니다.

**A/B 실험 이력.** 당시 `codex/ui-v09-spike` 작업 트리의 `experiments/ui-v09/`에서 홈·운동·통계 방식을 비교했으며, CSS Modules 55줄/Tailwind 70줄(빈 줄 제외)과 모바일 조작 통과는 당시 측정 기록입니다. 작업 트리·비교 소스·산출물은 실험 종료 후 삭제했으므로 현재 구현 자산으로 참조하거나 복원하지 않습니다. 실제 구현은 공식 설계와 현재 계정 경로의 계약을 따릅니다.

**실험 종료.** A/B 기술 비교는 종료되었으며 테스트 브랜치·worktree·프로토타입·산출물은 삭제했습니다. 과거 실험 참고 문구의 경로·측정값은 당시 기록이며 현재 파일 존재를 뜻하지 않습니다. 실제 구현은 위 공식 설계 자료와 현재 계정 경로의 계약을 기준으로 진행합니다.

**수용 확인.** 분석 ON/OFF·진행·일반 보기·완료 당일의 헤더와 탭 전환, 시작 직전 자격 변화, 완전 휴식, 8~10일차, 미전송 보존을 확인합니다. 세트 취소·재완료, 장비 원본, 숫자 키패드와 터치 영역, 작은 화면의 두 줄 목록·주간 일정, 초점 복귀와 팝오버 닫기를 검증합니다. iPhone/Android에서 설치·백그라운드 복귀와 안전 영역을 별도로 확인합니다.

#### 세트 사이 휴식 설정

`AccountRestAlertSettings`가 계정 설정 조회값과 화면의 초안을 관리합니다. [통합 workout-settings](../../../overload-server/docs/api/workout-online-write.md#patch-apiv1workout-settings)의 version을 사용해 휴식 또는 알림 변경 필드만 보냅니다. 충돌은 재조회하며 저장 실패 시 초안을 보존합니다. `overload.workout-settings.v1:<userId>:<dataGeneration>` 캐시는 같은 계정·세대에서 확인한 응답을 기억합니다. [설정 검증·캐시](../../src/features/workout-online/workout-settings.ts)

#### T03.5 휴식 타이머 시각·효과음 알림

- 웨이트 세트를 완료할 때 현재 계획의 목표 반복 상한이 들어가는 계정의 가변 구간을 적용합니다. 마지막 세트 완료와 0초 구간은 새 휴식을 시작하지 않습니다. `LocalWorkout.rests`는 종목별 휴식 앵커와 종료 시각과 당시 중간 기준·사운드 설정을 유지합니다. 시간 표시, 종목 전환, `+30초`와 수동 종료는 해당 앵커 기준으로 동작합니다. 이후 정책 변경으로 이미 시작한 휴식의 끝 시각을 다시 계산하지 않습니다. [로컬 운동](../../src/features/workout-local/model.ts) · [공식 시간](../../src/features/workout-local/session-clock.ts)
- `restAlertVisual`과 운동 화면이 OFF·DIM·FLASH를 적용합니다. DIM은 휴식 시작 즉시 표시하고, FLASH는 설정한 시작 기준과 상·하단 위치에 적용합니다. 종료음과 중간음·음량은 계정 설정으로, 브라우저/PWA 실행 모드와 오디오 준비 상태는 현재 기기로 표시합니다. [시각 계산](../../src/features/workout-flow/rest-alerts.ts) · [F-56 구현·검증](#q01-rest-screen-status)
- `RestAudio`는 Web Audio의 합성음을 예약하며 사용자 제스처로 `AudioContext`를 준비합니다. 숨김·`pagehide`에서 예약을 해제하고 복귀·`pageshow`·focus에서 준비를 시도합니다. 명시적 제스처가 필요한 브라우저 상태는 재활성화 경로로 복구합니다. 끝 시각으로 남은 초를 다시 계산하고, 숨김 동안 지난 중간음은 소급 재생하지 않습니다. 중간음은 휴식 ID, 종료음은 휴식 ID·마감 시각·남은 초로 예약 중복을 막습니다. 최근 예약 사실은 계정과 운동별 localStorage에 남깁니다. 휴식 취소·종료, 컴포넌트 종료에서 예약을 해제합니다. [오디오 수명주기](../../src/features/workout-flow/rest-audio.ts) · [타이머와 브라우저 이벤트](../../src/features/workout-flow/useRestAudio.ts)

설정 미리보기와 실제 운동 타이머는 사용자 흐름을 구분합니다. CD 검증은 자동 테스트와 Chrome 결과입니다. 잠금·홈 화면 앱에서 알림의 장기 신뢰성을 확인하는 실기기 검수는 남아 있습니다. [화면 조작](../product/ui-ux.md#휴식-타이머-알림)

## 9. 운동 기록 입력 UX

### 루틴 중심 중량·메모·대체 후속 구현 — 2026-11-13

**2026-11-13 정책 확정 당시의 구현 계획.** 현행 서버 API와 메모 연결은 [연동 계약](backend-ui-v0.9.md#루틴-관리-연동--2026-11-18), 조합 원복의 남은 차이는 [소스 점검](../../../overload-server/docs/api/routine-management.md#2026-11-16-조합-왕복-편집의-추가-코드-확인--정책-3-4)을 확인한다. [제품 10.21절](../product/Overload_UI_Decision_Log_v0.9.md#1021--루틴-중심-중량메모대체-정책--2026-11-13-후속-확정), [루틴 후속 계약](../../../overload-server/docs/api/routine-management.md#2026-11-13-후속-확정-정책과-현재-http의-경계), [세션 후속 계약](../../../overload-server/docs/api/workout-sessions.md#2026-11-13-후속-확정-정책과-구현-경계)을 참조한다. 이 문서 갱신은 코드 완료가 아니다.

- `RoutineForm`·`routine-weights.ts`·`EquipmentFields`: 조합이 유지되면 배치 승인값을 사용한다. 표준 운동·제조사·중량 방식 신규 선택/변경에는 최근 실제 완료 세트 중량을 조회하고 사용자 확인·수정 후 저장한다. [저장 정책](../product/Overload_UI_Decision_Log_v0.9.md#10212-최근-실제-중량과-루틴-저장)상 저장 전 A→B→A는 기존 배치를 보존한다. 다른 조합을 저장하면 NEW이며, 이미 B로 저장한 뒤 A로 돌아와 다시 저장하면 새 배치의 중량·평가 계보를 시작한다. 취소는 원본을 바꾸지 않는다.
- 조회는 `로딩 / 실제 기록 있음 / 기록 없음 / 실패`를 구분한다. 없음일 때만 0kg을 제안하며 실패를 0으로 저장하지 않는다. 사용자·세대·조합·요청 차수를 확인해 늦은 응답을 배제하고 조회 후 사용자가 수정한 초안을 덮지 않는다. 재렌더·정규 START·기존 운동 복원 때마다 최근값을 덮어씌우지 않는다.
- `LocalWorkoutFlow`·`workout-local/model.ts`·`flow-data.ts`: 오늘만 추가·대체의 중량·메모도 선택 조합으로 읽는다. 현재 `previousRecords`의 종료 첫 페이지·ordinal별 Map은 최근 마지막 세트 조회의 완성 계약이 아니다. `changeEquipment`의 단순 대입과 원본 승인 문맥 유지도 후속 검증 대상이다. 실제 완료 세트·미완료 입력·타이머·고정 snapshot/FINISH를 보호한다.
- `WeightFocus`의 기존 textarea와 `WorkoutFrame` 키보드 보정을 재사용한다. `LocalWorkoutController.memo`·`equipmentMemos[sessionExerciseId]`의 세션별 원본은 조합별 최신 서버값과 로컬 미저장 초안으로 정리한다. 조합 변경 시 해당 메모로 전환하고 없음/실패를 구분한다. 메모는 루틴·기기에 공통이며 메모 이력/수행별 스냅샷을 만들지 않고 루틴 승인값·version·서버 운동 revision을 올리는 변경으로 취급하지 않는다.
- `WorkoutSummary`·`summary-data.ts`·`ClosedWorkout`: 루틴 슬롯 완료와 세션 공식 평가 전체 제외를 별도로 표시한다. 현재 `overallWeightPlanComplete`를 루틴 완료 표시에도 사용하는 연결은 정책 3-1에 따라 공통 InitialPlan 달성으로 분리해야 한다. 임시 대체가 있으면 다른 정규 종목도 공식 증감 평가하지 않으며 단순 추가·초과 세트만으로 제외하지 않는다. `weightReview`를 공식 평가 자격으로 재해석하지 않는다. 중량 검토 카드의 제외·전체/선택 승인과 기존 정정/PENDING 해결 분리는 10.23.5~6절을 적용하며 세션 단위 공식 제외 근거는 미완성이며, 종료 후 명시 승인은 V36 계약으로 이미 구현돼 둘을 구분한다.
- **2026-11-16 확정으로 대체:** 최근값은 FINISHED만·ACTIVE 제외, 가장 최근 종료의 마지막 유효 완료 세트다. 메모는 변경 blur/입력 종료 시 온라인 저장·서버 최종 반영값 우선 LWW·실패 초안/재시도 보호다. 별도 오프라인 자동 동기화는 추가하지 않는다. 동률의 구체 해소 순서·HTTP/DTO·새로고침 초안은 구현 검토로 남긴다. 개인 장비/공식 중량 프로필·새 팝업·범용 Outbox를 추가하지 않는다. 기존 개발 데이터·구 API 호환을 위한 변환 계층은 기본 요구가 아니지만 신규 구현의 사용자/세대·원본 수행·초안 보호는 유지한다.

**변경 기록:** 2026-11-13 후속 정책을 문서에만 반영했다. 기존 8.7절 코드·검증 기록과 구분하며 HTML·소스·테스트·DB는 변경하지 않았다.

Overload의 핵심 기능은 운동 기록 입력입니다.

따라서 일반적인 UI보다
입력 속도와 데이터 정확성을 우선합니다.

### 9.1 세트 입력

세트 입력 시 다음 원칙을 적용합니다.

- 중량과 반복 횟수를 빠르게 입력할 수 있어야 합니다.
- 모바일 숫자 키패드 사용을 고려합니다.
- 입력 중인 값을 임의로 초기화하지 않습니다.
- 이전 세트의 값을 참고할 수 있도록 설계합니다.
- 세트 완료 상태를 명확하게 표시합니다.
- 잘못된 입력에 대해 구체적인 안내를 제공합니다.

### 9.2 숫자 입력

중량 입력은 소수 값을 고려합니다.

예시:

```text
60
62.5
80
```

규칙:

- 중량 입력은 소수점 사용을 고려합니다.
- 반복 횟수는 정수 입력을 기본으로 합니다.
- 입력 도중의 빈 문자열을 유효한 편집 상태로 허용합니다.
- 0과 값이 없는 상태를 구분합니다.
- 사용자의 입력 중에는 불필요한 자동 포맷을 피합니다.
- 최종 제출 시 정규화 및 유효성 검증을 수행합니다.

일반 버튼과 폼은 공통 `Button`·`Field`, 메시지는 공통 Dialog 표면과 동작을 재사용합니다. 분할 선택·필터·검색은 역할별 기존 구조와 접근성 이름을 유지합니다. `ConnectedDropdown`, 기간·일정, 설정, OTP, 압축 세트 표는 화면에 필요한 기존 조작을 적용합니다. [공통 폼](../../src/components/ui.tsx) · [Dialog](../../src/components/Dialog.tsx) · [현행 치수와 예외](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#front18-controls-visual)

숫자 Dialog는 `NumberWheel`과 `DurationWheel`을 재사용합니다. 연속 탐색 시 최대 61개 옵션의 DOM과 스크롤 위치 보정을 유지합니다. 중앙 스냅, 방향키와 선택 포커스 동기화, 오류 안내, 취소·외부 터치와 닫은 뒤 포커스 복귀를 검증합니다. 동일값 확인은 원시값과 확정 의도를 보존하며 배경 취소와 분리합니다. [숫자 휠](../../src/components/NumberWheel.tsx) · [시간 휠](../../src/components/DurationWheel.tsx) · [옵션 범위](../../src/components/wheel-options.ts)

`WeightWheelFields`는 기존 부하 방식과 값의 출처를 사용합니다. `CardioPlanFields`는 루틴과 세션 계획, `CardioActualFields`는 완료 검토와 기록 정정에 재사용합니다. 공통 부품은 표시와 접근성 상태를 받습니다. 도메인 호출부는 필수·선택, 후보 우선순위, 확정 및 저장을 관리합니다. 표시용 반올림과 필수 0·선택 NULL은 실제 저장 형식과 범위로 검증합니다. [값 상태 정책](../product/Overload_UI_Decision_Log_v0.9.md#front18-stage7-decision) · [웨이트 입력](../../src/features/workout-flow/WeightWheelFields.tsx) · [유산소 실측](../../src/features/workout-online/CardioActualFields.tsx)
- 음수 및 허용 범위는 도메인 규칙에 따라 처리합니다.
- 사용자 로케일에 따른 소수점 입력 차이를 고려합니다.

모바일 키패드 표시를 위해
`inputMode` 등의 HTML 속성을 활용할 수 있습니다.

다만 입력 타입 및 키보드 동작은
실제 iPhone Safari에서 확인합니다.

### 9.3 기록 보존

다음 상황에서 기록 유실을 방지하도록 설계합니다.

- 화면 전환
- 실수로 뒤로 가기
- 네트워크 연결 끊김
- API 요청 실패
- PWA 백그라운드 전환
- 앱 재실행
- Service Worker 업데이트

중요한 입력 데이터는 메모리 상태에만 의존하지 않습니다.

오프라인 저장 기능이 구현되기 전에는
기록 보존을 보장한다고 표시하지 않습니다.

### 9.4 사용자 피드백

다음 상태를 명확하게 구분합니다.

- 입력 중
- 로컬 임시 저장
- 서버 저장 중
- 서버 저장 완료
- 서버 저장 실패
- 동기화 대기
- 데이터 충돌

로컬 저장 성공을 서버 저장 완료로 표시하지 않습니다.

### 9.5 중복 입력 방지

- 동일한 버튼이 의도치 않게 연속 실행되지 않도록 합니다.
- 요청 처리 중 중복 제출 가능성을 검토합니다.
- 화면 재진입 시 기존 요청 상태를 고려합니다.
- 중복 기록 방지에는 서버의 멱등성 정책과 협력합니다.

---

## 10. 라우팅 및 화면 관리

### 10.1 Routing

현재 React 화면 상태 기반 내비게이션을 유지합니다.
React Router는 미도입이며, 채택하는 경우 아래 라우터 관련 지침을 적용합니다.

- 화면 경로를 일관되게 정의합니다.
- 라우터 설정을 여러 위치에 분산하지 않습니다.
- 인증이 필요한 화면에 적절한 접근 제어를 적용합니다.
- 존재하지 않는 경로에 대한 화면을 제공합니다.
- 뒤로 가기 동작을 고려합니다.

### 10.2 화면 상태

모든 주요 화면은 필요한 경우 다음 상태를 처리합니다.

```text
Initial
   |
   v
Loading
   |
   ├── Success
   |
   ├── Empty
   |
   └── Error
```

오프라인 기능이 있는 화면에서는
로컬 데이터 및 동기화 상태도 함께 고려합니다.

### 10.3 화면 전환

탭·상세 전환, 조회·캐시, 상태·복귀를 변경하기 전에 [화면 전환과 렌더링 안정성](screen-transitions.md)을 확인합니다. 상세 문서의 Git 사례와 회귀 항목을 수정 범위에 적용합니다.

- 목적지 첫 화면이 준비될 때까지 현재 화면과 입력을 유지합니다. 유효한 캐시를 쓰고, 준비된 데이터·탭 선택·History를 같은 전환에서 반영합니다. A → A′ → B의 중간 화면과 중복 조회·재마운트 원인을 제거합니다.
- 조회 조건·계정·세대·버전과 현재 탐색의 유효성을 확인합니다. 초기 실행과 직접 접근, 화면 내 재조회, 확정 오류는 해당 화면의 로딩·복구 규격을 따릅니다.
- 일반 화면 재진입은 목적지 최상단을 기본으로 합니다. 같은 화면의 데이터 변경, 모달 닫기, 운동 진행 및 선택·스크롤을 복원하는 화면별 흐름은 [공통 조작](../product/ui-ux.md#front18-common-ux)을 적용합니다.
- 처리 중에도 컨트롤의 기존 시각 속성과 조작 영역을 유지합니다. 기능적 입력 잠금·중복 실행 방지와 기존 처리 피드백을 보존합니다.

---

## 11. PWA 개발 규칙

WORK 04의 검수 빌드는 WORK 01 마감 기준 `0.2.0`에 PATCH를 한 번 적용한 `0.2.1`이다. 설정의 앱 버전 행, 선택·필수 업데이트, Service Worker의 정적 자산 검증과 배포 버전 정책을 함께 적용한다. [버전 관리·검수](pwa-updates.md)

### 11.1 기본 원칙

Overload는 PWA 방식으로 배포합니다.

주요 목표:

- 홈 화면 설치
- 독립 실행형 화면
- 모바일 최적화
- 정적 리소스 캐싱
- 네트워크 오류 대응
- 오프라인 기록 지원

PWA는 네이티브 앱과 완전히 동일한 실행 환경이 아닙니다.

운영체제 및 브라우저의 기능 제약을 고려합니다.

### 11.2 Web App Manifest

Manifest에는 필요한 앱 정보를 정의합니다.

- 앱 이름
- 짧은 앱 이름
- 앱 아이콘
- 시작 URL
- 표시 모드
- 테마 색상
- 배경 색상

Manifest의 기본 표시 모드는 Standalone입니다. 앱이 열릴 때는 현재 실행 모드와 브라우저의 설치 가능 신호를 각각 확인합니다. [플랫폼별 설치 및 초기 준비 정책](../product/Overload_UI_Decision_Log_v0.9.md#10471-설치-환경)

앱 아이콘은 지원 환경에 맞는 크기와 형식으로 제공합니다.

설치 및 실행 동작은 실제 기기에서 확인합니다.

### 11.3 Service Worker

`vite-plugin-pwa`는 미도입입니다. 도입을 검토하고 승인된 범위에서 채택할 때 아래 지침을 적용합니다.

Task 009 5E는 새 의존성 없이 Vite 빌드 플러그인과 네이티브 Service Worker로 구현했습니다. 정적 파일 허용 목록·해시 검증·인증 응답 캐시 제외를 유지합니다. 운동 DB는 [IndexedDB 버전 5](../../src/features/workout-online/storage.ts)이며, 운동 데이터는 기존 페이지 편집기가 작성합니다. Service Worker는 DB 버전 호환만 확인합니다. [현재 worker](../../src/pwa/worker.js) · [진행 운동의 로컬 보호](#12-진행-운동의-로컬-보호-및-복원)

- Service Worker의 역할을 명확하게 유지합니다.
- 캐싱 대상과 제외 대상을 구분합니다.
- 정적 리소스와 사용자 데이터를 동일하게 취급하지 않습니다.
- 인증이 필요한 API 응답을 무분별하게 캐싱하지 않습니다.
- 저장되지 않은 운동 기록을 보호합니다.
- 캐시 갱신과 데이터 저장을 별개로 관리합니다.

### 11.4 캐싱 전략

캐싱 대상별 특성을 고려합니다.

| Resource | 기본 방향 |
|:---|:---|
| HTML / JS / CSS | 버전 기반 정적 캐싱 |
| App Icons | 정적 캐싱 |
| Public Assets | 적절한 캐싱 정책 |
| Authentication / Workout API, 외부 MP4 | Service Worker의 정적 셸 캐시에서 제외 |
| Offline Workout Draft | IndexedDB 기반 별도 관리 |

정적 파일 준비와 진행 운동 보호는 자동으로 처리합니다. 로컬 운동 복원은 [12절](#12-진행-운동의-로컬-보호-및-복원)의 접근 및 저장 조건을 따릅니다. [오프라인 지원 범위](../product/Overload_UI_Decision_Log_v0.9.md#10472-오프라인-지원-범위)

### 11.5 PWA 업데이트

**현재 구현.** 새 Service Worker는 정적 파일의 해시 검증을 끝낸 뒤 대기합니다. 운동·저장·다른 창 확인이 통과하면 검증된 Worker를 자동으로 활성화합니다. 각 참여 창은 실제 제어 Worker의 릴리스 ID·버전과 활성화 완료를 확인한 뒤 앱을 다시 불러옵니다. 단일 창의 일반 활성화는 완료 마커를 남긴 뒤 이전 Overload 정적 캐시를 정리합니다. 협력 적용의 이전 캐시는 문서가 서로 다른 시점에 재실행되는 동안 유지합니다. [Worker](../../src/pwa/worker.js)

**Frontend 연동.** 시작·복귀·설정 조회와 사용 중인 앞쪽 문서의 60초 주기에서 공개 서버 정책을 확인합니다. 설정에서 선택 업데이트 상태를 확인할 수 있으며, 최소 지원 버전 미달 시 필수 업데이트 화면을 표시합니다. 설치 도움말은 앱 관리에서 제공합니다. [버전 상태](../../src/pwa/registration.ts) · [앱 관리](../../src/pwa/PwaStatus.tsx)

**배포 버전.** `package.json`의 SemVer를 실행 번들, HTML 메타, 서비스 워커, 공개 `/release.json`에 반영합니다. 새 문서의 실행 버전과 해시 자산이 확인된 배포와 일치한 뒤에만 최신으로 표시합니다. 서버의 최신 버전·최소 지원 버전은 실행 설정에서 변경합니다. [빌드](../../scripts/pwa-build.ts) · [배포와 검수](pwa-updates.md)

**다중 창 적용.** Worker에서 같은 저장소 키의 대상 창을 열거하고, 각 창에서 운동·초안·저장 및 편집권을 준비와 적용 직전에 확인합니다. 유효기간 안에 모든 창의 준비와 같은 대상 목록을 확인한 경우에만 전환합니다. 준비된 창은 전환 메시지나 실제 제어권 변경으로 전환을 이어갑니다. 준비가 안 되면 각 창에서 작업을 마친 뒤 자동 재확인을 기다리거나 다시 시도합니다. 최소 지원 버전이 높아진 동안에도 동일한 보호를 적용합니다. [현행 자동 업데이트 결정](../product/Overload_UI_Decision_Log_v0.9.md#automatic-app-update) · [운영 및 검수](pwa-updates.md#선택과-적용)

구체적인 전환 프로토콜을 확정하기 전에 다음을 검증합니다.

- 새로운 운동 시작과 업데이트 적용의 경합, 관련 탭·앱 창의 상태 확인, 제어권 전환 중 중복 활성화·반복 재로드
- 미저장 입력·초안과 미전송 데이터, 고정 Snapshot·FINISH 및 서버 ACK 미확정 요청의 보존
- 신규·기존 앱 파일 혼재 방지, IndexedDB 스키마 호환, 안전한 기존 캐시와 운동 데이터 보존
- 적용 중 오류·네트워크 단절과 재시도, iPhone Safari와 Standalone PWA 각각의 실제 동작

<a id="pwa-auth-final"></a>

#### PWA 관리·인증 Frontend 최종 승인

2026-12-11 이메일 마스크는 서버 계약의 `d•••@g•••.com`을 사용한다. 코드 입력 및 설정의
공개 체험 주소는 [공통 함수](../../src/features/auth/email-display.ts)로 표시하고, 계정·등록 후보는
서버 마스크를 확인해 표시한다. COMMON-UI-PREVIEW는 같은 화면 컴포넌트를 사용한다.
로그인 입력과 수정에는 입력 주소를 표시하며, 요청에는 기존 서버 정규화대로 로컬 부분을 유지한다.
PWA `ede3fc7` 기반 작업 트리에서 인증·오프라인 집중 검사 205건, TypeScript·프로덕션 빌드와
로컬 백업 디렉터리를 제외한 ESLint를 통과했다.

사용자가 2-1·4-1·4-2의 UI, 설치 안내 추가 피드백, 앱 아이콘과 인증 이메일 미리보기를 최종 승인했습니다. 승인된 외관과 조작은 [최종 결정](../product/Overload_UI_Decision_Log_v0.9.md#10476-frontend-ui-최종-승인)을 따릅니다.

- 실제 앱은 네이티브 설치 이벤트, 자동 정적 캐싱과 기존 오프라인 운동 보호, OAuth·OTP와 공개 문서 진입을 사용합니다. 인증 이메일 HTML과 약관 예시 본문은 검수용 산출물입니다. 실제 메일 발송, 법적 본문·동의, 가입 제한은 별도 작업입니다.
- 업데이트 선택 시 진행 운동과 저장 상태를 확인합니다. 기존 계정·세대 범위에서 미확정 START·로컬 쓰기·Snapshot·FINISH·정정 요청을 읽어 확인하며 확인 불가 시 보류합니다. 버튼식 제어권 전환과 자동 재로드는 기존 탭이 따르는 worker와 새 worker 사이의 공통 전환 규약이 필요합니다. 열린 탭의 편집·시작 경합, 스키마와 캐시 전환을 검증할 때까지 현행 `waiting`의 안전 경계를 적용합니다.

**2026-11-29 검증.** 4176의 Chromium 검토 환경에서 320·375·393·430·1280px 화면으로 설치 안내, 버전 행과 업데이트 제한 Toast, 로그인·인증코드 입력 배치를 확인했습니다. iOS 설치 안내와 운동 상태는 검토용 시나리오로 재현했습니다.

격리 Chromium의 두 프로덕션 빌드에서 테스트 OAuth 복귀의 세션 쿠키, 로그아웃, OTP 요청·검증을 확인했습니다. 배포 메타데이터 일치 시 최신 표시, 메타데이터가 없을 때 최신 표시 제거, 새 worker 다운로드 및 열린 두 탭의 표준 대기, 창 종료 후 새 버전 활성화, 오프라인 앱 셸 재실행을 확인했습니다. 브라우저 IndexedDB에 준비한 합성 운동 초안은 버전 전환 후 같은 내용으로 유지됐으며 명시적 동작으로 오프라인 복원됐습니다. API·인증 응답과 버전 메타데이터는 Service Worker 캐시에서 제외됐습니다.

`npm run lint`와 `npm run build`(TypeScript 포함)를 통과했습니다. `node --test --test-concurrency=1 tests/*.test.mjs` 전체 회귀 749건 통과·실패 0건, 인증 UI·오프라인 집중 검사 52건 통과, `git diff --check` 통과를 확인했습니다. 전체 회귀는 기존 새로고침 애니메이션 검사의 간헐 실패 이후 단일 실행으로 완료했습니다. iPhone Safari·Standalone 실기기, 실제 Google OAuth·메일 발송, 실제 Backend 연동 운동 START·동기화·ACK, 버튼식 활성화는 이번에 검증하지 않았습니다.

<a id="front18-refresh-protection"></a>

#### 탭 재조회와 앱 전체 재로드

- 활성 탭 재터치는 각 메인 화면의 읽기를 갱신합니다. 홈·루틴은 기존 운동 카탈로그와 버전이 일치하는 루틴 상세를 재사용합니다. 기록은 Overview와 최근 목록을, 설정은 계정 요약을 다시 읽습니다. 이전 계정·데이터 세대의 응답이나 캐시는 현재 화면에 노출하지 않습니다. [탭 조작](../product/ui-ux.md#공통-하단-내비게이션) · [작업 영역](../../src/features/workout-online/WorkoutWorkspace.tsx) · [기록 조회](../../src/features/statistics/StatisticsPanel.tsx)
- 탭별 재조회 가드를 통과한 요청과 온라인 복귀의 일반 운동 설정 GET은 인증이 유효하고 같은 계정·데이터 세대·설정 버전의 요청이 진행 중일 때 이를 공유합니다. 성공·실패로 완료되면 이후 재조회가 가능합니다. 인증·세대 경계와 운동 설정 PATCH 시작·종료에서는 진행 중인 일반 설정 조회를 취소합니다. PATCH 결과 확인, START·운동 재개 전 확인, 휴식 설정 화면의 별도 확인은 독립된 읽기를 사용합니다. 설정 반영 시 계정·세대와 응답 버전을 검사합니다. [운동 설정 조회](../../src/features/workout-online/controller.ts)
- 설정의 앱 새로고침은 현재 계정·화면과 저장 보호 조건을 확인한 뒤 페이지를 재로드합니다. 인증·이동·편집 보호, 진행 운동, 로컬 START 요청, 계정·세대별 IndexedDB의 미전송 운동과 미확정 기록 쓰기를 확인합니다. 안전을 확인하지 못하면 공통 Toast를 표시합니다. [설정 조작](../product/ui-ux.md#설정-메인) · [앱 진입점](../../src/features/auth/AuthApp.tsx) · [로컬 조회](../../src/features/workout-online/storage.ts)
- 시작 조건이 충족되면 재로드 오버레이를 열고 루트 조작을 잠급니다. 브라우저가 그릴 기회를 얻은 뒤 같은 계정·탐색·데이터 세대와 작업 상태를 확인하고 IndexedDB를 조회합니다. 차단 또는 취소되면 잠금을 풀고 기존 안내를 표시합니다. [화면·인증 검사](../../src/features/auth/AuthApp.tsx) · [작업 영역 검사](../../src/features/workout-online/WorkoutWorkspace.tsx)
- 실제 문서 이탈 시 해당 탭의 `sessionStorage`에 시각 하나를 기록합니다. 새 문서의 헤드에서 표시를 한 번 소비하고 10초 미만의 유효한 시각과 Navigation Timing의 `reload` 유형을 모두 확인합니다. 저장소 사용 실패나 유효하지 않은 표시는 기존 시작 화면으로 처리합니다. 설정 메인으로 돌아오면 인증, 현재 계정의 운동 데이터·로컬 저장소 준비 및 계정 요약 조회의 정상 결과나 오류가 확정될 때 화면을 공개합니다. 홈·로그인·오류 화면은 각 기존 공개 조건을 사용합니다. 설정 앱 새로고침에는 최초 실행의 최소 2초를 적용하지 않습니다. [재로드 처리](../../src/app/settingsReload.ts) · [초기 HTML](../../index.html) · [화면 공개](../../src/app/useStartupReveal.ts)
- 전체 재로드는 기존 로그인과 브라우저 저장소·캐시를 그대로 사용합니다. Service Worker의 새 버전 안내와 설치 흐름은 위 업데이트 정책을 따릅니다. [앱 설치·업데이트 상태](../../src/pwa/PwaStatus.tsx)

### 11.6 iPhone Safari 호환성

다음 항목을 실제 iPhone에서 검증합니다.

- 홈 화면 설치
- Standalone 실행
- 화면 크기 및 Safe Area
- 가상 키보드 동작
- 입력값 유지
- 뒤로 가기 및 화면 전환
- 백그라운드 복귀
- 저장소 접근
- 네트워크 재연결
- Service Worker 업데이트

브라우저 개발자 도구의 모바일 시뮬레이션만으로
실제 iPhone 검증을 대체하지 않습니다.

---

## 12. 진행 운동의 로컬 보호 및 복원

현행 제품 정책은 [오프라인 운동 데이터 보호 정책](../product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection)을 따릅니다. 기존 전송·권한·만료 계약은 [Task 009 v1.0](../../../overload-server/docs/tasks/task-009-redesign-v1.0.md)과 [세션 API](../../../overload-server/docs/api/workout-sessions.md)를 확인합니다.
오프라인 재실행은 현재 계정·세대의 진행 운동 자동 복원과 편집권 검증을 적용합니다. 과거 종료 후 선택 복구는 폐기됐습니다.

완료·취소·계획·승인 의도 변경은 확정 snapshot의 localRevision을 증가시킵니다. 입력 초안·작업 중량 선택·준비/시작 앵커·타이머 시작/정지/확인·종목별 휴식 조절·종목 탐색·시간 체크포인트만 바뀌면 로컬 editVersion만 증가시키고 타이머 tick은 저장하지 않습니다. 완료 사실·해당 휴식·다음 종목의 준비 및 자동 이동·revision·미전송 메타는 한 트랜잭션으로 저장합니다. 명시 로그아웃/계정 설정 전에는 대기 초안 저장을 기다리며 실패하면 화면을 유지합니다. 이미 열린 운동의 인증 만료는 메모리에서만 같은 계정의 로컬 입력을 허용하고, 재인증 시 세대·현재 세션을 다시 확인합니다. Web Locks 미지원·다른 탭 보유 시 쓰기 우회는 없습니다.

오프라인 재실행에서는 마지막으로 확인한 계정·데이터 세대에 속한 유효한 진행 운동을 자동 복원합니다. 명시 로그아웃 뒤에는 재인증 전 로컬 운동을 표시하거나 편집하지 않으며, 서버 인증 미확인 동안 전송하지 않습니다. 로컬 잠금을 실제 인증이나 암호화로 표현하지 않습니다.

### 12.1 범위와 로컬 저장

- `overload.workout.v1`은 유지 중인 **DB 이름**, IndexedDB의 물리 버전은 **5**, 진행 운동의 `LocalWorkout.schemaVersion`은 **2**입니다. `meta`는 접근 허가를, `startAttempts`는 고정 START, `sessionCopies`는 서버 확인용 사본, `localWorkouts`는 로컬 운동 원본을 저장합니다. 미확정 온라인 정정·삭제 등의 고정 요청은 `meta`의 `closedWrite` 키에 둡니다. [스토어 정의](../../src/features/workout-online/storage.ts) · [문서 타입·검증](../../src/features/workout-local/types.ts) · [검증기](../../src/features/workout-local/validation.ts)
- `LocalWorkout`은 계정·세대·세션·편집 기기·epoch, 서버 확정 사본과 revision, 진행 스냅샷, 세트·유산소 초안, 종목별 `rests`, 저장 상태와 고정 FINISH 의도를 담습니다. 현재 스키마보다 오래된 DB는 upgrade 트랜잭션에서 현행 저장소를 구성합니다. 현행 스키마 재열기와 선택 업데이트는 진행 운동을 유지합니다. 이미 있는 운동 원본의 검증이 실패하면 보존하고 운동 열기를 보류합니다. 서버 인증·세대·편집권이 확인되고 해당 키의 원본이 없으면 서버 확정 상태에서 진행 사본을 만듭니다.
- 브라우저 재실행은 같은 출처의 IndexedDB에 기록된 허가와 localStorage의 fence, nonce·계정·세대·편집권을 함께 확인합니다. 접근 차단은 계정 변경·명시적 로그아웃·유효한 서버 거부를 처리하며, 검증된 진행 운동의 로컬 원본을 일반 탐색이나 계정 데이터로 노출하지 않습니다. Service Worker는 허용된 오프라인 진입의 셸을 제공하고 인증 API와 서버 응답은 담당하지 않습니다. [오프라인 접근 허가](../../src/features/workout-local/offline-access.ts) · [Service Worker](../../src/pwa/worker.js)
- V49의 조합별 메모는 별도 `overload.combination-memos.v1` 물리 버전 1에 저장합니다. 계정·세대·조합별 메모와 writer revision을 보호한 뒤 재연결 시 계정 범위에서 동기화합니다. [메모 로컬 문서](../../src/features/workout-online/combination-memo-storage.ts) · [메모 HTTP](../../../overload-server/docs/api/workout-online-write.md#getput-apiv1exercise-combination-memosexerciseid)

### 12.2 전송 및 중복 방지

- 세트/유산소 완료·명시 종료·재연결 때 최종 확정된 전체 스냅샷을 보냅니다. 초안은 공식 완료 실적으로 전송하지 않습니다.
- 입력 중 편집·화면 이동·타이머 tick의 서버 호출, 주기적 heartbeat, 범용 명령 큐/Outbox·변경 feed는 도입하지 않습니다.
- 한 epoch에서 요청은 한 번에 하나만 전송하고, 전송 중 생긴 변경은 최신 상태 하나로 모읍니다.
- sessionId + writerEpoch + revision으로 순서를 구분합니다. 실패한 요청의 epoch/revision/내용을 바꿔 재시도하지 않습니다.
- ACK는 서버 확정 revision만 갱신하며 더 최신인 로컬 입력을 과거 스냅샷으로 덮지 않습니다.
- version 2 문서의 `pendingSnapshot`에 고정 요청·JSON·신규 수행 ID를 저장하고 트랜잭션 완료 뒤 전송합니다. 모호한 실패는 상세 조회 후 동일 본문을 한 번 재전송하며, 다시 실패하면 보이는 온라인 화면에서 미전송분에 한해 2·5·10·30초 뒤 각 한 차례 확인합니다. Retry-After를 우선합니다. 예약 중 편집은 합치고 소진 후 새 확정 입력·재연결·화면 복귀·인증 복구·복원·종료·직접 확인 시 다시 시도합니다. 명확한 거절은 자동 반복하지 않습니다. 낮은 조회 revision으로 전달 실패를 추정하지 않습니다. 이미 저장한 ACK 이후 상세 조회가 일시적으로 실패해도 최신 확정 변경은 전송할 수 있습니다.
- 승인 해결은 고정 pendingResolution을 먼저 저장합니다. 서버 승인 사실로 응답 유실을 확인하고, 같은 종목의 추가 승인 의도는 해결 확인까지 차단합니다. 오늘만 중량 변경·실제 수행 입력은 계속할 수 있습니다. 과거 서버 수행 문맥은 수정하지 않습니다.
- finish는 최종 스냅샷과 사용자 종료 시각을 한 요청에 담습니다. 서버 응답 전에는 서버 종료 성공으로 표시하지 않습니다.
- 연결이 복구되면 서버 상태와 편집 권한을 확인합니다. 동일한 권한의 ACTIVE 운동에 보존된 종료 의도는 정상 FINISH 흐름으로 자동 처리합니다. 종료가 확인된 운동에는 이전 FINISH나 스냅샷을 다시 보내지 않습니다. 서버가 FINISH를 거절하고 같은 revision의 ACTIVE임이 확인되면 고정한 종료를 풀어 다시 편집할 수 있게 합니다.
- FINISH ACK 또는 matchesFinish로 동일 종료가 확인되면 활성 원본·고정 요청·서버 사본과 오프라인 허가를 정리합니다. 늦은 응답을 막기 위한 버전·편집권 기준은 유지합니다. 다른 종료·자동 종료·편집권 상실로 미확인 수행이나 종료 의도가 남으면 WorkoutStore.retireLocal이 같은 거래에서 meta의 workoutConflict + 계정·세대·세션·기기·epoch 키로 원본과 사유를 분리합니다. 재개와 자동 송신 대상에서 제외합니다. 현재 계정·세대의 홈에서 건수를 안내하고 내용을 확인한 뒤 한 건씩 지울 수 있으며 공개 DEMO에는 표시하지 않습니다. 명시적 삭제가 확인되면 해당 사본도 제거합니다.
- AuthController.prepareWrite가 소유자 재확인 전후 동일한 요청별 CSRF 준비값을 전달합니다. clearCsrf 이후 준비값과 늦은 응답은 무효입니다. workout.sync.failed의 LOCAL·SEND·ACK_UNKNOWN·READBACK·EDITOR_CHANGED·AUTO_CLOSED와 recovered의 REPLAY·READBACK을 기존 허용 목록에서 사용합니다. 요청 준비 단계 차단은 운동 HTTP 상태 없이 SEND로 남기므로 서버 로그와 대조해야 합니다.
- 종료 후 정정·삭제·승인 해결은 expectedVersion 계약이며 결과 미확정인 한 건의 고정 요청과 ACK 수신 여부만 meta store에 보존합니다. 상세·변경 이력으로 확인 또는 검토가 끝나면 해당 요청을 폐기합니다. 응답 유실에 따른 자동 재전송이나 버전 올리기는 없습니다. 사용자 재확인은 같은 요청이며 새 변경은 최신 기록을 검토한 명시 선택입니다.
- 종료 후 수행 복구 UI, 요청 경로와 복구 전용 보관은 FRONT에서 제거했습니다. 이전 형식으로 남은 무효 로컬 상태와 복구 요청 메타는 정리 대상이며 재전송하지 않습니다. 이미 확정된 수행과 기록 정정·삭제, 공식 평가 및 변경 이력의 조회 계약은 유지합니다.

### 12.3 편집 권한과 자동 종료

- 한 사용자당 진행 운동 하나이며 한 기기만 편집합니다. 편집 권한 가져오기는 사용자의 최종 승인이고 이전 기기의 응답을 요구하지 않습니다.
- 새 epoch는 서버 최신 확정 상태와 revision 0을 기준으로 시작합니다. 이전 권한의 로컬 상태는 이전·병합·재사용하지 않습니다. 같은 기기가 권한을 다시 얻어도 서버 확정 상태에서 시작합니다.
- 서버가 권한 상실이나 FINISHED·AUTO_CLOSED를 확정하면 활성 편집을 중단하고 미확인 원본을 분리합니다. 네트워크 오류·타임아웃·일시적 서버 오류 동안에는 보호를 유지합니다.
- 일반·내부 개발 계정 24시간, 공개 DEMO 편집 로그인의 최초 로그인 2시간 만료와 기존 경합 보호는 세션 API를 따릅니다. AUTO_CLOSED에는 마지막 서버 확정 수행을 보존합니다. 이 기기에서 편집하던 운동의 AUTO_CLOSED를 확인하면 홈으로 돌아가며 마감 이유를 Toast로 안내합니다.
- 타이머는 기준 시각/누적 시간으로 복원하고 매초 저장·송신하지 않습니다.

<a id="workout-handoff-front-status"></a>

### 12.4 운동 세션 기기 인계 FRONT 현황 — 2026-11-29

- [최종 승인된 화면](../product/ui-ux.md#workout-session-handoff)은 홈의 명시적 이어가기와 서버가 확인한 다른 기기의 ACTIVE 상태를 함께 요구합니다. 열린 인계 화면은 보이는 동안 온라인에서 15초 간격 및 화면 복귀·재연결 시 기존 상세 API를 조회합니다. 조회로 확인한 종료는 홈으로 처리합니다. 이 조회는 편집 기기의 실시간 접속 상태나 새 저장·만료 갱신을 의미하지 않습니다.
- 인계는 기존 takeover API와 `writerEpoch`를 사용합니다. 요청을 IndexedDB에 고정한 뒤 전송합니다. POST 응답 유실·타임아웃 시 인증 계정과 연결이 유효하면 같은 세션의 상세를 조회합니다. 현재 기기의 새 편집권과 ACTIVE 상태가 확인되면 서버 확정 상태를 적용해 운동을 이어갑니다. 결과 미확정 시 공통 모달의 `다시 시도`로 같은 고정 요청을 보냅니다. [세션 API](../../../overload-server/docs/api/workout-sessions.md)
- 인증·계정·데이터 세대·세션·기기·epoch와 세션 버전을 대조합니다. 계정 전환·실제 연결 단절 시 편집권 부여를 차단하고, 이미 확인한 세션보다 오래된 응답은 폐기합니다. 같은 인계 요청의 중복 적용은 서버의 epoch 확인과 클라이언트 편집 잠금으로 차단합니다. [통합 후 회귀 검증](#front-integration-closeout)
- 현재 서버에서 확인한 편집 기준과 분리할 미확인 원본을 IndexedDB의 같은 트랜잭션으로 정리합니다. 기존 서버 스냅샷은 권한 검사와 유효 운동의 복원 기준으로 사용합니다. 1-3 복구 대상 목록, 종료 후 재전송과 이전 권한의 로컬 수행을 새 epoch로 옮기는 경로는 제거했습니다. 과거에 서버에 확정된 복구 수행과 변경 이력은 기록에서 읽습니다.
- 4175 격리 검수에서 실제 START·인계와 재실행 복원, 다른 기기의 종료 확인 후 홈 복귀를 두 브라우저로 확인했습니다. 자동 종료 응답과 요청 유실은 격리 회귀에서 확인했습니다. 당시 Chrome IndexedDB에서 A → B → A와 AUTO_CLOSED 뒤 활성 사본 정리·재실행 복원·두 탭 편집 잠금을 확인했습니다. 실제 24시간 경과와 설치형 PWA 실기기 통합 검증은 별도 범위입니다.
- CD-02에서 BACKEND의 V15 종료 후 누락 수행 복구 경로를 제거했습니다. 이미 확정된 수행과 감사 이력, 봉인 평가 및 정상 오프라인 동기화는 보존합니다. [현행 서버 계약](../../../overload-server/docs/api/workout-sessions.md#누락-완료-수행-복구)

---

## 13. 보안 및 인증

### 13.1 기본 원칙

프론트엔드는 보안의 최종 검증 주체가 아닙니다.

서버가 사용자 인증과 데이터 접근 권한을 검증해야 합니다.

프론트엔드에서는 다음을 준수합니다.

- 인증 상태를 명확하게 관리합니다.
- 클라이언트의 사용자 ID를 권한 검증 근거로 사용하지 않습니다.
- 로그인 상태와 API 인증 성공 여부를 혼동하지 않습니다.
- 다른 사용자의 데이터가 화면에 표시되지 않도록 합니다.
- 로그아웃 및 계정 전환 시 사용자별 메모리 캐시를 정리합니다.
- 로컬 데이터는 별도의 보존 및 삭제 정책에 따라 처리합니다.

### 13.2 인증 정보 저장

인증 방향은 최종 설계 3절의 쿠키 세션 방식이다. Task 007-1D-1에서 EMAIL OTP·Google 로그인·서버 세션 복원·로그아웃을 연동했다. 구현·로컬 포트·검증 범위는 [인증 연동](authentication.md)을 따른다. 실제 서비스 브라우저 LIVE와 설치형 PWA 검증은 별도로 구분한다.

- 애플리케이션 JWT·Access/Refresh Token 저장 흐름을 별도로 도입하지 않습니다.
- 운영 Cookie 인증의 보안 속성을 최종 설계에 맞게 적용합니다.
- 인증 비밀 정보를 코드에 하드코딩하지 않습니다.
- 로그에 토큰이나 비밀번호를 출력하지 않습니다.
- 브라우저에 노출되는 환경변수를 비밀 저장소로 취급하지 않습니다.
- 인증 실패 시 안전하게 복구하도록 설계합니다.

Cookie 기반 인증에서는
HttpOnly, Secure, SameSite 및 CSRF 정책을 함께 고려합니다.

### 13.3 XSS 및 외부 입력

- 사용자 입력은 신뢰하지 않습니다.
- 사용자 입력을 임의로 HTML에 삽입하지 않습니다.
- `dangerouslySetInnerHTML` 사용을 지양합니다.
- 외부 URL과 사용자 제공 콘텐츠를 검증합니다.
- 오류 메시지를 HTML로 직접 렌더링하지 않습니다.
- 필요한 경우 신뢰할 수 있는 Sanitization 도구를 사용합니다.

### 13.4 환경변수

Vite 환경변수는 다음 원칙을 따릅니다.

- 공개 가능한 설정만 `VITE_` 환경변수에 저장합니다.
- 비밀번호 및 API 비밀키를 포함하지 않습니다.
- 로컬 환경 파일은 Git 관리에서 제외합니다.
- 환경별 API 주소를 분리합니다.
- 설정이 누락되었을 때 명확한 오류를 제공하도록 합니다.

---

## 14. 날짜, 시간 및 운동 데이터

### 14.1 날짜와 시각

운동 날짜와 실제 발생 시각을 구분합니다.

- 운동 날짜는 사용자 시간대 기준으로 처리합니다.
- 서버에서 전달한 Timestamp는 시간대 정보를 유지합니다.
- 시간대 변환은 명시적으로 처리합니다.
- 날짜만 의미하는 값을 불필요하게 Timestamp로 변환하지 않습니다.
- 서버와 클라이언트 간 날짜 표현을 일관되게 관리합니다.
- 날짜 문자열의 암묵적인 파싱으로 발생하는 시간대 오류를 주의합니다.

### 14.2 운동 중량

- 화면 기본 단위는 kg입니다.
- 소수점 입력을 지원할 수 있도록 설계합니다.
- 중량과 반복 횟수의 데이터 타입을 명확하게 구분합니다.
- 데이터 직렬화 시 정밀도 손실을 검토합니다.
- 0kg 기록을 무조건 유효하지 않다고 판단하지 않습니다.
- 세트 유형 및 운동 방식에 따라 검증 규칙을 적용합니다.

### 14.3 운동 통계

운동 통계에는 다음 데이터가 포함될 수 있습니다.

- 운동 빈도
- 운동 볼륨
- 운동 중량 변화
- 개인 최고 기록(PR)
- 종목별 운동 이력

원칙:

- 서버에서 계산한 공식 통계를 우선합니다.
- 프론트엔드는 표시 및 시각화에 집중합니다.
- 임의의 계산식으로 백엔드 통계와 다른 값을 생성하지 않습니다.
- 데이터가 부족할 경우 해당 상태를 명확히 표시합니다.
- 추정 데이터는 실제 기록과 구분합니다.

현재 실제 계정 화면은 [통계 overview·성장·기간 계약](../../../overload-server/docs/api/statistics.md#현재-frontend-연결과-기간시간-표시)을 따릅니다. 통계·일정은 기존 AuthController/AuthApi의 온라인 전용 transport를 통과하며 IndexedDB/SW에 응답을 캐싱하지 않습니다. 운동 현황은 공통 기간을 쓰며 주간 근육 통계는 독립적인 주간 기간을 사용합니다. WORK E에서 이번 주를 기본으로 이전/다음·달력을 지원합니다. 유산소 실제/계획 시간은 같은 선택 기간의 응답에서 표시합니다. 표시용 합산을 완료 판정·새 달성률이나 Backend 집계 정책으로 바꾸지 않습니다.

#### 근육별 독립 집계와 선택 프리셋 계획 — 2026-11-13

**2026-11-16 현행 구분:** 선택 프리셋의 반복 월~일과 전면/후면·PPL·세부 근육 계획 기여, 이번 주 실제 근육 기여와 완전한 일정 근거의 계획 기여는 구현됐다. 부위 계획은 미확인이며 실제 전면/후면·PPL·검수 부위의 독립 집계·전체 근육/권장 범위는 미완성이다. 상세는 [현행 통계 연결](../../../overload-server/docs/api/statistics.md#1차-frontend-연결과-계산의-실제-범위--2026-11-16)을 따른다. 아래 2026-11-13 지침의 일괄 ‘미구현’은 당시 기록으로 읽는다.

**정책·UI 설계 기준.** [ST-24~31·4.3절](../../../overload-server/docs/product/Overload_Statistics_and_Tracking_Design_Specification_v1.4.md#4-근육별-세트-집계), [현재 HTTP·후속 경계](../../../overload-server/docs/api/statistics.md#분류별-독립-집계와-선택-프리셋-계획--2026-11-13), [기록 탭 최신 UI](../product/Overload_UI_Decision_Log_v0.9.md#1024--기록-탭-최종-개편--2026-11-14)을 따른다.

- 현재 [StatisticsPanel.tsx](../../src/features/statistics/StatisticsPanel.tsx)의 `WeightChart`·`StatisticsView`는 실제 `contributionSets`와 정수 `weights.completedSets`를 기여/실제 참여로 구분하고 `groupActuals`를 표시한다. `weights.plannedSets`는 현재 가중하지 않은 계획 참여다. 이 구현은 계획 기여·네 수준 전체·선택 프리셋 현재 계획 분석까지 지원하지 않는다.
- 전면/후면·PPL·부위는 검수된 운동 분류와 원본 세트에서 각자 계산한 서버 결과를 사용한다. 프론트에서 세부 근육 기여나 `groups` 역할 행을 더해 상위 분류·전체 세트를 만들지 않는다. 세부 근육 기여는 계획/실제 각각 PRIMARY 1.0 / SECONDARY 0.5이며 참여 정수·기여 소수·반복/볼륨의 의미와 정확한 십진 표현을 유지한다.
- 기존 주간 프리셋 조회·선택과 루틴 배정을 재사용한다. 선택한 활성/비활성 프리셋의 월~일 현재 계획 분석을 과거 날짜 Overview·실제 완료량·디로딩 임시 계획으로 대체하지 않는다. 새 조회의 경로·DTO·상태 표현은 후속 계약으로 연결하며 아직 없는 응답 필드를 가정하지 않는다. 분류 없음/확인 필요를 0 또는 임의 분류로 바꾸지 않는다.
- 최신 표시명은 주간 근육 계획/주간 근육 통계다. 계획은 선택 프리셋의 현재 반복 월~일, 통계는 선택 주 월~일 실제/당시 계획이다. `f2a6768`의 이번 주 읽기 전용 행은 WORK E에서 독립적인 주간 조회 카드로 갱신했다. 화면 식별자 변경을 강제하지 않는다.
- 운동 현황 상단 period 상태 하나를 요약·추이·달성·하단 유산소 카드에 공유한다. 기존 운동 검색 컴포넌트를 전체/운동별/분류별/근육별 후보 목록에 재사용하고 선택 항목 통계를 별도로 조회한다. 현재 Overview에는 선택 항목 날짜별 시계열이 없으므로 기간 전체 합계 필터를 날짜별 추이로 가장하지 않는다.
- 홈과 기록의 날짜 기호는 같은 근거·같은 순수 판정 함수를 사용한다. 10.24.4절의 정확히 50%·min(2, 원계획 세트)·유산소 시간/거리 AND·혼합 조건을 적용하고 근거 부족/미래/검사 대기를 중립으로 유지한다. 공식 effectiveDay/G4나 기존 status enum을 UI △로 덮지 않는다.
- 기록 메인 최근 7일과 이번 주를 분리한다. 월간 이력의 선택 월·달력과 루틴별/운동별 전체 기간 검색 상태를 분리하고 해제 시 월을 복원한다. 현재 closed cursor·기간/이름 필터·종료 정렬·카드 요약의 부족은 서버 계약 검토로 연결한다. 원계획·장비·승인 문맥과 서버 확정 수행의 정정·변경 이력을 보존한다.
- 얇은 주차 구분선은 필터 후 기록 있는 주의 첫 카드에만 표시한다. 월~일 경계·월/연 경계·동일 날짜 복수 세션과 페이지 경계의 주차 헤더 중복을 확인한다. HTML 전용 v10SearchUi/v10SearchRows를 React 코드로 존재한다고 가정하지 말고 기존 React 검색 패턴을 재사용한다. 합성 날짜·계수·권장값을 실제 계약으로 승격하지 않는다.

**변경 기록:** 2026-11-13 근육 집계 후속 정책과 현재 PWA의 차이를 문서에 반영했다. HTML·컴포넌트·API 구현·테스트 실행은 수행하지 않았다.

### 14.4 그래프

- 현행 package.json·lockfile에는 Recharts 3.10.1과 React 19.3.1에 대응하는 react-is 19.3.1이 설치돼 있으며 RecordChart.tsx가 사용합니다. 수치 변환은 렌더링에만 적용하고 정확한 십진 원본·승인 사건을 보존합니다.
- 기존 통계 데이터 처리와 승인 중량 계산·연결 규칙을 보존합니다. 날짜·단위·결측값·승인 사건의 연결 구간을 만드는 변환 로직을 렌더러와 분리합니다.
- 차트를 터치하면 날짜·정확한 값·단위를 확인할 수 있게 하고, 동일한 수치를 접근 가능한 텍스트로 제공합니다.
- 데이터 양과 차트 사용 빈도를 보고 지연 로딩 여부를 결정합니다. 스파이크에서 Recharts 선택 시 내려받는 청크는 약 109.3 kB(gzip)였습니다.

- 운동 기록 변화를 이해하기 쉽게 시각화합니다.
- X축 및 Y축의 의미와 단위를 표시합니다.
- 데이터가 없는 구간을 임의로 채우지 않습니다.
- 실제 측정값과 계산값을 구분합니다.
- 모바일 화면에서도 가독성을 유지합니다.
- 그래프 외에도 핵심 수치를 텍스트로 제공합니다.

---

## 15. 성능 및 사용자 경험

### 15.1 성능 목표

초기에는 체감 성능과 안정성을 우선합니다.

- 초기 화면 로딩 시간을 최소화합니다.
- 불필요한 API 요청을 줄입니다.
- 반복적으로 사용하는 정적 리소스는 적절히 캐싱합니다.
- 큰 화면 및 차트는 필요에 따라 지연 로딩합니다.
- 긴 목록은 성능 측정 후 최적화합니다.
- 애니메이션보다 입력 응답성을 우선합니다. 애니메이션 라이브러리 도입은 미정입니다. CSS transition을 적용할 수 있는 구조를 유지하고 필요하면 Motion 같은 전문 라이브러리를 검토합니다. iOS의 동작 줄이기 설정과 `prefers-reduced-motion`을 고려합니다.

### 15.2 입력 응답성

운동 중 사용자가 빠르게 기록할 수 있어야 합니다.

- 중량 및 반복 횟수 입력 시 지연을 최소화합니다.
- API 응답을 기다리는 동안 필요한 입력 상태를 유지합니다.
- 저장 동작의 진행 상태를 표시합니다.
- 불필요하게 전체 화면을 재렌더링하지 않습니다.
- 네트워크 연결이 불안정할 때 사용자가 상황을 이해할 수 있어야 합니다.

### 15.3 사용자 피드백

다음 상황에 적절한 피드백을 제공합니다.

- 운동 저장 성공
- 운동 저장 실패
- 오프라인 상태
- 동기화 대기
- 동기화 충돌
- 데이터 없음
- 앱 업데이트 가능
- 로그인 만료

오류 메시지는 사용자가 취할 수 있는
다음 행동을 알 수 있도록 작성합니다.

---

## 16. 테스트 규칙

### 16.1 기본 원칙

- 공통 테스트 기준은 `AGENTS.md` 13절을 따르며, 현재 확정된 제품 동작을 검증합니다.
- 정상 동작하는 테스트와 fixture를 우선 재사용합니다. 일정·기록·통계·성장처럼 여러 날짜가 필요한 실제 앱 검증에서는 [정식 기준 이력의 격리 재생](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-09-b-기준-운동-이력-생성-및-격리-적용)을 활용합니다.
- 기존 자산이 다루지 않는 신규 동작·경계값·중요 보호 조건과 재발 방지에 필요한 최소 검사를 추가합니다. 단일 화면·단위 입력 검사는 필요한 작은 표본을 사용합니다.
- 출시 전에는 폐기된 API·내부 인터페이스·개발 자료만을 위한 호환 분기를 추가하지 않습니다. 현재 지원되는 입력 초안·세대·저장 및 인증 보호는 공통 개발 규칙을 적용합니다. [V1 호환성과 보호](../../AGENTS.md#42-v1-출시-전-설계와-호환성)
- 사용자 행동을 중심으로 검증합니다.
- 구현 세부사항에 과도하게 의존하는 테스트를 피합니다.
- 네트워크 및 저장소 의존성은 적절하게 제어합니다.
- 모든 테스트는 반복 실행 가능하도록 작성합니다.

### 16.2 Unit Test

주요 테스트 대상:

- 운동 입력 검증
- 중량 및 반복 횟수 정규화
- 날짜 및 시간 처리
- API 데이터 변환
- 동기화 상태 전이
- 공통 유틸리티 함수

가능한 경우 React 렌더링 없이 검증합니다.

### 16.3 Component Test

현재 기존 TypeScript 컴파일러와 React 서버 렌더링을 사용하는 테스트를 유지합니다.
React Testing Library는 미도입이며, 채택하는 경우 사용자 관점의 상호작용 테스트에 활용합니다.
서버 렌더링 테스트를 실제 DOM 상호작용·브라우저 E2E 검증 완료로 간주하지 않습니다.

검증 대상:

- 입력값 변경
- 세트 추가 및 삭제
- 버튼 활성화 상태
- 오류 메시지 표시
- 로딩 상태
- 빈 데이터 상태
- 접근 가능한 UI

### 16.4 API Mock

API 연동 테스트 시 실제 서버에 대한
불필요한 의존을 줄입니다.

MSW 등의 도구 도입을 검토할 수 있습니다.

테스트 상황 예시:

- 정상 응답
- 잘못된 응답 데이터
- 400 입력 오류
- 401 인증 오류
- 403 권한 오류
- 409 충돌 오류
- 500 서버 오류
- 네트워크 단절
- 요청 지연

Mock 응답 구조는 실제 백엔드 API 계약을 따라야 합니다. 화면 검토용 Mock과 실제 API 통합 검증은 [18.1절](#181-기본-ui-개발-절차)의 단계별 기준을 적용합니다.

### 16.5 E2E Test

주요 사용자 흐름을 검증합니다.

대표적인 시나리오:

```text
Open Application
       |
       v
Start Workout
       |
       v
Select Exercise
       |
       v
Enter Weight / Reps
       |
       v
Add Workout Set
       |
       v
Save Workout
       |
       v
View Workout History
```

추가 검증 대상:

- 로그인
- 루틴 조회 및 사용
- 운동 기록 수정
- 오류 복구
- 네트워크 재연결

현행 격리 E2E 실행기는 `tests/fixtures/verify-v22-pwa.mjs`의 `sync`, `boundaries`, `finish`, `cardio`입니다. V22는 디렉터리·진입점 이름이고 현재 DB 조건은 V1~V67입니다. 가변 휴식은 `tests/fixtures/verify-l02-rest.mjs`, 계정과 두 기기의 정보·인계는 `tests/fixtures/verify-m02-account-devices.mjs`에서 검증합니다. 실제 사용자 검수와는 별도의 격리 실행입니다. [재현 명령과 통과 이력](../../../overload-server/docs/engineering/test-environment.md#v62-자동-테스트와-일회용-브라우저-fixture)

### 16.6 PWA Test

PWA 기능을 구현한 경우 다음을 검증합니다.

- Manifest 유효성
- Service Worker 등록
- 정적 리소스 캐싱
- 오프라인 화면 동작
- 업데이트 동작
- 작성 중인 기록 보존
- 로컬 저장 실패 처리
- 네트워크 재연결 후 동기화

### 16.7 실제 iPhone 테스트

실제 iPhone에서 다음 시나리오를 검증합니다.

1. Safari에서 서비스 접속
2. 홈 화면에 추가
3. Standalone 모드 실행
4. 운동 기록 입력
5. 화면 잠금 후 복귀
6. 앱 전환 후 복귀
7. 네트워크 연결 해제
8. 저장 및 오류 처리 확인
9. 네트워크 재연결
10. 기록 유지 및 동기화 확인

구현되지 않은 오프라인 기능은
테스트 완료로 표시하지 않습니다.

---

## 17. 빌드 및 로컬 검증

### 17.1 기본 명령

프로젝트에 설정된 npm Script를 사용합니다.

```bash
npm install
npm run dev
npm run build
npm run preview
```

### 17.2 검증 명령

개발 중에는 변경 기능을 집중 검증합니다. PATCH 검수본은 FAST 전체와 영향받는 무거운 검사를 실행하고, 주요 변경과 WORK 마감은 공통 UI·캐시·도메인 간 의존성까지 검증 범위를 넓힙니다. V1 출시 후보 및 최종 출시의 LEVEL 4에서 `npm test` 전체 회귀와 실환경·지원 실기기 검증을 수행합니다. IndexedDB·운동 기록 보호·인증·Service Worker 계약 변경은 관련 검증을 즉시 수행하고 필요하면 전체 회귀로 승격합니다. DEFERRED 항목은 출시 전 전체 검증 대상으로 추적합니다. [AGENTS 13절](../../AGENTS.md#13-testing-and-verification)

| 명령 | 목적 및 실행 범위 |
|---|---|
| `npm run test:fast` | 모든 FAST 파일. Node 단위·파싱·SSR·가벼운 fixture. Chromium/Vite E2E 및 오디오 실시간 검사 제외 |
| `node --test tests/<file>.test.mjs` | 관련 파일의 단위·SSR·실제 브라우저 |
| `node --test --test-name-pattern='<test name>' tests/<file>.test.mjs` | 함수 이름이 아니라 테스트의 등록된 표시 이름으로 선택 |
| `npm run test:browser` | Chromium 파일 전체. 계정·Preview·워크아웃·Service Worker 포함 |
| `npm run test:heavy` | Chromium과 실시간 오디오 회귀. `-- --list`로 파일 범위 확인 |
| `npm test` | V1 출시 전 또는 승격으로 전체 회귀가 필요한 경우. `tests/*.test.mjs` 전체, Node 프로세스 최대 2개. 별도로 FAST나 heavy를 더하면 중복 실행 |
| `npm run lint` · `node node_modules/typescript/bin/tsc -b` | ESLint·TypeScript. 동일 입력을 `npm run build`가 이미 타입 검사했다면 증거 재사용 |
| `Measure-Command { npm run test:fast }` | PowerShell 실제 경과 시간. Node 자체 시간·개별 테스트 누적·빌드 캐시 조건도 별도 기록 |

FAST와 heavy는 전체 glob의 상호 배타적 파일 파티션입니다. 새 파일에 실제 Chrome, 오래 걸리는 실시간 검사, 격리 빌드 또는 업데이트 검사가 들어오면 [`test-scope.mjs`](../../scripts/test-scope.mjs)의 기존 그룹에서 범위를 지정합니다. 중요도와 실행 비용은 별개이며 보안 파싱, 세대, 로컬 보호도 빠른 검사에 포함됩니다.

| 변경 유형 | LEVEL 2에서 함께 선택할 무거운 범위 |
|---|---|
| 문구·CSS·홈 카드 | 영향을 받는 폭·레이아웃만. `common header, states and refresh` 또는 `D-02 Home completion` |
| 공통 모달·입력·검색 | `common dialogs, timing and feedback`, `common search and filters`, `common weight, numeric and timer controls` 및 바뀐 실제 사용처 |
| 루틴 UI·일정 | `routine-ui.test.mjs`의 해당 조작이나 `preset-review.test.mjs`의 루틴·일정 흐름 |
| 기록 그래프·검색·통계 API | `WORK 03 common preview`, 기록·상세/전환 관련 Chromium과 서버 통계 API의 영향이 있으면 [서버 통합](../../../overload-server/docs/engineering/backend.md#141-gradle-wrapper) |
| 디로딩·운동 타이머 | 변경된 화면의 `Deload*` 또는 진행 탭 대상과 `preset-review`의 시계·휴식 검증. 저장·장기 타이머 계약의 영향을 확인 |
| 인증·계정 | 영향을 받는 인증·계정 화면과 서버 계약, 계정/세대 격리의 변경은 승격 검토 |
| 운동 기록 저장 | START/스냅샷/FINISH·인계·동시성·DB·IndexedDB 및 변경 관련 실제 운동, 보존 경계가 달라지면 승격 |
| Service Worker·배포 | `settings-reload.test.mjs`의 `PWA app update`, `PWA applies an optional release`, `PWA recovery entry`와 영향을 받는 다중 창/세대/실제 배포 검사 |
| Migration / 문서 | Migration은 관련 서버 검증 및 양쪽 계약의 영향 확인. 문서는 diff·링크·지침 확인 |

스크롤 집중 예시는 `node --test --test-name-pattern='exercise switch preserves scroll' tests/preset-review.test.mjs`입니다. 이름 선택으로 공통 UI 영역을 단독 실행할 수 있고, 전체 실행에서 공통 제어 영역은 격리 Chrome 하나를 공유합니다. 업데이트 검사는 같은 판본의 정적 fixture 번들만 공유하며 origin·HTTP 서버·Chrome 프로필과 Service Worker/IndexedDB는 사례마다 격리합니다.

### 17.3 TypeScript 검증

- TypeScript 타입 오류가 없는지 확인합니다.
- `any`나 타입 단언으로 오류를 무분별하게 숨기지 않습니다.
- 외부 데이터 구조 변경의 영향을 확인합니다.
- 타입 정의와 실제 API 응답의 일치 여부를 검토합니다.

### 17.4 빌드 검증

- 프로덕션 빌드 성공 여부를 확인합니다.
- 불필요한 번들 크기 증가를 검토합니다.
- 배포 환경과 로컬 환경의 차이를 확인합니다.
- 중요한 라우트가 직접 접근 시에도 정상 동작하는지 확인합니다.
- PWA 관련 변경은 실제 빌드 환경에서 검증합니다.

### 17.5 검증 실패 처리

- 오류 메시지를 확인합니다.
- 변경 코드와 실패의 관련성을 분석합니다.
- 테스트나 타입 검사를 임의로 비활성화하지 않습니다.
- 실패를 숨기지 않습니다.
- 환경 문제로 검증하지 못한 경우 이유를 보고합니다.

---

## 18. AI 에이전트 프론트엔드 작업 절차

AI 에이전트는 프론트엔드 작업 시
다음 순서를 따릅니다.

### 18.1 기본 UI 개발 절차

1. [승인된 HTML 와이어프레임](../product/Overload_UI_Baseline_Wireframe_v0.9.html), [UI/UX 명세와 Decision Log](../product/ui-ux.md), [Visual Theme Spec](../product/Overload_UI_Visual_Theme_Spec_v0.9.md), 관련 개발·검토 환경 문서를 확인합니다. 확정 정책 사이의 충돌과 처리 결과를 기록하고, 제품 결정이 필요한 미확정 사항은 사용자에게 확인합니다.
2. 실제 React UI를 구현합니다. 승인된 정보 구조·화면 이동·문구·상태와 [T01 공통 기반](#87-v09-적용-범위와-구현-상태)을 적용합니다. 로딩·빈 상태·오류·긴 텍스트·접근성에 필요한 보완은 검토 결과에 기록합니다.
3. 기존 검토 환경에서 PC와 같은 사설 Wi-Fi/LAN의 iPhone Safari로 시연합니다. 접속 경로, 와이어프레임 반영 범위, 합성 데이터, 조작, 보완 및 미구현 범위와 검증 결과를 제공합니다.
4. 사용자 피드백을 받습니다.
5. 같은 검토 환경에 수정 사항을 반영합니다.
6. PC와 iPhone에서 다시 검토합니다. 자동화된 모바일 검증과 실기기 결과는 각각 기록합니다.
7. 피드백이 끝날 때까지 4~6단계를 반복합니다.
8. 사용자의 명시적 최종 UI 승인을 받습니다. 실제 API 연동이 필요한 범위에는 아래 연동·검증 절차를 적용합니다.
9. 필요한 검증을 마치고 해당 테스트 환경을 안전하게 종료합니다.
10. 관련 변경과 검증 결과를 최종 확인한 뒤 로컬 Git 커밋을 합니다. 현재 작업에서 별도로 정한 커밋 제한을 따릅니다.

#### 시연 범위

Codex에서는 대상 UI를 기존 전체 페이지와 하단 내비게이션 안에서 시연합니다. 예를 들어 설정의 운동 종목 보기는 전체 설정 메뉴에서 진입하고 그 메뉴로 복귀할 수 있게 구성합니다. 기존 페이지·메뉴·기능을 보존하고, 구현 상태에 맞는 화면과 조작을 제공합니다. 미구현 항목은 미구현 표시 또는 비활성 시안으로 구분합니다. 사용자가 ChatGPT 대화에서 간단한 시안을 요청한 경우 해당 영역만 보여줄 수 있습니다.

Mock은 검토 환경임을 화면에 표시하고 현실적인 합성 데이터로 정상 흐름과 관련 빈 상태·로딩·오류 등을 시연합니다. 실제 인증·쓰기·동기화 경로에 합성 데이터를 섞거나 개인 IndexedDB의 운동 원본으로 저장하지 않습니다.

#### 환경 재사용과 마감

**Windows 전용 PWA 검수.** 사용자 검토가 필요한 PWA 변경은 작업을 보고하기 전에 기존 전용 환경에 최신 빌드를 반영한다. PC는 [localhost:15184](http://localhost:15184/), iPhone Safari는 같은 사설 네트워크의 [192.168.0.3:4176](https://192.168.0.3:4176/)을 사용한다. iPhone은 기존 검수 CA를 신뢰해야 한다. Windows에서는 두 Vite preview가 제공하는 디렉터리(`.local-backups/catalog-review/phase-2-06-b-reviewed/dist-release`)를 실행 상태와 대조하고 새 해시 자산을 복사한 뒤 이전 진입 파일을 백업하고 HTML·서비스 워커를 갱신한다. 두 주소의 HTML·JS·CSS·서비스 워커가 새 `dist`와 일치하고 각각 `/api/v1/health`에서 Spring이 `UP`을 반환하는지 확인한다. UI 전용 변경은 기존 Spring·DB·TLS 릴레이를 재사용하고 검수 환경은 사용자 검토용으로 유지한다. [전용 환경 실행과 복구](../../../overload-server/docs/engineering/local-postgresql.md#phase-2-05-전용-검수-실행)

공통 PWA 검수는 [4175](#review-4175)의 실제 앱과 기존 전용 계정을 사용합니다. 데이터 쓰기 검증은 사전에 범위를 확인하고 격리 실행기를 사용할 수 있습니다. 아래 LAN Mock 설정은 합성 UI를 독립적으로 시연할 때 적용합니다.

- 기존 검토 서버·설정·주소·포트를 우선 사용합니다. 사설 LAN 접속에는 기존 `server.host: true` 또는 해당 검토 모드의 LAN 바인딩을 적용합니다. 공통 게이트웨이의 사설 IPv4는 `--lan`에 지정합니다. 합성 `review:lan`은 별도 실행 경로입니다. 피드백마다 서버·DB·계정을 다시 만들지 않습니다. UI 변경은 같은 환경에 반영하고 필요한 경우 프런트엔드만 재시작합니다.
- 사용자의 최종 UI 승인이 없거나 피드백이 남아 있으면 사용자 검토 환경을 유지하고 중간 커밋을 하지 않습니다. 검증에 사용한 별도 일회용 프로세스는 [AGENTS.md의 정리 규칙](../../AGENTS.md#local-process-cleanup)을 적용합니다. 최종 종료 시 실행 소유권·PID·포트를 확인하고 해당 환경의 안전 종료 경로를 사용합니다. [테스트 환경 안내](../../../overload-server/docs/engineering/test-environment.md#종료와-보존)
- Backend·DB 변경을 포함하면 변경 범위를 먼저 확인합니다. 기존 환경의 Backend 버전, DB 스키마, 실제 Flyway 이력, 데이터·계정 상태와 호환성·보존 여부를 확인합니다. 승인·백업·복구 조건을 충족한 뒤 승인된 변경만 반영하고, 적용 결과와 코드·데이터 일치를 검증한 상태로 PC와 iPhone에서 시연합니다. 보존 DB의 재개·마이그레이션·데이터 변경에는 기존 별도 승인 절차를 적용합니다. UI 전용 작업은 프런트엔드에서 검토합니다. [테스트 환경 안내](../../../overload-server/docs/engineering/test-environment.md)

<a id="review-4173"></a>
<a id="review-4175"></a>

#### 공통 4175 PWA 검수

기본 공유 주소는 PC `http://127.0.0.1:4175/`, 같은 Wi-Fi의 신뢰 CA 기반 LAN HTTPS 4176입니다. 호스트는 검수 직전 확인합니다. 이미 실행 중이면 `npm run review:common -- status`와 `GET /api/v1/health`를 확인해 기존 계정과 데이터를 재사용합니다. 시작은 명시적으로 `start --port 4175 --lan <검수 호스트 사설 IPv4>`를 사용합니다. 실행 옵션·볼륨·안전 종료는 [공통 검수 실행 안내](../../scripts/review/COMMON-REVIEW.md)를 적용합니다. 과거 4173 V37 기록은 [검수 환경 이력](../../../overload-server/docs/engineering/test-environment.md#review-4173-backend)에 남겨 둡니다.

공통 게이트웨이는 프로덕션 셸과 실제 Spring을 제공하며 검수 계정의 합성 메일을 사용합니다. 변경을 허용한 시험에서는 실제 START와 snapshot ACK를 확인하고 만든 시험 데이터만 정리합니다. 새 운동이나 FINISH의 오류·중복 검증은 [격리 실행기](../../../overload-server/docs/engineering/test-environment.md#v62-자동-테스트와-일회용-브라우저-fixture)를 권장합니다. 보안 출처는 Web Locks를, 검수 주소로 구성한 LAN HTTP는 필요한 경우 [IndexedDB 편집 잠금](../../src/features/workout-local/review-lock.ts)을 사용합니다. LAN HTTP 검수와 iPhone 설치형 PWA 검수는 별도입니다. 실행 전 대상 호스트와 상태를 확인합니다. 마지막 문서화된 [공통 4175 V62 전환](../../../overload-server/docs/engineering/test-environment.md#공통-4175)과 과거 [B-05 기록](../../../overload-server/docs/engineering/test-environment.md#b05-common-review)의 시점을 구분합니다.

<a id="review-4174-mac"></a>

#### Mac 4174 PWA 검수

4174는 별도 V37 복원 검수입니다. 공통 4175의 검수 명령과 데이터를 이 실행에 적용하지 않습니다.

FRONT 18 5단계의 Mac 검수에는 기존 4174 게이트웨이와 전용 Spring 환경을 사용했습니다. Mac에서는 `http://127.0.0.1:4174/`, 같은 Wi-Fi의 iPhone에서는 Mac의 현재 사설 IPv4와 4174 포트로 실제 앱에 접근합니다. `/common-ui-preview.html?controls=1`은 같은 게이트웨이의 합성 UI 경로입니다. 기기별 START·저장과 Safari·설치형 PWA 검증은 직접 실행한 결과를 각각 기록합니다. [Mac 4174 검수](#review-4174-mac)

기존 실행을 재사용합니다. UI 빌드 갱신이 필요한 작업에서는 `logs/workout-api-review/validation-current.json`으로 4174 검수 실행을 확인하고, `OVERLOAD_REVIEW_LAN_IP`에 Mac의 현재 사설 IPv4를 지정해 `node scripts/recovered-data-review-server.mjs 4174 build-only`를 사용합니다. 보안 출처는 Web Locks를 쓰며 빌드에 지정한 사설 HTTP 출처에서는 기존 IndexedDB 편집 잠금을 사용합니다. [검수 게이트웨이](../../scripts/recovered-data-review-server.mjs) · [검수용 편집 잠금](../../src/features/workout-local/review-lock.ts)

#### 실제 API 연동과 통합 검증

별도 지시가 없으면 해당 기능의 실제 API 연결은 명시적 UI 승인 뒤 시작합니다. 계약 조사와 UI 구조 설계는 승인 전에 할 수 있습니다. 승인된 기존 격리 환경과 전용 데이터를 우선 사용하고, 식별 가능하고 재실행 가능한 표본을 준비합니다. 브라우저에서 표시·저장·수정·오류·충돌·재조회·새로고침과 인증·세대·IndexedDB·동기화 보호를 검증합니다. 실제 앱 경로에 합성 응답이 유입되는지도 확인합니다. 필요한 연동·통합 검증을 마친 뒤 위의 안전 종료와 로컬 커밋 단계로 진행합니다.

| 상태 | 완료 기준 |
| --- | --- |
| A. UI 구현 완료 | 와이어프레임과 테마에 맞게 구현했고 현실적인 Mock으로 시연할 수 있습니다. |
| B. UI 승인 완료 | 피드백을 반영했고 사용자가 UI를 승인했습니다. |
| C. API 연동 완료 | 격리 서버의 전용 계정 데이터로 실제 API를 조회하고 필요한 작업을 실행했습니다. |
| D. 통합 검증 완료 | 정상·오류·저장·갱신·새로고침·데이터 보호와 관련 회귀를 확인했습니다. |

보고에는 도달한 상태와 남은 상태를 구분합니다. 실기기 및 운영 검증 여부는 각각의 실제 결과로 별도 기록합니다.

### Step 1. Inspect

- 루트 `AGENTS.md` 확인
- `frontend.md` 확인
- `package.json` 및 Lockfile 확인
- 관련 Feature 및 컴포넌트 확인
- 기존 스타일 및 상태 관리 방식 확인
- API 계약 확인
- 테스트 코드 확인
- PWA 및 모바일 영향 범위 확인

### Step 2. Plan

다음 사항을 정리합니다.

- 구현할 기능
- 수정할 파일
- UI 및 상태 관리 방식
- API 변경 필요 여부
- 로컬 저장 및 동기화 영향
- 테스트 방법
- iPhone 호환성 고려사항

### Step 3. Implement

가능한 한 기능별로 구현합니다.

대표적인 작업 흐름:

```text
Feature Requirements
         |
         v
Types / API Contract
         |
         v
Feature Logic / Hooks
         |
         v
React Components
         |
         v
UI States
         |
         v
Tests
```

UI가 있는 기능의 단계 전환은 18.1절을 따릅니다.

기존 구조의 수정·교체는 최신 설계와 `AGENTS.md` 4.3절의 개선 조건에 따라 판단합니다.

### Step 4. Verify

변경 내용에 따라 다음을 확인합니다.

- TypeScript 타입 검사
- Lint 검사
- 관련 Unit Test
- Component Test
- 프로덕션 빌드
- 모바일 UI 동작
- API 계약 일치 여부
- PWA 영향 여부
- 운동 데이터 보존 여부

### Step 5. Review

작업 완료 전 확인합니다.

- 컴포넌트의 책임이 명확한가?
- API 호출이 적절한 계층에 있는가?
- 서버 상태와 클라이언트 상태를 구분했는가?
- 불필요한 전역 상태가 없는가?
- 로딩, 오류, 빈 데이터 상태가 처리되었는가?
- iPhone에서 조작하기 쉬운가?
- 작성 중인 운동 데이터가 유실되지 않는가?
- 오프라인 동작을 잘못 가정하지 않았는가?
- 인증 및 보안 문제가 없는가?
- 기존 기능에 영향을 주지 않는가?

### Step 6. Report

작업 완료 시 다음 내용을 보고합니다.

#### Summary
- 구현한 기능 및 변경 사항

#### Files
- 생성 또는 수정한 파일

#### API Changes
- 변경된 API 호출 및 DTO

#### UI Changes
- 화면 및 사용자 인터랙션 변경
- 와이어프레임 밖에서 보완한 요소, 정책 충돌 처리, Mock 시연 경로와 단계 A~D 상태

#### PWA / Offline Impact
- 캐시 및 로컬 저장 관련 영향
- 데이터 동기화 관련 영향

#### Validation
- 실행한 검증 명령
- 테스트 및 빌드 결과
- 실제 기기 검증 여부
- 실행하지 못한 검증과 이유

#### Notes
- 설계 결정
- 미해결 문제
- 추가 작업

---

## 19. Definition of Done — Frontend

### Architecture

- [ ] 최신 설계와 공통 단순화 기준을 충족하며 구조 변경의 근거가 명확한가?
- [ ] 컴포넌트의 책임을 적절히 분리했는가?
- [ ] 상태 관리가 불필요하게 복잡하지 않은가?
- [ ] 중복된 로직이 없는가?

### TypeScript & React

- [ ] 타입 안정성을 확보했는가?
- [ ] React Hooks 규칙을 준수했는가?
- [ ] 불필요한 부작용을 만들지 않았는가?
- [ ] 렌더링 및 상태 갱신이 적절한가?

### API & Data

- [ ] API 계약과 실제 구현이 일치하는가?
- [ ] 오류 및 실패 상태를 처리했는가?
- [ ] 사용자별 데이터가 분리되는가?
- [ ] 입력 데이터가 올바르게 검증되는가?
- [ ] 데이터 손실 가능성을 고려했는가?

### UI & PWA

- [ ] 모바일 화면에서 정상 동작하는가?
- [ ] 주요 기능을 터치로 조작할 수 있는가?
- [ ] 접근성 요구사항을 고려했는가?
- [ ] Safe Area 및 키보드 동작을 고려했는가?
- [ ] PWA 변경 시 캐시와 업데이트 영향을 검토했는가?
- [ ] 오프라인 기능의 구현 범위를 정확하게 표시했는가?

### Quality

- [ ] 관련 테스트를 작성하거나 수정했는가?
- [ ] 실행 가능한 검증을 수행했는가?
- [ ] 프로덕션 빌드를 확인했는가?
- [ ] 불필요한 파일 변경이 없는가?
- [ ] 관련 문서를 갱신했는가?
- [ ] 검증되지 않은 항목을 명확하게 보고했는가?

---

## 20. 추가 설계 결정이 필요한 항목

인증·저장·동기화·운동 도메인의 확정 정책은 최종 설계를 따릅니다.
아래에는 그 정책을 다시 결정하는 항목이 아닌, 남은 기술 상세와 후속 검토 대상을 정리합니다.

### UI / UX

- 기존 디자인·테마를 넘어서는 후속 확장
- 최종 설계 범위 안의 입력 화면·저장 상태 피드백 세부 UX
- v0.9 그래프의 필터별 시계열·제조사별 집계에 필요한 데이터 범위와 실기기 가독성

### API / Authentication

- 확정된 인증 정책을 적용할 쿠키·CSRF·배치 환경의 기술 상세
- API 오류 응답 규약
- 요청 및 응답 타입

### PWA / Offline

- 로컬 데이터 스키마
- 전체 확정 스냅샷·ACK·epoch/revision 및 재시도의 세부 DTO
- IndexedDB 원자 저장 실패·타이머·종료 의도 복원 검증
- 명시적 편집 권한 이전·24시간 자동 종료 후 온라인 정정 안내
- 사용자 선택형 PWA 업데이트의 구체적인 활성화 프로토콜과 통합·실기기 검증은 [11.5절](#115-pwa-업데이트)을 따릅니다.

### Domain

- 중량 데이터의 정밀도 및 기술적 수치 상한
- MVP 범위 밖 세트 유형과 PR의 후속 확장 기준
- 기기 시계 오류·날짜 정정 등 최종 설계에서 남긴 기술 계약

확정되지 않은 항목은 임의로 결정하지 않습니다.

결정된 사항은 문서, 타입 정의, 테스트에 반영합니다.

---

## 21. 참고 문서

- [React Documentation](https://react.dev/)
- [TypeScript Documentation](https://www.typescriptlang.org/docs/)
- [Vite Documentation](https://vite.dev/guide/)
- [React Router](https://reactrouter.com/)
- [TanStack Query](https://tanstack.com/query/latest)
- [Zustand](https://zustand.docs.pmnd.rs/)
- [Dexie.js](https://dexie.org/docs/)
- [Vite PWA](https://vite-pwa-org.netlify.app/)
- [MDN Progressive Web Apps](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- [WebKit Blog](https://webkit.org/blog/)
- [Vitest](https://vitest.dev/)
- [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/)
- [Playwright](https://playwright.dev/)

---

## Final Principle

Overload 프론트엔드의 핵심은
화려한 인터페이스보다 안정적인 운동 기록 경험입니다.

사용자는 운동 중 빠르게 기록할 수 있어야 하며,
네트워크 및 앱 상태 변화로 인해
기록이 쉽게 손실되어서는 안 됩니다.

모든 구현은 다음을 우선합니다.

**Data Safety → Correctness → Usability → Maintainability → Performance**

AI 에이전트는 기존 구조를 이해하고,
사용자 데이터를 보호하며,
검증 가능한 프론트엔드 코드를 작성해야 합니다.

## T02-B 2차 연동 (2026-11-06 당시 기록)

이 절은 당시 검증 기록이며 현재 UI/승인 상태는 [8.7절](#87-v09-적용-범위와-구현-상태)을 따른다. 현재 목록은 최신순뿐 아니라 단일 필터의 오래된순·배정·미배정을 지원한다.

루틴 목록은 생성일 최신순, 현재 주간 배정과 필터를 사용한다. 태그는 서버 nullable 필드이며 UI 임시 상태가 아니다. 카탈로그 근육은 실제 PRIMARY 매핑만 표시한다. 공통 CardioPlanFields와 cardio-draft는 기존 CardioPlan 및 세션 addCardio/updateCardioPlan 입력을 사용하며 IndexedDB 버전과 고정 요청을 변경하지 않는다. 루틴 저장/일정 저장은 별도 단계이고 일정 실패 시 루틴 중복 저장 없이 재시도한다. 계정·세대·일정 version과 기존 적용일을 확인한다. 상세 결과는 [HOME·ROUTINE 연동](backend-ui-v0.9.md#t02-b-현재-api-소비)를 따른다.

사용자는 당시 2차 연동 요청에서 정적 검증 후 **기존 보존 검토 환경의 안전 재개 및 격리 DB V23 추가 마이그레이션**을 승인했다. 개인 DB(5433)에는 적용하지 않는다. 예전 1차의 서버 실행 금지는 당시 단계의 제한이다. 실제 iPhone T02-B 최종 승인은 아직 진행하지 않았다.

## G2~G3 일정 계약 전환 (2026-11-06)

> 2026-11-06 단일 일정 경로의 구현 기록이다. 현행 계정 경로는 [프리셋 계약](../../../overload-server/docs/api/weekly-schedule.md)을 사용한다.

주간 일정은 현재 version/timeZone/appliedAt/assignments를 사용하고 PUT에 contractVersion=immediate-v1을 보낸다. current/pending/nextEffectiveFrom과 예약 표시를 제거했다. 저장 응답과 재조회가 version/정확한 배정/시각에서 일치해야 성공하며, 루틴 성공·일정 실패는 기존 고정 입력으로 일정만 재확인한다. ACTIVE 오류는 종료/저장 확인 안내와 함께 입력을 유지한다.

홈과 루틴 목록은 같은 현재 배정을 재조회한다. 과거 계획·첫 예정 START는 서버 overview의 고정 근거를 사용하고 현재 템플릿으로 덮지 않는다. PENDING과 미검사/재검사0은 미수행 확정 표시를 하지 않는다. 일반 통계의 계획 미달과 실제 무수행을 구분한다. 정책은 [통계 v1.4](../../../overload-server/docs/product/Overload_Statistics_and_Tracking_Design_Specification_v1.4.md), API는 [일정 계약](../../../overload-server/docs/api/weekly-schedule.md)을 따른다. 수정 전 UI v0.9 HTML은 별도 보존본이다. Decision Log 10.14절에는 당시 T02-B 레이아웃과 즉시 적용을 기록했다.

IndexedDB/ACK/writerEpoch/dataGeneration/타 기기 읽기 전용과 개발용 디로딩 샘플은 유지한다. 당시 G2~G3 단계는 실제 개발·검토 DB migration과 서버 운영 전환을 허용하지 않았다. 기존 V23 전용 재개 도구는 V24를 임의 적용하도록 변경하지 않았다.

### 2026-11-07 디로딩 정책 표현 정정

시작 자격·분석·epoch는 [제품 v1.8](../product/Overload_Deloading_Design_Specification_v1.8.md)을 따릅니다. API와 미연동 범위는 [G6 연동 지침](backend-ui-v0.9.md) 및 [8.7절](#87-v09-적용-범위와-구현-상태)을 확인합니다.

### 다중 주간 루틴 일정

[UI 결정 로그 10.16절](../product/Overload_UI_Decision_Log_v0.9.md#1016--다중-주간-루틴-일정과-자동-순환)과 [화면 명세](../product/ui-ux.md#32-루틴-목록--routinelist)를 적용한다. 계정 앱은 [V30·V31 프리셋 계약](../../../overload-server/docs/api/weekly-schedule.md)을 사용한다.

- 서버가 확정한 활성 상태, 번호로 선택하는 조회 상태, 편집 초안을 분리한다. `RoutineCards`의 가로·세로 일정과 `WeeklySchedulePanel`의 요일 편집을 재사용한다. `RoutineForm`의 루틴 쓰기와 요일 배정은 독립 요청이다. 버전 충돌은 입력을 유지하고 최신 상태를 확인한다. [현재 API 소비](backend-ui-v0.9.md#t02-b-현재-api-소비)

- 홈은 활성 배정과 서버의 날짜별 overview를 사용한다. 월요일 00:00부터 전환 대상이며, Job 적용 전 START가 발생하면 시작 당시 근거를 사용한다. 그 짧은 구간 전용 순환 확인 체계는 추가하지 않는다. 새 계약에서도 이미 시작된 세션의 최초 계획과 미동기화 기록을 보호하고 START·snapshot·FINISH 재시도를 안전하게 처리한다. 현재 API·IndexedDB 형식의 재사용 여부는 `AGENTS.md` 4.2절 기준으로 판단한다. 유효한 편집권의 ACTIVE 세션에 늦게 동기화하는 수행도 최초 계획·출처를 기준으로 기록한다. 서버에서 `FINISHED` 또는 24시간 만료에 따른 `AUTO_CLOSED`를 확인하면 미확인 원본을 분리하고 서버 확정 수행을 기록에 보존한다. 신규 오프라인 START나 자동 병합을 추가하지 않는다. [종료와 오프라인 보호 정책](../product/Overload_UI_Decision_Log_v0.9.md#offline-workout-protection)
- G6의 분석 설정 변경·기간 조작·디로딩 START 연동은 후속이다. 분석·현재 기간 조회와 일반 쓰기 보호는 T02에서 사용한다. 기존 PWA의 `InitialPlan.routineId` UUID 검증은 디로딩 세션의 null을 허용하지 않으며, 로컬 동기화에도 일반 루틴 조회 경로가 있다. 혼재 세션 검증·저장·동기화와 미전송 원본 보호를 마련한 뒤 또는 같은 범위에서 디로딩 원본 선택을 연결한다.

**PHASE 1-07.** 제조사 설정 화면은 기존 카탈로그의 검색·필터·목록 스타일, 공통 체크박스와 편집 푸터를 사용한다. 계정·운동 세대를 확인한 설정 응답을 공통 장비 선택 컴포넌트에 전달한다. 이 컴포넌트는 루틴 생성·편집과 웨이트 운동의 장비 선택에 쓰인다. 미지정은 항상 제공하고 필터에서 제외된 현재값은 이름과 UUID를 보존한다. 이력·성장·통계·루틴 JSON의 제조사 표시와 참조에는 공용 카탈로그를 사용한다. [화면 정책](../product/ui-ux.md#phase-1-07-사용-제조사-설정) · [서버 계약](../../../overload-server/docs/api/standard-exercise-catalog.md#phase-1-07-제조사-분류와-계정-선택)

**PHASE 1-07 1차 UI 검수.** 전용 실제 앱에서 Chromium 320·393·1250px로 공통 카드 편집 버튼의 계산 스타일, 일괄 버튼의 색과 위치·크기, 제조사 영문명과 루틴 사용 문구의 가운데 정렬을 확인했다. 조회·편집에서 이름 순서와 양쪽 열의 정렬을 유지했다. 잠긴 체크박스는 선택·비활성 상태였으며 검증 중 사용자 제조사 설정 저장 요청은 0건이었다. 기존 검수용 빌드 경로로 PC와 iPhone에 제공한다. 실제 iPhone 화면은 사용자 검수 범위다. [화면 정책](../product/ui-ux.md#phase-1-07-사용-제조사-설정)

**PHASE 1-07 추가 UI 검수.** 카탈로그 6판의 한글·영문 이름에 공통 검색 정규화를 적용한다. 이미 조회한 목록을 분류와 함께 필터링하고 일괄 선택·해제에도 같은 결과를 사용한다. 설정 API의 `routineCounts`를 사용해 조회·편집 양쪽의 오른쪽 인접 열에 루틴 수를 표시한다. 조회에서는 상태를, 편집에서는 원형 체크박스를 마지막 고정 열에 표시한다. 전용 실제 앱의 Chromium 320·1250px에서 공통 편집 스타일, 일괄 버튼의 색·크기·위치, 검색과 분류의 교차 적용, 행 높이와 모드 간 열 위치, 잠금과 검색 중 추가 요청이 없음을 확인했다. 실제 계정의 제조사 선택 설정은 보존했다. PWA 집중 검사 8건과 ESLint·타입 검사·프로덕션 빌드를 통과했다. PC 및 iPhone HTTPS 주소에서 최신 빌드와 서비스 워커 응답을 확인했다. [현행 화면 정책](../product/ui-ux.md#phase-1-07-사용-제조사-설정)

**PHASE 1-08-A.** 기존 검수 계정에서 공유 Overview의 HTTP 200 응답이 과거 계획의 `loadSemantics: null` 때문에 PWA에서 거부됐다. Backend는 당시 스냅샷에 없는 선택 필드를 생략하고 PWA는 기존 형식·소유자·세대 검사를 유지한다. 홈 이번 주 카드는 확정된 미배정 요일 및 정상 조회된 빈 초기 프리셋을 휴식으로 표시한다. 통계의 역사적 일정 근거와 집계는 그대로다. PC 및 LAN HTTPS의 Chromium에서 월요일 배정과 휴식 6일, 총 운동 시간 38초·웨이트 11세트·유산소 0초를 확인했다. 초기화 상세와 재인증 컴포넌트의 키를 분리해 타이머 갱신 동안 DOM 노드가 한 벌만 유지됐다. 기존 기록을 사용하고 실제 초기화를 실행하지 않았다. PWA 집중 검사 25건과 변경 범위 ESLint, 프로덕션 빌드를 통과했다. iPhone 실기기 검수는 남아 있다. [화면 전환](screen-transitions.md) · [전용 환경과 로그](../../../overload-server/docs/engineering/local-postgresql.md#phase-1-08-a-전용-앱-제공과-연결-추적)

**PHASE 1-08-B.** 루틴 내보내기 안내에 공통 카드·완료 체크·보조 다운로드 버튼을 적용하고 기존 파일만 다시 내려받는다. 내보내기 행은 루틴명의 한 줄 말줄임 규칙을 재사용한다. 제조사 설정은 기존 톱니바퀴 경로와 설정 행의 시각 규격을 사용한다. 실제 PC 1250px 및 LAN HTTPS 320px Chromium에서 긴 이름의 전체 값과 행 정렬, 두 메뉴의 아이콘 규격과 제조사 설정 이동을 확인했다. 각 경로에서 내보내기 요청 한 건으로 자동·수동 다운로드 파일의 바이트가 같았다. F-74 브라우저 검사 1건과 파일 계약 4건, TypeScript·변경 범위 ESLint·프로덕션 빌드를 통과했다. [화면 정책](../product/ui-ux.md#n02-n03b-routine-file-ux)

## 2026-12-11 계정 등급 적용 현황

실제 설정과 COMMON-UI-PREVIEW는 `SettingsMain`의 계정 제목과 등급 태그를 공유한다. 표준 운동 목록과 검색의 상세는 `ExerciseDemoVideo`를 공유하며 서버 세션에서 PLUS가 확인된 경우에만 영상 요청과 카드를 표시한다. 권한 회수 응답은 카드를 숨기고 세션 등급을 갱신한다. 영상 자체의 비율로 높이를 결정하며 기존 상세 폭을 따른다. TEST는 완료 당일에도 같은 계획 화면으로 돌아갈 수 있다. [확정 동작](../product/Overload_UI_Decision_Log_v0.9.md#계정-등급과-기능-권한) · [서버 계약](../../../overload-server/docs/engineering/security-session.md#계정-등급과-기능-권한)

격리 Chromium의 320·393·1280px COMMON-UI-PREVIEW에서 세 등급의 전환과 화면 간 유지, TEST·FREE의 시연 영역 전체 제거, PLUS의 가로·세로 MP4 원본 비율과 상세 최대 너비 520px을 확인했다. 320px의 별도 컴포넌트 검사에서 공개 체험 계정의 제목과 TEST 태그도 확인했다. 실제 계정 로그인, 공급자 CDN과 실기기 검수는 별도다.

계정 등급별 화면은 [화면 Preview](#common-preview)의 `설정`에서 FREE·PLUS·TEST 상황으로 연다. 개별 화면 주소에는 `?tier=TEST` 또는 `?tier=PLUS`를 지정할 수 있고 기본값은 FREE다. PLUS의 운동 상세에서 벤치 프레스는 가로, 랫 풀다운은 세로 MP4를 제공한다. 테스트의 동영상은 합성 미디어이며 운영 CDN을 사용하지 않는다. [공통 Preview 검사](../../tests/common-ui-preview.test.mjs)

전체 PWA 회귀는 `npm test`로 실행한다. 파일 수준 동시 실행을 두 개로 제한하고 기존 테스트 파일을 모두 실행한다. 공통 Preview·루틴·운동 피드백의 Chromium 테스트는 빌드된 검수 자산을 로컬에서 제공하므로 테스트마다 Vite 개발 서버에서 모듈을 다시 변환하지 않는다. 등급 시나리오만 다시 보려면 `node --test --test-name-pattern="common preview switches" tests/common-ui-preview.test.mjs`를 사용한다. `OVERLOAD_CAPTURE_COMMON_UI=1`은 세 너비의 검수 캡처를 `logs/common-ui-preview`에 저장한다.

최종 `npm test`는 1,092건 모두 통과했다. 실패·취소·건너뜀은 0건이다. TypeScript, ESLint, 프로덕션 빌드 및 `git diff --check`도 통과했다. 기존 PostCSS `from` 옵션과 500kB 초과 번들 청크 경고가 남아 있다.

**저장 상태·유산소 입력·중량 변경 창 정리 · 2026-12-28**

[결정](../product/Overload_UI_Decision_Log_v0.9.md#compact-value-decision)과 [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#compact-value-visual)을 적용했다. 서버 계약과 로컬 저장 구조는 바꾸지 않았다.

- 저장 상태 창은 [`save-status.ts`](../../src/features/workout-local/save-status.ts)의 `workoutSaveLocations`와 `saveMessages`가 정한 결과를 [`SaveStatus`](../../src/features/workout-flow/SaveStatus.tsx)로 표시한다. 상단의 짧은 상태는 기존 `workoutSaveStatus`를 쓴다.
- 운동 중과 종료 후의 중량 승인은 [`ApprovalForm`](../../src/features/workout-flow/ApprovalForm.tsx)을 함께 쓴다. 종료 후 승인에서 중량을 비우면 입력을 요청한다.
- 숫자 휠의 `tile`은 두 칸, `boxed`는 감싼 증감이다. 휠을 여는 대화상자는 칸 안에 그려지므로 칸의 버튼 규칙은 `[data-wheel-value]`로 한정한다.
- [`DisclosureSummary`](../../src/components/common-ui/DisclosureSummary.tsx)를 자주 묻는 질문·추가 목표·제거한 종목 복원에, [`ValueRows`](../../src/components/common-ui/ValueRows.tsx)를 저장하지 못한 운동·루틴 승인·주간 일정 변경 확인에 적용했다.

화면 Preview의 운동·루틴·기록·고객지원 88개 상황과 관련 단위·Chromium 검사를 확인했다. 320·390px에서 레이블이 한 줄로 들어간다. iPhone 실기기는 확인하지 않았다.

**완료·빈 화면·문서·통계·기기 화면 정리 · 2026-12-28**

[결정](../product/Overload_UI_Decision_Log_v0.9.md#plain-guide-decision)과 [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#plain-guide-visual)을 적용했다. 서버 계약과 로컬 저장 구조는 바꾸지 않았다.

- [`ContentFeedback`](../../src/components/common-ui/ContentFeedback.tsx)의 `EmptyLine`은 한 구역만 비었을 때, `DoneMessage`는 완료 결과에, `ReadError`는 조회 실패에 쓴다. 본문의 문서 이동은 [`NoticeLink`](../../src/components/common-ui/NoticeButton.tsx), 점 목록은 [`DotList`](../../src/components/common-ui/DotList.tsx)를 쓴다.
- 공지와 약관은 [`LegalScreen`](../../src/features/auth/LegalScreen.tsx)의 같은 해석기로 원문을 읽는다. 공지는 `NoticeBody`, 약관·처리방침은 `LegalBody`가 그린다. 표는 어느 열도 생략하지 않는다.
- [`GrowthPanel`](../../src/features/statistics/GrowthPanel.tsx)은 후보를 `period=all`로 조회한다. 기간 세그먼트는 종목을 고른 뒤 이력 조회에만 쓴다.
- 로그인된 기기는 목록을 불러온 뒤에만 로그아웃을 제공한다. 현재 기기를 확인할 수 없으면 `모두 로그아웃`을 그리지 않는다. [기기 연동](authentication.md#로그인-기기와-미전송-보호)

화면 Preview의 전체 상황과 관련 단위·Chromium 검사를 확인했다. 바뀐 화면은 320·390px에서 넘치지 않는다. Spring 서버가 필요한 검사 스크립트는 새 문구에 맞게 고쳤으나 실행하지 않았고, iPhone 실기기는 확인하지 않았다.

**처리 중·닫기·버튼 모양·줄바꿈 정리 · 2026-12-28**

[결정](../product/Overload_UI_Decision_Log_v0.9.md#common-finish-decision)과 [시각 규격](../product/Overload_UI_Visual_Theme_Spec_v0.9.md#common-finish-visual)을 적용했다. 서버 계약과 로컬 저장 구조는 바꾸지 않았다.

- [`ActionDialog`](../../src/components/common-ui/ActionDialog.tsx)의 `pending`은 `pendingLabel`과 함께만 줄 수 있다. 라벨 없이 회전 표시만 두던 선택지는 제거했다.
- 창의 X는 [`DialogClose`](../../src/components/Dialog.tsx) 하나를 쓴다. 공통 `Dialog` 밖의 달력과 저장 상태 창도 같은 부품을 쓴다.
- 줄바꿈 규칙은 [`index.css`](../../src/index.css)의 `body`에 한 번 둔다. `overflow-wrap: anywhere`는 좁은 칸의 숫자도 나눌 수 있으므로 달력처럼 폭이 고정된 칸에는 `white-space: nowrap`을 준다.
- 저장하지 못한 운동은 `HomePanel`과 `DeloadPeriodPane`의 `notice`로 넘겨 로고 아래에 그린다. 보이는 홈 한 곳에만 넘긴다.

화면 Preview의 전체 상황을 320·390px에서 열어 낱말이 잘리거나 화면을 넘치는 곳이 없는지 확인했고, 관련 단위·Chromium 검사를 실행했다. Spring 서버가 필요한 검사 스크립트는 새 문구에 맞게 고쳤으나 실행하지 않았고, iPhone 실기기는 확인하지 않았다.
