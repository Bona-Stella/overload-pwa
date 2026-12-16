export type ReleaseNote = { title: string; items: string[] }

export const releaseHistory: { version: string; date: string; notes: ReleaseNote[] }[] = [
  { version: '0.13.2', date: '2026-12-16', notes: [
    { title: '공지사항', items: ['공지 목록을 설정 메뉴와 같은 규격으로 정리하고, 상세에 소제목과 목록을 적용했어요.'] },
  ] },
  { version: '0.12.1', date: '2026-12-15', notes: [
    { title: '공개 체험', items: ['공개 체험 이메일을 입력하고 데모 시작하기를 누르면 인증코드 없이 시작할 수 있어요.'] },
  ] },
  { version: '0.12.0', date: '2026-12-15', notes: [
    { title: '공개 체험', items: ['한국 시간 자정마다 공개 체험의 루틴과 운동 기록을 기준 상태로 되돌려요.'] },
  ] },
  { version: '0.11.0', date: '2026-12-15', notes: [
    { title: '운동 데이터 보호', items: ['서버 복원 후 이전 기기의 미전송 운동이 다시 전송되지 않도록 보호해요.'] },
  ] },
  { version: '0.10.3', date: '2026-12-15', notes: [
    { title: '앱 아이콘', items: ['설치 화면과 브라우저 탭에 새 Overload 아이콘을 적용했어요.'] },
  ] },
  { version: '0.10.2', date: '2026-12-15', notes: [
    { title: '계정 설정', items: ['보안 설정을 변경할 수 있는지와 이메일 재인증 남은 시간을 확인할 수 있어요.'] },
  ] },
  { version: '0.10.1', date: '2026-12-15', notes: [
    { title: '인증 화면', items: ['인증코드를 다시 요청할 수 있는 시간을 표시하고, 로그인과 대표 재인증 이메일 화면의 버튼을 정리했어요.'] },
  ] },
  { version: '0.10.0', date: '2026-12-15', notes: [
    { title: '계정 설정', items: ['대표 재인증 이메일을 변경하고, 이메일 로그인 주소도 별도로 교체할 수 있어요.'] },
  ] },
  { version: '0.9.12', date: '2026-12-15', notes: [
    { title: '기능 개선', items: ['필수 업데이트가 운동 저장 상태를 자동으로 확인하고, 이어갈 수 있는 운동은 다시 열어요.'] },
  ] },
  { version: '0.9.11', date: '2026-12-15', notes: [
    { title: '버그 수정', items: ['서버에서 종료가 확인된 운동의 진행 사본을 기기에서 정리해요.'] },
    { title: '기능 개선', items: ['필수 업데이트 때 진행 운동을 안전하게 이어갈 수 있는지 확인해요.'] },
  ] },
  { version: '0.9.10', date: '2026-12-15', notes: [
    { title: '버그 수정', items: ['서버 저장이 확인된 종료 운동의 로컬 사본 때문에 앱 업데이트가 멈추던 경우를 개선했어요.'] },
  ] },
  { version: '0.9.9', date: '2026-12-15', notes: [
    { title: '기능 개선', items: [
      '대표 재인증 이메일에서 Google 확인을 한 번에 시작할 수 있어요.',
      '새 루틴을 저장하면 현재 조회 중인 일정에 배정할지 알려 드려요.',
    ] },
  ] },
  // WORK13-PHASE-B-MULTIWINDOW-UPDATE.md
  { version: '0.9.8', date: '2026-12-14', notes: [
    { title: '기능 개선', items: ['다른 OVERLOAD 창의 운동과 저장 상태를 확인한 뒤 열린 창을 함께 업데이트할 수 있어요.'] },
  ] },
  // WORK12-PHASE-B-SUPPORT-INFO.md
  { version: '0.9.7', date: '2026-12-14', notes: [
    { title: '기능 개선', items: ['고객지원 이메일을 문의 목록의 마지막 행에 배치하고, 문의 유형별로 아이콘을 구분했어요.'] },
  ] },
  { version: '0.9.6', date: '2026-12-14', notes: [
    { title: '기능 개선', items: ['고객지원 이메일 주소를 누르면 메일 작성창이 열려요. 주소 복사 버튼에서 복사 결과를 바로 확인할 수 있어요.'] },
  ] },
  { version: '0.9.5', date: '2026-12-14', notes: [
    { title: '기능 개선', items: ['고객지원에서 이메일 문의를 작성하거나 지원 주소를 복사할 수 있어요.'] },
    { title: '버그 수정', items: ['고객지원의 도움말과 서비스 정보에서 닫기 버튼 글자가 일반 색상으로 표시돼요.'] },
  ] },
  { version: '0.9.4', date: '2026-12-14', notes: [
    { title: '주요 변경사항', items: ['설정의 고객지원에서 자주 묻는 질문, 사용법, 공지사항과 업데이트 내역을 확인할 수 있어요. 이메일 문의는 준비 중이에요.'] },
  ] },
  // WORK10-PHASE-B-WEEKLY-SCHEDULE-DRAG.md
  { version: '0.9.3', date: '2026-12-14', notes: [
    { title: '주요 변경사항', items: ['주간 일정의 날짜 칸을 길게 눌러 끌면 일반 일정의 요일이나 디로딩 기간의 날짜 배정을 바꿀 수 있어요.'] },
    { title: '기능 개선', items: ['일정을 바꿔도 교환 전에 시작한 운동과 완료 기록의 원래 계획이 유지돼요.'] },
  ] },
  // WORK11-PHASE-C-R01-DIAGNOSTIC-DEPLOYMENT.md
  { version: '0.9.2', date: '2026-12-13', notes: [
    { title: '버그 수정', items: ['검수 앱이 시작될 때 오류 진단 기능이 초기화되지 않던 문제를 고쳤어요.'] },
  ] },
  // WORK11-PHASE-B-OBSERVABILITY.md
  { version: '0.9.1', date: '2026-12-13', notes: [
    { title: '기능 개선', items: ['앱 시작·화면 표시·운동 저장 중 발생한 오류의 원인을 확인할 수 있도록 오류 진단을 개선했어요.'] },
  ] },
  // WORK09-CLOSEOUT.md
  { version: '0.9.0', date: '2026-12-13', notes: [
    { title: '주요 변경사항', items: ['설정에서 디로딩 추천 분석과 웨이트·유산소 적용 기준, 기간을 확인할 수 있어요.'] },
    { title: '기능 개선', items: ['디로딩 설정을 열고 닫는 동작과 슬라이더 조작을 개선했어요.'] },
  ] },
]
