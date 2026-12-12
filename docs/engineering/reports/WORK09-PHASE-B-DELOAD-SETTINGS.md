# WORK 09 Phase B · 디로딩 설정 및 사용자별 적용률

2026-12-12~13 KST · v0.8.1 사용자 검수본 · 안 2

## Summary

계정·운동 세대별 `deload_policies`에 네 가지 수치를 저장한다. 행이 없으면 버전 0과 확정 기본값을 읽고, 첫 변경에 저장 행을 만든다. V74는 기존 계정이나 개인 데이터를 갱신하지 않는다. 분석 토글과 epoch는 기존 `deload_analysis_versions`를 사용한다. 수치는 별도의 버전과 사용자 행 잠금으로 한 번에 저장한다. 전체 운동 데이터 초기화·공개 체험 복원·회원 탈퇴는 기존 세대 정리 경로에서 해당 행을 삭제한다. 일반 로그인·앱 업데이트에는 저장값을 유지한다. [API](../../../../overload-server/docs/api/deload-analysis.md#put-apiv1deload-analysispolicy) · [V74](../../../../overload-server/src/main/resources/db/migration/V74__add_deload_policies.sql)

| 설정 | 기본값 | 범위와 조작 단위 |
|---|---:|---|
| 추천 분석 | ON | 독립 토글 |
| 권장 유효 주수 | 8주 | 4~12주, 1주 |
| 웨이트 중량 | 85% | 50~95%, 5%p |
| 유산소 시간 | 50% | 25~75%, 5%p |
| 유산소 속도 | 85% | 50~95%, 5%p |

- 추천은 기존 확정 누적을 계정별 목표와 비교한다. G4 산식·기존 epoch·저장된 주간 평가와 수동 시작 자격은 같은 경계를 사용한다. 따라서 주수 변경은 과거 평가 재계산을 요구하지 않는다. 홈·상세·설정은 같은 목표와 정확한 분수로 50·75·100% 색 경계를 적용한다. TEST의 표시용 6주는 실제 추천 계산과 독립이다. [분석 판정](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadAnalysisQuery.java) · [PWA 표시](../../../src/features/deload/presentation.ts)
- 기존 엔진에 독립 감량 비율 세 개를 전달한다. 장비별 내림·맨몸 추가 부하·어시스트·소중량 규칙, 세트 50%·홀짝 반복 보정, 압축 상한·선정 및 권장 7일·최대 10일과 종료·복귀는 그대로 적용한다. 유산소 강도가 있는 거리는 조정된 시간과 SPEED/PACE에서 파생하며, 강도가 없으면 시간의 명목 적용률을 쓴다. [감량 계산](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPlanGenerator.java) · [기간 API](../../../../overload-server/docs/api/deload-periods.md#자동-편성-경계)
- 최초 시작과 방식 재선택의 토큰에 감량 규칙 버전과 실제 비율을 연결했다. 저장된 성공 요청을 먼저 찾고 감량에 영향이 없는 권장 주수는 토큰에서 제외한다. 진행 중 새 방식·불러오기는 최신 비율을 사용한다. 기존 루틴·보관·배정·사용자 편집·실제 기록과 일반 원본·승인 중량은 자동 변경 대상에서 제외한다. [최초 시작](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadPeriodService.java) · [재선택·불러오기](../../../../overload-server/src/main/java/com/overload/overload_server/deload/DeloadTemporaryPlans.java)

## UI & Review

- 실제 앱은 **설정 → 디로딩 설정**에서 공통 하위 페이지를 연다. 분석·웨이트·유산소·기간 카드에 수치와 적용 의미를 표시하며, 직접 완료 당일의 조건부 **일반 모드로 복귀**를 유지한다. 분석을 끈 상태에서도 수치를 편집할 수 있다. [설정 컴포넌트](../../../src/features/deload/DeloadAnalysisSettings.tsx) · [화면 계약](../../product/ui-ux.md#work09-deload-settings-ux)
- 웨이트 도움말은 좁은 화면에서 장비별 내림·맨몸·보조 중량과 반복 보정을 함께 읽을 수 있도록 카드 안에서 펼치는 설명으로 제공한다.
- **편집**에서 숫자 휠이나 직접 입력을 사용한다. **기본값 복원**은 초안에 반영되고 **변경 사항 저장**으로 확정한다. 오류 시 초안을 유지한다. 동시성 충돌이나 응답 유실에서는 **최신 설정 확인**으로 서버 결과를 확인하고 필요한 경우 검토 후 다시 저장한다. 현재 계정·세대 안에서만 초안을 사용한다.
- [일반 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings), [디로딩 모드 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings&deloadSettings=active), [완료·복귀 Preview](http://127.0.0.1:4175/common-ui-preview.html?fixture=routine&tab=settings&deloadSettings=completed)에서 **디로딩 설정**을 연다. 제품 컴포넌트에 합성 transport를 연결하며, **다음 수치 저장 응답**에서 실패·충돌·응답 유실을 선택할 수 있다. Preview 변경은 메모리에 저장한다.

## Validation

| 결과 | 범위 |
|---|---|
| PASS | 최종 v0.8.1 PWA FAST 723/723, 명령 33.6초. 분석 DTO와 정확 분수 게이지, 인증된 transport의 수치 저장 요청을 포함한다. |
| PASS | Chromium 공통 Preview 2/2, 최종 명령 9.8초. 320·393·1280px, 분석 OFF에서 편집, 네 수치 저장, 충돌·실패·응답 유실, 기본값 복원, 초안 이탈 확인, 완료 후 테마 복귀와 WORK 03 게이지를 검증했다. |
| PASS | 실제 제품 셸과 합성 인증/API를 연결한 WORK 09 Chromium 1/1, 최종 명령 9.0초. scoped PUT의 정확한 본문, 설정 메인 복귀와 초점 복원, 재진입 시 저장값을 검증했다. |
| PASS | 공통 4175에 배포된 Preview 번들의 WORK 09 Chromium 1/1, 명령 3.6초. 같은 시나리오에서 실제 인증/API 요청이 없음을 확인했다. |
| PASS | 별도 선택 업데이트 Chromium 1/1, 18.4초. 검증된 Service Worker를 통한 선택 업데이트를 적용했다. |
| PASS | 서버 디로딩 단위 97/97, JUnit 누적 2.7초. 기존 장비·홀짝·압축·유산소 목표에 기본값을 사용하고, 별도 비율 및 그에 따른 거리, 권장 목표의 정확 판정을 확인했다. |
| PASS | 격리 PostgreSQL 집중 범위 211건. 첫 실행에서 210건이 통과했고, 스키마 테이블 목록의 V74 누락으로 실패한 계정 가입 사례는 인벤토리 갱신 후 같은 클래스 14/14로 재확인했다. 첫 서버 명령 408.0초, 계정 재검증 56.8초. 계정/세대·기본값·범위/단위·충돌, 오래된 미리보기, 동일 START 재확인, 최신값의 재선택·불러오기와 보관 경계·기존 배정 및 공개 체험 세대 정리를 포함한다. |
| PASS | V73 공통 볼륨 백업 651,728바이트를 확보하고 네트워크가 없는 일회용 PostgreSQL 18.6에서 복원했다. 복제본에서 기존 51개 테이블 지문과 V1~V73이 일치했고 V74 적용 후 기존 테이블 지문은 동일하며 새 정책은 빈 테이블임을 확인했다. 복원·적용 비교 6.5초. |
| PASS | 변경 파일 ESLint 및 TypeScript를 포함한 로컬 프로덕션 빌드. 빌드 명령 24.4초. 로컬 v0.8.1 릴리스 `9804521128bfce6fcf4db623`의 정적 파일 34개 해시를 대조했다. 기존 PostCSS 경고와 번들 크기 경고가 출력됐다. |

WORK 07의 영향 범위 검증을 적용했다. 기존 디로딩 엔진·생명주기·분석 회귀를 재사용해 이번 설정 경계와 확인했다. 공통 실제 계정 로그인 대신 합성 브라우저 또는 일회용 PostgreSQL 사용 후 기존 정상 종료 절차를 따랐다. 전체 PWA/Chromium·서버·PostgreSQL 회귀는 이번 범위 밖이다. 실기기 iPhone Safari 및 설치형 PWA는 사용자 검수 대기다. [WORK 07](WORK07-TEST-OPTIMIZATION.md#2026-12-12-최종-승인) · [WORK 08](WORK08-PHASE-A-SESSION-AUDIT.md#work08-closeout)

## Version & Deployment

- 2026-12-12 23:58 KST에 v0.8.0 → **v0.8.1**을 적용했다. 패키지·잠금 파일의 루트 앱 버전이 일치한다. 기존 전용 데이터셋으로 실행한 [PC 4175](http://127.0.0.1:4175/)와 [LAN HTTPS 4176](https://192.168.0.3:4176/)의 공개 Smoke에서 Spring Health UP, 앱 최신 v0.8.1, 최소 v0.4.1을 확인했다. 실제 공통 HTML·진입 JS/CSS·worker·`release.json`은 같은 배포 릴리스 `29ba866cead985932a71ca41`이다. 두 출처에서 현재 정적 파일 34개와 보존한 v0.8.0 진입 자산 2개의 SHA-256을 확인했다.
- v0.8.0 및 v0.4.1 헤더에 필수 업데이트를 요구하지 않고, v0.4.0만 기존 최소 지원 기준 미만으로 반환한다. 분석 조회는 응답 필드만 추가했고 토글·기간 요청 형식은 유지한다. 미리보기 토큰 형식이 바뀌므로 배포를 가로질러 열어 둔 최초 시작·재선택 미리보기는 다시 확인한다. 성공한 요청 복구를 유지한다. 권장 업데이트는 선택형이고 로컬 초기화가 필요 없다.
- 기존 PostgreSQL 18.6 클러스터·named volume을 재사용했다. 실제 Flyway V74 성공과 기존 73건의 체크섬 일치를 확인했다. 원본 루틴·배정·승인 중량·수행·기간·분석 누적 근거와 인증 세션을 포함한 **기존 51개 테이블 지문이 일치**했고 새 정책 행은 0건이었다. 백업 SHA-256은 `CD23A0578E5C74B99B7D9F2CC18D22AA6AE7DA39D995626B50FA5A1A0BF67967`이다.

## Notes

- [Phase A 근거](WORK09-PHASE-A-DELOAD-SETTINGS-AUDIT.md)의 안 2를 적용했다. 수치 편집과 독립 토글을 같은 응답으로 읽고 서로 다른 버전으로 저장하도록 구성했다. DB 설정 행 부재는 새 세대와 기존 미변경 계정에 동일한 기본값을 제공한다.
- [제품 명세](../../product/Overload_Deloading_Design_Specification_v1.8.md#work09-deload-policy), [UI 결정](../../product/Overload_UI_Decision_Log_v0.9.md#work09-deload-settings-decision), [UI/UX](../../product/ui-ux.md#work09-deload-settings-ux), [분석·설정 API](../../../../overload-server/docs/api/deload-analysis.md#put-apiv1deload-analysispolicy), [기간 API](../../../../overload-server/docs/api/deload-periods.md), [스키마](../../../../overload-server/docs/database/schema.md#v74-계정별-디로딩-수치-설정), [ERD](../../../../overload-server/docs/database/erd.md), 양쪽 현황을 갱신했다.
- 작업 기준은 PWA `main` `98f1942`(로컬 추적 `origin/main`과 동일), 서버 `main` `592a8fc`(`origin/main`보다 1개 앞섬)다. 양쪽 HEAD와 인덱스를 유지했다. 작업 트리에는 Phase B의 소스·검증·문서 변경과 기존 Phase A 보고서가 있다. 검수 로그·백업·빌드 산출물은 저장소에서 추적하지 않는 경로에 보관했다.
