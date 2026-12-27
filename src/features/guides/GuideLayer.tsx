import type { ReactNode } from 'react'
import { SpotlightGuide } from '../../components/spotlight/SpotlightGuide.tsx'
import type { SpotlightStep } from '../../components/spotlight/spotlight-types.ts'
import type { ExampleProps } from './guide-run.ts'

function navigation(stage: HTMLElement) {
  return stage.closest('.app-shell')?.querySelector<HTMLElement>('nav:has([data-tab])') ?? null
}

export function GuideLayer({ run, steps, children, notice, advance }: {
  run: ExampleProps; steps: readonly SpotlightStep[]; children: ReactNode; notice?: ReactNode; advance?: boolean
}) {
  return <SpotlightGuide step={run.step} steps={steps} onStep={run.move} onClose={run.finish} onIntent={run.intent}
    returnReady reserveDocks notice={notice} advance={advance} onFailure={run.fail} navigation={navigation}
    exampleLabel="예시 · 실제 데이터에 저장되지 않아요">
    {children}
  </SpotlightGuide>
}
