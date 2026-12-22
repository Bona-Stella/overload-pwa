import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, StatusNotice } from '../../components/ui.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { accountAlertPreferences, restAlertPreferences } from '../workout-flow/rest-alerts.ts'
import type { RestAlerts } from '../workout-flow/rest-alerts.ts'
import { useRestTestMode } from '../workout-flow/useRestTestMode.ts'
import type { AccountRestAlerts, WorkoutSettingsPatch, WorkoutSettingsResponse } from '../workout-online/types.ts'
import { matchesWorkoutSettings } from '../workout-online/workout-settings.ts'
import type { WorkoutSettingsIssue } from '../workout-online/controller.ts'
import { RestAlertSettings } from './RestAlertSettings.tsx'
import type { RestExitGuard } from './RestSettings.tsx'

const labels = {
  visual: '화면 알림', top: '상단 점멸', bottom: '하단 점멸', thresholdSeconds: '점멸 시점',
  endSound: '효과음', middleSound: '중간 알림음', middleAtSeconds: '중간 알림 시점', volume: '효과음 볼륨',
} satisfies Record<keyof AccountRestAlerts, string>
const visualLabels = { OFF: 'OFF', DIM: '어둡게', FLASH: '깜빡임' }

function settingLabel(key: keyof AccountRestAlerts, alerts: AccountRestAlerts) {
  if (key === 'visual') return visualLabels[alerts.visual]
  const value = alerts[key]
  if (typeof value === 'boolean') return value ? 'ON' : 'OFF'
  return key === 'volume' ? `${value}%` : `${value}초 전`
}

type Draft = { base: WorkoutSettingsResponse; patch: Partial<AccountRestAlerts>; unconfirmed?: WorkoutSettingsPatch; reviewed?: WorkoutSettingsResponse; issue?: WorkoutSettingsIssue }

export function AccountRestAlertSettings({ settings, hidden, locked, onRequest, onBack, onExitGuard }: {
  settings: WorkoutSettingsResponse
  hidden: boolean
  locked: boolean
  onRequest: (patch: WorkoutSettingsPatch | null) => Promise<WorkoutSettingsIssue | WorkoutSettingsResponse | null>
  onBack: (guard?: RestExitGuard) => void
  onExitGuard?: (guard: RestExitGuard | null) => void
}) {
  const [testMode, saveTestMode, canTestRest] = useRestTestMode(settings)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const [confirm, confirmation] = useConfirmation()
  const canLeave = useCallback<RestExitGuard>((duringTraversal = false) => !pending.current && (!draft || confirm({
    title: '알림 설정 변경을 버릴까요?',
    description: <p>이미 저장한 알림 설정은 유지돼요.</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal,
  })), [confirm, draft])
  useEffect(() => {
    if (hidden || !draft || !onExitGuard) return
    onExitGuard(canLeave)
    return () => onExitGuard(null)
  }, [hidden, draft, canLeave, onExitGuard])

  const alerts = { ...(draft?.reviewed ?? draft?.base ?? settings).alerts, ...draft?.patch }
  const preferences = restAlertPreferences(alerts, testMode)
  const submit = async (request: Draft, refresh = false) => {
    if (locked || pending.current) return
    pending.current = true
    setSaving(true)
    setDraft(request)
    try {
      const base = request.reviewed ?? request.base
      const patch = { dataGeneration: base.dataGeneration, expectedVersion: base.version, alerts: request.patch }
      const result = await onRequest(refresh ? null : patch)
      if (result && 'message' in result) {
        const issue = refresh ? { ...result, conflict: request.issue?.conflict, unconfirmed: request.issue?.unconfirmed } : result
        setDraft({ ...request, issue, reviewed: issue.conflict ? undefined : request.reviewed,
          unconfirmed: refresh ? request.unconfirmed : issue.unconfirmed ? patch : undefined })
      } else if (refresh && result && !(request.unconfirmed && matchesWorkoutSettings(result, request.unconfirmed)
        && matchesWorkoutSettings(result, patch))) {
        setDraft({ ...request, reviewed: result, issue: undefined, unconfirmed: undefined })
      } else setDraft(null)
    } finally {
      pending.current = false
      setSaving(false)
    }
  }
  const change = (next: RestAlerts) => {
    if (locked || pending.current) return
    if (next.testMode !== testMode) return saveTestMode(next.testMode)
    const proposed = accountAlertPreferences(next)
    const fields = (Object.keys(proposed) as (keyof AccountRestAlerts)[]).filter(key => proposed[key] !== alerts[key])
    if (!fields.length) return
    const base = draft?.base ?? settings
    const patch = { ...draft?.patch, ...Object.fromEntries(fields.map(key => [key, proposed[key]])) }
    const request = { ...draft, base, patch }
    if (draft) setDraft(request)
    else void submit(request)
  }
  if (hidden) return null
  return <>
    <RestAlertSettings alerts={preferences} onChange={change} locked={locked || saving} canTestRest={canTestRest}
      onBack={() => onBack(canLeave)}>
      {draft?.issue && <StatusNotice error={draft.issue.tone !== 'warning' && !draft.issue.conflict}>{draft.issue.message}</StatusNotice>}
      {draft?.reviewed && <StatusNotice>최신 저장값은 {(Object.keys(draft.patch) as (keyof AccountRestAlerts)[])
        .map(key => `${labels[key]} ${settingLabel(key, draft.reviewed!.alerts)}`).join(' · ')}예요. 변경할 값을 확인해 주세요.</StatusNotice>}
      {draft && (draft.issue || draft.reviewed) && <Button pending={locked} loading={saving}
        onClick={() => void submit(draft, draft.issue?.conflict || draft.issue?.unconfirmed)}>
        {draft.issue?.conflict || draft.issue?.unconfirmed ? '최신 설정 확인' : '변경 사항 저장'}
      </Button>}
    </RestAlertSettings>
    {confirmation}
  </>
}
