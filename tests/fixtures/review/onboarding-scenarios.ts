export type Screen = 'home' | 'create' | 'import' | 'schedule' | 'workout' | 'summary' | 'routines' | 'detail' | 'history' | 'settings'
export type Plan = 'none' | 'assigned' | 'rest' | 'preserved'
export type RecordSeed = 'past' | 'partial' | 'full' | 'other' | 'twice' | 'extra' | 'deleted'
export type Fault = 'create-delay' | 'create-failed' | 'import-failed' | 'schedule-failed' | 'week-delay' | 'week-failed' | 'today-failed' | 'recent-failed'

type Seed = {
  screen?: Screen
  count?: number
  plan?: Plan
  records?: RecordSeed
  registered?: boolean
  offer?: boolean
  settled?: boolean
  action?: 'fill' | 'saving' | 'single' | 'multiple' | 'bad-file' | 'import-ack' | 'chooser' | 'unassigned' |
    'choose' | 'change' | 'clear' | 'rest' | 'assign' | 'assigned-draft' | 'end'
  workout?: 'active' | 'performing' | 'performed'
  fault?: Fault
  remote?: 'finish' | 'record-change'
  retry?: boolean
  note?: string
}
export type OnboardingScenario = Seed & { id: string; number: string; title: string }
type Row = [id: string, title: string, seed?: Seed]

const catalog: [string, Row[]][] = [
  ['첫 로그인', [
    ['empty-home', '신규 FREE 사용자'],
    ['empty-home-settled', '최초 강조가 끝난 빈 홈', { settled: true }],
    ['empty-with-history', '이전 운동 기록이 있는 빈 홈', { records: 'past' }],
  ]],
  ['루틴 생성', [
    ['create-from-home', '홈에서 루틴 만들기 진입', { screen: 'create' }],
    ['create-initial', '루틴 생성 초기 화면', { screen: 'create' }],
    ['create-filled', '운동 종목과 세트가 입력된 루틴', { screen: 'create', action: 'fill' }],
    ['create-saving', '루틴 저장 처리 중', { screen: 'create', action: 'saving' }],
    ['routine-created', '루틴 생성 완료 모달과 홈', { count: 1, registered: true, offer: true }],
    ['create-later', '나중에를 선택한 홈', { count: 1, registered: true }],
    ['create-to-schedule', '완료 모달에서 주간 일정 진입', { screen: 'schedule', count: 1, registered: true }],
  ]],
  ['루틴 가져오기', [
    ['import-from-home', '홈에서 JSON 가져오기 진입', { screen: 'import' }],
    ['import-before-file', '가져오기 파일 선택 전', { screen: 'import' }],
    ['import-file-single', '단일 루틴 파일 선택 완료', { screen: 'import', action: 'single' }],
    ['import-file-multiple', '복수 루틴 파일 선택 완료', { screen: 'import', action: 'multiple' }],
    ['imported-single', '단일 루틴 가져오기 성공 후 홈', { count: 1, registered: true }],
    ['imported-multiple', '복수 루틴 가져오기 성공 후 홈', { count: 3, registered: true }],
    ['import-invalid-file', '잘못된 파일 선택', { screen: 'import', action: 'bad-file' }],
  ]],
  ['주간 일정 미설정', [
    ['unconfigured-home', '루틴 1개와 미설정 일정', { count: 1 }],
    ['unconfigured-multiple', '루틴 여러 개와 미설정 일정', { count: 3 }],
    ['unconfigured-with-history', '이전 운동 기록과 미설정 일정', { count: 2, records: 'past' }],
    ['registration-cue', '루틴 등록 직후 다음 조작 강조', { count: 1, registered: true }],
    ['registration-cue-settled', '다음 조작 강조가 끝난 홈', { count: 1, registered: true, settled: true }],
  ]],
  ['오늘 할 루틴 선택', [
    ['choose-before', '선택 전 홈', { count: 3 }],
    ['chooser-open', '오늘 할 루틴 선택 목록', { count: 3, action: 'chooser' }],
    ['chooser-all', '선택 목록 기본 전체 필터', { count: 3, action: 'chooser' }],
    ['chooser-unassigned', '미배정 루틴 필터', { count: 3, action: 'unassigned' }],
    ['routine-chosen', '오늘 할 루틴 선택 완료', { count: 3, action: 'choose' }],
    ['start-cue', '활성 운동 시작 버튼과 강조', { count: 1, registered: true, action: 'choose' }],
    ['routine-changed', '다른 루틴으로 변경', { count: 3, action: 'change' }],
    ['routine-choice-cleared', '임시 선택 해제 후 홈', { count: 3, action: 'clear' }],
  ]],
  ['주간 일정 설정', [
    ['schedule-initial', '주간 일정 편집 초기 화면', { screen: 'schedule', count: 3 }],
    ['schedule-assign-day', '오늘의 요일 배정 목록', { screen: 'schedule', count: 3, action: 'assign' }],
    ['schedule-before-save', '오늘 배정 완료, 저장 전', { screen: 'schedule', count: 3, action: 'assigned-draft' }],
    ['schedule-applied', '주간 일정 적용 성공', { count: 3, plan: 'assigned' }],
    ['scheduled-home', '오늘 운동이 배정된 홈', { count: 3, plan: 'assigned' }],
    ['scheduled-rest-home', '오늘이 휴식일인 홈', { count: 3, plan: 'rest' }],
    ['schedule-temporary-change', '오늘의 기본 루틴을 임시 변경', { count: 3, plan: 'assigned', action: 'change' }],
    ['schedule-restored', '원래 일정으로 복귀', { count: 3, plan: 'assigned', action: 'clear' }],
  ]],
  ['휴식일', [
    ['rest-day-home', '실제 휴식일, 당일 운동 없음', { count: 2, plan: 'rest' }],
    ['rest-day-chosen', '휴식일에 오늘 할 루틴 선택', { count: 2, plan: 'rest', action: 'choose' }],
    ['rest-day-completed', '실제 휴식일 운동 완료 홈', { count: 2, plan: 'rest', records: 'full' }],
    ['rest-day-additional', '휴식일 운동 완료 후 추가 운동 선택', { count: 2, plan: 'rest', records: 'full', action: 'change' }],
    ['temporary-rest', '배정일에 임시 휴식 선택', { count: 2, plan: 'assigned', action: 'rest' }],
    ['rest-day-comparison', '실제 휴식일과 임시 휴식 비교', { count: 2, plan: 'rest', note: '이전 단계에서 배정일의 임시 휴식과 달력을 비교하세요.' }],
  ]],
  ['운동 진행 및 완료', [
    ['before-workout', '운동 시작 직전', { count: 1, action: 'choose' }],
    ['active-home', '진행 중인 운동이 있는 홈', { count: 1, workout: 'active' }],
    ['workout', '운동 수행 화면', { count: 1, workout: 'performing', screen: 'workout' }],
    ['workout-sets', '세트 수행 및 기록 입력 화면', { count: 1, workout: 'performed', screen: 'workout' }],
    ['workout-end-confirm', '운동 종료 확인', { count: 1, workout: 'performed', screen: 'workout', action: 'end' }],
    ['workout-summary', '운동 종료 요약', { count: 1, records: 'full', screen: 'summary' }],
    ['unconfigured-completed', '일정 미설정, 당일 운동 기록 홈', { count: 1, records: 'full' }],
    ['workout-on-rest-completed', '실제 휴식일, 당일 운동 기록 홈', { count: 1, plan: 'rest', records: 'full' }],
    ['scheduled-partial', '기본 배정 운동 부분 달성', { count: 1, plan: 'assigned', records: 'partial' }],
    ['scheduled-full', '기본 배정 운동 전체 달성', { count: 1, plan: 'assigned', records: 'full' }],
    ['scheduled-other-workout', '기본 배정과 다른 루틴 운동', { count: 2, plan: 'assigned', records: 'other' }],
    ['same-routine-twice', '동일 루틴 하루 두 번 운동', { count: 2, plan: 'assigned', records: 'twice' }],
    ['completed-start-again', '완료 후 추가 운동 시작 준비', { count: 2, records: 'full', action: 'change' }],
  ]],
  ['마지막 루틴 삭제 및 재등록', [
    ['before-last-deletion', '삭제 전 기본 배정 운동 전체 달성', { count: 1, plan: 'assigned', records: 'full' }],
    ['after-last-deletion', '마지막 루틴 삭제 후 홈', { plan: 'preserved', records: 'full' }],
    ['recreated-after-deletion', '마지막 루틴 삭제 후 생성 완료', { count: 1, plan: 'preserved', records: 'full', registered: true }],
    ['imported-after-deletion', '마지막 루틴 삭제 후 JSON 가져오기 완료', { count: 1, plan: 'preserved', records: 'full', registered: true }],
    ['preserved-plan-full', '달력에 보존된 배정과 전체 달성', { count: 1, plan: 'preserved', records: 'full', registered: true }],
    ['recreated-extra-completed', '새 루틴으로 추가 운동 완료', { count: 1, plan: 'preserved', records: 'extra', registered: true }],
    ['recreated-on-rest-day', '기존 실제 휴식일에 삭제 및 재등록', { count: 1, plan: 'rest', records: 'deleted', registered: true }],
    ['recreated-unconfigured', '일정 미설정 상태에서 삭제 및 재등록', { count: 1, records: 'deleted', registered: true }],
  ]],
  ['기존 사용자', [
    ['existing-home', '일정과 루틴을 사용하는 기존 사용자', { count: 3, plan: 'assigned', records: 'past' }],
    ['existing-scheduled', '오늘 운동이 배정된 기존 사용자', { count: 2, plan: 'assigned', records: 'past' }],
    ['existing-completed', '당일 운동을 완료한 기존 사용자', { count: 3, plan: 'assigned', records: 'full' }],
    ['existing-multiple-records', '여러 루틴과 여러 운동 기록', { count: 3, plan: 'assigned', records: 'extra' }],
    ['existing-week-empty', '이번 주 운동 기록 0건', { count: 3, plan: 'assigned', records: 'past' }],
    ['existing-no-routines', '과거 기록은 있고 등록 루틴은 없음', { records: 'past' }],
  ]],
  ['조회 지연, 오류 및 복구', [
    ['create-refresh-delay', '루틴 생성 성공 후 목록 조회 지연', { screen: 'create', action: 'saving', fault: 'create-delay' }],
    ['create-refresh-failed', '루틴 생성 성공 후 목록 조회 실패', { count: 1, offer: true, fault: 'create-failed' }],
    ['import-refresh-failed', '가져오기 성공 후 목록 조회 실패', { screen: 'import', action: 'import-ack', fault: 'import-failed' }],
    ['schedule-refresh-failed', '일정 저장 성공 후 최신 일정 조회 실패', { count: 1, plan: 'assigned', fault: 'schedule-failed' }],
    ['overview-delay', '주간 Overview 조회 지연', { count: 2, plan: 'assigned', fault: 'week-delay' }],
    ['overview-failed', '주간 Overview 조회 실패', { count: 2, plan: 'assigned', fault: 'week-failed' }],
    ['today-record-failed', '당일 운동 기록 조회 실패', { count: 1, fault: 'today-failed' }],
    ['recent-records-failed', '최근 운동 목록 조회 실패', { count: 1, fault: 'recent-failed' }],
    ['retry-succeeded', '조회 실패 후 재시도 성공', { count: 2, fault: 'today-failed', retry: true }],
    ['remote-workout-ended', '다른 기기 운동 종료 전후', { count: 1, remote: 'finish', note: '검수 도구에서 다른 기기의 종료를 반영할 수 있습니다.' }],
    ['remote-workout-corrected', '다른 기기 기록 삭제·정정 전후', { count: 1, plan: 'preserved', records: 'full', remote: 'record-change',
      note: '가슴·삼두 기록 한 건을 삭제하거나 정정합니다. 같은 날 다른 유효 운동을 추가해 남는 기록도 비교할 수 있습니다.' }],
  ]],
]

const number = (index: number) => String(index + 1).padStart(2, '0')
export const onboardingGroups = catalog.map(([title, rows], index) => ({
  title, number: number(index), scenarios: rows.map(([id, title, seed], position): OnboardingScenario => ({
    id, title, number: `${number(index)}-${number(position)}`, ...seed,
  })),
}))
export const onboardingScenarios = onboardingGroups.flatMap(group => group.scenarios)
