import home from '../../../src/features/home/Home.module.css'
import type { OnboardingScenario } from './onboarding-scenarios.ts'

export type Step = typeof guideSteps[number]['step']
export type GuideCase = OnboardingScenario & { step: Step | null }

export const guideSteps = [
  { step: 1, label: 'STEP 1 첫 루틴 준비', target: '.' + home.setupActions,
    title: '첫 루틴을 준비해 볼까요?', body: '평소 하던 운동으로 루틴을 만들거나, 저장해 둔 루틴을 가져오세요.' },
  { step: 2, label: 'STEP 2 오늘 할 루틴 선택', target: '.' + home.setupChooser, panel: '[data-dropdown-panel]', example: true, radius: 11,
    title: '오늘 할 루틴을 선택하세요', body: '주간 일정을 설정하지 않아도 원하는 루틴으로 바로 운동할 수 있어요.' },
  { step: 3, label: 'STEP 3 운동 시작', target: '[data-click-action="start"]', example: true,
    title: '운동은 이렇게 시작해요', body: '운동 시작을 누르면 세트별 무게와 횟수를 기록할 수 있어요.' },
] as const

export const guideCases: GuideCase[] = [
  { id: 'start', title: '전체 가이드 처음부터 실행', step: 1 as const },
  ...guideSteps.map(({ step, label }) => ({ id: 'step-' + step, title: label, step })),
  { id: 'complete', title: '가이드 완료 후 원래 홈', step: null },
  { id: 'skip', title: '가이드 건너뛰기 후 원래 홈', step: null },
].map((item, index) => ({ ...item, number: '0' + (index + 1), settled: true }))
