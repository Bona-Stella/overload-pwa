import { useEffect, useEffectEvent, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigationGuard } from '../../app/navigation.ts'
import theme from '../../app/theme.module.css'
import { usePageRead } from '../../app/usePageRead.ts'
import { ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { Button, StatusNotice } from '../../components/ui.tsx'
import { FixedActionFooter } from '../../components/common-ui/FixedActionFooter.tsx'
import commonUi from '../../components/ui.module.css'
import { useDetailReturn } from '../history/useRecordDetailHistory.ts'
import { boundaryError } from '../home/load.ts'
import type { SchedulePreset } from '../workout-online/preset-schedule.ts'
import { RoutineCards } from '../workout-online/RoutineCards.tsx'
import { RoutineDetail } from '../workout-online/RoutineDetail.tsx'
import type { Routine, Scope } from '../workout-online/types.ts'
import type { DeloadRoutineSource } from './DeloadRoutineBrowse.tsx'
import { deloadIssue } from './useDeloadControls.ts'
import styles from './Deload.module.css'

export function DeloadRoutineImport({ scope, source, presets, activePreset, timeZone, navigationKey, routineId,
  onDetail, onBack, onBackToList, onInvalid, onImport, message, busy, blocked }: {
  scope: Scope; source: DeloadRoutineSource; presets?: SchedulePreset[]; activePreset?: SchedulePreset; timeZone?: string
  navigationKey: string; routineId?: string; onDetail: (id: string) => void; onBack: () => void; onBackToList: () => void
  onInvalid: (error: unknown) => void; onImport: (ids: string[]) => void; message: ReactNode; busy: boolean; blocked: boolean
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [routine, setRoutine] = useState<Routine>()
  const [opening, setOpening] = useState<string>()
  const [issue, setIssue] = useState<{ id: string; text: string }>()
  const rememberList = useDetailReturn(routineId, navigationKey, { workout: true })
  const read = usePageRead(true)
  const listed = source.routines.find(item => item.id === routineId)
  const detail = listed && listed.id === routine?.id && BigInt(listed.version) <= BigInt(routine.version) ? routine : undefined
  const ids = source.routines.filter(item => selected.has(item.id)).map(item => item.id)
  useNavigationGuard(() => !busy, navigationKey)

  async function readRoutine(id: string, publish: (routine: Routine) => void) {
    await read.read(async signal => {
      const next = await source.api.routine(scope, id, signal)
      const summary = source.routines.find(item => item.id === id)
      if (!summary || BigInt(next.version) < BigInt(summary.version)) throw new Error('Routine version changed')
      await source.memoSession?.prepareRoutine(next, signal)
      return next
    }, publish, error => {
      if (boundaryError(error)) onInvalid(error)
      setIssue({ id, text: deloadIssue(error, '루틴을 불러오지 못했어요.') })
    })
  }
  const restore = useEffectEvent((id: string) => { void readRoutine(id, setRoutine) })
  const restoreId = !detail && listed && issue?.id !== listed.id ? listed.id : undefined
  useEffect(() => { if (restoreId) restore(restoreId) }, [restoreId])

  function openDetail(id: string, trigger: HTMLButtonElement) {
    if (busy || opening) return
    const publish = (next: Routine) => {
      rememberList(trigger)
      setRoutine(next)
      onDetail(id)
    }
    const summary = source.routines.find(item => item.id === id)
    setIssue(undefined)
    if (summary && routine?.id === id && summary.version === routine.version) { publish(routine); return }
    setOpening(id)
    void readRoutine(id, publish).finally(() => setOpening(undefined))
  }

  return <section className={styles.page}>
    <div className={`${theme.theme} ${styles.page} ${commonUi.withFixedFooter}`} data-theme="normal" hidden={!!routineId}>
      <RecordSubpageHeader title="일반 루틴 불러오기" onBack={onBack} backLabel="루틴 목록으로" backDisabled={busy} />
      {message}
      {issue && !routineId && <StatusNotice error>{issue.text}</StatusNotice>}
      <RoutineCards summaries={source.routines} week={activePreset} busy={busy} openingRoutineId={opening} onSelect={openDetail}
        selection={{ ids: new Set(ids), pending: busy, toggle: id => setSelected(previous => {
          const next = new Set(previous)
          if (!next.delete(id)) next.add(id)
          return next
        }), toggleAll: visibleIds => setSelected(new Set(ids.length ? [] : visibleIds)) }} />
    </div>
    {!routineId && <FixedActionFooter label="일반 루틴 불러오기 실행">
      <Button variant="primary" disabled={!ids.length || blocked} pending={busy || !!opening} onClick={() => onImport(ids)}>불러오기</Button>
    </FixedActionFooter>}
    {routineId && <div className={`${theme.theme} ${styles.page}`} data-theme="normal">
      {detail ? <RoutineDetail routine={detail} exercises={source.exercises} activities={source.activities} manufacturers={source.manufacturers}
        presets={presets} timeZone={timeZone} managementBlocked memosPrepared={!!source.memoSession}
        onBack={onBackToList} backLabel="일반 루틴 불러오기로" /> : <>
        <RecordSubpageHeader title="루틴 상세" onBack={onBackToList} backLabel="일반 루틴 불러오기로" />
        {restoreId ? <LoadingSkeleton layout="detail" label="루틴을 확인하고 있어요." />
          : <ReadError layout="page" title="루틴을 불러오지 못했어요"
            action={listed && <RefreshButton appearance="retry" onRefresh={() => setIssue(undefined)} />} />}
      </>}
    </div>}
  </section>
}
