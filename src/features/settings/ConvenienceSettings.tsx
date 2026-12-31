import { useLayoutEffect, useRef } from 'react'
import { Card } from '../../components/ui.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { SettingsReveal } from '../../components/common-ui/SettingsReveal.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { usePublicDemo } from '../auth/context.ts'
import { AUTO_START_MINUTES, useAutoStart, useCardioEstimate, useWeightGuide } from './convenience.ts'
import { Icon } from '../../components/icons/Icon.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { Times, ToggleSection } from './RestAlertSettings.tsx'
import styles from './RestAlertSettings.module.css'

export function ConvenienceSettings({ userId, onBack }: { userId: string; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [autoStart, saveAutoStart] = useAutoStart(userId)
  const [weightGuide, saveWeightGuide] = useWeightGuide(userId)
  const [estimate, saveEstimate] = useCardioEstimate(userId)
  const feedback = useSuccessToast('convenience:' + userId)
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  const change = <T,>(save: (next: T) => boolean, next: T) => {
    if (save(next)) feedback.clear()
    else feedback.show('설정을 저장하지 못했어요.', 'error')
  }
  return <section aria-label="편의 기능" className={styles.page}>
    <RecordSubpageHeader title="편의 기능" onBack={onBack} backLabel="설정으로" headingRef={heading} />
    <Card className={styles.card}>
      <ToggleSection title="운동 자동 시작" icon={<Icon icon={settingsIcons.timer} />} checked={autoStart.on} onToggle={() => change(saveAutoStart, { ...autoStart, on: !autoStart.on })}>
        <p>웨이트 준비 시간이 끝나면 운동을 자동으로 시작해요.</p>
        <SettingsReveal open={autoStart.on}><Times label="준비 화면이 나오고 몇 분 뒤에 시작할까요?" unit="분" options={AUTO_START_MINUTES} selected={autoStart.minutes}
          onSelect={minutes => change(saveAutoStart, { ...autoStart, minutes })} /></SettingsReveal>
      </ToggleSection>
      <ToggleSection title="운동 중 중량 안내" icon={<Icon icon={settingsIcons.weight} />} checked={weightGuide} onToggle={() => change(saveWeightGuide, !weightGuide)}>
        <p>세트를 마치면 증량 · 감량 안내를 보여줘요. 꺼도 종료 요약과 기록에는 표시돼요.</p>
      </ToggleSection>
      <ToggleSection title="유산소 거리 자동 추정" icon={<Icon icon={settingsIcons.sliders} />} checked={estimate} onToggle={() => change(saveEstimate, !estimate)}>
        <p>실제 평균 속도와 활동 시간으로 거리를 계산해요.</p>
      </ToggleSection>
    </Card>
    <p className={styles.note}>{usePublicDemo() ? '변경한 설정은 이번 데모에서만 적용돼요.' : '설정은 이 기기에만 저장돼요.'}</p>
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} />
  </section>
}
