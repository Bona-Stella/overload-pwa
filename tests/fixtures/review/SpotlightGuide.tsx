import { SpotlightGuide } from '../../../src/components/spotlight/SpotlightGuide.tsx'
import type { SpotlightProps } from '../../../src/components/spotlight/SpotlightGuide.tsx'

export { SpotlightReveal } from '../../../src/components/spotlight/SpotlightGuide.tsx'

type PreviewProps = Omit<SpotlightProps, 'visible' | 'revision' | 'navigation' | 'additionalControls'> & {
  hidden: boolean
  suspended?: boolean
  replay?: number
}

function navigation(stage: HTMLElement) {
  return stage.closest('.app-shell')?.querySelector<HTMLElement>('nav:has([data-tab])') ?? null
}

function reviewControls(stage: HTMLElement) {
  const handle = stage.closest('.app-shell')?.querySelector<HTMLElement>('[data-guide]')
  return handle?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? [handle] : []
}

export function Spotlight({ hidden, suspended, replay, ...props }: PreviewProps) {
  return <SpotlightGuide {...props} visible={!hidden && !suspended} revision={replay}
    navigation={navigation} additionalControls={reviewControls} />
}
