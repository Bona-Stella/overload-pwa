import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Dialog } from '../../../src/components/Dialog.tsx'
import { Button } from '../../../src/components/ui.tsx'
import type { OnboardingScenario } from './onboarding-scenarios.ts'
import styles from './OnboardingPreview.module.css'

const actions = {
  fill: '예시 루틴 입력', single: '단일 루틴 예시 파일 선택', multiple: '복수 루틴 예시 파일 선택',
  save: '대기 중인 조회 응답 반영', week: '주간 조회 응답 반영', finish: '다른 기기 운동 종료 반영', correct: '다른 기기 기록 정정 반영',
  delete: '다른 기기 기록 삭제 반영', addRecord: '같은 날 다른 유효 운동 추가',
}
export type ToolAction = keyof typeof actions

export function ReviewTools<T extends number>({ scenario, reset, list, previous, next, available, onAction, tierButtons, guide }: {
  scenario: OnboardingScenario; reset: (motion: boolean) => void; list: () => void; previous?: () => void; next?: () => void
  available: ToolAction[]; onAction: (action: ToolAction) => void; tierButtons: ReactNode
  guide?: { restart?: () => void; restoreWorkout?: () => void; steps: readonly { step: T; label: string }[]; address?: string; compare?: ReactNode; step: T | null; hidden: boolean; show: (step: T) => void; toggle: () => void }
}) {
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [copy, setCopy] = useState<'none' | 'copied' | 'manual'>('none')
  const afterClose = useRef<(() => void) | null>(null)
  const dismiss = useCallback(() => {
    const action = afterClose.current
    afterClose.current = null
    action?.()
  }, [])
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.altKey && event.shiftKey && event.code === 'KeyP') {
        event.preventDefault(); setHidden(false); setOpen(value => !value)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const run = (action: () => void) => { afterClose.current = action; setOpen(false) }
  const address = guide ? guide.address ?? new URL('?fixture=spotlight&scenario=' + scenario.id, location.href).href : location.href
  return <>
    <button className={styles.handle} data-guide={!!guide || undefined} data-compact={hidden || undefined} type="button" aria-keyshortcuts="Alt+Shift+P"
      aria-label={hidden ? '검수 도구 다시 표시' : '검수 도구 열기'} title="검수 도구 (Alt+Shift+P)"
      onClick={() => { setHidden(false); setOpen(true) }}><span>{hidden ? '‹' : '검수'}</span></button>
    {open && <Dialog title="Preview 검수 도구" onClose={() => setOpen(false)} onDismissed={dismiss}>
      <p><strong>{scenario.number} {scenario.title}</strong></p>
      {scenario.note && <p>{scenario.note}</p>}
      {tierButtons}
      <div className={styles.tools}>
        <Button onClick={() => run(list)}>시나리오 목록</Button>
        {guide ? <>
          {guide.restoreWorkout && <Button onClick={() => guide.restoreWorkout && run(guide.restoreWorkout)}>기존 운동으로 돌아가기</Button>}
          <Button onClick={() => run(guide.restart ?? (() => guide.show(guide.steps[0].step)))}>처음부터 다시 보기</Button>
          {guide.steps.map(item => <Button key={item.step} onClick={() => run(() => guide.show(item.step))}>{item.label}</Button>)}
          <Button onClick={() => run(() => guide.show(guide.step ?? guide.steps[0].step))}>현재 단계 다시 보기</Button>
          <Button onClick={() => run(() => guide.show(guide.step ?? guide.steps[0].step))}>애니메이션 다시 재생</Button>
          <Button onClick={() => run(guide.toggle)}>{guide.step && !guide.hidden ? '가이드 숨기기' : '가이드 표시'}</Button>
          <Button onClick={() => run(() => reset(false))}>초기 상태로 복원</Button>
          {guide.compare ?? <a href="?fixture=onboarding&scenario=empty-home-settled">기존 홈 화면과 비교</a>}
        </> : <>
          <Button disabled={!previous} onClick={() => previous && run(previous)}>이전 단계</Button>
          <Button disabled={!next} onClick={() => next && run(next)}>다음 단계</Button>
          <Button onClick={() => run(() => reset(false))}>현재 단계 다시 보기</Button>
          <Button onClick={() => run(() => reset(false))}>초기 상태로 복원</Button>
          <Button onClick={() => run(() => reset(true))}>애니메이션 다시 재생</Button>
          <a href="?fixture=spotlight">첫 운동 스팟라이트 가이드</a>
        </>}
        {available.map(action => <Button key={action} onClick={() => run(() => onAction(action))}>{actions[action]}</Button>)}
        <Button onClick={async () => {
          try { await navigator.clipboard.writeText(address); setCopy('copied') }
          catch { setCopy('manual') }
        }}>현재 시나리오 주소 복사</Button>
        <Button onClick={() => { setOpen(false); setHidden(true) }}>검수 도구 숨기기</Button>
      </div>
      {copy === 'copied' && <p role="status">주소를 복사했어요.</p>}
      {copy === 'manual' && <input aria-label="현재 시나리오 주소" value={address} readOnly onFocus={event => event.currentTarget.select()} />}
    </Dialog>}
  </>
}
