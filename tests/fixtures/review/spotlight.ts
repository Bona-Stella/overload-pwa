import { homeSteps as guideSteps } from '../../../src/features/guides/home.ts'
import type { OnboardingScenario } from './onboarding-scenarios.ts'

export type Step = typeof guideSteps[number]['step']
export type GuideCase = OnboardingScenario & { step: Step | null }

export { guideSteps }

export const guideCases: GuideCase[] = [
  { id: 'start', title: '전체 가이드 처음부터 실행', step: 1 as const },
  ...guideSteps.map(({ step, label }) => ({ id: 'step-' + step, title: label, step })),
  { id: 'complete', title: '가이드 완료 후 원래 홈', step: null },
  { id: 'skip', title: '가이드 건너뛰기 후 원래 홈', step: null },
].map((item, index) => ({ ...item, number: '0' + (index + 1), settled: true }))
