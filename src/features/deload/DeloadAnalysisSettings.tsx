import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { DeloadMoon } from '../../components/DeloadMoon.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { Button, Card, Help, StatusNotice } from '../../components/ui.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { chevronRight } from '../../components/icons/common.tsx'
import { periodCalendar } from '../../components/icons/period.tsx'
import { recordIcons } from '../../components/icons/record.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import type { RestExitGuard } from '../settings/RestSettings.tsx'
import { cardioMotionValue } from '../workout-online/cardio-measurement.ts'
import type { TrainingSchedule } from '../workout-online/useTrainingSchedule.ts'
import { SwitchMark } from '../settings/RestAlertSettings.tsx'
import { ReturnToGeneral } from './DeloadDetail.tsx'
import { DeloadPolicyRange } from './DeloadPolicyRange.tsx'
import { defaultDeloadPolicy, deloadPolicyFields, sameDeloadPolicy, validDeloadPolicyValue } from './policy.ts'
import type { DeloadPolicy, DeloadPolicyField, DeloadPolicyValues } from './policy.ts'
import type { DeloadControls } from './useDeloadControls.ts'
import styles from './Deload.module.css'
import settings from './DeloadAnalysisSettings.module.css'
import commonUi from '../../components/ui.module.css'
import settingsMain from '../settings/SettingsMain.module.css'

type Draft = { base: DeloadPolicy; values: DeloadPolicyValues; reviewed?: boolean; resetFields?: DeloadPolicyField[] }
const policyFields = Object.keys(deloadPolicyFields) as DeloadPolicyField[]
const motionExample = (value: number) => cardioMotionValue(String(value)).replace(/\.0$/, '')

export function DeloadAnalysisSettings({ training, controls, onBack, onExitGuard }: {
  training: TrainingSchedule
  controls: DeloadControls
  onBack: (guard?: RestExitGuard) => void
  onExitGuard?: (guard: RestExitGuard | null) => void
}) {
  const analysis = training.analysis
  const saved = analysis?.policy
  const [draft, setDraft] = useState<Draft>()
  const [expanded, setExpanded] = useState<DeloadPolicyField>()
  const [needsReview, setNeedsReview] = useState(false)
  const pending = useRef(false)
  const page = useRef<HTMLElement>(null)
  const firstRects = useRef<Map<HTMLElement, DOMRect> | null>(null)
  const animations = useRef<Animation[]>([])
  const footer = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const rangeId = useId()
  const feedback = useSuccessToast('deload-policy')
  const [confirm, confirmation] = useConfirmation()
  const editing = !!draft
  const dirty = !!draft && !sameDeloadPolicy(draft.values, draft.base)
  const checkLatest = needsReview || !!draft && !!saved && draft.base.version !== saved.version
  const saving = controls.busy === 'policy' || controls.busy === 'policy-review'
  const canLeave = useCallback<RestExitGuard>((duringTraversal = false) => !pending.current && (!(dirty || needsReview) || confirm({
    title: '디로딩 설정 변경을 버릴까요?',
    description: <p>저장된 디로딩 설정은 그대로 유지돼요.</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal,
  })), [confirm, dirty, needsReview])

  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  useLayoutEffect(() => {
    const snapshot = firstRects.current
    firstRects.current = null
    if (!snapshot) return
    const finalRects = Array.from(snapshot, ([node, before]) => ({ node, before, after: node.getBoundingClientRect() }))
    for (const { node, before, after } of finalRects) {
      const x = before.left - after.left
      const y = before.top - after.top
      const scale = node.dataset.foldItem === 'surface' ? before.height / after.height : 1
      if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(scale - 1) < 0.005) continue
      animations.current.push(node.animate([
        { transform: `translate(${x}px, ${y}px) scaleY(${scale})`, transformOrigin: 'top left' },
        { transform: 'translate(0, 0)', transformOrigin: 'top left' },
      ], { duration: 190, easing: 'ease' }))
    }
  }, [expanded])
  useEffect(() => () => {
    animations.current.forEach(animation => animation.cancel())
  }, [])
  useEffect(() => {
    if (!editing || !onExitGuard) return
    onExitGuard(canLeave)
    return () => onExitGuard(null)
  }, [editing, canLeave, onExitGuard])
  useLayoutEffect(() => {
    const section = page.current
    const actions = footer.current
    if (!section || !actions) return
    const observer = new ResizeObserver(([entry]) => {
      section.style.setProperty('--fixed-footer-clearance', Math.ceil(entry.borderBoxSize[0].blockSize) + 12 + 'px')
    })
    observer.observe(actions, { box: 'border-box' })
    return () => {
      observer.disconnect()
      section.style.removeProperty('--fixed-footer-clearance')
    }
  }, [editing])

  function change(field: DeloadPolicyField, value: number) {
    if (!validDeloadPolicyValue(field, value)) return
    setDraft(draft => draft && draft.values[field] !== value
      ? { ...draft, values: { ...draft.values, [field]: value } } : draft)
  }
  function snapshotFold() {
    const section = page.current
    if (!section) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      firstRects.current = null
    } else {
      const nodes = Array.from(section.querySelectorAll<HTMLElement>('[data-fold-item]'))
      // Capture the current visual positions before canceling an in-flight transition.
      firstRects.current = new Map(nodes.map(node => [node, node.getBoundingClientRect()]))
    }
    animations.current.forEach(animation => animation.cancel())
    animations.current = []
  }
  function closeDraft() {
    if (expanded) snapshotFold()
    setDraft(undefined)
    setExpanded(undefined)
    setNeedsReview(false)
  }
  async function toggleEdit() {
    if (draft) {
      if (await canLeave()) {
        closeDraft()
        if (controls.issue?.action.startsWith('policy')) controls.clearIssue()
      }
    } else if (saved) {
      feedback.clear()
      setDraft({ base: saved, values: saved })
    }
  }
  async function submit() {
    if (!draft || !saved || controls.busy || pending.current || (!dirty && !checkLatest)) return
    pending.current = true
    try {
      if (checkLatest) {
        const latest = await controls.reviewPolicy()
        if (!latest) return
        const values = { ...latest }
        for (const field of policyFields) {
          if (draft.resetFields?.includes(field) || draft.values[field] !== draft.base[field]) values[field] = draft.values[field]
        }
        if (sameDeloadPolicy(latest, values)) {
          closeDraft()
          feedback.show('서버에 저장된 설정을 확인했어요.')
        } else {
          setDraft({ ...draft, base: latest, values, reviewed: true })
          setNeedsReview(false)
        }
      } else {
        const result = await controls.savePolicy(draft.base.version, draft.values)
        if (result === 'saved') {
          closeDraft()
          feedback.show('디로딩 설정을 저장했어요.')
        } else if (result === 'review') setNeedsReview(true)
      }
    } finally {
      pending.current = false
    }
  }

  function openField(field: DeloadPolicyField) {
    if (!saved || controls.busy) return
    snapshotFold()
    if (!draft) {
      feedback.clear()
      setDraft({ base: saved, values: saved })
    }
    setExpanded(active => active === field ? undefined : field)
  }

  function reset(fields: DeloadPolicyField[]) {
    if (controls.busy || (!draft && !saved)) return
    if (!draft) feedback.clear()
    setDraft(current => {
      const base = current?.base ?? saved
      if (!base) return current
      const values = { ...(current?.values ?? base) }
      for (const field of fields) values[field] = defaultDeloadPolicy[field]
      return { ...current, base, values, resetFields: [...new Set([...(current?.resetFields ?? []), ...fields])] }
    })
  }

  const values = draft?.values ?? saved
  const minutes = values && Math.round(30 * values.cardioTimePercent / 100)
  const speedTenths = values && Math.round(8 * values.cardioSpeedPercent / 10)
  const weight = values && Math.floor(values.weightPercent / 10) * 5
  // Apply server rounding to the 30 min, 8 km/h, 4 km sample before formatting for display.
  const distance = minutes !== undefined && speedTenths !== undefined
    ? Math.round(4_000_000 * minutes * speedTenths / (30 * 80)) / 1_000_000 : undefined
  const surface = <div className={settings.foldSurface} data-fold-item="surface" aria-hidden="true" />

  function cardHeading(title: string, description: string, icon: ReactNode, help: ReactNode, fields?: DeloadPolicyField[]) {
    return <div data-fold-item="position" className={settingsMain.itemLayout + ' ' + settings.heading}>
      <span className={settingsMain.iconBox} aria-hidden="true">{icon}</span>
      <div className={settingsMain.text}>
        <div className={settings.title}>
          <h2>{title}</h2>
          <Help label={title + ' 도움말'} alignToContainer>{help}</Help>
        </div>
        <small>{description}</small>
      </div>
      {fields && <Button compact className={commonUi.cardAction + ' ' + settings.reset}
        aria-label={title + ' 초기화'} disabled={!values || fields.every(field => values[field] === defaultDeloadPolicy[field])}
        pending={!!controls.busy} onClick={() => reset(fields)}>초기화</Button>}
    </div>
  }

  function fieldRow(field: DeloadPolicyField, description?: ReactNode) {
    const current = values?.[field]
    const { label, min, max, step, unit } = deloadPolicyFields[field]
    const open = editing && expanded === field
    const confirmed = (needsReview ? draft?.base : saved) ?? draft?.base
    const modified = !!draft && confirmed?.[field] !== current
    const value = current === undefined ? '—' : <>{current}<small>{unit}</small></>
    const state = current === undefined ? 'empty' : modified ? 'modified' : 'confirmed'
    const descriptionText = current === undefined ? undefined : current + unit + (modified ? ' · 저장 전 변경값' : '')
    const panelId = rangeId + '-' + field
    return <div data-fold-item="position" className={settings.row + ' ' + settings.fieldRow}>
      <Button variant="quiet" className={settings.field} aria-label={label} aria-expanded={open}
        aria-description={descriptionText} aria-controls={current === undefined ? undefined : panelId} disabled={current === undefined}
        pending={!!controls.busy} onClick={() => openField(field)}>
        <span className={settings.line}>
          <span>{label}</span>
          <span className={settings.current}><strong className={settings.value} data-numeric-value={state}>{value}</strong>
            <Icon icon={chevronRight} size={14} strokeLinecap="round" strokeLinejoin="round" /></span>
        </span>
        {description && <span className={settings.description}>{description}</span>}
      </Button>
      {current !== undefined && <DeloadPolicyRange id={panelId} label={label} valueText={descriptionText}
        min={min} max={max} step={step} value={current} open={open} disabled={!!controls.busy}
        onChange={value => change(field, value)}>
        <div className={settings.limits} aria-hidden="true"><span>{min}{unit}</span>
          <strong data-numeric-value={state}>{value}</strong><span>{max}{unit}</span></div>
      </DeloadPolicyRange>}
    </div>
  }

  const issue = controls.issue
  return <section ref={page} className={[styles.page, settings.settingsPage, editing && commonUi.withFixedFooter].filter(Boolean).join(' ')}
    data-editing={editing || undefined} aria-label="디로딩 설정">
    <RecordSubpageHeader title="디로딩 설정" headingRef={heading} onBack={() => onBack(canLeave)}
      backLabel="설정으로" backDisabled={!!controls.busy} action={saved && <Button compact className={commonUi.cardAction} pending={!!controls.busy}
        onClick={() => void toggleEdit()}>{draft ? '취소' : '편집'}</Button>} />
    {issue?.action === 'setting' && <StatusNotice error>{issue.text}</StatusNotice>}
    <form className="stack" onSubmit={event => { event.preventDefault(); void submit() }} aria-busy={saving}>
      <Card className={settings.card}>
        {surface}
        {cardHeading('디로딩 분석', '추천 분석 및 권장 주수 설정', <DeloadMoon />, '분석을 다시 켜면 누적은 0주부터 시작해요. 분석이 꺼져 있어도 디로딩을 직접 시작할 수 있어요.', ['targetWeeks'])}
        <div data-fold-item="position" className={settings.row}>
          <div className={settings.line}><span>추천 분석</span>
            {analysis && <Button variant="quiet" className={settings.switch} role="switch" aria-label="디로딩 분석"
              aria-checked={analysis.enabled} pending={!!controls.busy}
              onClick={() => void controls.setting(analysis, !analysis.enabled)}><SwitchMark on={analysis.enabled} /></Button>}
          </div>
          <p className={settings.description}>운동 기록을 분석하여 디로딩을 추천해요.</p>
          {analysis?.enabled === false && <p className={settings.description}>분석을 다시 켜면 0주부터 시작해요.</p>}
          {!analysis && <Button loading={training.analysisPending} onClick={training.refresh}>분석 다시 확인</Button>}
        </div>
        {fieldRow('targetWeeks', '권장 주수를 변경해도 기존 누적값은 유지돼요.')}
      </Card>
      <Card className={settings.card}>
        {surface}
        {cardHeading('웨이트 운동', '중량·세트·반복 적용 기준', <Icon icon={recordIcons.weight} />, <>
          <span>원판·스택은 5kg, 덤벨은 2kg, 장비 미지정과 맨몸 추가 부하는 1kg 단위로 내립니다. 결과가 0kg이면 기존 중량을 사용하고, 어시스트는 보조 중량을 유지해요.</span>
          <span>세트는 절반으로 줄여 최소 1세트를 유지하고, 홀수 세트는 전체 반복이 약 절반이 되도록 보정해요.</span>
        </>, ['weightPercent'])}
        {fieldRow('weightPercent', weight !== undefined ? <>예시 50kg → <strong>{weight}kg</strong> · 원판·스택 기준</> : undefined)}
        <div data-fold-item="position" className={settings.row}>
          <div className={settings.line}><span>세트 수·반복 횟수</span><span className={settings.current}><span className="muted small">자동 보정</span></span></div>
          <p className={settings.description}>예시 3세트 × 10회 → <strong>2세트 × 8회</strong></p>
        </div>
      </Card>
      <Card className={settings.card}>
        {surface}
        {cardHeading('유산소 운동', '시간·속도·거리 적용 기준', <Icon icon={recordIcons.footprints} />, '시간은 분 단위, 속도는 소수점 첫째 자리까지 반올림해요. 속도·페이스 목표가 있으면 조정된 시간과 속도 비율로 거리를 계산해요. 속도·페이스 목표가 없으면 거리에 시간 적용률을 그대로 적용해요.', ['cardioTimePercent', 'cardioSpeedPercent'])}
        {fieldRow('cardioTimePercent', minutes !== undefined ? <>예시 30분 → <strong>{minutes}분</strong></> : undefined)}
        {fieldRow('cardioSpeedPercent', speedTenths !== undefined ? <>예시 8km/h → <strong>{motionExample(speedTenths / 10)}km/h</strong></> : undefined)}
        <div data-fold-item="position" className={settings.row}>
          <div className={settings.line}><span>거리 · 페이스</span><span className={settings.current}><span className="muted small">자동 계산</span></span></div>
          {distance !== undefined && <p className={settings.description}>예시 4km → <strong>{motionExample(distance)}km</strong></p>}
        </div>
      </Card>
      <Card className={settings.card + ' ' + settings.periodCard}>
        {surface}
        {cardHeading('디로딩 기간', '권장 및 최대 진행 기간', <Icon icon={periodCalendar} />, '시작일을 포함해 7일을 권장하며 최대 10일까지 진행할 수 있어요.')}
        <div data-fold-item="position" className={settings.row + ' ' + settings.periodRow}>
          <div className={settings.line}><span>권장 기간</span><span className={settings.current}><strong className={settings.value}>7<small>일</small></strong></span></div>
        </div>
        <div data-fold-item="position" className={settings.row + ' ' + settings.periodRow}>
          <div className={settings.line}><span>최대 기간</span><span className={settings.current}><strong className={settings.value}>10<small>일</small></strong></span></div>
        </div>
      </Card>
      <div data-fold-item="position"><p className="muted small">저장한 적용률은 새로 자동 생성하는 루틴부터 적용돼요.</p></div>
      {draft && <footer ref={footer} className={commonUi.fixedFooter + ' ' + settings.footer} aria-label="디로딩 설정 저장">
        {issue?.action.startsWith('policy') && <StatusNotice error={!checkLatest}>{issue.text}</StatusNotice>}
        {checkLatest && !issue?.action.startsWith('policy') && <StatusNotice>최신 저장값을 확인한 뒤 변경 사항을 다시 검토해 주세요.</StatusNotice>}
        {draft.reviewed && <StatusNotice>최신 저장값은 {draft.base.targetWeeks}주 · 중량 {draft.base.weightPercent}% · 유산소 시간 {draft.base.cardioTimePercent}% · 속도 {draft.base.cardioSpeedPercent}%예요.</StatusNotice>}
        <div className={commonUi.actionPair}>
          <Button pending={!!controls.busy} disabled={sameDeloadPolicy(draft.values, defaultDeloadPolicy)}
            onClick={() => reset(policyFields)}>기본값 복원</Button>
          <Button type="submit" variant="primary" loading={saving} keepLabelDuringLoading
            pending={!!controls.busy && !saving} disabled={!dirty && !checkLatest || !saved}>
            {checkLatest ? '최신 설정 확인' : '변경 사항 저장'}
          </Button>
        </div>
      </footer>}
    </form>
    <ReturnToGeneral training={training} controls={controls} />
    {confirmation}
    <Toast toast={feedback.toast} onDismiss={feedback.clear} />
  </section>
}
