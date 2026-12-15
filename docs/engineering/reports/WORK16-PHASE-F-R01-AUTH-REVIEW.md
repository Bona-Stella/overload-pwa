# WORK 16 · Phase F-R01 인증 오류와 검수

## 사용자 오류

관측 대상은 2026-12-15 KST, PWA v0.10.1, 릴리스 `5a4ae0c9b2713f31b4b57c61`이다.

| 사례 | 확인한 기록과 실패 지점 |
|---|---|
| Google 13:59:52 | 실연동 런처의 Spring 기록에 `OAuth2AuthorizationException → ResourceAccessException → SSLHandshakeException → ValidatorException → SunCertPathBuilderException`이 남았다. Google 콜백에서 서버가 인가 코드를 토큰으로 교환하는 경로에 해당한다. 계정 준비와 로그인 세션 생성은 토큰 교환 이후에만 실행된다. |
| 이메일 14:00:29 | 실연동 런처 파일의 마지막 기록은 14:00:29.407 KST이며 `SSLHandshakeException → ValidatorException → SunCertPathBuilderException`이 남았다. 검수 PostgreSQL의 읽기 전용 조회에서 14:00:29.291에 예약한 LOGIN 챌린지 한 건이 `FAILED`임을 확인했다. 발송기 호출이 예외로 끝나 예약한 챌린지는 활성화되지 않았다. TLS 검증에서 연결이 끊겨 당시 Resend HTTP 응답은 없다. |

이전 실연동 런처는 Spring의 구조화 로그를 남기지 않고 예외 클래스명만 추렸으며 브라우저 수집도 꺼져 있었다. 이메일 요청 번호 `ea4eda85-5d74-4f9c-945f-9e7e76e6bd35`에 해당하는 HTTP 행과 Google 오류의 행별 타임스탬프는 복원할 수 없다. 과거 요청의 쿠키·CSRF·Service Worker 개별 이벤트도 남아 있지 않다. 두 오류의 실패 지점은 런처 예외, DB 상태, TLS 재현을 함께 대조해 판단했다. [Google 토큰 교환·세션](../../../../overload-server/src/main/java/com/overload/overload_server/auth/google/GoogleOidcSecurity.java) · [OTP 발급](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/OtpChallenges.java) · [Resend 발송기](../../../../overload-server/src/main/java/com/overload/overload_server/auth/email/ResendOtpEmailSender.java)

## 조치와 진단

기본 JDK 신뢰 저장소에서 Google 토큰·공개 키 호스트와 Resend 호스트의 핸드셰이크가 각각 간헐적으로 실패했다. HTTP 요청 없이 호스트명을 검증하는 TLS 연결로 재현했다. 3000/8080 실연동 검수 JVM은 Windows 신뢰 저장소를 사용하도록 바꿨다. 인증서 체인과 호스트명 검증을 적용한 추가 핸드셰이크 36건이 모두 통과했다. 기존 공급자 연결 시간, 자동 재시도 정책, OTP 발급·활성화와 중복 방지 계약은 유지했다. [Java JSSE 신뢰 저장소 설정](https://docs.oracle.com/en/java/javase/25/security/java-secure-socket-extension-jsse-reference-guide.html)

실연동 환경에서 기존 구조화 Spring 로그, 검수 프록시 로그, 같은 출처 브라우저 진단 수집을 활성화했다. 경로는 `logs/work16-live/observability`다. 요청 번호와 프록시 번호, 릴리스, 단계, 상태, TLS 예외 분류를 대조할 수 있다. 발송 공급자 수락과 Google 로그인 세션 생성에도 각각 허용된 필드만 남긴다. 쿠키, 키, 이메일 주소, OTP, OAuth 쿼리, 공급자 응답 본문 및 예외 메시지는 수집하지 않는다. 합성 업데이트 보류 진단 `53be82ea-7d69-4791-8ce6-9ad32c417f35`으로 프록시와 Spring, 브라우저 이벤트의 상관 관계를 확인했다. [진단 운영](../observability.md)

v0.10.0→v0.10.1의 선택 업데이트 보류는 이전 공통 검수의 보관 로그와 실연동 출력에서 사유가 남은 이벤트를 찾지 못했다. 보호 대상이 없었던 사례인지 판단할 수 없어 업데이트 로직은 유지했다. 합성 보류 이벤트는 진단 경로 검증용이다.

## UI와 배포

대표 재인증 이메일의 두 버튼이 공통 캡슐형 규격과 50:50 배치를 사용한다. 이메일 재인증 상태는 현재 보안 설정 변경 권한과 서버 기준 남은 시간만 표시한다. 유효한 상태에서 화면 복귀와 30초 간격으로 서버 효력을 다시 확인하며, 만료와 효력 상실은 같은 상태로 전환한다. [세션과 OTP](../authentication.md#연결-api)

프런트엔드 집중 검사 4건, 타입 및 변경 파일 린트, 320·393 CSS px의 격리 브라우저, Backend 진단·로컬 발송기 모의·격리 OAuth 검사를 통과했다. 실제 Google 인증 및 실제 이메일 발송은 사용자 화면에서 확인할 항목으로 남겼다.

세 검수 환경의 최신 버전은 v0.10.2, 최소 지원은 v0.4.1, 선택 업데이트다. 릴리스 `19306f4233bb8a3832671180`의 HTML·Worker·정적 자산 33개를 대조했고 V76과 Backend 정상 응답을 확인했다. [PC](http://127.0.0.1:4175/) · [iPhone HTTPS](https://192.168.0.3:4176/) · [Google·이메일 실연동](http://localhost:3000/)
