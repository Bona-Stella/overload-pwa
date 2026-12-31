# Overload 브랜드 자산

WORK 16에서 승인된 `overload_pwa_assets.zip`의 앱 아이콘은 검은 바탕과 Electric Blue(`#0085FE`) O 심벌을 사용한다. 원본 파일을 재인코딩하거나 크기를 변경하지 않고 사용한다.

| 사용처 | 승인 원본 |
| --- | --- |
| Manifest 기본 | `icon-192.png`, `icon-512.png` |
| Manifest Maskable | `icon-maskable-192.png`, `icon-maskable-512.png` |
| Safari 홈 화면 | `apple-touch-icon.png` (180×180) |
| 브라우저 탭 | `favicon-32.png`, `favicon.ico` |
| 브랜드 보관 | [icon-1024.png](icon-1024.png), [logo-transparent.png](logo-transparent.png) |

앱에서 쓰는 일곱 파일은 [공개 아이콘 폴더](../../../../public/icons/official-v1/)에 둔다. 아이콘을 교체할 때 새 폴더 버전을 사용하고 [Manifest](../../../../public/manifest.webmanifest)와 [HTML](../../../../index.html)의 참조를 함께 갱신한다. 브랜드 보관 자산은 배포 빌드와 Service Worker 사전 캐시에 포함하지 않는다.

로그인, 시작, 홈, 기록 화면은 [공식 워드마크](../../../../src/assets/OVERLOAD_white_transparent.png)(906×107px)를 사용한다. 가장 크게 표시하는 폭의 약 세 배이며, [원본 워드마크](OVERLOAD_white_transparent_4x.png)(3624×428px)를 줄여 만들었다. 인증 이메일은 [메일 워드마크](../../../../scripts/review/overload-email-wordmark.png)를 사용한다. [두 줄 워드마크](overload-electric-blue-stacked.png)는 이전 아이콘에 쓰인 브랜드 원본이다.
