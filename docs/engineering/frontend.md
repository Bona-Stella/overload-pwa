# Overload Frontend Engineering Rules

지금 구현된 범위는 [8.7절](#87-v09-적용-범위와-구현-상태), 화면 전환과 조회 규칙은 [화면 전환 문서](screen-transitions.md), 실제 앱 검수는 [공통 4175](#review-4175)를 확인합니다.

> Frontend Development Guidelines for AI Coding Agents
>
> Repository: `overload-pwa` (npm project: `overload-app`)
>
> Stack: React / TypeScript / Vite / PWA
>
> Primary Target: iPhone Safari & Home Screen PWA
>
> Status: Active Engineering Guidelines

---

## 1. 목적 및 적용 범위

화면을 고칠 때는 [UI/UX 명세](../product/ui-ux.md)와 [Visual Theme Spec](../product/Overload_UI_Visual_Theme_Spec_v0.9.md)에서 조작과 치수를 확인합니다. 디로딩은 [제품 v1.8](../product/Overload_Deloading_Design_Specification_v1.8.md)과 [연동 설계](backend-ui-v0.9.md)를 함께 봅니다.

이 문서는 Overload 프론트엔드의 기술별 개발 규칙을 정의합니다.

AI 코딩 에이전트와 개발자는 프론트엔드 코드의 생성,
수정, 리팩터링, 테스트 및 PWA 기능 개발 시 본 규칙을 준수합니다.

공통 작업 원칙은 저장소 루트 [AGENTS.md](../../AGENTS.md)를 따릅니다.
V1 출시 전 설계 우선·호환성·단순화·리팩터링·테스트 기준은 해당 문서 4절과 13절을 참조합니다.

운동 저장·진행 세션은 [Task 009 v1.0](../../../overload-server/docs/tasks/task-009-redesign-v1.0.md), 그 밖의 유지 정책은 [Task 006 v0.3.1](../../../overload-server/docs/tasks/task-006-integrated-design-v0.3.1.md)을 따릅니다. HTTP 계약은 [API 문서](../../../overload-server/docs/api/README.md), 인증은 [PWA 세션 연동](authentication.md)이 기준입니다.

본 문서는 다음 항목에 집중합니다.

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
| Hosting | 정적 산출물을 담은 Caddy 이미지. 운영 배포는 HOMELAB이 관리 |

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
├── components/           Dialog, 검색·숫자 입력, 공통 UI, SVG, 시간 표시
├── features/
│   ├── auth/             시작 화면, 이메일 코드·Google·재인증, 계정, 문서, 로그인 기기
│   ├── home/             홈 조회, 시작·이어가기, 최근 운동
│   ├── workout-online/   작업 공간, 루틴·프리셋·카탈로그, 세션 HTTP와 IndexedDB
│   ├── workout-local/    진행 문서, 편집권, 로컬 복원과 전체 스냅샷 동기화
│   ├── workout-flow/     웨이트·유산소 화면, 휴식·오디오, 종료 요약
│   ├── workout/          반복·중량 공용 계산
│   ├── history/          종료 기록 목록과 상세 이력 이동
│   ├── statistics/       통계, 운동 현황·성장, 주간 근육·일정
│   ├── deload/           분석, 기간 편성·전환, 디로딩 화면
│   ├── settings/         휴식·알림·편의 기능, 제조사, 루틴 파일, 초기화·탈퇴
│   ├── support/          고객지원과 앱 문의
│   └── notices/          공지
├── diagnostics/          오류 수집과 화면 예외 처리
└── pwa/                  등록, 업데이트, 서비스 워커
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

새 공통 UI 부품은 `src/components/common-ui/`에서 CSS Modules와 기존 Onyx 역할 토큰을 사용합니다. 상위 화면이 상태와 콜백을 제공하며, 합성 데이터와 상태 전환 버튼은 독립 Preview에 둡니다. [부품 목록](#공통-ui-부품)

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

홈 화면에 설치한 앱의 상단 흐림은 iOS가 그립니다. iOS 27.3보다 낮으면 시계 아래까지 내려오고, 27.3.1에서는 Safari와 비슷한 수준으로 줄어든 것을 실제 iPhone에서 확인했습니다(2026-12-31). 웹페이지는 흐림만 끌 수 없습니다. 상단에 불투명한 고정 요소를 두면 흐림 대신 그 색이 칠해지며, 이 방법은 쓰지 않기로 했습니다. 제보를 받으면 iOS 버전부터 확인합니다.

모든 화면의 상단 여백은 `AppShell`의 `--page-top-inset` 하나를 씁니다. 운동 화면은 시간 바를 맨 위에 붙이려고 같은 값을 뺍니다. 가이드는 대상의 위치를 화면에서 재므로 이 값을 바꿔도 좌표를 고치지 않습니다.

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

이 절은 **지금 코드가 하는 일**만 적습니다. 언제 무엇을 바꿨는지는 `git log`, 왜 그렇게 정했는지는 [Decision Log](../product/Overload_UI_Decision_Log_v0.9.md), 화면별 조작은 [UI/UX 명세](../product/ui-ux.md), 색과 치수는 [Visual Theme Spec](../product/Overload_UI_Visual_Theme_Spec_v0.9.md)에서 확인합니다.

기준은 2026-12-31 `fix/release-2-feedback`, 앱 버전 v0.16.8이며 서버의 Flyway V91과 짝을 이룹니다. v0.16.8은 2차 개발 마감을 위한 검수 빌드이고, 최종 승인 뒤 v0.17.0으로 마감합니다. 2차 배포는 아직 하지 않았으며, 1차를 이어받지 않고 [새로 배포합니다](../../../overload-server/deploy/production/CI-HANDOFF.md).

| 영역 | 구현 상태 | 소스 | 계약과 조작 |
| --- | --- | --- | --- |
| 시작 화면·인증 | 구현. 이메일 코드, Google, 공개 DEMO, 재인증, 이용 정지 안내 | [`features/auth`](../../src/features/auth/) | [인증 연동](authentication.md) |
| 공개 데모의 체험 운동 | 구현. 예시 데이터 조회 전용, 메모리에서만 진행하는 체험 운동, 결과 확인 뒤 폐기 | [`features/demo`](../../src/features/demo/) · [`device-values`](../../src/features/settings/device-values.ts) | [화면 동작](../product/ui-ux.md#demo-ux) · [이용 시간과 저장 경계](authentication.md#공개-demo-이용-시간) |
| 홈 | 구현. 이번 주 일정과 오늘 결과, 오늘의 루틴, 최근 운동, 첫 루틴 안내 | [`features/home`](../../src/features/home/) | [홈](../product/ui-ux.md#31-홈--home) |
| 루틴·주간 일정 | 구현. 여러 프리셋, 자동 순환, 태그, 장비별 중량과 메모, 복제, 파일 가져오기·내보내기 | [`RoutineCards`](../../src/features/workout-online/RoutineCards.tsx) · [`RoutineForm`](../../src/features/workout-online/RoutineForm.tsx) · [`WeeklySchedulePanel`](../../src/features/statistics/WeeklySchedulePanel.tsx) | [주간 일정 API](../../../overload-server/docs/api/weekly-schedule.md) · [루틴 API](../../../overload-server/docs/api/routine-management.md) |
| 운동 진행 | 구현. 웨이트, 유산소, 준비운동, 휴식, 오늘만 변경, 자동 시작, 운동 취소, 운동 중 설정 이동 | [`workout-flow`](../../src/features/workout-flow/) · [`workout-local`](../../src/features/workout-local/) | [운동 진행](../product/ui-ux.md#36-운동-진행--workoutframe--localworkoutflow) · [세션 API](../../../overload-server/docs/api/workout-sessions.md) |
| 저장·복원·기기 인계 | 구현. 전체 스냅샷, 자동 복원, 저장하지 못한 운동의 분리 보관 | [`workout-local`](../../src/features/workout-local/) · [`KeptWorkouts`](../../src/features/workout-online/KeptWorkouts.tsx) | [12절](#12-진행-운동의-로컬-보호-및-복원) |
| 기록·통계 | 구현. 주간 요약, 전체 이력, 정정·삭제, 운동 현황, 성장 추적, 주간 근육 계획 | [`features/statistics`](../../src/features/statistics/) · [`features/history`](../../src/features/history/) | [통계 API](../../../overload-server/docs/api/statistics.md) |
| 디로딩 | 구현. 분석, 네 가지 방식, 미리보기, 진행·완료·복귀, 디로딩 운동 | [`features/deload`](../../src/features/deload/) | [연동 설계](backend-ui-v0.9.md) · [기간 API](../../../overload-server/docs/api/deload-periods.md) |
| 설정·고객지원 | 구현. 휴식, 알림, 편의 기능, 제조사, 공지, 앱 문의, 초기화·탈퇴 | [`features/settings`](../../src/features/settings/) · [`features/support`](../../src/features/support/) · [`features/notices`](../../src/features/notices/) | [설정](../product/ui-ux.md#310-기록-및-설정--history--settings) |
| 앱 업데이트 | 구현. 누를 때 적용하는 선택 업데이트, 필수 업데이트, 여러 창 협력, 복구 | [`src/pwa`](../../src/pwa/) | [업데이트](pwa-updates.md) |
| 동작 시연 영상 | 구현. 서버가 PLUS로 판정한 계정에만 요청하고 표시합니다. 서버 기본값은 꺼짐입니다. | [`ExerciseDemoVideo`](../../src/features/workout-online/ExerciseDemoVideo.tsx) | [제공 정책](../product/Overload_UI_Decision_Log_v0.9.md#release2-closing-decision) · [배포 조건](../../../overload-server/deploy/production/CI-HANDOFF.md#demo-video) |
| 오류 수집·상세 | 구현. 오류 상세, 문의 연결, 진단 전송 | [`src/diagnostics`](../../src/diagnostics/) · [`ErrorDetails`](../../src/components/common-ui/ErrorDetails.tsx) | [관측성](observability.md) |
| <a id="work03-guide-status"></a>사용 가이드 | 구현. 네 가이드와 계정별 상태 동기화. 예시 화면은 필요한 종류만 따로 받습니다. | [`features/guides`](../../src/features/guides/) · [`components/spotlight`](../../src/components/spotlight/) | [노출과 종료 정책](../product/spotlight-guides.md) · [상태 API](../../../overload-server/docs/api/guide-states.md) |

<a id="release2-open-items"></a>

**남은 확인과 보류.** 끝난 항목은 이 표에서 지웁니다.

| 항목 | 남은 이유 | 끝내는 조건 |
| --- | --- | --- |
| iPhone Safari와 설치형 PWA | v0.16.3에서 휴식 알림음 복귀와 루틴 복제를, v0.16.4에서 상단 여백을 확인했습니다. v0.16.5의 업데이트 창은 `업데이트`와 `나중에` 뒤 다시 켜는 경로를 모두 확인했습니다. 그 밖의 2차 배포 전 변경은 전체를 확인하지 않았습니다 | 소유자의 실기기 검수 |
| 공개 데모의 실기기와 자정 전환 | 2026-12-30 일회용 서버와 Chrome 393px에서 로그인, 두 창 동시 체험, 조회 화면, 쓰기 거절과 2시간 만료를 확인했습니다. 그 뒤 재검수에서 고친 만료 확인 중 화면은 합성 응답으로만 확인했습니다. iPhone과 자정에 예시 데이터가 바뀌는 순간은 보지 않았습니다 | 실제 서버 연동 검수, 소유자의 실기기 검수, 배포 뒤 첫 자정 확인 |
| 24시간 자동 종료, 장시간 잠금 뒤 알림음 | 실제 기기에서 긴 시간이 필요합니다 | 실기기 확인 |
| 실제 메일 재인증, Google 연결 | 격리 검사는 메일과 Google을 대역으로 씁니다 | [배포 뒤 확인](../../../overload-server/deploy/production/CI-HANDOFF.md#after-deploy) |
| 2차 개발 최종 마감 | v0.16.8 검수가 끝나지 않았습니다. WORK 04-H의 최종 승인도 이때 함께 정합니다 | 기획자의 최종 검수 완료 표시. 그 뒤 v0.17.0과 첫 공식 업데이트 내역을 만듭니다 |
| 시연 영상의 공급자 조건 | 시험 제공이 허용되는 범위와 지금 계약의 호출 한도를 확인하지 않았습니다 | [배포 선행 조건](../../../overload-server/deploy/production/CI-HANDOFF.md#demo-video) 확인. 확인 전에는 서버 기본값(꺼짐)을 유지합니다 |
| `main` 병합, 정식 이미지, 2차 배포 | 소유자가 앱을 더 검수하는 동안 보류합니다 | 소유자의 지시. DB 변경과 배포는 각각 따로 승인 |
| 약관·처리방침의 시행일과 “공개 전에 확인” 문구 | 공개일과 공급자 계약 조건이 정해지지 않았습니다 | 소유자가 날짜와 문구를 확정. 원문을 고치면 앱 번들도 바뀝니다 |
| 공개 전 개인정보·운영 점검 | 운영 서버와 공급자 계정에서만 확인할 수 있습니다 | [점검 목록](../product/legal/public-release-checklist.md) |

#### 지켜야 할 구현 규칙

화면을 고칠 때 자주 다시 깨지는 부분입니다. 화면 전환과 조회의 전체 규칙은 [화면 전환 문서](screen-transitions.md)에 있습니다.

- **소유자 확인.** 모든 응답은 `userId`와 `dataGeneration`으로 소유자를 확인하고 다르면 버립니다. 늦게 온 응답은 요청 차수로 거릅니다. 쓰기 전의 세션·CSRF 확인은 줄이지 않습니다.
- **이전 화면 유지.** 새 조회가 끝날 때까지 직전의 확인된 내용을 그대로 두고, 선택 이름·합계·그래프처럼 함께 읽는 값은 한 번에 바꿉니다. 확인된 0건과 아직 모르는 상태를 구분합니다.
- **조회 시점.** 홈과 기록의 조회는 화면이 보일 때 실행합니다. `recordsRevision`은 모든 기록 변경에서, `progressSaves`는 그중 진행 운동 저장에서 증가합니다. 일정·디로딩·이전 수행은 두 값의 차이가 달라질 때만 다시 읽습니다.
- **입력 보호.** 조회가 늦어도 사용자가 고친 값을 덮지 않습니다. 화면에 보이는 값과 완료할 때 저장하는 값은 같은 함수로 정합니다. 장비를 바꾸는 동안에는 직전 장비·중량·단위·메모를 함께 유지합니다.
- **운동 화면 유지.** 진행 운동 화면은 다른 탭에 있어도 마운트를 유지해 입력과 타이머를 보존합니다. 설정에서 저장한 휴식 구간은 다음 휴식부터 적용됩니다.
- **실패의 범위.** 한 화면의 조회 실패는 그 화면에만 표시합니다. 작업 공간 전체의 `issue`에는 인증·세대처럼 경계가 바뀐 오류(`boundaryError`)만 올립니다. 여기에 올린 오류는 앱 업데이트를 막습니다.
- **주간 일정의 세 상태.** 서버가 확인한 활성 프리셋, 지금 보고 있는 프리셋, 편집 중인 초안은 서로 다른 값입니다. 루틴 저장과 요일 배정은 독립된 요청이라 하나가 실패해도 다른 하나를 되돌리지 않습니다.
- **같은 요청의 재시도.** 루틴 가져오기처럼 결과를 확인하지 못한 쓰기는 같은 요청 ID와 같은 내용으로만 다시 보냅니다. 거절된 종료 요청은 서버가 ACTIVE와 같은 revision을 확인한 뒤에만 풀어 줍니다.
- **세대 정리.** 데이터 초기화나 탈퇴를 확인하면 이전 세대의 진행 운동과 조합 메모를 함께 지웁니다. (`WorkoutStore.discardEarlierGenerations`, `CombinationMemoStore.discardEarlierGenerations`)
- **스크롤.** 앱 안에서 다른 화면으로 가면 한 번만 맨 위로 옮기고 포커스는 `preventScroll`로 줍니다. 뒤로 가면 이전 위치를 되돌립니다.
- **성장 추적 분리.** 성장 화면과 차트는 열 때 내려받습니다. 근육 게이지에서 Recharts를 가져오지 않습니다.
- **원본 해석기.** 공지·약관·처리방침은 [`LegalScreen`](../../src/features/auth/LegalScreen.tsx)의 같은 해석기로 그립니다. 약관과 처리방침 원문은 `docs/product/legal`의 파일이 실행 번들에 들어가므로 문서만 고쳐도 앱이 바뀝니다.
- **인라인 스크립트.** `index.html`의 스크립트를 고치면 서버의 `Caddyfile.app`과 `Caddyfile.images`에 있는 해시도 바꿉니다. [일치 검사](../../tests/production-csp.test.mjs)

#### 공통 UI 부품

새 화면은 아래 부품을 먼저 씁니다. 같은 역할의 버튼, 안내, 창을 화면마다 새로 만들지 않습니다.

| 역할 | 부품 | 사용 기준 |
| --- | --- | --- |
| 버튼 | [`ui.tsx`의 `Button`](../../src/components/ui.tsx) · [`ActionButton`](../../src/components/common-ui/ActionButton.tsx) | 처리 중에는 크기를 유지하고 누를 수 없게 한다 |
| 안내에 붙는 버튼 | [`NoticeButton`](../../src/components/common-ui/NoticeButton.tsx) · `NoticeLink` | 작은 회색. 흰색으로 채운 버튼은 쓰지 않는다 |
| 확인 창 | [`ActionDialog`](../../src/components/common-ui/ActionDialog.tsx) · [`Dialog`](../../src/components/Dialog.tsx) | `pending`은 `pendingLabel`과 함께 준다. 닫기 X는 `DialogClose`를 쓴다 |
| 짧은 알림 | [`Toast`](../../src/components/common-ui/Toast.tsx) | 성공·정보 4초, 오류·주의 7초 |
| 조회 실패 | [`ReadError`](../../src/components/common-ui/ContentFeedback.tsx) | 한 구역은 한 줄, 화면 전체는 가운데형 |
| 빈 상태·완료 | `EmptyState` · `EmptyLine` · `DoneMessage` | 화면 전체 / 한 구역 / 완료 결과 |
| 로딩 자리 | `SkeletonRegion` · `SkeletonSlot` | 실제 내용의 크기를 유지한다 |
| 오류 상세 | [`ErrorDetails`](../../src/components/common-ui/ErrorDetails.tsx) | 같은 줄의 `자세히` |
| 선택·검색 | [`SelectDropdown`](../../src/components/common-ui/SelectDropdown.tsx) · [`SearchList`](../../src/components/SearchList.tsx) · [`SearchScopePopover`](../../src/features/statistics/SearchScopePopover.tsx) | 화면별 선택 상태는 따로 둔다 |
| 숫자 입력 | [`NumberWheel`](../../src/components/NumberWheel.tsx) · [`DurationWheel`](../../src/components/DurationWheel.tsx) | [입력 정책](../product/ui-ux.md#312-공통-숫자-입력) |
| 스위치 | [`Switch`](../../src/components/common-ui/Switch.tsx) | 설정의 스위치와 시간 선택은 설정 전용 모양을 유지한다 |
| 이름·값 행 | [`ValueRows`](../../src/components/common-ui/ValueRows.tsx) · [`DisclosureSummary`](../../src/components/common-ui/DisclosureSummary.tsx) · [`DotList`](../../src/components/common-ui/DotList.tsx) | 짧은 문장은 줄바꿈하지 않는다 |
| 하위 화면 헤더 | [`RecordSubpageHeader`](../../src/components/RecordSubpageHeader.tsx) | 하단 메뉴는 네 개의 메인 화면에만 표시한다 |

줄바꿈 규칙은 [`index.css`](../../src/index.css)의 `body`에 한 번 둡니다. 달력처럼 폭이 고정된 칸에는 `white-space: nowrap`을 줍니다. 휠을 여는 창은 칸 안에 그려지므로 칸의 버튼 규칙은 `[data-wheel-value]`로 한정합니다.

<a id="common-preview"></a>

#### 화면 Preview

합성 데이터로 실제 제품 화면을 여는 검수 목록입니다. `npm run review:lan`을 실행하고 `/common-ui-preview.html`을 엽니다. 분류를 고르고 상황을 누르면 그 상태가 된 화면이 바로 열립니다. `?view=<상황 ID>`로 한 상황을 바로 열 수 있습니다.

- 화면은 제품 컴포넌트를 그대로 쓰고 응답만 합성 데이터로 바꿉니다. 운영 API, IndexedDB, 인증, Service Worker를 사용하지 않으며 프로덕션 빌드에 들어가지 않습니다.
- 상황은 [situations.ts](../../tests/fixtures/review/catalog/situations.ts)에 이름, 주소, 준비 동작, 도착 확인 문구로 적습니다. 새 화면이나 상태를 만들면 여기에 한 줄을 더합니다.
- [공통 Preview 검사](../../tests/common-ui-preview.test.mjs)의 `every preview situation opens its product screen`이 모든 상황을 320px에서 엽니다. 도착 문구, 가로 넘침, 예외, 저장소 쓰기를 확인합니다. `notices, dropdowns and the save panel stay apart`는 320x568과 가로 화면에서 알림·선택 목록·저장 상태 창·하단 버튼이 서로 겹치지 않는지 확인합니다.
- 직접 만들기 어려운 오류 상태는 `오류·제보` 분류에 있습니다.
- 목록 없이 `?deload=1`, `?updateFrame=<상태>`, `?authAccount=1&scenario=<상태>`, `?front18=1`, `?components=1`을 열면 자동 검사가 쓰는 조작 도구가 함께 보입니다. `?tier=TEST`와 `?tier=PLUS`로 계정 등급을 바꿉니다.

#### T03.5 휴식 타이머 시각·효과음 알림

- 웨이트 세트를 완료하면 계획의 목표 반복 상한이 들어가는 계정의 휴식 구간을 적용합니다. 마지막 세트와 0초 구간은 휴식을 시작하지 않습니다. 이미 시작한 휴식의 끝 시각은 설정을 바꿔도 다시 계산하지 않습니다. [로컬 운동](../../src/features/workout-local/model.ts)
- 화면 효과는 끔·어둡게·깜빡임입니다. 어둡게는 휴식 시작 즉시, 깜빡임은 설정한 시작 기준과 위치에 적용합니다. [시각 계산](../../src/features/workout-flow/rest-alerts.ts)
- `RestAudio`는 합성음을 예약합니다. 오디오는 사용자가 화면을 누를 때 준비되며, 화면이 숨겨지면 예약을 풀고 돌아오면 남은 시간을 끝 시각으로 다시 계산합니다. 숨겨진 동안 지난 중간음은 뒤늦게 재생하지 않습니다. 중간음은 휴식 ID, 종료음은 휴식 ID·마감 시각·남은 초로 중복을 막습니다. [오디오](../../src/features/workout-flow/rest-audio.ts) · [브라우저 이벤트](../../src/features/workout-flow/useRestAudio.ts)
- 앱에 돌아오면 쓰던 출력을 껐다 켜고 재생 시계가 움직이는지 확인합니다. 실패하면 휴식이 끝날 때까지 간격을 0.5초에서 4초로 늘리며 다시 시도합니다. 휴식 중에는 `running`인데 시계가 멈춘 출력도 찾아 같은 방법으로 살립니다. [결정](../product/Overload_UI_Decision_Log_v0.9.md#rest-sound-return-decision)
- 돌아온 뒤 휴식 중 첫 누름은 출력을 새로 만듭니다. `touchend`·`click`·`keydown`을 창에서 먼저 받으므로 어두운 휴식 화면의 입력 차단은 그대로입니다. 브라우저가 실제 누름으로 인정한 입력(`navigator.userActivation`)만 씁니다. 검사에서 스크립트로 누를 때는 `Runtime.evaluate`에 `userGesture`를 넣습니다.
- 휴식과 알림 설정은 [`workout-settings`](../../../overload-server/docs/api/workout-online-write.md#patch-apiv1workout-settings)의 `version`으로 바뀐 필드만 보냅니다. 실패하면 초안을 유지합니다. 확인한 응답은 `overload.workout-settings.v1:<userId>:<dataGeneration>`에 보관합니다.
- 두 오디오 검사(`F-56`과 운동·루틴·설정 전체 흐름)는 동시에 실행하지 않습니다. 소리 재생 확인이 서로 방해합니다.

#### 현황 갱신

이 절은 일지가 아닙니다. 작업할 때마다 날짜와 검사 결과를 덧붙이지 않습니다.

1. 기능이 생기거나 없어지면 위 표의 해당 줄을 고칩니다.
2. 다른 화면에도 적용되는 규칙이 생기면 `지켜야 할 구현 규칙`에 한 줄을 더하고, 더 이상 맞지 않는 줄은 지웁니다.
3. 제품 결정은 Decision Log에, 조작은 UI/UX 명세에, 치수는 Visual Theme Spec에 적습니다.
4. 실행한 검사와 결과는 작업 보고와 커밋 메시지에 남깁니다. 다시 볼 만한 장애와 측정은 [기록 문서](records.md)에 요약합니다.

서버 상태는 [Backend 개발 현황](../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황)을 같은 방식으로 갱신합니다.

---

## 9. 운동 기록 입력 UX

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

**현재 구현.** 새 Service Worker는 정적 파일의 해시 검증을 끝낸 뒤 대기합니다. 필수 업데이트는 운동·저장·다른 창 확인이 통과하면 스스로, 선택 업데이트는 사용자가 업데이트 창에서 누르면 검증된 Worker를 활성화합니다. 각 참여 창은 실제 제어 Worker의 릴리스 ID·버전과 활성화 완료를 확인한 뒤 앱을 다시 불러옵니다. 단일 창의 일반 활성화는 완료 마커를 남긴 뒤 이전 Overload 정적 캐시를 정리합니다. 협력 적용의 이전 캐시는 문서가 서로 다른 시점에 재실행되는 동안 유지합니다. [Worker](../../src/pwa/worker.js)

**Frontend 연동.** 시작·복귀·설정 조회와 사용 중인 앞쪽 문서의 60초 주기에서 공개 서버 정책을 확인합니다. 선택 업데이트는 새 버전마다 창을 한 번 열고 `나중에`로 미룬 버전을 기기에 기억합니다. 최소 지원 버전 미달 시 필수 업데이트 화면을 표시합니다. 설치 도움말은 앱 관리에서 제공합니다. [버전 상태](../../src/pwa/registration.ts) · [앱 관리](../../src/pwa/PwaStatus.tsx)

**배포 버전.** `package.json`의 SemVer를 실행 번들, HTML 메타, 서비스 워커, 공개 `/release.json`에 반영합니다. 새 문서의 실행 버전과 해시 자산이 확인된 배포와 일치한 뒤에만 최신으로 표시합니다. 서버의 최신 버전·최소 지원 버전은 실행 설정에서 변경합니다. [빌드](../../scripts/pwa-build.ts) · [배포와 검수](pwa-updates.md)

**다중 창 적용.** Worker에서 같은 저장소 키의 대상 창을 열거하고, 각 창에서 운동·초안·저장 및 편집권을 준비와 적용 직전에 확인합니다. 유효기간 안에 모든 창의 준비와 같은 대상 목록을 확인한 경우에만 전환합니다. 준비된 창은 전환 메시지나 실제 제어권 변경으로 전환을 이어갑니다. 준비가 안 되면 각 창에서 작업을 마친 뒤 다시 시도합니다. 필수 업데이트는 스스로도 다시 확인합니다. 최소 지원 버전이 높아진 동안에도 동일한 보호를 적용합니다. [현행 업데이트 결정](../product/Overload_UI_Decision_Log_v0.9.md#explicit-app-update) · [운영 및 검수](pwa-updates.md#선택과-적용)

업데이트를 고칠 때는 아래를 다시 확인합니다.

- 새 운동 시작과 업데이트 적용이 겹치는 경우, 여러 창의 상태 확인, 반복 재로드
- 저장하지 않은 입력, 고정 스냅샷·FINISH, 서버 ACK를 받지 못한 요청의 보존
- 새 파일과 이전 파일이 섞이지 않는지, IndexedDB 버전과 이전 캐시 정리
- 네트워크가 끊기거나 자산이 실패한 뒤의 재시도, iPhone Safari와 설치형 PWA 각각의 동작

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
- AuthController.prepareWrite가 소유자 재확인 전후 동일한 요청별 CSRF 준비값을 전달합니다. 첫 소유자 확인과 CSRF 조회는 함께 보내고, 두 결과를 받은 뒤 소유자를 다시 확인해야 쓰기를 보냅니다. clearCsrf 이후 준비값과 늦은 응답은 무효입니다. workout.sync.failed의 LOCAL·SEND·ACK_UNKNOWN·READBACK·EDITOR_CHANGED·AUTO_CLOSED와 recovered의 REPLAY·READBACK을 기존 허용 목록에서 사용합니다. 요청 준비 단계 차단은 운동 HTTP 상태 없이 SEND로 남기므로 서버 로그와 대조해야 합니다.
- 종료 후 정정·삭제·승인 해결은 expectedVersion 계약이며 결과 미확정인 한 건의 고정 요청과 ACK 수신 여부만 meta store에 보존합니다. 상세·변경 이력으로 확인 또는 검토가 끝나면 해당 요청을 폐기합니다. 응답 유실에 따른 자동 재전송이나 버전 올리기는 없습니다. 사용자 재확인은 같은 요청이며 새 변경은 최신 기록을 검토한 명시 선택입니다.
- 종료 후 수행 복구 UI, 요청 경로와 복구 전용 보관은 FRONT에서 제거했습니다. 이전 형식으로 남은 무효 로컬 상태와 복구 요청 메타는 정리 대상이며 재전송하지 않습니다. 이미 확정된 수행과 기록 정정·삭제, 공식 평가 및 변경 이력의 조회 계약은 유지합니다.

### 12.3 편집 권한과 자동 종료

- 한 사용자당 진행 운동 하나이며 한 기기만 편집합니다. 편집 권한 가져오기는 사용자의 최종 승인이고 이전 기기의 응답을 요구하지 않습니다.
- 새 epoch는 서버 최신 확정 상태와 revision 0을 기준으로 시작합니다. 이전 권한의 로컬 상태는 이전·병합·재사용하지 않습니다. 같은 기기가 권한을 다시 얻어도 서버 확정 상태에서 시작합니다.
- 서버가 권한 상실이나 FINISHED·AUTO_CLOSED를 확정하면 활성 편집을 중단하고 미확인 원본을 분리합니다. 네트워크 오류·타임아웃·일시적 서버 오류 동안에는 보호를 유지합니다.
- 권한을 잃었는데 최신 상태를 읽지 못하면 운동 화면을 읽기 전용으로 둡니다. 열려 있던 숫자 선택창은 [`EntryPause`](../../src/components/entry-pause.ts)로 이유를 보여 주고 적용만 막습니다. 비활성 `fieldset` 안의 창은 닫기 버튼도 눌리지 않으므로, 선택창이 열려 있는 동안에만 `fieldset`을 풀고 닫히면 다시 잠급니다. 이때 창 뒤의 입력은 모달 때문에 닿지 않고 컨트롤러도 저장을 거절합니다. [화면 동작](../product/ui-ux.md#workout-read-only) · [회귀 검사](../../tests/settings-reload.test.mjs)
- 일반·내부 개발 계정의 24시간 만료와 경합 보호는 세션 API를 따릅니다. 공개 데모의 체험 운동은 이 절의 저장·복원 대상이 아닙니다. AUTO_CLOSED에는 마지막 서버 확정 수행을 보존합니다. 이 기기에서 편집하던 운동의 AUTO_CLOSED를 확인하면 홈으로 돌아가며 마감 이유를 Toast로 안내합니다.
- 타이머는 기준 시각/누적 시간으로 복원하고 매초 저장·송신하지 않습니다.

<a id="workout-handoff-front-status"></a>

### 12.4 운동 세션 기기 인계

- [최종 승인된 화면](../product/ui-ux.md#workout-session-handoff)은 홈의 명시적 이어가기와 서버가 확인한 다른 기기의 ACTIVE 상태를 함께 요구합니다. 열린 인계 화면은 보이는 동안 온라인에서 15초 간격 및 화면 복귀·재연결 시 기존 상세 API를 조회합니다. 조회로 확인한 종료는 홈으로 처리합니다. 이 조회는 편집 기기의 실시간 접속 상태나 새 저장·만료 갱신을 의미하지 않습니다.
- 인계는 기존 takeover API와 `writerEpoch`를 사용합니다. 요청을 IndexedDB에 고정한 뒤 전송합니다. POST 응답 유실·타임아웃 시 인증 계정과 연결이 유효하면 같은 세션의 상세를 조회합니다. 현재 기기의 새 편집권과 ACTIVE 상태가 확인되면 서버 확정 상태를 적용해 운동을 이어갑니다. 결과 미확정 시 공통 모달의 `다시 시도`로 같은 고정 요청을 보냅니다. [세션 API](../../../overload-server/docs/api/workout-sessions.md)
- 인증·계정·데이터 세대·세션·기기·epoch와 세션 버전을 대조합니다. 계정 전환·실제 연결 단절 시 편집권 부여를 차단하고, 이미 확인한 세션보다 오래된 응답은 폐기합니다. 같은 인계 요청의 중복 적용은 서버의 epoch 확인과 클라이언트 편집 잠금으로 차단합니다.
- 현재 서버에서 확인한 편집 기준과 분리할 미확인 원본을 IndexedDB의 같은 트랜잭션으로 정리합니다. 기존 서버 스냅샷은 권한 검사와 유효 운동의 복원 기준으로 사용합니다. 1-3 복구 대상 목록, 종료 후 재전송과 이전 권한의 로컬 수행을 새 epoch로 옮기는 경로는 제거했습니다. 과거에 서버에 확정된 복구 수행과 변경 이력은 기록에서 읽습니다.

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

현재 실제 계정 화면은 [통계 overview·성장·기간 계약](../../../overload-server/docs/api/statistics.md#화면에서-쓰는-방법)을 따릅니다. 통계·일정은 기존 AuthController/AuthApi의 온라인 전용 transport를 통과하며 IndexedDB/SW에 응답을 캐싱하지 않습니다. 운동 현황은 공통 기간을 쓰며 주간 근육 통계는 독립적인 주간 기간을 사용합니다. WORK E에서 이번 주를 기본으로 이전/다음·달력을 지원합니다. 유산소 실제/계획 시간은 같은 선택 기간의 응답에서 표시합니다. 표시용 합산을 완료 판정·새 달성률이나 Backend 집계 정책으로 바꾸지 않습니다.

#### 근육 집계와 날짜 표시

- 전면/후면, 밀기·당기기·하체, 부위는 서버가 원본 세트에서 각각 계산한 결과를 씁니다. 화면에서 세부 근육의 값을 더해 상위 분류를 만들지 않습니다. 세부 근육 기여는 주동근 1.0, 보조근 0.5입니다. [ST-24~31](../../../overload-server/docs/product/Overload_Statistics_and_Tracking_Design_Specification_v1.4.md#4-근육별-세트-집계)
- 주간 근육 계획은 선택한 프리셋의 반복 월~일, 주간 근육 통계는 선택한 주의 실제와 당시 계획입니다. 서로 바꿔 쓰지 않습니다. 분류가 없거나 확인이 필요한 값은 0으로 바꾸지 않습니다.
- 운동 현황은 요약·추이·달성·유산소가 기간 하나를 함께 씁니다. 월간 이력의 달과 검색 상태는 따로 두고, 검색을 풀면 보던 달로 돌아갑니다.
- 홈과 기록의 날짜 기호는 같은 판정 함수를 씁니다. 근거가 부족하거나 아직 오지 않은 날은 중립으로 표시합니다. [달성 결정](../product/Overload_UI_Decision_Log_v0.9.md#flexible-weekly-achievement)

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

실제 서버와 연결하는 검사는 일회용 DB에서 실행합니다. 동기화, 계정 경계, 종료, 유산소, 휴식, 성장, 기록 검색, 기기 인계 검사가 있습니다. [실행 명령](../../../overload-server/docs/engineering/test-environment.md#v62-자동-테스트와-일회용-브라우저-fixture)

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
| `npm run lint` · `node node_modules/typescript/bin/tsc -b` | ESLint·TypeScript. 제품 코드, 빌드 설정, 검수용 화면과 검사 데이터를 함께 검사합니다. 동일 입력을 `npm run build`가 이미 타입 검사했다면 증거 재사용 |
| `Measure-Command { npm run test:fast }` | PowerShell 실제 경과 시간. Node 자체 시간·개별 테스트 누적·빌드 캐시 조건도 별도 기록 |

FAST는 계산, 데이터 보호, API 해석과 화면 출력이 맞는지 짧은 시간에 확인합니다. heavy는 실제 Chrome에서 조작, 화면 전환, 저장과 앱 업데이트를 확인합니다. Chrome이 필요 없는 확인은 FAST에 둡니다.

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

#### 검사 작성과 유지 기준

- 실패는 제품 결함과 검사 문제로 먼저 구분합니다. 현재 확정된 동작이면 제품을 고치고, 바뀐 화면이나 폐기된 동작을 확인하던 검사는 현재 동작으로 고치거나 지웁니다.
- 다시 돌려서 통과한 검사도 원인을 찾습니다. 앱이 같은 요청을 두 번 보내는 것처럼 실제 결함이 가끔만 드러나는 경우가 있습니다.
- 화면이 준비되기를 기다릴 때는 확인할 상태를 조건으로 기다립니다. 그리기와 움직임이 끝나기를 기다릴 때는 [`page-settled.mjs`](../../tests/fixtures/page-settled.mjs)를 사용합니다. 고정 시간 대기는 아무 일도 일어나지 않음을 확인하거나 실제 시간이 흘러야 하는 경우에만 사용합니다.
- 오늘 날짜와 요일에 기대값이 달라지는 검사는 날짜를 고정하거나 오늘을 기준으로 기대값을 계산합니다. 월요일에만 통과하는 검사를 만들지 않습니다.
- 검사용 Chrome은 [`chrome-executable.mjs`](../../tests/fixtures/chrome-executable.mjs)의 `headless` 옵션으로 실행합니다. PC의 애니메이션 설정과 소리 장치에 따라 결과가 달라지지 않습니다.
- 건너뛰는 검사를 남기지 않습니다. 예외는 서버 저장소가 옆에 없을 때 건너뛰는 `production-csp.test.mjs`뿐입니다. 이전 배포판과 비교하는 검사와 환경변수 분기는 만들지 않습니다.
- 검수용 화면과 검사 데이터는 제품 타입을 그대로 사용합니다. [`tsconfig.review.json`](../../tsconfig.review.json)이 `tests`와 `scripts/review`의 TypeScript 파일을 검사하므로 제품 타입을 바꾸면 함께 고칩니다.
- 회귀 검사는 실패가 없고 위 예외 외에 건너뛴 검사가 없을 때 통과로 기록합니다.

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

1. 승인된 시안, [UI/UX 명세와 Decision Log](../product/ui-ux.md), [Visual Theme Spec](../product/Overload_UI_Visual_Theme_Spec_v0.9.md), 관련 개발·검토 환경 문서를 확인합니다. 확정 정책 사이의 충돌과 처리 결과를 기록하고, 제품 결정이 필요한 미확정 사항은 사용자에게 확인합니다.
2. 실제 React UI를 구현합니다. 승인된 정보 구조·화면 이동·문구·상태와 [T01 공통 기반](#87-v09-적용-범위와-구현-상태)을 적용합니다. 로딩·빈 상태·오류·긴 텍스트·접근성에 필요한 보완은 검토 결과에 기록합니다.
3. 기존 검토 환경에서 PC와 같은 사설 Wi-Fi/LAN의 iPhone Safari로 시연합니다. 접속 경로, 시안 반영 범위, 합성 데이터, 조작, 보완 및 미구현 범위와 검증 결과를 제공합니다.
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

화면만 확인할 때는 [화면 Preview](#common-preview), 실제 앱을 써 볼 때는 [공통 4175](#review-4175)를 사용합니다.

- 기존 검토 서버·설정·주소·포트를 우선 사용합니다. 사설 LAN 접속에는 기존 `server.host: true` 또는 해당 검토 모드의 LAN 바인딩을 적용합니다. 공통 게이트웨이의 사설 IPv4는 `--lan`에 지정합니다. 합성 `review:lan`은 별도 실행 경로입니다. 피드백마다 서버·DB·계정을 다시 만들지 않습니다. UI 변경은 같은 환경에 반영하고 필요한 경우 프런트엔드만 재시작합니다.
- 사용자의 최종 UI 승인이 없거나 피드백이 남아 있으면 사용자 검토 환경을 유지하고 중간 커밋을 하지 않습니다. 검증에 사용한 별도 일회용 프로세스는 [AGENTS.md의 정리 규칙](../../AGENTS.md#local-process-cleanup)을 적용합니다. 최종 종료 시 실행 소유권·PID·포트를 확인하고 해당 환경의 안전 종료 경로를 사용합니다. [테스트 환경 안내](../../../overload-server/docs/engineering/test-environment.md#종료와-보존)
- Backend·DB 변경을 포함하면 변경 범위를 먼저 확인합니다. 기존 환경의 Backend 버전, DB 스키마, 실제 Flyway 이력, 데이터·계정 상태와 호환성·보존 여부를 확인합니다. 승인·백업·복구 조건을 충족한 뒤 승인된 변경만 반영하고, 적용 결과와 코드·데이터 일치를 검증한 상태로 PC와 iPhone에서 시연합니다. 보존 DB의 재개·마이그레이션·데이터 변경에는 기존 별도 승인 절차를 적용합니다. UI 전용 작업은 프런트엔드에서 검토합니다. [테스트 환경 안내](../../../overload-server/docs/engineering/test-environment.md)

<a id="review-4175"></a>

#### 공통 4175 PWA 검수

PC는 `http://127.0.0.1:4175/`, 같은 Wi-Fi의 iPhone은 신뢰한 검수 인증서로 4176 HTTPS를 사용합니다. 실행, 종료, 옵션은 [공통 검수 실행 안내](../../scripts/review/COMMON-REVIEW.md)에만 적습니다. 이미 실행 중이면 `npm run review:common -- status`와 `GET /api/v1/health`를 확인해 기존 계정과 데이터를 재사용합니다.

공통 환경은 실제 앱과 Spring을 사용합니다. 쓰기를 확인했다면 만든 시험 데이터만 정리합니다. 오류, 중복, 응답 유실은 [일회용 실행](../../../overload-server/docs/engineering/test-environment.md#v62-자동-테스트와-일회용-브라우저-fixture)에서 확인합니다. HTTPS에서는 Web Locks로, 사설 HTTP 주소에서는 [IndexedDB 편집 잠금](../../src/features/workout-local/review-lock.ts)으로 여러 창의 동시 편집을 막습니다.

#### 실제 API 연동과 통합 검증

별도 지시가 없으면 해당 기능의 실제 API 연결은 명시적 UI 승인 뒤 시작합니다. 계약 조사와 UI 구조 설계는 승인 전에 할 수 있습니다. 승인된 기존 격리 환경과 전용 데이터를 우선 사용하고, 식별 가능하고 재실행 가능한 표본을 준비합니다. 브라우저에서 표시·저장·수정·오류·충돌·재조회·새로고침과 인증·세대·IndexedDB·동기화 보호를 검증합니다. 실제 앱 경로에 합성 응답이 유입되는지도 확인합니다. 필요한 연동·통합 검증을 마친 뒤 위의 안전 종료와 로컬 커밋 단계로 진행합니다.

| 상태 | 완료 기준 |
| --- | --- |
| A. UI 구현 완료 | 승인된 시안과 테마에 맞게 구현했고 현실적인 Mock으로 시연할 수 있습니다. |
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
- 시안 밖에서 보완한 요소, 정책 충돌 처리, Mock 시연 경로와 단계 A~D 상태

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

## 20. 추가 결정이 필요한 항목

확정되지 않은 항목은 임의로 정하지 않습니다. 정해지면 Decision Log, 타입, 테스트에 반영합니다.

- 새 세트 유형과 개인 최고 기록의 범위
- 중량 정밀도와 수치 상한을 지금보다 넓힐지 여부

---

## 21. 참고 문서

- [React Documentation](https://react.dev/)
- [TypeScript Documentation](https://www.typescriptlang.org/docs/)
- [Vite Documentation](https://vite.dev/guide/)
- [MDN Progressive Web Apps](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- [WebKit Blog](https://webkit.org/blog/)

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
