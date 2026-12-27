import { useCallback, useLayoutEffect, useRef } from 'react'
import { navigateBack, useScreenHistory } from '../../app/navigation.ts'
import type { GuideResult, prepareGuide } from '../guides/guide-run.ts'
import { guideAccess } from '../guides/manual-guide.ts'
import type { GuideAccount, GuideSafety } from '../guides/manual-guide.ts'
import { SettingsRow } from './SettingsMain.tsx'
import { GuideList } from './GuideSettings.tsx'

export type GuideHost = {
  account: GuideAccount
  workout: GuideSafety
  onIntent?: (result: GuideResult) => void
  onResult: (result: GuideResult) => void
  prepare?: typeof prepareGuide
}
type Selection = { userId: string; tab: string; settingsView?: string; guideReturnScroll?: number }

// Share the account's Settings entry. GuideRun alone owns the transient child.
export function useGuideSettings({ account, workout, onResult, onIntent, prepare }: GuideHost) {
  const access = guideAccess(account, workout)
  const [route, change] = useScreenHistory<Selection | null>('app:' + account.userId, null)
  const trigger = useRef<HTMLButtonElement>(null)
  const top = useRef<number | null>(null)
  const settings = !!access && route?.userId === access.userId && route.tab === 'settings'
  const open = settings && route.settingsView === 'guides'
  useLayoutEffect(() => {
    if (open) top.current = route.guideReturnScroll ?? 0
    else if (top.current !== null) {
      if (settings && (!route.settingsView || route.settingsView === 'main')) {
        trigger.current?.focus({ preventScroll: true })
        window.scrollTo({ top: top.current, behavior: 'instant' })
      }
      top.current = null
    }
  }, [open, settings, route])
  const back = useCallback(() => navigateBack(() => change(current => current && {
    ...current, settingsView: 'main', guideReturnScroll: undefined,
  }, true)), [change])
  if (!access || !settings) return {}
  return {
    row: <SettingsRow ref={trigger} title="사용 가이드" icon="book" wrapDescription unavailableLabel=""
      description={access.reason ?? '운동 준비부터 기록 확인까지'}
      onClick={access.reason ? undefined : () => change(current => current && {
        ...current, settingsView: 'guides', guideReturnScroll: window.scrollY,
      })} />,
    page: open && <GuideList key={access.userId + ':' + access.generation}
      reason={access.reason} onBack={back} onResult={onResult} onIntent={onIntent} prepare={prepare} />,
  }
}
