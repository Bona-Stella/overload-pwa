# 보존 홈 검수 DB의 상태 확인·복구

이 경로는 검수 스크립트가 과거의 폐기형 Stop 대신 안내하는 보존 절차입니다. 공통 4175를 사용하는 일반 검수는 [테스트 환경 안내](../../../overload-server/docs/engineering/test-environment.md#공통-4175)를 적용합니다. T02-A 홈의 2026-11-06 iPhone 승인은 PWA 구현 `60a6dce9707c861926b0690e47a421db21c91ae2`의 기록입니다.

## 보존 대상 확인

- 일회용 원래 run `b4972e78-a439-42c0-8a28-2f345d767eac`은 tmpfs였으며 재개 대상에서 제외합니다. 해당 스냅샷은 영구 컨테이너·named volume `overload-home-review-b4972e78`에 처음 복원했습니다. 현재 보존 환경과 코드를 조합하기 전에는 [호환 리비전과 V24 확인 기록](../../../overload-server/docs/engineering/test-environment.md#보존된-검토-서버-확인과-재개)을 적용합니다.
- Windows의 최초 덤프는 PWA 루트의 `.local-backups/home-review/b4972e78-a439-42c0-8a28-2f345d767eac/review.dump`입니다. 크기는 131,087바이트이고 SHA-256은 `b282baa89d00029d2769aebec52d972d93947e356bd690733b26d8b133f5a7b5`입니다. 같은 디렉터리의 `snapshot-audit.json`으로 최초 복원 시의 행 수와 지문을 확인합니다. `archive.json`과 `database.env`의 설정·비밀은 로컬에서만 사용합니다.

## 상태 확인과 수동 재개

PWA 루트에서 `pwsh -NoProfile -File scripts/home-review-resume.ps1 -Action Status`로 컨테이너·볼륨·아카이브를 확인합니다. 기동과 정상 종료 명령, 승인 조건, 검수 계정의 접속 범위는 [보존 환경 절차](../../../overload-server/docs/engineering/test-environment.md#보존된-검토-서버-확인과-재개)를 따릅니다. 폐기형 `home-review.ps1 -Action Stop`과 새 seed 경로는 사용하지 않습니다. 초기 보존 시 JVM attach로 구형 run의 폐기를 차단했던 절차는 해당 run의 Git 이력입니다.

## 볼륨 장애 시 복원

일반 재개에는 복원이 필요 없습니다. 컨테이너만 없어졌고 named volume이 살아 있다면, 확인한 `archive.json`의 이미지와 로컬 설정을 사용해 같은 볼륨을 새 컨테이너에 연결하는 경로를 검토합니다. 볼륨까지 없으면 복원 승인 뒤 덤프 해시를 확인하고 새 이름의 **빈 전용 볼륨·컨테이너**에 복원합니다. 기존 볼륨이나 DB에 덮어쓰지 않습니다.

```powershell
Get-FileHash <review.dump의 절대경로> -Algorithm SHA256
docker cp <review.dump의 절대경로> <새컨테이너>:/tmp/review.dump
docker exec <새컨테이너> pg_restore -U overload_test -d overload_v22_isolated --exit-on-error --no-owner --no-privileges /tmp/review.dump
```

복원은 원래 DB명·이미지·전용 loopback·환경 파일을 확인한 뒤 수행합니다. 복원된 테이블 지문을 `snapshot-audit.json`과 대조한 후에만 아카이브가 가리키는 컨테이너·볼륨·포트 정보를 갱신합니다. 이후 백업이 필요하면 새 파일을 사용합니다.
