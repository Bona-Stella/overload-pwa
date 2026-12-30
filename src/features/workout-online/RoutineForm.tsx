import { AddLabel, Glyph } from '../../components/icons/Glyph.tsx'
import { Icon } from '../../components/icons/Icon.tsx'
import { routineDelete } from '../../components/icons/common.tsx'
import { recordIcons } from '../../components/icons/record.tsx'
import { emptyWeight } from '../../components/icons/routine.tsx'
import { KgWheel } from '../workout-flow/WeightFocus.tsx'
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RecordSubpageHeader } from '../../components/RecordSubpageHeader.tsx'
import { EditorViewportOccluded } from '../../components/useEditorKeyboard.ts'
import { editorViewport } from '../../components/editorViewport.ts'
import { Button, Card } from '../../components/ui.tsx'
import { Dialog } from '../../components/Dialog.tsx'
import { NumberWheel } from '../../components/NumberWheel.tsx'
import numeric from '../../components/NumberWheel.module.css'
import ui from '../../components/ui.module.css'
import { boundaryError } from '../home/load.ts'
import { newId } from '../../id.ts'
import type { RoutineCopy } from './routine-copy.ts'
import { TagPicker } from './TagPicker.tsx'
import { cardioDescription, exerciseDescription } from './catalog-label.ts'
import { CardioPlanFields } from './CardioPlanFields.tsx'
import { DisclosureSummary } from '../../components/common-ui/DisclosureSummary.tsx'
import { ValueRows } from '../../components/common-ui/ValueRows.tsx'
import { ExerciseEditHeading } from './ExerciseEditHeading.tsx'
import { CardioSearch } from './CardioSearch.tsx'
import { cardioPlan, draftCardio, emptyCardio, selectCardio } from './cardio-draft.ts'
import type { CardioDraft as PlanDraft } from './cardio-draft.ts'
import type { RoutineTag } from '../home/tags.ts'
import styles from './Routine.module.css'
import editStyles from './RoutineEdit.module.css'
import type { CardioActivity, CreateRoutine, Equipment, Manufacturer, Scope, StandardExercise, Routine, UpdateRoutine } from './types.ts'
import { count, countDraft, MAX_REPS, MAX_SETS, weightDraft, name as validName } from './validation.ts'
import type { WorkoutOnlineController } from './controller.ts'
import { ExerciseSearch } from './ExerciseSearch.tsx'
import { EquipmentFields } from './EquipmentFields.tsx'
import { approvalStep, roundWeightToLoadStep } from './approval-weight.ts'
import { CombinationMemo } from './CombinationMemo.tsx'
import type { CombinationMemoSession } from './combination-memo-session.ts'
import { navigateBack, useNavigationGuard } from '../../app/navigation.ts'
import { readWithDeadline } from '../../app/read-deadline.ts'
import { useConfirmation } from '../../components/useConfirmation.tsx'
import { Toast } from '../../components/common-ui/Toast.tsx'
import { useSuccessToast } from '../../components/common-ui/useSuccessToast.ts'

import { changeWeightCombination, newWeights, savedWeightDraft, updatedWeights } from './routine-weights.ts'
import type { WorkoutApi } from './api.ts'
import { suggestedWeight } from './recent-performance.ts'
import type { RecentPerformance, Suggestion } from './recent-performance.ts'
import { useRecentPerformance } from './useRecentPerformance.ts'
import type { WeightDraft } from './routine-weights.ts'
import type { PlanContent } from '../deload/api.ts'

type Targets = Pick<WeightDraft, 'setCount' | 'minReps' | 'maxReps'>
type WeightSetting = Equipment & { weight: string; unconfirmed: boolean; note?: string }
type RoutineWeight = WeightDraft & {
  rowId?: string
  settingBeforeLookup?: WeightSetting
  equipmentChange?: 'manufacturer' | 'loadType'
  replacementLookup?: { revision: number; reconnect: number; suggestion: Suggestion<RecentPerformance> }
  memoPrepared?: boolean
}
type WeightReplacement = { rowId: string; next?: RoutineWeight }

function routineSuggestedWeight(w: RoutineWeight, suggestion?: Suggestion<RecentPerformance>) {
  return suggestedWeight(suggestion, w.equipmentChange === 'manufacturer' ? undefined : w.loadSemantics)
}

function weightSetting(w: RoutineWeight, suggestion?: Suggestion<RecentPerformance>): WeightSetting {
  const unconfirmed = w.approvedWeightKg === null && !w.initialWeightKg
  const weight = w.approvedWeightKg === null ? w.initialWeightKg || routineSuggestedWeight(w, suggestion) : w.nextWeightKg
  return { manufacturerId: w.manufacturerId, loadType: w.loadType, weight, unconfirmed,
    note: unconfirmed && !weight && w.equipmentChange !== 'loadType'
      ? suggestion?.status === 'pending' ? '이전 중량 확인 중' : '이전 중량을 확인하지 못했어요' : undefined }
}

const needsRecentWeight = (w: WeightDraft) => w.approvedWeightKg === null && !w.initialWeightKg && !w.restore
const weightRowId = (w: RoutineWeight) => w.rowId ?? w.original?.id ?? w.id
const recentWeightItem = ({ id: key, standardExerciseId, manufacturerId, loadType }: WeightDraft) =>
  ({ key, standardExerciseId, manufacturerId, loadType, sourcePlacementId: null })

export function RoutineTargetFields({ value, initial, onChange }: { value: Targets; initial?: (keyof Targets)[]; onChange: (changes: Partial<Targets>) => void }) {
  return <div className={`${styles.targets} ${editStyles.targets}`}>
    {([['setCount', '본세트', '세트'], ['minReps', '최소 반복', '회'], ['maxReps', '최대 반복', '회']] as const).map(([key, label, unit]) =>
      <div className={numeric.field} key={key}><span>{label}</span><NumberWheel label={label} value={value[key]} unit={unit} start="1" hideSteps
        valueState={initial?.includes(key) ? 'initial' : 'confirmed'}
        adjust={(current, direction) => { const next = Number(current) + direction; return count(next) && next <= (key === 'setCount' ? MAX_SETS : MAX_REPS) ? String(next) : null }}
        validate={next => String(countDraft(next, key === 'setCount' ? MAX_SETS : MAX_REPS))} onChange={next => onChange({ [key]: next })} /></div>)}
  </div>
}
type CardioDraft = PlanDraft & {id:string;existing:boolean;restore?:boolean}

function ExerciseActions({ index, count, onMove, onRemove }: {
  index: number; count: number; onMove: (delta: number) => void; onRemove: () => void
}) {
  return <div className={editStyles.exerciseActions}>
    <button type="button" disabled={index === 0} onClick={() => onMove(-1)}><Glyph name="up" /> 위로</button>
    <button type="button" disabled={index === count - 1} onClick={() => onMove(1)}><Glyph name="down" /> 아래로</button>
    <button type="button" className={`danger ${editStyles.cardAction}`} onClick={onRemove}>
      <Icon icon={routineDelete} />
      삭제
    </button>
  </div>
}

function EmptyExerciseList({ weight = false }: { weight?: boolean }) {
  return <Card className={editStyles.emptyList}>
    {weight ? <Icon icon={emptyWeight} /> : <Icon icon={recordIcons.footprints} width={28} height={24} />}
    <p>등록된 {weight ? '웨이트' : '유산소'} 운동이 없어요</p>
  </Card>
}

export function RoutineForm({ routine, copy, savedDistance = 1, generation, exercises, manufacturers = [], busy, controller, onClose, activities = [], onSaved, homeCreation = false, managementBlocked = false, navigationKey, backLabel = '루틴 목록으로', recentApi, recentScope = null, recordsRevision = 0, memoSession, memoActive = true, memosPrepared = false, offlineMemoEditor = false, temporarySave, temporarySaved = false }: {
  /** Starting values of a new routine. */
  copy?: RoutineCopy
  /** Screens to leave after saving. */
  savedDistance?: number
  temporarySave?: (content: PlanContent) => Promise<boolean>
  temporarySaved?: boolean
  recentApi?: Pick<WorkoutApi, 'recentPerformance'>; recentScope?: Scope | null; recordsRevision?: number; memoSession?: CombinationMemoSession | null; memoActive?: boolean; memosPrepared?: boolean; offlineMemoEditor?: boolean
  activities?:CardioActivity[]; onSaved?:(id: string, name: string, signal: AbortSignal)=>void | Promise<boolean>; homeCreation?: boolean; managementBlocked?:boolean; routine: Routine | null; generation: string; exercises: StandardExercise[]; manufacturers?: Manufacturer[]; busy: boolean; controller: Pick<WorkoutOnlineController, 'saveRoutine' | 'removedRoutine' | 'invalidateScope'> & Partial<Pick<WorkoutOnlineController, 'getSnapshot'>>; onClose: () => void; navigationKey?: string; backLabel?: string
}) {
  const editing = routine !== null
  const temporary = temporarySave !== undefined
  const [id] = useState(() => routine?.id ?? newId())
  const [tag, setTag] = useState<RoutineTag | ''>(routine?.tag ?? copy?.tag ?? '')
  const [picker, setPicker] = useState(false)
  const [replacement, setReplacement] = useState<WeightReplacement | null>(null)
  const replacementAbort = useRef<AbortController | null>(null)
  const replacementTrigger = useRef<HTMLButtonElement | null>(null)
  const detailAfterDismiss = useRef<(() => void) | null>(null)
  const closeReplacement = () => {
    replacementAbort.current?.abort()
    setReplacement(null)
  }
  const afterReplacementDismissed = useCallback(() => {
    const open = detailAfterDismiss.current
    detailAfterDismiss.current = null
    // The detail read starts after navigation listeners have processed the modal's popstate.
    if (open) queueMicrotask(open)
  }, [])
  const [cardioPicker, setCardioPicker] = useState<string | null>(null)
  const [addedCardId, setAddedCardId] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const keyboardOccludesPage = useContext(EditorViewportOccluded)
  const addedCard = useRef<HTMLElement>(null)
  const searchRegion = useRef<HTMLElement>(null)
  const cardioSearchRegion = useRef<HTMLElement>(null)
  const pickerFrame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(pickerFrame.current), [])
  const showPicker = () => {
    setPicker(true)
    cancelAnimationFrame(pickerFrame.current)
    pickerFrame.current = requestAnimationFrame(() => {
      const region = searchRegion.current
      if (!region || region.contains(document.activeElement)) return
      if (!keyboardOccludesPage && editorViewport().occlusion <= 2) region.scrollIntoView({ block:'nearest', inline:'nearest' })
      // On touch, the user's tap starts native keyboard positioning on the search field.
      if (!matchMedia('(pointer: coarse)').matches) region.querySelector('input')?.focus({ preventScroll:true })
    })
  }
  useEffect(() => {
    const editor = form.current
    const card = addedCard.current
    const header = editor?.querySelector(':scope > header')
    const scroll = document.scrollingElement
    if (keyboardOccludesPage || !addedCardId || !editor || !card || !header || !scroll) return

    const frame = requestAnimationFrame(() => {
      const headerInset = Number.parseFloat(getComputedStyle(header).top) || 0
      const top = Math.max(0, scroll.scrollTop + card.getBoundingClientRect().top - headerInset - header.getBoundingClientRect().height - 8)
      // The last CARDIO card may need extra room to reach the header.
      const missing = Math.ceil(top + scroll.clientHeight - scroll.scrollHeight)
      if (missing > 0) {
        const clearance = Number.parseFloat(editor.style.getPropertyValue('--added-card-clearance')) || 0
        editor.style.setProperty('--added-card-clearance', `${clearance + missing}px`)
      }
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      scroll.scrollTo({ top, behavior: reducedMotion ? 'instant' : 'smooth' })
      setAddedCardId(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [addedCardId, keyboardOccludesPage])
  const [saveAttempt, setSaveAttempt] = useState<'submit' | 'retry' | null>(null)
  const saving = saveAttempt !== null
  const guard = useRef(false), abort = useRef(new AbortController())
  useEffect(() => { abort.current = new AbortController(); return () => abort.current.abort() }, [])
  const locked=busy||saving
  const move = <T,>(values: T[], index: number, delta: number) => { const next = [...values], target = index + delta; if(target<0 || target>=next.length)return values; [next[index],next[target]]=[next[target],next[index]];return next }
  const [name, setName] = useState(routine?.name ?? copy?.name ?? '')
  const [weights, setWeights] = useState<RoutineWeight[]>(() => (routine?.weightPlacements.map(p => savedWeightDraft(p)) ?? copy?.weights ?? []).map(draft => {
    if (memosPrepared) {
      const memo = memoSession?.snapshot({ exerciseId: draft.standardExerciseId, manufacturerId: draft.manufacturerId, loadType: draft.loadType })
      if (memo?.loaded && memo.issue !== 'read' && memo.issue !== 'storage') return { ...draft, memoPrepared: true }
    }
    return temporarySave ? { ...draft, approvedWeightKg: null, nextWeightKg: '' } : draft
  }))
  const [reconnect, setReconnect] = useState(0)
  useEffect(() => {
    const online = () => setReconnect(value => value + 1)
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [])
  const preparedSuggestion = ({ replacementLookup }: RoutineWeight) => replacementLookup?.revision === recordsRevision
    && replacementLookup.reconnect === reconnect ? replacementLookup.suggestion : undefined
  const suggestions = useRecentPerformance(recentApi, recentScope, weights
    .filter(w => needsRecentWeight(w) && w.equipmentChange !== 'loadType'
      && (!temporary || w.equipmentChange === 'manufacturer') && !preparedSuggestion(w))
    .map(recentWeightItem),
  recordsRevision, controller.invalidateScope, id, { keepOnTransientFailure: false, keepLookupOnRemoval: true })
  const suggestionFor = (w: RoutineWeight) => preparedSuggestion(w) ?? suggestions.get(w.id)
  const canLookup = !!recentApi && !!recentScope
  const invalidateScope = controller.invalidateScope
  useEffect(() => {
    if (!replacement?.next || !memoActive || locked || managementBlocked) return
    const { rowId, next } = replacement
    const abort = new AbortController()
    replacementAbort.current = abort
    const { signal } = abort

    const lookupWeight = async (): Promise<Suggestion<RecentPerformance> | undefined> => {
      if (!recentApi || !recentScope || temporary || !needsRecentWeight(next)) return
      try {
        const { items: [value] } = await readWithDeadline(signal, readSignal =>
          recentApi.recentPerformance(recentScope, [recentWeightItem(next)], readSignal))
        return { status: 'ready', value }
      } catch (error) {
        if (!signal.aborted && boundaryError(error)) {
          abort.abort()
          invalidateScope(error)
          setReplacement(null)
        }
        return { status: 'failed' }
      }
    }
    const combination = { exerciseId: next.standardExerciseId, manufacturerId: next.manufacturerId, loadType: next.loadType }
    const prepareMemo = memoSession
      ? readWithDeadline(signal, readSignal => memoSession.prepareRead(combination, readSignal)).then(() => true, () => false)
      : Promise.resolve(false)
    void Promise.all([lookupWeight(), prepareMemo]).then(([suggestion, memoPrepared]) => {
      if (signal.aborted) return
      const resolved = { ...next, memoPrepared,
        replacementLookup: suggestion && { revision: recordsRevision, reconnect, suggestion } }
      setWeights(current => current.map(w => weightRowId(w) === rowId ? resolved : w))
      setReplacement(null)
    })
    return () => abort.abort()
  }, [replacement, recentApi, recentScope, recordsRevision, reconnect, memoSession, memoActive, locked, managementBlocked, invalidateScope, temporary])

  function selectReplacement(exercise: StandardExercise) {
    if (!replacement || replacement.next) return
    const current = weights.find(w => weightRowId(w) === replacement.rowId)
    if (!current || current.standardExerciseId === exercise.id) { closeReplacement(); return }
    const next = changeWeightCombination(current, {
      standardExerciseId: exercise.id, exerciseName: exercise.name, manufacturerId: null,
            loadSemantics: exercise.loadSemantics ?? undefined, loadType: exercise.loadSemantics === 'ASSISTANCE' ? 'STACK' : null,
    }, newId())
    setReplacement(value => value && !value.next ? {
      rowId: replacement.rowId, next: { ...next, rowId: replacement.rowId, settingBeforeLookup: undefined, equipmentChange: undefined },
    } : value)
  }
  const lookupSettled = (w: RoutineWeight) => {
    const status = suggestions.get(w.id)?.status
    return w.settingBeforeLookup && (!canLookup || status === 'ready' || status === 'failed')
  }
  // Discard the old display before committing a resolved selection, including a genuine input state on failure.
  if (weights.some(lookupSettled)) {
    setWeights(weights.map(w => lookupSettled(w) ? { ...w, settingBeforeLookup: undefined } : w))
  }
  const [cardio, setCardio] = useState<CardioDraft[]>(() => routine?.cardioPlacements.map(p => ({id:p.id,existing:true,...draftCardio(p.plan)}))
    ?? copy?.cardio.map(draft => ({ id: newId(), existing: false, ...draft })) ?? [])
  const [removed, setRemoved] = useState<Routine | null>(null)
  const feedback = useSuccessToast(`routine:${generation}:${id}`)
  const omitted = copy?.omitted, showFeedback = feedback.show
  useEffect(() => { if (omitted) showFeedback(`추가할 수 없는 종목 ${omitted}개를 뺐어요.`, 'warning') }, [omitted, showFeedback])
  const [submitted, setSubmitted] = useState<CreateRoutine | UpdateRoutine | null>(null)
  const chosenCardio = cardio.filter(c => c.existing || c.standardExerciseId)
  const draft = JSON.stringify({ name, weights, cardio: chosenCardio, tag })
  const [initialDraft] = useState(draft)
  const saved = useRef(false)
  useLayoutEffect(() => {
    if (!temporarySaved || saved.current) return
    saved.current = true
    onClose()
  }, [temporarySaved, onClose])
  const [confirm, confirmation] = useConfirmation()
  const canLeave = (duringTraversal = false) => saved.current || !guard.current && !busy && (draft === initialDraft || confirm({
    title: '루틴 변경을 버릴까요?', description: <p>{routine ? '이미 저장한 루틴은 유지돼요.' : '작성한 내용은 저장되지 않아요.'}</p>,
    confirmLabel: '버리기', destructive: true, duringTraversal,
  }))
  useNavigationGuard(() => canLeave(true), navigationKey)
  const close = () => {
    const fallback = async () => { if (await canLeave()) onClose() }
    if (navigationKey) navigateBack(fallback)
    else fallback()
  }
  const changeWeight = (id: string, patch: Partial<WeightDraft>) => setWeights(values => values.map(value => value.id === id ? { ...value, ...patch } : value))
  const changeCardio = (id: string, patch: Partial<CardioDraft>) => setCardio(values => values.map(value => value.id === id ? { ...value, ...patch } : value))
  function openCardioPicker(id: string | null) {
    if (cardioPicker && cardioPicker !== id) {
      setCardio(values => values.filter(c => c.id !== cardioPicker || c.existing || c.standardExerciseId))
    }
    setCardioPicker(id)
  }
  function chooseCardio(current: CardioDraft, next: PlanDraft) {
    if (current.standardExerciseId !== next.standardExerciseId || current.activityId !== next.activityId) {
      changeCardio(current.id, { ...next, id: current.existing ? newId() : current.id, existing: false, restore: false })
      if (!current.existing && !current.standardExerciseId) setAddedCardId(current.id)
    }
    setCardioPicker(null)
  }
  function addCardio() {
    const id = newId()
    setCardio(values => [...values, { id, existing: false, ...emptyCardio() }])
    openCardioPicker(id)
    if (!keyboardOccludesPage) requestAnimationFrame(() => cardioSearchRegion.current?.scrollIntoView({ block: 'nearest' }))
  }
  function lookupRemoved() {
    if (!routine) return
    void controller.removedRoutine(routine.id).then(value => {
      if (!value) { feedback.show('복원할 종목을 불러오지 못했어요.', 'error'); return }
      if (value.version !== routine.version) feedback.show('루틴이 변경됐어요. 최신 루틴을 확인해 주세요.', 'warning')
      else setRemoved(value)
    })
  }
  async function save() {
    if(locked||managementBlocked||replacement||guard.current)return
    guard.current = true
    let validating = submitted === null
    let confirmed = false
    const persist = async (body: CreateRoutine | UpdateRoutine) => {
      setSaveAttempt(submitted ? 'retry' : 'submit')
      setSubmitted(body)
      validating = false
      feedback.clear()
      confirmed = await controller.saveRoutine(body, routine?.id, !!submitted, homeCreation)
      if (!confirmed && !abort.current.signal.aborted) {
        const outcome = controller.getSnapshot?.()
        if (outcome?.routineSaveRejected) {
          setSubmitted(null)
          feedback.show(outcome.issue ?? '루틴을 저장하지 못했어요.', 'error')
        } else feedback.show('루틴 저장 결과를 확인하지 못했어요.', 'warning')
      }
    }
    try {
      let body = submitted
      if (!body) {
        if (!validName(name) || weights.length + cardio.length === 0) throw new Error('루틴 이름과 한 개 이상의 운동을 입력해 주세요.')
        const resolvedWeights = weights.map(weight => {
          if (!needsRecentWeight(weight)) return weight
          if (weight.equipmentChange === 'loadType') throw Error(`${weight.exerciseName}의 설정 중량을 입력해 주세요.`)
          const suggestion = suggestionFor(weight)
          const initial = suggestion?.status === 'ready' ? routineSuggestedWeight(weight, suggestion) : ''
          if (!initial) throw Error(suggestion?.status === 'pending'
            ? `${weight.exerciseName}의 이전 중량을 확인 중이에요. 잠시 기다리거나 설정 중량을 입력해 주세요.`
            : `${weight.exerciseName}의 이전 중량을 확인하지 못했어요. 설정 중량을 입력해 주세요.`)
          return { ...weight, initialWeightKg: initial }
        })
        const weightPlacements = newWeights(resolvedWeights)
        if (cardio.some(c => !c.existing && !c.standardExerciseId)) throw new Error('추가할 유산소 종목을 카탈로그에서 선택해 주세요.')
        const cardioPlacements = cardio.map(c => ({ id: c.id, plan: cardioPlan(c) }))
        if (temporarySave) {
          setSaveAttempt('submit')
          validating = false
          await temporarySave({ name, tag: tag || null, weightPlacements, cardioPlacements })
          return
        }
        body = routine ? { dataGeneration: generation, expectedVersion: routine.version, name, tag:tag||null,
          weightPlacements: updatedWeights(resolvedWeights),
          cardioPlacements: cardioPlacements.map(c => ({ ...c, mode: cardio.find(x => x.id === c.id)!.restore ? 'RESTORE' as const : cardio.find(x => x.id === c.id)!.existing ? 'EXISTING' as const : 'NEW' as const })),
          weightApprovals: weights.filter(w => w.approve && w.approvedWeightKg !== null).map(w => ({ placementId: w.id, nextApprovedWeightKg: weightDraft(w.nextWeightKg), occurredAt: new Date().toISOString() })) }
          : { id, dataGeneration: generation, name, tag:tag||null, weightPlacements, cardioPlacements }
        if ('weightApprovals' in body && body.weightApprovals.length) {
          const changes = body.weightApprovals.map(approval => {
            const weight = weights.find(w => w.id === approval.placementId)
            const label = weight?.loadSemantics === 'ASSISTANCE' ? '보조 중량 ' : ''
            return { id: approval.placementId, label: weight?.exerciseName ?? '웨이트 종목', value: `${label}${approval.nextApprovedWeightKg} kg` }
          })
          const request = body
          await confirm({ title: '새 중량을 승인할까요?',
            description: <><p>루틴 변경사항도 함께 저장돼요.</p><ValueRows rows={changes} /></>,
            confirmLabel: '승인하고 저장', onConfirm: () => persist(request),
          })
        } else {
          await persist(body)
        }
      } else await persist(body)
      if (confirmed && !abort.current.signal.aborted) {
        const prepared = onSaved?.(id, body.name.trim(), abort.current.signal)
        if (prepared && (!await prepared || abort.current.signal.aborted)) return
        saved.current = true
        if (navigationKey) navigateBack(onClose, savedDistance)
        else onClose()
      }
    } catch (error) {
      if (boundaryError(error)) controller.invalidateScope(error)
      if (!abort.current.signal.aborted) feedback.show(validating && error instanceof Error ? error.message : '루틴을 저장하지 못했어요.', validating ? 'warning' : 'error')
    }
    finally{guard.current=false;if(!abort.current.signal.aborted && !saved.current)setSaveAttempt(null)}
  }
  const saveLabel = saveAttempt === 'retry' || !saving && submitted ? '저장 결과 확인' : editing ? '변경 사항 저장' : '루틴 생성'
  const title = editing ? '루틴 편집' : '루틴 생성'
  const cardClass = `stack ${editStyles.exercise}`
  return <form ref={form} className={`${styles.editor} stack online-routine ${editStyles.form}${editing ? '' : ' ' + editStyles.create}`} data-keyboard-editor data-picking={picker} aria-label={title} noValidate onSubmit={event => { event.preventDefault(); void save() }}>
    <RecordSubpageHeader title={title} onBack={close} backLabel={backLabel} backDisabled={locked} />
    <fieldset disabled={(locked || managementBlocked || submitted !== null) && !offlineMemoEditor} className="stack online-fieldset">
      <div className={editStyles.groupContents} inert={offlineMemoEditor}>
        <h2 className={editStyles.group}>기본 정보</h2>
        <section className={styles.formbox}>
          <label className={styles.identityField}>루틴 이름<input className={ui.input} placeholder="나의 루틴" value={name} onChange={e => setName(e.target.value)} /></label>
          <TagPicker value={tag} onChange={setTag} />
        </section>
        <h3 className={editStyles.group}>WEIGHT <small>총 {weights.length}종목</small></h3>
        {!editing && !weights.length && <EmptyExerciseList weight />}
      </div>
      {weights.map((w, index) => {
        const rowId = weightRowId(w)
        const definition = exercises.find(e => e.id === w.standardExerciseId)
        const description = definition ? exerciseDescription(definition) : '부위·근육 미분류'
        const setting = w.settingBeforeLookup ?? weightSetting(w, suggestionFor(w))
        const equipmentPending = w.settingBeforeLookup !== undefined
        const step = approvalStep(setting.loadType) === '2.5' ? 2.5 : 1
        return <Card className={cardClass} key={rowId} aria-label={`웨이트 ${index + 1}`} ref={addedCardId === w.id ? addedCard : undefined}>
          <div className={editStyles.groupContents} inert={offlineMemoEditor}>
            <ExerciseEditHeading index={index} name={w.exerciseName} description={description} picking={replacement?.rowId === rowId} dialog
              onChange={event => {
                replacementTrigger.current = event.currentTarget
                event.currentTarget.focus({ preventScroll: true })
                setReplacement({ rowId })
              }} />
            <EquipmentFields loadSemantics={w.loadSemantics} value={setting} manufacturers={manufacturers} allowReselect={equipmentPending} onChange={(value, field) => {
              const replacementId = newId()
              setWeights(values => values.map(current => {
                if (weightRowId(current) !== rowId) return current
                const next = changeWeightCombination(current, { ...current, ...value }, replacementId)
                if (next === current) return current
                const equipmentChange = next.approvedWeightKg !== null || next.restore ? undefined
                  : field === 'manufacturerId' ? 'manufacturer' : 'loadType'
                const initialWeightKg = equipmentChange === 'manufacturer' ? '' : equipmentChange === 'loadType'
                  ? setting.weight && (setting.loadType === next.loadType ? setting.weight : roundWeightToLoadStep(setting.weight, next.loadType))
                  : next.initialWeightKg
                return { ...next, initialWeightKg, replacementLookup: undefined, memoPrepared: false, equipmentChange,
                  settingBeforeLookup: canLookup && equipmentChange === 'manufacturer' ? setting : undefined }
              }))
            }} />
            <RoutineTargetFields value={w} initial={w.initialTargets}
              onChange={changes => changeWeight(w.id, { ...changes, initialTargets: w.initialTargets?.filter(key => !(key in changes)) })} />
            <div className={editStyles.weight}>
              <div><span>{w.loadSemantics === 'ASSISTANCE' ? '설정 보조 중량' : '설정 중량'}</span><small>{step}kg 단위</small></div>
              <KgWheel label={w.loadSemantics === 'ASSISTANCE' ? '설정 보조 중량' : '설정 중량'} step={step} compact required value={setting.weight} valueState={setting.unconfirmed ? 'initial' : 'confirmed'}
                pending={equipmentPending} valueNote={setting.note}
                onChange={value => {
                  if (w.approvedWeightKg === null) changeWeight(w.id, { initialWeightKg: value })
                  else {
                    const approve = value !== weightDraft(w.approvedWeightKg)
                    changeWeight(w.id, { nextWeightKg: approve ? value : w.approvedWeightKg, approve })
                  }
                }} />
            </div>
          </div>
          {!temporarySave && <CombinationMemo exerciseId={w.standardExerciseId} equipment={setting} prepared={w.memoPrepared} active={memoActive}
            disabled={locked || submitted !== null || equipmentPending} />}
          <div className={editStyles.groupContents} inert={offlineMemoEditor}>
            <ExerciseActions index={index} count={weights.length} onMove={delta => setWeights(v => move(v, index, delta))} onRemove={() => {
              setWeights(values => values.filter(x => x.id !== w.id))
            }} />
          </div>
        </Card>
      })}
      <div className={editStyles.groupContents} inert={offlineMemoEditor}>
        <Button aria-expanded={picker} onClick={() => { if (!editing || !picker) showPicker(); else setPicker(false) }}>{editing && picker ? '종목 선택 닫기' : <AddLabel>웨이트 종목 추가</AddLabel>}</Button>
        {picker && <section ref={searchRegion} data-edit-picker className={`${styles.formbox} ${styles.searchRegion} stack`} aria-label="웨이트 종목 추가 선택"><ExerciseSearch exercises={exercises} defaultOpen onCancel={() => setPicker(false)} onSelect={exercise => {
          const fresh: WeightDraft = { id: newId(), standardExerciseId: exercise.id, exerciseName: exercise.name, manufacturerId: null,
            loadSemantics: exercise.loadSemantics ?? undefined, loadType: exercise.loadSemantics === 'ASSISTANCE' ? 'STACK' : null,
            setCount: '3', minReps: '6', maxReps: '10', initialTargets: ['setCount', 'minReps', 'maxReps'],
            initialWeightKg: '', approvedWeightKg: null, approve: false, nextWeightKg: '' }
          setWeights(values => [...values, fresh])
          setAddedCardId(fresh.id)
          setPicker(false)
        }} />{!editing && <Button onClick={() => setPicker(false)}>종목 선택 닫기</Button>}</section>}
        <h3 className={editStyles.group}>CARDIO <small>총 {chosenCardio.length}종목</small></h3>
        {!editing && !chosenCardio.length && <EmptyExerciseList />}
        {cardio.map((c, index) => {
          const picking = cardioPicker === c.id
          const selectionOnly = !c.existing && !c.standardExerciseId
          const search = <CardioSearch activities={activities} onCancel={() => openCardioPicker(null)}
            onSelect={activity => chooseCardio(c, selectCardio(c, activity))} />
          if (selectionOnly) return <section key={c.id} ref={cardioSearchRegion} data-edit-picker className={styles.formbox} aria-label="유산소 종목 추가 선택">
            {search}
            <Button onClick={() => openCardioPicker(null)}>유산소 종목 선택 닫기</Button>
          </section>
          return <Card className={cardClass} key={c.id} aria-label={`유산소 ${index + 1}`}
            data-edit-picker={picking || undefined} ref={addedCardId === c.id ? addedCard : picking ? cardioSearchRegion : undefined}>
            <ExerciseEditHeading index={index} name={c.name || '유산소 종목 선택'} description={editing ? undefined : cardioDescription(c, activities)}
              picking={picking} onChange={() => openCardioPicker(picking ? null : c.id)} />
            {picking ? search : <CardioPlanFields value={c} onChange={v => changeCardio(c.id, v)} />}
            <ExerciseActions index={index} count={chosenCardio.length} onMove={delta => setCardio(v => move(v, index, delta))} onRemove={() => {
              setCardio(values => values.filter(x => x.id !== c.id))
              if (picking) setCardioPicker(null)
            }} />
          </Card>
        })}
        <Button onClick={addCardio}><AddLabel>유산소 종목 추가</AddLabel></Button>
        {editing && !temporarySave && <details className={editStyles.restore}>
          <DisclosureSummary>제거한 종목 복원</DisclosureSummary>
          <div className="stack">
            <Button onClick={lookupRemoved}>복원 후보 조회</Button>
            {removed?.weightPlacements.filter(p => !weights.some(w => w.id === p.id || w.original?.id === p.id)).map(p => <Button key={p.id} onClick={() => setWeights(values => [...values, savedWeightDraft(p, true)])}>{p.exerciseName} 배치 복원</Button>)}
            {removed?.cardioPlacements.filter(p => !cardio.some(c => c.id === p.id)).map(p => <Button key={p.id} onClick={() => setCardio(values => [...values, {id:p.id,existing:true,restore:true,...draftCardio(p.plan)}])}>{p.plan.name} 배치 복원</Button>)}
          </div>
        </details>}
      </div>
    </fieldset>
    <footer className={editStyles.footer} data-screen-fixed>
      <Button disabled={locked && !saving} pending={saving} onClick={close}>취소</Button>
      <Button type="submit" variant="primary" className="full" disabled={!saving && (locked || managementBlocked)} loading={saving}>{saveLabel}</Button>
    </footer>
    {replacement && <Dialog title="웨이트 종목 변경" onClose={closeReplacement} onDismissed={afterReplacementDismissed}>
      <div className="stack">
        <ExerciseSearch exercises={exercises} defaultOpen selectionPending={!!replacement.next} onSelect={selectReplacement}
          onCancel={closeReplacement} openDetailAfterClose={open => {
            const trigger = replacementTrigger.current
            if (trigger) detailAfterDismiss.current = () => { if (trigger.isConnected) open(trigger) }
            closeReplacement()
          }} />
        <Button variant="neutral" onClick={closeReplacement}>취소</Button>
      </div>
    </Dialog>}
    {confirmation}
    <Toast toast={feedback.toast} onDismiss={feedback.dismiss} bottomClearance="calc(var(--save-height) + 2 * var(--save-padding))" />
  </form>
}
