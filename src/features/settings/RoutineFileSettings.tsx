import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { navigateBack, observeNavigation, useScreenHistory } from '../../app/navigation.ts'
import { readFailure } from '../../app/read-deadline.ts'
import { usePageRead } from '../../app/usePageRead.ts'
import { AchievementIcon } from '../../components/AchievementIcon.tsx'
import { CircleCheck } from '../../components/common-ui/CircleCheck.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { chevronRight } from '../../components/icons/common.tsx'
import { feedbackIcons } from '../../components/icons/feedback.tsx'
import { settingsIcons } from '../../components/icons/settings.tsx'
import { equipmentMemoEdit } from '../../components/icons/routine.tsx'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import commonUi from '../../components/ui.module.css'
import { LoadingSkeleton } from '../../components/LoadingSkeleton.tsx'
import { DoneMessage, EmptyState, ReadError } from '../../components/common-ui/ContentFeedback.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { FeedbackIcon } from '../../components/common-ui/FeedbackIcon.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'
import { newId } from '../../id.ts'
import { usePublicDemo } from '../auth/context.ts'
import { boundaryError } from '../home/load.ts'
import { activeCardio } from '../home/model.ts'
import type { CombinationMemoSession } from '../workout-online/combination-memo-session.ts'
import { onlineIssue } from '../workout-online/controller.ts'
import { HandoffRoutine } from '../workout-online/HandoffRoutine.tsx'
import { useDetailReturn } from '../history/useRecordDetailHistory.ts'
import { readRoutineFile, routineImportBody } from '../workout-online/routine-file.ts'
import type { RoutineFileDraft, RoutineFileExport, RoutineFileImport } from '../workout-online/routine-file.ts'
import type { Routine, RoutineList, RoutineSummary } from '../workout-online/types.ts'
import type { RestExitGuard } from './RestSettings.tsx'
import { Switch } from '../../components/common-ui/Switch.tsx'
import styles from './RoutineFileSettings.module.css'

export type RoutineFileMode = 'routine-import' | 'routine-export'
type Screen = {
  active: boolean
  ready: boolean
  busy: boolean
  loadIssue?: string | null
  retryLoad: () => void
  current: () => boolean
  onBack: () => void
  onExitGuard?: (guard: RestExitGuard | null) => void
}

function useFileAction(active: boolean, onExitGuard?: Screen['onExitGuard'], confirmed?: { current: boolean }) {
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (!active || !onExitGuard) return
    onExitGuard(() => !request.current || !!confirmed?.current)
    return () => onExitGuard(null)
  }, [active, onExitGuard, confirmed])
  return {
    pending,
    start() {
      if (request.current) return null
      const controller = new AbortController()
      request.current = controller
      setPending(true)
      return controller.signal
    },
    finish(signal: AbortSignal) {
      if (request.current?.signal !== signal || signal.aborted) return
      request.current = null
      setPending(false)
    },
  }
}

function FileScreen({ active, title, pending, onBack, children, fixedFooter = false, backLabel = '설정으로' }: {
  active: boolean; title: string; pending: boolean; onBack: () => void; children: ReactNode; fixedFooter?: boolean
  backLabel?: string
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    if (active) heading.current?.focus({ preventScroll: true })
  }, [active])
  return <section className={`${styles.page} ${fixedFooter ? commonUi.withFixedFooter : ''}`} hidden={!active} aria-label={title}>
    <RecordSubpageHeader title={title} backLabel={backLabel} onBack={onBack} backDisabled={pending} headingRef={heading} />
    {children}
  </section>
}

function requestIssue(error: unknown, fallback: string) {
  const code = (error as { code?: string } | null)?.code
  switch (code) {
    case 'ROUTINE_FILE_TOO_LARGE': return '파일이 너무 커요. 루틴을 나눠 내보내거나 가져와 주세요.'
    case 'UNSUPPORTED_ROUTINE_FILE': return '지원하는 Overload 루틴 파일을 선택해 주세요.'
    case 'ROUTINE_NOT_FOUND': return '선택한 루틴 중 현재 내보낼 수 없는 루틴이 있어요. 목록을 다시 확인해 주세요.'
    case 'EXERCISE_NOT_FOUND': return '파일에 현재 선택할 수 없는 운동 종목이 있어요.'
    case 'INVALID_REQUEST': return '파일이나 선택한 루틴의 운동 설정을 확인해 주세요.'
    case 'ROUTINE_IMPORT_REQUEST_CONFLICT': return '같은 요청 번호가 다른 파일에 사용됐어요. 파일을 다시 선택해 주세요.'
    case 'DELOAD_ACTIVE_PERIOD': return '디로딩 기간이 끝난 뒤 루틴을 가져올 수 있어요.'
    case 'ROUTINE_MEMO_PROOF_UNAVAILABLE': return '지금은 메모를 포함할 수 없어요. 메모 포함을 해제하거나 나중에 다시 시도해 주세요.'
    case 'NETWORK':
    case 'TIMEOUT':
    case 'RESPONSE_INVALID': return fallback
    default: return onlineIssue(error)
  }
}

function download(url: string, filename: string, manual = false) {
  const link = document.createElement('a')
  const supported = 'download' in link
  if (!supported && !manual) return false
  link.href = url
  link.download = filename
  if (manual) {
    link.target = '_blank'
    link.rel = 'noopener'
  }
  document.body.append(link)
  link.click()
  link.remove()
  return supported
}

function shareableFile(data: RoutineFileExport) {
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
  if (!standalone || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return null
  const file = new File([data.blob], data.filename, { type: data.blob.type })
  return navigator.canShare({ files: [file] }) ? file : null
}

function RoutineCounts({ weightExerciseCount, cardioExerciseCount }: {
  weightExerciseCount: number; cardioExerciseCount: number
}) {
  if (!weightExerciseCount && !cardioExerciseCount) return null
  return <span className={styles.counts}>
    {weightExerciseCount > 0 && <span><AchievementIcon kind="weight" /><span aria-hidden="true">{weightExerciseCount}</span>
      <span className="sr-only">웨이트 {weightExerciseCount}종목</span></span>}
    {cardioExerciseCount > 0 && <span><AchievementIcon kind="cardio" /><span aria-hidden="true">{cardioExerciseCount}</span>
      <span className="sr-only">유산소 {cardioExerciseCount}종목</span></span>}
  </span>
}

function RoutineName({ name, tag, truncate = false }: Pick<RoutineFileDraft['routines'][number], 'name' | 'tag'> & { truncate?: boolean }) {
  return <span className={styles.routineHeading}>
    {tag && <span className={styles.tag}>{tag}</span>}
    <strong className={truncate ? styles.truncatedName : undefined} title={truncate ? name : undefined}>{name}</strong>
  </span>
}

export function RoutineExportSettings({ routines, preview, exportFile, memoSession, activitiesPending, getRoutineVersion,
  onPreviewInvalid, ...screen }: Screen & {
  routines?: RoutineList['routines']
  preview?: Omit<ComponentProps<typeof HandoffRoutine>, 'routineId' | 'onBack' | 'backLabel' | 'showSchedule' | 'prepared' | 'memosPrepared'>
  memoSession: CombinationMemoSession | null
  activitiesPending: boolean
  getRoutineVersion: (id: string) => string | undefined
  onPreviewInvalid: (error: unknown) => void
  exportFile: (ids: string[], include: boolean, signal: AbortSignal) => Promise<RoutineFileExport>
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const demo = usePublicDemo()
  const [include, setInclude] = useState(false)
  const [issue, setIssue] = useState<string>()
  const [exported, setExported] = useState<{ filename: string; url: string; shareFile: File | null; downloadRequested: boolean }>()
  const [sharing, setSharing] = useState(false)
  const [prepared, setPrepared] = useState(() => new Map<string, Routine>())
  const [opening, setOpening] = useState<{ id: string; trigger: HTMLButtonElement; routine?: Routine }>()
  const pendingPreview = useRef(false)
  const action = useFileAction(screen.active, screen.onExitGuard)
  const ids = routines?.filter(routine => selected.has(routine.id)).map(routine => routine.id) ?? []
  const allSelected = !!routines?.length && ids.length === routines.length
  const historyKey = 'routine-export-preview:' + preview?.scope.userId + ':' + preview?.scope.dataGeneration
  const [previewId, setPreviewId] = useScreenHistory<string | null>(historyKey, null)
  const cached = previewId ? prepared.get(previewId) : undefined
  const version = previewId && routines?.find(row => row.id === previewId)?.version
  const detail = cached && version && BigInt(cached.version) >= BigInt(version) ? cached : undefined
  const rememberList = useDetailReturn(detail?.id, historyKey, { workout: true })
  const listVisible = screen.active && !detail
  const locked = action.pending || sharing || !!opening || screen.busy
  const pageRead = usePageRead(listVisible)
  const openFeedback = useSuccessToast(listVisible ? historyKey : null)

  useLayoutEffect(() => {
    const cancel = () => { pendingPreview.current = false; setOpening(undefined) }
    const unsubscribe = observeNavigation(cancel)
    window.addEventListener('popstate', cancel)
    return () => { unsubscribe(); window.removeEventListener('popstate', cancel) }
  }, [])

  useLayoutEffect(() => {
    if (previewId && !detail) setPreviewId(null, true)
  }, [previewId, detail, setPreviewId])

  useLayoutEffect(() => {
    const routine = opening?.routine
    if (!routine || !listVisible || activitiesPending && activeCardio(routine).some(({ plan }) => plan.standardExerciseId || plan.activityId)) return
    const origin = window.history.state?.overloadNavigation
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled || !pendingPreview.current || window.history.state?.overloadNavigation !== origin) return
      pendingPreview.current = false
      setOpening(undefined)
      const currentVersion = getRoutineVersion(routine.id)
      if (!screen.current() || !currentVersion) return
      if (BigInt(routine.version) < BigInt(currentVersion)) {
        openFeedback.show('루틴이 변경됐어요. 다시 확인해 주세요.', 'warning')
        return
      }
      rememberList(opening.trigger)
      setPrepared(previous => new Map(previous).set(routine.id, routine))
      setPreviewId(routine.id)
    })
    return () => { cancelled = true }
  }, [opening, listVisible, activitiesPending, getRoutineVersion, screen, openFeedback, rememberList, setPreviewId])

  function openPreview(routine: RoutineSummary, trigger: HTMLButtonElement) {
    if (!preview || pendingPreview.current || locked || !screen.current()) return
    openFeedback.clear()
    const cached = prepared.get(routine.id)
    if (cached && cached.version === getRoutineVersion(routine.id)) {
      rememberList(trigger)
      setPreviewId(routine.id)
      return
    }
    pendingPreview.current = true
    setOpening({ id: routine.id, trigger })
    void pageRead.read(async signal => {
      const result = await preview.api.routine(preview.scope, routine.id, signal)
      await memoSession?.prepareRoutine(result, signal)
      return result
    }, result => setOpening({ id: routine.id, trigger, routine: result }), error => {
      pendingPreview.current = false
      setOpening(undefined)
      if (boundaryError(error)) onPreviewInvalid(error)
      else openFeedback.show(readFailure(error, '루틴을 불러오지 못했어요.'), 'error')
    })
  }

  useEffect(() => {
    const url = exported?.url
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [exported?.url])

  const submit = async () => {
    if (!ids.length || !screen.ready || locked || pendingPreview.current || !screen.current()) return
    const signal = action.start()
    if (!signal) return
    setIssue(undefined)
    setExported(undefined)
    try {
      const data = await exportFile(ids, include, signal)
      if (signal.aborted || !screen.current()) return
      const shareFile = shareableFile(data)
      const url = URL.createObjectURL(data.blob)
      const downloadRequested = !shareFile && download(url, data.filename)
      setExported({ filename: data.filename, url, shareFile, downloadRequested })
    } catch (error) {
      if (!signal.aborted && screen.current()) setIssue(requestIssue(error, '파일을 받지 못했어요. 다시 시도해 주세요.'))
    } finally { action.finish(signal) }
  }

  if (routines?.length === 0) return <FileScreen active={screen.active} title="루틴 내보내기" pending={screen.busy} onBack={screen.onBack}>
    <EmptyState icon={<FeedbackIcon name="routine" />} title="내보낼 루틴이 없어요" description="루틴 탭에서 먼저 만들어 주세요." />
  </FileScreen>

  return <>
    <FileScreen active={listVisible} title="루틴 내보내기" pending={action.pending || sharing || screen.busy} onBack={screen.onBack} fixedFooter>
      {!demo && <Card>
        <div className={styles.memoHeading}>
          <h2 id="routine-export-memos" className={styles.iconTitle}><Icon icon={equipmentMemoEdit} />기구 세팅 메모 포함</h2>
          <Switch className={styles.memoToggle} checked={include} aria-labelledby="routine-export-memos" aria-describedby="routine-export-memo-hint"
            disabled={!screen.ready} pending={locked} onClick={() => setInclude(value => !value)} />
        </div>
        <p id="routine-export-memo-hint" className={styles.hint}>파일에 메모 내용이 담겨요.<br />메모는 같은 계정에서만 가져올 수 있어요.</p>
      </Card>}
      <div className={styles.exportList}>
        <div className={styles.selectionHeading}>
          <h2 id="routine-export-selection">루틴 선택</h2>
          <p className={styles.hint} role="status">{ids.length} / {routines?.length ?? 0}개 선택</p>
          <Button shape="control" variant="quiet" className={commonUi.selectionAction} aria-pressed={allSelected || (ids.length ? 'mixed' : false)}
            disabled={!screen.ready || !routines?.length} pending={locked} onClick={() => {
              setSelected(new Set(allSelected ? [] : routines?.map(routine => routine.id)))
            }}>{allSelected ? '전체 해제' : '전체 선택'}</Button>
        </div>
        {!routines ? screen.loadIssue
          ? <ReadError action={<RefreshButton appearance="retry" onRefresh={screen.retryLoad} />} />
          : <LoadingSkeleton layout="list" label="루틴 목록을 불러오는 중" />
          : <ul className={`${styles.list} ${styles.exportRows}`} aria-labelledby="routine-export-selection">
            {routines.map(routine => <li key={routine.id} className={styles.routineRow}>
              <CircleCheck label={`${routine.name} 선택`} className={styles.routineChoice} checked={selected.has(routine.id)}
                disabled={!screen.ready} pending={locked} onCheckedChange={checked => {
                  setSelected(previous => {
                    const next = new Set(previous)
                    if (checked) next.add(routine.id)
                    else next.delete(routine.id)
                    return next
                  })
                }}>
                <RoutineName name={routine.name} tag={routine.tag ?? undefined} truncate />
                <RoutineCounts {...routine.scheduleSummary} />
              </CircleCheck>
              <Button shape="control" variant="quiet" className={styles.previewLink} aria-label={`${routine.name} 상세 미리보기`}
                disabled={!screen.ready || !preview} pending={locked} aria-busy={opening?.id === routine.id || undefined}
                onClick={event => openPreview(routine, event.currentTarget)}><Icon icon={chevronRight} /></Button>
            </li>)}
          </ul>}
      </div>
      {issue && <StatusNotice error>{issue}</StatusNotice>}
      {exported && <Card>
        <div className={styles.fileDetails} role="status">
          {exported.downloadRequested ? <>
            <h2 className={styles.iconAction}><span className={styles.completionIcon}><FeedbackIcon name="check" /></span>다운로드 요청 완료</h2>
            <p className={styles.hint}>브라우저의 다운로드 목록에서 확인해 주세요.</p>
          </> : <h2 className={styles.iconAction}><Icon icon={settingsIcons.jsonFile} />루틴 파일을 준비했어요.</h2>}
        </div>
        {exported.shareFile && <Button variant="primary" pending={locked && !sharing} loading={sharing} keepLabelDuringLoading onClick={async () => {
          if (!exported.shareFile || !screen.current()) return
          setSharing(true)
          try { await navigator.share({ files: [exported.shareFile] }) }
          catch (error) {
            if (screen.current() && !(error instanceof DOMException && error.name === 'AbortError')) {
              setIssue('공유 창을 열지 못했어요. 파일 다운로드를 이용할 수 있어요.')
            }
          } finally { setSharing(false) }
        }}>파일 저장 또는 공유</Button>}
        <Button variant="secondary" className={styles.iconAction} pending={locked} onClick={() => {
          if (download(exported.url, exported.filename, true)) setExported({ ...exported, downloadRequested: true })
        }}><Icon icon={settingsIcons.download} />파일 다운로드</Button>
      </Card>}
      <footer className={commonUi.fixedFooter} aria-label="내보내기 실행">
        <Button variant="primary" disabled={!ids.length || !screen.ready} pending={locked && !action.pending} loading={action.pending} keepLabelDuringLoading
          className={styles.iconAction} onClick={() => void submit()}>
          <Icon icon={settingsIcons.upload} />루틴 {ids.length}개 내보내기
        </Button>
      </footer>
      <Toast toast={openFeedback.toast} onDismiss={openFeedback.dismiss} bottomClearance="var(--fixed-footer-clearance)" />
    </FileScreen>
    {screen.active && detail && preview && <HandoffRoutine key={detail.id} {...preview} routineId={detail.id} prepared={detail}
      memosPrepared={!!memoSession} showSchedule={false}
      backLabel="내보내기 목록으로" onBack={() => navigateBack(() => setPreviewId(null, true))} />}
  </>
}

export function RoutineImportSettings({ generation, importFile, refreshRoutines, onGenerationChange, onImported, fromHome = false, ...screen }: Screen & {
  generation?: string
  fromHome?: boolean
  importFile: (body: string, count: number, signal: AbortSignal) => Promise<RoutineFileImport>
  refreshRoutines: (signal: AbortSignal) => Promise<void>
  onGenerationChange: () => void
  onImported?: (result: RoutineFileImport) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<RoutineFileDraft>()
  const requestId = useRef<string | undefined>(undefined)
  const [issue, setIssue] = useState<string>()
  const [collision, setCollision] = useState(false)
  const [result, setResult] = useState<RoutineFileImport>()
  const [listIssue, setListIssue] = useState(false)
  const [actionType, setActionType] = useState<'select' | 'import' | 'refresh'>('select')
  const imported = useRef(false)
  const [closing, setClosing] = useState(false)
  const action = useFileAction(screen.active, screen.onExitGuard, imported)
  const locked = action.pending || screen.busy

  const clear = () => {
    imported.current = false
    requestId.current = undefined
    setDraft(undefined)
    setResult(undefined)
    setCollision(false)
    setListIssue(false)
    setIssue(undefined)
  }
  if (closing && !screen.active && !action.pending) {
    setClosing(false)
    setDraft(undefined)
    setResult(undefined)
    setListIssue(false)
  }

  const select = async (file: File) => {
    if (!generation || !screen.ready || screen.busy || !screen.current()) return
    const signal = action.start()
    if (!signal) return
    imported.current = false
    setActionType('select')
    setIssue(undefined)
    try {
      const selected = await readRoutineFile(file)
      if (signal.aborted || !screen.current()) return
      routineImportBody(generation, requestId.current ?? newId(), selected.raw)
      if (collision || draft?.raw !== selected.raw) requestId.current = undefined
      setDraft(selected)
      setCollision(false)
    } catch (error) {
      if (!signal.aborted && screen.current()) setIssue(error instanceof Error ? error.message : '파일을 읽지 못했어요.')
    } finally { action.finish(signal) }
  }

  const refresh = async (signal: AbortSignal) => {
    try {
      await refreshRoutines(signal)
      if (!signal.aborted && screen.current()) setListIssue(false)
    } catch {
      if (!signal.aborted && screen.current()) setListIssue(true)
    }
  }

  const submit = async () => {
    if (!draft || !generation || !screen.ready || screen.busy || !screen.current() || result || collision) return
    const signal = action.start()
    if (!signal) return
    setActionType('import')
    setIssue(undefined)
    try {
      requestId.current ??= newId()
      const body = routineImportBody(generation, requestId.current, draft.raw)
      const confirmed = await importFile(body, draft.routines.length, signal)
      if (signal.aborted || !screen.current()) return
      imported.current = true
      onImported?.(confirmed)
      setResult(confirmed)
      await refresh(signal)
    } catch (error) {
      if (signal.aborted || !screen.current()) return
      const code = (error as { code?: string } | null)?.code
      setCollision(code === 'ROUTINE_IMPORT_REQUEST_CONFLICT')
      setIssue(requestIssue(error, '가져오기 결과를 확인하지 못했어요. 같은 파일로 다시 시도해 주세요.'))
      if (code === 'DATA_GENERATION_MISMATCH') onGenerationChange()
    } finally { action.finish(signal) }
  }

  const finish = () => {
    if (!result && locked) return
    if (result) { requestId.current = undefined; setClosing(true) }
    screen.onBack()
  }

  return <FileScreen active={screen.active} title="루틴 가져오기" backLabel={fromHome ? '홈으로' : undefined}
    pending={!result && locked} onBack={finish} fixedFooter={!result}>
    {result ? <>
      <Card>
        <DoneMessage title={`루틴 ${result.routineIds.length}개를 가져왔어요`}>
          {result.memoStatus === 'VERIFIED' && <p>메모 {result.restoredMemoCount}개 복원 · 기존 메모 {result.preservedMemoCount}개 유지</p>}
          {result.memoStatus === 'SKIPPED_UNVERIFIED' && <p>이 계정에서 메모를 복원할 수 없어 루틴만 가져왔어요.</p>}
        </DoneMessage>
      </Card>
      {listIssue && <Card><h2>루틴 목록</h2><ReadError action={<RefreshButton appearance="retry" loading={action.pending && actionType === 'refresh'}
        locked={locked && !(action.pending && actionType === 'refresh')}
        onRefresh={() => void (async () => {
          const signal = action.start()
          if (!signal) return
          setActionType('refresh')
          try { await refresh(signal) } finally { action.finish(signal) }
        })()} />} /></Card>}
      <Button variant="primary" onClick={finish}>확인</Button>
    </> : <>
      <input type="file" accept=".json,application/json" aria-label="Overload 루틴 파일" ref={input} hidden
        onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void select(file)
        }} />
      <Card>
        {draft ? <div className={styles.selectedFile}>
          <span className={styles.fileIcon}><Icon icon={settingsIcons.jsonFile} /></span>
          <div className={styles.fileDetails} role="status">
            <strong>{draft.filename}</strong>
            <p className={styles.fileValid}>가져올 수 있는 파일</p>
          </div>
          <Button shape="control" variant="quiet" className={styles.fileClear} aria-label="선택 해제" pending={locked} onClick={clear}>
            <Icon icon={feedbackIcons.close} />
          </Button>
        </div> : <div className={styles.filePrompt}>
          <span className={styles.fileIcon}><Icon icon={settingsIcons.download} /></span>
          <h2>루틴 파일 선택</h2>
          <p className={styles.hint}>Overload에서 내보낸 루틴을 새로운 루틴으로 추가할 수 있어요.</p>
        </div>}
        <Button variant="secondary" className={styles.iconAction} disabled={!screen.ready}
          pending={locked && !(action.pending && actionType === 'select')} loading={action.pending && actionType === 'select'} keepLabelDuringLoading
          onClick={() => input.current?.click()}><Icon icon={settingsIcons.folder} />{draft ? '다른 파일 선택' : '파일 선택'}</Button>
        {issue && actionType === 'select' && <StatusNotice error>{issue}</StatusNotice>}
      </Card>
      {draft && <>
        <Card>
          <div className={styles.cardHeading}>
            <h2 id="routine-import-preview">가져올 루틴</h2>
            <p className={styles.hint}>총 {draft.routines.length}개</p>
          </div>
          <ul className={styles.list} aria-labelledby="routine-import-preview">
            {draft.routines.map((routine, position) => <li key={position} className={styles.previewRow}>
              <RoutineName name={routine.name} tag={routine.tag} /><RoutineCounts {...routine} />
            </li>)}
          </ul>
          <p className={styles.hint}>{draft.memoCount
            ? `기구 세팅 메모 ${draft.memoCount}개 · 복원 가능 여부는 가져올 때 확인해요.`
            : '파일에 기구 세팅 메모가 없어요.'}</p>
        </Card>
        <p className={styles.hint}>기존 루틴은 변경되지 않아요. 모든 루틴이 새로 추가돼요.</p>
      </>}
      {screen.loadIssue && !screen.ready && <Card><h2>계정의 운동 정보</h2>
        <ReadError action={<RefreshButton appearance="retry" onRefresh={screen.retryLoad} />} /></Card>}
      {issue && actionType !== 'select' && <StatusNotice error>{issue}</StatusNotice>}
      <footer className={commonUi.fixedFooter} aria-label="가져오기 실행">
        <Button variant="primary" disabled={!draft || !screen.ready || collision} pending={locked && !(action.pending && actionType === 'import')}
          loading={action.pending && actionType === 'import'} keepLabelDuringLoading className={styles.iconAction} onClick={() => void submit()}>
          <Icon icon={settingsIcons.download} />{draft ? `루틴 ${draft.routines.length}개 가져오기` : '루틴 가져오기'}
        </Button>
      </footer>
    </>}
  </FileScreen>
}
