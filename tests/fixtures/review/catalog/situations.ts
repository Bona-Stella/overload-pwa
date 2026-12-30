import { enter, file, press, see, tap, tool } from './steps.ts'
import type { Step } from './steps.ts'

export type Situation = {
  id: string
  label: string
  /** Opens the harness that owns the screen; the same address works without the catalog. */
  query: string
  /** Text or label that must be visible once the situation is ready. */
  shows: string
  steps?: Step[]
  /** The placeholder has no label of its own to look for. */
  loading?: boolean
}
type Group = { title: string; situations: Situation[] }
export type Category = { id: string; title: string; groups: Group[] }

const at = (id: string, label: string, query: string, shows: string, ...steps: Step[]): Situation => ({ id, label, query, shows, steps })
/** Situations that differ only by one value of the same harness. */
const each = (prefix: string, query: string, rows: [value: string, label: string, shows: string, ...steps: Step[]][]) =>
  rows.map(([value, label, shows, ...steps]) => at(prefix + '-' + value, label, query + value, shows, ...steps))
/** The guide screens open at one of their steps. */
const guide = (id: string, titles: string[]) =>
  titles.map((title, index) => at(`guide-${id}-${index + 1}`, `${index + 1}단계`, `fixture=guide-lab&guide=${id}&step=${index + 1}`, title))
/** Routine, schedule, record and workout harnesses share this address. */
const page = (section: string) => 'front18=1&section=' + section

const routineForm = 'form[aria-label="루틴 편집"]'
const renameRoutine = enter(routineForm + ' input[placeholder="나의 루틴"]', '상체 푸시 변경')
const editRoutine = [tool('루틴 편집 · 저장·폐기'), renameRoutine]
const scheduleForm = 'form[aria-label="주간 일정 편집"]'
const assignMonday = [tool('주간 일정 배정·편집'), tap(scheduleForm + ' button[data-dropdown-label="월요일 루틴"]'),
  press('등과 팔 중심 회복 루틴', scheduleForm)]
const saveSchedule = [press('일정 저장'), press('저장', 'dialog[open]')]
const workout = (example: string) => page('workout') + '&example=' + example
const finishWorkout = [press('운동 종료 및 요약')]
const saveDetails = (state: string) => press(state + ' · 데이터 상태 확인')
const editRest = [press('편집'), press('1~10회 휴식 (초)'), press('직접 입력', 'dialog[open]'),
  enter('dialog[open] input', '100'), press('확인', 'dialog[open]')]
const editDeload = [press('편집')]
const saveDeload = [...editDeload, press('중량 적용률'), enter('input[type=range][aria-label="중량 적용률"]', '80'), press('변경 사항 저장')]
const deleteRecord = [tap('button[aria-haspopup="menu"]'), press('기록 전체 삭제', 'body'), press('삭제', 'dialog[open]')]
const support = 'settingsScreen=support&inquiry='
const sendInquiry = [press('버그 신고'), enter('dialog[open] textarea', '홈이 열리지 않아요.'), press('보내기', 'dialog[open]')]
const reportError = [press('오류 자세히'), press('문의하기'), enter('dialog[open] dialog[open] textarea', '홈이 열리지 않아요.'), press('보내기')]
const routineFile = JSON.stringify({ format: 'overload-routines', version: 1, routines: [
  { name: '상체 푸시', tag: 'PUSH', weightPlacements: [{ standardExerciseId: '20000000-1111-4222-8333-000000000011', manufacturerId: null,
    loadType: 'PLATE', setCount: 3, minReps: 8, maxReps: 12, startingWeightKg: '25' }], cardioPlacements: [] },
], equipmentMemos: [] })
const chooseRoutineFile = file('overload-routines.json', routineFile)

export const categories: Category[] = [
  { id: 'home', title: '홈', groups: [
    { title: '오늘의 운동', situations: [
      at('home-ready', '운동 시작 전', page('home'), '운동 시작'),
      ...each('home', 'fixture=home-completion&home=', [
        ['active', '운동 진행 중', '운동 이어가기'],
        ['full', '운동 완료', '완료'],
        ['partial', '일부만 완료', '일부'],
        ['below', '목표 미달', '미달'],
        ['resting', '휴식일', '오늘은 쉬어가는 날'],
        ['unverifiable', '결과 확인 불가', '확인'],
      ]),
    ] },
    { title: '불러오기', situations: [
      { ...at('home-loading', '처음 불러오는 중', page('home'), '최근 운동', tool('최초 홈 로딩')), loading: true },
      at('home-stale', '새로고침 실패 · 기존 내용 유지', page('home'), '일정을 불러오지 못했어요.', see('운동 시작'), tool('기존 홈 데이터 조회 실패')),
    ] },
    { title: '운동 시작 문제', situations: [
      at('home-start-clock', '기기 시각 오류', page('home'), '기기의 날짜와 시간 설정을 확인해 주세요.', see('운동 시작'), tool('다음 운동 시작 실패'), press('운동 시작')),
      at('home-start-version', '루틴이 바뀜', page('home'), '루틴이 변경됐어요. 다시 확인해 주세요.', see('운동 시작'), tool('다음 운동 시작에서 루틴 버전 변경'), press('운동 시작')),
      at('home-start-unknown', '시작 결과 미확인', page('home'), '운동 시작 상태 확인', see('운동 시작'), tool('다음 운동 시작 결과 미확인'), press('운동 시작')),
    ] },
  ] },
  { id: 'routines', title: '루틴·주간 일정', groups: [
    { title: '루틴 목록', situations: [
      at('routine-list', '목록', page('routine'), '상체 푸시 + 러닝'),
      at('routine-empty', '루틴 없음', page('routine'), '등록된 루틴이 없어요', see('상체 푸시 + 러닝'), tool('빈 루틴 목록')),
      at('routine-loading', '처음 불러오는 중', page('routine'), '루틴 목록을 확인하고 있어요.', tool('최초 루틴 조회 지연')),
      at('routine-stale', '새로고침 실패 · 기존 목록 유지', page('routine'), '새로고침', see('상체 푸시 + 러닝'), tool('기존 루틴 데이터 조회 실패')),
      at('routine-failed', '첫 조회 실패', page('routine'), '불러오지 못했어요', see('상체 푸시 + 러닝'), tool('데이터 없는 루틴 조회 실패')),
    ] },
    { title: '루틴 만들기·편집', situations: [
      at('routine-new', '새 루틴', page('routine'), '루틴 생성', see('상체 푸시 + 러닝'), tool('루틴 생성 · 저장·폐기')),
      at('routine-edit', '루틴 편집', page('routine'), '변경 사항 저장', ...editRoutine),
      at('routine-discard', '저장하지 않고 나가기', page('routine'), '버리기', ...editRoutine, press('취소', routineForm)),
      at('routine-save-failed', '저장 실패', page('routine'), '확인해 주세요', ...editRoutine, tool('다음 루틴 쓰기 실패'), press('변경 사항 저장')),
      at('routine-save-unknown', '저장 결과 미확인', page('routine'), '저장 결과 확인', ...editRoutine, tool('다음 루틴 저장 결과 미확인'), press('변경 사항 저장')),
    ] },
    { title: '루틴 상세·복제·삭제', situations: [
      at('routine-detail', '상세', page('routine'), '루틴 삭제', tool('루틴 상세 · 삭제 확인')),
      at('routine-copy', '복제', page('routine'), '루틴 생성', tool('루틴 상세 · 삭제 확인'), press('루틴 복제')),
      at('routine-delete', '삭제 확인', page('routine'), '취소', tool('루틴 상세 · 삭제 확인'), press('루틴 삭제')),
      at('routine-delete-failed', '삭제 실패', page('routine'), '알림 닫기', tool('루틴 상세 · 삭제 확인'), tool('다음 루틴 쓰기 실패'), press('루틴 삭제'), press('삭제', 'dialog[open]')),
      at('routine-deleted', '삭제 완료', page('routine'), '루틴을 삭제했어요.', tool('루틴 상세 · 삭제 확인'), press('루틴 삭제'), press('삭제', 'dialog[open]')),
    ] },
    { title: '주간 일정', situations: [
      at('schedule-list', '주간 일정', page('schedule'), '주간 일정 편집'),
      at('schedule-edit', '요일별 루틴 배정', page('schedule'), '월요일', tool('주간 일정 배정·편집')),
      at('schedule-confirm', '저장 확인', page('schedule'), '저장', ...assignMonday, press('일정 저장')),
      at('schedule-discard', '저장하지 않고 나가기', page('schedule'), '일정 배정 변경을 버릴까요?', ...assignMonday, press('루틴으로', scheduleForm)),
      at('schedule-conflict', '다른 기기에서 먼저 변경', page('schedule'), '최신 일정 확인', ...assignMonday, tool('다음 일정 저장 충돌'), ...saveSchedule),
      at('schedule-save-failed', '저장 실패', page('schedule'), '알림 닫기', ...assignMonday, tool('다음 일정 저장 실패'), ...saveSchedule),
      at('schedule-save-unknown', '저장 결과 미확인', page('schedule'), '확인', ...assignMonday, tool('다음 일정 저장 결과 미확인'), ...saveSchedule),
      at('schedule-order', '일정 순서·자동 순환 편집', page('schedule'), '자동', tool('주간 일정 전체 편집')),
      at('schedule-failed', '첫 조회 실패', page('schedule'), '불러오지 못했어요', tool('데이터 없는 일정 조회 실패')),
    ] },
    { title: '계획 분석', situations: [
      at('plan', '계획 분석', page('schedule'), '주간 근육 계획', see('주간 일정 편집'), tool('계획 분석')),
      at('plan-stale', '새로고침 실패 · 기존 계획 유지', page('schedule'), '새로고침', see('주간 일정 편집'), tool('계획 분석'), see('가슴'), tool('기존 계획 유지 · 조회 오류')),
      at('plan-failed', '조회 실패', page('schedule'), '불러오지 못했어요', see('주간 일정 편집'), tool('계획 분석 조회 실패')),
    ] },
  ] },
  { id: 'workout', title: '운동 진행', groups: [
    { title: '진행 흐름', situations: [
      at('workout-warmup', '준비운동', workout('warmup'), '준비운동'),
      at('workout-set', '웨이트 세트 입력', workout('reps'), '1세트 완료'),
      at('workout-reps', '반복 횟수 선택', workout('reps'), '확인', press('1세트 이번 반복 횟수')),
      at('workout-swipe', '여러 종목 넘겨 보기', 'fixture=rest-audio&swipe=1', '1세트 완료', press('준비운동 완료'), press('운동 시작하기')),
      at('workout-rest', '세트 사이 휴식', 'fixture=rest-audio&process=1&plan=weight', '휴식', press('운동 시작'), press('준비운동 완료'), press('운동 시작하기'), press('1세트 완료')),
      at('workout-rest-end', '휴식 종료 직전', 'fixture=rest-audio&process=1&plan=weight&shortRest=1', '휴식', press('운동 시작'), press('준비운동 완료'), press('운동 시작하기'), press('1세트 완료')),
      at('workout-cardio', '유산소 기록', workout('speed-only'), '유산소'),
      at('workout-done', '모든 종목 완료', workout('done'), '운동 종료 및 요약'),
    ] },
    { title: '입력 확인', situations: [
      at('input-reps', '반복 횟수 없음', workout('reps'), '반복 횟수', press('1세트 완료')),
      at('input-weight', '중량 없음', workout('weight'), '중량', press('1세트 완료')),
      at('input-time', '유산소 시간 없음', workout('time'), '활동 시간', press('유산소 기록 확정')),
      at('input-time-range', '유산소 시간 범위', workout('time-range'), '시간', press('유산소 기록 확정')),
      at('input-distance', '거리 범위', workout('distance'), '거리', press('유산소 기록 확정')),
      at('input-speed', '속도 범위', workout('speed'), '속도', press('유산소 기록 확정')),
    ] },
    { title: '저장 상태', situations: [
      at('save-done', '저장 완료', workout('reps'), '저장 완료'),
      at('save-pending', '저장 중', workout('reps'), '저장 중', see('저장 완료'), tool('저장 중 · 5초 지연 후 완료')),
      at('save-queued', '전송 대기', workout('reps'), '데이터 상태', see('저장 완료'), tool('전송 대기 · 연결 끊김'), saveDetails('전송 대기')),
      at('save-failed', '저장 실패', workout('reps'), '다시 저장', see('저장 완료'), tool('저장 실패 · 로컬 초안'), saveDetails('저장 실패')),
      at('save-rejected', '서버가 저장을 거절', workout('reps'), '데이터 상태', see('저장 완료'), tool('자동 동기화 거절'), saveDetails('저장 실패')),
      at('save-read', '저장 후 조회 오류', workout('reps'), '운동 정보 다시 조회', see('저장 완료'), tool('저장과 무관한 조회 오류'), saveDetails('저장 완료')),
      at('save-approval', '중량 승인 충돌', workout('approval'), '이 중량 승인', saveDetails('저장 완료')),
    ] },
    { title: '수정·종료', situations: [
      at('exclude', '종목 제외', workout('reps'), '제외', press('운동·세트 편집', '[data-swipe-current]'), press('현재 종목 제외', '[data-swipe-current]')),
      at('undo-set', '완료한 세트 취소', workout('undo'), '취소', press('1세트 완료 취소', '[data-swipe-current]')),
      at('undo-cardio', '완료한 유산소 취소', workout('cardio-undo'), '취소', press('유산소 완료 취소', '[data-swipe-current]')),
      at('finish-early', '남은 종목이 있을 때 종료', workout('undo'), '운동 종료', press('운동 종료', '[data-workout-frame]')),
      at('finish-pending', '종료 처리 중', workout('done'), '종료', see('운동 종료 및 요약'), tool('다음 종료 처리 5초 지연'), ...finishWorkout),
      at('finish-rejected', '종료 거절', workout('done'), '운동을 종료하지 못했어요', see('운동 종료 및 요약'), tool('다음 종료 서버 거절'), ...finishWorkout),
      at('finish-unknown', '종료 결과 미확인', workout('done'), '운동 종료 상태 확인', see('운동 종료 및 요약'), tool('다음 종료 결과 미확인'), ...finishWorkout),
      at('finish-future', '종료 시각 오류', workout('future-finish'), '시간', ...finishWorkout),
      at('finish-summary', '운동 요약', workout('done'), '운동 기록 요약', ...finishWorkout),
      at('finish-summary-failed', '요약 불러오기 실패', workout('done'), '다시 시도', see('운동 종료 및 요약'), tool('종료 확정 후 요약 조회 실패'), ...finishWorkout),
    ] },
    { title: '다른 기기·오프라인', situations: [
      at('read-only', '읽기 전용', workout('read-only'), '읽기 전용'),
      at('handoff', '다른 기기에서 운동 중', workout('reps'), '이 기기로 운동 가져오기', see('저장 완료'), tool('읽기 전용 세션·기기 인계')),
      at('handoff-failed', '운동 가져오기 실패', workout('reps'), '기기 변경 결과를 확인하지 못했어요.', see('저장 완료'), tool('읽기 전용 세션·기기 인계'), press('이 기기로 운동 가져오기')),
      at('offline', '오프라인으로 이어가기', workout('offline'), '로그인 상태 확인', saveDetails('저장 완료')),
      at('offline-lost', '이 기기의 운동을 불러오지 못함', workout('offline-error'), '이 기기에 저장된 운동도 열지 못했어요.'),
      at('open-failed', '운동 열기 실패', workout('open-error'), '다시'),
    ] },
  ] },
  { id: 'records', title: '기록·통계', groups: [
    { title: '기록 탭', situations: [
      at('statistics', '통계', 'records=normal', '기록'),
      at('statistics-empty', '기록 없음', 'records=empty', '기록'),
      at('statistics-loading', '불러오는 중', 'records=loading', '불러오'),
      at('statistics-failed', '조회 실패', 'records=error', '불러오지 못했어요'),
      at('statistics-muscle-plan', '주간 근육 계획', 'records=normal', '주간 근육 계획', press('주간 근육 계획')),
      at('statistics-muscles', '주간 근육 통계', 'records=normal', '주간 근육 통계', press('주간 근육 통계')),
      at('statistics-calendar', '달력과 디로딩 기간', 'records=normal&work03=1', '달력 이전 달', press('운동 현황'), press('달력 열기')),
      at('statistics-deload', '디로딩 기록만 보기', 'records=normal&work03=1&mode=deload', '기록'),
      at('statistics-activity', '운동 현황', 'records=normal', '운동 현황', press('운동 현황')),
      at('statistics-activity-states', '달력과 날짜별 달성 상태', 'records=normal&activity-demo=states', '달력 이전 달', press('운동 현황'), press('달력 열기')),
    ] },
    { title: '이번 주 요약 카드', situations: each('week', 'fixture=record-cards&state=', [
      ['first', '첫 운동 전', '첫 운동을 기록해 보세요'],
      ['past', '이번 주 계획 없음', '자유 운동도 아래 통계에 포함돼요.'],
      ['zero', '계획만 있음', '계획한 3일 중 0일 운동 완료'],
      ['trained', '계획과 완료', '계획한 3일 중 1일 운동 완료'],
      ['free', '자유 운동만 완료', '이번 주 자유 운동을 2회 완료했어요.'],
      ['unknown', '일정 이력 부족', '이번 주 일정 정보가 부족해요.'],
      ['loading', '불러오는 중', '이번 주 요약을 불러오고 있어요.'],
      ['failure', '조회 실패', '불러오지 못했어요'],
    ]) },
    { title: '운동 이력', situations: [
      at('history-recent', '최근 운동', page('records'), '상체 푸시 + 러닝'),
      at('history-all', '전체 운동 이력', page('records'), '상체 푸시 + 러닝', tool('전체 운동 이력')),
      at('history-loading', '처음 불러오는 중', page('records'), '최근 운동', tool('최초 기록 조회 지연')),
      at('history-empty', '이력 없음', page('records'), '없어요', tool('빈 기록 목록')),
      at('history-failed', '첫 조회 실패', page('records'), '불러오지 못했어요', tool('데이터 없는 기록 조회 실패')),
      at('history-stale', '새로고침 실패 · 기존 이력 유지', page('records'), '새로고침', see('상체'), tool('기존 기록 조회 실패')),
    ] },
    { title: '성장 추적', situations: [
      at('growth', '진입 · 목록 펼침', page('growth'), '벤치 프레스'),
      at('growth-closed', '운동을 고르지 않고 닫음', page('growth'), '분석할 운동을 선택해 주세요', press('검색 닫기')),
      at('growth-chart', '운동 선택 후', page('growth'), '중량 변화 그래프', press('벤치 프레스 가슴 · 근육 미분류')),
      at('growth-search-failed', '검색 실패', page('growth'), '불러오지 못했어요', tool('검색 실패')),
      at('growth-period-failed', '기간 조회 실패', page('growth'), '불러오지 못했어요', tool('기간·배치 조회 실패'), press('벤치 프레스 가슴 · 근육 미분류')),
    ] },
    { title: '기록 상세·정정·삭제', situations: [
      at('record-detail', '기록 상세', page('correction'), '운동 기록'),
      at('record-replaced', '교체·제외한 종목', page('replaced'), '대체 운동'),
      at('record-menu', '기록 메뉴', page('correction'), '기록 전체 삭제', tap('button[aria-haspopup="menu"]')),
      at('record-history-failed', '변경 이력 조회 실패', page('history-error'), '못했어요'),
      at('record-delete', '삭제 확인', page('delete'), '취소', tap('button[aria-haspopup="menu"]'), press('기록 전체 삭제', 'body')),
      at('record-deleting', '삭제 중', page('delete-busy'), '삭제', ...deleteRecord),
      at('record-delete-unknown', '삭제 결과 미확인', page('delete'), '확인', ...deleteRecord),
      at('record-delete-failed', '삭제 저장 실패', page('delete-local'), '못했', ...deleteRecord),
    ] },
  ] },
  { id: 'deload', title: '디로딩', groups: [
    { title: '시작 전', situations: [
      at('deload-ineligible', '아직 시작할 수 없음', 'deload=1&mode=ineligible', '시작 불가'),
      at('deload-ready', '시작 가능', 'deload=1&mode=time-zone', '시작 가능'),
      at('deload-time-zone', '운동 날짜 확인 실패', 'deload=1&mode=time-zone-failure', '운동 날짜를 확인하지 못했어요.'),
      at('deload-start-unknown', '시작 결과 미확인', 'deload=1&mode=uncertain', '디로딩 시작을 확인하지 못했어요'),
    ] },
    { title: '진행 중', situations: [
      at('deload-home', '홈 · 1일차', 'deload=1&mode=active', '디로딩 · 1일차'),
      at('deload-routines', '루틴', 'deload=1&mode=active', '주간 일정 편집', press('루틴', 'nav')),
      at('deload-retained', '보관한 루틴', 'deload=1&mode=retained', '보관한 루틴', press('루틴', 'nav')),
      at('deload-performed', '오늘 운동함', 'deload=1&mode=performed', '디로딩 · 1일차'),
      at('deload-exercising', '운동 진행 중', 'deload=1&mode=exercising', '운동 이어가기'),
      at('deload-rest', '완전 휴식', 'deload=1&mode=rest', '오늘은 쉬어가는 날'),
      at('deload-free', '직접 구성 · 진행 현황', 'deload=1&mode=free', '디로딩 취소', press('디로딩 상세 · 디로딩 · 1일차')),
      at('deload-general', '일반 보기', 'deload=1&mode=active', '일반 보기에서는 루틴과 운동 기록을 조회만 할 수 있어요.', press('보기 전환')),
      at('deload-choose', '다른 루틴 선택', 'deload=1&mode=active', '휴식', press('오늘만 다른 루틴 선택')),
    ] },
    { title: '기간별 안내', situations: [
      at('deload-day-7', '7일차 · 권장 기간 마지막 날', 'deload=1&day=7&mode=active', '권장 기간의 마지막 날', press('디로딩 상세 · 디로딩 · 7일차')),
      at('deload-day-8', '8일차 · 권장 기간 지남', 'deload=1&day=8&mode=active', '권장 디로딩 기간이 지났어요'),
      at('deload-day-8-assigned', '8일차 · 연장 일정에 루틴 배정', 'deload=1&day=8&mode=extension-assigned', '디로딩 · 8일차', press('계속하기', 'dialog[open]')),
      at('deload-day-10', '10일차 · 오늘 자동 완료', 'deload=1&day=10&mode=acknowledged', '오늘 종료 후 자동 완료돼요.', press('디로딩 상세 · 디로딩 · 10일차')),
    ] },
    { title: '변경·취소·완료', situations: [
      at('deload-detail', '진행 현황', 'deload=1&mode=active', '디로딩 취소', press('디로딩 상세 · 디로딩 · 1일차')),
      at('deload-method', '운동 방식 다시 선택', 'deload=1&mode=active', '디로딩 방식 선택', press('디로딩 상세 · 디로딩 · 1일차'), press('운동 방식 다시 선택')),
      at('deload-cancel', '취소 확인', 'deload=1&mode=active', '디로딩을 취소하시겠어요?', press('디로딩 상세 · 디로딩 · 1일차'), press('디로딩 취소')),
      at('deload-finish', '완료 확인', 'deload=1&mode=performed', '디로딩을 완료하시겠어요?', press('디로딩 상세 · 디로딩 · 1일차'), press('디로딩 완료')),
      at('deload-completed', '완료 당일', 'deload=1&mode=completed', '일반 복귀'),
      at('deload-returned', '완료 당일 · 일반 모드 복귀 후', 'deload=1&mode=returned-today', '완료 당일에는 새 디로딩을 시작할 수 없어요.'),
      at('deload-automatic', '자동 완료 후', 'deload=1&mode=automatic', '디로딩'),
    ] },
    { title: '디로딩 설정', situations: [
      at('deload-settings', '설정', page('settings') + '&view=deload', '디로딩 설정'),
      at('deload-settings-edit', '적용률 편집', page('settings') + '&view=deload', '저장', ...editDeload),
      at('deload-settings-failed', '저장 실패', page('settings') + '&view=deload&policyFault=failure', '확인', ...saveDeload),
      at('deload-settings-conflict', '다른 기기에서 먼저 변경', page('settings') + '&view=deload&policyFault=conflict', '확인', ...saveDeload),
      at('deload-settings-unknown', '저장 결과 미확인', page('settings') + '&view=deload&policyFault=unconfirmed', '확인', ...saveDeload),
    ] },
  ] },
  { id: 'settings', title: '설정', groups: [
    { title: '설정 메인', situations: [
      at('settings-free', 'FREE 계정', 'settingsScreen=main&tier=FREE', 'FREE'),
      at('settings-plus', 'PLUS 계정', 'settingsScreen=main&tier=PLUS', 'PLUS'),
      at('settings-test', 'TEST 계정', 'settingsScreen=main&tier=TEST', 'TEST'),
      ...each('settings', 'settingsScreen=main&main=', [
        ['workout', '운동 진행 중 · 운동으로 돌아가기', '운동으로 돌아가기'],
        ['both', '이메일과 Google 로그인', '이메일 · Google'],
        ['demo', '공개 체험 계정', '공개 체험 계정'],
        ['loading', '계정 정보 불러오는 중', '내 계정'],
        ['failed', '계정 정보 조회 실패', '불러오지 못했어요'],
      ]),
    ] },
    { title: '운동 설정', situations: [
      at('rest', '세트 사이 휴식', page('rest'), '세트 사이 휴식'),
      at('rest-edit', '휴식 시간 편집', page('rest'), '변경 사항 저장', ...editRest),
      at('rest-failed', '휴식 시간 저장 실패', page('rest'), '확인', tool('다음 휴식 설정 저장 실패'), ...editRest, press('변경 사항 저장')),
      at('rest-conflict', '휴식 시간이 다른 기기에서 바뀜', page('rest'), '최신 설정 확인', tool('다음 휴식 설정 충돌'), ...editRest, press('변경 사항 저장')),
      at('alerts', '휴식 타이머 알림', page('settings') + '&view=alerts', '미리보기'),
      at('convenience', '편의 기능', page('settings') + '&view=convenience', '운동 자동 시작'),
      at('manufacturers', '사용 제조사', 'settingsScreen=manufacturers', '파나타'),
      at('manufacturers-edit', '사용 제조사 편집', 'settingsScreen=manufacturers', '변경사항 저장', press('편집')),
      at('manufacturers-conflict', '제조사 선택이 다른 기기에서 바뀜', 'settingsScreen=manufacturers&answer=conflict', '다른 곳에서 선택이나 루틴이 변경됐어요.',
        press('편집'), tap('ul[aria-label="제조사 목록"] input[aria-label^="뉴텍"]'), press('변경사항 저장')),
    ] },
    { title: '운동 종목 보기', situations: [
      at('catalog', '목록', page('catalog'), '운동 종목'),
      at('catalog-empty', '검색 결과 없음', page('catalog'), '없', tool('빈 운동 목록')),
      at('catalog-failed', '첫 조회 실패', page('catalog'), '못했어요', tool('데이터 없는 운동 목록 조회 실패')),
      at('catalog-stale', '새로고침 실패 · 기존 목록 유지', page('catalog'), '새로고침', tool('기존 운동 목록 재조회 실패')),
      at('catalog-detail', '운동 상세', page('catalog'), '운동', tap('ul button')),
    ] },
    { title: '루틴 가져오기·내보내기', situations: [
      at('import', '가져오기 · 파일 선택 전', 'settingsScreen=import', '루틴 파일 선택'),
      at('import-ready', '가져오기 · 파일 선택됨', 'settingsScreen=import', '가져올 수 있는 파일', chooseRoutineFile),
      at('import-invalid', '가져오기 · 지원하지 않는 파일', 'settingsScreen=import', '파일', file('other.json', '{}'), see('지원하는 Overload 루틴 파일을 선택해 주세요.')),
      at('import-pending', '가져오는 중', 'settingsScreen=import&answer=slow', '루틴 1개 가져오기', chooseRoutineFile, press('루틴 1개 가져오기')),
      at('import-done', '가져오기 완료', 'settingsScreen=import&memo=VERIFIED', '루틴 1개를 가져왔어요', chooseRoutineFile, press('루틴 1개 가져오기')),
      at('import-failed', '가져오기 실패', 'settingsScreen=import&answer=failed', '파일에 현재 선택할 수 없는 운동 종목이 있어요.', chooseRoutineFile, press('루틴 1개 가져오기')),
      at('import-list-failed', '가져온 뒤 목록 갱신 실패', 'settingsScreen=import&answer=unconfirmed', '불러오지 못했어요', chooseRoutineFile, press('루틴 1개 가져오기')),
      at('export', '내보내기', 'settingsScreen=export', '루틴 0개 내보내기'),
      at('export-selected', '내보내기 · 전체 선택', 'settingsScreen=export', '전체 해제', press('전체 선택')),
      at('export-pending', '내보내는 중', 'settingsScreen=export&answer=slow', '루틴 4개 내보내기', press('전체 선택'), press('루틴 4개 내보내기')),
      at('export-failed', '내보내기 실패', 'settingsScreen=export', '선택한 루틴 중 현재 내보낼 수 없는 루틴이 있어요.', press('전체 선택'), press('루틴 4개 내보내기')),
      at('export-empty', '내보낼 루틴 없음', 'settingsScreen=export&answer=empty', '내보낼 루틴이 없어요'),
      at('export-unread', '내보내기 목록 조회 실패', 'settingsScreen=export&answer=error', '불러오지 못했어요'),
    ] },
    { title: '공지사항', situations: [
      at('notices', '목록', 'settingsScreen=notices', '개인정보 처리방침 변경 안내'),
      at('notices-empty', '공지 없음', 'settingsScreen=notices&answer=empty', '등록된 공지사항이 없어요'),
      at('notices-loading', '불러오는 중', 'settingsScreen=notices&answer=loading', '공지사항을 불러오고 있어요.'),
      at('notices-failed', '조회 실패', 'settingsScreen=notices&answer=error', '공지사항을 불러오지 못했어요'),
      at('notice', '공지 상세', 'settingsScreen=notice', '적용 문서'),
      at('notice-failed', '공지 상세 조회 실패', 'settingsScreen=notice&answer=error', '공지 내용을 불러오지 못했어요'),
      at('notice-unread', '읽음 처리 실패', 'settingsScreen=notice&answer=unconfirmed', '읽음 상태를 확인하지 못했어요'),
    ] },
    { title: '고객지원', situations: [
      at('support', '고객지원', support + 'sent', '고객지원 이메일'),
      at('support-write', '문의 작성', support + 'sent', '보내기', press('버그 신고')),
      at('support-sending', '문의 보내는 중', support + 'sending', '보내는 중…', ...sendInquiry),
      at('support-sent', '문의 접수', support + 'sent', '문의를 접수했어요.', ...sendInquiry),
      at('support-failed', '문의 전송 실패', support + 'retry', '문의를 보내지 못했어요.', ...sendInquiry),
      at('support-soon', '1분에 한 번 제한', support + 'soon', '문의는 1분에 한 번', ...sendInquiry),
      at('support-daily', '하루 5건 제한', support + 'daily', '문의 5건을 모두 보냈어요.', ...sendInquiry),
      at('support-open', '처리 중 3건 제한', support + 'open', '처리 중인 문의가 3건 있어요.', ...sendInquiry),
      at('support-guest', '로그인 전·데모', support + 'guest', '로그인한 회원만 앱에서 문의할 수 있어요.', press('버그 신고')),
      at('support-faq', '자주 묻는 질문', support + 'sent', '이메일로 받은 인증 코드는 어디에 입력하나요?', press('자주 묻는 질문')),
      at('support-guide', '사용법', support + 'sent', '루틴 만들고 변경하기', press('사용법')),
      at('support-updates', '업데이트 내역', support + 'sent', '최신', press('업데이트 내역')),
      at('licenses', '오픈소스 라이선스', 'settingsScreen=licenses', 'recharts'),
      at('licenses-failed', '오픈소스 라이선스 조회 실패', 'settingsScreen=licenses&answer=error', '라이선스를 불러오지 못했어요'),
    ] },
    { title: '서비스 문서', situations: [
      at('terms', '이용약관', 'settingsScreen=terms', '이용약관'),
      at('privacy', '개인정보 처리방침', 'settingsScreen=privacy', '개인정보 처리방침'),
    ] },
    { title: '운동 데이터 초기화', situations: [
      at('reset', '초기화 안내', 'settingsScreen=reset', '운동 데이터 초기화'),
      at('reset-confirm', '초기화 확인', 'settingsScreen=reset', '전체 운동 데이터를 초기화할까요?', press('전체 운동 데이터 초기화')),
      at('reset-pending', '초기화 중', 'settingsScreen=reset&answer=slow', '초기화', press('전체 운동 데이터 초기화'), press('초기화', 'dialog[open]')),
      at('reset-done', '초기화 완료', 'settingsScreen=reset', '운동 데이터를 초기화했어요', press('전체 운동 데이터 초기화'), press('초기화', 'dialog[open]')),
      at('reset-uncleaned', '이 기기 정리 실패', 'settingsScreen=reset&answer=conflict', '기기를 정리하지 못했어요', press('전체 운동 데이터 초기화'), press('초기화', 'dialog[open]')),
      at('reset-failed', '초기화 실패', 'settingsScreen=reset&answer=failed', '운동 데이터가 변경 중이에요.', press('전체 운동 데이터 초기화'), press('초기화', 'dialog[open]')),
      at('reset-unknown', '초기화 결과 미확인', 'settingsScreen=reset&answer=unconfirmed', '초기화 결과를 확인하지 못했어요.', press('전체 운동 데이터 초기화'), press('초기화', 'dialog[open]')),
    ] },
    { title: '회원 탈퇴', situations: [
      at('withdrawal', '탈퇴 안내', 'settingsScreen=withdrawal', 'Overload 회원 탈퇴'),
      at('withdrawal-confirm', '탈퇴 확인', 'settingsScreen=withdrawal', '회원 탈퇴할까요?', press('회원 탈퇴')),
      at('withdrawal-pending', '탈퇴 처리 중', 'settingsScreen=withdrawal&answer=slow', '회원 탈퇴할까요?', press('회원 탈퇴'), press('회원 탈퇴', 'dialog[open]')),
      at('withdrawal-failed', '탈퇴 실패', 'settingsScreen=withdrawal&answer=failed', '회원 탈퇴에 실패했어요.', press('회원 탈퇴'), press('회원 탈퇴', 'dialog[open]')),
      at('withdrawal-unknown', '탈퇴 결과 미확인', 'settingsScreen=withdrawal&answer=unconfirmed', '회원 탈퇴 요청의 결과를 확인하지 못했어요.', press('회원 탈퇴'), press('회원 탈퇴', 'dialog[open]')),
    ] },
  ] },
  { id: 'guides', title: '사용 가이드', groups: [
    // The example home has no weekly result, so its placeholder stays behind the guide.
    { title: '첫 운동 시작하기', situations: guide('home', ['첫 루틴을 준비해 볼까요?', '오늘 할 루틴을 선택하세요', '운동은 이렇게 시작해요']).map(item => ({ ...item, loading: true })) },
    { title: '루틴 및 주간 일정', situations: guide('routine', ['나만의 루틴을 만들어 보세요', '저장한 루틴을 관리해요',
      '매주 반복할 일정을 설정해 보세요', '운동할 요일을 선택하세요', '설정한 일정을 저장하세요']) },
    { title: '운동 수행', situations: guide('workout', ['운동을 시작해 보세요', '운동할 무게를 확인하세요', '실제 수행한 횟수를 입력하세요',
      '세트 기록을 저장하세요', '세트 사이에 휴식하세요', '운동을 마무리하세요']) },
    { title: '운동 기록', situations: guide('records', ['이번 주 운동을 확인하세요', '운동의 변화를 살펴보세요',
      '운동 기록을 자세히 확인하세요', '지난 운동 기록도 찾아보세요']) },
    { title: '설정의 가이드 목록', situations: [
      at('guides', '목록', 'settingsScreen=guides', '첫 운동 시작하기'),
      at('guides-workout', '운동 중 · 볼 수 없음', 'settingsScreen=guides&answer=conflict', '운동 중에는 가이드를 볼 수 없어요.'),
      at('guides-pending', '가이드 준비 중', 'settingsScreen=guides&answer=slow', '가이드를 준비하고 있어요.', press('첫 운동 시작하기')),
      at('guides-failed', '가이드 불러오기 실패', 'settingsScreen=guides&answer=failed', '불러오지 못했어요', press('첫 운동 시작하기')),
    ] },
  ] },
  { id: 'account', title: '로그인·계정·기기', groups: [
    { title: '이메일 로그인', situations: each('login', 'authAccount=1&scenario=', [
      ['login', '로그인', '이메일'],
      ['invalid', '이메일 형식 오류 · 버튼 비활성', '이메일'],
      ['sending', '인증코드 보내는 중', '인증코드'],
      ['sent', '인증코드 입력', '인증코드'],
      ['long', '긴 이메일 주소', '인증코드'],
      ['verifying', '인증코드 확인 중', '인증 중…'],
      ['wrong', '잘못된 인증코드', '코드'],
      ['expired', '인증코드 만료', '만료'],
      ['resend', '다시 보내기 가능', '인증코드 재전송'],
      ['issue-limited', '보내기 제한', '지금은 더 요청할 수 없어요.'],
      ['active-limited', '보내기 제한 · 유효한 코드 있음', '후 재전송 가능'],
      ['verify-limited', '입력 제한', '후'],
      ['failed', '보내기 실패', '지금은 이메일 인증을 완료할 수 없어요.'],
      ['network', '연결 오류', '연결'],
    ]) },
    { title: 'Google 로그인', situations: each('login', 'authAccount=1&scenario=', [
      ['google-moving', 'Google로 이동 중', 'Google'],
      ['google-return-failed', '로그인 실패', 'Google'],
      ['google-unconfirmed', '결과 확인 불가', 'Google'],
      ['google-existing', '기존 계정 발견', 'Google'],
      ['google-enter', '새 이메일 입력', '이메일'],
      ['google-requesting', '인증코드 요청 중', '요청'],
      ['google-code', '추가 이메일 인증', '인증코드'],
    ]) },
    { title: '로그인 상태·이용 정지', situations: [
      at('session-checking', '로그인 상태 확인 중', 'authAccount=1&scenario=checking', '로그인 상태를 확인하고 있어요.'),
      at('session-unavailable', '로그인 상태 확인 불가', 'authAccount=1&scenario=unavailable', '다시 확인'),
      at('suspended-policy', '이용 정지 · 약관 위반', 'authAccount=1&scenario=suspended&reason=POLICY_VIOLATION', '사유: 이용약관 위반'),
      at('suspended-request', '이용 정지 · 회원 요청', 'authAccount=1&scenario=suspended&reason=USER_REQUEST', '사유: 회원 요청'),
      at('suspended-operations', '이용 정지 · 운영상 조치', 'authAccount=1&scenario=suspended&reason=OPERATIONS', '사유: 서비스 운영상 필요한 조치'),
    ] },
    { title: '계정 설정', situations: each('account', 'authAccount=1&scenario=', [
      ['account', '이메일만 연결', 'Google 계정 연결'],
      ['account-google', '이메일과 Google 연결', 'Google 계정 연결 해제'],
      ['account-no-proof', '재인증 필요', 'Google 계정 연결'],
      ['account-failed', '계정 조회 실패', '계정'],
      ['google-preparing', 'Google 연결 준비 중', 'Google'],
      ['google-success', 'Google 연결 완료', 'Google 로그인 수단을 연결했어요.'],
      ['google-failed', 'Google 연결 실패', 'Google'],
      ['google-owned', '다른 계정에서 쓰는 Google', 'Google'],
      ['google-unlink', 'Google 연결 해제 확인', '연결 해제'],
    ]) },
    { title: '이메일 재인증·변경', situations: each('account', 'authAccount=1&scenario=', [
      ['proof', '재인증 시작', '인증'],
      ['proof-code', '재인증 코드 입력', '인증코드'],
      ['proof-limited', '재인증 보내기 제한', '후 재전송 가능'],
      ['proof-verify-limit', '재인증 입력 제한', '인증코드'],
      ['proof-sending', '재인증 코드 보내는 중', '인증코드'],
      ['proof-verifying', '재인증 확인 중', '확인'],
      ['proof-resend', '재인증 다시 보내기 가능', '재전송'],
      ['change', '새 이메일 입력', '이메일'],
      ['change-code', '새 이메일 코드 입력', '인증코드'],
      ['change-sending', '새 이메일 코드 보내는 중', '이메일'],
      ['change-verifying', '새 이메일 확인 중', '확인'],
      ['change-resend', '새 이메일 다시 보내기 가능', '재전송'],
      ['change-limited', '새 이메일 보내기 제한', '후 재전송 가능'],
      ['change-duplicate', '이미 사용 중인 이메일', '이메일'],
      ['change-failed', '이메일 변경 실패', '알림 닫기'],
      ['change-success', '이메일 변경 완료', '이메일을 변경했어요.'],
    ]) },
    { title: '로그인된 기기', situations: each('devices', 'authAccount=1&scenario=devices&devices=', [
      ['idle', '기기 목록', 'iOS'],
      ['here', '이 기기에서 운동 중', '운동'],
      ['elsewhere', '다른 기기에서 운동 중', '운동'],
      ['only', '이 기기만 로그인', '다른 기기'],
      ['unknown', '이 기기 확인 불가', '기기'],
      ['empty', '조회 결과 없음', '기기'],
      ['loading', '불러오는 중', '기기'],
      ['error', '조회 실패', '못했어요'],
    ]) },
    { title: '인증 이메일', situations: [at('auth-email', '인증코드 메일', 'app=email', '')] },
  ] },
  { id: 'app', title: '앱 업데이트·설치', groups: [
    { title: '업데이트', situations: each('update', 'updateFrame=', [
      ['current', '버전 확인 전', '버전 확인'],
      ['checking', '버전 확인 중', '버전'],
      ['policy', '버전 확인 실패', '다시 확인'],
      ['optional', '선택 업데이트', '새 버전이 있어요'],
      ['postponed', '나중에를 누른 뒤', 'v0.1.0 → v0.2.2'],
      ['blocked', '운동 중에 누름', '운동을 마치고 업데이트해 주세요.', press('업데이트')],
      ['required', '필수 업데이트', '업데이트가 필요해요'],
      ['preparing', '업데이트 중', '업데이트 중'],
      ['download', '다운로드 실패', '새 버전을 내려받지 못했어요'],
      ['required-download', '필수 업데이트 다운로드 실패', '새 버전을 내려받지 못했어요'],
      ['verification', '업데이트 후 확인 실패', '새 버전을 확인하지 못했어요'],
      ['activation', '적용 실패', '새 버전으로 바꾸지 못했어요'],
      ['other-windows', '다른 창에서 사용 중', '다른 창을 닫고 다시 시도해 주세요'],
      ['workout', '운동 진행 중', '운동을 마치고 업데이트해 주세요'],
      ['unsaved', '저장 대기 중', '운동 기록을 먼저 저장해 주세요'],
      ['unknown', '저장 상태 확인 불가', '저장 상태를 확인하지 못했어요'],
    ]) },
    { title: '설치', situations: each('install', 'app=settings&platform=', [
      ['ios', 'iPhone Safari', '홈 화면', press('앱 설치')],
      ['native', '설치 창을 지원하는 브라우저', '알림 닫기', press('앱 설치'), press('설치')],
      ['unsupported', '직접 추가해야 하는 브라우저', '브라우저 메뉴에서 앱 설치 또는 홈 화면에 추가를 찾아보세요.', press('앱 설치')],
      ['standalone', '설치한 앱', '앱'],
    ]) },
    { title: '앱 아이콘', situations: [at('app-icons', '앱 아이콘', 'app=icons', 'Apple Touch')] },
  ] },
  { id: 'errors', title: '오류·제보', groups: [
    { title: '불러오기 실패', situations: each('error', 'errorFrame=', [
      ['read-section', '한 구역만 실패', '불러오지 못했어요'],
      ['read-section-loading', '한 구역 · 다시 시도 중', '불러오지 못했어요'],
      ['read-section-failed', '한 구역 · 다시 시도해도 실패', '알림 닫기', press('다시 시도')],
      ['read-section-wait', '한 구역 · 잠시 기다려야 할 때', '잠시 후 가능'],
      ['read-page', '화면 전체 실패', '가이드를 불러오지 못했어요'],
      ['read-page-loading', '화면 전체 · 다시 시도 중', '가이드를 불러오지 못했어요'],
      ['read-page-details', '화면 전체 · 자세히 있음', '자세히'],
    ]) },
    { title: '운동 시작이 확인되지 않을 때', situations: [
      ...each('error', 'errorFrame=', [
        ['start', '시작 상태 미확인 · 시작 취소 버튼', '시작 취소'],
      ]),
      at('start-cancelled', '시작 취소 완료', 'errorFrame=start', '운동 시작을 취소했어요.', press('시작 취소')),
      at('start-started', '취소했는데 이미 시작됨', 'errorFrame=start-started', '운동이 이미 시작됐어요.', press('시작 취소')),
      at('start-check-failed', '취소 확인 실패', 'errorFrame=start-check-failed', '시작 상태를 확인하지 못해 취소하지 않았어요.', press('시작 취소')),
      at('start-expired', '2시간 지난 시작 요청', 'errorFrame=start-expired', '이전 시작 요청은 오래되어 취소했어요.'),
      at('start-deload', '디로딩 운동 시작 미확인', 'deload=1&mode=workout-unknown', '시작 취소'),
    ] },
    { title: '운동 종료가 거절될 때', situations: each('error', 'errorFrame=', [
      ['finish-refused', '입력한 기록 확인 필요', '입력한 기록을 확인한 뒤 다시 종료해 주세요.', ...finishWorkout],
      ['finish-refused-clock', '기기 시각 확인 필요', '기기의 날짜와 시간 설정을 확인한 뒤 다시 종료해 주세요.', ...finishWorkout],
    ]) },
    { title: '서버에 저장하지 못한 운동', situations: [
      at('kept', '홈 안내', 'errorFrame=kept', '저장하지 못한 운동 2건'),
      at('kept-list', '내용 확인', 'errorFrame=kept', '내용을 읽을 수 없는 기록', press('확인하기')),
      at('kept-delete', '지우기 확인', 'errorFrame=kept', '이 운동 기록을 지울까요?', press('확인하기'), press('이 기기에서 지우기')),
      at('kept-failed', '지우기 실패', 'errorFrame=kept-failed', '기록을 지우지 못했어요.', press('확인하기'), press('이 기기에서 지우기'), press('지우기')),
    ] },
    { title: '서버가 이전 상태로 돌아갔을 때', situations: [
      at('restored', '안내', 'errorFrame=restored', '기록 지우고 계속'),
      at('restored-confirm', '지우기 확인', 'errorFrame=restored', '이 기기의 기록을 지울까요?', press('기록 지우고 계속')),
      at('restored-done', '지운 뒤 홈', 'errorFrame=restored', '운동 시작', press('기록 지우고 계속'), press('지우고 계속')),
      at('restored-failed', '지우기 실패', 'errorFrame=restored-failed', '기기의 기록을 지우지 못했어요.', press('기록 지우고 계속'), press('지우고 계속')),
    ] },
    { title: '데모·로그인이 끝났을 때', situations: [
      ...each('error', 'errorFrame=', [
        ['demo-closed', '예시 데이터 재준비로 종료', '예시 데이터가 새로 준비돼 데모가 종료됐어요.'],
        ['demo-expired', '데모 이용 시간 종료', '데모 이용 시간이 종료됐어요.'],
        ['demo-limited', '데모 로그인 횟수 제한', '후 다시 시도해 주세요.'],
      ]),
      at('login-expired-notice', '로그인 만료 후 로그인 화면', 'authAccount=1&scenario=login-expired', '로그인이 만료됐어요.'),
    ] },
    { title: '네트워크·서버', situations: each('error', 'errorFrame=', [
      ['internet', '인터넷 연결 실패', '인터넷 연결을 확인해 주세요'],
      ['server', '서버 연결 실패', '홈을 불러오지 못했어요'],
      ['timeout', '요청 Timeout', '응답을 기다리는 시간이 길어졌어요'],
      ['http-500', 'HTTP 500', '서비스가 요청을 처리하지 못했어요'],
      ['http-502', 'HTTP 502', '서비스 응답을 받아오지 못했어요'],
      ['http-503', 'HTTP 503', '서비스를 지금 이용하기 어려워요'],
      ['http-504', 'HTTP 504', '서비스 응답이 늦어졌어요'],
      ['http-429', 'HTTP 429', '지금은 더 요청할 수 없어요'],
    ]) },
    { title: '인증·권한', situations: each('error', 'errorFrame=', [
      ['expired', '로그인 만료', '로그인 상태를 다시 확인해 주세요'],
      ['forbidden', '권한 부족', '이 기능을 사용할 권한이 없어요'],
      ['editor', '편집권 충돌', '운동 편집 권한'],
      ['conflict', '상태 충돌', '최신 상태를 확인해 주세요'],
    ]) },
    { title: '운동 저장·복구', situations: each('error', 'errorFrame=', [
      ['snapshot', '저장 결과 미확인', '저장 결과 확인'],
      ['finish', '종료 결과 미확인', '운동 종료 상태 확인'],
      ['readback', '저장 성공 후 조회 실패', '운동 정보 다시 조회'],
      ['indexeddb', '이 기기에 저장 실패', '저장 실패'],
    ]) },
    { title: '앱 실행', situations: each('error', 'errorFrame=', [
      ['startup', '앱 시작 실패', '앱 화면을 열지 못했어요'],
      ['render', '화면 표시 오류 · 보내지 않은 운동 있음', '문의 정보 보기'],
      ['render-reopen', '화면 표시 오류 · 앱 다시 열기', '앱 다시 열기'],
    ]) },
    { title: '오류 상세', situations: each('error', 'errorFrame=', [
      ['received', '진단 번호 있음', '진단 번호'],
      ['unconfirmed', '진단 번호 없음', '요청 번호'],
      ['no-request', '요청 번호 없음', '문의하기'],
    ]) },
    { title: '오류 제보', situations: [
      at('report-write', '제보 작성', 'errorFrame=report-sent', '함께 보낼 오류 내용', press('오류 자세히'), press('문의하기')),
      ...each('report', 'errorFrame=report-', [
        ['sent', '접수 완료', '문의를 접수했어요.', ...reportError],
        ['retry', '전송 실패', '문의를 보내지 못했어요.', ...reportError],
        ['soon', '1분에 한 번 제한', '문의는 1분에 한 번', ...reportError],
        ['daily', '하루 5건 제한', '문의 5건을 모두 보냈어요.', ...reportError],
        ['open', '처리 중 3건 제한', '처리 중인 문의가 3건 있어요.', ...reportError],
        ['account', '로그인 계정이 바뀜', '로그인한 계정이 바뀌었어요.', ...reportError],
        ['guest', '로그인 전·데모', '문의 정보 복사', press('오류 자세히')],
      ]),
    ] },
  ] },
  { id: 'components', title: '공통 컴포넌트·아이콘', groups: [
    { title: '모달', situations: [
      ['info', '일반 안내', '증량 가능'], ['success', '성공', '변경 사항이 저장됐어요.', '성공 모달 디자인 예시'], ['finish', '미완료 운동 종료', '운동을 종료할까요?'],
      ['delete', '삭제 확인', '운동 기록을 삭제할까요?'], ['discard', '미저장 변경', '변경사항을 버릴까요?'], ['alert', '단일 안내', '기록을 불러오지 못했어요'],
      ['recover', '저장 결과 미확인', '저장 결과를 확인해 주세요'], ['critical', '입력 저장 실패', '입력을 저장하지 못했어요'], ['saving', '저장 처리 중', '변경 사항을 저장할까요?'],
    ].map(([id, label, shows, button = label]) => at('dialog-' + id, label, 'components=1&component=dialog', shows, tool(button),
      ...id === 'saving' ? [press('저장', 'dialog[open]')] : [])) },
    { title: '토스트', situations: ['성공', '오류', '안내', '경고'].map((label, index) =>
      at('toast-' + index, label, 'components=1&component=toast', '알림 닫기', tool(label))) },
    { title: '상태와 안내', situations: [
      at('component-button', '버튼', 'components=1&component=button', '루틴 삭제', tool('버튼 예시')),
      at('component-loading', '콘텐츠 로딩', 'components=1&component=loading', '', tool('스켈레톤 표시')),
      ...['기본 서브페이지 헤더 보기', '긴 제목', '우측 액션형'].map((label, index) =>
      at('component-header-' + index, ['화면 제목', '긴 화면 제목', '버튼이 있는 화면 제목'][index], 'components=1&component=header', '헤더 예시 닫기', tool(label))),
      at('component-empty-routine', '루틴 없음', 'components=1&component=empty', '등록된 루틴이 없어요', tool('루틴 없음')),
      at('component-empty-history', '기록 없음', 'components=1&component=empty', '아직 운동 기록이 없어요', tool('기록 없음')),
      at('component-empty-search', '검색 결과 없음', 'components=1&component=empty', '검색 결과가 없어요', tool('검색 결과 없음')),
      at('component-empty-cards', '빈 카드 모음', 'fixture=record-cards&emptyCards=1', '분석할 주간 일정이 없어요'),
      at('component-status', '상태 태그', 'components=1&component=status', '증량 가능', tool('상태 표시 예시')),
      at('component-refresh', '다시 시도 성공', 'components=1&component=refresh', '알림 닫기', tool('조회 성공'), press('다시 시도')),
      at('component-refresh-failed', '다시 시도 실패', 'components=1&component=refresh', '알림 닫기', tool('조회 실패'), press('다시 시도')),
    ] },
    { title: '선택·입력', situations: [
      at('component-search', '검색과 태그', 'components=1&component=tags', '운동량 추이', tool('검색 태그 UI')),
      at('component-dropdowns', '드롭다운', 'dropdowns=1', ''),
      at('component-controls', '중량·숫자·타이머 입력', 'controls=1', ''),
    ] },
    { title: '아이콘', situations: [at('icons', '기본 테마', 'icons=1', '하단 내비게이션'), at('icons-deload', '디로딩 테마', 'icons=1&theme=deload', '하단 내비게이션')] },
  ] },
  { id: 'start', title: '시작 화면·가이드', groups: [
    { title: '제작 중인 화면', situations: [
      at('welcome', '시작 화면', 'fixture=welcome', ''),
      at('onboarding', '첫 운동까지의 홈', 'fixture=onboarding', ''),
      at('spotlight', '운동 화면 가이드', 'fixture=spotlight', ''),
    ] },
  ] },
]

export const situations = categories.flatMap(category => category.groups.flatMap(group => group.situations))
export const findSituation = (id: string | null) => situations.find(situation => situation.id === id)
