# WORK 20 Phase A · 공개 전 통합 점검

2026-12-16 KST · 공개 목표 2026-12-20 · 개인 서버 기반 무료 공개 테스트베드

**판정은 공개 보류다.** 운영 인프라, 파기 및 복원 원장, 실제 이용할 외부 공급자 계약, 콘텐츠 권리를 확인해야 한다. 현재 소스에서 공개 경로와 관련된 Tomcat 및 PostgreSQL 보안 수정도 확인했다. 공개 DEMO와 운동 영상은 각각 출시 조건을 충족한 범위에서만 켠다.

| 기준 | 확인 범위 |
| --- | --- |
| Frontend | `89a3a5e`, 앱 v0.13.2. 이전 격리 검수 릴리스 `016392d7ae8a49b78938affe`와 보호 자산 35개 및 남아 있는 정적 산출물의 구성 대조. 4175·4176·3000·15184의 v0.13.2 배포는 보류 상태다. [WORK 19-R02](WORK19-R02-NOTICES-COMMON-UI.md) |
| Backend·DB | `4af79cc`, 최신 소스 migration V80. Gradle runtime 의존성 해석, 코드 및 설계 점검이다. 로컬의 이전 JAR은 Spring Boot 4.1.2로 현행 4.1.3 판정에서 제외했다. 운영 Flyway 이력·DB 이미지·데이터에는 접근하지 못했다. [Backend 현황](../../../../overload-server/docs/engineering/backend.md#11-현재-개발-현황) · [V80](../../../../overload-server/src/main/resources/db/migration/V80__add_notices_and_account_reads.sql) |
| 재사용 근거 | WORK 17의 DB·계정·PWA 복원 검증, WORK 18의 전용 DEMO 회귀, WORK 19의 가입·평균 BPM 처리, R01의 공지·읽음, WORK 11의 구조화 로그 검증을 사용했다. 모두 당시 코드와 검수 환경의 근거다. [WORK 17](WORK17-DATABASE-RECOVERY.md) · [WORK 18](WORK18-PUBLIC-DEMO.md) · [WORK 19](WORK19-LEGAL-AND-SIGNUP.md) · [R01](WORK19-R01-NOTICES.md) · [WORK 11](WORK11-PHASE-C-FAULT-TRACE-VALIDATION.md) |
| 운영 증적 | 운영 호스트의 실효 설정, 공급자 계정 및 계약·요금제, 운영 로그·파기 이력, DNS·프록시·DB 설정과 외부 접근 제한은 확인 불가다. 이 표의 코드·검수 근거는 운영 적용 증적에 포함하지 않는다. |

## 공개 전 필수 해결

| 항목과 위치 | 확인한 사실과 실제 영향 | 완료 조건과 변경 범위 |
| --- | --- | --- |
| **S1 · 런타임 패치** · Boot 4.1.3, embedded Tomcat 11.0.27, `compose.yaml`의 PostgreSQL 18.6 및 WORK 17 복구 도구 | Tomcat 11.0.27은 HTTP/2 자원 고갈·비동기 응답 혼선의 영향 버전이다(`CVE-2026-137918`, `CVE-2026-136989` 등). Tomcat 직접 HTTP/2·h2c와 관련 비동기 사용이 실효 조건이다. AJP·WebDAV·클러스터용 권고는 활성화 근거가 없으므로 제품 노출로 판정하지 않았다. PostgreSQL 18.7은 18.6 이후 서버 보안 수정과 실제 쓰는 `pg_dump`·`pg_restore` 수정(`CVE-2026-116318`, `CVE-2026-116314`)을 포함한다. 백업 서명·등록·해시·별도 대상과 DB 비공개가 공격면을 줄인다. [Apache Tomcat 권고][tomcat] · [PostgreSQL 18.7 보안 공지][pg] · [복구 도구](../../../../overload-server/scripts/database-recovery.mjs) | 검증 시점의 패치 계열인 Tomcat 11.0.30 이상 호환 버전과 PostgreSQL 18.7 이상 같은 메이저 보안판을 기준으로 배포 BOM·이미지·백업/복원 실행 도구를 맞춘다. 실행 JAR·이미지 digest와 SQL 역할을 확보하고 게이트웨이 및 WORK 17 복원 집중 검증을 별도 승인 범위에서 실행한다. Flyway V80 정책·DDL 변경을 전제로 하지 않는다. |
| **S2 · 실제 공개 경계** · Cloudflare/Caddy/Spring/DB | 저장소의 운영 절차에는 Full (strict), 전용 원본 mTLS, 원본 방화벽, 신뢰 Caddy IP, 관리 경로 제외가 있다. 실제 사용 중인 구성은 미확인이다. 미적용 시 원본 직접 접속으로 차단·요청 제한을 우회하거나 DB·관리 포트가 노출될 수 있다. Caddy 예시에서 앱 정적 경로 전체의 CSP·Referrer-Policy·HSTS와 Edge 캐시 정책의 실효 여부도 증명되지 않았다. [운영 배포 절차](../../../../overload-server/docs/engineering/auth-deployment.md) · [Cloudflare 원본 인증][aop] | 공개 호스트·원본 접근 제한, ACME 갱신, HTTPS·보안 쿠키, 교차 출처 비허용, 운영 헤더, `/api`·OAuth·인증/미디어 캐시 우회, 비공개 관리 포트와 DB 역할을 짝지어 확인한다. SPA와 PWA 업데이트·OAuth 왕복이 동작하는 정책으로 적용한다. 배포 설정·운영 검증 범위다. |
| **S3 · 공개 요청 한도와 비밀 경계** · OTP·DEMO·공지·파일·정적/버전 API 및 운영 CLI | OTP에 이메일/IP·목적별 버킷과 시도 한도, 영상에 PLUS 계정 한도, 진단에 별도 제한이 있다. 모든 API에 공통 요청량·본문·연결 한도가 적용되는 운영 증적은 없다. 개인 서버에서 부하나 메일 요금·전송 한도가 다른 사용자에게 영향을 줄 수 있다. 현행 추적 파일의 형식 탐색에서는 활성 비밀이 확인되지 않았으며 운영 환경·과거 이력·무시된 비공개 파일의 상태는 미확인이다. 공지 CLI와 복구 CLI는 Docker·DB 운영 권한으로 실행한다. [OTP](../../../../overload-server/docs/engineering/email-otp.md) · [공지 CLI](../../../../overload-server/docs/api/notices.md) · [복원 권한](../../../../overload-server/docs/engineering/database-recovery.md) | 신뢰 프록시에서 경로별 IP·동시 연결·요청 크기/시간 제한과 경보를 두고, OTP 평균량 및 공급자 총 한도를 운영 기준으로 정한다. 세션·공지 읽음을 보호하면서 제한 응답과 공유망 정상 이용을 검증한다. DB 앱·마이그레이션·백업/원장·공지 운영 권한과 Docker 접근을 분리하고, 키를 서버 전용 secret·별도 암호화 키 저장소에 둔다. 번들·정적 루트·로그에는 검사용 지문과 키 존재 여부만 확인 방식으로 남긴다. |
| **P1 · 7일·30일 로그 파기** · Spring Logback, Caddy/Cloudflare, 콘솔·진단·JVM 오류 파일 | `common-review`/`ops-file` 백엔드 파일에는 활성 파일과 6개 UTC 일자 보존 설정이 있고 일반 실행은 구조화 stdout이다. WORK 11의 파일 관리와 일부 30일 경로는 검수 런처의 설정이다. 운영의 stdout·Edge·호스트·지원 도구·전송 저장소에 대한 실제 파기 근거가 없다. 구조화 로그에 요청 ID·시각 등 연결 가능한 정보가 남을 수 있다. [Logback](../../../../overload-server/src/main/resources/logback-spring.xml) · [검수 로그 보존](../observability.md#저장-경로와-보존) · [개인정보 처리방침 §3](../../product/legal/OVERLOAD-PRIVACY-v1.0.md) | 일반 운영·오류 7일, 별도 장애 진단 30일에 해당하는 경로·저장 계층·시계를 사전에 정한다. 현재 파일, 압축본, 컨테이너 로그, 회전·오브젝트·스냅샷을 모두 포함하고 인증·운동 원문은 제외한다. 만료된 표본의 접근 불가와 삭제 성공·실패 경보, 시작·중단 뒤 보정, 권한을 입증한다. 운영 설정과 파기 증적 범위다. |
| **P2 · 법정 접속기록** · 개인정보를 조회·반출·복원하는 운영자(DB/호스트/지원) | 개인 운영·무료 여부와 별개로 업무 목적으로 회원정보를 운영하는 개인정보처리자라는 전제에서 개인정보처리시스템의 기록 의무를 적용하는 것이 타당하다. 일반 HTTP 요청 ID만으로는 처리자, 처리 대상 및 업무를 입증하기 어렵다. 고시 제8조는 원칙 1년 이상, 5만 명 이상·고유식별정보/민감정보 처리 등 2년 이상 요건을 둔다. 2026년 7월 시행 개정본의 접속기록·다운로드 점검은 내부 관리계획에서 주기·방법·사후조치를 정해 이행한다. [보호법 §29][pipa] · [안전성 고시 제2·5·8조][safeguards] · [PIPC 2026 작성지침][pipc] | 일반 이용 로그와 분리한다. 개인별 운영자/권한, 접속 일시·접속지·대상 식별값·수행 작업 및 다운로드/복원 사유를 최소 수집하고 위·변조를 막는다. 서비스 DB·복구 저장소·문의함 중 적용 자산과 기록 주체, 민감정보 처리 및 규모에 따른 기간, 권한 부여·변경·말소 이력(해당 의무 적용 시 3년), 정기 샘플 점검과 만료 파기를 확정한다. 월 1회는 운영 권장 주기로 채택할 수 있다. 정보주체 자신의 정상 서비스 이용은 일반 로그의 필요성과 별도로 판단한다. 운영자 접근·감사 시스템 범위다. |
| **P3 · 백업·복제본 최대 30일** · 앱 DB, 제어 DB, 스냅샷 및 복원본 | 등록 시점·해시·계보·원장 위치와 30일 이내 조건으로 복원 자격을 제한한다. 코드에 운영 파일·오브젝트 버전·원격 복제본의 물리 파기 실행 근거가 없다. WORK 18 문서에는 평문 인증 데이터가 있었던 V71 검수 DB를 보존한 기록이 있다. 현재 존속·접근·파일 상태는 미확인이다. [WORK 18](WORK18-PUBLIC-DEMO.md#초기화와-현행화) · [DB 운영 절차](../../../../overload-server/docs/engineering/database-recovery.md) · [보호법 §21·시행령 §16][decree] | 매일 암호화 백업과 독립 키 보관, 소유자·저장소·복원 자격·파기 이력을 연동한다. 실패·미등록 덤프, 복제본, 임시 복원본, 오브젝트 버전과 로컬/오프사이트 사본의 파기를 확인한다. 운영 복원·공개 경로에서 구 검수 보존본을 제외하고 그 보존·파기 근거와 승인 권한은 별도로 처리한다. 복원기 30일 거절과 실제 잔존 0건을 별개 증거로 제출한다. |
| **P4 · 복원 원장 최신성·목적/기간·체크포인트** · `recovery_guard`, `RecoveryBoundary` | 계정 UUID·내부 버전·거래 유형은 최소화되어 있으나 다른 기록과 연결 가능한 개인정보로 취급한다. 현행 검증이 원장 전체의 연속성에 의존한다. 운영 보호 스위치는 명시해야 하며 기본값은 `false`다. 오래된 제어 DB를 최신으로 오인하거나 거래 행을 일괄 만료하면 삭제·이전 인증이 재노출될 수 있다. [원장 구현](../../../../overload-server/scripts/recovery/control.sql) · [운영 복구](../../../../overload-server/docs/engineering/database-recovery.md) · [보호법 §15·21·29][pipa] | `OVERLOAD_RECOVERY_REQUIRED=true`, 격리·동기 내구성, 권한·독립 최신 증거 및 복구 시 실패 차단을 먼저 확정한다. §29 안전조치 필요 범위와 §15(1) 제2·4·6호 해당 근거를 목적별로 검토·문서화하고 보존 기한과 예외·파기 증적을 정한다. 계보 체크포인트는 아래 순서를 승인한 후 구현한다. 원장·복원 CLI·운영 저장소가 변경 범위다. |
| **P5 · 운동 논리 삭제·탈퇴 후 잔존·권리행사** · 운동 기록 tombstone 및 정정 전후, OTP·오프라인·메일함 | 초기화와 탈퇴는 운영 DB에서 물리 삭제를 적용하며 V80 공지 읽음은 계정 FK로 정리한다. 개별 삭제는 tombstone/정정 원본을 보존하고 최종 파기 기한은 확인되지 않았다. 삭제 조치 후에도 목적별 공유 OTP 제한, 별도 로그·원장·백업, 공급자 메일, 다른 오프라인 기기 및 이용자 다운로드는 남을 수 있다. 현행 문의·권리행사 회신함의 국가·보존 및 처리 증거도 미확인이다. [운동 기록 API](../../../../overload-server/docs/api/workout-sessions.md) · [탈퇴 API](../../../../overload-server/docs/api/account-withdrawal.md) · [처리방침 §3·4·12](../../product/legal/OVERLOAD-PRIVACY-v1.0.md) | 삭제일 기준으로 목적·운동 정합성에 필요한 보존을 제한하고 이후 내용·정정 사본을 파기한다. 부활 방지에 필요한 최소 식별표지와 콘텐츠를 분리하고 정정/재시도·복원 세대·통계 영향을 검증한다. 권리행사 접수·본인 및 대리권 확인·법정 응답/연장·이의 안내·파기, 처리 결과와 최소 증적의 보관을 정한다. 독립 기기에는 재접속 시 차단·정리와 로컬 삭제 방법을 알린다. 로그·지원함·스케줄러·API/DB·고지의 후속 범위다. |
| **P6 · 가입 연령, 목표 심박수, 메모** · `LoginScreens`, `CardioPlanFields`, 루틴·스냅샷·메모·지원 | 가입 전 만 14세 이상 안내는 표시되며 확인에 쓰이는 연령 판단·미달 대응의 운영 증적은 없다. 평균 BPM은 양쪽 기본 비활성 및 V79 정리 대상이다. `heartRateBpm`은 설정 목표이지만 계정과 결합하고 건강 상태를 드러내는 문맥에서 민감정보 해당 가능성이 있다. 자유 입력은 실제 건강·제3자 정보가 들어올 수 있고 공개 DEMO에 표시되는 경우 노출 효과가 커진다. [목표 입력](../../../src/features/workout-online/CardioPlanFields.tsx) · [계획 계약](../../../../overload-server/src/main/java/com/overload/overload_server/routine/RoutineRequests.java) · [보호법 §16·22조의2·23][pipa] · [민감정보 조문][sensitive] | 유형과 고지·법적 근거를 확정한다. 목표 범위는 첫 공개에서 입력·가져오기·서버/로컬/백업 경로까지 비활성화하는 안을 우선한다. 유지하려면 실제 활용 문맥을 법적으로 판단하고 민감정보 해당 시 별도 동의 또는 법령상 근거, 거부 시 핵심 운동 기능 유지, 철회·파기를 마련한다. 생년월일 없이 최소 연령 자가확인, 미달 인지 시 접근 차단·삭제 절차를 검토한다. 자유 입력에는 문맥 안내와 삭제, 권한·짧은 보존을 적용하고 공유 DEMO는 메모·자유 텍스트·사용자 파일 입력 제한 또는 세션별 격리부터 검토한다. 평균 BPM 양쪽 플래그는 비활성 상태로 유지한다. |
| **P7 · 외부 공급자와 고지·동의** · Google, Resend, Edge, 영상, 문의함 | 실제 계약, 수탁/고유 목적 처리, 위험별 국가·기간·재위탁과 국내법 근거가 완성되지 않았다. 현재 가입 버전 기록은 처리방침 고지와 약관 동의의 증적이다. 제23조 또는 제28조의8에 해당하는 별도 동의 증적은 아니다. [처리방침 §6~8](../../product/legal/OVERLOAD-PRIVACY-v1.0.md) · [국외 이전 §28조의8][transfer] | 아래 공급자별 자료를 확정하고 실제 활성화 전에 해당 고지·계약·선택이 적용되게 한다. 별도 동의가 필요한 경우 해당 기능의 전달 전에만 표시·기록하고 거부·철회 경로를 둔다. 사용할 근거가 없는 선택 공급자는 비활성화한다. 지원·인증 플로와 계약·처리방침에 영향을 준다. |
| **C1 · 배포 라이선스·콘텐츠 권리** · PWA JS·아이콘·카탈로그·영상 | 기존 v0.13.2 산출물 `licenses/`에는 Google Sans OFL만 있었고, Lucide의 저장소 문서와 번들 전체의 외부 라이선스/고지 제공 경로는 확인되지 않았다. 운동 카탈로그와 여러 PNG에는 제품 안에서 이용한 기록은 있으나 외부 원천과 공개 권리까지 모두 이어지는 증적은 없다. 영상 entitlement는 앱 접근 권한이다. [자산과 권리 점검](#자산과-권리-점검) | 실제 배포 JS·CSS·정적 자산 및 외부 배포하는 JAR/이미지의 전체 고지를 확정한다. 카탈로그·아이콘·영상은 계약/원본 권리가 확인된 자료만 공개하고 미확인 항목은 제거·대체 또는 접근 차단한다. 배포 고지 생성·제품 자산과 공급자 설정 범위다. |

## 원장 체크포인트와 구 백업 철회

1. 권위 있는 원장에서 미확정 거래가 모두 해소된 시점에 계보 ID, 단조 증가 마지막 순번, 연속성 검증 값, 확정된 백업 ID·스키마·암호화 자산 지문을 묶는다. 최신 활성 계정의 인증/운동 경계 검증값과 오래된 백업 복원에 필요한 삭제 의미를 증명할 수 있어야 한다. 독립 내구 저장소에 승인·서명된 체크포인트와 최신 위치를 기록한다.
2. 새 기준 백업을 격리 복원한다. 탈퇴·초기화·이메일 변경·Google 해제·세션 무효화와 운동 세대·편집권, 중간 실패·미확정 거래, 반복 복원 및 제어 DB 퇴행 차단을 검증한다. 새 체크포인트 아래의 과거 아카이브는 물리 파일이 남아 있어도 운영 레지스트리에서 복원이 거부되어야 한다.
3. 새 계보로 전환한 뒤 이전 백업·원장 세그먼트/복제본·관련 키의 폐기를 인벤토리와 대조한다. 공유 키를 파기할 경우 현재 적격 아카이브에 미치는 영향을 먼저 확인한다. 독립 증거에는 개인정보 연결이 가능한 작업 상세 원문을 남기지 않는다. 법적 보존 예외는 격리하고 재개 가능한 백업 목록에서 제외한다.
4. 전환 실패나 복제본의 최신성 불확실성에서는 서비스를 닫아 둔다. 과거 원장 복원 또는 원장 행 TTL로 정상 상태를 추정하는 경로를 도입하지 않는다. 보존 기간과 잔존 위험은 운영 정책 승인 및 법적 확인을 거친다. [연속성 검증](../../../../overload-server/scripts/recovery/control.sql) · [WORK 17 안전 경계](WORK17-DATABASE-RECOVERY.md)

문의 원문과 본인확인 자료는 처리와 결과 통지에 필요한 기간을 우선 기준으로 삼는다. 문의가 끝나면 추가 처리 사유가 없는 첨부·메일 원문과 임시 본인확인 자료를 먼저 파기한다. 권리행사 증적은 접수일·요구 유형·권한 확인 완료·처리 결과·통지일 중심의 최소 내역만 분리해 보관 기간과 접근자를 정한다. 분쟁 또는 특정 법정 의무가 있는 건은 목적·근거·만료일을 기록한 예외로 관리한다. 일반 문의와 법정 권리행사에 일률적인 법정 보존 기간이 적용된다는 전제는 두지 않는다. [보호법 §21·35~38][pipa] · [PIPC 작성지침][pipc]

일반 구조화 로그로 기록되는 브라우저 진단 사건과 호스트의 별도 장애 진단 파일은 별개다. `ClientDiagnostics` 자체는 공통 운영 로그로 사건을 남긴다. 둘을 어떤 정책으로 분리해 수집·파기할지 실제 저장 경로와 맞춘다. [진단 서비스](../../../../overload-server/src/main/java/com/overload/overload_server/observability/ClientDiagnostics.java) · [검수 보존 경로](../observability.md#저장-경로와-보존)

## 외부 서비스와 국외 이전 판단

§28조의8의 계약 이행 예외는 서비스 계약에 필요한 **처리위탁·보관**을 대상으로 하며, 법정 항목의 처리방침 공개 또는 적법한 통지가 필요하다. 공급자의 독립적인 목적 처리나 제3자 제공을 같은 근거로 묶지 않는다. 공급자 DPA와 SCC는 보호조치 검토 근거이며 한국법상 이전 근거는 별도로 대조한다. 이전 항목·국가·시기/방법·수령자와 연락처·목적·기간·거부 방법 및 효과를 처리 흐름과 맞춘다. 제3국 재이전은 §28조의11도 확인한다. 국내법 근거를 판단한 뒤에만 필요한 동의를 가입 또는 해당 선택 기능에 추가한다. [보호법 §17·26·28조의8·28조의11][pipa] · [국외 이전 조문][transfer] · [시행령 §29조의10][decree] · [PIPC 국외 이전 규정][pipc-transfer] · [PIPC 작성지침][pipc]

| 공급자·처리 관계와 실제 흐름 | 공식 근거와 남은 확인 | 공개 조건·거부와 영향 |
| --- | --- | --- |
| **Google OAuth** · 이용자의 Google 인증 자체와 OVERLOAD→Google 인가·코드 교환, Google→OVERLOAD의 ID 토큰·`iss/sub` 및 필요한 `email/email_verified`를 각각 기록한다. 코드는 검증된 신원과 자체 세션을 쓰며 프로필 이름·사진 장기 보관 목적이나 OAuth 토큰 영속화는 확인되지 않았다. `profile`은 현재 요청한다. | Google 정책은 세계 서버 및 목적별 보관을 설명한다. 실제 Console 프로젝트의 계약 법인·처리 및 재위탁 국가·기한과 브라우저 직접 수집 대 앱의 전송, Google 자체 처리와 앱 위탁/제공 관계는 추가 확인이다. 공식 정책의 한국 문의 경로는 확인했다. [OIDC 요청과 클레임][google-oidc] · [Google 개발자 데이터 정책][google-api] · [Google 개인정보·보관][google-privacy] · [보유 유형][google-hold] | 최초 가입·재로그인·연결·CONTACT·재인증에 `openid email`을 검토하고 각 흐름의 기존 `iss/sub` 귀속을 유지한다. 공급자 선택 화면, 공개 도메인·콜백 및 개인정보처리방침 URL을 확정한다. 거부 시 EMAIL 로그인은 정책상 가능하지만 기존 Google 단독 계정은 이미 이용 가능한 연결 수단 또는 검증된 복구 경로가 필요하다. 근거가 닫히기 전 공개 OAuth를 켜지 않는다. |
| **Resend / Plus Five Five, Inc.** · 주소와 발송/중복방지 정보, 제목·HTML/텍스트·로고, OTP 데이터 또는 보안 알림의 마스킹 주소·시각·IP·기기 정보가 발송 시 HTTPS API를 통해 전송된다. 발송 고객 콘텐츠의 처리와 공급자의 계정/사용량 자체 처리를 구분한다. | 공식 문서상 미국 데이터 저장. Free/Pro/Scale 활성 계정의 이메일·로그 30일, Enterprise는 계약별, 계약 종료 후 잔존 고객 데이터는 문서상 90일 이내. Inboxes는 별도 보존이다. AWS 미국의 호스팅/발송과 기타 공시 재위탁자를 확인했으며 실제 계정·기능별 범위, 백업·정리 요청은 미확인이다. [Resend DPA][resend-dpa] · [지역·보존][resend-retention] · [재위탁자][resend-sub] · [발송 구현](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/ResendOtpEmailSender.java) | 이메일 인증·계정 보호에 필요한 위탁이라면 §28조의8(1) 제3호 근거와 필수 고지를 검토한다. 알림 본문의 IP·기기 세부 항목은 필요한 범위만 남긴다. 발송 거부 시 EMAIL 로그인·대표 연락처 인증/변경·이메일 재인증이 필요한 작업이 제한되며 Google 로그인 자체가 모든 계정관리의 대안이 되는 것은 아니다. 실제 계약·발송 도메인·국가·기간 및 권리행사 대행 절차를 확인한다. |
| **Cloudflare / Caddy / 호스팅·백업** · 계획대로 프록시를 사용하면 Edge가 IP·접속시각·UA·경로 및 TLS 종료 시 프록시된 헤더/본문을 처리할 수 있다. Caddy가 개인 서버에서 운영되는 경우 소프트웨어 사용 자체와 외부 DNS/ACME·모니터링·저장소는 별도 흐름이다. | Cloudflare DPA의 고객 위탁 처리와 자체 목적 데이터 범위가 다르다. 실제 고객 법인, Edge·로그·지원·오프사이트 저장 국가와 보존, 플랜별 재위탁·지역 설정, Backups/Logpush/제3자 수집기는 미확인이다. 한국 내 원본 서버만으로 Edge 지역을 확정할 수 없다. [Cloudflare DPA][cf-dpa] · [개인정보처리방침][cf-privacy] · [메타데이터 지역화][cf-region] | 이용자가 IP 제공만 따로 끌 수 있는 구조로 가정하지 않는다. 프록시 경로에 대한 거부의 영향(해당 서비스 접속 제한)과 운영자 문의를 공지한다. 계약상 필요한 위탁 여부를 확인하고 캐시·로그·본문·서브프로세서 설정을 대조한다. 원본·저장소가 제3자 서비스를 쓰면 같은 표에 추가한다. |
| **RapidAPI / AscendAPI·ExerciseDB / 영상 CDN** · 서버가 운동 참조 또는 검색값·API 키·서버 접속 정보를 공급자에 제공한다. 계정 UUID나 운동 개인 원본을 공급자에 보내는 코드 근거는 확인되지 않았다. 승인 URL의 브라우저 재생은 CDN에 사용자 IP·UA·Referer 등 접속 정보를 전달할 수 있다. | Rapid API 약관은 Nokia of America Corporation을 운영 주체로 명시한다. ExerciseDB V2 및 실제 CDN의 법인·국가·재위탁·보유/삭제, 실제 플랜의 저장·표시 권한 및 URL 유효기간은 계약 증적이 필요하다. 서버가 PLUS 권한을 거둬도 이미 교부된 URL의 만료는 공급자가 통제한다. [Rapid 약관][rapid] · [ExerciseDB V2][exercise-v2] · [공급자 캐시 정책][ascend] · [영상 계약](../../../../overload-server/docs/api/standard-exercise-catalog.md#get-apiv1standard-exercisesdemo-video) | 비필수 선택 영상은 기본 비활성 상태를 유지한다. 활성화 전 URL 발급·직접 재생·개인정보 제공/위탁/직접수집의 관계와 거부(영상 미열람, 기록 기능 유지)를 확정한다. URL을 PWA·프록시에 저장하지 않고 외부 미디어 요청의 Referer를 최소화한다. VIDEO 승인 대상·한도를 운영 설정에서 확인한다. |
| **문의함·기타** · 현행 방침의 Gmail 주소로 사용자가 회신 주소와 직접 작성한 내용·필요시 진단 번호를 보낼 수 있다. PWA는 `mailto`를 제공하며 계정이나 운동 원문을 자동 전송하지 않는다. | 실제 공개 Gmail/Workspace·지원 계정 관리, 메일 수신과 전달·백업, 접속 운영자, 국가·삭제/지원 절차가 미확인이다. DNS, ACME, 모니터링, 외부 저장소 등은 실제 활성 기능을 기준으로 인벤토리에 넣는다. [문의 구현](../../../src/features/settings/support-email.ts) · [Google 개인정보][google-privacy] | 계정과 고객지원 주소, 접근자·보존·전달 범위를 확정하고 필요시 안전한 대체 권리행사 채널을 제공한다. 진단 ID 활용에는 로그 접근을 제한한다. 문의를 이용하지 않아도 핵심 제품 기능에 접근할 수 있게 한다. |

## 자산과 권리 점검

| 대상 | 배포·근거와 필요한 조치 |
| --- | --- |
| **Frontend OSS** | 잠금 파일의 `dev` 전용이 아닌 44개 노드에는 타입/peer 후보가 포함된다. React/React DOM/React Is/Recharts 직접 패키지와 MIT·ISC·BSD 계열 전이 패키지가 있으며, `victory-vendor`는 여러 라이선스가 함께 표시된다. 잠금 파일 후보 전체를 실제 브라우저에 포함된 라이선스로 단정할 수 없다. 최종 asset/입력 매핑으로 포함 코드의 저작권·라이선스 본문을 `/licenses` 및 접근 가능한 경로에서 제공한다. [PWA 잠금 파일](../../../package-lock.json) · [React 라이선스][react-license] · [Recharts 라이선스][recharts-license] |
| **Backend OSS 및 인프라** | 직접 Spring Boot starter 7종과 PostgreSQL JDBC·Flyway PostgreSQL을 포함한 런타임 114개 좌표의 직접 또는 부모 POM 라이선스 표기를 확인했다. Apache 2.0 중심이며 EPL/EDL, EPL과 LGPL 또는 GPL+CPE 선택 조합, BSD, MIT 등이 있다. 서버 내부 사용과 JAR/컨테이너 이미지의 제3자 배포를 구분한다. 외부 배포 실제 번들의 `LICENSE`·`NOTICE`와 선택 라이선스 조건을 대조하고, 운영 JDK·Node·Caddy·플러그인·PostgreSQL/Alpine 이미지의 버전과 고지 범위도 배포물 단위로 확인한다. [Gradle](../../../../overload-server/build.gradle) · [서버 자체 MIT](../../../../overload-server/LICENSE) · [Apache 2.0][apache-license] |
| **폰트·Google 로고** | 기존 앱 파일에 로컬 `google-g.png`를 사용하는 OAuth 버튼과 Google Sans OFL 파일이 있다. 이번 확인에서 `src/assets/google-sans-medium.woff2`의 제품 참조는 찾지 못했고 기존 릴리스 보호 자산에도 해당 폰트 파일이 없다. OFL 고지의 존재가 Google 상표 표시 기준을 충족하는 것은 아니므로 공식 G 원본과 현행 색·배경·폰트·패딩·문구 및 공개 앱 확인을 대조한다. 폰트를 실제 배포할 때는 OFL 제공 및 수정판 명칭 조건을 적용한다. [Google 브랜드][google-brand] · [OFL 파일](../../../public/licenses/Google-Sans-OFL.txt) · [제품 버튼](../../../src/features/auth/LoginScreens.tsx) |
| **아이콘·이미지·로고** | Lucide `dumbbell`의 저장소 고지와 `refresh-cw` 등의 재사용 기록이 있다. Lucide의 ISC와 일부 아이콘의 MIT를 원본 이름·버전별로 대조해 정적 배포물에 포함한다. O 심벌·워드마크·이메일 로고는 승인 파일과 사용처의 기록을 재사용한다. 승인 기록은 권리 보유/사용 허락 문서와 함께 관리한다. 운동 검색 PNG는 와이어프레임에서 추출했고 계단 이미지는 사용자가 제공한 원본을 편집했다. 발자국 마스크의 PNG 윤곽도 제품 SVG에 쓰인다. 미확인 원천은 창작자·원본·공개 및 편집 허락 증적을 확보하거나 교체한다. [Lucide 원본 라이선스][lucide] · [운동 아이콘](../../product/assets/exercise-icons/README.md) · [브랜드 자산](../../product/assets/branding/README.md) · [발자국 아이콘](../../../src/components/icons/record.tsx) |
| **표준 카탈로그와 외부 운동 자료** | 기준 파일 136종에는 한국어 운동 설명·별칭·근육 매핑 등 표현이 포함되며 제조사 파일에는 41개 이름과 검수 출처가 있다. ExerciseDB V1 후보 1,500건과 GIF 메타는 내부 검수 자료이며 공개 API DTO와는 구분되어 있다. 개별 운동 동작·명칭 자체의 이용과 설명의 표현, 데이터베이스의 모음·추출·재배포, 상표·이미지를 각각 판단한다. 정식 공개 전에 출처·권리·파생 여부를 행/필드 단위로 표시하고, 제3자 후보 원본·개발 DB·합성 데이터 파일을 그대로 배포 루트에 두지 않는다. [카탈로그 인수인계](../../../../overload-server/docs/engineering/standard-exercise-handoff.md) · [카탈로그 원본](../../../../overload-server/data/catalog/standard-exercises.json) · [저작권법 §93 이하][copyright] |
| **운동 시연 영상/공급자 약관** | V1 GIF, V2 RapidAPI MP4, 오픈소스 서버 코드, 별도 판매 패키지는 각 권리 범위가 다를 수 있다. 공식 캐시 안내는 플랜 허락을 먼저 요구하고 미디어 URL의 회전·영구 저장 제한을 명시한다. 문서의 ID 안정성 설명을 실제 Basic 플랜의 영구 저장 허락으로 단정하지 않는다. 공개 인앱 스트리밍·CDN 핫링크·표시/출처·캐시/재호스팅·지역/트래픽 한도와 구독 종료 시 사용 중단을 계약으로 확인한다. 무료 공개 명목에 의존하지 않는다. [V2 이용 조건][exercise-terms] · [캐싱 정책][ascend] · [RapidAPI 약관][rapid] |

## 이용약관·개인정보 처리방침 v1.0 검토

| 조항 | 공개 전에 확인할 일 |
| --- | --- |
| 약관 §2·3·8·9·13·15 | 무료 테스트베드, 초기화·중단·복원 제한과 책임 문구는 실제 공지 경로·개별 통지 가능 여부, 7/30일 변경 안내 및 운영 복구 기준과 맞춘다. 고의·중과실을 포함한 법령상 책임을 제한하는 식으로 확대 해석하지 않도록 검토한다. 약관 적용 사업자 해당 여부와 중요 조건 고지·설명, 표시할 운영자 연락처는 별도 법적 확인이 필요하다. [약관 v1.0](../../product/legal/OVERLOAD-TERMS-v1.0.md) · [약관규제법 §3·6·7][terms-law] |
| 약관 §4·10·12·18 | 만 14세 이상 제공, DEMO 공동 접근과 자정 초기화 및 비활성 시나리오, 개인 데이터 혼입 방지와 공개 콘텐츠 권리를 운영 사실에 맞춘다. 운영자와 신고·지원 연락 경로를 확인한다. 실제 사용자 루틴·중량에서 나온 DEMO 기준값은 공개 허락·재식별 위험을 확인하거나 합성 기준 자료로 교체한다. [기준 자료의 출처](../../../../overload-server/docs/engineering/local-postgresql.md#phase-1-09-a-기준-루틴과-설정) · [WORK 18 기준 이력](WORK18-PUBLIC-DEMO.md) |
| 방침 §1~5·9~11 | 목적별 법적 근거, 목표 심박수와 메모, 평균 BPM 비활성, 브라우저의 로컬·미전송·다른 기기 잔존을 구별한다. 로그·법정 접속기록·임시 인증 정보·백업·원장·권리행사의 보유와 파기·접근자·법정 예외를 실제 조건으로 채운다. §10 운영 보안 조치의 현재형 서술은 실제 운영 적용 확인 뒤 사용한다. 보안·진단 목적 중 계약 필요 범위를 벗어나는 처리는 정당한 이익의 필요성·이익형량과 완화책 또는 다른 근거를 판단한다. [방침 v1.0](../../product/legal/OVERLOAD-PRIVACY-v1.0.md) · [PIPC 작성지침][pipc] |
| 방침 §6~8·12~15 | 공급자별 수탁/제3자/국외 처리 정보·거부·동의 필요 여부, 실제 문의함·책임자 연락처·접수 기한과 절차를 확정한다. 이메일 외 추가 연락처의 공개 필요는 실제 운영자 유형 및 §30·31/시행령을 확인해 결정한다. 개정 내용과 시행일, 재동의·고지 및 이전 버전 열람의 운영 방법을 정한다. 두 문서의 검수 문구와 미확정 표시는 Phase A에서 유지했다. [보호법][pipa] · [국외 이전 조문][transfer] · [시행령][decree] |

## 보안 및 개인정보 보호 개선 권장

| 항목과 근거 | 실제 영향과 권장 변경 범위 |
| --- | --- |
| **개발 의존성** · npm 감사 11개 항목에서 직접 ESLint 및 TypeScript-ESLint와 전이 `cross-spawn` 7.0.6, `minimatch` 10.2.6, `semver` 6.3.1/7.8.5 | `cross-spawn`의 치명 권고는 영향을 받는 Windows 도구 실행 경로에 관련된다. 나머지는 glob·정규식 처리 및 이를 사용하는 린트 의존성 경로다. 모두 잠금 파일 `dev` 표시이며 정적 PWA 공개 로그인·운동 요청의 취약점으로 볼 근거가 없다. 외부 PR/입력과 비밀을 같은 CI 작업에 노출하지 않도록 분리하고 개발 도구만 집중 갱신한다. Windows에서 신뢰되지 않은 작업을 실행하는 배포 체계라면 그 경로 보호는 공개 전 조건이다. [cross-spawn 권고][spawn] · [minimatch 권고][minimatch] · [semver 권고][semver] |
| **Gradle 도구 의존성** · Boot Gradle plugin의 buildpack → `commons-compress` → `commons-lang3` 3.16.0 | `CVE-2025-48924`는 일부 긴 입력 처리 중 재귀로 인한 빌드 프로세스 가용성 문제다. 이 좌표는 애플리케이션 runtimeClasspath에서 확인되지 않았다. 신뢰할 수 없는 빌드 입력을 제한하고 호환 Gradle 플러그인 패치 적용 시점에 재대조한다. [Apache Commons Lang 권고][commons-lang] |
| **Google profile 축소** · `GoogleClientConfiguration`과 인증 세 가지 소유권 경로 | 코드상 장기 계정 식별은 `iss/sub`, CONTACT는 `email/email_verified`가 핵심이다. `profile`로 사진·이름 등의 추가 클레임을 받을 수 있다. `openid email` 계약으로 줄이되 기존 재연결·이메일 확인·복귀 흐름을 좁혀 검증한 후 고지를 맞춘다. 해당 클레임을 실제로 못 쓰는 경우에 유지 근거를 요구한다. [등록 설정](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleClientConfiguration.java) · [Google OIDC][google-oidc] |
| **정적 앱 보안 및 기기 잔존** · Notice/LegalBody, Cache Storage 및 IndexedDB | 공지·약관의 React 텍스트와 통제된 링크 사용, Worker의 정적 allowlist와 SHA-256 검증에서 새 XSS나 API 캐시 경로는 확인하지 못했다. 동일 출처 임의 스크립트가 있으면 로컬 미전송 운동·메모에 접근할 수 있으므로 CSP/외부 링크 Referrer 최소화, 오프라인/다중 사용자 기기 안내, 표준 수명·용량 점검이 유효하다. 미전송 보존과 계정·세대 확인을 유지하는 범위에서 적용한다. [공지 화면](../../../src/features/notices/NoticeScreen.tsx) · [정책 본문](../../../src/features/auth/LegalScreen.tsx) · [Worker](../../../src/pwa/worker.js) |
| **세션 기간과 운영 권한** · 서버 절대 90일, 민감 작업 증명 10분 | 기존 기간은 제품 정책이다. 공용 기기 위험을 안내하고 세션 폐기·권한 회수 증거를 관리한다. 신규 기간·비활성 정책은 변경 필요성 및 운동 오프라인 영향 확인 후 사용자 정책으로 다룬다. CLI 담당자는 개인별 식별, 접근 권한과 작업 승인·보안 로그를 남긴다. [세션 정책](../../../../overload-server/docs/engineering/security-session.md) |

## 공개 이후 개선 가능

- **운영 추적 자동화.** 최초 공개에 필요한 런타임·이미지 인벤토리 및 서드파티 고지가 준비되면 이후 릴리스의 SBOM·라이선스 차이·공식 권고 감시를 CI에 자동화한다. npm/OSV 결과와 업스트림 공지의 차이를 검토한다. 변경 범위는 빌드 증적과 경보다.
- **정책 이력과 운영 검증의 자동화.** 최초 공개 전에 문의와 고지 및 파기·복원 절차를 마련하고, 이후 이전 정책 비교 열람과 운영 증적 집계·주기적 훈련을 자동화한다. 최초 조건의 대체 수단으로 취급하지 않는다.

## 문제없음 · 기존 증적 재사용 범위

- 인증된 세션의 계정별 조회·쓰기, CSRF·재인증·소유권, 공지 revision과 DEMO 제한, SQL 매개변수 바인딩, React 공지 텍스트 표시 및 정적 전용 Worker 캐시의 표본에서 추가 소스 결함을 확인하지 못했다. 이전 승인 검증을 그대로 사용한다. 운영 CORS·프록시·쿠키의 실효성은 S2에서 확인한다. [서버 보안 체인](../../../../overload-server/src/main/java/com/overload/overload_server/security/SecurityConfiguration.java) · [공지 서비스](../../../../overload-server/src/main/java/com/overload/overload_server/notice/NoticeService.java) · [WORK 19-R01](WORK19-R01-NOTICES.md)
- npm 감사 결과 브라우저 런타임 전용 잠금 항목에 표시된 취약점은 없다. React Server Components용 패키지가 없어 해당 권고의 제품 실행 경로가 확인되지 않는다. Vite 8.3.5는 개발 의존성이며 공개 정적 Caddy 배포에서 Vite dev/preview는 사용하지 않는 조건이다. 로컬·CI의 최신 권고는 별도 적용 범위다. [React 권고][react-advisories] · [Vite 권고][vite-advisories]
- WORK 17의 삭제·인증 재노출 차단과 WORK 19의 평균 BPM 기본 비활성, v1.0 표시·최초 가입 기록을 그대로 재사용한다. 처리방침 고지 이력을 별도 개인정보 동의로 해석하지 않는다. [WORK 17](WORK17-DATABASE-RECOVERY.md) · [WORK 19](WORK19-LEGAL-AND-SIGNUP.md)

## 사용자 정책 결정 필요

| 결정 | 권장안과 적용 효과 |
| --- | --- |
| **첫 공개에 DEMO 포함** | 현재 즉시 로그인은 전용 DB명, `.env.catalog-dev`, 단일 `local`, 루프백 주소 및 프록시 제한을 요구해 정상 운영 프로필에서 활성화되지 않는다. 기준 재생도 현재 Gradle 테스트 클래스패스의 전용 작업이다. 첫 공개에서는 DEMO를 끄고 화면·문서·공지의 제공 범위를 맞추거나, 공개 전용 제한 설계와 운영 작업을 승인한다. 활성화하는 경우 일반 계정과 권한/데이터 격리, 세션별 민감 입력 차단, 오프라인 접근, 자정 리셋 실패/알림, 사용자 제공 샘플의 공개 권리를 검증한다. 운영을 `local`로 돌리는 방법은 공개 경계로 채택하지 않는다. [소스 조건](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/LocalCatalogLogin.java) · [재생 작업](../../../../overload-server/build.gradle) · [WORK 18](WORK18-PUBLIC-DEMO.md) |
| **첫 공개에 목표 심박수·공유 메모·영상 포함** | 목표 심박수와 시연 영상은 초기 공개에서 끄고, 공유 DEMO 자유 입력은 제한하는 안을 우선한다. 동의 문서를 먼저 추가하는 것만으로 저장·전송·파기·거부 동작이 생기지 않으므로 활성화 결정 시 기능과 서버 계약까지 범위를 잡는다. 개인 메모의 우발 입력은 별도 최소처리·삭제 흐름을 둔다. |
| **보유 기간과 법적 근거** | 7/30일 운영 로그 및 30일 백업 정책을 운영에서 입증한다. 접속기록의 1/2년 해당, 복원 원장 보존·파기, 논리 삭제 유예와 권리행사 증적의 기간, 14세 미만 발견 대응 및 지원 연락처는 별도 정책 승인과 법적 판단을 받는다. 확인되지 않은 법정 기간이나 통신판매 기록 의무를 이 무료 운영에 일률 적용하지 않는다. |
| **공개 공급자와 전송 근거** | Google 로그인, 이메일 발송, 프록시·호스팅, 문의함, 영상의 실제 활성 조합과 계약 증거를 운영자가 확정한다. 이용자의 선택 기능은 거부 대안을 유지하고 한국법상 별도 동의가 필요한 경우 해당 흐름에서만 받는다. 12월 20일에 맞추기 위해 운영 증적이나 이용 허락을 추정하지 않는다. |

## 점검 실행과 한계

- `npm audit --json`을 공개 npm 레지스트리에 조회했다. 최초 샌드박스 DNS 실패는 승인된 네트워크 조회로 해소했다. npm의 severity별 카운트는 중간 의존성 경로를 포함하며 고유 CVE 개수와 다르다. 직접·전이 잠금 항목과 `dev` 표시를 대조했다.
- 서버의 `build.gradle`, `settings.gradle`을 임시 디렉터리에 복제해 `gradlew dependencies --configuration runtimeClasspath`와 `testRuntimeClasspath`, `buildEnvironment` 의존성 보고만 실행했다. OSV `querybatch` 결과는 런타임 114개 확정 좌표에서 0건, 런타임과 중복되지 않는 개발/테스트 좌표 66개에서 1건이었다. 제조사 공지에서 추가 Tomcat과 PostgreSQL 보안 수정 사항을 확인했다. 실제 운영 이미지·패키지 digest 확인은 남아 있다. [OSV API][osv] · [Apache Tomcat][tomcat] · [PostgreSQL][pg]
- 추적 중인 텍스트 파일 1,231개를 알려진 비밀 형식과 주요 인증 설정으로 탐색했다. 줄 경계를 지킨 최종 검사에서 일치 0건이었다. 과거 Git 이력, 비추적 비밀, 운영 인프라, 제3자 계정은 확인 범위 밖이다.
- 제품 코드·v1.0 정책 본문·버전·DB·배포와 실제 발송을 변경하지 않았다. 전체 테스트, 기능 재검증 및 침투 시나리오 실행은 이번 범위에 포함하지 않았다. 다음 공개 검수 근거는 최종 설정의 비밀 제거본, 설치물 목록, 운영 접속·권한 기록, 보존/파기 실행 증적, 백업과 복원 판정, 공급자 계약과 원천 자산 권리다.

[pipa]: https://www.law.go.kr/LSW/lsInfoP.do?efYd=20260911&lsiSeq=283839
[decree]: https://www.law.go.kr/LSW/lsInfoP.do?lsId=011468
[transfer]: https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1029332483
[sensitive]: https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029335227
[safeguards]: https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000281400
[pipc]: https://www.privacy.go.kr/front/bbs/bbsView.do?bbsNo=BBSMSTR_000000000049&bbscttNo=20885
[pipc-transfer]: https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000230332
[terms-law]: https://www.law.go.kr/법령/약관의규제에관한법률
[copyright]: https://www.law.go.kr/LSW/lsPdfPrint.do?efYd=20261029&joAllCheck=Y&lsiSeq=285693#page=30
[tomcat]: https://tomcat.apache.org/security-11.html
[pg]: https://www.postgresql.org/about/news/postgresql-187-1712-1616-1520-1425-and-19-rc-2-released-3442/
[osv]: https://google.github.io/osv.dev/post-v1-querybatch/
[aop]: https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/
[google-oidc]: https://developers.google.com/identity/openid-connect/openid-connect
[google-api]: https://developers.google.com/terms/api-services-user-data-policy
[google-privacy]: https://policies.google.com/privacy?hl=ko
[google-hold]: https://policies.google.com/technologies/retention?hl=ko
[google-brand]: https://developers.google.com/identity/branding-guidelines
[resend-dpa]: https://resend.com/legal/dpa/
[resend-retention]: https://resend.com/security/gdpr
[resend-sub]: https://resend.com/legal/subprocessors
[cf-dpa]: https://www.cloudflare.com/cloudflare-customer-dpa/
[cf-privacy]: https://www.cloudflare.com/privacypolicy/
[cf-region]: https://developers.cloudflare.com/data-localization/metadata-boundary/faq/
[rapid]: https://rapidapi.com/page/terms
[exercise-v2]: https://v2.exercisedb.io/docs
[exercise-terms]: https://exercisedb.notion.site/ExerciseDB-API-Terms-of-Use-226983b728ca8090bf7be79564e4b356
[ascend]: https://docs.ascendapi.com/guides/caching
[react-license]: https://github.com/facebook/react/blob/main/LICENSE
[react-advisories]: https://github.com/facebook/react/security/advisories
[recharts-license]: https://github.com/recharts/recharts/blob/main/LICENSE
[apache-license]: https://www.apache.org/licenses/LICENSE-2.0
[lucide]: https://github.com/lucide-icons/lucide/blob/main/LICENSE
[spawn]: https://github.com/advisories/GHSA-ghv9-86vm-4v8m
[minimatch]: https://github.com/advisories/GHSA-g3hv-75wg-m249
[semver]: https://github.com/advisories/GHSA-rfgr-cjwv-66j6
[commons-lang]: https://commons.apache.org/proper/commons-lang/changes.html
[vite-advisories]: https://github.com/vitejs/vite/security/advisories
