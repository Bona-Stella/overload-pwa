import { Icon } from '../../components/icons/Icon.tsx'
import { equipmentMemoEdit } from '../../components/icons/routine.tsx'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { usePublicDemo } from '../auth/context.ts'
import { emptyMemo } from './combination-memo-session.ts'
import type { CombinationMemoSession } from './combination-memo-session.ts'
import type { Equipment } from './types.ts'
import ui from '../../components/ui.module.css'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'

const Context = createContext<{ session: CombinationMemoSession | null; online: boolean } | null>(null)

export function CombinationMemoProvider({ children, session, online }: {
  children: ReactNode; session: CombinationMemoSession | null; online: boolean
}) {
  useLayoutEffect(() => session?.connect(), [session])
  useEffect(() => { if (online) void session?.resume() }, [session, online])
  useEffect(() => {
    if (!session) return
    const save = () => { void session.flushLocal() }
    window.addEventListener('pagehide', save)
    return () => window.removeEventListener('pagehide', save)
  }, [session])
  return <Context value={{ session, online }}>{children}</Context>
}

export function MemoEditor({ text, status, hiddenLabel, readOnly, onChange, onBlur, onRetry }: {
  text: string; status?: string; hiddenLabel?: boolean; readOnly?: boolean
  onChange?: (text: string) => void; onBlur?: () => void; onRetry?: () => void
}) {
  return <div className="stack">
    <label className={ui.field}>
      <span className={hiddenLabel ? 'sr-only' : undefined}>기구 세팅 메모</span>
      <textarea className={ui.input} data-workout-memo={readOnly ? undefined : ''} rows={2}
        value={text} readOnly={readOnly} placeholder="예: 의자 높이 3"
        onChange={onChange && (event => onChange(event.target.value))} onBlur={onBlur} />
    </label>
    {status && <small className="muted" role="status">{status}</small>}
    {onRetry && <NoticeButton icon onClick={onRetry}>메모 다시 시도</NoticeButton>}
  </div>
}

export function CombinationMemo({ exerciseId, equipment: { manufacturerId, loadType }, readOnly = false,
  className, hiddenLabel, compact = false, preview = false, active = true, disabled = false, prepared = false }: {
    exerciseId: string; equipment: Equipment; readOnly?: boolean; className?: string
  hiddenLabel?: boolean; compact?: boolean; preview?: boolean; active?: boolean; disabled?: boolean; prepared?: boolean
  }) {
  const context = useContext(Context)
  const demo = usePublicDemo()
  const session = exerciseId ? context?.session : null
  const online = !!context?.online
  const combination = useMemo(() => ({ exerciseId, manufacturerId, loadType }), [exerciseId, manufacturerId, loadType])
  const subscribe = useCallback((listener: () => void) => session?.watch(combination, listener) ?? (() => {}), [session, combination])
  const get = useCallback(() => session?.snapshot(combination) ?? emptyMemo, [session, combination])
  const memo = useSyncExternalStore(subscribe, get, get)
  useEffect(() => {
    if (!session || !active || preview) return
    const visit = () => session.visit(combination)
    const visible = () => { if (document.visibilityState === 'visible') visit() }
    if (!prepared) visit()
    window.addEventListener('focus', visit)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('focus', visit)
      document.removeEventListener('visibilitychange', visible)
      if (!readOnly) void session.stage(combination)
    }
  }, [active, combination, prepared, preview, readOnly, session])
  useEffect(() => { if (online && active && !preview && !prepared) session?.visit(combination) }, [active, combination, online, prepared, preview, session])
  const routineEditor = !readOnly && !compact
  const status = !session ? '메모를 확인할 수 없어요.'
    : memo.issue === 'input' ? '메모는 500자까지 입력할 수 있어요.'
      : demo && !readOnly ? memo.edited ? '이번 체험에 적용됨' : '이번 체험 운동에만 적용돼요.'
      : memo.issue === 'storage' ? '이 기기에 메모를 저장하지 못했어요.'
        : !routineEditor && !online ? memo.pending ? '오프라인 · 연결되면 저장해요.' : '오프라인'
          : memo.issue === 'write' ? '메모를 저장하지 못했어요. 입력은 이 기기에 남아 있어요.'
            : !routineEditor && memo.pending ? '저장 대기 중'
              : memo.issue === 'read' ? '최신 메모를 확인하지 못했어요.'
                : routineEditor || (compact && memo.saved) ? undefined
                  : memo.saved ? '저장됨' : '같은 운동·장비 조합에서 공유하는 메모예요.'
  if (readOnly) return memo.text ? <p className={className} aria-label="기구 세팅 메모">
    <Icon icon={equipmentMemoEdit} />
    <span>{memo.text}</span>{!demo && <small>{status}</small>}
  </p> : memo.issue === 'read' || memo.issue === 'storage' ? <p className={className} role="status">{status}</p> : null
  const editable = !!session && !preview && !disabled
  const save = () => { void session?.stage(combination) }
  const retry = memo.issue === 'read' ? () => session?.visit(combination) : save
  return <MemoEditor hiddenLabel={hiddenLabel} text={memo.text} status={status} readOnly={!editable}
    onChange={editable ? text => session.change(combination, text) : undefined}
    onBlur={editable ? save : undefined}
    onRetry={editable && !preview && (memo.issue === 'storage' || memo.issue === 'write' || memo.issue === 'read') ? retry : undefined} />
}
