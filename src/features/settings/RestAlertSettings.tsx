import { Icon } from '../../components/icons/Icon.tsx'
import { restAlertIcons } from '../../components/icons/rest-alert.tsx'
import { restBandInfo } from '../../components/icons/settings.tsx'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { SettingsReveal } from '../../components/common-ui/SettingsReveal.tsx'
import { Switch, SwitchMark } from '../../components/common-ui/Switch.tsx'
import { ContinuousSettingsRange } from '../../components/common-ui/ContinuousSettingsRange.tsx'
import { Dialog } from '../../components/Dialog.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { usePublicDemo } from '../auth/context.ts'
import { DemoReadOnlyNotice } from '../demo/DemoReadOnlyNotice.tsx'
import { RestCountdown } from '../workout-flow/WorkoutFrame.tsx'
import { REST_MIDDLE_OPTIONS, REST_PREVIEW_SECONDS, restAlertVisual } from '../workout-flow/rest-alerts.ts'
import type { RestAlerts } from '../workout-flow/rest-alerts.ts'
import { useRestAudio, useRestTimerAudio } from '../workout-flow/useRestAudio.ts'
import flow from '../workout-flow/WorkoutFlow.module.css'
import styles from './RestAlertSettings.module.css'

const inactiveIcons = { dim: 'dimOff', flash: 'flashOff', sound: 'soundOff', middle: 'middleOff' } as const
const visualChoiceNote = '화면 어둡게와 화면 깜빡임은 동시에 사용할 수 없어요. 필요할 때 하나만 선택해 주세요.'
type AlertIcon = keyof typeof inactiveIcons
type IconName = AlertIcon | typeof inactiveIcons[AlertIcon] | 'quiet' | 'play' | 'pause'

function RestAlertIcon({ name }: { name: IconName }) {
  return <Icon icon={restAlertIcons[name]} />
}
const alertIcon = (name: AlertIcon, on: boolean) => <RestAlertIcon name={on ? name : inactiveIcons[name]} />

/** One switch with its explanation and detail choices. Shared by the settings screens made of switches. */
export function ToggleSection({ title, icon, checked, locked, pending, onToggle, onPlay, playing, playDisabled, action, children }: {
  title: string; icon?: ReactNode; checked: boolean; locked?: boolean; pending?: boolean; onToggle: () => void
  onPlay?: () => void; playing?: boolean; playDisabled?: boolean; action?: ReactNode; children?: ReactNode
}) {
  return <section className={styles.setting} aria-label={`${title} 설정`}>
    <div className={styles.settingHeading}>
      <h2 data-on={checked || undefined}>{icon}{title}</h2>
      {onPlay && <Button shape="control" variant="quiet" className={styles.sample} aria-label={`${title} 미리듣기${playing ? ' 중지' : ''}`}
        disabled={locked || playDisabled} pending={pending} onClick={onPlay}><RestAlertIcon name={playing ? 'pause' : 'play'} /></Button>}
      {action && <span className={styles.action}>{action}</span>}
      <Switch className={styles.switch} aria-label={title} checked={checked} disabled={locked} pending={pending} onClick={onToggle} />
    </div>
    {children}
  </section>
}

export function Times<T extends number>({ label, unit = '초 전', options, selected, disabled, pending, onSelect }: {
  label: string; unit?: string; options: readonly T[]; selected: T; disabled?: boolean; pending?: boolean; onSelect: (value: T) => void
}) {
  return <div className={styles.field}>
    <span>{label}</span>
    <div className={styles.segments} role="group" aria-label={label}>
      {options.map(value => <Button variant="quiet" key={value} aria-pressed={selected === value} disabled={disabled} pending={pending} onClick={() => onSelect(value)}>{value}{unit}</Button>)}
    </div>
  </div>
}

function LocationChoice({ location, selected, disabled, pending, onToggle }: {
  location: 'top' | 'bottom'; selected: boolean; disabled: boolean; pending: boolean; onToggle: () => void
}) {
  const title = location === 'top' ? '상단 상태 영역' : '하단 휴식 영역'
  return <Button className={styles.location} role="switch" aria-label={title} aria-checked={selected} disabled={disabled} pending={pending} onClick={onToggle}>
    <span className={styles.locationHeading}>{title}<SwitchMark on={selected} /></span>
    <span className={styles.locationDiagram} data-location={location} aria-hidden="true"><i />{location === 'top' && <><i /><i /></>}</span>
  </Button>
}

function FlashPreview({ alerts, seconds, running }: { alerts: RestAlerts; seconds: number; running: boolean }) {
  const visual = restAlertVisual(alerts, running ? seconds : 0)
  return <div className={styles.previewPair}>
    <div className={styles.previewSlot} data-muted={!alerts.top || undefined}>
      <div className={styles.slotLabel}>상단<i aria-hidden="true" /></div>
      <div className={`${styles.previewSurface} ${flow.restFlash}`} data-flash={visual.top || undefined}>
        <div className={styles.mockClock}><i /><i /><strong>00:{String(seconds).padStart(2, '0')}</strong></div>
        <span className={styles.progressStub} aria-hidden="true" />
      </div>
    </div>
    <div className={styles.previewSlot} data-muted={!alerts.bottom || undefined}>
      <div className={styles.slotLabel}>하단<i aria-hidden="true" /></div>
      <div className={styles.previewSurface}>
        <div className={`${styles.mockPrepare} ${flow.restFlashBar}`} data-flash={visual.bottom || undefined}><b>다음 세트 준비</b><strong>{seconds}초</strong></div>
      </div>
    </div>
  </div>
}

export function RestAlertSettings({ alerts, onChange, onBack, review = false, locked = false, canTestRest = false, children }: {
  alerts: RestAlerts; onChange: (next: RestAlerts) => boolean | void; onBack: () => void; review?: boolean; locked?: boolean; canTestRest?: boolean; children?: ReactNode
}) {
  const [volumeDraft, setVolumeDraft] = useState<number | null>(null)
  const [run, setRun] = useState<{ id: string; ends: number; alerts: RestAlerts } | null>(null)
  const previewAlerts = run?.alerts ?? alerts
  const audio = useRestAudio(previewAlerts.sound || previewAlerts.middle, previewAlerts.volume)
  const { stop, unlock, sample } = audio
  const title = useRef<HTMLHeadingElement>(null)
  const previewSequence = useRef(0)
  const previewTrigger = useRef<HTMLButtonElement>(null)
  const restorePreviewFocus = useCallback(() => previewTrigger.current?.focus({ preventScroll: true }), [])
  const dimPreviewButton = useRef<HTMLButtonElement>(null)
  const preview = useRef<HTMLElement>(null)
  const [now, setNow] = useState(0)
  const seconds = run ? Math.max(0, Math.ceil((run.ends - now) / 1000)) : 0
  const [completed, setCompleted] = useState(false)
  const [saveIssue, setSaveIssue] = useState(false)
  const [playIssue, setPlayIssue] = useState(false)
  const [playingSample, setPlayingSample] = useState<1 | 3 | null>(null)
  const sampleRequest = useRef<{ count: 1 | 3 } | null>(null)
  const running = run !== null
  // The rest test only shortens this device's own rest, so it stays available in the public demo.
  const fixed = usePublicDemo() || running
  const displayedVolume = volumeDraft ?? alerts.volume
  const dim = alerts.visual === 'dim'
  const flash = alerts.visual === 'flash'
  const previewDim = previewAlerts.visual === 'dim'
  const previewFlash = previewAlerts.visual === 'flash'
  useRestTimerAudio(audio, { id: run?.id ?? null, ends: run?.ends, remaining: seconds, now, countdown: previewAlerts.sound, middleAt: previewAlerts.middle ? 10 : undefined })

  useLayoutEffect(() => { title.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => () => { sampleRequest.current = null }, [])
  useEffect(() => {
    if (!run) return
    const { ends } = run
    const tick = () => {
      const current = Date.now()
      setNow(current)
      if (current >= ends) { stop(); setCompleted(true); setRun(null) }
    }
    const timer = window.setInterval(tick, 80)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pageshow', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('pageshow', tick)
    }
  }, [run, stop])
  useEffect(() => {
    if (running && !previewDim) preview.current?.scrollIntoView({ block: 'nearest' })
  }, [running, previewDim])

  const stopSample = () => {
    sampleRequest.current = null
    stop()
    setPlayingSample(null)
  }
  const update = (patch: Partial<RestAlerts>) => {
    if (locked || running) return
    stopSample()
    setCompleted(false)
    setPlayIssue(false)
    setSaveIssue(onChange({ ...alerts, ...patch }) === false)
  }
  const commitVolume = (value: number) => {
    setVolumeDraft(null)
    if (value !== alerts.volume) update({ volume: value })
  }
  const playSample = async (count: 1 | 3) => {
    if (sampleRequest.current?.count === count) { stopSample(); return }
    const request = { count }
    sampleRequest.current = request
    setPlayingSample(null)
    setPlayIssue(false)
    const result = await sample(count, () => {
      if (sampleRequest.current === request) setPlayingSample(count)
    })
    if (sampleRequest.current !== request) return
    sampleRequest.current = null
    setPlayingSample(null)
    if (result === 'unavailable') setPlayIssue(true)
  }
  const start = () => {
    if (running) return
    stopSample()
    if ((alerts.sound || alerts.middle) && alerts.volume) void unlock()
    const started = Date.now()
    setPlayIssue(false); setCompleted(false); setNow(started)
    setRun({ id: `preview:${++previewSequence.current}`, ends: started + REST_PREVIEW_SECONDS * 1000, alerts })
  }
  const close = () => { stop(); setRun(null); setCompleted(false) }
  const previewButton = <Button ref={running && previewDim ? dimPreviewButton : previewTrigger} className={styles.previewButton}
    aria-pressed={running} onClick={running ? close : start}><RestAlertIcon name={running ? 'pause' : 'play'} />알림 미리보기</Button>
  const text = running ? `종료까지 ${seconds}초` : completed ? '시연 완료' : '시연 준비'

  return <section className={styles.page} aria-label="휴식 타이머 알림">
    <RecordSubpageHeader title="휴식 타이머 알림" onBack={onBack} backLabel="설정으로" headingRef={title} />
    <DemoReadOnlyNotice>데모에서는 설정을 확인할 수만 있어요.</DemoReadOnlyNotice>
    <Card className={styles.card}>
      <ToggleSection title="화면 어둡게" icon={alertIcon('dim', dim)} checked={dim} locked={fixed} pending={locked} onToggle={() => update({ visual: dim ? 'off' : 'dim' })}>
        <SettingsReveal open={flash}><p>{visualChoiceNote}</p></SettingsReveal>
        <SettingsReveal open={dim}><p>휴식이 시작되면 바로 화면을 어둡게 하고 남은 시간을 크게 보여줘요.</p></SettingsReveal>
      </ToggleSection>
      <ToggleSection title="화면 깜빡임" icon={alertIcon('flash', flash)} checked={flash} locked={fixed} pending={locked} onToggle={() => update({ visual: flash ? 'off' : 'flash' })}>
        <SettingsReveal open={dim}><p>{visualChoiceNote}</p></SettingsReveal>
        <SettingsReveal open={flash}>
          <p>휴식 종료 전, 선택한 운동 화면 영역을 깜빡여 알려줘요.</p>
          <div className={styles.field}>
            <span>알림 표시 위치</span>
            <div className={styles.locationPair} role="group" aria-label="알림 표시 위치">
              <LocationChoice location="top" selected={alerts.top} disabled={fixed} pending={locked} onToggle={() => update({ top: !alerts.top })} />
              <LocationChoice location="bottom" selected={alerts.bottom} disabled={fixed} pending={locked} onToggle={() => update({ bottom: !alerts.bottom })} />
            </div>
          </div>
          <Times label="깜빡임 시작 시점" options={[3, 5, 10] as const} selected={alerts.threshold} disabled={fixed} pending={locked} onSelect={threshold => update({ threshold })} />
        </SettingsReveal>
      </ToggleSection>
      <ToggleSection title="효과음" icon={alertIcon('sound', alerts.sound)} checked={alerts.sound} locked={fixed} pending={locked} onToggle={() => update({ sound: !alerts.sound })}
        onPlay={() => void playSample(1)} playing={playingSample === 1} playDisabled={!alerts.sound || !alerts.volume}>
        <SettingsReveal open={alerts.sound || alerts.middle}>
          <label className={styles.volume}>
            <span>효과음 볼륨 <strong aria-hidden="true">{displayedVolume}%</strong></span>
            <span><RestAlertIcon name="quiet" /><ContinuousSettingsRange label="효과음 볼륨" valueText={displayedVolume + '%'} min={0} max={100} step={5}
              value={displayedVolume} disabled={fixed || locked || !(alerts.sound || alerts.middle)}
              onChange={value => { stopSample(); setVolumeDraft(value) }} onCommit={commitVolume}
              onCancel={() => setVolumeDraft(null)} /><RestAlertIcon name="sound" /></span>
          </label></SettingsReveal>
        <SettingsReveal open={alerts.sound}><p>휴식 종료 전 마지막 5초에 효과음이 재생돼요.</p></SettingsReveal>
      </ToggleSection>
      <ToggleSection title="중간 알림음" icon={alertIcon('middle', alerts.middle)} checked={alerts.middle} locked={fixed} pending={locked} onToggle={() => update({ middle: !alerts.middle })}
        onPlay={() => void playSample(3)} playing={playingSample === 3} playDisabled={!(alerts.sound || alerts.middle) || !alerts.volume}>
        <SettingsReveal open={alerts.middle}><Times label="휴식 종료 몇 초 전에 알릴까요?" options={REST_MIDDLE_OPTIONS} selected={alerts.middleAt} disabled={fixed} pending={locked}
          onSelect={middleAt => update({ middleAt })} /></SettingsReveal>
      </ToggleSection>
      {canTestRest && <ToggleSection title="휴식 테스트" checked={alerts.testMode} locked={running} pending={locked} onToggle={() => update({ testMode: !alerts.testMode })}>
        <div className={styles.staticDescription}><p>켜면 실제 운동의 휴식 시간이 12초로 적용돼요.</p></div>
      </ToggleSection>}
    </Card>
    {canTestRest && saveIssue && <StatusNotice error>이 기기에서 휴식 테스트 설정을 저장하지 못했어요.</StatusNotice>}
    {children}
    {running && previewDim ? <div className={styles.previewButtonSpace} /> : previewButton}
    {playIssue && <StatusNotice>이 브라우저에서 효과음을 재생하지 못했어요.</StatusNotice>}
    <SettingsReveal className={styles.previewFold} open={previewFlash || running && !previewDim || completed}><Card ref={preview} className={styles.preview} aria-label="미리보기">
      <div className={styles.previewHeading}><h2>미리보기</h2><span>{text}</span></div>
      <SettingsReveal className={styles.previewDetails} open={previewFlash}><FlashPreview alerts={previewAlerts} seconds={running || completed ? seconds : previewAlerts.threshold} running={running} /></SettingsReveal>
    </Card></SettingsReveal>
    <p className={styles.note}><Icon icon={restBandInfo} /><span>효과음 크기는 기기 음량과 브라우저 환경의 영향을 받을 수 있어요.</span></p>
    {review && <p className={styles.note}>UI 검토용 설정이에요.</p>}
    {running && previewDim && <div className={styles.dimPreview}>
      <Dialog title="화면 어둡게 미리보기" surface="fullscreen" onClose={close} initialFocus={dimPreviewButton} onDismissed={restorePreviewFocus}>
        {previewButton}<RestCountdown seconds={seconds} />
      </Dialog>
    </div>}
  </section>
}
