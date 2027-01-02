import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { Card, StatusNotice } from '../../components/ui.tsx'
import { useDelayedPending } from '../../components/useDelayedPending.ts'
import { GuideRun } from '../guides/GuideRun.tsx'
import type { GuideKind } from '../guides/guide-run.ts'
import type { GuideHost } from './useGuideSettings.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { SettingsRow, SettingsRowContent } from './SettingsMain.tsx'
import styles from './SettingsMain.module.css'
import guideStyles from './GuideSettings.module.css'

const guides = [
  ['home', 'lightbulb', '첫 운동 시작하기', '루틴을 준비하고 오늘 운동을 시작하는 방법'],
  ['routine', 'folder', '루틴 및 주간 일정', '루틴을 만들고 주간 일정을 설정하는 방법'],
  ['workout', 'weight', '운동 수행', '중량과 횟수 입력부터 운동 종료까지'],
  ['records', 'book', '운동 기록', '운동 기록과 성장 변화를 확인하는 방법'],
] as const

type Run = { guide: GuideKind; controller: AbortController; shown: boolean; report: GuideHost['onResult'] }

export function GuideList({ reason, onBack, onResult, onIntent, prepare }: Pick<GuideHost, 'onResult' | 'onIntent' | 'prepare'> & {
  reason: string | null; onBack: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const buttons = useRef(new Map<GuideKind, HTMLButtonElement>())
  const active = useRef<Run | null>(null)
  const restore = useRef<{ guide: GuideKind; top: number } | null>(null)
  const [run, setRun] = useState<Run>()
  const [failed, setFailed] = useState<GuideKind>()
  const [preparing, setPreparing] = useState(false)
  const loading = useDelayedPending(preparing && !!run)
  const feedback = reason ? undefined : loading ? run?.guide : failed
  const feedbackRow = useRef<HTMLDivElement>(null)
  const start = (guide: GuideKind) => {
    if (active.current || reason) return
    const request = { guide, controller: new AbortController(), report: onResult, shown: false }
    active.current = request
    restore.current = { guide, top: window.scrollY }
    setFailed(undefined)
    setPreparing(true)
    setRun(request)
  }
  const shown = useCallback(() => {
    if (active.current) active.current.shown = true
    setPreparing(false)
  }, [])
  const cancel = useCallback(() => {
    const request = active.current
    if (!request) return
    active.current = null
    request.controller.abort()
    request.report({ guide: request.guide, source: 'MANUAL', reason: 'cancel', shown: request.shown })
    setRun(undefined)
  }, [])
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented || active.current?.shown) return
      event.preventDefault()
      if (active.current) cancel()
      else onBack()
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('pagehide', cancel)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('pagehide', cancel)
      cancel()
    }
  }, [cancel, onBack])
  useLayoutEffect(() => {
    if (reason) cancel()
    if (!run && restore.current) {
      const { guide, top } = restore.current
      restore.current = null
      const row = buttons.current.get(guide)
      if (row && !row.disabled) {
        row.focus({ preventScroll: true })
        window.scrollTo({ top, behavior: 'instant' })
      } else heading.current?.focus()
    }
  }, [reason, run, cancel])
  useLayoutEffect(() => {
    const row = feedbackRow.current
    if (!row) return
    // Keep the selection and its feedback together, including on rotation.
    const reveal = () => row.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    reveal()
    window.addEventListener('resize', reveal)
    return () => window.removeEventListener('resize', reveal)
  }, [feedback, failed])
  return <section aria-label="사용 가이드" className={styles.page}>
    <RecordSubpageHeader title="사용 가이드" onBack={onBack} backLabel="설정으로" headingRef={heading} />
    {reason && <StatusNotice>{reason}</StatusNotice>}
    <Card className={styles.rows}>
      {guides.map(([guide, icon, title, description]) =>
        <div key={guide} className={guideStyles.item} ref={feedback === guide ? feedbackRow : undefined}>
          <SettingsRow icon={icon}
            ref={button => { if (button) buttons.current.set(guide, button); else buttons.current.delete(guide) }}
            title={title} description={description} wrapDescription unavailableLabel=""
            onClick={reason ? undefined : () => start(guide)} busy={!!run} />
          {feedback === guide && (failed
            ? <div className={guideStyles.failure}><ReadError action={<RefreshButton appearance="retry" onRefresh={() => start(guide)} />} /></div>
            : <StatusNotice block><span className="sr-only">{title} </span>가이드를 준비하고 있어요.</StatusNotice>)}
        </div>)}
    </Card>
    <Card className={styles.rows}>
      <div className={guideStyles.item}>
        <a className={styles.row + ' ' + styles.itemLayout} data-wrap-description
          href="https://overload.comma.my/guide/" target="_blank" rel="noopener noreferrer">
          <SettingsRowContent icon="globe" title="상세 사용 가이드"
            description={<>웹에서 보는 기능별 자세한 설명<span className={guideStyles.address}>overload.comma.my/guide</span></>} />
          <Icon icon={settingsIcons.externalLink} />
          <span className="sr-only">새 창에서 열기</span>
        </a>
      </div>
    </Card>
    {run && !reason && <GuideRun guide={run.guide} source="MANUAL" signal={run.controller.signal}
      prepare={prepare} onIntent={onIntent} onShown={shown} onExit={result => {
        if (active.current !== run) return
        active.current = null
        setRun(undefined)
        if (result.reason === 'failure') setFailed(result.guide)
        run.report(result)
      }} />}
  </section>
}
